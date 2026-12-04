// Montagem de consultas parametrizadas, compartilhada pelos estudos APS e MAC.
const marcas = lista => lista.map(() => '?').join(',');
const literais = lista => lista.map(v => typeof v === 'number' && Number.isFinite(v) ? String(v) : "'" + String(v).replace(/'/g, "''") + "'").join(',');
// Lista de um IN: poucos itens vão como parâmetros; listas grandes (grupo inteiro de procedimentos, muitos estabelecimentos) vão escritas no SQL,
// porque milhares de parâmetros preparados estouram a memória do DuckDB-Wasm ("memory access out of bounds").
export const emLista = lista => lista.length > 100 ? { sql: literais(lista), valores: [] } : { sql: marcas(lista), valores: lista };
// WHERE a partir de condições fixas e pares [expressão, lista, sufixo]; cada par vira `expressão IN (?,…)sufixo` só se houver seleção.
export function onde(fixas, ...pares) {
  const termos = [...fixas], valores = [];
  for (const [expressao, lista, sufixo = ''] of pares) {
    if (!lista?.length) continue;
    const l = emLista(lista);
    termos.push(`${expressao} IN (${l.sql})${sufixo}`);
    valores.push(...l.valores);
  }
  return { sql: termos.length ? ' WHERE ' + termos.join(' AND ') : '', valores };
}
export const consulta = (sql, parametros = []) => ({ sql, parametros });
