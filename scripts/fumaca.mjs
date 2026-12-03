// Teste de fumaça: carrega os 50 Parquets e executa as consultas de TODAS as páginas (sem filtro e com filtros) no DuckDB nativo.
//   node scripts/fumaca.mjs [pasta com os 50 parquets]
import { DuckDBInstance } from '@duckdb/node-api';
import { TABELAS, porPagina, inicial, consultasOpcoes, consultasDetalhe, consultasInicio } from '../dashboard/modelo.js';

const pasta = (process.argv[2] || 'G:/Meu Drive/TABWIN/Dados-SUS/tratados/monitoramento/421150').replaceAll('\\', '/');
const con = await (await DuckDBInstance.create(':memory:')).connect();
for (const t of TABELAS) await con.run(`CREATE VIEW ${t} AS SELECT * FROM read_parquet('${pasta}/${t}.parquet')`);

let erros = 0;
async function rodar(rotulo, consultas) {
  for (const [nome, { sql, parametros }] of Object.entries(consultas)) {
    try {
      const r = (await con.runAndReadAll(sql, parametros)).getRowObjectsJson();
      console.log(`ok   ${rotulo}.${nome}: ${r.length} linha(s)`);
    } catch (e) { erros++; console.log(`ERRO ${rotulo}.${nome}: ${e.message.split('\n')[0]}`); }
  }
}
await rodar('opcoes', consultasOpcoes());
await rodar('inicio', consultasInicio());
const opc = {};
for (const [k, { sql }] of Object.entries(consultasOpcoes())) opc[k] = (await con.runAndReadAll(sql)).getRowObjectsJson().map(x => x.id);
const com = { ...inicial, meses: opc.meses.slice(-2), unidades: opc.unidades.slice(0, 1), financiamento: opc.financiamento.slice(0, 1), instrumento: opc.instrumento.slice(0, 1),
  especialidade: opc.especialidade.slice(0, 1), carater: opc.carater.slice(0, 1), tipoEquipe: opc.tipoEquipe.slice(0, 1), grupo: opc.grupo.slice(0, 1), subgrupo: opc.subgrupo.slice(0, 1),
  componente: opc.componente.slice(0, 1), severidade: opc.severidade.slice(0, 1), tipoUnidade: opc.tipoUnidade.slice(0, 1), alertaPilar: opc.alertaPilar.slice(0, 1),
  alertaSeveridade: opc.alertaSeveridade.slice(0, 1), indicadorPilar: opc.indicadorPilar.slice(0, 1), grupoSerie: opc.grupo.slice(0, 1) };
for (const [pagina, fn] of Object.entries(porPagina)) { await rodar(pagina, fn(inicial)); await rodar(pagina + '+filtros', fn(com)); }
for (const tipo of ['SIH', 'SIA', 'Serviços profissionais', 'Reprocessamentos AIH']) { await rodar('detalhe ' + tipo, consultasDetalhe(tipo, inicial)); await rodar('detalhe ' + tipo + '+filtros', consultasDetalhe(tipo, com)); }
console.log(erros ? `\n${erros} consulta(s) com erro` : '\nTodas as consultas executaram.');
process.exit(erros ? 1 : 0);
