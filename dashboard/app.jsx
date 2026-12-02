import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { abrirDados, analisar } from './data.js';
import { inicial } from './modelo.js';
import { Grafico, fmt } from './graficos.jsx';
import { paginas } from './paginas.js';
import './style.css';

const chaves = {meses:'Mês',unidades:'Estabelecimento',financiamento:'Financiamento',instrumento:'Instrumento de registro'};
const alternar=(itens,id)=>itens.includes(id)?itens.filter(x=>x!==id):[...itens,id];
const mes = competencia => competencia.slice(4) + '/' + competencia.slice(0, 4);

function Menu({ titulo, resumo, children }) {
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
const kpis=[['qtd','Procedimentos ambulatoriais MAC aprovados'],['valor','Valor aprovado da produção ambulatorial MAC','moeda'],['taxa','Taxa de aprovação da produção ambulatorial','taxa'],['glosa','Valor ambulatorial não aprovado (glosa)','moeda'],['oci','Procedimentos de Ofertas de Cuidados Integrados (OCI) aprovados']];
function Painel({estudo,caminho}){
  const [fonte,setFonte]=useState(null),[resultado,setResultado]=useState(null),[erro,setErro]=useState(''),[progresso,status]=useState('Lendo o manifesto…'),[vez,repetir]=useState(0);
  const [filtros,setFiltros]=useState(inicial),[ocupado,ocupadoEm]=useState(false),[filtrosAbertos,abrirFiltros]=useState(false);
  const controles = useRef(null);
  useEffect(() => {
    if (!filtrosAbertos) return;
    const fora = e => { if (!controles.current?.contains(e.target)) abrirFiltros(false); };
    const tecla = e => {
      if (e.key === 'Escape') {
        abrirFiltros(false);
        controles.current?.querySelector('.bi-abrir-filtros')?.focus();
      }
    };
    document.addEventListener('pointerdown', fora);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('pointerdown', fora);
      document.removeEventListener('keydown', tecla);
    };
  }, [filtrosAbertos]);

  useEffect(()=>{const ctrl=new AbortController();let dados;
    abrirDados(caminho,estudo.id,ctrl.signal,status).then(d=>{dados=d;if(ctrl.signal.aborted)d.fechar();else setFonte(d);}).catch(e=>{if(!ctrl.signal.aborted)setErro(e.message);});
    return ()=>{ctrl.abort();dados?.fechar();};
  },[vez,caminho,estudo.id]);
  useEffect(()=>{if(!fonte)return;let ativo=true;ocupadoEm(true);
    analisar(fonte.con,filtros).then(r=>{if(ativo){setResultado(r);ocupadoEm(false);}}).catch(e=>{if(ativo)setErro(e.message);});
    return ()=>{ativo=false;};
  },[fonte,filtros]);
  const mudar=(key,id)=>setFiltros(f=>({...f,[key]:alternar(f[key],id)}));
  const limpar=()=>{setFiltros(inicial);abrirFiltros(false);};
  const nivel=filtros.subgrupo.length?'procedimento':filtros.grupo.length?'subgrupo':'grupo';
  const subir=()=>setFiltros(f=>({...f,...(f.subgrupo.length?{}:{grupo:[]}),subgrupo:[],procedimento:[]}));
  const ativos=Object.entries(filtros).flatMap(([key,lista])=>lista.map(id=>({key,id,titulo:fonte?.opcoes[key]?.find(x=>x[0]===id)?.[1]||id})));
  function linkPagina(id){const url=new URL(estudo.link);url.searchParams.set('pageName',id);return url.href;}
  const e=resultado;
  const referencia = fonte && (filtros.meses.length ? [...filtros.meses].sort() : fonte.manifesto.janela_sia).map(mes).join(' – ');
  return <article className="bi">
    <div className="bi-heading">
      <div><div className="eyebrow">Monitoramento · SIA/SUS</div><h1>Produção ambulatorial</h1>
        <p>{estudo.titulo} · {estudo.uf}{fonte && '　|　' + fonte.manifesto.janela_sia.map(mes).join(' – ')}</p></div>
      {estudo.link && <div className="bi-links"><Menu titulo="Páginas do relatório">{paginas.map(([nome,id]) => nome === 'Produção ambulatorial'
        ? <span key={id} aria-current="page">{nome}</span>
        : <a key={id} href={linkPagina(id)} target="_blank" rel="noopener">{nome}</a>)}</Menu>
        <a className="btn" href={estudo.link} target="_blank" rel="noopener">Relatório completo no Power BI</a></div>}
    </div>
    {fonte && <div className="bi-controles" ref={controles}>
      <button className="bi-abrir-filtros btn" aria-label={filtrosAbertos ? "Fechar filtros" : "Abrir filtros"} title="Filtros" aria-expanded={filtrosAbertos} aria-controls="filtros-do-painel"
        onClick={() => abrirFiltros(aberto => !aberto)}><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 5h16l-6.5 7.5V19l-3 1v-7.5L4 5Z"/></svg></button>
      {ativos.length > 0 && <div className="bi-chips">{ativos.map(x => <button key={x.key+x.id}
        aria-label={'Remover filtro ' + x.titulo}
        onClick={() => x.key === 'grupo'
          ? setFiltros(f => ({...f,grupo:[],subgrupo:[],procedimento:[]}))
          : x.key === 'subgrupo'
            ? setFiltros(f => ({...f,subgrupo:[],procedimento:[]}))
            : mudar(x.key,x.id)}>{x.titulo} ×</button>)}
        <button className="bi-limpar" onClick={limpar}>Remover filtros</button></div>}
      {filtrosAbertos && <aside className="bi-filtros" id="filtros-do-painel" aria-label="Filtros">
        <div className="bi-filtros-cabecalho"><h2>Filtros</h2><button aria-label="Fechar filtros"
          onClick={() => abrirFiltros(false)}>×</button></div>
        {Object.entries(chaves).map(([key,titulo]) => <div className="bi-campo" key={key}>
          <span>{titulo}</span><Menu titulo={filtros[key].length ? filtros[key].length + ' selecionado(s)' : 'Todos'}>
            {fonte.opcoes[key].map(([id,texto]) => <label key={id}><input type="checkbox"
              checked={filtros[key].includes(id)} onChange={() => mudar(key,id)}/>{texto}</label>)}
          </Menu>
        </div>)}
        <button className="bi-limpar-modal" onClick={limpar}>Limpar filtros</button>
      </aside>}
    </div>}
    {erro?<div role="alert">Falha ao abrir o painel. <button onClick={()=>{setFonte(null);setResultado(null);setErro('');repetir(v=>v+1);}}>Tentar novamente</button></div>:!e?<p role="status">{fonte?'Calculando indicadores…':progresso}</p>:
    <div aria-busy={ocupado}><div className="bi-cards">{kpis.map(([key,label,tipo]) => <div key={key} className="bi-box">
      <span>{label}</span><strong>{fmt(e.cartoes[0][key],tipo)}</strong><small>Período {referencia}</small>
    </div>)}</div>
    <div className="bi-grids">
    <Grafico inicial="qtd" tipo="linha" classe="bi-full bi-line"
      titulos={['Procedimentos ambulatoriais MAC aprovados', 'Valor aprovado da produção ambulatorial MAC']}
      subtitulo="Produção aprovada por competência (financiamento MAC, gestão municipal)." itens={e.linhas}
      selecionar={x => mudar('meses',x.id)}/>
    <Grafico titulos={['Quantidade aprovada', 'Valor aprovado']} subtitulo={[...filtros.grupo,...filtros.subgrupo].join(' › ')}
      classe="bi-pair bi-deep" itens={e.grupos} limite={nivel === 'subgrupo' ? 15 : undefined} voltar={nivel==='grupo'?null:subir}
      selecionar={x=>nivel==='procedimento'?mudar(nivel,x.nome):setFiltros(f=>({...f,[nivel]:[x.nome],procedimento:[]}))}/>
    <Grafico titulos={['Procedimentos por ocupação','Valor aprovado por ocupação']} inicial="qtd" limite={15}
      subtitulo="As 15 ocupações (CBO) com maior produção na medida selecionada." classe="bi-pair bi-deep" itens={e.ocupacoes} selecionar={x=>mudar('ocupacao',x.nome)}/>
    <Grafico titulos={['Procedimentos por estabelecimento (12 meses)','Valor aprovado por estabelecimento (12 meses)']} limite={10}
      subtitulo="Os 10 estabelecimentos com maior produção na medida selecionada." classe="bi-pair bi-middle" itens={e.estabelecimentos} selecionar={x=>mudar('unidades',x.id)}/>
    <Grafico titulos={['Procedimentos por instrumento de registro (12 meses)','Valor aprovado por instrumento de registro (12 meses)']} inicial="qtd"
      subtitulo="BPA consolidado, BPA individualizado, APAC e RAAS" classe="bi-pair bi-middle" tipo="rosca" itens={e.instrumentos} selecionar={x=>mudar('instrumento',x.nome)}/>
    <Grafico titulos={['Procedimentos por complexidade','Valor aprovado por complexidade']} subtitulo="Distribuição mensal da produção aprovada sob gestão municipal."
      tipo="colunas" classe="bi-full bi-complex" itens={e.complexidades} selecionar={x=>mudar('complexidade',x.nome)}/>
    <Grafico titulos={['Procedimentos mais frequentes (12 meses)','Procedimentos de maior valor (12 meses)']} limite={20}
      subtitulo="Os 20 procedimentos com maior produção na medida selecionada." classe="bi-full bi-last" itens={e.procedimentos} selecionar={x=>mudar('procedimento',x.nome)}/>
    </div><p className="bi-credit">Fonte dos dados: SIA/SUS (DATASUS). Elaboração e metodologia: GIS – Gestão Inteligente em Saúde LTDA.</p></div>}
  </article>;
}
export function montar(alvo,estudo,caminho){
  if(!document.querySelector('link[data-painel-css]')){const link=document.createElement('link');link.rel='stylesheet';link.href=new URL('./app.css',import.meta.url);link.dataset.painelCss='';document.head.append(link);}
  document.body.classList.add('bi-aberto');const root=createRoot(alvo);root.render(<Painel estudo={estudo} caminho={caminho}/>);return ()=>{document.body.classList.remove('bi-aberto');root.unmount();};
}
