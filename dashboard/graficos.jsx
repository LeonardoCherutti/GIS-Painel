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
function opcoes(tipo, itens, unidade, largura, cores) {
  const texto=cores.texto, fundo=cores.fundo;
  const comum={animation:false,color:paleta,textStyle:{fontFamily:'Inter, system-ui, sans-serif',color:texto},
    tooltip:{trigger:'item',renderMode:'richText',confine:true,valueFormatter:v=>fmt(v,unidade)}};
  const cats=itens.map(x=>x.nome);
  const labels={show:true,color:texto,fontSize:12,fontWeight:600,formatter:p=>breve(p.value,unidade)};
  if(tipo==='linha') return {...comum,grid:{left:20,right:20,top:30,bottom:35},
    xAxis:{...eixo,type:'category',data:cats,axisLabel:{color:texto,hideOverlap:true,fontWeight:600}},
    yAxis:{...eixo,type:'value',show:false},series:[{type:'line',smooth:0.3,symbol:'circle',symbolSize:8,
      lineStyle:{width:3},areaStyle:{opacity:0.30},label:{...labels,position:'top',backgroundColor:fundo,padding:[2,4],borderRadius:3},
      labelLayout:{hideOverlap:true},data:itens.map(x=>x.valor)}]};
  if(tipo==='rosca') return {...comum,legend:{bottom:0,left:0,type:'scroll',textStyle:{color:texto}},
    series:[{type:'pie',radius:['38%','64%'],center:['50%','46%'],avoidLabelOverlap:true,
      label:{color:texto,formatter:p=>p.percent.toLocaleString('pt-BR')+'%'},data:itens.map(x=>({name:x.nome,value:x.valor}))}]};
  if(tipo==='colunas'){
    const meses=[...new Set(itens.map(x=>x.mes))], series=[...new Set(itens.map(x=>x.nome))];
    return {...comum,legend:{top:0,left:0,type:'scroll',textStyle:{color:texto}},grid:{top:42,left:14,right:14,bottom:30},
      xAxis:{...eixo,type:'category',data:meses,axisLabel:{color:texto,hideOverlap:true}},yAxis:{...eixo,type:'value',show:false},
      series:series.map(nome=>({name:nome,type:'bar',stack:'valor',barMaxWidth:120,
        label:{...labels,position:'inside',color:'#fff',formatter:p=>p.value?breve(p.value,unidade):''},
        labelLayout:{hideOverlap:true},data:meses.map(m=>itens.find(x=>x.mes===m && x.nome===nome)?.valor??null)}))};
  }
  const espaco=Math.min(largura*.36,Math.max(96,...cats.map(c=>c.length*5.9)));
  return {...comum,grid:{left:espaco+10,right:largura>600?96:70,top:16,bottom:12},
    xAxis:{...eixo,type:'value',show:false},yAxis:{...eixo,type:'category',inverse:true,data:cats,
      axisLabel:{interval:0,color:texto,width:espaco,overflow:'truncate',fontSize:largura<500?10:12}},
    series:[{type:'bar',barMaxWidth:100,label:{...labels,position:'right',fontSize:largura<500?10:12},data:itens.map(x=>x.valor)}]};
}

export function Grafico({titulo,subtitulo,tipo='barras',itens,unidade,classe,selecionar,voltar}){
  const ref=useRef(null), inst=useRef(null), ultimo=useRef(null);
  const [tabela,setTabela]=useState(false);
  ultimo.current={itens,tipo,unidade,selecionar};
  useEffect(()=>{
    if(!ref.current||!itens.length)return;
    const dom=ref.current, chart=echarts.init(dom);inst.current=chart;
    function desenhar(){
      const {tipo,itens,unidade}=ultimo.current, estilo=getComputedStyle(dom);
      chart.resize();chart.setOption(opcoes(tipo,itens,unidade,dom.clientWidth,{texto:estilo.getPropertyValue('--ink-2').trim(),fundo:estilo.getPropertyValue('--surface').trim()}),true);
    }
    desenhar();const resize=new ResizeObserver(desenhar);resize.observe(dom);
    const tema=new MutationObserver(desenhar);tema.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
    chart.on('click',ev=>{
      const {itens,tipo,selecionar}=ultimo.current;
      const item=tipo==='colunas'?itens.find(x=>x.mes===ev.name&&x.nome===ev.seriesName):itens[ev.dataIndex];
      if(item)selecionar(item);
    });
    return ()=>{resize.disconnect();tema.disconnect();chart.dispose();inst.current=null;};
  },[itens,tabela]);
  return <section className={'bi-chart '+classe} aria-label={titulo}><div className="bi-chart-head"><div><h2>{titulo}</h2>{subtitulo&&<p>{subtitulo}</p>}</div>
    <div className="bi-actions">{voltar&&<button onClick={voltar}>Subir um nível</button>}<button aria-label={(tabela?'Ver gráfico de ':'Ver valores de ')+titulo} onClick={()=>setTabela(!tabela)}>{tabela?'Gráfico':'Valores'}</button></div></div>
    {tabela?<div key="tabela" className="bi-table"><table><thead><tr><th>Categoria</th><th>Valor</th></tr></thead><tbody>{itens.map(x=><tr key={(x.mes||'')+(x.id||x.nome)}><td><button onClick={()=>selecionar(x)}>{x.mes?x.mes+' · ':''}{x.nome}</button></td><td>{fmt(x.valor,unidade)}</td></tr>)}</tbody></table></div>:
    itens.some(x=>x.valor!=null)?<div key="grafico" className="bi-plot" ref={ref} role="img" aria-label={titulo}/>:<p className="bi-empty">Sem dados para os filtros selecionados.</p>}</section>;
}
