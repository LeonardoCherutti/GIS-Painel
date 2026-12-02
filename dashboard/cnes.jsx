import React from 'react';
import { Grafico } from './graficos.jsx';
import { PaginasRelatorio } from './pages-menu.jsx';

const vazio=[];
const valores=[
  'Estabelecimentos que atendem ao SUS','Profissionais SUS','Médicos especialistas SUS',
  'Leitos SUS','Equipes de APS ativas (eSF, eAP, eSB, eMulti)','Habilitações vigentes'
];

function CartoesCNES(){
  return <div className="bi-cards bi-cards-six bi-panel-cards">{valores.map(label=><div className="bi-box" key={label}><span>{label}</span><strong className="bi-sem-dado">Sem dado</strong></div>)}</div>;
}

export function TelaCNES({estudo}){
  const semDados='A base Parquet publicada não contém a série CNES necessária para esta visualização.';
  return <div className="bi bi-cnes">
    <div className="bi-heading"><div><div className="eyebrow">Monitoramento · CNES · DATASUS</div><h1>CNES: capacidade instalada e mudanças</h1><p>{estudo.titulo} · {estudo.uf}</p></div>
      {estudo.link&&<div className="bi-links"><PaginasRelatorio estudo={estudo} pagina="cnes"/><a className="btn" href={estudo.link} target="_blank" rel="noopener">Relatório completo no Power BI</a></div>}
    </div>
    <p className="bi-cnes-source">Fonte: CNES (DATASUS, arquivos mensais por UF); estabelecimentos localizados no município.</p>
    <div className="bi-panel-empty bi-cnes-missing" role="status"><strong>Dados CNES não incluídos nesta publicação.</strong> Os arquivos Parquet ativos não contêm cadastro de estabelecimentos, profissionais, leitos, habilitações ou mudanças mensais do CNES. As visualizações abaixo permanecem sem valores até que essa fonte seja publicada.</div>
    <CartoesCNES/>
    <div className="bi-grids bi-cnes-grid">
      <section className="bi-box bi-full bi-cnes-changes"><h2>O que mudou no CNES</h2>
        <p>Mudanças em relação ao mês anterior: equipes, habilitações, serviços, leitos, equipamentos e médicos. Críticas e de atenção também viram alertas.</p>
        <div className="bi-panel-empty">{semDados}</div>
      </section>
      <Grafico inicial="qtd" alternavel={false} tipo="linha" classe="bi-pair bi-middle" titulos={['Profissionais SUS']} subtitulo="Pessoas distintas com vínculo SUS no município." itens={vazio} mensagemVazia={semDados}/>
      <Grafico inicial="qtd" alternavel={false} tipo="cnes-medicos" classe="bi-pair bi-middle" titulos={['Médicos SUS e especialistas']} subtitulo="Médicos com vínculo SUS e médicos especialistas no mês." itens={vazio} mensagemVazia={semDados}/>
      <Grafico inicial="qtd" alternavel={false} tipo="cnes-fluxos" classe="bi-pair bi-middle" titulos={['Entradas e saídas de profissionais SUS']} subtitulo="Pessoas que entraram ou saíram do conjunto de estabelecimentos do município." itens={vazio} mensagemVazia={semDados}/>
      <Grafico inicial="qtd" alternavel={false} tipo="linha" classe="bi-pair bi-middle" titulos={['Carga horária SUS semanal de médicos especialistas']} subtitulo="Horas semanais registradas no CNES." itens={vazio} mensagemVazia={semDados}/>
      <Grafico inicial="qtd" alternavel={false} tipo="linha" classe="bi-pair bi-middle" titulos={['Leitos SUS']} subtitulo="Leitos disponíveis ao SUS por competência." itens={vazio} mensagemVazia={semDados}/>
      <Grafico inicial="qtd" alternavel={false} tipo="cnes-servicos" classe="bi-pair bi-middle" titulos={['Serviços especializados SUS e habilitações']} subtitulo="Serviços especializados com atendimento SUS e habilitações vigentes no mês." itens={vazio} mensagemVazia={semDados}/>
      <Grafico inicial="qtd" alternavel={false} limite={10} classe="bi-pair bi-middle" titulos={['Leitos SUS por especialidade (último mês)']} itens={vazio} mensagemVazia={semDados}/>
      <Grafico inicial="qtd" alternavel={false} limite={10} classe="bi-pair bi-middle" titulos={['Habilitações vigentes (último mês)']} itens={vazio} mensagemVazia={semDados}/>
      <section className="bi-box bi-full bi-cnes-crossings"><h2>Cruzamentos entre capacidade e produção</h2><p>Especialistas SUS sem produção ambulatorial com o seu CBO e produção sem cadastro no CNES. Verificar agenda, registro e CBO.</p>
        <div className="bi-panel-empty">O cruzamento depende dos arquivos CNES e dos vínculos profissionais, ausentes do recorte publicado.</div>
      </section>
    </div>
    <p className="bi-credit">Fonte dos dados: CNES (DATASUS). A série CNES não está incluída nos arquivos Parquet publicados para este município. Elaboração e metodologia: GIS – Gestão Inteligente em Saúde LTDA.</p>
  </div>;
}
