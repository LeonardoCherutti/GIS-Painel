import React, { useEffect, useRef, useState } from 'react';
import * as echarts from 'echarts/core';
import { LineChart, BarChart, PieChart } from 'echarts/charts';
import { GridComponent, TooltipComponent, LegendComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';

echarts.use([LineChart, BarChart, PieChart, GridComponent, TooltipComponent, LegendComponent, CanvasRenderer]);
const num = new Intl.NumberFormat('pt-BR', {maximumFractionDigits:0});
const brl = new Intl.NumberFormat('pt-BR', {style:'currency',currency:'BRL'});
export const fmt = (v, tipo) => v == null ? '—' : tipo === 'moeda' ? brl.format(v) :
  tipo === 'taxa' ? Number(v).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1})+'%' : num.format(v);
const breve = (v,tipo) => v == null ? '—' : (tipo==='moeda'?'R$ ':'')+num.format(v);
const paleta = ['#138a99','#235f82','#dd885e','#61b5ae','#776eb1','#6d8795','#d0af5e'];
const eixo = {axisTick:{show:false},axisLine:{show:false},splitLine:{show:false}};
const mil = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const moedaCurta = valor => Math.abs(valor) >= 1000
  ? 'R$ ' + mil.format(valor / 1000) + ' mil'
  : breve(valor, 'moeda');

function colunasPorComplexidade(itens, largura, cores) {
  const meses = [...new Set(itens.map(item => item.mes))];
  const grupos = [...new Set(itens.map(item => item.nome))];
  const dados = new Map(meses.map(mes => [mes, new Map()]));
  for (const item of itens) dados.get(item.mes).set(item.nome, item.valor);
  const coresPorGrupo = {
    'Alta complexidade': cores.alta, 'Média complexidade': cores.media,
    'Atenção básica': cores.basica, 'Não se aplica': cores.neutro
  };
  const total = valores => [...valores.values()].reduce((soma, valor) => soma + Number(valor || 0), 0);
  const espacoPorMes = (largura - 105) / meses.length;
  return {
    legend: { top: 0, left: 0, type: 'scroll', selectedMode: false, icon: 'circle', itemWidth: 9,
      itemHeight: 9, itemGap: 16, textStyle: { color: cores.texto } },
    grid: { top: 50, left: largura < 540 ? 76 : 90, right: 12, bottom: 34 },
    tooltip: { trigger: 'axis', renderMode: 'richText', confine: true, axisPointer: { type: 'shadow' },
      formatter: pontos => {
        const mes = pontos[0]?.axisValue;
        if (!dados.has(mes)) return '';
        return [mes, ...pontos.filter(p => p.value != null && Number.isFinite(Number(p.value)))
          .map(p => p.marker + ' ' + p.seriesName + '   ' + fmt(p.value, 'moeda')),
          'Total   ' + fmt(total(dados.get(mes)), 'moeda')].join('\n');
      } },
    xAxis: { ...eixo, type: 'category', data: meses, axisLabel: { color: cores.texto, hideOverlap: true, margin: 12 } },
    yAxis: { ...eixo, type: 'value', splitNumber: 4,
      axisLabel: { color: cores.texto, formatter: moedaCurta },
      splitLine: { show: true, lineStyle: { color: cores.divisao, type: 'dashed' } } },
    series: grupos.map(nome => ({
      id: nome, name: nome, type: 'bar', stack: 'valor', barWidth: '56%', barMaxWidth: 64,
      itemStyle: { color: coresPorGrupo[nome] }, emphasis: { focus: 'series' },
      data: meses.map(mes => {
        const valores = dados.get(mes);
        const ultimo = grupos.filter(grupo => valores.get(grupo) > 0).at(-1);
        const valor = valores.get(nome) ?? null;
        if (nome !== ultimo) return { name: mes, value: valor };
        return { name: mes, value: valor, itemStyle: { borderRadius: [4, 4, 0, 0] },
          label: { show: espacoPorMes >= 88, position: 'top', distance: 5,
            color: cores.texto, fontWeight: 600, fontSize: 12, formatter: moedaCurta(total(valores)) } };
      })
    }))
  };
}
function opcoes(tipo, itens, unidade, largura, cores) {
  const texto=cores.texto;
  const comum={color:paleta,textStyle:{fontFamily:'Inter, system-ui, sans-serif',color:texto},
    tooltip:{trigger:'item',renderMode:'richText',confine:true,valueFormatter:v=>fmt(v,unidade)}};
  const cats=itens.map(x=>x.nome);
  const labels={show:true,color:texto,fontSize:12,fontWeight:600,formatter:p=>breve(p.value,unidade)};
  if (tipo === 'linha') return { ...comum, grid: { left: unidade === 'moeda' ? 90 : 60, right: 20, top: 18, bottom: 40 },
    tooltip: { ...comum.tooltip, trigger: 'axis' },
    xAxis: { ...eixo, type: 'category', data: cats, axisLabel: { color: texto, hideOverlap: true } },
    yAxis: { ...eixo, type: 'value', axisLabel: { color: texto, formatter: unidade === 'moeda' ? moedaCurta : v => num.format(v) },
      splitLine: { show: true, lineStyle: { color: cores.divisao } } },
    series: [{ type: 'line', symbolSize: 8, areaStyle: { opacity: 0.09 }, data: itens.map(x => ({ name: x.id || x.nome, value: x.valor })) }] };
  if(tipo==='rosca') return {...comum,legend:{bottom:0,left:0,type:'scroll',textStyle:{color:texto}},
    series:[{type:'pie',radius:['38%','64%'],center:['50%','46%'],avoidLabelOverlap:true,
      label:{color:texto,formatter:p=>p.percent.toLocaleString('pt-BR')+'%'},data:itens.map(x=>({name:x.nome,value:x.valor}))}]};
  if (tipo === 'colunas') return { ...comum, ...colunasPorComplexidade(itens, largura, cores) };
  const espaco=Math.min(largura*.36,Math.max(96,...cats.map(c=>c.length*5.9)));
  return {...comum,grid:{left:espaco+10,right:largura>600?96:70,top:16,bottom:12},
    xAxis:{...eixo,type:'value',show:false},yAxis:{...eixo,type:'category',inverse:true,data:cats,
      axisLabel:{interval:0,color:texto,width:espaco,overflow:'truncate',fontSize:largura<500?10:12}},
    series:[{type:'bar',barMaxWidth:100,label:{...labels,position:'right',fontSize:largura<500?10:12},data:itens.map(x=>({name:x.id||x.nome,value:x.valor}))}]};
}

export function Grafico({titulo,subtitulo,tipo='barras',itens,unidade,classe,selecionar,voltar}){
  const ref = useRef(null), atualizar = useRef(null), atual = useRef(null);
  const [tabela, setTabela] = useState(false);
  const temDados = itens.some(item => item.valor != null);
  atual.current = { itens, tipo, unidade, selecionar };

  useEffect(() => {
    if (tabela || !temDados) return;
    const dom = ref.current;
    const chart = echarts.init(dom);
    const movimento = matchMedia('(prefers-reduced-motion: reduce)');
    function desenhar() {
      const { tipo, itens, unidade } = atual.current;
      const estilo = getComputedStyle(dom);
      const cor = nome => estilo.getPropertyValue(nome).trim();
      const config = opcoes(tipo, itens, unidade, dom.clientWidth, {
        texto: cor('--ink-2'), divisao: cor('--line'), alta: cor('--c-mac'),
        media: cor('--accent'), basica: cor('--c-mon'), neutro: cor('--ink-3')
      });
      chart.setOption({ ...config, animation: !movimento.matches,
        animationDuration: 380, animationEasing: 'cubicOut',
        animationDurationUpdate: 320, animationEasingUpdate: 'cubicInOut'
      }, { replaceMerge: ['series'] });
    }
    atualizar.current = desenhar;
    const resize = new ResizeObserver(() => {
      if (chart.getWidth() === dom.clientWidth && chart.getHeight() === dom.clientHeight) return;
      chart.resize();
      desenhar();
    });
    resize.observe(dom);
    const tema = new MutationObserver(desenhar);
    tema.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    movimento.addEventListener('change', desenhar);
    chart.on('click', ev => {
      const { itens, tipo, selecionar } = atual.current;
      const item = tipo === 'colunas' ? itens.find(x => x.mes === ev.name && x.nome === ev.seriesName) : itens[ev.dataIndex];
      if (item) selecionar(item);
    });
    return () => {
      resize.disconnect();
      tema.disconnect();
      movimento.removeEventListener('change', desenhar);
      atualizar.current = null;
      chart.dispose();
    };
  }, [tabela, temDados]);
  useEffect(() => { atualizar.current?.(); }, [itens, tipo, unidade, tabela, temDados]);
  return <section className={'bi-box bi-chart '+classe} aria-label={titulo}><div className="bi-chart-head"><div><h2>{titulo}</h2>{subtitulo&&<p>{subtitulo}</p>}</div>
    <div className="bi-actions">{voltar&&<button onClick={voltar}>Subir um nível</button>}<button aria-label={(tabela?'Ver gráfico de ':'Ver valores de ')+titulo} onClick={()=>setTabela(!tabela)}>{tabela?'Gráfico':'Valores'}</button></div></div>
    {tabela?<div key="tabela" className="bi-table"><table><thead><tr><th>Categoria</th><th>Valor</th></tr></thead><tbody>{itens.map(x=><tr key={(x.mes||'')+(x.id||x.nome)}><td><button onClick={()=>selecionar(x)}>{x.mes?x.mes+' · ':''}{x.nome}</button></td><td>{fmt(x.valor,unidade)}</td></tr>)}</tbody></table></div>:
    temDados?<div key="grafico" className="bi-plot" ref={ref} role="img" aria-label={titulo}/>:<p className="bi-empty">Sem dados para os filtros selecionados.</p>}</section>;
}
