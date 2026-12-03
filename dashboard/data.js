import { TABELAS, porPagina, consultasOpcoes, consultasDetalhe, consultasInicio } from './modelo.js';
import { AsyncDuckDB, VoidLogger } from '@duckdb/duckdb-wasm';
import { DADOS_BASE } from './config.js';
import { ESTUDOS } from './estudos.js';

// Monitoramento: 50 Parquets canônicos, nomes das tabelas = nomes dos arquivos. APS e MAC: ver estudos.js.
const MONITORAMENTO = { pasta: 'monitoramento', tabelas: Object.fromEntries(TABELAS.map(t => [t, t])), opcionais: {}, colunas: {}, opcoes: consultasOpcoes };
const configuracao = estudo => estudo === 'mon' ? MONITORAMENTO : { pasta: estudo, ...ESTUDOS[estudo] };

const literal = texto => "'" + texto.replaceAll("'", "''") + "'";
const numero = valor => typeof valor === 'bigint' ? Number(valor) : valor;
const linhas = tabela => tabela.toArray().map(linha => Object.fromEntries(Object.entries(linha.toJSON()).map(([k, v]) => [k, numero(v)])));
const hex = buffer => Array.from(new Uint8Array(buffer), n => n.toString(16).padStart(2, '0')).join('');

async function buscar(url, opcoes) {
  const resposta = await fetch(url, opcoes);
  if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
  return resposta;
}

// Manifesto do município: lista os Parquets com tamanho e sha256 (gerado por scripts/enviar_r2.py).
async function lerManifesto(cfg, ibge6, signal) {
  const url = new URL(`${cfg.pasta}/${ibge6}/manifest.json`, DADOS_BASE);
  let manifesto;
  try { manifesto = await (await buscar(url, { cache: 'no-cache', signal })).json(); }
  catch (erro) { if (signal.aborted) throw erro; throw new Error(`Manifesto de dados indisponível (${erro.message}): ${url.href}`); }
  if (manifesto.ibge6 !== ibge6) throw new Error(`Manifesto de ${manifesto.ibge6} recebido para o município ${ibge6}.`);
  const nomes = new Set((manifesto.arquivos || []).map(a => a.tabela));
  const faltam = Object.keys(cfg.tabelas).filter(t => !nomes.has(t));
  if (faltam.length) throw new Error(`Manifesto sem ${faltam.length} tabela(s): ${faltam.join(', ')}`);
  return { manifesto, url };
}

// Baixa e confere cada arquivo. Arquivo ausente, tamanho ou hash diferentes são erro visível; tabela com 0 linhas é resultado válido.
async function baixarTabelas(cfg, manifesto, signal, progresso) {
  const base = new URL(manifesto.base, DADOS_BASE);
  const fila = manifesto.arquivos.filter(a => a.tabela in cfg.tabelas || a.tabela in cfg.opcionais);
  const total = fila.length;
  const baixados = new Map(), problemas = [];
  let feitos = 0;
  async function trabalhador() {
    while (fila.length) {
      const arquivo = fila.shift();
      try {
        const buffer = await (await buscar(new URL(arquivo.arquivo, base), { signal })).arrayBuffer();
        if (buffer.byteLength !== arquivo.bytes) throw new Error(`tamanho ${buffer.byteLength} ≠ ${arquivo.bytes}`);
        if (hex(await crypto.subtle.digest('SHA-256', buffer)) !== arquivo.sha256) throw new Error('hash divergente');
        baixados.set(arquivo.tabela, new Uint8Array(buffer));
      } catch (erro) {
        if (signal.aborted) throw erro;
        problemas.push(`${arquivo.tabela} (${erro.message})`);
      }
      progresso(`Carregando os dados do município… ${++feitos}/${total}`);
    }
  }
  await Promise.all(Array.from({ length: 6 }, trabalhador));
  if (problemas.length) throw new Error(`${problemas.length} arquivo(s) de dados com problema: ${problemas.join('; ')}`);
  return baixados;
}

async function executar(con, { sql, parametros }) {
  if (!parametros.length) return linhas(await con.query(sql));
  const stmt = await con.prepare(sql);
  try { return linhas(await stmt.query(...parametros)); }
  finally { await stmt.close(); }
}
async function executarTodas(con, consultas) {
  const resultado = {};
  for (const [nome, consulta] of Object.entries(consultas)) resultado[nome] = await executar(con, consulta);
  return resultado;
}

async function iniciar(estudo, ibge6, signal, progresso) {
  const cfg = configuracao(estudo);
  progresso('Lendo o manifesto de dados…');
  const { manifesto } = await lerManifesto(cfg, ibge6, signal);
  const base = new URL('./', import.meta.url);
  progresso('Carregando o motor analítico local…');
  const wasm = await buscar(new URL('engine.gz', base), { signal });
  const binario = await new Response(wasm.body.pipeThrough(new DecompressionStream('gzip')), { headers: { 'Content-Type': 'application/wasm' } }).blob();
  signal.throwIfAborted();
  const modulo = URL.createObjectURL(binario);
  const worker = new Worker(new URL('worker.js', base));
  const db = new AsyncDuckDB(new VoidLogger(), worker);
  try {
    await db.instantiate(modulo);
    const con = await db.connect();
    await con.query('SET custom_extension_repository = ' + literal(new URL('./', base).href));
    await con.query('LOAD parquet');
    const arquivos = await baixarTabelas(cfg, manifesto, signal, progresso);
    signal.throwIfAborted();
    const apelidos = { ...cfg.tabelas, ...Object.fromEntries(Object.entries(cfg.opcionais).map(([nome, o]) => [nome, o.apelido])) };
    for (const [tabela, bytes] of arquivos) {
      const apelido = apelidos[tabela], arquivo = apelido + '.parquet';
      await db.registerFileBuffer(arquivo, bytes);
      // Colunas que modelos mais antigos não trazem entram vazias, para as consultas não quebrarem.
      const faltantes = cfg.colunas[apelido];
      let extra = '';
      if (faltantes) {
        const existentes = (await executar(con, { sql: `DESCRIBE SELECT * FROM read_parquet('${arquivo}')`, parametros: [] })).map(c => c.column_name);
        extra = Object.entries(faltantes).filter(([coluna]) => !existentes.includes(coluna)).map(([coluna, tipo]) => `, NULL::${tipo} AS "${coluna}"`).join('');
      }
      await con.query(`CREATE VIEW ${apelido} AS SELECT *${extra} FROM read_parquet('${arquivo}')`);
    }
    // Tabela opcional ausente no município: fica vazia (0 linhas é resultado válido).
    for (const [nome, { apelido, vazio }] of Object.entries(cfg.opcionais)) if (!arquivos.has(nome)) await con.query(`CREATE VIEW ${apelido} AS ${vazio}`);
    progresso('Preparando os filtros…');
    const opcoes = {};
    for (const [chave, consulta] of Object.entries(cfg.opcoes())) {
      opcoes[chave] = (await executar(con, consulta)).map(x => [x.id, x.texto]);
    }
    return { con, manifesto, opcoes, fechar: () => db.terminate() };
  } catch (erro) {
    await db.terminate();
    throw erro;
  } finally {
    URL.revokeObjectURL(modulo);
  }
}

// Uma abertura por estudo e município, reaproveitada ao trocar de página; falha não fica em cache.
let aberto = null;
export function abrirDados(estudo, ibge6, signal, progresso) {
  const chave = estudo + '/' + ibge6;
  if (aberto?.chave !== chave) {
    aberto?.promessa.then(d => d.fechar(), () => {});
    const controle = new AbortController();
    const promessa = iniciar(estudo, ibge6, controle.signal, texto => aberto?.progresso(texto));
    aberto = { chave, promessa, progresso: () => {} };
    promessa.catch(() => { if (aberto?.promessa === promessa) aberto = null; });
  }
  aberto.progresso = progresso;
  return Promise.race([aberto.promessa, new Promise((_, rejeitar) => signal.addEventListener('abort', () => rejeitar(signal.reason), { once: true }))]);
}

export async function analisar(con, filtros, pagina) {
  if (pagina === 'inicio') return executarTodas(con, consultasInicio());
  return executarTodas(con, porPagina[pagina](filtros));
}
export async function analisarDetalhe(con, tipo, filtros) {
  return executarTodas(con, consultasDetalhe(tipo, filtros));
}

// APS e MAC: consultas da página, definidas em estudos.js.
export async function analisarEstudo(con, estudo, pagina, filtros) {
  return executarTodas(con, ESTUDOS[estudo].consultas[pagina](filtros));
}
