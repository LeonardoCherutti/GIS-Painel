import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { abrirDados, analisar } from './data.js';
import { inicial } from './modelo.js';
import { fmt, CarregandoGraficos, compactarTextoMoeda } from './graficos.jsx';
import { paginas } from './paginas.js';
import { rotasNativas, ordemInicio, PaginasRelatorio } from './pages-menu.jsx';
import { TelaCNES } from './cnes.jsx';
import { TelaReprocessamentos } from './reprocessamentos.jsx';
import { TelaDetalhe, DETALHES_MON } from './detalhe.jsx';
import { TelaMetas } from './metas.jsx';
import { useMetas } from './metas/api.js';
import { BotaoInfoFontes } from './info-fontes.jsx';
import { Ambulatorial, Hospitalar, Regional, Financeiro } from './paginas-mac.jsx';
import { APS, ProcedimentosAPS } from './paginas-aps.jsx';
import { mes, alternar } from './ui.jsx';
import { CabecalhoPagina, FiltrosPainel } from './painel-ui.jsx';
import { useAlturaLivre } from './altura-livre.js';
import { PainelEstudo } from './estudo.jsx';
import { ModuloSigtap } from './sigtap/modulo.jsx';
import { ModuloDemandas } from './demandas/modulo.jsx';
import { TabelaAvancada } from './tabela-avancada.jsx';
import './style.css';

// Segmentadores de cada página (painel de filtros): [chave do filtro, título].
const filtrosPagina = {
  painel: [['alertaPilar','Pilar do alerta'],['alertaSeveridade','Severidade'],['indicadorPilar','Pilar do indicador']],
  metas: [['meses','Mês']], financeiro: [['meses','Mês']], regional: [['meses','Mês'],['procedimento','Grupo, subgrupo e procedimento (principal da internação)','arvore','arvoreProcFluxo']],
  ambulatorial: [['meses','Mês'],['unidades','Estabelecimento'],['financiamento','Financiamento'],['instrumento','Instrumento de registro'],['procedimento','Grupo, subgrupo e procedimento','arvore','arvoreProcSia']],
  hospitalar: [['meses','Mês'],['unidades','Estabelecimento'],['especialidade','Especialidade do leito'],['carater','Caráter'],['procedimento','Grupo, subgrupo e procedimento (principal da internação)','arvore','arvoreProcSih']],
  aps: [['meses','Mês'],['tipoEquipe','Tipo de equipe']],
  aps_procedimentos: [['meses','Mês'],['subgrupo','Grupo e subgrupo de procedimentos','arvore']],
  cnes: [['meses','Mês'],['unidades','Estabelecimento'],['componente','Componente da mudança'],['severidade','Severidade']],
  reprocessamentos: [['mesAlta','Mês da alta'],['unidades','Estabelecimento'],['tipoUnidade','Tipo de unidade']],
  inicio: [], detalhe_sih: [], detalhe_sia: [], detalhe_servicos: [], detalhe_reproc: []
};
const titulos = {
  painel:['SIA/SIH · CNES · SIAPS · SISAB','Painel de monitoramento'], metas:['Indicadores · metas · problemas','Metas e problemas do município'],
  financeiro:['SISMAC · SIA/SIH · FNS','Financiamento e teto MAC'], ambulatorial:['SIA/SUS','Produção ambulatorial'], hospitalar:['SIH/SUS','Produção hospitalar'],
  regional:['SIH/SUS e SIA/SUS','Regionalização e acesso'], aps:['APS · SIAPS · SISAB','Atenção Primária à Saúde'],
  aps_procedimentos:['APS · SIAPS · SIGTAP','Procedimentos da Atenção Primária (SIGTAP)'], cnes:['CNES · DATASUS','CNES: capacidade instalada e mudanças'],
  reprocessamentos:['SIH/SUS · DATASUS','Reprocessamentos'], detalhe_sih:['DATASUS · Detalhe','SIH'], detalhe_sia:['DATASUS · Detalhe','SIA'], detalhe_servicos:['DATASUS · Detalhe','Serviços profissionais'], detalhe_reproc:['DATASUS · Detalhe','Reprocessamentos AIH']
};
const fontes = {
  painel:'SIA, SIH e CNES (DATASUS), SIAPS, SISAB, Relatório APS, SISMAC, FNS, IBGE e secretaria', metas:'Secretaria municipal e indicadores do monitoramento',
  financeiro:'SISMAC (teto), SIA/SIH (produção aprovada) e FNS (repasses)', ambulatorial:'SIA/SUS (DATASUS)', hospitalar:'SIH/SUS (DATASUS)',
  regional:'SIH/SUS e SIA/SUS (residência × atendimento) e secretaria', aps:'Relatório APS (cobertura, equipes e pagamento), SIAPS (produção), SISAB (validação) e SIH (ICSAP)',
  aps_procedimentos:'SIAPS, Ficha de Procedimentos (quantidade por código SIGTAP)', cnes:'CNES (DATASUS) e indicadores do monitoramento',
  reprocessamentos:'SIH/SUS (DATASUS)', detalhe_sih:'SIH/SUS (DATASUS)', detalhe_sia:'SIA/SUS (DATASUS)', detalhe_servicos:'SIH/SUS (DATASUS), serviços profissionais', detalhe_reproc:'SIH/SUS (DATASUS)'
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


function PainelExecutivo({dados, estudo, ibge}) {
  const {doc:metasDoc}=useMetas(ibge);
  const metas=metasDoc?.metas||[];
  const resumo=dados.cartoes?.[0]||{};
  const alertas=dados.alertas||[], indicadores=dados.indicadores||[];
  const emBranco=v=>v==null?'(Em branco)':v;
  const linhasAlertas=useMemo(()=>alertas.map(a=>({...a,mes_texto:a.mes||mes(a.competencia)})),[alertas]);
  const linhasIndicadores=useMemo(()=>indicadores.map(x=>({...x,ultimo_mes:x.ultimo_mes||mes(x.competencia),valor_texto:x.valor_texto||'—',variacao_mensal_texto:x.variacao_mensal_texto||'—',
    variacao_anual_texto:x.variacao_anual_texto||'—',media_12m_texto:x.media_12m_texto||'—',tendencia:x.tendencia||'—',avaliacao:x.avaliacao||'—'})),[indicadores]);
  const cards=[
    ['Alertas críticos',fmt(resumo.criticos),'Pontos de maior gravidade que pedem verificação imediata'],
    ['Alertas de atenção',fmt(resumo.atencao),'Pontos que merecem acompanhamento, menos urgentes que os críticos'],
    ['Metas atingidas (de)',!metasDoc?'…':metas.length?`${fmt(metas.filter(m=>m.status==='atingida').length)} de ${fmt(metas.length)}`:'Sem metas','Metas cadastradas na tela Metas e problemas que já foram alcançadas'],
    ['Índice de utilização do teto MAC (12 meses)',emBranco(resumo.teto),'Produção MAC aprovada nos últimos 12 meses em relação ao teto MAC do período'],
    ['Produção MAC aprovada (ambulatorial + hospitalar)',emBranco(resumo.producao),'Valor aprovado no último mês com dado, na gestão municipal'],
    ['Cobertura da Atenção Primária (publicada)',emBranco(resumo.cobertura),'Cobertura populacional publicada pelo Ministério, limitada a 100%']
  ];
  return <>
    <div className="bi-cards bi-cards-six bi-panel-cards">{cards.map(([label,value,caption])=><div className="bi-box" key={label}><strong>{compactarTextoMoeda(value)}</strong><span>{label}</span><small>{caption}</small></div>)}</div>
    <div className="bi-grids bi-panel-grid">
      <section className="bi-box bi-full bi-panel-alerts"><h2>Alertas da competência</h2>
        <p>Pontos a verificar, ordenados pela severidade registrada na fonte.</p>
        {alertas.length ? <TabelaAvancada nome="Alertas da competência" linhas={linhasAlertas} classeCelula={(campo,l)=>campo==='severidade'?'bi-severidade bi-sev-'+String(l.severidade||'').toLowerCase():''}
          colunas={[['severidade','Severidade',null,'texto'],['pilar','Pilar',null,'texto'],['titulo','Alerta',null,'texto'],['mensagem','O que verificar',null,'texto'],['mes_texto','Mês',null,{tipo:'competencia',chave:'competencia'}]]}/>
          : <div className="bi-panel-empty">Não há alertas para este município na competência.</div>}
      </section>
      <section className="bi-box bi-full bi-panel-indicators"><h2>Quadro de indicadores</h2>
        <p>Resultado de cada indicador no último mês com dado, com variação, média, tendência e avaliação.</p>
        {indicadores.length ? <TabelaAvancada nome="Quadro de indicadores" linhas={linhasIndicadores}
          classeCelula={(campo,x)=>campo==='valor_texto'?(x.valor_texto?'':'bi-sem-dado'):campo==='variacao_mensal_texto'?classeVariacao(x.variacao_mensal,x.unidade):campo==='variacao_anual_texto'?classeVariacao(x.variacao_anual,x.unidade)
            :campo==='media_12m_texto'?(x.media_12m_texto?'':'bi-sem-dado'):campo==='tendencia'?classeTendencia(x.tendencia):campo==='avaliacao'?classeAvaliacao(x.avaliacao):''}
          dicaCelula={(campo,x)=>campo==='valor_texto'?unidadeValor(x.unidade):campo==='variacao_mensal_texto'?unidadeVariacao(x.unidade):campo==='variacao_anual_texto'?'Variação em relação ao mesmo mês do ano anterior. '+unidadeVariacao(x.unidade)
            :campo==='media_12m_texto'?'Média dos 12 meses anteriores ao último mês. '+unidadeValor(x.unidade):undefined}
          colunas={[['pilar','Pilar',null,'texto'],['indicador','Indicador',null,'texto'],['ultimo_mes','Último mês',null,{tipo:'competencia',chave:'competencia'}],['valor_texto','Resultado',null,'texto'],
            ['variacao_mensal_texto','Var. mensal',null,{tipo:'texto',chave:'variacao_mensal'}],['variacao_anual_texto','Var. em 12 meses',null,{tipo:'texto',chave:'variacao_anual'}],['media_12m_texto','Média 12 meses',null,'texto'],
            ['tendencia','Tendência',null,'texto'],['avaliacao','Avaliação',null,'texto']]}/>
          : <div className="bi-panel-empty">Não há indicadores publicados para este município.</div>}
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
    <div className="bi-inicio-detalhe"><h2>Tabelas de detalhe</h2><nav aria-label="Tabelas de detalhe">{DETALHES_MON.map(([rota,,,rotulo])=><a key={rota} href={'#/mon/'+estudo.id+'/'+rota}>{rotulo}</a>)}</nav></div>
    <p className="bi-inicio-credit">Fontes: SIA/SUS, SIH/SUS, CNES, SIAPS, SISAB, SISMAC e FNS. Elaboração e metodologia: GIS – Gestão Inteligente em Saúde LTDA.</p>
  </section>;
}

function Painel({estudo,pagina}){
  const ibge = estudo.ibge || String(estudo.id).replace(/^mon-/,'');
  const [fonte,setFonte]=useState(null),[resultado,setResultado]=useState(null),[erro,setErro]=useState(''),[progresso,status]=useState('Iniciando…'),[vez,repetir]=useState(0);
  const [filtros,setFiltros]=useState(inicial),[ocupado,ocupadoEm]=useState(false);
  // Filtros que produziram o resultado em tela: enquanto diferem dos atuais, os gráficos estão carregando (não redesenham nem animam).
  const [filtrosDoResultado,definirFiltrosDoResultado]=useState(null);
  useAlturaLivre(pagina,resultado);
  const campos=filtrosPagina[pagina]||[];
  const ehDetalhe=pagina.startsWith('detalhe_');
  useEffect(()=>{
    const ctrl=new AbortController();setErro('');
    abrirDados('mon',ibge,ctrl.signal,status).then(setFonte).catch(e=>{if(!ctrl.signal.aborted)setErro(e.message||String(e));});
    return()=>ctrl.abort();
  },[vez,ibge]);
  useEffect(()=>{
    if(!fonte||ehDetalhe)return;
    let ativo=true;ocupadoEm(true);
    const pedidos=filtros;
    analisar(fonte.con,pedidos,pagina).then(r=>{if(ativo){setResultado(r);definirFiltrosDoResultado(pedidos);ocupadoEm(false);}}).catch(e=>{if(ativo){setErro(e.message||String(e));ocupadoEm(false);}});
    return()=>{ativo=false;};
  },[fonte,filtros,pagina]);
  useEffect(()=>{setResultado(null);},[pagina]);

  const mudar=(chave,id)=>setFiltros(f=>({...f,[chave]:alternar(f[chave],id)}));
  const limpar=()=>setFiltros(inicial);
  const subir=()=>setFiltros(f=>({...f,...(f.subgrupo.length?{}:{grupo:[]}),subgrupo:[],procedimento:[]}));
  const opcoes=fonte?.opcoes||{};
  // Filtro em árvore sem opções (dados antigos, sem a coluna de procedimento) não aparece.
  const camposVisiveis=campos.filter(c=>c[2]!=='arvore'||!c[3]||!fonte||opcoes[c[3]]?.length);
  const ativos=campos.flatMap(([chave])=>filtros[chave].map(id=>({chave,id,titulo:opcoes[chave]?.find(x=>x[0]===id)?.[1]||id})));
  const e=resultado;
  const carregando=!!e&&filtrosDoResultado!==filtros;
  const referencia=!fonte?'':filtros.meses.length?[...filtros.meses].sort().map(id=>opcoes.meses?.find(x=>x[0]===id)?.[1]??mes(id)).join(' – ')
    :opcoes.meses?.length?`${opcoes.meses[0][1]} – ${opcoes.meses.at(-1)[1]}`:'';
  const falha=<div role="alert">Falha ao abrir o painel: {erro} <button onClick={()=>{setFonte(null);setResultado(null);setErro('');repetir(v=>v+1);}}>Tentar novamente</button></div>;

  if(erro)return <article className="bi">{falha}</article>;
  if(pagina==='inicio')return <article className="bi"><InicioMonitoramento estudo={estudo} dados={e}/></article>;
  if(!fonte)return <article className="bi"><p role="status">{progresso}</p></article>;
  const [eyebrow,titulo]=titulos[pagina];
  const props={dados:e,filtros,setFiltros,mudar,subir,opcoes,ibge};
  const telas={
    painel:()=><PainelExecutivo dados={e} estudo={estudo} ibge={ibge}/>, metas:()=><TelaMetas {...props}/>, cnes:()=><TelaCNES {...props}/>,
    reprocessamentos:()=><TelaReprocessamentos {...props}/>, ambulatorial:()=><Ambulatorial {...props}/>, hospitalar:()=><Hospitalar {...props}/>,
    regional:()=><Regional {...props}/>, financeiro:()=><Financeiro {...props}/>, aps:()=><APS {...props}/>, aps_procedimentos:()=><ProcedimentosAPS {...props}/>,
    detalhe_sih:()=><TelaDetalhe fonte={fonte} estudo={estudo} pagina={pagina}/>, detalhe_sia:()=><TelaDetalhe fonte={fonte} estudo={estudo} pagina={pagina}/>,
    detalhe_servicos:()=><TelaDetalhe fonte={fonte} estudo={estudo} pagina={pagina}/>, detalhe_reproc:()=><TelaDetalhe fonte={fonte} estudo={estudo} pagina={pagina}/>
  };
  return <article className="bi">
    <CabecalhoPagina eyebrow={eyebrow} titulo={titulo} subtitulo={estudo.titulo+' · '+estudo.uf+(referencia?'　|　'+referencia:'')}/>
    <FiltrosPainel campos={camposVisiveis} filtros={filtros} opcoesDe={([chave,,,origem])=>opcoes[origem||chave]||[]} mudarLista={(chave,lista)=>setFiltros(f=>({...f,[chave]:lista,...(chave==='unidades'&&'tipoUnidade' in f?{tipoUnidade:[]}:{}),...(chave==='subgrupo'?{grupo:[],procedimento:[]}:{})}))} ativos={ativos} limpar={limpar}
      escolher={([chave],id,ev)=>setFiltros(f=>({...f,[chave]:ev.ctrlKey||ev.metaKey?alternar(f[chave],id):f[chave].length===1&&f[chave][0]===id?[]:[id]}))}
      remover={x=>x.chave==='grupo'?setFiltros(f=>({...f,grupo:[],subgrupo:[],procedimento:[]})):x.chave==='subgrupo'?setFiltros(f=>({...f,subgrupo:[],procedimento:[]})):mudar(x.chave,x.id)}
      menu={<PaginasRelatorio estudo={estudo} pagina={pagina}/>}/>
    {!e&&!ehDetalhe?<p role="status">Calculando indicadores…</p>:<div className="bi-conteudo" aria-busy={ocupado||carregando}><CarregandoGraficos.Provider value={carregando}>{telas[pagina]()}</CarregandoGraficos.Provider>
      <p className="bi-credit">Fonte dos dados: {fontes[pagina]}. Elaboração e metodologia: GIS – Gestão Inteligente em Saúde LTDA. <BotaoInfoFontes fonte={fonte} tipo="mon"/></p></div>}
  </article>;
}
export function montar(alvo,estudo,caminho){
  if(!document.querySelector('link[data-painel-css]')){const link=document.createElement('link');link.rel='stylesheet';const versao=(/app-([0-9a-f]+)[.]js/.exec(import.meta.url)||[])[1]||'';link.href=new URL('./app.css'+(versao?'?v='+versao:''),import.meta.url);link.dataset.painelCss='';document.head.append(link);}
  const subtela = location.hash.split('/')[3];
  const pagina = !subtela || subtela === 'inicio' ? 'inicio' : subtela === 'painel' ? 'painel' : subtela === 'metas' ? 'metas' : subtela === 'aps-procedimentos' ? 'aps_procedimentos' : subtela === 'aps' ? 'aps' : subtela === 'financeiro' ? 'financeiro' : subtela === 'regional' ? 'regional' : subtela === 'hospitalar' ? 'hospitalar' : subtela === 'cnes' ? 'cnes' : subtela === 'reprocessamentos' ? 'reprocessamentos' : subtela === 'detalhe-sih' ? 'detalhe_sih' : subtela === 'detalhe-sia' ? 'detalhe_sia' : subtela === 'detalhe-servicos' ? 'detalhe_servicos' : subtela === 'detalhe-reprocessamentos' ? 'detalhe_reproc' : 'ambulatorial';
  const [, tipo] = location.hash.split('/');
  if (tipo === 'demandas') { document.body.classList.add('bi-aberto'); const raiz = createRoot(alvo); raiz.render(<ModuloDemandas/>); return () => { document.body.classList.remove('bi-aberto'); raiz.unmount(); }; }
  if (tipo === 'sigtap') { document.body.classList.add('bi-aberto'); const raiz = createRoot(alvo); raiz.render(<ModuloSigtap/>); return () => { document.body.classList.remove('bi-aberto'); raiz.unmount(); }; }
  if (tipo === 'aps' || tipo === 'mac') { document.body.classList.add('bi-aberto'); const raiz = createRoot(alvo); raiz.render(<PainelEstudo tipo={tipo} estudo={estudo} subtela={subtela}/>); return () => { document.body.classList.remove('bi-aberto'); raiz.unmount(); }; }
  document.body.classList.add('bi-aberto');const root=createRoot(alvo);root.render(<Painel estudo={estudo} caminho={caminho} pagina={pagina}/>);return ()=>{document.body.classList.remove('bi-aberto');root.unmount();};
}
