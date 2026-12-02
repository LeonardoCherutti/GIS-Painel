import React from 'react';
import { fmt } from './graficos.jsx';
import { PaginasRelatorio } from './pages-menu.jsx';

function CartoesReprocessamento({resumo}){
  const rejeitadas=Number.isFinite(Number(resumo?.rejeitadas))&&resumo?.rejeitadas!=null?Number(resumo.rejeitadas):null;
  const valor=Number.isFinite(Number(resumo?.valor_rejeitado))&&resumo?.valor_rejeitado!=null?Number(resumo.valor_rejeitado):null;
  const cards=[
    [rejeitadas==null?'Sem dado':fmt(rejeitadas),'AIH rejeitadas','bi-reprocess-card'],
    ['Sem dado','Taxa de reprocessamento','bi-reprocess-card bi-reprocess-alert'],
    [valor==null?'Sem dado':fmt(valor,'moeda'),'Valor rejeitado','bi-reprocess-card'],
    ['Sem dado','Diferença geral','bi-reprocess-card']
  ];
  return <div className="bi-cards bi-reprocess-cards">{cards.map(([valor,label,classe])=><div className={'bi-box '+classe} key={label}><strong>{valor}</strong><span>{label}</span></div>)}</div>;
}

function Distribuicao({resumo}){
  const total=resumo?.aprovadas==null||resumo?.rejeitadas==null?null:Number(resumo.aprovadas)+Number(resumo.rejeitadas);
  return <div className="bi-reprocess-total"><strong>{total==null?'Sem dado':fmt(total)}</strong>
    <span>{total==null?'A base publicada não permite calcular o total para o período.':'AIHs aprovadas ou rejeitadas no período consultado.'}</span>
    <div className="bi-panel-empty">A base publicada não contém o estado do reprocessamento. A distribuição entre “reprocessada” e “não reprocessada” não pode ser calculada.</div></div>;
}

export function TelaReprocessamentos({estudo,dados,meses=[]}){
  const resumo=dados?.detalheResumoReprocessamento?.[0]||{};
  const rejeitadas=dados?.detalheRejeitadas||[];
  return <div className="bi bi-reprocess">
    <div className="bi-heading"><div><div className="eyebrow">Monitoramento · SIH/SUS · DATASUS</div><h1>Reprocessamentos</h1><p>{estudo.titulo} · {estudo.uf}</p></div>
      {estudo.link&&<div className="bi-links"><PaginasRelatorio estudo={estudo} pagina="reprocessamentos"/><a className="btn" href={estudo.link} target="_blank" rel="noopener">Relatório completo no Power BI</a></div>}
    </div>
    <p className="bi-cnes-source">Fonte: DATASUS · Base SIH/SUS publicada</p>
    <CartoesReprocessamento resumo={resumo}/>
    <div className="bi-reprocess-months" aria-label="Janela de seis meses"><strong>Últimos seis meses disponíveis</strong>{meses.slice(-6).map(([id,label])=><span key={id}>{label}</span>)}</div>
    <div className="bi-grids bi-reprocess-grid">
      <section className="bi-box bi-reprocess-errors"><h2>Erros mais frequentes</h2><p>Erros das AIH rejeitadas com alta nos últimos seis meses.</p>
        {rejeitadas.length ? <div className="bi-panel-empty">A base não traz descrição dos erros de rejeição; o arquivo publicado contém apenas totais por competência, estabelecimento e financiamento.</div>
          : <div className="bi-reprocess-empty">Sem registros de rejeição na janela consultada. A base atual não permite distinguir ausência real de rejeições de ausência de carga dessa fonte.</div>}
      </section>
      <section className="bi-box bi-reprocess-status"><h2>Situação geral do processamento das AIHs</h2><p>Distribuição entre AIHs reprocessadas e não reprocessadas.</p>
        <Distribuicao resumo={resumo}/>
      </section>
    </div>
    <p className="bi-credit">Fonte dos dados: SIH/SUS (DATASUS). O conjunto publicado permite contar AIHs rejeitadas, mas não contém o estado final do reprocessamento ou o motivo da rejeição. Elaboração e metodologia: GIS – Gestão Inteligente em Saúde LTDA.</p>
  </div>;
}
