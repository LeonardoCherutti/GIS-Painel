import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Grafico, fmt } from './graficos.jsx';
import { Cartoes } from './ui.jsx';
import { Modal } from './estudo-ui.jsx';
import { carregarMetas, sincronizarMetas, mudarEstado, excluirItem } from './metas/api.js';
import { FormularioMetas } from './metas/formulario.jsx';
import { SETORES, ESTADOS_PROBLEMA, ESTADOS_META, ENCERRADOS_PROBLEMA, rotuloSetor, rotuloPrioridade, ordemPrioridade, dataBr, competenciaBr, hojeIso } from './metas/rotulos.js';

// Metas e problemas do município: cadastrados aqui mesmo e gravados em monitoramento/<ibge6>/metas.json (R2). O que vem dos Parquets é só o
// catálogo e a série dos indicadores, usados para vincular uma meta a um indicador e inferir se ela foi atingida.
const TIPO_FORMATO = { reais: 'moeda', moeda: 'moeda', percentual: 'taxa', taxa: 'taxa', dias: 'dias' };
const formatar = (valor, unidade) => valor == null ? '—' : fmt(Number(valor), TIPO_FORMATO[unidade]);
const classeEstado = status => 'mp-estado mp-estado-' + String(status).replaceAll('_', '-');
const atrasado = (item, encerrado) => !!item.prazo && !encerrado && item.prazo < hojeIso();

export function TelaMetas({ dados, ibge }) {
  const indicadores = dados.indicadoresDisponiveis || [];
  const porCodigo = useMemo(() => new Map(indicadores.map(i => [i.codigo, i])), [indicadores]);
  const [doc, definirDoc] = useState(null), [falha, definirFalha] = useState(''), [vez, repetir] = useState(0);
  const [janela, abrirJanela] = useState(null); // { tipo, registro? } formulário · { excluir: { tipo, registro } } confirmação
  const [aviso, definirAviso] = useState(''), [ocupado, ocupar] = useState(''), [setor, escolherSetor] = useState('');
  const sincronizado = useRef(null);

  useEffect(() => {
    let ativo = true; definirFalha('');
    carregarMetas(ibge).then(d => { if (ativo) definirDoc(d); }, e => { if (ativo) definirFalha(e.message || String(e)); });
    return () => { ativo = false; };
  }, [ibge, vez]);

  // Inferência: com o cadastro carregado, manda ao Worker o valor mais recente do indicador de cada meta vinculada. Ele recalcula o estado
  // (atingida, em andamento, não atingida no prazo) e atualiza o mesmo metas.json, só se algo mudou. Uma vez por carga da tela.
  useEffect(() => {
    if (!doc || !dados.ultimos || sincronizado.current === doc) return;
    sincronizado.current = doc;
    if (!doc.metas.length) return;
    const ultimos = new Map(dados.ultimos.map(u => [u.codigo, u]));
    const valores = doc.metas.filter(m => m.indicador).map(m => { const u = ultimos.get(m.indicador); return { id: m.id, valor_atual: u ? Number(u.valor) : null, competencia: u ? String(u.competencia) : null }; });
    sincronizarMetas(ibge, valores).then(novo => { sincronizado.current = novo; definirDoc(novo); }, () => { /* sem gravação agora: o cadastro continua como está */ });
  }, [doc, dados.ultimos, ibge]);

  const atualizar = (novo, mensagem) => { sincronizado.current = null; definirDoc(novo); abrirJanela(null); definirAviso(mensagem || ''); };
  async function acao(chave, executar) {
    ocupar(chave); definirAviso('');
    try { const novo = await executar(); sincronizado.current = novo; definirDoc(novo); }
    catch (e) { definirAviso(e.message || String(e)); }
    finally { ocupar(''); }
  }

  const problemas = useMemo(() => (doc?.problemas || []).filter(p => !setor || p.setor === setor)
    .sort((a, b) => ENCERRADOS_PROBLEMA.includes(a.status) - ENCERRADOS_PROBLEMA.includes(b.status) || ordemPrioridade(a.prioridade) - ordemPrioridade(b.prioridade) || a.id.localeCompare(b.id, 'pt', { numeric: true })), [doc, setor]);
  const metas = useMemo(() => (doc?.metas || []).filter(m => !setor || m.setor === setor)
    .sort((a, b) => (a.status === 'atingida') - (b.status === 'atingida') || ordemPrioridade(a.prioridade) - ordemPrioridade(b.prioridade) || a.id.localeCompare(b.id, 'pt', { numeric: true })), [doc, setor]);
  const todosProblemas = doc?.problemas || [], todasMetas = doc?.metas || [];
  const titulosProblema = useMemo(() => new Map(todosProblemas.map(p => [p.id, p])), [todosProblemas]);

  // Gráfico de um indicador com a meta vinculada a ele (a primeira, se houver mais de uma).
  const [codigo, setCodigo] = useState(() => indicadores.find(x => x.nome === 'População estimada')?.codigo || indicadores[0]?.codigo || '');
  const metaDoIndicador = todasMetas.find(m => m.indicador === codigo);
  const linhas = useMemo(() => (dados.serieIndicador || []).filter(x => x.codigo === codigo).map(x => ({ ...x, id: x.competencia, nome: x.mes, meta: metaDoIndicador ? metaDoIndicador.valor_alvo : null })), [dados.serieIndicador, codigo, metaDoIndicador]);
  const unidade = linhas[0]?.unidade;

  const abertos = todosProblemas.filter(p => !ENCERRADOS_PROBLEMA.includes(p.status)).length;
  const n = v => v == null ? null : Number(v).toLocaleString('pt-BR');
  const c = dados.cartoes?.[0] || {};
  const rotuloIndicador = m => { const i = porCodigo.get(m.indicador); return i ? i.nome : m.indicador; };
  const alvoTexto = m => `${m.sentido === 'menor' ? '≤' : '≥'} ${formatar(m.valor_alvo, porCodigo.get(m.indicador)?.unidade)}`;

  const Estado = ({ tipo, item }) => {
    const lista = tipo === 'problema' ? ESTADOS_PROBLEMA : ESTADOS_META, encerrado = tipo === 'problema' ? ENCERRADOS_PROBLEMA.includes(item.status) : item.status === 'atingida';
    if (item.indicador) return <span className={classeEstado(item.status)} title="Calculado pelo painel a partir do indicador">{lista.find(x => x[0] === item.status)?.[1]}{atrasado(item, encerrado) && ' · vencida'}</span>;
    return <select className={'dm-status ' + classeEstado(item.status)} aria-label={`Estado de ${item.id}`} value={item.status} disabled={ocupado === tipo + item.id}
      onChange={e => acao(tipo + item.id, () => mudarEstado(ibge, tipo, item.id, e.target.value))}>{lista.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>;
  };
  const Acoes = ({ tipo, item }) => <div className="mp-acoes">
    <button type="button" className="btn" onClick={() => abrirJanela({ tipo, registro: item })}>Editar</button>
    <button type="button" className="btn dm-perigo" onClick={() => abrirJanela({ excluir: { tipo, registro: item } })}>Excluir</button></div>;

  return <div className="bi-goals">
    <Cartoes classe="bi-goal-cards" itens={[['Problemas em aberto', doc ? n(abertos) : '…'], ['Metas', doc ? n(todasMetas.length) : '…'], ['Metas atingidas', doc ? n(todasMetas.filter(m => m.status === 'atingida').length) : '…'], ['Alertas críticos', n(c.criticos)]]}/>
    {falha && <div role="alert" className="bi-panel-empty">Não foi possível carregar o cadastro: {falha} <button type="button" className="btn" onClick={() => repetir(v => v + 1)}>Tentar novamente</button></div>}
    {aviso && <p className="dm-aviso mp-aviso" role="alert">{aviso}</p>}
    {doc && <label className="bi-goal-filter mp-filtro">Setor<select value={setor} onChange={e => escolherSetor(e.target.value)}>
      <option value="">Todos os setores</option>{SETORES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>}

    <section className="bi-box bi-full bi-goal-table"><div className="mp-cabecalho"><h2>Problemas a resolver</h2>
      <button type="button" className="btn pri" disabled={!doc} onClick={() => abrirJanela({ tipo: 'problema' })}>Novo problema</button></div>
      <p>Problemas identificados no diagnóstico e com o gestor. Cada um tem setor, prioridade, prazo (opcional) e estado.</p>
      {!doc ? (falha ? null : <p role="status">Carregando o cadastro…</p>) : !problemas.length
        ? <div className="bi-panel-empty">{todosProblemas.length ? 'Nenhum problema neste setor.' : 'Nenhum problema cadastrado para este município. Use “Novo problema” para registrar o primeiro.'}</div>
        : <div className="bi-table-scroll"><table><thead><tr><th>Código</th><th>Descrição</th><th>Setor</th><th>Prioridade</th><th>Prazo</th><th>Estado</th><th><span className="mp-oculto">Ações</span></th></tr></thead>
          <tbody>{problemas.map(p => <tr key={p.id}><td>{p.id}</td><td className="mp-descricao">{p.descricao}</td><td>{rotuloSetor(p.setor)}</td>
            <td><span className={'mp-prio mp-prio-' + p.prioridade}>{rotuloPrioridade(p.prioridade)}</span></td>
            <td className={atrasado(p, ENCERRADOS_PROBLEMA.includes(p.status)) ? 'mp-atrasado' : ''}>{dataBr(p.prazo) || 'Sem prazo'}</td>
            <td><Estado tipo="problema" item={p}/></td><td><Acoes tipo="problema" item={p}/></td></tr>)}</tbody></table></div>}
    </section>

    <section className="bi-box bi-full bi-goal-table"><div className="mp-cabecalho"><h2>Metas a atingir</h2>
      <button type="button" className="btn pri" disabled={!doc} onClick={() => abrirJanela({ tipo: 'meta' })}>Nova meta</button></div>
      <p>Metas do município. As vinculadas a um indicador do monitoramento têm o estado e o valor atual atualizados pelo painel; as demais são acompanhadas por você.</p>
      {!doc ? null : !metas.length
        ? <div className="bi-panel-empty">{todasMetas.length ? 'Nenhuma meta neste setor.' : 'Nenhuma meta cadastrada para este município. Use “Nova meta” para registrar a primeira.'}</div>
        : <div className="bi-table-scroll"><table><thead><tr><th>Código</th><th>Descrição</th><th>Setor</th><th>Prioridade</th><th>Prazo</th><th>Problema relacionado</th><th>Indicador</th><th>Estado</th><th><span className="mp-oculto">Ações</span></th></tr></thead>
          <tbody>{metas.map(m => <tr key={m.id}><td>{m.id}</td><td className="mp-descricao">{m.descricao}</td><td>{rotuloSetor(m.setor)}</td>
            <td><span className={'mp-prio mp-prio-' + m.prioridade}>{rotuloPrioridade(m.prioridade)}</span></td>
            <td className={atrasado(m, m.status === 'atingida') ? 'mp-atrasado' : ''}>{dataBr(m.prazo) || 'Sem prazo'}</td>
            <td>{m.problema ? (titulosProblema.get(m.problema) ? m.problema + ' · ' + titulosProblema.get(m.problema).descricao.slice(0, 50) + (titulosProblema.get(m.problema).descricao.length > 50 ? '…' : '') : m.problema) : ''}</td>
            <td>{m.indicador ? <>{rotuloIndicador(m)}<small className="mp-sub">Meta {alvoTexto(m)} · atual {formatar(m.valor_atual, porCodigo.get(m.indicador)?.unidade)}{m.competencia ? ' (' + competenciaBr(m.competencia) + ')' : ''}</small></> : ''}</td>
            <td><Estado tipo="meta" item={m}/></td><td><Acoes tipo="meta" item={m}/></td></tr>)}</tbody></table></div>}
    </section>

    <label className="bi-goal-filter">Indicador<select value={codigo} onChange={ev => setCodigo(ev.target.value)}>
      {indicadores.map(x => <option value={x.codigo} key={x.codigo}>{x.nome}</option>)}
    </select></label>
    <Grafico tipo="meta-linhas" inicial="qtd" alternavel={false} unidadeFixa={['moeda', 'taxa', 'dias'].includes(unidade) ? unidade : undefined} classe="bi-full bi-goal-chart" titulos={['Evolução do indicador e meta']}
      subtitulo="Escolha um indicador acima para ver a série mensal e a meta cadastrada para ele (quando houver)." itens={linhas}
      mensagemVazia="Não há série mensal para o indicador selecionado."/>

    {janela?.tipo && <Modal titulo={`${janela.registro ? 'Editar' : 'Novo'} ${janela.tipo === 'meta' ? 'meta' : 'problema'}${janela.registro ? ' ' + janela.registro.id : ''}`} aoFechar={() => abrirJanela(null)} classe="dm-modal-form">
      <div className="dm"><FormularioMetas ibge={ibge} tipo={janela.tipo} registro={janela.registro} problemas={todosProblemas} indicadores={indicadores}
        aoCancelar={() => abrirJanela(null)} aoSalvar={(novo, editou) => atualizar(novo)}/></div></Modal>}
    {janela?.excluir && <Modal titulo={`Excluir ${janela.excluir.tipo === 'meta' ? 'meta' : 'problema'}`} aoFechar={() => abrirJanela(null)} classe="dm-confirmar">
      <p>Excluir {janela.excluir.registro.id} (“{janela.excluir.registro.descricao.slice(0, 120)}”)? Não é possível desfazer.{janela.excluir.tipo === 'problema' && ' As metas ligadas a ele continuam, sem problema relacionado.'}</p>
      <div className="dm-acoes"><button type="button" className="btn" onClick={() => abrirJanela(null)}>Cancelar</button>
        <button type="button" className="btn dm-perigo" onClick={async () => { const { tipo, registro } = janela.excluir; abrirJanela(null); await acao('x' + registro.id, () => excluirItem(ibge, tipo, registro.id)); }}>Excluir</button></div>
    </Modal>}
  </div>;
}
