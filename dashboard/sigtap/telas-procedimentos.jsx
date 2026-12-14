// Consulta de procedimentos, detalhamento individual e navegação por grupos.
import React, { useMemo, useState } from 'react';
import { useDados, useAdiado, useSigtap, Estado, Codigo, Valor, Etiqueta, Secao, Grade, Abas, Ficha, rota, complexidade } from './ui.jsx';
import * as Q from './consultas.js';
import { moeda, percentual, idade, quantidadeOuNaoSeAplica, formatarCodigo, formatarCid, formatarCompetencia, SEXO, COMPLEXIDADE, TIPO_COMPATIBILIDADE,
  GRAU_TUSS, instrumentosDoProcedimento } from './regras.js';

const registrosDe = p => (p?.registros || '').split(',').filter(Boolean);
export const podeSimular = p => instrumentosDoProcedimento(registrosDe(p)).length > 0;

// Colunas comuns das listas de procedimentos.
export const colunasProcedimento = (extra = []) => [
  { campo: 'co_procedimento', titulo: 'Código', render: l => <Codigo c={l.co_procedimento}/> },
  { campo: 'no_procedimento', titulo: 'Procedimento', render: l => <a href={rota('procedimento', l.co_procedimento)}>{l.no_procedimento}</a> },
  { campo: 'tp_complexidade', titulo: 'Complexidade', render: l => complexidade(l.tp_complexidade) },
  { campo: 'modalidades', titulo: 'Modalidade', render: l => l.modalidades || '—' },
  { campo: 'instrumentos', titulo: 'Instrumento de registro', render: l => l.instrumentos || '—' },
  { campo: 'hosp', titulo: 'Hospitalar (SH+SP)', num: true, render: l => <Valor c={l.vl_sh == null || l.vl_sp == null ? null : l.vl_sh + l.vl_sp}/> },
  { campo: 'vl_sa', titulo: 'Ambulatorial (SA)', num: true, render: l => <Valor c={l.vl_sa}/> },
  ...extra
];
const acaoSimular = { campo: 'acoes', titulo: '', render: l => podeSimular(l) ? <a className="sg-link-acao" href={rota('simulador', l.co_procedimento)}>Simular</a> : null };

// ---------------------------------------------------------------- consulta de procedimentos
const Selecao = ({ rotulo, valor, aoMudar, opcoes, todos = 'Todos' }) => <label className="sg-filtro"><span>{rotulo}</span>
  <select value={valor} onChange={e => aoMudar(e.target.value)}><option value="">{todos}</option>{opcoes.map(o => <option key={o.id} value={o.id}>{o.texto}</option>)}</select></label>;

export function Procedimentos({ q }) {
  const { versao } = useSigtap();
  const [f, definir] = useState({ texto: q, grupo: '', subgrupo: '', forma: '', complexidade: '', modalidade: '', registro: '', financiamento: '' });
  const mudar = (campo, v) => definir(x => ({ ...x, [campo]: v, ...(campo === 'grupo' ? { subgrupo: '', forma: '' } : campo === 'subgrupo' ? { forma: '' } : {}) }));
  const texto = useAdiado(f.texto);
  const filtros = { ...f, texto };
  const opc = useDados(Q.opcoes, 'opcoes');
  const { dados, erro, carregando } = useDados(() => Q.procedimentos(filtros), JSON.stringify(filtros));
  const o = opc.dados || {};
  const algumFiltro = Object.entries(filtros).some(([k, v]) => v);
  return <>
    <div className="bi-box sg-filtros">
      <label className="sg-filtro sg-filtro-largo"><span>Código ou descrição</span>
        <input type="search" value={f.texto} placeholder="Ex.: 0406030014, 04.06, angioplastia coronariana" autoFocus onChange={e => mudar('texto', e.target.value)}/></label>
      <Selecao rotulo="Grupo" valor={f.grupo} aoMudar={v => mudar('grupo', v)} opcoes={o.grupos || []}/>
      <Selecao rotulo="Subgrupo" valor={f.subgrupo} aoMudar={v => mudar('subgrupo', v)} opcoes={(o.subgrupos || []).filter(s => !f.grupo || s.tipo === f.grupo)}/>
      <Selecao rotulo="Forma de organização" valor={f.forma} aoMudar={v => mudar('forma', v)} opcoes={(o.formas || []).filter(s => f.subgrupo ? s.tipo === f.subgrupo : f.grupo ? s.tipo.startsWith(f.grupo) : true)}/>
      <Selecao rotulo="Complexidade" valor={f.complexidade} aoMudar={v => mudar('complexidade', v)} opcoes={Object.entries(COMPLEXIDADE).map(([id, texto]) => ({ id, texto }))}/>
      <Selecao rotulo="Modalidade" valor={f.modalidade} aoMudar={v => mudar('modalidade', v)} opcoes={o.modalidades || []}/>
      <Selecao rotulo="Instrumento de registro" valor={f.registro} aoMudar={v => mudar('registro', v)} opcoes={o.registros || []}/>
      <Selecao rotulo="Financiamento" valor={f.financiamento} aoMudar={v => mudar('financiamento', v)} opcoes={o.financiamentos || []}/>
      <label className="sg-filtro"><span>Competência</span><select disabled value="v"><option value="v">{formatarCompetencia(versao?.competencia)} (vigente)</option></select></label>
      {algumFiltro && <button type="button" className="btn sg-limpar" onClick={() => definir({ texto: '', grupo: '', subgrupo: '', forma: '', complexidade: '', modalidade: '', registro: '', financiamento: '' })}>Limpar</button>}
    </div>
    <Secao titulo="Procedimentos encontrados" contagem={dados?.lista?.length?.toLocaleString('pt-BR')}
      ajuda="Valores tabelados da competência vigente. Hospitalar = SH + SP (AIH); ambulatorial = SA (BPA/APAC).">
      <Estado carregando={carregando} erro={erro} vazio={dados && !dados.lista.length} textoVazio="Nenhum procedimento corresponde à busca e aos filtros.">
        {dados && <Grade linhas={dados.lista} colunas={colunasProcedimento([acaoSimular])} chave={l => l.co_procedimento}/>}
      </Estado>
    </Secao>
  </>;
}

// ---------------------------------------------------------------- detalhamento
const ABAS = [['geral', 'Visão geral'], ['compat', 'Compatibilidades'], ['cid', 'CID'], ['cbo', 'CBO'], ['habilitacoes', 'Habilitações e incrementos'],
  ['regras', 'Regras complementares'], ['tuss', 'TUSS']];

export function Procedimento({ params }) {
  const codigo = (params[0] || '').replace(/\D/g, '');
  const [aba, definirAba] = useState(params[1] || 'geral');
  const { dados: d, erro, carregando } = useDados(() => Q.procedimento(codigo), codigo, codigo.length === 10);
  if (codigo.length !== 10) return <div className="bi-panel-empty">Informe um código SIGTAP de 10 dígitos.</div>;
  if (d && !d.base.length) return <div className="bi-panel-empty">O código {formatarCodigo(codigo)} não consta na competência vigente da tabela.</div>;
  const p = d?.base?.[0];
  const contagens = d && { compat: d.compativeis.length + d.usadoEm.length, cid: d.cids.length, cbo: d.ocupacoes.length, habilitacoes: d.habilitacoes.length + d.incrementos.length,
    regras: d.leitos.length + d.servicos.length + d.atributos.length + d.regras.length, tuss: d.tuss.length };
  return <Estado carregando={carregando} erro={erro}>{p && <>
    <div className="sg-proc-topo">
      <div>
        <div className="sg-trilha"><a href={rota('grupos') + '?q=' + p.co_grupo}>{p.co_grupo} {p.no_grupo}</a> › <span>{p.no_sub_grupo}</span> ›{' '}
          <a href={rota('grupos', p.co_forma)}>{p.no_forma_organizacao}</a></div>
        <h2 className="sg-proc-titulo"><span className="sg-codigo-grande">{formatarCodigo(p.co_procedimento)}</span> {p.no_procedimento}</h2>
        <div className="sg-etiquetas"><Etiqueta>{complexidade(p.tp_complexidade)}</Etiqueta><Etiqueta>{p.no_financiamento || 'Financiamento não informado'}</Etiqueta>
          {p.instrumentos && <Etiqueta tom="acento">{p.instrumentos}</Etiqueta>}</div>
      </div>
      <div className="sg-acoes">{podeSimular(p) && <a className="btn pri sg-btn-pri" href={rota('simulador', p.co_procedimento)}>Simular faturamento</a>}
        <a className="btn" href={rota('compatibilidade', p.co_procedimento)}>Compatibilidades</a></div>
    </div>
    <div className="sg-valores">
      <div><span>Serviço hospitalar (SH)</span><Valor c={p.vl_sh} forte/></div>
      <div><span>Serviço profissional (SP)</span><Valor c={p.vl_sp} forte/></div>
      <div className="sg-valor-total"><span>Total hospitalar (SH + SP)</span><Valor c={p.vl_sh + p.vl_sp} forte/></div>
      <div className="sg-valor-total"><span>Serviço ambulatorial (SA)</span><Valor c={p.vl_sa} forte/></div>
    </div>
    <Abas rotulo="Seções do procedimento" valor={aba} aoMudar={id => { definirAba(id); history.replaceState(null, '', rota('procedimento', codigo, id)); }}
      opcoes={ABAS.map(([id, t]) => [id, t, contagens?.[id]])}/>
    {aba === 'geral' && <VisaoGeral p={p} d={d}/>}
    {aba === 'compat' && <CompatProcedimento d={d}/>}
    {aba === 'cid' && <CidsDoProcedimento linhas={d.cids}/>}
    {aba === 'cbo' && <CbosDoProcedimento linhas={d.ocupacoes}/>}
    {aba === 'habilitacoes' && <HabilitacoesDoProcedimento d={d}/>}
    {aba === 'regras' && <RegrasDoProcedimento d={d}/>}
    {aba === 'tuss' && <TussDoProcedimento linhas={d.tuss}/>}
  </>}</Estado>;
}

function VisaoGeral({ p, d }) {
  const { versao } = useSigtap();
  return <div className="bi-grids sg-grid-2">
    <Secao titulo="Identificação">
      <Ficha itens={[['Código SIGTAP', formatarCodigo(p.co_procedimento)], ['Nome', p.no_procedimento], ['Competência', formatarCompetencia(versao?.competencia)],
        ['Grupo', p.co_grupo + ' · ' + (p.no_grupo || '—')], ['Subgrupo', p.co_sub_grupo.slice(2) + ' · ' + (p.no_sub_grupo || '—')],
        ['Forma de organização', p.co_forma.slice(4) + ' · ' + (p.no_forma_organizacao || '—')]]}/>
    </Secao>
    <Secao titulo="Características">
      <Ficha itens={[['Complexidade', complexidade(p.tp_complexidade)], ['Financiamento', p.no_financiamento], ['Rubrica', p.no_rubrica || '—'],
        ['Modalidade', p.modalidades || '—'], ['Instrumento de registro', p.instrumentos || '—'], ['Sexo', SEXO[p.tp_sexo] ?? p.tp_sexo],
        ['Idade mínima', idade(p.vl_idade_minima)], ['Idade máxima', idade(p.vl_idade_maxima)], ['Quantidade máxima', quantidadeOuNaoSeAplica(p.qt_maxima_execucao)],
        ['Média de permanência (dias)', quantidadeOuNaoSeAplica(p.qt_dias_permanencia)], ['Tempo de permanência', quantidadeOuNaoSeAplica(p.qt_tempo_permanencia)],
        ['Pontos', p.qt_pontos ?? '—']]}/>
    </Secao>
    <Secao titulo="Descrição" classe="bi-full">
      {d.descricao[0]?.ds_procedimento ? <p className="sg-descricao">{d.descricao[0].ds_procedimento}</p> : <div className="bi-panel-empty">A tabela não traz descrição para este procedimento.</div>}
    </Secao>
  </div>;
}

const colunasCompat = (titulo = 'Procedimento') => [
  { campo: 'co_procedimento', titulo: 'Código', render: l => <Codigo c={l.co_procedimento}/> },
  { campo: 'no_procedimento', titulo, render: l => <a href={rota('procedimento', l.co_procedimento)}>{l.no_procedimento}</a> },
  { campo: 'reg', titulo: 'Registro (origem → destino)', render: l => <>{l.no_registro_principal} → {l.no_registro_compativel}</> },
  { campo: 'tp', titulo: 'Tipo', render: l => <Etiqueta tom={l.tp_compatibilidade === '2' ? 'alerta' : l.tp_compatibilidade === '5' ? 'atencao' : ''}>{TIPO_COMPATIBILIDADE[l.tp_compatibilidade] ?? 'Tipo ' + l.tp_compatibilidade}</Etiqueta> },
  { campo: 'qt', titulo: 'Qtd. permitida', num: true, render: l => l.qt_permitida > 0 ? l.qt_permitida : <span className="sg-sem" title="Quantidade 0 ou vazia na tabela: não definida nesta compatibilidade">—</span> }
];
export const instrumentoOpme = l => l.co_registro_principal === '03' ? 'AIH' : l.co_registro_principal === '06' ? 'APAC' : l.no_registro_principal;
function CompatProcedimento({ d }) {
  const opmes = d.compativeis.filter(c => c.opme && ['03', '06'].includes(c.co_registro_principal));
  const outros = d.compativeis.filter(c => !opmes.includes(c));
  return <>
    <Secao titulo="OPME compatíveis" contagem={opmes.length} ajuda="Na AIH a OPME é cobrada pelo SH; na APAC, pelo SA. A mesma OPME aparece uma vez por instrumento.">
      <Grade linhas={opmes} vazio="A tabela não relaciona OPME a este procedimento." colunas={[
        { campo: 'co_procedimento', titulo: 'Código', render: l => <Codigo c={l.co_procedimento}/> },
        { campo: 'no_procedimento', titulo: 'OPME', render: l => <a href={rota('opme', l.co_procedimento)}>{l.no_procedimento}</a> },
        { campo: 'ins', titulo: 'Instrumento', render: l => <Etiqueta tom="acento">{instrumentoOpme(l)}</Etiqueta> },
        { campo: 'tp', titulo: 'Tipo', render: l => TIPO_COMPATIBILIDADE[l.tp_compatibilidade] },
        { campo: 'qt', titulo: 'Qtd. máx. (compatibilidade)', num: true, render: l => l.qt_permitida > 0 ? l.qt_permitida : <span className="sg-sem" title="Não definida nesta compatibilidade">—</span> },
        { campo: 'v', titulo: 'Valor no instrumento', num: true, render: l => <Valor c={l.co_registro_principal === '03' ? l.vl_sh : l.vl_sa}/> }]}/>
    </Secao>
    <Secao titulo="Procedimentos compatíveis (secundários, especiais e demais)" contagem={outros.length}
      ajuda="Relações da tabela em que este é o procedimento principal. Excludente: não pode ser registrado junto; obrigatória: exigido pela tabela.">
      <Grade linhas={outros} colunas={colunasCompat()} vazio="Sem outras compatibilidades registradas para este procedimento."/>
    </Secao>
    {d.usadoEm.length > 0 && <Secao titulo="Aparece como compatível de" contagem={d.usadoEm.length} ajuda="Procedimentos principais que aceitam este código como secundário, especial ou OPME.">
      <Grade linhas={d.usadoEm} colunas={colunasCompat('Procedimento principal')}/>
    </Secao>}
  </>;
}

export function CidsDoProcedimento({ linhas }) {
  const principal = linhas.filter(c => c.st_principal === 'S').length;
  return <Secao titulo="CID compatíveis" contagem={linhas.length}
    ajuda={linhas.length ? `${principal} pode(m) ser diagnóstico principal; ${linhas.length - principal} só como secundário (ST_PRINCIPAL = N).` : undefined}>
    <Grade linhas={linhas} vazio="Sem lista de CID para este procedimento na tabela: ele não tem restrição de CID." colunas={[
      { campo: 'co_cid', titulo: 'CID', render: l => <Codigo c={l.co_cid} tela="cid"/> }, { campo: 'no_cid', titulo: 'Descrição' },
      { campo: 'uso', titulo: 'Pode ser principal?', render: l => l.st_principal === 'S' ? <Etiqueta tom="ok">Sim</Etiqueta> : <Etiqueta>Não (secundário)</Etiqueta> }]}/>
  </Secao>;
}

function CbosDoProcedimento({ linhas }) {
  const familias = useMemo(() => { const m = new Map(); linhas.forEach(l => { const f = l.co_ocupacao.slice(0, 4); m.set(f, [...(m.get(f) || []), l]); }); return [...m]; }, [linhas]);
  if (!linhas.length) return <Secao titulo="CBO"><div className="bi-panel-empty">A tabela não restringe este procedimento a ocupações (sem CBO relacionado).</div></Secao>;
  return <Secao titulo="CBO (ocupações que podem realizar)" contagem={linhas.length} ajuda="Agrupadas pela família da CBO (quatro primeiros caracteres do código).">
    {familias.map(([f, ls]) => <details key={f} className="sg-familia" open={familias.length <= 3}>
      <summary>Família {f} <span className="sg-contagem">{ls.length}</span></summary>
      <Grade linhas={ls} colunas={[{ campo: 'co_ocupacao', titulo: 'CBO', render: l => <a className="sg-codigo" href={rota('cbo', l.co_ocupacao)}>{l.co_ocupacao}</a> },
        { campo: 'no_ocupacao', titulo: 'Ocupação' }]}/>
    </details>)}
  </Secao>;
}

export const colunasIncremento = [
  { campo: 'sh', titulo: 'SH', num: true, render: l => percentual(l.vl_percentual_sh) },
  { campo: 'sp', titulo: 'SP', num: true, render: l => percentual(l.vl_percentual_sp) },
  { campo: 'sa', titulo: 'SA', num: true, render: l => percentual(l.vl_percentual_sa) }];
function HabilitacoesDoProcedimento({ d }) {
  return <>
    <Secao titulo="Habilitações" contagem={d.habilitacoes.length} ajuda="Habilitações relacionadas ao procedimento na tabela. Linhas com o mesmo grupo formam um conjunto de habilitações.">
      <Grade linhas={d.habilitacoes} vazio="A tabela não relaciona habilitação a este procedimento." colunas={[
        { campo: 'co_habilitacao', titulo: 'Código', render: l => <a className="sg-codigo" href={rota('habilitacoes', l.co_habilitacao)}>{l.co_habilitacao}</a> },
        { campo: 'no_habilitacao', titulo: 'Habilitação' },
        { campo: 'grupo', titulo: 'Grupo de habilitação', render: l => l.nu_grupo_habilitacao ? <span title={l.ds_grupo_habilitacao}>{l.nu_grupo_habilitacao}{l.no_grupo_habilitacao ? ' · ' + l.no_grupo_habilitacao : ''}</span> : '—' }]}/>
    </Secao>
    <Secao titulo="Incrementos por habilitação" contagem={d.incrementos.length}
      ajuda="Percentuais da tabela sobre cada componente. Ter a habilitação não garante o incremento: valem as condições da tabela e das portarias. O incremento não entra no total do simulador.">
      <Grade linhas={d.incrementos} vazio="Sem incremento por habilitação para este procedimento." colunas={[
        { campo: 'co_habilitacao', titulo: 'Habilitação', render: l => <><a className="sg-codigo" href={rota('habilitacoes', l.co_habilitacao)}>{l.co_habilitacao}</a> {l.no_habilitacao}</> },
        ...colunasIncremento]}/>
    </Secao>
  </>;
}

function RegrasDoProcedimento({ d }) {
  return <div className="bi-grids sg-grid-2">
    <Secao titulo="Leitos" contagem={d.leitos.length}>
      <Grade linhas={d.leitos} vazio="Sem tipo de leito relacionado." colunas={[{ campo: 'co_tipo_leito', titulo: 'Código' }, { campo: 'no_tipo_leito', titulo: 'Tipo de leito' }]}/>
    </Secao>
    <Secao titulo="Serviços e classificações" contagem={d.servicos.length}>
      <Grade linhas={d.servicos} vazio="Sem serviço/classificação relacionado." colunas={[
        { campo: 's', titulo: 'Serviço', render: l => <>{l.co_servico} · {l.no_servico || '—'}</> }, { campo: 'c', titulo: 'Classificação', render: l => <>{l.co_classificacao} · {l.no_classificacao || '—'}</> }]}/>
    </Secao>
    <Secao titulo="Atributos complementares" contagem={d.atributos.length} classe="bi-full">
      {d.atributos.length ? d.atributos.map(a => <details key={a.co_detalhe} className="sg-familia"><summary>{a.co_detalhe} · {a.no_detalhe}</summary>
        <p className="sg-descricao">{a.ds_detalhe ? a.ds_detalhe.replaceAll('||', ' ') : 'Sem descrição do atributo na tabela.'}</p></details>)
        : <div className="bi-panel-empty">Sem atributo complementar.</div>}
    </Secao>
    <Secao titulo="Regras condicionadas" contagem={d.regras.length} classe="bi-full" ajuda="Restrições e condições aplicáveis, com o texto da tabela.">
      {d.regras.length ? d.regras.map(r => <details key={r.co_regra_condicionada} className="sg-familia"><summary>{r.co_regra_condicionada} · {r.no_regra_condicionada}</summary>
        <p className="sg-descricao">{r.ds_regra_condicionada}</p></details>) : <div className="bi-panel-empty">Sem regra condicionada.</div>}
    </Secao>
  </div>;
}

export const textoGrau = l => l.grau_equivalencia ? `${l.grau_equivalencia} · ${GRAU_TUSS[l.grau_equivalencia]}` : l.grau_observacao ? `Não atribuído (planilha: “${l.grau_observacao}”)` : 'Não atribuído no mapeamento';
function TussDoProcedimento({ linhas }) {
  return <Secao titulo="Correspondência TUSS" contagem={linhas.length}
    ajuda="Mapeamento TUSS × SIGTAP da ANS e do Ministério da Saúde (abril de 2017). Equivalência de códigos não é garantia de equivalência de faturamento.">
    <Grade linhas={linhas} vazio="Este procedimento não aparece no mapeamento TUSS × SIGTAP." colunas={[
      { campo: 'co_tuss', titulo: 'Código TUSS', render: l => <a className="sg-codigo" href={rota('tuss') + '?q=' + l.co_tuss}>{l.co_tuss}</a> },
      { campo: 'no_tuss', titulo: 'Termo TUSS' }, { campo: 'grau', titulo: 'Grau de equivalência', render: textoGrau }]}/>
  </Secao>;
}

// ---------------------------------------------------------------- navegação por grupos
export function Grupos({ params, q }) {
  const forma = (params[0] || '').replace(/\D/g, '');
  const { dados, erro, carregando } = useDados(Q.grupos, 'grupos');
  const lista = useDados(() => Q.procedimentosDaForma(forma), forma, forma.length === 6);
  const arvore = useMemo(() => {
    if (!dados) return [];
    const nome = new Map(dados.nomes.map(x => [x.nivel + x.id, x.nome]));
    const gs = new Map();
    for (const { g, s, f, n } of dados.arvore) {
      if (!gs.has(g)) gs.set(g, { id: g, nome: nome.get('g' + g), n: 0, subs: new Map() });
      const G = gs.get(g); G.n += n;
      if (!G.subs.has(s)) G.subs.set(s, { id: g + s, nome: nome.get('s' + g + s), n: 0, formas: [] });
      const S = G.subs.get(s); S.n += n; S.formas.push({ id: g + s + f, nome: nome.get('f' + g + s + f), n });
    }
    return [...gs.values()].map(G => ({ ...G, subs: [...G.subs.values()] }));
  }, [dados]);
  const aberto = forma.slice(0, 2) || q, abertoSub = forma.slice(0, 4);
  return <div className="sg-grupos">
    <Secao titulo="Tabela por grupo" contagem={arvore.reduce((s, g) => s + g.n, 0).toLocaleString('pt-BR') + ' procedimentos'} classe="sg-arvore">
      <Estado carregando={carregando} erro={erro}>
        {arvore.map(G => <details key={G.id} open={G.id === aberto}><summary><b>{G.id}</b> {G.nome}<span className="sg-contagem">{G.n}</span></summary>
          {G.subs.map(S => <details key={S.id} className="sg-nivel2" open={S.id === abertoSub}><summary><b>{S.id.slice(2)}</b> {S.nome}<span className="sg-contagem">{S.n}</span></summary>
            <ul>{S.formas.map(F => <li key={F.id}><a className={F.id === forma ? 'atual' : ''} aria-current={F.id === forma ? 'true' : undefined} href={rota('grupos', F.id)}>
              <b>{F.id.slice(4)}</b> {F.nome}<span className="sg-contagem">{F.n}</span></a></li>)}</ul>
          </details>)}
        </details>)}
      </Estado>
    </Secao>
    <Secao titulo={forma.length === 6 ? 'Procedimentos da forma de organização ' + forma.replace(/(\d\d)(\d\d)(\d\d)/, '$1.$2.$3') : 'Procedimentos'}
      contagem={lista.dados?.lista?.length} classe="sg-lista-forma">
      {forma.length !== 6 ? <div className="bi-panel-empty">Abra um grupo e um subgrupo e escolha a forma de organização para ver os procedimentos.</div>
        : <Estado carregando={lista.carregando} erro={lista.erro} vazio={lista.dados && !lista.dados.lista.length}>
          {lista.dados && <Grade linhas={lista.dados.lista} colunas={colunasProcedimento([acaoSimular])} chave={l => l.co_procedimento}/>}</Estado>}
    </Secao>
  </div>;
}
