// Conversão das linhas do DuckDB-wasm (Arrow) para objetos JavaScript com números de verdade.
// O DuckDB devolve SUM de inteiros como HUGEINT e o Arrow entrega HUGEINT e DECIMAL como objeto Decimal, não como número:
//  - somado com + vira texto: 0 + 3422 → "03422" (foi assim que "Produção da APS (códigos SIGTAP)" mostrou 227.791.114.671.712.100);
//  - Number() ignora a escala: DECIMAL 12,34 vira 1234.
// Aqui cada coluna é convertida pelo tipo do esquema: Decimal ÷ 10^escala; BigInt (Int64) → Number.
const numero = valor => typeof valor === 'bigint' ? Number(valor) : valor;

function conversor(campo) {
  const tipo = campo.type;
  if (tipo && tipo.scale != null && tipo.precision != null) {
    const divisor = 10 ** tipo.scale;
    return valor => valor == null ? valor : Number(valor) / divisor;
  }
  return numero;
}

export function linhasArrow(tabela) {
  const conversores = new Map(tabela.schema.fields.map(campo => [campo.name, conversor(campo)]));
  return tabela.toArray().map(linha => Object.fromEntries(Object.entries(linha.toJSON()).map(([k, v]) => [k, (conversores.get(k) || numero)(v)])));
}
