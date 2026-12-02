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
          ['competencia','Competência','mes'],['codigo','Código'],['procedimento','Procedimento'],['especialidade','Especialidade'],['estabelecimento','Estabelecimento'],['quantidade_aih','AIHs','numero'],['valor_total','Valor total','moeda'],['diarias','Diárias','numero'],['obitos','Óbitos','numero']
        ].map(([campo,label,tipo])=>[campo,tipo==='mes'?'mes':tipo==='moeda'?'moeda':tipo==='numero'?'numero':'texto',label])} linhas={dados.detalheSih} mensagem="Não há internações para exibir na janela disponível."/>
        </section>}
      {tipo==='SIA'&&<section className="bi-box bi-full bi-detail-panel"><p>Produção ambulatorial aprovada e apresentada na janela disponível. A base nativa não inclui quantidade apresentada nem linhas individualizadas por atendimento.</p>
        <Tabela colunas={[
          ['competencia','Competência','mes'],['procedimento','Procedimento'],['grupo','Grupo'],['subgrupo','Subgrupo'],['estabelecimento','Estabelecimento'],['quantidade_aprovada','Qtd. aprovada','numero'],['valor_apresentado','Valor apresentado','moeda'],['valor_aprovado','Valor aprovado','moeda']
        ].map(([campo,label,tipo])=>[campo,tipo==='mes'?'mes':tipo==='moeda'?'moeda':tipo==='numero'?'numero':'texto',label])} linhas={dados.detalheSia} mensagem="Não há produção ambulatorial para exibir na janela disponível."/>
      </section>}
      {tipo==='Serviços profissionais'&&<section className="bi-box bi-full bi-detail-panel"><h2>Atos profissionais por internação</h2><div className="bi-panel-empty">A base publicada não inclui os atos profissionais individualizados por AIH. Nenhum registro foi estimado ou reconstruído.</div></section>}
      {tipo==='Reprocessamentos AIH'&&<section className="bi-box bi-full bi-detail-panel"><h2>Reprocessamentos AIH</h2><p>Os dados disponíveis agregam rejeições por competência, estabelecimento e financiamento; não incluem número individual da AIH, descrição do erro nem resultado do reprocessamento.</p>
        <Tabela colunas={[
          ['competencia','Competência','mes'],['cnes','CNES'],['financiamento_codigo','Financiamento'],['quantidade_rejeitada','AIHs rejeitadas','numero'],['valor_rejeitado','Valor rejeitado','moeda']
        ].map(([campo,label,tipo])=>[campo,tipo==='mes'?'mes':tipo==='moeda'?'moeda':tipo==='numero'?'numero':'texto',label])} linhas={dados.detalheRejeitadas} mensagem="Sem registros de rejeição na janela consultada. A base atual não permite distinguir ausência real de rejeições de ausência de carga dessa fonte."/>
      </section>}
    </> : <nav className="bi-detail-choice" aria-label="Escolha o tipo de produção">{tipos.map(([nome,descricao])=><button key={nome} className="bi-inicio-tile" onClick={()=>selecionar(nome)}><strong>{nome}</strong><span>{descricao}</span></button>)}</nav>}
    <p className="bi-credit">Fonte dos dados: SIH/SUS e SIA/SUS (DATASUS). A granularidade exibida segue os campos disponíveis na base publicada. Elaboração e metodologia: GIS – Gestão Inteligente em Saúde LTDA.</p>
  </div>;
}
