// Regras das demandas no Worker: validação dos campos e gravação no R2 com controle de concorrência (R2 simulado em memória).
import test from 'node:test';
import assert from 'node:assert/strict';
import { validar, criar, editar, excluir, notificacoes, marcarVistas, mudarStatus, listar, ehErroDemanda } from '../worker/demandas.js';

function bucketFalso({ conflitos = 0 } = {}) {
  let corpo = null, versao = 0, restantes = conflitos;
  return {
    async get() { return corpo === null ? null : { etag: 'v' + versao, json: async () => JSON.parse(corpo) }; },
    async put(_chave, texto, { onlyIf }) {
      if (restantes > 0) { restantes--; versao++; return null; } // alguém gravou no meio
      const atual = corpo === null ? null : 'v' + versao;
      if (onlyIf.etagMatches ? onlyIf.etagMatches !== atual : atual !== null) return null;
      corpo = texto; versao++; return {};
    },
    get texto() { return corpo; }
  };
}
const prospeccao = { tipo: 'prospeccao', modelos: ['aps', 'mac'], municipios: ['4211504', '3550308'], prioridade: 'alta', membros: [1, 2], prazo: '2026-12-30' };
const desenvolvimento = { tipo: 'desenvolvimento', modelos: ['mon'], titulo: ' Gráfico errado ', descricao: 'Valores não batem', prioridade: 'media', telas: ['mon/financeiro'], graficos: ['mon/financeiro|Evolução do teto MAC'] };
const ativos = [1, 2, 3];

test('validar aceita e normaliza prospecção e desenvolvimento', () => {
  assert.deepEqual(validar(prospeccao, ativos), prospeccao);
  const d = validar({ ...desenvolvimento, membros: [9], prazo: '2026-01-01', municipios: ['4211504'] }, ativos);
  assert.equal(d.titulo, 'Gráfico errado');
  assert.equal('membros' in d || 'prazo' in d || 'municipios' in d, false); // desenvolvimento não tem prazo nem membro
});

test('validar recusa dados inválidos', () => {
  const recusa = (entrada, trecho) => assert.throws(() => validar(entrada, ativos), e => ehErroDemanda(e) && e.message.includes(trecho));
  recusa({ ...prospeccao, tipo: 'x' }, 'Tipo');
  recusa({ ...prospeccao, prioridade: 'urgente' }, 'prioridade');
  recusa({ ...prospeccao, modelos: [] }, 'modelo');
  recusa({ ...prospeccao, modelos: ['sigtap'] }, 'inválido');
  recusa({ ...prospeccao, municipios: [] }, 'município');
  recusa({ ...prospeccao, municipios: ['42115'] }, 'inválido');
  recusa({ ...prospeccao, membros: [99] }, 'inválido');
  recusa({ ...prospeccao, membros: [] }, 'membro');
  recusa({ ...prospeccao, prazo: '30/12/2026' }, 'Prazo');
  recusa({ ...desenvolvimento, titulo: '  ' }, 'título');
  recusa({ ...desenvolvimento, descricao: '' }, 'descrição');
  recusa({ ...desenvolvimento, titulo: 'x'.repeat(141) }, 'passa de');
  recusa({ ...desenvolvimento, telas: ['../etc'] }, 'inválido');
  recusa(null, 'inválida');
});

test('criar, editar, mudar status e listar', async () => {
  const env = { BUCKET: bucketFalso() };
  const a = await criar(env, validar(prospeccao, ativos), 1), b = await criar(env, validar(desenvolvimento, ativos), 2);
  assert.deepEqual([a.id, b.id, a.status], [1, 2, 'a_fazer']);
  const editada = await editar(env, 1, validar({ ...prospeccao, prioridade: 'baixa' }, ativos), 2);
  assert.deepEqual([editada.prioridade, editada.criado_por, editada.atualizado_por, editada.status], ['baixa', 1, 2, 'a_fazer']);
  assert.equal((await mudarStatus(env, 2, 'em_revisao', 1)).status, 'em_revisao');
  await assert.rejects(mudarStatus(env, 2, 'feito', 1), e => ehErroDemanda(e));
  await assert.rejects(mudarStatus(env, 77, 'concluida', 1), e => e.status === 404);
  await assert.rejects(editar(env, 2, validar(prospeccao, ativos), 1), e => e.message.includes('tipo'));
  assert.deepEqual((await listar(env)).map(d => [d.id, d.status]), [[1, 'a_fazer'], [2, 'em_revisao']]);
});

test('conflito de gravação: repete e não perde a alteração; desiste depois de muitas falhas', async () => {
  const env = { BUCKET: bucketFalso({ conflitos: 2 }) };
  assert.equal((await criar(env, validar(prospeccao, ativos), 1)).id, 1);
  const ocupado = { BUCKET: bucketFalso({ conflitos: 99 }) };
  await assert.rejects(criar(ocupado, validar(prospeccao, ativos), 1), e => e.status === 409);
});

test('tabela de municípios: lê o Parquet gerado e acha Nova Trento', async t => {
  const { existsSync, readFileSync } = await import('node:fs');
  const { lerMunicipios, rotuloMunicipio } = await import('../dashboard/demandas/municipios.js');
  const arquivo = 'saida-r2/tools/municipios.parquet';
  if (!existsSync(arquivo)) return t.skip('rode python scripts/gerar_municipios.py');
  const b = readFileSync(arquivo), { opcoes, porId } = await lerMunicipios(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  assert.equal(opcoes.length, 5571);
  assert.equal(new Set(opcoes.map(o => o[2])).size, 27);
  assert.equal(rotuloMunicipio(porId, '4211504'), 'Nova Trento/SC');
  assert.equal(rotuloMunicipio(porId, '0000000'), '0000000');
});

test('excluir: só quem criou; número não é reaproveitado', async () => {
  const env = { BUCKET: bucketFalso() };
  await criar(env, validar(prospeccao, ativos), 1); await criar(env, validar(desenvolvimento, ativos), 2);
  await assert.rejects(excluir(env, 1, 2), e => e.status === 403);
  await assert.rejects(excluir(env, 9, 1), e => e.status === 404);
  assert.equal((await excluir(env, 1, 1)).id, 1);
  assert.deepEqual((await listar(env)).map(d => d.id), [2]);
  assert.equal((await criar(env, validar(prospeccao, ativos), 1)).id, 3);
});

test('notificações: só as direcionadas a mim, novas até eu visualizar; mudança de outra pessoa reabre', async () => {
  const env = { BUCKET: bucketFalso() };
  await criar(env, validar({ ...prospeccao, membros: [1, 2] }, ativos), 3);       // #1: direcionada a 1 e 2, criada por 3
  await criar(env, validar({ ...prospeccao, membros: [1] }, ativos), 1);          // #2: criada e direcionada a mim mesmo
  await criar(env, validar(desenvolvimento, ativos), 3);                           // #3: desenvolvimento, sem membros
  let n = await notificacoes(env, 1);
  assert.deepEqual(n.itens.map(i => [i.id, i.nova]).sort(), [[1, true], [2, false]]);
  assert.equal(n.novas, 1);
  await assert.rejects(marcarVistas(env, 1, 'ontem'), e => e.status === 400);
  await marcarVistas(env, 1, n.ate);
  assert.equal((await notificacoes(env, 1)).novas, 0);
  assert.equal((await notificacoes(env, 2)).novas, 1, 'visualizar é por pessoa');
  await new Promise(r => setTimeout(r, 1100)); // os carimbos têm resolução de segundo
  await mudarStatus(env, 1, 'em_andamento', 3);
  n = await notificacoes(env, 1);
  assert.equal(n.novas, 1);
  assert.equal(n.itens.find(i => i.id === 1).status, 'Em andamento');
});
