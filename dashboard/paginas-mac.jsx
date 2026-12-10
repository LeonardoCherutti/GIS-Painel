import React, { useMemo } from 'react';
import { Grafico, fmt } from './graficos.jsx';
import { Cartoes, Tabela, mes } from './ui.jsx';

const unico = (c, chaves) => chaves.map(([k, rotulo]) => [rotulo, c?.[k]]);

// Gráficos com quantidade e valor usam o mesmo gráfico, com botão para alternar a medida.
// Une duas séries mensais (quantidade e valor, ambas em `qtd`) em itens { id, nome, qtd, valor }.
const juntar = (quantidades, valores) => {
  const ids = new Map();
  for (const x of quantidades || []) ids.set(x.id, { id: x.id, nome: x.nome, qtd: x.qtd });
  for (const x of valores || []) ids.set(x.id, { ...(ids.get(x.id) || { id: x.id, nome: x.nome }), valor: x.qtd });
  return [...ids.values()];
};
export function Ambulatorial({ dados: e, filtros, setFiltros, mudar, subir }) {
  const linha = useMemo(() => juntar(e.linhaQtd, e.linhaValor), [e.linhaQtd, e.linhaValor]);
  const nivel = filtros.subgrupo.length ? 'procedimento' : filtros.grupo.length ? 'subgrupo' : 'grupo';
  return <>
    <Cartoes itens={unico(e.cartoes[0], [['qtd', 'Procedimentos ambulatoriais MAC aprovados'], ['valor', 'Valor aprovado da produção ambulatorial MAC'],
      ['taxa', 'Taxa de aprovação da produção ambulatorial'], ['glosa', 'Valor ambulatorial não aprovado (glosa)'],
      ['oci', 'Procedimentos de Ofertas de Cuidados Integrados (OCI) aprovados']])}/>
    <div className="bi-grids">
      <Grafico inicial="qtd" tipo="linha" classe="bi-full bi-line" titulos={['Procedimentos ambulatoriais MAC aprovados', 'Valor aprovado da produção ambulatorial MAC']}
        subtitulo="Aprovado por mês (financiamento MAC, gestão municipal)." itens={linha} selecionar={x => mudar('meses', x.id)}/>
      <Grafico inicial="valor" titulos={['Procedimentos aprovados', 'Valor aprovado']} subtitulo={[...filtros.grupo, ...filtros.subgrupo].join(' › ')}
        classe="bi-pair bi-deep" itens={e.grupos} limite={nivel === 'subgrupo' ? 15 : undefined} voltar={nivel === 'grupo' ? null : subir}
        selecionar={x => nivel === 'procedimento' ? mudar(nivel, x.nome) : setFiltros(f => ({ ...f, [nivel]: [x.nome], procedimento: [] }))}/>
      <Grafico inicial="qtd" titulos={['Procedimentos por ocupação', 'Valor aprovado por ocupação']} limite={15}
        subtitulo="As 15 ocupações (CBO) com mais procedimentos ou maior valor aprovado" classe="bi-pair bi-deep" itens={e.ocupacoes} selecionar={x => mudar('ocupacao', x.nome)}/>
      <Grafico inicial="valor" titulos={['Procedimentos aprovados por estabelecimento (12 meses)', 'Valor aprovado por estabelecimento (12 meses)']} limite={10}
        subtitulo="Os 10 estabelecimentos de maior produção" classe="bi-pair bi-middle" itens={e.estabelecimentos} selecionar={x => mudar('unidades', x.id)}/>
      <Grafico inicial="qtd" titulos={['Instrumento de registro (12 meses)', 'Valor por instrumento de registro (12 meses)']}
        subtitulo="BPA consolidado, BPA individualizado, APAC e RAAS" classe="bi-pair bi-middle" tipo="rosca" itens={e.instrumentos} selecionar={x => mudar('instrumento', x.id)}/>
      <Grafico inicial="valor" titulos={['Procedimentos aprovados por complexidade', 'Valor aprovado por complexidade']} subtitulo="Média e alta complexidade em cada mês (todos os financiamentos, gestão municipal)."
        tipo="colunas" classe="bi-full bi-complex" itens={e.complexidades} selecionar={x => mudar('complexidade', x.id)}/>
      <Grafico inicial="valor" titulos={['Procedimentos mais frequentes (12 meses)', 'Procedimentos de maior valor (12 meses)']} limite={20}
        subtitulo="Os 20 procedimentos com maior quantidade ou valor aprovado." classe="bi-full bi-last" itens={e.procedimentos}/>
    </div>
  </>;
}

export function Hospitalar({ dados: e, mudar }) {
  const linha = useMemo(() => juntar(e.linhaQtd, e.linhaValor), [e.linhaQtd, e.linhaValor]);
  return <>
    <Cartoes classe="bi-cards-six" itens={unico(e.cartoes[0], [['qtd', 'Internações MAC aprovadas (AIH)'], ['valor', 'Valor aprovado da produção hospitalar MAC'],
      ['permanencia', 'Permanência média'], ['mortalidade', 'Taxa de mortalidade hospitalar'], ['eletivas', 'Cirurgias eletivas realizadas'], ['rejeicao', 'Taxa de rejeição de AIH']])}/>
    <div className="bi-grids">
      <Grafico inicial="qtd" tipo="linha" classe="bi-full bi-line" titulos={['Internações MAC aprovadas', 'Valor aprovado das internações MAC']}
        subtitulo="AIH aprovadas por mês (financiamento MAC, gestão municipal)." itens={linha} selecionar={x => mudar('meses', x.id)}/>
      <Grafico inicial="qtd" alternavel={false} titulos={['Internações por especialidade (12 meses)']}
        subtitulo="Todas as AIH aprovadas sob gestão municipal." classe="bi-pair bi-middle" itens={e.especialidades} selecionar={x => mudar('especialidade', x.id)}/>
      <Grafico inicial="qtd" alternavel={false} titulos={['Internações por hospital (12 meses)']} limite={10}
        subtitulo="Os 10 estabelecimentos com mais internações." classe="bi-pair bi-middle" itens={e.hospitais} selecionar={x => mudar('unidades', x.id)}/>
      <Grafico inicial="qtd" alternavel={false} unidadeFixa="dias" tipo="linha" titulos={['Permanência média (dias)']} subtitulo="Sem AIH de longa permanência."
        classe="bi-pair bi-middle" itens={e.permanencia} selecionar={x => mudar('meses', x.id)}/>
      <Grafico inicial="qtd" alternavel={false} unidadeFixa="taxa" tipo="linha" titulos={['Taxa de mortalidade hospitalar (%)']} subtitulo="Óbitos ÷ AIH aprovadas."
        classe="bi-pair bi-middle" itens={e.mortalidade} selecionar={x => mudar('meses', x.id)}/>
      <Grafico inicial="qtd" alternavel={false} tipo="colunas-simples" titulos={['Cirurgias eletivas']} subtitulo="AIH eletivas com procedimento cirúrgico."
        classe="bi-pair bi-middle" itens={e.cirurgias} selecionar={x => mudar('meses', x.id)}/>
      <Grafico inicial="qtd" alternavel={false} unidadeFixa="taxa" tipo="linha" titulos={['Rejeição de AIH (%)']} subtitulo="AIH rejeitadas ÷ apresentadas."
        classe="bi-pair bi-middle" itens={e.rejeicao} selecionar={x => mudar('meses', x.id)}/>
      <Grafico inicial="qtd" alternavel={false} titulos={['Procedimentos mais frequentes (12 meses)']} limite={15}
        subtitulo="Os 15 procedimentos com mais AIH aprovadas." classe="bi-full bi-last" itens={e.procedimentos} selecionar={x => mudar('procedimento', x.nome)}/>
    </div>
  </>;
}

export function Regional({ dados: e, mudar }) {
  return <>
    <Cartoes itens={unico(e.cartoes[0], [['evasaoHosp', 'Taxa de evasão hospitalar'], ['invasaoHosp', 'Taxa de invasão hospitalar'], ['saldo', 'Saldo de deslocamento hospitalar'],
      ['evasaoAmb', 'Taxa de evasão ambulatorial (BPA-I, APAC e RAAS)'], ['invasaoAmb', 'Taxa de invasão ambulatorial (BPA-I, APAC e RAAS)']])}/>
    <div className="bi-grids">
      <Grafico inicial="qtd" alternavel={false} unidadeFixa="taxa" tipo="duas-linhas" titulos={['Evasão e invasão hospitalar (%)']}
        subtitulo="Evasão: residentes internados fora. Invasão: internações de não residentes no município." classe="bi-pair bi-regional-series" itens={e.hospitalar} selecionar={x => mudar('meses', x.id)}/>
      <Grafico inicial="qtd" alternavel={false} unidadeFixa="taxa" tipo="duas-linhas" titulos={['Evasão e invasão ambulatorial (%)']}
        subtitulo="Só BPA-I, APAC e RAAS: o BPA consolidado não informa residência." classe="bi-pair bi-regional-series" itens={e.ambulatorial} selecionar={x => mudar('meses', x.id)}/>
      <Grafico inicial="qtd" alternavel={false} limite={10} titulos={['Para onde vão os residentes (internações, 12 meses)']}
        subtitulo="Municípios que mais internam residentes: referências de que o município depende." classe="bi-pair bi-regional-ranking" itens={e.saidasHosp}/>
      <Grafico inicial="qtd" alternavel={false} limite={10} titulos={['De onde vêm os pacientes atendidos (internações, 12 meses)']}
        subtitulo="Municípios de residência dos pacientes internados no município." classe="bi-pair bi-regional-ranking" itens={e.entradasHosp}/>
      <Grafico inicial="qtd" alternavel={false} limite={10} titulos={['Para onde vão os residentes (ambulatorial, 12 meses)']}
        subtitulo="Procedimentos individualizados de residentes feitos em outros municípios." classe="bi-pair bi-regional-ranking" itens={e.saidasAmb}/>
      <Grafico inicial="qtd" alternavel={false} limite={10} titulos={['Hospitais de referência dos residentes (12 meses)']}
        subtitulo="Estabelecimentos de outros municípios que mais internam residentes." classe="bi-pair bi-regional-ranking" itens={e.hospitaisReferencia}/>
      <Grafico inicial="qtd" alternavel={false} tipo="saldo" titulos={['Saldo de deslocamento hospitalar']}
        subtitulo="Internações de não residentes − internações de residentes fora. Positivo: o município é referência." classe="bi-full bi-regional-saldo" itens={e.saldo} selecionar={x => mudar('meses', x.id)}/>
      <section className="bi-box bi-full"><h2>Regulação e acesso (informado pela secretaria)</h2>
        <p>Fila, tempo de espera e absenteísmo não estão no DATASUS: vêm do sistema de regulação, informados em valores.csv.</p>
        <Tabela vazio="Sem indicadores de regulação e acesso informados." linhas={e.regulacao} colunas={[['indicador', 'Indicador'], ['ultimo_mes', 'Último mês'], ['valor_texto', 'Resultado'],
          ['variacao_mensal_texto', 'Var. mensal'], ['media_12m_texto', 'Média 12 meses'], ['tendencia', 'Tendência'], ['meta_texto', 'Meta definida'], ['situacao_meta', 'Situação da meta']]}/>
      </section>
    </div>
  </>;
}

export function Financeiro({ dados: e, mudar }) {
  const c = e.cartoes[0];
  return <>
    <Cartoes classe="bi-cards-finance" itens={[['Teto MAC anual vigente', c.tetoAnual == null ? null : fmt(c.tetoAnual, 'moeda0')], ['Índice de utilização do teto MAC (12 meses)', c.utilizacao12m],
      ['Produção MAC aprovada (ambulatorial + hospitalar)', c.producao], ['Repasse do FNS à MAC (sem FAEC)', c.repasse], ['Valor aprovado FAEC ambulatorial', c.faec]]}/>
    <div className="bi-grids">
      <Grafico inicial="qtd" alternavel={false} unidadeFixa="moeda" tipo="teto-linhas" classe="bi-full bi-finance-line" titulos={['Produção MAC aprovada e teto MAC mensal']}
        subtitulo="Produção ambulatorial + hospitalar aprovada com financiamento MAC, sob gestão municipal, comparada ao teto anual ÷ 12." itens={e.producaoTeto} selecionar={x => mudar('meses', x.id)}/>
      <Grafico inicial="qtd" alternavel={false} unidadeFixa="taxa" tipo="colunas-simples" classe="bi-pair bi-finance-small" titulos={['Utilização do teto MAC no mês (%)']}
        subtitulo="Referência gerencial: abaixo de 80% possível subutilização; acima de 100% produção acima do teto. Não é parâmetro oficial." itens={e.utilizacao} selecionar={x => mudar('meses', x.id)}/>
      <Grafico inicial="qtd" alternavel={false} unidadeFixa="taxa" tipo="linha" classe="bi-pair bi-finance-small" titulos={['Utilização do teto MAC em 12 meses (%)']}
        subtitulo="Produção dos 12 meses terminados no mês ÷ teto dos mesmos meses: menos sensível a atrasos de envio." itens={e.utilizacao12m} selecionar={x => mudar('meses', x.id)}/>
      <Grafico inicial="qtd" alternavel={false} unidadeFixa="moeda" tipo="componentes" classe="bi-full bi-finance-line" titulos={['Valor aprovado por componente']}
        subtitulo="MAC ambulatorial e hospitalar (dentro do teto) e FAEC (financiamento próprio, fora do teto)." itens={e.componentes} selecionar={x => mudar('meses', x.id)}/>
      <Grafico inicial="qtd" alternavel={false} unidadeFixa="moeda" tipo="colunas-simples" classe="bi-pair bi-finance-small" titulos={['Evolução do teto MAC']}
        subtitulo="Teto financeiro anual da gestão municipal no SISMAC." itens={e.evolucao}/>
      <Grafico inicial="qtd" alternavel={false} unidadeFixa="moeda" classe="bi-pair bi-finance-small" titulos={['Composição do teto vigente']}
        subtitulo="Parcela sem incentivos e incentivos incorporados ao teto (valores anuais)." itens={e.composicao}/>
      <Grafico inicial="qtd" alternavel={false} unidadeFixa="moeda" tipo="colunas-simples" classe="bi-full bi-finance-line" titulos={['Repasse do FNS à MAC por mês (sem FAEC)']}
        subtitulo="Valor líquido repassado pelo Fundo Nacional de Saúde ao grupo de Média e Alta Complexidade. Repasse não é teto." itens={e.repasses} selecionar={x => mudar('meses', x.id)}/>
    </div>
  </>;
}

export { mes };
