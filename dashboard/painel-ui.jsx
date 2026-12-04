// Peças do cabeçalho comuns a todos os painéis (Monitoramento, Estudo APS, Estudo MAC): título, filtros aplicados, painel de filtros e menu de páginas.
// Mudou o visual ou o comportamento aqui, mudou em todos.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AcoesTopo, Menu } from './ui.jsx';

// A data da última atualização dos dados vem do rodapé do site (data-data) e aparece à direita do município, em tom mais discreto.
export const CabecalhoPagina = ({ eyebrow, titulo, subtitulo }) => {
  const data = typeof document !== 'undefined' ? document.getElementById('rodape')?.dataset.data : '';
  return <div className="bi-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{titulo}</h1>
    <p className="bi-subtitulo">{subtitulo}{data && <span className="bi-atualizado">Atualizado em {data}</span>}</p></div></div>;
};

// Menu das páginas do relatório: barra lateral oculta, que desliza ao passar o mouse na borda esquerda da tela e fecha quando o mouse sai dela.
// O botão do cabeçalho também abre (teclado e telas de toque); Esc ou clique fora fecham.
// itens: [{ chave, titulo, href, externo, atual, indisponivel, filhos? }]; com `filhos` (mesma forma), o item vira um dropdown que expande os links dentro da barra; um filho com `aoClicar` age sem navegar (troca de aba na própria página).
export function PaginasSidebar({ itens, aria }) {
  const [aberto, setAberto] = useState(false), botao = useRef(null), painel = useRef(null), espera = useRef(0), entrou = useRef(false);
  const abrirComAtraso = () => { clearTimeout(espera.current); espera.current = setTimeout(() => setAberto(true), 70); };
  const fecharComAtraso = () => { clearTimeout(espera.current); espera.current = setTimeout(() => { setAberto(false); entrou.current = false; }, 160); };
  const manter = () => { clearTimeout(espera.current); entrou.current = true; };
  useEffect(() => () => clearTimeout(espera.current), []);
  useEffect(() => {
    if (!aberto) return;
    const fechar = e => { if (e.key === 'Escape') { setAberto(false); botao.current?.focus(); } };
    const fora = e => { if (!painel.current?.contains(e.target) && !botao.current?.contains(e.target)) setAberto(false); };
    document.addEventListener('keydown', fechar); document.addEventListener('pointerdown', fora);
    return () => { document.removeEventListener('keydown', fechar); document.removeEventListener('pointerdown', fora); };
  }, [aberto]);
  const [expandido, setExpandido] = useState({});
  const logo = typeof document !== 'undefined' ? document.querySelector('#topo .marca img')?.getAttribute('src') : null;
  return <>
    <button ref={botao} className="bi-page-grid-button" type="button" aria-label="Páginas do relatório" title="Páginas do relatório" aria-expanded={aberto} aria-controls="bi-sidebar"
      onClick={() => setAberto(a => !a)}>
      <svg viewBox="0 0 24 24" aria-hidden="true">{[3, 9.5, 16].flatMap(y => [3, 9.5, 16].map(x => <rect key={x + '-' + y} x={x} y={y} width="5" height="5" rx="1"/>))}</svg>
    </button>
    {/* No <body>: o cabeçalho tem backdrop-filter, que prenderia o position:fixed da barra. */}
    {createPortal(<>
      <div className="bi-sidebar-borda" aria-hidden="true" onMouseEnter={abrirComAtraso} onMouseLeave={() => clearTimeout(espera.current)}/>
      <aside ref={painel} id="bi-sidebar" className={'bi-sidebar' + (aberto ? ' aberta' : '')} aria-label={aria} aria-hidden={!aberto} inert={!aberto ? '' : undefined}
        onMouseEnter={manter} onMouseLeave={fecharComAtraso}>
        <div className="bi-sidebar-topo">{logo && <img src={logo} alt="GIS – Gestão Inteligente em Saúde"/>}<span>Páginas do relatório</span></div>
        <nav className="bi-sidebar-lista">
          {itens.map(i => {
            if (i.filhos?.length) {
              const ativo = i.filhos.some(f => f.atual), aberta = expandido[i.chave] ?? ativo;
              return <div key={i.chave} className={'bi-sidebar-grupo' + (aberta ? ' expandido' : '')}>
                <button type="button" className={'bi-sidebar-item' + (ativo ? ' atual' : '')} aria-expanded={aberta} aria-controls={'bi-sg-' + i.chave}
                  onClick={() => setExpandido(e => ({ ...e, [i.chave]: !aberta }))}>
                  <span className="bi-sidebar-icone" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg></span>
                  <span className="bi-sidebar-texto">{i.titulo}</span>
                  <svg className="bi-sidebar-seta" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5z"/></svg>
                </button>
                <div className="bi-sidebar-filhos" id={'bi-sg-' + i.chave} inert={!aberta ? '' : undefined}><div>
                  {i.filhos.map(f => <a key={f.chave} href={f.href} className={'bi-sidebar-filho' + (f.atual ? ' atual' : '')} aria-current={f.atual ? 'page' : undefined} onClick={ev => { if (f.aoClicar) { ev.preventDefault(); f.aoClicar(); } setAberto(false); }}>{f.titulo}</a>)}
                </div></div>
              </div>;
            }
            const props = { key: i.chave, className: 'bi-sidebar-item' + (i.atual ? ' atual' : ''), 'aria-current': i.atual ? 'page' : undefined, onClick: () => setAberto(false) };
            const conteudo = <><span className="bi-sidebar-icone" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6 3h8l4 4v14H6z" opacity=".35"/><path d="M14 3v4h4"/><path d="M9 12h6M9 16h6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg></span><span className="bi-sidebar-texto">{i.titulo}</span></>;
            return i.href ? <a {...props} href={i.href} target={i.externo ? '_blank' : undefined} rel={i.externo ? 'noopener' : undefined}>{conteudo}</a>
              : <span {...props} aria-disabled="true">{conteudo}</span>;
          })}
        </nav>
        <div className="bi-sidebar-rodape">GIS – Gestão Inteligente em Saúde</div>
      </aside>
    </>, document.body)}
  </>;
}

// Botão de filtros no cabeçalho, balões dos filtros aplicados e painel de filtros.
//  campos: campos do painel ([chave, rótulo, 'unico'?, chave das opções?]); opcoesDe(c): opções do campo; escolher(c, id, evento): clique numa opção;
//  ativos: [{ chave, id, titulo }] (balões); remover(x): tira um filtro; limpar(): volta ao padrão; menu: botão do menu de páginas (fica ao lado do de filtros).
// Os balões ficam na linha de ações da página (à esquerda), quando ela existe; senão, abaixo do título.
export function FiltrosPainel({ campos, filtros, opcoesDe, escolher, ativos, remover, limpar, menu }) {
  const [aberto, abrir] = useState(false), [slot, setSlot] = useState(null), [visiveis, setVisiveis] = useState(''), controles = useRef(null);
  useLayoutEffect(() => {
    setSlot(document.querySelector('.bi-acoes-pagina') || document.querySelector('.bi-periodo-barra') || null);
    // Filtro com botões visíveis na página (data-filtro) não precisa de balão: o próprio botão mostra a seleção.
    setVisiveis([...document.querySelectorAll('[data-filtro]')].map(el => el.dataset.filtro).join('|'));
  });
  useEffect(() => {
    if (!aberto) return;
    const fora = ev => { if (!controles.current?.contains(ev.target) && !ev.target.closest?.('.bi-abrir-filtros')) abrir(false); };
    const tecla = ev => { if (ev.key === 'Escape') { abrir(false); document.querySelector('.bi-abrir-filtros')?.focus(); } };
    document.addEventListener('pointerdown', fora); document.addEventListener('keydown', tecla);
    return () => { document.removeEventListener('pointerdown', fora); document.removeEventListener('keydown', tecla); };
  }, [aberto]);
  const aoLimpar = () => { limpar(); abrir(false); };
  const aparentes = ativos.filter(x => !visiveis.split('|').includes(x.chave));
  const chips = aparentes.length > 0 ? <div className="bi-chips"><button className="bi-limpar" onClick={aoLimpar}>Remover filtros</button>
    {aparentes.map(x => <button key={x.chave + x.id} aria-label={'Remover filtro ' + x.titulo} onClick={() => remover(x)}>{x.titulo} ×</button>)}</div> : null;
  return <>
    {slot && chips && createPortal(chips, slot)}
    <AcoesTopo>
      {campos.length > 0 && <button className="bi-abrir-filtros btn" aria-label={aberto ? 'Fechar filtros' : 'Abrir filtros'} title="Filtros" aria-expanded={aberto} aria-controls="filtros-do-painel" onClick={() => abrir(a => !a)}>
        <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 5h16l-6.5 7.5V19l-3 1v-7.5L4 5Z"/></svg></button>}
      {menu}
    </AcoesTopo>
    {(campos.length > 0 || chips) && <div className={'bi-controles ' + (slot ? 'bi-controles-solto' : 'bi-controles-reservado')} ref={controles}>
      {!slot && chips}
      {aberto && <aside className="bi-filtros" id="filtros-do-painel" aria-label="Filtros">
        <div className="bi-filtros-cabecalho"><h2>Filtros</h2><button aria-label="Fechar filtros" onClick={() => abrir(false)}>×</button></div>
        <p className="bi-dica">Ctrl+clique soma opções; o clique simples escolhe só uma.</p>
        {campos.map(c => {
          const unico = c[2] === 'unico' || c[2] === 'obrigatorio', valor = filtros[c[0]] || [];
          return <div className="bi-campo" key={c[0]}><span>{c[1]}</span>
            <Menu titulo={valor.length ? (unico ? opcoesDe(c).find(x => x[0] === valor[0])?.[1] ?? valor[0] : valor.length + ' selecionado(s)') : 'Todos'}>
              {opcoesDe(c).map(([id, texto]) => <label key={id}><input type={unico ? 'radio' : 'checkbox'} name={c[0]} checked={valor.includes(id)} onChange={() => {}} onClick={ev => escolher(c, id, ev)}/>{texto}</label>)}
            </Menu></div>;
        })}
        <button className="bi-limpar-modal" onClick={aoLimpar}>Limpar filtros</button>
      </aside>}
    </div>}
  </>;
}
