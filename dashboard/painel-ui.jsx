// Peças do cabeçalho comuns a todos os painéis (Monitoramento, Estudo APS, Estudo MAC): título, filtros aplicados, painel de filtros e menu de páginas.
// Mudou o visual ou o comportamento aqui, mudou em todos.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AcoesTopo, Menu } from './ui.jsx';
import { SeletorHierarquico, resumoDasOpcoes } from './cartao-estabelecimento.jsx';

// A data da última atualização dos dados vem do rodapé do site (data-data) e aparece à direita do município, em tom mais discreto.
export const CabecalhoPagina = ({ eyebrow, titulo, subtitulo }) => {
  const data = typeof document !== 'undefined' ? document.getElementById('rodape')?.dataset.data : '';
  return <div className="bi-heading"><div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1>{titulo}</h1>
    <div className="bi-sub-linha"><p className="bi-subtitulo">{subtitulo}{data && <span className="bi-atualizado">Atualizado em {data}</span>}</p>
      {/* Destino dos filtros aplicados (painel-ui.jsx, FiltrosPainel): na linha do município, à direita. */}
      <div className="bi-heading-filtros"/></div></div>
    {/* Destino do navbar da tela (navbar.jsx): fica na linha do título, à direita. */}
    <div className="bi-heading-nav"/></div>;
};

// Menu das páginas do relatório: barra lateral oculta, que desliza ao passar o mouse na borda esquerda da tela e fecha quando o mouse sai dela.
// O botão do cabeçalho também abre (teclado e telas de toque); Esc ou clique fora fecham.
// itens: [{ chave, titulo, href, externo, atual, indisponivel, filhos? }]; com `filhos` (mesma forma), o item vira um dropdown que expande os links dentro da barra; um filho com `aoClicar` age sem navegar (troca de aba na própria página).
// Ícones do menu lateral por tema (traço, 24×24); item sem `icone` mantém o ícone padrão (pasta ou página).
const ICONES = {
  'panorama': <><path d="M3 21h18"/><path d="M5 21V9l7-5 7 5v12"/><path d="M9 21v-6h6v6"/></>,
  'equipes-e-servicos': <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></>,
  'financiamento': <><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M6 12h.01M18 12h.01"/></>,
  'producao': <path d="M22 12h-4l-3 9L9 3l-3 9H2"/>,
  'fragilidades': <><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/></>
};
const IconeMenu = ({ nome, padrao }) => ICONES[nome] ? <svg className="tracado" viewBox="0 0 24 24">{ICONES[nome]}</svg> : padrao;

export function PaginasSidebar({ itens, aria }) {
  const [aberto, setAberto] = useState(false), painel = useRef(null), espera = useRef(0), entrou = useRef(false);
  const abrirComAtraso = () => { clearTimeout(espera.current); espera.current = setTimeout(() => setAberto(true), 70); };
  const fecharComAtraso = () => { clearTimeout(espera.current); espera.current = setTimeout(() => { setAberto(false); entrou.current = false; }, 160); };
  const manter = () => { clearTimeout(espera.current); entrou.current = true; };
  useEffect(() => () => clearTimeout(espera.current), []);
  // Zonas que abrem a barra ao passar o mouse (sem cobrir nada, para não bloquear cliques): a faixa da margem esquerda abaixo do cabeçalho do site,
  // o bloco do título da tela (tag, título e município) e o canto inferior esquerdo.
  useEffect(() => {
    if (aberto) return;
    let dentro = false, quadro = 0, ultimo = null;
    const naZona = (x, y) => {
      const topo = document.getElementById('topo')?.getBoundingClientRect().bottom ?? 0;
      if (y < topo) return false;
      if (x <= 24) return true;
      if (x <= 245 && y >= window.innerHeight - 140) return true;
      const t = document.querySelector('.bi-heading')?.getBoundingClientRect();
      return !!t && y >= t.top && y <= t.bottom && x >= t.left && x <= Math.min(t.left + 290, t.right);
    };
    const checar = () => {
      quadro = 0; if (!ultimo) return;
      const z = naZona(ultimo.x, ultimo.y);
      if (z && !dentro) abrirComAtraso();
      if (!z && dentro) clearTimeout(espera.current);
      dentro = z;
    };
    const mover = e => { ultimo = { x: e.clientX, y: e.clientY }; if (!quadro) quadro = requestAnimationFrame(checar); };
    const sair = () => { dentro = false; clearTimeout(espera.current); };
    window.addEventListener('mousemove', mover, { passive: true }); document.documentElement.addEventListener('mouseleave', sair);
    return () => { cancelAnimationFrame(quadro); window.removeEventListener('mousemove', mover); document.documentElement.removeEventListener('mouseleave', sair); };
  }, [aberto]);
  useEffect(() => {
    if (!aberto) return;
    const fechar = e => { if (e.key === 'Escape') { setAberto(false); } };
    const fora = e => { if (!painel.current?.contains(e.target)) setAberto(false); };
    document.addEventListener('keydown', fechar); document.addEventListener('pointerdown', fora);
    return () => { document.removeEventListener('keydown', fechar); document.removeEventListener('pointerdown', fora); };
  }, [aberto]);
  const [expandido, setExpandido] = useState({});
  return <>
    {/* No <body>: o cabeçalho tem backdrop-filter, que prenderia o position:fixed da barra. */}
    {createPortal(<>
      <aside ref={painel} id="bi-sidebar" className={'bi-sidebar' + (aberto ? ' aberta' : '')} aria-label={aria} aria-hidden={!aberto} inert={!aberto ? '' : undefined}
        onMouseEnter={manter} onMouseLeave={fecharComAtraso}>
        <div className="bi-sidebar-topo">
          {/* As duas versões da logo ficam no DOM e o CSS mostra a do tema atual: troca na hora, sem depender do tema no momento da montagem. */}
          <img className="logo-claro" src="./assets/gis-cor.webp" alt="GIS – Gestão Inteligente em Saúde"/>
          <img className="logo-escuro" src="./assets/gis-branco.webp" alt="" aria-hidden="true"/>
        </div>
        <nav className="bi-sidebar-lista">
          {itens.map(i => {
            if (i.filhos?.length) {
              const ativo = i.filhos.some(f => f.atual), aberta = expandido[i.chave] ?? ativo;
              return <div key={i.chave} className={'bi-sidebar-grupo' + (aberta ? ' expandido' : '')}>
                <button type="button" className={'bi-sidebar-item' + (ativo ? ' atual' : '')} aria-expanded={aberta} aria-controls={'bi-sg-' + i.chave}
                  onClick={() => setExpandido(e => ({ ...e, [i.chave]: !aberta }))}>
                  <span className="bi-sidebar-icone" aria-hidden="true"><IconeMenu nome={i.icone} padrao={<svg viewBox="0 0 24 24"><path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>}/></span>
                  <span className="bi-sidebar-texto">{i.titulo}</span>
                  <svg className="bi-sidebar-seta" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5z"/></svg>
                </button>
                <div className="bi-sidebar-filhos" id={'bi-sg-' + i.chave} inert={!aberta ? '' : undefined}><div>
                  {i.filhos.map(f => <a key={f.chave} href={f.href} className={'bi-sidebar-filho' + (f.atual ? ' atual' : '')} aria-current={f.atual ? 'page' : undefined} onClick={ev => { if (f.aoClicar) { ev.preventDefault(); f.aoClicar(); } setAberto(false); }}>{f.titulo}</a>)}
                </div></div>
              </div>;
            }
            const props = { key: i.chave, className: 'bi-sidebar-item' + (i.atual ? ' atual' : ''), 'aria-current': i.atual ? 'page' : undefined, onClick: () => setAberto(false) };
            const conteudo = <><span className="bi-sidebar-icone" aria-hidden="true"><IconeMenu nome={i.icone} padrao={<svg viewBox="0 0 24 24"><path d="M6 3h8l4 4v14H6z" opacity=".35"/><path d="M14 3v4h4"/><path d="M9 12h6M9 16h6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>}/></span><span className="bi-sidebar-texto">{i.titulo}</span></>;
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
// Filtros aplicados numa linha só (sem quebra): se não cabem, viram um contador que abre o painel de filtros.
function ChipsFiltros({ aparentes, aoLimpar, remover, aoAbrir }) {
  const caixa = useRef(null), medida = useRef(null), [compacto, definirCompacto] = useState(false);
  useLayoutEffect(() => {
    const ajustar = () => definirCompacto(medida.current.getBoundingClientRect().width > caixa.current.clientWidth + 1);
    ajustar();
    const obs = new ResizeObserver(ajustar);
    obs.observe(caixa.current); obs.observe(medida.current);
    return () => obs.disconnect();
  }, [aparentes]);
  const botoes = <><button className="bi-limpar" onClick={aoLimpar}>Remover filtros</button>
    {aparentes.map(x => <button key={x.chave + x.id} aria-label={'Remover filtro ' + x.titulo} onClick={() => remover(x)}>{x.titulo} ×</button>)}</>;
  const n = aparentes.length;
  return <div className="bi-chips-linha" ref={caixa}>
    <div className="bi-chips bi-chips-medida" ref={medida} aria-hidden="true" inert="">{botoes}</div>
    <div className="bi-chips">{compacto
      ? <><button className="bi-limpar" onClick={aoLimpar}>Remover filtros</button>
        <button className="bi-contador" title={aparentes.map(x => x.titulo).join(' · ')} onClick={aoAbrir}>{n} {n === 1 ? 'filtro selecionado' : 'filtros selecionados'}</button></>
      : botoes}</div>
  </div>;
}

const PLACEHOLDER = { unidades: 'Buscar tipo ou estabelecimento…', procedimento: 'Buscar grupo, subgrupo ou procedimento…', subgrupo: 'Buscar grupo ou subgrupo…' };
// Os balões ficam na linha de ações da página (à esquerda), quando ela existe; senão, abaixo do título.
export function FiltrosPainel({ campos, filtros, opcoesDe, escolher, mudarLista, ativos, remover, limpar, menu }) {
  const [aberto, abrir] = useState(false), [slot, setSlot] = useState(null), [visiveis, setVisiveis] = useState(''), controles = useRef(null);
  useLayoutEffect(() => {
    setSlot(document.querySelector('.bi-heading-filtros') || document.querySelector('.bi-acoes-pagina') || document.querySelector('.bi-periodo-barra') || null);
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
  // Filtros em árvore (estabelecimento, procedimento…) viram um só balão com o resumo da seleção ("GRUPO: Todos", "GRUPO: 5"), e não um balão por item.
  const emArvore = campos.filter(c => mudarLista && (c[0] === 'unidades' || c[2] === 'arvore') && opcoesDe(c).some(o => o.length > 2));
  const chavesArvore = emArvore.map(c => c[0]), mostradas = visiveis.split('|');
  const aparentes = [...ativos.filter(x => !mostradas.includes(x.chave) && !chavesArvore.includes(x.chave)),
    ...emArvore.filter(c => (filtros[c[0]] || []).length && !mostradas.includes(c[0])).map(c => ({ chave: c[0], id: '__resumo', arvore: true, titulo: resumoDasOpcoes(filtros[c[0]], opcoesDe(c)) }))];
  const chips = aparentes.length > 0 ? <ChipsFiltros aparentes={aparentes} aoLimpar={aoLimpar} remover={x => x.arvore ? mudarLista(x.chave, []) : remover(x)} aoAbrir={() => abrir(true)}/> : null;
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
          // Filtros em árvore: Estabelecimento + Tipo de unidade viram um só; os marcados como 'arvore' (procedimento: grupo › subgrupo › procedimento) também.
          const comNiveis = chave => mudarLista && opcoesDe(campos.find(x => x[0] === chave) || [chave]).some(o => o.length > 2);
          const ehUnidades = c[0] === 'unidades' && comNiveis('unidades'), ehArvore = c[2] === 'arvore' && comNiveis(c[0]);
          if (c[0] === 'tipoUnidade' && comNiveis('unidades') && campos.some(x => x[0] === 'unidades')) return null;
          if (ehUnidades || ehArvore) return <div className="bi-campo" key={c[0]}><span>{c[1]}{ehUnidades && campos.some(x => x[0] === 'tipoUnidade') ? ' e tipo de unidade' : ''}</span>
            <SeletorHierarquico opcoes={opcoesDe(c)} valor={filtros[c[0]] || []} aoMudar={lista => mudarLista(c[0], lista)} placeholder={PLACEHOLDER[c[0]] || 'Buscar…'}/></div>;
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
