// Tela Demandas (ferramenta): tarefas de prospecção de estudos e de correção do painel, com status e responsáveis.
// Rotas: #/demandas (lista) · #/demandas/ver/<id> (lista com o detalhe aberto) · #/demandas/nova · #/demandas/editar/<id>. Dados: /api/demandas (R2, tools/demandas.json), /api/usuarios (D1) e tools/municipios.parquet (R2).
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CabecalhoPagina } from '../painel-ui.jsx';
import { Cartoes, Seletor } from '../ui.jsx';
import { Modal } from '../estudo-ui.jsx';
import { carregarTudo, mudarStatus, excluirDemanda } from './api.js';
import { carregarMunicipios, rotuloMunicipio } from './municipios.js';
import { resumirTelas, rotuloDoGrafico } from './catalogo.js';
import { Formulario } from './formulario.jsx';
import { Visualizador } from './visualizador.jsx';
import { partirTexto, urlImagem } from './imagens.js';
import { TIPOS, PRIORIDADES, STATUS, estaAberta, atrasada, rotuloTipo, rotuloPrioridade, rotuloStatus, rotuloModelo, dataBr, dataHoraBr, tituloDaDemanda } from './rotulos.js';

const URL_MUNICIPIOS = '/dados/tools/municipios.parquet';
const lerRota = () => {
  const [, , acao, id] = location.hash.split('?')[0].split('/');
  if (acao === 'ver' && /^\d+$/.test(id || '')) return { tela: 'lista', ver: Number(id) }; // vindo do sino de notificações: abre o detalhe
  return acao === 'nova' ? { tela: 'nova' } : acao === 'editar' && /^\d+$/.test(id || '') ? { tela: 'editar', id: Number(id) } : { tela: 'lista' };
};
const irPara = hash => { location.hash = hash; };

const ordemStatus = Object.fromEntries(STATUS.map(([id], i) => [id, i])), ordemPrioridade = { alta: 0, media: 1, baixa: 2 };
// Em aberto primeiro; dentro do grupo: prioridade, prazo mais próximo (sem prazo por último) e mais recente.
const comparar = (a, b) => (estaAberta(b) - estaAberta(a)) || (ordemPrioridade[a.prioridade] - ordemPrioridade[b.prioridade]) || ((a.prazo || '9999') < (b.prazo || '9999') ? -1 : (a.prazo || '9999') > (b.prazo || '9999') ? 1 : 0) || (b.id - a.id);

const semAcento = t => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function SeletorStatus({ demanda, aoMudar, ocupado }) {
  return <select className={'dm-status dm-st-' + demanda.status} aria-label={`Status da demanda ${demanda.id}`} value={demanda.status} disabled={ocupado}
    onChange={e => aoMudar(demanda, e.target.value)} onClick={e => e.stopPropagation()}>
    {STATUS.map(([id, texto]) => <option key={id} value={id}>{texto}</option>)}
  </select>;
}

function Detalhe({ demanda: d, nomeDe, rotuloDoMunicipio, aoFechar, aoStatus, ocupado, podeExcluir, aoExcluir }) {
  const [vendo, ver] = useState(null), [confirmando, confirmar] = useState(false), [excluindo, excluir] = useState(false), [falha, definirFalha] = useState('');
  async function excluirAgora() {
    excluir(true); definirFalha('');
    try { await aoExcluir(d); } catch (e) { definirFalha(e.message || String(e)); excluir(false); }
  }
  if (confirmando) return <Modal titulo="Excluir demanda" aoFechar={() => !excluindo && confirmar(false)} classe="dm-confirmar">
    <p>Excluir a demanda <strong>#{d.id}</strong> ({tituloDaDemanda(d, rotuloDoMunicipio)})? Essa ação não pode ser desfeita.</p>
    {falha && <p className="dm-aviso" role="alert">{falha}</p>}
    <div className="dm-acoes"><button type="button" className="btn" onClick={() => confirmar(false)} disabled={excluindo}>Cancelar</button>
      <button type="button" className="btn dm-perigo" onClick={excluirAgora} disabled={excluindo}>{excluindo ? 'Excluindo…' : 'Excluir'}</button></div>
  </Modal>;
  const linha = (rotulo, valor) => valor ? <div><dt>{rotulo}</dt><dd>{valor}</dd></div> : null;
  const lista = itens => itens?.length ? <ul className="dm-lista">{itens.map(x => <li key={x}>{x}</li>)}</ul> : null;
  return <Modal titulo={`Demanda #${d.id} · ${rotuloTipo(d.tipo)}`} aoFechar={aoFechar} classe="dm-detalhe">
    <h3 className="dm-detalhe-titulo">{tituloDaDemanda(d, rotuloDoMunicipio)}</h3>
    <dl className="dm-ficha">
      <div><dt>Status</dt><dd><SeletorStatus demanda={d} aoMudar={aoStatus} ocupado={ocupado}/></dd></div>
      {linha('Prioridade', <span className={'dm-pilula dm-pr-' + d.prioridade}>{rotuloPrioridade(d.prioridade)}</span>)}
      {linha(d.tipo === 'prospeccao' ? 'Modelo de estudo' : 'Painel', d.modelos.map(rotuloModelo).join(', '))}
      {d.tipo === 'prospeccao' && <>
        {linha(`Municípios (${d.municipios.length})`, lista(d.municipios.map(rotuloDoMunicipio)))}
        {linha('Prazo', d.prazo && <span className={atrasada(d) ? 'dm-atrasado' : ''}>{dataBr(d.prazo)}{atrasada(d) ? ' · atrasada' : ''}</span>)}
        {linha('Direcionado para', d.membros.map(nomeDe).join(', '))}
      </>}
      {d.tipo === 'desenvolvimento' && <>
        {linha('Telas', lista(d.telas && resumirTelas(d.telas)))}
        {linha('Gráficos', lista(d.graficos?.map(rotuloDoGrafico)))}
        {linha('Descrição', <p className="dm-texto">{partirTexto(d.descricao, n => d.imagens?.includes(n)).map((p, k) => p.n
          ? <button key={k} type="button" className="dm-imagem-link" onClick={() => ver(p.n)}>[Imagem #{p.n}]</button> : <React.Fragment key={k}>{p.texto}</React.Fragment>)}</p>)}
      </>}
      {linha('Criada por', `${nomeDe(d.criado_por)} em ${dataHoraBr(d.criado_em)}`)}
      {d.atualizado_em !== d.criado_em && linha('Última alteração', `${nomeDe(d.atualizado_por)} em ${dataHoraBr(d.atualizado_em)}`)}
    </dl>
    <div className="dm-acoes">{podeExcluir && <button type="button" className="btn dm-perigo dm-esquerda" onClick={() => confirmar(true)} title="Só quem criou a demanda pode excluí-la">Excluir</button>}
      <button type="button" className="btn" onClick={aoFechar}>Fechar</button>
      <button type="button" className="btn pri" onClick={() => irPara('#/demandas/editar/' + d.id)}>Editar</button></div>
    {vendo != null && <Visualizador imagens={d.imagens.map(n => ({ n, url: urlImagem(d.id, n) }))} inicial={vendo} aoFechar={() => ver(null)}/>}
  </Modal>;
}

// Aviso rápido de sucesso: some sozinho em poucos segundos (ou no ×) e é anunciado a leitores de tela.
function Toast({ toast, aoFechar }) {
  useEffect(() => { if (!toast) return; const t = setTimeout(aoFechar, 4500); return () => clearTimeout(t); }, [toast]);
  return <div className="dm-toasts" role={toast?.tipo === 'erro' ? 'alert' : 'status'} aria-live={toast?.tipo === 'erro' ? 'assertive' : 'polite'}>{toast && <div className={'dm-toast' + (toast.tipo === 'erro' ? ' dm-toast-erro' : '')} key={toast.chave}><span className="dm-toast-icone" aria-hidden="true">{toast.tipo === 'erro' ? '!' : '✓'}</span><span>{toast.texto}</span>
    <button type="button" aria-label="Fechar aviso" onClick={aoFechar}>×</button></div>}</div>;
}

const FILTROS_VAZIOS = { busca: '', tipo: [], status: [], prioridade: [], membro: [], minhas: false, encerradas: false };

function Lista({ demandas, usuarios, eu, nomeDe, rotuloDoMunicipio, aoStatus, ocupadas, aoAbrir }) {
  const [filtros, definirFiltros] = useState(FILTROS_VAZIOS);
  const f = (campo, valor) => definirFiltros(x => ({ ...x, [campo]: valor }));
  const q = semAcento(filtros.busca.trim());
  const visiveis = useMemo(() => demandas.filter(d => {
    if (filtros.tipo.length && !filtros.tipo.includes(d.tipo)) return false;
    if (filtros.status.length ? !filtros.status.includes(d.status) : !filtros.encerradas && !estaAberta(d)) return false;
    if (filtros.prioridade.length && !filtros.prioridade.includes(d.prioridade)) return false;
    if (filtros.minhas && !(d.membros?.includes(eu) || d.criado_por === eu)) return false;
    if (filtros.membro.length && !filtros.membro.some(m => d.membros?.includes(m))) return false;
    if (q && !semAcento([d.id, tituloDaDemanda(d, rotuloDoMunicipio), d.descricao, d.modelos.map(rotuloModelo).join(' '), d.membros?.map(nomeDe).join(' ')].join(' ')).includes(q)) return false;
    return true;
  }).sort(comparar), [demandas, filtros, q, eu, rotuloDoMunicipio, nomeDe]);
  const abertas = demandas.filter(estaAberta);
  const filtrando = JSON.stringify(filtros) !== JSON.stringify(FILTROS_VAZIOS);
  return <>
    <Cartoes classe="bi-cards-auto" itens={[['Em aberto', abertas.length], ['Alta prioridade em aberto', abertas.filter(d => d.prioridade === 'alta').length, abertas.some(d => d.prioridade === 'alta') ? 'atencao' : undefined],
      ['Com prazo vencido', demandas.filter(atrasada).length, demandas.some(atrasada) ? 'alerta' : undefined], ['Minhas em aberto', abertas.filter(d => d.membros?.includes(eu) || d.criado_por === eu).length]]
      .map(([r, v, tom]) => [r, String(v), tom])}/>
    <section className="bi-box dm-quadro" aria-label="Demandas">
      <div className="dm-filtros">
        <div className="bi-campo dm-busca"><span>Buscar</span><input type="search" className="bi-opcoes-busca" placeholder="Número, título, município, nome…" autoComplete="off" value={filtros.busca} onChange={e => f('busca', e.target.value)}/></div>
        <Seletor titulo="Tipo" opcoes={TIPOS} valor={filtros.tipo} aoMudar={v => f('tipo', v)}/>
        <Seletor titulo="Status" opcoes={STATUS} valor={filtros.status} aoMudar={v => f('status', v)}/>
        <Seletor titulo="Prioridade" opcoes={PRIORIDADES} valor={filtros.prioridade} aoMudar={v => f('prioridade', v)}/>
        <Seletor titulo="Direcionado para" opcoes={usuarios.filter(u => u.ativo).map(u => [u.id, u.nome])} valor={filtros.membro} aoMudar={v => f('membro', v)}/>
        <label className="bi-check"><input type="checkbox" checked={filtros.minhas} onChange={e => f('minhas', e.target.checked)}/>Só as minhas</label>
        <label className="bi-check" title="Com o filtro de status vazio, Concluída e Cancelada ficam ocultas"><input type="checkbox" checked={filtros.encerradas} onChange={e => f('encerradas', e.target.checked)}/>Mostrar concluídas e canceladas</label>
        {filtrando && <button type="button" className="bi-limpar" onClick={() => definirFiltros(FILTROS_VAZIOS)}>Remover filtros</button>}
      </div>
      {visiveis.length === 0
        ? <div className="bi-panel-empty">{demandas.length ? 'Nenhuma demanda com os filtros escolhidos.' : 'Nenhuma demanda cadastrada ainda. Use “Nova demanda” para começar.'}</div>
        : <div className="bi-table-scroll"><table className="dm-tabela"><thead><tr><th>Nº</th><th>Tipo</th><th>Demanda</th><th>Prioridade</th><th>Prazo</th><th>Criado por</th><th>Direcionado para</th><th>Status</th></tr></thead>
          <tbody>{visiveis.map(d => <tr key={d.id} className={'dm-linha' + (estaAberta(d) ? '' : ' dm-encerrada')} tabIndex={0} onClick={() => aoAbrir(d.id)} onKeyDown={e => { if (e.key === 'Enter' && e.target === e.currentTarget) aoAbrir(d.id); }}>
            <td className="dm-num">{d.id}</td>
            <td><span className={'dm-pilula dm-tp-' + d.tipo}>{rotuloTipo(d.tipo)}</span></td>
            <td className="dm-titulo-celula"><strong>{tituloDaDemanda(d, rotuloDoMunicipio)}</strong>
              <small>{d.tipo === 'prospeccao' ? `${d.municipios.length} ${d.municipios.length === 1 ? 'município' : 'municípios'}` : (d.telas?.length ? resumirTelas(d.telas)[0] + (resumirTelas(d.telas).length > 1 ? ` +${resumirTelas(d.telas).length - 1}` : '') : d.modelos.map(rotuloModelo).join(', '))}</small></td>
            <td><span className={'dm-pilula dm-pr-' + d.prioridade}>{rotuloPrioridade(d.prioridade)}</span></td>
            <td className={atrasada(d) ? 'dm-atrasado' : ''}>{d.prazo ? dataBr(d.prazo) : ''}</td>
            <td>{nomeDe(d.criado_por)}</td>
            <td>{d.membros?.length ? d.membros.map(nomeDe).join(', ') : <span className="dm-sutil" aria-label="Sem direcionamento">-</span>}</td>
            <td><SeletorStatus demanda={d} aoMudar={aoStatus} ocupado={ocupadas.has(d.id)}/></td>
          </tr>)}</tbody></table></div>}
      <p className="dm-rodape">{visiveis.length} de {demandas.length} {demandas.length === 1 ? 'demanda' : 'demandas'}. Clique numa linha para ver os detalhes.</p>
    </section>
  </>;
}

export function ModuloDemandas() {
  const [onde, definirOnde] = useState(lerRota);
  const [dados, definirDados] = useState(null), [erro, definirErro] = useState('');
  const [municipios, definirMunicipios] = useState({}), [detalhe, abrirDetalhe] = useState(null), [ocupadas, definirOcupadas] = useState(() => new Set());
  const [aviso, definirAviso] = useState(null), [toast, definirToast] = useState(null), [vez, repetir] = useState(0); // aviso: { tipo: 'erro', texto } (inline); toast: { texto, chave } (sucesso)

  useEffect(() => {
    const mudou = () => { definirOnde(lerRota()); abrirDetalhe(null); scrollTo(0, 0); };
    addEventListener('hashchange', mudou);
    return () => removeEventListener('hashchange', mudou);
  }, []);
  const recarregar = useCallback(() => carregarTudo().then(definirDados), []);
  useEffect(() => { definirErro(''); recarregar().catch(e => definirErro(e.message || String(e))); }, [vez]);
  // Quem volta a esta aba vê o que os colegas mudaram nesse meio-tempo (só na lista, para não atropelar um formulário aberto).
  useEffect(() => {
    const voltou = () => { if (!document.hidden && lerRota().tela === 'lista') recarregar().catch(() => {}); };
    document.addEventListener('visibilitychange', voltou);
    return () => document.removeEventListener('visibilitychange', voltou);
  }, [recarregar]);
  useEffect(() => {
    const ctrl = new AbortController();
    carregarMunicipios(URL_MUNICIPIOS, ctrl.signal).then(m => definirMunicipios(m), e => { if (!ctrl.signal.aborted) definirMunicipios({ erro: e.message || String(e) }); });
    return () => ctrl.abort();
  }, []);

  useEffect(() => {
    if (!onde.ver || !dados) return;
    const alvo = dados.demandas.find(d => d.id === onde.ver);
    history.replaceState(null, '', '#/demandas'); definirOnde({ tela: 'lista' });
    if (alvo) abrirDetalhe(alvo); else definirAviso({ tipo: 'erro', texto: `A demanda #${onde.ver} não existe mais.` });
  }, [onde.ver, dados]);

  const nomeDe = useMemo(() => { const m = new Map((dados?.usuarios || []).map(u => [u.id, u.nome])); return id => m.get(id) ?? `Usuário ${id}`; }, [dados?.usuarios]);
  const rotuloDoMunicipio = useCallback(id => rotuloMunicipio(municipios.porId, id), [municipios.porId]);
  const juntar = nova => definirDados(d => ({ ...d, demandas: d.demandas.some(x => x.id === nova.id) ? d.demandas.map(x => x.id === nova.id ? nova : x) : [...d.demandas, nova] }));

  async function aoStatus(demanda, status) {
    definirAviso(null); definirOcupadas(s => new Set(s).add(demanda.id));
    try { const nova = await mudarStatus(demanda.id, status); juntar(nova); abrirDetalhe(a => a?.id === nova.id ? nova : a); }
    catch (e) { definirAviso({ tipo: 'erro', texto: `Não foi possível mudar o status da demanda ${demanda.id}: ${e.message}` }); recarregar().catch(() => {}); }
    finally { definirOcupadas(s => { const n = new Set(s); n.delete(demanda.id); return n; }); }
  }

  async function aoExcluir(demanda) {
    await excluirDemanda(demanda.id);
    definirDados(d => ({ ...d, demandas: d.demandas.filter(x => x.id !== demanda.id) }));
    abrirDetalhe(null); definirAviso(null); definirToast({ chave: Date.now(), texto: `Demanda #${demanda.id} excluída.` });
  }

  const cabecalho = (titulo, eyebrow = 'Ferramentas · Equipe GIS', subtitulo = 'Prospecção de estudos e correções do painel') => <CabecalhoPagina eyebrow={eyebrow} titulo={titulo} subtitulo={subtitulo}/>;
  if (erro) return <article className="bi dm">{cabecalho('Demandas')}<div role="alert" className="dm-estado dm-erro">Não foi possível abrir as demandas: {erro}{' '}<button className="btn" onClick={() => repetir(v => v + 1)}>Tentar novamente</button></div></article>;
  if (!dados) return <article className="bi dm">{cabecalho('Demandas')}<p role="status" className="dm-estado">Carregando demandas…</p></article>;

  const emEdicao = onde.tela === 'editar' ? dados.demandas.find(d => d.id === onde.id) : null;
  if (onde.tela === 'editar' && !emEdicao) return <article className="bi dm">{cabecalho('Demandas')}<div role="alert" className="dm-estado">Demanda não encontrada. <a href="#/demandas">Voltar para a lista</a></div></article>;
  const detalhado = detalhe && dados.demandas.find(d => d.id === detalhe.id);
  return <article className="bi dm">
    {cabecalho('Demandas')}
    <div className="dm-barra">
      <button type="button" className="btn pri" onClick={() => irPara('#/demandas/nova')}>Nova demanda</button>
      <button type="button" className="btn" onClick={() => recarregar().then(() => definirAviso(null), e => definirAviso({ tipo: 'erro', texto: e.message }))}>Atualizar</button>
      {aviso && <p className="dm-aviso" role="alert">{aviso.texto}</p>}
    </div>
    <div className="bi-conteudo">
      <Lista demandas={dados.demandas} usuarios={dados.usuarios} eu={dados.eu} nomeDe={nomeDe} rotuloDoMunicipio={rotuloDoMunicipio} aoStatus={aoStatus} ocupadas={ocupadas}
        aoAbrir={id => abrirDetalhe(dados.demandas.find(d => d.id === id))}/>
    </div>
    {onde.tela !== 'lista' && <Modal titulo={emEdicao ? `Editar demanda #${emEdicao.id}` : 'Nova demanda'} aoFechar={() => irPara('#/demandas')} classe="dm-modal-form">
      <Formulario key={emEdicao?.id ?? 'nova'} demanda={emEdicao} eu={dados.eu} usuarios={dados.usuarios} municipios={municipios}
        aoCancelar={() => irPara('#/demandas')} aoAviso={a => definirToast({ chave: Date.now(), ...a })} aoSalvar={(salva, editou) => { juntar(salva); irPara('#/demandas'); abrirDetalhe(null); definirAviso(null); definirToast({ chave: Date.now(), texto: editou ? `Demanda #${salva.id} alterada.` : `Demanda #${salva.id} cadastrada com sucesso!` }); }}/>
    </Modal>}
    {detalhado && onde.tela === 'lista' && <Detalhe demanda={detalhado} nomeDe={nomeDe} rotuloDoMunicipio={rotuloDoMunicipio} aoFechar={() => abrirDetalhe(null)} aoStatus={aoStatus} ocupado={ocupadas.has(detalhado.id)} podeExcluir={detalhado.criado_por === dados.eu} aoExcluir={aoExcluir}/>}
    <Toast toast={toast} aoFechar={() => definirToast(null)}/>
    <p className="bi-credit">Demandas internas da equipe GIS. Elaboração e metodologia: GIS – Gestão Inteligente em Saúde LTDA.</p>
  </article>;
}
