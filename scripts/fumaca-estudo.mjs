// Teste de fumaça dos estudos APS e MAC: carrega os Parquets e executa as consultas de TODAS as páginas (sem filtro e com filtros) no DuckDB nativo.
//   node scripts/fumaca-estudo.mjs aps|mac [pasta do município] [--mostrar]
//   APS: pasta com os .parquet (padrão tratados/aps/421150). MAC: pasta MAC_<ibge>_<hash> (usa powerbi_typed/sources.json).
import { DuckDBInstance } from '@duckdb/node-api';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { ESTUDOS } from '../dashboard/estudos.js';

const barra = String.fromCharCode(92);
const [estudo, ...resto] = process.argv.slice(2).filter(a => !a.startsWith('--'));
const cfg = ESTUDOS[estudo];
if (!cfg) { console.error('Uso: node scripts/fumaca-estudo.mjs aps|mac [pasta]'); process.exit(2); }
const raiz = 'G:/Meu Drive/TABWIN/Dados-SUS/tratados';
let pasta = (resto[0] || (estudo === 'aps' ? raiz + '/aps/421150' : raiz + '/mac/' + readdirSync(raiz + '/mac').find(p => p.startsWith('MAC_421150_')))).replaceAll(barra, '/');
const con = await (await DuckDBInstance.create(':memory:')).connect();

// Nome do modelo → caminho do arquivo.
let arquivos = {};
if (estudo === 'aps') for (const t of [...Object.keys(cfg.tabelas), ...Object.keys(cfg.opcionais)]) arquivos[t] = `${pasta}/${t}.parquet`;
else {
  const fontes = JSON.parse(readFileSync(`${pasta}/powerbi_typed/sources.json`, 'utf8'));
  for (const [nome, expr] of Object.entries(fontes)) { const m = expr.match(/powerbi_typed.(\d+\.parquet)/); if (m) arquivos[nome] = `${pasta}/powerbi_typed/${m[1]}`; }
}
for (const [nome, apelido] of Object.entries(cfg.tabelas)) {
  if (!arquivos[nome] || !existsSync(arquivos[nome])) { console.log('ERRO tabela ausente:', nome); process.exit(1); }
  await criar(apelido, arquivos[nome]);
}
for (const [nome, { apelido, vazio }] of Object.entries(cfg.opcionais)) {
  if (arquivos[nome] && existsSync(arquivos[nome])) await criar(apelido, arquivos[nome]);
  else { await con.run(`CREATE VIEW ${apelido} AS ${vazio}`); console.log('aviso: tabela opcional ausente, usando vazia:', nome); }
}
async function criar(apelido, arquivo) {
  const faltantes = cfg.colunas[apelido];
  let extra = '';
  if (faltantes) {
    const existentes = (await con.runAndReadAll(`DESCRIBE SELECT * FROM read_parquet('${arquivo}')`)).getRowObjectsJson().map(c => c.column_name);
    extra = Object.entries(faltantes).filter(([c]) => !existentes.includes(c)).map(([c, t]) => `, NULL::${t} AS "${c}"`).join('');
  }
  await con.run(`CREATE VIEW ${apelido} AS SELECT *${extra} FROM read_parquet('${arquivo}')`);
}

let erros = 0;
const mostrar = process.argv.includes('--mostrar');
async function rodar(rotulo, consultas) {
  for (const [nome, { sql, parametros }] of Object.entries(consultas)) {
    try {
      const r = (await con.runAndReadAll(sql, parametros)).getRowObjectsJson();
      console.log(`ok   ${rotulo}.${nome}: ${r.length} linha(s)` + (mostrar ? ' ' + JSON.stringify(r.slice(0, 2)).slice(0, 260) : ''));
    } catch (e) { erros++; console.log(`ERRO ${rotulo}.${nome}: ${e.message.split('\n')[0]}`); }
  }
}
await rodar('opcoes', cfg.opcoes());
const opc = {};
for (const [k, { sql }] of Object.entries(cfg.opcoes())) opc[k] = (await con.runAndReadAll(sql)).getRowObjectsJson().map(x => x.id);
const com = { ...cfg.inicial };
for (const [k, v] of Object.entries(cfg.inicial)) if (Array.isArray(v)) com[k] = (opc[k] || []).slice(0, 1);
for (const [pagina, fn] of Object.entries(cfg.consultas)) { await rodar(pagina, fn(cfg.inicial)); await rodar(pagina + '+filtros', fn(com)); }
console.log(erros ? `\n${erros} consulta(s) com erro` : '\nTodas as consultas executaram.');
process.exit(erros ? 1 : 0);
