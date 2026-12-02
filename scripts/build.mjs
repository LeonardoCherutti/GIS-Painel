import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, cp, rm, stat } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';

const out = 'dist';
const engine = 'node_modules/@duckdb/duckdb-wasm/dist';
await rm(out, { recursive: true, force: true });
await mkdir(out + '/bi', { recursive: true });
await cp('assets', out + '/assets', { recursive: true });
await cp('assets/favicon.ico', out + '/favicon.ico');
const temDados = await stat('dados/mon-421150/ativo.json').then(s => s.isFile(), e => {
  if (e.code === 'ENOENT') return false;
  throw e;
});
if (temDados) await cp('dados/mon-421150', out + '/dados/mon-421150', { recursive: true });
const html = await readFile('index.html', 'utf8');
if (!html.includes('/*__PAINEIS_NATIVOS__*/{}')) throw new Error('Marcador ausente no catálogo');
const ativos = temDados ? { 'mon-421150': './dados/mon-421150/ativo.json' } : {};
await writeFile(out + '/index.html', html.replace('/*__PAINEIS_NATIVOS__*/{}', JSON.stringify(ativos)));
if (!temDados) {
  console.log('Catálogo gerado. Prepare os Parquets para ativar o piloto nativo.');
  process.exit(0);
}
await build({
  entryPoints: ['dashboard/app.jsx'], bundle: true, format: 'esm', target: 'es2022',
  outfile: out + '/bi/app.js', minify: true, define: { 'process.env.NODE_ENV': '"production"' }
});
await cp(engine + '/duckdb-browser-eh.worker.js', out + '/bi/worker.js');
await writeFile(out + '/bi/engine.gz', gzipSync(await readFile(engine + '/duckdb-eh.wasm'), { level: 9 }));
// Empacotar a extensão assinada da mesma versão do motor permite a carga em mesma origem.
const path = '/v1.1.1/wasm_eh/parquet.duckdb_extension.wasm';
const response = await fetch('https://extensions.duckdb.org' + path);
if (!response.ok) throw new Error('Extensão Parquet indisponível: ' + response.status);
const bytes = Buffer.from(await response.arrayBuffer());
if (createHash('sha256').update(bytes).digest('hex') !== 'e24fb2953c6a80e32d17fa3921f90f1f05ccbfa40f382e77702c1e6af9b79479')
  throw new Error('Hash da extensão Parquet divergente');
await mkdir(out + '/bi/v1.1.1/wasm_eh', { recursive: true });
await writeFile(out + '/bi' + path, bytes);
