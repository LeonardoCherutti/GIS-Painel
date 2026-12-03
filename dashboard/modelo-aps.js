// Consultas do estudo APS sobre os Parquets do modelo (R2: aps/<ibge6>/).
// Fonte da regra: auditoria do Power BI (2-aps: modelo_semantico, medidas_dax, inventario, 04-aps). O Power BI é o gabarito.
// Convenções reproduzidas:
//  - Medidas de SIA, SIH, CNES e SISAB só somam estabelecimentos com no_escopo = TRUE (gestão municipal).
//  - Segmentadores de Estabelecimento e Tipo de unidade usam dim_estabelecimento_sel (só estabelecimentos no escopo) e filtram dim_estabelecimento.
//  - fato_sia_mensal e fato_sisab_validacao ligam por CNES; fato_cnes_* ligam por co_unidade.
//  - Medida que devolve vazio (BLANK) some do gráfico; as que devolvem o texto "0" mantêm o mês com valor zero.
//  - Rankings "N maiores": RANKX denso sobre ALL(coluna) com a medida no contexto dos segmentadores; valor vazio sai do ranking.
//  - Aprovados MAC por mês: a série hospitalar repete o total (ISFILTERED falso), igual ao relatório original.
import { onde, consulta } from './sql.js';

// Parquets lidos pelo modelo. fato_aps_sigtap só existe nos municípios com Ficha de Procedimentos: sem ela a tabela fica vazia (resultado válido).
export const TABELAS_APS = `dim_cbo dim_competencia_APS dim_competencia_SIA dim_competencia_SIH dim_estabelecimento dim_financiamento dim_municipio
dim_procedimento dim_quadrimestre fato_aps_classificacao fato_aps_classificacao_dimensao fato_aps_cobertura_oficial fato_aps_conceito_indicador
fato_aps_credenciamento fato_aps_equipe_pagamento fato_aps_plano fato_aps_producao fato_aps_suspensao fato_cnes_equipe fato_cnes_vinculo
fato_equipe_sem_financiamento fato_fns_repasse fato_fragilidade_cnes fato_indicador fato_mac_teto_evolucao fato_mac_teto_portaria fato_mac_teto_resumo
fato_populacao fato_produtividade_vinculo fato_sia_mensal fato_sih_mensal fato_sisab_validacao`.split(/\s+/);
export const OPCIONAIS_APS = {
  fato_aps_sigtap: 'SELECT NULL::VARCHAR AS competencia, NULL::VARCHAR AS procedimento, NULL::BIGINT AS quantidade, NULL::BOOLEAN AS com_codigo WHERE false',
  // Parâmetros de regra publicados com os dados (codigo, valor). Sem a tabela, o painel não inventa parâmetro: omite o que depende dele.
  fato_parametro: 'SELECT NULL::VARCHAR AS codigo, NULL::DOUBLE AS valor WHERE false'
};
// Códigos em fato_parametro usados pela Produtividade: horas por dia de um vínculo de 40 h e atendimentos esperados por hora.
export const PARAMETROS_PRODUTIVIDADE = { horasDia: 'APS_HORAS_DIA_VINCULO', atendimentosHora: 'APS_ATENDIMENTOS_POR_HORA' };

export const inicialAPS = { unidades: [], tipoUnidade: [], financiamento: [], tipoEquipe: [], catInd: [], catOdo: [], tipoEquipeProd: [], categoriaProd: [] };

const L = {
  amb: `p.modelo = 'ATENDIMENTO_INDIVIDUAL' AND p.medida = 'QTD_ATENDIMENTOS' AND p.dimensao = 'categoriaProfissional'`,
  odo: `p.modelo = 'ATENDIMENTO_ODONTOLOGICO' AND p.medida = 'QTD_ATENDIMENTOS' AND p.dimensao = 'categoriaProfissional'`,
  vis: `p.modelo = 'VISITA_DOMICILIAR' AND p.medida = 'TOTAL_VISITAS' AND p.dimensao = 'categoriaProfissional'`,
  proc: `p.modelo = 'PROCEDIMENTO' AND p.medida = 'QTD_PROCEDIMENTOS' AND p.dimensao = 'categoriaProfissional'`
};
// Segmentadores de dim_estabelecimento_sel: Estabelecimento e Tipo de unidade.
const selecao = f => [['e.nome_fantasia', f.unidades], ['e.tipo_unidade_desc', f.tipoUnidade]];
// Rankings densos: posição ≤ n por valor decrescente (ou crescente), ignorando valores vazios.
const topo = (sql, n, sentido = 'DESC') => `SELECT * FROM (SELECT *, DENSE_RANK() OVER (ORDER BY valor ${sentido}) AS posicao FROM (${sql})) WHERE posicao <= ${n} ORDER BY valor ${sentido}, nome`;

const cobertura = [
  consulta(`SELECT nome AS id, nome, MAX(percentual_exibido) AS valor FROM fato_aps_cobertura_oficial
    WHERE competencia = (SELECT MAX(competencia) FROM fato_aps_cobertura_oficial) GROUP BY nome ORDER BY valor DESC NULLS LAST, nome`),
  consulta(`SELECT mes AS nome, nome AS serie, MAX(percentual_exibido) AS valor FROM fato_aps_cobertura_oficial GROUP BY mes, nome ORDER BY MIN(ordem), nome`)
];
const populacao = `(SELECT SUM(populacao) FROM fato_populacao WHERE ano = (SELECT MAX(ano) FROM fato_populacao))`;
const indicador = codigo => `(SELECT MAX(valor) FROM fato_indicador WHERE codigo = '${codigo}')`;
const periodo = consulta(`SELECT
  (SELECT rotulo FROM dim_competencia_SIA ORDER BY ordem LIMIT 1) AS sia_ini, (SELECT rotulo FROM dim_competencia_SIA ORDER BY ordem DESC LIMIT 1) AS sia_fim,
  (SELECT rotulo FROM dim_competencia_SIH ORDER BY ordem LIMIT 1) AS sih_ini, (SELECT rotulo FROM dim_competencia_SIH ORDER BY ordem DESC LIMIT 1) AS sih_fim,
  (SELECT rotulo FROM dim_competencia_APS ORDER BY ordem LIMIT 1) AS aps_ini, (SELECT rotulo FROM dim_competencia_APS ORDER BY ordem DESC LIMIT 1) AS aps_fim,
  (SELECT nome || '/' || uf FROM dim_municipio LIMIT 1) AS municipio`);

// Valor por mês da dimensão de competência APS; mês sem registro devolve 0 (medida que devolve o texto "0").
const porMesAPS = condicao => consulta(`SELECT c.rotulo AS nome, COALESCE(SUM(p.valor), 0) AS valor
  FROM dim_competencia_APS c LEFT JOIN fato_aps_producao p ON p.competencia = c.competencia AND ${condicao}
  GROUP BY c.competencia, c.rotulo, c.ordem ORDER BY c.ordem`);
export const consultasAPS = {
  visao: () => ({
    cartoes: consulta(`SELECT ${populacao} AS populacao, (SELECT COUNT(*) FROM dim_estabelecimento WHERE no_escopo) AS estabelecimentos,
      (SELECT COUNT(DISTINCT v.profissional) FROM fato_cnes_vinculo v JOIN dim_estabelecimento e ON e.co_unidade = v.co_unidade WHERE e.no_escopo AND v.vinculo_sus) AS profissionais_sus,
      ${indicador('MAC_TETO_ANUAL')} AS teto`),
    cobertura: cobertura[0], coberturaMes: cobertura[1],
    situacao: consulta(`SELECT COALESCE(situacao_escopo, '(Em branco)') AS nome, COUNT(*) AS valor FROM dim_estabelecimento GROUP BY 1 ORDER BY 2 DESC, 1`),
    fragilidades: consulta(`SELECT COALESCE(fragilidade, '(Em branco)') AS nome, COUNT(*) AS valor FROM fato_fragilidade_cnes GROUP BY 1 ORDER BY 2 DESC, 1`),
    atendimentos: porMesAPS(L.amb), periodo
  }),
  cobertura: () => ({
    cobertura: cobertura[0], coberturaMes: cobertura[1],
    semFinanciamento: consulta(`SELECT COALESCE(componente, '(Em branco)') AS nome, SUM(sem_financiamento) AS valor FROM fato_equipe_sem_financiamento GROUP BY 1 ORDER BY 2 DESC NULLS LAST, 1`),
    // Credenciadas/homologadas/pagas da última parcela; vazias quando a soma é ≤ 0. Categoria sem nenhum valor some.
    equipes: consulta(`SELECT COALESCE(componente, '(Em branco)') AS nome,
        NULLIF(GREATEST(SUM(credenciado), 0), 0) AS credenciadas, NULLIF(GREATEST(SUM(homologado), 0), 0) AS homologadas, NULLIF(GREATEST(SUM(pago), 0), 0) AS pagas
      FROM fato_aps_equipe_pagamento WHERE ultima_parcela GROUP BY 1
      HAVING SUM(credenciado) > 0 OR SUM(homologado) > 0 OR SUM(pago) > 0 ORDER BY pagas DESC NULLS LAST, 1`),
    acs: consulta(`SELECT
      (SELECT SUM(teto) FROM fato_aps_equipe_pagamento WHERE ultima_parcela AND componente = 'ACS (direto)') AS teto,
      (SELECT SUM(credenciado) FROM fato_aps_equipe_pagamento WHERE ultima_parcela AND componente = 'ACS (direto)') AS credenciados,
      (SELECT SUM(pago) FROM fato_aps_equipe_pagamento WHERE ultima_parcela AND componente = 'ACS (direto)') AS pagos,
      ${indicador('ACS_CNES')} AS cnes, ${indicador('ACS_SEM_FINANCIAMENTO')} AS sem_financiamento, ${indicador('ACS_CUSTO_MENSAL')} AS custo`),
    tabela: consulta(`SELECT COALESCE(componente, '(Em branco)') AS equipe, SUM(teto) AS teto, NULLIF(GREATEST(SUM(credenciado), 0), 0) AS credenciadas,
        NULLIF(GREATEST(SUM(pago), 0), 0) AS pagas, SUM(saldo_ate_teto) AS saldo
      FROM fato_aps_equipe_pagamento WHERE ultima_parcela GROUP BY 1 ORDER BY teto DESC NULLS LAST, 1`),
    credenciamento: consulta(`SELECT COALESCE(categoria, '(Em branco)') AS nome, COALESCE(situacao, '(Em branco)') AS serie, COUNT(*) AS valor
      FROM fato_aps_credenciamento GROUP BY 1, 2 ORDER BY 1, 2`),
    repasseUltima: consulta(`SELECT COALESCE(plano_orcamentario, '(Em branco)') AS nome, SUM(repasse_efetivo) AS valor FROM fato_aps_plano WHERE ultima_parcela
      GROUP BY 1 HAVING SUM(repasse_efetivo) IS NOT NULL ORDER BY 2 DESC, 1`),
    repasseParcela: consulta(`SELECT parcela_rotulo AS nome, SUM(repasse_efetivo) + SUM(implantacao) AS valor FROM fato_aps_plano GROUP BY parcela, parcela_rotulo ORDER BY parcela`)
  }),
  rede: f => {
    const w = onde(['e.no_escopo'], ...selecao(f));
    const base = `FROM fato_cnes_vinculo v JOIN dim_estabelecimento e ON e.co_unidade = v.co_unidade LEFT JOIN dim_cbo c ON c.cbo = v.cbo${w.sql}`;
    const porOcupacao = `SELECT c.descricao AS nome, MIN(v.cbo) AS codigo, COUNT(DISTINCT v.profissional) AS cad,
      COUNT(DISTINCT v.profissional) FILTER (WHERE v.vinculo_sus) AS sus, SUM(v.ch_sus) FILTER (WHERE v.vinculo_sus) AS ch ${base} GROUP BY c.descricao`;
    const vezes = n => Array.from({ length: n }, () => w.valores).flat();
    const eqw = onde(['e.no_escopo', 'q.ativa'], ...selecao(f));
    return {
      cartoes: consulta(`SELECT COUNT(DISTINCT v.profissional) AS cadastrados, COUNT(DISTINCT v.profissional) FILTER (WHERE v.vinculo_sus) AS sus,
        SUM(v.ch_sus) FILTER (WHERE v.vinculo_sus) AS ch FROM fato_cnes_vinculo v JOIN dim_estabelecimento e ON e.co_unidade = v.co_unidade${w.sql}`, w.valores),
      ocupacoesSus: consulta(topo(`SELECT COALESCE(nome, '(Em branco)') AS nome, codigo, sus AS valor FROM (${porOcupacao}) WHERE sus > 0`, 10), vezes(1)),
      ocupacoesCh: consulta(topo(`SELECT COALESCE(nome, '(Em branco)') AS nome, codigo, ch AS valor FROM (${porOcupacao}) WHERE ch > 0`, 10), vezes(1)),
      // Ocupações com 5 ou mais cadastrados; as 5 de menor % SUS, desempate pelo menor número de cadastrados (ranking denso).
      menorVinculo: consulta(`SELECT * FROM (SELECT *, DENSE_RANK() OVER (ORDER BY escore) AS posicao FROM (
          SELECT COALESCE(nome, '(Em branco)') AS nome, codigo, 100.0 * sus / cad AS valor, sus::DOUBLE / cad - cad / 1e9 AS escore FROM (${porOcupacao}) WHERE cad >= 5 AND sus > 0))
        WHERE posicao <= 5 ORDER BY escore, nome`, vezes(1)),
      estabelecimentos: consulta(topo(`SELECT COALESCE(e.nome_fantasia, '(Em branco)') AS nome, MIN(e.cnes) AS codigo, COUNT(DISTINCT v.profissional) AS valor
        FROM fato_cnes_vinculo v JOIN dim_estabelecimento e ON e.co_unidade = v.co_unidade${onde(['e.no_escopo', 'v.vinculo_sus'], ...selecao(f)).sql}
        GROUP BY e.nome_fantasia`, 10), onde(['e.no_escopo', 'v.vinculo_sus'], ...selecao(f)).valores),
      equipes: consulta(`SELECT COALESCE(q.tipo_equipe_nome, '(Em branco)') AS nome, COUNT(*) AS valor
        FROM fato_cnes_equipe q JOIN dim_estabelecimento e ON e.co_unidade = q.co_unidade${eqw.sql} GROUP BY 1 ORDER BY 2 DESC, 1`, eqw.valores),
      // Empate no primeiro lugar: TOPN devolve todos e MAXX escolhe o maior nome.
      maisSus: consulta(`SELECT MAX(nome) AS nome FROM (SELECT nome, sus FROM (${porOcupacao}) WHERE sus > 0) WHERE sus = (SELECT MAX(sus) FROM (${porOcupacao}))`, vezes(2)),
      maisCh: consulta(`SELECT MAX(nome) AS nome FROM (SELECT nome, ch FROM (${porOcupacao}) WHERE ch > 0) WHERE ch = (SELECT MAX(ch) FROM (${porOcupacao}))`, vezes(2))
    };
  },
  producao: f => {
    const wTipo = f.tipoEquipe;
    const sisab = onde(['s.ficha = \'todas\'', 'e.no_escopo']);
    const soma = (condicao, filtros) => {
      const w = onde([condicao], ['p.tipo_equipe', wTipo], ...filtros);
      return { sql: `(SELECT SUM(p.valor) FROM fato_aps_producao p${w.sql})`, valores: w.valores };
    };
    const a = soma(L.amb, [['p.categoria', f.catInd]]), o = soma(L.odo, [['p.categoria', f.catOdo]]), pr = soma(L.proc, []), vi = soma(L.vis, []);
    const porMes = (condicao, filtros) => {
      const w = onde([condicao], ['p.tipo_equipe', wTipo], ...filtros);
      return consulta(`SELECT c.rotulo AS nome, COALESCE(SUM(p.valor), 0) AS valor FROM dim_competencia_APS c
        LEFT JOIN (SELECT * FROM fato_aps_producao p${w.sql}) p ON p.competencia = c.competencia GROUP BY c.competencia, c.rotulo, c.ordem ORDER BY c.ordem`, w.valores);
    };
    const serieCat = onde([L.amb], ['p.tipo_equipe', wTipo], ['p.categoria', f.catInd]);
    return {
      cartoes: consulta(`SELECT COALESCE(${a.sql}, 0) AS individuais, COALESCE(${o.sql}, 0) AS odontologicos, ${pr.sql} AS procedimentos, COALESCE(${vi.sql}, 0) AS visitas`,
        [...a.valores, ...o.valores, ...pr.valores, ...vi.valores]),
      individuais: consulta(`SELECT c.rotulo AS nome, p.categoria AS serie, SUM(p.valor) AS valor FROM fato_aps_producao p
        JOIN dim_competencia_APS c ON c.competencia = p.competencia${serieCat.sql} GROUP BY c.competencia, c.rotulo, c.ordem, p.categoria
        HAVING SUM(p.valor) > 0 ORDER BY c.ordem, p.categoria`, serieCat.valores),
      visitas: porMes(L.vis, []), odontologicos: porMes(L.odo, [['p.categoria', f.catOdo]]),
      sisab: consulta(`SELECT c.rotulo AS nome, COALESCE(s.validacao_grupo, '(Em branco)') AS serie, SUM(s.total) AS valor FROM fato_sisab_validacao s
        JOIN dim_competencia_APS c ON c.competencia = s.competencia JOIN dim_estabelecimento e ON e.cnes = s.cnes${sisab.sql}
        GROUP BY c.competencia, c.rotulo, c.ordem, 2 HAVING SUM(s.total) IS NOT NULL ORDER BY c.ordem, 2`),
      sisabTotais: consulta(`SELECT SUM(s.total) AS enviados, SUM(s.total) FILTER (WHERE s.validacao_grupo = 'Aprovado') AS aprovados
        FROM fato_sisab_validacao s JOIN dim_estabelecimento e ON e.cnes = s.cnes${sisab.sql}`)
    };
  },
  produtividade: f => {
    const w = onde([], ['v.tipo_equipe', f.tipoEquipeProd], ['v.categoria', f.categoriaProd]);
    return {
      // Dias úteis (segunda a sexta) calculados pelo calendário de cada competência.
      serie: consulta(`SELECT c.rotulo AS nome, v.categoria AS serie, SUM(v.atendimentos) AS atendimentos, SUM(v.vinculos_40h) AS vinculos, c.dias_uteis AS dias_uteis
        FROM fato_produtividade_vinculo v JOIN (SELECT d.*, (SELECT COUNT(*) FROM generate_series(CAST(d.dia AS TIMESTAMP), CAST(last_day(d.dia) AS TIMESTAMP), INTERVAL 1 DAY) t(x) WHERE isodow(x) < 6) AS dias_uteis
          FROM (SELECT *, CAST(strptime(CAST(competencia AS VARCHAR) || '01', '%Y%m%d') AS DATE) AS dia FROM dim_competencia_APS) d) c ON c.competencia = v.competencia${w.sql}
        GROUP BY c.competencia, c.rotulo, c.ordem, c.dias_uteis, v.categoria ORDER BY c.ordem, v.categoria`, w.valores),
      parametros: consulta(`SELECT codigo, valor FROM fato_parametro`)
    };
  },
  procedimentos: () => ({
    cartoes: consulta(`SELECT SUM(quantidade) AS registrados, COUNT(DISTINCT procedimento) FILTER (WHERE com_codigo) AS distintos,
      SUM(quantidade) FILTER (WHERE com_codigo) AS com_codigo, ${populacao} AS populacao FROM fato_aps_sigtap`),
    hierarquia: consulta(`SELECT COALESCE(d.grupo_desc, '(Em branco)') AS grupo, COALESCE(d.subgrupo_desc, '(Em branco)') AS subgrupo,
      COALESCE(d.descricao, '(Em branco)') AS procedimento, MIN(s.procedimento) AS codigo, SUM(s.quantidade) AS valor
      FROM fato_aps_sigtap s LEFT JOIN dim_procedimento d ON d.procedimento = s.procedimento GROUP BY 1, 2, 3`),
    porMes: consulta(`SELECT c.rotulo AS nome, COALESCE(d.grupo_desc, '(Em branco)') AS serie, SUM(s.quantidade) AS valor FROM fato_aps_sigtap s
      JOIN dim_competencia_APS c ON c.competencia = s.competencia LEFT JOIN dim_procedimento d ON d.procedimento = s.procedimento
      GROUP BY c.competencia, c.rotulo, c.ordem, 2 ORDER BY c.ordem, 2`),
    topo: consulta(topo(`SELECT COALESCE(d.descricao, '(Em branco)') AS nome, MIN(s.procedimento) AS codigo, SUM(s.quantidade) AS valor FROM fato_aps_sigtap s
      LEFT JOIN dim_procedimento d ON d.procedimento = s.procedimento WHERE s.com_codigo GROUP BY d.descricao`, 15)),
    distintosMes: consulta(`SELECT c.rotulo AS nome, COUNT(DISTINCT s.procedimento) AS valor FROM fato_aps_sigtap s JOIN dim_competencia_APS c ON c.competencia = s.competencia
      WHERE s.com_codigo GROUP BY c.competencia, c.rotulo, c.ordem ORDER BY c.ordem`)
  }),
  vinculo: () => {
    const classificacao = componente => consulta(`SELECT rotulo AS nome, classificacao AS serie, SUM(equipes) AS valor FROM fato_aps_classificacao
      WHERE componente = '${componente}' GROUP BY rotulo, ordem, classificacao, ordem_classificacao HAVING SUM(equipes) IS NOT NULL ORDER BY ordem, ordem_classificacao`);
    const codigos = ['avaliacao_vinculo_e_acompanhamento_territorial_esf_otimo', 'avaliacao_vinculo_e_acompanhamento_territorial_eap_otimo',
      'avaliacao_qualidade_esf_otimo', 'avaliacao_qualidade_eap_otimo', 'avaliacao_qualidade_esb_otimo', 'avaliacao_qualidade_emulti_otimo'];
    return {
      cartoes: consulta('SELECT ' + codigos.map((c, i) => `${indicador(c)} AS c${i}`).join(', ')),
      vinculo: classificacao('Vínculo e Acompanhamento Territorial'), qualidade: classificacao('Qualidade'),
      dimensao: consulta(`SELECT rotulo AS nome, classificacao AS serie, SUM(equipes) AS valor FROM fato_aps_classificacao_dimensao
        GROUP BY rotulo, ordem, classificacao, ordem_classificacao HAVING SUM(equipes) IS NOT NULL ORDER BY ordem, ordem_classificacao`),
      indicadores: consulta(`SELECT * FROM (SELECT indicador_rotulo AS nome, 100.0 * SUM(equipes) FILTER (WHERE classificacao = 'Ótimo') / NULLIF(SUM(equipes), 0) AS valor
        FROM fato_aps_conceito_indicador i JOIN dim_quadrimestre q ON q.quadrimestre = i.quadrimestre
        WHERE q.ordem = (SELECT MAX(ordem) FROM dim_quadrimestre) GROUP BY indicador_rotulo) WHERE valor IS NOT NULL ORDER BY valor DESC, nome`)
    };
  },
  ambulatorial: f => {
    const w = onde(['e.no_escopo'], ...selecao(f), ['fin.descricao', f.financiamento]);
    const base = `FROM fato_sia_mensal t JOIN dim_estabelecimento e ON e.cnes = t.cnes LEFT JOIN dim_financiamento fin ON fin.codigo = t.tipo_financiamento`;
    // Filtro de financiamento por descrição exige a relação existir: linhas sem correspondência saem quando há seleção.
    const aprovado = 'NULLIF(GREATEST(SUM(t.valor_aprovado), 0), 0)';
    const por = (coluna, juncao) => `SELECT COALESCE(${coluna}, '(Em branco)') AS nome, ${aprovado} AS valor ${base}${juncao}${w.sql} GROUP BY ${coluna}`;
    const dp = ' LEFT JOIN dim_procedimento d ON d.procedimento = t.procedimento';
    const dc = ' LEFT JOIN dim_cbo c ON c.cbo = t.cbo';
    const ocupacoes = `SELECT COALESCE(c.descricao, '(Em branco)') AS nome, MIN(t.cbo) AS codigo, ${aprovado} AS valor, SUM(t.qtd_aprovada) AS qtd ${base}${dc}${w.sql} GROUP BY c.descricao`;
    return {
      cartoes: consulta(`SELECT ${aprovado} AS aprovado, SUM(t.valor_apresentado) AS apresentado, SUM(t.qtd_aprovada) AS quantidade ${base}${w.sql}`, w.valores),
      porMes: consulta(`SELECT m.rotulo AS nome, ${aprovado} AS aprovado, NULLIF(GREATEST(SUM(t.valor_apresentado) - SUM(t.valor_aprovado), 0), 0) AS rejeitado
        ${base} JOIN dim_competencia_SIA m ON m.competencia = t.competencia${w.sql} GROUP BY m.competencia, m.rotulo, m.ordem
        HAVING ${aprovado} IS NOT NULL OR GREATEST(SUM(t.valor_apresentado) - SUM(t.valor_aprovado), 0) > 0 ORDER BY m.ordem`, w.valores),
      financiamento: consulta(`SELECT * FROM (${por('fin.descricao', '')}) WHERE valor IS NOT NULL ORDER BY valor DESC, nome`, w.valores),
      grupos: consulta(`SELECT * FROM (${por('d.grupo_desc', dp)}) WHERE valor IS NOT NULL ORDER BY valor DESC, nome`, w.valores),
      procedimentos: consulta(topo(`SELECT COALESCE(d.descricao, '(Em branco)') AS nome, MIN(t.procedimento) AS codigo, ${aprovado} AS valor ${base}${dp}${w.sql} GROUP BY d.descricao`, 10), w.valores),
      ocupacoes: consulta(topo(`SELECT nome, codigo, valor FROM (${ocupacoes}) WHERE valor IS NOT NULL`, 10), w.valores),
      ocupacaoMais: consulta(`SELECT MAX(nome) AS nome FROM (${ocupacoes}) WHERE qtd = (SELECT MAX(qtd) FROM (${ocupacoes}))`, [...w.valores, ...w.valores]),
      hierarquia: consulta(`SELECT COALESCE(d.grupo_desc, '(Em branco)') AS grupo, COALESCE(d.subgrupo_desc, '(Em branco)') AS subgrupo,
        COALESCE(d.descricao, '(Em branco)') AS procedimento, MIN(t.procedimento) AS codigo, SUM(t.valor_aprovado) AS valor ${base}${dp}${w.sql} GROUP BY 1, 2, 3`, w.valores)
    };
  },
  mac: () => {
    const hosp = `(SELECT SUM(t.valor_total) FROM fato_sih_mensal t JOIN dim_estabelecimento e ON e.cnes = t.cnes WHERE e.no_escopo AND t.financiamento = '06')`;
    return {
      cartoes: consulta(`SELECT ${indicador('MAC_TETO_ANUAL')} AS teto,
        (SELECT SUM(t.valor_aprovado) FROM fato_sia_mensal t JOIN dim_estabelecimento e ON e.cnes = t.cnes WHERE e.no_escopo AND t.tipo_financiamento = '06') AS ambulatorial,
        ${hosp} AS hospitalar, ${indicador('MAC_RAZAO_PRODUCAO_TETO')} AS razao, ${indicador('MAC_FNS')} AS fns`),
      // A medida hospitalar só copia o mês quando dim_competencia_SIA[competencia] está filtrada: no eixo por Mês ela repete o total do período.
      porMes: consulta(`SELECT m.rotulo AS nome,
        (SELECT SUM(t.valor_aprovado) FROM fato_sia_mensal t JOIN dim_estabelecimento e ON e.cnes = t.cnes
          WHERE e.no_escopo AND t.tipo_financiamento = '06' AND t.competencia = m.competencia) AS ambulatorial,
        ${hosp} AS hospitalar FROM dim_competencia_SIA m ORDER BY m.ordem`),
      portarias: consulta(`SELECT documento, data, tipo, assunto, recurso, parcela, SUM(valor_anual) AS valor FROM fato_mac_teto_portaria
        GROUP BY documento, data, tipo, assunto, recurso, parcela, data_ordem ORDER BY data_ordem DESC, documento`),
      componentes: consulta(`SELECT componente AS nome, SUM(valor_anual) AS valor FROM fato_mac_teto_resumo WHERE componente <> 'Teto MAC' GROUP BY componente ORDER BY 2 DESC, 1`),
      evolucao: consulta(`SELECT CAST(ano AS VARCHAR) AS nome, SUM(teto_anual) AS valor FROM fato_mac_teto_evolucao GROUP BY ano ORDER BY ano`),
      fns: consulta(`SELECT c.rotulo AS nome, SUM(r.valor_liquido) AS valor FROM fato_fns_repasse r JOIN dim_competencia_APS c ON c.competencia = r.competencia
        WHERE r.grupo_id = 14 AND NOT r.e_faec GROUP BY c.competencia, c.rotulo, c.ordem HAVING SUM(r.valor_liquido) IS NOT NULL ORDER BY c.ordem`)
    };
  },
  fragilidades: () => ({
    cartoes: consulta(`SELECT (SELECT COUNT(*) FROM fato_fragilidade_cnes) AS fragilidades, (SELECT COUNT(*) FROM fato_aps_suspensao) AS suspensoes, ${indicador('ACS_SEM_FINANCIAMENTO')} AS acs`),
    lista: consulta(`SELECT f.fragilidade, e.nome_fantasia AS estabelecimento, f.evidencia FROM fato_fragilidade_cnes f LEFT JOIN dim_estabelecimento e ON e.cnes = f.cnes
      ORDER BY f.fragilidade, e.nome_fantasia, f.evidencia`),
    tipos: consulta(`SELECT COALESCE(fragilidade, '(Em branco)') AS nome, COUNT(*) AS valor FROM fato_fragilidade_cnes GROUP BY 1 ORDER BY 2 DESC, 1`),
    suspensao: consulta(`SELECT COALESCE(motivo_resumo, '(Em branco)') AS nome, COALESCE(tempo, '(Em branco)') AS serie, COUNT(*) AS valor FROM fato_aps_suspensao
      GROUP BY 1, 2, ordem_tempo ORDER BY ordem_tempo, 1`),
    estabelecimentos: consulta(topo(`SELECT COALESCE(e.nome_fantasia, '(Em branco)') AS nome, CASE WHEN COUNT(DISTINCT f.cnes) = 1 THEN MIN(f.cnes) ELSE 'vários' END AS codigo, COUNT(*) AS valor
      FROM fato_fragilidade_cnes f LEFT JOIN dim_estabelecimento e ON e.cnes = f.cnes GROUP BY e.nome_fantasia`, 10))
  })
};

// Listas dos segmentadores: [id, texto].
export const consultasOpcoesAPS = () => ({
  unidades: consulta(`SELECT DISTINCT nome_fantasia AS id, nome_fantasia AS texto FROM dim_estabelecimento WHERE no_escopo AND nome_fantasia IS NOT NULL ORDER BY 1`),
  tipoUnidade: consulta(`SELECT DISTINCT tipo_unidade_desc AS id, tipo_unidade_desc AS texto FROM dim_estabelecimento WHERE no_escopo AND tipo_unidade_desc IS NOT NULL ORDER BY 1`),
  financiamento: consulta(`SELECT DISTINCT descricao AS id, descricao AS texto FROM dim_financiamento WHERE descricao IS NOT NULL ORDER BY 1`),
  tipoEquipe: consulta(`SELECT DISTINCT tipo_equipe AS id, tipo_equipe AS texto FROM fato_aps_producao WHERE tipo_equipe IS NOT NULL ORDER BY 1`),
  catInd: consulta(`SELECT categoria AS id, categoria AS texto FROM fato_aps_producao p WHERE ${L.amb} AND categoria IS NOT NULL GROUP BY categoria HAVING SUM(valor) > 0 ORDER BY 1`),
  catOdo: consulta(`SELECT categoria AS id, categoria AS texto FROM fato_aps_producao p WHERE ${L.odo} AND categoria IS NOT NULL GROUP BY categoria HAVING SUM(valor) > 0 ORDER BY 1`),
  tipoEquipeProd: consulta(`SELECT DISTINCT tipo_equipe AS id, tipo_equipe AS texto FROM fato_produtividade_vinculo WHERE tipo_equipe IS NOT NULL ORDER BY 1`),
  categoriaProd: consulta(`SELECT DISTINCT categoria AS id, categoria AS texto FROM fato_produtividade_vinculo WHERE categoria IS NOT NULL ORDER BY 1`)
});
