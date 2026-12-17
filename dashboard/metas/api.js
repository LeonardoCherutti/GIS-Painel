// Chamadas da tela Metas e problemas ao Worker (/api/metas). Tudo vai para o mesmo arquivo do município no R2 (monitoramento/<ibge6>/metas.json).
// Sessão expirada (401) recarrega a página para cair no login. Toda gravação devolve o documento inteiro já atualizado.
import { useEffect, useState } from 'react';

async function chamar(url, opcoes) {
  let r;
  try { r = await fetch(url, { cache: 'no-store', ...opcoes }); } catch { throw new Error('Sem conexão com o servidor.'); }
  if (r.status === 401) { location.reload(); throw new Error('Sessão expirada.'); }
  let corpo = null;
  try { corpo = await r.json(); } catch { /* resposta sem JSON */ }
  if (!r.ok) throw new Error(corpo?.erro || `Erro ${r.status} no servidor.`);
  return corpo;
}
const enviar = (ibge, corpo) => chamar('/api/metas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ibge, ...corpo }) }).then(r => r.metas);

export const carregarMetas = ibge => chamar('/api/metas?ibge=' + encodeURIComponent(ibge)).then(r => r.metas);
export const criarItem = (ibge, tipo, entrada) => enviar(ibge, { acao: 'criar', tipo, entrada });
export const editarItem = (ibge, tipo, id, entrada) => enviar(ibge, { acao: 'editar', tipo, id, entrada });
export const excluirItem = (ibge, tipo, id) => enviar(ibge, { acao: 'excluir', tipo, id });
export const mudarEstado = (ibge, tipo, id, status) => enviar(ibge, { acao: 'estado', tipo, id, status });
// Inferência: manda o valor mais recente de cada indicador vinculado a uma meta; o Worker recalcula o estado e só grava se algo mudou.
export const sincronizarMetas = (ibge, valores) => enviar(ibge, { acao: 'sincronizar', valores });

// Leitura do documento (cartão "Metas atingidas" do Painel). { doc, erro }; doc é null enquanto carrega.
export function useMetas(ibge) {
  const [estado, definir] = useState({ doc: null, erro: '' });
  useEffect(() => {
    let ativo = true;
    carregarMetas(ibge).then(doc => ativo && definir({ doc, erro: '' }), e => ativo && definir({ doc: null, erro: e.message || String(e) }));
    return () => { ativo = false; };
  }, [ibge]);
  return estado;
}
