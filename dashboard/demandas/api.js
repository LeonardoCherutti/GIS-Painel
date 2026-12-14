// Chamadas da tela Demandas ao Worker (/api/demandas e /api/usuarios). Sessão expirada (401) recarrega a página para cair no login.
async function chamar(url, opcoes) {
  let r;
  try { r = await fetch(url, { cache: 'no-store', ...opcoes }); } catch { throw new Error('Sem conexão com o servidor.'); }
  if (r.status === 401) { location.reload(); throw new Error('Sessão expirada.'); }
  let corpo = null;
  try { corpo = await r.json(); } catch { /* resposta sem JSON */ }
  if (!r.ok) throw new Error(corpo?.erro || `Erro ${r.status} no servidor.`);
  return corpo;
}
const enviar = corpo => chamar('/api/demandas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });

export async function carregarTudo() {
  const [d, u] = await Promise.all([chamar('/api/demandas'), chamar('/api/usuarios')]);
  return { demandas: d.demandas, eu: d.eu, usuarios: u.usuarios };
}
export const criarDemanda = (demanda, imagens = []) => enviar({ acao: 'criar', demanda, imagens }).then(r => r.demanda);
export const editarDemanda = (id, demanda, imagens = []) => enviar({ acao: 'editar', id, demanda, imagens }).then(r => r.demanda);
export const excluirDemanda = id => enviar({ acao: 'excluir', id });
export const mudarStatus = (id, status) => enviar({ acao: 'status', id, status }).then(r => r.demanda);
