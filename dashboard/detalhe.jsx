import React, { useEffect, useState } from 'react';
import { fmt } from './graficos.jsx';
import { analisarDetalhe } from './data.js';
import { Cartoes, Seletor, Menu } from './ui.jsx';
import { TabelaAvancada } from './tabela-avancada.jsx';
import { MesesAlta } from './reprocessamentos.jsx';
import { inicial } from './modelo.js';

const tipos = [
  ['SIH', 'Relatório resumido das internações'],
  ['SIA', 'Relatório dos atendimentos ambulatoriais'],
  ['Serviços profissionais', 'Atos profissionais executados em cada internação'],
  ['Reprocessamentos AIH', 'AIHs rejeitadas e situação do reprocessamento']
];
const moeda = v => fmt(v, 'moeda'), inteiro = v => fmt(v), pct = (casas) => v => (100 * v).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }) + '%';
const dec = casas => v => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });

const colunas = {
  SIH: [['ano', 'Ano', null, 'ano'], ['mes', 'Mês', null, 'mes'], ['codigo', 'Código', null, 'digitos'], ['procedimento', 'Procedimento', null, 'texto'], ['valor_sp', 'Valor SP', moeda, 'numero'], ['valor_sh', 'Valor SH', moeda, 'numero'],
    ['valor_total', 'Valor total', moeda, 'numero'], ['valor_medio_diaria', 'Valor médio da diária', moeda, 'numero'], ['valor_medio_aih', 'Valor médio de AIH', moeda, 'numero'],
    ['media_permanencia', 'Média de permanência', dec(0), { tipo: 'numero', casas: 0 }], ['diarias', 'Diárias', inteiro, 'numero'], ['cid', 'CID Principal', null, 'alfanum']],
  SIA: [['ano', 'Ano', null, 'ano'], ['mes', 'Mês', null, 'mes'], ['codigo', 'Código', null, 'digitos'], ['procedimento', 'Procedimento', null, 'texto'], ['qtd_apresentada', 'Qtd. apres.', inteiro, 'numero'], ['qtd_aprovada', 'Qtd. aprov.', inteiro, 'numero'],
    ['valor_apresentado', 'Vlr. apres.', moeda, 'numero'], ['valor_aprovado', 'Vlr. aprov.', moeda, 'numero'], ['qtd_rejeitada', 'Qtd. rej.', inteiro, 'numero'], ['valor_rejeitado', 'Vlr. rej.', moeda, 'numero'],
    ['rejeicao_qtd', '% de rejeição - QTD', pct(1), { tipo: 'percentual', casas: 1 }], ['rejeicao_valor', '% de rejeição - R$', pct(2), { tipo: 'percentual', casas: 2 }], ['cod_subgrupo', 'Cód. SubGrupo', null, 'digitos'], ['subgrupo', 'SubGrupo', null, 'texto']],
  'Serviços profissionais': [['competencia', 'Competência', null, { tipo: 'competencia', chave: 'ordem_competencia' }], ['aih', 'Número da AIH', null, 'digitos'], ['codigo', 'Código', null, 'digitos'], ['procedimento', 'Procedimentos secundários', null, 'texto'],
    ['valor_ato', 'Valor do ato', moeda, 'numero'], ['qtd_procedimento', 'Qtd. do procedimento', inteiro, 'numero']],
  'Reprocessamentos AIH': [['situacao', 'Situação geral', null, 'texto'], ['aih', 'AIH', null, 'digitos'], ['erro', 'Erro', null, 'texto'], ['mes_rejeicao', 'Mês da rejeição', null, { tipo: 'competencia', chave: 'ordem_mes' }],
    ['mes_aprovacao', 'Mês da aprovação', null, 'competencia'], ['procedimento_realizado', 'Procedimento realizado', null, 'texto'],
    ['valor_rejeitado', 'Valor rejeitado', moeda, 'numero'], ['valor_aprovado', 'Valor aprovado', moeda, 'numero'], ['diferenca', 'Diferença', moeda, 'numero']]
};

// Ganhos, perdas e diferença das AIH que passam pelos filtros das colunas: cada AIH conta uma vez (a linha repete a AIH por erro).
function cartoesDasLinhas(linhas) {
  const vistas = new Set(); let ganhos = 0, perdas = 0;
  for (const l of linhas) {
    if (vistas.has(l.aih)) continue; vistas.add(l.aih);
    const d = Number(l.diferenca) || 0;
    if (d > 0) ganhos += d; else if (d < 0) perdas += d;
  }
  return { ganhos, perdas, diferenca: ganhos + perdas };
}

function SubTela({ tipo, fonte }) {
  const [filtros, setFiltros] = useState(inicial), [dados, setDados] = useState(null), [erro, setErro] = useState('');
  const opcoes = fonte.opcoes, reproc = tipo === 'Reprocessamentos AIH';
  const nTotal = dados?.linhas?.length;
  useEffect(() => {
    let ativo = true; setDados(null);
    analisarDetalhe(fonte.con, tipo, filtros).then(r => { if (ativo) setDados(r); }).catch(e => { if (ativo) setErro(e.message); });
    return () => { ativo = false; };
  }, [tipo, filtros, fonte]);
  const muda = chave => lista => setFiltros(f => ({ ...f, [chave]: lista }));
  if (erro) return <div role="alert">Falha ao consultar os dados: {erro}</div>;
  const c = dados?.cartoes?.[0];
  return <>
    <div className="bi-controles bi-detail-filtros">
      <Seletor titulo="Estabelecimento" opcoes={opcoes.unidades} valor={filtros.unidades} aoMudar={muda('unidades')}/>
      <Seletor titulo="Tipo de unidade" opcoes={opcoes.tipoUnidade} valor={filtros.tipoUnidade} aoMudar={muda('tipoUnidade')}/>
    </div>
    {reproc && <MesesAlta opcoes={opcoes.mesAlta} valor={filtros.mesAlta} aoMudar={muda('mesAlta')}/>}
    <section className="bi-box bi-full bi-detail-panel" aria-busy={!dados}>
      {dados ? <TabelaAvancada key={tipo} nome={tipo} colunas={colunas[tipo]} linhas={dados.linhas} classe="bi-detail-table" vazio="Sem registros para os filtros selecionados."
        topo={reproc ? filtradas => {
          // Sem filtro de coluna, vale o cálculo da consulta (idêntico ao do relatório); com filtro, os cartões acompanham as linhas filtradas.
          const x = filtradas.length === nTotal && c ? c : cartoesDasLinhas(filtradas);
          return <Cartoes classe="bi-reprocess-cards" itens={[['Ganhos em reprocessamentos', moeda(x.ganhos)], ['Perdas em reprocessamentos', moeda(x.perdas)], ['Diferença geral (perdas + ganhos em reprocessamentos)', moeda(x.diferenca)]]}/>;
        } : undefined}/> : <p role="status">Consultando…</p>}
    </section>
  </>;
}

export function TelaDetalhe({ fonte }) {
  const [tipo, selecionar] = useState('');
  return tipo ? <>
    <div className="bi-detail-toolbar"><button className="btn" onClick={() => selecionar('')}>← Voltar aos tipos de produção</button>
      <nav className="bi-detail-tabs" aria-label="Tipo de produção">{tipos.map(([nome]) => <button key={nome} className={'btn' + (tipo === nome ? ' atual' : '')}
        aria-current={tipo === nome ? 'page' : undefined} onClick={() => selecionar(nome)}>{nome}</button>)}</nav></div>
    <h2 className="bi-detail-titulo">{tipo}</h2>
    <SubTela key={tipo} tipo={tipo} fonte={fonte}/>
  </> : <nav className="bi-detail-choice" aria-label="Escolha o tipo de produção">{tipos.map(([nome, descricao]) => <button key={nome} className="bi-inicio-tile"
    onClick={() => selecionar(nome)}><strong>{nome}</strong><span>{descricao}</span></button>)}</nav>;
}
export { Menu };
