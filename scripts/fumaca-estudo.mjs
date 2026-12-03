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

// Filtros cruzados (clique nos gráficos): cada chave recebe um valor tirado do próprio gráfico que a gera; todas as páginas rodam com ela.
const AMOSTRA = {
  mac: { periodoSel: ['ambulatorial', 'faturamento', x => x.mes], estabSel: ['internacoes', 'estabelecimentos', x => x.nome], procSel: ['internacoes', 'hierarquia', x => x.n3],
    siaProcSel: ['ambulatorial', 'procedimentoHierarquia', x => x.n3], cboSel: ['ambulatorial', 'cboQtd', x => x.nome],
    sexoSel: ['ambulatorial', 'sexo', x => x.nome], bpaC: ['ambulatorial', 'sexo', () => 'ignorar'], ufSel: ['ambulatorial', 'origem', x => x.uf], tipoSel: ['ambulatorial', 'estabelecimentoHierarquia', x => x.n1],
    siaGrupoSel: ['ambulatorial', 'procedimentoHierarquia', x => x.n1], siaSubSel: ['ambulatorial', 'procedimentoHierarquia', x => x.n2],
    procGrupoSel: ['internacoes', 'hierarquia', x => x.n1], procSubSel: ['internacoes', 'hierarquia', x => x.n2],
    spGrupoSel: ['hospitalar', 'secundarios', x => x.n1], spSubSel: ['hospitalar', 'secundarios', x => x.n2], municipioSel: ['ambulatorial', 'origem', x => x.uf + '|' + x.municipio], spProcSel: ['hospitalar', 'secundarios', x => x.n3] },
  aps: { competenciaSel: ['producao', 'individuais', x => x.id], coberturaSel: ['visao', 'cobertura', x => x.nome], situacaoSel: ['visao', 'situacao', x => x.nome],
    fragSel: ['visao', 'fragilidades', x => x.nome], estabSel: ['rede', 'estabelecimentos', x => x.nome], cboSel: ['rede', 'ocupacoesSus', x => x.nome],
    grupoSel: ['ambulatorial', 'grupos', x => x.nome], procSel: ['ambulatorial', 'procedimentos', x => x.nome], finSel: ['ambulatorial', 'financiamento', x => x.nome],
    subSel: ['ambulatorial', 'hierarquia', x => x.subgrupo], procGrupoSel: ['procedimentos', 'hierarquia', x => x.grupo], procSubSel: ['procedimentos', 'hierarquia', x => x.subgrupo] }
}[estudo] || {};
for (const [chave, [pagina, consulta_, valor]] of Object.entries(AMOSTRA)) {
  const { sql, parametros } = cfg.consultas[pagina](cfg.inicial)[consulta_];
  const linha = (await con.runAndReadAll(sql, parametros)).getRowObjectsJson()[0];
  if (!linha) { console.log(`aviso: sem dado para testar ${chave}`); continue; }
  const filtros = { ...cfg.inicial, [chave]: [valor(linha)] };
  for (const [p, fn] of Object.entries(cfg.consultas)) await rodar(`${p}+${chave}=${String(valor(linha)).slice(0, 30)}`, fn(filtros));
}
console.log(erros ? `\n${erros} consulta(s) com erro` : '\nTodas as consultas executaram.');
process.exit(erros ? 1 : 0);
