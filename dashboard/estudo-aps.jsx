import React from 'react';
import { Grafico, fmt } from './graficos.jsx';
import { Cartoes, Tabela } from './ui.jsx';
import { TabelaAvancada } from './tabela-avancada.jsx';
import { useState } from 'react';
import { CNESMAC, BASE } from './estudo-mac.jsx';
import { Hierarquia, Arvore, percentual, BotaoModal, QtdOuValor, trilhaNoFiltro, n, moeda, taxa, num, G, cruzamento } from './estudo-ui.jsx';
import { REGRA_PRODUTIVIDADE, VISITAS_POR_ACS } from './modelo-aps.js';

// Estudo APS: 10 páginas de conteúdo. Medidas e regras: ver modelo-aps.js.
const linhas1 = e => e?.[0] || {};

const cores = { Ótimo: '#18794f', Bom: '#138a99', Suficiente: '#d0af5e', Regular: '#c4452d', Aprovado: '#18794f', Reprovado: '#c4452d', Duplicado: '#d0af5e', 'Não aplicado': '#9aa7ad' };
const barras = (linhas, dica) => linhas.map(x => ({ id: x.id ?? x.nome, nome: x.nome, valor: num(x.valor), dica: dica?.(x) }));
const codigoDica = x => x.codigo ? ['Código   ' + x.codigo] : undefined;
const serie = linhas => linhas.map(x => ({ id: x.id ?? x.nome, nome: x.nome, serie: x.serie, valor: num(x.valor) }));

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
    <p className="bi-inicio-credit">Fontes: SIAPS, CNES, SIA/SUS, SIH/SUS, SISMAC e FNS. Elaboração e metodologia: GIS – Gestão Inteligente em Saúde LTDA.</p>
  </section>;
}

// Cobertura: o gráfico do último mês ocupa 1/4 da linha e a evolução 3/4.
function Cobertura({ e, sel }) {
  return <div className="bi-full bi-grids bi-prop-1-3">
    <G titulo="Percentual de cobertura" subtitulo="Último mês publicado do Relatório APS." forma="coluna" unidade="taxa" classe="bi-g-medio" itens={barras(e.cobertura)} {...sel('coberturaSel')}/>
    <G titulo="Evolução do percentual de cobertura" forma="linha" unidade="taxa" classe="bi-g-medio" itens={serie(e.coberturaMes)}/>
  </div>;
}

export function VisaoGeralAPS({ dados: e, filtros, cruzar }) {
  const c = linhas1(e.cartoes), p = linhas1(e.periodo), sel = cruzamento(filtros, cruzar);
  return <>
    <Cartoes classe="bi-cards-auto" itens={[['População', n(c.populacao)], ['Estabelecimentos sob gestão municipal', n(c.estabelecimentos)], ['Profissionais SUS', n(c.profissionais_sus)], ['Teto MAC anual', moeda(c.teto)]]}/>
    <div className="bi-grids">
      <Cobertura e={e} sel={sel}/>
      <G titulo="Estabelecimentos de saúde do município" forma="barra" classe="bi-g-medio" itens={barras(e.situacao)} legenda={false} {...sel('situacaoSel')}/>
      <G titulo="Fragilidades encontradas" forma="barra" classe="bi-g-medio" itens={barras(e.fragilidades)} legenda={false} {...sel('fragSel')}/>
      <div className="bi-full"><G titulo="Atendimentos individuais na Atenção Primária" forma="linha" classe="bi-g-medio" itens={barras(e.atendimentos)} legenda={false}/></div>
    </div>
    <p className="bi-periodo">Período dos dados — SIA: {p.sia_ini} a {p.sia_fim} · SIH: {p.sih_ini} a {p.sih_fim} · Demais fontes: {p.aps_ini} a {p.aps_fim}</p>
  </>;
}

export function CoberturaEquipesAPS({ dados: e, filtros, cruzar }) {
  const a = linhas1(e.acs), sel = cruzamento(filtros, cruzar);
  const equipes = e.equipes.flatMap(x => [['Equipes credenciadas', x.credenciadas], ['Equipes homologadas', x.homologadas], ['Equipes pagas', x.pagas]]
    .map(([s, v], i) => ({ nome: x.nome, serie: s, valor: num(v) })));
  const acs = [['Teto de ACS', a.teto], ['ACS credenciados', a.credenciados], ['ACS pagos', a.pagos], ['ACS cadastrados no CNES', a.cnes]].map(([serie, v]) => ({ nome: 'ACS', serie, valor: num(v) }));
  return <>
    <div className="bi-grids">
      <Cobertura e={e} sel={sel}/>
      <G titulo="Equipes sem financiamento" forma="barra" classe="bi-g-medio" itens={barras(e.semFinanciamento)} legenda={false}/>
      <G titulo="Equipes no financiamento federal" subtitulo="Última parcela de pagamento." forma="coluna" classe="bi-g-medio" itens={equipes}/>
      <G titulo="Agentes Comunitários de Saúde: do teto ao cadastro" subtitulo="Cada cor é uma etapa: do teto ao cadastro no CNES." forma="coluna" classe="bi-g-medio bi-acopla-baixo" itens={acs}/>
      <section className="bi-box bi-acopla-baixo"><h2>Equipes: teto, credenciadas, pagas e saldo</h2>
        <Tabela colunas={[['equipe', 'Equipes'], ['teto', 'Teto', n], ['credenciadas', 'Credenciadas', n], ['pagas', 'Pagas', n], ['saldo', 'Saldo', n]]} linhas={e.tabela}/></section>
    </div>
    <Cartoes classe="bi-cards-auto bi-cards-acoplados" itens={[['ACS sem financiamento federal', n(a.sem_financiamento), 'alerta'], ['Custo mensal estimado dos ACS sem financiamento', moeda(a.custo), 'alerta']]}/>
    <div className="bi-grids">
      <G titulo="Solicitações de credenciamento" forma="barra" empilhado classe="bi-g-medio" itens={serie(e.credenciamento)}/>
      <G titulo="Repasse da última parcela por plano orçamentário" forma="barra" unidade="moeda" classe="bi-g-medio" itens={barras(e.repasseUltima)} legenda={false}/>
      <div className="bi-full"><G titulo="Repasse federal da Atenção Primária por parcela" forma="linha" unidade="moeda" classe="bi-g-medio" itens={barras(e.repasseParcela, x => (e.repasseParcelaPlano || []).filter(y => y.nome === x.nome).map(y => y.plano + '   ' + moeda(num(y.valor))))} legenda={false}/></div>
    </div>
  </>;
}

export function RedeAPS({ dados: e, filtros, cruzar }) {
  const c = linhas1(e.cartoes), sel = cruzamento(filtros, cruzar);
  const pct = c.sus == null || !c.cadastrados ? null : 100 * Number(c.sus) / Number(c.cadastrados);
  return <>
    <Cartoes classe="bi-cards-auto" itens={[['Profissionais cadastrados', n(c.cadastrados)], ['Profissionais SUS', n(c.sus)], ['% de profissionais SUS', taxa(pct)], ['Carga horária SUS semanal (horas)', n(c.ch)]]}/>
    <div className="bi-grids">
      <G titulo="Profissionais SUS por ocupação (10 maiores)" forma="barra" classe="bi-g-medio" itens={barras(e.ocupacoesSus, x => ['Código CBO   ' + x.codigo])} legenda={false} {...sel('cboSel')}/>
      <G titulo="Carga horária SUS semanal por ocupação (10 maiores)" forma="barra" classe="bi-g-medio" itens={barras(e.ocupacoesCh, x => ['Código CBO   ' + x.codigo])} legenda={false} {...sel('cboSel')}/>
      <G titulo="Ocupações com menor percentual de profissionais SUS" subtitulo="Ocupações com 5 ou mais profissionais cadastrados." forma="barra" unidade="taxa" classe="bi-g-medio"
        itens={barras(e.menorVinculo, x => ['Código CBO   ' + x.codigo])} legenda={false} {...sel('cboSel')}/>
      <G titulo="Profissionais SUS por estabelecimento (10 maiores)" forma="barra" classe="bi-g-medio" itens={barras(e.estabelecimentos, x => ['CNES   ' + x.codigo])} legenda={false} {...sel('estabSel')}/>
      <G titulo="Equipes ativas nos estabelecimentos selecionados" forma="barra" classe="bi-g-medio" itens={barras(e.equipes)} legenda={false}/>
    </div>
  </>;
}

export function ProducaoAPS({ dados: e, filtros, cruzar }) {
  const c = linhas1(e.cartoes), t = linhas1(e.sisabTotais), sel = cruzamento(filtros, cruzar);
  const aprov = t.enviados ? 100 * Number(t.aprovados ?? 0) / Number(t.enviados) : null;
  return <>
    <Cartoes classe="bi-cards-auto" itens={[['Atendimentos individuais', n(c.individuais)], ['Atendimentos odontológicos', n(c.odontologicos)], ['Procedimentos realizados', n(c.procedimentos)], ['Visitas domiciliares', n(c.visitas)]]}/>
    <div className="bi-grids">
      <div className="bi-full"><G titulo="Atendimentos individuais por categoria profissional" forma="linha" classe="bi-g-alto" itens={serie(e.individuais)} {...sel('competenciaSel')}/></div>
      <G titulo="Visitas domiciliares por mês" subtitulo={'Esperadas: ACS pagos na parcela × ' + VISITAS_POR_ACS + ' visitas por agente.'} forma="coluna" classe="bi-g-medio" serie={{ linhas: ['Visitas domiciliares esperadas'] }} cor={{ 'Visitas domiciliares esperadas': '#946800' }}
        itens={[...barras(e.visitas).map(x => ({ ...x, serie: 'Visitas domiciliares' })),
          ...barras(e.visitasEsperadas, x => ['ACS pagos   ' + n(num(x.acs_pagos))]).map(x => ({ ...x, serie: 'Visitas domiciliares esperadas' }))]} {...sel('competenciaSel')}/>
      <G titulo="Atendimentos odontológicos por mês" forma="coluna" classe="bi-g-medio" itens={barras(e.odontologicos)} legenda={false} {...sel('competenciaSel')}/>
      <div className="bi-full bi-grids bi-prop-3-1">
        <G titulo="Qualidade dos dados enviados ao SISAB" subtitulo="Participação de cada situação de validação nos registros enviados." forma="coluna" empilhado="100" classe="bi-g-medio" cor={cores} itens={serie(e.sisab)} {...sel('competenciaSel')}/>
        <Cartoes classe="bi-cards-auto" itens={[['% de registros aprovados', taxa(aprov)]]}/>
      </div>
    </div>
  </>;
}

export function ProdutividadeAPS({ dados: e, filtros }) {
  const ESPERADA = 'Média diária esperada de atendimentos';
  const { diasUteis, horasDia, atendimentosHora, horasSemanaVinculo } = REGRA_PRODUTIVIDADE;
  const itens = e.serie.flatMap(x => {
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
  const categoria = (filtros.categoriaProd || [])[0];
  return <G titulo={'Média diária de atendimentos (colunas) e média diária esperada (linha)' + (categoria ? ' · ' + categoria : '')}
    info={'Média diária = atendimentos ÷ dias úteis do mês (segunda a sexta). Esperada = (' + diasUteis + ' dias × ' + horasDia + ' h × ' + atendimentosHora + ' atendimentos/h) × (carga horária semanal da categoria na competência do CNES ÷ ' + horasSemanaVinculo + '), dividida por ' + diasUteis + ' dias.'}
    forma="coluna" unidade="dec1" classe="bi-g-topo bi-full" serie={{ linhas: [ESPERADA] }} cor={{ [ESPERADA]: '#946800' }} itens={itens}/>;
}

export function ProcedimentosAPS({ dados: e, filtros, setFiltros, cruzar }) {
  const c = linhas1(e.cartoes), sel = cruzamento(filtros, cruzar);
  const registrados = num(c.registrados);
  const pct = registrados ? 100 * Number(c.com_codigo ?? 0) / registrados : null;
  const porHabitante = registrados != null && c.populacao ? registrados / Number(c.populacao) : null;
  const vazio = registrados == null;
  const hierarquia = e.hierarquia.map(x => ({ ...x, valor: Number(x.valor) }));
  return <>
    {vazio && <p className="bi-nota">Este município não tem a Ficha de Procedimentos (SIGTAP) no SIAPS: a base de procedimentos da APS está vazia.</p>}
    <Cartoes classe="bi-cards-auto" itens={[['Procedimentos registrados na APS', n(c.registrados)], ['Procedimentos SIGTAP diferentes', n(c.distintos)], ['% com código SIGTAP', taxa(pct)],
      ['Procedimentos da APS por habitante', porHabitante == null ? null : fmt(porHabitante, 'dec1')]]}/>
    <div className="bi-grids">
      <div className="bi-full"><Hierarquia titulo="Procedimentos da APS por grupo, subgrupo e procedimento" linhas={hierarquia} {...trilhaNoFiltro(filtros, setFiltros, ['procGrupoSel', 'procSubSel'])} niveis={['grupo', 'subgrupo', 'procedimento']}
        dica={ag => ag.codigo ? ['Código do procedimento   ' + ag.codigo] : undefined} classe="bi-g-topo bi-full"
        aoFolha={(x, o) => cruzar('procSel', x.nome, o)} selecionados={filtros.procSel}/></div>
      <div className="bi-full"><G titulo="Procedimentos da APS por mês e grupo" forma="coluna" empilhado classe="bi-g-alto" itens={serie(e.porMes)} {...sel('competenciaSel')}/></div>
      <G titulo="Procedimentos mais realizados (15)" subtitulo="Somente procedimentos com código SIGTAP." forma="barra" classe="bi-g-alto" legenda={false} itens={barras(e.topo, x => ['Código do procedimento   ' + x.codigo])} {...sel('procSel')}/>
      <G titulo="Procedimentos registrados por mês" forma="linha" classe="bi-g-alto" legenda={false} itens={barras(e.registradosMes)} {...sel('competenciaSel')}/>
    </div>
  </>;
}

export function VinculoQualidadeAPS({ dados: e }) {
  const c = linhas1(e.cartoes);
  const rotulos = ['Vínculo das eSF: Ótimo', 'Vínculo das eAP: Ótimo', 'Qualidade das eSF: Ótimo', 'Qualidade das eAP: Ótimo', 'Qualidade das eSB: Ótimo', 'Qualidade das eMulti: Ótimo'];
  return <>
    <Cartoes classe="bi-cards-auto" itens={rotulos.map((r, i) => [r, taxa(c['c' + i])])}/>
    <div className="bi-grids">
      <G titulo="Vínculo e Acompanhamento Territorial" forma="barra" empilhado cor={cores} classe="bi-g-medio" serie={{ segmentos: true }} itens={serie(e.vinculo)}/>
      <G titulo="Vínculo por dimensão: cadastro e acompanhamento" forma="barra" empilhado cor={cores} classe="bi-g-medio" serie={{ segmentos: true }} itens={serie(e.dimensao)}/>
      <div className="bi-full"><G titulo="Qualidade das equipes" forma="barra" empilhado cor={cores} classe="bi-g-alto" serie={{ segmentos: true }} itens={serie(e.qualidade)}/></div>
      <div className="bi-full"><G titulo="Qualidade: percentual de equipes Ótimo por indicador (último quadrimestre)" forma="barra" unidade="taxa" classe="bi-g-topo" legenda={false} itens={barras(e.indicadores)}/></div>
    </div>
  </>;
}

export function AmbulatorialAPS({ dados: e, filtros, setFiltros, cruzar }) {
  const c = linhas1(e.cartoes), sel = cruzamento(filtros, cruzar);
  const razao = c.aprovado != null && c.apresentado ? 100 * Number(c.aprovado) / Number(c.apresentado) : null;
  const meses = e.porMes.flatMap(x => [{ id: x.id, nome: x.nome, serie: 'Valor aprovado', valor: num(x.aprovado) }, { id: x.id, nome: x.nome, serie: 'Valor rejeitado', valor: num(x.rejeitado) }]);
  const hierarquia = e.hierarquia.map(x => ({ ...x, valor: Number(x.valor), qtd: Number(x.qtd) }));
  const [medida, definirMedida] = useState('valor'), porValor = medida === 'valor';
  const dicaCodigo = x => ['Código do procedimento   ' + x.codigo], dicaCbo = x => ['Código CBO   ' + x.codigo];
  return <>
    <Cartoes classe="bi-cards-auto" itens={[['Valor aprovado', moeda(c.aprovado)], ['Valor apresentado', moeda(c.apresentado)], ['Aprovado sobre apresentado', taxa(razao)], ['Procedimentos aprovados', n(c.quantidade)]]}/>
    <div className="bi-grids">
      <div className="bi-full bi-grids bi-prop-5-2">
      <G titulo="Valor aprovado e rejeitado por mês" forma="linha" unidade="moeda" classe="bi-g-medio" serie={{ area: true }} cor={{ 'Valor rejeitado': '#c4452d' }} itens={meses} {...sel('competenciaSel')}/>
      <QtdOuValor inicial="valor" titulo="Fonte de financiamento" tipo="rosca" classe="bi-g-medio" valor={barras(e.financiamento).map(x => ({ ...x, id: x.nome }))} qtd={barras(e.financiamentoQtd).map(x => ({ ...x, id: x.nome }))} {...sel('finSel')}/>
      </div>
      <QtdOuValor inicial="valor" titulo="Aprovado por grupo de procedimentos" forma="barra" classe="bi-g-medio" legenda={false} serie={{ forma: 'barra' }} valor={barras(e.grupos)} qtd={barras(e.gruposQtd)} {...sel('grupoSel')}/>
      <QtdOuValor inicial="valor" titulo="Procedimentos de maior aprovação (10)" classe="bi-g-medio" legenda={false} serie={{ forma: 'barra' }} valor={barras(e.procedimentos, dicaCodigo)} qtd={barras(e.procedimentosQtd, dicaCodigo)} {...sel('procSel')}/>
      <QtdOuValor inicial="valor" titulo="Ocupações do executante de maior aprovação (10)" classe="bi-g-medio" legenda={false} serie={{ forma: 'barra' }} valor={barras(e.ocupacoes, dicaCbo)} qtd={barras(e.ocupacoesQtd, dicaCbo)} {...sel('cboSel')}/>
      <Cartoes classe="bi-cards-auto" itens={[['Ocupação com mais procedimentos', linhas1(e.ocupacaoMais).nome]]}/>
    </div>
    <div className="bi-acoes-pagina"><button type="button" className="btn" onClick={() => definirMedida(porValor ? 'qtd' : 'valor')}>{porValor ? 'Ver quantidade' : 'Ver valor'}</button></div>
    <Arvore key={medida} titulo={'Decomposição ' + (porValor ? 'do valor aprovado' : 'da quantidade aprovada')} subtitulo={(porValor ? 'Valor' : 'Quantidade') + ' e percentual do total aprovado. Clique num item para detalhar o próximo nível.'} linhas={hierarquia} {...trilhaNoFiltro(filtros, setFiltros, ['grupoSel', 'subSel'])} niveis={['grupo', 'subgrupo', 'procedimento']} rotulos={['Grupo', 'Subgrupo', 'Procedimento']}
      rotuloRaiz={porValor ? 'Valor aprovado' : 'Quantidade aprovada'} medida={ag => (porValor ? ag.valor : ag.qtd) > 0 ? (porValor ? ag.valor : ag.qtd) : null}
      texto={(ag, total) => { const v = porValor ? ag.valor : ag.qtd; return (porValor ? fmt(v, 'moeda') : fmt(v)) + '  ·  ' + percentual(v, total); }}/>
  </>;
}

export function MacAPS({ dados: e }) {
  const c = linhas1(e.cartoes);
  const meses = e.porMes.flatMap(x => [{ nome: x.nome, serie: 'Ambulatorial MAC aprovado', valor: num(x.ambulatorial) }, { nome: x.nome, serie: 'Hospitalar MAC aprovado', valor: num(x.hospitalar) }]);
  return <>
    <Cartoes classe="bi-cards-auto" itens={[['Teto MAC anual', moeda(c.teto)], ['Ambulatorial MAC aprovado', moeda(c.ambulatorial)], ['Hospitalar MAC aprovado', moeda(c.hospitalar)],
      ['Produção sobre o teto MAC', taxa(c.razao)], ['Repasses do FNS ao MAC', moeda(c.fns)]]}/>
    <div className="bi-acoes-pagina"><BotaoModal rotulo="Ver portarias do teto" titulo="Portarias que compõem o teto MAC">
      <TabelaAvancada nome="Portarias do teto" colunas={[['documento', 'Portaria'], ['data', 'Data'], ['tipo', 'Tipo'], ['assunto', 'Assunto'], ['recurso', 'Recurso'], ['parcela', 'Efeito financeiro (parcela)'], ['valor', 'Valor anual da portaria', moeda]]} linhas={e.portarias}/></BotaoModal></div>
    <div className="bi-grids" style={{ marginTop: '1rem' }}>
      <div className="bi-full"><G titulo="Produção MAC aprovada por mês" subtitulo="A série hospitalar mostra o total do período em todos os meses." forma="coluna" unidade="moeda" classe="bi-g-alto" itens={meses}/></div>
      <div className="bi-full bi-grids bi-prop-2-5">
        <G titulo="Composição do teto MAC" forma="barra" unidade="moeda" classe="bi-g-medio" legenda={false} itens={barras(e.componentes)}/>
        <G titulo="Evolução anual do teto MAC" forma="linha" unidade="moeda" classe="bi-g-medio" legenda={false} itens={barras(e.evolucao)}/>
      </div>
      <div className="bi-full"><G titulo="Repasses do FNS ao MAC por mês (sem FAEC)" forma="coluna" unidade="moeda" classe="bi-g-medio" legenda={false} itens={barras(e.fns)}/></div>
    </div>
  </>;
}

export function FragilidadesAPS({ dados: e, filtros, cruzar }) {
  const c = linhas1(e.cartoes), sel = cruzamento(filtros, cruzar);
  return <>
    <Cartoes classe="bi-cards-auto" itens={[['Fragilidades', n(c.fragilidades), 'alerta'], ['Equipes sujeitas a suspensão', n(c.suspensoes), 'atencao'], ['ACS sem financiamento federal', n(c.acs), 'atencao']]}/>
    <div className="bi-acoes-pagina"><BotaoModal rotulo="Ver lista de fragilidades" titulo="Lista de fragilidades">
      <TabelaAvancada nome="Lista de fragilidades" colunas={[['fragilidade', 'Fragilidade'], ['estabelecimento', 'Estabelecimento'], ['evidencia', 'Evidência']]} linhas={e.lista} vazio="Nenhuma fragilidade registrada."/></BotaoModal></div>
    <div className="bi-grids" style={{ marginTop: '1rem' }}>
      <G titulo="Fragilidades por tipo" forma="barra" classe="bi-g-medio" legenda={false} cor={{ '': '#c4452d' }} itens={barras(e.tipos)} {...sel('fragSel')}/>
      <G titulo="Equipes sujeitas à suspensão, por motivo e tempo" forma="barra" empilhado classe="bi-g-medio" itens={serie(e.suspensao)} mensagemVazia="Nenhuma equipe sujeita à suspensão."/>
      <div className="bi-full"><G titulo="Estabelecimentos com mais fragilidades (10 maiores)" forma="barra" classe="bi-g-medio" legenda={false} cor={{ '': '#c4452d' }} itens={barras(e.estabelecimentos, x => ['CNES   ' + x.codigo])} {...sel('estabSel')}/></div>
    </div>
  </>;
}

// Competência AAAAMM → "mm/aaaa" no filtro aplicado.
const competencia = id => { const t = String(id); return /^\d{6}$/.test(t) ? t.slice(4) + '/' + t.slice(0, 4) : t; };
// Filtros cruzados: aparecem como filtro aplicado (chip), não no painel de filtros. [chave, rótulo, 'cruzado', opções, formatador]
const X = {
  mes: ['competenciaSel', 'Mês', 'cruzado', null, competencia], cobertura: ['coberturaSel', 'Cobertura', 'cruzado'], situacao: ['situacaoSel', 'Situação', 'cruzado'],
  frag: ['fragSel', 'Fragilidade', 'cruzado'], estab: ['estabSel', 'Estabelecimento', 'cruzado'], cbo: ['cboSel', 'Ocupação', 'cruzado'], grupo: ['grupoSel', 'Grupo', 'cruzado'],
  proc: ['procSel', 'Procedimento', 'cruzado'], sub: ['subSel', 'Subgrupo', 'cruzado'], procGrupo: ['procGrupoSel', 'Grupo', 'cruzado'], procSub: ['procSubSel', 'Subgrupo', 'cruzado'], fin: ['finSel', 'Financiamento', 'cruzado']
};
// Páginas do estudo: rota → [título, componente, consulta, campos do painel de filtros, fonte].
export const PAGINAS_APS = {
  'visao-geral': ['Visão geral', VisaoGeralAPS, 'visao', [X.cobertura, X.situacao, X.frag], 'Relatório APS, SIAPS, CNES, SIA/SIH, SISMAC e FNS'],
  'cobertura-e-equipes': ['Cobertura e equipes', CoberturaEquipesAPS, 'cobertura', [X.cobertura], 'Relatório APS (cobertura, credenciamento e pagamento), CNES e indicadores do estudo'],
  'rede-e-profissionais': ['Rede e profissionais', RedeAPS, 'rede', [['unidades', 'Estabelecimento'], ['tipoUnidade', 'Tipo de unidade'], X.cbo, X.estab], 'CNES (estabelecimentos, equipes e vínculos)'],
  'producao-da-aps': ['Produção da APS', ProducaoAPS, 'producao', [['tipoEquipe', 'Tipo de equipe'], ['catInd', 'Atendimentos individuais realizados por', 'unico'], ['catOdo', 'Atendimentos odontológicos realizados por', 'unico'], X.mes], 'SIAPS (produção), SISAB (validação) e Relatório APS (ACS pagos)'],
  'produtividade': ['Produtividade', ProdutividadeAPS, 'produtividade', [['tipoEquipeProd', 'Tipo de equipe'], ['categoriaProd', 'Categoria profissional', 'obrigatorio']], 'SIAPS e CNES (vínculos de 40 h)'],
  // CNES: a mesma tela e os mesmos dados do estudo MAC do município (sétimo item = estudo de onde vêm os dados).
  'cnes': ['CNES', CNESMAC, 'cnes', [...BASE, ['especialidadeSel', 'Especialidade', 'cruzado']], 'CNES (DATASUS)', null, 'mac'],
  'procedimentos-da-aps': ['Procedimentos da APS', ProcedimentosAPS, 'procedimentos', [X.mes, X.procGrupo, X.procSub, X.proc], 'SIAPS, Ficha de Procedimentos (SIGTAP)'],
  'vinculo-e-qualidade': ['Vínculo e qualidade', VinculoQualidadeAPS, 'vinculo', [], 'Relatório APS (classificação de vínculo e qualidade)'],
  'producao-ambulatorial': ['Produção ambulatorial', AmbulatorialAPS, 'ambulatorial', [['unidades', 'Estabelecimento'], ['tipoUnidade', 'Tipo de unidade'], ['financiamento', 'Fonte de financiamento'], X.mes, X.fin, X.grupo, X.sub, X.proc, X.cbo], 'SIA/SUS (DATASUS)'],
  'media-e-alta-complexidade': ['Média e alta complexidade', MacAPS, 'mac', [], 'SISMAC (teto), SIA/SIH (produção aprovada) e FNS (repasses)'],
  'fragilidades': ['Fragilidades', FragilidadesAPS, 'fragilidades', [X.frag, X.estab], 'CNES e Relatório APS (regras de fragilidade)']
};
