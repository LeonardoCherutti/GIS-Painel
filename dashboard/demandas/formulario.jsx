// Formulário de demanda (cadastro e edição) com as duas variantes: Prospecção (novo estudo) e Desenvolvimento (correção do painel).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { alternar } from '../ui.jsx';
import { SeletorHierarquico, useFlutuante } from '../cartao-estabelecimento.jsx';
import { folhasDeTela, graficosDe, resumirTelas } from './catalogo.js';
import { TIPOS, MODELOS, PRIORIDADES, hojeIso } from './rotulos.js';
import { criarDemanda, editarDemanda } from './api.js';
import { converter, paraBase64, etiqueta, numerosNoTexto, urlImagem, ErroImagem, IMAGENS_MAX } from './imagens.js';
import { Visualizador } from './visualizador.jsx';

const semAcento = t => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const vazia = eu => ({ tipo: 'prospeccao', modelos: [], municipios: [], prioridade: '', prazo: '', membros: [eu], titulo: '', descricao: '', telas: [], graficos: [] });
const doRegistro = d => ({ ...vazia(), ...d, prazo: d.prazo || '', municipios: d.municipios || [], membros: d.membros || [], telas: d.telas || [], graficos: d.graficos || [] });

// Seleção do formulário → corpo aceito pelo Worker (só os campos da variante).
const paraEnvio = f => f.tipo === 'prospeccao'
  ? { tipo: f.tipo, modelos: f.modelos, municipios: f.municipios, prioridade: f.prioridade, membros: f.membros, ...(f.prazo ? { prazo: f.prazo } : {}) }
  : { tipo: f.tipo, modelos: f.modelos, titulo: f.titulo, descricao: f.descricao, prioridade: f.prioridade, telas: f.telas, graficos: f.graficos };

function Campo({ rotulo, id, dica, erro, children, larga }) {
  return <div className={'dm-campo' + (larga ? ' dm-larga' : '') + (erro ? ' dm-invalido' : '')}>
    {id ? <label htmlFor={id}>{rotulo}</label> : <span className="dm-rotulo" id={id}>{rotulo}</span>}{children}
    {dica && <small>{dica}</small>}{erro && <small className="dm-erro">{erro}</small>}
  </div>;
}

// Caixas de marcar em linha (poucas opções, seleção múltipla).
function Marcas({ rotulo, opcoes, valor, aoMudar, erro }) {
  return <fieldset className={'dm-conjunto' + (erro ? ' dm-invalido' : '')}><legend>{rotulo}</legend>
    <div className="dm-opcoes">{opcoes.map(([id, texto]) => <label key={id} className="dm-opcao"><input type="checkbox" checked={valor.includes(id)} onChange={() => aoMudar(alternar(valor, id))}/><span>{texto}</span></label>)}</div>
    {erro && <small className="dm-erro">{erro}</small>}</fieldset>;
}

function Radios({ rotulo, nome, opcoes, valor, aoMudar, erro, desabilitado }) {
  return <fieldset className={'dm-conjunto' + (erro ? ' dm-invalido' : '')} disabled={desabilitado}><legend>{rotulo}</legend>
    <div className="dm-opcoes">{opcoes.map(([id, texto]) => <label key={id} className="dm-opcao"><input type="radio" name={nome} value={id} checked={valor === id} onChange={() => aoMudar(id)}/><span>{texto}</span></label>)}</div>
    {erro && <small className="dm-erro">{erro}</small>}</fieldset>;
}

// Dropdown de seleção múltipla com busca (membros): cada clique marca ou desmarca. A lista flutua por cima do modal.
function MultiLista({ rotulo, opcoes, valor, aoMudar, vazio }) {
  const [aberto, abrir] = useState(false), [busca, definirBusca] = useState(''), raiz = useRef(null), painel = useRef(null), pos = useFlutuante(aberto, raiz);
  useEffect(() => {
    if (!aberto) return;
    const fora = e => { if (!raiz.current?.contains(e.target) && !painel.current?.contains(e.target)) abrir(false); };
    const tecla = e => { if (e.key === 'Escape') { e.stopPropagation(); abrir(false); } };
    document.addEventListener('pointerdown', fora); document.addEventListener('keydown', tecla, true);
    return () => { document.removeEventListener('pointerdown', fora); document.removeEventListener('keydown', tecla, true); };
  }, [aberto]);
  const nomes = opcoes.filter(([id]) => valor.includes(id)).map(([, nome]) => nome);
  const resumo = !nomes.length ? vazio : nomes.length <= 2 ? nomes.join(', ') : `${nomes.length} selecionados`;
  const q = semAcento(busca.trim()), visiveis = q ? opcoes.filter(([, nome]) => semAcento(nome).includes(q)) : opcoes;
  return <div ref={raiz} className="bi-est-seletor" role="group" aria-label={rotulo}>
    <button type="button" className="bi-est-botao" aria-expanded={aberto} title={resumo} onClick={() => { definirBusca(''); abrir(a => !a); }}><span>{resumo}</span></button>
    {aberto && pos && createPortal(<div ref={painel} className="bi-est-painel bi-est-flutuante" style={pos}>
      <input type="search" className="bi-opcoes-busca" placeholder="Buscar…" aria-label="Buscar nas opções" autoComplete="off" autoFocus value={busca} onChange={e => definirBusca(e.target.value)}/>
      <div className="bi-est-lista dm-multi-lista">{visiveis.length ? visiveis.map(([id, nome]) => <label key={id}><input type="checkbox" checked={valor.includes(id)} onChange={() => aoMudar(alternar(valor, id))}/><span>{nome}</span></label>)
        : <p className="bi-opcoes-vazio">Nenhuma opção encontrada.</p>}</div>
      <div className="bi-est-rodape"><button type="button" disabled={!valor.length} onClick={() => aoMudar([])}>Limpar seleção</button></div>
    </div>, raiz.current.closest('.bi') || document.body)}
  </div>;
}

export function Formulario({ demanda, eu, usuarios, municipios, aoSalvar, aoCancelar, aoAviso }) {
  const edicao = !!demanda;
  const [f, definir] = useState(() => demanda ? doRegistro(demanda) : vazia(eu)), [erros, definirErros] = useState({}), [aviso, definirAviso] = useState(''), [enviando, enviar] = useState(false);
  const prospeccao = f.tipo === 'prospeccao';
  const muda = campo => valor => { definir(x => ({ ...x, [campo]: valor })); definirErros(e => ({ ...e, [campo]: undefined })); };
  // Trocar os painéis tira o que deixou de existir neles: telas dos painéis desmarcados e gráficos de telas que saíram.
  const mudaModelos = modelos => definir(x => {
    const telas = x.telas.filter(c => modelos.includes(c.split('/')[0]));
    const graficos = x.graficos.filter(g => graficosDe(modelos, telas).some(o => o.id === g));
    return { ...x, modelos, telas, graficos };
  });
  const mudaTelas = telas => definir(x => ({ ...x, telas, graficos: x.graficos.filter(g => graficosDe(x.modelos, telas).some(o => o.id === g)) }));

  const opcoesTela = useMemo(() => folhasDeTela(f.modelos).map(n => [n.caminho, n.nome, n.painelNome, ...(n.telaNome ? [n.telaNome] : [])]), [f.modelos]);
  const ofertaGraficos = useMemo(() => graficosDe(f.modelos, f.telas), [f.modelos, f.telas]);
  const opcoesGrafico = useMemo(() => ofertaGraficos.map(g => [g.id, g.titulo, g.contexto]), [ofertaGraficos]);
  const opcoesMembro = useMemo(() => usuarios.filter(u => u.ativo || f.membros.includes(u.id)).map(u => [u.id, u.nome + (u.id === eu ? ' (você)' : '') + (u.ativo ? '' : ' — inativo')]), [usuarios, eu, f.membros]);

  function conferir() {
    const e = {};
    if (!f.modelos.length) e.modelos = prospeccao ? 'Escolha ao menos um modelo de estudo.' : 'Escolha ao menos um painel.';
    if (!f.prioridade) e.prioridade = 'Escolha a prioridade.';
    if (prospeccao) {
      if (!f.municipios.length) e.municipios = 'Escolha ao menos um município.';
      if (!f.membros.length) e.membros = 'Escolha ao menos um membro.';
    } else {
      if (!f.titulo.trim()) e.titulo = 'Informe o título.';
      if (!f.descricao.trim()) e.descricao = 'Informe a descrição.';
    }
    definirErros(e);
    return !Object.keys(e).length;
  }
  // Imagens da descrição: as já salvas (demanda.imagens) e as coladas nesta edição (novas: n → { blob, url }).
  const [novas, definirNovas] = useState({}), [vendo, ver] = useState(null), campoDescricao = useRef(null);
  const salvas = demanda?.imagens || [];
  const novasRef = useRef(novas); novasRef.current = novas;
  useEffect(() => () => Object.values(novasRef.current).forEach(i => URL.revokeObjectURL(i.url)), []);
  const noTexto = useMemo(() => numerosNoTexto(f.descricao).filter(n => novas[n] || salvas.includes(n)), [f.descricao, novas, salvas]);
  const imagensDoTexto = noTexto.map(n => ({ n, url: novas[n]?.url ?? urlImagem(demanda.id, n) }));

  async function colar(ev) {
    const arquivos = [...(ev.clipboardData?.files || [])].filter(a => a.type.startsWith('image/'));
    if (!arquivos.length) return; // texto comum cola normalmente
    ev.preventDefault();
    const campo = ev.currentTarget, de = campo.selectionStart, ate = campo.selectionEnd;
    let proximo = Math.max(0, ...salvas, ...Object.keys(novas).map(Number), ...numerosNoTexto(f.descricao)), texto = '', adicionadas = {};
    for (const arquivo of arquivos) {
      if (noTexto.length + Object.keys(adicionadas).length >= IMAGENS_MAX) { aoAviso?.({ tipo: 'erro', texto: `Limite de ${IMAGENS_MAX} imagens por demanda.` }); break; }
      try {
        const { blob } = await converter(arquivo);
        proximo += 1; adicionadas[proximo] = { blob, url: URL.createObjectURL(blob) }; texto += etiqueta(proximo) + ' ';
      } catch (e) { aoAviso?.({ tipo: 'erro', texto: e instanceof ErroImagem ? e.message : 'Não foi possível processar a imagem colada.' }); }
    }
    if (!texto) return;
    definirNovas(x => ({ ...x, ...adicionadas }));
    definir(x => { const d = x.descricao, nova = d.slice(0, de) + texto + d.slice(ate); return nova.length > 4000 ? x : { ...x, descricao: nova }; });
    requestAnimationFrame(() => { campo.focus(); campo.setSelectionRange(de + texto.length, de + texto.length); });
  }
  const tirarImagem = n => {
    muda('descricao')(f.descricao.split(etiqueta(n)).join('').replace(/ {2,}/g, ' '));
    if (novas[n]) { URL.revokeObjectURL(novas[n].url); definirNovas(({ [n]: _, ...resto }) => resto); }
  };

  async function salvar(ev) {
    ev.preventDefault(); definirAviso('');
    if (!conferir()) { definirAviso('Revise os campos destacados.'); return; }
    enviar(true);
    try {
      const imagens = f.tipo === 'desenvolvimento' ? await Promise.all(noTexto.filter(n => novas[n]).map(async n => ({ n, dados: await paraBase64(novas[n].blob) }))) : [];
      aoSalvar(edicao ? await editarDemanda(demanda.id, paraEnvio(f), imagens) : await criarDemanda(paraEnvio(f), imagens), edicao); }
    catch (erro) { definirAviso(erro.message || String(erro)); enviar(false); }
  }

  return <form className="dm-form" onSubmit={salvar} noValidate aria-label={edicao ? 'Editar demanda' : 'Nova demanda'}>
    <Radios rotulo="Tipo de demanda" nome="dm-tipo" opcoes={TIPOS} valor={f.tipo} desabilitado={edicao}
      aoMudar={tipo => { definir(x => ({ ...vazia(eu), ...{ prioridade: x.prioridade, modelos: x.modelos }, tipo })); definirErros({}); }}/>
    {edicao && <p className="dm-nota">O tipo não muda depois de criada.</p>}

    <div className="dm-grade">
      <Marcas rotulo={prospeccao ? 'Modelo de estudo' : 'Painel'} opcoes={MODELOS} valor={f.modelos} aoMudar={prospeccao ? muda('modelos') : mudaModelos} erro={erros.modelos}/>
      <Radios rotulo="Prioridade" nome="dm-prioridade" opcoes={PRIORIDADES} valor={f.prioridade} aoMudar={muda('prioridade')} erro={erros.prioridade}/>

      {prospeccao ? <>
        <Campo rotulo="Município" larga erro={erros.municipios} dica={municipios.erro ? undefined : 'Escolha um ou mais municípios; abra o estado para vê-los.'}>
          {municipios.erro
            ? <p className="dm-erro" role="alert">Não foi possível carregar a lista de municípios: {municipios.erro}.</p>
            : !municipios.opcoes ? <p className="dm-nota" role="status">Carregando municípios…</p>
              : <SeletorHierarquico opcoes={municipios.opcoes} valor={f.municipios} aoMudar={muda('municipios')} paisSelecionaveis={false} vazio="Selecione os municípios" resumoDe={v => v.length === 1 ? (municipios.porId.get(v[0])?.nome ?? v[0]) : `${v.length} municípios`} placeholder="Buscar estado ou município…" ariaLabel="Município" flutuante/>}
          {f.municipios.length > 0 && municipios.porId && <ul className="dm-etiquetas" aria-label="Municípios escolhidos">{f.municipios.map(id => { const m = municipios.porId.get(id); return <li key={id}>
            <span>{m ? `${m.nome}/${m.sigla}` : id}</span><button type="button" aria-label={'Remover ' + (m ? m.nome : id)} onClick={() => muda('municipios')(f.municipios.filter(x => x !== id))}>×</button></li>; })}</ul>}
        </Campo>
        <Campo rotulo="Prazo (opcional)" id="dm-prazo"><input id="dm-prazo" type="date" min={edicao ? undefined : hojeIso()} value={f.prazo} onChange={e => muda('prazo')(e.target.value)}/></Campo>
        <Campo rotulo="Membro" erro={erros.membros}><MultiLista rotulo="Membro" opcoes={opcoesMembro} valor={f.membros} aoMudar={muda('membros')} vazio="Selecione os membros"/></Campo>
      </> : <>
        <Campo rotulo="Título" id="dm-titulo" larga erro={erros.titulo}><input id="dm-titulo" type="text" maxLength={140} autoComplete="off" value={f.titulo} onChange={e => muda('titulo')(e.target.value)}/></Campo>
        <Campo rotulo="Tela (opcional)" dica={f.modelos.length ? 'Painel › tela › aba. Escolher uma tela vale para todas as abas dela.' : 'Escolha o painel para ver as telas.'}>
          {f.modelos.length
            ? <SeletorHierarquico opcoes={opcoesTela} valor={f.telas} aoMudar={mudaTelas} ordenar={false} vazio="Nenhuma tela escolhida" resumoDe={v => resumirTelas(v).join('; ')} placeholder="Buscar painel, tela ou aba…" ariaLabel="Tela" flutuante/>
            : <button type="button" className="bi-est-botao" disabled><span>Nenhuma tela escolhida</span></button>}
        </Campo>
        <Campo rotulo="Gráfico (opcional)" dica={f.telas.length ? 'Gráficos das telas e abas escolhidas.' : 'Escolha a tela para ver os gráficos.'}>
          {f.telas.length
            ? opcoesGrafico.length
              ? <SeletorHierarquico opcoes={opcoesGrafico} valor={f.graficos} aoMudar={muda('graficos')} ordenar={false} vazio="Nenhum gráfico escolhido" resumoDe={v => v.length === 1 ? opcoesGrafico.find(o => o[0] === v[0])?.[1] : `${v.length} gráficos`} placeholder="Buscar gráfico…" ariaLabel="Gráfico" flutuante/>
              : <p className="dm-nota">As telas escolhidas não têm gráficos cadastrados.</p>
            : <button type="button" className="bi-est-botao" disabled><span>Nenhum gráfico escolhido</span></button>}
        </Campo>
        <Campo rotulo="Descrição" id="dm-descricao" larga erro={erros.descricao}><textarea id="dm-descricao" ref={campoDescricao} rows={6} maxLength={4000} value={f.descricao} onPaste={colar} onChange={e => muda('descricao')(e.target.value)}/>
          <small>Cole uma imagem (Ctrl+V) para inseri-la no texto como [Imagem #1]. Máximo de 450 KB por imagem, depois de convertida.</small>
          {imagensDoTexto.length > 0 && <ul className="dm-anexos" aria-label="Imagens do texto">{imagensDoTexto.map(x => <li key={x.n}>
            <button type="button" className="dm-anexo" onClick={() => ver(x.n)} aria-label={`Ver Imagem #${x.n}`}><img src={x.url} alt=""/><span>{etiqueta(x.n)}</span></button>
            <button type="button" className="dm-anexo-tirar" aria-label={`Remover Imagem #${x.n}`} onClick={() => tirarImagem(x.n)}>×</button></li>)}</ul>}
        </Campo>
      </>}
    </div>

    {aviso && <p className="dm-aviso" role="alert">{aviso}</p>}
    <div className="dm-acoes"><button type="button" className="btn" onClick={aoCancelar} disabled={enviando}>Cancelar</button>
      <button type="submit" className="btn pri" disabled={enviando}>{enviando ? 'Salvando…' : edicao ? 'Salvar alterações' : 'Cadastrar demanda'}</button></div>
    {vendo != null && <Visualizador imagens={imagensDoTexto} inicial={vendo} aoFechar={() => ver(null)}/>}
  </form>;
}
