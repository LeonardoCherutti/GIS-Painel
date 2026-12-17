import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { compactarTextoMoeda } from './graficos.jsx';

export const mes = competencia => typeof competencia === 'string' && competencia.length >= 6 ? competencia.slice(4) + '/' + competencia.slice(0, 4) : '—';
export const alternar = (itens, id) => itens.includes(id) ? itens.filter(x => x !== id) : [...itens, id];

// Botões de ação do painel (filtros, menu de páginas) ficam no cabeçalho do site, ao lado do botão de tema.
export function AcoesTopo({ children }) {
  const alvo = typeof document !== 'undefined' && document.getElementById('acoes-topo');
  return alvo ? createPortal(children, alvo) : <>{children}</>;
}

const semAcento = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const textoDoNo = no => no == null || typeof no === 'boolean' ? '' : typeof no === 'string' || typeof no === 'number' ? String(no) : Array.isArray(no) ? no.map(textoDoNo).join(' ') : textoDoNo(no.props?.children);

// Lista suspensa (details): a lista abre por cima do conteúdo (posição absoluta, sem mexer na altura do que há em volta)
// e traz um campo de busca que filtra as opções (children) enquanto se digita.
export function Menu({ titulo, resumo, children }) {
  const ref = useRef(null), busca = useRef(null), [consulta, definirConsulta] = useState('');
  function aoAbrir() {
    if (!ref.current?.open) { definirConsulta(''); return; }
    ref.current.closest('.bi').querySelectorAll('details.bi-select[open]').forEach(outro => {
      if (outro !== ref.current) outro.open = false;
    });
    busca.current?.focus();
  }
  useEffect(() => {
    const fecharFora = e => {
      if (ref.current?.open && !ref.current.contains(e.target)) ref.current.open = false;
    };
    document.addEventListener('pointerdown', fecharFora);
    return () => document.removeEventListener('pointerdown', fecharFora);
  }, []);
  const q = semAcento(consulta.trim());
  const itens = React.Children.toArray(children), visiveis = (q ? itens.filter(c => semAcento(textoDoNo(c)).includes(q)) : itens).map(c => React.isValidElement(c) && c.props.title == null && c.type === 'label' ? React.cloneElement(c, { title: textoDoNo(c) }) : c);
  return <details ref={ref} className="bi-select" onToggle={aoAbrir} onKeyDown={e => {
    if (e.key === 'Escape') {
      ref.current.open = false;
      ref.current.querySelector('summary').focus();
    }
  }}>
    <summary>{titulo}{resumo && <b>{resumo}</b>}</summary>
    <div className="bi-opcoes">
      <input ref={busca} type="search" className="bi-opcoes-busca" placeholder="Buscar…" aria-label="Buscar nas opções" autoComplete="off" value={consulta} onChange={e => definirConsulta(e.target.value)}/>
      <div className="bi-opcoes-lista">{visiveis.length ? visiveis : <p className="bi-opcoes-vazio">Nenhuma opção encontrada.</p>}</div>
    </div>
  </details>;
}

// Segmentador suspenso de seleção múltipla: lista vazia = tudo.
export function Seletor({ titulo, opcoes = [], valor, aoMudar }) {
  return <div className="bi-campo"><span>{titulo}</span>
    <Menu titulo={valor.length ? valor.length + ' selecionado(s)' : 'Todos'}>
      {opcoes.map(([id, texto]) => <label key={id}><input type="checkbox" checked={valor.includes(id)} onChange={() => {}} onClick={ev => aoMudar(ev.ctrlKey || ev.metaKey ? alternar(valor, id) : valor.length === 1 && valor[0] === id ? [] : [id])}/>{texto}</label>)}
    </Menu>
  </div>;
}

// Cartões: [rótulo, texto, tom?]. Valor em cima e título embaixo, centralizados.
// Valor ausente aparece como "(Em branco)". tom: 'alerta' | 'atencao' | 'ok' colore o cartão.
export function Cartoes({ itens, classe = '' }) {
  // Valores em reais a partir de R$ 10.000 aparecem compactos (R$ 10 mil, R$ 1,1Mi).
  // Quarto elemento opcional: variação em % (seta e cor de alta ou baixa); quinto: nota em texto (ex.: meta) ou { texto, grande: true } para uma nota maior (ex.: tipo de equipe), ambos em fonte pequena ao lado do valor; sexto: linha pequena abaixo do valor; sétimo: função chamada ao clicar (o cartão vira um botão).
  return <div className={'bi-cards ' + classe}>{itens.map(([rotulo, texto, tom, variacao, nota, sub, clicar], i) => <div key={i} className={'bi-box' + (tom ? ' bi-tom-' + tom : '') + (clicar ? ' bi-box-clicavel' : '')}
    {...(clicar ? { role: 'button', tabIndex: 0, onClick: clicar, onKeyDown: ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); clicar(); } } } : {})}>
    <strong>{compactarTextoMoeda(texto) ?? '(Em branco)'}{nota && <small className={'bi-variacao' + (nota.grande ? ' bi-nota-grande' : '')}>{nota.texto ?? nota}</small>}{variacao != null && Number.isFinite(variacao) && <small className={'bi-variacao ' + (variacao > 0 ? 'alta' : variacao < 0 ? 'baixa' : '')}>
      {variacao > 0 ? '▲' : variacao < 0 ? '▼' : '■'} {Math.abs(variacao).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%</small>}</strong>{sub && <small className="bi-card-sub">{sub}</small>}{rotulo && <span>{rotulo}</span>}</div>)}</div>;
}

// Título de coluna com explicação: ao passar o mouse (ou focar com o teclado) abre uma caixa junto ao título. A caixa é fixa na janela
// (e não absoluta na tabela) para não ser cortada pela rolagem da tabela.
function TituloColuna({ titulo, dica }) {
  const [pos, definirPos] = useState(null);
  if (!dica) return titulo;
  const abrir = ev => { const r = ev.currentTarget.getBoundingClientRect(); definirPos({ top: r.bottom + 6, left: Math.max(8, Math.min(r.left, window.innerWidth - 320)) }); };
  return <span className="bi-th-dica" tabIndex={0} onMouseEnter={abrir} onFocus={abrir} onMouseLeave={() => definirPos(null)} onBlur={() => definirPos(null)}>{titulo}
    {pos && <span className="bi-th-hint" role="tooltip" style={pos}>{dica}</span>}</span>;
}

// Tabela simples: colunas [campo, título, formatador?, dica?]. Valores nulos aparecem em branco; `dica` explica a coluna no título.
export function Tabela({ colunas, linhas, vazio = 'Sem registros para os filtros selecionados.', classe = '', classeCelula }) {
  if (!linhas?.length) return <div className="bi-panel-empty">{vazio}</div>;
  return <div className={'bi-table-scroll ' + classe}><table><thead><tr>{colunas.map(([campo, titulo, , dica]) => <th key={campo}>{<TituloColuna titulo={titulo} dica={dica}/>}</th>)}</tr></thead>
    <tbody>{linhas.map((linha, i) => <tr key={i}>{colunas.map(([campo, , formato]) => <td key={campo} className={classeCelula?.(campo, linha)}>
      {linha[campo] == null ? '' : formato ? formato(linha[campo], linha) : linha[campo]}</td>)}</tr>)}</tbody></table></div>;
}
