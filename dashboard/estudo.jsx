import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { abrirDados, analisarEstudo } from './data.js';
import { ESTUDOS } from './estudos.js';
import { PAGINAS_APS, InicioAPS } from './estudo-aps.jsx';
import { PAGINAS_MAC, InicioMAC } from './estudo-mac.jsx';
import { AcoesTopo, Menu } from './ui.jsx';
import { CarregandoGraficos } from './graficos.jsx';

// Casca dos estudos APS e MAC: abre os dados do município, aplica os segmentadores de cada página e desenha a página escolhida.
const ESTUDO = {
  aps: { rotulo: 'Estudo APS', paginas: PAGINAS_APS, primeira: 'inicio', fontesInicio: 'SIAPS, CNES, SIA/SIH e Relatório APS' },
  mac: { rotulo: 'Estudo MAC', paginas: PAGINAS_MAC, primeira: 'inicio', fontesInicio: 'SIA/SIH e CNES (DATASUS)' }
};
const todasPaginas = tipo => [['inicio', 'Início'], ...Object.entries(ESTUDO[tipo].paginas).map(([rota, v]) => [rota, v[5] || v[0]])];
// Menu e Início mostram só as páginas de entrada: as tabelas de detalhe abrem pelo Detalhe e a visão por mês de faturamento abre pela própria tela de defasagem.
// Resumo do que cada tela analisa (aparece acima do título; o título já diz o nome da tela).
const RESUMOS = {
  aps: {
    'inicio': 'Panorama do município na Atenção Primária', 'visao-geral': 'Cobertura, situação e fragilidades da APS em um só quadro',
    'cobertura-e-equipes': 'Equipes credenciadas, cobertura e pagamento', 'rede-e-profissionais': 'Estabelecimentos, equipes e vínculos dos profissionais',
    'producao-da-aps': 'Atendimentos realizados pelas equipes da APS', 'produtividade': 'Atendimentos realizados frente ao esperado por carga horária',
    'cnes': 'Estabelecimentos, leitos e profissionais cadastrados', 'procedimentos-da-aps': 'Procedimentos realizados na Atenção Primária',
    'vinculo-e-qualidade': 'Classificação do vínculo e qualidade da APS', 'producao-ambulatorial': 'Produção ambulatorial na Atenção Primária',
    'media-e-alta-complexidade': 'Teto, produção e repasses de média e alta complexidade', 'fragilidades': 'Pontos frágeis da APS pelas regras do estudo'
  },
  mac: {
    'inicio': 'Panorama do município em média e alta complexidade', 'cnes': 'Estabelecimentos, leitos e profissionais cadastrados',
    'faturamento': 'Quanto o município fatura no ambulatório e nas internações', 'faturamento-e-saida': 'Tempo entre a alta e o faturamento das internações',
    'saida-e-faturamento': 'Tempo entre a alta e o faturamento das internações', 'producao-ambulatorial': 'Atendimentos ambulatoriais, origem do paciente e resultados das categorias profissionais',
    'internacoes': 'Internações por caráter, leito, complexidade e situação da AIH', 'producao-hospitalar': 'Produção hospitalar por procedimento e estabelecimento',
    'comparativo': 'Comparação lado a lado entre estabelecimentos e anos', 'taxa-de-evolucao': 'Evolução da produção ao longo dos anos',
    'especialidades': 'Produção por especialidade e procedimento', 'reprocessamentos': 'AIHs rejeitadas e reapresentadas, por mês da alta',
    'detalhe': 'Registros detalhados das bases do SIH e SIA'
  }
};
const OCULTAS = new Set(['detalhe-sih', 'detalhe-sia', 'servicos-profissionais', 'reprocessamentos-aih', 'saida-e-faturamento']);
const listaPaginas = tipo => todasPaginas(tipo).filter(([rota]) => !OCULTAS.has(rota));

// Estabelecimento e Tipo de unidade são sincronizados entre as páginas do MAC.
let sincronizados = { chave: '', unidades: [], tipoUnidade: [] };

// Seleções iniciais: os segmentadores de seleção obrigatória começam no último período com dado (as seleções salvas do template eram do arquivo de exemplo).
function padroes(tipo, pagina, opcoes) {
  const ultimo = lista => lista?.length ? [lista.at(-1)[0]] : [];
  if (tipo === 'aps' && pagina === 'produtividade') return { categoriaProd: ultimo(opcoes.categoriaProd).length ? [opcoes.categoriaProd[0][0]] : [] };
  if (tipo !== 'mac') return {};
  if (pagina === 'faturamento-e-saida') { const u = opcoes.ultimoFat?.[0]; return u?.[0] ? { anoFat: [u[0]], mesFat: [u[1]] } : {}; }
  if (pagina === 'saida-e-faturamento') { const u = opcoes.ultimoSaida?.[0]; return u?.[0] ? { anoSaida: [u[0]], mesSaida: [u[1]] } : {}; }
  if (pagina === 'especialidades') return { ano: ultimo(opcoes.anoEsp) };
  return {};
}

function PaginasEstudo({ tipo, estudo, pagina }) {
  const [aberto, setAberto] = useState(false), botao = useRef(null);
  useEffect(() => {
    if (!aberto) return;
    const fechar = e => { if (e.key === 'Escape') { setAberto(false); botao.current?.focus(); } };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', fechar);
    return () => { document.body.style.overflow = overflow; document.removeEventListener('keydown', fechar); };
  }, [aberto]);
  return <>
    <button ref={botao} className="bi-page-grid-button" type="button" aria-label="Abrir páginas do relatório" title="Páginas do relatório" aria-expanded={aberto} onClick={() => setAberto(true)}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="5" height="5" rx="1"/><rect x="9.5" y="3" width="5" height="5" rx="1"/><rect x="16" y="3" width="5" height="5" rx="1"/><rect x="3" y="9.5" width="5" height="5" rx="1"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/><rect x="16" y="9.5" width="5" height="5" rx="1"/><rect x="3" y="16" width="5" height="5" rx="1"/><rect x="9.5" y="16" width="5" height="5" rx="1"/><rect x="16" y="16" width="5" height="5" rx="1"/></svg>
    </button>
    {aberto && createPortal(<div className="bi-page-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setAberto(false); }}>
      <section className="bi-page-modal" role="dialog" aria-modal="true" aria-labelledby="bi-page-modal-title">
        <div className="bi-page-modal-head"><h2 id="bi-page-modal-title">Páginas do relatório</h2></div>
        <nav className="bi-page-modal-grid" aria-label={'Páginas do ' + ESTUDO[tipo].rotulo.toLowerCase()}>
          {listaPaginas(tipo).map(([rota, titulo]) => <a key={rota} className={'bi-inicio-tile bi-page-modal-tile' + (rota === pagina ? ' atual' : '')} aria-current={rota === pagina ? 'page' : undefined}
            href={'#/' + tipo + '/' + estudo.id + '/' + rota} onClick={() => setAberto(false)}>{titulo}</a>)}
        </nav>
      </section>
    </div>, document.body)}
  </>;
}

export function PainelEstudo({ tipo, estudo, subtela }) {
  const cfg = ESTUDOS[tipo], def = ESTUDO[tipo];
  const ibge = estudo.ibge;
  const pagina = !subtela ? def.primeira : subtela;
  const [fonte, setFonte] = useState(null), [resultado, setResultado] = useState(null), [erro, setErro] = useState(''), [progresso, status] = useState('Iniciando…'), [vez, repetir] = useState(0);
  const [filtros, setFiltros] = useState(cfg.inicial), [pronto, setPronto] = useState(''), [ocupado, ocupadoEm] = useState(false), [filtrosAbertos, abrirFiltros] = useState(false);
  // Filtros que produziram o resultado em tela: enquanto diferem dos atuais, os gráficos estão carregando (não redesenham nem animam).
  const [filtrosDoResultado, definirFiltrosDoResultado] = useState(null);
  const controles = useRef(null);
  const entrada = pagina === 'inicio' ? ['Início', null, 'inicio', [], def.fontesInicio] : def.paginas[pagina];
  const campos = entrada?.[3] || [];
  // Página que usa os dados de outro estudo do mesmo município (ex.: CNES da APS = CNES do MAC): entrada[6] diz qual.
  const dadosDe = entrada?.[6] || tipo, cfgDados = ESTUDOS[dadosDe];
  const opcoes = fonte?.opcoes || {};

  useEffect(() => {
    if (!filtrosAbertos) return;
    const fora = ev => { if (!controles.current?.contains(ev.target) && !ev.target.closest?.('.bi-abrir-filtros')) abrirFiltros(false); };
    const tecla = ev => { if (ev.key === 'Escape') { abrirFiltros(false); document.querySelector('.bi-abrir-filtros')?.focus(); } };
    document.addEventListener('pointerdown', fora); document.addEventListener('keydown', tecla);
    return () => { document.removeEventListener('pointerdown', fora); document.removeEventListener('keydown', tecla); };
  }, [filtrosAbertos]);
  useEffect(() => {
    const ctrl = new AbortController(); setErro('');
    abrirDados(dadosDe, ibge, ctrl.signal, status).then(setFonte).catch(e => { if (!ctrl.signal.aborted) setErro(e.message || String(e)); });
    return () => { ctrl.abort(); setFonte(null); setResultado(null); };
  }, [vez, ibge, dadosDe]);
  // Ao abrir a página: segmentadores sincronizados vêm da página anterior, os demais voltam ao início (cada página tem os seus).
  useEffect(() => {
    if (!fonte) return;
    if (sincronizados.chave !== dadosDe + estudo.id) sincronizados = { chave: dadosDe + estudo.id, unidades: [], tipoUnidade: [] };
    const sync = dadosDe === 'mac' && campos.some(c => c[0] === 'unidades') ? { unidades: sincronizados.unidades, tipoUnidade: sincronizados.tipoUnidade } : {};
    setFiltros({ ...cfgDados.inicial, ...sync, ...padroes(dadosDe, pagina, opcoes) });
    setResultado(null); setPronto(pagina);
  }, [fonte, pagina]);
  useEffect(() => {
    if (!fonte || pronto !== pagina || !entrada?.[2]) return;
    let ativo = true; ocupadoEm(true);
    const pedidos = filtros;
    analisarEstudo(fonte.con, dadosDe, entrada[2], pedidos).then(r => { if (ativo) { setResultado(r); definirFiltrosDoResultado(pedidos); ocupadoEm(false); } })
      .catch(e => { if (ativo) { setErro(e.message || String(e)); ocupadoEm(false); } });
    return () => { ativo = false; };
  }, [fonte, filtros, pagina, pronto]);

  const mudar = (chave, id, unico) => setFiltros(f => {
    const atual = f[chave], proximo = unico ? (atual.includes(id) ? [] : [id]) : atual.includes(id) ? atual.filter(x => x !== id) : [...atual, id];
    if (dadosDe === 'mac' && (chave === 'unidades' || chave === 'tipoUnidade')) sincronizados[chave] = proximo;
    return { ...f, [chave]: proximo };
  });
  // Filtro cruzado (clique nos gráficos): clique simples seleciona só o item (ou desfaz, se já era o único); Ctrl/Cmd soma ou retira da seleção.
  const cruzar = (chave, id, { multiplo } = {}) => setFiltros(f => {
    const atual = f[chave] || [];
    const proximo = multiplo ? (atual.includes(id) ? atual.filter(x => x !== id) : [...atual, id]) : atual.length === 1 && atual[0] === id ? [] : [id];
    return { ...f, [chave]: proximo };
  });
  const limpar = () => { setFiltros(f => ({ ...cfgDados.inicial, ...padroes(dadosDe, pagina, opcoes) })); sincronizados.unidades = []; sincronizados.tipoUnidade = []; abrirFiltros(false); };
  const opcoesDe = c => opcoes[c[3] || c[0]] || [];
  // Campos 'cruzado' vêm do clique nos gráficos: aparecem como filtro aplicado, mas não no painel de filtros. c[4] formata o texto do filtro.
  const painel = campos.filter(c => c[2] !== 'cruzado' && c[2] !== 'fixo');
  // Campos 'fixo' (seleção única e obrigatória, escolhida em botões na própria página) não viram filtro aplicado nem saem do chip.
  const ativos = campos.filter(c => c[2] !== 'fixo').flatMap(c => (filtros[c[0]] || []).map(id => ({ chave: c[0], id, unico: c[2] === 'unico',
    titulo: (c[2] === 'cruzado' ? c[1] + ': ' : '') + (opcoesDe(c).find(x => x[0] === id)?.[1] || (c[4] ? c[4](id) : id)) })));
  const falha = <div role="alert">Falha ao abrir o painel: {erro} <button onClick={() => { setFonte(null); setResultado(null); setErro(''); repetir(v => v + 1); }}>Tentar novamente</button></div>;
  const dadosPaginaPronta = resultado && pronto === pagina;
  const carregando = !!dadosPaginaPronta && filtrosDoResultado !== filtros;

  if (erro) return <article className="bi">{falha}</article>;
  if (!entrada) return <article className="bi"><div role="alert">Página não encontrada neste estudo.</div></article>;
  if (!fonte) return <article className="bi"><p role="status">{progresso}</p></article>;
  if (pagina === 'inicio') return <article className="bi">{dadosPaginaPronta ? (tipo === 'mac' ? <InicioMAC dados={resultado} estudo={estudo} paginas={listaPaginas('mac').filter(([r]) => r !== 'inicio')}/> : <InicioAPS dados={resultado} estudo={estudo} paginas={listaPaginas('aps').filter(([r]) => r !== 'inicio')}/>) : <p role="status">Carregando…</p>}</article>;
  const [titulo, Pagina, , , fontes] = entrada;
  const props = { dados: resultado, filtros, setFiltros, mudar, cruzar, opcoes, estudo, paginas: todasPaginas(tipo) };
  return <article className="bi">
    <div className="bi-heading">
      <div><div className="eyebrow">{def.rotulo} · {RESUMOS[tipo]?.[pagina] || titulo}</div><h1>{titulo}</h1><p>{estudo.titulo} · {estudo.uf}</p></div>
      <div className="bi-links">
    <AcoesTopo>{painel.length > 0 && <button className="bi-abrir-filtros btn" aria-label={filtrosAbertos ? 'Fechar filtros' : 'Abrir filtros'} title="Filtros" aria-expanded={filtrosAbertos} aria-controls="filtros-do-painel" onClick={() => abrirFiltros(a => !a)}>
        <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 5h16l-6.5 7.5V19l-3 1v-7.5L4 5Z"/></svg></button>}<PaginasEstudo tipo={tipo} estudo={estudo} pagina={pagina}/></AcoesTopo>
    {campos.length > 0 && <div className="bi-controles" ref={controles}>
      {ativos.length > 0 && <div className="bi-chips">{ativos.map(x => <button key={x.chave + x.id} aria-label={'Remover filtro ' + x.titulo} onClick={() => mudar(x.chave, x.id, x.unico)}>{x.titulo} ×</button>)}
        <button className="bi-limpar" onClick={limpar}>Remover filtros</button></div>}
      {filtrosAbertos && <aside className="bi-filtros" id="filtros-do-painel" aria-label="Filtros">
        <div className="bi-filtros-cabecalho"><h2>Filtros</h2><button aria-label="Fechar filtros" onClick={() => abrirFiltros(false)}>×</button></div>
        <p className="bi-dica">Ctrl+clique soma opções; o clique simples escolhe só uma.</p>
        {painel.map(c => <div className="bi-campo" key={c[0]}><span>{c[1]}</span>
          <Menu titulo={filtros[c[0]].length ? (c[2] === 'unico' ? opcoesDe(c).find(x => x[0] === filtros[c[0]][0])?.[1] ?? filtros[c[0]][0] : filtros[c[0]].length + ' selecionado(s)') : 'Todos'}>
            {opcoesDe(c).map(([id, texto]) => <label key={id}><input type={c[2] === 'unico' ? 'radio' : 'checkbox'} name={c[0]} checked={filtros[c[0]].includes(id)}
              onChange={() => { if (c[2] === 'unico') mudar(c[0], id, true); }}
              onClick={ev => { if (c[2] === 'unico') { if (filtros[c[0]].includes(id)) mudar(c[0], id, true); } else cruzar(c[0], id, { multiplo: ev.ctrlKey || ev.metaKey }); }}/>{texto}</label>)}
          </Menu></div>)}
        <button className="bi-limpar-modal" onClick={limpar}>Limpar filtros</button>
      </aside>}
    </div>}
    </div>
    </div>
    {!dadosPaginaPronta && Pagina && entrada[2] ? <p role="status">Calculando indicadores…</p>
      : <div aria-busy={ocupado || carregando}><CarregandoGraficos.Provider value={carregando}><Pagina {...props}/></CarregandoGraficos.Provider>
        <p className="bi-credit">Fonte dos dados: {fontes}. Elaboração e metodologia: GIS – Gestão Inteligente em Saúde LTDA.</p></div>}
  </article>;
}
