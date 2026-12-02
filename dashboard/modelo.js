export const inicial = { meses: [], unidades: [], financiamento: [], instrumento: [],
  grupo: [], subgrupo: [], procedimento: [], ocupacao: [], complexidade: [] };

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
  // Os cartões de resumo usam a última competência da janela selecionada. Um mês sem registro fica vazio.
  const cartoes = consulta('SELECT ' + quantidadeMac + ' AS qtd, ' + valorMac + ' AS valor, ' +
    '100 * SUM(valor) / NULLIF(SUM(apresentado), 0) AS taxa, SUM(apresentado) - SUM(valor) AS glosa, ' +
    'SUM(CASE WHEN oci THEN quantidade ELSE 0 END) AS oci FROM recorte WHERE competencia = (SELECT MAX(competencia) FROM serie' + periodo.sql + ')');
  cartoes.parametros = [...recorte.parametros, ...periodo.parametros];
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
