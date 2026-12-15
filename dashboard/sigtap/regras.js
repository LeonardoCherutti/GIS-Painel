// Regras de negócio do módulo SIGTAP: sem React e sem SQL, testadas em scripts/sigtap-regras.test.mjs.
// Dinheiro é sempre inteiro em centavos (como no arquivo do DATASUS: VL_SH, VL_SP e VL_SA vêm em centavos). Somar e multiplicar
// inteiros é exato; a divisão por 100 só acontece na hora de mostrar o valor.

// Instrumentos de registro do simulador. A regra de soma é a do simulador de referência (Portal do Faturamento), que segue a
// forma de cobrança do SIH e do SIA:
//  AIH:  procedimento principal = SH + SP; OPME = SH (a OPME entra na AIH como procedimento especial, registro 04).
//  APAC: procedimento principal = SA;      OPME = SA (a OPME entra na APAC como procedimento secundário, registro 07).
// Procedimentos secundários (e os especiais não-OPME da AIH, como diárias) são opcionais no simulador e valem como o principal:
// AIH = SH + SP; APAC = SA. Incrementos de habilitação NÃO entram na soma.
export const INSTRUMENTOS = {
  AIH: { id: 'AIH', nome: 'AIH', registroPrincipal: '03', registroOpme: '04', registrosSecundario: ['03', '04', '05'], principal: ['vl_sh', 'vl_sp'], opme: 'vl_sh', secundario: ['vl_sh', 'vl_sp'],
    regra: 'Procedimento principal = SH + SP; OPME = SH; secundários = SH + SP' },
  APAC: { id: 'APAC', nome: 'APAC', registroPrincipal: '06', registroOpme: '07', registrosSecundario: ['07'], principal: ['vl_sa'], opme: 'vl_sa', secundario: ['vl_sa'],
    regra: 'Procedimento principal = SA; OPME = SA; secundários = SA' }
};
const ROTULO_COMPONENTE = { vl_sh: 'SH', vl_sp: 'SP', vl_sa: 'SA' };

// Tabelas de domínio que o layout do DATASUS descreve e que não vêm em arquivo próprio.
export const COMPLEXIDADE = { 0: 'Não se aplica', 1: 'Atenção Básica', 2: 'Média complexidade', 3: 'Alta complexidade' };
export const SEXO = { M: 'Masculino', F: 'Feminino', I: 'Ambos', N: 'Não se aplica' };
// TP_COMPATIBILIDADE: o layout oficial descreve 1, 2 e 3; 4 e 5 vêm do enum TipoCompatibilidade do SIGTAP (DATASUS), na mesma ordem.
export const TIPO_COMPATIBILIDADE = { 1: 'Compatível', 2: 'Incompatível / excludente', 3: 'Concomitante', 4: 'Compatível sequencial', 5: 'Obrigatória' };
// Graus de equivalência do mapeamento TUSS x SIGTAP (aba "Tabela_Equivalência" da planilha da ANS).
export const GRAU_TUSS = {
  1: 'Equivalência de significado, tanto léxico quanto conceitual',
  2: 'Equivalência de significado, mas com sinonímia',
  3: 'TUSS tem significado menos específico que o SIGTAP',
  4: 'TUSS tem significado mais específico que o SIGTAP',
  5: 'Não é possível mapeamento'
};
export const NAO_SE_APLICA = 9999; // idade, permanência e tempo de permanência: 9999 é o "não se aplica" do SIGTAP

export const formatarCodigo = c => c && c.length === 10 ? `${c.slice(0, 2)}.${c.slice(2, 4)}.${c.slice(4, 6)}.${c.slice(6, 9)}-${c[9]}` : c ?? '';
export const formatarCid = c => c && c.length === 4 ? `${c.slice(0, 3)}.${c[3]}` : c ?? '';
export const formatarCompetencia = c => c && c.length === 6 ? `${c.slice(4)}/${c.slice(0, 4)}` : c ?? '';
export const somenteDigitos = t => String(t ?? '').replace(/\D/g, '');

const reais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
// Centavos (inteiro) → "R$ 1.575,72". Nulo → travessão (ausência de dado não vira zero).
export function moeda(centavos) {
  if (centavos == null) return '—';
  if (!Number.isSafeInteger(centavos)) throw new Error('Valor monetário precisa ser inteiro em centavos: ' + centavos);
  const sinal = centavos < 0 ? '-' : '', abs = Math.abs(centavos);
  return sinal + reais.format(Math.trunc(abs / 100) + (abs % 100) / 100);
}
// Centésimos de ponto percentual (VL_PERCENTUAL_*: 2000 = 20,00%) → "20,00%".
export const percentual = centesimos => centesimos == null ? '—' : (centesimos / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%';

// Idade no SIGTAP vem em meses. 9999 = não se aplica.
export function idade(meses) {
  if (meses == null) return '—';
  if (meses === NAO_SE_APLICA) return 'Não se aplica';
  if (meses < 12) return `${meses} ${meses === 1 ? 'mês' : 'meses'}`;
  const anos = Math.floor(meses / 12);
  return `${anos} ${anos === 1 ? 'ano' : 'anos'}`;
}
export const quantidadeOuNaoSeAplica = v => v == null ? '—' : v === NAO_SE_APLICA ? 'Não se aplica' : String(v);

function inteiro(v, campo) {
  if (v == null) return null;
  if (!Number.isSafeInteger(v)) throw new Error(`${campo} precisa ser inteiro em centavos (recebido ${v})`);
  return v;
}

// Instrumentos em que o procedimento pode ser principal, pelos registros da tabela (rl_procedimento_registro).
export const instrumentosDoProcedimento = registros => Object.values(INSTRUMENTOS).filter(i => registros.includes(i.registroPrincipal)).map(i => i.id);

// Valor do procedimento principal no instrumento: componentes e total, em centavos.
export function valorPrincipal(procedimento, instrumento) {
  const regra = INSTRUMENTOS[instrumento];
  if (!regra) throw new Error('Instrumento desconhecido: ' + instrumento);
  const componentes = regra.principal.map(campo => ({ componente: ROTULO_COMPONENTE[campo], centavos: inteiro(procedimento[campo], campo) }));
  const faltando = componentes.some(c => c.centavos == null);
  return { componentes, centavos: faltando ? null : componentes.reduce((s, c) => s + c.centavos, 0) };
}

// Valor unitário da OPME no instrumento (SH na AIH, SA na APAC).
export function valorUnitarioOpme(opme, instrumento) {
  const regra = INSTRUMENTOS[instrumento];
  if (!regra) throw new Error('Instrumento desconhecido: ' + instrumento);
  return { componente: ROTULO_COMPONENTE[regra.opme], centavos: inteiro(opme[regra.opme], regra.opme) };
}

// Valor unitário de um procedimento secundário no instrumento: componentes e total em centavos (nulo se faltar algum).
export function valorSecundario(procedimento, instrumento) {
  const regra = INSTRUMENTOS[instrumento];
  if (!regra) throw new Error('Instrumento desconhecido: ' + instrumento);
  const componentes = regra.secundario.map(campo => ({ componente: ROTULO_COMPONENTE[campo], centavos: inteiro(procedimento[campo], campo) }));
  return { componentes, centavos: componentes.some(c => c.centavos == null) ? null : componentes.reduce((t, c) => t + c.centavos, 0) };
}

// Limite de quantidade de uma OPME ou de um secundário no pacote. Duas fontes na tabela:
//  - QT_PERMITIDA da compatibilidade procedimento × OPME (rl_procedimento_compativel), a "Qtd. máx." do simulador de referência;
//  - QT_MAXIMA_EXECUCAO da própria OPME (tb_procedimento).
// Vale o menor limite definido. Zero ou vazio = limite não definido naquela fonte (não se presume limite). Sem nenhum, não há teto.
export function limiteOpme({ qtPermitida, qtMaximaOpme }) {
  const fontes = [];
  if (qtPermitida > 0) fontes.push({ limite: qtPermitida, origem: 'compatibilidade' });
  if (qtMaximaOpme > 0 && qtMaximaOpme !== NAO_SE_APLICA) fontes.push({ limite: qtMaximaOpme, origem: 'OPME' });
  if (!fontes.length) return { limite: null, origem: null };
  const menor = Math.min(...fontes.map(f => f.limite));
  return { limite: menor, origem: fontes.filter(f => f.limite === menor).map(f => f.origem).join(' e ') };
}
export const descreverLimite = ({ limite, origem }) => limite == null ? 'Sem limite definido na tabela'
  : `${limite} (${origem === 'compatibilidade' ? 'quantidade permitida na compatibilidade' : origem === 'OPME' ? 'quantidade máxima da OPME' : 'compatibilidade e OPME'})`;

// Pares de OPMEs que não podem ir juntas (TP_COMPATIBILIDADE 2 entre itens do mesmo registro), menos os pares que
// rl_excecao_compatibilidade libera para este procedimento principal.
export function excludentesAtivos(pares, excecoes, principal) {
  const liberado = new Set(excecoes.filter(e => e.co_procedimento_restricao === principal)
    .map(e => [e.co_procedimento_principal, e.co_procedimento_compativel].sort().join('|')));
  return pares.filter(p => !liberado.has([p.a, p.b].sort().join('|')));
}

// Pacote de faturamento: procedimento principal + OPMEs escolhidas, num instrumento, numa competência.
//  procedimento: linha de tb_procedimento (vl_* em centavos) com `registros` (códigos de rl_procedimento_registro)
//  opmesCompativeis: OPMEs compatíveis com o principal NESTE instrumento: { co_procedimento, no_procedimento, vl_sh, vl_sa,
//                    qt_permitida, qt_maxima_execucao, tp_compatibilidade }
//  selecao: { [código da OPME]: quantidade }
//  excludentes: [{ a, b }] já filtrados por excludentesAtivos; requisitos: [{ de, para }] (OPME `de` exige `para`, tipo 5 entre OPMEs)
// Devolve a memória de cálculo. `valido` falso quando há erro: o total não é apresentado como resultado.
export function calcularPacote({ competencia, procedimento, instrumento, opmesCompativeis = [], secundariosCompativeis = [], selecao = {}, excludentes = [], requisitos = [] }) {
  const erros = [], avisos = [];
  if (!competencia) erros.push('A simulação precisa de uma competência definida.');
  const regra = INSTRUMENTOS[instrumento];
  if (!regra) return { valido: false, erros: ['Escolha o instrumento de registro (AIH ou APAC).'], avisos, itens: [] };
  if (!procedimento) return { valido: false, erros: ['Escolha o procedimento principal.'], avisos, itens: [] };
  if (!(procedimento.registros || []).includes(regra.registroPrincipal))
    erros.push(`O procedimento ${formatarCodigo(procedimento.co_procedimento)} não tem ${regra.nome} como instrumento de registro principal na tabela.`);
  const principal = { ...valorPrincipal(procedimento, instrumento), codigo: procedimento.co_procedimento, nome: procedimento.no_procedimento };
  if (principal.centavos == null) erros.push('O procedimento principal não tem valor na tabela para este instrumento.');

  // OPME e secundário compartilham a seleção (códigos nunca coincidem: OPME é do grupo 07, secundário não é).
  const porCodigo = new Map([...secundariosCompativeis.map(o => [o.co_procedimento, { ...o, tipo: 'secundario' }]),
    ...opmesCompativeis.map(o => [o.co_procedimento, { ...o, tipo: 'opme' }])]);
  const itens = [];
  for (const [codigo, quantidade] of Object.entries(selecao)) {
    const opme = porCodigo.get(codigo), secundario = opme?.tipo === 'secundario';
    const limite = opme ? limiteOpme({ qtPermitida: opme.qt_permitida, qtMaximaOpme: opme.qt_maxima_execucao }) : { limite: null, origem: null };
    const item = { codigo, nome: opme?.no_procedimento ?? codigo, quantidade, ...limite, tipo: opme?.tipo ?? 'opme',
      componente: secundario ? regra.secundario.map(c => ROTULO_COMPONENTE[c]).join(' + ') : ROTULO_COMPONENTE[regra.opme], unitario: null, total: null, erros: [] };
    if (!opme) item.erros.push(`Não é compatível com o procedimento principal na ${regra.nome}.`);
    if (!Number.isSafeInteger(quantidade) || quantidade < 1) item.erros.push('A quantidade precisa ser um número inteiro maior que zero.');
    else if (limite.limite != null && quantidade > limite.limite) item.erros.push(`Quantidade acima do limite da tabela (${limite.limite}).`);
    if (opme) {
      item.unitario = secundario ? valorSecundario(opme, instrumento).centavos : valorUnitarioOpme(opme, instrumento).centavos;
      if (item.unitario == null) item.erros.push('Sem valor na tabela para este instrumento.');
      else if (!item.erros.length) item.total = item.unitario * quantidade;
    }
    erros.push(...item.erros.map(e => `${formatarCodigo(codigo)}: ${e}`));
    itens.push(item);
  }
  const escolhidos = new Set(itens.map(i => i.codigo));
  for (const { a, b } of excludentes) if (escolhidos.has(a) && escolhidos.has(b))
    erros.push(`${formatarCodigo(a)} e ${formatarCodigo(b)} são excludentes na tabela (não podem ser registrados juntos).`);
  for (const { de, para } of requisitos) if (escolhidos.has(de) && !escolhidos.has(para))
    avisos.push(`${formatarCodigo(de)} exige ${formatarCodigo(para)} na tabela (compatibilidade obrigatória).`);
  for (const o of [...opmesCompativeis, ...secundariosCompativeis]) if (String(o.tp_compatibilidade) === '5' && !escolhidos.has(o.co_procedimento))
    avisos.push(`A tabela marca ${formatarCodigo(o.co_procedimento)} (${o.no_procedimento}) como obrigatória para este procedimento.`);

  const valido = erros.length === 0;
  const soma = tipo => valido ? itens.filter(i => i.tipo === tipo).reduce((s, i) => s + i.total, 0) : null;
  const totalOpme = soma('opme'), totalSecundarios = soma('secundario');
  return { valido, erros, avisos, competencia, instrumento, regra: regra.regra, principal, itens, totalOpme, totalSecundarios,
    total: valido ? principal.centavos + totalOpme + totalSecundarios : null };
}

// Quantidade digitada → inteiro dentro de [1, limite]. Usado pela interface para não aceitar valor acima do limite.
export function ajustarQuantidade(valor, limite) {
  const n = Math.trunc(Number(valor));
  if (!Number.isFinite(n) || n < 1) return 1;
  return limite != null && n > limite ? limite : n;
}

// Texto livre da busca → o que ele pode ser. A busca geral consulta todas as categorias; isto só ordena e destaca.
export function interpretarBusca(texto) {
  const t = String(texto ?? '').trim();
  const digitos = somenteDigitos(t);
  return {
    texto: t,
    codigoSigtap: /^[\d.\-\s]+$/.test(t) && digitos.length >= 2 && digitos.length <= 10 ? digitos : null,
    cid: /^[A-Za-z]\d{1,2}(\.?\d)?$/.test(t) ? t.replace('.', '').toUpperCase() : null,
    tuss: /^\d{8}$/.test(digitos) && /^[\d.\-\s]+$/.test(t) ? digitos : null
  };
}
