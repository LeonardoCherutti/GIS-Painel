// Página inicial do módulo SIGTAP: competência vigente, busca geral (procedimento, CID, TUSS, OPME) e acesso às ferramentas.
import React from 'react';
import { BuscaComSugestoes, rota, useSigtap, Fonte } from './ui.jsx';
import { buscaGeral } from './consultas.js';
import { formatarCodigo, formatarCid, formatarCompetencia, moeda } from './regras.js';

const valores = p => [p.vl_sh + p.vl_sp > 0 && 'SH+SP ' + moeda(p.vl_sh + p.vl_sp), p.vl_sa > 0 && 'SA ' + moeda(p.vl_sa)].filter(Boolean).join(' · ') || 'Sem valor na tabela';

export function sugestoesGerais(d) {
  return [
    { grupo: 'Procedimentos', itens: d.procedimentos.map(p => ({ id: 'p' + p.co_procedimento, href: rota('procedimento', p.co_procedimento),
      titulo: formatarCodigo(p.co_procedimento) + ' · ' + p.no_procedimento, detalhe: valores(p) })) },
    { grupo: 'CID-10', itens: d.cids.map(c => ({ id: 'c' + c.co_cid, href: rota('cid', c.co_cid), titulo: formatarCid(c.co_cid) + ' · ' + c.no_cid,
      detalhe: c.procedimentos ? c.procedimentos + ' procedimento(s) com este CID na lista' : 'Nenhum procedimento restringe a este CID' })) },
    { grupo: 'OPME', itens: d.opmes.map(o => ({ id: 'o' + o.co_procedimento, href: rota('opme', o.co_procedimento),
      titulo: formatarCodigo(o.co_procedimento) + ' · ' + o.no_procedimento, detalhe: 'SH ' + moeda(o.vl_sh) + ' · SA ' + moeda(o.vl_sa) })) },
    { grupo: 'TUSS', itens: d.tuss.map(t => ({ id: 't' + t.co_tuss, href: rota('tuss') + '?q=' + t.co_tuss, titulo: t.co_tuss + ' · ' + (t.no_tuss || ''),
      detalhe: t.correspondencias ? t.correspondencias + ' código(s) SIGTAP correspondente(s)' : 'Sem correspondente SIGTAP no mapeamento' })) }
  ];
}

export function Inicio({ telas }) {
  const { versao } = useSigtap();
  return <section className="bi-inicio sg-inicio">
    <div className="bi-inicio-head">
      <div className="eyebrow">Ferramenta · Tabela Unificada do SUS</div>
      <h1>Tabela SIGTAP <span>consulta e simulação</span></h1>
      <p>Competência vigente <b className="sg-competencia">{formatarCompetencia(versao?.competencia)}</b>
        {versao?.arquivo && <> · {versao.arquivo}</>} · procedimentos, valores, OPME, CID, CBO, habilitações e TUSS</p>
    </div>
    <div className="sg-inicio-busca">
      <BuscaComSugestoes rotulo="Busca geral na Tabela SIGTAP" autoFocus placeholder="Código SIGTAP, procedimento, CID, código TUSS ou OPME"
        buscar={buscaGeral} sugestoes={sugestoesGerais}
        aoEnviar={t => { if (t) location.hash = rota('procedimentos') + '?q=' + encodeURIComponent(t); }}/>
      <p className="sg-ajuda">Ex.: 04.06.03.001-4, angioplastia, I20.0, 30912040, cateter balão. Enter abre a consulta de procedimentos com o texto.</p>
    </div>
    <nav className="bi-inicio-grid sg-inicio-grid" aria-label="Ferramentas do SIGTAP">
      {telas.map(([r, titulo, resumo]) => <a key={r} className="bi-inicio-tile sg-tile" href={rota(r)}>
        <strong>{titulo}</strong><span>{resumo}</span></a>)}
    </nav>
    <Fonte classe="bi-inicio-credit"/>
  </section>;
}
