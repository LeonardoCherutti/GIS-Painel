import React from 'react';
import { Grafico } from './graficos.jsx';
import { PaginasRelatorio } from './pages-menu.jsx';

const cards=[['CNES_ESTAB_SUS','Estabelecimentos que atendem ao SUS'],['CNES_PROF_SUS','Profissionais SUS'],['CNES_MEDICOS_ESPECIALISTAS','Médicos especialistas SUS'],['CNES_LEITOS_SUS','Leitos SUS'],['CNES_EQUIPES_APS','Equipes de APS ativas (eSF, eAP, eSB, eMulti)'],['CNES_HABILITACOES','Habilitações vigentes']];
const mes=valor=>valor?`${valor.slice(4,6)}/${valor.slice(0,4)}`:'—';

export function TelaCNES({estudo,dados}){
  const valores=new Map((dados.cartoes||[]).map(x=>[x.codigo,x.valor]));
  const series=dados.indicadores||[], movimentos=dados.movimentos||[];
  const ultima=series.at(-1);
  const sem='Sem registros para esta visualização na base CNES publicada.';
  return <div className="bi bi-cnes">
    <div className="bi-heading"><div><div className="eyebrow">Monitoramento · CNES · DATASUS</div><h1>CNES: capacidade instalada e mudanças</h1><p>{estudo.titulo} · {estudo.uf}</p></div>
      <div className="bi-links"><PaginasRelatorio estudo pagina="cnes"/>{estudo.link&&<a className="btn" href={estudo.link} target="_blank" rel="noopener">Relatório completo no Power BI</a>}</div>
    </div>
    <p className="bi-cnes-source">Fonte: CNES (DATASUS); estabelecimentos localizados no município.</p>
    <div className="bi-cards bi-cards-six bi-panel-cards">{cards.map(([codigo,label])=><div className="bi-box" key={codigo}><span>{label}</span><strong className={valores.has(codigo)?'':'bi-sem-dado'}>{valores.get(codigo)??'Sem dado'}</strong></div>)}</div>
    <div className="bi-grids bi-cnes-grid">
      <section className="bi-box bi-full bi-cnes-changes"><h2>O que mudou no CNES</h2><p>Mudanças em relação ao mês anterior conforme o arquivo de mudanças CNES.</p>
        {dados.mudancas?.length?<div className="bi-table-scroll"><table><thead><tr><th>Mês</th><th>Severidade</th><th>Componente</th><th>Mudança</th><th>Estabelecimento</th><th>Detalhe</th><th>Variação</th></tr></thead><tbody>
          {dados.mudancas.map((x,i)=><tr key={i}><td>{x.mes||mes(x.competencia)}</td><td className={x.severidade==='Atenção'?'bi-cnes-attention':'bi-cnes-info'}>{x.severidade}</td><td>{x.categoria}</td><td>{x.tipo}</td><td>{x.estabelecimento}</td><td>{x.item}</td><td>{x.variacao>0?'+':''}{x.variacao}</td></tr>)}
        </tbody></table></div>:<div className="bi-panel-empty">{sem}</div>}
      </section>
      <Grafico inicial="qtd" alternavel={false} tipo="linha" classe="bi-pair bi-middle" titulos={['Profissionais SUS']} subtitulo="Pessoas distintas com vínculo SUS no município." itens={series.map(x=>({...x,valor:x.profissionais}))} mensagemVazia={sem}/>
      <Grafico inicial="qtd" alternavel={false} tipo="cnes-medicos" classe="bi-pair bi-middle" titulos={['Médicos SUS e especialistas']} itens={series.map(x=>({...x,qtdMedicos:x.medicos,qtdEspecialistas:x.especialistas}))} mensagemVazia={sem}/>
      <Grafico inicial="qtd" alternavel={false} tipo="cnes-fluxos" classe="bi-pair bi-middle" titulos={['Entradas e saídas de profissionais SUS']} itens={movimentos} mensagemVazia={sem}/>
      <Grafico inicial="qtd" alternavel={false} tipo="linha" classe="bi-pair bi-middle" titulos={['Carga horária SUS semanal de médicos especialistas']} itens={series.map(x=>({...x,valor:x.carga_horaria}))} mensagemVazia={sem}/>
      <Grafico inicial="qtd" alternavel={false} tipo="linha" classe="bi-pair bi-middle" titulos={['Leitos SUS']} itens={series.map(x=>({...x,valor:x.leitos}))} mensagemVazia={sem}/>
      <Grafico inicial="qtd" alternavel={false} tipo="cnes-servicos" classe="bi-pair bi-middle" titulos={['Serviços especializados SUS e habilitações']} itens={series.map(x=>({...x,qtdServicos:x.servicos,qtdHabilitacoes:x.habilitacoes}))} mensagemVazia={sem}/>
      <Grafico inicial="valor" alternavel={false} limite={10} classe="bi-pair bi-middle" titulos={['Leitos SUS por especialidade (último mês)']} itens={(dados.leitosEspecialidade||[]).map(x=>({...x,id:x.nome}))} mensagemVazia={sem}/>
      <Grafico inicial="valor" alternavel={false} limite={10} classe="bi-pair bi-middle" titulos={['Habilitações vigentes (último mês)']} itens={(dados.habilitacoesVigentes||[]).map(x=>({...x,id:x.nome}))} mensagemVazia={sem}/>
      <section className="bi-box bi-full bi-cnes-crossings"><h2>Cruzamentos entre capacidade e produção</h2><p>Alertas de cruzamento produzidos pelo monitoramento.</p>
        {dados.cruzamentos?.length?<div className="bi-table-scroll"><table><thead><tr><th>Alerta</th><th>Cruzamento capacidade × produção</th></tr></thead><tbody>{dados.cruzamentos.map((x,i)=><tr key={i}><td>{x.titulo}</td><td>{x.mensagem}</td></tr>)}</tbody></table></div>:<div className="bi-panel-empty">Nenhum alerta de cruzamento registrado na competência consultada.</div>}
      </section>
    </div>
    <p className="bi-credit">Fonte dos dados: CNES e fatos de indicadores do monitoramento. Elaboração e metodologia: GIS – Gestão Inteligente em Saúde LTDA.</p>
  </div>;
}
