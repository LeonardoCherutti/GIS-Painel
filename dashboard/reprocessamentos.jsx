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
  const moeda = v => Number(v ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  return <>
    <Cartoes classe="bi-reprocess-cards" itens={[['AIH rejeitadas', fmt(total)], ['Taxa de reprocessamento', (taxa * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%'],
      ['Valor rejeitado', moeda(c.valor_rejeitado)], ['Diferença geral', moeda(c.diferenca)]]}/>
    <MesesAlta opcoes={opcoes.mesAlta} valor={filtros.mesAlta} aoMudar={lista => setFiltros(f => ({ ...f, mesAlta: lista }))}/>
    <div className="bi-grids bi-reprocess-grid">
      <Grafico inicial="qtd" alternavel={false} classe="bi-box bi-reprocess-errors" titulos={['Erros mais frequentes']} subtitulo="Erros das AIH rejeitadas com alta nos últimos 6 meses"
        itens={e.erros.map(x => ({ id: x.erro, nome: x.erro || 'Erro não descrito', qtd: x.quantidade }))} mensagemVazia="Sem AIH rejeitadas para os filtros selecionados."/>
      <Grafico inicial="qtd" alternavel={false} tipo="rosca" classe="bi-box bi-reprocess-status" titulos={['Situação geral do processamento das AIHs']} subtitulo="AIH rejeitadas com alta nos últimos 6 meses"
        itens={e.situacao.map(x => ({ id: x.situacao, nome: x.situacao, qtd: x.quantidade }))} mensagemVazia="Sem AIH rejeitadas para os filtros selecionados."/>
      <div className="bi-box bi-reprocess-total"><strong>{fmt(total)}</strong><span>Total de internações</span></div>
    </div>
  </>;
}
