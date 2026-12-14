// Visualizador das imagens de uma demanda: imagem grande com o rótulo "Imagem #n", setas e carrossel de miniaturas embaixo.
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Modal } from '../estudo-ui.jsx';

// imagens: [{ n, url }]; inicial: número da imagem a abrir.
export function Visualizador({ imagens, inicial, aoFechar }) {
  const [i, definirI] = useState(() => Math.max(0, imagens.findIndex(x => x.n === inicial)));
  const [falhou, definirFalhou] = useState(false);
  const faixa = useRef(null);
  const atual = imagens[i], total = imagens.length;
  const ir = novo => { definirFalhou(false); definirI(Math.min(total - 1, Math.max(0, novo))); };
  useEffect(() => {
    // Captura: o visualizador abre sobre outro modal e Esc/setas valem só para ele.
    const tecla = e => {
      if (e.key === 'Escape') { e.stopPropagation(); aoFechar(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); ir(i - 1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); ir(i + 1); }
    };
    document.addEventListener('keydown', tecla, true);
    return () => document.removeEventListener('keydown', tecla, true);
  }, [i, total]);
  useEffect(() => { faixa.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' }); }, [i]);
  if (!atual) return null;
  return createPortal(<Modal titulo={`Imagem #${atual.n}`} aoFechar={aoFechar} classe="dm-visualizador">
    <div className="dm-vis-palco">
      <button type="button" className="dm-vis-seta" aria-label="Imagem anterior" disabled={i === 0} onClick={() => ir(i - 1)}>‹</button>
      {falhou ? <p className="dm-erro" role="alert">Não foi possível carregar a Imagem #{atual.n}.</p>
        : <img key={atual.url} src={atual.url} alt={`Imagem #${atual.n}`} onError={() => definirFalhou(true)}/>}
      <button type="button" className="dm-vis-seta" aria-label="Próxima imagem" disabled={i === total - 1} onClick={() => ir(i + 1)}>›</button>
    </div>
    <p className="dm-vis-pagina" aria-live="polite">{i + 1} de {total}</p>
    {total > 1 && <div className="dm-vis-faixa" ref={faixa} role="list" aria-label="Imagens da demanda">{imagens.map((x, k) =>
      <button key={x.n} type="button" role="listitem" className={'dm-vis-mini' + (k === i ? ' atual' : '')} aria-current={k === i} aria-label={`Imagem #${x.n}`} onClick={() => ir(k)}>
        <img src={x.url} alt="" loading="lazy"/><span>#{x.n}</span></button>)}</div>}
  </Modal>, document.querySelector('article.bi') || document.body);
}
