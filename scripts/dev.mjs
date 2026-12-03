// Servidor de desenvolvimento: recompila o painel a cada alteração e recarrega o navegador sozinho.
//   npm run dev        → abre em http://localhost:8765
// Os dados vêm do R2 por um proxy local (o R2 não aceita chamadas diretas de localhost por CORS).
import { context } from 'esbuild';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile, cp, rm } from 'node:fs/promises';
import { watch, createReadStream, existsSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { extname, join, posix } from 'node:path';

const PORTA = Number(process.env.PORTA || 8765), PORTA_DADOS = PORTA + 1;
const R2 = process.env.DADOS_ORIGEM || 'https://pub-492b17c0d9134182aa806f80cbe5c932.r2.dev';
const out = 'dist-dev', engine = 'node_modules/@duckdb/duckdb-wasm/dist';

await rm(out, { recursive: true, force: true });
await mkdir(out + '/bi/v1.1.1/wasm_eh', { recursive: true });
await cp('assets', out + '/assets', { recursive: true });
await cp('assets/favicon.ico', out + '/favicon.ico');
await cp(engine + '/duckdb-browser-eh.worker.js', out + '/bi/worker.js');
await writeFile(out + '/bi/engine.gz', gzipSync(await readFile(engine + '/duckdb-eh.wasm'), { level: 1 }));
await cp('bi/vendor/parquet.duckdb_extension.wasm', out + '/bi/v1.1.1/wasm_eh/parquet.duckdb_extension.wasm');

// Catálogo: mesmas regras do build (painel nativo para os estudos mon/aps/mac), mais o script de recarga automática.
const recarga = `<script>new EventSource('/__recarregar').onmessage=()=>location.reload()</script>`;
async function gerarCatalogo() {
  const html = await readFile('catalog-template.html', 'utf8');
  const catalogo = JSON.parse(html.match(/const DADOS = (\{.*\});/)[1]), ativos = {};
  for (const t of catalogo.tipos.filter(t => ['mon', 'aps', 'mac'].includes(t.id)))
    for (const e of t.estudos) if (new RegExp('^' + t.id + '-[0-9]{6}$').test(e.id)) ativos[e.id] = e.ibge;
  await writeFile(out + '/index.html', html.replace('/*__PAINEIS_NATIVOS__*/{}', JSON.stringify(ativos)).replace('/*__BI_VERSION__*/', 'dev').replace('</body>', recarga + '</body>'));
}
await gerarCatalogo();

const clientes = new Set();
const avisar = () => clientes.forEach(r => r.write('data: recarregar\n\n'));
const ctx = await context({
  entryPoints: { app: 'dashboard/app.jsx', graficos: 'dashboard/graficos.jsx', data: 'dashboard/data.js' },
  bundle: true, splitting: true, format: 'esm', target: 'es2022', outdir: out + '/bi', entryNames: '[name]', chunkNames: 'chunk-[hash]', assetNames: 'asset-[hash]',
  sourcemap: true, logLevel: 'info',
  define: { 'process.env.NODE_ENV': '"development"', 'process.env.DADOS_URL': JSON.stringify(`http://localhost:${PORTA_DADOS}/`) },
  plugins: [{ name: 'recarregar', setup(b) { b.onEnd(r => { if (!r.errors.length) avisar(); }); } }]
});
await ctx.watch();
let adiar; watch('catalog-template.html', () => { clearTimeout(adiar); adiar = setTimeout(async () => { await gerarCatalogo(); avisar(); }, 150); });

const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.wasm': 'application/wasm', '.map': 'application/json', '.ico': 'image/x-icon', '.webp': 'image/webp', '.gz': 'application/gzip' };
createServer((req, res) => {
  const caminho = decodeURIComponent(req.url.split('?')[0]);
  if (caminho === '/__recarregar') { res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' }); res.write('\n'); clientes.add(res); return req.on('close', () => clientes.delete(res)); }
  // O catálogo importa ./bi/app-dev.js; o esbuild gera app.js.
  let rel = posix.normalize(caminho === '/' ? '/index.html' : caminho.replace('/bi/app-dev.js', '/bi/app.js'));
  while (rel.startsWith('/')) rel = rel.slice(1);
  const arquivo = join(out, rel);
  if (rel.startsWith('..') || !existsSync(arquivo) || !statSync(arquivo).isFile()) { res.writeHead(404); return res.end('não encontrado'); }
  res.writeHead(200, { 'Content-Type': tipos[extname(arquivo)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  createReadStream(arquivo).pipe(res);
}).listen(PORTA, () => console.log(`\nPainel em http://localhost:${PORTA}  (alterou um arquivo, o navegador recarrega)\nDados: ${R2} via http://localhost:${PORTA_DADOS}\n`));

// Proxy dos dados: repassa ao R2 acrescentando CORS.
createServer(async (req, res) => {
  try {
    const r = await fetch(R2 + req.url);
    res.writeHead(r.status, { 'Access-Control-Allow-Origin': '*', 'Content-Type': r.headers.get('content-type') || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(Buffer.from(await r.arrayBuffer()));
  } catch (e) { res.writeHead(502, { 'Access-Control-Allow-Origin': '*' }); res.end(String(e)); }
}).listen(PORTA_DADOS);
