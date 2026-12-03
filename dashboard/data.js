import { consultas, consultasHospital, consultasRegional, consultasFinanceiro, consultasAPS, consultasProcedimentosAPS, consultasPainel, consultasMetas, consultasCNES, consultasDetalhe } from './modelo.js';
import { AsyncDuckDB, VoidLogger } from '@duckdb/duckdb-wasm';

async function buscar(url, opcoes) {
  const resposta = await fetch(url, opcoes);
  if (!resposta.ok) throw new Error('Arquivo indisponível: ' + resposta.status);
  return resposta;
}
const ausente = (con, nome) => con.query(`SELECT count(*) AS n FROM information_schema.tables WHERE table_name = '${nome}'`)
  .then(t => Number(t.toArray()[0]?.toJSON().n || 0) > 0);
async function consultaOpcional(con, sql) {
  const nomes = [...sql.matchAll(/(?:FROM|JOIN)\s+([a-z][a-z0-9_]*)/gi)].map(m => m[1]);
  const ctes = new Set([...sql.matchAll(/(?:WITH|,)\s*([a-z][a-z0-9_]*)\s+AS\s*\(/gi)].map(m => m[1].toLowerCase()));
  for (const nome of nomes) if (!ctes.has(nome.toLowerCase()) && !await ausente(con, nome)) return [];
  try { return linhas(await con.query(sql)); } catch (erro) {
    if (/does not exist|not found/i.test(erro.message || '')) return [];
    throw erro;
  }
}
const literal = texto => "'" + texto.replaceAll("'", "''") + "'";
const linhas = tabela => tabela.toArray().map(linha => linha.toJSON());

export async function abrirDados(caminho, estudo, signal, progresso) {
  const url = new URL(caminho, document.baseURI);
  const manifesto = await (await buscar(url, { cache: 'no-cache', signal })).json();
  if (manifesto.esquema !== 2 || manifesto.estudo !== estudo) throw new Error('Manifesto incompatível');
  const base = new URL('./', import.meta.url);
  progresso("Carregando o motor analítico local…");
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
    await con.query('SET custom_extension_repository = ' + literal(new URL('./', base).href));
    progresso('Carregando o leitor Parquet…');
    await con.query('LOAD parquet');
    progresso('Conferindo os arquivos de produção…');
    const arquivosDados = { ...manifesto.tabelas, ...(manifesto.fontes || {}) };
    const tabelasDisponiveis = new Set();
    const tabelasAusentes = [];
    for (const [nome, arquivo] of Object.entries(arquivosDados)) {
      if (!/^[a-z][a-z0-9_]*$/.test(nome)) throw new Error('Nome de tabela inválido no manifesto');
      try {
        const alvo = new URL(manifesto.versao + '/' + arquivo.arquivo, url);
        const buffer = await (await buscar(alvo, { signal })).arrayBuffer();
        const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', buffer));
        if (Array.from(hash, n => n.toString(16).padStart(2, '0')).join('') !== arquivo.sha256) throw new Error('hash inválido');
        await db.registerFileBuffer(nome + '.parquet', new Uint8Array(buffer));
        await con.query(`CREATE VIEW ${nome} AS SELECT * FROM read_parquet('${nome}.parquet')`);
        tabelasDisponiveis.add(nome);
      } catch (erro) {
        if (signal.aborted) throw erro;
        tabelasAusentes.push(nome);
      }
    }
    const opcional = sql => consultaOpcional(con, sql);
    const meses = await opcional('SELECT competencia, rotulo FROM serie ORDER BY competencia');
    const opcoes = { meses: meses.map(m => [m.competencia, m.rotulo]) };
    opcoes.financas = (await opcional("SELECT competencia, RIGHT(competencia, 2) || '/' || LEFT(competencia, 4) AS rotulo FROM financas_mensal ORDER BY competencia"))
      .map(m => [m.competencia, m.rotulo]);
    opcoes.aps = (await opcional("SELECT competencia, RIGHT(competencia, 2) || '/' || LEFT(competencia, 4) AS rotulo FROM aps_mensal ORDER BY competencia"))
      .map(m => [m.competencia, m.rotulo]);
    opcoes.apsProcedimentos = (await opcional("SELECT DISTINCT competencia, RIGHT(competencia,2) || '/' || LEFT(competencia,4) AS rotulo FROM aps_procedimentos ORDER BY competencia"))
      .map(m => [m.competencia,m.rotulo]);
    opcoes.unidades = (await opcional('SELECT DISTINCT cnes, estabelecimento FROM producao ORDER BY estabelecimento, cnes')).map(u => [u.cnes, u.estabelecimento]);
    for (const campo of ['financiamento', 'instrumento']) {
      opcoes[campo] = (await opcional('SELECT DISTINCT ' + campo + ' AS valor FROM producao ORDER BY 1')).map(x => [x.valor, x.valor]);
    }
    opcoes.hospital = {};
    for (const [chave, coluna, rotulo] of [
      ['unidades','cnes','estabelecimento'], ['financiamento','financiamento_codigo','financiamento'],
      ['especialidade','especialidade_codigo','especialidade'], ['carater','carater_codigo','carater']
    ]) {
      opcoes.hospital[chave] = (await opcional(`SELECT DISTINCT ${coluna} AS id, ${rotulo} AS nome FROM hospital ORDER BY nome`))
        .map(x => [x.id, x.nome]);
    }
    return { con, manifesto, opcoes, tabelasDisponiveis, tabelasAusentes, fechar: () => db.terminate() };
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

export async function analisar(con, filtros, pagina = 'ambulatorial') {
  const resultado = {};
  const consultasPagina = pagina === 'cnes' ? consultasCNES() : pagina === 'detalhe' || pagina === 'reprocessamentos' ? consultasDetalhe() : pagina === 'painel' ? consultasPainel() : pagina === 'metas' ? consultasMetas(filtros) : pagina === 'aps_procedimentos' ? consultasProcedimentosAPS(filtros) : pagina === 'aps' ? consultasAPS(filtros) :
    pagina === 'financeiro' ? consultasFinanceiro(filtros) :
    pagina === 'regional' ? consultasRegional(filtros) :
    pagina === 'hospitalar' ? consultasHospital(filtros) : consultas(filtros);
  for (const [nome, { sql, parametros }] of Object.entries(consultasPagina)) {
    const ausentes = [...sql.matchAll(/(?:FROM|JOIN)\s+([a-z][a-z0-9_]*)/gi)].map(m => m[1]);
    const ctes = new Set([...sql.matchAll(/(?:WITH|,)\s*([a-z][a-z0-9_]*)\s+AS\s*\(/gi)].map(m => m[1].toLowerCase()));
    const indisponiveis = [];
    for (const tabela of ausentes) if (!ctes.has(tabela.toLowerCase()) && !await ausente(con, tabela)) indisponiveis.push(tabela);
    resultado[nome] = indisponiveis.length ? [] : await consultar(con, sql, parametros);
  }
  return resultado;
}
