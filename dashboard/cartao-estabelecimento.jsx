import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const semAcento = t => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const SEM_TIPO = '(Sem tipo)';

// Árvore de seleção: itens { id, texto, caminho: [nível 1, nível 2, …] } → nós { rotulo, filhos } e folhas { id, rotulo }, em ordem alfabética.
export function construirArvore(itens, ordenar = true) {
  const nova = () => ({ sub: new Map(), folhas: [] }), raiz = nova();
  for (const { id, texto, caminho } of itens) {
    let no = raiz;
    for (const c of caminho) { const k = c || SEM_TIPO; if (!no.sub.has(k)) no.sub.set(k, nova()); no = no.sub.get(k); }
    no.folhas.push({ id, rotulo: texto ?? id });
  }
  const ordem = (a, b) => String(a.rotulo).localeCompare(String(b.rotulo), 'pt-BR');
  const converter = no => { const lista = [...[...no.sub].map(([rotulo, n]) => ({ rotulo, filhos: converter(n) })), ...no.folhas]; return ordenar ? lista.sort(ordem) : lista; };
  return converter(raiz);
}
const ehFolha = no => no.id !== undefined;
const folhasDe = (no, acc = []) => { if (ehFolha(no)) acc.push(no); else no.filhos.forEach(f => folhasDe(f, acc)); return acc; };
// Opções das consultas ([id, texto, nível 1, nível 2…]) → árvore.
const arvoreDasOpcoes = (opcoes, ordenar) => construirArvore(opcoes.map(([id, texto, ...caminho]) => ({ id, texto, caminho })), ordenar);

// Texto da seleção: nada = "Todos"; um só = o nome; senão, pelo primeiro nível: "TIPO: Todos" (tudo do tipo) ou "TIPO: n".
// Se só há níveis inteiros, um único "Todos" no fim: "TIPO 1, TIPO 2: Todos".
export function resumoSelecao(selecionados, arvore, vazio = 'Todos') {
  if (!selecionados.length) return vazio;
  const marcados = new Set(selecionados);
  if (selecionados.length === 1) { for (const no of arvore) { const x = folhasDe(no).find(y => y.id === selecionados[0]); if (x) return x.rotulo; } return String(selecionados[0]); }
  const partes = [];
  for (const no of arvore) {
    if (ehFolha(no)) continue;
    const lista = folhasDe(no), n = lista.filter(x => marcados.has(x.id)).length;
    if (n) partes.push({ tipo: no.rotulo, n, inteiro: n === lista.length });
  }
  if (partes.every(p => p.inteiro)) return partes.map(p => p.tipo).join(', ') + ': Todos';
  return partes.map(p => `${p.tipo}: ${p.inteiro ? 'Todos' : p.n}`).join(', ');
}

// Resumo da seleção a partir das opções das consultas ([id, texto, nível 1, …]).
export const resumoDasOpcoes = (selecionados, opcoes) => resumoSelecao(selecionados, arvoreDasOpcoes(opcoes));

function CaixaTipo({ marcada, parcial, aoAlternar, children, titulo }) {
  const ref = useRef(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = parcial && !marcada; }, [parcial, marcada]);
  return <label className="bi-est-tipo-rotulo" title={titulo}><input ref={ref} type="checkbox" checked={marcada} onChange={aoAlternar}/>{children}</label>;
}

// Poda a árvore pela busca: um nó cujo nome casa mantém tudo o que tem dentro; senão, só os descendentes que casam.
function podar(no, q) {
  if (ehFolha(no)) return semAcento(no.rotulo).includes(q) ? no : null;
  if (semAcento(no.rotulo).includes(q)) return no;
  const filhos = no.filhos.map(f => podar(f, q)).filter(Boolean);
  return filhos.length ? { ...no, filhos } : null;
}

// Lista composta em árvore (qualquer profundidade): seleção múltipla, marcação parcial e busca.
// paisSelecionaveis=false: só as folhas têm caixa de seleção; o nível de cima só agrupa (abre e fecha) e mostra quantas folhas estão marcadas.
function ListaComposta({ arvore, valor, aoMudar, placeholder, paisSelecionaveis = true }) {
  const [busca, definirBusca] = useState(''), [abertos, definirAbertos] = useState({}), campo = useRef(null);
  useEffect(() => { campo.current?.focus(); }, []);
  const q = semAcento(busca.trim()), marcados = useMemo(() => new Set(valor), [valor]);
  const visiveis = useMemo(() => q ? arvore.map(n => podar(n, q)).filter(Boolean) : arvore, [arvore, q]);
  const alternar = ids => { const todos = ids.every(x => marcados.has(x)); aoMudar(todos ? valor.filter(x => !ids.includes(x)) : [...new Set([...valor, ...ids])]); };
  const desenhar = (no, caminho) => {
    if (ehFolha(no)) return <label key={no.id} title={no.rotulo}><input type="checkbox" checked={marcados.has(no.id)} onChange={() => alternar([no.id])}/><span>{no.rotulo}</span></label>;
    const chave = caminho + '/' + no.rotulo, aberto = q ? true : !!abertos[chave];
    const todas = folhasDe(no).map(x => x.id), n = todas.filter(x => marcados.has(x)).length;
    const total = q ? todas.length : folhasDe(arvoreCompleta.get(chave) || no).length;
    return <div key={chave} className="bi-est-tipo">
      <div className="bi-est-tipo-linha">
        <button type="button" className={'bi-est-seta' + (aberto ? ' aberta' : '')} aria-expanded={aberto} aria-label={(aberto ? 'Recolher ' : 'Expandir ') + no.rotulo}
          onClick={() => definirAbertos(a => ({ ...a, [chave]: !aberto }))}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6z"/></svg></button>
        {paisSelecionaveis
          ? <CaixaTipo titulo={no.rotulo} marcada={n === todas.length} parcial={n > 0} aoAlternar={() => alternar(todas)}>
            <span className="bi-est-nome">{no.rotulo}</span><span className="bi-est-conta">{n ? `${n}/` : ''}{total}</span></CaixaTipo>
          : <button type="button" className="bi-est-tipo-rotulo bi-est-grupo" title={no.rotulo} onClick={() => definirAbertos(a => ({ ...a, [chave]: !aberto }))}>
            <span className="bi-est-nome">{no.rotulo}</span><span className="bi-est-conta">{n ? `${n}/` : ''}{total}</span></button>}
      </div>
      {aberto && <div className="bi-est-filhos">{no.filhos.map(f => desenhar(f, chave))}</div>}
    </div>;
  };
  // Totais de cada nó na árvore inteira (a contagem não encolhe com a busca).
  const arvoreCompleta = useMemo(() => { const m = new Map(); const ir = (nos, c) => nos.forEach(n => { if (!ehFolha(n)) { const k = c + '/' + n.rotulo; m.set(k, n); ir(n.filhos, k); } }); ir(arvore, ''); return m; }, [arvore]);
  return <>
    <input ref={campo} type="search" className="bi-opcoes-busca" placeholder={placeholder} aria-label={placeholder} autoComplete="off" value={busca} onChange={e => definirBusca(e.target.value)}/>
    <div className="bi-est-lista">
      {visiveis.length ? visiveis.map(n => desenhar(n, '')) : <p className="bi-opcoes-vazio">Nenhum resultado.</p>}
    </div>
    <div className="bi-est-rodape"><button type="button" disabled={!valor.length} onClick={() => aoMudar([])}>Limpar seleção</button></div>
  </>;
}

// Cabeçalho de cada lado do Comparativo: rótulo + contador, resumo da seleção e botão de filtro. Aberto, o filtro cobre o cartão (posição absoluta, sem mexer no layout).
export function CartaoEstabelecimento({ nome, quantidade, pares, valor, aoMudar, lado }) {
  const [aberto, abrir] = useState(false), raiz = useRef(null), botao = useRef(null);
  const grupos = useMemo(() => construirArvore(pares.map(([id, tipo, texto]) => ({ id, texto: texto ?? id, caminho: [tipo] }))), [pares]);
  useEffect(() => {
    if (!aberto) return;
    const fora = e => { if (!raiz.current?.contains(e.target)) abrir(false); };
    const tecla = e => { if (e.key === 'Escape') { abrir(false); botao.current?.focus(); } };
    document.addEventListener('pointerdown', fora); document.addEventListener('keydown', tecla);
    return () => { document.removeEventListener('pointerdown', fora); document.removeEventListener('keydown', tecla); };
  }, [aberto]);
  const total = quantidade == null ? '' : `${Number(quantidade).toLocaleString('pt-BR')} ${Number(quantidade) === 1 ? 'estabelecimento' : 'estabelecimentos'}`;
  return <div ref={raiz} className={'bi-box bi-comparativo-rotulo bi-lado-' + lado}>
    {total && <div className="bi-cmp-rotulos"><span>{total}</span></div>}
    <strong>{resumoSelecao(valor, grupos)}</strong>
    <button ref={botao} type="button" className={'bi-cmp-filtro' + (valor.length ? ' ativo' : '')} aria-expanded={aberto} aria-label={'Filtrar ' + nome} title={'Filtrar ' + nome} onClick={() => abrir(a => !a)}>
      <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 5h16l-6.5 7.5V19l-3-1.8v-4.7z"/></svg>
    </button>
    {aberto && <div className="bi-cmp-dropdown" role="dialog" aria-label={'Filtro de ' + nome}>
      <div className="bi-cmp-dropdown-topo"><button type="button" aria-label="Fechar filtro" onClick={() => abrir(false)}>×</button></div>
      <ListaComposta arvore={grupos} valor={valor} aoMudar={aoMudar} placeholder="Buscar tipo ou estabelecimento…"/>
    </div>}
  </div>;
}

// Posição de uma lista flutuante (position: fixed) presa a `ref`: abre embaixo e, se faltar espaço, para cima. Acompanha rolagem e redimensionamento.
// Serve a listas dentro de contêineres com rolagem (modal), que cortariam uma lista absoluta.
export function useFlutuante(ativo, ref) {
  const [pos, definirPos] = useState(null);
  useLayoutEffect(() => {
    if (!ativo) { definirPos(null); return; }
    const ajustar = () => {
      const r = ref.current.getBoundingClientRect(), abaixo = innerHeight - r.bottom - 12, acima = r.top - 12, p = abaixo >= 280 || abaixo >= acima;
      definirPos({ left: r.left, width: r.width, ...(p ? { top: r.bottom + 3 } : { bottom: innerHeight - r.top + 3 }), maxHeight: Math.max(160, p ? abaixo : acima) });
    };
    ajustar();
    addEventListener('resize', ajustar); addEventListener('scroll', ajustar, true);
    return () => { removeEventListener('resize', ajustar); removeEventListener('scroll', ajustar, true); };
  }, [ativo]);
  return pos;
}

// Filtro em árvore dos painéis de filtro (Tipo de unidade › Estabelecimento, Grupo › Subgrupo › Procedimento): botão que mostra o resumo da seleção e abre a lista por cima, sem mudar a altura do painel.
// opcoes: [id, texto, nível 1, nível 2…] como vêm das consultas de opções. A seleção guarda os ids das folhas; marcar um nível marca tudo o que há dentro dele.
// Props opcionais: resumoDe(valor) = texto do botão com seleção (padrão: resumo por nível); ordenar=false mantém a ordem das opções; paisSelecionaveis=false (ver ListaComposta); vazio = texto do botão sem seleção.
export function SeletorHierarquico({ opcoes, valor, aoMudar, placeholder = 'Buscar…', ordenar = true, paisSelecionaveis = true, vazio = 'Todos', resumoDe, id, ariaLabel, flutuante = false }) {
  const [aberto, abrir] = useState(false), raiz = useRef(null), painel = useRef(null);
  const pos = useFlutuante(aberto && flutuante, raiz);
  const arvore = useMemo(() => arvoreDasOpcoes(opcoes, ordenar), [opcoes, ordenar]);
  useEffect(() => {
    if (!aberto) return;
    const fora = e => { if (!raiz.current?.contains(e.target) && !painel.current?.contains(e.target)) abrir(false); };
    const tecla = e => { if (e.key === 'Escape') { e.stopPropagation(); abrir(false); } };
    document.addEventListener('pointerdown', fora); document.addEventListener('keydown', tecla, true);
    return () => { document.removeEventListener('pointerdown', fora); document.removeEventListener('keydown', tecla, true); };
  }, [aberto]);
  const resumo = (valor.length && resumoDe?.(valor)) || resumoSelecao(valor, arvore, vazio);
  return <div ref={raiz} className="bi-est-seletor">
    <button type="button" id={id} aria-label={ariaLabel} className="bi-est-botao" aria-expanded={aberto} title={resumo} onClick={() => abrir(a => !a)}><span>{resumo}</span></button>
    {aberto && (() => {
      const lista = <ListaComposta arvore={arvore} valor={valor} aoMudar={aoMudar} placeholder={placeholder} paisSelecionaveis={paisSelecionaveis}/>;
      if (!flutuante) return <div className="bi-est-painel">{lista}</div>;
      return pos && createPortal(<div ref={painel} className="bi-est-painel bi-est-flutuante" style={pos}>{lista}</div>, raiz.current.closest('.bi') || document.body);
    })()}
  </div>;
}
