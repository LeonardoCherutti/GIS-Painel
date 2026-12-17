import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Grafico, InfoDica, fmt } from './graficos.jsx';
import { explicacaoDoGrafico } from './explicacoes.js';
import { Tabela } from './ui.jsx';
import { Navbar } from './navbar.jsx';
import { useExtraAltura } from './altura-livre.js';

// Navegação entre níveis de uma hierarquia (ou árvore) guardada nos filtros da tela: chaves[i] guarda o nome escolhido no nível i.
// Descer filtra os outros visuais pelo item escolhido; subir tira o filtro do nível de que se saiu.
export function trilhaNoFiltro(filtros, setFiltros, chaves) {
  const trilha = [];
  for (const c of chaves) { const v = (filtros[c] || [])[0]; if (v == null) break; trilha.push(v); }
  const aoTrilha = nova => setFiltros(f => ({ ...f, ...Object.fromEntries(chaves.map((c, i) => [c, nova[i] != null ? [nova[i]] : []])) }));
  return { trilha, aoTrilha, caminho: trilha, aoCaminho: aoTrilha };
}

// Janela sobreposta (Esc, clique fora ou × fecham). BotaoModal: botão que abre a janela com o conteúdo.
export function Modal({ titulo, aoFechar, classe = '', children }) {
  useEffect(() => {
    const fechar = e => { if (e.key === 'Escape') aoFechar(); };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', fechar);
    return () => { document.body.style.overflow = overflow; document.removeEventListener('keydown', fechar); };
  }, []);
  return <div className="bi-page-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) aoFechar(); }}>
    <section className={'bi-page-modal bi-modal-largo ' + classe} role="dialog" aria-modal="true" aria-label={titulo}>
      <div className="bi-page-modal-head"><h2>{titulo}</h2><button type="button" className="bi-page-modal-close" aria-label="Fechar" onClick={aoFechar}>×</button></div>
      {children}
    </section>
  </div>;
}
export function BotaoModal({ rotulo, titulo, children }) {
  const [aberto, abrir] = useState(false);
  return <>
    <button type="button" className="btn" onClick={() => abrir(true)}>{rotulo}</button>
    {aberto && <Modal titulo={titulo || rotulo} aoFechar={() => abrir(false)}>{children}</Modal>}
  </>;
}

// Formatadores e atalhos comuns aos estudos (valor nulo vira nulo: o cartão mostra "(Em branco)").
export const n = v => v == null ? null : fmt(Number(v));
export const moeda = v => v == null ? null : fmt(Number(v), 'moeda');
export const taxa = v => v == null ? null : fmt(Number(v), 'taxa');
export const num = v => v == null ? null : Number(v);
export const um = e => e?.[0] || {};
export const dividir = (a, b) => a == null || b == null || Number(b) === 0 ? null : Number(a) / Number(b);

// Gráfico de série (colunas, barras, linhas) com as opções mais usadas dos estudos.
export const G = ({ titulo, subtitulo, itens, forma = 'coluna', unidade = '', classe = 'bi-g-medio', empilhado, rotulos, eixo2, unidade2, cor, legenda, mensagemVazia, selecionar, selecionados, controle, info, rotulosNaVariacao, serie: extra }) =>
  <Grafico titulos={[titulo]} subtitulo={subtitulo} info={info} tipo="serie" serie={{ forma, empilhado, rotulos, eixo2, unidade2, cor, legenda, rotulosNaVariacao, ...extra }} unidadeFixa={unidade} alternavel={false}
    classe={classe} itens={itens} mensagemVazia={mensagemVazia} selecionar={selecionar} selecionados={selecionados} controle={controle}/>;

// Filtro cruzado: o clique no gráfico filtra a página pela chave (Ctrl/Cmd+clique soma itens); o gráfico de origem destaca a seleção.
export const cruzamento = (filtros, cruzar) => chave => ({ selecionar: (x, o) => cruzar(chave, x.id ?? x.nome, o), selecionados: filtros[chave] });

// Mesmo fato em quantidade e em valor: um gráfico só, com o botão para alternar a medida. `qtd` e `valor` são as listas de itens de cada medida.
// tipo 'serie' (padrão) aceita as opções de G; tipo 'rosca' usa o gráfico de rosca.
export function QtdOuValor({ titulo, subtitulo, qtd, valor, inicial = 'qtd', tipo = 'serie', ...resto }) {
  const [medida, definirMedida] = useState(inicial), porValor = medida === 'valor';
  const botao = <button type="button" onClick={() => definirMedida(porValor ? 'qtd' : 'valor')}>{porValor ? 'Ver quantidade' : 'Ver valor'}</button>;
  const rotulo = titulo + (porValor ? ' (valor)' : ' (quantidade)');
  if (tipo === 'rosca') return <Grafico titulos={[rotulo]} subtitulo={subtitulo} tipo="rosca" inicial="valor" alternavel={false} unidadeFixa={porValor ? 'moeda' : ''}
    classe={resto.classe} itens={porValor ? valor : qtd} selecionar={resto.selecionar} selecionados={resto.selecionados} controle={botao}/>;
  return <G {...resto} titulo={rotulo} subtitulo={subtitulo} unidade={porValor ? 'moeda' : ''} itens={porValor ? valor : qtd} controle={botao}/>;
}

// Abas de uma página: a barra de navegação padrão, no topo da tela. opcoes = [[id, rótulo]].
export function Abas({ rotulo, opcoes, valor, aoMudar }) {
  return <Navbar rotulo={rotulo} itens={opcoes.map(([id, titulo]) => ({ id, titulo, atual: valor === id }))} aoSelecionar={aoMudar}/>;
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
// controle: botão extra no cabeçalho; medidaId: identifica a medida em uso (recalcula os itens quando muda).
// No último nível, o clique vira filtro cruzado: aoFolha(item, { multiplo }); idFolha(nome, trilha) dá o id do item; selecionados ficam em evidência.
const ROTULO_CODIGO = ['Código do grupo', 'Código do subgrupo', 'Código do procedimento'];
export function Hierarquia({ titulo, subtitulo, semSubtitulo = false, linhas, niveis, medida = ag => ag.valor, dica, unidade, ordem = 'desc', classe = 'bi-g-alto bi-full', mensagemVazia, permitirZero = false, aoFolha, idFolha, selecionados, controle, medidaId, cor, espelhado, trilha: trilhaExterna, aoTrilha, codigos }) {
  // Trilha própria, ou controlada de fora (trilha + aoTrilha): assim a navegação entre os níveis vira filtro da tela.
  const [trilhaInterna, definirInterna] = useState([]);
  const trilha = trilhaExterna ?? trilhaInterna;
  const mudarTrilha = nova => aoTrilha ? aoTrilha(nova) : definirInterna(nova);
  const nivel = Math.min(trilha.length, niveis.length - 1);
  const itens = useMemo(() => {
    let atuais = linhas;
    trilha.forEach((nome, i) => { atuais = atuais.filter(l => l[niveis[i]] === nome); });
    const grupos = [...por(atuais, niveis[nivel])].map(([nome, ls]) => {
      const ag = agregar(ls), valor = medida(ag);
      const id = nivel === niveis.length - 1 && idFolha ? idFolha(String(nome), trilha) : String(nome);
      // codigos: campo com o código de cada nível (grupo, subgrupo, procedimento); aparece na dica antes das demais linhas.
      const cods = codigos?.[nivel] ? [...new Set(ls.map(l => l[codigos[nivel]]).filter(c => c != null && c !== ''))] : [];
      const linhaCodigo = cods.length ? [ROTULO_CODIGO[nivel] + '   ' + (cods.length === 1 ? cods[0] : 'vários')] : [];
      return { id, nome: String(nome), valor: valor == null || !Number.isFinite(valor) ? null : valor, dica: [...linhaCodigo, ...(dica?.(ag, [...trilha, String(nome)]) || [])] };
    }).filter(x => x.valor != null && (x.valor !== 0 || permitirZero));
    if (ordem === 'nome') return grupos.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    const sinal = ordem === 'asc' ? 1 : -1;
    return grupos.sort((a, b) => sinal * (a.valor - b.valor) || a.nome.localeCompare(b.nome, 'pt-BR'));
  }, [linhas, trilha, niveis, nivel, medidaId]);
  const caminho = trilha.length ? trilha.join(' › ') : '';
  const ultimo = nivel === niveis.length - 1;
  const descer = (item, opcoes) => { if (!ultimo) mudarTrilha([...trilha, item.nome]); else aoFolha?.(item, opcoes); };
  return <Grafico titulos={[titulo]} subtitulo={semSubtitulo ? '' : [subtitulo, caminho].filter(Boolean).join(' · ') || (niveis.length > 1 ? 'Clique em uma barra para detalhar o próximo nível.' : '')} selecionados={ultimo ? selecionados : undefined}
    tipo="serie" serie={{ forma: 'barra', legenda: false, cor, espelhado }} unidadeFixa={unidade} alternavel={false} classe={classe}
    itens={itens} controle={controle} selecionar={descer} voltar={trilha.length ? () => mudarTrilha(trilha.slice(0, -1)) : undefined}
    mensagemVazia={mensagemVazia}/>;
}

// Árvore de decomposição: uma coluna por nível, com cabeçalho; cada nó mostra nome, valor e uma barra
// proporcional à participação no nó pai. Clicar num nó abre o próximo nível ao lado (um nó aberto por coluna), ligado por
// conectores curvos; clicar de novo fecha. Colunas longas mostram os 10 maiores e "Mostrar mais".
// O texto traz o percentual do total; a barra mostra a participação no item do nível anterior (o tooltip diz as duas).
// linhas: objetos com os campos de `niveis` (texto) e medidas numéricas. rotulos: nome de cada nível (cabeçalhos).
// medida(ag) → valor do nó (null some); texto(ag, total) → texto do valor; dica(ag) → linhas extras do tooltip do nó.
// Os nós começam folga px abaixo da linha do cabeçalho da coluna.
const ARV = { largura: 264, espaco: 72, altura: 62, vao: 8, cabecalho: 40, folga: 16, passo: 10, mais: 34, vista: 410 };

function colunasDaArvore(linhas, niveis, medida, caminho, limites, rotuloRaiz) {
  const raizAg = agregar(linhas), total = medida(raizAg);
  const colunas = [{ nivel: -1, nos: [{ nome: rotuloRaiz || 'Total', ag: raizAg, valor: total, linhas, parte: 1 }], resto: 0, escolhido: 0, centro: 0 }];
  let pai = colunas[0].nos[0];
  for (let i = 0; i < niveis.length; i++) {
    const todos = [...por(pai.linhas, niveis[i])].map(([nome, ls]) => { const ag = agregar(ls); return { nome: String(nome), ag, linhas: ls, valor: medida(ag) }; })
      .filter(g => g.valor != null && Number.isFinite(g.valor) && g.valor !== 0)
      .sort((a, b) => b.valor - a.valor || a.nome.localeCompare(b.nome, 'pt-BR'))
      .map(g => ({ ...g, parte: pai.valor ? g.valor / pai.valor : 0 }));
    if (!todos.length) break;
    const limite = limites[i] ?? ARV.passo;
    let nos = todos.slice(0, limite);
    // O nó aberto continua visível mesmo fora dos primeiros (ex.: escolhido antes de um filtro mudar a ordem).
    const aberto = todos.find(g => g.nome === caminho[i]);
    if (aberto && !nos.includes(aberto)) nos = [...nos, aberto];
    colunas.push({ nivel: i, nos, resto: todos.length - nos.length, total: todos.length, escolhido: aberto ? nos.indexOf(aberto) : -1 });
    if (!aberto) break;
    pai = aberto;
  }
  return { colunas, total };
}

// Cada coluna fica centralizada na altura da maior coluna (até ARV.vista); a coluna mais alta que isso rola sozinha, com o cabeçalho fixo.
// c.ys: posição de cada nó dentro da própria lista; c.alturaLista: altura da lista inteira; c.vista: altura visível; c.topo: onde a lista começa abaixo do cabeçalho.
function posicionar(colunas, vistaMax = ARV.vista) {
  const alturas = colunas.map(c => { const n = c.nos.length; return n * ARV.altura + (n - 1) * ARV.vao + (c.resto ? ARV.mais + ARV.vao : 0); });
  const vista = Math.min(Math.max(...alturas), vistaMax);
  colunas.forEach((c, i) => {
    c.alturaLista = alturas[i]; c.vista = Math.min(alturas[i], vista); c.topo = (vista - c.vista) / 2;
    c.ys = c.nos.map((_, k) => k * (ARV.altura + ARV.vao));
  });
  return vista;
}

export function Arvore({ titulo, subtitulo, linhas, niveis, rotulos = [], medida = ag => ag.valor, texto, dica, vazio = 'Sem dados para os filtros selecionados.', rotuloRaiz, caminho: caminhoExterno, aoCaminho }) {
  // Caminho próprio, ou controlado de fora (caminho + aoCaminho) para a navegação filtrar a tela.
  const [caminhoInterno, definirInterno] = useState([]);
  const caminho = caminhoExterno ?? caminhoInterno;
  const [limites, definirLimites] = useState({});
  const rolagem = useRef(null);
  const [rolados, definirRolados] = useState({}); // scrollTop de cada coluna (os conectores acompanham)
  const { colunas, total } = useMemo(() => colunasDaArvore(linhas, niveis, medida, caminho, limites, rotuloRaiz), [linhas, niveis, caminho, limites, rotuloRaiz]);
  const extraAltura = useExtraAltura();
  const fundo = posicionar(colunas, ARV.vista + extraAltura);
  const base = ARV.cabecalho + ARV.folga;
  // Posição vertical de um nó na área, descontando a rolagem da coluna; fora da janela da coluna → null (conector some).
  const yDe = (c, k) => { const y = c.topo + c.ys[k] + ARV.altura / 2 - (rolados[c.nivel] || 0); return y < c.topo || y > c.topo + c.vista ? null : base + y; };
  const x = i => i * (ARV.largura + ARV.espaco);
  const largura = x(colunas.length - 1) + ARV.largura;
  const altura = (ARV.cabecalho + ARV.folga) + fundo;
  // Abriu um nível novo: rola até ele.
  useEffect(() => { const el = rolagem.current; if (el) el.scrollTo({ left: el.scrollWidth, behavior: 'smooth' }); }, [colunas.length]);
  const clicar = (nivel, nome) => {
    if (nivel >= niveis.length - 1) return;
    const novo = caminho[nivel] === nome ? caminho.slice(0, nivel) : [...caminho.slice(0, nivel), nome];
    if (aoCaminho) aoCaminho(novo); else definirInterno(novo);
    definirLimites(l => Object.fromEntries(Object.entries(l).filter(([k]) => Number(k) <= nivel)));
  };
  const mais = nivel => definirLimites(l => ({ ...l, [nivel]: (l[nivel] ?? ARV.passo) + ARV.passo }));
  const conectores = [];
  colunas.forEach((c, i) => {
    const prox = colunas[i + 1];
    if (!prox || c.escolhido < 0) return;
    const x1 = x(i) + ARV.largura, y1 = yDe(c, c.escolhido), x2 = x(i + 1), meio = (x1 + x2) / 2;
    if (y1 == null) return;
    prox.ys.forEach((_, j) => {
      const y2 = yDe(prox, j);
      if (y2 == null) return;
      conectores.push(<path key={i + '-' + j} d={`M${x1} ${y1}C${meio} ${y1} ${meio} ${y2} ${x2} ${y2}`} className={j === prox.escolhido ? 'ativo' : ''}/>);
    });
  });
  return <section className="bi-box bi-arvore"><div className="bi-chart-head"><div><h2>{titulo}<InfoDica info={explicacaoDoGrafico(titulo, titulo)}/></h2>{subtitulo && <p>{subtitulo}</p>}</div></div>
    {!linhas.length || total == null ? <p className="bi-empty">{vazio}</p> :
      <div className="bi-decomp" ref={rolagem}>
        <div className="bi-decomp-area" style={{ width: largura, height: altura }}>
          <svg className="bi-decomp-linhas" width={largura} height={altura} aria-hidden="true">{conectores}</svg>
          {colunas.map((c, i) => {
            const folha = c.nivel >= niveis.length - 1;
            return <div className="bi-decomp-coluna" key={c.nivel + '|' + (caminho.slice(0, Math.max(0, c.nivel)).join('›'))} style={{ left: x(i), width: ARV.largura }}>
              <div className="bi-decomp-cab" style={{ height: ARV.cabecalho }}>
                <strong>{c.nivel < 0 ? 'Total' : (rotulos[c.nivel] || niveis[c.nivel])}</strong>
                {c.nivel >= 0 && <span>{c.total.toLocaleString('pt-BR')} {c.total === 1 ? 'item' : 'itens'}</span>}
              </div>
              <div className="bi-decomp-lista" style={{ top: base + c.topo, height: c.vista }} onScroll={ev => { const t = ev.currentTarget.scrollTop; definirRolados(r => r[c.nivel] === t ? r : { ...r, [c.nivel]: t }); }}>
              <div style={{ position: 'relative', height: c.alturaLista }}>
              {c.nos.map((no, j) => {
                const aberto = j === c.escolhido && c.nivel >= 0, raiz = c.nivel < 0;
                const conteudo = <>
                  <span className="bi-decomp-nome">{no.nome}</span>
                  <span className="bi-decomp-valor">{texto(no.ag, total)}</span>
                  <span className="bi-decomp-barra"><i style={{ width: Math.max(0, Math.min(1, no.parte)) * 100 + '%' }}/></span>
                </>;
                const estilo = { top: c.ys[j], height: ARV.altura };
                const ajuda = [no.nome, texto(no.ag, total), raiz ? '' : percentual(no.valor, colunas[i - 1].nos[colunas[i - 1].escolhido]?.valor) + ' do item anterior', ...(dica?.(no.ag) || []), raiz || folha ? '' : aberto ? 'Clique para fechar este nível.' : 'Clique para detalhar por ' + (rotulos[c.nivel + 1] || 'próximo nível').toLowerCase() + '.'].filter(Boolean).join(String.fromCharCode(10));
                const classe = 'bi-decomp-no' + (aberto ? ' aberto' : '') + (raiz ? ' raiz' : '') + (folha ? ' folha' : '');
                return raiz || folha ? <div key={no.nome} className={classe} style={estilo} title={ajuda}>{conteudo}</div>
                  : <button key={no.nome} type="button" className={classe} style={estilo} aria-expanded={aberto}
                    title={ajuda} onClick={() => clicar(c.nivel, no.nome)}>{conteudo}</button>;
              })}
              {c.resto > 0 && <button type="button" className="btn bi-decomp-mais" style={{ top: c.ys.at(-1) + ARV.altura + ARV.vao, height: ARV.mais }}
                onClick={() => mais(c.nivel)}>Mostrar mais ({c.resto.toLocaleString('pt-BR')})</button>}
              </div></div>
            </div>;
          })}
        </div>
      </div>}
  </section>;
}

// Texto das árvores: valor e participação no total.
export const percentual = (valor, total) => total ? (100 * valor / total).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%' : '';
export { fmt };

// Agregado das linhas que passam por um caminho de nomes (um por nível, do primeiro ao n-ésimo).
export function agregadoDoCaminho(linhas, niveis, caminho) {
  let atuais = linhas;
  caminho.forEach((nome, i) => { atuais = atuais.filter(l => String(l[niveis[i]]) === nome); });
  return atuais.length ? agregar(atuais) : null;
}
