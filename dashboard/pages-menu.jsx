import React from 'react';
import { paginas } from './paginas.js';
import { PaginasSidebar } from './painel-ui.jsx';
import { DETALHES_MON } from './detalhe.jsx';

export const rotasNativas = {'Painel':'/painel','Metas e problemas':'/metas','Financiamento MAC':'/financeiro','Produção ambulatorial':'/ambulatorial',
  'Produção hospitalar':'/hospitalar','Regionalização e acesso':'/regional','Atenção Primária':'/aps',
  'Procedimentos da APS':'/aps-procedimentos','CNES':'/cnes','Reprocessamentos':'/reprocessamentos'};
export const ordemInicio = ['Painel','Metas e problemas','Financiamento MAC','Produção ambulatorial',
  'Produção hospitalar','Regionalização e acesso','Atenção Primária','Procedimentos da APS','CNES','Reprocessamentos'];

export function PaginasRelatorio({estudo,pagina}) {
  const atual=pagina==='painel'?'Painel':pagina==='metas'?'Metas e problemas':pagina==='financeiro'?'Financiamento MAC':pagina==='hospitalar'?'Produção hospitalar':pagina==='regional'?'Regionalização e acesso':pagina==='aps'?'Atenção Primária':pagina==='aps_procedimentos'?'Procedimentos da APS':pagina==='cnes'?'CNES':pagina==='reprocessamentos'?'Reprocessamentos':'Produção ambulatorial';
  const itens=ordemInicio.map(nome=>{
    const item=paginas.find(p=>p[0]===nome);if(!item)return null;
    const [_,id]=item,nativa=Object.hasOwn(rotasNativas,nome);
    const href=nativa?'#/mon/'+estudo.id+rotasNativas[nome]:estudo.link?(()=>{const url=new URL(estudo.link);url.searchParams.set('pageName',id);return url.href;})():null;
    return {chave:id,titulo:nome,href,externo:!nativa,atual:nome===atual};
  }).filter(Boolean);
  itens.push({chave:'detalhe',titulo:'Detalhe',filhos:DETALHES_MON.map(([rota,pg,,rotulo])=>({chave:pg,titulo:rotulo,href:'#/mon/'+estudo.id+'/'+rota,atual:pg===pagina}))});
  return <PaginasSidebar itens={itens} aria="Páginas do monitoramento"/>;
}
