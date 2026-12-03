// Paridade das consultas do dashboard contra o Power BI (gabarito) e contra a especificação.
//   node scripts/paridade.mjs [pasta com os 50 parquets] [gabarito dax_resultado.json]
// Roda o MESMO SQL que o app executa (dashboard/modelo.js) no DuckDB nativo, sobre os mesmos Parquets.
import { DuckDBInstance } from '@duckdb/node-api';
import { readFile } from 'node:fs/promises';
import { consultasPainel, inicial } from '../dashboard/modelo.js';

const pasta = (process.argv[2] || 'G:/Meu Drive/TABWIN/Dados-SUS/tratados/monitoramento/421150').replaceAll('\\', '/');
const gabaritoPath = process.argv[3] || 'C:/Users/leona/Documents/GitHub/Pipelines/docs/migracao-powerbi/validacao/piloto_monitoramento/dax_resultado.json';
const gabarito = JSON.parse((await readFile(gabaritoPath, 'utf8')).replace(/^\uFEFF/, ''));

const con = await (await DuckDBInstance.create(':memory:')).connect();
for (const t of ['fato_alerta', 'fato_indicador_resumo', 'fato_meta'])
  await con.run(`CREATE VIEW ${t} AS SELECT * FROM read_parquet('${pasta}/${t}.parquet')`);

const rodar = async ({ sql, parametros }) => (await con.runAndReadAll(sql, parametros)).getRowObjectsJson();
const painel = async filtros => {
  const q = consultasPainel({ ...inicial, ...filtros });
  const r = {};
  for (const [nome, consulta] of Object.entries(q)) r[nome] = await rodar(consulta);
  return r;
};

let falhas = 0, valores = 0;
const igual = (caso, campo, obtido, esperado, origem) => {
  valores++;
  const ok = typeof esperado === 'number' ? Number(obtido) === esperado : obtido === esperado;
  if (!ok) { falhas++; console.log(`  DIVERGE ${caso}.${campo}: obtido=${JSON.stringify(obtido)} esperado=${JSON.stringify(esperado)} (${origem})`); }
};
const caso = (nome, origem) => console.log(`${nome}  [${origem}]`);

// Referência independente: contagens e textos direto das tabelas, sem passar pelo SQL do app.
const ref = async sql => (await con.runAndReadAll(sql)).getRowObjectsJson();
const um = async sql => Object.values((await ref(sql))[0])[0];

// P01 — sem filtro. Gabarito do Power BI: C01 do piloto (Alertas críticos, Metas atingidas (de), Cobertura publicada).
caso('P01_cartoes_sem_filtro', 'gabarito Power BI: C01');
{
  const g = gabarito.C01_cartoes[0], c = (await painel({})).cartoes[0];
  igual('P01', 'criticos', c.criticos, g['[alertas_criticos]'], 'PBI');
  const metasDe = Number(c.metas) > 0 ? `${c.metas_atingidas} de ${c.metas}` : 'Sem metas';
  igual('P01', 'metas_de', metasDe, g['[metas_de]'], 'PBI');
  igual('P01', 'cobertura', c.cobertura, g['[cobertura_texto]'], 'PBI');
  // sem gabarito no piloto: conferidos contra as tabelas
  igual('P01', 'atencao', Number(c.atencao), Number(await um(`SELECT COUNT(*) FROM fato_alerta WHERE severidade='Atenção'`)), 'tabela');
  igual('P01', 'producao', c.producao, await um(`SELECT valor_texto FROM fato_indicador_resumo WHERE codigo='MAC_PRODUCAO_TOTAL'`), 'tabela');
  igual('P01', 'teto', c.teto, await um(`SELECT valor_texto FROM fato_indicador_resumo WHERE codigo='MAC_TETO_UTIL_12M'`), 'tabela');
}

// P02 — Pilar do alerta. Regra DAX: CALCULATE(COUNTROWS, Severidade="Crítico") mantém o filtro de Pilar do alerta.
caso('P02_filtro_pilar_alerta', 'derivado do DAX; sem gabarito do Power BI');
{
  const pilar = await um(`SELECT pilar FROM fato_alerta WHERE severidade='Crítico' LIMIT 1`);
  const r = await painel({ alertaPilar: [pilar] });
  igual('P02', 'criticos', Number(r.cartoes[0].criticos), Number(await um(`SELECT COUNT(*) FROM fato_alerta WHERE severidade='Crítico' AND pilar='${pilar}'`)), 'tabela');
  igual('P02', 'atencao', Number(r.cartoes[0].atencao), Number(await um(`SELECT COUNT(*) FROM fato_alerta WHERE severidade='Atenção' AND pilar='${pilar}'`)), 'tabela');
  igual('P02', 'linhas_alertas', r.alertas.length, Number(await um(`SELECT COUNT(*) FROM (SELECT DISTINCT severidade,pilar,titulo,mensagem,mes FROM fato_alerta WHERE pilar='${pilar}')`)), 'tabela');
  igual('P02', 'metas_nao_filtra', Number(r.cartoes[0].metas), Number(await um(`SELECT COUNT(*) FROM fato_meta`)), 'sem relação');
}

// P03 — segmentador Severidade: a tabela filtra, mas os cartões de alerta NÃO (CALCULATE substitui o filtro da coluna).
caso('P03_filtro_severidade', 'derivado do DAX; sem gabarito do Power BI');
{
  const r = await painel({ alertaSeveridade: ['Atenção'] });
  igual('P03', 'criticos_ignora_slicer', Number(r.cartoes[0].criticos), Number(await um(`SELECT COUNT(*) FROM fato_alerta WHERE severidade='Crítico'`)), 'CALCULATE substitui');
  igual('P03', 'tabela_so_atencao', r.alertas.every(a => a.severidade === 'Atenção') && r.alertas.length > 0, true, 'filtro');
}

// P04 — Pilar do indicador: cartões de indicador ficam em branco quando o pilar do código é excluído; o quadro filtra.
caso('P04_filtro_pilar_indicador', 'derivado do DAX; sem gabarito do Power BI');
{
  const r = await painel({ indicadorPilar: ['MAC'] });
  igual('P04', 'cobertura_em_branco', r.cartoes[0].cobertura, null, 'MAX sobre vazio = BLANK');
  igual('P04', 'producao_mantem', r.cartoes[0].producao, await um(`SELECT valor_texto FROM fato_indicador_resumo WHERE codigo='MAC_PRODUCAO_TOTAL'`), 'tabela');
  igual('P04', 'quadro_so_mac', r.indicadores.every(i => i.pilar === 'MAC') && r.indicadores.length > 0, true, 'filtro');
}

// P05 — ordenação: alertas por ordem_severidade; indicadores por ordem.
caso('P05_ordenacao', 'especificação (ordenação por coluna de ordem)');
{
  const r = await painel({});
  const ord = await ref(`SELECT severidade, MIN(ordem_severidade) o FROM fato_alerta GROUP BY severidade`);
  const peso = Object.fromEntries(ord.map(x => [x.severidade, Number(x.o)]));
  igual('P05', 'alertas_por_severidade', r.alertas.every((a, i, v) => i === 0 || peso[v[i - 1].severidade] <= peso[a.severidade]), true, 'ordem');
  igual('P05', 'indicadores_por_ordem', r.indicadores.every((x, i, v) => i === 0 || Number(v[i - 1].ordem) <= Number(x.ordem)), true, 'ordem');
  igual('P05', 'n_indicadores', r.indicadores.length, Number(await um(`SELECT COUNT(*) FROM (SELECT DISTINCT codigo FROM fato_indicador_resumo)`)), 'tabela');
}

console.log(`\n${valores} valores comparados, ${falhas} divergência(s)`);
process.exit(falhas ? 1 : 0);
