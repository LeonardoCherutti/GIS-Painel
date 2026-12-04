import React from 'react';
import { Grafico, fmt } from './graficos.jsx';
import { Cartoes, alternar } from './ui.jsx';

export function MesesAlta({ opcoes = [], valor, aoMudar }) {
  return <div className="bi-reprocess-months" aria-label="Mês da alta"><strong>Mês da alta</strong>
    {opcoes.map(([id, texto]) => <button key={id} type="button" className={'btn' + (valor.includes(id) ? ' atual' : '')} aria-pressed={valor.includes(id)}
      onClick={() => aoMudar(alternar(valor, id))}>{texto}</button>)}</div>;
}

export function TelaReprocessamentos({ dados: e, filtros, setFiltros, opcoes }) {
  const c = e.cartoes[0] || {};
  const taxa = Number(c.rejeitadas) ? Number(c.reprocessadas) / Number(c.rejeitadas) : 0;
  const total = Number(c.rejeitadas) || 0;
  const tom = total ? (taxa < 0.5 ? 'alerta' : taxa < 0.8 ? 'atencao' : undefined) : undefined; // cor da taxa, repetida na diferença
  const moeda = v => Number(v ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  return <>
    <Cartoes classe="bi-reprocess-cards bi-reprocess-tres" itens={[['AIH rejeitadas', fmt(total)], ['Taxa de reprocessamento', (taxa * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%', tom],
      ['Valor rejeitado', moeda(c.valor_rejeitado)],
      ['Ganhos em reprocessamentos', moeda(c.ganhos)], ['Perdas em reprocessamentos', moeda(Math.abs(Number(c.perdas) || 0))], ['Diferença entre perdas e ganhos', moeda(c.diferenca), tom]]}/>
    <div className="bi-grids bi-reprocess-grid">
      <Grafico inicial="qtd" alternavel={false} classe="bi-box bi-reprocess-errors" titulos={['Erros mais frequentes']} subtitulo="Erros das AIH rejeitadas com alta nos últimos 6 meses"
        itens={e.erros.map(x => ({ id: x.erro, nome: x.erro || 'Erro não descrito', qtd: x.quantidade, cor: 'atencao' }))} mensagemVazia="Sem AIH rejeitadas para os filtros selecionados."/>
      <Grafico inicial="qtd" alternavel={false} tipo="rosca" classe="bi-box bi-reprocess-status" titulos={['Situação geral do processamento das AIHs']} subtitulo="AIH rejeitadas com alta nos últimos 6 meses"
        itens={e.situacao.map(x => ({ id: x.situacao, nome: x.situacao, qtd: x.quantidade, cor: x.situacao === 'Não reprocessada' ? 'atencao' : undefined }))} mensagemVazia="Sem AIH rejeitadas para os filtros selecionados."/>
    </div>
  </>;
}
