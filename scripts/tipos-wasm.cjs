// Teste da conversão Arrow → JavaScript (dashboard/arrow-numeros.js) no DuckDB-wasm de verdade:
// SUM de inteiro (HUGEINT), DECIMAL com escala, BIGINT e DOUBLE precisam chegar como número, com o valor certo.
//   node scripts/tipos-wasm.cjs
const path = require('path');
const duckdb = require('@duckdb/duckdb-wasm/dist/duckdb-node-blocking.cjs');
const dist = path.dirname(require.resolve('@duckdb/duckdb-wasm/dist/duckdb-node-blocking.cjs'));
(async () => {
  const { linhasArrow } = await import('../dashboard/arrow-numeros.js');
  const db = await duckdb.createDuckDB({ mvp: { mainModule: path.join(dist, 'duckdb-mvp.wasm'), mainWorker: '' }, eh: { mainModule: path.join(dist, 'duckdb-eh.wasm'), mainWorker: '' } }, new duckdb.VoidLogger(), duckdb.NODE_RUNTIME);
  await db.instantiate();
  const con = db.connect();
  const [r] = linhasArrow(con.query(`SELECT SUM(x) AS soma_bigint, SUM(CAST(x AS INTEGER)) AS soma_int, SUM(CAST(x AS DECIMAL(18,2)) + 0.25) AS soma_dec,
    CAST(-12.34 AS DECIMAL(10,2)) AS dec_neg, COUNT(*) AS n, SUM(x)::DOUBLE AS dbl, NULL::DECIMAL(10,2) AS nulo FROM (VALUES (1000), (2345), (77)) v(x)`));
  const esperado = { soma_bigint: 3422, soma_int: 3422, soma_dec: 3422.75, dec_neg: -12.34, n: 3, dbl: 3422, nulo: null };
  let falhas = 0;
  for (const [k, v] of Object.entries(esperado)) {
    const ok = r[k] === v && (v === null || typeof r[k] === 'number' && 0 + r[k] === v);
    if (!ok) falhas++;
    console.log((ok ? 'ok   ' : 'ERRO ') + k, JSON.stringify(r[k]), typeof r[k], '(esperado ' + v + ')');
  }
  process.exit(falhas ? 1 : 0);
})();
