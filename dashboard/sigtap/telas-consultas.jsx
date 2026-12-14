// Consultas por CID, OPME, compatibilidade, CBO, habilitação e TUSS. Cada uma tem a busca e, com o código na rota, o detalhe.
import React, { useMemo, useState } from 'react';
import { useDados, useAdiado, Estado, Codigo, Valor, Etiqueta, Secao, Grade, Abas, rota, complexidade } from './ui.jsx';
import * as Q from './consultas.js';
import { formatarCodigo, formatarCid, moeda, percentual, quantidadeOuNaoSeAplica, TIPO_COMPATIBILIDADE, GRAU_TUSS } from './regras.js';
import { colunasProcedimento, instrumentoOpme, textoGrau, colunasIncremento } from './telas-procedimentos.jsx';

// Busca com lista: campo + resultado. Navega ao escolher.
function BuscaLista({ rotulo, placeholder, inicial = '', fabrica, chaveVazia = false, children, textoVazio, contagem }) {
  const [texto, definir] = useState(inicial);
  const adiado = useAdiado(texto.trim());
  const ativo = chaveVazia || adiado.length > 0;
  const { dados, erro, carregando } = useDados(() => fabrica(adiado), adiado, ativo);
  return <>
    <label className="sg-filtro sg-filtro-largo sg-busca-simples"><span>{rotulo}</span>
      <input type="search" autoFocus value={texto} placeholder={placeholder} onChange={e => definir(e.target.value)}/></label>
    {!ativo ? <div className="bi-panel-empty">Digite para buscar.</div>
      : <Estado carregando={carregando} erro={erro} vazio={dados && !dados.lista.length} textoVazio={textoVazio}>
        {dados && <>{contagem && <p className="sg-ajuda">{contagem(dados.lista)}</p>}{children(dados.lista)}</>}</Estado>}
  </>;
}

// ---------------------------------------------------------------- CID
export function ConsultaCid({ params }) {
  const cid = (params[0] || '').replace('.', '').toUpperCase();
  if (cid) return <DetalheCid cid={cid}/>;
  return <Secao titulo="Buscar CID-10" ajuda="Código (ex.: I20.0, I20) ou descrição. Procedimentos sem lista de CID na tabela não têm restrição de CID e não aparecem aqui.">
    <BuscaLista rotulo="CID-10" placeholder="Ex.: I20.0 ou angina" fabrica={Q.cidBusca} textoVazio="Nenhum CID corresponde à busca.">
      {lista => <Grade linhas={lista} chave={l => l.co_cid} colunas={[
        { campo: 'co_cid', titulo: 'CID', render: l => <Codigo c={l.co_cid} tela="cid"/> }, { campo: 'no_cid', titulo: 'Descrição', render: l => <a href={rota('cid', l.co_cid)}>{l.no_cid}</a> },
        { campo: 'procedimentos', titulo: 'Procedimentos', num: true }, { campo: 'como_principal', titulo: 'Como principal', num: true }]}/>}
    </BuscaLista>
  </Secao>;
}
function DetalheCid({ cid }) {
  const { dados: d, erro, carregando } = useDados(() => Q.cid(cid), cid);
  const [uso, definirUso] = useState('todos');
  const linhas = useMemo(() => (d?.procedimentos || []).filter(l => uso === 'todos' || (uso === 'principal' ? l.st_principal === 'S' : l.st_principal !== 'S')), [d, uso]);
  if (d && !d.base.length) return <div className="bi-panel-empty">O CID {formatarCid(cid)} não consta na tabela. <a href={rota('cid')}>Nova busca</a></div>;
  const principal = d?.procedimentos.filter(l => l.st_principal === 'S').length ?? 0;
  return <Estado carregando={carregando} erro={erro}>{d && <>
    <div className="sg-proc-topo"><div><div className="sg-trilha"><a href={rota('cid')}>CID</a></div>
      <h2 className="sg-proc-titulo"><span className="sg-codigo-grande">{formatarCid(cid)}</span> {d.base[0].no_cid}</h2></div></div>
    <Secao titulo="Procedimentos que aceitam este CID" contagem={d.procedimentos.length}
      ajuda={`${principal} aceitam como diagnóstico principal; ${d.procedimentos.length - principal} só como secundário.`}>
      <Abas rotulo="Uso do CID" valor={uso} aoMudar={definirUso} opcoes={[['todos', 'Todos', d.procedimentos.length], ['principal', 'Como principal', principal],
        ['secundario', 'Só secundário', d.procedimentos.length - principal]]}/>
      <Grade linhas={linhas} chave={l => l.co_procedimento} vazio="Nenhum procedimento neste recorte." colunas={[
        { campo: 'uso', titulo: 'Uso', render: l => l.st_principal === 'S' ? <Etiqueta tom="ok">Principal</Etiqueta> : <Etiqueta>Secundário</Etiqueta> }, ...colunasProcedimento()]}/>
    </Secao>
  </>}</Estado>;
}

// ---------------------------------------------------------------- OPME
export function ConsultaOpme({ params }) {
  const codigo = (params[0] || '').replace(/\D/g, '');
  if (codigo.length === 10) return <DetalheOpme codigo={codigo}/>;
  return <Secao titulo="Órteses, próteses e materiais especiais (grupo 07)" ajuda="Valor na AIH pelo SH e na APAC pelo SA. Qtd. máxima é a da própria OPME; a compatibilidade com cada procedimento pode limitar mais.">
    <BuscaLista rotulo="Nome ou código da OPME" placeholder="Ex.: stent, cateter balão, 0702" fabrica={Q.opmeBusca} chaveVazia textoVazio="Nenhuma OPME corresponde à busca."
      contagem={l => l.length.toLocaleString('pt-BR') + ' OPME'}>
      {lista => <Grade linhas={lista} chave={l => l.co_procedimento} colunas={[
        { campo: 'co_procedimento', titulo: 'Código', render: l => <a className="sg-codigo" href={rota('opme', l.co_procedimento)}>{formatarCodigo(l.co_procedimento)}</a> },
        { campo: 'no_procedimento', titulo: 'OPME', render: l => <a href={rota('opme', l.co_procedimento)}>{l.no_procedimento}</a> },
        { campo: 'no_forma_organizacao', titulo: 'Forma de organização' }, { campo: 'instrumentos', titulo: 'Instrumento' },
        { campo: 'vl_sh', titulo: 'SH (AIH)', num: true, render: l => <Valor c={l.vl_sh}/> }, { campo: 'vl_sa', titulo: 'SA (APAC)', num: true, render: l => <Valor c={l.vl_sa}/> },
        { campo: 'qt', titulo: 'Qtd. máx.', num: true, render: l => quantidadeOuNaoSeAplica(l.qt_maxima_execucao) },
        { campo: 'principais', titulo: 'Procedimentos que aceitam', num: true }]}/>}
    </BuscaLista>
  </Secao>;
}
function DetalheOpme({ codigo }) {
  const { dados: d, erro, carregando } = useDados(() => Q.procedimento(codigo), codigo);
  const principais = (d?.usadoEm || []).filter(u => ['03', '06'].includes(u.co_registro_principal));
  const excludentes = (d?.compativeis || []).filter(c => c.tp_compatibilidade === '2');
  if (d && !d.base.length) return <div className="bi-panel-empty">O código {formatarCodigo(codigo)} não consta na competência vigente.</div>;
  const o = d?.base?.[0];
  return <Estado carregando={carregando} erro={erro}>{o && <>
    <div className="sg-proc-topo"><div><div className="sg-trilha"><a href={rota('opme')}>OPME</a> › {o.no_forma_organizacao}</div>
      <h2 className="sg-proc-titulo"><span className="sg-codigo-grande">{formatarCodigo(codigo)}</span> {o.no_procedimento}</h2>
      <div className="sg-etiquetas">{o.instrumentos && <Etiqueta tom="acento">{o.instrumentos}</Etiqueta>}<Etiqueta>Qtd. máx. {quantidadeOuNaoSeAplica(o.qt_maxima_execucao)}</Etiqueta></div></div>
      <div className="sg-acoes"><a className="btn" href={rota('procedimento', codigo)}>Ficha completa</a></div></div>
    <div className="sg-valores">
      <div><span>Valor na AIH (SH)</span><Valor c={o.vl_sh} forte/></div><div><span>Valor na APAC (SA)</span><Valor c={o.vl_sa} forte/></div>
      <div><span>SP</span><Valor c={o.vl_sp} forte/></div><div><span>Procedimentos que aceitam</span><strong className="sg-valor sg-forte">{new Set(principais.map(p => p.co_procedimento)).size}</strong></div>
    </div>
    <Secao titulo="Procedimentos principais compatíveis" contagem={principais.length} ajuda="Uma linha por instrumento. Qtd. permitida é a da compatibilidade (— quando a tabela não define).">
      <Grade linhas={principais} vazio="Nenhum procedimento principal aceita esta OPME." colunas={[
        { campo: 'co_procedimento', titulo: 'Código', render: l => <Codigo c={l.co_procedimento}/> },
        { campo: 'no_procedimento', titulo: 'Procedimento principal', render: l => <a href={rota('procedimento', l.co_procedimento)}>{l.no_procedimento}</a> },
        { campo: 'ins', titulo: 'Instrumento', render: l => <Etiqueta tom="acento">{instrumentoOpme(l)}</Etiqueta> },
        { campo: 'tp', titulo: 'Tipo', render: l => TIPO_COMPATIBILIDADE[l.tp_compatibilidade] },
        { campo: 'qt', titulo: 'Qtd. permitida', num: true, render: l => l.qt_permitida > 0 ? l.qt_permitida : '—' },
        { campo: 'acao', titulo: '', render: l => <a className="sg-link-acao" href={rota('simulador', l.co_procedimento, instrumentoOpme(l))}>Simular</a> }]}/>
    </Secao>
    {excludentes.length > 0 && <Secao titulo="Excludentes" contagem={excludentes.length} ajuda="Itens que a tabela não permite registrar junto com esta OPME (salvo exceção para o procedimento principal).">
      <Grade linhas={excludentes} colunas={[{ campo: 'co_procedimento', titulo: 'Código', render: l => <Codigo c={l.co_procedimento}/> }, { campo: 'no_procedimento', titulo: 'Item' },
        { campo: 'reg', titulo: 'Registro', render: l => l.no_registro_principal }]}/>
    </Secao>}
  </>}</Estado>;
}

// ---------------------------------------------------------------- compatibilidade
export function Compatibilidade({ params }) {
  const codigo = (params[0] || '').replace(/\D/g, '');
  const [texto, definir] = useState('');
  const adiado = useAdiado(texto.trim());
  const busca = useDados(() => Q.procedimentos({ texto: adiado }), adiado, !codigo && adiado.length > 0);
  if (codigo.length !== 10) return <Secao titulo="Procedimento principal" ajuda="Escolha o procedimento para ver as compatibilidades em que ele é o principal.">
    <label className="sg-filtro sg-filtro-largo"><span>Código ou descrição</span><input type="search" autoFocus value={texto} onChange={e => definir(e.target.value)} placeholder="Ex.: 0303010037 ou angioplastia"/></label>
    {adiado && <Estado carregando={busca.carregando} erro={busca.erro} vazio={busca.dados && !busca.dados.lista.length}>
      {busca.dados && <Grade linhas={busca.dados.lista} passo={50} chave={l => l.co_procedimento} colunas={[
        { campo: 'co_procedimento', titulo: 'Código', render: l => <a className="sg-codigo" href={rota('compatibilidade', l.co_procedimento)}>{formatarCodigo(l.co_procedimento)}</a> },
        { campo: 'no_procedimento', titulo: 'Procedimento', render: l => <a href={rota('compatibilidade', l.co_procedimento)}>{l.no_procedimento}</a> },
        { campo: 'instrumentos', titulo: 'Instrumento' }]}/>}</Estado>}
  </Secao>;
  return <DetalheCompat codigo={codigo}/>;
}
function DetalheCompat({ codigo }) {
  const { dados: d, erro, carregando } = useDados(() => ({ base: Q.procedimento(codigo).base, lista: Q.compativeis(codigo) }), codigo);
  const [tipo, definirTipo] = useState(''), [registro, definirRegistro] = useState('');
  const tipos = useMemo(() => [...new Set((d?.lista || []).map(l => l.tp_compatibilidade))].sort(), [d]);
  const pares = useMemo(() => [...new Map((d?.lista || []).map(l => [l.co_registro_principal + l.co_registro_compativel, l])).values()], [d]);
  const linhas = (d?.lista || []).filter(l => (!tipo || l.tp_compatibilidade === tipo) && (!registro || l.co_registro_principal + l.co_registro_compativel === registro));
  const p = d?.base?.[0];
  if (d && !p) return <div className="bi-panel-empty">O código {formatarCodigo(codigo)} não consta na competência vigente.</div>;
  return <Estado carregando={carregando} erro={erro}>{p && <>
    <div className="sg-proc-topo"><div><div className="sg-trilha"><a href={rota('compatibilidade')}>Compatibilidade</a> › procedimento principal</div>
      <h2 className="sg-proc-titulo"><span className="sg-codigo-grande">{formatarCodigo(codigo)}</span> {p.no_procedimento}</h2></div>
      <div className="sg-acoes"><a className="btn" href={rota('procedimento', codigo)}>Ficha completa</a></div></div>
    <div className="bi-box sg-filtros">
      <label className="sg-filtro"><span>Tipo de compatibilidade</span><select value={tipo} onChange={e => definirTipo(e.target.value)}><option value="">Todos</option>
        {tipos.map(t => <option key={t} value={t}>{TIPO_COMPATIBILIDADE[t] ?? t}</option>)}</select></label>
      <label className="sg-filtro"><span>Registro origem → destino</span><select value={registro} onChange={e => definirRegistro(e.target.value)}><option value="">Todos</option>
        {pares.map(l => <option key={l.co_registro_principal + l.co_registro_compativel} value={l.co_registro_principal + l.co_registro_compativel}>{l.no_registro_principal} → {l.no_registro_compativel}</option>)}</select></label>
    </div>
    <Secao titulo="Procedimentos relacionados" contagem={linhas.length} ajuda="Compatível: pode ser registrado com o principal. Excludente: não pode. Obrigatória: a tabela exige. Qtd. permitida — quando a tabela não define.">
      <Grade linhas={linhas} vazio="O procedimento não tem compatibilidades neste recorte." colunas={[
        { campo: 'co_procedimento', titulo: 'Código', render: l => <Codigo c={l.co_procedimento}/> },
        { campo: 'no_procedimento', titulo: 'Procedimento', render: l => <a href={rota(l.opme ? 'opme' : 'procedimento', l.co_procedimento)}>{l.no_procedimento}</a> },
        { campo: 'o', titulo: 'Registro origem', render: l => l.no_registro_principal }, { campo: 'dd', titulo: 'Registro destino', render: l => l.no_registro_compativel },
        { campo: 'tp', titulo: 'Tipo', render: l => <Etiqueta tom={l.tp_compatibilidade === '2' ? 'alerta' : l.tp_compatibilidade === '5' ? 'atencao' : ''}>{TIPO_COMPATIBILIDADE[l.tp_compatibilidade] ?? l.tp_compatibilidade}</Etiqueta> },
        { campo: 'qt', titulo: 'Qtd. permitida', num: true, render: l => l.qt_permitida > 0 ? l.qt_permitida : '—' }]}/>
    </Secao>
  </>}</Estado>;
}

// ---------------------------------------------------------------- CBO
export function ConsultaCbo({ params }) {
  const codigo = (params[0] || '').toUpperCase();
  if (codigo) return <DetalheCbo codigo={codigo}/>;
  return <Secao titulo="Ocupações (CBO)" ajuda="Código CBO (6 caracteres; pode ter letras, como 2231F9) ou nome da ocupação.">
    <BuscaLista rotulo="CBO" placeholder="Ex.: 225125 ou cardiologista" fabrica={Q.ocupacaoBusca} chaveVazia textoVazio="Nenhuma ocupação corresponde à busca.">
      {lista => <Grade linhas={lista} chave={l => l.co_ocupacao} colunas={[
        { campo: 'co_ocupacao', titulo: 'CBO', render: l => <a className="sg-codigo" href={rota('cbo', l.co_ocupacao)}>{l.co_ocupacao}</a> },
        { campo: 'no_ocupacao', titulo: 'Ocupação', render: l => <a href={rota('cbo', l.co_ocupacao)}>{l.no_ocupacao}</a> },
        { campo: 'procedimentos', titulo: 'Procedimentos', num: true }]}/>}
    </BuscaLista>
  </Secao>;
}
function DetalheCbo({ codigo }) {
  const { dados: d, erro, carregando } = useDados(() => Q.procedimentosDaOcupacao(codigo), codigo);
  if (d && !d.base.length) return <div className="bi-panel-empty">A CBO {codigo} não consta na tabela. <a href={rota('cbo')}>Nova busca</a></div>;
  return <Estado carregando={carregando} erro={erro}>{d && <>
    <div className="sg-proc-topo"><div><div className="sg-trilha"><a href={rota('cbo')}>CBO</a></div>
      <h2 className="sg-proc-titulo"><span className="sg-codigo-grande">{codigo}</span> {d.base[0].no_ocupacao}</h2></div></div>
    <Secao titulo="Procedimentos que esta ocupação pode realizar" contagem={d.procedimentos.length}>
      <Grade linhas={d.procedimentos} chave={l => l.co_procedimento} colunas={colunasProcedimento()} vazio="Nenhum procedimento relacionado a esta CBO."/>
    </Secao>
  </>}</Estado>;
}

// ---------------------------------------------------------------- habilitações e incrementos
export function ConsultaHabilitacao({ params }) {
  const codigo = (params[0] || '').replace(/\D/g, '');
  if (codigo) return <DetalheHabilitacao codigo={codigo}/>;
  return <Secao titulo="Habilitações" ajuda="Código ou nome da habilitação. Incrementos: procedimentos com percentual adicional para estabelecimentos habilitados.">
    <BuscaLista rotulo="Habilitação" placeholder="Ex.: 0801 ou cardiovascular" fabrica={Q.habilitacaoBusca} chaveVazia textoVazio="Nenhuma habilitação corresponde à busca.">
      {lista => <Grade linhas={lista} chave={l => l.co_habilitacao} colunas={[
        { campo: 'co_habilitacao', titulo: 'Código', render: l => <a className="sg-codigo" href={rota('habilitacoes', l.co_habilitacao)}>{l.co_habilitacao}</a> },
        { campo: 'no_habilitacao', titulo: 'Habilitação', render: l => <a href={rota('habilitacoes', l.co_habilitacao)}>{l.no_habilitacao}</a> },
        { campo: 'procedimentos', titulo: 'Procedimentos exigem', num: true }, { campo: 'incrementos', titulo: 'Com incremento', num: true }]}/>}
    </BuscaLista>
  </Secao>;
}
function DetalheHabilitacao({ codigo }) {
  const { dados: d, erro, carregando } = useDados(() => Q.habilitacao(codigo), codigo);
  const [escolhida, definirAba] = useState(null);
  const aba = escolhida || (d && !d.procedimentos.length && d.incrementos.length ? 'incrementos' : 'procedimentos');
  if (d && !d.base.length) return <div className="bi-panel-empty">A habilitação {codigo} não consta na tabela.</div>;
  return <Estado carregando={carregando} erro={erro}>{d && <>
    <div className="sg-proc-topo"><div><div className="sg-trilha"><a href={rota('habilitacoes')}>Habilitações</a></div>
      <h2 className="sg-proc-titulo"><span className="sg-codigo-grande">{codigo}</span> {d.base[0].no_habilitacao}</h2></div></div>
    <Abas rotulo="Habilitação" valor={aba} aoMudar={definirAba} opcoes={[['procedimentos', 'Procedimentos relacionados', d.procedimentos.length], ['incrementos', 'Incrementos', d.incrementos.length]]}/>
    {aba === 'procedimentos' ? <Secao titulo="Procedimentos relacionados" contagem={d.procedimentos.length} ajuda="Procedimentos que a tabela relaciona a esta habilitação, com o grupo de habilitação quando houver.">
      <Grade linhas={d.procedimentos} vazio="Nenhum procedimento relacionado." colunas={[
        { campo: 'co_procedimento', titulo: 'Código', render: l => <Codigo c={l.co_procedimento}/> }, { campo: 'no_procedimento', titulo: 'Procedimento' },
        { campo: 'g', titulo: 'Grupo de habilitação', render: l => l.nu_grupo_habilitacao ? <span title={l.ds_grupo_habilitacao}>{l.nu_grupo_habilitacao} {l.no_grupo_habilitacao || ''}</span> : '—' },
        { campo: 'instrumentos', titulo: 'Instrumento' }]}/>
    </Secao> : <Secao titulo="Incrementos" contagem={d.incrementos.length}
      ajuda="Percentual por componente e o valor do incremento sobre o valor tabelado. Informativo: o simulador não soma incrementos ao total.">
      <Grade linhas={d.incrementos} vazio="Esta habilitação não gera incremento." colunas={[
        { campo: 'co_procedimento', titulo: 'Código', render: l => <Codigo c={l.co_procedimento}/> }, { campo: 'no_procedimento', titulo: 'Procedimento' },
        ...colunasIncremento,
        { campo: 'v', titulo: 'Acréscimo (SH+SP / SA)', num: true, render: l => {
          const parte = (v, pct) => v != null && pct ? Math.round(v * pct / 10000) : 0;
          const hosp = parte(l.vl_sh, l.vl_percentual_sh) + parte(l.vl_sp, l.vl_percentual_sp), amb = parte(l.vl_sa, l.vl_percentual_sa);
          return [hosp && moeda(hosp), amb && 'SA ' + moeda(amb)].filter(Boolean).join(' · ') || '—'; } }]}/>
    </Secao>}
  </>}</Estado>;
}

// ---------------------------------------------------------------- TUSS
export function ConsultaTuss({ q }) {
  return <>
    <div className="sg-aviso">Equivalência de códigos não é garantia de equivalência de faturamento. Fonte: mapeamento TUSS × SIGTAP da ANS e do Ministério da Saúde
      (abril de 2017), sem atualização oficial posterior; códigos SIGTAP que não existem mais na competência vigente aparecem marcados.</div>
    <Secao titulo="Correspondência TUSS × SIGTAP" ajuda={'Graus: ' + Object.entries(GRAU_TUSS).map(([g, t]) => g + ' ' + t).join(' · ')}>
      <BuscaLista key={q} rotulo="Código TUSS, código SIGTAP ou termo" placeholder="Ex.: 30912040, 0406030014 ou angioplastia" inicial={q} fabrica={Q.tussBusca} chaveVazia
        textoVazio="Nenhuma correspondência para a busca." contagem={l => l.length.toLocaleString('pt-BR') + ' linha(s)' + (l.length === 2000 ? ' (primeiras 2.000; refine a busca)' : '')}>
        {lista => <Grade linhas={lista} colunas={[
          { campo: 'co_tuss', titulo: 'TUSS', render: l => <span className="sg-codigo">{l.co_tuss}</span> }, { campo: 'no_tuss', titulo: 'Termo TUSS' },
          { campo: 'co_procedimento', titulo: 'SIGTAP', render: l => !l.co_procedimento ? <span className="sg-sem">Sem correspondente</span>
            : l.vigente ? <Codigo c={l.co_procedimento}/> : <span className="sg-codigo" title="Código do mapeamento que não existe na competência vigente">{formatarCodigo(l.co_procedimento)}</span> },
          { campo: 'no_procedimento', titulo: 'Procedimento SIGTAP', render: l => <>{l.no_procedimento || '—'}{l.co_procedimento && !l.vigente && <> <Etiqueta tom="atencao">Fora da competência vigente</Etiqueta></>}</> },
          { campo: 'grau', titulo: 'Grau de equivalência', render: textoGrau }]}/>}
      </BuscaLista>
    </Secao>
  </>;
}
