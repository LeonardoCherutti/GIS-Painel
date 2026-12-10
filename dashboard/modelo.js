import { emLista } from './sql.js';
// Consultas do Monitoramento sobre os 50 Parquets canônicos (sem tabelas agregadas próprias).
// Fonte da regra: documentação do modelo do monitoramento (03-monitoramento, 06-parquets-por-tela, medidas).
// Convenções do modelo reproduzidas aqui:
//  - dim_competencia (Mês) filtra fato_indicador_mensal, fato_sia, fato_sih, fato_fluxo, fato_aps_*, fato_cnes_* (menos fato_cnes_mudanca).
//  - dim_estabelecimento filtra fato_sia, fato_sih, fato_fluxo, fato_aih_reprocessamento, fato_sih_*, fato_cnes_* (menos movimento e resumo).
//  - Sem relação: fato_alerta, fato_meta (só com dim_indicador), fato_indicador_resumo (só com dim_indicador), fato_cnes_mudanca, fato_mac_teto_*.
//  - Cartões de indicador = MAX(valor_texto) por código, texto já formatado pelo ETL; nenhum segmentador alcança fato_indicador_resumo.
//  - CALCULATE(..., coluna = valor) substitui o filtro do segmentador naquela mesma coluna.

export const TABELAS = `dim_carater dim_cbo dim_competencia dim_complexidade_sia dim_complexidade_sih dim_especialidade_leito
dim_estabelecimento dim_financiamento dim_indicador dim_instrumento dim_municipio dim_municipio_destino dim_municipio_origem
dim_problema dim_procedimento dim_quadrimestre fato_aih_reprocessamento fato_alerta fato_aps_classificacao
fato_aps_cobertura_oficial fato_aps_equipe_pagamento fato_aps_plano fato_aps_producao fato_aps_sigtap fato_aps_suspensao
fato_cnes_equipamento fato_cnes_equipe fato_cnes_estabelecimento fato_cnes_habilitacao fato_cnes_leito fato_cnes_movimento
fato_cnes_mudanca fato_cnes_profissional fato_cnes_resumo fato_cnes_servico fato_fluxo fato_fns_repasse
fato_indicador_mensal fato_indicador_resumo fato_mac_teto_evolucao fato_mac_teto_portaria fato_mac_teto_resumo fato_meta
fato_populacao fato_sia fato_sih fato_sih_detalhe fato_sih_rejeitada fato_sih_servico fato_sisab_validacao`.split(/\s+/);

export const inicial = {
  meses: [], unidades: [], financiamento: [], instrumento: [], grupo: [], subgrupo: [], procedimento: [], ocupacao: [],
  complexidade: [], especialidade: [], carater: [], alertaPilar: [], alertaSeveridade: [], indicadorPilar: [],
  tipoEquipe: [], componente: [], severidade: [], tipoUnidade: [], mesAlta: [], erro: [], ano: [], grupoSerie: []
};

const marcas = lista => lista.map(() => '?').join(',');
// WHERE a partir de condições fixas e de pares [expressão, lista, sufixo]; cada par vira `expressão IN (?,…)sufixo` só se houver seleção.
function onde(fixas, ...pares) {
  const termos = [...fixas], valores = [];
  for (const [expressao, lista, sufixo = ''] of pares) {
    if (!lista?.length) continue;
    const l = emLista(lista);
    termos.push(`${expressao} IN (${l.sql})${sufixo}`);
    valores.push(...l.valores);
  }
  return { sql: termos.length ? ' WHERE ' + termos.join(' AND ') : '', valores };
}
const consulta = (sql, parametros = []) => ({ sql, parametros });
const janela = campo => `competencia IN (SELECT competencia FROM dim_competencia WHERE ${campo})`;
const SENTIDO = { evasao: 'Residente atendido em outro município (evasão)', invasao: 'Não residente atendido no município (invasão)' };

// Filtros pelas colunas da dimensão de procedimento (os níveis Grupo › Subgrupo › Procedimento são descrições).
const porProcedimento = (alias, f) => [
  [`${alias}.procedimento IN (SELECT procedimento FROM dim_procedimento WHERE grupo_desc`, f.grupo, ')'],
  [`${alias}.procedimento IN (SELECT procedimento FROM dim_procedimento WHERE subgrupo_desc`, f.subgrupo, ')'],
  [`${alias}.procedimento IN (SELECT procedimento FROM dim_procedimento WHERE descricao`, f.procedimento, ')']
];

// Opções do filtro em árvore Grupo › Subgrupo › Procedimento: só os procedimentos que aparecem na tabela de fatos.
const opcoesProcedimento = (tabela, condicao = 'true') => `SELECT p.descricao AS id, p.descricao AS texto, COALESCE(MIN(p.grupo_desc), '(Em branco)') AS tipo, COALESCE(MIN(p.subgrupo_desc), '(Em branco)') AS tipo2
  FROM dim_procedimento p WHERE p.descricao IS NOT NULL AND p.procedimento IN (SELECT t.procedimento FROM ${tabela} t WHERE ${condicao} AND t.procedimento IS NOT NULL) GROUP BY 1 ORDER BY 1`;

// Cartões: MAX(valor_texto) por código em fato_indicador_resumo. `campos` = { chave: codigo }.
function cartoesResumo(campos) {
  const colunas = Object.entries(campos).map(([chave, codigo]) => `MAX(valor_texto) FILTER (WHERE codigo = '${codigo}') AS ${chave}`).join(', ');
  return consulta(`SELECT ${colunas} FROM fato_indicador_resumo`);
}
// Série mensal de indicadores: IF(HASONEVALUE(Mês), SUM(valor)) por código; o mês sem nenhum valor no gráfico não aparece.
function serieMensal(campos, meses) {
  const codigos = Object.values(campos);
  const selecao = Object.entries(campos).map(([chave, codigo]) => `SUM(m.valor) FILTER (WHERE m.codigo = '${codigo}') AS ${chave}`).join(', ');
  const w = onde([`m.codigo IN (${codigos.map(c => `'${c}'`).join(',')})`], ['m.competencia', meses]);
  return consulta(`SELECT c.competencia AS id, c.rotulo AS nome, ${selecao}
    FROM fato_indicador_mensal m JOIN dim_competencia c ON c.competencia = m.competencia${w.sql}
    GROUP BY c.competencia, c.rotulo, c.ordem HAVING COUNT(m.valor) > 0 ORDER BY c.ordem`, w.valores);
}

// ---------------------------------------------------------------- Painel
const CARTOES_PAINEL = { teto: 'MAC_TETO_UTIL_12M', producao: 'MAC_PRODUCAO_TOTAL', cobertura: 'APS_COBERTURA' };

export function consultasPainel(f = inicial) {
  const pilarAlerta = onde([], ['pilar', f.alertaPilar]);
  const severidade = onde([], ['severidade', f.alertaSeveridade]);
  const pilarIndicador = onde([], ['pilar', f.indicadorPilar]);
  const filtroPilar = pilarIndicador.sql.replace(' WHERE ', ' AND ');
  const cartaoIndicador = codigo => `(SELECT MAX(valor_texto) FROM fato_indicador_resumo WHERE codigo = '${codigo}'${filtroPilar})`;
  const codigos = Object.values(CARTOES_PAINEL);
  // CALCULATE(COUNTROWS, Severidade = "Crítico") substitui o filtro do segmentador Severidade: os cartões respeitam só o Pilar do alerta.
  const filtroAlerta = pilarAlerta.sql.replace(' WHERE ', ' AND ');
  return {
    cartoes: consulta(`SELECT
      (SELECT COUNT(*) FROM fato_alerta WHERE severidade = 'Crítico'${filtroAlerta}) AS criticos,
      (SELECT COUNT(*) FROM fato_alerta WHERE severidade = 'Atenção'${filtroAlerta}) AS atencao,
      (SELECT COUNT(*) FROM fato_meta) AS metas,
      (SELECT COUNT(*) FROM fato_meta WHERE situacao = 'Atingida') AS metas_atingidas,
      ${codigos.map((c, i) => cartaoIndicador(c) + ' AS ' + Object.keys(CARTOES_PAINEL)[i]).join(', ')}`,
    [...pilarAlerta.valores, ...pilarAlerta.valores, ...codigos.flatMap(() => pilarIndicador.valores)]),
    // Tabela sem medida: agrupa por combinação distinta; ordenada por Severidade (ordem_severidade). O desempate não é definido pelo modelo.
    alertas: consulta(`SELECT severidade, pilar, titulo, mensagem, mes, MIN(competencia) AS competencia, MIN(ordem_severidade) AS ordem_severidade
      FROM fato_alerta${onde([], ['pilar', f.alertaPilar], ['severidade', f.alertaSeveridade]).sql}
      GROUP BY severidade, pilar, titulo, mensagem, mes
      ORDER BY ordem_severidade, pilar, titulo, competencia`, [...pilarAlerta.valores, ...severidade.valores]),
    indicadores: consulta(`SELECT DISTINCT codigo, pilar, nome AS indicador, unidade, competencia, mes AS ultimo_mes,
        valor_texto, variacao_mensal, variacao_mensal_texto, variacao_anual, variacao_anual_texto,
        media_12m_texto, tendencia, avaliacao, meta_texto, situacao_meta, ordem
      FROM fato_indicador_resumo${pilarIndicador.sql} ORDER BY ordem, nome`, pilarIndicador.valores)
  };
}

// ---------------------------------------------------------------- Metas e problemas
export function consultasMetas(f) {
  const w = onde([], ['m.competencia', f.meses]);
  return {
    cartoes: consulta(`SELECT (SELECT COUNT(*) FROM dim_problema) AS problemas, (SELECT COUNT(*) FROM fato_meta) AS metas,
      (SELECT COUNT(*) FROM fato_meta WHERE situacao = 'Atingida') AS atingidas,
      (SELECT COUNT(*) FROM fato_alerta WHERE severidade = 'Crítico') AS criticos`),
    problemas: consulta(`SELECT id AS codigo, titulo AS problema, descricao, responsavel, situacao, indicadores
      FROM dim_problema ORDER BY id`),
    // fato_meta só se relaciona com dim_indicador: o segmentador Mês não a filtra.
    metas: consulta(`SELECT problema_titulo AS problema, indicador, meta_texto AS meta_definida,
      valor_texto AS valor_atual, mes, prazo_texto AS prazo, situacao, ordem_situacao
      FROM fato_meta ORDER BY ordem_situacao`),
    indicadoresDisponiveis: consulta(`SELECT codigo, nome FROM dim_indicador ORDER BY ordem, nome`),
    // Valor = SUM(valor) do mês; Meta = MAX(fato_meta.meta) do indicador (sem filtro de mês), só nos meses com valor.
    serieIndicador: consulta(`SELECT m.competencia, c.rotulo AS mes, m.codigo, SUM(m.valor) AS valor,
      (SELECT MAX(x.meta) FROM fato_meta x WHERE x.codigo = m.codigo) AS meta,
      (SELECT MAX(r.unidade) FROM fato_indicador_resumo r WHERE r.codigo = m.codigo) AS unidade
      FROM fato_indicador_mensal m JOIN dim_competencia c ON c.competencia = m.competencia${w.sql}
      GROUP BY m.competencia, c.rotulo, c.ordem, m.codigo HAVING SUM(m.valor) IS NOT NULL ORDER BY c.ordem`, w.valores)
  };
}

// ---------------------------------------------------------------- Financiamento MAC
export function consultasFinanceiro(f) {
  return {
    cartoes: consulta(`SELECT (SELECT SUM(valor_anual) FROM fato_mac_teto_resumo WHERE componente = 'Teto MAC') AS tetoAnual,
      (SELECT MAX(valor_texto) FROM fato_indicador_resumo WHERE codigo = 'MAC_TETO_UTIL_12M') AS utilizacao12m,
      (SELECT MAX(valor_texto) FROM fato_indicador_resumo WHERE codigo = 'MAC_PRODUCAO_TOTAL') AS producao,
      (SELECT MAX(valor_texto) FROM fato_indicador_resumo WHERE codigo = 'MAC_FNS_REPASSE') AS repasse,
      (SELECT MAX(valor_texto) FROM fato_indicador_resumo WHERE codigo = 'MAC_AMB_FAEC') AS faec`),
    producaoTeto: serieMensal({ producao: 'MAC_PRODUCAO_TOTAL', teto: 'MAC_TETO_MENSAL' }, f.meses),
    utilizacao: serieMensal({ qtd: 'MAC_TETO_UTIL' }, f.meses),
    utilizacao12m: serieMensal({ qtd: 'MAC_TETO_UTIL_12M' }, f.meses),
    componentes: serieMensal({ amb_mac: 'MAC_AMB_VALOR', hosp_mac: 'MAC_HOSP_VALOR', amb_faec: 'MAC_AMB_FAEC', hosp_faec: 'MAC_HOSP_FAEC' }, f.meses),
    evolucao: consulta(`SELECT CAST(ano AS VARCHAR) AS id, CAST(ano AS VARCHAR) AS nome, SUM(teto_anual) AS qtd
      FROM fato_mac_teto_evolucao GROUP BY ano ORDER BY ano`),
    composicao: consulta(`SELECT componente AS id, componente AS nome, SUM(valor_anual) AS qtd
      FROM fato_mac_teto_resumo WHERE componente <> 'Teto MAC' GROUP BY componente ORDER BY qtd DESC`),
    repasses: serieMensal({ qtd: 'MAC_FNS_REPASSE' }, f.meses)
  };
}

// ---------------------------------------------------------------- Produção ambulatorial (fato_sia, gestão municipal)
export function consultasAmbulatorial(f) {
  const sia = (doze, corpo) => {
    const w = onde(['f.gestao_municipal', ...(doze ? [`f.${janela('ultimos_12_sia')}`] : [])],
      ['f.competencia', f.meses], ['f.cnes', f.unidades], ['f.financiamento', f.financiamento], ['f.instrumento', f.instrumento],
      ['f.complexidade', f.complexidade], ...porProcedimento('f', f),
      ['f.cbo IN (SELECT cbo FROM dim_cbo WHERE descricao', f.ocupacao, ')']);
    return consulta(corpo(w.sql), w.valores);
  };
  const nivel = f.subgrupo.length ? 'p.descricao' : f.grupo.length ? 'p.subgrupo_desc' : 'p.grupo_desc';
  const ligaProc = 'LEFT JOIN dim_procedimento p ON p.procedimento = f.procedimento';
  return {
    cartoes: cartoesResumo({ qtd: 'MAC_AMB_QTD', valor: 'MAC_AMB_VALOR', taxa: 'MAC_AMB_APROVACAO', glosa: 'MAC_AMB_GLOSA', oci: 'MAC_OCI_QTD' }),
    linhaQtd: serieMensal({ qtd: 'MAC_AMB_QTD' }, f.meses),
    linhaValor: serieMensal({ qtd: 'MAC_AMB_VALOR' }, f.meses),
    grupos: sia(true, w => `SELECT COALESCE(${nivel}, '(Em branco)') AS nome, SUM(f.valor_aprovado) AS valor, SUM(f.qtd_aprovada) AS qtd
      FROM fato_sia f ${ligaProc}${w} GROUP BY 1`),
    ocupacoes: sia(true, w => `SELECT COALESCE(c.descricao, '(Em branco)') AS nome, SUM(f.qtd_aprovada) AS qtd, SUM(f.valor_aprovado) AS valor
      FROM fato_sia f LEFT JOIN dim_cbo c ON c.cbo = f.cbo${w} GROUP BY 1`),
    estabelecimentos: sia(true, w => `SELECT COALESCE(e.nome, '(Em branco)') AS nome, MIN(f.cnes) AS id, SUM(f.valor_aprovado) AS valor, SUM(f.qtd_aprovada) AS qtd
      FROM fato_sia f LEFT JOIN dim_estabelecimento e ON e.cnes = f.cnes${w} GROUP BY 1`),
    instrumentos: sia(true, w => `SELECT COALESCE(i.codigo, '') AS id, COALESCE(i.descricao, '(Em branco)') AS nome, SUM(f.qtd_aprovada) AS qtd, SUM(f.valor_aprovado) AS valor
      FROM fato_sia f LEFT JOIN dim_instrumento i ON i.codigo = f.instrumento${w} GROUP BY 1, 2`),
    complexidades: sia(false, w => `SELECT c.rotulo AS mes, COALESCE(k.codigo, '') AS id, COALESCE(k.descricao, '(Em branco)') AS nome, SUM(f.valor_aprovado) AS valor, SUM(f.qtd_aprovada) AS qtd
      FROM fato_sia f JOIN dim_competencia c ON c.competencia = f.competencia
      LEFT JOIN dim_complexidade_sia k ON k.codigo = f.complexidade${w}
      GROUP BY c.rotulo, c.ordem, k.codigo, k.descricao, k.ordem ORDER BY c.ordem, k.ordem`),
    procedimentos: sia(true, w => `SELECT COALESCE(p.descricao, '(Em branco)') AS nome, SUM(f.valor_aprovado) AS valor, SUM(f.qtd_aprovada) AS qtd
      FROM fato_sia f ${ligaProc}${w} GROUP BY 1`)
  };
}

// ---------------------------------------------------------------- Produção hospitalar (fato_sih, gestão municipal)
export function consultasHospital(f) {
  const sih = (corpo) => {
    const w = onde(['f.gestao_municipal', `f.${janela('ultimos_12_sih')}`],
      ['f.competencia', f.meses], ['f.cnes', f.unidades], ['f.especialidade', f.especialidade], ['f.carater', f.carater],
      ...porProcedimento('f', f));
    return consulta(corpo(w.sql), w.valores);
  };
  return {
    cartoes: cartoesResumo({ qtd: 'MAC_HOSP_AIH', valor: 'MAC_HOSP_VALOR', permanencia: 'MAC_HOSP_PERMANENCIA', mortalidade: 'MAC_HOSP_MORTALIDADE', eletivas: 'MAC_CIRURGIAS_ELETIVAS', rejeicao: 'MAC_HOSP_REJEICAO' }),
    linhaQtd: serieMensal({ qtd: 'MAC_HOSP_AIH' }, f.meses),
    linhaValor: serieMensal({ qtd: 'MAC_HOSP_VALOR' }, f.meses),
    especialidades: sih(w => `SELECT COALESCE(k.codigo, '') AS id, COALESCE(k.descricao, '(Em branco)') AS nome, SUM(f.aih) AS qtd
      FROM fato_sih f LEFT JOIN dim_especialidade_leito k ON k.codigo = f.especialidade${w} GROUP BY 1, 2`),
    hospitais: sih(w => `SELECT COALESCE(e.nome, '(Em branco)') AS nome, MIN(f.cnes) AS id, SUM(f.aih) AS qtd
      FROM fato_sih f LEFT JOIN dim_estabelecimento e ON e.cnes = f.cnes${w} GROUP BY 1`),
    permanencia: serieMensal({ qtd: 'MAC_HOSP_PERMANENCIA' }, f.meses),
    mortalidade: serieMensal({ qtd: 'MAC_HOSP_MORTALIDADE' }, f.meses),
    cirurgias: serieMensal({ qtd: 'MAC_CIRURGIAS_ELETIVAS' }, f.meses),
    rejeicao: serieMensal({ qtd: 'MAC_HOSP_REJEICAO' }, f.meses),
    procedimentos: sih(w => `SELECT COALESCE(p.descricao, '(Em branco)') AS nome, MIN(f.procedimento) AS id, SUM(f.aih) AS qtd
      FROM fato_sih f LEFT JOIN dim_procedimento p ON p.procedimento = f.procedimento${w} GROUP BY 1`)
  };
}

// ---------------------------------------------------------------- Regionalização e acesso (fato_fluxo, todas as gestões)
export function consultasRegional(f) {
  const fluxo = (tipo, sentido, doze, medida, rotulo, juncao) => {
    // Procedimento principal da internação: só o fluxo hospitalar tem a coluna preenchida.
    const w = onde([`f.tipo = '${tipo}'`, `f.sentido = '${sentido}'`, `f.${janela(doze)}`], ['f.competencia', f.meses],
      ...(tipo === 'Hospitalar' ? porProcedimento('f', f) : []));
    return consulta(`SELECT COALESCE(${rotulo}, '(Em branco)') AS nome, SUM(f.${medida}) AS qtd
      FROM fato_fluxo f ${juncao}${w.sql} GROUP BY 1`, w.valores);
  };
  return {
    cartoes: cartoesResumo({ evasaoHosp: 'MAC_EVASAO_HOSP', invasaoHosp: 'MAC_INVASAO_HOSP', saldo: 'MAC_SALDO_DESLOCAMENTO', evasaoAmb: 'MAC_EVASAO_AMB', invasaoAmb: 'MAC_INVASAO_AMB' }),
    hospitalar: serieMensal({ evasao: 'MAC_EVASAO_HOSP', invasao: 'MAC_INVASAO_HOSP' }, f.meses),
    ambulatorial: serieMensal({ evasao: 'MAC_EVASAO_AMB', invasao: 'MAC_INVASAO_AMB' }, f.meses),
    saldo: serieMensal({ qtd: 'MAC_SALDO_DESLOCAMENTO' }, f.meses),
    saidasHosp: fluxo('Hospitalar', SENTIDO.evasao, 'ultimos_12_sih', 'registros', 'd.rotulo', 'LEFT JOIN dim_municipio_destino d ON d.ibge6 = f.municipio_atendimento'),
    entradasHosp: fluxo('Hospitalar', SENTIDO.invasao, 'ultimos_12_sih', 'registros', 'o.rotulo', 'LEFT JOIN dim_municipio_origem o ON o.ibge6 = f.municipio_residencia'),
    saidasAmb: fluxo('Ambulatorial', SENTIDO.evasao, 'ultimos_12_sia', 'quantidade', 'd.rotulo', 'LEFT JOIN dim_municipio_destino d ON d.ibge6 = f.municipio_atendimento'),
    hospitaisReferencia: fluxo('Hospitalar', SENTIDO.evasao, 'ultimos_12_sih', 'registros', 'e.nome', 'LEFT JOIN dim_estabelecimento e ON e.cnes = f.cnes'),
    // Tabela com filtro fixo dimensao = 'Regulação e acesso'.
    regulacao: consulta(`SELECT DISTINCT nome AS indicador, mes AS ultimo_mes, valor_texto, variacao_mensal_texto, media_12m_texto,
        tendencia, meta_texto, situacao_meta, ordem
      FROM fato_indicador_resumo WHERE dimensao = 'Regulação e acesso' ORDER BY ordem, nome`)
  };
}

// ---------------------------------------------------------------- Atenção Primária
export function consultasAPS(f) {
  const meses12 = janela('ultimos_12');
  const wProd = onde(["p.modelo = 'ATENDIMENTO_INDIVIDUAL'", "p.medida = 'QTD_ATENDIMENTOS'", "p.dimensao = 'categoriaProfissional'", `p.${meses12}`],
    ['p.competencia', f.meses], ['p.tipo_equipe', f.tipoEquipe]);
  const wEq = onde(['e.ultima_parcela'], ['e.parcela', f.meses]);
  return {
    cartoes: cartoesResumo({ cobertura: 'APS_COBERTURA', saudeBucal: 'APS_COBERTURA_SB', acs: 'APS_COBERTURA_ACS', equipes: 'APS_EQUIPES_PAGAS', sisab: 'APS_SISAB_APROVACAO', icsap: 'APS_ICSAP' }),
    cobertura: serieMensal({ cobertura: 'APS_COBERTURA', saudeBucal: 'APS_COBERTURA_SB', acs: 'APS_COBERTURA_ACS' }, f.meses),
    atendimentos: serieMensal({ qtd: 'APS_ATEND_INDIVIDUAIS' }, f.meses),
    visitas: serieMensal({ visitas: 'APS_VISITAS', odontologia: 'APS_ATEND_ODONTO' }, f.meses),
    profissionais: consulta(`SELECT p.categoria AS id, p.categoria AS nome, SUM(p.valor) AS qtd FROM fato_aps_producao p${wProd.sql} GROUP BY p.categoria`, wProd.valores),
    equipes: consulta(`SELECT e.componente AS id, e.componente AS nome, SUM(e.teto) AS teto, SUM(e.credenciado) AS credenciado, SUM(e.pago) AS pago
      FROM fato_aps_equipe_pagamento e${wEq.sql} GROUP BY e.componente ORDER BY teto DESC`, wEq.valores),
    repasse: serieMensal({ qtd: 'APS_REPASSE' }, f.meses),
    sisab: serieMensal({ qtd: 'APS_SISAB_APROVACAO' }, f.meses),
    icsap: serieMensal({ qtd: 'APS_ICSAP' }, f.meses)
  };
}

// ---------------------------------------------------------------- Procedimentos da APS (fato_aps_sigtap)
export function consultasProcedimentosAPS(f) {
  const filtroProc = { grupo: f.grupo, subgrupo: f.subgrupo, procedimento: [] };
  const sigtap = (extras, corpo, meses = f.meses, locais = []) => {
    const w = onde(extras, ['s.competencia', meses], ...porProcedimento('s', filtroProc), ...locais);
    return consulta(corpo(w.sql), w.valores);
  };
  const ligaProc = 'LEFT JOIN dim_procedimento p ON p.procedimento = s.procedimento';
  const ligaMes = 'JOIN dim_competencia c ON c.competencia = s.competencia';
  const doze = [`s.${janela('ultimos_12')}`];
  // Comparativo "O que mudou no último mês": u e a ignoram o segmentador Mês (REMOVEFILTERS(dim_competencia)); respeitam grupo/subgrupo.
  const wU = onde([], ...porProcedimento('s', filtroProc));
  const wTotal = onde(doze, ['s.competencia', f.meses], ...porProcedimento('s', filtroProc));
  const wMeses = onde(doze, ['s.competencia', f.meses]);
  const comparativo = consulta(`WITH u AS (SELECT MAX(competencia) AS mes FROM fato_aps_sigtap),
      a AS (SELECT MAX(competencia) AS mes FROM fato_aps_sigtap WHERE competencia < (SELECT mes FROM u)),
      ultimo AS (SELECT s.procedimento, SUM(s.quantidade) AS v FROM fato_aps_sigtap s${wU.sql ? wU.sql + ' AND' : ' WHERE'} s.competencia = (SELECT mes FROM u) GROUP BY 1),
      anterior AS (SELECT s.procedimento, SUM(s.quantidade) AS v FROM fato_aps_sigtap s${wU.sql ? wU.sql + ' AND' : ' WHERE'} s.competencia = (SELECT mes FROM a) GROUP BY 1),
      total AS (SELECT s.procedimento, SUM(s.quantidade) AS v FROM fato_aps_sigtap s${wTotal.sql} GROUP BY 1),
      n AS (SELECT COUNT(DISTINCT s.competencia) AS meses FROM fato_aps_sigtap s${wMeses.sql}),
      chaves AS (SELECT procedimento FROM ultimo UNION SELECT procedimento FROM anterior UNION SELECT procedimento FROM total)
    SELECT k.procedimento AS codigo, COALESCE(p.descricao, '(Em branco)') AS procedimento, COALESCE(p.grupo_desc, '(Em branco)') AS grupo,
      ultimo.v AS ultimo, anterior.v AS anterior,
      CASE WHEN anterior.v > 0 THEN 100.0 * (COALESCE(ultimo.v, 0) - anterior.v) / anterior.v END AS variacao,
      total.v / NULLIF((SELECT meses FROM n), 0) AS media, total.v AS total
    FROM chaves k LEFT JOIN dim_procedimento p ON p.procedimento = k.procedimento
      LEFT JOIN ultimo ON ultimo.procedimento = k.procedimento LEFT JOIN anterior ON anterior.procedimento = k.procedimento
      LEFT JOIN total ON total.procedimento = k.procedimento
    ORDER BY ultimo.v DESC NULLS LAST, 2`, [...wU.valores, ...wU.valores, ...wTotal.valores, ...wMeses.valores]);
  return {
    cartoes: cartoesResumo({ total: 'APS_PROCEDIMENTOS', distintos: 'APS_PROC_SIGTAP_DISTINTOS', semSigtap: 'APS_PROC_SEM_SIGTAP', pressao: 'APS_PROC_PRESSAO', glicemia: 'APS_PROC_GLICEMIA', citopatologico: 'APS_PROC_CITOPATOLOGICO' }),
    // Procedimentos da APS (12 meses) por Grupo › Subgrupo › Procedimento.
    hierarquia: sigtap(doze, w => `SELECT COALESCE(p.grupo_desc, '(Em branco)') AS grupo, COALESCE(p.subgrupo_desc, '(Em branco)') AS subgrupo,
      s.procedimento AS codigo, COALESCE(p.descricao, '(Em branco)') AS procedimento, SUM(s.quantidade) AS qtd
      FROM fato_aps_sigtap s ${ligaProc}${w} GROUP BY ALL`),
    // [Procedimentos da APS (12 meses)] com o mês no eixo: o mês só aparece se estiver na janela de 12 meses.
    serie: sigtap(doze, w => `SELECT c.competencia AS id, c.rotulo AS nome, SUM(s.quantidade) AS qtd
      FROM fato_aps_sigtap s ${ligaMes} ${ligaProc}${w} GROUP BY c.competencia, c.rotulo, c.ordem ORDER BY c.ordem`),
    // Segmentador local do gráfico (só ele): Grupo; filtro de visual [Procedimentos da APS] > 0.
    grupos: sigtap([], w => `SELECT c.competencia AS id, c.rotulo AS nome, COALESCE(p.grupo_desc, '(Em branco)') AS grupo, SUM(s.quantidade) AS qtd
      FROM fato_aps_sigtap s ${ligaMes} ${ligaProc}${w}
      GROUP BY c.competencia, c.rotulo, c.ordem, p.grupo_desc HAVING SUM(s.quantidade) > 0 ORDER BY c.ordem, 3`, f.meses,
      [['p.grupo_desc', f.grupoSerie]]),
    acompanhados: serieMensal({ pressao: 'APS_PROC_PRESSAO', glicemia: 'APS_PROC_GLICEMIA', citopatologico: 'APS_PROC_CITOPATOLOGICO' }, f.meses),
    comparativo
  };
}

// ---------------------------------------------------------------- CNES
export function consultasCNES(f) {
  const ultimoMes = '(SELECT MAX(competencia) FROM fato_cnes_estabelecimento)';
  const wMud = onde([], ['categoria', f.componente], ['severidade', f.severidade]);
  const wLeito = onde([`l.competencia = ${ultimoMes}`], ['l.competencia', f.meses], ['l.cnes', f.unidades]);
  const wHab = onde(['h.vigente', `h.competencia = ${ultimoMes}`], ['h.competencia', f.meses], ['h.cnes', f.unidades]);
  const wMov = onde(["m.nivel = 'Município'"], ['m.competencia', f.meses]);
  return {
    cartoes: cartoesResumo({ CNES_ESTAB_SUS: 'CNES_ESTAB_SUS', CNES_PROF_SUS: 'CNES_PROF_SUS', CNES_MEDICOS_ESPECIALISTAS: 'CNES_MEDICOS_ESPECIALISTAS',
      CNES_LEITOS_SUS: 'CNES_LEITOS_SUS', CNES_EQUIPES_APS: 'CNES_EQUIPES_APS', CNES_HABILITACOES: 'CNES_HABILITACOES' }),
    // Sem relação com dimensão alguma: Mês e Estabelecimento não filtram; só Componente e Severidade.
    mudancas: consulta(`SELECT mes, MIN(competencia) AS competencia, severidade, categoria, tipo, estabelecimento, item, SUM(variacao) AS variacao
      FROM fato_cnes_mudanca${wMud.sql}
      GROUP BY mes, severidade, categoria, tipo, estabelecimento, item
      ORDER BY competencia DESC, MIN(ordem_severidade), categoria, estabelecimento, item`, wMud.valores),
    profissionais: serieMensal({ profissionais: 'CNES_PROF_SUS' }, f.meses),
    medicos: serieMensal({ medicos: 'CNES_MEDICOS_SUS', especialistas: 'CNES_MEDICOS_ESPECIALISTAS' }, f.meses),
    movimentos: consulta(`SELECT c.competencia AS id, c.rotulo AS nome, SUM(m.entradas) AS entradas, SUM(m.saidas) AS saidas
      FROM fato_cnes_movimento m JOIN dim_competencia c ON c.competencia = m.competencia${wMov.sql}
      GROUP BY c.competencia, c.rotulo, c.ordem ORDER BY c.ordem`, wMov.valores),
    cargaHoraria: serieMensal({ carga_horaria: 'CNES_CH_ESPECIALISTAS' }, f.meses),
    leitos: serieMensal({ leitos: 'CNES_LEITOS_SUS' }, f.meses),
    servicos: serieMensal({ servicos: 'CNES_SERVICOS_SUS', habilitacoes: 'CNES_HABILITACOES' }, f.meses),
    // Medidas "(último mês)": competência mais recente do cadastro ∩ segmentador Mês (mês diferente do último esvazia o gráfico).
    leitosEspecialidade: consulta(`SELECT l.especialidade_desc AS nome, SUM(l.sus) AS valor FROM fato_cnes_leito l${wLeito.sql}
      GROUP BY l.especialidade_desc HAVING SUM(l.sus) IS NOT NULL ORDER BY valor DESC`, wLeito.valores),
    habilitacoesVigentes: consulta(`SELECT h.descricao AS nome, COUNT(*) AS valor FROM fato_cnes_habilitacao h${wHab.sql}
      GROUP BY h.descricao ORDER BY valor DESC`, wHab.valores),
    // [Cruzamento capacidade × produção]: SELECTEDVALUE por linha da tabela (Alerta); vazio fora das regras A08/A09.
    cruzamentos: consulta(`SELECT titulo, cruzamento FROM (SELECT titulo, CASE WHEN COUNT(DISTINCT regra) = 1 AND MIN(regra) IN ('A08','A09')
        AND COUNT(DISTINCT mensagem) = 1 THEN MIN(mensagem) END AS cruzamento, MIN(ordem_severidade) AS o FROM fato_alerta GROUP BY titulo)
      WHERE cruzamento IS NOT NULL ORDER BY o, titulo`)
  };
}

// ---------------------------------------------------------------- Reprocessamentos (e subtela Reprocessamentos AIH)
function reprocessamento(f, { erro = false } = {}) {
  const wEstab = onde([], ['r.cnes', f.unidades], ['r.cnes IN (SELECT cnes FROM dim_estabelecimento WHERE tipo_unidade_desc', f.tipoUnidade, ')']);
  const w = onde([], ['r.cnes', f.unidades], ['r.cnes IN (SELECT cnes FROM dim_estabelecimento WHERE tipo_unidade_desc', f.tipoUnidade, ')'],
    ['r.competencia_alta', f.mesAlta], ...(erro ? [['r.desc_erro', f.erro]] : []));
  return { w, wEstab };
}

export function consultasReprocessamentos(f) {
  const { w } = reprocessamento(f);
  const q = corpo => consulta(corpo(w.sql), w.valores);
  return {
    // AIH rejeitadas = DISTINCTCOUNT(AIH) (0 sem dados); Taxa = DIVIDE(reprocessadas, rejeitadas, 0);
    // Valor rejeitado / Diferença geral = SUM com primeira_ocorrencia = 1 (COALESCE 0).
    cartoes: q(sql => `SELECT COUNT(DISTINCT r.aih) AS rejeitadas,
      COALESCE(COUNT(DISTINCT r.aih) FILTER (WHERE r.situacao = 'Reprocessada'), 0) AS reprocessadas,
      COALESCE(SUM(r.valor_rejeitado) FILTER (WHERE r.primeira_ocorrencia = 1), 0) AS valor_rejeitado,
      COALESCE(SUM(r.diferenca) FILTER (WHERE r.primeira_ocorrencia = 1), 0) AS diferenca,
      COALESCE(SUM(r.diferenca) FILTER (WHERE r.primeira_ocorrencia = 1 AND r.diferenca > 0), 0) AS ganhos,
      COALESCE(SUM(r.diferenca) FILTER (WHERE r.primeira_ocorrencia = 1 AND r.diferenca < 0), 0) AS perdas
      FROM fato_aih_reprocessamento r${sql}`),
    erros: q(sql => `SELECT r.desc_erro AS erro, COUNT(*) AS quantidade FROM fato_aih_reprocessamento r${sql}
      GROUP BY r.desc_erro ORDER BY quantidade DESC, erro`),
    situacao: q(sql => `SELECT r.situacao AS situacao, COUNT(DISTINCT r.aih) AS quantidade FROM fato_aih_reprocessamento r${sql}
      GROUP BY r.situacao ORDER BY r.situacao`)
  };
}

// ---------------------------------------------------------------- Detalhe: subtelas SIH, SIA, Serviços profissionais, Reprocessamentos AIH
export function consultasDetalhe(tipo, f) {
  const comuns = (alias) => [[`${alias}.cnes`, f.unidades], [`${alias}.cnes IN (SELECT cnes FROM dim_estabelecimento WHERE tipo_unidade_desc`, f.tipoUnidade, ')'],
    [`${alias}.procedimento IN (SELECT procedimento FROM dim_procedimento WHERE descricao`, f.procedimento, ')'], ['c.ano_texto', f.ano]];
  // Procedimento, Ano e Erro não entram mais na consulta: a tela filtra pelas colunas, sobre todas as linhas.
  if (tipo === 'SIH') {
    const w = onde([], ...comuns('f'));
    return { linhas: consulta(`SELECT c.ano_texto AS ano, c.mes_nome AS mes, f.procedimento AS codigo, COALESCE(p.descricao, '(Em branco)') AS procedimento,
        SUM(f.valor_sp) AS valor_sp, SUM(f.valor_sh) AS valor_sh, SUM(f.valor_total) AS valor_total,
        SUM(f.valor_total) / NULLIF(SUM(f.dias_permanencia), 0) AS valor_medio_diaria,
        SUM(f.valor_total) / NULLIF(SUM(f.aih), 0) AS valor_medio_aih,
        SUM(f.dias_permanencia) / NULLIF(SUM(f.aih), 0) AS media_permanencia,
        SUM(f.dias_permanencia) AS diarias, f.cid AS cid
      FROM fato_sih_detalhe f JOIN dim_competencia c ON c.competencia = f.competencia
      LEFT JOIN dim_procedimento p ON p.procedimento = f.procedimento${w.sql}
      GROUP BY c.ano, c.ano_texto, c.mes_numero, c.mes_nome, f.procedimento, p.descricao, f.cid
      ORDER BY c.ano, c.mes_numero, 4, f.cid`, w.valores) };
  }
  if (tipo === 'SIA') {
    const w = onde([], ...comuns('f'));
    // Qtd./Valor não aprovado: só diferença positiva no agregado do contexto (IF(d > 0, d)).
    return { linhas: consulta(`SELECT c.ano_texto AS ano, c.mes_nome AS mes, f.procedimento AS codigo, COALESCE(p.descricao, '(Em branco)') AS procedimento,
        SUM(f.qtd_apresentada) AS qtd_apresentada, SUM(f.qtd_aprovada) AS qtd_aprovada,
        SUM(f.valor_apresentado) AS valor_apresentado, SUM(f.valor_aprovado) AS valor_aprovado,
        CASE WHEN SUM(f.qtd_apresentada - f.qtd_aprovada) > 0 THEN SUM(f.qtd_apresentada - f.qtd_aprovada) END AS qtd_rejeitada,
        CASE WHEN SUM(f.valor_apresentado - f.valor_aprovado) > 0 THEN SUM(f.valor_apresentado - f.valor_aprovado) END AS valor_rejeitado,
        COALESCE((CASE WHEN SUM(f.qtd_apresentada - f.qtd_aprovada) > 0 THEN SUM(f.qtd_apresentada - f.qtd_aprovada) END) / NULLIF(SUM(f.qtd_apresentada), 0), 0) AS rejeicao_qtd,
        COALESCE((CASE WHEN SUM(f.valor_apresentado - f.valor_aprovado) > 0 THEN SUM(f.valor_apresentado - f.valor_aprovado) END) / NULLIF(SUM(f.valor_apresentado), 0), 0) AS rejeicao_valor,
        p.subgrupo AS cod_subgrupo, p.subgrupo_desc AS subgrupo
      FROM fato_sia f JOIN dim_competencia c ON c.competencia = f.competencia
      LEFT JOIN dim_procedimento p ON p.procedimento = f.procedimento${w.sql}
      GROUP BY c.ano, c.ano_texto, c.mes_numero, c.mes_nome, f.procedimento, p.descricao, p.subgrupo, p.subgrupo_desc
      ORDER BY c.ano, c.mes_numero, 4`, w.valores) };
  }
  if (tipo === 'Serviços profissionais') {
    const w = onde([], ...comuns('f'));
    return { linhas: consulta(`SELECT c.rotulo AS competencia, c.ordem AS ordem_competencia, f.aih_numero AS aih, f.procedimento AS codigo, COALESCE(p.descricao, '(Em branco)') AS procedimento,
        SUM(f.valor_ato) AS valor_ato, SUM(f.qtd_procedimento) AS qtd_procedimento
      FROM fato_sih_servico f JOIN dim_competencia c ON c.competencia = f.competencia
      LEFT JOIN dim_procedimento p ON p.procedimento = f.procedimento${w.sql}
      GROUP BY c.ordem, c.rotulo, f.aih_numero, f.procedimento, p.descricao
      ORDER BY c.ordem, f.aih_numero, 4`, w.valores) };
  }
  // Reprocessamentos AIH
  const { w, wEstab } = reprocessamento(f, { erro: true });
  const porAih = coluna => `(SELECT MAX(r2.${coluna}) FROM fato_aih_reprocessamento r2 WHERE r2.aih = r.aih AND r2.primeira_ocorrencia = 1${wEstab.sql ? wEstab.sql.replace(' WHERE ', ' AND ').replaceAll('r.', 'r2.') : ''})`;
  const cartao = filtro => `COALESCE(SUM(r.diferenca) FILTER (WHERE r.primeira_ocorrencia = 1${filtro}), 0)`;
  return {
    cartoes: consulta(`SELECT ${cartao(' AND r.diferenca > 0')} AS ganhos, ${cartao(' AND r.diferenca < 0')} AS perdas, ${cartao('')} AS diferenca
      FROM fato_aih_reprocessamento r${w.sql}`, w.valores),
    // Valor rejeitado/aprovado/Diferença da AIH: SUMX(VALUES(AIH), CALCULATE(MAX(col), ALLEXCEPT(tabela, AIH), primeira_ocorrencia = 1)).
    linhas: consulta(`SELECT DISTINCT r.situacao AS situacao, r.aih AS aih, r.desc_erro AS erro, r.mes_rejeicao AS mes_rejeicao,
        r.mes_aprovacao AS mes_aprovacao, r.procedimento_realizado AS procedimento_realizado, r.competencia_rejeicao AS ordem_mes,
        ${porAih('valor_rejeitado')} AS valor_rejeitado, ${porAih('valor_aprovado')} AS valor_aprovado, ${porAih('diferenca')} AS diferenca
      FROM fato_aih_reprocessamento r${w.sql} ORDER BY ordem_mes, r.aih, erro`, [...wEstab.valores, ...wEstab.valores, ...wEstab.valores, ...w.valores])
  };
}

// ---------------------------------------------------------------- Início
export function consultasInicio() {
  return {
    municipio: consulta('SELECT nome, uf, ibge6 FROM dim_municipio LIMIT 1'),
    periodo: consulta(`SELECT (SELECT rotulo FROM dim_competencia ORDER BY ordem LIMIT 1) AS inicio,
      (SELECT rotulo FROM dim_competencia ORDER BY ordem DESC LIMIT 1) AS fim`)
  };
}

// ---------------------------------------------------------------- Opções dos segmentadores (valores das dimensões)
export function consultasOpcoes() {
  const lista = sql => consulta(sql);
  return {
    meses: lista('SELECT competencia AS id, rotulo AS texto FROM dim_competencia ORDER BY ordem'),
    unidades: lista('SELECT cnes AS id, rotulo AS texto, tipo_unidade_desc AS tipo FROM dim_estabelecimento ORDER BY rotulo'),
    financiamento: lista('SELECT codigo AS id, descricao AS texto FROM dim_financiamento ORDER BY ordem'),
    instrumento: lista('SELECT codigo AS id, descricao AS texto FROM dim_instrumento ORDER BY ordem'),
    especialidade: lista('SELECT codigo AS id, descricao AS texto FROM dim_especialidade_leito ORDER BY descricao'),
    carater: lista('SELECT codigo AS id, descricao AS texto FROM dim_carater ORDER BY ordem'),
    tipoEquipe: lista('SELECT DISTINCT tipo_equipe AS id, tipo_equipe AS texto FROM fato_aps_producao WHERE tipo_equipe IS NOT NULL ORDER BY 1'),
    grupo: lista('SELECT DISTINCT grupo_desc AS id, grupo_desc AS texto FROM dim_procedimento WHERE grupo_desc IS NOT NULL ORDER BY 1'),
    subgrupo: lista('SELECT subgrupo_desc AS id, subgrupo_desc AS texto, MIN(grupo_desc) AS tipo FROM dim_procedimento WHERE subgrupo_desc IS NOT NULL GROUP BY 1 ORDER BY 1'),
    // Procedimentos (com grupo e subgrupo) de cada base, para o filtro em árvore.
    arvoreProcSia: lista(opcoesProcedimento('fato_sia')),
    arvoreProcSih: lista(opcoesProcedimento('fato_sih')),
    arvoreProcFluxo: lista(opcoesProcedimento('fato_fluxo', "tipo = 'Hospitalar'")),
    componente: lista('SELECT DISTINCT categoria AS id, categoria AS texto FROM fato_cnes_mudanca WHERE categoria IS NOT NULL ORDER BY 1'),
    severidade: lista('SELECT severidade AS id, severidade AS texto FROM fato_cnes_mudanca GROUP BY severidade ORDER BY MIN(ordem_severidade)'),
    tipoUnidade: lista('SELECT DISTINCT tipo_unidade_desc AS id, tipo_unidade_desc AS texto FROM dim_estabelecimento WHERE tipo_unidade_desc IS NOT NULL ORDER BY 1'),
    mesAlta: lista('SELECT competencia_alta AS id, MIN(mes_alta) AS texto FROM fato_aih_reprocessamento WHERE competencia_alta IS NOT NULL GROUP BY competencia_alta ORDER BY 1'),
    erro: lista('SELECT DISTINCT desc_erro AS id, desc_erro AS texto FROM fato_aih_reprocessamento WHERE desc_erro IS NOT NULL ORDER BY 1'),
    alertaPilar: lista('SELECT DISTINCT pilar AS id, pilar AS texto FROM fato_alerta ORDER BY 1'),
    alertaSeveridade: lista('SELECT severidade AS id, severidade AS texto FROM fato_alerta GROUP BY severidade ORDER BY MIN(ordem_severidade)'),
    indicadorPilar: lista('SELECT DISTINCT pilar AS id, pilar AS texto FROM fato_indicador_resumo ORDER BY 1'),
    ano: lista('SELECT DISTINCT ano_texto AS id, ano_texto AS texto FROM dim_competencia ORDER BY 1'),
    procedimentoSih: lista('SELECT DISTINCT p.descricao AS id, p.descricao AS texto FROM fato_sih_detalhe f JOIN dim_procedimento p ON p.procedimento = f.procedimento ORDER BY 1'),
    procedimentoSia: lista('SELECT DISTINCT p.descricao AS id, p.descricao AS texto FROM fato_sia f JOIN dim_procedimento p ON p.procedimento = f.procedimento ORDER BY 1'),
    procedimentoServico: lista('SELECT DISTINCT p.descricao AS id, p.descricao AS texto FROM fato_sih_servico f JOIN dim_procedimento p ON p.procedimento = f.procedimento ORDER BY 1')
  };
}

// Consultas de cada página (as páginas "inicio" e "detalhe" têm tratamento próprio).
export const porPagina = {
  painel: consultasPainel, metas: consultasMetas, financeiro: consultasFinanceiro, ambulatorial: consultasAmbulatorial,
  hospitalar: consultasHospital, regional: consultasRegional, aps: consultasAPS, aps_procedimentos: consultasProcedimentosAPS,
  cnes: consultasCNES, reprocessamentos: consultasReprocessamentos
};
