import React, { useEffect, useRef, useState } from 'react';
import { paginas } from './paginas.js';

export const rotasNativas = {'Painel':'/painel','Metas e problemas':'/metas','Financiamento MAC':'/financeiro','Produção ambulatorial':'/ambulatorial',
  'Produção hospitalar':'/hospitalar','Regionalização e acesso':'/regional','Atenção Primária':'/aps',
  'Procedimentos da APS':'/aps-procedimentos','CNES':'/cnes','Reprocessamentos':'/reprocessamentos','Detalhe':'/detalhe'};
export const ordemInicio = ['Painel','Metas e problemas','Financiamento MAC','Produção ambulatorial',
  'Produção hospitalar','Regionalização e acesso','Atenção Primária','Procedimentos da APS','CNES','Reprocessamentos','Detalhe'];

export function PaginasRelatorio({estudo,pagina}) {
  const [aberto,setAberto]=useState(false),botao=useRef(null);
  useEffect(()=>{
    if(!aberto)return;
    const fecharTeclado=e=>{if(e.key==='Escape'){setAberto(false);botao.current?.focus();}};
    const overflow=document.body.style.overflow;
    document.body.style.overflow='hidden';
    document.addEventListener('keydown',fecharTeclado);
    return()=>{document.body.style.overflow=overflow;document.removeEventListener('keydown',fecharTeclado);};
  },[aberto]);
  const atual=pagina==='painel'?'Painel':pagina==='metas'?'Metas e problemas':pagina==='financeiro'?'Financiamento MAC':pagina==='hospitalar'?'Produção hospitalar':pagina==='regional'?'Regionalização e acesso':pagina==='aps'?'Atenção Primária':pagina==='aps_procedimentos'?'Procedimentos da APS':pagina==='cnes'?'CNES':pagina==='reprocessamentos'?'Reprocessamentos':pagina==='detalhe'?'Detalhe':'Produção ambulatorial';
  return <>
    <button ref={botao} className="bi-page-grid-button" type="button" aria-label="Abrir páginas do relatório" title="Páginas do relatório" aria-expanded={aberto} onClick={()=>setAberto(true)}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="5" height="5" rx="1"/><rect x="9.5" y="3" width="5" height="5" rx="1"/><rect x="16" y="3" width="5" height="5" rx="1"/><rect x="3" y="9.5" width="5" height="5" rx="1"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/><rect x="16" y="9.5" width="5" height="5" rx="1"/><rect x="3" y="16" width="5" height="5" rx="1"/><rect x="9.5" y="16" width="5" height="5" rx="1"/><rect x="16" y="16" width="5" height="5" rx="1"/></svg>
    </button>
    {aberto&&<div className="bi-page-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setAberto(false);}}>
      <section className="bi-page-modal" role="dialog" aria-modal="true" aria-labelledby="bi-page-modal-title">
        <div className="bi-page-modal-head"><h2 id="bi-page-modal-title">Páginas do relatório</h2><button type="button" className="bi-page-modal-close" aria-label="Fechar páginas do relatório" onClick={()=>{setAberto(false);botao.current?.focus();}}>×</button></div>
        <nav className="bi-page-modal-grid" aria-label="Páginas do monitoramento">
          {ordemInicio.map(nome=>{
            const item=paginas.find(p=>p[0]===nome);if(!item)return null;
            const [_,id]=item,nativa=Object.hasOwn(rotasNativas,nome);
            const href=nativa?'#/mon/'+estudo.id+rotasNativas[nome]:estudo.link?(()=>{const url=new URL(estudo.link);url.searchParams.set('pageName',id);return url.href;})():null;
            const props={className:'bi-inicio-tile bi-page-modal-tile'+(nome===atual?' atual':''),key:id,'aria-current':nome===atual?'page':undefined,onClick:()=>setAberto(false)};
            return href?<a {...props} href={href} target={nativa?undefined:'_blank'} rel={nativa?undefined:'noopener'}>{nome}</a>:<span {...props} aria-disabled="true">{nome}</span>;
          })}
        </nav>
      </section>
    </div>}
  </>;
}
