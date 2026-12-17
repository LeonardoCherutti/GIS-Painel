import React, { useEffect, useState } from 'react';
import { Modal } from './estudo-ui.jsx';

// Botão (só ícone) do rodapé das telas: abre o período de abrangência de cada fonte do painel e explica a defasagem da competência CNES.
// Os períodos saem dos próprios Parquets do município (consultas abaixo), então mostram o que de fato está carregado.
// Só entram as fontes que o painel usa. Cada fonte é [nome, consulta | 'manifesto', observação]; a consulta devolve { ini, fim } (AAAAMM ou AAAA-MM) e, opcionalmente, { extra }.
const periodo = (tabela, coluna, onde = '') => `SELECT CAST(MIN(${coluna}) AS VARCHAR) AS ini, CAST(MAX(${coluna}) AS VARCHAR) AS fim FROM ${tabela}${onde ? ' WHERE ' + onde : ''}`;
const periodoMac = (tabela, coluna) => `SELECT strftime(MIN(${coluna}), '%Y-%m') AS ini, strftime(MAX(${coluna}), '%Y-%m') AS fim FROM ${tabela}`;

const FONTES = {
  mon: [
    ['CNES', periodo('dim_competencia', 'competencia', 'tem_cnes'), 'Cadastro de estabelecimentos, equipes e profissionais, uma foto por competência.'],
    ['Relatórios APS (repasses)', periodo('fato_aps_plano', 'parcela'), 'Parcelas de repasse da Atenção Primária; cada parcela é calculada com uma competência CNES anterior (ver abaixo).'],
    ['SIAPS (produção APS)', periodo('fato_aps_producao', 'competencia'), 'Produção da Atenção Primária; os meses mais recentes podem ser preliminares.'],
    ['FNS (repasses)', periodo('fato_fns_repasse', 'competencia'), 'Repasses do Fundo Nacional de Saúde ao município.'],
    ['DATASUS · SIA', periodo('fato_sia', 'competencia'), 'Produção ambulatorial.'],
    ['DATASUS · SIH', periodo('fato_sih', 'competencia'), 'Internações hospitalares.']
  ],
  aps: [
    ['CNES', periodo('fato_cnes_equipe', 'competencia_cnes'), 'Equipes e profissionais da Atenção Primária na competência CNES carregada.'],
    ['Relatórios APS (repasses)', periodo('fato_aps_plano', 'parcela'), 'Parcelas de repasse da Atenção Primária; cada parcela é calculada com uma competência CNES anterior (ver abaixo).'],
    ['SIAPS (produção APS)', periodo('fato_aps_producao', 'competencia'), 'Produção da Atenção Primária; os meses mais recentes podem ser preliminares.'],
    ['FNS (repasses)', periodo('fato_fns_repasse', 'competencia'), 'Repasses do Fundo Nacional de Saúde ao município.'],
  ],
  mac: [
    ['CNES', 'manifesto', 'Cadastro da rede (leitos, estrutura, habilitações): um único instantâneo, sem série mensal.'],
    ['DATASUS · SIA', periodoMac('sia', 'MVM'), 'Produção ambulatorial.'],
    ['DATASUS · SIH', periodoMac('sih', '"Competência"'), 'Internações hospitalares.']
  ]
};
// Última parcela do Relatório APS e a competência CNES com que foi calculada (nos painéis que têm o repasse).
const CONSULTA_GAP = "SELECT CAST(MAX(parcela) AS VARCHAR) AS parcela, CAST(MAX(competencia_cnes) FILTER (WHERE ultima_parcela) AS VARCHAR) AS cnes FROM fato_aps_plano";

const dig = v => String(v ?? '').replace(/\D/g, '');
// "202610" ou "2026-10" → "10/2026".
export const mesAnoTexto = v => { const d = dig(v); return d.length >= 6 ? `${d.slice(4, 6)}/${d.slice(0, 4)}` : ''; };
const meses = v => { const d = dig(v); return d.length >= 6 ? Number(d.slice(0, 4)) * 12 + Number(d.slice(4, 6)) : null; };
const textoPeriodo = periodo => !mesAnoTexto(periodo?.fim) ? 'Sem dado' : mesAnoTexto(periodo.ini) === mesAnoTexto(periodo.fim) ? mesAnoTexto(periodo.fim) : `${mesAnoTexto(periodo.ini)} a ${mesAnoTexto(periodo.fim)}`;

function ConteudoFontes({ fonte, tipo }) {
  const cnesManifesto = fonte.manifesto?.fontes?.cnes;
  const [estado, definir] = useState({ carregando: true, linhas: [], gap: null });
  useEffect(() => {
    let ativo = true;
    const rodar = async sql => { try { return (await fonte.con.executar({ sql, parametros: [] }))[0] || null; } catch { return null; } };
    (async () => {
      const linhas = [];
      for (const [nome, sql, obs] of FONTES[tipo]) {
        // 'manifesto': a competência não está nas colunas dos Parquets; o envio ao R2 a grava no manifesto (fontes.cnes).
        const valor = sql === 'manifesto' ? (cnesManifesto ? { ini: cnesManifesto, fim: cnesManifesto } : null) : sql ? await rodar(sql) : null;
        linhas.push({ nome, obs, valor });
      }
      const gap = tipo === 'mac' ? null : await rodar(CONSULTA_GAP);
      if (ativo) definir({ carregando: false, linhas, gap });
    })();
    return () => { ativo = false; };
  }, [fonte, tipo, cnesManifesto]);
  const { carregando, linhas, gap } = estado;
  const cnes = linhas.find(l => l.nome === 'CNES')?.valor;
  const defasagem = gap && meses(gap.parcela) != null && meses(gap.cnes) != null ? meses(gap.parcela) - meses(gap.cnes) : null;
  return <div className="bi-info-fontes">
    {carregando ? <p role="status">Consultando os períodos…</p> : <div className="bi-table-scroll"><table>
      <thead><tr><th>Fonte</th><th>Período de abrangência</th><th>Observação</th></tr></thead>
      <tbody>{linhas.map(l => <tr key={l.nome}><td>{l.nome}</td><td>{l.valor || l.nome !== 'CNES' || tipo !== 'mac' ? textoPeriodo(l.valor) : 'Não informada no envio ao R2'}</td><td>{l.obs}</td></tr>)}</tbody></table></div>}
    <h3>Defasagem da competência CNES</h3>
    {tipo === 'mac' ? <TextoMac cnes={cnes} linhas={linhas} carregando={carregando}/> : <>
    <p>O Ministério não calcula o repasse da Atenção Primária, nem confere a produção enviada, com o CNES do próprio mês. Cada parcela de repasse usa o cadastro de uma
      competência CNES anterior (a “competência CNES” da parcela), e a validação da produção das equipes e dos profissionais também é feita contra o cadastro dessa referência,
      que fica para trás da competência mais recente do CNES.</p>
    {!carregando && defasagem != null && <p className="bi-info-destaque">Neste município: a parcela {mesAnoTexto(gap.parcela)}, a mais recente, foi calculada com o CNES de {mesAnoTexto(gap.cnes)}
      {defasagem > 0 ? ` (defasagem de ${defasagem} ${defasagem === 1 ? 'mês' : 'meses'})` : ''}{cnes && mesAnoTexto(cnes.fim) ? `; o CNES mais recente carregado é o de ${mesAnoTexto(cnes.fim)}` : ''}.</p>}
    <p>Na prática, o que muda no CNES hoje (abrir ou encerrar equipe, vincular ou desligar profissional, ajustar carga horária ou CBO) só chega ao repasse e à validação da produção
      depois dessa defasagem. Por isso:</p>
    <ul>
      <li>comparar as equipes ativas no CNES de hoje com as equipes pagas na última parcela mostra uma diferença que pode ser só defasagem, e não erro de cadastro;</li>
      <li>uma correção já feita no CNES ainda pode aparecer como pendência no repasse ou na produção até a competência de referência alcançá-la;</li>
      <li>ao analisar uma parcela, use a competência CNES que ela informa, e não a mais recente.</li>
    </ul></>}
  </div>;
}

// MAC: o cadastro CNES é um instantâneo único, e a produção (SIA/SIH) pode ir além dele.
function TextoMac({ cnes, linhas, carregando }) {
  if (carregando) return null;
  const producao = ['DATASUS · SIA', 'DATASUS · SIH'].map(n => linhas.find(l => l.nome === n)?.valor?.fim).filter(Boolean);
  const ultima = producao.length ? producao.reduce((a, b) => meses(a) >= meses(b) ? a : b) : null;
  const cnesTexto = cnes && mesAnoTexto(cnes.fim);
  const gap = cnesTexto && ultima ? meses(ultima) - meses(cnes.fim) : null;
  return <>
    <p>{cnesTexto ? <>O cadastro CNES deste estudo é o instantâneo da competência <strong>{cnesTexto}</strong>.</> : <>A competência do cadastro CNES deste estudo não foi informada no envio ao R2: reenvie o estudo pelo Pipeline para que ela apareça aqui.</>}{' '}
      Leitos, estrutura, habilitações, serviços e a lista de estabelecimentos refletem essa competência, e não a de cada mês da produção.</p>
    {gap != null && gap > 0 && <p className="bi-info-destaque">A produção vai até {mesAnoTexto(ultima)}, {gap} {gap === 1 ? 'mês' : 'meses'} depois do CNES usado; mudanças cadastrais posteriores a {cnesTexto} não aparecem neste painel.</p>}
    <p>Ao cruzar produção e cadastro (por exemplo, produção de um estabelecimento ou CBO que mudou depois dessa competência), considere que o cadastro pode estar defasado em relação ao mês da produção.</p>
  </>;
}

export function BotaoInfoFontes({ fonte, tipo }) {
  const [aberto, abrir] = useState(false);
  if (!fonte || !FONTES[tipo]) return null;
  return <>
    <button type="button" className="bi-info-botao" aria-label="Fontes de dados: períodos e defasagem do CNES" title="Fontes de dados: períodos e defasagem do CNES" onClick={() => abrir(true)}>
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
    </button>
    {aberto && <Modal titulo="Fontes de dados e períodos" aoFechar={() => abrir(false)} classe="bi-modal-info"><ConteudoFontes fonte={fonte} tipo={tipo}/></Modal>}
  </>;
}
