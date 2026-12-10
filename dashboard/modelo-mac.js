// Consultas do estudo MAC sobre os Parquets do modelo (R2: mac/<ibge6>/, arquivos powerbi_typed/NNN.parquet).
// Fonte da regra: documentação do modelo semântico do estudo MAC (medidas, hospitalar e validação).
// Convenções reproduzidas:
//  - Estabelecimentos[CNES] filtra todos os fatos e o cadastro CNES (SIA por CODUNI, SIH por CNES, SIH_SP por SP_CNES).
//  - Calendario[Date] filtra SIH, SIH_RJ e SIH_SP pela Competência (sem limite fixo de datas: vale o período que existe nos dados). NÃO filtra o SIA (que usa MVM) nem ✓ SIA + SIH (usa Ano).
//  - ✓ SIH_SP ↔ ✓ SIH é muitos-para-muitos por Competência: filtros do SIH chegam ao SP como "mesmas competências", não "mesmas AIH".
//  - Comparar A filtra SIA_Comparativo e ✓ SIH_Comparativo; Comparar B filtra ✓ SIA e ✓ SIH.
//  - Medida que devolve vazio some do gráfico (BLANK); DIVIDE sem alternativa devolve vazio.
//  - Seleções salvas do template (ano/mês) são do arquivo de exemplo: aqui começam no último período com dado.
import { onde, consulta, emLista } from './sql.js';

// Nome da tabela no modelo → apelido SQL (os nomes originais têm símbolos e acentos).
export const TABELAS_MAC = {
  '✓ CNES_Leitos': 'cnes_leitos', '✓ CNES_Estrutura': 'cnes_estrutura', '✓ CNES_Convênios': 'cnes_convenios', '✓ CNES_ServClass': 'cnes_servclass',
  '✓ CNES_Habilitações': 'cnes_habilitacoes', '✓ CNES_Especialidades': 'cnes_especialidades', 'Informações CNES': 'info_cnes', 'Estabelecimentos': 'estab',
  'Comparar A': 'comp_a', 'Comparar B': 'comp_b', 'SIA_Comparativo': 'sia_comp', '✓ SIH_Comparativo': 'sih_comp', 'tbMunicipioCNES': 'mun_cnes',
  'tbMunicipioSIA': 'mun_sia', 'MunicipioSIH': 'mun_sih', '✓ SIA': 'sia', 'LegendaCBO': 'legenda_cbo', 'LegendaCaráterAtend': 'carater_atend',
  'rl_SIH_Proced': 'proc', 'rl_SIH_Grupo': 'grupo', 'rl_SIH_SubGrup': 'subgrupo', 'rl_SIA_Proced': 'sia_proc', 'rl_SIA_Grupo': 'sia_grupo',
  'rl_SIA_SubGrupo': 'sia_subgrupo', '✓ SIH': 'sih', '✓ SIA + SIH': 'sia_sih', '✓ SIH_RJ': 'sih_rj', 'HistReproc': 'hist_reproc', '✓ SIH_SP': 'sih_sp',
  'rl_CaraterIntern': 'carater_intern', 'rl_LeitoEspec': 'leito_espec', 'rl_Complexidade': 'complexidade'
};
// Municípios sem a tabela de reprocessamento (modelo mais antigo) ficam com ela vazia: resultado válido.
export const OPCIONAIS_MAC = {
  'HistReproc': `SELECT NULL::VARCHAR AS CNES, NULL::VARCHAR AS AIH, NULL::VARCHAR AS CO_ERRO, NULL::VARCHAR AS Desc_ERRO, NULL::TIMESTAMP AS "Mês da rejeição",
    NULL::TIMESTAMP AS "Mês da aprovação", NULL::TIMESTAMP AS "Data de alta", NULL::TIMESTAMP AS "Mês da alta", NULL::VARCHAR AS "Mês da alta (texto)",
    NULL::VARCHAR AS "Procedimento realizado", NULL::VARCHAR AS "Situação geral", NULL::DOUBLE AS "Valor rejeitado", NULL::DOUBLE AS "Valor aprovado",
    NULL::DOUBLE AS "Diferença", NULL::INTEGER AS "Primeira ocorrência" WHERE false`
};
// Colunas que municípios mais antigos não trazem: entram vazias para as consultas não quebrarem.
// DOCORIG (documento de origem do SIA: I = BPA individualizado, C = BPA consolidado, P = APAC) vem nas coletas novas.
export const COLUNAS_MAC = { '✓ SIA': { DOCORIG: 'VARCHAR' }, '✓ SIH_RJ': { GrupoProc: 'VARCHAR', SubGrupoProc: 'VARCHAR', COMPLEX: 'VARCHAR', RESOLUTIVIDADE_CID: 'VARCHAR' } };

export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const rotuloMes = chave => { // 'YYYY-MM' → 'jan/2025'; 'YYYY' → '2025'
  if (!chave || chave.length < 7) return chave;
  return MESES[Number(chave.slice(5, 7)) - 1].slice(0, 3) + '/' + chave.slice(0, 4);
};

export const inicialMAC = {
  unidades: [], tipoUnidade: [], especialidadeSel: [], ano: [], carater: [], leito: [], complexidade: [], resolutividade: [], tipoProducao: [], municipio: [], procedimento: [],
  anoFat: [], mesFat: [], anoSaida: [], mesSaida: [], anoA: [], anoB: [], unidadesA: [], tipoUnidadeA: [], unidadesB: [], tipoUnidadeB: [],
  anoCmpt: [], mesAlta: [], erro: [], gran: 'ano', pagina: 1,
  // Filtros cruzados (clique nos gráficos).
  periodoSel: [], estabSel: [], procSel: [], siaProcSel: [], cboSel: [], sexoSel: [], municipioSel: [], spProcSel: [],
  // Navegação entre níveis das hierarquias (descer filtra a tela pelo grupo/subgrupo/UF/tipo escolhido).
  bpaC: [], siaGrupoSel: [], siaSubSel: [], procGrupoSel: [], procSubSel: [], spGrupoSel: [], spSubSel: [], ufSel: [], tipoSel: []
};
// Retira filtros cruzados de uma consulta: o gráfico que originou a seleção continua mostrando todas as categorias (com a escolhida em evidência).
const sem = (f, chaves) => chaves.length ? { ...f, ...Object.fromEntries(chaves.map(k => [k, []])) } : f;

// Construtor de WHERE com parâmetros.
class Q {
  constructor() { this.t = []; this.v = []; }
  add(termo, ...valores) { if (termo) { this.t.push(termo); this.v.push(...valores); } return this; }
  em(expr, lista) { if (lista?.length) { const l = emLista(lista); this.add(`${expr} IN (${l.sql})`, ...l.valores); } return this; }
  get sql() { return this.t.length ? ' WHERE ' + this.t.join(' AND ') : ''; }
  get e() { return this.t.length ? ' AND ' + this.t.join(' AND ') : ''; }
  get vazio() { return !this.t.length; }
}
const anos = lista => (lista || []).map(Number);
const marcas = lista => lista.map(() => '?').join(',');
// col IN (SELECT chave FROM tabela WHERE descricao IN (...)): filtro por descrição através da tabela de legenda.
const porDescricao = (q, col, tabela, chave, descricao, lista) => { if (!lista?.length) return q; const l = emLista(lista); return q.add(`${col} IN (SELECT ${chave} FROM ${tabela} WHERE ${descricao} IN (${l.sql}))`, ...l.valores); };
// Período clicado no eixo do tempo: 'AAAA' (visão anual) ou 'AAAA-MM' (visão mensal).
function porPeriodo(q, col, lista) {
  if (!lista?.length) return q;
  const a = lista.filter(x => String(x).length === 4).map(Number), m = lista.filter(x => String(x).length > 4);
  const termos = [...(a.length ? [`year(${col}) IN (${marcas(a)})`] : []), ...(m.length ? [`strftime(${col}, '%Y-%m') IN (${marcas(m)})`] : [])];
  return q.add('(' + termos.join(' OR ') + ')', ...a, ...m);
}

// Estabelecimentos[CNES] → fato.
function estab(q, col, f, unidades = f.unidades, tipo = f.tipoUnidade, tabela = 'estab') {
  if (unidades?.length || tipo?.length) {
    const w = onde([], ['Estabelecimento', unidades], ['"Tipo de unidade"', tipo]);
    q.add(`${col} IN (SELECT CNES FROM ${tabela}${w.sql})`, ...w.valores);
  }
  // Especialidades escolhidas na aba Especialidades do CNES: só os estabelecimentos que têm todas elas.
  for (const esp of f.especialidadeSel || []) q.add(`${col} IN (SELECT CNES FROM cnes_especialidades WHERE Especialidades = ?)`, esp);
  return q;
}
const porProc = (q, col, f) => porDescricao(q, col, 'proc', 'CódProc', 'DescProc', f.procedimento);

// ✓ SIH (ou ✓ SIH_RJ) com os segmentadores relacionados. `opcoes`: ano → Calendario (ano da Competência); mes/anoSaida etc. tratados pelo chamador.
function sih(f0, { alias = 's', ano = f0.ano, carater = true, extra, sem: tirar = [] } = {}) {
  const f = sem(f0, tirar), q = new Q();
  estab(q, `${alias}.CNES`, f);
  if (ano?.length) q.em(`year(${alias}."Competência")`, anos(ano));
  if (carater) {
    if (f.carater?.length) q.add(`${alias}.CAR_INT IN (SELECT CAR_INT FROM carater_intern WHERE "DESC" IN (${f.carater.map(() => '?').join(',')}))`, ...f.carater);
    if (f.leito?.length) q.add(`${alias}.ESPEC IN (SELECT "Cód_Leito/Espec" FROM leito_espec WHERE "Desc_Leito/Espec" IN (${f.leito.map(() => '?').join(',')}))`, ...f.leito);
    if (f.complexidade?.length) q.add(`${alias}.COMPLEX IN (SELECT ComplxCód FROM complexidade WHERE ComplxDesc IN (${f.complexidade.map(() => '?').join(',')}))`, ...f.complexidade);
    q.em(`${alias}.RESOLUTIVIDADE_CID`, f.resolutividade);
  }
  porProc(q, `${alias}.PROC_REA`, f);
  porPeriodo(q, `${alias}."Competência"`, f.periodoSel);
  porDescricao(q, `${alias}.CNES`, 'estab', 'CNES', 'Estabelecimento', f.estabSel);
  porDescricao(q, `${alias}.PROC_REA`, 'proc', 'CódProc', 'DescProc', f.procSel);
  porDescricao(q, `${alias}.GrupoProc`, 'grupo', 'CódGrupo', 'DescGrupo', f.procGrupoSel);
  porDescricao(q, `${alias}.SubGrupoProc`, 'subgrupo', 'CódSubGrupo', 'DescSubGrupo', f.procSubSel);
  extra?.(q);
  return q;
}
// ✓ SIH_SP: filtros próprios (CNES, ano) e, havendo filtro no SIH, as competências desse SIH (relação muitos-para-muitos por Competência).
function sp(f0, { ano = f0.ano, comSih = true, sem: tirar = [] } = {}) {
  const f = sem(f0, tirar), q = new Q();
  estab(q, 'p.SP_CNES', f);
  if (ano?.length) q.em('year(p."Competência")', anos(ano));
  porDescricao(q, 'p.SP_ATOPROF', 'proc', 'CódProc', 'DescProc', f.procedimento);
  porPeriodo(q, 'p."Competência"', f.periodoSel);
  porDescricao(q, 'p.SP_CNES', 'estab', 'CNES', 'Estabelecimento', f.estabSel);
  porDescricao(q, 'p.SP_ATOPROF', 'proc', 'CódProc', 'DescProc', f.spProcSel);
  porDescricao(q, 'p.GrupoProc', 'grupo', 'CódGrupo', 'DescGrupo', f.spGrupoSel);
  porDescricao(q, 'p.SubGrupoProc', 'subgrupo', 'CódSubGrupo', 'DescSubGrupo', f.spSubSel);
  if (comSih) {
    const s = sih(f, { alias: 's2', ano, sem: ['periodoSel', 'estabSel', 'procedimento'] });
    if (!s.vazio) q.add(`p."Competência" IN (SELECT "Competência" FROM sih s2${s.sql})`, ...s.v);
  }
  return q;
}
// Atendimento ambulatorial = uma linha do arquivo PA do SIA. Os grupos de promoção e prevenção (01), finalidade diagnóstica (02) e ações
// complementares (08) não são registros de atendimento e ficam fora da contagem (a quantidade de procedimentos deles segue em "procedimentos realizados").
const GRUPOS_SEM_ATENDIMENTO = ['01', '02', '08'];
const SO_ATENDIMENTOS = ` AND a.CódGrupoProc NOT IN (${GRUPOS_SEM_ATENDIMENTO.map(g => `'${g}'`).join(', ')})`;
// ✓ SIA com os segmentadores relacionados (MVM não é filtrado pelo Calendario).
function sia(f0, { alias = 'a', ano = f0.ano, sem: tirar = [] } = {}) {
  const f = sem(f0, tirar), q = new Q();
  estab(q, `${alias}.CODUNI`, f);
  if (ano?.length) q.em(`year(${alias}.MVM)`, anos(ano));
  if (f.tipoProducao?.length) q.add(`${alias}.CATEND IN (SELECT CATEND FROM carater_atend WHERE " Descrição" IN (${f.tipoProducao.map(() => '?').join(',')}))`, ...f.tipoProducao);
  if (f.municipio?.length) q.add(`TRY_CAST(${alias}.MUN_RESIDENCIA AS BIGINT) IN (SELECT CO_MUNICIPIO FROM mun_sia WHERE CO_SIGLA_ESTADO || '|' || NO_MUNICIPIO IN (${f.municipio.map(() => '?').join(',')}))`, ...f.municipio);
  porDescricao(q, `${alias}.PROC_ID`, 'sia_proc', 'CódProc', 'DescProc', f.procedimento);
  porPeriodo(q, `${alias}.MVM`, f.periodoSel);
  porDescricao(q, `${alias}.CODUNI`, 'estab', 'CNES', 'Estabelecimento', f.estabSel);
  porDescricao(q, `${alias}.PROC_ID`, 'sia_proc', 'CódProc', 'DescProc', f.siaProcSel);
  porDescricao(q, `${alias}.CódGrupoProc`, 'sia_grupo', 'CódGrupo', 'DescGrupo', f.siaGrupoSel);
  porDescricao(q, `${alias}.CódSubGrupProc`, 'sia_subgrupo', 'CódSubGrupo', 'DescSubGrupo', f.siaSubSel);
  porDescricao(q, `${alias}.CODUNI`, 'estab', 'CNES', '"Tipo de unidade"', f.tipoSel);
  // Ignorar BPA consolidado: tira os registros com documento de origem 'C' (o BPA consolidado não informa CBO nem residência do paciente).
  if (f.bpaC?.length) q.add(`COALESCE(${alias}.DOCORIG, '') <> 'C'`);
  if (f.ufSel?.length) q.add(`TRY_CAST(${alias}.MUN_RESIDENCIA AS BIGINT) IN (SELECT CO_MUNICIPIO FROM mun_sia WHERE CO_SIGLA_ESTADO IN (${marcas(f.ufSel)}))`, ...f.ufSel);
  porDescricao(q, `${alias}.CBOCOD`, 'legenda_cbo', 'CBOCOD', 'Desc_CBO', f.cboSel);
  q.em(`COALESCE(${alias}.SEXO, '(Em branco)')`, f.sexoSel);
  if (f.municipioSel?.length) q.add(`TRY_CAST(${alias}.MUN_RESIDENCIA AS BIGINT) IN (SELECT CO_MUNICIPIO FROM mun_sia WHERE CO_SIGLA_ESTADO || '|' || NO_MUNICIPIO IN (${marcas(f.municipioSel)}))`, ...f.municipioSel);
  return q;
}
function siaSih(f, ano = f.ano) {
  const q = new Q();
  estab(q, 'x.CNES', f);
  if (ano?.length) q.em('year(x.Ano)', anos(ano));
  porDescricao(q, 'x.CódGrupo', 'grupo', 'CódGrupo', 'DescGrupo', f.procGrupoSel);
  porDescricao(q, 'x.CódSubGrupo', 'subgrupo', 'CódSubGrupo', 'DescSubGrupo', f.procSubSel);
  return q;
}
const mesChave = (col, gran) => gran === 'ano' ? `strftime(${col}, '%Y')` : `strftime(${col}, '%Y-%m')`;

// Componentes do valor da AIH (Manual Técnico do SIH, cap. 61; layout SP*.dbf do DATASUS), conferidos ao centavo no arquivo SP:
//   IN_TP_VAL 1 = VAL_SH (serviços hospitalares: diárias, taxas, materiais, medicamentos, exames simples),
//   IN_TP_VAL 2 = VAL_SP (serviços profissionais: honorários dos profissionais), 3 = VAL_SH_FED e 4 = VAL_SP_FED (complementos federais);
//   VAL_TOT = SH + SP + complementos. O arquivo SP tipado não traz IN_TP_VAL: os valores de SH e SP vêm do RD (✓ SIH: VAL_SH, VAL_SP).
//   A medida antiga ([Valor profissional] = SP_VALATO com SP_QT_PROC = 0) somava SP + os dois complementos federais
//   (inclusive o hospitalar): não é o valor dos serviços profissionais e não é usada.
// SP_QT_PROC = quantidade de procedimentos realizados na AIH. Secundários = todos menos o procedimento principal (SP_ATOPROF ≠ SP_PROCREA).
const secundarios = 'SUM(p.SP_QT_PROC) FILTER (WHERE p.SP_ATOPROF <> p.SP_PROCREA)';

export const consultasMAC = {
  inicio: () => ({
    resumo: consulta(`SELECT (SELECT COUNT(*) FROM estab) AS estabelecimentos,
      (SELECT strftime(MIN(MVM), '%Y-%m') FROM sia) AS sia_ini, (SELECT strftime(MAX(MVM), '%Y-%m') FROM sia) AS sia_fim,
      (SELECT strftime(MIN("Competência"), '%Y-%m') FROM sih) AS sih_ini, (SELECT strftime(MAX("Competência"), '%Y-%m') FROM sih) AS sih_fim`)
  }),

  cnes: f => {
    const q = c => estab(new Q(), `${c}.CNES`, f);
    const l = q('l'), e = q('e'), v = q('v'), s = q('s'), h = q('h'), sp_ = q('sp');
    return {
      leitos: consulta(`SELECT l.Leito AS leito, SUM(l.Existentes) AS existentes, SUM(l.SUS) AS sus FROM cnes_leitos l${l.sql} GROUP BY l.Leito ORDER BY l.Leito`, l.v),
      estrutura: consulta(`SELECT COALESCE(e.Setor, '(Em branco)') AS n1, COALESCE(e."Instalação", '(Em branco)') AS n2, COUNT(e.Estrutura) AS valor
        FROM cnes_estrutura e${e.sql} GROUP BY 1, 2`, e.v),
      convenios: consulta(`SELECT COALESCE(v."Convênio", '(Em branco)') AS n1, COALESCE(v."Tipo de atendimento", '(Em branco)') AS n2, COUNT(v.Hospital) AS valor
        FROM cnes_convenios v${v.sql} GROUP BY 1, 2`, v.v),
      // Município e nome fantasia são do prestador terceiro; no serviço próprio não há terceiro (rótulo explícito em vez de "(Em branco)").
      servicos: consulta(`SELECT COALESCE(s."Prestação", '(Em branco)') AS n1,
        CASE WHEN s."CNES Terceiro" IS NULL AND s."Prestação" = 'Próprio' THEN 'Sem terceiro (serviço próprio)' ELSE COALESCE(m.NO_MUNICIPIO, '(Em branco)') END AS n2,
        CASE WHEN s."CNES Terceiro" IS NULL AND s."Prestação" = 'Próprio' THEN 'Sem terceiro (serviço próprio)' ELSE COALESCE(i.NO_FANTASIA, '(Em branco)') END AS n3,
        COALESCE(s."Serviço", '(Em branco)') AS n4, COALESCE(s."Classificação", '(Em branco)') AS n5, COUNT(s.Estabelecimento) AS valor
        FROM cnes_servclass s LEFT JOIN info_cnes i ON i.CO_CNES = s."CNES Terceiro" LEFT JOIN mun_cnes m ON m.CO_MUNICIPIO = i.CO_MUNICIPIO_GESTOR${s.sql} GROUP BY 1, 2, 3, 4, 5`, s.v),
      especialidades: consulta(`SELECT h.Especialidades AS especialidade, COUNT(DISTINCT h.CNES) AS estabelecimentos FROM cnes_especialidades h${h.sql} GROUP BY 1 ORDER BY 1`, h.v),
      habilitacoes: consulta(`SELECT sp.Código AS codigo, sp."Descrição" AS descricao, sp."Leitos SUS" AS leitos, sp.Portaria AS portaria, sp."Data Portaria" AS data
        FROM cnes_habilitacoes sp${sp_.sql} ORDER BY 1, 2`, sp_.v)
    };
  },

  faturamento: f => {
    const s = sih(f), p = sp(f), a = sia(f), x = siaSih(f);
    return {
      cartoes: consulta(`SELECT
        (SELECT SUM(s.VAL_TOT) FROM sih s${s.sql}) AS fat_sih, (SELECT COUNT(DISTINCT s.N_AIH) FROM sih s${s.sql}) AS aih,
        (SELECT SUM(x.Quantidade) FROM sia_sih x${x.sql}) AS producao, (SELECT SUM(x.Valor) FROM sia_sih x${x.sql}) AS valor,
        (SELECT SUM(s.VAL_SP) FROM sih s${s.sql}) AS profissional, (SELECT SUM(s.VAL_SH) FROM sih s${s.sql}) AS val_sh,
        (SELECT COUNT(*) FROM sia a${a.sql || ' WHERE true'}${SO_ATENDIMENTOS}) AS atendimentos, (SELECT SUM(a.VALAPR) FROM sia a${a.sql}) AS fat_sia,
        (SELECT ${secundarios} FROM sih_sp p${p.sql}) AS secundarios`,
      [...s.v, ...s.v, ...x.v, ...x.v, ...s.v, ...s.v, ...a.v, ...a.v, ...p.v])
    };
  },

  // Mês/ano de faturamento (Competência, via Calendario) × mês de saída (Saída).
  faturamentoSaida: f => {
    const s = sih(f, { ano: f.anoFat, extra: q => { if (f.mesFat?.length) q.em('month(s."Competência")', anos(f.mesFat)); } });
    return porSaida(s, 'strftime(s."Saída", \'%Y-%m\')', f);
  },
  saidaFaturamento: f => {
    const s = sih(f, { ano: [], extra: q => {
      if (f.anoSaida?.length) q.em('year(s."Saída")', anos(f.anoSaida));
      if (f.mesSaida?.length) q.em('month(s."Saída")', anos(f.mesSaida));
    } });
    return porSaida(s, 'strftime(s."Competência", \'%Y-%m\')', f);
  },

  ambulatorial: f => {
    // Cada gráfico ignora o próprio filtro cruzado (continua mostrando todas as categorias, com a escolhida em evidência).
    const A = (...tirar) => sia(f, { sem: tirar });
    const a = A(), aTempo = A('periodoSel'), aSexo = A('sexoSel'), aOrigem = A('municipioSel', 'ufSel'), aCbo = A('cboSel'), aProc = A('siaProcSel', 'siaGrupoSel', 'siaSubSel'), aEstab = A('estabSel', 'tipoSel');
    const chave = mesChave('a.MVM', f.gran);
    const por = (campo, juncao, q) => `SELECT ${campo} AS nome, SUM(a.QTDAPR) AS qtd, SUM(a.VALAPR) AS valor FROM sia a${juncao}${q.sql} GROUP BY ${campo}`;
    const cbo = ["COALESCE(c.Desc_CBO, '(Em branco)')", ' LEFT JOIN legenda_cbo c ON c.CBOCOD = a.CBOCOD', aCbo];
    return {
      cartoes: consulta(`SELECT (SELECT COUNT(*) FROM sia a${a.sql || ' WHERE true'}${SO_ATENDIMENTOS}) AS atendimentos,
        (SELECT SUM(a.QTDAPR) FROM sia a${a.sql}) AS procedimentos, (SELECT SUM(a.VALAPR) FROM sia a${a.sql}) AS valor`, [...a.v, ...a.v, ...a.v]),
      faturamento: consulta(`SELECT ${chave} AS mes, SUM(a.VALAPR) AS aprovado,
        CASE WHEN SUM(a.VALPRO) - SUM(a.VALAPR) > 0 THEN SUM(a.VALPRO) - SUM(a.VALAPR) END AS rejeitado, SUM(a.VALPRO) AS apresentado
        FROM sia a${aTempo.sql} GROUP BY 1 ORDER BY 1`, aTempo.v),
      procedimentos: consulta(`SELECT ${chave} AS mes, SUM(a.QTDAPR) AS aprovado,
        CASE WHEN SUM(a.QTDPRO) - SUM(a.QTDAPR) > 0 THEN SUM(a.QTDPRO) - SUM(a.QTDAPR) END AS rejeitado, SUM(a.QTDPRO) AS apresentado
        FROM sia a${aTempo.sql} GROUP BY 1 ORDER BY 1`, aTempo.v),
      sexo: consulta(`SELECT COALESCE(a.SEXO, '(Em branco)') AS nome, SUM(a.QTDAPR) AS valor, SUM(a.VALAPR) AS faturamento FROM sia a${aSexo.sql} GROUP BY 1 ORDER BY 2 DESC NULLS LAST, 1`, aSexo.v),
      origem: consulta(`SELECT m.CO_SIGLA_ESTADO AS uf, m.NO_MUNICIPIO AS municipio, SUM(a.QTDAPR) AS qtd, SUM(a.VALAPR) AS valor
        FROM sia a JOIN mun_sia m ON m.CO_MUNICIPIO = TRY_CAST(a.MUN_RESIDENCIA AS BIGINT)${aOrigem.sql} GROUP BY 1, 2
        HAVING SUM(a.QTDAPR) IS NOT NULL ORDER BY 3 DESC, 1, 2`, aOrigem.v),
      cboQtd: consulta(`SELECT * FROM (${por(...cbo)}) WHERE qtd IS NOT NULL ORDER BY qtd DESC, nome`, aCbo.v),
      cboValor: consulta(`SELECT * FROM (${por(...cbo)}) WHERE valor IS NOT NULL ORDER BY valor DESC, nome`, aCbo.v),
      procedimentoHierarquia: consulta(`SELECT COALESCE(g.DescGrupo, '(Em branco)') AS n1, COALESCE(sg.DescSubGrupo, '(Em branco)') AS n2, COALESCE(p.DescProc, '(Em branco)') AS n3,
        SUM(a.QTDAPR) AS qtd, SUM(a.VALAPR) AS valor, MIN(a.CódGrupoProc) AS c1, MIN(a.CódSubGrupProc) AS c2, MIN(a.PROC_ID) AS c3 FROM sia a LEFT JOIN sia_grupo g ON g.CódGrupo = a.CódGrupoProc LEFT JOIN sia_subgrupo sg ON sg.CódSubGrupo = a.CódSubGrupProc
        LEFT JOIN sia_proc p ON p.CódProc = a.PROC_ID${aProc.sql} GROUP BY 1, 2, 3`, aProc.v),
      estabelecimentoHierarquia: consulta(`SELECT COALESCE(e."Tipo de unidade", '(Em branco)') AS n1, COALESCE(e.Estabelecimento, '(Em branco)') AS n2, SUM(a.QTDAPR) AS qtd, SUM(a.VALAPR) AS valor
        FROM sia a LEFT JOIN estab e ON e.CNES = a.CODUNI${aEstab.sql} GROUP BY 1, 2`, aEstab.v)
    };
  },

  internacoes: f => {
    // Séries no tempo ignoram o período clicado; cada ranking ignora o próprio filtro cruzado.
    const s = sih(f, { sem: ['periodoSel'] }), r = sih(f, { alias: 'r', sem: ['periodoSel'] }), p = sp(f, { sem: ['periodoSel'] });
    const chave = col => mesChave(col, f.gran);
    const sCartoes = sih(f), sProc = sih(f, { sem: ['procSel', 'procGrupoSel', 'procSubSel'] }), sEstab = sih(f, { sem: ['estabSel'] });
    const lq = porDescricao(estab(new Q(), 'l.CNES', f), 'l.CNES', 'estab', 'CNES', 'Estabelecimento', f.estabSel);
    return {
      cartoes: consulta(`SELECT COUNT(DISTINCT s.N_AIH) AS aih, SUM(s.VAL_TOT) AS valor, SUM(s.VAL_SH) AS val_sh, SUM(s.VAL_SP) AS val_sp FROM sih s${sCartoes.sql}`, sCartoes.v),
      // Leitos SUS cadastrados no CNES (respeitando os estabelecimentos selecionados): base da taxa de ocupação.
      leitosSus: consulta(`SELECT SUM(l.SUS) AS leitos FROM cnes_leitos l${lq.sql}`, lq.v),
      aprovadas: consulta(`SELECT ${chave('s."Competência"')} AS mes, SUM(s.VAL_TOT) AS valor, COUNT(DISTINCT s.N_AIH) AS aih, SUM(s.DIAS_PERM) AS dias, SUM(s.VAL_SH) AS val_sh, SUM(s.VAL_SP) AS val_sp
        FROM sih s${s.sql} GROUP BY 1 ORDER BY 1`, s.v),
      rejeitadas: consulta(`SELECT ${chave('r."Competência"')} AS mes, SUM(r.VAL_TOT) AS valor, COUNT(DISTINCT r.N_AIH) AS aih FROM sih_rj r${r.sql} GROUP BY 1 ORDER BY 1`, r.v),
      // Procedimento principal da AIH em um só gráfico com drill-down: grupo › sub-grupo › procedimento (quantidade de AIH e valor total).
      hierarquia: consulta(`SELECT COALESCE(g.DescGrupo, '(Em branco)') AS n1, COALESCE(sg.DescSubGrupo, '(Em branco)') AS n2, COALESCE(d.DescProc, '(Em branco)') AS n3,
        COUNT(DISTINCT s.N_AIH) AS qtd, SUM(s.VAL_TOT) AS valor, MIN(s.PROC_REA) AS codigo, MIN(s.GrupoProc) AS c1, MIN(s.SubGrupoProc) AS c2, MIN(s.PROC_REA) AS c3 FROM sih s LEFT JOIN grupo g ON g.CódGrupo = s.GrupoProc
        LEFT JOIN subgrupo sg ON sg.CódSubGrupo = s.SubGrupoProc LEFT JOIN proc d ON d.CódProc = s.PROC_REA${sProc.sql} GROUP BY 1, 2, 3`, sProc.v),
      estabelecimentos: consulta(`SELECT * FROM (SELECT COALESCE(e.Estabelecimento, '(Em branco)') AS nome, COUNT(DISTINCT s.N_AIH) AS qtd, SUM(s.VAL_TOT) AS valor FROM sih s
        LEFT JOIN estab e ON e.CNES = s.CNES${sEstab.sql} GROUP BY 1) ORDER BY valor DESC NULLS LAST, nome`, sEstab.v)
    };
  },

  hospitalar: f => {
    const p = sp(f), s = sih(f, { sem: ['procedimento'] });
    const pm = sp(f, { sem: ['periodoSel'] }), sm = sih(f, { sem: ['periodoSel', 'procedimento'] });
    const pProc = sp(f, { sem: ['spProcSel', 'spGrupoSel', 'spSubSel'] });
    const chave = col => mesChave(col, f.gran);
    return {
      cartoes: consulta(`SELECT (SELECT ${secundarios} FROM sih_sp p${p.sql}) AS secundarios, (SELECT SUM(s.VAL_SH) FROM sih s${s.sql}) AS val_sh, (SELECT SUM(s.VAL_SP) FROM sih s${s.sql}) AS val_sp`,
        [...p.v, ...s.v, ...s.v]),
      // Valores por mês do RD: serviços profissionais (VAL_SP) e hospitalares (VAL_SH).
      servicos: consulta(`SELECT ${chave('s."Competência"')} AS mes, SUM(s.VAL_SP) AS val_sp, SUM(s.VAL_SH) AS val_sh FROM sih s${sm.sql} GROUP BY 1 ORDER BY 1`, sm.v),
      // Procedimentos secundários em um só gráfico com drill-down: grupo › sub-grupo › procedimento (clique no procedimento filtra a página).
      secundarios: consulta(`SELECT * FROM (SELECT COALESCE(g.DescGrupo, '(Em branco)') AS n1, COALESCE(sg.DescSubGrupo, '(Em branco)') AS n2, COALESCE(d.DescProc, '(Em branco)') AS n3,
        ${secundarios} AS valor FROM sih_sp p LEFT JOIN proc d ON d.CódProc = p.SP_ATOPROF LEFT JOIN grupo g ON g.CódGrupo = p.GrupoProc LEFT JOIN subgrupo sg ON sg.CódSubGrupo = p.SubGrupoProc${pProc.sql}
        GROUP BY 1, 2, 3) WHERE valor > 0`, pProc.v)
    };
  },

  comparativo: f => {
    // A = Comparar A → SIA_Comparativo e ✓ SIH_Comparativo; B = Comparar B → ✓ SIA e ✓ SIH. O estabelecimento da página principal não vale aqui.
    const lado = (tabSia, tabSih, filtroEstab, ano) => {
      const a = new Q();
      estab(a, 'a.CODUNI', f, filtroEstab.u, filtroEstab.t, filtroEstab.tab);
      if (ano?.length) a.em('year(a.MVM)', anos(ano));
      porProc(a, 'a.PROC_ID', f);
      // h: sem o filtro cruzado (grupo/subgrupo/procedimento clicados), para os gráficos de hierarquia continuarem mostrando os irmãos; hCruz: com ele (história).
      const montaH = cruzado => {
        const h = new Q();
        estab(h, 'h.CNES', f, filtroEstab.u, filtroEstab.t, filtroEstab.tab);
        if (ano?.length) h.em('year(h."Competência")', anos(ano));
        porProc(h, 'h.PROC_REA', f);
        if (cruzado) {
          porDescricao(h, 'h.PROC_REA', 'proc', 'CódProc', 'DescProc', f.procSel);
          porDescricao(h, 'h.GrupoProc', 'grupo', 'CódGrupo', 'DescGrupo', f.procGrupoSel);
          porDescricao(h, 'h.SubGrupoProc', 'subgrupo', 'CódSubGrupo', 'DescSubGrupo', f.procSubSel);
        }
        return h;
      };
      return { a, h: montaH(false), hCruz: montaH(true), tabSia, tabSih };
    };
    const A = lado('sia_comp', 'sih_comp', { u: f.unidadesA, t: f.tipoUnidadeA, tab: 'comp_a' }, f.anoA);
    const B = lado('sia', 'sih', { u: f.unidadesB, t: f.tipoUnidadeB, tab: 'comp_b' }, f.anoB);
    const rotulo = (u, tab) => consulta(`SELECT COUNT(DISTINCT Estabelecimento) AS n
      FROM ${tab}${onde([], ['Estabelecimento', u], ['"Tipo de unidade"', tab === 'comp_a' ? f.tipoUnidadeA : f.tipoUnidadeB]).sql}`,
      onde([], ['Estabelecimento', u], ['"Tipo de unidade"', tab === 'comp_a' ? f.tipoUnidadeA : f.tipoUnidadeB]).valores);
    // Ambulatorial por grupo › subgrupo › procedimento (quantidade e valor aprovado). O grupo vem do código do subgrupo (2 primeiros dígitos); códigos comparados como número, pois as bases do A e do B guardam tipos diferentes.
    const ambHier = (L, tabelas) => { const sg = `a.${L.tabSia === 'sia' ? 'CódSubGrupProc' : 'CódSubGrupoProc'}`; return consulta(`SELECT COALESCE(g.DescGrupo, '(Em branco)') AS n1, COALESCE(sg.DescSubGrupo, '(Em branco)') AS n2, COALESCE(d.DescProc, '(Em branco)') AS n3,
      SUM(a.QTDAPR) AS qtd, SUM(a.VALAPR) AS valor FROM ${L.tabSia} a
      LEFT JOIN ${tabelas.grupo} g ON TRY_CAST(g.CódGrupo AS BIGINT) = TRY_CAST(SUBSTR(LPAD(CAST(${sg} AS VARCHAR), 4, '0'), 1, 2) AS BIGINT)
      LEFT JOIN ${tabelas.sub} sg ON sg.CódSubGrupo = ${sg}
      LEFT JOIN ${tabelas.proc} d ON TRY_CAST(d.CódProc AS BIGINT) = TRY_CAST(a.PROC_ID AS BIGINT)${L.a.sql} GROUP BY 1, 2, 3`, L.a.v); };
    const hierarquia = (L, extra) => consulta(`SELECT COALESCE(g.DescGrupo, '(Em branco)') AS n1, COALESCE(sg.DescSubGrupo, '(Em branco)') AS n2, COALESCE(d.DescProc, '(Em branco)') AS n3,
      SUM(h.VAL_TOT) AS valor_total, SUM(h.DIAS_PERM) AS dias, ${L.tabSih === 'sih_comp' ? 'SUM(h.QT_DIARIAS)' : 'NULL'} AS diarias, COUNT(h.N_AIH) AS aih, COUNT(h.PROC_REA) AS proc_rea
      FROM ${L.tabSih} h LEFT JOIN grupo g ON g.CódGrupo = h.GrupoProc LEFT JOIN subgrupo sg ON sg.CódSubGrupo = h.SubGrupoProc LEFT JOIN proc d ON d.CódProc = h.PROC_REA${L.h.sql} GROUP BY 1, 2, 3`, L.h.v);
    const evolucao = L => consulta(`SELECT strftime(h."Competência", '%Y-%m') AS mes, SUM(h.VAL_TOT) AS valor_total, SUM(h.DIAS_PERM) AS dias FROM ${L.tabSih} h${L.hCruz.sql} GROUP BY 1 ORDER BY 1`, L.hCruz.v);
    return {
      rotuloA: rotulo(f.unidadesA, 'comp_a'), rotuloB: rotulo(f.unidadesB, 'comp_b'),
      ambHierA: ambHier(A, { grupo: 'grupo', sub: 'subgrupo', proc: 'proc' }), ambHierB: ambHier(B, { grupo: 'sia_grupo', sub: 'sia_subgrupo', proc: 'sia_proc' }),
      hierA: hierarquia(A), hierB: hierarquia(B), evoA: evolucao(A), evoB: evolucao(B)
    };
  },

  evolucao: f => {
    // Todos os anos: o filtro de ano só escolhe o que a tela mostra (o 1º mês do MoM precisa de dezembro do ano anterior e o YoY, do ano anterior inteiro).
    const s = sih(f, { ano: [] });
    const a = sia(f, { ano: [] });
    return {
      diaria: consulta(`SELECT strftime(s."Competência", '%Y-%m') AS mes, SUM(s.VAL_TOT) AS valor, SUM(s.DIAS_PERM) AS dias FROM sih s${s.sql} GROUP BY 1 ORDER BY 1`, s.v),
      sia: consulta(`SELECT strftime(a.MVM, '%Y-%m') AS mes, SUM(a.VALAPR) AS valor FROM sia a${a.sql} GROUP BY 1 ORDER BY 1`, a.v),
      // Para o YoY por mês do ano: o contexto de datas é o conjunto de dias do Calendario; o ano anterior é o mesmo conjunto deslocado em 1 ano.
      anoMes: consulta(`SELECT year(s."Competência") AS ano, month(s."Competência") AS mes, SUM(s.VAL_TOT) AS valor, SUM(s.DIAS_PERM) AS dias FROM sih s${s.sql} GROUP BY 1, 2`, s.v)
    };
  },

  especialidades: f => {
    // Um só filtro de ano para a página inteira: SIA + SIH pelo ano do faturamento e SIH pelo ano de competência.
    const x = siaSih(f), ano = f.ano?.length ? f.ano : [];
    // As duas hierarquias (e a árvore) navegam juntas: o grupo/subgrupo escolhido filtra o gráfico mensal e a árvore; a hierarquia não filtra a si mesma.
    const s = sih(f, { ano: [], sem: ['procGrupoSel', 'procSubSel'], extra: q => { if (ano.length) q.em('year(s.ANO_CMPT)', anos(ano)); } });
    const sm = sih(f, { ano: [], extra: q => { if (ano.length) q.em('year(s.ANO_CMPT)', anos(ano)); } });
    return {
      arvore: consulta(`SELECT COALESCE(x.Setor, '(Em branco)') AS n1, COALESCE(x."Tipo de procedimento", '(Em branco)') AS n2, COALESCE(g.DescGrupo, '(Em branco)') AS n3,
        COALESCE(sg.DescSubGrupo, '(Em branco)') AS n4, COALESCE(x."DescriçãoProcedimento", '(Em branco)') AS n5, COALESCE(x.Resolutividade, '(Em branco)') AS n6,
        SUM(x.Valor) AS valor, SUM(x.Quantidade) AS qtd FROM sia_sih x LEFT JOIN grupo g ON g.CódGrupo = x.CódGrupo LEFT JOIN subgrupo sg ON sg.CódSubGrupo = x.CódSubGrupo${x.sql} GROUP BY 1, 2, 3, 4, 5, 6`, x.v),
      hierarquia: consulta(`SELECT COALESCE(g.DescGrupo, '(Em branco)') AS n1, COALESCE(sg.DescSubGrupo, '(Em branco)') AS n2, COALESCE(d.DescProc, '(Em branco)') AS n3,
        SUM(s.VAL_TOT) AS valor_total, COUNT(s.N_AIH) AS aih, SUM(s.DIAS_PERM) AS dias FROM sih s LEFT JOIN grupo g ON g.CódGrupo = s.GrupoProc
        LEFT JOIN subgrupo sg ON sg.CódSubGrupo = s.SubGrupoProc LEFT JOIN proc d ON d.CódProc = s.PROC_REA${s.sql} GROUP BY 1, 2, 3`, s.v),
      mensal: consulta(`SELECT month(s."Competência") AS mes, SUM(s.VAL_TOT) AS valor, SUM(s.DIAS_PERM) AS dias FROM sih s${sm.sql} GROUP BY 1 ORDER BY 1`, sm.v)
    };
  },

  reprocessamentos: f => {
    const h = reprocessamento(f);
    return {
      cartoes: consulta(`SELECT COUNT(DISTINCT h.AIH) AS rejeitadas, COUNT(DISTINCT h.AIH) FILTER (WHERE h."Situação geral" = 'Reprocessada') AS reprocessadas,
        SUM(h."Valor rejeitado") FILTER (WHERE h."Primeira ocorrência" = 1) AS valor_rejeitado, SUM(h."Diferença") FILTER (WHERE h."Primeira ocorrência" = 1) AS diferenca,
        SUM(h."Diferença") FILTER (WHERE h."Primeira ocorrência" = 1 AND h."Diferença" > 0) AS ganhos, SUM(h."Diferença") FILTER (WHERE h."Primeira ocorrência" = 1 AND h."Diferença" < 0) AS perdas FROM hist_reproc h${h.sql}`, h.v),
      erros: consulta(`SELECT COALESCE(h.Desc_ERRO, '(Em branco)') AS nome, COUNT(*) AS valor FROM hist_reproc h${h.sql} GROUP BY 1 ORDER BY 2 DESC, 1`, h.v),
      situacao: consulta(`SELECT COALESCE(h."Situação geral", '(Em branco)') AS nome, COUNT(DISTINCT h.AIH) AS valor FROM hist_reproc h${h.sql} GROUP BY 1 ORDER BY 1`, h.v)
    };
  },

  detalheReproc: f => {
    const h = reprocessamento(f);
    return {
      cartoes: consulta(`SELECT SUM(h."Diferença") FILTER (WHERE h."Primeira ocorrência" = 1 AND h."Diferença" > 0) AS ganhos,
        SUM(h."Diferença") FILTER (WHERE h."Primeira ocorrência" = 1 AND h."Diferença" < 0) AS perdas, SUM(h."Diferença") FILTER (WHERE h."Primeira ocorrência" = 1) AS diferenca FROM hist_reproc h${h.sql}`, h.v),
      tabela: consulta(`SELECT h."Situação geral" AS situacao, h.AIH AS aih, h.Desc_ERRO AS erro, strftime(h."Mês da rejeição", '%Y-%m') AS rejeicao, strftime(h."Mês da aprovação", '%Y-%m') AS aprovacao,
        h."Procedimento realizado" AS procedimento, SUM(h."Valor rejeitado") AS rejeitado, SUM(h."Valor aprovado") AS aprovado, SUM(h."Diferença") AS diferenca,
        SUM(h."Diferença") FILTER (WHERE h."Primeira ocorrência" = 1 AND h."Diferença" > 0) AS ganho, SUM(h."Diferença") FILTER (WHERE h."Primeira ocorrência" = 1 AND h."Diferença" < 0) AS perda,
        SUM(h."Diferença") FILTER (WHERE h."Primeira ocorrência" = 1) AS diferenca_geral
        FROM hist_reproc h${h.sql} GROUP BY 1, 2, 3, h."Mês da rejeição", h."Mês da aprovação", 6 ORDER BY h."Mês da rejeição" DESC NULLS LAST, 2, 3`, h.v)
    };
  },

  detalheSIH: f => {
    // Ano e Mês vêm de ✓ SIA[MVM], que não tem relação com o SIH: cada mês do SIA repete os totais do SIH (confirmado no piloto M06).
    const s = sih(f);
    const a = new Q();
    estab(a, 'a.CODUNI', f);
    return {
      tabela: consulta(`SELECT year(m.MVM) AS ano, month(m.MVM) AS mes, s.PROC_REA AS codigo, COALESCE(d.DescProc, '(Em branco)') AS procedimento,
        SUM(s.VAL_SP) AS val_sp, SUM(s.VAL_SH) AS val_sh, SUM(s.VAL_TOT) AS val_tot, SUM(s.DIAS_PERM) AS dias, COUNT(s.N_AIH) AS aih, MIN(s.DIAG_PRINC) AS diagnostico
        FROM (SELECT DISTINCT a.MVM FROM sia a${a.sql}) m CROSS JOIN sih s LEFT JOIN proc d ON d.CódProc = s.PROC_REA${s.sql}
        GROUP BY year(m.MVM), month(m.MVM), s.PROC_REA, d.DescProc ORDER BY 1, 2, 3`, [...a.v, ...s.v])
    };
  },
  detalheSIA: f => {
    const a = sia(f);
    return {
      tabela: consulta(`SELECT year(a.MVM) AS ano, month(a.MVM) AS mes, a.PROC_ID AS codigo, COALESCE(d.DescProc, '(Em branco)') AS procedimento, SUM(a.QTDPRO) AS qtdpro, SUM(a.QTDAPR) AS qtdapr,
        SUM(a.VALPRO) AS valpro, SUM(a.VALAPR) AS valapr, SUM(a.QTDPRO) - SUM(a.QTDAPR) AS qtd_nao, SUM(a.VALPRO) - SUM(a.VALAPR) AS val_nao, MIN(sg.DescSubGrupo) AS subgrupo
        FROM sia a LEFT JOIN sia_proc d ON d.CódProc = a.PROC_ID LEFT JOIN sia_subgrupo sg ON sg.CódSubGrupo = a.CódSubGrupProc${a.sql}
        GROUP BY year(a.MVM), month(a.MVM), a.PROC_ID, d.DescProc ORDER BY 1, 2, 3`, a.v)
    };
  },
  detalheSP: f => {
    const p = sp(f);
    return {
      tabela: consulta(`SELECT strftime(p."Competência", '%Y-%m') AS competencia, p.SP_NAIH AS aih, p.SP_ATOPROF AS codigo, COALESCE(d.DescProc, '(Em branco)') AS procedimento,
        SUM(p.SP_VALATO) AS valor, SUM(p.SP_QT_PROC) AS qtd FROM sih_sp p LEFT JOIN proc d ON d.CódProc = p.SP_ATOPROF${p.sql}
        GROUP BY p."Competência", p.SP_NAIH, p.SP_ATOPROF, d.DescProc ORDER BY p."Competência" DESC, 2, 3`, p.v)
    };
  }
};

function reprocessamento(f) {
  const h = new Q();
  estab(h, 'h.CNES', f);
  h.em('h."Mês da alta (texto)"', f.mesAlta);
  h.em('h.Desc_ERRO', f.erro);
  return h;
}

// Colunas por mês de saída (ou de faturamento) com as dicas das medidas (valor, média de AIH, permanência, diária).
function porSaida(s, chave, f) {
  return {
    cartoes: consulta(`SELECT COUNT(DISTINCT s.N_AIH) AS aih, SUM(s.VAL_TOT) AS valor FROM sih s${s.sql}`, s.v),
    serie: consulta(`SELECT ${chave} AS mes, COUNT(DISTINCT s.N_AIH) AS aih, SUM(s.VAL_TOT) AS valor, COUNT(s.N_AIH) AS linhas, SUM(s.DIAS_PERM) AS dias
      FROM sih s${s.sql} GROUP BY 1 ORDER BY 1`, s.v)
  };
}

const nomeMes = col => `CASE ${col} ${MESES.map((n, i) => `WHEN ${i + 1} THEN '${n}'`).join(' ')} END`;
// Listas dos segmentadores: [id, texto].
export const consultasOpcoesMAC = () => ({
  unidades: consulta(`SELECT Estabelecimento AS id, Estabelecimento AS texto, MIN("Tipo de unidade") AS tipo FROM estab WHERE Estabelecimento IS NOT NULL GROUP BY 1 ORDER BY 1`),
  tipoUnidade: consulta(`SELECT "Tipo de unidade" AS id, "Tipo de unidade" AS texto FROM estab WHERE "Tipo de unidade" IS NOT NULL GROUP BY 1 ORDER BY 1`),
  // Estabelecimento → tipo de unidade (filtro composto do Comparativo).
  tiposA: consulta(`SELECT Estabelecimento AS id, "Tipo de unidade" AS texto FROM comp_a WHERE Estabelecimento IS NOT NULL GROUP BY 1, 2`),
  tiposB: consulta(`SELECT Estabelecimento AS id, "Tipo de unidade" AS texto FROM comp_b WHERE Estabelecimento IS NOT NULL GROUP BY 1, 2`),
  ano: consulta(`SELECT CAST(a AS VARCHAR) AS id, CAST(a AS VARCHAR) AS texto FROM (SELECT year(MVM) AS a FROM sia UNION SELECT year("Competência") FROM sih UNION SELECT year(Ano) FROM sia_sih
    UNION SELECT year("Competência") FROM sih_sp) WHERE a IS NOT NULL ORDER BY 1`),
  anoA: consulta(`SELECT CAST(a AS VARCHAR) AS id, CAST(a AS VARCHAR) AS texto FROM (SELECT year(MVM) AS a FROM sia_comp UNION SELECT year("Competência") FROM sih_comp) WHERE a IS NOT NULL ORDER BY 1`),
  anoFat: consulta(`SELECT CAST(year("Competência") AS VARCHAR) AS id, CAST(year("Competência") AS VARCHAR) AS texto FROM sih WHERE "Competência" IS NOT NULL GROUP BY 1 ORDER BY 1`),
  mesFat: consulta(`SELECT CAST(m AS VARCHAR) AS id, ${nomeMes('m')} AS texto FROM (SELECT DISTINCT month("Competência") AS m FROM sih WHERE "Competência" IS NOT NULL) ORDER BY m`),
  anoSaida: consulta(`SELECT CAST(year("Saída") AS VARCHAR) AS id, CAST(year("Saída") AS VARCHAR) AS texto FROM sih WHERE "Saída" IS NOT NULL GROUP BY 1 ORDER BY 1`),
  mesSaida: consulta(`SELECT CAST(m AS VARCHAR) AS id, ${nomeMes('m')} AS texto FROM (SELECT DISTINCT month("Saída") AS m FROM sih WHERE "Saída" IS NOT NULL) ORDER BY m`),
  anoCmpt: consulta(`SELECT CAST(year(ANO_CMPT) AS VARCHAR) AS id, CAST(year(ANO_CMPT) AS VARCHAR) AS texto FROM sih WHERE ANO_CMPT IS NOT NULL GROUP BY 1 ORDER BY 1`),
  anoEsp: consulta(`SELECT CAST(year(Ano) AS VARCHAR) AS id, CAST(year(Ano) AS VARCHAR) AS texto FROM sia_sih WHERE Ano IS NOT NULL GROUP BY 1 ORDER BY 1`),
  carater: consulta(`SELECT "DESC" AS id, "DESC" AS texto FROM carater_intern WHERE "DESC" IS NOT NULL GROUP BY 1 ORDER BY 1`),
  leito: consulta(`SELECT "Desc_Leito/Espec" AS id, "Desc_Leito/Espec" AS texto FROM leito_espec WHERE "Desc_Leito/Espec" IS NOT NULL GROUP BY 1 ORDER BY 1`),
  complexidade: consulta(`SELECT ComplxDesc AS id, ComplxDesc AS texto FROM complexidade WHERE ComplxDesc IS NOT NULL GROUP BY 1 ORDER BY 1`),
  resolutividade: consulta(`SELECT * FROM (VALUES ('Sim', 'Sim'), ('Não', 'Não')) t(id, texto)`),
  // Só oferece "Ignorar BPA consolidado" quando há BPA consolidado nos dados (coletas antigas não trazem DOCORIG).
  docorig: consulta(`SELECT 'C' AS id, 'BPA consolidado' AS texto WHERE EXISTS (SELECT 1 FROM sia WHERE DOCORIG = 'C')`),
  tipoProducao: consulta(`SELECT " Descrição" AS id, " Descrição" AS texto FROM carater_atend WHERE " Descrição" IS NOT NULL GROUP BY 1 ORDER BY 1`),
  // Municípios de residência presentes no SIA (a relação ✓ SIA → tbMunicipioSIA é nos dois sentidos).
  municipio: consulta(`SELECT m.CO_SIGLA_ESTADO || '|' || m.NO_MUNICIPIO AS id, m.Local AS texto FROM mun_sia m
    WHERE m.CO_MUNICIPIO IN (SELECT DISTINCT TRY_CAST(MUN_RESIDENCIA AS BIGINT) FROM sia) AND m.NO_MUNICIPIO IS NOT NULL ORDER BY 2`),
  // Procedimento com o grupo e o subgrupo em que aparece (SIH e SIA), para o filtro em árvore.
  procedimento: consulta(`WITH l AS (
      SELECT p.DescProc AS d, g.DescGrupo AS gr, sg.DescSubGrupo AS sb FROM sih s JOIN proc p ON p.CódProc = s.PROC_REA LEFT JOIN grupo g ON g.CódGrupo = s.GrupoProc
        LEFT JOIN subgrupo sg ON sg.CódSubGrupo = s.SubGrupoProc GROUP BY 1, 2, 3
      UNION ALL
      SELECT p.DescProc, g.DescGrupo, sg.DescSubGrupo FROM sia a JOIN sia_proc p ON p.CódProc = a.PROC_ID LEFT JOIN sia_grupo g ON g.CódGrupo = a.CódGrupoProc
        LEFT JOIN sia_subgrupo sg ON sg.CódSubGrupo = a.CódSubGrupProc GROUP BY 1, 2, 3)
    SELECT pr.DescProc AS id, pr.DescProc AS texto, COALESCE(MIN(l.gr), '(Em branco)') AS tipo, COALESCE(MIN(l.sb), '(Em branco)') AS tipo2 FROM proc pr LEFT JOIN l ON l.d = pr.DescProc
    WHERE pr.DescProc IS NOT NULL AND pr.CódProc IN (SELECT PROC_REA FROM sih UNION SELECT PROC_ID FROM sia UNION SELECT SP_ATOPROF FROM sih_sp
    UNION SELECT PROC_REA FROM sih_comp UNION SELECT PROC_ID FROM sia_comp) GROUP BY 1 ORDER BY 1`),
  // Grupo › Subgrupo › Procedimento de cada origem (filtro em árvore do painel de filtros): principal da AIH, SIA e atos profissionais da AIH.
  procedimentoSih: consulta(`SELECT p.DescProc AS id, p.DescProc AS texto, COALESCE(MIN(g.DescGrupo), '(Em branco)') AS tipo, COALESCE(MIN(sg.DescSubGrupo), '(Em branco)') AS tipo2
    FROM sih s JOIN proc p ON p.CódProc = s.PROC_REA LEFT JOIN grupo g ON g.CódGrupo = s.GrupoProc LEFT JOIN subgrupo sg ON sg.CódSubGrupo = s.SubGrupoProc
    WHERE p.DescProc IS NOT NULL GROUP BY 1 ORDER BY 1`),
  procedimentoSia: consulta(`SELECT p.DescProc AS id, p.DescProc AS texto, COALESCE(MIN(g.DescGrupo), '(Em branco)') AS tipo, COALESCE(MIN(sg.DescSubGrupo), '(Em branco)') AS tipo2
    FROM sia a JOIN sia_proc p ON p.CódProc = a.PROC_ID LEFT JOIN sia_grupo g ON g.CódGrupo = a.CódGrupoProc LEFT JOIN sia_subgrupo sg ON sg.CódSubGrupo = a.CódSubGrupProc
    WHERE p.DescProc IS NOT NULL GROUP BY 1 ORDER BY 1`),
  procedimentoSp: consulta(`SELECT d.DescProc AS id, d.DescProc AS texto, COALESCE(MIN(g.DescGrupo), '(Em branco)') AS tipo, COALESCE(MIN(sg.DescSubGrupo), '(Em branco)') AS tipo2
    FROM sih_sp p JOIN proc d ON d.CódProc = p.SP_ATOPROF LEFT JOIN grupo g ON g.CódGrupo = p.GrupoProc LEFT JOIN subgrupo sg ON sg.CódSubGrupo = p.SubGrupoProc
    WHERE d.DescProc IS NOT NULL GROUP BY 1 ORDER BY 1`),
  mesAlta: consulta(`SELECT "Mês da alta (texto)" AS id, "Mês da alta (texto)" AS texto FROM hist_reproc WHERE "Mês da alta (texto)" IS NOT NULL GROUP BY 1, "Mês da alta" ORDER BY "Mês da alta"`),
  erro: consulta(`SELECT Desc_ERRO AS id, Desc_ERRO AS texto FROM hist_reproc WHERE Desc_ERRO IS NOT NULL GROUP BY 1 ORDER BY 1`),
  ultimoFat: consulta(`SELECT CAST(year(MAX("Competência")) AS VARCHAR) AS id, CAST(month(MAX("Competência")) AS VARCHAR) AS texto FROM sih`),
  primeiroFat: consulta(`SELECT CAST(year(MIN("Competência")) AS VARCHAR) AS id, CAST(month(MIN("Competência")) AS VARCHAR) AS texto FROM sih`),
  primeiroSaida: consulta(`SELECT CAST(year(MIN("Saída")) AS VARCHAR) AS id, CAST(month(MIN("Saída")) AS VARCHAR) AS texto FROM sih`),
  ultimoSaida: consulta(`SELECT CAST(year(MAX("Saída")) AS VARCHAR) AS id, CAST(month(MAX("Saída")) AS VARCHAR) AS texto FROM sih`)
});
