import React, { useEffect, useState } from 'react';
import { abrirDados, analisarEstudo } from './data.js';
import { ESTUDOS } from './estudos.js';
import { PAGINAS_APS, InicioAPS } from './estudo-aps.jsx';
import { PAGINAS_MAC, InicioMAC, NavDetalheMAC, DETALHES_MAC, ABAS_PAGINA } from './estudo-mac.jsx';
import { useAlturaLivre } from './altura-livre.js';
import { CabecalhoPagina, FiltrosPainel, PaginasSidebar } from './painel-ui.jsx';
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
    'especialidades': 'Produção por especialidade e procedimento', 'reprocessamentos': 'AIHs rejeitadas e reapresentadas, por mês da alta'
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
  if (pagina === 'taxa-de-evolucao') return { ano: ultimo(opcoes.ano) };
  if (pagina === 'comparativo') return { anoA: ultimo(opcoes.anoA), anoB: ultimo(opcoes.ano) };
  return {};
}

export function PainelEstudo({ tipo, estudo, subtela }) {
  const cfg = ESTUDOS[tipo], def = ESTUDO[tipo];
  const ibge = estudo.ibge;
  const pagina = !subtela ? def.primeira : subtela;
  const [fonte, setFonte] = useState(null), [resultado, setResultado] = useState(null), [erro, setErro] = useState(''), [progresso, status] = useState('Iniciando…'), [vez, repetir] = useState(0);
  // Aba interna da página (CNES, Comparativo, Taxa de evolução): vem do 5º trecho da URL e muda sem recarregar a página.
  const [abaEscolhida, setAbaEscolhida] = useState(() => location.hash.split('/')[4]);
  useAlturaLivre(pagina, abaEscolhida, resultado);
  const [filtros, setFiltros] = useState(cfg.inicial), [pronto, setPronto] = useState(''), [ocupado, ocupadoEm] = useState(false);
  // Filtros que produziram o resultado em tela: enquanto diferem dos atuais, os gráficos estão carregando (não redesenham nem animam).
  const [filtrosDoResultado, definirFiltrosDoResultado] = useState(null);
  const entrada = pagina === 'inicio' ? ['Início', null, 'inicio', [], def.fontesInicio] : def.paginas[pagina];
  const campos = entrada?.[3] || [];
  // Página que usa os dados de outro estudo do mesmo município (ex.: CNES da APS = CNES do MAC): entrada[6] diz qual.
  const dadosDe = entrada?.[6] || tipo, cfgDados = ESTUDOS[dadosDe];
  const opcoes = fonte?.opcoes || {};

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
  // Filtro composto de estabelecimentos: guarda só os estabelecimentos (marcar um tipo marca todos os seus estabelecimentos).
  const mudarLista = (chave, lista) => setFiltros(f => {
    if (chave !== 'unidades') return { ...f, [chave]: lista };
    if (dadosDe === 'mac') { sincronizados.unidades = lista; sincronizados.tipoUnidade = []; }
    return { ...f, unidades: lista, ...('tipoUnidade' in f ? { tipoUnidade: [] } : {}) };
  });
  const limpar = () => { setFiltros(f => ({ ...cfgDados.inicial, ...padroes(dadosDe, pagina, opcoes) })); sincronizados.unidades = []; sincronizados.tipoUnidade = []; };
  const opcoesDe = c => opcoes[c[3] || c[0]] || [];
  // Campos 'cruzado' vêm do clique nos gráficos: aparecem como filtro aplicado, mas não no painel de filtros. c[4] formata o texto do filtro.
  const painel = campos.filter(c => c[2] !== 'cruzado' && c[2] !== 'fixo');
  // Campos 'fixo' (seleção única e obrigatória, escolhida em botões na própria página) não viram filtro aplicado nem saem do chip.
  const ativos = campos.filter(c => c[2] !== 'fixo' && c[2] !== 'obrigatorio').flatMap(c => (filtros[c[0]] || []).map(id => ({ chave: c[0], id, unico: c[2] === 'unico',
    titulo: (c[2] === 'cruzado' ? c[1] + ': ' : '') + (opcoesDe(c).find(x => x[0] === id)?.[1] || (c[4] ? c[4](id) : id)) })));
  const falha = <div role="alert">Falha ao abrir o painel: {erro} <button onClick={() => { setFonte(null); setResultado(null); setErro(''); repetir(v => v + 1); }}>Tentar novamente</button></div>;
  const dadosPaginaPronta = resultado && pronto === pagina;
  const carregando = !!dadosPaginaPronta && filtrosDoResultado !== filtros;

  if (erro) return <article className="bi">{falha}</article>;
  if (!entrada) return <article className="bi"><div role="alert">Página não encontrada neste estudo.</div></article>;
  if (!fonte) return <article className="bi"><p role="status">{progresso}</p></article>;
  if (pagina === 'inicio') return <article className="bi">{dadosPaginaPronta ? (tipo === 'mac' ? <InicioMAC dados={resultado} estudo={estudo} paginas={listaPaginas('mac').filter(([r]) => r !== 'inicio')}/> : <InicioAPS dados={resultado} estudo={estudo} paginas={listaPaginas('aps').filter(([r]) => r !== 'inicio')}/>) : <p role="status">Carregando…</p>}</article>;
  const [titulo, Pagina, , , fontes] = entrada;
  const abasDaPagina = ABAS_PAGINA[pagina];
  const aba = abasDaPagina ? (abasDaPagina.some(a => a[0] === abaEscolhida) ? abaEscolhida : abasDaPagina[0][0]) : undefined;
  const base = '#/' + tipo + '/' + estudo.id + '/';
  const mudarAba = id => { setAbaEscolhida(id); history.replaceState(null, '', base + pagina + '/' + id); };
  const props = { dados: resultado, filtros, setFiltros, mudar, cruzar, opcoes, estudo, paginas: todasPaginas(tipo), aba, mudarAba };
  const paginasMenu = listaPaginas(tipo).filter(([rota]) => rota !== 'inicio').map(([rota, t]) => ABAS_PAGINA[rota]
    // Página com abas internas: dropdown com uma entrada por aba (na própria página troca a aba sem recarregar).
    ? { chave: rota, titulo: t, filhos: ABAS_PAGINA[rota].map(([id, rotulo]) => ({ chave: id, titulo: rotulo, href: base + rota + '/' + id, atual: rota === pagina && id === aba, aoClicar: rota === pagina ? () => mudarAba(id) : undefined })) }
    : { chave: rota, titulo: t, href: base + rota, atual: rota === pagina });
  // MAC: as quatro tabelas de detalhe ficam num dropdown "Detalhe" do menu lateral.
  if (tipo === 'mac') paginasMenu.push({ chave: 'detalhe', titulo: 'Detalhe', filhos: DETALHES_MAC.map(rota => ({ chave: rota, titulo: PAGINAS_MAC[rota][0], href: '#/mac/' + estudo.id + '/' + rota, atual: rota === pagina })) });
  return <article className="bi">
    <CabecalhoPagina eyebrow={RESUMOS[tipo]?.[pagina] || titulo} titulo={titulo} subtitulo={estudo.titulo + ' · ' + estudo.uf}/>
    {<FiltrosPainel campos={painel} filtros={filtros} opcoesDe={opcoesDe} mudarLista={mudarLista} ativos={ativos} limpar={limpar}
      escolher={(c, id, ev) => c[2] === 'obrigatorio' ? setFiltros(f => ({ ...f, [c[0]]: [id] })) : c[2] === 'unico' ? mudar(c[0], id, true) : cruzar(c[0], id, { multiplo: ev.ctrlKey || ev.metaKey })}
      remover={x => mudar(x.chave, x.id, x.unico)} menu={<PaginasSidebar itens={paginasMenu} aria={'Páginas do ' + def.rotulo.toLowerCase()}/>}/>}
    {tipo === 'mac' && DETALHES_MAC.includes(pagina) && <NavDetalheMAC estudo={estudo} atual={pagina}/>}
    {!dadosPaginaPronta && Pagina && entrada[2] ? <p role="status">Calculando indicadores…</p>
      : <div className="bi-conteudo" aria-busy={ocupado || carregando}><CarregandoGraficos.Provider value={carregando}><Pagina {...props}/></CarregandoGraficos.Provider>
        <p className="bi-credit">Fonte dos dados: {fontes}. Elaboração e metodologia: GIS – Gestão Inteligente em Saúde LTDA.</p></div>}
  </article>;
}
