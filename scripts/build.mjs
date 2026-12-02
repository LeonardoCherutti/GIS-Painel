import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, cp, rm, stat } from 'node:fs/promises';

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
  entryPoints: ['dashboard/app.jsx'], bundle: true, format: 'esm', target: 'es2022',
  outfile: out + '/bi/app.js', minify: true, define: { 'process.env.NODE_ENV': '"production"' }
});
const appHash = createHash('sha256').update(await readFile(out + '/bi/app.js')).digest('hex').slice(0, 16);
await cp(out + '/bi/app.js', out + '/bi/app-' + appHash + '.js');
await writeFile(out + '/index.html', html.replace('/*__PAINEIS_NATIVOS__*/{}', JSON.stringify(ativos)).replace('/*__BI_VERSION__*/', appHash));
await cp(engine + '/duckdb-browser-eh.worker.js', out + '/bi/worker.js');
await writeFile(out + '/.nojekyll', '');
