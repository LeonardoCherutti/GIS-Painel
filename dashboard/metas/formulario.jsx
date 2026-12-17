// Formulário de problema ou meta (cadastro e edição). Campos: descrição, setor, prioridade, prazo (opcional) e, na meta, problema relacionado
// e indicador vinculado (opcional). Com indicador, o estado da meta é calculado pelo painel; sem ele, é escolhido aqui.
import React, { useState } from 'react';
import { SETORES, PRIORIDADES, ESTADOS_PROBLEMA, ESTADOS_META, SENTIDOS, hojeIso } from './rotulos.js';
import { criarItem, editarItem } from './api.js';

const vazio = tipo => ({ descricao: '', setor: '', prioridade: '', prazo: '', status: tipo === 'problema' ? 'aberto' : 'pendente', problema: '', indicador: '', valor_alvo: '', sentido: '' });
const doRegistro = (tipo, r) => ({ ...vazio(tipo), ...r, prazo: r.prazo || '', problema: r.problema || '', indicador: r.indicador || '', valor_alvo: r.valor_alvo == null ? '' : String(r.valor_alvo).replace('.', ','), sentido: r.sentido || '' });

// Corpo aceito pelo Worker: só os campos preenchidos.
function paraEnvio(tipo, f) {
  const base = { descricao: f.descricao, setor: f.setor, prioridade: f.prioridade, status: f.status, ...(f.prazo ? { prazo: f.prazo } : {}) };
  if (tipo === 'problema') return base;
  return { ...base, ...(f.problema ? { problema: f.problema } : {}), ...(f.indicador ? { indicador: f.indicador, valor_alvo: f.valor_alvo.trim(), sentido: f.sentido } : {}) };
}

function Campo({ rotulo, id, dica, erro, children, larga }) {
  return <div className={'dm-campo' + (larga ? ' dm-larga' : '') + (erro ? ' dm-invalido' : '')}>
    {id ? <label htmlFor={id}>{rotulo}</label> : <span className="dm-rotulo">{rotulo}</span>}{children}
    {dica && <small>{dica}</small>}{erro && <small className="dm-erro">{erro}</small>}</div>;
}
function Radios({ rotulo, nome, opcoes, valor, aoMudar, erro }) {
  return <fieldset className={'dm-conjunto' + (erro ? ' dm-invalido' : '')}><legend>{rotulo}</legend>
    <div className="dm-opcoes">{opcoes.map(([id, texto]) => <label key={id} className="dm-opcao"><input type="radio" name={nome} value={id} checked={valor === id} onChange={() => aoMudar(id)}/><span>{texto}</span></label>)}</div>
    {erro && <small className="dm-erro">{erro}</small>}</fieldset>;
}

export function FormularioMetas({ ibge, tipo, registro, problemas, indicadores, aoSalvar, aoCancelar }) {
  const edicao = !!registro, ehMeta = tipo === 'meta';
  const [f, definir] = useState(() => registro ? doRegistro(tipo, registro) : vazio(tipo)), [erros, definirErros] = useState({}), [aviso, definirAviso] = useState(''), [enviando, enviar] = useState(false);
  const muda = campo => valor => definir(x => ({ ...x, [campo]: valor }));
  const indicador = indicadores.find(i => i.codigo === f.indicador);
  const escolherIndicador = codigo => definir(x => {
    const i = indicadores.find(y => y.codigo === codigo);
    return { ...x, indicador: codigo, sentido: i && (i.sentido === 'maior' || i.sentido === 'menor') ? i.sentido : x.sentido };
  });

  function conferir() {
    const e = {};
    if (!f.descricao.trim()) e.descricao = 'Informe a descrição.';
    if (!f.setor) e.setor = 'Escolha o setor.';
    if (!f.prioridade) e.prioridade = 'Escolha a prioridade.';
    if (ehMeta && f.indicador) {
      if (!f.valor_alvo.trim() || !Number.isFinite(Number(f.valor_alvo.trim().replace(',', '.')))) e.valor_alvo = 'Informe o valor-alvo (número).';
      if (!f.sentido) e.sentido = 'Escolha o sentido da meta.';
    }
    definirErros(e);
    return !Object.keys(e).length;
  }
  async function salvar(ev) {
    ev.preventDefault(); definirAviso('');
    if (!conferir()) { definirAviso('Revise os campos destacados.'); return; }
    enviar(true);
    try { aoSalvar(edicao ? await editarItem(ibge, tipo, registro.id, paraEnvio(tipo, f)) : await criarItem(ibge, tipo, paraEnvio(tipo, f)), edicao); }
    catch (erro) { definirAviso(erro.message || String(erro)); enviar(false); }
  }
  const estados = ehMeta ? ESTADOS_META : ESTADOS_PROBLEMA;
  const id = n => `mp-${tipo}-${n}`;

  return <form className="dm-form" onSubmit={salvar} noValidate aria-label={`${edicao ? 'Editar' : 'Novo'} ${ehMeta ? 'meta' : 'problema'}`}>
    <div className="dm-grade">
      <Campo rotulo="Descrição" id={id('descricao')} larga erro={erros.descricao} dica={ehMeta ? 'O que precisa ser atingido.' : 'O problema a ser resolvido.'}>
        <textarea id={id('descricao')} rows={4} maxLength={1000} value={f.descricao} onChange={e => muda('descricao')(e.target.value)}/></Campo>
      <Campo rotulo="Setor" id={id('setor')} erro={erros.setor}>
        <select id={id('setor')} className="mp-select" value={f.setor} onChange={e => muda('setor')(e.target.value)}>
          <option value="">Escolha o setor</option>{SETORES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></Campo>
      <Campo rotulo="Prazo (opcional)" id={id('prazo')}><input id={id('prazo')} type="date" min={edicao ? undefined : hojeIso()} value={f.prazo} onChange={e => muda('prazo')(e.target.value)}/></Campo>
      <Radios rotulo="Prioridade" nome={id('prioridade')} opcoes={PRIORIDADES} valor={f.prioridade} aoMudar={muda('prioridade')} erro={erros.prioridade}/>
      {ehMeta && <Campo rotulo="Problema relacionado (opcional)" id={id('problema')}>
        <select id={id('problema')} className="mp-select" value={f.problema} onChange={e => muda('problema')(e.target.value)}>
          <option value="">Nenhum</option>{problemas.map(p => <option key={p.id} value={p.id}>{p.id} · {p.descricao.length > 70 ? p.descricao.slice(0, 70) + '…' : p.descricao}</option>)}</select></Campo>}
      {(edicao || ehMeta) && (!ehMeta || !f.indicador) && <Radios rotulo="Estado" nome={id('status')} opcoes={estados} valor={f.status} aoMudar={muda('status')}/>}
      {ehMeta && <>
        <Campo rotulo="Indicador do monitoramento (opcional)" id={id('indicador')} larga
          dica="Vinculada a um indicador, a meta é acompanhada pelo painel: o estado e o valor atual são atualizados sozinhos a cada nova competência.">
          <select id={id('indicador')} className="mp-select" value={f.indicador} onChange={e => escolherIndicador(e.target.value)}>
            <option value="">Sem indicador (estado informado por você)</option>
            {indicadores.map(i => <option key={i.codigo} value={i.codigo}>{i.pilar ? i.pilar + ' · ' : ''}{i.nome}</option>)}</select></Campo>
        {f.indicador && <>
          <Campo rotulo={`Valor-alvo${indicador?.unidade ? ' (' + indicador.unidade + ')' : ''}`} id={id('alvo')} erro={erros.valor_alvo}>
            <input id={id('alvo')} type="text" inputMode="decimal" autoComplete="off" value={f.valor_alvo} onChange={e => muda('valor_alvo')(e.target.value)}/></Campo>
          <Radios rotulo="Sentido" nome={id('sentido')} opcoes={SENTIDOS} valor={f.sentido} aoMudar={muda('sentido')} erro={erros.sentido}/></>}
      </>}
    </div>
    {aviso && <p className="dm-aviso" role="alert">{aviso}</p>}
    <div className="dm-acoes"><button type="button" className="btn" onClick={aoCancelar} disabled={enviando}>Cancelar</button>
      <button type="submit" className="btn pri" disabled={enviando}>{enviando ? 'Salvando…' : edicao ? 'Salvar alterações' : `Cadastrar ${ehMeta ? 'meta' : 'problema'}`}</button></div>
  </form>;
}
