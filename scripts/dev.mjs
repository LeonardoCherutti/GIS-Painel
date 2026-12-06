// Desenvolvimento: recompila o painel a cada alteração e roda o MESMO Worker de produção (login, sessão e /dados/*) em http://localhost:8787,
// lendo o R2 real e usando um banco D1 local de teste (ver wrangler.dev.jsonc). O navegador recarrega sozinho.
//   npm run dev
// Primeira vez: `wrangler login`, criar o banco local e um usuário de teste:
//   node node_modules/wrangler/bin/wrangler.js d1 migrations apply gis-painel-db --local -c wrangler.dev.jsonc
//   node scripts/usuarios.mjs criar voce@gisconsultoria.com.br "Seu Nome" --local
import { context } from 'esbuild';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile, cp } from 'node:fs/promises';
import { watch } from 'node:fs';
import { gzipSync } from 'node:zlib';

const PORTA_RECARGA = Number(process.env.PORTA_RECARGA || 8765), PORTA_WORKER = Number(process.env.PORTA || 8787);
const out = 'dist-dev', engine = 'node_modules/@duckdb/duckdb-wasm/dist';

await mkdir(out + '/bi/v1.1.1/wasm_eh', { recursive: true });
await cp('assets', out + '/assets', { recursive: true });
await cp('assets/favicon.ico', out + '/favicon.ico');
await cp('login.html', out + '/login.html');
await cp(engine + '/duckdb-browser-eh.worker.js', out + '/bi/worker.js');
await writeFile(out + '/bi/engine.gz', gzipSync(await readFile(engine + '/duckdb-eh.wasm'), { level: 1 }));
await cp('bi/vendor/parquet.duckdb_extension.wasm', out + '/bi/v1.1.1/wasm_eh/parquet.duckdb_extension.wasm');

// Catálogo: mesmas regras do build (painel nativo para os estudos mon/aps/mac), mais o script de recarga automática.
const recarga = `<script>new EventSource('http://localhost:${PORTA_RECARGA}/__recarregar').onmessage=()=>location.reload()</script>`;
async function gerarCatalogo() {
  const html = await readFile('catalog-template.html', 'utf8');
  const catalogo = JSON.parse(html.match(/const DADOS = (\{.*\});/)[1]), ativos = {};
  for (const t of catalogo.tipos.filter(t => ['mon', 'aps', 'mac'].includes(t.id)))
    for (const e of t.estudos) if (new RegExp('^' + t.id + '-[0-9]{6}$').test(e.id)) ativos[e.id] = e.ibge;
  await writeFile(out + '/index.html', html.replace('/*__PAINEIS_NATIVOS__*/{}', JSON.stringify(ativos)).replace('./bi/app-/*__BI_VERSION__*/.js', './bi/app.js').replace('</body>', recarga + '</body>'));
}
await gerarCatalogo();

const clientes = new Set();
const avisar = () => clientes.forEach(r => r.write('data: recarregar\n\n'));
const ctx = await context({
  entryPoints: { app: 'dashboard/app.jsx', graficos: 'dashboard/graficos.jsx', data: 'dashboard/data.js' },
  bundle: true, splitting: true, format: 'esm', target: 'es2022', outdir: out + '/bi', entryNames: '[name]', chunkNames: 'chunk-[hash]', assetNames: 'asset-[hash]',
  sourcemap: true, logLevel: 'info',
  define: { 'process.env.NODE_ENV': '"development"', 'process.env.DADOS_URL': JSON.stringify('/dados/') },
  plugins: [{ name: 'recarregar', setup(b) { b.onEnd(r => { if (!r.errors.length) avisar(); }); } }]
});
await ctx.watch();
let adiar; watch('catalog-template.html', () => { clearTimeout(adiar); adiar = setTimeout(async () => { await gerarCatalogo(); avisar(); }, 150); });

// Aviso de recarga (SSE) para o navegador; o Worker serve o resto.
createServer((req, res) => {
  if (req.url !== '/__recarregar') { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*', Connection: 'keep-alive' });
  res.write(String.fromCharCode(10)); clientes.add(res); req.on('close', () => clientes.delete(res));
}).listen(PORTA_RECARGA);

// login.html também recarrega.
watch('login.html', () => { clearTimeout(adiar); adiar = setTimeout(async () => { await cp('login.html', out + '/login.html'); avisar(); }, 150); });

const worker = spawn(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'dev', '-c', 'wrangler.dev.jsonc', '--port', String(PORTA_WORKER)], { stdio: 'inherit' });
const encerrar = () => { worker.kill(); ctx.dispose().finally(() => process.exit()); };
process.on('SIGINT', encerrar); process.on('SIGTERM', encerrar);
worker.on('exit', code => { console.log(`Worker encerrado (${code}).`); process.exit(code ?? 0); });
