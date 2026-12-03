import React, { useState } from 'react';
import { Grafico, fmt } from './graficos.jsx';
import { Cartoes, Menu, alternar } from './ui.jsx';

export function APS({ dados: e, mudar }) {
  const c = e.cartoes[0];
  return <>
    <Cartoes classe="bi-cards-six" itens={[['Cobertura da Atenção Primária (publicada)', c.cobertura], ['Cobertura de saúde bucal (publicada)', c.saudeBucal],
      ['Cobertura de agentes comunitários (publicada)', c.acs], ['Equipes eSF e eAP pagas', c.equipes], ['Registros aprovados no SISAB', c.sisab], ['Internações por condições sensíveis à APS', c.icsap]]}/>
    <div className="bi-grids">
      <Grafico inicial="qtd" alternavel={false} unidadeFixa="taxa" tipo="aps-cobertura" classe="bi-full bi-aps-full" titulos={['Cobertura publicada (%)']}
        subtitulo="Percentuais publicados pelo Ministério (limitados a 100%)." itens={e.cobertura} selecionar={x => mudar('meses', x.id)}/>
      <Grafico inicial="qtd" alternavel={false} tipo="linha" classe="bi-full bi-aps-full" titulos={['Atendimentos individuais na APS']}
        subtitulo="Soma das categorias profissionais (SIAPS)." itens={e.atendimentos} selecionar={x => mudar('meses', x.id)}/>
      <Grafico inicial="qtd" alternavel={false} tipo="aps-visitas" classe="bi-pair bi-aps-pair" titulos={['Visitas domiciliares e atendimentos odontológicos']}
        itens={e.visitas} selecionar={x => mudar('meses', x.id)}/>
      <Grafico inicial="qtd" alternavel={false} classe="bi-pair bi-aps-pair" titulos={['Atendimentos individuais por categoria profissional (12 meses)']} itens={e.profissionais}/>
      <Grafico inicial="qtd" alternavel={false} tipo="aps-equipes" classe="bi-pair bi-aps-pair" titulos={['Equipes: teto, credenciadas e pagas']}
        subtitulo="Última parcela de pagamento do Relatório APS." itens={e.equipes}/>
      <Grafico inicial="qtd" alternavel={false} unidadeFixa="moeda" tipo="linha" classe="bi-pair bi-aps-pair" titulos={['Repasse efetivo da APS']}
        subtitulo="Por parcela de pagamento, todos os planos orçamentários." itens={e.repasse} selecionar={x => mudar('meses', x.id)}/>
      <Grafico inicial="qtd" alternavel={false} unidadeFixa="taxa" tipo="linha" classe="bi-pair bi-aps-pair" titulos={['Registros aprovados no SISAB (%)']}
        subtitulo="Aprovados ÷ enviados, todas as fichas." itens={e.sisab} selecionar={x => mudar('meses', x.id)}/>
      <Grafico inicial="qtd" alternavel={false} unidadeFixa="taxa" tipo="linha-alerta" classe="bi-pair bi-aps-pair" titulos={['Internações por condições sensíveis à APS (%)']}
        subtitulo="Residentes, sem obstetrícia. Alta persistente sugere baixa resolutividade da Atenção Primária." itens={e.icsap} selecionar={x => mudar('meses', x.id)}/>
    </div>
  </>;
}

function Comparativo({ itens }) {
  const [ordem, ordenar] = useState('ultimo'), [desc, decrescente] = useState(true);
  const colunas = [['codigo', 'Código'], ['procedimento', 'Procedimento'], ['grupo', 'Grupo de procedimentos'], ['ultimo', 'Último mês'], ['anterior', 'Mês anterior'],
    ['variacao', 'Variação'], ['media', 'Média mensal (12 meses)'], ['total', 'Total em 12 meses']];
  const linhas = [...itens].sort((a, b) => {
    const x = a[ordem], y = b[ordem];
    const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''), 'pt-BR');
    return (desc ? -c : c) || (b.ultimo ?? 0) - (a.ultimo ?? 0);
  });
  const numero = (v, casas) => v == null ? '' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
  return <section className="bi-box bi-full bi-comparativo"><h2>O que mudou no último mês</h2>
    <p>Procedimentos do mês mais recente publicado pelo SIAPS, comparados ao mês anterior e à média mensal dos últimos 12 meses. Ordene pelas colunas para achar quedas e aumentos.</p>
    <div className="bi-table-scroll"><table><thead><tr>{colunas.map(([chave, nome]) => <th key={chave} scope="col" aria-sort={ordem === chave ? (desc ? 'descending' : 'ascending') : 'none'}>
      <button onClick={() => { if (ordem === chave) decrescente(v => !v); else { ordenar(chave); decrescente(['ultimo', 'anterior', 'variacao', 'media', 'total'].includes(chave)); } }}>{nome}{ordem === chave ? (desc ? ' ↓' : ' ↑') : ''}</button>
    </th>)}</tr></thead><tbody>{linhas.map(x => <tr key={x.codigo}>
      <td>{x.codigo}</td><td>{x.procedimento}</td><td>{x.grupo}</td><td>{numero(x.ultimo, 0)}</td><td>{numero(x.anterior, 0)}</td>
      <td>{x.variacao == null ? '' : (x.variacao > 0 ? '+' : '') + numero(x.variacao, 1) + '%'}</td><td>{numero(x.media, 1)}</td><td>{numero(x.total, 0)}</td>
    </tr>)}</tbody></table></div></section>;
}

export function ProcedimentosAPS({ dados: e, filtros, setFiltros, subir, opcoes }) {
  const c = e.cartoes[0];
  const itensHierarquia = Object.entries(e.hierarquia.reduce((acc, x) => {
    const nome = filtros.subgrupo.length ? x.procedimento : filtros.grupo.length ? x.subgrupo : x.grupo;
    acc[nome] = (acc[nome] || 0) + x.qtd;
    return acc;
  }, {})).map(([nome, qtd]) => ({ id: nome, nome, qtd }));
  const grupos = opcoes.grupo || [];
  return <>
    <Cartoes classe="bi-cards-six" itens={[['Procedimentos registrados na APS', c.total], ['Procedimentos SIGTAP diferentes realizados na APS', c.distintos],
      ['Procedimentos da APS sem código SIGTAP', c.semSigtap], ['Aferições de pressão arterial na APS', c.pressao], ['Glicemias capilares na APS', c.glicemia],
      ['Coletas de citopatológico do colo do útero na APS', c.citopatologico]]}/>
    <div className="bi-grids">
      <Grafico inicial="qtd" alternavel={false} classe="bi-pair bi-aps-proc-pair" titulos={['Produção da APS (códigos SIGTAP)']}
        subtitulo={[...filtros.grupo, ...filtros.subgrupo].join(' › ') || 'Procedimentos da APS (12 meses) por grupo; clique para descer ao subgrupo e ao procedimento.'}
        itens={itensHierarquia}
        selecionar={x => filtros.subgrupo.length ? null : filtros.grupo.length ? setFiltros(f => ({ ...f, subgrupo: [x.nome] })) : setFiltros(f => ({ ...f, grupo: [x.nome] }))}
        voltar={filtros.grupo.length ? subir : null}/>
      <Grafico inicial="qtd" alternavel={false} tipo="linha" classe="bi-pair bi-aps-proc-pair" titulos={['Procedimentos SIGTAP realizados']}
        subtitulo="Variedade de práticas ofertadas: queda brusca pode indicar serviço interrompido ou mudança no registro." itens={e.serie}/>
      {/* Segmentador local: filtra só este gráfico (interação NoFilter para os demais). Lista vazia = todos os grupos. */}
      <Grafico inicial="qtd" alternavel={false} tipo="aps-grupos" classe="bi-full bi-aps-proc-full" titulos={['Procedimentos da APS por mês e grupo']}
        controle={<div className="bi-chart-filter"><span>Grupo de procedimentos</span>
          <Menu titulo={filtros.grupoSerie.length ? filtros.grupoSerie.length + ' selecionado(s)' : 'Todos'}>
            {grupos.map(([id, texto]) => <label key={id}><input type="checkbox" checked={filtros.grupoSerie.includes(id)}
              onChange={() => setFiltros(f => ({ ...f, grupoSerie: alternar(f.grupoSerie, id) }))}/>{texto}</label>)}
          </Menu></div>}
        itens={e.grupos}/>
      <Grafico inicial="qtd" alternavel={false} tipo="aps-acompanhados" classe="bi-full bi-aps-proc-full" titulos={['Procedimentos acompanhados']}
        subtitulo="Pressão arterial e glicemia (hipertensão e diabetes) e citopatológico (rastreamento do colo do útero)." itens={e.acompanhados}/>
      <Comparativo itens={e.comparativo}/>
    </div>
  </>;
}
export { fmt };
