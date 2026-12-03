import React, { useEffect, useState } from 'react';
import { fmt } from './graficos.jsx';
import { analisarDetalhe } from './data.js';
import { Cartoes, Seletor, Tabela, Menu } from './ui.jsx';
import { MesesAlta } from './reprocessamentos.jsx';
import { inicial } from './modelo.js';

const tipos = [
  ['SIH', 'Relatório resumido das internações', 'procedimentoSih'],
  ['SIA', 'Relatório dos atendimentos ambulatoriais', 'procedimentoSia'],
  ['Serviços profissionais', 'Atos profissionais executados em cada internação', 'procedimentoServico'],
  ['Reprocessamentos AIH', 'AIHs rejeitadas e situação do reprocessamento', null]
];
const moeda = v => fmt(v, 'moeda'), inteiro = v => fmt(v), pct = (casas) => v => (100 * v).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }) + '%';
const dec = casas => v => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });

const colunas = {
  SIH: [['ano', 'Ano'], ['mes', 'Mês'], ['codigo', 'Código'], ['procedimento', 'Procedimento'], ['valor_sp', 'Valor SP', moeda], ['valor_sh', 'Valor SH', moeda], ['valor_total', 'Valor total', moeda],
    ['valor_medio_diaria', 'Valor médio da diária', moeda], ['valor_medio_aih', 'Valor médio de AIH', moeda], ['media_permanencia', 'Média de permanência', dec(0)], ['diarias', 'Diárias', inteiro], ['cid', 'CID Principal']],
  SIA: [['ano', 'Ano'], ['mes', 'Mês'], ['codigo', 'Código'], ['procedimento', 'Procedimento'], ['qtd_apresentada', 'Qtd. apres.', inteiro], ['qtd_aprovada', 'Qtd. aprov.', inteiro],
    ['valor_apresentado', 'Vlr. apres.', moeda], ['valor_aprovado', 'Vlr. aprov.', moeda], ['qtd_rejeitada', 'Qtd. rej.', inteiro], ['valor_rejeitado', 'Vlr. rej.', moeda],
    ['rejeicao_qtd', '% de rejeição - QTD', pct(1)], ['rejeicao_valor', '% de rejeição - R$', pct(2)], ['cod_subgrupo', 'Cód. SubGrupo'], ['subgrupo', 'SubGrupo']],
  'Serviços profissionais': [['competencia', 'Competência'], ['aih', 'Número da AIH'], ['codigo', 'Código'], ['procedimento', 'Procedimentos secundários'], ['valor_ato', 'Valor do ato', moeda], ['qtd_procedimento', 'Qtd. do procedimento', inteiro]],
  'Reprocessamentos AIH': [['situacao', 'Situação geral'], ['aih', 'AIH'], ['erro', 'Erro'], ['mes_rejeicao', 'Mês da rejeição'], ['mes_aprovacao', 'Mês da aprovação'],
    ['procedimento_realizado', 'Procedimento realizado'], ['valor_rejeitado', 'Valor rejeitado', moeda], ['valor_aprovado', 'Valor aprovado', moeda], ['diferenca', 'Diferença', moeda]]
};

function SubTela({ tipo, fonte }) {
  const [filtros, setFiltros] = useState(inicial), [dados, setDados] = useState(null), [erro, setErro] = useState('');
  const opcoes = fonte.opcoes, reproc = tipo === 'Reprocessamentos AIH';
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
      {!reproc && <label className="bi-chart-filter">Procedimento<select value={filtros.procedimento[0] || ''} onChange={ev => muda('procedimento')(ev.target.value ? [ev.target.value] : [])}>
        <option value="">Todos</option>{(opcoes[tipos.find(t => t[0] === tipo)[2]] || []).map(([id, texto]) => <option key={id} value={id}>{texto}</option>)}</select></label>}
      {!reproc && <Seletor titulo="Ano" opcoes={opcoes.ano} valor={filtros.ano} aoMudar={muda('ano')}/>}
      <Seletor titulo="Estabelecimento" opcoes={opcoes.unidades} valor={filtros.unidades} aoMudar={muda('unidades')}/>
      <Seletor titulo="Tipo de unidade" opcoes={opcoes.tipoUnidade} valor={filtros.tipoUnidade} aoMudar={muda('tipoUnidade')}/>
      {reproc && <Seletor titulo="Erro" opcoes={opcoes.erro} valor={filtros.erro} aoMudar={muda('erro')}/>}
    </div>
    {reproc && <><Cartoes classe="bi-reprocess-cards" itens={c ? [['Ganhos em reprocessamentos', moeda(c.ganhos)], ['Perdas em reprocessamentos', moeda(c.perdas)], ['Diferença geral (perdas + ganhos em reprocessamentos)', moeda(c.diferenca)]] : []}/>
      <MesesAlta opcoes={opcoes.mesAlta} valor={filtros.mesAlta} aoMudar={muda('mesAlta')}/></>}
    <section className="bi-box bi-full bi-detail-panel" aria-busy={!dados}>
      {dados ? <Tabela colunas={colunas[tipo]} linhas={dados.linhas} classe="bi-detail-table" vazio="Sem registros para os filtros selecionados."/> : <p role="status">Consultando…</p>}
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
