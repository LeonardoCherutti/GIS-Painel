import React, { useMemo, useState } from 'react';
import { Grafico } from './graficos.jsx';
import { Cartoes, Tabela } from './ui.jsx';

const corSituacao = (campo, l) => campo === 'situacao' ? 'bi-meta-' + String(l.situacao || '').toLowerCase().replaceAll(' ', '-') : '';

export function TelaMetas({ dados }) {
  const opcoes = dados.indicadoresDisponiveis || [];
  const [codigo, setCodigo] = useState(() => opcoes.find(x => x.nome === 'População estimada')?.codigo || opcoes[0]?.codigo || '');
  // Segmentador "Indicador": seleção única obrigatória, valor inicial "População estimada".
  const linhas = useMemo(() => (dados.serieIndicador || []).filter(x => x.codigo === codigo).map(x => ({ ...x, id: x.competencia, nome: x.mes })), [dados.serieIndicador, codigo]);
  // Unidade do indicador escolhido (R$, %, dias ou quantidade): vem do resumo do indicador, não do tipo do gráfico.
  const unidade = linhas[0]?.unidade;
  const c = dados.cartoes?.[0] || {};
  const n = v => v == null ? null : Number(v).toLocaleString('pt-BR');
  return <div className="bi-goals">
    <Cartoes classe="bi-goal-cards" itens={[['Problemas acompanhados', n(c.problemas)], ['Metas', n(c.metas)], ['Metas atingidas', n(c.atingidas)], ['Alertas críticos', n(c.criticos)]]}/>
    <section className="bi-box bi-full bi-goal-table"><h2>Problemas priorizados</h2>
      <p>Problemas identificados no diagnóstico e com o gestor, com o responsável e os indicadores que medem a resolução.</p>
      <Tabela vazio="Sem problemas cadastrados nesta base. Quando a secretaria os cadastrar, eles aparecerão aqui." linhas={dados.problemas}
        colunas={[['codigo', 'Código'], ['problema', 'Problema'], ['descricao', 'Descrição'], ['responsavel', 'Responsável'], ['situacao', 'Situação'], ['indicadores', 'Indicadores']]}/>
    </section>
    <section className="bi-box bi-full bi-goal-table"><h2>Metas</h2>
      <p>Situação de cada meta na competência mais recente com dado: atingida, em risco (dentro da tolerância), não atingida ou vencida.</p>
      <Tabela vazio="Sem metas cadastradas nesta base. Quando a secretaria as cadastrar, elas aparecerão aqui." linhas={dados.metas} classeCelula={corSituacao}
        colunas={[['problema', 'Problema relacionado'], ['indicador', 'Indicador'], ['meta_definida', 'Meta definida'], ['valor_atual', 'Valor atual'], ['mes', 'Mês'], ['prazo', 'Prazo da meta'], ['situacao', 'Situação']]}/>
    </section>
    <label className="bi-goal-filter">Indicador<select value={codigo} onChange={ev => setCodigo(ev.target.value)}>
      {opcoes.map(x => <option value={x.codigo} key={x.codigo}>{x.nome}</option>)}
    </select></label>
    <Grafico tipo="meta-linhas" inicial="qtd" alternavel={false} unidadeFixa={['moeda', 'taxa', 'dias'].includes(unidade) ? unidade : undefined} classe="bi-full bi-goal-chart" titulos={['Evolução do indicador e meta']}
      subtitulo="Escolha um indicador acima para ver a série mensal e a meta definida para ele." itens={linhas}
      mensagemVazia="Não há série mensal para o indicador selecionado."/>
  </div>;
}
