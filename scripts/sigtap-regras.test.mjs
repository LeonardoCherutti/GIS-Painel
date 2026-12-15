// Testes das regras do simulador SIGTAP (node --test scripts/sigtap-regras.test.mjs ou npm run test:sigtap).
// Casos reais da Tabela Unificada, competência 11/2026 (TabelaUnificada_202611_v2612081052.zip), conferidos com o
// Portal do Faturamento: 04.06.03.001-4 ANGIOPLASTIA CORONARIANA, SH R$ 988,48, SP R$ 587,24, SA R$ 1.081,48.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  calcularPacote, valorPrincipal, valorUnitarioOpme, limiteOpme, excludentesAtivos, instrumentosDoProcedimento, moeda, percentual,
  idade, ajustarQuantidade, interpretarBusca, formatarCodigo, TIPO_COMPATIBILIDADE
} from '../dashboard/sigtap/regras.js';

const COMP = '202611';
const ANGIOPLASTIA = { co_procedimento: '0406030014', no_procedimento: 'ANGIOPLASTIA CORONARIANA', vl_sh: 98848, vl_sp: 58724, vl_sa: 108148, registros: ['03', '06'] };
const opme = (co, no, vl_sh, vl_sa, qt_permitida, qt_maxima_execucao, tp = '1') => ({ co_procedimento: co, no_procedimento: no, vl_sh, vl_sa, qt_permitida, qt_maxima_execucao, tp_compatibilidade: tp });
// OPMEs compatíveis por instrumento (rl_procedimento_compativel: 03→04 na AIH, 06→07 na APAC).
const OPME_AIH = [
  opme('0702040088', 'CATETER BALAO P/ ANGIOPLASTIA TRANSLUMINAL PERCUTANEA', 50000, 50000, 1, 2),
  opme('0702040134', 'CATETER GUIA P/ ANGIOPLASTIA TRANSLUMINAL PERCUTANEA', 19545, 19545, 1, 2),
  opme('0702040150', 'CATETER VENOSO CENTRAL DUPLO LUMEN', 11989, 9748, 1, 2),
  opme('0702040380', 'FIO GUIA DIRIGIVEL PARA ANGIOPLASTIA', 24038, 19545, 1, 2),
  opme('0702050342', 'INTRODUTOR VALVULADO', 9748, 9748, 1, 3)
];
const OPME_APAC = [
  opme('0702040088', 'CATETER BALAO P/ ANGIOPLASTIA TRANSLUMINAL PERCUTANEA', 50000, 50000, 1, 2),
  opme('0702040134', 'CATETER GUIA P/ ANGIOPLASTIA TRANSLUMINAL PERCUTANEA', 19545, 19545, 1, 2),
  opme('0702040150', 'CATETER VENOSO CENTRAL DUPLO LUMEN', 11989, 9748, 1, 2),
  opme('0702050342', 'INTRODUTOR VALVULADO', 9748, 9748, 0, 3)
];
const base = { competencia: COMP, procedimento: ANGIOPLASTIA };

test('AIH: principal = SH + SP (R$ 1.575,72, igual ao portal de referência)', () => {
  const v = valorPrincipal(ANGIOPLASTIA, 'AIH');
  assert.equal(v.centavos, 157572);
  assert.deepEqual(v.componentes.map(c => c.componente), ['SH', 'SP']);
  assert.equal(moeda(v.centavos), 'R$\u00a01.575,72');
});

test('APAC: principal = SA (R$ 1.081,48), sem SH nem SP', () => {
  const v = valorPrincipal(ANGIOPLASTIA, 'APAC');
  assert.equal(v.centavos, 108148);
  assert.deepEqual(v.componentes.map(c => c.componente), ['SA']);
});

test('OPME: SH na AIH e SA na APAC, nunca o mesmo campo para os dois', () => {
  const cvc = OPME_AIH[2];
  assert.equal(valorUnitarioOpme(cvc, 'AIH').centavos, 11989);
  assert.equal(valorUnitarioOpme(cvc, 'APAC').centavos, 9748);
});

test('pacote AIH com várias OPMEs: só o item acima do limite é apontado', () => {
  const r = calcularPacote({ ...base, instrumento: 'AIH', opmesCompativeis: OPME_AIH,
    selecao: { '0702040088': 1, '0702040134': 1, '0702050342': 2 } });
  assert.equal(r.valido, false);
  // introdutor: compatibilidade permite 1, a OPME permite 3 → vale 1
  const introdutor = r.itens.find(i => i.codigo === '0702050342');
  assert.equal(introdutor.limite, 1);
  assert.equal(introdutor.origem, 'compatibilidade');
  assert.equal(r.itens.filter(i => i.erros.length).length, 1);
  assert.equal(r.itens.find(i => i.codigo === '0702040088').total, 50000);
});

test('pacote AIH: quantidade acima do limite é recusada e o total não sai', () => {
  const r = calcularPacote({ ...base, instrumento: 'AIH', opmesCompativeis: OPME_AIH, selecao: { '0702040088': 2 } });
  assert.equal(r.valido, false);
  assert.equal(r.total, null);
  assert.match(r.erros[0], /acima do limite da tabela \(1\)/);
});

test('pacote AIH dentro dos limites: total = principal + Σ(SH × qtd)', () => {
  const r = calcularPacote({ ...base, instrumento: 'AIH', opmesCompativeis: OPME_AIH,
    selecao: { '0702040088': 1, '0702040134': 1, '0702040380': 1 } });
  assert.equal(r.valido, true, r.erros.join('; '));
  assert.equal(r.totalOpme, 50000 + 19545 + 24038);
  assert.equal(r.total, 157572 + 93583);
  assert.equal(moeda(r.total), 'R$\u00a02.511,55');
});

test('pacote APAC: total = SA + Σ(SA × qtd); mesmo item tem valor diferente da AIH', () => {
  const r = calcularPacote({ ...base, instrumento: 'APAC', opmesCompativeis: OPME_APAC, selecao: { '0702040150': 1, '0702050342': 2 } });
  assert.equal(r.valido, true, r.erros.join('; '));
  assert.equal(r.itens.find(i => i.codigo === '0702040150').unitario, 9748); // na AIH seria 11989
  assert.equal(r.total, 108148 + 9748 + 2 * 9748);
});

test('qt_permitida 0 não vira limite: vale a quantidade máxima da OPME (3)', () => {
  assert.deepEqual(limiteOpme({ qtPermitida: 0, qtMaximaOpme: 3 }), { limite: 3, origem: 'OPME' });
  const r = calcularPacote({ ...base, instrumento: 'APAC', opmesCompativeis: OPME_APAC, selecao: { '0702050342': 4 } });
  assert.equal(r.valido, false);
});

test('sem nenhum limite definido não se presume teto', () => {
  assert.deepEqual(limiteOpme({ qtPermitida: 0, qtMaximaOpme: 0 }), { limite: null, origem: null });
  assert.deepEqual(limiteOpme({ qtPermitida: null, qtMaximaOpme: 9999 }), { limite: null, origem: null });
  const semLimite = [opme('0702999999', 'OPME HIPOTETICA DE TESTE', 100, 100, 0, 0)];
  const r = calcularPacote({ ...base, instrumento: 'AIH', opmesCompativeis: semLimite, selecao: { '0702999999': 40 } });
  assert.equal(r.valido, true);
  assert.equal(r.total, 157572 + 4000);
});

test('limite mais restritivo entre compatibilidade e OPME', () => {
  assert.deepEqual(limiteOpme({ qtPermitida: 10, qtMaximaOpme: 6 }), { limite: 6, origem: 'OPME' });
  assert.deepEqual(limiteOpme({ qtPermitida: 2, qtMaximaOpme: 2 }), { limite: 2, origem: 'compatibilidade e OPME' });
});

test('OPME sem compatibilidade no instrumento é recusada (fio guia só existe na AIH)', () => {
  const r = calcularPacote({ ...base, instrumento: 'APAC', opmesCompativeis: OPME_APAC, selecao: { '0702040380': 1 } });
  assert.equal(r.valido, false);
  assert.match(r.erros[0], /Não é compatível com o procedimento principal na APAC/);
});

test('procedimento sem o instrumento como registro principal é recusado', () => {
  const soAih = { ...ANGIOPLASTIA, registros: ['03'] };
  const r = calcularPacote({ competencia: COMP, procedimento: soAih, instrumento: 'APAC', opmesCompativeis: [], selecao: {} });
  assert.equal(r.valido, false);
  assert.deepEqual(instrumentosDoProcedimento(['03', '06']), ['AIH', 'APAC']);
  assert.deepEqual(instrumentosDoProcedimento(['01', '02']), []);
});

test('simulação sem competência é recusada', () => {
  const r = calcularPacote({ procedimento: ANGIOPLASTIA, instrumento: 'AIH', opmesCompativeis: OPME_AIH, selecao: {} });
  assert.equal(r.valido, false);
});

test('OPMEs excludentes (tipo 2) não entram juntas; exceção por procedimento libera o par', () => {
  const pares = [{ a: '0702040150', b: '0702050342' }];
  const excecoes = [{ co_procedimento_restricao: '0303010037', co_procedimento_principal: '0702040150', co_procedimento_compativel: '0702050342' }];
  assert.deepEqual(excludentesAtivos(pares, excecoes, '0406030014'), pares);
  assert.deepEqual(excludentesAtivos(pares, excecoes, '0303010037'), []);
  const r = calcularPacote({ ...base, instrumento: 'AIH', opmesCompativeis: OPME_AIH, selecao: { '0702040150': 1, '0702050342': 1 },
    excludentes: excludentesAtivos(pares, excecoes, '0406030014') });
  assert.equal(r.valido, false);
  assert.match(r.erros.at(-1), /excludentes/);
});

test('OPME obrigatória (tipo 5) gera aviso, sem entrar sozinha na soma', () => {
  const lista = [...OPME_AIH.slice(0, 1), opme('0702050814', 'OPME OBRIGATORIA', 1000, 1000, 1, 1, '5')];
  const r = calcularPacote({ ...base, instrumento: 'AIH', opmesCompativeis: lista, selecao: { '0702040088': 1 } });
  assert.equal(r.valido, true);
  assert.equal(r.total, 157572 + 50000);
  assert.match(r.avisos[0], /obrigatória/);
});

test('valores não inteiros (ponto flutuante) são rejeitados', () => {
  assert.throws(() => valorPrincipal({ vl_sh: 988.48, vl_sp: 0 }, 'AIH'), /inteiro em centavos/);
  assert.throws(() => moeda(0.1 + 0.2), /inteiro em centavos/);
});

test('formatações', () => {
  assert.equal(formatarCodigo('0406030014'), '04.06.03.001-4');
  assert.equal(percentual(2000), '20,00%');
  assert.equal(idade(1571), '130 anos');
  assert.equal(idade(0), '0 meses');
  assert.equal(idade(9999), 'Não se aplica');
  assert.equal(moeda(null), '—');
  assert.equal(moeda(5), 'R$\u00a00,05');
  assert.equal(TIPO_COMPATIBILIDADE[4], 'Compatível sequencial');
});

test('quantidade digitada fica entre 1 e o limite', () => {
  assert.equal(ajustarQuantidade('5', 2), 2);
  assert.equal(ajustarQuantidade('0', 2), 1);
  assert.equal(ajustarQuantidade('abc', null), 1);
  assert.equal(ajustarQuantidade('40', null), 40);
});

test('busca reconhece código SIGTAP, CID e TUSS', () => {
  assert.equal(interpretarBusca('04.06.03.001-4').codigoSigtap, '0406030014');
  assert.equal(interpretarBusca('I20.0').cid, 'I200');
  assert.equal(interpretarBusca('30912040').tuss, '30912040');
  assert.equal(interpretarBusca('angioplastia').codigoSigtap, null);
});

// ---- Procedimentos secundários: AIH = SH + SP, APAC = SA; entram no total ao lado das OPMEs.
const SEC = (co, no, vl_sh, vl_sp, vl_sa, qt_permitida, qt_maxima_execucao, tp = '1') => ({ co_procedimento: co, no_procedimento: no, vl_sh, vl_sp, vl_sa, qt_permitida, qt_maxima_execucao, tp_compatibilidade: tp });
const DIARIA = SEC('0802010083', 'DIARIA DE UTI', 10000, 5000, 0, 10, 9999);

test('secundário na AIH vale SH + SP e entra no total', () => {
  const r = calcularPacote({ ...base, instrumento: 'AIH', opmesCompativeis: OPME_AIH, secundariosCompativeis: [DIARIA], selecao: { '0702040150': 1, '0802010083': 3 } });
  assert.equal(r.valido, true, r.erros.join('; '));
  assert.equal(r.totalSecundarios, 3 * 15000);
  assert.equal(r.totalOpme, 11989);
  assert.equal(r.total, 157572 + 11989 + 45000);
  assert.equal(r.itens.find(i => i.tipo === 'secundario').componente, 'SH + SP');
});

test('secundário na APAC vale só SA', () => {
  const sec = SEC('0301010072', 'CONSULTA', 0, 0, 1000, 2, 9999);
  const r = calcularPacote({ ...base, instrumento: 'APAC', secundariosCompativeis: [sec], selecao: { '0301010072': 2 } });
  assert.equal(r.total, 108148 + 2000);
});

test('secundário acima do limite da compatibilidade invalida o pacote', () => {
  const r = calcularPacote({ ...base, instrumento: 'AIH', secundariosCompativeis: [DIARIA], selecao: { '0802010083': 11 } });
  assert.equal(r.valido, false);
  assert.match(r.erros.join(' '), /acima do limite da tabela \(10\)/);
  assert.equal(r.total, null);
});

test('secundários excludentes entre si invalidam o pacote', () => {
  const b = SEC('0802010091', 'OUTRA DIARIA', 20000, 0, 0, 1, 9999);
  const r = calcularPacote({ ...base, instrumento: 'AIH', secundariosCompativeis: [DIARIA, b], selecao: { '0802010083': 1, '0802010091': 1 }, excludentes: [{ a: '0802010083', b: '0802010091' }] });
  assert.equal(r.valido, false);
  assert.match(r.erros.join(' '), /excludentes/);
});

test('sem secundários o total não muda', () => {
  const r = calcularPacote({ ...base, instrumento: 'AIH', opmesCompativeis: OPME_AIH, selecao: {} });
  assert.equal(r.totalSecundarios, 0);
  assert.equal(r.total, 157572);
});
