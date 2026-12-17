import React, { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { explicacaoDoGrafico } from './explicacoes.js';
import * as echarts from 'echarts/core';
import { LineChart, BarChart, PieChart, CustomChart } from 'echarts/charts';
import { GridComponent, TooltipComponent, LegendComponent, TitleComponent, MarkLineComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';

echarts.use([LineChart, BarChart, PieChart, CustomChart, GridComponent, TooltipComponent, LegendComponent, TitleComponent, MarkLineComponent, CanvasRenderer]);
// Verdadeiro enquanto a página busca dados de filtros novos: os gráficos mantêm o desenho anterior, mostram o carregamento
// e só redesenham (com a animação de transição) quando os dados novos chegam.
export const CarregandoGraficos = createContext(false);
// Conteúdo do gráfico (não a identidade do array): dados iguais não animam de novo.
const assinar = itens => itens.map(x => [x.id ?? '', x.nome ?? '', x.mes ?? '', x.serie ?? '', x.valor ?? '', x.qtd ?? ''].join('\u0001')).join('\u0002');
const num = new Intl.NumberFormat('pt-BR', {maximumFractionDigits:0});
const brl = new Intl.NumberFormat('pt-BR', {style:'currency',currency:'BRL'});
const brl0 = new Intl.NumberFormat('pt-BR', {style:'currency',currency:'BRL',maximumFractionDigits:0});
const taxaPublicada = new Intl.NumberFormat('pt-BR', {minimumFractionDigits:1,maximumFractionDigits:1,roundingMode:'halfEven'});
export const fmt = (v, tipo) => v == null ? '—' : tipo === 'moeda' ? brl.format(v) : tipo === 'moeda0' ? brl0.format(v) :
  tipo === 'taxaPublicada' ? taxaPublicada.format(v)+'%' :
  tipo === 'taxa' ? Number(v).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1})+'%' :
  tipo === 'dias' ? Number(v).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1})+' dias' :
  tipo === 'dec1' ? Number(v).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1}) : tipo === 'moeda2' ? brl.format(v) : num.format(v);
// Valor financeiro compacto (cards e rótulos de gráfico): a partir de R$ 10.000 trunca em mil, Mi e Bi (R$ 10 mil, R$ 1,1Mi); abaixo disso mostra o valor exato.
// As dicas (tooltips) e as tabelas continuam com o valor exato (fmt 'moeda').
const ESCALAS_MOEDA = [[1e9, 'Bi'], [1e6, 'Mi'], [1e3, ' mil']];
export function moedaCompacta(v) {
  const n = Number(v);
  if (v == null || !Number.isFinite(n)) return '—';
  const a = Math.abs(n);
  if (a < 10000) return brl.format(n);
  const [base, sufixo] = ESCALAS_MOEDA.find(([b]) => a >= b);
  return (n < 0 ? '-' : '') + 'R$ ' + (Math.floor(a / base * 10 + 1e-9) / 10).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + sufixo;
}
// Cards recebem o valor já formatado como texto (R$ 1.234.567,89): troca só os valores em reais a partir de R$ 10.000; o resto passa como veio.
export function compactarTextoMoeda(texto) {
  if (typeof texto !== 'string') return texto;
  const m = /^(-?)R\$\s*(-?)([0-9]{1,3}(?:\.[0-9]{3})*|[0-9]+)(?:,([0-9]+))?$/.exec(texto.trim());
  if (!m) return texto;
  const n = Number(m[3].replaceAll('.', '') + '.' + (m[4] || '0')) * (m[1] || m[2] ? -1 : 1);
  return Math.abs(n) >= 10000 ? moedaCompacta(n) : texto;
}
const breve = (v,tipo) => v == null ? '—' : tipo === 'taxa' ? Number(v).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%' :
  tipo === 'dias' || tipo === 'dec1' ? Number(v).toLocaleString('pt-BR',{maximumFractionDigits:1}) :
  tipo === 'moeda' ? (Math.abs(Number(v)) >= 10000 ? moedaCompacta(v) : 'R$ ' + num.format(v)) : num.format(v);
const paleta = ['#138a99','#235f82','#dd885e','#61b5ae','#776eb1','#6d8795','#d0af5e'];
const eixo = {axisTick:{show:false},axisLine:{show:false},splitLine:{show:false}};
// Cor com transparência (aceita #rgb, #rrggbb e rgb()/rgba()).
const alfa = (cor, a) => {
  const h = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(cor).trim());
  if (h) { const x = h[1].length === 3 ? [...h[1]].map(c => c + c).join('') : h[1]; const n = parseInt(x, 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
  const r = /^rgba?\(([^)]+)\)/.exec(String(cor).trim());
  if (r) { const [R, G, B] = r[1].split(/[\s,/]+/); return `rgba(${R},${G},${B},${a})`; }
  return a ? cor : 'transparent';
};
// Área das linhas de série única: degradê que some antes de chegar ao eixo.
// altura: fração do gráfico (do topo da linha para baixo) em que o degradê some. Com várias séries ele é mais curto, para as áreas não se cobrirem.
const areaGradiente = (cor, altura = .8, opacidade = .32) => ({ color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: alfa(cor, opacidade) }, { offset: altura, color: alfa(cor, 0) }]) });
// Taxas de evolução (linha de referência em zero): a área acima de zero mantém a cor da série e a abaixo de zero fica vermelha, cada uma esvaecendo a partir do ponto mais distante do zero.
// O degradê segue a caixa da área (do maior valor ao menor, com o zero dentro); sem valores abaixo de zero fica o degradê comum.
const areaGradienteZero = (cor, vermelho, valores, opacidade = .32) => {
  const v = valores.map(Number).filter(Number.isFinite), alto = Math.max(0, ...v), baixo = Math.min(0, ...v);
  if (baixo >= 0) return areaGradiente(cor);
  if (alto <= 0) return { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: alfa(vermelho, 0) }, { offset: 1, color: alfa(vermelho, opacidade) }]) };
  const zero = alto / (alto - baixo);
  return { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
    { offset: 0, color: alfa(cor, opacidade) }, { offset: zero, color: alfa(cor, 0) },
    { offset: zero, color: alfa(vermelho, 0) }, { offset: 1, color: alfa(vermelho, opacidade) }]) };
};
// Padrão das colunas (o de "Valor aprovado por complexidade"): espessura proporcional ao espaço, cantos de cima arredondados e linhas de grade tracejadas.
const COLUNA = { barWidth: '56%', barMaxWidth: 64 };
const gradeTracejada = cores => ({ splitNumber: 4, splitLine: { show: true, lineStyle: { color: cores.divisao, type: 'dashed' } } });
// Barras deitadas: ocupam a altura de cada categoria, até um limite.
const BARRA = { barWidth: '62%', barMaxWidth: 40 };
const moedaCurta = valor => breve(valor, 'moeda');

function colunasPorComplexidade(itens, largura, cores, unidade) {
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
    grid: { top: 50, left: 14, right: 12, bottom: 34 },
    tooltip: { trigger: 'axis', renderMode: 'richText', confine: true, axisPointer: { type: 'shadow' },
      formatter: pontos => {
        const mes = pontos[0]?.axisValue;
        if (!dados.has(mes)) return '';
        return [mes, ...pontos.filter(p => p.value != null && Number.isFinite(Number(p.value)))
          .map(p => p.marker + ' ' + p.seriesName + '   ' + fmt(p.value, unidade)),
          'Total   ' + fmt(total(dados.get(mes)), unidade)].join('\n');
      } },
    xAxis: { ...eixo, type: 'category', data: meses, axisLabel: { color: cores.texto, hideOverlap: true, margin: 12 } },
    yAxis: { ...eixo, type: 'value', splitNumber: 4,
      axisLabel: { show: false },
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
            color: cores.texto, fontWeight: 600, fontSize: 12, formatter: unidade === 'moeda' ? moedaCurta(total(valores)) : num.format(total(valores)) } };
      })
    }))
  };
}
function opcoes(tipo, itens, unidade, largura, cores, serie) {
  const texto=cores.texto;
  const comum={color:paleta,textStyle:{fontFamily:'Inter, system-ui, sans-serif',color:texto},
    tooltip:{trigger:'item',renderMode:'richText',confine:true,valueFormatter:v=>fmt(v,unidade)}};
  const cats=itens.map(x=>x.nome);
  const labels={show:true,color:texto,fontSize:12,fontWeight:600,formatter:p=>breve(p.value,unidade)};
  if (tipo === 'serie') return {...comum,...opcoesSerie(itens, unidade, largura, cores, serie)};
  if (tipo === 'cnes-medicos' || tipo === 'cnes-servicos') {
    const series = tipo === 'cnes-medicos'
      ? [['Médicos especialistas SUS',cores.mon,'qtdEspecialistas'],['Médicos SUS',cores.basica,'qtdMedicos']]
      : [['Serviços especializados com atendimento SUS',cores.mon,'qtdServicos'],['Habilitações vigentes',cores.basica,'qtdHabilitacoes']];
    return {...comum,legend:{top:0,left:0,type:'scroll',icon:'circle',itemWidth:9,itemHeight:9,textStyle:{color:texto}},
      grid:{left:12,right:12,top:48,bottom:40},tooltip:{...comum.tooltip,trigger:'axis'},
      xAxis:{...eixo,type:'category',data:cats,axisLabel:{color:texto,hideOverlap:true}},
      yAxis:{...eixo,type:'value',show:false},
      series:series.map(([name,color,key])=>({name,type:'line',smooth:.3,smoothMonotone:'x',symbol:'circle',symbolSize:7,
        lineStyle:{width:2.5,color},itemStyle:{color,borderWidth:0},label:{show:true,position:key==='qtdMedicos'||key==='qtdHabilitacoes'?'bottom':'top',distance:6,color:texto,fontSize:10,fontWeight:600,
          formatter:p=>p.value==null?'':num.format(p.value)},data:itens.map(x=>({name:x.id,value:x[key]}))}))};
  }
  if (tipo === 'cnes-fluxos') return {...comum,
    legend:{top:0,left:0,icon:'circle',itemWidth:9,itemHeight:9,textStyle:{color:texto}},
    grid:{left:12,right:12,top:48,bottom:38},tooltip:{...comum.tooltip,trigger:'axis',axisPointer:{type:'shadow'}},
    xAxis:{...eixo,type:'category',data:cats,axisLabel:{color:texto,hideOverlap:true}},yAxis:{...eixo,type:'value',axisLabel:{show:false},...gradeTracejada(cores)},
    series:[['Entradas de profissionais SUS',cores.ok,'entradas'],['Saídas de profissionais SUS',cores.alerta,'saidas']].map(([name,color,key])=>({name,type:'bar',barMaxWidth:32,barGap:'10%',barCategoryGap:'34%',itemStyle:{color,borderRadius:[4,4,0,0]},label:{show:true,position:'top',color:texto,fontSize:10,fontWeight:600,formatter:p=>p.value==null?'':num.format(p.value)},data:itens.map(x=>({name:x.id,value:x[key]}))}))};
  if (tipo === 'aps-grupos' || tipo === 'aps-acompanhados') {
    const grupos = tipo === 'aps-grupos' ? [...new Set(itens.map(x=>x.grupo))] : ['pressao','glicemia','citopatologico'];
    const meses = [...new Map(itens.map(x=>[x.id,x.nome])).entries()];
    const nomes = {pressao:'Pressão arterial',glicemia:'Glicemia capilar',citopatologico:'Citopatológico do colo do útero'};
    const coresSerie = [cores.mon,cores.basica,cores.alerta,'#d7ad25','#8065aa','#ba6b96','#718b91'];
    return {...comum,legend:{top:0,left:0,type:'scroll',icon:'circle',itemWidth:9,itemHeight:9,textStyle:{color:texto}},
      tooltip:{...comum.tooltip,trigger:'axis'},grid:{left:12,right:14,top:52,bottom:38},
      xAxis:{...eixo,type:'category',data:meses.map(x=>x[1]),axisLabel:{color:texto,hideOverlap:true}},
      yAxis:{...eixo,type:'value',show:false},
      series:grupos.map((g,i)=>({name:nomes[g]||g,type:'line',smooth:.3,smoothMonotone:'x',symbol:'circle',symbolSize:7,
        lineStyle:{width:2.5,color:coresSerie[i%coresSerie.length]},itemStyle:{color:coresSerie[i%coresSerie.length],borderWidth:0},
        label:{show:tipo==='aps-acompanhados',position:'top',distance:6,color:texto,fontSize:11,fontWeight:600,
          formatter:p=>breve(p.value,'')},
        data:meses.map(([id])=>({name:id,value:tipo==='aps-grupos'
          ? (itens.find(x=>x.id===id&&x.grupo===g)?.qtd??null)
          : itens.find(x=>x.id===id)?.[g]??null}))}))};
  }
  if (tipo === 'aps-cobertura' || tipo === 'aps-visitas') {
    const series = tipo === 'aps-cobertura'
      ? [['Atenção Primária',cores.mon,'cobertura'],['Saúde bucal',cores.basica,'saudeBucal'],['Agentes comunitários',cores.ok,'acs']]
      : [['Visitas domiciliares',cores.mon,'visitas'],['Atendimentos odontológicos',cores.basica,'odontologia']];
    return {...comum,legend:{top:0,left:0,type:'scroll',icon:'circle',itemWidth:9,itemHeight:9,textStyle:{color:texto}},
      grid:{left:12,right:12,top:55,bottom:38},
      tooltip:{...comum.tooltip,trigger:'axis',valueFormatter:v=>fmt(v,unidade)},
      xAxis:{...eixo,type:'category',data:cats,axisLabel:{color:texto,hideOverlap:true}},
      yAxis:{...eixo,type:'value',show:false},
      series:series.map(([name,color,key])=>({name,type:'line',smooth:0.3,smoothMonotone:'x',
        symbol:'circle',symbolSize:7,lineStyle:{width:2.5,color},itemStyle:{color,borderWidth:0},
        label:{show:tipo==='aps-visitas' || key==='saudeBucal',position:key==='odontologia'?'bottom':'top',
          distance:7,color:texto,fontSize:11,fontWeight:600,
          formatter:p=>tipo==='aps-cobertura' && p.value===100?'':breve(p.value,unidade)},
        data:itens.map(x=>({name:x.id,value:x[key]}))}))};
  }
  if (tipo === 'aps-equipes') return {...comum,
    legend:{top:0,left:0,icon:'circle',itemWidth:9,itemHeight:9,textStyle:{color:texto}},
    grid:{left:Math.min(210,largura*.36),right:45,top:43,bottom:14},
    tooltip:{...comum.tooltip,trigger:'axis',axisPointer:{type:'shadow'}},
    xAxis:{...eixo,type:'value',show:false},
    yAxis:{...eixo,type:'category',inverse:true,data:cats,
      axisLabel:{color:texto,width:Math.min(195,largura*.32),overflow:'truncate'}},
    series:[['Teto',cores.neutro,'teto'],['Credenciadas',cores.basica,'credenciado'],['Pagas',cores.mon,'pago']]
      .map(([name,color,key])=>({name,type:'bar',barMaxWidth:16,itemStyle:{color},
        label:{show:true,position:'right',color:texto,fontSize:11,formatter:p=>p.value==null?'':num.format(p.value)},
        data:itens.map(x=>({name:x.id,value:x[key]}))}))};
  if (tipo === 'teto-linhas' || tipo === 'componentes') {
    const series = tipo === 'teto-linhas'
      ? [['Produção MAC aprovada',cores.mon,'producao'],['Teto MAC mensal',cores.alerta,'teto']]
      : [['MAC ambulatorial',cores.mon,'amb_mac'],['MAC hospitalar',cores.basica,'hosp_mac'],
         ['FAEC ambulatorial','#d5ab25','amb_faec'],['FAEC hospitalar',cores.alerta,'hosp_faec']];
    return {...comum,
      legend:{top:0,left:0,type:'scroll',icon:'circle',itemWidth:9,itemHeight:9,textStyle:{color:texto}},
      grid:{left:12,right:12,top:50,bottom:38},
      tooltip:{...comum.tooltip,trigger:'axis',valueFormatter:v=>fmt(v,'moeda')},
      xAxis:{...eixo,type:'category',data:cats,axisLabel:{color:texto,hideOverlap:true}},
      yAxis:{...eixo,type:'value',show:false},
      series:series.map(([name,color,key])=>({name,type:'line',smooth:0.3,smoothMonotone:'x',
        connectNulls:false,symbol:'circle',symbolSize:7,lineStyle:{width:2.5,color},
        itemStyle:{color,borderWidth:0},
        label:{show:tipo==='teto-linhas',position:key==='teto'?'top':'bottom',distance:7,
          color:texto,fontSize:11,fontWeight:600,formatter:p=>breve(p.value,'moeda')},
        data:itens.map(x=>({name:x.id,value:x[key]}))}))};
  }
  if (tipo === 'duas-linhas') return { ...comum,
    legend:{top:0,left:0,icon:'circle',itemWidth:9,itemHeight:9,textStyle:{color:texto}},
    grid:{left:12,right:12,top:52,bottom:42},
    tooltip:{...comum.tooltip,trigger:'axis',valueFormatter:v=>fmt(v,'taxa')},
    xAxis:{...eixo,type:'category',data:cats,axisLabel:{color:texto,hideOverlap:true}},
    yAxis:{...eixo,type:'value',show:false},
    series:[['Evasão',cores.alerta,'evasao'],['Invasão',cores.mon,'invasao']].map(([name,color,key])=>({
      name,type:'line',smooth:0.3,smoothMonotone:'x',symbol:'circle',symbolSize:8,
      lineStyle:{width:2.5,color},itemStyle:{color,borderWidth:0},
      label:{show:true,position:key==='evasao'?'top':'bottom',distance:7,color:texto,fontSize:11,fontWeight:600,
        formatter:p=>breve(p.value,'taxa')},
      data:itens.map(x=>({name:x.id,value:x[key]}))
    }))};
  if (tipo === 'meta-linhas') return { ...comum,
    legend:{top:0,left:0,icon:'circle',itemWidth:9,itemHeight:9,textStyle:{color:texto}},
    grid:{left:12,right:12,top:52,bottom:42},
    tooltip:{...comum.tooltip,trigger:'axis'},
    xAxis:{...eixo,type:'category',data:cats,axisLabel:{color:texto,hideOverlap:true}},
    yAxis:{...eixo,type:'value',show:false},
    series:[['Resultado do indicador selecionado',cores.media,'valor'],['Meta do indicador selecionado',cores.alerta,'meta']].map(([name,color,key])=>({
      name,type:'line',smooth:.3,symbol:'circle',symbolSize:7,lineStyle:{width:2.5,color},itemStyle:{color,borderWidth:0},
      connectNulls:false,label:{show:true,position:'top',distance:7,color:texto,fontSize:11,fontWeight:600,formatter:p=>p.value==null?'':breve(p.value,unidade)},
      data:itens.map(x=>({name:x.id||x.nome,value:x[key]}))
    }))};
  if (tipo === 'saldo') return {...comum,grid:{left:10,right:10,top:30,bottom:42},
    xAxis:{...eixo,type:'category',data:cats,axisLabel:{color:texto,hideOverlap:true}},
    yAxis:{...eixo,type:'value',show:false},
    series:[{type:'bar',...COLUNA,itemStyle:{color:cores.mon,borderRadius:3},
      label:{...labels,position:'bottom',distance:6},data:itens.map(x=>({name:x.id,value:x.valor}))}]};
  if (tipo === 'linha' || tipo === 'linha-alerta') return { ...comum, grid: { left: 10, right: 10, top: 32, bottom: 40 },
    tooltip: { ...comum.tooltip, trigger: 'axis' },
    xAxis: { ...eixo, type: 'category', data: cats, axisLabel: { color: texto, hideOverlap: true } },
    yAxis: { ...eixo, type: 'value', show: false },
    series: [{ type: 'line', smooth: 0.3, smoothMonotone: 'x', symbol: 'circle', symbolSize: 7, lineStyle: { width: 2.5 },
      itemStyle: { color: tipo==='linha-alerta'?cores.alerta:paleta[0], borderWidth: 0 }, label: { ...labels, position: 'top', distance: 7 }, labelLayout: { hideOverlap: true },
      areaStyle: areaGradiente(tipo==='linha-alerta'?cores.alerta:paleta[0]), data: itens.map(x => ({ name: x.id || x.nome, value: x.valor })) }] };
  if (tipo === 'colunas-simples') return { ...comum, grid: {left: 10,right: 10,top: 35,bottom: 40},
    tooltip: { ...comum.tooltip, trigger: 'axis', axisPointer: { type: 'shadow' } },
    xAxis: { ...eixo,type:'category',data:cats,axisLabel:{color:texto,hideOverlap:true}},
    yAxis: { ...eixo,type:'value',axisLabel:{show:false},...gradeTracejada(cores) },
    series: [{type:'bar',...COLUNA,itemStyle:{color:paleta[0],borderRadius:[4,4,0,0]},
      label:{...labels,position:'top',distance:5},labelLayout:{hideOverlap:true},data:itens.map(x=>({name:x.id||x.nome,value:x.valor}))}]};
  // Rosca: o total fica no centro do anel.
  if(tipo==='rosca') return {...comum,legend:{bottom:0,left:0,type:'scroll',textStyle:{color:texto}},
    title:{text:breve(itens.reduce((s,x)=>s+(Number(x.valor)||0),0),unidade),subtext:'Total',left:'center',top:'39%',itemGap:2,textStyle:{color:texto,fontSize:20,fontWeight:700,textBorderColor:cores.fundo,textBorderWidth:3},subtextStyle:{color:texto,opacity:.7,fontSize:12,textBorderColor:cores.fundo,textBorderWidth:3}},
    series:[{type:'pie',radius:['38%','64%'],center:['50%','46%'],avoidLabelOverlap:true,
      label:{color:texto,formatter:p=>breve(p.value,unidade)+' · '+p.percent.toLocaleString('pt-BR')+'%'},data:itens.map(x=>({name:x.nome,value:x.valor,...(x.cor?{itemStyle:{color:cores[x.cor]??x.cor}}:{})}))}]};
  if (tipo === 'colunas') return { ...comum, ...colunasPorComplexidade(itens, largura, cores, unidade) };
  const espaco=Math.min(largura*.36,Math.max(96,...cats.map(c=>c.length*5.9)));
  return {...comum,grid:{left:espaco+10,right:largura>600?96:70,top:16,bottom:12},
    xAxis:{...eixo,type:'value',show:false},yAxis:{...eixo,type:'category',inverse:true,data:cats,
      axisLabel:{interval:0,color:texto,width:espaco,overflow:'truncate',fontSize:largura<500?10:12}},
    series:[{type:'bar',...BARRA,itemStyle:{borderRadius:[0,4,4,0]},label:{...labels,position:'right',fontSize:largura<500?10:12},data:itens.map(x=>({name:x.id||x.nome,value:x.valor,...(x.cor?{itemStyle:{color:cores[x.cor]??x.cor,borderRadius:[0,4,4,0]}}:{})}))}]};
}

function dadosDaMedida(linhas, medida, tipo, limite) {
  if (tipo === 'serie') return linhas.map(x => ({ ...x, valor: x.valor == null ? null : Number(x.valor) }));
  const dados = linhas.map(item => ({ ...item, valor: tipo === 'aps-cobertura'
    ? (item.cobertura ?? item.saudeBucal ?? item.acs ?? null) : tipo === 'aps-grupos'
      ? item.qtd : tipo === 'aps-acompanhados'
      ? (item.pressao ?? item.glicemia ?? item.citopatologico ?? null) : tipo === 'aps-visitas'
      ? (item.visitas ?? item.odontologia ?? null) : tipo === 'aps-equipes'
        ? (item.teto ?? item.credenciado ?? item.pago ?? null) : tipo.startsWith('cnes-')
          ? (item.qtd ?? item.qtdEspecialistas ?? item.qtdServicos ?? item.entradas ?? null) : tipo === 'duas-linhas'
    ? (item.evasao ?? item.invasao ?? null) : tipo === 'teto-linhas'
      ? (item.producao ?? item.teto ?? null) : tipo === 'componentes'
        ? (item.amb_mac ?? item.hosp_mac ?? item.amb_faec ?? item.hosp_faec ?? null)
          : item[medida] == null ? null : Number(item[medida]) }));
  if (['linha','linha-alerta','colunas','colunas-simples','saldo','duas-linhas','meta-linhas','teto-linhas','componentes','aps-cobertura','aps-visitas','aps-equipes','aps-grupos','aps-acompanhados','cnes-medicos','cnes-fluxos','cnes-servicos'].includes(tipo)) return dados;
  const ranking = dados.filter(item => item.valor != null && item.valor !== 0)
    .sort((a, b) => b.valor - a.valor || a.nome.localeCompare(b.nome, 'pt-BR'));
  if (!limite) return ranking;
  // O relatório usa DENSE_RANK: empates ocupam a mesma posição.
  const corte = [...new Set(ranking.map(item => item.valor))][limite - 1];
  return corte == null ? ranking : ranking.filter(item => item.valor >= corte);
}

// Texto branco ou escuro, o que contrastar melhor com o fundo do rótulo (cores em #rrggbb; outras ficam com texto branco).
const textoSobre = cor => {
  const m = /^#([0-9a-f]{6})$/i.exec(String(cor));
  if (!m) return '#fff';
  const [r, g, b] = [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16));
  return (.299 * r + .587 * g + .114 * b) / 255 > .62 ? '#14212b' : '#fff';
};

// Gráfico genérico de séries (colunas, linhas ou barras; agrupado, empilhado ou 100%). Itens: { nome (categoria), serie, valor }.
function opcoesSerie(itens, unidade, largura, cores, cfg = {}) {
  const { forma = 'coluna', empilhado = false, eixo2 = [], unidade2 = '', rotulos = true, cor = {}, legenda = true, area = false, espelhado = false, piramide = false, linhaZero = false, segmentos = false, compactarAusentes = false, rotulosNaVariacao = false, linhas: nomesLinha = [] } = cfg; // linhas: séries desenhadas como linha no mesmo eixo das colunas
  const destaque = new Set((cfg.destaque || []).map(String));
  const texto = cores.texto, SEP = '\u0000';
  const cats = [...new Set(itens.map(x => x.nome))];
  const seriesEncontradas = [...new Set(itens.map(x => x.serie ?? ''))];
  const series = cfg.ordemSeries?.length
    ? [...cfg.ordemSeries.filter(n => seriesEncontradas.includes(n)), ...seriesEncontradas.filter(n => !cfg.ordemSeries.includes(n))]
    : seriesEncontradas;
  const valor = new Map(itens.map(x => [x.nome + SEP + (x.serie ?? ''), x.valor]));
  const horizontal = forma === 'barra';
  // Segmentos: cada fatia tem um comprimento mínimo (5% da maior barra) para caber o próprio valor; rótulos e dicas seguem mostrando o valor real.
  const maiorTotal = Math.max(0, ...cats.map(c => series.filter(n => !eixo2.includes(n)).reduce((soma, n) => soma + Number(valor.get(c + SEP + n) || 0), 0)));
  // piramide: duas séries lado a lado no mesmo eixo; a primeira (Homens) é desenhada à esquerda do zero, mas rótulos e dicas mostram o valor real.
  const lado = nome => piramide && nome === series[0] ? -1 : 1;
  const visual = v => segmentos && horizontal && empilhado && empilhado !== '100' && Number(v) > 0 ? Math.max(Number(v), maiorTotal * .05) : v;
  // Poucas colunas = barras largas e espaço de sobra: o valor cresce. Muitas colunas: fonte compacta.
  const fonteRotulo = horizontal || forma === 'linha' ? 11 : cats.length <= 4 ? 16 : cats.length <= 8 ? 14 : cats.length <= 14 ? 12 : 11;
  const total = c => series.filter(n => !eixo2.includes(n)).reduce((soma, n) => soma + Number(valor.get(c + SEP + n) || 0), 0);
  const u = nome => eixo2.includes(nome) ? unidade2 : unidade;
  const rotulo = (v, nome) => v == null ? '' : empilhado === '100' ? Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 0 }) + '%' : breve(v, u(nome));
  const barras = series.filter(n => !eixo2.includes(n) && !(forma === 'linha' && !horizontal));
  // segmentos: cada segmento mostra o próprio valor (dentro) e o total fica no fim da barra (série auxiliar invisível).
  const somaNoTopo = empilhado && empilhado !== '100' && barras.length > 1 && !segmentos;
  // Empilhado: rótulo só do total, em cima do último segmento (padrão do gráfico por complexidade); 100%: percentuais dentro dos segmentos.
  const comRotulo = rotulos && (!empilhado || barras.length <= 1 || segmentos || (empilhado === '100' && series.length <= 3));
  const dentro = empilhado && barras.length > 1;
  const topo = new Map(cats.map(c => [c, barras.filter(n => Number(valor.get(c + SEP + n)) > 0).at(-1)]));
  // Em colunas agrupadas, o ECharts reserva uma posição para cada série global,
  // mesmo quando a categoria não possui aquele dado. O modo compacto desenha
  // somente as barras existentes e calcula a posição dentro de cada categoria.
  const posicaoCompacta = new Map(cats.flatMap(c => {
    const presentes = barras.filter(n => valor.get(c + SEP + n) != null);
    return presentes.map((n, i) => [c + SEP + n, [i, presentes.length]]);
  }));
  const colunaCompacta = compactarAusentes && !horizontal && !empilhado && forma === 'coluna';
  // Linha de uma série: degradê inteiro. Várias séries com cfg.area: degradê curto em cada uma.
  const areaUnica = forma === 'linha' && !horizontal && series.length === 1;
  const areaMultipla = area && forma === 'linha' && !horizontal && series.length > 1;
  // Nome da série única (aparece na dica): "Valor" só para dinheiro; quantidades, taxas e médias têm o próprio nome.
  const nomePadrao = { moeda: 'Valor', moeda0: 'Valor', moeda2: 'Valor', taxa: 'Variação', taxaPublicada: 'Taxa', dias: 'Média de permanência', dec1: 'Média' }[unidade] || 'Quantidade';
  // rotulosNaVariacao (linhas): o primeiro mês sempre mostra o valor; os seguintes só quando o valor mostrado muda em relação ao mês anterior.
  // Rótulos do mesmo mês que se encostariam são empilhados na vertical (o de valor menor fica rente ao ponto), sem se sobrepor.
  const variacaoLinha = rotulosNaVariacao && forma === 'linha' && !horizontal && !linhaZero;
  const mostraRotulo = (c, indice, nome) => {
    const v = valor.get(c + SEP + nome);
    if (v == null) return false;
    const anterior = indice > 0 ? valor.get(cats[indice - 1] + SEP + nome) : null;
    return anterior == null || rotulo(anterior, nome) !== rotulo(v, nome);
  };
  const deslocRotulo = new Map();
  let deslocMax = 0;
  if (variacaoLinha) {
    const todos = itens.map(x => Number(x.valor)).filter(Number.isFinite), maior = Math.max(0, ...todos), faixa = Math.max(1e-9, maior - Math.min(0, ...todos));
    const ALTURA_PLOTAGEM = 300, ALTURA_ROTULO = 21, FOLGA = 2, DIST = 7;
    cats.forEach((c, indice) => {
      let topo = Infinity;
      series.filter(n => mostraRotulo(c, indice, n)).map(n => ({ n, v: Number(valor.get(c + SEP + n)) })).sort((a, b) => a.v - b.v).forEach(({ n, v }) => {
        const y = (maior - v) / faixa * ALTURA_PLOTAGEM, base = y - DIST;
        const desloc = Number.isFinite(topo) && base > topo - FOLGA ? base - (topo - FOLGA) : 0;
        topo = base - desloc - ALTURA_ROTULO;
        deslocRotulo.set(c + SEP + n, desloc);
        deslocMax = Math.max(deslocMax, desloc);
      });
    });
  }
  const lista = series.map((nome, i) => {
    const linha = eixo2.includes(nome) || nomesLinha.includes(nome) || (forma === 'linha' && !horizontal);
    const cd = cores[cor[nome]] ?? cor[nome] ?? paleta[i % paleta.length]; // cor[nome]: nome de tom do tema (alerta, atencao, ok) ou cor CSS
    const raio = horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0];
    const espessura = linha ? {} : empilhado || piramide || barras.length === 1 ? (horizontal ? BARRA : COLUNA)
      : { barMaxWidth: horizontal ? 30 : 40, barGap: '10%', barCategoryGap: horizontal ? '26%' : '30%' };
    if (colunaCompacta && !linha) return {
      name: nome || nomePadrao, type: 'custom', yAxisIndex: 0,
      itemStyle: { color: cd }, emphasis: { focus: 'series' },
      encode: { x: 0, y: 1, itemName: 0, tooltip: 1 },
      renderItem: (params, api) => {
        const categoria = cats[Number(api.value(0))], v = Number(api.value(1));
        const [posicao, quantidade] = posicaoCompacta.get(categoria + SEP + nome) || [0, 1];
        const centro = api.coord([api.value(0), v]), base = api.coord([api.value(0), 0]);
        const faixa = Math.abs(api.size([1, 0])[0]) * .7, intervalo = .1;
        const larguraBarra = Math.min(40, faixa / (quantidade + intervalo * Math.max(0, quantidade - 1)));
        const larguraGrupo = larguraBarra * (quantidade + intervalo * Math.max(0, quantidade - 1));
        const x = centro[0] - larguraGrupo / 2 + posicao * larguraBarra * (1 + intervalo);
        const y = Math.min(centro[1], base[1]), altura = Math.abs(base[1] - centro[1]);
        const children = [{ type: 'rect', shape: { x, y, width: larguraBarra, height: altura, r: [4, 4, 0, 0] }, style: api.style() }];
        if (rotulos) children.push({ type: 'text', style: { x: x + larguraBarra / 2, y: y - 5, text: rotulo(api.value(4), nome), textAlign: 'center', textVerticalAlign: 'bottom', fill: texto, fontSize: fonteRotulo, fontWeight: 600 } });
        return { type: 'group', children };
      },
      data: cats.flatMap((c, indice) => {
        const v = valor.get(c + SEP + nome);
        if (v == null) return [];
        const apagado = destaque.size > 0 && !destaque.has(String(c));
        return [{ name: c, value: [indice, visual(v), ...posicaoCompacta.get(c + SEP + nome), v], real: v,
          ...(destaque.size ? { itemStyle: apagado ? { opacity: .3 } : {} } : {}) }];
      })
    };
    return {
      name: nome || nomePadrao, type: linha ? 'line' : 'bar', yAxisIndex: eixo2.includes(nome) ? 1 : 0,
      stack: piramide && !linha ? 'piramide' : empilhado && !linha ? 'total' : undefined, smooth: linha ? 0.3 : undefined, smoothMonotone: linha ? 'x' : undefined, symbol: linha ? 'circle' : undefined, symbolSize: linha ? 7 : undefined,
      ...espessura, itemStyle: { color: cd, borderWidth: 0, borderRadius: linha || empilhado ? undefined : raio }, lineStyle: linha ? { width: 2.5, color: cd } : undefined, emphasis: { focus: 'series' },
      // linhaZero: referência tracejada em zero (taxas de evolução, que ficam acima e abaixo de zero).
      markLine: linha && linhaZero ? { silent: true, symbol: 'none', label: { show: false }, lineStyle: { type: 'dashed', width: 1.2, color: cores.texto, opacity: .55 }, data: [{ yAxis: 0 }] } : undefined,
      areaStyle: linha && areaUnica ? (linhaZero ? areaGradienteZero(cd, cores.alerta, cats.map(c => valor.get(c + SEP + nome))) : areaGradiente(cd)) : linha && areaMultipla ? areaGradiente(cd, .4, .24) : undefined,
      label: { show: linha ? rotulos : comRotulo, position: dentro && !linha ? 'inside' : horizontal ? (espelhado || lado(nome) < 0 ? 'left' : 'right') : 'top', distance: 5, color: dentro && !linha ? '#fff' : texto, fontSize: fonteRotulo, fontWeight: 600,
        // rotulosNaVariacao: o rótulo leva o fundo da cor da linha da série.
        ...(linha && variacaoLinha ? { color: textoSobre(cd), backgroundColor: cd, borderRadius: 4, padding: [2, 5], distance: 7 } : {}),
        formatter: p => segmentos && !p.value ? '' : rotulo(p.data?.real ?? p.value, nome) },
      labelLayout: linha && variacaoLinha ? undefined : { hideOverlap: true },
      data: cats.map((c, indice) => {
        const v = valor.get(c + SEP + nome);
        if (v == null) return { name: c, value: null };
        // Seleção do filtro cruzado: o item escolhido fica em evidência e os demais esmaecem.
        const apagado = destaque.size > 0 && !destaque.has(String(c));
        const realce = destaque.size === 0 ? {} : linha ? (apagado ? { opacity: .35 } : { borderColor: '#fff', borderWidth: 2 }) : apagado ? { opacity: .3 } : {};
        const ponto = { name: c, value: empilhado === '100' && !eixo2.includes(nome) ? (total(c) ? 100 * v / total(c) : null) : lado(nome) * visual(v), real: v,
          ...(destaque.size ? { itemStyle: realce, symbolSize: linha && !apagado ? 12 : undefined } : {}),
          // Taxas de evolução: o rótulo de valores negativos vai abaixo do ponto, longe da linha do zero.
          ...(linha && linhaZero && !horizontal && Number(v) < 0 ? { label: { position: 'bottom' } } : {}) };
        if (linha && variacaoLinha) ponto.label = mostraRotulo(c, indice, nome) ? { ...(ponto.label || {}), distance: 7 + (deslocRotulo.get(c + SEP + nome) || 0) } : { ...(ponto.label || {}), show: false };
        if (!empilhado || linha || topo.get(c) !== nome) return ponto;
        return { ...ponto, itemStyle: { ...realce, borderRadius: raio }, label: somaNoTopo && rotulos ? { show: true, position: horizontal ? (espelhado ? 'left' : 'right') : 'top', distance: 5, color: texto, fontSize: fonteRotulo, fontWeight: 600,
          formatter: () => breve(total(c), unidade) } : undefined };
      })
    };
  });
  if (segmentos && empilhado && empilhado !== '100' && barras.length > 1) lista.push({ name: '__total', type: 'bar', stack: 'total', silent: true, tooltip: { show: false }, itemStyle: { color: 'transparent' }, emphasis: { disabled: true },
    label: { show: rotulos, position: horizontal ? 'right' : 'top', distance: 5, color: texto, fontSize: 11, fontWeight: 700, formatter: p => breve(total(cats[p.dataIndex]), unidade) }, data: cats.map(() => 0) });
  const dicas = new Map(itens.filter(x => x.dica).map(x => [String(x.nome), x.dica]));
  const espaco = Math.min(largura * .36, Math.max(96, ...cats.map(c => String(c).length * 5.9)));
  const colunas = !horizontal && barras.length > 0;
  // Poucas categorias com nome longo (colunas): o rótulo do eixo X quebra em linhas em vez de ficar oculto por sobreposição.
  const larguraRotulo = Math.max(44, (largura - 28) / Math.max(cats.length, 1) - 10);
  const quebra = !horizontal && cats.length > 1 && cats.length <= 12 && cats.some(c => String(c).length * 7.2 > larguraRotulo);
  // Linhas que cada rótulo ocupa ao quebrar por palavras (aproximação com 6,8 px por caractere); a margem inferior do gráfico acompanha a maior.
  const linhasDe = texto => { let linhas = 1, atual = 0; for (const palavra of String(texto).split(/\s+/)) { const w = palavra.length * 7.2; if (atual && atual + 7.2 + w > larguraRotulo) { linhas++; atual = w; } else atual += (atual ? 7.2 : 0) + w; } return linhas; };
  const linhasRotulo = quebra ? Math.min(4, Math.max(...cats.map(linhasDe))) : 1;
  // Eixo simétrico: o zero fica no centro e as duas metades têm a mesma escala (com folga para os rótulos).
  const maiorLado = Math.max(1, ...itens.map(x => Math.abs(Number(x.valor) || 0))) * 1.18;
  const yValor = [{ ...eixo, type: 'value', max: empilhado === '100' ? 100 : undefined, ...(colunas ? { axisLabel: { show: false }, ...gradeTracejada(cores) } : { show: false }) }];
  if (eixo2.length) yValor.push({ ...eixo, type: 'value', show: false, position: 'right' });
  return {
    legend: legenda && series.length > 1 ? { top: 0, left: 0, type: 'scroll', data: segmentos ? series.filter(Boolean) : undefined, icon: 'circle', itemWidth: 9, itemHeight: 9, textStyle: { color: texto } } : undefined,
    grid: horizontal ? { left: espelhado ? 80 : espaco + 10, right: espelhado ? espaco + 10 : 80, top: legenda && series.length > 1 ? 34 : 14, bottom: 12 } : { left: 14, right: 14, top: (legenda && series.length > 1 ? 50 : 32) + deslocMax, bottom: 34 + (linhasRotulo - 1) * 16 },
    tooltip: { trigger: 'axis', renderMode: 'richText', confine: true, axisPointer: { type: barras.length ? 'shadow' : 'line' },
      formatter: pontos => {
        const lista2 = [].concat(pontos).filter(p => p.value != null && p.seriesName !== '__total');
        if (!lista2.length) return '';
        const cabecalho = lista2[0].name;
        return [cabecalho, ...lista2.map(p => {
          const real = valor.get(cabecalho + SEP + (valor.has(cabecalho + SEP + p.seriesName) ? p.seriesName : '')) ?? p.value;
          return p.marker + ' ' + p.seriesName + '   ' + fmt(real, u(p.seriesName)) + (empilhado === '100' ? '  (' + Number(p.value).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%)' : '');
        }), ...(dicas.get(String(cabecalho)) || [])].join('\n');
      } },
    xAxis: horizontal ? { ...eixo, type: 'value', show: false, inverse: espelhado, max: empilhado === '100' ? 100 : piramide ? maiorLado : undefined, min: piramide ? -maiorLado : undefined }
      : { ...eixo, type: 'category', data: cats, axisLabel: quebra ? { color: texto, interval: 0, width: larguraRotulo, overflow: 'break', lineHeight: 15, margin: 10 } : { color: texto, hideOverlap: true, margin: 10 } },
    yAxis: horizontal ? { ...eixo, type: 'category', inverse: true, position: espelhado ? 'right' : 'left', ...(piramide ? { axisLine: { show: false, onZero: false } } : {}), data: cats, axisLabel: { interval: 0, color: texto, width: espaco, overflow: 'truncate', fontSize: largura < 500 ? 10 : 12 } }
      : yValor.length > 1 ? yValor : yValor[0],
    series: lista
  };
}

// selecionar(item, { multiplo }) recebe o clique (filtro cruzado; multiplo = Ctrl/Cmd pressionado). selecionados: ids (ou nomes) em evidência.
// O "i" ao lado do título, com a explicação ao passar o mouse (ou ao focar com o teclado).
export function InfoDica({ info }) {
  return info ? <span className="bi-info" tabIndex={0} role="note" aria-label={info}><svg viewBox="0 0 16 16" width="9" height="9" fill="currentColor" aria-hidden="true"><circle cx="8" cy="2.6" r="1.6"/><rect x="6.6" y="5.6" width="2.8" height="9" rx="1.2"/></svg><span className="bi-info-texto">{info}</span></span> : null;
}

export function Grafico({ titulos, subtitulo, tipo = 'barras', itens: linhas, inicial = 'valor', limite, classe, selecionar, selecionados, voltar, controle, unidadeFixa, alternavel = true, mensagemVazia, serie, info: infoProprio }) {
  const ref = useRef(null), atualizar = useRef(null), atual = useRef(null);
  const [medida, setMedida] = useState(inicial);
  const moeda = medida === 'valor';
  // Só o botão de alternar decide a unidade (valor = R$). Sem o botão, a unidade vem de `unidadeFixa`; o padrão é número puro,
  // pois "valor" como medida inicial também nomeia contagens (profissionais, AIH, procedimentos).
  const unidade = unidadeFixa || (alternavel && moeda ? 'moeda' : '');
  const titulo = titulos[alternavel && moeda ? 1 : 0];
  // Explicação do "i": a do próprio gráfico, ou a escrita em explicacoes.js para o título.
  const info = infoProprio ?? explicacaoDoGrafico(titulos, titulo);
  const itens = useMemo(() => dadosDaMedida(linhas, medida, tipo, limite), [linhas, medida, tipo, limite]);
  const temDados = itens.some(item => item.valor != null);
  const marcados = selecionados?.length ? new Set(selecionados.map(String)) : null;
  const destaque = marcados ? [...new Set(itens.filter(x => marcados.has(String(x.id ?? x.nome)) || marcados.has(String(x.nome))).map(x => String(x.nome)))] : [];
  const chaveDestaque = destaque.join('\u0000');
  const carregando = useContext(CarregandoGraficos);
  const assinatura = useMemo(() => assinar(itens), [itens]);
  atual.current = { itens, tipo, unidade, selecionar, serie: destaque.length ? { ...serie, destaque } : serie, chaveDestaque, carregando, assinatura };

  useEffect(() => {
    if (!temDados) return;
    const dom = ref.current;
    const chart = echarts.init(dom);
    const movimento = matchMedia('(prefers-reduced-motion: reduce)');
    let frame, ultima;
    function desenhar() {
      frame = undefined;
      const { tipo, itens, unidade, serie, chaveDestaque, carregando, assinatura } = atual.current;
      const w = dom.clientWidth, h = dom.clientHeight;
      if (!w || !h) return;
      // Durante o carregamento só acompanha o tamanho; os dados novos entram de uma vez, já no nível pedido.
      if (carregando) { if (ultima && (chart.getWidth() !== w || chart.getHeight() !== h)) { chart.resize({ width: w, height: h, animation: { duration: 0 } }); ultima = { ...ultima, w, h }; } return; }
      const tema = document.documentElement.dataset.theme;
      const mudouDados = !ultima || ultima.assinatura !== assinatura;
      if (!mudouDados && chaveDestaque === ultima.chaveDestaque && w === ultima.w && h === ultima.h && tema === ultima.tema && movimento.matches === ultima.reducao) return;
      if (chart.getWidth() !== w || chart.getHeight() !== h) chart.resize({ width: w, height: h, silent: true });
      const estilo = getComputedStyle(dom);
      const cor = nome => estilo.getPropertyValue(nome).trim();
      const config = opcoes(tipo, itens, unidade, w, {
        texto: cor('--ink-2'), divisao: cor('--line'), alta: cor('--c-mac'),
        media: cor('--accent'), basica: cor('--c-mon'), neutro: cor('--ink-3'),
        fundo:cor('--surface'),alerta:cor('--c-alerta'),mon:cor('--c-mon'),ok:cor('--ok'),atencao:cor('--ambar')
      }, serie);
      // Com o eixo ajustado à largura, rótulos que se sobrepõem são omitidos (o valor continua na dica).
      if (Array.isArray(config.series)) config.series = config.series.map(s => s.type === 'pie' ? s : { labelLayout: { hideOverlap: true }, ...s });
      // Celular: com menos de ~44px por categoria os rótulos de valor se sobrepõem; ficam só na dica (toque no ponto).
      const eixoX = Array.isArray(config.xAxis) ? config.xAxis[0] : config.xAxis;
      const nCategorias = eixoX?.data?.length || 0, horizontalAxis = (Array.isArray(config.yAxis) ? config.yAxis[0] : config.yAxis)?.type === 'category';
      if (matchMedia('(max-width:700px)').matches && Array.isArray(config.series) && nCategorias && !horizontalAxis && w / nCategorias < 44) {
        const mudo = x => x && typeof x === 'object' && x.label ? { ...x, label: { ...x.label, show: false } } : x;
        config.series = config.series.map(x => x.type === 'line' || x.type === 'bar' ? { ...x, label: { ...(x.label || {}), show: false }, data: Array.isArray(x.data) ? x.data.map(mudo) : x.data } : x);
      }
      chart.setOption({ ...config, animation: mudouDados && !movimento.matches,
        animationDuration: 850, animationEasing: 'cubicOut',
        animationDurationUpdate: 700, animationEasingUpdate: 'cubicInOut'
      }, { replaceMerge: ['series'] });
      ultima = { assinatura, w, h, tema, reducao: movimento.matches, chaveDestaque };
    }
    function agendar() {
      if (frame == null) frame = requestAnimationFrame(desenhar);
    }
    atualizar.current = agendar;
    const resize = new ResizeObserver(agendar);
    resize.observe(dom);
    const tema = new MutationObserver(agendar);
    tema.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    movimento.addEventListener('change', agendar);
    const multiplo = nativo => !!(nativo?.ctrlKey || nativo?.metaKey);
    chart.on('click', ev => {
      const { itens, tipo, selecionar } = atual.current;
      if (tipo === 'serie') return; // tratado pelo clique na área do gráfico (categoria inteira)
      const item = tipo === 'colunas' ? itens.find(x => x.mes === ev.name && x.nome === ev.seriesName) : itens[ev.dataIndex];
      if (item) selecionar?.(item, { multiplo: multiplo(ev.event?.event) });
    });
    // Séries: o clique em qualquer ponto da faixa da categoria (coluna, barra ou mês da linha) seleciona a categoria.
    chart.getZr().on('click', ev => {
      const { itens, tipo, selecionar, serie } = atual.current;
      if (tipo !== 'serie' || !selecionar) return;
      const ponto = [ev.offsetX, ev.offsetY];
      if (!chart.containPixel({ gridIndex: 0 }, ponto)) return;
      const horizontal = serie?.forma === 'barra';
      const indice = Math.round(chart.convertFromPixel({ gridIndex: 0 }, ponto)?.[horizontal ? 1 : 0]);
      const nome = [...new Set(itens.map(x => x.nome))][indice];
      const item = nome == null ? null : itens.find(x => String(x.nome) === String(nome));
      if (item) selecionar(item, { multiplo: multiplo(ev.event) });
    });
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      tema.disconnect();
      movimento.removeEventListener('change', agendar);
      atualizar.current = null;
      chart.dispose();
    };
  }, [temDados]);
  useEffect(() => { atualizar.current?.(); }, [assinatura, temDados, carregando, chaveDestaque]);
  const rolagem = tipo === 'serie' ? serie?.forma !== 'barra' : ['linha','linha-alerta','colunas-simples','duas-linhas','meta-linhas','saldo','teto-linhas','componentes','aps-cobertura','aps-visitas','aps-grupos','aps-acompanhados','cnes-medicos','cnes-fluxos','cnes-servicos'].includes(tipo);
  const barrasVert = tipo === 'barras' || (tipo === 'serie' && serie?.forma === 'barra');
  const proxima = moeda ? 'Ver quantidade' : 'Ver valor';
  // Largura/altura mínima por categoria para o texto continuar legível: abaixo disso o gráfico rola; acima, ocupa o espaço disponível.
  const nCats = tipo === 'serie' ? new Set(itens.map(x => x.nome)).size : tipo === 'aps-grupos' ? new Set(itens.map(x => x.id)).size : itens.length;
  const nSeries = tipo === 'serie' ? Math.max(1, new Set(itens.map(x => x.serie ?? '')).size) : 1;
  const ehLinha = tipo === 'serie' ? serie?.forma === 'linha' : !['colunas-simples', 'saldo', 'cnes-fluxos'].includes(tipo);
  const compacto = typeof matchMedia !== 'undefined' && matchMedia('(max-width:700px)').matches;
  // No celular as categorias se apertam para caber na tela (a legenda fica inteira); só séries muito longas rolam, abrindo no período mais recente.
  const porCategoria = Math.max(compacto ? 10 : 0, Math.round((ehLinha ? 34 : tipo === 'serie' && !serie?.empilhado ? 14 + 16 * nSeries : tipo === 'cnes-fluxos' ? 46 : 30) * (compacto ? .35 : 1)));
  // No celular, o gráfico que rola abre no fim (período mais recente) e não no começo.
  useLayoutEffect(() => {
    const rolo = ref.current?.parentElement;
    if (compacto && rolo?.classList.contains('bi-plot-scroll')) rolo.scrollLeft = rolo.scrollWidth;
  }, [assinatura, temDados, compacto]);
  const plot = <div className="bi-plot" ref={ref} role="img" aria-label={titulo}
    style={rolagem ? { minWidth: nCats * porCategoria + 28 } :
      barrasVert ? { minHeight: Math.max(230, nCats * (serie?.empilhado || serie?.piramide ? 1 : nSeries) * (serie?.piramide ? 24 : 26) + 32) } : undefined}/>;
  return <section className={'bi-box bi-chart '+classe+(carregando?' bi-chart-carregando':'')} aria-label={titulo} aria-busy={carregando||undefined}>
    <div className="bi-chart-head"><div><h2>{titulo}<InfoDica info={info}/></h2>{subtitulo && <p>{subtitulo}</p>}</div>
      <div className="bi-actions">{controle}{voltar && <button onClick={voltar}>Subir um nível</button>}
        {alternavel && <button aria-label={proxima + ' neste gráfico'} onClick={() => setMedida(moeda ? 'qtd' : 'valor')}>{proxima}</button>}
      </div>
    </div>
    {temDados ? (rolagem ? <div className="bi-plot-scroll">{plot}</div> :
      barrasVert ? <div className="bi-bar-scroll">{plot}</div> : plot) : <p className="bi-empty">{mensagemVazia || 'Sem dados para os filtros selecionados.'}</p>}
    {carregando && <div className="bi-carregando" role="status"><span className="bi-carregando-roda" aria-hidden="true"/><span>Carregando dados…</span></div>}
  </section>;
}
