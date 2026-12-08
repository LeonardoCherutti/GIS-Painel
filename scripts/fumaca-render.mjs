// Fumaça de renderização: roda as consultas de cada página no DuckDB nativo e renderiza o componente em HTML (servidor), para pegar erros de JavaScript.
//   node scripts/fumaca-render.mjs aps|mac [pasta] [--mostrar]   (--mostrar imprime o texto de cada página)
import { build } from 'esbuild';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [estudo] = process.argv.slice(2).filter(a => !a.startsWith('--'));
const dir = mkdtempSync(join(tmpdir(), 'render-'));
const saida = join(dir, 'paginas.mjs').replaceAll(String.fromCharCode(92), '/');
await build({
  stdin: { contents: `export { renderToString } from 'react-dom/server'; export { createElement } from 'react'; export { PAGINAS_APS } from './dashboard/estudo-aps.jsx'; export { PAGINAS_MAC, InicioMAC } from './dashboard/estudo-mac.jsx'; export { ESTUDOS } from './dashboard/estudos.js';`, resolveDir: process.cwd(), loader: 'js' },
  bundle: true, format: 'esm', platform: 'node', outfile: saida, jsx: 'automatic', logLevel: 'error',
  banner: { js: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);" }
});
const { renderToString, createElement, PAGINAS_APS, PAGINAS_MAC, ESTUDOS } = await import(pathToFileURL(saida).href);
const { DuckDBInstance } = await import('@duckdb/node-api');
const { existsSync, readFileSync, readdirSync } = await import('node:fs');
const barra = String.fromCharCode(92);
const cfg = ESTUDOS[estudo];
const raiz = 'G:/Meu Drive/TABWIN/Dados-SUS/tratados';
const pasta = (process.argv.slice(2).filter(a => !a.startsWith('--'))[1] || (estudo === 'aps' ? raiz + '/aps/421150' : raiz + '/mac/' + readdirSync(raiz + '/mac').find(p => p.startsWith('MAC_421150_')))).replaceAll(barra, '/');
const con = await (await DuckDBInstance.create(':memory:')).connect();
let arquivos = {};
if (estudo === 'aps') for (const t of [...Object.keys(cfg.tabelas), ...Object.keys(cfg.opcionais)]) arquivos[t] = `${pasta}/${t}.parquet`;
else for (const [nome, expr] of Object.entries(JSON.parse(readFileSync(`${pasta}/powerbi_typed/sources.json`, 'utf8')))) { const m = expr.match(/powerbi_typed.(\d+\.parquet)/); if (m) arquivos[nome] = `${pasta}/powerbi_typed/${m[1]}`; }
async function criar(apelido, arquivo) {
  const faltantes = cfg.colunas[apelido]; let extra = '';
  if (faltantes) { const ex = (await con.runAndReadAll(`DESCRIBE SELECT * FROM read_parquet('${arquivo}')`)).getRowObjectsJson().map(c => c.column_name); extra = Object.entries(faltantes).filter(([c]) => !ex.includes(c)).map(([c, t]) => `, NULL::${t} AS "${c}"`).join(''); }
  await con.run(`CREATE VIEW ${apelido} AS SELECT *${extra} FROM read_parquet('${arquivo}')`);
}
for (const [nome, apelido] of Object.entries(cfg.tabelas)) await criar(apelido, arquivos[nome]);
for (const [nome, { apelido, vazio }] of Object.entries(cfg.opcionais)) { if (arquivos[nome] && existsSync(arquivos[nome])) await criar(apelido, arquivos[nome]); else await con.run(`CREATE VIEW ${apelido} AS ${vazio}`); }
const valor = v => typeof v === 'bigint' ? Number(v) : v && typeof v === 'object' && 'scale' in v ? Number(v.value) / 10 ** v.scale : v instanceof Date ? v.toISOString() : v && typeof v === 'object' && 'micros' in v ? new Date(Number(v.micros) / 1000).toISOString() : v && typeof v === 'object' && 'days' in v ? new Date(v.days * 864e5).toISOString() : v;
async function consultas(mapa) {
  const r = {};
  for (const [k, { sql, parametros }] of Object.entries(mapa)) r[k] = (await con.runAndReadAll(sql, parametros)).getRowObjects().map(l => Object.fromEntries(Object.entries(l).map(([c, v]) => [c, valor(v)])));
  return r;
}
const opc = await consultas(cfg.opcoes());
const opcoes = Object.fromEntries(Object.entries(opc).map(([k, v]) => [k, v.map(x => [x.id, x.nome ?? x.id, ...Object.values(x).slice(2)])]));
const paginas = estudo === 'aps' ? PAGINAS_APS : PAGINAS_MAC;
const estudoObj = { id: estudo + '-421150', titulo: 'Teste', uf: 'SC', ibge: '421150' };
let erros = 0;
for (const [rota, [titulo, Pagina, consulta, , , , dadosDe]] of Object.entries(paginas)) {
  if (!consulta || dadosDe) continue; // página com dados de outro estudo é testada no estudo de origem
  for (const variante of ['sem filtros', 'ultimo periodo']) {
    try {
      const filtros = { ...cfg.inicial };
      if (variante !== 'sem filtros') for (const k of ['ano', 'anoFat', 'anoSaida', 'anoCmpt', 'anoA', 'anoB', 'mesFat', 'mesSaida']) if (Array.isArray(filtros[k]) && opcoes[k === 'anoA' || k === 'anoB' ? 'ano' : k]?.length) filtros[k] = [opcoes[k === 'anoA' || k === 'anoB' ? 'ano' : k].at(-1)[0]];
      const dados = await consultas(cfg.consultas[consulta](filtros));
      const html = renderToString(createElement(Pagina, { dados, filtros, setFiltros() {}, mudar() {}, opcoes, estudo: estudoObj, paginas: [] }));
      console.log(`ok   ${rota} (${variante}): ${html.length} bytes`);
      if (process.argv.includes('--mostrar') && variante.startsWith('sem')) console.log('     ' + html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 1500));
    } catch (e) { erros++; console.log(`ERRO ${rota} (${variante}): ${e.message.split('\n')[0]}\n     ${(e.stack || '').split('\n').slice(1, 3).join(' | ')}`); }
  }
}
console.log(erros ? `\n${erros} página(s) com erro` : '\nTodas as páginas renderizaram.');
process.exit(erros ? 1 : 0);
