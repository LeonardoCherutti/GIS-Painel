import React, { useMemo, useState } from 'react';
import { Grafico, fmt } from './graficos.jsx';
import { PaginasRelatorio } from './pages-menu.jsx';

const mes = valor => valor ? `${valor.slice(4,6)}/${valor.slice(0,4)}` : '—';
const vazio = 'Sem registros nesta base. Quando a secretaria cadastrar problemas e metas, eles aparecerão aqui.';

function Tabela({colunas, linhas, mensagem, classe=''}) {
  return linhas?.length ? <div className={'bi-table-scroll '+classe}><table><thead><tr>{colunas.map(x=><th key={x[0]}>{x[1]}</th>)}</tr></thead>
    <tbody>{linhas.map((r,i)=><tr key={i}>{colunas.map(([k,,tipo])=><td key={k} className={k==='situacao'?'bi-meta-'+String(r[k]||'').toLowerCase().replaceAll(' ','-'):''}>{tipo==='mes'?mes(r[k]):r[k]??'—'}</td>)}</tr>)}</tbody></table></div>
    : <div className="bi-panel-empty">{mensagem||vazio}</div>;
}

export function TelaMetas({estudo,dados,meses=[]}) {
  const opcoes=dados.indicadoresDisponiveis||[];
  const inicial=opcoes.find(x=>x.nome==='População estimada')?.codigo||'';
  const [codigo,setCodigo]=useState(inicial);
  const linhas=useMemo(()=> (dados.serieIndicador||[]).filter(x=>x.codigo===codigo).map(x=>({...x,id:x.competencia,nome:x.mes,valor:x.valor,meta:x.meta})),[dados.serieIndicador,codigo]);
  const cards=dados.cartoes?.[0]||{};
  return <div className="bi bi-goals">
    <div className="bi-heading"><div><div className="eyebrow">Monitoramento · Metas e problemas</div><h1>Metas e problemas do município</h1><p>{estudo.titulo} · {estudo.uf}</p></div>
      <div className="bi-links"><PaginasRelatorio estudo={estudo} pagina="metas"/>{estudo.link&&<a className="btn" href={estudo.link} target="_blank" rel="noopener">Relatório completo no Power BI</a>}</div>
    </div>
    <p className="bi-cnes-source">Fonte: dimensão de problemas, metas e indicadores do monitoramento.</p>
    <div className="bi-cards bi-goal-cards">{[
      ['Problemas acompanhados',cards.problemas],['Metas',cards.metas],['Metas atingidas',cards.atingidas],['Alertas críticos',cards.criticos]
    ].map(([label,n])=><div className="bi-box" key={label}><strong>{fmt(n)}</strong><span>{label}</span></div>)}</div>
    <section className="bi-box bi-full bi-goal-table"><h2>Problemas priorizados</h2><p>Problemas registrados para acompanhamento, responsáveis e indicadores associados.</p>
      <Tabela colunas={ [['codigo','Código'],['problema','Problema'],['descricao','Descrição'],['responsavel','Responsável'],['situacao','Situação'],['indicadores','Indicadores']] } linhas={dados.problemas}/>
    </section>
    <section className="bi-box bi-full bi-goal-table"><h2>Metas</h2><p>Situação da meta na competência mais recente com dado disponível.</p>
      <Tabela colunas={ [['problema','Problema relacionado'],['indicador','Indicador'],['meta_definida','Meta definida'],['valor_atual','Valor atual'],['mes','Mês','mes'],['prazo','Prazo da meta'],['situacao','Situação']] } linhas={dados.metas}/>
    </section>
    <label className="bi-goal-filter">Indicador<select value={codigo} onChange={e=>setCodigo(e.target.value)}>
      {opcoes.map(x=><option value={x.codigo} key={x.codigo}>{x.nome}</option>)}
    </select></label>
    <Grafico tipo="meta-linhas" inicial="qtd" alternavel={false} classe="bi-full bi-goal-chart"
      titulos={['Evolução do indicador e meta']} subtitulo="Série mensal publicada para o indicador selecionado."
      itens={linhas} mensagemVazia={codigo?'Não há série mensal para o indicador selecionado.':'Não há indicadores disponíveis na dimensão carregada.'}/>
    <p className="bi-credit">Fontes dos dados: dimensão de indicadores, fatos de metas e série mensal de indicadores do monitoramento. Elaboração e metodologia: GIS – Gestão Inteligente em Saúde LTDA.</p>
  </div>;
}
