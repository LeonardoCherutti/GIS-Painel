// Origem dos dados (<pasta>/<ibge6>/manifest.json). Em produção é o próprio painel (/dados/, servido pelo Worker só a quem está logado).
// O build pode trocá-la com a variável DADOS_URL (URL absoluta ou caminho a partir da origem da página).
export const DADOS_BASE = new URL(process.env.DADOS_URL, globalThis.location?.origin || 'http://localhost').href;
