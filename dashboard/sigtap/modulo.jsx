// Módulo SIGTAP: consulta e simulação de faturamento a partir da Tabela Unificada do SIGTAP (competência vigente).
// Rotas: #/sigtap[/<tela>[/<parâmetro>…]]. O catálogo monta este componente uma vez; a navegação entre telas é interna (hashchange),
// para o pacote do simulador não se perder ao consultar outra tela.
import React, { useEffect, useMemo, useState } from 'react';
import { abrirDados } from '../data.js';
import { CabecalhoPagina, PaginasSidebar } from '../painel-ui.jsx';
import { AcoesTopo } from '../ui.jsx';
import { Contexto, rota, Fonte } from './ui.jsx';
import { formatarCompetencia } from './regras.js';
import { versao as consultaVersao } from './consultas.js';
import { Inicio } from './inicio.jsx';
import { Procedimentos, Procedimento, Grupos } from './telas-procedimentos.jsx';
import { ConsultaCid, ConsultaOpme, Compatibilidade, ConsultaCbo, ConsultaHabilitacao, ConsultaTuss } from './telas-consultas.jsx';
import { Simulador } from './simulador.jsx';

export const ESCOPO = 'nacional';
// [rota, título do menu, resumo (eyebrow), componente]
export const TELAS = [
  ['simulador', 'Simulador de faturamento', 'Pacote do procedimento principal com OPME, na AIH ou na APAC', Simulador],
  ['procedimentos', 'Consulta de procedimentos', 'Busca por código ou descrição, com filtros da tabela', Procedimentos],
  ['grupos', 'Navegação por grupos', 'Grupo › subgrupo › forma de organização › procedimento', Grupos],
  ['cid', 'Procedimentos por CID', 'Procedimentos que aceitam o CID-10 informado', ConsultaCid],
  ['opme', 'Consulta de OPME', 'Órteses, próteses e materiais especiais e os procedimentos que os aceitam', ConsultaOpme],
  ['compatibilidade', 'Compatibilidade entre procedimentos', 'Procedimentos relacionados a um procedimento principal', Compatibilidade],
  ['cbo', 'Consulta de CBO', 'Ocupações e os procedimentos que podem realizar', ConsultaCbo],
  ['habilitacoes', 'Habilitações e incrementos', 'Habilitações exigidas e incrementos financeiros', ConsultaHabilitacao],
  ['tuss', 'Correspondência TUSS', 'Mapeamento TUSS × SIGTAP (ANS/Ministério da Saúde)', ConsultaTuss]
];
const ROTA_DETALHE = ['procedimento', 'Detalhamento do procedimento', 'Ficha completa do procedimento na tabela', Procedimento];

const lerRota = () => {
  const [caminho, busca = ''] = location.hash.split('?');
  const partes = caminho.split('/').slice(2).map(p => { try { return decodeURIComponent(p); } catch { return p; } });
  return { tela: partes[0] || 'inicio', params: partes.slice(1), q: new URLSearchParams(busca).get('q') || '' };
};

export function ModuloSigtap() {
  const [onde, definirOnde] = useState(lerRota);
  const [fonte, definirFonte] = useState(null), [versao, definirVersao] = useState(null), [erro, definirErro] = useState(''), [progresso, definirProgresso] = useState('Iniciando…');
  const [vez, repetir] = useState(0);
  // Pacote do simulador fica aqui: sobrevive à navegação para outras telas do módulo.
  const [pacote, definirPacote] = useState({ codigo: null, instrumento: null, selecao: {} });

  useEffect(() => {
    const mudou = () => { definirOnde(lerRota()); scrollTo(0, 0); };
    addEventListener('hashchange', mudou);
    return () => removeEventListener('hashchange', mudou);
  }, []);
  useEffect(() => {
    const ctrl = new AbortController(); definirErro('');
    abrirDados('sigtap', ESCOPO, ctrl.signal, definirProgresso)
      .then(async f => { const [v] = await f.con.executar(consultaVersao()); definirVersao(v || null); definirFonte(f); })
      .catch(e => { if (!ctrl.signal.aborted) definirErro(e.message || String(e)); });
    return () => ctrl.abort();
  }, [vez]);

  const entrada = onde.tela === 'inicio' ? null : onde.tela === 'procedimento' ? ROTA_DETALHE : TELAS.find(t => t[0] === onde.tela);
  const menu = useMemo(() => [
    ...TELAS.map(([r, t]) => ({ chave: r, titulo: t, href: rota(r), atual: onde.tela === r }))], [onde.tela]);
  const contexto = useMemo(() => ({ fonte, versao, pacote, definirPacote }), [fonte, versao, pacote]);
  const competencia = versao ? 'Competência ' + formatarCompetencia(versao.competencia) : '';

  if (erro) return <article className="bi sg"><div role="alert" className="sg-estado sg-erro">Não foi possível abrir a Tabela SIGTAP: {erro}{' '}
    <button className="btn" onClick={() => { definirFonte(null); definirErro(''); repetir(v => v + 1); }}>Tentar novamente</button></div></article>;
  if (!fonte) return <article className="bi sg"><p role="status" className="sg-estado">{progresso}</p></article>;
  const menuLateral = <AcoesTopo><PaginasSidebar itens={menu} aria="Telas do módulo SIGTAP"/></AcoesTopo>;
  if (!entrada && onde.tela !== 'inicio') return <article className="bi sg">{menuLateral}<div role="alert" className="sg-estado">Tela não encontrada. <a href={rota()}>Voltar ao início do SIGTAP</a></div></article>;

  return <Contexto.Provider value={contexto}>
    <article className="bi sg">
      {menuLateral}
      {onde.tela === 'inicio' ? <Inicio telas={TELAS}/> : <>
        <CabecalhoPagina eyebrow={entrada[2]} titulo={entrada[1]} subtitulo={<>Tabela SIGTAP · <b className="sg-competencia">{competencia}</b></>}/>
        <div className="bi-conteudo">{React.createElement(entrada[3], { key: onde.tela + '/' + onde.params.join('/') + '?' + onde.q, params: onde.params, q: onde.q })}</div>
        <Fonte/>
      </>}
    </article>
  </Contexto.Provider>;
}
