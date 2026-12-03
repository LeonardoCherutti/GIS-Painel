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
let manifesto;
if (temDados) {
  const raiz = out + '/dados/mon-421150';
  manifesto = JSON.parse(await readFile('dados/mon-421150/ativo.json', 'utf8'));
  await mkdir(raiz, { recursive: true });
  await cp('dados/mon-421150/ativo.json', raiz + '/ativo.json');
  await cp('dados/mon-421150/' + manifesto.versao, raiz + '/' + manifesto.versao, { recursive: true });
}
const html = await readFile('catalog-template.html', 'utf8');
if (!html.includes('/*__PAINEIS_NATIVOS__*/{}')) throw new Error('Marcador ausente no catálogo');
if (!html.includes('/*__BI_VERSION__*/')) throw new Error('Marcador de versão do painel ausente no catálogo');
const ativos = temDados ? { 'mon-421150': './dados/mon-421150/ativo.json' } : {};
if (!temDados) {
  await writeFile(out + '/index.html', html.replace('/*__PAINEIS_NATIVOS__*/{}', JSON.stringify(ativos)).replace('/*__BI_VERSION__*/','catalog'));
  console.log('Catálogo gerado. Prepare os Parquets para ativar o piloto nativo.');
  process.exit(0);
}
await build({
  entryPoints: {
    app: 'dashboard/app.jsx',
    // Secondary entry points make esbuild extract shared dependencies to chunks.
    // The catalog imports only app.js; the extra entries serve as split points.
    graficos: 'dashboard/graficos.jsx',
    data: 'dashboard/data.js'
  }, bundle: true, splitting: true, format: 'esm', target: 'es2022',
  outdir: out + '/bi', entryNames: '[name]', chunkNames: 'chunk-[hash]', assetNames: 'asset-[hash]',
  minify: true, define: { 'process.env.NODE_ENV': '"production"' }
});
const appHash = createHash('sha256').update(await readFile(out + '/bi/app.js')).digest('hex').slice(0, 16);
await cp(out + '/bi/app.js', out + '/bi/app-' + appHash + '.js');
await writeFile(out + '/index.html', html.replace('/*__PAINEIS_NATIVOS__*/{}', JSON.stringify(ativos)).replace('/*__BI_VERSION__*/', appHash));
await cp(engine + '/duckdb-browser-eh.worker.js', out + '/bi/worker.js');
await writeFile(out + '/bi/engine.gz', gzipSync(await readFile(engine + '/duckdb-eh.wasm'), { level: 9 }));
const extensionBytes = await readFile('bi/vendor/parquet.duckdb_extension.wasm');
if (createHash('sha256').update(extensionBytes).digest('hex') !== 'e24fb2953c6a80e32d17fa3921f90f1f05ccbfa40f382e77702c1e6af9b79479') throw new Error('Extensão Parquet inválida');
await mkdir(out + '/bi/v1.1.1/wasm_eh', { recursive: true });
await writeFile(out + '/bi/v1.1.1/wasm_eh/parquet.duckdb_extension.wasm', extensionBytes);
await writeFile(out + '/.nojekyll', '');
