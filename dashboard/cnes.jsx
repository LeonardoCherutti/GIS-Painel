import React from 'react';
import { Grafico } from './graficos.jsx';
import { Cartoes } from './ui.jsx';
import { TabelaAvancada } from './tabela-avancada.jsx';

const vazio = 'Sem registros para esta visualização na base CNES publicada.';
const cor = severidade => severidade === 'Crítico' ? 'bi-sev-critico' : severidade === 'Atenção' ? 'bi-sev-atencao' : 'bi-sev-informativo';

export function TelaCNES({ dados: e }) {
  const c = e.cartoes[0] || {};
  const como = (itens, mapa) => itens.map(x => ({ ...x, ...mapa(x) }));
  return <>
    <Cartoes classe="bi-cards-six" itens={[['Estabelecimentos que atendem ao SUS', c.CNES_ESTAB_SUS], ['Profissionais SUS', c.CNES_PROF_SUS],
      ['Médicos especialistas SUS', c.CNES_MEDICOS_ESPECIALISTAS], ['Leitos SUS', c.CNES_LEITOS_SUS],
      ['Equipes de APS ativas (eSF, eAP, eSB, eMulti)', c.CNES_EQUIPES_APS], ['Habilitações vigentes', c.CNES_HABILITACOES]]}/>
    <div className="bi-grids bi-cnes-grid">
      <section className="bi-box bi-full bi-cnes-changes"><h2>O que mudou no CNES</h2>
        <p>Mudanças em relação ao mês anterior: equipes, habilitações, serviços, leitos, equipamentos e médicos. Críticas e de atenção também viram alertas.</p>
        <TabelaAvancada nome="O que mudou no CNES" vazio={vazio} linhas={e.mudancas} classeCelula={(campo, l) => campo === 'severidade' ? cor(l.severidade) : ''}
          colunas={[['mes', 'Mês', null, 'competencia'], ['severidade', 'Severidade', null, 'texto'], ['categoria', 'Componente', null, 'texto'], ['tipo', 'Mudança', null, 'texto'], ['estabelecimento', 'Estabelecimento', null, 'texto'], ['item', 'Detalhe', null, 'texto'],
            ['variacao', 'Variação', v => (v > 0 ? '+' : '') + Number(v).toLocaleString('pt-BR'), 'numero']]}/>
      </section>
      <Grafico inicial="qtd" alternavel={false} tipo="linha" classe="bi-pair bi-middle" titulos={['Profissionais SUS']} subtitulo="Pessoas distintas com vínculo SUS no município."
        itens={como(e.profissionais, x => ({ qtd: x.profissionais }))} mensagemVazia={vazio}/>
      <Grafico inicial="qtd" alternavel={false} tipo="cnes-medicos" classe="bi-pair bi-middle" titulos={['Médicos SUS e especialistas']}
        itens={como(e.medicos, x => ({ qtdMedicos: x.medicos, qtdEspecialistas: x.especialistas }))} mensagemVazia={vazio}/>
      <Grafico inicial="qtd" alternavel={false} tipo="cnes-fluxos" classe="bi-pair bi-middle" titulos={['Entradas e saídas de profissionais SUS']}
        subtitulo="Pessoas que entraram ou saíram do conjunto de estabelecimentos do município." itens={e.movimentos} mensagemVazia={vazio}/>
      <Grafico inicial="qtd" alternavel={false} tipo="linha" classe="bi-pair bi-middle" titulos={['Carga horária SUS semanal de médicos especialistas']}
        itens={como(e.cargaHoraria, x => ({ qtd: x.carga_horaria }))} mensagemVazia={vazio}/>
      <Grafico inicial="qtd" alternavel={false} tipo="linha" classe="bi-pair bi-middle" titulos={['Leitos SUS']}
        itens={como(e.leitos, x => ({ qtd: x.leitos }))} mensagemVazia={vazio}/>
      <Grafico inicial="qtd" alternavel={false} tipo="cnes-servicos" classe="bi-pair bi-middle" titulos={['Serviços especializados SUS e habilitações']}
        itens={como(e.servicos, x => ({ qtdServicos: x.servicos, qtdHabilitacoes: x.habilitacoes }))} mensagemVazia={vazio}/>
      <Grafico inicial="qtd" alternavel={false} classe="bi-pair bi-middle" titulos={['Leitos SUS por especialidade (último mês)']}
        itens={e.leitosEspecialidade.map(x => ({ ...x, id: x.nome, qtd: x.valor }))} mensagemVazia={vazio}/>
      <Grafico inicial="qtd" alternavel={false} classe="bi-pair bi-middle" titulos={['Habilitações vigentes (último mês)']}
        itens={e.habilitacoesVigentes.map(x => ({ ...x, id: x.nome, qtd: x.valor }))} mensagemVazia={vazio}/>
      <section className="bi-box bi-full bi-cnes-crossings"><h2>Cruzamentos entre capacidade e produção</h2>
        <p>Especialistas SUS sem produção ambulatorial com o seu CBO e produção sem cadastro no CNES. Verificar agenda, registro e CBO.</p>
        <TabelaAvancada nome="Cruzamentos entre capacidade e produção" vazio="Nenhum alerta de cruzamento registrado." linhas={e.cruzamentos} colunas={[['titulo', 'Alerta', null, 'texto'], ['cruzamento', 'Cruzamento capacidade × produção', null, 'texto']]}/>
      </section>
    </div>
  </>;
}
