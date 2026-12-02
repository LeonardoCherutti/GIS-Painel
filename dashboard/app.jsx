import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { abrirDados, analisar } from './data.js';
import { inicial } from './modelo.js';
import { Grafico, fmt } from './graficos.jsx';
import { paginas } from './paginas.js';
import './style.css';

const chaves = {meses:'Mês',unidades:'Estabelecimento',financiamento:'Financiamento',instrumento:'Instrumento de registro'};
const alternar=(itens,id)=>itens.includes(id)?itens.filter(x=>x!==id):[...itens,id];
function Icone({nome}){
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d={nome==='inicio'?'M3 11 12 3l9 8v10h-6v-7H9v7H3z':'M3 5h18l-7 8v6l-4 2v-8z'}/></svg>;
}
function Filtros({opcoes,filtros,alterar,limpar,fechar,botao}){
  const ref=useRef(null);
  useEffect(()=>{
    ref.current.querySelector('button').focus();
    const tecla=e=>{if(e.key==='Escape'){fechar();botao.current?.focus();}};
    const fora=e=>{if(!ref.current.contains(e.target)&&!botao.current.contains(e.target))fechar();};
    document.addEventListener('keydown',tecla);document.addEventListener('pointerdown',fora);
    return ()=>{document.removeEventListener('keydown',tecla);document.removeEventListener('pointerdown',fora);};
  },[]);
  return <aside ref={ref} className="bi-filtros" id="filtros-bi" aria-label="Filtros"><div><h2>Filtros</h2><button aria-label="Fechar filtros" onClick={()=>{fechar();botao.current.focus();}}>×</button></div>
    {Object.entries(chaves).map(([key,titulo])=><div className="bi-field" key={key}><span>{titulo}</span><details><summary>{filtros[key].length?filtros[key].length+' selecionado(s)':'Todos'}</summary><div>{opcoes[key].map(([id,texto])=><label className="bi-check" key={id}><input aria-label={texto} type="checkbox" checked={filtros[key].includes(id)} onChange={()=>alterar(key,id)}/>{texto}</label>)}</div></details></div>)}
    <button className="bi-limpar" onClick={limpar}>Limpar filtros</button></aside>;
}
const kpis=[['qtd','Procedimentos ambulatoriais MAC aprovados'],['valor','Valor aprovado da produção ambulatorial MAC','moeda'],['taxa','Taxa de aprovação da produção ambulatorial','taxa'],['glosa','Valor ambulatorial não aprovado (glosa)','moeda'],['oci','Procedimentos de Ofertas de Cuidados Integrados (OCI) aprovados']];
function Painel({estudo,caminho}){
  const [fonte,setFonte]=useState(null),[resultado,setResultado]=useState(null),[erro,setErro]=useState(''),[progresso,status]=useState('Lendo o manifesto…'),[vez,repetir]=useState(0);
  const [filtros,setFiltros]=useState(inicial),[aberto,abrir]=useState(false),[ocupado,ocupadoEm]=useState(false);const botao=useRef(null);
  useEffect(()=>{const ctrl=new AbortController();let dados;
    abrirDados(caminho,estudo.id,ctrl.signal,status).then(d=>{dados=d;if(ctrl.signal.aborted)d.fechar();else setFonte(d);}).catch(e=>{if(!ctrl.signal.aborted)setErro(e.message);});
    return ()=>{ctrl.abort();dados?.fechar();};
  },[vez,caminho,estudo.id]);
  useEffect(()=>{if(!fonte)return;let ativo=true;ocupadoEm(true);
    analisar(fonte.con,filtros).then(r=>{if(ativo){setResultado(r);ocupadoEm(false);}}).catch(e=>{if(ativo)setErro(e.message);});
    return ()=>{ativo=false;};
  },[fonte,filtros]);
  const mudar=(key,id)=>setFiltros(f=>({...f,[key]:alternar(f[key],id)}));
  const limpar=()=>setFiltros(inicial);
  const nivel=filtros.subgrupo.length?'procedimento':filtros.grupo.length?'subgrupo':'grupo';
  const subir=()=>setFiltros(f=>({...f,...(f.subgrupo.length?{}:{grupo:[]}),subgrupo:[],procedimento:[]}));
  const ativos=Object.entries(filtros).flatMap(([key,lista])=>lista.map(id=>({key,id,titulo:fonte?.opcoes[key]?.find(x=>x[0]===id)?.[1]||id})));
  function linkPagina(id){const url=new URL(estudo.link);url.searchParams.set('pageName',id);return url.href;}
  const e=resultado;
  return <article className="bi-relatorio">
    <div className="bi-title"><h1>Produção ambulatorial</h1><button className="bi-brand" aria-label="Alternar tema do GIS Painel" title="Alternar tema" onClick={()=>document.getElementById("tema")?.click()}>GIS <small>Painel</small></button></div>
    <div className="bi-command"><nav aria-label="Páginas do monitoramento"><a href="#/mon" aria-label="Voltar ao catálogo de monitoramentos"><Icone nome="inicio"/></a>
      {paginas.map(([nome,id])=>nome==='Produção ambulatorial'?<span key={id} aria-current="page">{nome}</span>:<a key={id} href={linkPagina(id)} title={nome+' · abrir no Power BI'} target="_blank" rel="noopener">{nome}</a>)}
      <button aria-label="Abrir filtros" aria-expanded={aberto} aria-controls="filtros-bi" ref={botao} disabled={!fonte} onClick={()=>abrir(!aberto)}><Icone nome="filtro"/>{ativos.length>0&&<b>{ativos.length}</b>}</button></nav>
      {aberto&&fonte&&<Filtros filtros={filtros} opcoes={fonte.opcoes} alterar={mudar} limpar={limpar} fechar={()=>abrir(false)} botao={botao}/>}</div>
    <p className="bi-source">{estudo.titulo} · {estudo.uf} · Fonte SIA/SUS (DATASUS), registros sob gestão municipal, competência de processamento.</p>
    {ativos.length>0&&<div className="bi-chips">{ativos.map(x=><button key={x.key+x.id} onClick={()=>x.key==='grupo'?setFiltros(f=>({...f,grupo:[],subgrupo:[],procedimento:[]})):x.key==='subgrupo'?setFiltros(f=>({...f,subgrupo:[],procedimento:[]})):mudar(x.key,x.id)}>{x.titulo} ×</button>)}<button onClick={limpar}>Limpar filtros</button></div>}
    {erro?<div role="alert">Falha ao abrir o painel. <button onClick={()=>{setFonte(null);setResultado(null);setErro('');repetir(v=>v+1);}}>Tentar novamente</button></div>:!e?<p role="status">{fonte?'Calculando indicadores…':progresso}</p>:
    <div aria-busy={ocupado}><div className="bi-kpis">{kpis.map(([key,label,tipo])=><div key={key} title={'Competência de referência: '+(filtros.meses.length?[...filtros.meses].sort().at(-1):fonte.manifesto.janela_sia[1])}><strong>{fmt(e.cartoes[0][key],tipo)}</strong><span>{label}</span></div>)}</div>
    <div className="bi-grids">
    {[['qtd','Procedimentos ambulatoriais MAC aprovados','Quantidade aprovada por mês (financiamento MAC, gestão municipal).'],['valor','Valor aprovado da produção ambulatorial MAC','Valor aprovado por mês.']].map(([key,titulo,subtitulo])=><Grafico key={key} titulo={titulo} subtitulo={subtitulo} tipo="linha" unidade={key==='valor'?'moeda':''} classe="bi-full bi-line" itens={e.linhas.map(x=>({nome:x.rotulo,id:x.competencia,valor:x[key]}))} selecionar={x=>mudar('meses',x.id)}/>)}
    <Grafico titulo="Valor aprovado" subtitulo={[...filtros.grupo,...filtros.subgrupo].join(' › ')} unidade="moeda" classe="bi-pair bi-deep" itens={e.grupos} voltar={nivel==='grupo'?null:subir} selecionar={x=>nivel==='procedimento'?mudar(nivel,x.nome):setFiltros(f=>({...f,[nivel]:[x.nome],procedimento:[]}))}/>
    <Grafico titulo="Procedimentos por ocupação" subtitulo="As 15 ocupações (CBO) com mais procedimentos aprovados" classe="bi-pair bi-deep" itens={e.ocupacoes} selecionar={x=>mudar('ocupacao',x.nome)}/>
    <Grafico titulo="Valor aprovado por estabelecimento (12 meses)" subtitulo="Os 10 estabelecimentos de maior valor" unidade="moeda" classe="bi-pair bi-middle" itens={e.estabelecimentos} selecionar={x=>mudar('unidades',x.id)}/>
    <Grafico titulo="Instrumento de registro (12 meses)" subtitulo="BPA consolidado, BPA individualizado, APAC e RAAS" classe="bi-pair bi-middle" tipo="rosca" itens={e.instrumentos} selecionar={x=>mudar('instrumento',x.nome)}/>
    <Grafico titulo="Valor aprovado por complexidade" subtitulo="Média e alta complexidade em cada mês (todos os financiamentos, gestão municipal)." tipo="colunas" unidade="moeda" classe="bi-full bi-complex" itens={e.complexidades.map(x=>({nome:x.complexidade,mes:x.competencia.slice(4)+'/'+x.competencia.slice(0,4),valor:x.valor}))} selecionar={x=>mudar('complexidade',x.nome)}/>
    <Grafico titulo="Procedimentos de maior valor (12 meses)" subtitulo="Os 20 procedimentos com maior valor aprovado." unidade="moeda" classe="bi-full bi-last" itens={e.procedimentos} selecionar={x=>mudar('procedimento',x.nome)}/>
    </div><p className="bi-credit">Fonte dos dados: SIA/SUS (DATASUS). Elaboração e metodologia: GIS – Gestão Inteligente em Saúde LTDA.</p></div>}
  </article>;
}
export function montar(alvo,estudo,caminho){
  if(!document.querySelector('link[data-painel-css]')){const link=document.createElement('link');link.rel='stylesheet';link.href=new URL('./app.css',import.meta.url);link.dataset.painelCss='';document.head.append(link);}
  document.body.classList.add('bi-aberto');const root=createRoot(alvo);root.render(<Painel estudo={estudo} caminho={caminho}/>);return ()=>{document.body.classList.remove('bi-aberto');root.unmount();};
}
