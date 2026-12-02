import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { abrirDados, analisar } from './data.js';
import { inicial } from './modelo.js';
import { Grafico, fmt } from './graficos.jsx';
import { paginas } from './paginas.js';
import './style.css';

const chaves = {meses:'Mês',unidades:'Estabelecimento',financiamento:'Financiamento',instrumento:'Instrumento de registro'};
const chavesHospital = {meses:'Mês',unidades:'Hospital',financiamento:'Financiamento',especialidade:'Especialidade',carater:'Caráter da internação'};
const chavesRegional = {meses:'Mês'};
const chavesFinanceiro = {meses:'Mês'};
const chavesAPS = {meses:'Mês'};
const chavesProcedimentosAPS = {meses:'Mês'};
const rotasNativas = {'Painel':'/painel','Financiamento MAC':'/financeiro','Produção ambulatorial':'/ambulatorial',
  'Produção hospitalar':'/hospitalar','Regionalização e acesso':'/regional','Atenção Primária':'/aps',
  'Procedimentos da APS':'/aps-procedimentos'};
const ordemInicio = ['Painel','Metas e problemas','Financiamento MAC','Produção ambulatorial',
  'Produção hospitalar','Regionalização e acesso','Atenção Primária','Procedimentos da APS','CNES','Detalhe'];
const alternar=(itens,id)=>itens.includes(id)?itens.filter(x=>x!==id):[...itens,id];
const mes = competencia => competencia.slice(4) + '/' + competencia.slice(0, 4);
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

function PainelExecutivo({dados, estudo}) {
  const grupos = new Map();
  for (const item of dados.indicadores) {
    if (!grupos.has(item.indicador)) grupos.set(item.indicador, []);
    grupos.get(item.indicador).push(item);
  }
  const avaliacao = lista => {
    const serie = lista.slice().sort((a,b)=>a.competencia.localeCompare(b.competencia));
    const atual=serie.at(-1), anterior=serie.at(-2), base12=serie.at(-13);
    const variacao=(x,y)=>x?.valor!=null&&y?.valor!=null
      ? x.unidade==='taxa' ? x.valor-y.valor : y.valor!==0 ? 100*(x.valor-y.valor)/Math.abs(y.valor) : null
      : null;
    const mensal=variacao(atual,anterior), anual=variacao(atual,base12);
    const janela=serie.slice(-12).map(x=>Number(x.valor)).filter(Number.isFinite);
    const media=janela.length?janela.reduce((a,b)=>a+b,0)/janela.length:null;
    const tendencia=mensal==null?'Sem dado':mensal>1?'Em alta':mensal< -1?'Em queda':'Estável';
    return {...atual,anterior, mensal, anual, media, tendencia, serie};
  };
  const linhas=[...grupos.entries()].map(([indicador,lista])=>({indicador,...avaliacao(lista)}));
  const valor = nome => linhas.find(x=>x.indicador===nome);
  const alertas=(dados.alertas||[]).map(a=>({...a, competencia:a.competencia||''}));
  const criticos=Number.isFinite(estudo.criticos) ? estudo.criticos : alertas.filter(a=>String(a.severidade).toLowerCase().includes('crít')).length;
  const atencaoDeclarada=Number(estudo.detalhe?.match(/(\d+)\s+de atenção/i)?.[1]);
  const atencao=Number.isFinite(atencaoDeclarada) ? atencaoDeclarada : alertas.filter(a=>String(a.severidade).toLowerCase().includes('aten')).length;
  const cards=[
    ['Alertas críticos',String(criticos),'Conforme relatório publicado'],
    ['Alertas de atenção',String(atencao),'Conforme relatório publicado'],
    ['Metas atingidas (de)','Sem metas','Metas não incluídas na base'],
    ['Índice de utilização do teto MAC (12 meses)',fmtPainel(valor('Utilização do teto MAC em 12 meses')?.valor,'taxa'),'Última competência disponível'],
    ['Produção MAC aprovada (ambulatorial + hospitalar)',fmtPainel(valor('Produção MAC aprovada (ambulatorial + hospitalar)')?.valor,'moeda'),'Última competência disponível'],
    ['Cobertura da Atenção Primária (publicada)',fmtPainel(valor('Cobertura da Atenção Primária publicada')?.valor,'taxa'),'Última publicação disponível']
  ];
  return <>
    <div className="bi-cards bi-cards-six bi-panel-cards">{cards.map(([label,value,caption])=><div className="bi-box" key={label}><span>{label}</span><strong>{value}</strong><small>{caption}</small></div>)}</div>
    <div className="bi-grids bi-panel-grid">
      <section className="bi-box bi-full bi-panel-alerts"><h2>Alertas da competência</h2>
        <p>O relatório publicado registra {criticos} crítico(s) e {atencao} de atenção. A base nativa disponível detalha somente os alertas de regionalização.</p>
        {alertas.length ? <div className="bi-table-scroll"><table><thead><tr><th>Severidade</th><th>Pilar</th><th>Alerta</th><th>O que verificar</th><th>Mês</th></tr></thead><tbody>
          {alertas.map((a,i)=><tr key={i}><td>{a.severidade}</td><td>Regionalização</td><td>{a.titulo}</td><td>{a.mensagem}</td><td>{mes(a.competencia)}</td></tr>)}
        </tbody></table></div> : <div className="bi-panel-empty">Não há alertas estruturados disponíveis para esta tela na base publicada.</div>}
      </section>
      <section className="bi-box bi-full bi-panel-indicators"><h2>Quadro de indicadores</h2>
        <p>Último valor disponível, variações calculadas quando há série comparável e média das competências disponíveis. Metas não cadastradas aparecem como “Sem meta”.</p>
        <div className="bi-table-scroll"><table><thead><tr><th>Pilar</th><th>Indicador</th><th>Último mês</th><th>Valor</th><th>Var. mensal</th><th>Var. em 12 meses</th><th>Média 12 meses</th><th>Tendência</th><th>Avaliação</th><th>Meta definida</th><th>Situação da meta</th></tr></thead><tbody>
          {linhas.map((x,i)=><tr key={i}><td>{x.pilar}</td><td>{x.indicador}</td><td>{mes(x.competencia)}</td>
            <td className={x.valor==null?'bi-sem-dado':''} title={unidadeValor(x.unidade)}>{fmtPainel(x.valor,x.unidade)}</td>
            <td className={classeVariacao(x.mensal,x.unidade)} title={unidadeVariacao(x.unidade)}>{x.mensal==null?'—':x.unidade==='taxa'?`${x.mensal>0?'+':''}${Number(x.mensal).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1})} p.p.`:fmt(x.mensal,'taxa')}</td>
            <td className={classeVariacao(x.anual,x.unidade)} title={unidadeVariacao(x.unidade)}>{x.anual==null?'—':x.unidade==='taxa'?`${x.anual>0?'+':''}${Number(x.anual).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1})} p.p.`:fmt(x.anual,'taxa')}</td>
            <td className={x.media==null?'bi-sem-dado':''} title={`Média aritmética dos valores disponíveis na janela de 12 meses. ${unidadeValor(x.unidade)}`}>{fmtPainel(x.media,x.unidade)}</td>
            <td className={classeTendencia(x.tendencia)} title="Tendência baseada na variação mensal: alta acima de 1, queda abaixo de -1 e estável entre esses limites.">{x.tendencia}</td>
            <td className="bi-sem-dado">Sem parâmetro cadastrado</td><td className="bi-sem-dado">Sem meta</td><td></td></tr>)}
        </tbody></table></div>
      </section>
    </div>
  </>;
}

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
const kpisHospital=[['qtd','Internações MAC aprovadas (AIH)'],['valor','Valor aprovado da produção hospitalar MAC','moeda'],['permanencia','Permanência média','dias'],['mortalidade','Taxa de mortalidade hospitalar','taxa'],['eletivas','Cirurgias eletivas realizadas'],['rejeicao','Taxa de rejeição de AIH','taxa']];
const kpisRegional=[['evasaoHosp','Taxa de evasão hospitalar','taxa'],['invasaoHosp','Taxa de invasão hospitalar','taxa'],['saldo','Saldo de deslocamento hospitalar'],['evasaoAmb','Taxa de evasão ambulatorial (BPA-I, APAC e RAAS)','taxa'],['invasaoAmb','Taxa de invasão ambulatorial (BPA-I, APAC e RAAS)','taxa']];
const kpisFinanceiro=[['tetoAnual','Teto MAC anual vigente','moeda'],['utilizacao12m','Índice de utilização do teto MAC (12 meses)','taxa'],
  ['producao','Produção MAC aprovada (ambulatorial + hospitalar)','moeda'],['repasse','Repasse do FNS à MAC (sem FAEC)','moeda'],
  ['faec','Valor aprovado FAEC ambulatorial','moeda']];
const kpisAPS=[['cobertura','Cobertura da Atenção Primária (publicada)','taxa','coberturaMes'],
  ['saudeBucal','Cobertura de saúde bucal (publicada)','taxaPublicada','coberturaMes'],
  ['acs','Cobertura de agentes comunitários (publicada)','taxa','coberturaMes'],
  ['equipes','Equipes eSF e eAP pagas',null,'equipesMes'],
  ['sisab','Registros aprovados no SISAB','taxa','sisabMes'],
  ['icsap','Internações por condições sensíveis à APS','taxa','icsapMes']];
const kpisProcedimentosAPS=[['total','Procedimentos registrados na APS'],
  ['distintos','Procedimentos SIGTAP diferentes realizados na APS'],
  ['semSigtap','Procedimentos da APS sem código SIGTAP','taxa'],
  ['pressao','Aferições de pressão arterial na APS'],['glicemia','Glicemias capilares na APS'],
  ['citopatologico','Coletas de citopatológico do colo do útero na APS']];

function ComparativoProcedimentos({itens}) {
  const [ordem,ordenar]=useState('ultimo'),[desc,decrescente]=useState(true);
  const colunas=[['codigo','Código'],['procedimento','Procedimento'],['grupo','Grupo de procedimentos'],
    ['ultimo','Último mês'],['anterior','Mês anterior'],['variacao','Variação'],['media','Média mensal (12 meses)'],['total','Total em 12 meses']];
  const linhas=[...itens].sort((a,b)=>{
    const x=a[ordem],y=b[ordem];const c=typeof x==='number'&&typeof y==='number' ? x-y : String(x??'').localeCompare(String(y??''),'pt-BR');
    return (desc?-c:c)||b.ultimo-a.ultimo;
  });
  return <section className="bi-box bi-full bi-comparativo"><h2>O que mudou no último mês</h2>
    <p>Procedimentos do mês mais recente, comparados ao mês anterior e à média mensal dos últimos 12 meses. Ordene pelas colunas para identificar quedas e aumentos.</p>
    <div className="bi-table-scroll"><table><thead><tr>{colunas.map(([chave,nome])=><th key={chave} scope="col" aria-sort={ordem===chave?(desc?'descending':'ascending'):'none'}>
      <button onClick={()=>{if(ordem===chave)decrescente(v=>!v);else{ordenar(chave);decrescente(['ultimo','anterior','variacao','media','total'].includes(chave));}}}>{nome}{ordem===chave?(desc?' ↓':' ↑'):''}</button>
    </th>)}</tr></thead><tbody>{linhas.map(x=><tr key={x.codigo}>
      <td>{x.codigo}</td><td>{x.procedimento}</td><td>{x.grupo}</td><td>{fmt(x.ultimo)}</td><td>{fmt(x.anterior)}</td>
      <td>{x.variacao==null?'—':(x.variacao>0?'+':'')+fmt(x.variacao,'taxa')}</td>
      <td>{Number(x.media).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1})}</td><td>{fmt(x.total)}</td>
    </tr>)}</tbody></table></div></section>;
}

function InicioMonitoramento({estudo,caminho}) {
  const [periodo,setPeriodo]=useState('');
  useEffect(()=>{
    if(!caminho)return;
    let ativo=true;
    fetch(new URL(caminho,document.baseURI),{cache:'no-cache'}).then(r=>r.ok?r.json():null).then(m=>{
      if(!ativo||!m)return;
      const inicio=m.janela_sia?.[0], fim=m.janela_sia?.[1];
      if(inicio&&fim){const rotulo=c=>`${c.slice(4,6)}/${c.slice(0,4)}`;setPeriodo(`${rotulo(inicio)} a ${rotulo(fim)}`);}
    }).catch(()=>{});
    return()=>{ativo=false;};
  },[caminho]);
  const itens=ordemInicio.map(nome=>paginas.find(p=>p[0]===nome)).filter(Boolean);
  return <section className="bi-inicio">
    <div className="bi-inicio-head"><div>
      <div className="eyebrow">Monitoramento municipal</div>
      <h1>Monitoramento <span>{estudo.titulo}/{estudo.uf}</span></h1>
      <p>IBGE {estudo.ibge||'—'}{periodo&&` · Série de ${periodo}`}</p>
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

function PaginasRelatorio({estudo,pagina}) {
  const [aberto,setAberto]=useState(false),botao=useRef(null);
  useEffect(()=>{
    if(!aberto)return;
    const fecharTeclado=e=>{if(e.key==='Escape'){setAberto(false);botao.current?.focus();}};
    const overflow=document.body.style.overflow;
    document.body.style.overflow='hidden';
    document.addEventListener('keydown',fecharTeclado);
    return()=>{document.body.style.overflow=overflow;document.removeEventListener('keydown',fecharTeclado);};
  },[aberto]);
  const atual=pagina==='painel'?'Painel':pagina==='financeiro'?'Financiamento MAC':pagina==='hospitalar'?'Produção hospitalar':pagina==='regional'?'Regionalização e acesso':pagina==='aps'?'Atenção Primária':pagina==='aps_procedimentos'?'Procedimentos da APS':'Produção ambulatorial';
  return <>
    <button ref={botao} className="bi-page-grid-button" type="button" aria-label="Abrir páginas do relatório" title="Páginas do relatório" aria-expanded={aberto}
      onClick={()=>setAberto(true)}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="5" height="5" rx="1"/><rect x="9.5" y="3" width="5" height="5" rx="1"/><rect x="16" y="3" width="5" height="5" rx="1"/><rect x="3" y="9.5" width="5" height="5" rx="1"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/><rect x="16" y="9.5" width="5" height="5" rx="1"/><rect x="3" y="16" width="5" height="5" rx="1"/><rect x="9.5" y="16" width="5" height="5" rx="1"/><rect x="16" y="16" width="5" height="5" rx="1"/></svg>
    </button>
    {aberto&&<div className="bi-page-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setAberto(false);}}>
      <section className="bi-page-modal" role="dialog" aria-modal="true" aria-labelledby="bi-page-modal-title">
        <div className="bi-page-modal-head"><h2 id="bi-page-modal-title">Páginas do relatório</h2>
          <button type="button" className="bi-page-modal-close" aria-label="Fechar páginas do relatório" onClick={()=>{setAberto(false);botao.current?.focus();}}>×</button></div>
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

function Painel({estudo,caminho,pagina}){
  const inicio = pagina === 'inicio';
  const monitoramento = pagina === 'painel';
  const hospitalar = pagina === 'hospitalar';
  const regional = pagina === 'regional';
  const financeiro = pagina === 'financeiro';
  const aps = pagina === 'aps';
  const apsProcedimentos = pagina === 'aps_procedimentos';
  const [fonte,setFonte]=useState(null),[resultado,setResultado]=useState(null),[erro,setErro]=useState(''),[progresso,status]=useState('Lendo o manifesto…'),[vez,repetir]=useState(0);
  const [grupoSerie,selecionarGrupoSerie]=useState('');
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
    if(inicio)return;
    abrirDados(caminho,estudo.id,ctrl.signal,status).then(d=>{dados=d;if(ctrl.signal.aborted)d.fechar();else setFonte(d);}).catch(e=>{if(!ctrl.signal.aborted)setErro(e.message);});
    return ()=>{ctrl.abort();dados?.fechar();};
  },[vez,caminho,estudo.id,inicio]);
  useEffect(()=>{if(!fonte||inicio)return;let ativo=true;ocupadoEm(true);
    analisar(fonte.con,filtros,pagina).then(r=>{if(ativo){setResultado(r);ocupadoEm(false);}}).catch(e=>{if(ativo)setErro(e.message);});
    return ()=>{ativo=false;};
  },[fonte,filtros,pagina,inicio]);
  const mudar=(key,id)=>setFiltros(f=>({...f,[key]:alternar(f[key],id)}));
  const limpar=()=>{setFiltros(inicial);abrirFiltros(false);};
  const nivel=filtros.subgrupo.length?'procedimento':filtros.grupo.length?'subgrupo':'grupo';
  const subir=()=>setFiltros(f=>({...f,...(f.subgrupo.length?{}:{grupo:[]}),subgrupo:[],procedimento:[]}));
  const ativos=Object.entries(filtros).flatMap(([key,lista])=>lista.map(id=>({key,id,titulo:(key === 'meses' ? aps ? fonte?.opcoes.aps : financeiro ? fonte?.opcoes.financas : fonte?.opcoes.meses : hospitalar ? fonte?.opcoes.hospital?.[key] : fonte?.opcoes[key])?.find(x=>x[0]===id)?.[1]||id})));
  const e=resultado;
  const referencia = fonte && (filtros.meses.length ? [...filtros.meses].sort() : aps || apsProcedimentos || financeiro
    ? [(apsProcedimentos ? fonte.opcoes.apsProcedimentos : aps ? fonte.opcoes.aps : fonte.opcoes.financas)[0][0],
       (apsProcedimentos ? fonte.opcoes.apsProcedimentos : aps ? fonte.opcoes.aps : fonte.opcoes.financas).at(-1)[0]]
    : fonte.manifesto[hospitalar || regional ? 'janela_sih' : 'janela_sia']).map(mes).join(' – ');
  if(inicio)return <article className="bi"><InicioMonitoramento estudo={estudo} caminho={caminho}/></article>;
  return <article className="bi">
    <div className="bi-heading">
      <div><div className="eyebrow">Monitoramento · {monitoramento ? 'SIA/SIH · CNES · SIAPS · SISAB' : apsProcedimentos ? 'APS · SIAPS · SIGTAP' : aps ? 'APS · SIAPS · SISAB' : financeiro ? 'SISMAC · SIA/SIH · FNS' : regional ? 'SIH/SUS e SIA/SUS' : hospitalar ? 'SIH/SUS' : 'SIA/SUS'}</div><h1>{monitoramento ? 'Painel de monitoramento' : apsProcedimentos ? 'Procedimentos da Atenção Primária (SIGTAP)' : aps ? 'Atenção Primária à Saúde' : financeiro ? 'Financiamento e teto MAC' : regional ? 'Regionalização e acesso' : 'Produção ' + (hospitalar ? 'hospitalar' : 'ambulatorial')}</h1>
        <p>{estudo.titulo} · {estudo.uf}{fonte && '　|　' + referencia}</p></div>
      {estudo.link && <div className="bi-links"><PaginasRelatorio estudo={estudo} pagina={pagina}/>
        <a className="btn" href={estudo.link} target="_blank" rel="noopener">Relatório completo no Power BI</a></div>}
    </div>
    {fonte && !monitoramento && <div className="bi-controles" ref={controles}>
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
        {Object.entries(apsProcedimentos ? chavesProcedimentosAPS : aps ? chavesAPS : financeiro ? chavesFinanceiro : regional ? chavesRegional : hospitalar ? chavesHospital : chaves).map(([key,titulo]) => <div className="bi-campo" key={key}>
          <span>{titulo}</span><Menu titulo={filtros[key].length ? filtros[key].length + ' selecionado(s)' : 'Todos'}>
            {(key === 'meses' ? apsProcedimentos ? fonte.opcoes.apsProcedimentos : aps ? fonte.opcoes.aps : financeiro ? fonte.opcoes.financas : fonte.opcoes.meses : hospitalar ? fonte.opcoes.hospital[key] : fonte.opcoes[key]).map(([id,texto]) => <label key={id}><input type="checkbox"
              checked={filtros[key].includes(id)} onChange={() => mudar(key,id)}/>{texto}</label>)}
          </Menu>
        </div>)}
        <button className="bi-limpar-modal" onClick={limpar}>Limpar filtros</button>
      </aside>}
    </div>}
    {erro?<div role="alert">Falha ao abrir o painel. <button onClick={()=>{setFonte(null);setResultado(null);setErro('');repetir(v=>v+1);}}>Tentar novamente</button></div>:!e?<p role="status">{fonte?'Calculando indicadores…':progresso}</p>:
    <div aria-busy={ocupado}>{monitoramento ? <PainelExecutivo dados={e} estudo={estudo}/> : <><div className={'bi-cards' + (hospitalar || aps || apsProcedimentos ? ' bi-cards-six' : financeiro ? ' bi-cards-finance' : '')}>{(apsProcedimentos ? kpisProcedimentosAPS : aps ? kpisAPS : financeiro ? kpisFinanceiro : regional ? kpisRegional : hospitalar ? kpisHospital : kpis).map(([key,label,tipo,mesChave]) => <div key={key} className="bi-box">
      <span>{label}</span><strong>{financeiro && key === 'utilizacao12m' && e.cartoes[0][key] == null ? 'Sem dado' : fmt(e.cartoes[0][key],tipo)}</strong>
      <small>{apsProcedimentos ? 'Período ' + referencia : aps ? e.cartoes[0][mesChave] ? (filtros.meses.length > 1 && ['sisab','icsap'].includes(key) ? 'Período ' + referencia : 'Referência ' + mes(e.cartoes[0][mesChave])) : 'Sem publicação no recorte'
        : financeiro && key === 'tetoAnual' ? 'Teto vigente' : financeiro && key === 'utilizacao12m' ? 'Série de 12 meses indisponível' : 'Período ' + (financeiro && key !== 'repasse' && !filtros.meses.length ? '09/2025 – 09/2026' : referencia)}</small>
    </div>)}</div>
    {regional && e.alertas.length > 0 && <aside className="bi-insight" aria-label="Alerta de regionalização">
      <span>{e.alertas[0].severidade} · {mes(e.alertas[0].competencia)}</span>
      <strong>{e.alertas[0].titulo}</strong><p>{e.alertas[0].mensagem}</p>
    </aside>}
    <div className="bi-grids">
    {apsProcedimentos ? <>
    <Grafico inicial="qtd" alternavel={false} classe="bi-pair bi-aps-proc-pair"
      titulos={['Procedimentos da APS por grupo, subgrupo e procedimento (12 meses)']}
      subtitulo={[...filtros.grupo,...filtros.subgrupo].join(' › ')}
      itens={Object.entries(e.hierarquia.filter(x=>(!filtros.grupo.length||filtros.grupo.includes(x.grupo))&&(!filtros.subgrupo.length||filtros.subgrupo.includes(x.subgrupo)))
        .reduce((acc,x)=>{const nome=filtros.subgrupo.length?x.procedimento:filtros.grupo.length?x.subgrupo:x.grupo;acc[nome]=(acc[nome]||0)+x.qtd;return acc;},{}))
        .map(([nome,qtd])=>({id:nome,nome,qtd}))}
      selecionar={x=>filtros.subgrupo.length?null:filtros.grupo.length?setFiltros(f=>({...f,subgrupo:[x.nome]})):setFiltros(f=>({...f,grupo:[x.nome]}))}
      voltar={filtros.grupo.length?subir:null}/>
    <Grafico inicial="qtd" alternavel={false} tipo="linha" classe="bi-pair bi-aps-proc-pair"
      titulos={['Procedimentos SIGTAP diferentes realizados']}
      subtitulo="Variedade mensal de procedimentos com código SIGTAP."
      itens={e.distintos} selecionar={x=>mudar('meses',x.id)}/>
    <Grafico inicial="qtd" alternavel={false} tipo="aps-grupos" classe="bi-full bi-aps-proc-full"
      titulos={['Procedimentos da APS por mês e grupo']}
      controle={<label className="bi-chart-filter">Grupo de procedimentos<select value={grupoSerie} onChange={ev=>selecionarGrupoSerie(ev.target.value)}>
        <option value="">Todos</option>{[...new Set(e.grupos.map(x=>x.grupo))].sort((a,b)=>a.localeCompare(b,'pt-BR')).map(g=><option key={g}>{g}</option>)}
      </select></label>}
      itens={e.grupos.filter(x=>!grupoSerie||x.grupo===grupoSerie)}/>
    <Grafico inicial="qtd" alternavel={false} tipo="aps-acompanhados" classe="bi-full bi-aps-proc-full"
      titulos={['Procedimentos acompanhados']}
      subtitulo="Pressão arterial, glicemia capilar e citopatológico do colo do útero."
      itens={e.acompanhados} selecionar={x=>mudar('meses',x.id)}/>
    <ComparativoProcedimentos itens={e.comparativo}/>
    </> : aps ? <>
    <Grafico inicial="qtd" alternavel={false} unidadeFixa="taxa" tipo="aps-cobertura" classe="bi-full bi-aps-full"
      titulos={['Cobertura publicada (%)']} subtitulo="Percentuais publicados pelo Ministério da Saúde, limitados a 100%."
      itens={e.cobertura} selecionar={x=>mudar('meses',x.id)}/>
    <Grafico inicial="qtd" alternavel={false} tipo="linha" classe="bi-full bi-aps-full"
      titulos={['Atendimentos individuais na APS']} subtitulo="Soma das categorias profissionais (SIAPS)."
      itens={e.atendimentos} selecionar={x=>mudar('meses',x.id)}/>
    <Grafico inicial="qtd" alternavel={false} tipo="aps-visitas" classe="bi-pair bi-aps-pair"
      titulos={['Visitas domiciliares e atendimentos odontológicos']}
      itens={e.visitas} selecionar={x=>mudar('meses',x.id)}/>
    <Grafico inicial="qtd" alternavel={false} classe="bi-pair bi-aps-pair"
      titulos={['Atendimentos individuais por categoria profissional (12 meses)']}
      itens={e.profissionais}/>
    <Grafico inicial="qtd" alternavel={false} tipo="aps-equipes" classe="bi-pair bi-aps-pair"
      titulos={['Equipes: teto, credenciadas e pagas']}
      subtitulo="Última parcela de pagamento disponível no recorte."
      itens={e.equipes}/>
    <Grafico inicial="qtd" alternavel={false} unidadeFixa="moeda" tipo="linha" classe="bi-pair bi-aps-pair"
      titulos={['Repasse efetivo da APS']}
      subtitulo="Por parcela de pagamento, todos os planos orçamentários."
      itens={e.repasse} selecionar={x=>mudar('meses',x.id)}/>
    <Grafico inicial="qtd" alternavel={false} unidadeFixa="taxa" tipo="linha" classe="bi-pair bi-aps-pair"
      titulos={['Registros aprovados no SISAB (%)']} subtitulo="Aprovados ÷ enviados, todas as fichas."
      itens={e.sisab} selecionar={x=>mudar('meses',x.id)}/>
    <Grafico inicial="qtd" alternavel={false} unidadeFixa="taxa" tipo="linha-alerta" classe="bi-pair bi-aps-pair"
      titulos={['Internações por condições sensíveis à APS (%)']}
      subtitulo="Residentes, sem obstetrícia. Alta persistente sugere baixa resolutividade da Atenção Primária."
      itens={e.icsap} selecionar={x=>mudar('meses',x.id)}/>
    </> : financeiro ? <>
    <Grafico inicial="qtd" alternavel={false} unidadeFixa="moeda" tipo="teto-linhas" classe="bi-full bi-finance-line"
      titulos={['Produção MAC aprovada e teto MAC mensal']}
      subtitulo="Produção ambulatorial + hospitalar aprovada com financiamento MAC, sob gestão municipal, comparada ao teto anual ÷ 12."
      itens={e.producaoTeto} selecionar={x=>mudar('meses',x.id)}/>
    <Grafico inicial="qtd" alternavel={false} unidadeFixa="taxa" tipo="colunas-simples" classe="bi-pair bi-finance-small"
      titulos={['Utilização do teto MAC no mês (%)']}
      subtitulo="Referência gerencial: abaixo de 80% pode indicar subutilização; acima de 100%, produção acima do teto. Não é parâmetro oficial."
      itens={e.utilizacao} selecionar={x=>mudar('meses',x.id)}/>
    <Grafico inicial="qtd" alternavel={false} unidadeFixa="taxa" tipo="colunas-simples" classe="bi-pair bi-finance-small"
      titulos={['Utilização do teto MAC em 12 meses (%)']}
      subtitulo="Produção dos 12 meses terminados no mês ÷ teto dos mesmos meses. Sem dados calculados na fonte recebida."
      itens={e.utilizacao12m} mensagemVazia="Série de 12 meses indisponível na base recebida." selecionar={x=>mudar('meses',x.id)}/>
    <Grafico inicial="qtd" alternavel={false} unidadeFixa="moeda" tipo="componentes" classe="bi-full bi-finance-line"
      titulos={['Valor aprovado por componente']}
      subtitulo="MAC ambulatorial e hospitalar (dentro do teto) e FAEC (financiamento próprio, fora do teto)."
      itens={e.componentes} selecionar={x=>mudar('meses',x.id)}/>
    <Grafico inicial="qtd" alternavel={false} unidadeFixa="moeda" tipo="colunas-simples" classe="bi-pair bi-finance-small"
      titulos={['Evolução do teto MAC']} subtitulo="Teto financeiro anual da gestão municipal no SISMAC."
      itens={e.evolucao}/>
    <Grafico inicial="qtd" alternavel={false} unidadeFixa="moeda" classe="bi-pair bi-finance-small"
      titulos={['Composição do teto vigente']}
      subtitulo="Parcela sem incentivos e incentivos incorporados ao teto (valores anuais)."
      itens={e.composicao}/>
    <Grafico inicial="qtd" alternavel={false} unidadeFixa="moeda" tipo="colunas-simples" classe="bi-full bi-finance-line"
      titulos={['Repasse do FNS à MAC por mês (sem FAEC)']}
      subtitulo="Valor líquido repassado pelo Fundo Nacional de Saúde ao grupo de Média e Alta Complexidade. Repasse não é teto."
      itens={e.repasses} selecionar={x=>mudar('meses',x.id)}/>
    </> : regional ? <>
    <Grafico inicial="qtd" alternavel={false} unidadeFixa="taxa" tipo="duas-linhas"
      titulos={['Evasão e invasão hospitalar (%)']} subtitulo="Evasão: residentes internados fora. Invasão: internações de não residentes no município."
      classe="bi-pair bi-regional-series" itens={e.hospitalar} selecionar={x=>mudar('meses',x.id)}/>
    <Grafico inicial="qtd" alternavel={false} unidadeFixa="taxa" tipo="duas-linhas"
      titulos={['Evasão e invasão ambulatorial (%)']} subtitulo="Só BPA-I, APAC e RAAS: o BPA consolidado não informa residência."
      classe="bi-pair bi-regional-series" itens={e.ambulatorial} selecionar={x=>mudar('meses',x.id)}/>
    <Grafico inicial="qtd" alternavel={false} limite={10}
      titulos={['Para onde vão os residentes (internações, 12 meses)']}
      subtitulo="Municípios que mais internam residentes: referências de que o município depende."
      classe="bi-pair bi-regional-ranking" itens={e.saidasHosp}/>
    <Grafico inicial="qtd" alternavel={false} limite={10}
      titulos={['De onde vêm os pacientes atendidos (internações, 12 meses)']}
      subtitulo="Municípios de residência dos pacientes internados no município."
      classe="bi-pair bi-regional-ranking" itens={e.entradasHosp}/>
    <Grafico inicial="qtd" alternavel={false} limite={10}
      titulos={['Para onde vão os residentes (ambulatorial, 12 meses)']}
      subtitulo="Procedimentos individualizados de residentes feitos em outros municípios."
      classe="bi-pair bi-regional-ranking" itens={e.saidasAmb}/>
    <Grafico inicial="qtd" alternavel={false} limite={10}
      titulos={['Hospitais de referência dos residentes (12 meses)']}
      subtitulo="Estabelecimentos de outros municípios que mais internam residentes."
      classe="bi-pair bi-regional-ranking" itens={e.hospitaisReferencia}/>
    <Grafico inicial="qtd" alternavel={false} tipo="saldo" classe="bi-full bi-regional-saldo"
      titulos={['Saldo de deslocamento hospitalar']}
      subtitulo="Internações de não residentes − internações de residentes fora. Saldo positivo indica município de referência."
      itens={e.saldo} selecionar={x=>mudar('meses',x.id)}/>
    </> : hospitalar ? <>
    <Grafico inicial="qtd" tipo="linha" classe="bi-full bi-line"
      titulos={['Internações MAC aprovadas','Valor aprovado das internações MAC']}
      subtitulo="AIH aprovadas por competência (financiamento MAC, gestão municipal)." itens={e.linhas}
      selecionar={x=>mudar('meses',x.id)}/>
    <Grafico inicial="qtd" titulos={['Internações por especialidade (12 meses)','Valor aprovado por especialidade (12 meses)']}
      subtitulo="Todas as AIH aprovadas sob gestão municipal." classe="bi-pair bi-middle" itens={e.especialidades}
      selecionar={x=>mudar('especialidade',x.id)}/>
    <Grafico inicial="qtd" titulos={['Internações por hospital (12 meses)','Valor aprovado por hospital (12 meses)']}
      limite={10} subtitulo="Os 10 estabelecimentos com mais internações na medida selecionada."
      classe="bi-pair bi-middle" itens={e.hospitais} selecionar={x=>mudar('unidades',x.id)}/>
    <Grafico inicial="qtd" alternavel={false} unidadeFixa="dias" tipo="linha"
      titulos={['Permanência média (dias)']} subtitulo="Dias de permanência ÷ AIH aprovadas, sem longa permanência."
      classe="bi-pair bi-middle" itens={e.permanencia} selecionar={x=>mudar('meses',x.id)}/>
    <Grafico inicial="qtd" alternavel={false} unidadeFixa="taxa" tipo="linha"
      titulos={['Taxa de mortalidade hospitalar (%)']} subtitulo="Óbitos ÷ AIH aprovadas."
      classe="bi-pair bi-middle" itens={e.mortalidade} selecionar={x=>mudar('meses',x.id)}/>
    <Grafico inicial="qtd" alternavel={false} tipo="colunas-simples"
      titulos={['Cirurgias eletivas']} subtitulo="AIH eletivas com procedimento cirúrgico."
      classe="bi-pair bi-middle" itens={e.cirurgias} selecionar={x=>mudar('meses',x.id)}/>
    <Grafico inicial="qtd" alternavel={false} unidadeFixa="taxa" tipo="linha"
      titulos={['Rejeição de AIH (%)']} subtitulo="AIH rejeitadas ÷ apresentadas."
      classe="bi-pair bi-middle" itens={e.rejeicao} selecionar={x=>mudar('meses',x.id)}/>
    <Grafico inicial="qtd" titulos={['Procedimentos mais frequentes (12 meses)','Procedimentos de maior valor (12 meses)']}
      limite={15} subtitulo="Procedimentos com mais AIH aprovadas na medida selecionada."
      classe="bi-full bi-last" itens={e.procedimentos} selecionar={x=>mudar('procedimento',x.id)}/>
    </> : <>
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
    </>}
    </div></>}<p className="bi-credit">Fonte dos dados: {monitoramento ? 'SIA, SIH, dados publicados de APS, financiamento MAC e regionalização' : apsProcedimentos ? 'SIAPS, Ficha de Procedimentos (quantidade por código SIGTAP; sem estabelecimento nem equipe)' : aps ? 'Relatório APS (cobertura, equipes e pagamento), SIAPS (produção), SISAB (validação) e SIH (ICSAP)' : financeiro ? 'SISMAC (teto), SIA/SIH (produção aprovada) e FNS (repasses)' : regional ? 'SIH/SUS e SIA/SUS (residência × atendimento)' : hospitalar ? 'SIH/SUS (DATASUS)' : 'SIA/SUS (DATASUS)'}. {regional && 'Indicadores de regulação dependem de dados informados pela secretaria. '}Elaboração e metodologia: GIS – Gestão Inteligente em Saúde LTDA.</p></div>}
  </article>;
}
export function montar(alvo,estudo,caminho){
  if(!document.querySelector('link[data-painel-css]')){const link=document.createElement('link');link.rel='stylesheet';link.href=new URL('./app.css',import.meta.url);link.dataset.painelCss='';document.head.append(link);}
  const subtela = location.hash.split('/')[3];
  const pagina = !subtela || subtela === 'inicio' ? 'inicio' : subtela === 'painel' ? 'painel' : subtela === 'aps-procedimentos' ? 'aps_procedimentos' : subtela === 'aps' ? 'aps' : subtela === 'financeiro' ? 'financeiro' : subtela === 'regional' ? 'regional' : subtela === 'hospitalar' ? 'hospitalar' : 'ambulatorial';
  document.body.classList.add('bi-aberto');const root=createRoot(alvo);root.render(<Painel estudo={estudo} caminho={caminho} pagina={pagina}/>);return ()=>{document.body.classList.remove('bi-aberto');root.unmount();};
}
