import React, { useEffect, useRef } from 'react';
import { compactarTextoMoeda } from './graficos.jsx';

export const mes = competencia => typeof competencia === 'string' && competencia.length >= 6 ? competencia.slice(4) + '/' + competencia.slice(0, 4) : '—';
export const alternar = (itens, id) => itens.includes(id) ? itens.filter(x => x !== id) : [...itens, id];

export function Menu({ titulo, resumo, children }) {
  const ref = useRef(null);
  function aoAbrir() {
    if (!ref.current?.open) return;
    ref.current.closest('.bi').querySelectorAll('details.bi-select[open]').forEach(outro => {
      if (outro !== ref.current) outro.open = false;
    });
  }
  useEffect(() => {
    const fecharFora = e => {
      if (ref.current?.open && !ref.current.contains(e.target)) ref.current.open = false;
    };
    document.addEventListener('pointerdown', fecharFora);
    return () => document.removeEventListener('pointerdown', fecharFora);
  }, []);
  return <details ref={ref} className="bi-select" onToggle={aoAbrir} onKeyDown={e => {
    if (e.key === 'Escape') {
      ref.current.open = false;
      ref.current.querySelector('summary').focus();
    }
  }}>
    <summary>{titulo}{resumo && <b>{resumo}</b>}</summary>
    <div className="bi-opcoes">{children}</div>
  </details>;
}

// Segmentador suspenso de seleção múltipla: lista vazia = tudo.
export function Seletor({ titulo, opcoes = [], valor, aoMudar }) {
  return <div className="bi-campo"><span>{titulo}</span>
    <Menu titulo={valor.length ? valor.length + ' selecionado(s)' : 'Todos'}>
      {opcoes.map(([id, texto]) => <label key={id}><input type="checkbox" checked={valor.includes(id)} onChange={() => aoMudar(alternar(valor, id))}/>{texto}</label>)}
    </Menu>
  </div>;
}

// Cartões: [rótulo, texto, tom?]. Valor em cima e título embaixo, centralizados (como no Power BI).
// Valor ausente (BLANK no Power BI) aparece como "(Em branco)". tom: 'alerta' | 'atencao' | 'ok' colore o cartão.
export function Cartoes({ itens, classe = '' }) {
  // Valores em reais a partir de R$ 10.000 aparecem compactos (R$ 10 mil, R$ 1,1Mi).
  return <div className={'bi-cards ' + classe}>{itens.map(([rotulo, texto, tom]) => <div key={rotulo} className={'bi-box' + (tom ? ' bi-tom-' + tom : '')}>
    <strong>{compactarTextoMoeda(texto) ?? '(Em branco)'}</strong><span>{rotulo}</span></div>)}</div>;
}

// Tabela simples: colunas [campo, título, formatador?]. Valores nulos aparecem em branco, como no Power BI.
export function Tabela({ colunas, linhas, vazio = 'Sem registros para os filtros selecionados.', classe = '', classeCelula }) {
  if (!linhas?.length) return <div className="bi-panel-empty">{vazio}</div>;
  return <div className={'bi-table-scroll ' + classe}><table><thead><tr>{colunas.map(([campo, titulo]) => <th key={campo}>{titulo}</th>)}</tr></thead>
    <tbody>{linhas.map((linha, i) => <tr key={i}>{colunas.map(([campo, , formato]) => <td key={campo} className={classeCelula?.(campo, linha)}>
      {linha[campo] == null ? '' : formato ? formato(linha[campo], linha) : linha[campo]}</td>)}</tr>)}</tbody></table></div>;
}
