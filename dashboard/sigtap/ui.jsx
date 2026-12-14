// Componentes compartilhados das telas do módulo SIGTAP: acesso aos dados com estados de carregamento/erro/vazio,
// links entre telas, busca com sugestões, tabelas com links e seções. O visual usa as classes do painel (style.css) e os tokens do catálogo.
import React, { createContext, useContext, useEffect, useId, useRef, useState } from 'react';
import { moeda, formatarCodigo, formatarCid, COMPLEXIDADE } from './regras.js';

// fonte: executor do motor (data.js); versao: linha de sigtap_versao (competência, arquivo, fontes).
export const Contexto = createContext(null);
export const useSigtap = () => useContext(Contexto);

// Rotas: #/sigtap/<tela>/<parâmetro>[/<parâmetro>]
export const rota = (...partes) => '#/sigtap' + partes.filter(p => p != null && p !== '').map(p => '/' + encodeURIComponent(p)).join('');
export const irPara = (...partes) => { location.hash = rota(...partes); };

// Executa um conjunto de consultas ({ nome: { sql, parametros } }) quando `chave` muda. Mantém o resultado anterior enquanto o novo carrega.
export function useDados(fabrica, chave, ativo = true) {
  const { fonte } = useSigtap();
  const [estado, definir] = useState({ dados: null, erro: '', carregando: ativo });
  useEffect(() => {
    if (!ativo) { definir({ dados: null, erro: '', carregando: false }); return; }
    let vivo = true;
    definir(e => ({ ...e, carregando: true, erro: '' }));
    (async () => {
      const resultado = {};
      for (const [nome, c] of Object.entries(fabrica())) resultado[nome] = await fonte.con.executar(c);
      return resultado;
    })().then(dados => { if (vivo) definir({ dados, erro: '', carregando: false }); })
      .catch(e => { if (vivo) definir({ dados: null, erro: e.message || String(e), carregando: false }); });
    return () => { vivo = false; };
  }, [fonte, chave, ativo]);
  return estado;
}

export function useAdiado(valor, ms = 220) {
  const [v, definir] = useState(valor);
  useEffect(() => { const t = setTimeout(() => definir(valor), ms); return () => clearTimeout(t); }, [valor, ms]);
  return v;
}

// Estados de carregamento, erro e ausência de resultado: nenhuma tela mostra dado fictício no lugar deles.
export function Estado({ carregando, erro, vazio, textoVazio = 'Nenhum resultado.', children }) {
  if (erro) return <div className="sg-estado sg-erro" role="alert">Não foi possível consultar a tabela: {erro}</div>;
  if (carregando && !children) return <div className="sg-estado" role="status">Consultando a tabela SIGTAP…</div>;
  if (vazio) return <div className="bi-panel-empty">{textoVazio}</div>;
  return <div aria-busy={carregando || undefined} className={'sg-estado-corpo' + (carregando ? ' sg-atualizando' : '')}>{children}</div>;
}

export const Codigo = ({ c, tela = 'procedimento' }) => <a className="sg-codigo" href={rota(tela, c)}>{tela === 'cid' ? formatarCid(c) : formatarCodigo(c)}</a>;
export const Valor = ({ c, forte }) => <span className={'sg-valor' + (c == null ? ' sg-sem' : '') + (forte ? ' sg-forte' : '')}>{moeda(c)}</span>;
export const Etiqueta = ({ tom = '', children, titulo }) => <span className={'sg-etiqueta' + (tom ? ' sg-' + tom : '')} title={titulo}>{children}</span>;
export const complexidade = tp => COMPLEXIDADE[tp] ?? (tp == null ? '—' : tp);

export function Secao({ titulo, contagem, ajuda, acoes, children, id, classe = '' }) {
  return <section className={'bi-box sg-secao ' + classe} id={id}>
    <div className="sg-secao-topo"><h2>{titulo}{contagem != null && <span className="sg-contagem">{contagem}</span>}</h2>{acoes}</div>
    {ajuda && <p className="sg-ajuda">{ajuda}</p>}
    {children}
  </section>;
}

// Tabela com conteúdo livre por célula (links, valores). colunas: [{ campo, titulo, render?, num? }]. Desenha `passo` linhas por vez.
export function Grade({ colunas, linhas, vazio = 'Nenhum registro.', passo = 150, chave = (l, i) => i, classe = '' }) {
  const [limite, definirLimite] = useState(passo);
  useEffect(() => definirLimite(passo), [linhas, passo]);
  if (!linhas?.length) return <div className="bi-panel-empty">{vazio}</div>;
  return <>
    <div className={'bi-table-scroll sg-grade ' + classe}><table>
      <thead><tr>{colunas.map(c => <th key={c.campo} className={c.num ? 'sg-num' : ''} scope="col">{c.titulo}</th>)}</tr></thead>
      <tbody>{linhas.slice(0, limite).map((l, i) => <tr key={chave(l, i)}>{colunas.map(c => <td key={c.campo} className={c.num ? 'sg-num' : ''} data-rotulo={c.titulo}>
        {c.render ? c.render(l) : l[c.campo] ?? '—'}</td>)}</tr>)}</tbody>
    </table></div>
    {linhas.length > limite && <div className="sg-mais"><span>{limite} de {linhas.length.toLocaleString('pt-BR')}</span>
      <button type="button" className="btn" onClick={() => definirLimite(l => l + passo)}>Mostrar mais</button></div>}
  </>;
}

// Abas dentro de uma tela (ex.: seções do detalhamento). opcoes: [[id, rótulo, contagem?]]
export function Abas({ opcoes, valor, aoMudar, rotulo }) {
  return <div className="sg-abas" role="tablist" aria-label={rotulo}>
    {opcoes.map(([id, texto, n]) => <button key={id} type="button" role="tab" aria-selected={valor === id} className={valor === id ? 'atual' : ''}
      onClick={() => aoMudar(id)}>{texto}{n != null && <span className="sg-contagem">{n}</span>}</button>)}
  </div>;
}

// Campo de busca com sugestões enquanto se digita. buscar(texto) → consultas; sugestoes(dados) → [{ grupo, itens: [{ id, href, titulo, detalhe }] }].
export function BuscaComSugestoes({ rotulo, placeholder, valorInicial = '', buscar, sugestoes, aoEnviar, autoFocus, minimo = 2 }) {
  const [texto, definirTexto] = useState(valorInicial), [aberto, abrir] = useState(false), [ativo, definirAtivo] = useState(-1);
  const adiado = useAdiado(texto.trim()), id = useId(), caixa = useRef(null);
  const pronto = adiado.length >= minimo;
  const { dados, carregando, erro } = useDados(() => buscar(adiado), adiado, pronto);
  const grupos = pronto && dados ? sugestoes(dados).filter(g => g.itens.length) : [];
  const planos = grupos.flatMap(g => g.itens);
  useEffect(() => { definirAtivo(-1); }, [adiado]);
  useEffect(() => {
    const fora = e => { if (!caixa.current?.contains(e.target)) abrir(false); };
    document.addEventListener('pointerdown', fora);
    return () => document.removeEventListener('pointerdown', fora);
  }, []);
  const tecla = e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); abrir(true); definirAtivo(a => Math.min(a + 1, planos.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); definirAtivo(a => Math.max(a - 1, -1)); }
    else if (e.key === 'Escape') abrir(false);
    else if (e.key === 'Enter') {
      e.preventDefault();
      if (ativo >= 0 && planos[ativo]) { location.hash = planos[ativo].href; abrir(false); }
      else if (aoEnviar) { aoEnviar(texto.trim()); abrir(false); }
    }
  };
  let indice = -1;
  return <div className="sg-busca" ref={caixa}>
    <label className="sg-busca-campo">
      <span className="sg-visualmente-oculto">{rotulo}</span>
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
      <input type="search" value={texto} placeholder={placeholder} autoFocus={autoFocus} autoComplete="off" role="combobox" aria-expanded={aberto && planos.length > 0}
        aria-controls={id} aria-activedescendant={ativo >= 0 ? id + '-' + ativo : undefined}
        onChange={e => { definirTexto(e.target.value); abrir(true); }} onFocus={() => abrir(true)} onKeyDown={tecla}/>
      {carregando && pronto && <span className="sg-girando" aria-hidden="true"/>}
    </label>
    {aberto && pronto && <div className="sg-sugestoes" id={id} role="listbox">
      {erro ? <p className="sg-erro">{erro}</p> : !grupos.length ? (!carregando && <p className="sg-sugestoes-vazio">Nada encontrado para “{adiado}”.</p>)
        : grupos.map(g => <div key={g.grupo} className="sg-sugestoes-grupo"><div className="sg-sugestoes-titulo">{g.grupo}</div>
          {g.itens.map(item => { indice++; const i = indice; return <a key={item.id} id={id + '-' + i} role="option" aria-selected={ativo === i}
            className={ativo === i ? 'ativo' : ''} href={item.href} onClick={() => abrir(false)}>
            <span className="sg-sug-titulo">{item.titulo}</span>{item.detalhe && <span className="sg-sug-detalhe">{item.detalhe}</span>}</a>; })}
        </div>)}
    </div>}
  </div>;
}

// Par rótulo/valor (ficha técnica).
export const Ficha = ({ itens }) => <dl className="sg-ficha">{itens.filter(Boolean).map(([rotulo, valor, dica]) => <div key={rotulo} title={dica}>
  <dt>{rotulo}</dt><dd>{valor ?? '—'}</dd></div>)}</dl>;

export function Fonte({ classe = 'bi-credit' }) {
  const { versao } = useSigtap();
  return <p className={classe}>Fonte: Tabela Unificada do SIGTAP (DATASUS), competência {versao?.competencia ? versao.competencia.slice(4) + '/' + versao.competencia.slice(0, 4) : '—'}
    {versao?.arquivo ? ` · arquivo ${versao.arquivo}` : ''}. Valores tabelados (não são o valor efetivamente recebido pelo estabelecimento).
    Elaboração e metodologia: GIS – Gestão Inteligente em Saúde LTDA.</p>;
}
