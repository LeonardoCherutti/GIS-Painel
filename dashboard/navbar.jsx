import React, { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

// Barra de navegação interna das telas: faixa cinza que se dissolve da direita para a esquerda, links em texto e o atual na cor de destaque.
// Fica sempre na linha do título da tela, à direita (portal para .bi-heading-nav); sem cabeçalho na página, aparece no lugar de origem.
//  itens: [{ id, titulo, href?, atual }] (links) · voltar: { href, rotulo? } · onSelecionar(id): troca no lugar, sem navegar (links com href mantêm a navegação).
export function Navbar({ rotulo, itens, voltar, aoSelecionar }) {
  const [destino, definirDestino] = useState(null);
  useLayoutEffect(() => { definirDestino(document.querySelector('.bi-heading-nav')); });
  const navRef = useRef(null), conteudoRef = useRef(null);
  // Botões centralizados na tela; se o título ocupar esse espaço, centralizam no que sobra à direita dele.
  useLayoutEffect(() => {
    const nav = navRef.current, conteudo = conteudoRef.current, titulo = nav?.closest('.bi-heading')?.querySelector('h1');
    if (!nav || !conteudo || !titulo) return;
    const ajustar = () => {
      if (getComputedStyle(nav.parentElement).position !== 'absolute') { nav.style.paddingLeft = ''; return; }
      const caixa = nav.getBoundingClientRect(), p = titulo.getBoundingClientRect().right - caixa.left + 16;
      nav.style.paddingLeft = (caixa.width - conteudo.offsetWidth) / 2 < p ? Math.max(0, p) + 'px' : '';
    };
    ajustar();
    const obs = new ResizeObserver(ajustar);
    [nav, conteudo, titulo].forEach(el => obs.observe(el));
    return () => obs.disconnect();
  }, [destino, itens.length, !!voltar]);
  const barra = <nav className="bi-navbar" aria-label={rotulo} ref={navRef}><div className="bi-navbar-in" ref={conteudoRef}>
    {voltar && <><a className="bi-navbar-voltar" href={voltar.href}><span aria-hidden="true">←</span> {voltar.rotulo || 'Voltar'}</a><span className="bi-navbar-sep" aria-hidden="true"/></>}
    <ul>{itens.map(i => <li key={i.id}>
      {i.href ? <a href={i.href} className={i.atual ? 'atual' : ''} aria-current={i.atual ? 'page' : undefined}>{i.titulo}</a>
        : <button type="button" className={i.atual ? 'atual' : ''} aria-current={i.atual ? 'page' : undefined} onClick={() => aoSelecionar?.(i.id)}>{i.titulo}</button>}
    </li>)}</ul>
  </div></nav>;
  return destino ? createPortal(barra, destino) : barra;
}
