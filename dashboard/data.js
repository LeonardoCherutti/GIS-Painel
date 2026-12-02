import { AsyncDuckDB, VoidLogger } from '@duckdb/duckdb-wasm';

async function buscar(url, opcoes) {
  const resposta = await fetch(url, opcoes);
  if (!resposta.ok) throw new Error('Arquivo indisponível: ' + resposta.status);
  return resposta;
}
const literal = texto => "'" + texto.replaceAll("'", "''") + "'";
const linhas = tabela => tabela.toArray().map(linha => linha.toJSON());

export async function abrirDados(caminho, estudo, signal, progresso) {
  const url = new URL(caminho, document.baseURI);
  const manifesto = await (await buscar(url, { cache: 'no-cache', signal })).json();
  if (manifesto.esquema !== 1 || manifesto.estudo !== estudo) throw new Error('Manifesto incompatível');
  const base = new URL('./', import.meta.url);
  progresso("Baixando o motor analítico…");
  const wasm = await buscar(new URL('engine.gz', base), { signal });
  const binario = await new Response(wasm.body.pipeThrough(new DecompressionStream('gzip')), { headers: { 'Content-Type': 'application/wasm' } }).blob();
  signal.throwIfAborted();
  const modulo = URL.createObjectURL(binario);
  const worker = new Worker(new URL('worker.js', base));
  const db = new AsyncDuckDB(new VoidLogger(), worker);
  try {
    progresso("Inicializando o motor de consultas…");
    await db.instantiate(modulo);
    signal.throwIfAborted();
    progresso("Conectando ao motor local…");
    const con = await db.connect();
    await con.query('SET custom_extension_repository = ' + literal(base.href.replace(/\/$/, '')));
    progresso('Carregando o leitor Parquet…');
    await con.query('LOAD parquet');
    progresso('Conferindo os arquivos de produção…');
    for (const nome of ['producao', 'serie']) {
      const arquivo = manifesto.tabelas[nome];
      const alvo = new URL(manifesto.versao + '/' + arquivo.arquivo, url);
      const buffer = await (await buscar(alvo, { signal })).arrayBuffer();
      const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', buffer));
      if (Array.from(hash, n => n.toString(16).padStart(2, '0')).join('') !== arquivo.sha256)
        throw new Error('Arquivo de dados incompatível com a versão');
      await db.registerFileBuffer(nome + '.parquet', new Uint8Array(buffer));
      await con.query(`CREATE VIEW ${nome} AS SELECT * FROM read_parquet('${nome}.parquet')`);
    }
    const meses = linhas(await con.query('SELECT competencia, rotulo FROM serie ORDER BY competencia'));
    const unidades = linhas(await con.query('SELECT DISTINCT cnes, estabelecimento FROM producao ORDER BY estabelecimento, cnes'));
    return { con, manifesto, meses, unidades, fechar: () => db.terminate() };
  } catch (erro) {
    await db.terminate();
    throw erro;
  } finally {
    URL.revokeObjectURL(modulo);
  }
}

async function consultar(con, sql, parametros) {
  const stmt = await con.prepare(sql);
  try { return linhas(await stmt.query(...parametros)); }
  finally { await stmt.close(); }
}

function condicoes(filtros) {
  const termos = [], valores = [];
  for (const [campo, itens] of filtros) {
    if (!itens.length) continue;
    termos.push(campo + ' IN (' + itens.map(() => '?').join(',') + ')');
    valores.push(...itens);
  }
  return [termos.length ? ' WHERE ' + termos.join(' AND ') : '', valores];
}

export async function analisar(con, { meses, unidades, grupo, subgrupo }) {
  const periodo = ['competencia', meses];
  const filtros = [periodo, ['cnes', unidades], ['grupo', grupo ? [grupo] : []], ['subgrupo', subgrupo ? [subgrupo] : []]];
  const [onde, params] = condicoes(filtros);
  const [quando, mesesParams] = condicoes([periodo]);
  const nivel = grupo ? 'subgrupo' : 'grupo';
  const [totais] = await consultar(con, 'SELECT SUM(valor) AS valor, SUM(quantidade) AS qtd, COUNT(DISTINCT cnes)::INTEGER AS unidades FROM producao' + onde, params);
  const detalhes = await consultar(con, 'SELECT ' + nivel + ' AS nome, SUM(valor) AS valor, SUM(quantidade) AS qtd FROM producao' + onde + ' GROUP BY 1 ORDER BY valor DESC, nome', params);
  const ranking = await consultar(con, 'SELECT cnes, estabelecimento, SUM(valor) AS valor FROM producao' + onde + ' GROUP BY 1, 2 ORDER BY valor DESC, cnes', params);
  // O indicador municipal não tem relação com CNES ou grupo de procedimento no modelo DAX.
  const serie = await consultar(con, 'SELECT competencia, rotulo, procedimentos_municipais AS qtd FROM serie' + quando + ' ORDER BY competencia', mesesParams);
  return { totais, detalhes, ranking, serie };
}
