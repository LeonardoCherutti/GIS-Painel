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
  function ranking(campo, medida, limite, dozeMeses) {
    const janela = dozeMeses ? ' WHERE competencia IN (SELECT competencia FROM serie WHERE ultimos_12_sia)' : '';
    const agrupado = 'SELECT ' + campo + ' AS nome, SUM(' + medida + ') AS valor FROM recorte' + janela + ' GROUP BY 1 HAVING SUM(' + medida + ') <> 0';
    const sql = 'SELECT nome, valor FROM (' + agrupado + ')';
    return consulta(sql + (limite ? ' QUALIFY DENSE_RANK() OVER (ORDER BY valor DESC) <= ' + limite : '') + ' ORDER BY valor DESC, nome');
  }
  const nivel = filtros.subgrupo.length ? 'procedimento' : filtros.grupo.length ? 'subgrupo' : 'grupo';
  // Os cartões de resumo usam a última competência da janela selecionada. Um mês sem registro fica vazio.
  const cartoes = consulta('SELECT ' + quantidadeMac + ' AS qtd, ' + valorMac + ' AS valor, ' +
    '100 * SUM(valor) / NULLIF(SUM(apresentado), 0) AS taxa, SUM(apresentado) - SUM(valor) AS glosa, ' +
    'SUM(CASE WHEN oci THEN quantidade ELSE 0 END) AS oci FROM recorte WHERE competencia = (SELECT MAX(competencia) FROM serie' + periodo.sql + ')');
  cartoes.parametros = [...recorte.parametros, ...periodo.parametros];
  const linhas = consulta('SELECT s.competencia, s.rotulo, m.qtd, m.valor FROM (SELECT * FROM serie' + periodo.sql +
    ') s LEFT JOIN (SELECT competencia, ' + quantidadeMac + ' AS qtd, ' + valorMac + ' AS valor FROM recorte GROUP BY 1) m USING (competencia) ORDER BY 1');
  linhas.parametros = [...recorte.parametros, ...periodo.parametros];
  return {
    cartoes, linhas, grupos: ranking(nivel, 'valor', nivel === 'subgrupo' ? 15 : null, false),
    ocupacoes: ranking('ocupacao', 'quantidade', 15, true),
    estabelecimentos: consulta('SELECT cnes AS id, estabelecimento AS nome, SUM(valor) AS valor FROM recorte JOIN serie USING (competencia) WHERE ultimos_12_sia GROUP BY 1, 2 HAVING SUM(valor) <> 0 QUALIFY DENSE_RANK() OVER (ORDER BY SUM(valor) DESC) <= 10 ORDER BY valor DESC, nome'),
    instrumentos: ranking('instrumento', 'quantidade', null, true),
    complexidades: consulta('SELECT competencia, complexidade, SUM(valor) AS valor FROM recorte GROUP BY 1, 2 ORDER BY 1, 2'),
    procedimentos: ranking('procedimento', 'valor', 20, true)
  };
}
