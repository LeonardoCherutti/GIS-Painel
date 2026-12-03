import React from 'react';
import { fmt } from './graficos.jsx';
import { PaginasRelatorio } from './pages-menu.jsx';

function CartoesReprocessamento({resumo}){
  const rejeitadas=Number.isFinite(Number(resumo?.total))&&resumo?.total!=null?Number(resumo.total):null;
  const taxa=rejeitadas?100*Number(resumo.reprocessadas||0)/rejeitadas:null;
  const valor=Number.isFinite(Number(resumo?.valor_rejeitado))&&resumo?.valor_rejeitado!=null?Number(resumo.valor_rejeitado):null;
  const cards=[
    [rejeitadas==null?'Sem dado':fmt(rejeitadas),'AIH rejeitadas','bi-reprocess-card'],
    [taxa==null?'Sem dado':fmt(taxa,'taxa'),'Taxa de reprocessamento','bi-reprocess-card bi-reprocess-alert'],
    [valor==null?'Sem dado':fmt(valor,'moeda'),'Valor rejeitado','bi-reprocess-card'],
    [resumo.diferenca==null?'Sem dado':fmt(resumo.diferenca,'moeda'),'Diferença geral','bi-reprocess-card']
  ];
  return <div className="bi-cards bi-reprocess-cards">{cards.map(([valor,label,classe])=><div className={'bi-box '+classe} key={label}><strong>{valor}</strong><span>{label}</span></div>)}</div>;
}

function Distribuicao({resumo}){
  const total=resumo?.total==null?null:Number(resumo.total);
  return <div className="bi-reprocess-total"><strong>{total==null?'Sem dado':fmt(total)}</strong>
    <span>{total==null?'A base de reprocessamentos não está disponível.':'AIHs na base de reprocessamentos.'}</span>
    {total!=null&&<div className="bi-reprocess-split"><span>Reprocessadas: {fmt(resumo.reprocessadas||0)}</span><span>Não reprocessadas: {fmt(resumo.nao_reprocessadas||0)}</span></div>}
  </div>;
}

export function TelaReprocessamentos({estudo,dados,meses=[]}){
  const resumo=dados?.detalheReprocessadas?.[0]||{};
  const erros=dados?.detalheErrosReprocessamento||[];
  return <div className="bi bi-reprocess">
    <div className="bi-heading"><div><div className="eyebrow">Monitoramento · SIH/SUS · DATASUS</div><h1>Reprocessamentos</h1><p>{estudo.titulo} · {estudo.uf}</p></div>
      {estudo.link&&<div className="bi-links"><PaginasRelatorio estudo={estudo} pagina="reprocessamentos"/><a className="btn" href={estudo.link} target="_blank" rel="noopener">Relatório completo no Power BI</a></div>}
    </div>
    <p className="bi-cnes-source">Fonte: DATASUS · Base SIH/SUS publicada</p>
    <CartoesReprocessamento resumo={resumo}/>
    <div className="bi-reprocess-months" aria-label="Janela de seis meses"><strong>Últimos seis meses disponíveis</strong>{meses.slice(-6).map(([id,label])=><span key={id}>{label}</span>)}</div>
    <div className="bi-grids bi-reprocess-grid">
      <section className="bi-box bi-reprocess-errors"><h2>Erros mais frequentes</h2><p>Erros das AIH rejeitadas com alta nos últimos seis meses.</p>
        {erros.length ? <div className="bi-table-scroll"><table><thead><tr><th>Erro</th><th>AIHs</th></tr></thead><tbody>{erros.map((x,i)=><tr key={i}><td>{x.erro||'Erro não descrito'}</td><td>{fmt(x.quantidade)}</td></tr>)}</tbody></table></div>
          : <div className="bi-reprocess-empty">Não há registros de reprocessamento nessa janela ou a fonte fato_aih_reprocessamento não foi publicada.</div>}
      </section>
      <section className="bi-box bi-reprocess-status"><h2>Situação geral do processamento das AIHs</h2><p>Distribuição entre AIHs reprocessadas e não reprocessadas.</p>
        <Distribuicao resumo={resumo}/>
      </section>
    </div>
    <p className="bi-credit">Fonte dos dados: fato_aih_reprocessamento (DATASUS). Elaboração e metodologia: GIS – Gestão Inteligente em Saúde LTDA.</p>
  </div>;
}
