// Simulador de faturamento: procedimento principal + OPME, na AIH ou na APAC, pela competência vigente.
// Toda a conta é feita por calcularPacote (regras.js, coberta por testes): AIH principal = SH+SP e OPME = SH; APAC principal = SA e OPME = SA.
// Incrementos, diárias e secundários não entram no total; aparecem só como informação.
import React, { useEffect, useMemo, useState } from 'react';
import { useDados, useSigtap, useAdiado, Estado, Codigo, Etiqueta, Secao, Grade, rota } from './ui.jsx';
import * as Q from './consultas.js';
import { INSTRUMENTOS, calcularPacote, excludentesAtivos, limiteOpme, descreverLimite, ajustarQuantidade, instrumentosDoProcedimento, moeda,
  formatarCodigo, formatarCompetencia, TIPO_COMPATIBILIDADE } from './regras.js';
import { colunasIncremento } from './telas-procedimentos.jsx';

export function Simulador({ params, q }) {
  const codigo = (params[0] || '').replace(/\D/g, '');
  return codigo.length === 10 ? <Pacote codigo={codigo} instrumentoRota={params[1]}/> : <EscolherPrincipal q={q}/>;
}

function EscolherPrincipal({ q }) {
  const [texto, definir] = useState(q || '');
  const adiado = useAdiado(texto);
  const { dados, erro, carregando } = useDados(() => Q.simuladorBusca(adiado), adiado);
  const { pacote } = useSigtap();
  return <>
    {pacote.codigo && <div className="sg-aviso sg-retomar">Há uma simulação em andamento para {formatarCodigo(pacote.codigo)}.{' '}
      <a href={rota('simulador', pacote.codigo, pacote.instrumento)}>Retomar</a></div>}
    <Secao titulo="1. Escolha o procedimento principal"
      ajuda="Só aparecem procedimentos que a tabela permite como principal na AIH (registro 03) ou na APAC (registro 06). Sem busca, a lista começa pelos que têm mais OPME compatível.">
      <label className="sg-filtro sg-filtro-largo"><span>Código ou descrição do procedimento</span>
        <input type="search" autoFocus value={texto} onChange={e => definir(e.target.value)} placeholder="Ex.: 0406030014 ou angioplastia"/></label>
      <Estado carregando={carregando} erro={erro} vazio={dados && !dados.lista.length} textoVazio="Nenhum procedimento principal de AIH ou APAC corresponde à busca.">
        {dados && <Grade linhas={dados.lista} chave={l => l.co_procedimento} colunas={[
          { campo: 'co_procedimento', titulo: 'Código', render: l => <Codigo c={l.co_procedimento}/> },
          { campo: 'no_procedimento', titulo: 'Procedimento' },
          { campo: 'ins', titulo: 'Instrumento', render: l => <span className="sg-etiquetas">{l.aih && <Etiqueta tom="acento">AIH</Etiqueta>}{l.apac && <Etiqueta tom="acento">APAC</Etiqueta>}</span> },
          { campo: 'opmes', titulo: 'OPME compatíveis', num: true },
          { campo: 'acao', titulo: '', render: l => <a className="sg-link-acao" href={rota('simulador', l.co_procedimento)}>Simular</a> }]}/>}
      </Estado>
    </Secao>
  </>;
}

function Pacote({ codigo, instrumentoRota }) {
  const { versao, pacote, definirPacote } = useSigtap();
  const { dados: d, erro, carregando } = useDados(() => Q.simulador(codigo), codigo);
  const base = d?.base?.[0];
  const procedimento = useMemo(() => base && { ...base, registros: (base.registros || '').split(',').filter(Boolean) }, [base]);
  const possiveis = procedimento ? instrumentosDoProcedimento(procedimento.registros) : [];
  const instrumento = possiveis.includes(instrumentoRota) ? instrumentoRota : pacote.codigo === codigo && possiveis.includes(pacote.instrumento) ? pacote.instrumento : possiveis[0];
  const selecao = pacote.codigo === codigo && pacote.instrumento === instrumento ? pacote.selecao : {};
  const definirSelecao = f => definirPacote(p => ({ codigo, instrumento, selecao: f(p.codigo === codigo && p.instrumento === instrumento ? p.selecao : {}) }));
  useEffect(() => { if (instrumento && (pacote.codigo !== codigo || pacote.instrumento !== instrumento)) definirPacote({ codigo, instrumento, selecao: {} }); }, [codigo, instrumento]);

  const regra = INSTRUMENTOS[instrumento];
  const opmes = useMemo(() => (d?.opmes || []).filter(o => o.instrumento === instrumento), [d, instrumento]);
  const excludentes = useMemo(() => d ? excludentesAtivos(d.excludentes.filter(x => x.registro === regra?.registroOpme), d.excecoes, codigo) : [], [d, regra, codigo]);
  const secundarios = useMemo(() => (d?.secundarios || []).filter(o => o.instrumento === instrumento), [d, instrumento]);
  const excludentesSec = useMemo(() => d ? excludentesAtivos(d.excludentesSec.filter(x => regra?.registrosSecundario.includes(x.registro)), d.excecoes, codigo) : [], [d, regra, codigo]);
  const requisitos = useMemo(() => (d?.requisitos || []).filter(x => x.registro === regra?.registroOpme), [d, regra]);
  const resultado = useMemo(() => procedimento && instrumento ? calcularPacote({ competencia: versao?.competencia, procedimento, instrumento, opmesCompativeis: opmes, secundariosCompativeis: secundarios, selecao, excludentes: [...excludentes, ...excludentesSec], requisitos }) : null,
    [procedimento, instrumento, opmes, secundarios, selecao, excludentes, excludentesSec, requisitos, versao]);
  const [filtro, definirFiltro] = useState(''), [filtroSec, definirFiltroSec] = useState('');

  if (d && !base) return <div className="bi-panel-empty">O código {formatarCodigo(codigo)} não consta na competência vigente. <a href={rota('simulador')}>Escolher outro procedimento</a></div>;
  return <Estado carregando={carregando} erro={erro}>{procedimento && <>
    <div className="sg-proc-topo">
      <div>
        <div className="sg-trilha"><a href={rota('simulador')}>Simulador</a> › procedimento principal</div>
        <h2 className="sg-proc-titulo"><span className="sg-codigo-grande">{formatarCodigo(codigo)}</span> {procedimento.no_procedimento}</h2>
        <div className="sg-etiquetas"><Etiqueta>Competência {formatarCompetencia(versao?.competencia)}</Etiqueta>{procedimento.instrumentos && <Etiqueta>{procedimento.instrumentos}</Etiqueta>}</div>
      </div>
      <div className="sg-acoes"><a className="btn" href={rota('procedimento', codigo)}>Ficha do procedimento</a><a className="btn" href={rota('simulador')}>Trocar procedimento</a></div>
    </div>
    {!possiveis.length ? <div className="bi-panel-empty">Este procedimento não é principal de AIH nem de APAC na tabela; o simulador de pacote não se aplica a ele.</div> : <>
      <div className="sg-instrumentos" role="radiogroup" aria-label="Instrumento de registro">
        {['AIH', 'APAC'].map(i => { const ok = possiveis.includes(i), v = procedimento;
          return <button key={i} type="button" role="radio" aria-checked={instrumento === i} disabled={!ok} className={'sg-instrumento' + (instrumento === i ? ' atual' : '')}
            title={ok ? undefined : `A tabela não permite este procedimento como principal na ${i}`}
            onClick={() => { history.replaceState(null, '', rota('simulador', codigo, i)); definirPacote({ codigo, instrumento: i, selecao: {} }); }}>
            <strong>{i}</strong><span>{INSTRUMENTOS[i].regra}</span>
            <small>{ok ? 'Principal: ' + moeda(i === 'AIH' ? v.vl_sh + v.vl_sp : v.vl_sa) : 'Não permitido para este procedimento'}</small>
          </button>; })}
      </div>
      <div className="sg-simulador">
        <div className="sg-simulador-esq">
          <Secao titulo={'2. OPME compatíveis na ' + instrumento} contagem={opmes.length}
            ajuda={`Valor unitário pelo ${regra.opme === 'vl_sh' ? 'SH' : 'SA'} da OPME. O limite é o menor entre a quantidade permitida na compatibilidade e a quantidade máxima da OPME, quando a tabela define.`}>
            {opmes.length > 8 && <label className="sg-filtro sg-filtro-largo"><span>Filtrar OPME</span><input type="search" value={filtro} onChange={e => definirFiltro(e.target.value)} placeholder="Nome ou código"/></label>}
            <ListaOpme opmes={opmes} filtro={filtro} instrumento={instrumento} selecao={selecao} definirSelecao={definirSelecao} excludentes={excludentes} requisitos={requisitos}/>
          </Secao>
          <Secao titulo={'3. Procedimentos secundários na ' + instrumento} contagem={secundarios.length}
            ajuda={`Valor unitário = ${regra.secundario.map(c => c === 'vl_sh' ? 'SH' : c === 'vl_sp' ? 'SP' : 'SA').join(' + ')}, como no principal. ${instrumento === 'AIH' ? 'Inclui os procedimentos especiais que não são OPME (por exemplo, diárias). ' : ''}Regras de redução ou de pagamento do gestor (como cirurgias múltiplas) não são calculadas.`}>
            {secundarios.length > 8 && <label className="sg-filtro sg-filtro-largo"><span>Filtrar procedimentos secundários</span><input type="search" value={filtroSec} onChange={e => definirFiltroSec(e.target.value)} placeholder="Nome ou código"/></label>}
            <ListaOpme opmes={secundarios} filtro={filtroSec} instrumento={instrumento} selecao={selecao} definirSelecao={definirSelecao} excludentes={excludentesSec} requisitos={[]} secundario
              vazio={`A tabela não relaciona procedimentos secundários a este procedimento na ${instrumento}.`}/>
          </Secao>
          {d.incrementos.length > 0 && <Secao titulo="Incrementos por habilitação (informativo)" contagem={d.incrementos.length}
            ajuda="Percentuais que a tabela prevê para estabelecimentos habilitados. Não entram no total simulado.">
            <Grade linhas={d.incrementos} colunas={[{ campo: 'h', titulo: 'Habilitação', render: l => <>{l.co_habilitacao} · {l.no_habilitacao}</> }, ...colunasIncremento]}/>
          </Secao>}
        </div>
        <Memoria r={resultado} limpar={() => definirSelecao(() => ({}))}/>
      </div>
    </>}
  </>}</Estado>;
}

const REGISTRO = { '03': 'AIH secundário', '05': 'AIH secundário', '04': 'AIH especial', '07': 'APAC secundário' };
function ListaOpme({ opmes, filtro, instrumento, selecao, definirSelecao, excludentes, requisitos, secundario, vazio }) {
  const regra = INSTRUMENTOS[instrumento];
  const termos = filtro.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(/\s+/).filter(Boolean);
  const visiveis = opmes.filter(o => !termos.length || termos.every(t => (o.co_procedimento + ' ' + o.no_procedimento).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().includes(t)));
  if (!opmes.length) return <div className="bi-panel-empty">{vazio || `A tabela não relaciona OPME a este procedimento na ${instrumento}. O pacote é só o procedimento principal.`}</div>;
  const conflito = c => excludentes.filter(x => x.a === c || x.b === c).map(x => x.a === c ? x.b : x.a);
  const exige = c => requisitos.filter(x => x.de === c).map(x => x.para);
  return <ul className="sg-opmes">{visiveis.map(o => {
    const lim = limiteOpme({ qtPermitida: o.qt_permitida, qtMaximaOpme: o.qt_maxima_execucao });
    const marcado = selecao[o.co_procedimento] != null, qtd = selecao[o.co_procedimento] ?? 1;
    const campos = secundario ? regra.secundario : [regra.opme], unitario = campos.some(c => o[c] == null) ? null : campos.reduce((t, c) => t + o[c], 0);
    const rotuloValor = campos.map(c => c === 'vl_sh' ? 'SH' : c === 'vl_sp' ? 'SP' : 'SA').join(' + ');
    const bloqueio = conflito(o.co_procedimento).filter(c => selecao[c] != null);
    const alternar = () => definirSelecao(s => { const n = { ...s }; if (marcado) delete n[o.co_procedimento]; else n[o.co_procedimento] = 1; return n; });
    return <li key={o.co_procedimento} className={(marcado ? 'marcado' : '') + (bloqueio.length ? ' conflito' : '')}>
      <label className="sg-opme-marca"><input type="checkbox" checked={marcado} onChange={alternar}/>
        <span><span className="sg-codigo">{formatarCodigo(o.co_procedimento)}</span> <a href={rota(secundario ? 'procedimento' : 'opme', o.co_procedimento)} onClick={e => e.stopPropagation()}>{o.no_procedimento}</a>
          <small>{secundario && <>{REGISTRO[o.registro]} · </>}Unitário {rotuloValor} {moeda(unitario)} · Limite: {descreverLimite(lim)}
            {o.tp_compatibilidade === '5' && <> · <Etiqueta tom="atencao">{TIPO_COMPATIBILIDADE[5]}</Etiqueta></>}{secundario && ['3', '4'].includes(o.tp_compatibilidade) && <> · <Etiqueta>{TIPO_COMPATIBILIDADE[o.tp_compatibilidade]}</Etiqueta></>}</small>
          {conflito(o.co_procedimento).length > 0 && <small className="sg-alerta-texto">Excludente com {conflito(o.co_procedimento).map(formatarCodigo).join(', ')}</small>}
          {exige(o.co_procedimento).length > 0 && <small>Exige {exige(o.co_procedimento).map(formatarCodigo).join(', ')}</small>}
        </span></label>
      <div className="sg-qtd" aria-label={'Quantidade de ' + o.no_procedimento}>
        <button type="button" disabled={!marcado || qtd <= 1} aria-label="Diminuir" onClick={() => definirSelecao(s => ({ ...s, [o.co_procedimento]: ajustarQuantidade(qtd - 1, lim.limite) }))}>−</button>
        <input type="number" min="1" max={lim.limite ?? undefined} step="1" inputMode="numeric" disabled={!marcado} value={marcado ? qtd : ''} aria-label="Quantidade"
          onChange={e => definirSelecao(s => ({ ...s, [o.co_procedimento]: ajustarQuantidade(e.target.value, lim.limite) }))}/>
        <button type="button" disabled={!marcado || (lim.limite != null && qtd >= lim.limite)} aria-label="Aumentar"
          onClick={() => definirSelecao(s => ({ ...s, [o.co_procedimento]: ajustarQuantidade(qtd + 1, lim.limite) }))}>+</button>
      </div>
    </li>; })}
    {!visiveis.length && <li className="bi-panel-empty">Nenhum item corresponde ao filtro.</li>}
  </ul>;
}

// Memória de cálculo: cada parcela com componente, unitário, quantidade e subtotal; o total só aparece se o pacote for válido.
function Memoria({ r, limpar }) {
  const [copiado, definirCopiado] = useState(false);
  if (!r) return null;
  const texto = () => [
    `Simulação SIGTAP — competência ${formatarCompetencia(r.competencia)} — ${r.instrumento} (${r.regra})`,
    `Principal ${formatarCodigo(r.principal.codigo)} ${r.principal.nome}: ${r.principal.componentes.map(c => c.componente + ' ' + moeda(c.centavos)).join(' + ')} = ${moeda(r.principal.centavos)}`,
    ...r.itens.map(i => `${i.tipo === 'opme' ? 'OPME' : 'Secundário'} ${formatarCodigo(i.codigo)} ${i.nome}: ${i.quantidade} × ${i.componente} ${moeda(i.unitario)} = ${moeda(i.total)}`),
    `Total OPME: ${moeda(r.totalOpme)}`, `Total secundários: ${moeda(r.totalSecundarios)}`, `Total do pacote: ${moeda(r.total)}`,
    'Não inclui incrementos de habilitação nem regras de redução ou de pagamento do gestor.'].join('\n');
  return <aside className="bi-box sg-memoria" aria-live="polite">
    <h2>4. Memória de cálculo</h2>
    <p className="sg-ajuda">{r.instrumento}: {r.regra}. Competência {formatarCompetencia(r.competencia)}.</p>
    <table className="sg-conta"><tbody>
      <tr className="sg-conta-grupo"><th colSpan={3}>Procedimento principal</th></tr>
      {r.principal.componentes.map(c => <tr key={c.componente}><td>{c.componente} · {formatarCodigo(r.principal.codigo)}</td><td/><td className="sg-num">{moeda(c.centavos)}</td></tr>)}
      <tr className="sg-conta-sub"><td>Subtotal principal</td><td/><td className="sg-num">{moeda(r.principal.centavos)}</td></tr>
      {[['opme', 'OPME', 'Nenhuma OPME selecionada', 'Subtotal OPME', r.totalOpme], ['secundario', 'Procedimentos secundários', 'Nenhum procedimento secundário selecionado', 'Subtotal secundários', r.totalSecundarios]].map(([tipo, titulo, vazio, sub, valor]) => {
        const lista = r.itens.filter(i => i.tipo === tipo);
        return <React.Fragment key={tipo}>
          <tr className="sg-conta-grupo"><th colSpan={3}>{titulo} ({lista.length})</th></tr>
          {!lista.length && <tr><td colSpan={3} className="sg-sem">{vazio}</td></tr>}
          {lista.map(i => <tr key={i.codigo} className={i.erros.length ? 'sg-conta-erro' : ''}><td>{i.componente} · {formatarCodigo(i.codigo)}<small>{i.nome}</small></td>
            <td className="sg-num">{i.quantidade} × {moeda(i.unitario)}</td><td className="sg-num">{moeda(i.total)}</td></tr>)}
          <tr className="sg-conta-sub"><td>{sub}</td><td/><td className="sg-num">{moeda(valor)}</td></tr>
        </React.Fragment>; })}
    </tbody></table>
    <div className={'sg-total' + (r.valido ? '' : ' invalido')}><span>Total do pacote</span><strong>{r.valido ? moeda(r.total) : 'Pacote inválido'}</strong></div>
    {r.erros.length > 0 && <ul className="sg-erros" role="alert">{r.erros.map(e => <li key={e}>{e}</li>)}</ul>}
    {r.avisos.length > 0 && <ul className="sg-avisos">{r.avisos.map(e => <li key={e}>{e}</li>)}</ul>}
    <p className="sg-nota">Não entram no total: incrementos de habilitação e regras de redução ou de pagamento do gestor. Valores tabelados do SIGTAP, sem regras locais de contratualização.</p>
    <div className="sg-acoes">
      <button type="button" className="btn" disabled={!r.valido} onClick={() => navigator.clipboard?.writeText(texto()).then(() => { definirCopiado(true); setTimeout(() => definirCopiado(false), 1800); })}>
        {copiado ? 'Copiado' : 'Copiar memória'}</button>
      <button type="button" className="btn" disabled={!r.itens.length} onClick={limpar}>Limpar seleção</button>
    </div>
  </aside>;
}
