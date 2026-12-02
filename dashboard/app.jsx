import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import * as echarts from 'echarts/core';
import { BarChart, LineChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { abrirDados, analisar } from './data.js';
import './style.css';

echarts.use([BarChart, LineChart, GridComponent, TooltipComponent, CanvasRenderer]);
const inteiro = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const reais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const formatar = (v, formato = inteiro) => v == null ? '—' : formato.format(v);
const inicial = { meses: [], unidades: [], grupo: '', subgrupo: '' };
const alternar = (lista, valor) => lista.includes(valor) ? lista.filter(item => item !== valor) : [...lista, valor];
const mes = v => v.slice(4) + '/' + v.slice(0, 4);

function Selecao({ titulo, opcoes, selecionados, alterar }) {
  return <details className="bi-select"><summary>{titulo} <b>{selecionados.length || 'Todos'}</b></summary>
    <div className="bi-opcoes">{opcoes.map(([id, texto]) => <label key={id}><input type="checkbox" checked={selecionados.includes(id)} onChange={() => alterar(alternar(selecionados, id))}/>{texto}</label>)}</div>
  </details>;
}

function Serie({ dados, selecionar }) {
  const alvo = useRef(null);
  useEffect(() => {
    const grafico = echarts.init(alvo.current);
    const texto = getComputedStyle(alvo.current).getPropertyValue('--ink-2').trim();
    grafico.setOption({
      animation: false, color: ['#138a99'], grid: { left: 55, right: 20, top: 18, bottom: 44 },
      tooltip: { trigger: 'axis', renderMode: 'richText', valueFormatter: v => formatar(v) },
      xAxis: { type: 'category', data: dados.map(x => x.rotulo), axisLabel: { color: texto, hideOverlap: true } },
      yAxis: { type: 'value', axisLabel: { color: texto, formatter: v => inteiro.format(v) }, splitLine: { lineStyle: { opacity: 0.25 } } },
      series: [{ name: 'Procedimentos', type: 'line', symbolSize: 8, showSymbol: true, connectNulls: false,
        areaStyle: { opacity: 0.09 }, data: dados.map(x => x.qtd) }]
    });
    grafico.on('click', ev => selecionar(dados[ev.dataIndex].competencia));
    const obs = new ResizeObserver(() => grafico.resize()); obs.observe(alvo.current);
    return () => { obs.disconnect(); grafico.dispose(); };
  }, [dados, selecionar]);
  return <div className="bi-serie" ref={alvo} role="img" aria-label="Evolução mensal dos procedimentos ambulatoriais MAC. Os valores estão na tabela abaixo."/>;
}

function Painel({ estudo, caminho }) {
  const [fonte, setFonte] = useState(null), [resultado, setResultado] = useState(null);
  const [progresso, setProgresso] = useState('Lendo o manifesto de Nova Trento…');
  const [erro, setErro] = useState(''), [tentativa, repetir] = useState(0);
  const [filtros, setFiltros] = useState(inicial), [busca, setBusca] = useState('');
  useEffect(() => {
    const ctrl = new AbortController(); let dados;
    abrirDados(caminho, estudo.id, ctrl.signal, setProgresso).then(d => {
      dados = d; if (ctrl.signal.aborted) d.fechar(); else setFonte(d);
    }).catch(e => { if (!ctrl.signal.aborted) { console.error(e); setErro('Não foi possível abrir o motor analítico ou os dados desta versão.'); } });
    return () => { ctrl.abort(); dados?.fechar(); };
  }, [caminho, estudo.id, tentativa]);
  useEffect(() => {
    let atual = true; setResultado(null);
    if (fonte) analisar(fonte.con, filtros).then(r => { if (atual) setResultado(r); })
      .catch(e => { if (atual) { console.error(e); setErro('Falha ao consultar o recorte selecionado.'); } });
    return () => { atual = false; };
  }, [fonte, filtros]);
  const altera = patch => setFiltros(f => ({ ...f, ...patch }));
  const selecionarMes = React.useCallback(id => setFiltros(f => ({ ...f, meses: alternar(f.meses, id) })), []);
  const reset = () => { setFiltros(inicial); setBusca(''); };
  const rankMax = resultado?.ranking[0]?.valor || 1;
  const detalhes = resultado?.detalhes.filter(x => (x.nome || '').toLocaleLowerCase('pt-BR').includes(busca.toLocaleLowerCase('pt-BR')));
  return <section className="bi">
    <div className="bi-heading"><div><div className="eyebrow">Monitoramento · SIA/SUS</div><h1>Produção ambulatorial</h1>
      <p>{estudo.titulo} · {estudo.uf}{fonte && '　|　' + fonte.manifesto.janela_sia.map(mes).join(' – ')}</p></div>
      {estudo.link && <a className="btn" href={estudo.link} target="_blank" rel="noopener">Relatório completo no Power BI</a>}</div>
    {erro ? <div role="alert" className="bi-box">{erro} <button className="btn" onClick={() => { setErro(''); setFonte(null); repetir(v => v + 1); }}>Tentar novamente</button></div>
    : !fonte ? <p className="bi-box" role="status">{progresso}</p> : <>
    <div className="bi-filtros"><Selecao titulo="Competência" opcoes={fonte.meses.map(x => [x.competencia, x.rotulo])} selecionados={filtros.meses} alterar={meses => altera({ meses })}/>
      <Selecao titulo="Estabelecimento" opcoes={fonte.unidades.map(x => [x.cnes, x.estabelecimento + ' · ' + x.cnes])} selecionados={filtros.unidades} alterar={unidades => altera({ unidades })}/>
      {filtros.grupo && <button className="btn" onClick={() => altera({ grupo: '', subgrupo: '' })}>{filtros.grupo} ×</button>}
      {filtros.subgrupo && <button className="btn" onClick={() => altera({ subgrupo: '' })}>{filtros.subgrupo} ×</button>}
      <button className="bi-limpar" onClick={reset}>Limpar filtros</button></div>
    {!resultado ? <p role="status">Consultando indicadores…</p> : <>
    <div className="bi-cards">{[['Valor aprovado', formatar(resultado.totais.valor, reais)], ['Quantidade aprovada', formatar(resultado.totais.qtd)], ['Estabelecimentos com produção', formatar(resultado.totais.unidades)]].map(([label, v]) => <div key={label} className="bi-box"><span>{label}</span><strong>{v}</strong><small>Gestão municipal · SIA</small></div>)}</div>
    <div className="bi-grid"><section className="bi-box"><h2>Procedimentos ambulatoriais MAC</h2><p>Indicador municipal por competência. O filtro de estabelecimento se aplica aos cartões e ao detalhamento.</p>
      <Serie dados={resultado.serie} selecionar={selecionarMes}/><details><summary>Ver valores por competência</summary><table><thead><tr><th>Competência</th><th>Procedimentos</th></tr></thead><tbody>{resultado.serie.map(s => <tr key={s.competencia}><td><button onClick={() => selecionarMes(s.competencia)}>{s.rotulo}</button></td><td>{formatar(s.qtd)}</td></tr>)}</tbody></table></details></section>
    <section className="bi-box"><h2>Valor por estabelecimento</h2><p>Selecione uma unidade para filtrar a produção.</p><div className="bi-ranking">{resultado.ranking.map(r => <button key={r.cnes} aria-pressed={filtros.unidades.includes(r.cnes)} onClick={() => altera({ unidades: alternar(filtros.unidades, r.cnes) })}><span>{r.estabelecimento || r.cnes}</span><b>{formatar(r.valor, reais)}</b><i style={{ width: Math.max(0, r.valor / rankMax * 100) + '%' }}/></button>)}{!resultado.ranking.length && 'Sem produção no recorte selecionado.'}</div></section></div>
    <section className="bi-box"><div className="bi-heading"><div><h2>{filtros.grupo ? 'Subgrupos' : 'Grupos de procedimentos'}</h2><p>{filtros.grupo || 'Selecione um grupo para abrir seus subgrupos.'}</p></div><input type="search" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar nesta tabela" aria-label="Buscar nesta tabela"/></div>
    <div className="bi-tabela"><table><thead><tr><th>{filtros.grupo ? 'Subgrupo' : 'Grupo'}</th><th>Quantidade aprovada</th><th>Valor aprovado</th></tr></thead><tbody>{detalhes.map(d => <tr key={d.nome}><td><button onClick={() => { setBusca(''); altera(filtros.grupo ? { subgrupo: filtros.subgrupo === d.nome ? '' : d.nome } : { grupo: d.nome, subgrupo: '' }); }}>{d.nome || 'Sem classificação'}</button></td><td>{formatar(d.qtd)}</td><td>{formatar(d.valor, reais)}</td></tr>)}</tbody></table>{!detalhes.length && <p>Nenhum resultado para a seleção.</p>}</div></section>
    </>}</>}</section>;
}
export function montar(alvo, estudo, caminho) {
  if (!document.querySelector("link[data-painel-css]")) {
    const link = document.createElement("link"); link.rel = "stylesheet"; link.href = new URL("./app.css", import.meta.url);
    link.dataset.painelCss = ""; document.head.append(link);
  }
  const root = createRoot(alvo); root.render(<Painel estudo={estudo} caminho={caminho}/>); return () => root.unmount();
}
