// Teste de fumaça do módulo SIGTAP: executa todas as consultas no DuckDB nativo sobre os Parquets tratados pelo Pipelines
// e confere valores conhecidos da tabela oficial (competência 11/2026) e o cálculo do simulador com dados reais.
//   node scripts/fumaca-sigtap.mjs [pasta com os Parquets]   (padrão: G:/Meu Drive/TABWIN/Dados-SUS/tratados/sigtap/nacional)
import { DuckDBInstance } from '@duckdb/node-api';
import { existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import * as Q from '../dashboard/sigtap/consultas.js';
import { calcularPacote, excludentesAtivos, INSTRUMENTOS } from '../dashboard/sigtap/regras.js';

const pasta = (process.argv[2] || 'G:/Meu Drive/TABWIN/Dados-SUS/tratados/sigtap/nacional').replaceAll(String.fromCharCode(92), '/');
const con = await (await DuckDBInstance.create(':memory:')).connect();
for (const t of Q.TABELAS_SIGTAP) {
  const arquivo = `${pasta}/${t}.parquet`;
  if (!existsSync(arquivo)) { console.log('ERRO tabela ausente:', arquivo); process.exit(1); }
  await con.run(`CREATE VIEW ${t} AS SELECT * FROM read_parquet('${arquivo}')`);
}
// Mesma conversão do navegador (arrow-numeros.js): BIGINT vira Number.
const ler = async ({ sql, parametros }) => (await con.runAndReadAll(sql, parametros)).getRowObjectsJS()
  .map(l => Object.fromEntries(Object.entries(l).map(([k, v]) => [k, typeof v === 'bigint' ? Number(v) : v])));
let erros = 0;
async function rodar(rotulo, consultas) {
  const r = {};
  for (const [nome, c] of Object.entries(consultas)) {
    try { r[nome] = await ler(c); console.log(`ok   ${rotulo}.${nome}: ${r[nome].length} linha(s)`); }
    catch (e) { erros++; console.log(`ERRO ${rotulo}.${nome}: ${e.message.split('\n')[0]}`); }
  }
  return r;
}
function conferir(rotulo, fn) { try { fn(); console.log('ok   confere: ' + rotulo); } catch (e) { erros++; console.log('ERRO confere: ' + rotulo + ' — ' + e.message.split('\n')[0]); } }

const v = await rodar('versao', { versao: Q.versao() });
console.log('     competência', v.versao?.[0]?.competencia);
const opc = await rodar('opcoes', Q.opcoes());
conferir('9 grupos', () => assert.equal(opc.grupos.length, 9));

const busca = await rodar('busca', Q.buscaGeral('angioplastia coronariana'));
conferir('busca por nome acha 0406030014', () => assert.ok(busca.procedimentos.some(p => p.co_procedimento === '0406030014')));
const buscaCod = await rodar('busca código', Q.buscaGeral('04.06.03.001-4'));
conferir('busca por código', () => assert.equal(buscaCod.procedimentos[0]?.co_procedimento, '0406030014'));
const buscaCid = await rodar('busca CID', Q.buscaGeral('I20.0'));
conferir('busca CID I20.0', () => assert.equal(buscaCid.cids[0]?.co_cid, 'I200'));
const buscaTuss = await rodar('busca TUSS', Q.buscaGeral('30912040'));
conferir('busca TUSS', () => assert.equal(buscaTuss.tuss[0]?.co_tuss, '30912040'));
await rodar('busca acento', Q.buscaGeral('cirurgia cardíaca'));

const todos = await rodar('procedimentos', Q.procedimentos({}));
conferir('5068 procedimentos', () => assert.equal(todos.lista.length, 5068));
const filtrados = await rodar('procedimentos+filtros', Q.procedimentos({ texto: 'angioplastia', grupo: '04', complexidade: '3', modalidade: '02', registro: '03', financiamento: '06' }));
conferir('filtros combinados', () => assert.ok(filtrados.lista.some(p => p.co_procedimento === '0406030014')));
await rodar('procedimentos+forma', Q.procedimentos({ forma: '040603' }));

const d = await rodar('detalhe', Q.procedimento('0406030014'));
const p = d.base[0];
conferir('valores 0406030014 (SH 988,48; SP 587,24; SA 1.081,48)', () => assert.deepEqual([p.vl_sh, p.vl_sp, p.vl_sa], [98848, 58724, 108148]));
conferir('instrumentos AIH e APAC', () => assert.equal(p.registros, '03,06'));
conferir('26 CIDs', () => assert.equal(d.cids.length, 26));
conferir('2 CBOs', () => assert.equal(d.ocupacoes.length, 2));
conferir('3 incrementos 2701/2702/2703', () => assert.deepEqual(d.incrementos.map(i => i.co_habilitacao), ['2701', '2702', '2703']));
conferir('atributos 001 004 006 049 051 052', () => assert.deepEqual(d.atributos.map(a => a.co_detalhe), ['001', '004', '006', '049', '051', '052']));
conferir('9 OPMEs na compatibilidade (5 AIH + 4 APAC)', () => assert.equal(d.compativeis.filter(c => c.opme).length, 9));
conferir('TUSS 30912040 grau 4', () => assert.equal(d.tuss[0]?.grau_equivalencia, 4));
const opmeDet = await rodar('detalhe OPME', Q.procedimento('0702040088'));
conferir('OPME usada por principais', () => assert.ok(opmeDet.usadoEm.some(u => u.co_procedimento === '0406030014')));

const sb = await rodar('simulador busca', Q.simuladorBusca('angioplastia'));
conferir('simulador acha angioplastia com AIH e APAC', () => { const a = sb.lista.find(x => x.co_procedimento === '0406030014'); assert.ok(a?.aih && a?.apac); });
await rodar('simulador busca vazia', Q.simuladorBusca(''));
const s = await rodar('simulador', Q.simulador('0406030014'));
const base = { ...s.base[0], registros: s.base[0].registros.split(',') };
for (const instrumento of ['AIH', 'APAC']) {
  const opmes = s.opmes.filter(o => o.instrumento === instrumento);
  const reg = INSTRUMENTOS[instrumento].registroOpme;
  const exc = excludentesAtivos(s.excludentes.filter(x => x.registro === reg), s.excecoes, base.co_procedimento);
  const selecao = Object.fromEntries(opmes.filter(o => o.co_procedimento !== '0702050342').map(o => [o.co_procedimento, 1]));
  const r = calcularPacote({ competencia: v.versao[0].competencia, procedimento: base, instrumento, opmesCompativeis: opmes, selecao, excludentes: exc });
  conferir(`pacote ${instrumento} com ${opmes.length - 1} OPMEs`, () => assert.equal(r.valido, true, r.erros.join('; ')));
  console.log(`     ${instrumento}: principal ${r.principal.centavos} + OPME ${r.totalOpme} = ${r.total}`);
}
const sec = s.secundarios.filter(o => o.instrumento === 'AIH');
conferir('0406030014 tem secundários na AIH, sem OPME entre eles', () => assert.ok(sec.every(o => !o.co_procedimento.startsWith('07'))));
const sx = await rodar('simulador 0415020069', Q.simulador('0415020069'));
conferir('0415020069 (procedimento com muitos secundários) lista secundários e calcula SH+SP', () => {
  const lista = sx.secundarios.filter(o => o.instrumento === 'AIH');
  assert.ok(lista.length > 100, String(lista.length));
  const um = lista.find(o => o.vl_sh != null && o.vl_sp != null);
  const bx = { ...sx.base[0], registros: sx.base[0].registros.split(',') };
  const r = calcularPacote({ competencia: v.versao[0].competencia, procedimento: bx, instrumento: 'AIH', secundariosCompativeis: [um], selecao: { [um.co_procedimento]: 1 } });
  assert.equal(r.totalSecundarios, um.vl_sh + um.vl_sp);
});
conferir('excludente CVC × introdutor na AIH', () => assert.ok(s.excludentes.some(x => x.a === '0702040150' && x.b === '0702050342' && x.registro === '04')));
const s2 = await rodar('simulador 0303010037', Q.simulador('0303010037'));
conferir('exceção libera o par para 0303010037', () => assert.equal(excludentesAtivos(s2.excludentes.filter(x => x.registro === '04'), s2.excecoes, '0303010037').length, 0));

const cb = await rodar('cid busca', Q.cidBusca('angina'));
conferir('busca CID por descrição', () => assert.ok(cb.lista.some(x => x.co_cid === 'I200')));
await rodar('cid busca vazia', Q.cidBusca(''));
const c = await rodar('cid', Q.cid('I200'));
conferir('I20.0 aceito por 15 procedimentos (igual ao portal)', () => assert.equal(c.procedimentos.length, 15));
const ob = await rodar('opme busca', Q.opmeBusca('cateter balao'));
conferir('OPME busca', () => assert.ok(ob.lista.some(x => x.co_procedimento === '0702040088')));
await rodar('opme todas', Q.opmeBusca(''));
const ocb = await rodar('cbo busca', Q.ocupacaoBusca('cardiologista'));
conferir('CBO busca', () => assert.ok(ocb.lista.some(x => x.co_ocupacao === '225120')));
await rodar('cbo', Q.procedimentosDaOcupacao('225120'));
const hb = await rodar('habilitação busca', Q.habilitacaoBusca('cardiovascular'));
conferir('habilitação busca', () => assert.ok(hb.lista.some(x => x.co_habilitacao === '0801')));
await rodar('habilitação', Q.habilitacao('2701'));
const g = await rodar('grupos', Q.grupos());
conferir('árvore soma 5068', () => assert.equal(g.arvore.reduce((s, x) => s + x.n, 0), 5068));
await rodar('forma', Q.procedimentosDaForma('040603'));
const tb = await rodar('tuss busca', Q.tussBusca('angioplastia'));
conferir('TUSS por descrição', () => assert.ok(tb.lista.length > 0));
await rodar('tuss código SIGTAP', Q.tussBusca('0406030014'));
await rodar('tuss tudo', Q.tussBusca(''));

console.log(erros ? `\n${erros} problema(s)` : '\nTodas as consultas executaram e os valores conferem.');
process.exit(erros ? 1 : 0);
