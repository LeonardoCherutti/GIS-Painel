import { consultas, consultasHospital, consultasRegional, consultasFinanceiro, consultasAPS, consultasProcedimentosAPS, consultasPainel, consultasDetalhe } from './modelo.js';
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
  if (manifesto.esquema !== 2 || manifesto.estudo !== estudo) throw new Error('Manifesto incompatível');
  const base = new URL('./', import.meta.url);
  progresso("Baixando o motor analítico…");
  // Usa a distribuição oficial, fixada na mesma versão do pacote instalado.
  // Isso mantém o deploy estático leve sem depender do Power BI.
  const motorUrl = 'https://cdn.jsdelivr.net/npm/@duckdb/duckdb-wasm@1.29.0/dist/duckdb-eh.wasm';
  const wasm = await buscar(motorUrl, { signal });
  const binario = await wasm.blob();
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
    await con.query('SET custom_extension_repository = ' + literal('https://extensions.duckdb.org'));
    progresso('Carregando o leitor Parquet…');
    await con.query('LOAD parquet');
    progresso('Conferindo os arquivos de produção…');
    for (const nome of ['producao', 'serie', 'hospital', 'rejeitadas', 'fluxo', 'alertas_regional',
      'financas_mensal', 'financas_componentes', 'financas_teto', 'financas_evolucao',
      'aps_mensal', 'aps_profissionais', 'aps_equipes', 'aps_procedimentos']) {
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
    const opcoes = { meses: meses.map(m => [m.competencia, m.rotulo]) };
    opcoes.financas = linhas(await con.query("SELECT competencia, RIGHT(competencia, 2) || '/' || LEFT(competencia, 4) AS rotulo FROM financas_mensal ORDER BY competencia"))
      .map(m => [m.competencia, m.rotulo]);
    opcoes.aps = linhas(await con.query("SELECT competencia, RIGHT(competencia, 2) || '/' || LEFT(competencia, 4) AS rotulo FROM aps_mensal ORDER BY competencia"))
      .map(m => [m.competencia, m.rotulo]);
    opcoes.apsProcedimentos = linhas(await con.query("SELECT DISTINCT competencia, RIGHT(competencia,2) || '/' || LEFT(competencia,4) AS rotulo FROM aps_procedimentos ORDER BY competencia"))
      .map(m => [m.competencia,m.rotulo]);
    opcoes.unidades = linhas(await con.query('SELECT DISTINCT cnes, estabelecimento FROM producao ORDER BY estabelecimento, cnes')).map(u => [u.cnes, u.estabelecimento]);
    for (const campo of ['financiamento', 'instrumento']) {
      opcoes[campo] = linhas(await con.query('SELECT DISTINCT ' + campo + ' AS valor FROM producao ORDER BY 1')).map(x => [x.valor, x.valor]);
    }
    opcoes.hospital = {};
    for (const [chave, coluna, rotulo] of [
      ['unidades','cnes','estabelecimento'], ['financiamento','financiamento_codigo','financiamento'],
      ['especialidade','especialidade_codigo','especialidade'], ['carater','carater_codigo','carater']
    ]) {
      opcoes.hospital[chave] = linhas(await con.query(`SELECT DISTINCT ${coluna} AS id, ${rotulo} AS nome FROM hospital ORDER BY nome`))
        .map(x => [x.id, x.nome]);
    }
    return { con, manifesto, opcoes, fechar: () => db.terminate() };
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
  const consultasPagina = pagina === 'detalhe' || pagina === 'reprocessamentos' ? consultasDetalhe() : pagina === 'painel' ? consultasPainel() : pagina === 'aps_procedimentos' ? consultasProcedimentosAPS(filtros) : pagina === 'aps' ? consultasAPS(filtros) :
    pagina === 'financeiro' ? consultasFinanceiro(filtros) :
    pagina === 'regional' ? consultasRegional(filtros) :
    pagina === 'hospitalar' ? consultasHospital(filtros) : consultas(filtros);
  for (const [nome, { sql, parametros }] of Object.entries(consultasPagina)) {
    resultado[nome] = await consultar(con, sql, parametros);
  }
  return resultado;
}
