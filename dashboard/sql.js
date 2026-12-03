// Montagem de consultas parametrizadas, compartilhada pelos estudos APS e MAC.
const marcas = lista => lista.map(() => '?').join(',');
// WHERE a partir de condições fixas e pares [expressão, lista, sufixo]; cada par vira `expressão IN (?,…)sufixo` só se houver seleção.
export function onde(fixas, ...pares) {
  const termos = [...fixas], valores = [];
  for (const [expressao, lista, sufixo = ''] of pares) {
    if (!lista?.length) continue;
    termos.push(`${expressao} IN (${marcas(lista)})${sufixo}`);
    valores.push(...lista);
  }
  return { sql: termos.length ? ' WHERE ' + termos.join(' AND ') : '', valores };
}
export const consulta = (sql, parametros = []) => ({ sql, parametros });
