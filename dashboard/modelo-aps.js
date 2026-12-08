// Consultas do estudo APS sobre os Parquets do modelo (R2: aps/<ibge6>/).
// Fonte da regra: documentação do modelo semântico do estudo APS (medidas e inventário de tabelas).
// Convenções reproduzidas:
//  - Medidas de CNES e SISAB só somam estabelecimentos com no_escopo = TRUE (gestão municipal).
//  - Segmentadores de Estabelecimento e Tipo de unidade usam dim_estabelecimento_sel (só estabelecimentos no escopo) e filtram dim_estabelecimento.
//  - fato_sisab_validacao liga por CNES; fato_cnes_* ligam por co_unidade.
//  - Medida que devolve vazio (BLANK) some do gráfico; as que devolvem o texto "0" mantêm o mês com valor zero.
//  - Rankings "N maiores": RANKX denso sobre ALL(coluna) com a medida no contexto dos segmentadores; valor vazio sai do ranking.
import { onde, consulta } from './sql.js';

// Parquets lidos pelo modelo. fato_aps_sigtap só existe nos municípios com Ficha de Procedimentos: sem ela a tabela fica vazia (resultado válido).
export const TABELAS_APS = `dim_cbo dim_competencia_APS dim_estabelecimento dim_municipio
dim_procedimento dim_quadrimestre fato_aps_classificacao fato_aps_classificacao_dimensao fato_aps_cobertura_oficial fato_aps_conceito_indicador
fato_aps_credenciamento fato_aps_equipe_pagamento fato_aps_plano fato_aps_producao fato_aps_suspensao fato_cnes_equipe fato_cnes_vinculo
fato_equipe_sem_financiamento fato_fns_repasse fato_fragilidade_cnes fato_indicador fato_populacao fato_produtividade_vinculo
fato_sisab_validacao`.split(/\s+/);
// Tabelas opcionais: o município tratado por uma versão anterior do pipeline não as tem, e a tela mostra estado vazio em vez de falhar.
export const OPCIONAIS_APS = {
  // Composição das equipes (INE de cada profissional na lista de Rede e profissionais): versões enviadas antes de 2026-12 não a trazem.
  fato_cnes_equipe_profissional: `SELECT NULL::VARCHAR AS competencia_cnes, NULL::VARCHAR AS co_unidade, NULL::VARCHAR AS cnes, NULL::VARCHAR AS seq_equipe, NULL::VARCHAR AS profissional,
    NULL::VARCHAR AS cbo, NULL::BOOLEAN AS vinculo_sus, NULL::VARCHAR AS dt_entrada, NULL::VARCHAR AS dt_desligamento, NULL::BOOLEAN AS ativo, NULL::BOOLEAN AS unidade_no_escopo WHERE false`,
  // Serviços CNES foram incorporados ao modelo APS em 2026-12; versões anteriores abrem a tela vazia durante a transição.
  fato_cnes_servico: `SELECT NULL::VARCHAR AS co_unidade, NULL::VARCHAR AS servico, NULL::VARCHAR AS servico_desc,
    NULL::VARCHAR AS classificacao, NULL::VARCHAR AS classificacao_desc WHERE false`,
  fato_aps_sigtap: 'SELECT NULL::VARCHAR AS competencia, NULL::VARCHAR AS procedimento, NULL::BIGINT AS quantidade, NULL::BOOLEAN AS com_codigo, NULL::BOOLEAN AS preliminar WHERE false',
  // Componentes do cofinanciamento (fixo, vínculo, qualidade...) por parcela: Relatório APS, relatório de pagamento.
  fato_aps_componente: `SELECT NULL::VARCHAR AS parcela, NULL::VARCHAR AS competencia_cnes, NULL::VARCHAR AS componente, NULL::VARCHAR AS tipo_equipe,
    NULL::DOUBLE AS valor, NULL::BOOLEAN AS ultima_parcela, NULL::VARCHAR AS parcela_rotulo WHERE false`,
  // Faixas de pagamento do componente fixo das eSF (25%, 50%, 75% e 100%) e o valor deixado de receber.
  fato_aps_faixa_pagamento: `SELECT NULL::VARCHAR AS parcela, NULL::VARCHAR AS competencia_cnes, NULL::VARCHAR AS tipo_equipe, NULL::BIGINT AS faixa,
    NULL::VARCHAR AS faixa_rotulo, NULL::BIGINT AS equipes, NULL::DOUBLE AS valor_por_equipe, NULL::DOUBLE AS valor_recebido,
    NULL::DOUBLE AS valor_perdido, NULL::BOOLEAN AS ultima_parcela, NULL::VARCHAR AS parcela_rotulo WHERE false`,
  // População por sexo e faixa etária (IBGE): pirâmide do panorama. Municípios enviados antes de 12/2026 não a têm.
  fato_populacao_faixa_etaria: `SELECT NULL::VARCHAR AS sexo, NULL::VARCHAR AS faixa_etaria, NULL::BIGINT AS ordem, NULL::BIGINT AS populacao WHERE false`,
  // Classificação que valeu no cálculo de cada parcela (vínculo, qualidade e índice de equidade).
  fato_aps_classificacao_parcela: `SELECT NULL::VARCHAR AS parcela, NULL::VARCHAR AS competencia_cnes, NULL::VARCHAR AS dimensao,
    NULL::VARCHAR AS tipo_equipe, NULL::VARCHAR AS classificacao, NULL::BOOLEAN AS ultima_parcela, NULL::VARCHAR AS parcela_rotulo WHERE false`
};
// Colunas incorporadas depois da primeira versão de cada Parquet; entram nulas ao abrir um manifesto antigo.
export const COLUNAS_APS = {
  fato_cnes_servico: { servico_desc: 'VARCHAR', classificacao_desc: 'VARCHAR' },
  // Nome (ou nome social) do profissional, coletado a partir de 2026-12; versões anteriores abrem com o nome vazio.
  fato_cnes_vinculo: { profissional_nome: 'VARCHAR' }
};
// Regra de produtividade (metodologia do estudo, não dado do município):
// atendimentos esperados no mês = (22 dias úteis × 8 h × atendimentos/h da categoria; 4 por padrão, 2 para cirurgião dentista, cujo atendimento dura 30 min) × (carga horária semanal por CBO e CNES ÷ 40), isto é, × vinculos_40h.
// horasSemanaVinculo: carga horária semanal de um vínculo integral (a coluna vinculos_40h do CNES já vem dividida por ela).
// Visitas domiciliares esperadas no mês = ACS pagos na parcela (Relatório APS, componente 'ACS (direto)') × 700 visitas por ACS.
export const VISITAS_POR_ACS = 700;
export const REGRA_PRODUTIVIDADE = { diasUteis: 22, horasDia: 8, atendimentosHora: 4, atendimentosHoraPorCategoria: { 'Cirurgião dentista': 2 }, horasSemanaVinculo: 40 };
// Atendimentos por hora esperados em uma categoria profissional (atendimento odontológico do cirurgião dentista dura 30 min).
export const atendimentosPorHora = categoria => REGRA_PRODUTIVIDADE.atendimentosHoraPorCategoria[categoria] ?? REGRA_PRODUTIVIDADE.atendimentosHora;

export const inicialAPS = { unidades: [], tipoUnidade: [], natureza: [], tipoEquipe: [], catInd: [], catOdo: [], tipoEquipeProd: [], categoriaProd: [],
  // Filtros cruzados (clique nos gráficos).
  competenciaSel: [], coberturaSel: [], situacaoSel: [], fragSel: [], estabSel: [], cboSel: [], procSel: [],
  // Navegação entre níveis (descer filtra a tela pelo grupo/subgrupo escolhido).
  procGrupoSel: [], procSubSel: [] };
// Retira filtros cruzados: o gráfico de origem continua com todas as categorias (a escolhida fica em evidência).
const sem = (f, ...chaves) => ({ ...f, ...Object.fromEntries(chaves.map(k => [k, []])) });

const L = {
  amb: `p.modelo = 'ATENDIMENTO_INDIVIDUAL' AND p.medida = 'QTD_ATENDIMENTOS' AND p.dimensao = 'categoriaProfissional'`,
  odo: `p.modelo = 'ATENDIMENTO_ODONTOLOGICO' AND p.medida = 'QTD_ATENDIMENTOS' AND p.dimensao = 'categoriaProfissional'`,
  vis: `p.modelo = 'VISITA_DOMICILIAR' AND p.medida = 'TOTAL_VISITAS' AND p.dimensao = 'categoriaProfissional'`,
  proc: `p.modelo = 'PROCEDIMENTO' AND p.medida = 'QTD_PROCEDIMENTOS' AND p.dimensao = 'categoriaProfissional'`
};
// Segmentadores de dim_estabelecimento_sel: Estabelecimento e Tipo de unidade.
// Natureza jurídica: administração pública (CONCLA 1xxx) × prestadores privados (demais naturezas), para incluir ou tirar os privados da análise.
const NATUREZA = `(CASE WHEN LEFT(CAST(e.natureza_juridica AS VARCHAR), 1) = '1' THEN 'Administração pública' ELSE 'Prestador privado' END)`;
const selecao = f => [['e.nome_fantasia', f.unidades], ['e.tipo_unidade_desc', f.tipoUnidade], [NATUREZA, f.natureza]];
// Rankings densos: posição ≤ n por valor decrescente (ou crescente), ignorando valores vazios.
const topo = (sql, n, sentido = 'DESC') => `SELECT * FROM (SELECT *, DENSE_RANK() OVER (ORDER BY valor ${sentido}) AS posicao FROM (${sql})) WHERE posicao <= ${n} ORDER BY valor ${sentido}, nome`;

const cobertura = f => {
  const w = onde([], ['nome', f.coberturaSel]);
  return [
    consulta(`SELECT nome AS id, nome, MAX(percentual_exibido) AS valor FROM fato_aps_cobertura_oficial
      WHERE competencia = (SELECT MAX(competencia) FROM fato_aps_cobertura_oficial) GROUP BY nome ORDER BY valor DESC NULLS LAST, nome`),
    // Evolução: só os tipos de cobertura clicados no gráfico do último mês.
    consulta(`SELECT mes AS nome, nome AS serie, MAX(percentual_exibido) AS valor, MAX(capacidade) AS pessoas_cobertas, MAX(equipes_ou_agentes) AS equipes, MAX(populacao) AS populacao FROM fato_aps_cobertura_oficial${w.sql} GROUP BY mes, nome ORDER BY MIN(ordem), nome`, w.valores)
  ];
};
const populacao = `(SELECT SUM(populacao) FROM fato_populacao WHERE ano = (SELECT MAX(ano) FROM fato_populacao))`;
const indicador = codigo => `(SELECT MAX(valor) FROM fato_indicador WHERE codigo = '${codigo}')`;
const periodo = consulta(`SELECT
  (SELECT rotulo FROM dim_competencia_APS ORDER BY ordem LIMIT 1) AS aps_ini, (SELECT rotulo FROM dim_competencia_APS ORDER BY ordem DESC LIMIT 1) AS aps_fim,
  (SELECT nome || '/' || uf FROM dim_municipio LIMIT 1) AS municipio`);

// Referência temporal dos blocos: último mês de cobertura publicado, parcela de pagamento (e competência CNES dela) e quadrimestre mais recente.
const referencias = consulta(`SELECT (SELECT mes FROM fato_aps_cobertura_oficial ORDER BY competencia DESC LIMIT 1) AS cobertura,
  (SELECT parcela_rotulo FROM fato_aps_equipe_pagamento WHERE ultima_parcela LIMIT 1) AS parcela,
  (SELECT competencia_cnes FROM fato_aps_equipe_pagamento WHERE ultima_parcela LIMIT 1) AS competencia_cnes,
  (SELECT rotulo FROM dim_quadrimestre ORDER BY ordem DESC LIMIT 1) AS quadrimestre`);
// Janela das séries mensais do estudo (12 competências).
const janela = consulta(`SELECT (SELECT rotulo FROM dim_competencia_APS ORDER BY ordem LIMIT 1) AS ini, (SELECT rotulo FROM dim_competencia_APS ORDER BY ordem DESC LIMIT 1) AS fim,
  (SELECT COUNT(*) FROM dim_competencia_APS) AS meses`);

// Valor por mês da dimensão de competência APS; mês sem registro devolve 0 (medida que devolve o texto "0").
const porMesAPS = condicao => consulta(`SELECT c.rotulo AS nome, COALESCE(SUM(p.valor), 0) AS valor
  FROM dim_competencia_APS c LEFT JOIN fato_aps_producao p ON p.competencia = c.competencia AND ${condicao}
  GROUP BY c.competencia, c.rotulo, c.ordem ORDER BY c.ordem`);
export const consultasAPS = {
  // Financiamento APS: componentes do pagamento por parcela (Relatório APS), faixas do componente fixo e outras fontes federais (FNS).
  componentes: () => ({
    ultima: consulta(`SELECT componente AS nome, SUM(valor) AS valor FROM fato_aps_componente WHERE ultima_parcela GROUP BY 1 HAVING SUM(valor) <> 0 ORDER BY 2 DESC, 1`),
    detalhe: consulta(`SELECT componente || ' · ' || tipo_equipe AS nome, SUM(valor) AS valor FROM fato_aps_componente WHERE ultima_parcela GROUP BY 1 HAVING SUM(valor) <> 0 ORDER BY 2 DESC, 1`),
    mensal: consulta(`SELECT parcela_rotulo AS nome, componente AS serie, SUM(valor) AS valor FROM fato_aps_componente GROUP BY parcela, parcela_rotulo, componente ORDER BY parcela, 2`),
    faixas: consulta(`SELECT faixa_rotulo AS nome, SUM(equipes) AS valor FROM fato_aps_faixa_pagamento WHERE ultima_parcela GROUP BY faixa, faixa_rotulo ORDER BY faixa DESC`),
    // Valor em risco: o que as eSF deixaram de receber por estarem abaixo de 100% do componente fixo (parcela mais recente e acumulado da janela).
    risco: consulta(`SELECT SUM(valor_perdido) FILTER (WHERE ultima_parcela) AS parcela, SUM(valor_perdido) AS acumulado, COUNT(DISTINCT parcela) AS parcelas, MIN(parcela_rotulo) FILTER (WHERE parcela = (SELECT MIN(parcela) FROM fato_aps_faixa_pagamento)) AS inicio,
        MAX(parcela_rotulo) FILTER (WHERE ultima_parcela) AS fim FROM fato_aps_faixa_pagamento`),
    faixasTabela: consulta(`SELECT faixa_rotulo AS faixa, equipes, valor_por_equipe, valor_recebido, valor_perdido FROM fato_aps_faixa_pagamento f WHERE ultima_parcela ORDER BY f.faixa DESC`),
    classificacao: consulta(`SELECT dimensao || ' · ' || tipo_equipe AS nome, classificacao AS valor FROM fato_aps_classificacao_parcela WHERE ultima_parcela ORDER BY 1`),
    // FNS: emendas parlamentares, incentivo do SAMU 192 e vigilância em saúde, por mês de competência.
    outras: consulta(`SELECT substr(competencia, 5, 2) || '/' || substr(competencia, 1, 4) AS nome,
        CASE WHEN acao ILIKE '%EMENDA%' THEN 'Emendas parlamentares' WHEN acao ILIKE '%SAMU%' THEN 'SAMU 192' ELSE 'Vigilância em saúde' END AS serie, SUM(valor_liquido) AS valor
      FROM fato_fns_repasse WHERE acao ILIKE '%EMENDA%' OR acao ILIKE '%SAMU%' OR grupo ILIKE 'VIGIL%' GROUP BY competencia, 2 ORDER BY competencia, 2`)
  }),
  // Início: resumo do município e do período dos dados (a tela é o menu das páginas).
  inicio: () => ({
    resumo: consulta(`SELECT ${populacao} AS populacao, (SELECT COUNT(*) FROM dim_estabelecimento WHERE no_escopo) AS estabelecimentos,
      (SELECT rotulo FROM dim_competencia_APS ORDER BY ordem LIMIT 1) AS aps_ini, (SELECT rotulo FROM dim_competencia_APS ORDER BY ordem DESC LIMIT 1) AS aps_fim`)
  }),
  visao: f => ({
    cartoes: consulta(`SELECT ${populacao} AS populacao, (SELECT COUNT(*) FROM dim_estabelecimento WHERE no_escopo) AS estabelecimentos,
      (SELECT COUNT(DISTINCT v.profissional) FROM fato_cnes_vinculo v JOIN dim_estabelecimento e ON e.co_unidade = v.co_unidade WHERE e.no_escopo AND v.vinculo_sus) AS profissionais_sus`),
    cobertura: cobertura(f)[0], coberturaMes: cobertura(f)[1],
    // Equipes homologadas e pagas na última parcela (Relatório APS); as duas modalidades de eSB somam.
    homologadas: consulta(`SELECT CASE WHEN componente LIKE 'eSB%' THEN 'eSB' ELSE componente END AS nome, SUM(homologado) AS homologadas, SUM(pago) AS pagas
      FROM fato_aps_equipe_pagamento WHERE ultima_parcela AND componente <> 'ACS (direto)' GROUP BY 1 HAVING SUM(homologado) > 0 ORDER BY homologadas DESC, 1`),
    // Estabelecimentos do escopo por tipo de unidade, com as fragilidades encontradas em cada tipo.
    tipos: consulta(`SELECT COALESCE(e.tipo_unidade_desc, '(Em branco)') AS nome, COUNT(*) AS valor,
        COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM fato_fragilidade_cnes f WHERE f.cnes = e.cnes)) AS com_fragilidade
      FROM dim_estabelecimento e WHERE e.no_escopo GROUP BY 1 ORDER BY 2 DESC, 1`),
    // Equipes ativas no CNES (estabelecimentos do escopo APS), por tipo de equipe.
    equipesTipo: consulta(`SELECT COALESCE(q.tipo_equipe_nome, '(Em branco)') AS nome, COUNT(*) AS valor, MAX(pg.credenciadas) AS credenciadas, MAX(pg.homologadas) AS homologadas, MAX(pg.pagas) AS pagas
      FROM fato_cnes_equipe q JOIN dim_estabelecimento e ON e.co_unidade = q.co_unidade
      LEFT JOIN (SELECT CASE WHEN componente LIKE 'eSB%' THEN 'eSB' ELSE componente END AS comp, SUM(credenciado) AS credenciadas, SUM(homologado) AS homologadas, SUM(pago) AS pagas
        FROM fato_aps_equipe_pagamento WHERE ultima_parcela GROUP BY 1) pg
        ON pg.comp = CASE CAST(q.tipo_equipe AS VARCHAR) WHEN '70' THEN 'eSF' WHEN '71' THEN 'eSB' WHEN '72' THEN 'eMulti' WHEN '74' THEN 'eAPP' WHEN '76' THEN 'eAP' END
      WHERE e.no_escopo AND q.ativa GROUP BY 1 ORDER BY 2 DESC, 1`),
    atendimentos: porMesAPS(L.amb), periodo, referencias,
    // O mesmo total de atendimentos individuais aberto por tipo de equipe (a dica do gráfico mensal).
    atendimentosTipo: consulta(`SELECT c.rotulo AS nome, p.tipo_equipe AS tipo, SUM(p.valor) AS valor
      FROM dim_competencia_APS c JOIN fato_aps_producao p ON p.competencia = c.competencia
      WHERE p.modelo = 'ATENDIMENTO_INDIVIDUAL' AND p.medida = 'QTD_ATENDIMENTOS' AND p.dimensao = 'tipoEquipe'
      GROUP BY c.rotulo, c.ordem, p.tipo_equipe HAVING SUM(p.valor) > 0 ORDER BY c.ordem, SUM(p.valor) DESC`),
    piramide: consulta(`SELECT sexo AS serie, faixa_etaria AS nome, ordem, populacao AS valor FROM fato_populacao_faixa_etaria ORDER BY ordem, sexo`)
  }),
  cobertura: f => ({
    referencias, cobertura: cobertura(f)[0], coberturaMes: cobertura(f)[1],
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
    // Teto, credenciadas, homologadas, pagas e saldo (Relatório APS, última parcela) ao lado das equipes ativas no CNES (escopo APS).
    // O CNES não distingue a modalidade da eSB: as eSB entram em "eSB 40h". ACS: profissionais com CBO de agente cadastrados no CNES. eCR não tem componente no pagamento.
    tabela: consulta(`WITH pg AS (SELECT COALESCE(componente, '(Em branco)') AS equipe, SUM(teto) AS teto, NULLIF(GREATEST(SUM(credenciado), 0), 0) AS credenciadas,
          NULLIF(GREATEST(SUM(homologado), 0), 0) AS homologadas, NULLIF(GREATEST(SUM(pago), 0), 0) AS pagas, SUM(saldo_ate_teto) AS saldo
        FROM fato_aps_equipe_pagamento WHERE ultima_parcela GROUP BY 1),
      cn AS (SELECT CASE CAST(q.tipo_equipe AS VARCHAR) WHEN '70' THEN 'eSF' WHEN '71' THEN 'eSB 40h' WHEN '72' THEN 'eMulti' WHEN '73' THEN 'eCR' WHEN '74' THEN 'eAPP' WHEN '76' THEN 'eAP' END AS equipe,
          COUNT(*) AS cnes FROM fato_cnes_equipe q JOIN dim_estabelecimento e ON e.co_unidade = q.co_unidade WHERE e.no_escopo AND q.ativa GROUP BY 1)
      SELECT COALESCE(pg.equipe, cn.equipe) AS equipe, pg.teto, pg.credenciadas, pg.homologadas, pg.pagas, pg.saldo,
        COALESCE(cn.cnes, CASE WHEN pg.equipe = 'ACS (direto)' THEN ${indicador('ACS_CNES')} END) AS cadastradas
      FROM pg FULL JOIN cn ON cn.equipe = pg.equipe WHERE COALESCE(pg.equipe, cn.equipe) IS NOT NULL ORDER BY pg.teto DESC NULLS LAST, 1`),
    credenciamento: consulta(`SELECT COALESCE(categoria, '(Em branco)') AS nome, serie, valor FROM (
        SELECT categoria, 'Serviços deferidos' AS serie, SUM(COALESCE(servicos_deferidos, 0)) AS valor, 1 AS o FROM fato_aps_credenciamento GROUP BY 1
        UNION ALL
        SELECT categoria, 'Solicitados e não deferidos', SUM(GREATEST(COALESCE(servicos_solicitados, 0) - COALESCE(servicos_deferidos, 0), 0)), 2 FROM fato_aps_credenciamento GROUP BY 1)
      WHERE valor > 0 ORDER BY 1, o`),
    credenciamentoAnos: consulta(`SELECT MIN(TRY_CAST(regexp_extract(solicitacao, '\.(\d{4})\.', 1) AS INTEGER)) AS de,
      MAX(TRY_CAST(regexp_extract(solicitacao, '\.(\d{4})\.', 1) AS INTEGER)) AS ate FROM fato_aps_credenciamento`),
    repasseUltima: consulta(`SELECT COALESCE(plano_orcamentario, '(Em branco)') AS nome, SUM(repasse_efetivo) AS valor FROM fato_aps_plano WHERE ultima_parcela
      GROUP BY 1 HAVING SUM(repasse_efetivo) IS NOT NULL ORDER BY 2 DESC, 1`),
    repasseParcela: consulta(`SELECT parcela_rotulo AS nome, SUM(repasse_efetivo) + SUM(implantacao) AS valor FROM fato_aps_plano GROUP BY parcela, parcela_rotulo ORDER BY parcela`),
    // Listagem de repasses por parcela e plano orçamentário (como no Relatório APS/SIAPS): valor integral, ajuste, desconto, implantação e repasse efetivo.
    repasseLista: consulta(`SELECT parcela, competencia_cnes, COALESCE(plano_orcamentario, '(Em branco)') AS plano, esfera, valor_integral, ajuste, desconto, implantacao, repasse_efetivo
      FROM fato_aps_plano ORDER BY parcela DESC, repasse_efetivo DESC, plano`),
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
      // Um vínculo por linha (profissional × estabelecimento × ocupação), com o INE das equipes ativas em que o profissional está e o nome (ou nome social) do CNES.
      listaProfissionais: consulta(`SELECT v.cnes, e.nome_fantasia AS estabelecimento, eq.ine, eq.tipo_equipe, v.profissional_nome AS nome, v.profissional, v.cbo_desc AS ocupacao, v.cbo,
        COALESCE(v.ch_ambulatorial, 0) + COALESCE(v.ch_outros, 0) + COALESCE(v.ch_hospitalar_sus, 0) AS ch_semanal, v.vinculo_sus AS sus
        FROM fato_cnes_vinculo v JOIN dim_estabelecimento e ON e.co_unidade = v.co_unidade
        LEFT JOIN (SELECT ep.co_unidade, ep.profissional, ep.cbo, string_agg(q.ine, ' / ' ORDER BY q.ine) AS ine,
            string_agg(COALESCE(q.tipo_equipe_nome, '—'), ' / ' ORDER BY q.ine) AS tipo_equipe
          FROM fato_cnes_equipe_profissional ep JOIN fato_cnes_equipe q ON q.co_unidade = ep.co_unidade AND q.seq_equipe = ep.seq_equipe GROUP BY 1, 2, 3) eq
          ON eq.co_unidade = v.co_unidade AND eq.profissional = v.profissional AND eq.cbo = v.cbo${w.sql}
        ORDER BY e.nome_fantasia, v.cbo_desc, v.profissional_nome, v.profissional`, w.valores),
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
  cnes: f => {
    const w = onde(['e.no_escopo'], ...selecao(f));
    return {
      servicos: consulta(`SELECT COALESCE(s.servico_desc, s.servico, '(Em branco)') AS servico,
        COALESCE(s.classificacao_desc, s.classificacao, '(Em branco)') AS classificacao, COUNT(*) AS valor
        FROM fato_cnes_servico s JOIN dim_estabelecimento e ON e.co_unidade = s.co_unidade${w.sql} GROUP BY 1, 2 ORDER BY 1, 2`, w.valores),
      especialidades: consulta(`SELECT COALESCE(v.cbo_desc, '(Em branco)') AS descricao, MIN(v.cbo) AS codigo,
        COUNT(DISTINCT v.cnes) AS estabelecimentos, COUNT(DISTINCT v.profissional) AS profissionais
        FROM fato_cnes_vinculo v JOIN dim_estabelecimento e ON e.co_unidade = v.co_unidade${w.sql}
        AND v.vinculo_sus GROUP BY v.cbo_desc ORDER BY 1`, w.valores)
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
    const porTipo = (modelo, medida) => {
      const w = onde([`p.modelo = '${modelo}' AND p.medida = '${medida}' AND p.dimensao = 'tipoEquipe'`], ['p.tipo_equipe', wTipo]);
      return consulta(`SELECT c.competencia AS id, c.rotulo AS nome, SPLIT_PART(p.tipo_equipe, ' - ', 1) AS serie, SUM(p.valor) AS valor FROM dim_competencia_APS c
        JOIN fato_aps_producao p ON p.competencia = c.competencia${w.sql} GROUP BY c.competencia, c.rotulo, c.ordem, 3 HAVING SUM(p.valor) IS NOT NULL ORDER BY c.ordem, 3`, w.valores);
    };
    const wProd = onde([], ['v.tipo_equipe', f.tipoEquipeProd], ['v.categoria', f.categoriaProd]);
    return {
      cartoes: consulta(`SELECT COALESCE(${a.sql}, 0) AS individuais, COALESCE(${o.sql}, 0) AS odontologicos, ${pr.sql} AS procedimentos, COALESCE(${vi.sql}, 0) AS visitas`,
        [...a.valores, ...o.valores, ...pr.valores, ...vi.valores]),
      visitasEsperadas: consulta(`SELECT c.competencia AS id, c.rotulo AS nome, SUM(q.pago) AS acs_pagos, SUM(q.pago) * ${VISITAS_POR_ACS} AS valor FROM dim_competencia_APS c
        JOIN fato_aps_equipe_pagamento q ON q.parcela = c.competencia WHERE q.componente = 'ACS (direto)' AND q.pago IS NOT NULL GROUP BY c.competencia, c.rotulo, c.ordem ORDER BY c.ordem`),
      visitas: porMes(L.vis, []),
      visitasPessoas: porMes(`p.modelo = 'VISITA_DOMICILIAR' AND p.medida = 'QTD_PESSOAS_VISITADAS' AND p.dimensao = 'categoriaProfissional'`, []),
      // Produção por mês e tipo de equipe (o filtro de tipo de equipe da tela vale para as três séries).
      porTipoIndividuais: porTipo('ATENDIMENTO_INDIVIDUAL', 'QTD_ATENDIMENTOS'),
      porTipoOdontologicos: porTipo('ATENDIMENTO_ODONTOLOGICO', 'QTD_ATENDIMENTOS'),
      porTipoColetivas: porTipo('ATIVIDADE_COLETIVA', 'QTD_ATIVIDADES_COLETIVAS'),
      sisab: consulta(`SELECT c.competencia AS id, c.rotulo AS nome, COALESCE(s.validacao_grupo, '(Em branco)') AS serie, SUM(s.total) AS valor FROM fato_sisab_validacao s
        JOIN dim_competencia_APS c ON c.competencia = s.competencia JOIN dim_estabelecimento e ON e.cnes = s.cnes${sisab.sql}
        GROUP BY c.competencia, c.rotulo, c.ordem, 3 HAVING SUM(s.total) IS NOT NULL ORDER BY c.ordem, 3`),
      sisabTotais: consulta(`SELECT SUM(s.total) AS enviados, SUM(s.total) FILTER (WHERE s.validacao_grupo = 'Aprovado') AS aprovados
        FROM fato_sisab_validacao s JOIN dim_estabelecimento e ON e.cnes = s.cnes${sisabMes.sql}`, sisabMes.valores),
      // Gráfico de produtividade (atendimentos × esperado por carga horária): tem filtros próprios, de tipo de equipe e categoria profissional.
      janela,
      produtividade: consulta(`SELECT c.rotulo AS nome, v.categoria AS serie, SUM(v.atendimentos) AS atendimentos, SUM(v.vinculos_40h) AS vinculos, c.dias_uteis AS dias_uteis
        FROM fato_produtividade_vinculo v JOIN (SELECT d.*, (SELECT COUNT(*) FROM generate_series(CAST(d.dia AS TIMESTAMP), CAST(last_day(d.dia) AS TIMESTAMP), INTERVAL 1 DAY) t(x) WHERE isodow(x) < 6) AS dias_uteis
          FROM (SELECT *, CAST(strptime(CAST(competencia AS VARCHAR) || '01', '%Y%m%d') AS DATE) AS dia FROM dim_competencia_APS) d) c ON c.competencia = v.competencia${wProd.sql}
        GROUP BY c.competencia, c.rotulo, c.ordem, c.dias_uteis, v.categoria ORDER BY c.ordem, v.categoria`, wProd.valores)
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
      janela,
      registradosMes: consulta(`SELECT c.competencia AS id, c.rotulo AS nome, SUM(s.quantidade) AS valor FROM fato_aps_sigtap s JOIN dim_competencia_APS c ON c.competencia = s.competencia
        ${wRegistrados.sql} GROUP BY c.competencia, c.rotulo, c.ordem ORDER BY c.ordem`, wRegistrados.valores)
    };
  },
  vinculo: () => {
    // Uma linha por tipo de equipe e quadrimestre: a tela põe eSF e eAP lado a lado e rotula cada barra com as equipes válidas.
    const classificacao = componente => consulta(`SELECT c.tipo_equipe, q.rotulo AS nome, c.classificacao AS serie, SUM(c.equipes) AS valor, MAX(c.equipes_validas) AS equipes_validas
      FROM fato_aps_classificacao c JOIN dim_quadrimestre q ON q.quadrimestre = c.quadrimestre WHERE c.componente = '${componente}'
      GROUP BY c.tipo_equipe, q.rotulo, q.ordem, c.classificacao, c.ordem_classificacao HAVING SUM(c.equipes) IS NOT NULL ORDER BY q.ordem, c.ordem_classificacao`);
    const codigos = ['avaliacao_vinculo_e_acompanhamento_territorial_esf_otimo', 'avaliacao_vinculo_e_acompanhamento_territorial_eap_otimo',
      'avaliacao_qualidade_esf_otimo', 'avaliacao_qualidade_eap_otimo', 'avaliacao_qualidade_esb_otimo', 'avaliacao_qualidade_emulti_otimo'];
    return {
      referencias,
      cartoes: consulta('SELECT ' + codigos.map((c, i) => `${indicador(c)} AS c${i}`).join(', ')),
      vinculo: classificacao('Vínculo e Acompanhamento Territorial'), qualidade: classificacao('Qualidade'),
      // Classificação que valeu na última parcela e o valor pago no componente correspondente (o "eSF e eAP" da classificação soma os dois tipos de equipe).
      parcela: consulta(`SELECT p.parcela_rotulo AS parcela, p.dimensao, p.tipo_equipe, p.classificacao,
          (SELECT SUM(c.valor) FROM fato_aps_componente c WHERE c.ultima_parcela AND lower(c.componente) = lower(p.dimensao)
            AND (c.tipo_equipe = p.tipo_equipe OR (p.tipo_equipe = 'eSF e eAP' AND c.tipo_equipe IN ('eSF', 'eAP')))) AS valor_recebido
        FROM fato_aps_classificacao_parcela p WHERE p.ultima_parcela ORDER BY p.dimensao, p.tipo_equipe, p.classificacao`),
      // Equipes eSF + eAP válidas no quadrimestre mais recente (o total que a diretoria pediu no título).
      totalEquipes: consulta(`SELECT SUM(v) AS total, MAX(rotulo) AS quadrimestre FROM (SELECT c.tipo_equipe, MAX(c.equipes_validas) AS v, MAX(q.rotulo) AS rotulo FROM fato_aps_classificacao c
        JOIN dim_quadrimestre q ON q.quadrimestre = c.quadrimestre WHERE c.componente = 'Vínculo e Acompanhamento Territorial' AND c.tipo_equipe IN ('eSF', 'eAP')
        AND q.ordem = (SELECT MAX(ordem) FROM dim_quadrimestre) GROUP BY c.tipo_equipe)`),
      dimensao: consulta(`SELECT d.tipo_equipe, d.dimensao || ' · ' || q.rotulo AS nome, d.classificacao AS serie, SUM(d.equipes) AS valor, MAX(d.equipes_validas) AS equipes_validas
        FROM fato_aps_classificacao_dimensao d JOIN dim_quadrimestre q ON q.quadrimestre = d.quadrimestre
        GROUP BY d.tipo_equipe, d.dimensao, q.rotulo, q.ordem, d.classificacao, d.ordem_classificacao HAVING SUM(d.equipes) IS NOT NULL ORDER BY q.ordem, d.dimensao, d.ordem_classificacao`),
      indicadores: consulta(`SELECT * FROM (SELECT indicador_rotulo AS nome, 100.0 * SUM(equipes) FILTER (WHERE classificacao = 'Ótimo') / NULLIF(SUM(equipes), 0) AS valor
        FROM fato_aps_conceito_indicador i JOIN dim_quadrimestre q ON q.quadrimestre = i.quadrimestre
        WHERE q.ordem = (SELECT MAX(ordem) FROM dim_quadrimestre) GROUP BY indicador_rotulo) WHERE valor IS NOT NULL ORDER BY valor DESC, nome`)
    };
  },
  fragilidades: f => {
    // Filtros cruzados: tipo de fragilidade e estabelecimento (rankings); a lista e o total seguem os dois.
    const W = g => onde([], ['COALESCE(fr.fragilidade, \'(Em branco)\')', g.fragSel], ['COALESCE(e.nome_fantasia, \'(Em branco)\')', g.estabSel]);
    const w = W(f), wTipo = W(sem(f, 'fragSel')), wEstab = W(sem(f, 'estabSel'));
    const base = 'FROM fato_fragilidade_cnes fr LEFT JOIN dim_estabelecimento e ON e.cnes = fr.cnes';
    return {
    risco: consulta(`SELECT SUM(valor_perdido) FILTER (WHERE ultima_parcela) AS parcela, SUM(valor_perdido) AS acumulado, COUNT(DISTINCT parcela) AS parcelas, MIN(parcela_rotulo) FILTER (WHERE parcela = (SELECT MIN(parcela) FROM fato_aps_faixa_pagamento)) AS inicio,
        MAX(parcela_rotulo) FILTER (WHERE ultima_parcela) AS fim FROM fato_aps_faixa_pagamento`),
    perdido: consulta(`SELECT parcela_rotulo AS nome, SUM(valor_perdido) AS valor FROM fato_aps_faixa_pagamento GROUP BY parcela, parcela_rotulo ORDER BY parcela`),
      cartoes: consulta(`SELECT (SELECT COUNT(*) ${base}${w.sql}) AS fragilidades, (SELECT COUNT(*) FROM fato_aps_suspensao) AS suspensoes, ${indicador('ACS_SEM_FINANCIAMENTO')} AS acs`, w.valores),
      lista: consulta(`SELECT fr.fragilidade, e.nome_fantasia AS estabelecimento, fr.evidencia ${base}${w.sql} ORDER BY fr.fragilidade, e.nome_fantasia, fr.evidencia`, w.valores),
      tipos: consulta(`SELECT COALESCE(fr.fragilidade, '(Em branco)') AS nome, COUNT(*) AS valor ${base}${wTipo.sql} GROUP BY 1 ORDER BY 2 DESC, 1`, wTipo.valores),
      semFinanciamento: consulta(`SELECT COALESCE(componente, '(Em branco)') AS nome, SUM(sem_financiamento) AS valor FROM fato_equipe_sem_financiamento GROUP BY 1 ORDER BY 2 DESC NULLS LAST, 1`),
      // Equipes sujeitas a suspensão (Relatório APS), por INE, com o estabelecimento do cadastro CNES; as de maior tempo sem produção primeiro.
      listaSuspensao: consulta(`SELECT s.ine, COALESCE(q.tipo_equipe_nome, s.tipo_equipe) AS equipe, e.nome_fantasia AS estabelecimento, s.motivo_resumo AS motivo, s.tempo
        FROM fato_aps_suspensao s LEFT JOIN fato_cnes_equipe q ON q.ine = s.ine LEFT JOIN dim_estabelecimento e ON e.cnes = q.cnes
        ORDER BY s.ordem_tempo DESC, equipe, estabelecimento, s.ine`),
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
  natureza: consulta(`SELECT DISTINCT ${NATUREZA} AS id, ${NATUREZA} AS texto FROM dim_estabelecimento e WHERE e.no_escopo ORDER BY 1`),
  tipoEquipe: consulta(`SELECT DISTINCT tipo_equipe AS id, tipo_equipe AS texto FROM fato_aps_producao WHERE tipo_equipe IS NOT NULL ORDER BY 1`),
  catInd: consulta(`SELECT categoria AS id, categoria AS texto FROM fato_aps_producao p WHERE ${L.amb} AND categoria IS NOT NULL GROUP BY categoria HAVING SUM(valor) > 0 ORDER BY 1`),
  catOdo: consulta(`SELECT categoria AS id, categoria AS texto FROM fato_aps_producao p WHERE ${L.odo} AND categoria IS NOT NULL GROUP BY categoria HAVING SUM(valor) > 0 ORDER BY 1`),
  tipoEquipeProd: consulta(`SELECT DISTINCT tipo_equipe AS id, tipo_equipe AS texto FROM fato_produtividade_vinculo WHERE tipo_equipe IS NOT NULL ORDER BY 1`),
  // Da categoria com mais atendimentos para a com menos (a primeira é também a seleção inicial do gráfico de produtividade).
  categoriaProd: consulta(`SELECT categoria AS id, categoria AS texto FROM fato_produtividade_vinculo WHERE categoria IS NOT NULL GROUP BY categoria ORDER BY SUM(atendimentos) DESC NULLS LAST, 1`)
});
