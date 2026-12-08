import { useEffect, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';

// Altura da janela: se a tela de dados é mais curta, a sobra vai para os gráficos, tabelas e árvores (um pedaço igual por fileira de blocos);
// se é mais alta (a página rolaria), eles mantêm a altura padrão das classes e a página rola (antes encolhiam para caber, o que anulava as alturas padrão).
// O valor vai para a variável CSS --extra-h (gráficos e tabelas) e para quem usa useExtraAltura (a árvore de decomposição, que calcula a altura em JS).
let extra = 0;
const ouvintes = new Set();
const definir = v => { if (v !== extra) { extra = v; ouvintes.forEach(f => f()); } };
export const useExtraAltura = () => useSyncExternalStore(f => { ouvintes.add(f); return () => ouvintes.delete(f); }, () => extra);

// Blocos de altura fixa em CSS que crescem com --extra-h (as classes de altura dos gráficos, as tabelas e a árvore).
const CLASSES = ['bi-g-medio', 'bi-g-alto', 'bi-g-topo', 'bi-line', 'bi-deep', 'bi-middle', 'bi-complex', 'bi-last', 'bi-regional-series', 'bi-regional-ranking', 'bi-regional-saldo',
  'bi-finance-line', 'bi-finance-small', 'bi-aps-full', 'bi-aps-pair', 'bi-aps-proc-pair', 'bi-aps-proc-full'];
const SELETOR = `.bi-conteudo .bi-chart:is(${CLASSES.map(c => '.' + c).join(',')}), .bi-conteudo .bi-tav-scroll:not(.bi-tav-ajusta), .bi-conteudo .bi-decomp`;
const aplicar = (raiz, v) => flushSync(() => { raiz.style.setProperty('--extra-h', v + 'px'); definir(v); });

export function ajustarAlturaLivre() {
  const raiz = document.querySelector('.bi-conteudo');
  if (!raiz) { definir(0); return; }
  aplicar(raiz, 0);
  // Celular: a página rola naturalmente e cada bloco tem a altura do próprio conteúdo; não há janela para preencher.
  if (matchMedia('(max-width:700px)').matches) return;
  const itens = [...document.querySelectorAll(SELETOR)];
  // Sobra = janela − fim do conteúdo (o documento tem sempre, no mínimo, a altura da janela, então scrollHeight não serve).
  const fim = document.querySelector('article.bi')?.getBoundingClientRect().bottom ?? window.innerHeight;
  const livre = window.innerHeight - fim;
  if (!itens.length || (livre >= 0 && livre < 24)) return;
  let linhas = 0, ultimo = -1e9;
  for (const t of itens.map(e => e.getBoundingClientRect().top).sort((a, b) => a - b)) if (t - ultimo > 30) { linhas++; ultimo = t; }
  // Sobra: cresce. Falta (a página rolaria): nenhum bloco encolhe, a altura padrão é o mínimo.
  const parte = Math.floor((livre - 4) / linhas);
  aplicar(raiz, Math.max(0, parte));
}

// Recalcula quando a tela muda (chaves) e quando a janela é redimensionada.
export function useAlturaLivre(...chaves) {
  useEffect(() => {
    let quadro = 0;
    const agendar = () => { cancelAnimationFrame(quadro); quadro = requestAnimationFrame(() => requestAnimationFrame(ajustarAlturaLivre)); };
    agendar();
    window.addEventListener('resize', agendar);
    return () => { cancelAnimationFrame(quadro); window.removeEventListener('resize', agendar); };
  }, chaves);
}
