export const inicial = { meses: [], unidades: [], financiamento: [], instrumento: [],
  grupo: [], subgrupo: [], procedimento: [], ocupacao: [], complexidade: [], especialidade: [], carater: [] };

function selecao(filtros, somenteMeses = false) {
  const termos = [], parametros = [];
  const campos = { meses: 'competencia', unidades: 'cnes', financiamento: 'financiamento',
    instrumento: 'instrumento', grupo: 'grupo', subgrupo: 'subgrupo', procedimento: 'procedimento',
    ocupacao: 'ocupacao', complexidade: 'complexidade' };
  for (const [chave, coluna] of Object.entries(campos)) {
    const itens = filtros[chave];
    if (!itens.length || (somenteMeses && chave !== 'meses')) continue;
    termos.push(coluna + ' IN (' + itens.map(() => '?').join(',') + ')');
    parametros.push(...itens);
  }
  return { sql: termos.length ? ' WHERE ' + termos.join(' AND ') : '', parametros };
}

const quantidadeMac = 'SUM(CASE WHEN mac THEN quantidade ELSE 0 END)';
const valorMac = 'SUM(CASE WHEN mac THEN valor ELSE 0 END)';

export function consultas(filtros) {
  const recorte = selecao(filtros), periodo = selecao(filtros, true);
  const base = 'WITH recorte AS (SELECT * FROM producao' + recorte.sql + ') ';
  const consulta = sql => ({ sql: base + sql, parametros: recorte.parametros });
  // Os dois totais precisam estar disponíveis antes de classificar pela medida escolhida.
  function porCategoria(campo, dozeMeses = false) {
    const janela = dozeMeses ? ' WHERE competencia IN (SELECT competencia FROM serie WHERE ultimos_12_sia)' : '';
    return consulta('SELECT ' + campo + ' AS nome, SUM(valor) AS valor, SUM(quantidade) AS qtd FROM recorte' + janela + ' GROUP BY 1');
  }
  const nivel = filtros.subgrupo.length ? 'procedimento' : filtros.grupo.length ? 'subgrupo' : 'grupo';
  // Os cartões agregam todo o recorte selecionado, inclusive os meses sem produção.
  const cartoes = consulta('SELECT ' + quantidadeMac + ' AS qtd, ' + valorMac + ' AS valor, ' +
    '100 * SUM(valor) / NULLIF(SUM(apresentado), 0) AS taxa, SUM(apresentado) - SUM(valor) AS glosa, ' +
    'SUM(CASE WHEN oci THEN quantidade ELSE 0 END) AS oci FROM recorte');
  const linhas = consulta('SELECT s.competencia AS id, s.rotulo AS nome, m.qtd, m.valor FROM (SELECT * FROM serie' + periodo.sql +
    ') s LEFT JOIN (SELECT competencia, ' + quantidadeMac + ' AS qtd, ' + valorMac + ' AS valor FROM recorte GROUP BY 1) m USING (competencia) ORDER BY 1');
  linhas.parametros = [...recorte.parametros, ...periodo.parametros];
  return {
    cartoes, linhas,
    grupos: porCategoria(nivel),
    ocupacoes: porCategoria('ocupacao', true),
    estabelecimentos: consulta('SELECT cnes AS id, estabelecimento AS nome, SUM(valor) AS valor, SUM(quantidade) AS qtd FROM recorte JOIN serie USING (competencia) WHERE ultimos_12_sia GROUP BY 1, 2'),
    instrumentos: porCategoria('instrumento', true),
    complexidades: consulta("SELECT RIGHT(competencia, 2) || '/' || LEFT(competencia, 4) AS mes, complexidade AS nome, SUM(valor) AS valor, SUM(quantidade) AS qtd FROM recorte GROUP BY competencia, complexidade ORDER BY competencia, complexidade"),
    procedimentos: porCategoria('procedimento', true)
  };
}

function filtroHospital(filtros, rejeitadas = false, somenteMeses = false) {
  const campos = { meses: 'competencia', unidades: 'cnes', financiamento: 'financiamento_codigo',
    ...(!rejeitadas && !somenteMeses ? { especialidade: 'especialidade_codigo', carater: 'carater_codigo', procedimento: 'procedimento_codigo' } : {}) };
  const termos = [], parametros = [];
  for (const [chave, campo] of Object.entries(campos)) {
    if (somenteMeses && chave !== 'meses') continue;
    const itens = filtros[chave];
    if (!itens?.length) continue;
    termos.push(campo + ' IN (' + itens.map(() => '?').join(',') + ')');
    parametros.push(...itens);
  }
  return { sql: termos.length ? ' WHERE ' + termos.join(' AND ') : '', parametros };
}

export function consultasHospital(filtros) {
  const h = filtroHospital(filtros), r = filtroHospital(filtros, true), periodo = filtroHospital(filtros, false, true);
  const base = 'WITH recorte AS (SELECT * FROM hospital' + h.sql + '), rj AS (SELECT * FROM rejeitadas' + r.sql + ') ';
  const parametros = [...h.parametros, ...r.parametros];
  const q = sql => ({ sql: base + sql, parametros });
  const janela = ' competencia IN (SELECT competencia FROM serie WHERE ultimos_12_sih)';
  const ranking = (campo, nome) => q(`SELECT ${campo} AS id, ${nome} AS nome, SUM(aih) AS qtd, SUM(valor) AS valor FROM recorte WHERE ${janela} GROUP BY 1, 2`);
  const mensal = (medidas, rejeicao = false) => ({
    sql: base + `SELECT s.competencia AS id, s.rotulo AS nome, ${medidas} FROM (SELECT * FROM serie WHERE na_janela_sih${periodo.sql ? ' AND ' + periodo.sql.slice(7) : ''}) s
      LEFT JOIN (SELECT competencia, SUM(aih) AS aih, SUM(valor) AS valor, SUM(dias) AS dias,
        SUM(obitos) AS obitos, SUM(CASE WHEN mac THEN aih ELSE 0 END) AS mac_aih,
        SUM(CASE WHEN mac THEN valor ELSE 0 END) AS mac_valor,
        SUM(CASE WHEN cirurgia_eletiva THEN aih ELSE 0 END) AS eletivas FROM recorte GROUP BY 1) a USING (competencia)
      ${rejeicao ? 'LEFT JOIN (SELECT competencia, SUM(aih) AS rejeitadas FROM rj GROUP BY 1) x USING (competencia)' : ''}
      ORDER BY s.competencia`,
    parametros: [...parametros, ...periodo.parametros]
  });
  return {
    cartoes: q(`SELECT SUM(CASE WHEN mac THEN aih ELSE 0 END) AS qtd,
      SUM(CASE WHEN mac THEN valor ELSE 0 END) AS valor,
      SUM(dias) / NULLIF(SUM(aih),0) AS permanencia,
      100 * SUM(obitos) / NULLIF(SUM(aih),0) AS mortalidade,
      SUM(CASE WHEN cirurgia_eletiva THEN aih ELSE 0 END) AS eletivas,
      100 * COALESCE((SELECT SUM(aih) FROM rj),0) / NULLIF(SUM(aih) + COALESCE((SELECT SUM(aih) FROM rj),0),0) AS rejeicao FROM recorte`),
    linhas: mensal('a.mac_aih AS qtd, a.mac_valor AS valor'),
    especialidades: ranking('especialidade_codigo','especialidade'),
    hospitais: ranking('cnes','estabelecimento'),
    permanencia: mensal('a.dias / NULLIF(a.aih, 0) AS qtd'),
    mortalidade: mensal('100 * a.obitos / NULLIF(a.aih, 0) AS qtd'),
    cirurgias: mensal('a.eletivas AS qtd'),
    rejeicao: mensal('100 * COALESCE(x.rejeitadas,0) / NULLIF(COALESCE(a.aih,0) + COALESCE(x.rejeitadas,0),0) AS qtd', true),
    procedimentos: ranking('procedimento_codigo','procedimento')
  };
}

export function consultasDetalhe() {
  const janelaSia = 'competencia IN (SELECT competencia FROM serie WHERE ultimos_12_sia)';
  const janelaSih = 'competencia IN (SELECT competencia FROM serie WHERE ultimos_12_sih)';
  const seisMeses = `competencia_rejeicao IN (SELECT competencia FROM serie WHERE ultimos_12_sih ORDER BY competencia DESC LIMIT 6)`;
  return {
    detalheSia: { sql: `SELECT competencia, procedimento, grupo, subgrupo, estabelecimento,
        SUM(quantidade) AS quantidade_aprovada, SUM(apresentado) AS valor_apresentado,
        SUM(valor) AS valor_aprovado
      FROM producao WHERE ${janelaSia}
      GROUP BY competencia, procedimento, grupo, subgrupo, estabelecimento
      ORDER BY competencia DESC, valor_aprovado DESC LIMIT 1000`, parametros: [] },
    detalheSih: { sql: `SELECT competencia, codigo, procedimento, estabelecimento,
        cid_principal, quantidade_aih, valor_sp, valor_sh, valor_total,
        valor_medio_diaria, valor_medio_aih, diarias
      FROM detalhe_sih WHERE ${janelaSih}
      ORDER BY competencia DESC, valor_total DESC LIMIT 1000`, parametros: [] },
    detalheServicos: { sql: `SELECT competencia, codigo, procedimento, estabelecimento,
        quantidade_aih, valor_ato, quantidade
      FROM detalhe_servicos WHERE ${janelaSih}
      ORDER BY competencia DESC, valor_ato DESC LIMIT 2000`, parametros: [] },
    detalheErrosReprocessamento: { sql: `SELECT erro, SUM(quantidade) AS quantidade
      FROM aih_reprocessamento WHERE ${seisMeses}
      GROUP BY erro ORDER BY quantidade DESC LIMIT 10`, parametros: [] },
    detalheReprocessadas: { sql: `SELECT SUM(quantidade) AS total,
        SUM(quantidade) FILTER (WHERE situacao = 'Reprocessada') AS reprocessadas,
        SUM(quantidade) FILTER (WHERE situacao = 'Não reprocessada') AS nao_reprocessadas,
        SUM(valor_rejeitado) AS valor_rejeitado, SUM(valor_aprovado) AS valor_aprovado,
        SUM(diferenca) AS diferenca
      FROM aih_reprocessamento WHERE ${seisMeses}`, parametros: [] },
    detalheAih: { sql: `SELECT mes_rejeicao, mes_aprovacao, erro, procedimento, situacao,
        SUM(quantidade) AS quantidade,
        SUM(valor_rejeitado) AS valor_rejeitado, SUM(valor_aprovado) AS valor_aprovado,
        SUM(diferenca) AS diferenca
      FROM aih_reprocessamento
      GROUP BY ALL ORDER BY mes_rejeicao DESC, quantidade DESC LIMIT 2000`, parametros: [] }
  };
}

export function consultasRegional(filtros) {
  const meses = filtros.meses || [];
  const condicao = meses.length ? ' WHERE competencia IN (' + meses.map(() => '?').join(',') + ')' : '';
  const base = 'WITH recorte AS (SELECT * FROM fluxo' + condicao + ') ';
  const q = sql => ({ sql: base + sql, parametros: meses });
  const janela = meses.length ? '' : ' AND competencia IN (SELECT competencia FROM serie WHERE ultimos_12_sih)';
  const medida = (tipo, sentido) => `SUM(CASE WHEN tipo = '${tipo}' AND sentido = '${sentido}' THEN quantidade ELSE 0 END)`;
  const he = medida('Hospitalar','evasao'), hi = medida('Hospitalar','invasao'), hl = medida('Hospitalar','local');
  const ae = medida('Ambulatorial','evasao'), ai = medida('Ambulatorial','invasao'), al = medida('Ambulatorial','local');
  const agrupado = `SELECT competencia, ${he} AS he, ${hi} AS hi, ${hl} AS hl,
    ${ae} AS ae, ${ai} AS ai, ${al} AS al FROM recorte GROUP BY 1`;
  const mensal = colunas => q(`SELECT s.competencia AS id, s.rotulo AS nome, ${colunas}
    FROM serie s LEFT JOIN (${agrupado}) m USING (competencia)
    WHERE s.na_janela_sih${condicao ? ' AND s.competencia IN (' + meses.map(() => '?').join(',') + ')' : ''}
    ORDER BY s.competencia`);
  function serieMensal(colunas) {
    const item = mensal(colunas);
    if (meses.length) item.parametros = [...meses, ...meses];
    return item;
  }
  const ranking = (tipo, sentido, codigo, nome) => q(`SELECT ${codigo} AS id, ${nome} AS nome,
    SUM(quantidade) AS qtd FROM recorte WHERE tipo = '${tipo}' AND sentido = '${sentido}'${janela}
    GROUP BY 1, 2`);
  const alerta = { sql: 'SELECT competencia, titulo, mensagem, severidade FROM alertas_regional' + condicao + ' ORDER BY competencia DESC', parametros: meses };
  return {
    cartoes: q(`SELECT 100 * ${he} / NULLIF(${he} + ${hl},0) AS evasaoHosp,
      100 * ${hi} / NULLIF(${hi} + ${hl},0) AS invasaoHosp,
      ${hi} - ${he} AS saldo, 100 * ${ae} / NULLIF(${ae} + ${al},0) AS evasaoAmb,
      100 * ${ai} / NULLIF(${ai} + ${al},0) AS invasaoAmb FROM recorte`),
    hospitalar: serieMensal('100 * m.he / NULLIF(m.he + m.hl,0) AS evasao, 100 * m.hi / NULLIF(m.hi + m.hl,0) AS invasao'),
    ambulatorial: serieMensal('100 * m.ae / NULLIF(m.ae + m.al,0) AS evasao, 100 * m.ai / NULLIF(m.ai + m.al,0) AS invasao'),
    saldo: serieMensal('m.hi - m.he AS qtd'),
    saidasHosp: ranking('Hospitalar','evasao','destino_codigo','destino'),
    entradasHosp: ranking('Hospitalar','invasao','origem_codigo','origem'),
    saidasAmb: ranking('Ambulatorial','evasao','destino_codigo','destino'),
    hospitaisReferencia: ranking('Hospitalar','evasao','cnes','hospital'),
    alertas: alerta
  };
}

export function consultasFinanceiro(filtros) {
  const meses = filtros.meses || [];
  const condicao = meses.length ? ' WHERE competencia IN (' + meses.map(() => '?').join(',') + ')' : '';
  const base = 'WITH selecionados AS (SELECT * FROM financas_mensal' + condicao + ') ';
  const q = sql => ({ sql: base + sql, parametros: meses });
  const rotulo = "RIGHT(f.competencia, 2) || '/' || LEFT(f.competencia, 4)";
  return {
    cartoes: q(`SELECT (SELECT valor_anual FROM financas_teto WHERE componente = 'Teto MAC') AS tetoAnual,
      MAX(utilizacao_12m) AS utilizacao12m, SUM(producao) AS producao,
      SUM(repasse) AS repasse,
      (SELECT SUM(c.amb_faec) FROM financas_componentes c JOIN selecionados s USING (competencia)) AS faec
      FROM selecionados`),
    producaoTeto: q(`SELECT f.competencia AS id, ${rotulo} AS nome,
      f.producao AS producao, f.teto FROM selecionados f ORDER BY f.competencia`),
    utilizacao: q(`SELECT f.competencia AS id, ${rotulo} AS nome, f.utilizacao AS qtd
      FROM selecionados f ORDER BY f.competencia`),
    utilizacao12m: q(`SELECT f.competencia AS id, ${rotulo} AS nome, f.utilizacao_12m AS qtd
      FROM selecionados f ORDER BY f.competencia`),
    componentes: q(`SELECT f.competencia AS id, ${rotulo} AS nome,
      c.amb_mac, c.hosp_mac, c.amb_faec, c.hosp_faec
      FROM selecionados f LEFT JOIN financas_componentes c USING (competencia) ORDER BY f.competencia`),
    evolucao: { sql: `SELECT CAST(ano AS VARCHAR) AS id, CAST(ano AS VARCHAR) AS nome,
      teto_anual AS qtd FROM financas_evolucao ORDER BY ano`, parametros: [] },
    composicao: { sql: `SELECT componente AS id, componente AS nome, valor_anual AS qtd
      FROM financas_teto WHERE componente <> 'Teto MAC' ORDER BY valor_anual DESC`, parametros: [] },
    repasses: q(`SELECT f.competencia AS id, ${rotulo} AS nome, f.repasse AS qtd
      FROM selecionados f ORDER BY f.competencia`)
  };
}

export function consultasAPS(filtros) {
  const meses = filtros.meses || [];
  const condicao = meses.length ? ' WHERE competencia IN (' + meses.map(() => '?').join(',') + ')' : '';
  const base = 'WITH selecionados AS (SELECT * FROM aps_mensal' + condicao + ') ';
  const q = sql => ({ sql: base + sql, parametros: meses });
  const rotulo = "RIGHT(f.competencia, 2) || '/' || LEFT(f.competencia, 4)";
  const mensal = campos => q(`SELECT f.competencia AS id, ${rotulo} AS nome, ${campos}
    FROM selecionados f ORDER BY f.competencia`);
  const ultimo = coluna => `(SELECT ${coluna} FROM aps_mensal
    WHERE competencia <= (SELECT MAX(competencia) FROM selecionados) AND ${coluna} IS NOT NULL
    ORDER BY competencia DESC LIMIT 1)`;
  const ultimoMes = coluna => `(SELECT competencia FROM aps_mensal
    WHERE competencia <= (SELECT MAX(competencia) FROM selecionados) AND ${coluna} IS NOT NULL
    ORDER BY competencia DESC LIMIT 1)`;
  const taxa = (campo, numerador, denominador) => meses.length
    ? `(SELECT 100 * SUM(${numerador}) / NULLIF(SUM(${denominador}),0) FROM selecionados)`
    : ultimo(campo);
  const taxaMes = campo => meses.length
    ? `(SELECT MAX(competencia) FROM selecionados WHERE ${campo} IS NOT NULL)` : ultimoMes(campo);
  return {
    cartoes: q(`SELECT ${ultimo('cobertura')} AS cobertura, ${ultimo('saude_bucal')} AS saudeBucal,
      ${ultimo('acs')} AS acs, ${ultimoMes('cobertura')} AS coberturaMes,
      (SELECT SUM(pago) FROM aps_equipes WHERE componente IN ('eSF','eAP')
        AND parcela = (SELECT MAX(parcela) FROM aps_equipes
          WHERE parcela <= (SELECT MAX(competencia) FROM selecionados))) AS equipes,
      (SELECT MAX(parcela) FROM aps_equipes
          WHERE parcela <= (SELECT MAX(competencia) FROM selecionados)) AS equipesMes,
      ${taxa('sisab','sisab_aprovados','sisab_enviados')} AS sisab,
      ${taxaMes('sisab')} AS sisabMes,
      ${taxa('icsap','icsap_casos','icsap_internacoes')} AS icsap,
      ${taxaMes('icsap')} AS icsapMes`),
    cobertura: mensal('f.cobertura, f.saude_bucal AS saudeBucal, f.acs'),
    atendimentos: mensal('f.atendimentos AS qtd'),
    visitas: mensal('f.visitas, f.odontologia'),
    profissionais: q(`SELECT p.nome AS id, p.nome, SUM(p.atendimentos) AS qtd
      FROM aps_profissionais p JOIN selecionados s ON s.competencia = p.competencia
      ${meses.length ? '' : "WHERE p.competencia >= strftime(strptime((SELECT MAX(competencia) FROM aps_mensal),'%Y%m') - INTERVAL '11 months','%Y%m')"}
      GROUP BY p.nome`),
    equipes: q(`SELECT componente AS id, componente AS nome, teto, credenciado, pago
      FROM aps_equipes WHERE parcela = (SELECT MAX(parcela) FROM aps_equipes
        WHERE parcela <= (SELECT MAX(competencia) FROM selecionados))
      ORDER BY CASE componente WHEN 'ACS (direto)' THEN 1
        WHEN 'eSB carga horária diferenciada' THEN 2 WHEN 'eAP' THEN 3
        WHEN 'eMulti' THEN 4 WHEN 'eSB 40h' THEN 5 WHEN 'eSF' THEN 6 ELSE 7 END`),
    repasse: mensal('f.repasse AS qtd'),
    sisab: mensal('f.sisab AS qtd'),
    icsap: mensal('f.icsap AS qtd')
  };
}

export function consultasProcedimentosAPS(filtros) {
  const meses = filtros.meses || [];
  const periodo = meses.length ? ' WHERE competencia IN (' + meses.map(() => '?').join(',') + ')' : '';
  const base = 'WITH recorte AS (SELECT * FROM aps_procedimentos' + periodo + ') ';
  const q = sql => ({sql:base+sql,parametros:meses});
  const serie = campo => q(`SELECT competencia AS id, RIGHT(competencia,2) || '/' || LEFT(competencia,4) AS nome,
    ${campo} AS qtd FROM recorte GROUP BY competencia ORDER BY competencia`);
  return {
    cartoes:q(`SELECT SUM(quantidade) AS total, COUNT(DISTINCT CASE WHEN com_codigo THEN codigo END) AS distintos,
      100 * SUM(CASE WHEN NOT com_codigo THEN quantidade ELSE 0 END) / NULLIF(SUM(quantidade),0) AS semSigtap,
      SUM(CASE WHEN codigo='0301100039' THEN quantidade ELSE 0 END) AS pressao,
      SUM(CASE WHEN codigo='0214010015' THEN quantidade ELSE 0 END) AS glicemia,
      SUM(CASE WHEN codigo='0201020033' THEN quantidade ELSE 0 END) AS citopatologico FROM recorte`),
    hierarquia:q(`SELECT grupo, subgrupo, codigo, procedimento, SUM(quantidade) AS qtd
      FROM recorte GROUP BY ALL`),
    distintos:serie('COUNT(DISTINCT CASE WHEN com_codigo THEN codigo END)'),
    grupos:q(`SELECT competencia AS id, RIGHT(competencia,2) || '/' || LEFT(competencia,4) AS nome,
      grupo, SUM(quantidade) AS qtd FROM recorte GROUP BY competencia, grupo ORDER BY competencia, grupo`),
    acompanhados:q(`SELECT competencia AS id, RIGHT(competencia,2) || '/' || LEFT(competencia,4) AS nome,
      SUM(CASE WHEN codigo='0301100039' THEN quantidade ELSE 0 END) AS pressao,
      SUM(CASE WHEN codigo='0214010015' THEN quantidade ELSE 0 END) AS glicemia,
      SUM(CASE WHEN codigo='0201020033' THEN quantidade ELSE 0 END) AS citopatologico
      FROM recorte GROUP BY competencia ORDER BY competencia`),
    comparativo:q(`, contexto AS (SELECT MAX(competencia) AS mes FROM recorte),
      totais AS (SELECT codigo, procedimento, grupo,
        SUM(quantidade) FILTER (WHERE competencia=(SELECT mes FROM contexto)) AS ultimo,
        SUM(quantidade) FILTER (WHERE competencia=strftime(strptime((SELECT mes FROM contexto),'%Y%m') - INTERVAL '1 month','%Y%m')) AS anterior,
        SUM(quantidade) FILTER (WHERE competencia BETWEEN strftime(strptime((SELECT mes FROM contexto),'%Y%m') - INTERVAL '11 months','%Y%m') AND (SELECT mes FROM contexto)) AS total
        FROM aps_procedimentos GROUP BY ALL)
      SELECT codigo, procedimento, grupo, COALESCE(ultimo,0) AS ultimo,
        COALESCE(anterior,0) AS anterior,
        CASE WHEN anterior>0 THEN 100.0*(COALESCE(ultimo,0)-anterior)/anterior END AS variacao,
        ROUND(COALESCE(total,0)/12.0,1) AS media, COALESCE(total,0) AS total
      FROM totais WHERE ultimo IS NOT NULL OR anterior IS NOT NULL ORDER BY ultimo DESC, procedimento`)
  };
}

// Resumo executivo do Painel: apenas séries presentes no recorte publicado.
export function consultasPainel() {
  return {
    indicadores: { sql: `
      SELECT codigo, pilar, nome AS indicador, unidade, competencia, mes AS ultimo_mes,
        valor_atual AS valor, valor_texto, variacao_mensal, variacao_mensal_texto,
        variacao_anual, variacao_anual_texto, media_12m, media_12m_texto,
        tendencia, avaliacao, meta_texto, situacao_meta, ordem
      FROM fato_indicador_resumo ORDER BY ordem, nome`, parametros: [] },
    alertas: { sql: `SELECT competencia, mes, severidade, pilar, titulo, mensagem, ordem_severidade
      FROM fato_alerta ORDER BY ordem_severidade, competencia DESC`, parametros: [] },
    resumoPainel: { sql: `SELECT
      (SELECT COUNT(*) FROM fato_alerta WHERE severidade = 'Crítico') AS criticos,
      (SELECT COUNT(*) FROM fato_alerta WHERE severidade = 'Atenção') AS atencao,
      (SELECT COUNT(*) FROM fato_meta) AS metas,
      (SELECT COUNT(*) FROM fato_meta WHERE situacao = 'Atingida') AS metas_atingidas`, parametros: [] }
  };
}

export function consultasMetas(filtros) {
  const meses = filtros.meses || [];
  const condicao = meses.length ? ' WHERE competencia IN (' + meses.map(() => '?').join(',') + ')' : '';
  const params = meses;
  return {
    cartoes: { sql: `SELECT (SELECT COUNT(*) FROM dim_problema) AS problemas,
      (SELECT COUNT(*) FROM fato_meta) AS metas,
      (SELECT COUNT(*) FROM fato_meta WHERE situacao = 'Atingida') AS atingidas,
      (SELECT COUNT(*) FROM fato_alerta WHERE severidade = 'Crítico') AS criticos`, parametros: [] },
    problemas: { sql: `SELECT id AS codigo, titulo AS problema, descricao, responsavel, situacao, indicadores
      FROM dim_problema ORDER BY prioridade, id`, parametros: [] },
    metas: { sql: `SELECT problema_titulo AS problema, indicador, meta_texto AS meta_definida,
      valor_texto AS valor_atual, mes, prazo_texto AS prazo, situacao, ordem_situacao
      FROM fato_meta${condicao} ORDER BY ordem_situacao`, parametros: params },
    indicadoresDisponiveis: { sql: `SELECT codigo, nome FROM dim_indicador ORDER BY ordem, nome`, parametros: [] },
    serieIndicador: { sql: `SELECT m.competencia, c.rotulo AS mes, m.codigo, m.valor,
      x.meta, x.meta_texto FROM fato_indicador_mensal m
      JOIN dim_competencia c USING (competencia)
      LEFT JOIN fato_meta x ON x.codigo = m.codigo AND x.competencia = m.competencia
      ${condicao ? 'WHERE m.competencia IN (' + meses.map(() => '?').join(',') + ')' : ''}
      ORDER BY m.competencia`, parametros: params }
  };
}

export function consultasCNES() {
  return {
    cartoes: { sql: `SELECT codigo, valor_texto AS valor FROM fato_indicador_resumo
      WHERE starts_with(codigo, 'CNES_') ORDER BY ordem`, parametros: [] },
    mudancas: { sql: `SELECT mes, competencia, severidade, categoria, tipo, estabelecimento, item, variacao
      FROM fato_cnes_mudanca ORDER BY competencia DESC, ordem_severidade`, parametros: [] },
    indicadores: { sql: `SELECT m.competencia AS id, c.rotulo AS nome,
      MAX(m.valor) FILTER(WHERE m.codigo='CNES_PROF_SUS') AS profissionais,
      MAX(m.valor) FILTER(WHERE m.codigo='CNES_MEDICOS_SUS') AS medicos,
      MAX(m.valor) FILTER(WHERE m.codigo='CNES_MEDICOS_ESPECIALISTAS') AS especialistas,
      MAX(m.valor) FILTER(WHERE m.codigo='CNES_CH_ESPECIALISTAS') AS carga_horaria,
      MAX(m.valor) FILTER(WHERE m.codigo='CNES_LEITOS_SUS') AS leitos,
      MAX(m.valor) FILTER(WHERE m.codigo='CNES_SERVICOS_SUS') AS servicos,
      MAX(m.valor) FILTER(WHERE m.codigo='CNES_HABILITACOES') AS habilitacoes
      FROM fato_indicador_mensal m JOIN dim_competencia c USING(competencia)
      WHERE starts_with(m.codigo,'CNES_') GROUP BY m.competencia,c.rotulo,c.ordem ORDER BY c.ordem`, parametros: [] },
    movimentos: { sql: `SELECT m.competencia AS id,c.rotulo AS nome,SUM(m.entradas) AS entradas,SUM(m.saidas) AS saidas
      FROM fato_cnes_movimento m JOIN dim_competencia c USING(competencia)
      WHERE m.nivel='Município' GROUP BY m.competencia,c.rotulo,c.ordem ORDER BY c.ordem`, parametros: [] },
    leitosEspecialidade: { sql: `SELECT especialidade_desc AS nome,SUM(sus) AS valor
      FROM fato_cnes_leito WHERE competencia=(SELECT MAX(competencia) FROM fato_cnes_estabelecimento)
      GROUP BY especialidade_desc ORDER BY valor DESC`, parametros: [] },
    habilitacoesVigentes: { sql: `SELECT descricao AS nome,COUNT(*) AS valor FROM fato_cnes_habilitacao
      WHERE vigente AND competencia=(SELECT MAX(competencia) FROM fato_cnes_estabelecimento)
      GROUP BY descricao ORDER BY valor DESC`, parametros: [] },
    cruzamentos: { sql: `SELECT severidade,titulo,mensagem FROM fato_alerta WHERE regra IN ('A08','A09') ORDER BY ordem_severidade`, parametros: [] }
  };
}
