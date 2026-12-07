// Consultas do estudo APS sobre os Parquets do modelo (R2: aps/<ibge6>/).
// Fonte da regra: documentação do modelo semântico do estudo APS (medidas e inventário de tabelas).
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
  fato_aps_sigtap: 'SELECT NULL::VARCHAR AS competencia, NULL::VARCHAR AS procedimento, NULL::BIGINT AS quantidade, NULL::BOOLEAN AS com_codigo WHERE false'
};
// Regra de produtividade (metodologia do estudo, não dado do município):
// atendimentos esperados no mês = (22 dias úteis × 8 h × 4 atendimentos/h) × (carga horária semanal por CBO e CNES ÷ 40), isto é, × vinculos_40h.
// horasSemanaVinculo: carga horária semanal de um vínculo integral (a coluna vinculos_40h do CNES já vem dividida por ela).
// Visitas domiciliares esperadas no mês = ACS pagos na parcela (Relatório APS, componente 'ACS (direto)') × 700 visitas por ACS.
export const VISITAS_POR_ACS = 700;
export const REGRA_PRODUTIVIDADE = { diasUteis: 22, horasDia: 8, atendimentosHora: 4, horasSemanaVinculo: 40 };

export const inicialAPS = { unidades: [], tipoUnidade: [], financiamento: [], tipoEquipe: [], catInd: [], catOdo: [], tipoEquipeProd: [], categoriaProd: [],
  // Filtros cruzados (clique nos gráficos).
  competenciaSel: [], coberturaSel: [], situacaoSel: [], fragSel: [], estabSel: [], cboSel: [], grupoSel: [], procSel: [], finSel: [],
  // Navegação entre níveis (descer filtra a tela pelo grupo/subgrupo escolhido).
  subSel: [], procGrupoSel: [], procSubSel: [] };
// Retira filtros cruzados: o gráfico de origem continua com todas as categorias (a escolhida fica em evidência).
const sem = (f, ...chaves) => ({ ...f, ...Object.fromEntries(chaves.map(k => [k, []])) });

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

const cobertura = f => {
  const w = onde([], ['nome', f.coberturaSel]);
  return [
    consulta(`SELECT nome AS id, nome, MAX(percentual_exibido) AS valor FROM fato_aps_cobertura_oficial
      WHERE competencia = (SELECT MAX(competencia) FROM fato_aps_cobertura_oficial) GROUP BY nome ORDER BY valor DESC NULLS LAST, nome`),
    // Evolução: só os tipos de cobertura clicados no gráfico do último mês.
    consulta(`SELECT mes AS nome, nome AS serie, MAX(percentual_exibido) AS valor FROM fato_aps_cobertura_oficial${w.sql} GROUP BY mes, nome ORDER BY MIN(ordem), nome`, w.valores)
  ];
};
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
  // Início: resumo do município e do período dos dados (a tela é o menu das páginas).
  inicio: () => ({
    resumo: consulta(`SELECT ${populacao} AS populacao, (SELECT COUNT(*) FROM dim_estabelecimento WHERE no_escopo) AS estabelecimentos,
      (SELECT rotulo FROM dim_competencia_APS ORDER BY ordem LIMIT 1) AS aps_ini, (SELECT rotulo FROM dim_competencia_APS ORDER BY ordem DESC LIMIT 1) AS aps_fim`)
  }),
  visao: f => ({
    cartoes: consulta(`SELECT ${populacao} AS populacao, (SELECT COUNT(*) FROM dim_estabelecimento WHERE no_escopo) AS estabelecimentos,
      (SELECT COUNT(DISTINCT v.profissional) FROM fato_cnes_vinculo v JOIN dim_estabelecimento e ON e.co_unidade = v.co_unidade WHERE e.no_escopo AND v.vinculo_sus) AS profissionais_sus,
      ${indicador('MAC_TETO_ANUAL')} AS teto`),
    cobertura: cobertura(f)[0], coberturaMes: cobertura(f)[1],
    // Situação × fragilidade: ligadas pelo CNES do estabelecimento.
    situacao: (w => consulta(`SELECT COALESCE(situacao_escopo, '(Em branco)') AS nome, COUNT(*) AS valor FROM dim_estabelecimento${w.sql} GROUP BY 1 ORDER BY 2 DESC, 1`, w.valores))(
      onde([], ['cnes IN (SELECT cnes FROM fato_fragilidade_cnes WHERE fragilidade', f.fragSel, ')'])),
    fragilidades: (w => consulta(`SELECT COALESCE(fragilidade, '(Em branco)') AS nome, COUNT(*) AS valor FROM fato_fragilidade_cnes${w.sql} GROUP BY 1 ORDER BY 2 DESC, 1`, w.valores))(
      onde([], ["cnes IN (SELECT cnes FROM dim_estabelecimento WHERE COALESCE(situacao_escopo, '(Em branco)')", f.situacaoSel, ')'])),
    atendimentos: porMesAPS(L.amb), periodo
  }),
  cobertura: f => ({
    cobertura: cobertura(f)[0], coberturaMes: cobertura(f)[1],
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
    repasseParcela: consulta(`SELECT parcela_rotulo AS nome, SUM(repasse_efetivo) + SUM(implantacao) AS valor FROM fato_aps_plano GROUP BY parcela, parcela_rotulo ORDER BY parcela`),
    repasseParcelaPlano: consulta(`SELECT parcela_rotulo AS nome, COALESCE(plano_orcamentario, '(Em branco)') AS plano, SUM(repasse_efetivo) + SUM(implantacao) AS valor FROM fato_aps_plano GROUP BY parcela, parcela_rotulo, 2 HAVING SUM(repasse_efetivo) + SUM(implantacao) <> 0 ORDER BY parcela, 3 DESC`)
  }),
  rede: f0 => {
    // Filtros cruzados: ocupação (CBO) e estabelecimento clicados nos rankings.
    const cruz = f => [["v.cbo IN (SELECT cbo FROM dim_cbo WHERE COALESCE(descricao, '(Em branco)')", f.cboSel, ')'], ['e.nome_fantasia', f.estabSel]];
    const W = (fixas, f = f0) => onde(fixas, ...selecao(f), ...cruz(f));
    const w = W(['e.no_escopo']), wOcup = W(['e.no_escopo'], sem(f0, 'cboSel'));
    const ocupacao = wx => `SELECT c.descricao AS nome, MIN(v.cbo) AS codigo, COUNT(DISTINCT v.profissional) AS cad,
      COUNT(DISTINCT v.profissional) FILTER (WHERE v.vinculo_sus) AS sus, SUM(v.ch_sus) FILTER (WHERE v.vinculo_sus) AS ch
      FROM fato_cnes_vinculo v JOIN dim_estabelecimento e ON e.co_unidade = v.co_unidade LEFT JOIN dim_cbo c ON c.cbo = v.cbo${wx.sql} GROUP BY c.descricao`;
    const porOcupacao = ocupacao(wOcup), noContexto = ocupacao(w);
    const vezes = (n, wx = wOcup) => Array.from({ length: n }, () => wx.valores).flat();
    const eqw = onde(['e.no_escopo', 'q.ativa'], ...selecao(f0), ['e.nome_fantasia', f0.estabSel]);
    const wEstab = W(['e.no_escopo', 'v.vinculo_sus'], sem(f0, 'estabSel'));
    const f = f0;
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
        FROM fato_cnes_vinculo v JOIN dim_estabelecimento e ON e.co_unidade = v.co_unidade LEFT JOIN dim_cbo c ON c.cbo = v.cbo${wEstab.sql}
        GROUP BY e.nome_fantasia`, 10), wEstab.valores),
      equipes: consulta(`SELECT COALESCE(q.tipo_equipe_nome, '(Em branco)') AS nome, COUNT(*) AS valor
        FROM fato_cnes_equipe q JOIN dim_estabelecimento e ON e.co_unidade = q.co_unidade${eqw.sql} GROUP BY 1 ORDER BY 2 DESC, 1`, eqw.valores),
      // Empate no primeiro lugar: TOPN devolve todos e MAXX escolhe o maior nome.
      maisSus: consulta(`SELECT MAX(nome) AS nome FROM (SELECT nome, sus FROM (${noContexto}) WHERE sus > 0) WHERE sus = (SELECT MAX(sus) FROM (${noContexto}))`, vezes(2, w)),
      maisCh: consulta(`SELECT MAX(nome) AS nome FROM (SELECT nome, ch FROM (${noContexto}) WHERE ch > 0) WHERE ch = (SELECT MAX(ch) FROM (${noContexto}))`, vezes(2, w))
    };
  },
  producao: f => {
    const wTipo = f.tipoEquipe;
    // Mês clicado (competenciaSel): filtra cartões e totais; as séries mensais mostram todos os meses com o escolhido em evidência.
    const sisab = onde(['s.ficha = \'todas\'', 'e.no_escopo']), sisabMes = onde(['s.ficha = \'todas\'', 'e.no_escopo'], ['s.competencia', f.competenciaSel]);
    const soma = (condicao, filtros) => {
      const w = onde([condicao], ['p.tipo_equipe', wTipo], ['p.competencia', f.competenciaSel], ...filtros);
      return { sql: `(SELECT SUM(p.valor) FROM fato_aps_producao p${w.sql})`, valores: w.valores };
    };
    const a = soma(L.amb, [['p.categoria', f.catInd]]), o = soma(L.odo, [['p.categoria', f.catOdo]]), pr = soma(L.proc, []), vi = soma(L.vis, []);
    const porMes = (condicao, filtros) => {
      const w = onde([condicao], ['p.tipo_equipe', wTipo], ...filtros);
      return consulta(`SELECT c.competencia AS id, c.rotulo AS nome, COALESCE(SUM(p.valor), 0) AS valor FROM dim_competencia_APS c
        LEFT JOIN (SELECT * FROM fato_aps_producao p${w.sql}) p ON p.competencia = c.competencia GROUP BY c.competencia, c.rotulo, c.ordem ORDER BY c.ordem`, w.valores);
    };
    const serieCat = onde([L.amb], ['p.tipo_equipe', wTipo], ['p.categoria', f.catInd]);
    return {
      cartoes: consulta(`SELECT COALESCE(${a.sql}, 0) AS individuais, COALESCE(${o.sql}, 0) AS odontologicos, ${pr.sql} AS procedimentos, COALESCE(${vi.sql}, 0) AS visitas`,
        [...a.valores, ...o.valores, ...pr.valores, ...vi.valores]),
      individuais: consulta(`SELECT c.competencia AS id, c.rotulo AS nome, p.categoria AS serie, SUM(p.valor) AS valor FROM fato_aps_producao p
        JOIN dim_competencia_APS c ON c.competencia = p.competencia${serieCat.sql} GROUP BY c.competencia, c.rotulo, c.ordem, p.categoria
        HAVING SUM(p.valor) > 0 ORDER BY c.ordem, p.categoria`, serieCat.valores),
      visitasEsperadas: consulta(`SELECT c.competencia AS id, c.rotulo AS nome, SUM(q.pago) AS acs_pagos, SUM(q.pago) * ${VISITAS_POR_ACS} AS valor FROM dim_competencia_APS c
        JOIN fato_aps_equipe_pagamento q ON q.parcela = c.competencia WHERE q.componente = 'ACS (direto)' AND q.pago IS NOT NULL GROUP BY c.competencia, c.rotulo, c.ordem ORDER BY c.ordem`),
      visitas: porMes(L.vis, []), odontologicos: porMes(L.odo, [['p.categoria', f.catOdo]]),
      sisab: consulta(`SELECT c.competencia AS id, c.rotulo AS nome, COALESCE(s.validacao_grupo, '(Em branco)') AS serie, SUM(s.total) AS valor FROM fato_sisab_validacao s
        JOIN dim_competencia_APS c ON c.competencia = s.competencia JOIN dim_estabelecimento e ON e.cnes = s.cnes${sisab.sql}
        GROUP BY c.competencia, c.rotulo, c.ordem, 3 HAVING SUM(s.total) IS NOT NULL ORDER BY c.ordem, 3`),
      sisabTotais: consulta(`SELECT SUM(s.total) AS enviados, SUM(s.total) FILTER (WHERE s.validacao_grupo = 'Aprovado') AS aprovados
        FROM fato_sisab_validacao s JOIN dim_estabelecimento e ON e.cnes = s.cnes${sisabMes.sql}`, sisabMes.valores)
    };
  },
  produtividade: f => {
    const w = onde([], ['v.tipo_equipe', f.tipoEquipeProd], ['v.categoria', f.categoriaProd]);
    return {
      // Dias úteis (segunda a sexta) calculados pelo calendário de cada competência.
      serie: consulta(`SELECT c.rotulo AS nome, v.categoria AS serie, SUM(v.atendimentos) AS atendimentos, SUM(v.vinculos_40h) AS vinculos, c.dias_uteis AS dias_uteis
        FROM fato_produtividade_vinculo v JOIN (SELECT d.*, (SELECT COUNT(*) FROM generate_series(CAST(d.dia AS TIMESTAMP), CAST(last_day(d.dia) AS TIMESTAMP), INTERVAL 1 DAY) t(x) WHERE isodow(x) < 6) AS dias_uteis
          FROM (SELECT *, CAST(strptime(CAST(competencia AS VARCHAR) || '01', '%Y%m%d') AS DATE) AS dia FROM dim_competencia_APS) d) c ON c.competencia = v.competencia${w.sql}
        GROUP BY c.competencia, c.rotulo, c.ordem, c.dias_uteis, v.categoria ORDER BY c.ordem, v.categoria`, w.valores)
    };
  },
  procedimentos: f => {
    // Filtros cruzados: mês (séries mensais) e procedimento (ranking e hierarquia).
    const W = (fixas, g = f) => onde(fixas, ['s.competencia', g.competenciaSel], ['s.procedimento IN (SELECT procedimento FROM dim_procedimento WHERE COALESCE(descricao, \'(Em branco)\')', g.procSel, ')'],
      ['s.procedimento IN (SELECT procedimento FROM dim_procedimento WHERE COALESCE(grupo_desc, \'(Em branco)\')', g.procGrupoSel, ')'],
      ['s.procedimento IN (SELECT procedimento FROM dim_procedimento WHERE COALESCE(subgrupo_desc, \'(Em branco)\')', g.procSubSel, ')']);
    const w = W([]), wMes = W([], sem(f, 'competenciaSel')), wProc = W([], sem(f, 'procSel', 'procGrupoSel', 'procSubSel'));
    const wTopo = W(['s.com_codigo'], sem(f, 'procSel')), wRegistrados = W([], sem(f, 'competenciaSel'));
    return {
      cartoes: consulta(`SELECT SUM(quantidade) AS registrados, COUNT(DISTINCT procedimento) FILTER (WHERE com_codigo) AS distintos,
        SUM(quantidade) FILTER (WHERE com_codigo) AS com_codigo, ${populacao} AS populacao FROM fato_aps_sigtap s${w.sql}`, w.valores),
      hierarquia: consulta(`SELECT COALESCE(d.grupo_desc, '(Em branco)') AS grupo, COALESCE(d.subgrupo_desc, '(Em branco)') AS subgrupo,
        COALESCE(d.descricao, '(Em branco)') AS procedimento, MIN(s.procedimento) AS codigo, SUM(s.quantidade) AS valor
        FROM fato_aps_sigtap s LEFT JOIN dim_procedimento d ON d.procedimento = s.procedimento${wProc.sql} GROUP BY 1, 2, 3`, wProc.valores),
      porMes: consulta(`SELECT c.competencia AS id, c.rotulo AS nome, COALESCE(d.grupo_desc, '(Em branco)') AS serie, SUM(s.quantidade) AS valor FROM fato_aps_sigtap s
        JOIN dim_competencia_APS c ON c.competencia = s.competencia LEFT JOIN dim_procedimento d ON d.procedimento = s.procedimento${wMes.sql}
        GROUP BY c.competencia, c.rotulo, c.ordem, 3 ORDER BY c.ordem, 3`, wMes.valores),
      topo: consulta(topo(`SELECT COALESCE(d.descricao, '(Em branco)') AS nome, MIN(s.procedimento) AS codigo, SUM(s.quantidade) AS valor FROM fato_aps_sigtap s
        LEFT JOIN dim_procedimento d ON d.procedimento = s.procedimento${wTopo.sql} GROUP BY d.descricao`, 15), wTopo.valores),
      registradosMes: consulta(`SELECT c.competencia AS id, c.rotulo AS nome, SUM(s.quantidade) AS valor FROM fato_aps_sigtap s JOIN dim_competencia_APS c ON c.competencia = s.competencia
        ${wRegistrados.sql} GROUP BY c.competencia, c.rotulo, c.ordem ORDER BY c.ordem`, wRegistrados.valores)
    };
  },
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
    // Filtros cruzados: mês, fonte de financiamento, grupo, procedimento e ocupação (CBO). Cada gráfico ignora o próprio.
    const W = (g = f) => onde(['e.no_escopo'], ...selecao(g), ['fin.descricao', g.financiamento], ['t.competencia', g.competenciaSel], ['COALESCE(fin.descricao, \'(Em branco)\')', g.finSel],
      ['t.procedimento IN (SELECT procedimento FROM dim_procedimento WHERE COALESCE(grupo_desc, \'(Em branco)\')', g.grupoSel, ')'],
      ['t.procedimento IN (SELECT procedimento FROM dim_procedimento WHERE COALESCE(subgrupo_desc, \'(Em branco)\')', g.subSel, ')'],
      ['t.procedimento IN (SELECT procedimento FROM dim_procedimento WHERE COALESCE(descricao, \'(Em branco)\')', g.procSel, ')'],
      ['t.cbo IN (SELECT cbo FROM dim_cbo WHERE COALESCE(descricao, \'(Em branco)\')', g.cboSel, ')']);
    const w = W(), wMes = W(sem(f, 'competenciaSel')), wFin = W(sem(f, 'finSel')), wGrupo = W(sem(f, 'grupoSel')), wProc = W(sem(f, 'procSel')), wArv = W(sem(f, 'procSel', 'grupoSel', 'subSel')), wCbo = W(sem(f, 'cboSel'));
    const base = `FROM fato_sia_mensal t JOIN dim_estabelecimento e ON e.cnes = t.cnes LEFT JOIN dim_financiamento fin ON fin.codigo = t.tipo_financiamento`;
    // Filtro de financiamento por descrição exige a relação existir: linhas sem correspondência saem quando há seleção.
    const aprovado = 'NULLIF(GREATEST(SUM(t.valor_aprovado), 0), 0)', qtdAprovada = 'NULLIF(GREATEST(SUM(t.qtd_aprovada), 0), 0)';
    // Cada fato tem as duas medidas: `medida` escolhe valor ou quantidade (o painel alterna com o botão "Ver quantidade/valor").
    const por = (coluna, juncao, wx, medida = aprovado) => `SELECT COALESCE(${coluna}, '(Em branco)') AS nome, ${medida} AS valor ${base}${juncao}${wx.sql} GROUP BY ${coluna}`;
    const dp = ' LEFT JOIN dim_procedimento d ON d.procedimento = t.procedimento';
    const dc = ' LEFT JOIN dim_cbo c ON c.cbo = t.cbo';
    const ocupacoes = (wx, medida = aprovado) => `SELECT COALESCE(c.descricao, '(Em branco)') AS nome, MIN(t.cbo) AS codigo, ${medida} AS valor, SUM(t.qtd_aprovada) AS qtd ${base}${dc}${wx.sql} GROUP BY c.descricao`;
    return {
      cartoes: consulta(`SELECT ${aprovado} AS aprovado, SUM(t.valor_apresentado) AS apresentado, SUM(t.qtd_aprovada) AS quantidade ${base}${w.sql}`, w.valores),
      porMes: consulta(`SELECT m.competencia AS id, m.rotulo AS nome, ${aprovado} AS aprovado, NULLIF(GREATEST(SUM(t.valor_apresentado) - SUM(t.valor_aprovado), 0), 0) AS rejeitado
        ${base} JOIN dim_competencia_SIA m ON m.competencia = t.competencia${wMes.sql} GROUP BY m.competencia, m.rotulo, m.ordem
        HAVING ${aprovado} IS NOT NULL OR GREATEST(SUM(t.valor_apresentado) - SUM(t.valor_aprovado), 0) > 0 ORDER BY m.ordem`, wMes.valores),
      financiamento: consulta(`SELECT * FROM (${por('fin.descricao', '', wFin)}) WHERE valor IS NOT NULL ORDER BY valor DESC, nome`, wFin.valores),
      financiamentoQtd: consulta(`SELECT * FROM (${por('fin.descricao', '', wFin, qtdAprovada)}) WHERE valor IS NOT NULL ORDER BY valor DESC, nome`, wFin.valores),
      grupos: consulta(`SELECT * FROM (${por('d.grupo_desc', dp, wGrupo)}) WHERE valor IS NOT NULL ORDER BY valor DESC, nome`, wGrupo.valores),
      gruposQtd: consulta(`SELECT * FROM (${por('d.grupo_desc', dp, wGrupo, qtdAprovada)}) WHERE valor IS NOT NULL ORDER BY valor DESC, nome`, wGrupo.valores),
      procedimentos: consulta(topo(`SELECT COALESCE(d.descricao, '(Em branco)') AS nome, MIN(t.procedimento) AS codigo, ${aprovado} AS valor ${base}${dp}${wProc.sql} GROUP BY d.descricao`, 10), wProc.valores),
      procedimentosQtd: consulta(topo(`SELECT COALESCE(d.descricao, '(Em branco)') AS nome, MIN(t.procedimento) AS codigo, ${qtdAprovada} AS valor ${base}${dp}${wProc.sql} GROUP BY d.descricao HAVING ${qtdAprovada} IS NOT NULL`, 10), wProc.valores),
      ocupacoes: consulta(topo(`SELECT nome, codigo, valor FROM (${ocupacoes(wCbo)}) WHERE valor IS NOT NULL`, 10), wCbo.valores),
      ocupacoesQtd: consulta(topo(`SELECT nome, codigo, valor FROM (${ocupacoes(wCbo, qtdAprovada)}) WHERE valor IS NOT NULL`, 10), wCbo.valores),
      ocupacaoMais: consulta(`SELECT MAX(nome) AS nome FROM (${ocupacoes(w)}) WHERE qtd = (SELECT MAX(qtd) FROM (${ocupacoes(w)}))`, [...w.valores, ...w.valores]),
      hierarquia: consulta(`SELECT COALESCE(d.grupo_desc, '(Em branco)') AS grupo, COALESCE(d.subgrupo_desc, '(Em branco)') AS subgrupo,
        COALESCE(d.descricao, '(Em branco)') AS procedimento, MIN(t.procedimento) AS codigo, SUM(t.valor_aprovado) AS valor, SUM(t.qtd_aprovada) AS qtd ${base}${dp}${wArv.sql} GROUP BY 1, 2, 3`, wArv.valores)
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
  fragilidades: f => {
    // Filtros cruzados: tipo de fragilidade e estabelecimento (rankings); a lista e o total seguem os dois.
    const W = g => onde([], ['COALESCE(fr.fragilidade, \'(Em branco)\')', g.fragSel], ['COALESCE(e.nome_fantasia, \'(Em branco)\')', g.estabSel]);
    const w = W(f), wTipo = W(sem(f, 'fragSel')), wEstab = W(sem(f, 'estabSel'));
    const base = 'FROM fato_fragilidade_cnes fr LEFT JOIN dim_estabelecimento e ON e.cnes = fr.cnes';
    return {
      cartoes: consulta(`SELECT (SELECT COUNT(*) ${base}${w.sql}) AS fragilidades, (SELECT COUNT(*) FROM fato_aps_suspensao) AS suspensoes, ${indicador('ACS_SEM_FINANCIAMENTO')} AS acs`, w.valores),
      lista: consulta(`SELECT fr.fragilidade, e.nome_fantasia AS estabelecimento, fr.evidencia ${base}${w.sql} ORDER BY fr.fragilidade, e.nome_fantasia, fr.evidencia`, w.valores),
      tipos: consulta(`SELECT COALESCE(fr.fragilidade, '(Em branco)') AS nome, COUNT(*) AS valor ${base}${wTipo.sql} GROUP BY 1 ORDER BY 2 DESC, 1`, wTipo.valores),
      suspensao: consulta(`SELECT COALESCE(motivo_resumo, '(Em branco)') AS nome, COALESCE(tempo, '(Em branco)') AS serie, COUNT(*) AS valor FROM fato_aps_suspensao
        GROUP BY 1, 2, ordem_tempo ORDER BY ordem_tempo, 1`),
      estabelecimentos: consulta(topo(`SELECT COALESCE(e.nome_fantasia, '(Em branco)') AS nome, CASE WHEN COUNT(DISTINCT fr.cnes) = 1 THEN MIN(fr.cnes) ELSE 'vários' END AS codigo, COUNT(*) AS valor
        ${base}${wEstab.sql} GROUP BY e.nome_fantasia`, 10), wEstab.valores)
    };
  }
};

// Listas dos segmentadores: [id, texto].
export const consultasOpcoesAPS = () => ({
  unidades: consulta(`SELECT nome_fantasia AS id, nome_fantasia AS texto, MIN(tipo_unidade_desc) AS tipo FROM dim_estabelecimento WHERE no_escopo AND nome_fantasia IS NOT NULL GROUP BY 1 ORDER BY 1`),
  tipoUnidade: consulta(`SELECT DISTINCT tipo_unidade_desc AS id, tipo_unidade_desc AS texto FROM dim_estabelecimento WHERE no_escopo AND tipo_unidade_desc IS NOT NULL ORDER BY 1`),
  financiamento: consulta(`SELECT DISTINCT descricao AS id, descricao AS texto FROM dim_financiamento WHERE descricao IS NOT NULL ORDER BY 1`),
  tipoEquipe: consulta(`SELECT DISTINCT tipo_equipe AS id, tipo_equipe AS texto FROM fato_aps_producao WHERE tipo_equipe IS NOT NULL ORDER BY 1`),
  catInd: consulta(`SELECT categoria AS id, categoria AS texto FROM fato_aps_producao p WHERE ${L.amb} AND categoria IS NOT NULL GROUP BY categoria HAVING SUM(valor) > 0 ORDER BY 1`),
  catOdo: consulta(`SELECT categoria AS id, categoria AS texto FROM fato_aps_producao p WHERE ${L.odo} AND categoria IS NOT NULL GROUP BY categoria HAVING SUM(valor) > 0 ORDER BY 1`),
  tipoEquipeProd: consulta(`SELECT DISTINCT tipo_equipe AS id, tipo_equipe AS texto FROM fato_produtividade_vinculo WHERE tipo_equipe IS NOT NULL ORDER BY 1`),
  categoriaProd: consulta(`SELECT DISTINCT categoria AS id, categoria AS texto FROM fato_produtividade_vinculo WHERE categoria IS NOT NULL ORDER BY 1`)
});
