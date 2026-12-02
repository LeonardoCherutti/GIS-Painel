import React from 'react';
import { Grafico } from './graficos.jsx';
import { PaginasRelatorio } from './pages-menu.jsx';

const meses = ['out/2025','nov/2025','dez/2025','jan/2026','fev/2026','mar/2026','abr/2026','mai/2026','jun/2026','jul/2026','ago/2026','set/2026','out/2026'];
const serie = (valores, extras = {}) => meses.map((nome,i)=>({id:nome,nome,qtd:valores[i],...extras(i)}));
const profissionais = serie([336,336,335,336,344,343,354,323,328,339,332,337,314]);
const medicos = meses.map((nome,i)=>({id:nome,nome,qtdEspecialistas:[40,40,40,42,42,40,43,38,40,40,42,45,43][i],qtdMedicos:[73,72,72,75,75,72,78,71,73,74,75,79,63][i]}));
const entradasSaidas = ['nov/2025','dez/2025','jan/2026','fev/2026','mar/2026','abr/2026','mai/2026','jun/2026','jul/2026','ago/2026','set/2026','out/2026'].map((nome,i)=>({id:nome,nome,entradas:[2,3,7,17,6,14,10,15,11,4,10,10][i],saidas:[2,4,6,9,7,3,41,8,0,12,5,34][i]}));
const carga = serie([401,399,399,435,435,427,443,374,382,382,372,392,397]);
const leitos = serie(Array(13).fill(50));
const servicos = meses.map((nome,i)=>({id:nome,nome,qtdServicos:[126,126,126,126,126,126,126,126,127,127,128,130,130][i],qtdHabilitacoes:[4,5,5,5,5,5,5,5,5,5,7,7,7][i]}));
const leitosEspecialidade = [
  {id:'Clínica Geral',nome:'Clínica Geral',qtd:25},
  {id:'Cirurgia Geral',nome:'Cirurgia Geral',qtd:12},
  {id:'Ortopediatraumatologia',nome:'Ortopediatraumatologia',qtd:12},
  {id:'Obstetrícia Cirúrgica',nome:'Obstetrícia Cirúrgica',qtd:1}
];
const habilitacoes = [
  {id:'Programa Mais Acesso a Especialistas',nome:'Programa Mais Acesso a Especialistas',qtd:2},
  ...['Laqueadura','Programa Nacional de Redução de Filas de Cirurgias Eletivas','Serviço de Especialidades em Saúde Bucal','Unidade de Internação em Cuidados Prolongados (UCP)','Vasectomia'].map(nome=>({id:nome,nome,qtd:1}))
];
const mudancas = [
  ['10/2026','Atenção','Profissionais','Redução de médicos SUS','Município (todos os estabelecimentos)','Médicos generalistas',-14],
  ['10/2026','Informativo','Profissionais','Redução de médicos SUS especialistas','Município (todos os estabelecimentos)','Médicos especialistas',-2],
  ['09/2026','Informativo','Estabelecimento','Novo no CNES','CNES 8521905','CNES 8521905',1],
  ['09/2026','Informativo','Serviço especializado','Serviço SUS incluído','CNES 8521905','114 Serviço de Atenção em Saúde Bucal / 007 Atendimento a Pessoa com Deficiência',1],
  ['09/2026','Informativo','Serviço especializado','Serviço SUS incluído','CNES 8521905','159 Atenção Primária / 005 Saúde Bucal',1],
  ['08/2026','Atenção','Leitos SUS','Redução de leitos SUS','Hospital Nossa Senhora da Imaculada Conceição','Ginecologia',-1],
  ['08/2026','Atenção','Leitos SUS','Redução de leitos SUS','Hospital Nossa Senhora da Imaculada Conceição','Obstetrícia Cirúrgica',-1],
  ['08/2026','Atenção','Leitos SUS','Redução de leitos SUS','Hospital Nossa Senhora da Imaculada Conceição','Obstetrícia Clínica',-2],
  ['08/2026','Informativo','Equipamento','Equipamento incluído','Unidade Sanitária do Bairro Trinta Reis','Ultrassom Doppler Colorido',1],
  ['08/2026','Informativo','Habilitação','Nova habilitação','Hospital Nossa Senhora da Imaculada Conceição','Programa Mais Acesso a Especialistas',1],
  ['08/2026','Informativo','Habilitação','Nova habilitação','Hospital Nossa Senhora da Imaculada Conceição','Programa Nacional de Redução de Filas de Cirurgias Eletivas',1],
  ['08/2026','Informativo','Leitos SUS','Aumento de leitos SUS','Hospital Nossa Senhora da Imaculada Conceição','Cirurgia Geral',2],
  ['08/2026','Informativo','Leitos SUS','Aumento de leitos SUS','Hospital Nossa Senhora da Imaculada Conceição','Ortopediatraumatologia',2],
  ['08/2026','Informativo','Profissionais','Redução de médicos SUS','Município (todos os estabelecimentos)','Médicos generalistas',-1],
  ['08/2026','Informativo','Serviço especializado','Serviço SUS incluído','Hospital Nossa Senhora da Imaculada Conceição','170002',1],
  ['07/2026','Informativo','Estabelecimento','Novo no CNES','CNES 8479666','CNES 8479666',1]
];
const cruzamentos = [
  ['Especialidade sem produção ambulatorial: Unidade Sanitária do Bairro Trinta Reis','Médico(s) com vínculo SUS e ao menos 20 h ambulatoriais em Diabetólogo, sem procedimento aprovado com o CBO no estabelecimento entre jun/2026 e set/2026. O estabelecimento também não teve produção ambulatorial no período. Verificar agenda, registro em outro CNES ou CBO divergente.'],
  ['Especialidade sem produção ambulatorial: Unidade Sanitária Madre Paulina','Médico(s) com vínculo SUS e ao menos 20 h ambulatoriais em Hebeatra, Médico psicanalista, sem procedimento aprovado com o CBO no estabelecimento entre jun/2026 e set/2026. Verificar agenda, registro em outro CNES ou CBO divergente.']
];

function CartoesCNES(){
  const cards=[['18','Estabelecimentos que atendem ao SUS'],['314','Profissionais SUS'],['43','Médicos especialistas SUS'],['50','Leitos SUS'],['20','Equipes de APS ativas (eSF, eAP, eSB, eMulti)'],['7','Habilitações vigentes']];
  return <div className="bi-cards bi-cards-six bi-panel-cards">{cards.map(([valor,label])=><div className="bi-box" key={label}><span>{label}</span><strong>{valor}</strong></div>)}</div>;
}

export function TelaCNES({estudo}){
  return <div className="bi bi-cnes">
    <div className="bi-heading"><div><div className="eyebrow">Monitoramento · CNES · DATASUS</div><h1>CNES: capacidade instalada e mudanças</h1><p>{estudo.titulo} · {estudo.uf}　|　out/2025 – out/2026</p></div>
      {estudo.link&&<div className="bi-links"><PaginasRelatorio estudo={estudo} pagina="cnes"/><a className="btn" href={estudo.link} target="_blank" rel="noopener">Relatório completo no Power BI</a></div>}
    </div>
    <p className="bi-cnes-source">Fonte: CNES (DATASUS, arquivos mensais por UF); estabelecimentos localizados no município.</p>
    <CartoesCNES/>
    <div className="bi-grids bi-cnes-grid">
      <section className="bi-box bi-full bi-cnes-changes"><h2>O que mudou no CNES</h2>
        <p>Mudanças em relação ao mês anterior: equipes, habilitações, serviços, leitos, equipamentos e médicos. Críticas e de atenção também geram alertas.</p>
        <div className="bi-table-scroll"><table><thead><tr>{['Mês','Severidade','Componente','Mudança','Estabelecimento','Detalhe','Variação'].map(c=><th key={c}>{c}</th>)}</tr></thead><tbody>
          {mudancas.map((x,i)=><tr key={i}><td>{x[0]}</td><td className={x[1]==='Atenção'?'bi-cnes-attention':'bi-cnes-info'}>{x[1]}</td>{x.slice(2,6).map((v,j)=><td key={j}>{v}</td>)}<td className={x[6]<0?'bi-variacao-queda':'bi-variacao-alta'}>{x[6]>0?'+':''}{x[6]}</td></tr>)}
        </tbody></table></div>
      </section>
      <Grafico inicial="qtd" alternavel={false} tipo="linha" classe="bi-pair bi-middle" titulos={['Profissionais SUS']} subtitulo="Pessoas distintas com vínculo SUS no município." itens={profissionais}/>
      <Grafico inicial="qtd" alternavel={false} tipo="cnes-medicos" classe="bi-pair bi-middle" titulos={['Médicos SUS e especialistas']} subtitulo="Médicos com vínculo SUS e médicos especialistas no mês." itens={medicos}/>
      <Grafico inicial="qtd" alternavel={false} tipo="cnes-fluxos" classe="bi-pair bi-middle" titulos={['Entradas e saídas de profissionais SUS']} subtitulo="Pessoas que entraram ou saíram do conjunto de estabelecimentos do município." itens={entradasSaidas}/>
      <Grafico inicial="qtd" alternavel={false} tipo="linha" classe="bi-pair bi-middle" titulos={['Carga horária SUS semanal de médicos especialistas']} subtitulo="Horas semanais registradas no CNES." itens={carga}/>
      <Grafico inicial="qtd" alternavel={false} tipo="linha" classe="bi-pair bi-middle" titulos={['Leitos SUS']} subtitulo="Leitos disponíveis ao SUS por competência." itens={leitos}/>
      <Grafico inicial="qtd" alternavel={false} tipo="cnes-servicos" classe="bi-pair bi-middle" titulos={['Serviços especializados SUS e habilitações']} subtitulo="Serviços especializados com atendimento SUS e habilitações vigentes no mês." itens={servicos}/>
      <Grafico inicial="qtd" alternavel={false} limite={10} classe="bi-pair bi-middle" titulos={['Leitos SUS por especialidade (último mês)']} itens={leitosEspecialidade}/>
      <Grafico inicial="qtd" alternavel={false} limite={10} classe="bi-pair bi-middle" titulos={['Habilitações vigentes (último mês)']} itens={habilitacoes}/>
      <section className="bi-box bi-full bi-cnes-crossings"><h2>Cruzamentos entre capacidade e produção</h2><p>Especialistas SUS sem produção ambulatorial com o seu CBO e produção sem cadastro no CNES. Verificar agenda, registro e CBO.</p>
        <div className="bi-table-scroll"><table><thead><tr><th>Alerta</th><th>Cruzamento capacidade × produção</th></tr></thead><tbody>{cruzamentos.map(([titulo,detalhe])=><tr key={titulo}><td>{titulo}</td><td>{detalhe}</td></tr>)}</tbody></table></div>
      </section>
    </div>
    <p className="bi-credit">Fonte dos dados: CNES (DATASUS). Elaboração e metodologia: GIS – Gestão Inteligente em Saúde LTDA.</p>
  </div>;
}
