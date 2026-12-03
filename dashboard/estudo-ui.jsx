import React, { useMemo, useState } from 'react';
import { Grafico, fmt } from './graficos.jsx';
import { Tabela } from './ui.jsx';

// Abas de uma página (botões que alternam telas, como os bookmarks do Power BI): opcoes = [[id, rótulo]].
export function Abas({ rotulo, opcoes, valor, aoMudar }) {
  return <div className="bi-abas" role="tablist" aria-label={rotulo}>
    {opcoes.map(([id, texto]) => <button key={id} type="button" role="tab" className={'btn' + (valor === id ? ' atual' : '')} aria-selected={valor === id} onClick={() => aoMudar(id)}>{texto}</button>)}
  </div>;
}

// Soma os campos numéricos de um grupo de linhas; o campo `codigo` fica com o menor valor (MIN).
function agregar(linhas) {
  const ag = {}, codigos = new Set();
  for (const l of linhas) for (const [k, v] of Object.entries(l)) {
    if (typeof v === 'number') ag[k] = (ag[k] ?? 0) + v;
    else if (k === 'codigo' && v != null) codigos.add(String(v));
  }
  // Código do grupo: o do único item, ou "vários" (SELECTEDVALUE(..., "vários")).
  if (codigos.size) ag.codigo = codigos.size === 1 ? [...codigos][0] : 'vários';
  return ag;
}
const por = (linhas, campo) => {
  const mapa = new Map();
  for (const l of linhas) { const k = l[campo]; if (!mapa.has(k)) mapa.set(k, []); mapa.get(k).push(l); }
  return mapa;
};

// Barras com hierarquia e "descer um nível" (Grupo › Subgrupo › Procedimento, Tipo de unidade › Estabelecimento…).
// linhas: objetos com os campos de `niveis` (texto) e medidas numéricas. medida(ag) → valor do nível; dica(ag) → linhas do tooltip.
// No último nível, o clique vira filtro cruzado: aoFolha(item, { multiplo }); idFolha(nome, trilha) dá o id do item; selecionados ficam em evidência.
export function Hierarquia({ titulo, subtitulo, linhas, niveis, medida = ag => ag.valor, dica, unidade, ordem = 'desc', classe = 'bi-g-alto bi-full', mensagemVazia, permitirZero = false, aoFolha, idFolha, selecionados }) {
  const [trilha, definirTrilha] = useState([]);
  const nivel = Math.min(trilha.length, niveis.length - 1);
  const itens = useMemo(() => {
    let atuais = linhas;
    trilha.forEach((nome, i) => { atuais = atuais.filter(l => l[niveis[i]] === nome); });
    const grupos = [...por(atuais, niveis[nivel])].map(([nome, ls]) => {
      const ag = agregar(ls), valor = medida(ag);
      const id = nivel === niveis.length - 1 && idFolha ? idFolha(String(nome), trilha) : String(nome);
      return { id, nome: String(nome), valor: valor == null || !Number.isFinite(valor) ? null : valor, dica: dica?.(ag, [...trilha, String(nome)]) };
    }).filter(x => x.valor != null && (x.valor !== 0 || permitirZero));
    if (ordem === 'nome') return grupos.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    const sinal = ordem === 'asc' ? 1 : -1;
    return grupos.sort((a, b) => sinal * (a.valor - b.valor) || a.nome.localeCompare(b.nome, 'pt-BR'));
  }, [linhas, trilha, niveis, nivel]);
  const caminho = trilha.length ? trilha.join(' › ') : '';
  const ultimo = nivel === niveis.length - 1;
  const descer = (item, opcoes) => { if (!ultimo) definirTrilha(t => [...t, item.nome]); else aoFolha?.(item, opcoes); };
  return <Grafico titulos={[titulo]} subtitulo={[subtitulo, caminho].filter(Boolean).join(' · ') || (niveis.length > 1 ? 'Clique em uma barra para detalhar o próximo nível.' : '')} selecionados={ultimo ? selecionados : undefined}
    tipo="serie" serie={{ forma: 'barra', legenda: false }} unidadeFixa={unidade} alternavel={false} classe={classe}
    itens={itens} selecionar={descer} voltar={trilha.length ? () => definirTrilha(t => t.slice(0, -1)) : undefined}
    mensagemVazia={mensagemVazia}/>;
}

// Árvore de decomposição: níveis aninhados, ordenados pelo valor (maior primeiro). texto(ag, total) → texto à direita do nome.
export function Arvore({ titulo, subtitulo, linhas, niveis, medida = ag => ag.valor, texto, vazio = 'Sem dados para os filtros selecionados.', rotuloRaiz }) {
  const total = useMemo(() => medida(agregar(linhas)), [linhas]);
  return <section className="bi-box bi-arvore"><div className="bi-chart-head"><div><h2>{titulo}</h2>{subtitulo && <p>{subtitulo}</p>}</div></div>
    {linhas.length ? <ul className="bi-arvore-lista"><li className="bi-arvore-raiz"><span>{rotuloRaiz || 'Total'}</span><b>{texto(agregar(linhas), total)}</b></li>
      <Nodos linhas={linhas} niveis={niveis} nivel={0} medida={medida} texto={texto} total={total}/></ul>
      : <p className="bi-empty">{vazio}</p>}
  </section>;
}
function Nodos({ linhas, niveis, nivel, medida, texto, total }) {
  const grupos = useMemo(() => [...por(linhas, niveis[nivel])].map(([nome, ls]) => ({ nome, ls, ag: agregar(ls) }))
    .map(g => ({ ...g, valor: medida(g.ag) })).filter(g => g.valor != null).sort((a, b) => (b.valor ?? -Infinity) - (a.valor ?? -Infinity) || String(a.nome).localeCompare(String(b.nome), 'pt-BR')), [linhas, nivel]);
  return <>{grupos.map(g => <Nodo key={String(g.nome)} g={g} niveis={niveis} nivel={nivel} medida={medida} texto={texto} total={total}/>)}</>;
}
function Nodo({ g, niveis, nivel, medida, texto, total }) {
  const [aberto, abrir] = useState(false);
  const folha = nivel >= niveis.length - 1;
  const rotulo = <><span className="bi-arvore-nome">{String(g.nome)}</span><b>{texto(g.ag, total)}</b></>;
  if (folha) return <li className="bi-arvore-folha"><div className="bi-arvore-linha">{rotulo}</div></li>;
  return <li><details open={aberto} onToggle={e => abrir(e.currentTarget.open)}><summary className="bi-arvore-linha">{rotulo}</summary>
    {aberto && <ul><Nodos linhas={g.ls} niveis={niveis} nivel={nivel + 1} medida={medida} texto={texto} total={total}/></ul>}</details></li>;
}

// Texto das árvores: valor e participação no total.
export const percentual = (valor, total) => total ? (100 * valor / total).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%' : '';
export { fmt };

// Tabela com muitas linhas: mostra de 200 em 200.
export function TabelaLonga({ colunas, linhas, vazio, classe = '', passo = 200 }) {
  const [ate, definirAte] = useState(passo);
  const visiveis = linhas.slice(0, ate);
  return <>
    <Tabela colunas={colunas} linhas={visiveis} vazio={vazio} classe={classe}/>
    {linhas.length > passo && <div className="bi-tabela-mais"><span>Mostrando {Math.min(ate, linhas.length).toLocaleString('pt-BR')} de {linhas.length.toLocaleString('pt-BR')} linhas</span>
      {ate < linhas.length && <button className="btn" onClick={() => definirAte(a => a + passo)}>Mostrar mais</button>}</div>}
  </>;
}

// Agregado das linhas que passam por um caminho de nomes (um por nível, do primeiro ao n-ésimo).
export function agregadoDoCaminho(linhas, niveis, caminho) {
  let atuais = linhas;
  caminho.forEach((nome, i) => { atuais = atuais.filter(l => String(l[niveis[i]]) === nome); });
  return atuais.length ? agregar(atuais) : null;
}
