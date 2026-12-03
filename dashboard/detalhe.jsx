import React, { useState } from 'react';
import { fmt } from './graficos.jsx';
import { PaginasRelatorio } from './pages-menu.jsx';

const tipos = [
  ['SIH','Relatório resumido das internações'],
  ['SIA','Relatório dos atendimentos ambulatoriais'],
  ['Serviços profissionais','Atos profissionais executados em cada internação'],
  ['Reprocessamentos AIH','AIHs rejeitadas e situação do reprocessamento']
];
const mes = valor => valor ? `${valor.slice(4,6)}/${valor.slice(0,4)}` : '—';

function Tabela({colunas,linhas,mensagem}){
  if(!linhas?.length)return <div className="bi-panel-empty">{mensagem}</div>;
  return <div className="bi-table-scroll bi-detail-table"><table><thead><tr>{colunas.map(c=><th key={c[0]}>{c[2]}</th>)}</tr></thead>
    <tbody>{linhas.map((linha,i)=><tr key={i}>{colunas.map(([campo,tipo])=><td key={campo}>{tipo==='mes'?mes(linha[campo]):tipo==='moeda'?fmt(linha[campo],'moeda'):tipo==='numero'?fmt(linha[campo]):linha[campo]??'—'}</td>)}</tr>)}</tbody></table></div>;
}

export function TelaDetalhe({estudo,dados}){
  const [tipo,selecionar]=useState('');
  const titulo=tipo||'Números gerais de produção';
  return <div className="bi bi-detail">
    <div className="bi-heading"><div><div className="eyebrow">Monitoramento · DATASUS</div><h1>{titulo}</h1><p>{estudo.titulo} · {estudo.uf}</p></div>
      <div className="bi-links"><PaginasRelatorio estudo={estudo} pagina="detalhe"/><a className="btn" href={estudo.link} target="_blank" rel="noopener">Relatório completo no Power BI</a></div>
    </div>
    <p className="bi-cnes-source">Fonte: DATASUS</p>
    {tipo ? <>
      <div className="bi-detail-toolbar"><button className="btn" onClick={()=>selecionar('')}>← Voltar aos tipos de produção</button>
        <nav className="bi-detail-tabs" aria-label="Tipo de produção">{tipos.map(([nome])=><button key={nome} className={'btn'+(tipo===nome?' atual':'')} aria-current={tipo===nome?'page':undefined} onClick={()=>selecionar(nome)}>{nome}</button>)}</nav>
      </div>
      {tipo==='SIH'&&<section className="bi-box bi-full bi-detail-panel"><p>Resumo das internações aprovadas na janela disponível. A base nativa apresenta registros agregados por competência, procedimento, especialidade e estabelecimento.</p>
        <Tabela colunas={[
          ['competencia','mes','Competência'],['codigo','texto','Código'],['procedimento','texto','Procedimento'],['estabelecimento','texto','Estabelecimento'],['cid_principal','texto','CID principal'],['quantidade_aih','numero','AIHs'],['valor_sp','moeda','Valor SP'],['valor_sh','moeda','Valor SH'],['valor_total','moeda','Valor total'],['valor_medio_diaria','moeda','Valor médio da diária'],['valor_medio_aih','moeda','Valor médio da AIH'],['diarias','numero','Diárias']
        ]} linhas={dados.detalheSih} mensagem="Não há internações para exibir na janela disponível."/>
        </section>}
      {tipo==='SIA'&&<section className="bi-box bi-full bi-detail-panel"><p>Produção ambulatorial aprovada e apresentada na janela disponível. A base nativa não inclui quantidade apresentada nem linhas individualizadas por atendimento.</p>
        <Tabela colunas={[
          ['competencia','Competência','mes'],['procedimento','Procedimento'],['grupo','Grupo'],['subgrupo','Subgrupo'],['estabelecimento','Estabelecimento'],['quantidade_aprovada','Qtd. aprovada','numero'],['valor_apresentado','Valor apresentado','moeda'],['valor_aprovado','Valor aprovado','moeda']
        ].map(([campo,label,tipo])=>[campo,tipo==='mes'?'mes':tipo==='moeda'?'moeda':tipo==='numero'?'numero':'texto',label])} linhas={dados.detalheSia} mensagem="Não há produção ambulatorial para exibir na janela disponível."/>
      </section>}
      {tipo==='Serviços profissionais'&&<section className="bi-box bi-full bi-detail-panel"><h2>Atos profissionais por internação</h2>
        <Tabela colunas={[
          ['competencia','mes','Competência'],['codigo','texto','Código'],['procedimento','texto','Procedimento'],['estabelecimento','texto','Estabelecimento'],['quantidade_aih','numero','AIHs'],['quantidade','numero','Quantidade de atos'],['valor_ato','moeda','Valor dos atos']
        ]} linhas={dados.detalheServicos} mensagem="A fonte fato_sih_servico não está disponível ou não há atos profissionais no período."/>
      </section>}
      {tipo==='Reprocessamentos AIH'&&<section className="bi-box bi-full bi-detail-panel"><h2>Reprocessamentos AIH</h2><p>Valores agrupados por mês, erro, procedimento e situação. A tabela não exibe o identificador individual da AIH.</p>
        <Tabela colunas={[
          ['mes_rejeicao','texto','Mês da rejeição'],['mes_aprovacao','texto','Mês da aprovação'],['erro','texto','Erro'],['procedimento','texto','Procedimento realizado'],['situacao','texto','Situação geral'],['quantidade','numero','AIHs'],['valor_rejeitado','moeda','Valor rejeitado'],['valor_aprovado','moeda','Valor aprovado'],['diferenca','moeda','Diferença']
        ]} linhas={dados.detalheAih} mensagem="A fonte fato_aih_reprocessamento não está disponível ou não há registros no período."/>
      </section>}
    </> : <nav className="bi-detail-choice" aria-label="Escolha o tipo de produção">{tipos.map(([nome,descricao])=><button key={nome} className="bi-inicio-tile" onClick={()=>selecionar(nome)}><strong>{nome}</strong><span>{descricao}</span></button>)}</nav>}
    <p className="bi-credit">Fonte dos dados: SIH/SUS e SIA/SUS (DATASUS). A granularidade exibida segue os campos disponíveis na base publicada. Elaboração e metodologia: GIS – Gestão Inteligente em Saúde LTDA.</p>
  </div>;
}
