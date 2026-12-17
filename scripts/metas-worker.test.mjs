// Regras de metas e problemas no Worker: validação, gravação em monitoramento/<ibge6>/metas.json com controle de concorrência e inferência do estado.
import test from 'node:test';
import assert from 'node:assert/strict';
import { validarProblema, validarMeta, estadoDaMeta, criar, editar, excluir, mudarEstado, sincronizar, ler, chaveMetas, ehErroMetas } from '../worker/metas.js';

const IBGE = '421150';
function bucketFalso({ conflitos = 0, manifesto = true } = {}) {
  let corpo = null, versao = 0, restantes = conflitos, gravacoes = 0;
  const chaves = new Set();
  return {
    chaves,
    get gravacoes() { return gravacoes; },
    async head(chave) { return chave === `monitoramento/${IBGE}/manifest.json` && manifesto ? {} : null; },
    async get(chave) { chaves.add(chave); return corpo === null ? null : { etag: 'v' + versao, json: async () => JSON.parse(corpo) }; },
    async put(chave, texto, { onlyIf } = {}) {
      chaves.add(chave);
      if (restantes > 0) { restantes--; versao++; return null; }
      const atual = corpo === null ? null : 'v' + versao;
      if (onlyIf.etagMatches ? onlyIf.etagMatches !== atual : atual !== null) return null;
      corpo = texto; versao++; gravacoes++; return {};
    },
    get texto() { return corpo; }
  };
}
const problema = { descricao: ' Fila de espera longa ', setor: 'regulacao', prioridade: 'alta', prazo: '2026-12-30' };
const meta = { descricao: 'Reduzir a fila', setor: 'regulacao', prioridade: 'media' };
const recusa = (f, trecho) => assert.throws(f, e => ehErroMetas(e) && e.message.includes(trecho));

test('validar aceita e normaliza problema e meta', () => {
  assert.deepEqual(validarProblema(problema), { descricao: 'Fila de espera longa', setor: 'regulacao', prioridade: 'alta', prazo: '2026-12-30', status: 'aberto' });
  assert.deepEqual(validarMeta(meta), { ...meta, status: 'pendente' });                      // prazo é opcional
  const vinculada = validarMeta({ ...meta, problema: 'P1', indicador: 'MAC_TETO_UTIL_12M', valor_alvo: '90,5', sentido: 'maior' }, ['P1']);
  assert.deepEqual([vinculada.problema, vinculada.indicador, vinculada.valor_alvo, vinculada.sentido], ['P1', 'MAC_TETO_UTIL_12M', 90.5, 'maior']);
});

test('validar recusa dados inválidos', () => {
  recusa(() => validarProblema({ ...problema, descricao: '  ' }), 'descrição');
  recusa(() => validarProblema({ ...problema, descricao: 'x'.repeat(1001) }), 'passa de');
  recusa(() => validarProblema({ ...problema, setor: 'padaria' }), 'setor');
  recusa(() => validarProblema({ ...problema, prioridade: 'urgente' }), 'prioridade');
  recusa(() => validarProblema({ ...problema, prazo: '30/12/2026' }), 'Prazo');
  recusa(() => validarProblema({ ...problema, status: 'x' }), 'Estado');
  recusa(() => validarProblema(null), 'inválida');
  recusa(() => validarMeta({ ...meta, problema: 'P9' }, ['P1']), 'não existe');
  recusa(() => validarMeta({ ...meta, indicador: 'x y' }), 'Indicador');
  recusa(() => validarMeta({ ...meta, indicador: 'MAC_X' }), 'valor-alvo');
  recusa(() => validarMeta({ ...meta, indicador: 'MAC_X', valor_alvo: 1, sentido: 'igual' }), 'alta ou de queda');
});

test('estado da meta: inferência pelo indicador e vencimento do prazo', () => {
  const m = { indicador: 'X', valor_alvo: 90, sentido: 'maior', status: 'pendente', prazo: '2026-06-30' };
  assert.equal(estadoDaMeta(m, 91, '2026-05-01'), 'atingida');
  assert.equal(estadoDaMeta(m, 80, '2026-05-01'), 'em_andamento');
  assert.equal(estadoDaMeta(m, 80, '2026-07-01'), 'nao_atingida');
  assert.equal(estadoDaMeta({ ...m, sentido: 'menor' }, 80, '2026-07-01'), 'atingida');
  assert.equal(estadoDaMeta({ ...m, status: 'atingida' }, 80, '2026-05-01'), 'em_andamento');  // o valor deixou de atingir
  assert.equal(estadoDaMeta(m, null, '2026-05-01'), 'pendente');                                // sem dado: nada a inferir
  const manual = { status: 'em_andamento', prazo: '2026-06-30' };
  assert.equal(estadoDaMeta(manual, null, '2026-07-01'), 'nao_atingida');
  assert.equal(estadoDaMeta({ ...manual, status: 'atingida' }, null, '2026-07-01'), 'atingida'); // atingida não vence
  assert.equal(estadoDaMeta({ status: 'pendente' }, null, '2030-01-01'), 'pendente');          // sem prazo nunca vence
});

test('criar grava sempre no mesmo arquivo, com ids sequenciais', async () => {
  const env = { BUCKET: bucketFalso() };
  let doc = await criar(env, IBGE, 'problema', problema, 7);
  assert.equal(doc.problemas[0].id, 'P1');
  doc = await criar(env, IBGE, 'meta', { ...meta, problema: 'P1' }, 7);
  doc = await criar(env, IBGE, 'meta', meta, 8);
  assert.deepEqual(doc.metas.map(m => m.id), ['M1', 'M2']);
  assert.equal(doc.metas[0].problema, 'P1');
  assert.deepEqual([...env.BUCKET.chaves].filter(c => c !== `monitoramento/${IBGE}/manifest.json`), [chaveMetas(IBGE)]);
  assert.equal(chaveMetas(IBGE), 'monitoramento/421150/metas.json');
  assert.deepEqual(JSON.parse(env.BUCKET.texto), doc);
});

test('criar exige município com monitoramento publicado', async () => {
  await assert.rejects(criar({ BUCKET: bucketFalso({ manifesto: false }) }, IBGE, 'problema', problema, 1), e => ehErroMetas(e) && e.status === 404);
  await assert.rejects(criar({ BUCKET: bucketFalso() }, '42115', 'problema', problema, 1), e => ehErroMetas(e) && e.message.includes('Município'));
  await assert.rejects(criar({ BUCKET: bucketFalso() }, IBGE, 'outro', problema, 1), e => ehErroMetas(e) && e.message.includes('Tipo'));
});

test('editar, estado e excluir; excluir problema solta as metas ligadas', async () => {
  const env = { BUCKET: bucketFalso() };
  await criar(env, IBGE, 'problema', problema, 1);
  await criar(env, IBGE, 'meta', { ...meta, problema: 'P1' }, 1);
  let doc = await editar(env, IBGE, 'problema', 'P1', { ...problema, descricao: 'Outra', status: 'em_andamento' }, 2);
  assert.deepEqual([doc.problemas[0].descricao, doc.problemas[0].status, doc.problemas[0].criado_por, doc.problemas[0].atualizado_por], ['Outra', 'em_andamento', 1, 2]);
  doc = await mudarEstado(env, IBGE, 'meta', 'M1', 'atingida', 2);
  assert.equal(doc.metas[0].status, 'atingida');
  await assert.rejects(editar(env, IBGE, 'meta', 'M9', meta, 1), e => ehErroMetas(e) && e.status === 404);
  await assert.rejects(mudarEstado(env, IBGE, 'meta', 'M1', 'feito', 1), e => ehErroMetas(e) && e.message.includes('Estado'));
  doc = await excluir(env, IBGE, 'problema', 'P1');
  assert.equal(doc.problemas.length, 0);
  assert.equal('problema' in doc.metas[0], false);
  doc = await criar(env, IBGE, 'problema', problema, 1);
  assert.equal(doc.problemas[0].id, 'P2'); // o número não é reaproveitado
});

test('meta vinculada ao indicador: estado manual recusado e preservado na edição', async () => {
  const env = { BUCKET: bucketFalso() };
  const vinculada = { ...meta, indicador: 'MAC_TETO_UTIL_12M', valor_alvo: 90, sentido: 'maior' };
  await criar(env, IBGE, 'meta', vinculada, 1);
  await assert.rejects(mudarEstado(env, IBGE, 'meta', 'M1', 'atingida', 1), e => ehErroMetas(e) && e.message.includes('calculado'));
  await sincronizar(env, IBGE, [{ id: 'M1', valor_atual: 95, competencia: '202610' }]);
  const doc = await editar(env, IBGE, 'meta', 'M1', { ...vinculada, descricao: 'Texto novo', status: 'pendente' }, 1);
  assert.deepEqual([doc.metas[0].status, doc.metas[0].valor_atual, doc.metas[0].competencia], ['atingida', 95, '202610']);
  const trocada = await editar(env, IBGE, 'meta', 'M1', { ...vinculada, indicador: 'OUTRO_IND' }, 1); // outro indicador: recomeça
  assert.deepEqual([trocada.metas[0].status, 'valor_atual' in trocada.metas[0]], ['pendente', false]);
});

test('sincronizar atualiza o mesmo arquivo e só grava se algo mudou', async () => {
  const env = { BUCKET: bucketFalso() };
  await criar(env, IBGE, 'meta', { ...meta, indicador: 'X1', valor_alvo: 90, sentido: 'maior', prazo: '2026-06-30' }, 1);
  await criar(env, IBGE, 'meta', { ...meta, prazo: '2026-06-30' }, 1);   // manual, com prazo
  const antes = env.BUCKET.gravacoes;
  let doc = await sincronizar(env, IBGE, [{ id: 'M1', valor_atual: 80, competencia: '202605' }], new Date('2026-05-10'));
  assert.deepEqual([doc.metas[0].status, doc.metas[0].valor_atual, doc.metas[0].atualizado_por, doc.metas[1].status], ['em_andamento', 80, null, 'pendente']);
  assert.equal(env.BUCKET.gravacoes, antes + 1);
  await sincronizar(env, IBGE, [{ id: 'M1', valor_atual: 80, competencia: '202605' }], new Date('2026-05-11'));
  assert.equal(env.BUCKET.gravacoes, antes + 1);                          // nada mudou: não regrava
  doc = await sincronizar(env, IBGE, [{ id: 'M1', valor_atual: 80, competencia: '202606' }], new Date('2026-07-01'));
  assert.deepEqual(doc.metas.map(m => m.status), ['nao_atingida', 'nao_atingida']); // prazo vencido (indicador e manual)
  doc = await sincronizar(env, IBGE, [{ id: 'M1', valor_atual: 91, competencia: '202607' }], new Date('2026-07-02'));
  assert.equal(doc.metas[0].status, 'atingida');
  await assert.rejects(sincronizar(env, IBGE, [{ id: 'M1', valor_atual: 'x' }]), e => ehErroMetas(e) && e.message.includes('Valor'));
  await assert.rejects(sincronizar(env, IBGE, [{ id: 'M1', valor_atual: 1, competencia: '2026-07' }]), e => ehErroMetas(e) && e.message.includes('Competência'));
  assert.deepEqual([...env.BUCKET.chaves], [chaveMetas(IBGE)]); // nenhum arquivo novo: só o metas.json
});

test('sincronizar sem nada cadastrado não cria arquivo', async () => {
  const bucket = bucketFalso(), env = { BUCKET: bucket };
  await sincronizar(env, IBGE, []);
  assert.equal(bucket.gravacoes, 0);
  assert.deepEqual((await ler(env, IBGE)).metas, []);
});

test('conflito de gravação: relê e repete; persistente, avisa', async () => {
  const env = { BUCKET: bucketFalso({ conflitos: 2 }) };
  const doc = await criar(env, IBGE, 'problema', problema, 1);
  assert.equal(doc.problemas.length, 1);
  await assert.rejects(criar({ BUCKET: bucketFalso({ conflitos: 9 }) }, IBGE, 'problema', problema, 1), e => ehErroMetas(e) && e.status === 409);
});
