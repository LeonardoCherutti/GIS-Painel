// Landing page institucional (site/). Usa os mesmos tokens de cor/tema do painel (lidos de catalog-template.html), então segue o design system.
//   npm run landing        → http://localhost:8800 (recarrega sozinho ao editar site/ ou os tokens do painel)
//   npm run landing:build  → gera dist-site/ (pronto para publicar como site estático)
import { readFile, writeFile, mkdir, cp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { watch, createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, posix } from 'node:path';

const out = 'dist-site', PORTA = Number(process.env.PORTA_SITE || 8800), dev = !process.argv.includes('--build');

async function gerar() {
  const catalogo = await readFile('catalog-template.html', 'utf8');
  const a = catalogo.indexOf(':root{'), b = catalogo.indexOf('*{box-sizing');
  if (a < 0 || b < a) throw new Error('Tokens do design system não encontrados em catalog-template.html');
  const modelo = await readFile('site/index.template.html', 'utf8');
  if (!modelo.includes('/*__TOKENS__*/')) throw new Error('Marcador /*__TOKENS__*/ ausente em site/index.template.html');
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  await cp('site/assets', out + '/assets', { recursive: true });
  await cp('site/favicon.ico', out + '/favicon.ico');
  for (const f of ['_redirects', 'robots.txt']) await cp('site/' + f, out + '/' + f);
  const tokens = catalogo.slice(a, b).trim();
  await writeFile(out + '/index.html', modelo.replace('/*__TOKENS__*/', () => tokens));
}

await gerar();
if (!dev) { console.log('Landing gerada em dist-site/'); process.exit(0); }

const clientes = new Set();
const avisar = () => clientes.forEach(r => r.write('data: recarregar\n\n'));
let adiar;
const regerar = () => { clearTimeout(adiar); adiar = setTimeout(async () => { try { await gerar(); avisar(); } catch (e) { console.error(e.message); } }, 150); };
watch('site', { recursive: true }, (_, nome) => { if (nome !== 'index.html') regerar(); });
watch('catalog-template.html', regerar);

const tipos = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.json': 'application/json' };
const recarga = `<script>new EventSource('/__recarregar').onmessage=()=>location.reload()</script>`;
createServer(async (req, res) => {
  const caminho = decodeURIComponent(req.url.split('?')[0]);
  if (caminho === '/__recarregar') { res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' }); res.write(String.fromCharCode(10)); clientes.add(res); return req.on('close', () => clientes.delete(res)); }
  let rel = posix.normalize(caminho === '/' ? '/index.html' : caminho);
  while (rel.startsWith('/')) rel = rel.slice(1);
  const arquivo = join(out, rel);
  if (rel.startsWith('..') || !existsSync(arquivo) || !statSync(arquivo).isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('não encontrado'); }
  const tipo = tipos[extname(arquivo)] || 'application/octet-stream';
  if (rel === 'index.html') { res.writeHead(200, { 'Content-Type': tipo, 'Cache-Control': 'no-store' }); return res.end((await readFile(arquivo, 'utf8')).replace('</body>', recarga + '</body>')); }
  res.writeHead(200, { 'Content-Type': tipo, 'Cache-Control': 'no-store' });
  createReadStream(arquivo).pipe(res);
}).listen(PORTA, () => console.log(`\nLanding em http://localhost:${PORTA}  (alterou site/ ou os tokens do painel, o navegador recarrega)\n`));
