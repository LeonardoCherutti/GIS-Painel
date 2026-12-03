import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { abrirDados, analisar } from './data.js';
import { inicial } from './modelo.js';
import { fmt, CarregandoGraficos, compactarTextoMoeda } from './graficos.jsx';
import { paginas } from './paginas.js';
import { rotasNativas, ordemInicio, PaginasRelatorio } from './pages-menu.jsx';
import { TelaCNES } from './cnes.jsx';
import { TelaReprocessamentos } from './reprocessamentos.jsx';
import { TelaDetalhe } from './detalhe.jsx';
import { TelaMetas } from './metas.jsx';
import { Ambulatorial, Hospitalar, Regional, Financeiro } from './paginas-mac.jsx';
import { APS, ProcedimentosAPS } from './paginas-aps.jsx';
import { AcoesTopo, Menu, mes, alternar } from './ui.jsx';
import { PainelEstudo } from './estudo.jsx';
import './style.css';

// Segmentadores de cada página (painel de filtros): [chave do filtro, título].
const filtrosPagina = {
  painel: [['alertaPilar','Pilar do alerta'],['alertaSeveridade','Severidade'],['indicadorPilar','Pilar do indicador']],
  metas: [['meses','Mês']], financeiro: [['meses','Mês']], regional: [['meses','Mês']],
  ambulatorial: [['meses','Mês'],['unidades','Estabelecimento'],['financiamento','Financiamento'],['instrumento','Instrumento de registro']],
  hospitalar: [['meses','Mês'],['unidades','Estabelecimento'],['especialidade','Especialidade do leito'],['carater','Caráter']],
  aps: [['meses','Mês'],['tipoEquipe','Tipo de equipe']],
  aps_procedimentos: [['meses','Mês'],['grupo','Grupo de procedimentos'],['subgrupo','Subgrupo de procedimentos']],
  cnes: [['meses','Mês'],['unidades','Estabelecimento'],['componente','Componente da mudança'],['severidade','Severidade']],
  reprocessamentos: [['unidades','Estabelecimento'],['tipoUnidade','Tipo de unidade']],
  detalhe: [], inicio: []
};
const titulos = {
  painel:['SIA/SIH · CNES · SIAPS · SISAB','Painel de monitoramento'], metas:['Indicadores · metas · problemas','Metas e problemas do município'],
  financeiro:['SISMAC · SIA/SIH · FNS','Financiamento e teto MAC'], ambulatorial:['SIA/SUS','Produção ambulatorial'], hospitalar:['SIH/SUS','Produção hospitalar'],
  regional:['SIH/SUS e SIA/SUS','Regionalização e acesso'], aps:['APS · SIAPS · SISAB','Atenção Primária à Saúde'],
  aps_procedimentos:['APS · SIAPS · SIGTAP','Procedimentos da Atenção Primária (SIGTAP)'], cnes:['CNES · DATASUS','CNES: capacidade instalada e mudanças'],
  reprocessamentos:['SIH/SUS · DATASUS','Reprocessamentos'], detalhe:['DATASUS','Detalhe da produção']
};
const fontes = {
  painel:'SIA, SIH e CNES (DATASUS), SIAPS, SISAB, Relatório APS, SISMAC, FNS, IBGE e secretaria', metas:'Secretaria municipal e indicadores do monitoramento',
  financeiro:'SISMAC (teto), SIA/SIH (produção aprovada) e FNS (repasses)', ambulatorial:'SIA/SUS (DATASUS)', hospitalar:'SIH/SUS (DATASUS)',
  regional:'SIH/SUS e SIA/SUS (residência × atendimento) e secretaria', aps:'Relatório APS (cobertura, equipes e pagamento), SIAPS (produção), SISAB (validação) e SIH (ICSAP)',
  aps_procedimentos:'SIAPS, Ficha de Procedimentos (quantidade por código SIGTAP)', cnes:'CNES (DATASUS) e indicadores do monitoramento',
  reprocessamentos:'SIH/SUS (DATASUS)', detalhe:'SIH/SUS e SIA/SUS (DATASUS)'
};
const fmtPainel = (valor, unidade) => valor == null ? 'Sem dado' : unidade === 'moeda' ? fmt(valor,'moeda') :
  unidade === 'taxa' ? fmt(valor,'taxa') : unidade === 'dias' ? fmt(valor,'dias') : fmt(valor);
const unidadeValor = unidade => unidade==='moeda' ? 'Valor monetário em reais (R$).' : unidade==='taxa' ? 'Taxa expressa em percentual (%).' : unidade==='dias' ? 'Tempo médio expresso em dias.' : 'Quantidade absoluta do indicador.';
const unidadeVariacao = unidade => unidade==='taxa'
  ? 'p.p. significa pontos percentuais: diferença direta entre duas taxas. Exemplo: de 10% para 8% = -2 p.p. Isso não é uma variação relativa de -2%.'
  : 'Variação percentual em relação ao valor do período de comparação.';
const classeVariacao = (valor, unidade) => {
  if (valor == null) return 'bi-sem-dado';
  if (valor > 0) return 'bi-variacao-alta';
  if (valor === 0) return 'bi-variacao-estavel';
  return Math.abs(valor) >= (unidade==='taxa' ? 3 : 10) ? 'bi-variacao-queda' : 'bi-variacao-leve';
};
const classeTendencia = tendencia => tendencia==='Em alta' ? 'bi-variacao-alta' : tendencia==='Em queda' ? 'bi-variacao-queda' : tendencia==='Estável' ? 'bi-variacao-estavel' : 'bi-sem-dado';
const classeAvaliacao = valor => valor==='Melhorando' ? 'bi-variacao-alta' : valor==='Piorando' ? 'bi-variacao-queda' : valor==='Estável' ? 'bi-variacao-estavel' : 'bi-sem-dado';


function PainelExecutivo({dados, estudo}) {
  const resumo=dados.cartoes?.[0]||{};
  const alertas=dados.alertas||[], indicadores=dados.indicadores||[];
  const emBranco=v=>v==null?'(Em branco)':v;
  const cards=[
    ['Alertas críticos',fmt(resumo.criticos),'Contagem em fato_alerta'],
    ['Alertas de atenção',fmt(resumo.atencao),'Contagem em fato_alerta'],
    ['Metas atingidas (de)',resumo.metas?`${fmt(resumo.metas_atingidas)} de ${fmt(resumo.metas)}`:'Sem metas','Fato de metas'],
    ['Índice de utilização do teto MAC (12 meses)',emBranco(resumo.teto),'Resumo do indicador'],
    ['Produção MAC aprovada (ambulatorial + hospitalar)',emBranco(resumo.producao),'Resumo do indicador'],
    ['Cobertura da Atenção Primária (publicada)',emBranco(resumo.cobertura),'Resumo do indicador']
  ];
  return <>
    <div className="bi-cards bi-cards-six bi-panel-cards">{cards.map(([label,value,caption])=><div className="bi-box" key={label}><strong>{compactarTextoMoeda(value)}</strong><span>{label}</span><small>{caption}</small></div>)}</div>
    <div className="bi-grids bi-panel-grid">
      <section className="bi-box bi-full bi-panel-alerts"><h2>Alertas da competência</h2>
        <p>Pontos a verificar, ordenados pela severidade registrada na fonte.</p>
        {alertas.length ? <div className="bi-table-scroll"><table><thead><tr><th>Severidade</th><th>Pilar</th><th>Alerta</th><th>O que verificar</th><th>Mês</th></tr></thead><tbody>
          {alertas.map((a,i)=><tr key={i}><td className={'bi-severidade bi-sev-'+String(a.severidade||'').toLowerCase()}>{a.severidade}</td><td>{a.pilar}</td><td>{a.titulo}</td><td>{a.mensagem}</td><td>{a.mes||mes(a.competencia)}</td></tr>)}
        </tbody></table></div> : <div className="bi-panel-empty">Não há alertas registrados na tabela fato_alerta.</div>}
      </section>
      <section className="bi-box bi-full bi-panel-indicators"><h2>Quadro de indicadores</h2>
        <p>Valores, comparações, tendência, avaliação e metas conforme os campos prontos do resumo publicado.</p>
        {indicadores.length ? <div className="bi-table-scroll"><table><thead><tr><th>Pilar</th><th>Indicador</th><th>Último mês</th><th>Valor</th><th>Var. mensal</th><th>Var. em 12 meses</th><th>Média 12 meses</th><th>Tendência</th><th>Avaliação</th><th>Meta definida</th><th>Situação da meta</th></tr></thead><tbody>
          {indicadores.map((x,i)=><tr key={x.codigo||i}><td>{x.pilar}</td><td>{x.indicador}</td><td>{x.ultimo_mes||mes(x.competencia)}</td>
            <td title={unidadeValor(x.unidade)} className={x.valor_texto?'':'bi-sem-dado'}>{x.valor_texto||'—'}</td>
            <td className={classeVariacao(x.variacao_mensal,x.unidade)} title={unidadeVariacao(x.unidade)}>{x.variacao_mensal_texto||'—'}</td>
            <td className={classeVariacao(x.variacao_anual,x.unidade)} title={'Variação anual informada pelo ETL. '+unidadeVariacao(x.unidade)}>{x.variacao_anual_texto||'—'}</td>
            <td className={x.media_12m_texto?'':'bi-sem-dado'} title={`Média de 12 meses informada pelo ETL. ${unidadeValor(x.unidade)}`}>{x.media_12m_texto||'—'}</td>
            <td className={classeTendencia(x.tendencia)}>{x.tendencia||'—'}</td>
            <td className={classeAvaliacao(x.avaliacao)}>{x.avaliacao||'—'}</td>
            <td className={x.meta_texto?'':'bi-sem-dado'}>{x.meta_texto||'Sem meta'}</td><td>{x.meta_texto?(x.situacao_meta||''):''}</td></tr>)}
        </tbody></table></div> : <div className="bi-panel-empty">Não há indicadores no resumo publicado.</div>}
      </section>
    </div>
  </>;
}

function InicioMonitoramento({estudo,dados}) {
  const m=dados?.municipio?.[0], p=dados?.periodo?.[0];
  const itens=ordemInicio.map(nome=>paginas.find(x=>x[0]===nome)).filter(Boolean);
  return <section className="bi-inicio">
    <div className="bi-inicio-head"><div>
      <div className="eyebrow">Monitoramento municipal</div>
      <h1>Monitoramento <span>{m?`${m.nome}/${m.uf}`:`${estudo.titulo}/${estudo.uf}`}</span></h1>
      <p>IBGE {estudo.ibge||'—'}{p?.inicio&&` · Série de ${p.inicio} a ${p.fim}`}</p>
    </div></div>
    <nav className="bi-inicio-grid" aria-label="Páginas do monitoramento">
      {itens.map(([nome,id])=>{
        const nativa=Object.hasOwn(rotasNativas,nome);
        const href=nativa ? '#/mon/'+estudo.id+rotasNativas[nome] : estudo.link ? (()=>{const url=new URL(estudo.link);url.searchParams.set('pageName',id);return url.href;})() : null;
        return href
          ? <a className="bi-inicio-tile" key={id} href={href} target={nativa?undefined:'_blank'} rel={nativa?undefined:'noopener'}>{nome}</a>
          : <span className="bi-inicio-tile indisponivel" key={id} aria-disabled="true">{nome}</span>;
      })}
    </nav>
    <p className="bi-inicio-credit">Fontes: SIA/SUS, SIH/SUS, CNES, SIAPS, SISAB, SISMAC e FNS. Elaboração e metodologia: GIS – Gestão Inteligente em Saúde LTDA.</p>
  </section>;
}

function Painel({estudo,pagina}){
  const ibge = estudo.ibge || String(estudo.id).replace(/^mon-/,'');
  const [fonte,setFonte]=useState(null),[resultado,setResultado]=useState(null),[erro,setErro]=useState(''),[progresso,status]=useState('Iniciando…'),[vez,repetir]=useState(0);
  const [filtros,setFiltros]=useState(inicial),[ocupado,ocupadoEm]=useState(false),[filtrosAbertos,abrirFiltros]=useState(false);
  // Filtros que produziram o resultado em tela: enquanto diferem dos atuais, os gráficos estão carregando (não redesenham nem animam).
  const [filtrosDoResultado,definirFiltrosDoResultado]=useState(null);
  const controles=useRef(null);
  const campos=filtrosPagina[pagina]||[];
  useEffect(()=>{
    if(!filtrosAbertos)return;
    const fora=ev=>{if(!controles.current?.contains(ev.target)&&!ev.target.closest?.('.bi-abrir-filtros'))abrirFiltros(false);};
    const tecla=ev=>{if(ev.key==='Escape'){abrirFiltros(false);document.querySelector('.bi-abrir-filtros')?.focus();}};
    document.addEventListener('pointerdown',fora);document.addEventListener('keydown',tecla);
    return()=>{document.removeEventListener('pointerdown',fora);document.removeEventListener('keydown',tecla);};
  },[filtrosAbertos]);
  useEffect(()=>{
    const ctrl=new AbortController();setErro('');
    abrirDados('mon',ibge,ctrl.signal,status).then(setFonte).catch(e=>{if(!ctrl.signal.aborted)setErro(e.message||String(e));});
    return()=>ctrl.abort();
  },[vez,ibge]);
  useEffect(()=>{
    if(!fonte||pagina==='detalhe')return;
    let ativo=true;ocupadoEm(true);
    const pedidos=filtros;
    analisar(fonte.con,pedidos,pagina).then(r=>{if(ativo){setResultado(r);definirFiltrosDoResultado(pedidos);ocupadoEm(false);}}).catch(e=>{if(ativo){setErro(e.message||String(e));ocupadoEm(false);}});
    return()=>{ativo=false;};
  },[fonte,filtros,pagina]);
  useEffect(()=>{setResultado(null);},[pagina]);

  const mudar=(chave,id)=>setFiltros(f=>({...f,[chave]:alternar(f[chave],id)}));
  const limpar=()=>{setFiltros(inicial);abrirFiltros(false);};
  const subir=()=>setFiltros(f=>({...f,...(f.subgrupo.length?{}:{grupo:[]}),subgrupo:[],procedimento:[]}));
  const opcoes=fonte?.opcoes||{};
  const ativos=campos.flatMap(([chave])=>filtros[chave].map(id=>({chave,id,titulo:opcoes[chave]?.find(x=>x[0]===id)?.[1]||id})));
  const e=resultado;
  const carregando=!!e&&filtrosDoResultado!==filtros;
  const referencia=!fonte?'':filtros.meses.length?[...filtros.meses].sort().map(id=>opcoes.meses?.find(x=>x[0]===id)?.[1]??mes(id)).join(' – ')
    :opcoes.meses?.length?`${opcoes.meses[0][1]} – ${opcoes.meses.at(-1)[1]}`:'';
  const falha=<div role="alert">Falha ao abrir o painel: {erro} <button onClick={()=>{setFonte(null);setResultado(null);setErro('');repetir(v=>v+1);}}>Tentar novamente</button></div>;

  if(erro)return <article className="bi">{falha}</article>;
  if(pagina==='inicio')return <article className="bi"><InicioMonitoramento estudo={estudo} dados={e}/></article>;
  if(!fonte)return <article className="bi"><p role="status">{progresso}</p></article>;
  if(pagina==='detalhe')return <article className="bi"><TelaDetalhe fonte={fonte}/></article>;
  const [eyebrow,titulo]=titulos[pagina];
  const props={dados:e,filtros,setFiltros,mudar,subir,opcoes};
  const telas={
    painel:()=><PainelExecutivo dados={e} estudo={estudo}/>, metas:()=><TelaMetas {...props}/>, cnes:()=><TelaCNES {...props}/>,
    reprocessamentos:()=><TelaReprocessamentos {...props}/>, ambulatorial:()=><Ambulatorial {...props}/>, hospitalar:()=><Hospitalar {...props}/>,
    regional:()=><Regional {...props}/>, financeiro:()=><Financeiro {...props}/>, aps:()=><APS {...props}/>, aps_procedimentos:()=><ProcedimentosAPS {...props}/>
  };
  return <article className="bi">
    <div className="bi-heading">
      <div><div className="eyebrow">Monitoramento · {eyebrow}</div><h1>{titulo}</h1>
        <p>{estudo.titulo} · {estudo.uf}{referencia&&'　|　'+referencia}</p></div>
      <div className="bi-links">
    <AcoesTopo><button className="bi-abrir-filtros btn" aria-label={filtrosAbertos?'Fechar filtros':'Abrir filtros'} title="Filtros" aria-expanded={filtrosAbertos} aria-controls="filtros-do-painel"
        onClick={()=>abrirFiltros(a=>!a)}><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 5h16l-6.5 7.5V19l-3 1v-7.5L4 5Z"/></svg></button><PaginasRelatorio estudo={estudo} pagina={pagina}/></AcoesTopo>
    {campos.length>0&&<div className="bi-controles" ref={controles}>
      {ativos.length>0&&<div className="bi-chips">{ativos.map(x=><button key={x.chave+x.id} aria-label={'Remover filtro '+x.titulo}
        onClick={()=>x.chave==='grupo'?setFiltros(f=>({...f,grupo:[],subgrupo:[],procedimento:[]})):x.chave==='subgrupo'?setFiltros(f=>({...f,subgrupo:[],procedimento:[]})):mudar(x.chave,x.id)}>{x.titulo} ×</button>)}
        <button className="bi-limpar" onClick={limpar}>Remover filtros</button></div>}
      {filtrosAbertos&&<aside className="bi-filtros" id="filtros-do-painel" aria-label="Filtros">
        <div className="bi-filtros-cabecalho"><h2>Filtros</h2><button aria-label="Fechar filtros" onClick={()=>abrirFiltros(false)}>×</button></div>
        {campos.map(([chave,rotulo])=><div className="bi-campo" key={chave}><span>{rotulo}</span>
          <Menu titulo={filtros[chave].length?filtros[chave].length+' selecionado(s)':'Todos'}>
            {(opcoes[chave]||[]).map(([id,texto])=><label key={id}><input type="checkbox" checked={filtros[chave].includes(id)} onChange={()=>{}} onClick={ev=>setFiltros(f=>({...f,[chave]:ev.ctrlKey||ev.metaKey?alternar(f[chave],id):f[chave].length===1&&f[chave][0]===id?[]:[id]}))}/>{texto}</label>)}
          </Menu></div>)}
        <button className="bi-limpar-modal" onClick={limpar}>Limpar filtros</button>
      </aside>}
    </div>}
    </div>
    </div>
    {!e?<p role="status">Calculando indicadores…</p>:<div aria-busy={ocupado||carregando}><CarregandoGraficos.Provider value={carregando}>{telas[pagina]()}</CarregandoGraficos.Provider>
      <p className="bi-credit">Fonte dos dados: {fontes[pagina]}. Elaboração e metodologia: GIS – Gestão Inteligente em Saúde LTDA.</p></div>}
  </article>;
}
export function montar(alvo,estudo,caminho){
  if(!document.querySelector('link[data-painel-css]')){const link=document.createElement('link');link.rel='stylesheet';const versao=(/app-([0-9a-f]+)[.]js/.exec(import.meta.url)||[])[1]||'';link.href=new URL('./app.css'+(versao?'?v='+versao:''),import.meta.url);link.dataset.painelCss='';document.head.append(link);}
  const subtela = location.hash.split('/')[3];
  const pagina = !subtela || subtela === 'inicio' ? 'inicio' : subtela === 'painel' ? 'painel' : subtela === 'metas' ? 'metas' : subtela === 'aps-procedimentos' ? 'aps_procedimentos' : subtela === 'aps' ? 'aps' : subtela === 'financeiro' ? 'financeiro' : subtela === 'regional' ? 'regional' : subtela === 'hospitalar' ? 'hospitalar' : subtela === 'cnes' ? 'cnes' : subtela === 'reprocessamentos' ? 'reprocessamentos' : subtela === 'detalhe' ? 'detalhe' : 'ambulatorial';
  const [, tipo] = location.hash.split('/');
  if (tipo === 'aps' || tipo === 'mac') { document.body.classList.add('bi-aberto'); const raiz = createRoot(alvo); raiz.render(<PainelEstudo tipo={tipo} estudo={estudo} subtela={subtela}/>); return () => { document.body.classList.remove('bi-aberto'); raiz.unmount(); }; }
  document.body.classList.add('bi-aberto');const root=createRoot(alvo);root.render(<Painel estudo={estudo} caminho={caminho} pagina={pagina}/>);return ()=>{document.body.classList.remove('bi-aberto');root.unmount();};
}
