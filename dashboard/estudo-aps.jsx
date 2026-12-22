import React from 'react';
import { Grafico, fmt, compactarTextoMoeda } from './graficos.jsx';
import { Cartoes, Seletor, Tabela } from './ui.jsx';
import { TabelaAvancada } from './tabela-avancada.jsx';
import { useEffect, useMemo, useState } from 'react';
import { Hierarquia, Arvore, percentual, BotaoModal, Modal, trilhaNoFiltro, n, moeda, taxa, num, G, cruzamento } from './estudo-ui.jsx';
import { REGRA_PRODUTIVIDADE, VISITAS_POR_ACS, atendimentosPorHora } from './modelo-aps.js';

// Estudo APS: páginas de conteúdo agrupadas em 5 telas com abas (GRUPOS_APS). Medidas e regras: ver modelo-aps.js.
const linhas1 = e => e?.[0] || {};

const cores = { Ótimo: '#18794f', Bom: '#138a99', Suficiente: '#d0af5e', Regular: '#c4452d', Aprovado: '#18794f', Reprovado: '#c4452d', Duplicado: '#d0af5e', 'Não aplicado': '#9aa7ad' };
// Dica do repasse por parcela: variação do total contra a parcela anterior e, por plano orçamentário, o valor e o que subiu, caiu ou deixou de ser pago.
const dicaRepasse = e => {
  const parcelas = e.repasseParcela || [], porPlano = new Map();
  for (const y of e.repasseParcelaPlano || []) { if (!porPlano.has(y.nome)) porPlano.set(y.nome, new Map()); porPlano.get(y.nome).set(y.plano, num(y.valor)); }
  const sinal = v => (v > 0 ? '+' : v < 0 ? '−' : '') + moeda(Math.abs(v));
  return x => {
    const i = parcelas.indexOf(x), antes = i > 0 ? parcelas[i - 1] : null, atual = porPlano.get(x.nome) || new Map(), ant = antes ? porPlano.get(antes.nome) || new Map() : null;
    const linhas = [];
    if (antes) {
      const d = num(x.valor) - num(antes.valor), pct = num(antes.valor) ? d / num(antes.valor) * 100 : null;
      linhas.push('Variação contra ' + antes.nome + '   ' + sinal(d) + (pct == null ? '' : ' (' + (pct > 0 ? '+' : '') + pct.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%)'));
    }
    const planos = [...new Set([...atual.keys(), ...(ant ? ant.keys() : [])])].sort((a, b) => (atual.get(b) || 0) - (atual.get(a) || 0) || a.localeCompare(b));
    for (const plano of planos) {
      const v = atual.get(plano) || 0, d = ant ? v - (ant.get(plano) || 0) : 0;
      linhas.push(plano + '   ' + moeda(v) + (ant && Math.abs(d) >= 0.5 ? '  (' + sinal(d) + ')' : ''));
    }
    return linhas;
  };
};
// Dica mensal com o total aberto por tipo de equipe (ESF, EAP…): "ESF - Equipe de Saúde da Família" vira "ESF".
const dicaPorTipo = linhas => {
  const porMes = new Map();
  for (const y of linhas || []) { if (!porMes.has(y.nome)) porMes.set(y.nome, []); porMes.get(y.nome).push(String(y.tipo).split(' - ')[0].replace(/^Sem tipo.*/, 'Sem tipo de equipe') + '   ' + n(num(y.valor))); }
  return x => porMes.get(x.nome);
};
const barras = (linhas, dica) => linhas.map(x => ({ id: x.id ?? x.nome, nome: x.nome, valor: num(x.valor), dica: dica?.(x) }));
const codigoDica = x => x.codigo ? ['Código   ' + x.codigo] : undefined;
const serie = linhas => linhas.map(x => ({ id: x.id ?? x.nome, nome: x.nome, serie: x.serie, valor: num(x.valor) }));

// '202511' → '11/2025' (competência do CNES nos subtítulos).
const mesAno = c => /^\d{6}$/.test(String(c)) ? String(c).slice(4) + '/' + String(c).slice(0, 4) : c;
// Nota sob o título da tela: janela de 12 meses dos dados mensais.
const NotaJanela = ({ janela }) => { const j = linhas1(janela); return j.ini ? <p className="bi-nota">Dados dos últimos {n(j.meses)} meses: {j.ini} a {j.fim}.</p> : null; };

// Início: o menu das páginas do estudo, com o resumo do município e do período dos dados.
export function InicioAPS({ dados: e, estudo, paginas }) {
  const r = linhas1(e.resumo);
  return <section className="bi-inicio">
    <div className="bi-inicio-head"><div>
      <div className="eyebrow">Estudo técnico</div>
      <h1>Estudo APS <span>{estudo.titulo}/{estudo.uf}</span></h1>
      <p>IBGE {estudo.ibge} · {n(r.populacao)} habitantes · {n(r.estabelecimentos)} estabelecimentos sob gestão municipal · Dados de {r.aps_ini || '—'} a {r.aps_fim || '—'}</p>
    </div></div>
    <nav className="bi-inicio-grid" aria-label="Páginas do estudo">
      {paginas.map(([rota, titulo]) => <a className="bi-inicio-tile" key={rota} href={'#/aps/' + estudo.id + '/' + rota}>{titulo}</a>)}
    </nav>
    <p className="bi-inicio-credit">Fontes: SIAPS, CNES, Relatório APS, SISAB e FNS. Elaboração e metodologia: GIS – Gestão Inteligente em Saúde LTDA.</p>
  </section>;
}

// Evolução da cobertura: a dica de cada mês traz, para cada tipo, os agentes ou equipes e as pessoas cobertas (a dica é por categoria do eixo, não por série).
function coberturaItens(linhas) {
  const porMes = new Map();
  linhas.forEach(x => porMes.set(x.nome, [...(porMes.get(x.nome) || []), x]));
  return linhas.map(x => {
    const mes = porMes.get(x.nome);
    const dica = mes.map(y => y.serie + ': ' + [num(y.equipes) == null ? null : n(num(y.equipes)) + (/Agentes/.test(y.serie) ? ' agentes' : ' equipes'), n(num(y.pessoas_cobertas)) + ' pessoas cobertas'].filter(Boolean).join(' · '));
    dica.push('População   ' + n(num(mes[0].populacao)));
    return { ...serie([x])[0], dica };
  });
}

// Cobertura: o gráfico do último mês ocupa 1/4 da linha e a evolução 3/4.
// Cobertura: o gráfico de barras fica no Panorama municipal e a evolução mensal, em Equipes e serviços.
function CoberturaBarras({ e, sel }) {
  return <G titulo="Percentual de cobertura" forma="coluna" unidade="taxa" classe="bi-g-medio" itens={barras(e.cobertura)} {...sel('coberturaSel')}/>;
}

function CoberturaEvolucao({ e }) {
  return <div className="bi-full"><G titulo="Evolução do percentual de cobertura" forma="linha" unidade="taxa" classe="bi-g-medio" rotulosNaVariacao itens={coberturaItens(e.coberturaMes)}/></div>;
}

// Faixas etárias da pirâmide: soma entre duas faixas de `ordem` (idade inicial) e total geral.
const faixaEtaria = (linhas, de, ate = 999) => (linhas || []).filter(x => num(x.ordem) >= de && num(x.ordem) <= ate).reduce((t, x) => t + num(x.valor), 0);

// Pirâmide etária: um só gráfico, homens à esquerda e mulheres à direita (da faixa mais velha, no topo, para a mais jovem), com cartões-resumo ao lado.
function Piramide({ linhas }) {
  if (!linhas?.length) return <div className="bi-full"><p className="bi-nota">Estrutura etária indisponível nesta versão dos dados: trate e envie o município de novo para incluí-la.</p></div>;
  const total = faixaEtaria(linhas, 0), subtitulo = 'População por faixa etária (Censo 2022, IBGE). Total na pirâmide: ' + n(total) + ' pessoas.';
  const itens = ['Homens', 'Mulheres'].flatMap(sexo => linhas.filter(x => x.serie === sexo).sort((a, b) => num(b.ordem) - num(a.ordem)).map(x => ({ nome: x.nome, serie: sexo, valor: num(x.valor) })));
  const pct = v => total ? (v / total * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '% da população' : undefined;
  const soma = (de, ate, sexo) => faixaEtaria(linhas.filter(x => !sexo || x.serie === sexo), de, ate);
  // Faixas de 5 anos: "20 a 49 anos" = 20 a 24 ... 45 a 49; idade fértil = mulheres de 15 a 49 anos.
  const cartoes = [
    ['20 a 49 anos', n(soma(20, 45)), null, null, null, pct(soma(20, 45))],
    ['Mulheres em idade fértil (15 a 49 anos)', n(soma(15, 45, 'Mulheres')), null, null, null, pct(soma(15, 45, 'Mulheres'))],
    ['Crianças menores de 5 anos', n(soma(0, 0)), null, null, null, pct(soma(0, 0))],
    ['Idosos de 60 anos ou mais', n(soma(60)), null, null, null, pct(soma(60))]
  ];
  return <div className="bi-full bi-piramide">
    <G titulo="Estrutura etária" subtitulo={subtitulo} forma="barra" unidade="numero" classe="bi-g-topo" itens={itens} cor={{ Homens: '#2f6fa8', Mulheres: '#c4577a' }} serie={{ piramide: true }}/>
    <Cartoes classe="bi-cards-coluna" itens={cartoes}/>
  </div>;
}

// Rótulo do cartão de população: informa a origem (estimativa ou censo) e o ano de referência.
const rotuloPopulacao = c => {
  if (!c.populacao_ano) return 'População';
  const fonte = String(c.populacao_fonte || 'IBGE').replace(/\s*\(.*\)/, '');
  return /estimativa/i.test(fonte) ? `População (estimativa IBGE ${c.populacao_ano})` : `População (${fonte} ${c.populacao_ano})`;
};

export function VisaoGeralAPS({ dados: e, filtros, cruzar }) {
  const c = linhas1(e.cartoes), p = linhas1(e.periodo), sel = cruzamento(filtros, cruzar);
  return <>
    <Cartoes classe="bi-cards-auto" itens={[[rotuloPopulacao(c), n(c.populacao)], ['Estabelecimentos APS sob gestão municipal', n(c.estabelecimentos)], ['Profissionais SUS', n(c.profissionais_sus)]]}/>
    {e.homologadas?.length > 0 && <Cartoes classe="bi-cards-auto" itens={e.homologadas.map(x => [num(x.homologadas) === 1 ? 'homologada' : 'homologadas', n(num(x.homologadas)), null, null, { texto: x.nome, grande: true }])}/>}
    <div className="bi-grids">
      <CoberturaBarras e={e} sel={sel}/>
      <G titulo="Estabelecimentos por tipo de unidade" subtitulo="Estabelecimentos do escopo APS." forma="barra" classe="bi-g-medio" itens={barras(e.tipos, x => ['Com fragilidade   ' + n(num(x.com_fragilidade))])} legenda={false}/>
      <div className="bi-full"><G titulo="Atendimentos individuais na Atenção Primária" forma="linha" classe="bi-g-medio" itens={barras(e.atendimentos, dicaPorTipo(e.atendimentosTipo))} legenda={false}/></div>
      <Piramide linhas={e.piramide}/>
    </div>
    <p className="bi-periodo">Período dos dados: {p.aps_ini} a {p.aps_fim}</p>
  </>;
}

// Resumo da série de repasses: total, média, maiores e menores parcelas e variação da última contra a anterior.
// Repasses agrupados por parcela (como no painel do CONASEMS): cada parcela é uma linha-resumo que se abre no detalhamento por plano orçamentário.
function RepassesPorParcela({ lista }) {
  const parcelas = useMemo(() => {
    const por = new Map();
    for (const x of lista) {
      if (!por.has(x.parcela)) por.set(x.parcela, { parcela: x.parcela, competencia: x.competencia_cnes, itens: [], desconto: 0, implantacao: 0, efetivo: 0 });
      const g = por.get(x.parcela);
      g.itens.push({ plano: x.plano, esfera: x.esfera, integral: num(x.valor_integral) || 0, ajuste: num(x.ajuste) || 0, desconto: num(x.desconto) || 0, implantacao: num(x.implantacao) || 0, efetivo: num(x.repasse_efetivo) || 0 });
      g.desconto += num(x.desconto) || 0; g.implantacao += num(x.implantacao) || 0; g.efetivo += num(x.repasse_efetivo) || 0;
    }
    const cron = [...por.values()].sort((a, b) => String(a.parcela).localeCompare(String(b.parcela)));
    cron.forEach((g, i) => { g.variacao = i > 0 && cron[i - 1].efetivo ? 100 * (g.efetivo - cron[i - 1].efetivo) / cron[i - 1].efetivo : null; g.itens.sort((a, b) => b.efetivo - a.efetivo || b.integral - a.integral || a.plano.localeCompare(b.plano)); });
    return cron.reverse();  // a parcela mais recente primeiro
  }, [lista]);
  const [abertas, setAbertas] = useState(() => new Set(parcelas.slice(0, 1).map(g => g.parcela)));
  const alternar = p => setAbertas(a => { const b = new Set(a); b.has(p) ? b.delete(p) : b.add(p); return b; });
  const tudoAberto = abertas.size === parcelas.length;
  return <div className="bi-rep">
    <div className="bi-rep-acoes"><span>{parcelas.length} parcelas</span>
      <button type="button" className="btn" onClick={() => setAbertas(tudoAberto ? new Set() : new Set(parcelas.map(g => g.parcela)))}>{tudoAberto ? 'Recolher todas' : 'Expandir todas'}</button></div>
    <div className="bi-rep-linha bi-rep-cab" role="row"><span/><span>Parcela</span><span>Competência CNES</span><span>Desconto</span><span>Valor efetivo de repasse</span><span>Implantação</span></div>
    {parcelas.map(g => { const aberta = abertas.has(g.parcela); return <div key={g.parcela} className={'bi-rep-grupo' + (aberta ? ' aberta' : '')}>
      <button type="button" className="bi-rep-linha bi-rep-resumo" aria-expanded={aberta} onClick={() => alternar(g.parcela)}>
        <span className="bi-rep-seta" aria-hidden="true">›</span><span>{mesAno(g.parcela)}</span><span>{mesAno(g.competencia)}</span><span>{moeda(g.desconto)}</span>
        <span className="bi-rep-efetivo"><strong>{moeda(g.efetivo)}</strong>{g.variacao != null && Number.isFinite(g.variacao) && <small className={g.variacao > 0 ? 'alta' : g.variacao < 0 ? 'baixa' : ''}>{g.variacao > 0 ? '▲' : g.variacao < 0 ? '▼' : '■'} {(g.variacao > 0 ? '+' : '') + g.variacao.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% vs parcela anterior</small>}</span>
        <span>{moeda(g.implantacao)}</span></button>
      {aberta && <div className="bi-rep-detalhe"><p>Detalhamento por plano orçamentário</p>
        <table><thead><tr><th>Plano orçamentário</th><th>Gestão</th><th>Valor integral</th><th>Ajuste</th><th>Desconto</th><th>Implantação</th><th>Repasse efetivo</th></tr></thead>
          <tbody>{g.itens.map((x, i) => <tr key={i}><td>{x.plano}</td><td><span className="bi-rep-selo">{x.esfera}</span></td><td>{moeda(x.integral)}</td><td>{moeda(x.ajuste)}</td><td>{moeda(x.desconto)}</td><td>{moeda(x.implantacao)}</td><td>{moeda(x.efetivo)}</td></tr>)}</tbody></table></div>}
    </div>; })}
  </div>;
}

function ResumoRepasse({ linhas, lista }) {
  const [aberto, abrir] = useState(false);
  const v = (linhas || []).map(x => ({ nome: x.nome, valor: num(x.valor) })).filter(x => x.valor != null && !Number.isNaN(x.valor));
  if (!v.length) return null;
  const total = v.reduce((t, x) => t + x.valor, 0), maior = v.reduce((a, x) => x.valor > a.valor ? x : a), menor = v.reduce((a, x) => x.valor < a.valor ? x : a);
  const ult = v[v.length - 1], ant = v[v.length - 2], dif = ant && ant.valor ? 100 * (ult.valor - ant.valor) / ant.valor : null;
  const cartoes = <Cartoes classe="bi-cards-auto" itens={[['Repasse total no período', moeda(total), null, null, null, null, lista?.length ? () => abrir(true) : undefined], ['Média mensal', moeda(total / v.length)],
    ['Maior parcela · ' + maior.nome, moeda(maior.valor)], ['Menor parcela · ' + menor.nome, moeda(menor.valor)],
    ['Última parcela · ' + ult.nome, moeda(ult.valor), null, dif]]}/>;
  return <>
    {cartoes}
    {aberto && <Modal titulo="Repasses da Atenção Primária por parcela" classe="bi-modal-extra" aoFechar={() => abrir(false)}>
      <RepassesPorParcela lista={lista}/>
    </Modal>}
  </>;
}

export function CoberturaEquipesAPS({ dados: e, filtros, cruzar }) {
  const ref = linhas1(e.referencias);
  const referencia = 'Parcela ' + (ref.parcela || 'mais recente') + (ref.competencia_cnes ? ' · competência CNES ' + mesAno(ref.competencia_cnes) : '') + '.';
  const equipes = e.tabela
    .flatMap(x => [['Credenciadas', x.credenciadas], ['Homologadas', x.homologadas], ['Pagas', x.pagas]]
    .filter(([, v]) => v != null)
    .map(([s, v]) => ({ nome: x.equipe, serie: s, valor: num(v) })));
  return <>
    <ResumoRepasse linhas={e.repasseParcela} lista={e.repasseLista}/>
    <div className="bi-grids">
      <CoberturaEvolucao e={e}/>
      <div className="bi-full bi-grids bi-prop-3-1">
        <G titulo="Equipes: credenciadas, homologadas e pagas" subtitulo={referencia} forma="coluna" classe="bi-g-medio" itens={equipes}
          serie={{ compactarAusentes: true, ordemSeries: ['Credenciadas', 'Homologadas', 'Pagas'] }}/>
        <div className="bi-box bi-box-tabela"><h2>Teto, CNES, pagas e saldo</h2>
          <Tabela colunas={[
            ['equipe', 'Tipo', null, 'Tipo de equipe ou serviço da Atenção Primária.'],
            ['solicitadas', 'Solicitações', v => n(num(v)), 'Pedidos de credenciamento ainda sem resposta do Ministério (situação "Solicitada"), somando as equipes ou serviços solicitados. Com solicitação pendente, o processo está correndo e o município aguarda a resposta. O tipo vem da categoria da solicitação; a de saúde bucal entra em eSB 40h porque não informa a modalidade.'],
            ['teto', 'Teto', v => n(num(v)), 'Quantidade máxima de equipes desse tipo que o município pode ter com financiamento federal.'],
            ['cadastradas', 'CNES', v => n(num(v)), 'Equipes ativas desse tipo no cadastro CNES, na competência de referência da parcela (indicada no gráfico ao lado).'],
            ['pagas', 'Pagas', v => n(num(v)), 'Equipes desse tipo que receberam repasse na parcela de referência do Relatório APS.'],
            ['saldo', 'Saldo', v => n(num(v)), 'Teto menos equipes pagas: quantas equipes desse tipo ainda podem ser pagas dentro do teto do município.']]} linhas={e.tabela || []}/>
        </div>
      </div>
    </div>
    <div className="bi-grids">
      <div className="bi-full"><G titulo="Repasse federal da Atenção Primária por parcela" forma="linha" unidade="moeda" classe="bi-g-medio" itens={barras(e.repasseParcela, dicaRepasse(e))} legenda={false}/></div>
    </div>
  </>;
}

export function RedeAPS({ dados: e, filtros, cruzar }) {
  const c = linhas1(e.cartoes), sel = cruzamento(filtros, cruzar);
  const pct = c.sus == null || !c.cadastrados ? null : 100 * Number(c.sus) / Number(c.cadastrados);
  const [lista, abrirLista] = useState(null), abrir = qual => e.listaProfissionais?.length ? () => abrirLista(qual) : undefined;
  // Cadastrados: vínculo no CNES (estabelecimento, ocupação, CBO e carga horária semanal total). SUS: os dados de equipe (INE e tipo).
  const colunasLista = {
    todos: [['cnes', 'CNES', null, 'digitos'], ['estabelecimento', 'Estabelecimento'], ['nome', 'Nome do profissional'], ['ocupacao', 'Ocupação'], ['cbo', 'CBO', null, 'digitos'], ['ch_semanal', 'Carga horária semanal', null, 'numero']],
    sus: [['estabelecimento', 'Estabelecimento'], ['nome', 'Nome do profissional'], ['ocupacao', 'Ocupação'], ['ine', 'INE', null, 'texto'], ['tipo_equipe', 'Tipo de equipe']]
  };
  return <>
    <Cartoes classe="bi-cards-auto" itens={[['Profissionais cadastrados (MAC não inclusos)', n(c.cadastrados), null, null, null, null, abrir('todos')], ['Profissionais SUS (MAC não inclusos)', n(c.sus), null, null, null, null, abrir('sus')], ['% de profissionais SUS', taxa(pct)], ['Carga horária SUS semanal (horas)', n(c.ch)]]}/>
    <div className="bi-grids">
      <G titulo="Profissionais SUS por ocupação (10 maiores)" forma="barra" classe="bi-g-medio" itens={barras(e.ocupacoesSus, x => ['Código CBO   ' + x.codigo])} legenda={false} {...sel('cboSel')}/>
      <G titulo="Carga horária SUS semanal por ocupação (10 maiores)" forma="barra" classe="bi-g-medio" itens={barras(e.ocupacoesCh, x => ['Código CBO   ' + x.codigo])} legenda={false} {...sel('cboSel')}/>
      <G titulo="Profissionais SUS por estabelecimento (10 maiores)" forma="barra" classe="bi-g-medio" itens={barras(e.estabelecimentos, x => ['CNES   ' + x.codigo])} legenda={false} {...sel('estabSel')}/>
      <G titulo="Equipes ativas nos estabelecimentos selecionados" forma="barra" classe="bi-g-medio" itens={barras(e.equipes)} legenda={false}/>
    </div>
    {lista && <Modal titulo={lista === 'sus' ? 'Profissionais SUS (APS)' : 'Profissionais cadastrados (APS)'} classe="bi-modal-extra" aoFechar={() => abrirLista(null)}>
      <TabelaAvancada nome={lista === 'sus' ? 'Profissionais SUS (APS)' : 'Profissionais cadastrados (APS)'} colunas={colunasLista[lista]}
        linhas={e.listaProfissionais.filter(x => lista === 'todos' || x.sus).map(x => ({ ...x, ch_semanal: num(x.ch_semanal) }))} vazio="Nenhum profissional para os filtros selecionados."/>
    </Modal>}
  </>;
}

// Cadastro CNES próprio do estudo APS: uma única página, limitada aos estabelecimentos do escopo APS.
export function CadastroCNESAPS({ dados: e }) {
  const servicos = e.servicos.map(x => ({ ...x, valor: num(x.valor) }));
  return <div className="bi-grids">
    <div className="bi-full"><Arvore titulo="Serviços e classificações" subtitulo="Serviços cadastrados nos estabelecimentos do escopo APS. Clique num item para detalhar a classificação."
      linhas={servicos} niveis={['servico', 'classificacao']} rotulos={['Serviço', 'Classificação']} rotuloRaiz="Serviços" texto={ag => n(ag.valor)}/></div>
    <div className="bi-full"><TabelaAvancada nome="Especialidades" colunas={[["descricao", "Especialidade"], ["codigo", "CBO"], ["estabelecimentos", "Estabelecimentos", n], ["profissionais", "Profissionais SUS", n]]} linhas={e.especialidades}/></div>
  </div>;
}

// Visitas domiciliares: total, pessoas visitadas, média e pico mensal e média por ACS pago (visitas ÷ ACS pagos nos meses em que há os dois).
function ResumoVisitas({ visitas, pessoas, esperadas }) {
  const v = (visitas || []).map(x => ({ nome: x.nome, valor: num(x.valor) })).filter(x => x.valor);
  if (!v.length) return null;
  const total = v.reduce((t, x) => t + x.valor, 0), pico = v.reduce((a, x) => x.valor > a.valor ? x : a);
  const acs = new Map((esperadas || []).map(x => [x.nome, num(x.acs_pagos)]));
  const pares = v.filter(x => acs.get(x.nome)), porAcs = pares.length ? pares.reduce((t, x) => t + x.valor / acs.get(x.nome), 0) / pares.length : null;
  const pes = (pessoas || []).reduce((t, x) => t + (num(x.valor) || 0), 0);
  return <Cartoes classe="bi-cards-auto" itens={[['Pessoas visitadas (total)', n(pes)], ['Média mensal de visitas', n(Math.round(total / v.length))],
    ['Maior produção · ' + pico.nome, n(pico.valor)], ['Média mensal por ACS pago', porAcs == null ? '—' : n(Math.round(porAcs))]]}/>;
}

export function ProducaoAPS({ dados: e, filtros, cruzar, setFiltros, opcoes }) {
  const c = linhas1(e.cartoes), t = linhas1(e.sisabTotais), sel = cruzamento(filtros, cruzar);
  const aprov = t.enviados ? 100 * Number(t.aprovados ?? 0) / Number(t.enviados) : null;
  return <>
    <NotaJanela janela={e.janela}/>
    <Cartoes classe="bi-cards-auto" itens={[['Atendimentos individuais', n(c.individuais)], ['Atendimentos odontológicos', n(c.odontologicos)], ['Procedimentos realizados', n(c.procedimentos)], ['Visitas domiciliares', n(c.visitas)]]}/>
    <ResumoVisitas visitas={e.visitas} pessoas={e.visitasPessoas} esperadas={e.visitasEsperadas}/>
    <div className="bi-grids">
      <ProdutividadeAPS serie={e.produtividade} filtros={filtros} setFiltros={setFiltros} opcoes={opcoes}/>
      <div className="bi-full"><G titulo="Visitas domiciliares por mês" subtitulo={'Esperadas: ACS pagos na parcela × ' + VISITAS_POR_ACS + ' visitas por agente.'} forma="coluna" classe="bi-g-medio" serie={{ linhas: ['Visitas domiciliares esperadas'] }} cor={{ 'Visitas domiciliares esperadas': '#946800' }}
        itens={[...barras(e.visitas).map(x => ({ ...x, serie: 'Visitas domiciliares' })),
          ...barras(e.visitasEsperadas, x => ['ACS pagos   ' + n(num(x.acs_pagos))]).map(x => ({ ...x, serie: 'Visitas domiciliares esperadas' }))]} {...sel('competenciaSel')}/></div>
      <div className="bi-full bi-grids">
        {[['Atendimentos individuais por mês e tipo de equipe', 'porTipoIndividuais'], ['Atendimentos odontológicos por mês e tipo de equipe', 'porTipoOdontologicos']].map(([titulo, chave]) =>
          <G key={chave} titulo={titulo} forma="coluna" empilhado classe="bi-g-medio" itens={serie(e[chave] || [])} {...sel('competenciaSel')}/>)}
      </div>
      <div className="bi-full"><G titulo="Atividades coletivas por mês e tipo de equipe" forma="coluna" empilhado classe="bi-g-medio" itens={serie(e.porTipoColetivas || [])} {...sel('competenciaSel')}/></div>
      <div className="bi-full bi-grids bi-prop-3-1">
        <G titulo="Qualidade dos dados enviados ao SISAB" subtitulo="Participação de cada situação de validação nos registros enviados." forma="coluna" empilhado="100" classe="bi-g-medio" cor={cores} itens={serie(e.sisab)} {...sel('competenciaSel')}/>
        <Cartoes classe="bi-cards-auto" itens={[['% de registros aprovados', taxa(aprov)]]}/>
      </div>
    </div>
  </>;
}

function ProdutividadeAPS({ serie: dadosSerie, filtros, setFiltros, opcoes }) {
  const ESPERADA = 'Média diária esperada de atendimentos';
  const { diasUteis, horasDia, horasSemanaVinculo } = REGRA_PRODUTIVIDADE;
  const categoria = (filtros.categoriaProd || [])[0], atendimentosHora = atendimentosPorHora(categoria);
  const itens = dadosSerie.flatMap(x => {
    const media = x.atendimentos == null || !Number(x.dias_uteis) ? null : Number(x.atendimentos) / Number(x.dias_uteis);
    // Esperado no mês = (22 × 8 × 4) × vínculos de 40 h; por dia útil, divide-se pelos mesmos 22 dias.
    const esperada = x.vinculos == null ? null : diasUteis * horasDia * atendimentosHora * Number(x.vinculos) / diasUteis;
    // Variáveis das duas fórmulas: atendimentos e dias úteis do mês (média realizada); carga horária semanal da categoria na competência do CNES (média esperada).
    const dica = [x.atendimentos == null ? null : 'Atendimentos da categoria no mês   ' + fmt(Number(x.atendimentos)), x.dias_uteis == null ? null : 'Dias úteis do mês   ' + fmt(Number(x.dias_uteis)),
      x.vinculos == null ? null : 'Carga horária semanal na competência CNES   ' + fmt(Number(x.vinculos) * horasSemanaVinculo, 'dec1') + ' h',
      ].filter(Boolean);
    const linha = { nome: x.nome, serie: x.serie, valor: media, dica: dica.length ? dica : undefined };
    return [linha, { nome: x.nome, serie: ESPERADA, valor: esperada }];
  });
  // Os dois filtros do gráfico ficam no próprio gráfico: tipo de equipe aceita várias opções; a categoria é uma só e sempre há uma escolhida.
  const tipos = filtros.tipoEquipeProd || [];
  const controle = setFiltros && <div className="bi-controles-grafico">
    <Seletor titulo="Tipo de equipe" opcoes={opcoes?.tipoEquipeProd || []} valor={tipos} aoMudar={lista => setFiltros(f => ({ ...f, tipoEquipeProd: lista }))}/>
    <Seletor titulo="Categoria profissional" opcoes={opcoes?.categoriaProd || []} valor={filtros.categoriaProd || []}
      aoMudar={lista => setFiltros(f => { const atual = f.categoriaProd || [], nova = lista.find(x => !atual.includes(x)); return nova ? { ...f, categoriaProd: [nova] } : f; })}/>
  </div>;
  return <G titulo={'Produtividade: Média diária de atendimentos e média diária esperada' + (categoria ? ' · ' + categoria : '')}
    info={'Média diária = atendimentos ÷ dias úteis do mês (segunda a sexta). Esperada = (' + diasUteis + ' dias × ' + horasDia + ' h × ' + atendimentosHora + ' atendimentos/h) × (carga horária semanal da categoria na competência do CNES ÷ ' + horasSemanaVinculo + '), dividida por ' + diasUteis + ' dias.'}
    forma="coluna" unidade="dec1" classe="bi-g-topo bi-full" serie={{ linhas: [ESPERADA] }} cor={{ [ESPERADA]: '#946800' }} itens={itens} controle={controle}/>;
}

export function ProcedimentosAPS({ dados: e, filtros, setFiltros, cruzar }) {
  const c = linhas1(e.cartoes), sel = cruzamento(filtros, cruzar);
  const vazio = num(c.registrados) == null;
  const hierarquia = e.hierarquia.map(x => ({ ...x, valor: Number(x.valor) }));
  return <>
    <NotaJanela janela={e.janela}/>
    {vazio && <p className="bi-nota">Este município não tem a Ficha de Procedimentos (SIGTAP) no SIAPS: a base de procedimentos da APS está vazia.</p>}
    <div className="bi-grids">
      <div className="bi-full"><G titulo="Procedimentos registrados por mês" forma="linha" classe="bi-g-alto" legenda={false} itens={barras(e.registradosMes)} {...sel('competenciaSel')}/></div>
      <div className="bi-full"><G titulo="Procedimentos da APS por mês e grupo" forma="coluna" empilhado classe="bi-g-alto" itens={serie(e.porMes)} {...sel('competenciaSel')}/></div>
      <G titulo="Procedimentos mais realizados (15)" subtitulo="Somente procedimentos com código SIGTAP." forma="barra" classe="bi-g-alto" legenda={false} itens={barras(e.topo, x => ['Código do procedimento   ' + x.codigo])} {...sel('procSel')}/>
      <Hierarquia titulo="Procedimentos da APS por grupo, subgrupo e procedimento" linhas={hierarquia} {...trilhaNoFiltro(filtros, setFiltros, ['procGrupoSel', 'procSubSel'])} niveis={['grupo', 'subgrupo', 'procedimento']} codigos={['c1', 'c2', 'c3']}
        classe="bi-g-alto"
        aoFolha={(x, o) => cruzar('procSel', x.nome, o)} selecionados={filtros.procSel}/>
    </div>
  </>;
}

export function VinculoQualidadeAPS({ dados: e }) {
  const c = linhas1(e.cartoes), ref = linhas1(e.referencias), tot = linhas1(e.totalEquipes);
  // eSF e eAP: um cartão cada, com Vínculo e Qualidade. eSB e eMulti não têm Vínculo e seguem no cartão comum (c0..c5 seguem a ordem dos códigos em modelo-aps.js).
  // Município sem o tipo de equipe não tem os indicadores dele: o cartão some (0% é resultado e continua aparecendo).
  const resumo = [['eSF', 'c0', 'c2'], ['eAP', 'c1', 'c3']], simples = [['Qualidade das eSB: Ótimo', 'c4'], ['Qualidade das eMulti: Ótimo', 'c5']];
  // Cada tipo de equipe num gráfico, lado a lado (eSF e eAP primeiro, como no SIAPS); a barra de cada quadrimestre traz as equipes válidas.
  const ORDEM = ['eSF', 'eAP', 'eSB', 'eMulti'];
  const tipos = linhas => [...new Set(linhas.map(x => x.tipo_equipe))].sort((x, y) => (ORDEM.indexOf(x) + 1 || 99) - (ORDEM.indexOf(y) + 1 || 99) || String(x).localeCompare(y));
  const lado = (titulo, linhas, nomeDe, classe = 'bi-g-medio', extra = null) => <div className="bi-full bi-grids">{tipos(linhas).map(t =>
    <G key={t} titulo={titulo + ' · ' + t} forma="barra" empilhado cor={cores} classe={classe} serie={{ segmentos: true }}
      itens={serie(linhas.filter(x => x.tipo_equipe === t).map(x => ({ ...x, nome: nomeDe(x) })))}/>)}{extra}</div>;
  const comEquipes = x => x.nome + ' · ' + n(num(x.equipes_validas)) + ' equipes';
  return <>
    {ref.quadrimestre && <p className="bi-nota">Classificação do quadrimestre mais recente: {ref.quadrimestre}.{tot.total != null && <> Total de {n(num(tot.total))} equipes eSF e eAP com classificação válida.</>}</p>}
    <div className="bi-cards bi-cards-auto bi-cards-equipe">
      {resumo.filter(([, ...chaves]) => chaves.some(chave => c[chave] != null)).map(([equipe, vinculo, qualidade]) => <div key={equipe} className="bi-box bi-box-equipe">
        <h3>{equipe}</h3><span className="bi-card-sub">Percentual de equipes com classificação Ótimo</span>
        <dl>{[['Vínculo', vinculo], ['Qualidade', qualidade]].map(([nome, chave]) => <div key={nome}><dt>{nome}</dt><dd>{taxa(c[chave])}</dd></div>)}</dl></div>)}
      {simples.filter(([, chave]) => c[chave] != null).map(([rotulo, chave]) => <div key={chave} className="bi-box"><strong>{taxa(c[chave])}</strong><span>{rotulo}</span></div>)}
    </div>
    <div className="bi-acoes-pagina"><BotaoModal rotulo="Ver financeiro" titulo="Financeiro da classificação">
      <p>Classificação que valeu na parcela {(e.parcela || [])[0]?.parcela || 'mais recente'} e o valor pago no componente correspondente.</p>
      <Tabela colunas={[['dimensao', 'Componente'], ['tipo_equipe', 'Equipes'], ['classificacao', 'Classificação'], ['valor_recebido', 'Valor pago na parcela', v => moeda(num(v))]]} linhas={e.parcela || []}/>
      <p><strong>Ainda falta:</strong> o valor que cada classificação (Ótimo, Bom, Suficiente, Regular) paga por equipe na portaria, para mostrar o que o município receberia na faixa acima. A tabela de valores da portaria não está na base.</p></BotaoModal></div>
    <div className="bi-grids" style={{ marginTop: '1rem' }}>
      {lado('Vínculo e Acompanhamento Territorial', e.vinculo, comEquipes)}
      {lado('Vínculo por dimensão', e.dimensao, x => x.nome + ' · ' + n(num(x.equipes_validas)) + ' equipes')}
      {lado('Qualidade das equipes', e.qualidade, comEquipes, 'bi-g-medio', <G titulo="Qualidade: percentual de equipes Ótimo por indicador (último quadrimestre)" forma="barra" unidade="taxa" classe="bi-g-medio" legenda={false} itens={barras(e.indicadores)}/>)}
    </div>
  </>;
}

export function FragilidadesAPS({ dados: e, filtros, cruzar }) {
  useEffect(() => {
    const id = window.__rolarPara; if (!id) return;
    window.__rolarPara = null;
    const t = setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 250);
    return () => clearTimeout(t);
  }, []);
  const c = linhas1(e.cartoes), sel = cruzamento(filtros, cruzar), [modal, abrirModal] = useState(null), risco = linhas1(e.risco);
  const rolarAteGrafico = () => document.getElementById(ID_VALOR_PERDIDO)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  return <>
    <Cartoes classe="bi-cards-auto" itens={[['Fragilidades', n(c.fragilidades), 'alerta', null, null, null, () => abrirModal('fragilidades')], ['Equipes sujeitas a suspensão', n(c.suspensoes), 'atencao', null, null, null, () => abrirModal('suspensao')], ['ACS sem financiamento federal', n(c.acs), 'atencao'], ['Custo mensal estimado dos ACS sem financiamento', compactarTextoMoeda(moeda(num(c.acs_custo))), 'atencao'], ['Valor deixado de receber acumulado' + (risco.inicio ? ' (' + risco.inicio + ' a ' + risco.fim + ')' : ''), moeda(num(risco.acumulado)), 'alerta', null, null, null, rolarAteGrafico]]}/>
    {modal === 'fragilidades' && <Modal titulo="Lista de fragilidades" aoFechar={() => abrirModal(null)}>
      <TabelaAvancada nome="Lista de fragilidades" colunas={[['fragilidade', 'Fragilidade'], ['estabelecimento', 'Estabelecimento'], ['evidencia', 'Evidência']]} linhas={e.lista} vazio="Nenhuma fragilidade registrada."/></Modal>}
    {modal === 'suspensao' && <Modal titulo="Equipes sujeitas à suspensão" aoFechar={() => abrirModal(null)}>
      <TabelaAvancada nome="Equipes sujeitas à suspensão" colunas={[['ine', 'INE'], ['equipe', 'Tipo de equipe'], ['estabelecimento', 'Estabelecimento'], ['motivo', 'Motivo'], ['tempo', 'Tempo sem produção']]} linhas={e.listaSuspensao} vazio="Nenhuma equipe sujeita à suspensão."/></Modal>}
    <div className="bi-grids">
      <G titulo="Fragilidades por tipo" forma="barra" classe="bi-g-medio" legenda={false} cor={{ '': '#c4452d' }} itens={barras(e.tipos)} {...sel('fragSel')}/>
      <G titulo="Equipes sujeitas à suspensão, por motivo e tempo" forma="barra" empilhado classe="bi-g-medio" itens={serie(e.suspensao)} mensagemVazia="Nenhuma equipe sujeita à suspensão."/>
      <G titulo="Equipes sem financiamento" subtitulo="Equipes cadastradas no CNES sem repasse" forma="barra" classe="bi-g-medio" cor={{ '': '#c4452d' }} itens={barras(e.semFinanciamento)} legenda={false}/>
      <G titulo="Estabelecimentos com mais fragilidades (10 maiores)" forma="barra" classe="bi-g-medio" legenda={false} cor={{ '': '#c4452d' }} itens={barras(e.estabelecimentos, x => ['CNES   ' + x.codigo])} {...sel('estabSel')}/>
      <div className="bi-full" id={ID_VALOR_PERDIDO}><G titulo="Valor deixado de receber no componente fixo" subtitulo="Diferença entre o valor cheio e o pago por faixa, em cada parcela." forma="coluna" unidade="moeda" classe="bi-g-medio" cor={{ '': '#c4452d' }} legenda={false} itens={barras(e.perdido || [])}/></div>
    </div>
  </>;
}

// Tela que já tem lugar na navegação, mas cuja análise espera uma fonte de dados: diz o que mostrará e o que falta, em vez de ficar escondida.
const EmPreparacao = (titulo, mostra, falta) => function EmPreparacaoAPS() {
  return <section className="bi-box"><h2>{titulo}</h2><p>{mostra}</p><p><strong>Depende de:</strong> {falta}</p></section>;
};
// O card de valor acumulado deixado de receber leva ao gráfico mensal, que fica na tela Fragilidades: muda a rota e a tela rola até o gráfico ao abrir.
const ID_VALOR_PERDIDO = 'grafico-valor-perdido';
function irParaValorPerdido() {
  const h = location.hash.split('/');
  window.__rolarPara = ID_VALOR_PERDIDO;
  location.hash = '#/' + h[1] + '/' + h[2] + '/fragilidades/fragilidades';
}

export function ComponentesAPS({ dados: e }) {
  const total = (e.ultima || []).reduce((t, x) => t + num(x.valor), 0), risco = linhas1(e.risco);
  const mensal = e.mensal || [], outras = e.outras || [];
  return <>
    <Cartoes classe="bi-cards-auto" itens={[['Repasse da última parcela (componentes)', moeda(total)], ['Valor deixado de receber na última parcela (faixas do componente fixo)', moeda(num(risco.parcela))], ['Valor deixado de receber acumulado' + (risco.inicio ? ' (' + risco.inicio + ' a ' + risco.fim + ')' : ''), moeda(num(risco.acumulado)), 'alerta', null, null, null, irParaValorPerdido]]}/>
    <div className="bi-grids">
      <Hierarquia titulo="Repasse da última parcela por componente" subtitulo="Componentes do pagamento da APS (Relatório APS, relatório de pagamento)." linhas={(e.detalhe || []).map(x => ({ ...x, valor: num(x.valor) }))} niveis={['componente', 'tipo_equipe']} unidade="moeda" classe="bi-g-medio bi-full"/>
      <div className="bi-full"><G titulo="Repasse por componente em cada parcela" forma="coluna" empilhado="valor" unidade="moeda" classe="bi-g-medio" itens={serie(mensal)}/></div>
      <div className="bi-full bi-box"><h2>Equipes de saúde da família por faixa do componente fixo (última parcela)</h2>
        <Tabela colunas={[['faixa', 'Faixa'], ['equipes', 'Equipes', v => n(num(v))], ['valor_por_equipe', 'Valor da faixa cheia por equipe', v => moeda(num(v))], ['valor_recebido', 'Valor recebido', v => moeda(num(v))], ['valor_perdido', 'Valor deixado de receber', v => moeda(num(v))]]} linhas={e.faixasTabela || []}/></div>
      <div className="bi-full"><G titulo="Outras fontes federais: emendas, SAMU e vigilância em saúde" subtitulo="Repasses do Fundo Nacional de Saúde por mês de competência (valor líquido)." forma="coluna" empilhado="valor" unidade="moeda" classe="bi-g-medio" itens={serie(outras)}/></div>
    </div>
  </>;
}
const VigilanciaAPS = EmPreparacao('Vigilância em Saúde',
  'Relatórios de vigilância em saúde do município.', 'do coletor de Vigilância em Saúde no pipeline (os endpoints do SIAPS ainda não foram mapeados).');
const FarmaciaAPS = EmPreparacao('Assistência Farmacêutica',
  'Relatórios de assistência farmacêutica do município.', 'do coletor de Assistência Farmacêutica no pipeline (os endpoints do SIAPS ainda não foram mapeados).');

// Competência AAAAMM → "mm/aaaa" no filtro aplicado.
const competencia = id => { const t = String(id); return /^\d{6}$/.test(t) ? t.slice(4) + '/' + t.slice(0, 4) : t; };
// Filtros cruzados: aparecem como filtro aplicado (chip), não no painel de filtros. [chave, rótulo, 'cruzado', opções, formatador]
const X = {
  mes: ['competenciaSel', 'Mês', 'cruzado', null, competencia], cobertura: ['coberturaSel', 'Cobertura', 'cruzado'], situacao: ['situacaoSel', 'Situação', 'cruzado'],
  frag: ['fragSel', 'Fragilidade', 'cruzado'], estab: ['estabSel', 'Estabelecimento', 'cruzado'], cbo: ['cboSel', 'Ocupação', 'cruzado'],
  proc: ['procSel', 'Procedimento', 'cruzado'], procGrupo: ['procGrupoSel', 'Grupo', 'cruzado'], procSub: ['procSubSel', 'Subgrupo', 'cruzado']
};
// Páginas do estudo: rota → [título, componente, consulta, campos do painel de filtros, fonte].
export const PAGINAS_APS = {
  'visao-geral': ['Visão geral', VisaoGeralAPS, 'visao', [X.cobertura, X.situacao, X.frag], 'Relatório APS, SIAPS, CNES, FNS e IBGE (população)'],
  'cobertura-e-equipes': ['Cobertura e equipes', CoberturaEquipesAPS, 'cobertura', [X.cobertura], 'Relatório APS (cobertura, credenciamento e pagamento), CNES e indicadores do estudo'],
  'rede-e-profissionais': ['Rede e profissionais', RedeAPS, 'rede', [['unidades', 'Estabelecimento'], ['tipoUnidade', 'Tipo de unidade'], ['natureza', 'Natureza jurídica'], X.cbo, X.estab], 'CNES (estabelecimentos, equipes e vínculos)'],
  'producao-da-aps': ['Produção da APS', ProducaoAPS, 'producao', [['tipoEquipe', 'Tipo de equipe'], ['catInd', 'Atendimentos individuais realizados por', 'unico'], ['catOdo', 'Atendimentos odontológicos realizados por', 'unico'], X.mes], 'SIAPS (produção), SISAB (validação) e Relatório APS (ACS pagos)'],
  'cnes': ['CNES', CadastroCNESAPS, 'cnes', [['unidades', 'Estabelecimento'], ['tipoUnidade', 'Tipo de unidade'], ['natureza', 'Natureza jurídica']], 'CNES (DATASUS), escopo exclusivo da APS'],
  'procedimentos-da-aps': ['Procedimentos da APS', ProcedimentosAPS, 'procedimentos', [X.mes, X.procGrupo, X.procSub, X.proc], 'SIAPS, Ficha de Procedimentos (SIGTAP)'],
  'componentes': ['Componente fixo', ComponentesAPS, 'componentes', [], 'Relatório APS (componentes do pagamento)'],
  'vigilancia-em-saude': ['Vigilância em Saúde', VigilanciaAPS, null, [], 'SIAPS (vigilância em saúde)'],
  'assistencia-farmaceutica': ['Assistência Farmacêutica', FarmaciaAPS, null, [], 'SIAPS (assistência farmacêutica)'],
  'vinculo-e-qualidade': ['Vínculo e qualidade', VinculoQualidadeAPS, 'vinculo', [], 'Relatório APS (classificação de vínculo e qualidade)'],
  'fragilidades': ['Fragilidades', FragilidadesAPS, 'fragilidades', [X.frag, X.estab], 'CNES e Relatório APS (regras de fragilidade)']
};

// Navegação do estudo: 5 telas, cada uma com abas que apontam para as páginas de conteúdo acima. URL: #/aps/<id>/<tela>/<aba>.
// Links antigos (#/aps/<id>/<página>) continuam valendo: a casca os leva para a aba equivalente.
export const GRUPOS_APS = {
  'panorama': ['Panorama municipal', [['panorama', 'Panorama municipal', 'visao-geral']]],
  'equipes-e-servicos': ['Equipes e serviços', [['cobertura', 'Cobertura e equipes', 'cobertura-e-equipes'], ['rede', 'Rede e profissionais', 'rede-e-profissionais'], ['cnes', 'Cadastro CNES', 'cnes']]],
  'financiamento': ['Financiamento APS', [['componentes', 'Componente fixo', 'componentes'], ['conformidade', 'Qualidade', 'vinculo-e-qualidade']]],
  'producao': ['Produção e vigilância', [['producao', 'Produção da APS', 'producao-da-aps'], ['sigtap', 'Procedimentos SIGTAP', 'procedimentos-da-aps'], ['vigilancia', 'Vigilância em Saúde', 'vigilancia-em-saude'], ['farmacia', 'Assistência Farmacêutica', 'assistencia-farmaceutica']]],
  'fragilidades': ['Fragilidades', [['fragilidades', 'Fragilidades', 'fragilidades']]]
};
