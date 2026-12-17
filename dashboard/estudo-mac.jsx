import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Grafico, fmt, compactarTextoMoeda } from './graficos.jsx';
import { Cartoes, Tabela } from './ui.jsx';
import { Abas, Hierarquia, Arvore, percentual, agregadoDoCaminho, trilhaNoFiltro, n, moeda, num, um, dividir, G, cruzamento, QtdOuValor } from './estudo-ui.jsx';
import { TabelaAvancada } from './tabela-avancada.jsx';
import { Navbar } from './navbar.jsx';
import { CartaoEstabelecimento } from './cartao-estabelecimento.jsx';
import { MESES, rotuloMes } from './modelo-mac.js';

// Estudo MAC: 17 páginas. Medidas e regras: ver modelo-mac.js.

// Hierarquia (drill-down) com a mesma alternância: quantidade (qtd) ou valor.
function HierarquiaQtdValor({ titulo, subtitulo, linhas, inicial = 'qtd', ...resto }) {
  const [medida, definirMedida] = useState(inicial), porValor = medida === 'valor';
  return <Hierarquia {...resto} titulo={titulo + (porValor ? ' (valor)' : ' (quantidade)')} subtitulo={subtitulo} linhas={linhas} unidade={porValor ? 'moeda' : ''} medidaId={medida}
    medida={ag => porValor ? ag.valor : ag.qtd} dica={ag => [porValor ? 'Quantidade de AIH   ' + fmt(ag.qtd) : 'Valor total   ' + fmt(ag.valor, 'moeda')]}
    controle={<button type="button" onClick={() => definirMedida(porValor ? 'qtd' : 'valor')}>{porValor ? 'Ver quantidade' : 'Ver valor'}</button>}/>;
}
const folha = (filtros, cruzar, chave) => ({ aoFolha: (x, o) => cruzar(chave, x.id ?? x.nome, o), selecionados: filtros[chave] });
const plano = (linhas, dica) => linhas.map(x => ({ nome: x.nome, valor: num(x.valor), dica: dica?.(x) }));

// Eixo do tempo (bookmarks Amb_VerMensal/Anual e Hos_GrafMensal/Anual): anual por padrão; "Ver mensal" abre os meses dos anos escolhidos.
// Anos: clique escolhe um ano; Ctrl/Cmd+clique soma ou retira anos. Trocar a visão desfaz o período clicado nos gráficos.
// embutido: devolve só o botão e os anos (botão primeiro), para a página colocá-los na sua própria linha de ações.
function Periodo({ filtros, setFiltros, opcoes, embutido }) {
  const mensal = filtros.gran === 'mes';
  const anos = (opcoes.ano || []).map(x => x[0]);
  const alternar = () => setFiltros(f => f.gran === 'mes' ? { ...f, gran: 'ano', ano: [], periodoSel: [] }
    : { ...f, gran: 'mes', ano: f.ano.length ? f.ano : anos.slice(-1), periodoSel: [] });
  const escolher = (ano, ev) => setFiltros(f => {
    const atual = f.ano, varios = ev.ctrlKey || ev.metaKey;
    const proximo = varios ? (atual.includes(ano) ? atual.filter(a => a !== ano) : [...atual, ano].sort()) : atual.length === 1 && atual[0] === ano ? [] : [ano];
    return { ...f, ano: proximo, periodoSel: [] };
  });
  const botao = <button type="button" className="btn bi-ver-periodo" onClick={alternar}>{mensal ? 'Ver anual' : 'Ver mensal'}</button>;
  // Sempre no DOM: os anos deslizam para fora do botão (ou de volta para dentro dele) ao alternar a visão.
  const botoesAno = <div className={'bi-anos bi-anos-slide' + (embutido ? '' : ' bi-anos-esq') + (mensal ? ' aberto' : '')} data-filtro={mensal ? 'ano' : undefined} role="group" aria-label="Anos exibidos (Ctrl+clique para escolher vários)" title="Ctrl+clique para escolher vários anos" aria-hidden={!mensal} inert={mensal ? undefined : ''}>
    {anos.map(a => <button key={a} type="button" className={'btn' + (filtros.ano.includes(a) ? ' atual' : '')} aria-pressed={filtros.ano.includes(a)} onClick={ev => escolher(a, ev)}>{a}</button>)}</div>;
  if (embutido) return <>{botao}{botoesAno}</>;
  return <div className="bi-periodo-barra">{botoesAno}{botao}</div>;
}
const diasDoPeriodo = chave => chave.length === 4 ? (Number(chave) % 4 === 0 && (Number(chave) % 100 !== 0 || Number(chave) % 400 === 0) ? 366 : 365) : new Date(Number(chave.slice(0, 4)), Number(chave.slice(5, 7)), 0).getDate();
const rotuloPeriodo = chave => chave.length === 4 ? chave : rotuloMes(chave);

export function InicioMAC({ dados: e, estudo, paginas }) {
  const r = um(e.resumo);
  return <section className="bi-inicio">
    <div className="bi-inicio-head"><div>
      <div className="eyebrow">Estudo técnico</div>
      <h1>Estudo MAC <span>{estudo.titulo}/{estudo.uf}</span></h1>
      <p>IBGE {estudo.ibge} · {n(r.estabelecimentos)} estabelecimentos · SIA de {r.sia_ini ? rotuloMes(r.sia_ini) : '—'} a {r.sia_fim ? rotuloMes(r.sia_fim) : '—'} · SIH de {r.sih_ini ? rotuloMes(r.sih_ini) : '—'} a {r.sih_fim ? rotuloMes(r.sih_fim) : '—'}</p>
    </div></div>
    <nav className="bi-inicio-grid" aria-label="Páginas do estudo">
      {paginas.map(([rota, titulo]) => <a className="bi-inicio-tile" key={rota} href={'#/mac/' + estudo.id + '/' + rota}>{titulo}</a>)}
    </nav>
    <div className="bi-inicio-detalhe"><h2>Tabelas de detalhe</h2><nav aria-label="Tabelas de detalhe">
      {DETALHES_MAC.map(rota => <a key={rota} href={'#/mac/' + estudo.id + '/' + rota}>{PAGINAS_MAC[rota][0]}</a>)}</nav></div>
    <p className="bi-inicio-credit">Fontes: SIA/SUS, SIH/SUS e CNES (DATASUS). Elaboração e metodologia: GIS – Gestão Inteligente em Saúde LTDA.</p>
  </section>;
}

const arvoreCNES = (titulo, subtitulo, linhas, rotulos, rotuloRaiz) =>
  <Arvore titulo={titulo} subtitulo={subtitulo} linhas={linhas.map(x => ({ ...x, valor: Number(x.valor) }))} niveis={rotulos.map((_, i) => 'n' + (i + 1))} rotulos={rotulos} rotuloRaiz={rotuloRaiz}
    texto={(ag, total) => n(ag.valor) + '  ·  ' + percentual(ag.valor, total)}/>;

// Abas internas de cada página: o menu lateral as lista como dropdown e a aba atual vai na URL (#/mac/<id>/<página>/<aba>). A primeira é a padrão.
export const ABAS_PAGINA = {
  'cnes': [['leitos', 'Leitos'], ['instalacoes', 'Instalações'], ['convenios', 'Convênios'], ['servicos', 'Serviços e classificações'], ['especialidades', 'Especialidades'], ['habilitacoes', 'Habilitações']],
  'comparativo': [['amb', 'Ambulatorial'], ['int', 'Internações'], ['diaria', 'Valor médio da diária'], ['perm', 'Média de permanência'], ['evo', 'História']],
  'taxa-de-evolucao': [['diaria', 'Valor médio da diária (mês a mês)'], ['sia', 'Faturamento ambulatorial (mês a mês)'], ['sih', 'Faturamento hospitalar (mês a mês)'], ['yoy', 'Valor médio da diária (ano a ano)']]
};
const abaAtual = (aba, pagina) => ABAS_PAGINA[pagina].some(a => a[0] === aba) ? aba : ABAS_PAGINA[pagina][0][0];

// Especialidades do CNES: lista em colunas lado a lado (rola na horizontal se não couber), com o número de estabelecimentos de cada uma
// e um botão que filtra a tela só pelos estabelecimentos que a têm (Ctrl/Cmd+clique restringe aos que têm todas as escolhidas).
// Com filtro ativo, a lista mostra só as especialidades desses estabelecimentos e os contadores contam só eles.
function ListaEspecialidades({ linhas, filtros, cruzar }) {
  const caixa = useRef(null), [porColuna, definirPorColuna] = useState(10);
  useLayoutEffect(() => {
    const ajustar = () => definirPorColuna(Math.max(4, Math.floor(caixa.current.clientHeight / 46)));
    ajustar();
    const obs = new ResizeObserver(ajustar); obs.observe(caixa.current);
    return () => obs.disconnect();
  }, []);
  const escolhidas = filtros.especialidadeSel || [];
  return <div className="bi-esp-lista" ref={caixa} style={{ '--linhas': porColuna }}>
    {linhas.map(x => { const ativa = escolhidas.includes(x.especialidade); return <div key={x.especialidade} className={'bi-esp-item' + (ativa ? ' ativa' : '')}>
      <span className="bi-esp-nome" title={x.especialidade}>{x.especialidade}</span>
      <span className="bi-esp-conta" title="Estabelecimentos com esta especialidade">{n(x.estabelecimentos)}</span>
      <button type="button" aria-pressed={ativa} aria-label={'Filtrar estabelecimentos com ' + x.especialidade} title={ativa ? 'Remover o filtro' : 'Mostrar só os estabelecimentos com esta especialidade (Ctrl+clique: com todas as escolhidas)'}
        onClick={ev => cruzar('especialidadeSel', x.especialidade, { multiplo: ev.ctrlKey || ev.metaKey })}>
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 5h16l-6.5 7.5V19l-3-1.8v-4.7z"/></svg></button>
    </div>; })}
  </div>;
}

export function CNESMAC({ dados: e, filtros, cruzar, aba: abaUrl, mudarAba: definirAba }) {
  const aba = abaAtual(abaUrl, 'cnes');
  const abas = ABAS_PAGINA.cnes;
  return <>
    <Abas rotulo="Cadastro CNES" opcoes={abas} valor={aba} aoMudar={definirAba}/>
    {aba === 'leitos' && <section className="bi-box"><h2>Leitos</h2><Tabela colunas={[['leito', 'Leito'], ['existentes', 'Existentes', n], ['sus', 'SUS', n]]} linhas={e.leitos}/></section>}
    {aba === 'instalacoes' && arvoreCNES('Instalação', 'Contagem de estruturas. Clique num item para detalhar o próximo nível.', e.estrutura, ['Setor', 'Instalação'], 'Estruturas')}
    {aba === 'convenios' && arvoreCNES('Convênios', 'Contagem de hospitais. Clique num item para detalhar o próximo nível.', e.convenios, ['Convênio', 'Tipo de atendimento'], 'Hospitais')}
    {aba === 'servicos' && arvoreCNES('Serviços', 'Contagem de serviços. Clique num item para detalhar o próximo nível.', e.servicos, ['Prestação', 'Município', 'Nome fantasia', 'Serviço', 'Classificação'], 'Serviços')}
    {aba === 'especialidades' && <section className="bi-box"><h2>Especialidades</h2><ListaEspecialidades linhas={e.especialidades} filtros={filtros} cruzar={cruzar}/></section>}
    {aba === 'habilitacoes' && <section className="bi-box"><h2>Habilitações</h2>
      <TabelaAvancada nome="Habilitações" colunas={[['codigo', 'Código'], ['descricao', 'Descrição'], ['leitos', 'Leitos SUS'], ['portaria', 'Portaria'], ['data', 'Data Portaria']]} linhas={e.habilitacoes}/></section>}
  </>;
}

// Faturamento: cartões agrupados (geral, ambulatorial, hospitalar) e o ano em botões na página.
const GrupoCartoes = ({ titulo, itens }) => <section className="bi-grupo-cartoes"><h2>{titulo}</h2><Cartoes classe="bi-cards-auto" itens={itens}/></section>;
// Faturamento: três caixas (total, ambulatorial, hospitalar). Em cada uma, os anos à esquerda e, separados por uma linha, os valores à direita
// (título em cima, valor grande, descrição embaixo). O ano é um só filtro da página: Ctrl/Cmd+clique soma anos.
function CaixaFaturamento({ titulo, classe = '', filtros, cruzar, opcoes, valores }) {
  const atual = filtros.ano || [];
  return <fieldset className={'bi-fat-caixa ' + classe}><legend>{titulo}</legend>
    <div className="bi-fat-anos" data-filtro="ano" role="group" aria-label="Ano" title="Ctrl+clique soma anos">
      {(opcoes.ano || []).map(([id, texto]) => <button key={id} type="button" className={atual.includes(id) ? 'atual' : ''} aria-pressed={atual.includes(id)}
        onClick={ev => cruzar('ano', id, { multiplo: ev.ctrlKey || ev.metaKey })}>{texto}</button>)}
    </div>
    <div className="bi-fat-valores">{valores.map(([rotulo, valor, descricao]) => <div className="bi-fat-valor" key={rotulo}>
      <h3>{rotulo}</h3><strong>{compactarTextoMoeda(valor) ?? '(Em branco)'}</strong><p>{descricao}</p></div>)}</div>
  </fieldset>;
}
export function FaturamentoMAC({ dados: e, filtros, cruzar, opcoes }) {
  const c = um(e.cartoes), caixa = { filtros, cruzar, opcoes };
  return <div className="bi-fat">
    <CaixaFaturamento {...caixa} titulo="Faturamento total" classe="total" valores={[
      ['Produção total', n(c.producao), 'Quantidade total de procedimentos realizados nos atendimentos ambulatoriais e internações'],
      ['Valor total', moeda(c.valor), 'Valor total da produção ambulatorial e hospitalar no período selecionado']]}/>
    <CaixaFaturamento {...caixa} titulo="Faturamento ambulatorial" classe="ambulatorial" valores={[
      ['Atendimentos', n(c.atendimentos), 'Registros do SIA (uma linha do arquivo PA = um atendimento), sem os grupos de promoção e prevenção, finalidade diagnóstica e ações complementares'],
      ['Faturamento SIA', moeda(c.fat_sia), 'Faturamento ambulatorial total no período selecionado']]}/>
    <CaixaFaturamento {...caixa} titulo="Faturamento hospitalar" classe="hospitalar" valores={[
      ['AIHs', n(c.aih), 'Quantidade total de internações hospitalares SUS no período selecionado'],
      ['Faturamento SIH', moeda(c.fat_sih), 'Valor total das AIHs no período selecionado'],
      ['Valor dos serviços profissionais', moeda(c.profissional), 'Fração do faturamento das AIHs referente aos serviços profissionais no período selecionado'],
      ['Valor dos serviços hospitalares', moeda(c.val_sh), 'Fração do faturamento das AIHs referente aos serviços hospitalares no período selecionado'],
      ['Atos na internação', n(c.secundarios), 'Quantidade de procedimentos secundários, OPMEs e procedimentos especiais nas internações do período selecionado']]}/>
  </div>;
}

// Grupo de botões de um filtro da página. unico: clique escolhe um item e outro clique no mesmo desfaz; senão Ctrl/Cmd+clique soma itens.
function BotoesFiltro({ rotulo, rotuloAria, itens, filtros, chave, cruzar, unico = true, obrigatorio = false, aoEscolher }) {
  const atual = filtros[chave] || [];
  return <div className="bi-filtro-botoes">{rotulo && <span className="bi-filtro-rotulo">{rotulo}</span>}
    <div className="bi-anos" data-filtro={chave} role="group" aria-label={rotulo || rotuloAria}>
      {itens.map(([id, texto]) => <button key={id} type="button" className={'btn' + (atual.includes(id) ? ' atual' : '')} aria-pressed={atual.includes(id)}
        onClick={ev => { if (obrigatorio && atual.includes(id)) return; cruzar(chave, id, { multiplo: !unico && !obrigatorio && (ev.ctrlKey || ev.metaKey) }); aoEscolher?.(id); }}>{texto}</button>)}
    </div></div>;
}

// Faturamento e Saída / Saída e Faturamento: AIH por mês (de saída ou de faturamento), com as dicas de média de AIH, permanência e diária.
// O ano e o mês escolhidos ficam em botões na própria página; os demais filtros (caráter, CIDs sensíveis à APS etc.) ficam no painel de filtros.
function ColunasAIH({ e, tituloEixo, estudo, inverter, explicacao, filtros, cruzar, opcoes, chaves, rotuloEixo }) {
  const c = um(e.cartoes), palavra = rotuloEixo === 'saída' ? 'Alta' : 'Faturamento';
  const anos = (opcoes[chaves.ano] || []).map(x => x[0]);
  // Só oferece meses dentro do período do estudo: no primeiro e no último ano, ignora os meses fora da faixa dos dados.
  const [ini, fim] = chaves.limites.map(k => (opcoes[k] || [])[0]);
  const mesesDo = ano => MESES.map((m, i) => [String(i + 1), m]).filter(([id]) => !ano || !ini || !fim ||
    !((ano === ini[0] && Number(id) < Number(ini[1])) || (ano === fim[0] && Number(id) > Number(fim[1]))));
  const mesesValidos = mesesDo((filtros[chaves.ano] || [])[0]);
  // Troca de ano: se o mês escolhido não existe no novo ano, vai para o mais próximo que existe.
  const aoEscolherAno = ano => {
    const validos = mesesDo(ano).map(x => x[0]), mes = (filtros[chaves.mes] || [])[0];
    if (mes && validos.length && !validos.includes(mes)) cruzar(chaves.mes, Number(mes) < Number(validos[0]) ? validos[0] : validos[validos.length - 1]);
  };
  const linhas = e.serie.map(x => {
    const dicas = ['Valor médio de AIH   ' + fmt(dividir(x.valor, x.linhas), 'moeda'), 'Média de permanência   ' + fmt(dividir(x.dias, x.linhas), 'dec1'), 'Valor médio da diária   ' + fmt(dividir(x.valor, x.dias), 'moeda')];
    return { mes: x.mes, aih: Number(x.aih), valor: Number(x.valor), dicas };
  });
  return <>
    <div className="bi-explica-linha"><p className="bi-explica">{explicacao}</p><a className="btn" href={'#/mac/' + estudo.id + '/' + inverter}>Inverter lógica</a></div>
    <div className="bi-filtros-pagina bi-eixo-filtros">
      <div className="bi-eixo-palavra" style={{ fontSize: Math.min(2.4, 9 / (palavra.length * 0.6)) + 'rem' }}>{palavra}</div>
      <div className="bi-eixo-botoes">
        <BotoesFiltro itens={anos.map(a => [a, a])} filtros={filtros} chave={chaves.ano} cruzar={cruzar} obrigatorio aoEscolher={aoEscolherAno}/>
        <BotoesFiltro itens={mesesValidos} filtros={filtros} chave={chaves.mes} cruzar={cruzar} obrigatorio/>
      </div>
    </div>
    <div className="bi-grids bi-prop-aih">
      <div className="bi-aih-cartoes"><Cartoes classe="bi-cards-auto" itens={[['Total de internações', n(c.aih)]]}/><Cartoes classe="bi-cards-auto" itens={[['Valor total', moeda(c.valor)]]}/></div>
      <QtdOuValor titulo="AIHs" subtitulo={tituloEixo} info={false} forma="coluna" classe="bi-g-medio" legenda={false}
        qtd={linhas.map(x => ({ nome: rotuloMes(x.mes), valor: x.aih, dica: ['Valor Total AIH   ' + fmt(x.valor, 'moeda'), ...x.dicas] }))}
        valor={linhas.map(x => ({ nome: rotuloMes(x.mes), valor: x.valor, dica: x.dicas }))}/>
    </div>
  </>;
}
export const FaturamentoSaidaMAC = props => <ColunasAIH {...props} e={props.dados} inverter="saida-e-faturamento" rotuloEixo="faturamento" chaves={{ ano: 'anoFat', mes: 'mesFat', limites: ['primeiroFat', 'ultimoFat'] }}
  tituloEixo="Por mês de alta da internação, dentro do mês de faturamento escolhido."
  explicacao="A AIH é faturada (competência) depois que o paciente recebe alta. Escolha o ano e o mês de faturamento: os gráficos mostram em que mês de alta as internações faturadas naquele mês aconteceram. Quanto mais barras antes do mês escolhido, maior a defasagem entre a alta e o faturamento."/>;
export const SaidaFaturamentoMAC = props => <ColunasAIH {...props} e={props.dados} inverter="faturamento-e-saida" rotuloEixo="saída" chaves={{ ano: 'anoSaida', mes: 'mesSaida', limites: ['primeiroSaida', 'ultimoSaida'] }}
  tituloEixo="Por mês de faturamento (competência), dentro do mês de alta escolhido."
  explicacao="Visão inversa: escolha o ano e o mês de alta e veja em quais meses de faturamento as internações que tiveram alta naquele mês foram faturadas. Mostra quanto tempo as AIH de um mês levam para chegar ao faturamento."/>;

export function AmbulatorialMAC({ dados: e, filtros, setFiltros, opcoes, cruzar }) {
  const c = um(e.cartoes), sel = cruzamento(filtros, cruzar);
  const linhaFat = e.faturamento.flatMap(x => [{ id: x.mes, nome: rotuloPeriodo(x.mes), serie: 'Aprovado', valor: num(x.aprovado),
    dica: x.rejeitado == null ? undefined : ['% de valores rejeitados   ' + fmt(100 * Number(x.rejeitado) / Number(x.apresentado), 'taxa')] },
    { id: x.mes, nome: rotuloPeriodo(x.mes), serie: 'Não aprovado', valor: num(x.rejeitado) }]);
  const linhaQtd = e.procedimentos.flatMap(x => [{ id: x.mes, nome: rotuloPeriodo(x.mes), serie: 'Aprovado', valor: num(x.aprovado),
    dica: x.rejeitado == null ? undefined : ['% de procedimentos rejeitados   ' + fmt(100 * Number(x.rejeitado) / Number(x.apresentado), 'taxa')] },
    { id: x.mes, nome: rotuloPeriodo(x.mes), serie: 'Não aprovado', valor: num(x.rejeitado) }]);
  const cor = { 'Não aprovado': '#c4452d' };
  return <>
    <div className="bi-acoes-pagina bi-acoes-periodo">
      <Periodo embutido filtros={filtros} setFiltros={setFiltros} opcoes={opcoes}/>
      {(opcoes.docorig || []).length > 0 && <label className="bi-check" title="O BPA consolidado não informa CBO nem residência do paciente">
        <input type="checkbox" checked={(filtros.bpaC || []).length > 0} onChange={() => setFiltros(f => ({ ...f, bpaC: (f.bpaC || []).length ? [] : ['ignorar'] }))}/>Ignorar BPA consolidado</label>}
    </div>
    <Cartoes classe="bi-cards-auto" itens={[['Atendimentos ambulatoriais', n(c.atendimentos)], ['Procedimentos realizados', n(c.procedimentos)], ['Valor total ambulatorial', moeda(c.valor)]]}/>
    <div className="bi-grids">
      <div className="bi-full bi-grids bi-prop-5-2">
        <QtdOuValor titulo="Produção ambulatorial" subtitulo="Aprovado e não aprovado por período: faturamento (valor) ou procedimentos realizados (quantidade)." forma="linha" inicial="valor" classe="bi-g-medio" cor={cor} serie={{ area: true }}
          qtd={linhaQtd} valor={linhaFat} {...sel('periodoSel')}/>
        <QtdOuValor titulo="Procedimentos realizados - por gênero" tipo="rosca" classe="bi-g-medio" qtd={e.sexo.map(x => ({ id: x.nome, nome: x.nome, valor: Number(x.valor) }))}
          valor={e.sexo.map(x => ({ id: x.nome, nome: x.nome, valor: Number(x.faturamento) }))} {...sel('sexoSel')}/>
      </div>
      <div className="bi-full bi-grids bi-prop-2-3">
      <Hierarquia titulo="Origem do cidadão" subtitulo="Estado e município de residência dos pacientes atendidos." linhas={e.origem.map(x => ({ ...x, qtd: Number(x.qtd), valor: Number(x.valor) }))}
        {...trilhaNoFiltro(filtros, setFiltros, ['ufSel'])} niveis={['uf', 'municipio']} medida={ag => ag.qtd} dica={ag => ['Valor total dos atendimentos   ' + fmt(ag.valor, 'moeda')]} classe="bi-g-topo"
        idFolha={(nome, trilha) => trilha[0] + '|' + nome} {...folha(filtros, cruzar, 'municipioSel')}/>
      <QtdOuValor titulo="Ambulatorial por CBO" subtitulo="Categorias profissionais com mais registros (quantidade) ou maior faturamento (valor) no período." forma="barra" classe="bi-g-topo" legenda={false}
        qtd={plano(e.cboQtd.map(x => ({ nome: x.nome, valor: x.qtd })))} valor={plano(e.cboValor)} {...sel('cboSel')}/>
      </div>
      <Hierarquia titulo="Ranking quantitativo por procedimento" subtitulo="Grupo › Subgrupo › Procedimento." linhas={e.procedimentoHierarquia.map(x => ({ ...x, qtd: Number(x.qtd), valor: Number(x.valor) }))}
        {...trilhaNoFiltro(filtros, setFiltros, ['siaGrupoSel', 'siaSubSel'])} niveis={['n1', 'n2', 'n3']} codigos={['c1', 'c2', 'c3']} medida={ag => ag.qtd} dica={ag => ['Faturamento   ' + fmt(ag.valor, 'moeda')]} classe="bi-g-topo" {...folha(filtros, cruzar, 'siaProcSel')}/>
      <Hierarquia titulo="Ranking valorativo por estabelecimento" subtitulo="Tipo de unidade › Estabelecimento." linhas={e.estabelecimentoHierarquia.map(x => ({ ...x, qtd: Number(x.qtd), valor: Number(x.valor) }))}
        {...trilhaNoFiltro(filtros, setFiltros, ['tipoSel'])} niveis={['n1', 'n2']} unidade="moeda" medida={ag => ag.valor} dica={ag => ['Atendimentos ambulatoriais   ' + fmt(ag.qtd)]} classe="bi-g-topo" {...folha(filtros, cruzar, 'estabSel')}/>
    </div>
  </>;
}

// Ocupação = diárias ÷ (leitos SUS do CNES × dias do período do eixo). Sem leitos no CNES, não há taxa.
const taxaOcupacao = (dias, chave, leitos) => dividir(dias, num(leitos) * diasDoPeriodo(chave));

export function InternacoesMAC({ dados: e, filtros, setFiltros, opcoes, cruzar }) {
  const c = um(e.cartoes), sel = cruzamento(filtros, cruzar);
  const aprovadas = new Map(e.aprovadas.map(x => [x.mes, x])), rejeitadas = new Map(e.rejeitadas.map(x => [x.mes, x]));
  const meses = [...new Set([...aprovadas.keys(), ...rejeitadas.keys()])].sort();
  const valor = meses.flatMap(m => {
    const a = aprovadas.get(m), r = rejeitadas.get(m);
    const pct = r ? 100 * (dividir(r.valor, a?.valor) ?? 0) : null;
    return [{ id: m, nome: rotuloPeriodo(m), serie: 'Aprovado', valor: num(a?.valor), dica: pct == null ? undefined : ['% Rejeição   ' + fmt(pct, 'taxa')] }, { id: m, nome: rotuloPeriodo(m), serie: 'Rejeitado', valor: num(r?.valor) }];
  });
  const qtd = meses.flatMap(m => {
    const a = aprovadas.get(m), r = rejeitadas.get(m), taxa = a ? taxaOcupacao(a.dias, m, um(e.leitosSus).leitos) : null;
    return [{ id: m, nome: rotuloPeriodo(m), serie: 'Aprovado', valor: num(a?.aih), dica: taxa == null ? undefined : ['Taxa de ocupação (%)   ' + fmt(100 * taxa, 'taxa')] }, { id: m, nome: rotuloPeriodo(m), serie: 'Rejeitado', valor: num(r?.aih) }];
  });
  const cor = { Rejeitado: '#c4452d' };
  const flat = (linhas, dica) => linhas.map(x => ({ nome: x.nome, valor: Number(x.qtd), dica: dica(x) }));
  return <>
    <div className="bi-acoes-pagina bi-acoes-periodo"><Periodo embutido filtros={filtros} setFiltros={setFiltros} opcoes={opcoes}/></div>
    <Cartoes classe="bi-cards-auto" itens={[['Internações', n(c.aih)], ['Faturamento hospitalar', moeda(c.valor)], ['Valor dos serviços hospitalares', moeda(c.val_sh)], ['Valor dos serviços profissionais', moeda(c.val_sp)]]}/>
    <div className="bi-grids">
      <div className="bi-full"><QtdOuValor titulo="AIHs" subtitulo="Aprovadas e rejeitadas por período: quantidade ou valor total." forma="linha" classe="bi-g-medio" cor={cor} serie={{ area: true }} qtd={qtd} valor={valor} {...sel('periodoSel')}/></div>
      <G titulo="Valor dos serviços profissionais" subtitulo="Honorários dos profissionais (VAL_SP das AIHs aprovadas)." forma="linha" unidade="moeda" classe="bi-g-medio" legenda={false} itens={e.aprovadas.map(x => ({ id: x.mes, nome: rotuloPeriodo(x.mes), valor: num(x.val_sp) }))} {...sel('periodoSel')}/>
      <G titulo="Valor dos serviços hospitalares" subtitulo="Diárias, taxas, materiais, medicamentos e exames simples (VAL_SH)." forma="linha" unidade="moeda" classe="bi-g-medio" legenda={false} itens={e.aprovadas.map(x => ({ id: x.mes, nome: rotuloPeriodo(x.mes), valor: num(x.val_sh) }))} {...sel('periodoSel')}/>
      <div className="bi-full bi-grids bi-prop-3-2">
      <HierarquiaQtdValor titulo="Procedimentos principais" subtitulo="Grupo › Sub-grupo › Procedimento principal das AIHs." linhas={e.hierarquia.map(x => ({ ...x, qtd: Number(x.qtd), valor: Number(x.valor) }))}
        {...trilhaNoFiltro(filtros, setFiltros, ['procGrupoSel', 'procSubSel'])} niveis={['n1', 'n2', 'n3']} codigos={['c1', 'c2', 'c3']} classe="bi-g-alto" {...folha(filtros, cruzar, 'procSel')}/>
      <G titulo="Ranking valorativo por estabelecimento" subtitulo="Valor total das AIHs por estabelecimento." forma="barra" unidade="moeda" classe="bi-g-alto" legenda={false}
        itens={e.estabelecimentos.map(x => ({ nome: x.nome, valor: Number(x.valor), dica: ['Quantidade de internações   ' + fmt(x.qtd)] }))} {...sel('estabSel')}/>
      </div>
    </div>
  </>;
}

export function HospitalarMAC({ dados: e, filtros, setFiltros, opcoes, cruzar }) {
  const c = um(e.cartoes), sel = cruzamento(filtros, cruzar);
  const mensal = campo => e.servicos.map(x => ({ id: x.mes, nome: rotuloPeriodo(x.mes), valor: num(x[campo]) }));
  return <>
    <div className="bi-acoes-pagina bi-acoes-periodo"><Periodo embutido filtros={filtros} setFiltros={setFiltros} opcoes={opcoes}/></div>
    <Cartoes classe="bi-cards-auto" itens={[['Procedimentos secundários', n(c.secundarios)], ['Valor dos serviços hospitalares', moeda(c.val_sh)], ['Valor dos serviços profissionais', moeda(c.val_sp)]]}/>
    <div className="bi-grids">
      <G titulo="Valor dos serviços profissionais" subtitulo="Honorários dos profissionais (VAL_SP das AIHs aprovadas)." forma="linha" unidade="moeda" classe="bi-g-medio" legenda={false} itens={mensal('val_sp')} {...sel('periodoSel')}/>
      <G titulo="Valor dos serviços hospitalares" subtitulo="Diárias, taxas, materiais, medicamentos e exames simples (VAL_SH)." forma="linha" unidade="moeda" classe="bi-g-medio" legenda={false} itens={mensal('val_sh')} {...sel('periodoSel')}/>
      <Hierarquia titulo="Procedimentos secundários" subtitulo="Quantidade realizada nas AIHs, exceto o procedimento principal. Grupo › Sub-grupo › Procedimento."
        linhas={e.secundarios.map(x => ({ ...x, valor: Number(x.valor) }))} {...trilhaNoFiltro(filtros, setFiltros, ['spGrupoSel', 'spSubSel'])} niveis={['n1', 'n2', 'n3']} classe="bi-g-alto bi-full" {...folha(filtros, cruzar, 'spProcSel')}/>
    </div>
  </>;
}

// Comparativo A × B. A = SIA_Comparativo e ✓ SIH_Comparativo; B = ✓ SIA e ✓ SIH (modelos distintos de estabelecimento).
// Comparativo A × B: A (verde) e B (azul-petróleo) lado a lado, com as barras espelhadas; ano de cada lado em botões e as telas em botões no rodapé.
const COR_A = { '': '#3a9d5d' }, COR_B = {};
export function ComparativoMAC({ dados: e, filtros, setFiltros, cruzar, opcoes, aba: abaUrl, mudarAba: definirAba }) {
  const aba = abaAtual(abaUrl, 'comparativo');
  const abas = ABAS_PAGINA.comparativo;
  const A = um(e.rotuloA), B = um(e.rotuloB);
  const lado = (contagem, nome, conteudo) => {
    const a = nome.endsWith('A'), chave = a ? 'anoA' : 'anoB', unidades = a ? 'unidadesA' : 'unidadesB';
    return <div className={'bi-comparativo-lado ' + (a ? 'lado-a' : 'lado-b')}>
      <CartaoEstabelecimento nome={nome} lado={a ? 'a' : 'b'} quantidade={contagem.n} pares={opcoes[a ? 'tiposA' : 'tiposB'] || []} valor={filtros[unidades] || []}
        aoMudar={lista => setFiltros(f => ({ ...f, [unidades]: lista, [a ? 'tipoUnidadeA' : 'tipoUnidadeB']: [] }))}/>
      <BotoesFiltro rotuloAria="Ano" itens={opcoes[a ? 'anoA' : 'ano'] || []} filtros={filtros} chave={chave} cruzar={cruzar}/>{conteudo}</div>;
  };
  const eA = { cor: COR_A, espelhado: true }, eB = { cor: COR_B };
  const hierA = e.hierA.map(x => ({ ...x, valor_total: Number(x.valor_total), dias: Number(x.dias), diarias: Number(x.diarias), aih: Number(x.aih), proc_rea: Number(x.proc_rea) }));
  const hierB = e.hierB.map(x => ({ ...x, valor_total: Number(x.valor_total), dias: Number(x.dias), aih: Number(x.aih), proc_rea: Number(x.proc_rea) }));
  const N = ['n1', 'n2', 'n3'];
  // Drill e clique nas barras filtram a tela: o caminho (grupo › subgrupo) é compartilhado pelos dois lados e o clique no procedimento filtra a história.
  const tri = trilhaNoFiltro(filtros, setFiltros, ['procGrupoSel', 'procSubSel']), triSia = trilhaNoFiltro(filtros, setFiltros, ['siaGrupoSel', 'siaSubSel']), cruz = folha(filtros, cruzar, 'procSel');
  const diaria = ag => dividir(ag.valor_total, ag.dias);
  const media = (ag, campo) => dividir(ag[campo], ag.aih);
  const doB = (caminho, medida) => { const ag = agregadoDoCaminho(hierB, N, caminho); return ag ? medida(ag) : null; };
  const doA = (caminho, medida) => { const ag = agregadoDoCaminho(hierA, N, caminho); return ag ? medida(ag) : null; };
  const evo = linhas => linhas.map(x => ({ nome: rotuloMes(x.mes), valor: dividir(x.valor_total, x.dias) }));
  const ambHierA = e.ambHierA.map(x => ({ ...x, qtd: Number(x.qtd), valor: Number(x.valor) })), ambHierB = e.ambHierB.map(x => ({ ...x, qtd: Number(x.qtd), valor: Number(x.valor) }));
  const dicaAmb = ag => ['Valor faturado   ' + fmt(ag.valor, 'moeda')], dicaInt = ag => ['Valor total   ' + fmt(ag.valor_total, 'moeda')];
  return <>
    <Abas rotulo="Tela do comparativo" opcoes={abas} valor={aba} aoMudar={definirAba}/>
    <div className="bi-comparativo bi-comparar">
      {aba === 'amb' && <>{lado(A, 'Estabelecimento A', <Hierarquia titulo="Total de atendimentos" semSubtitulo linhas={ambHierA} niveis={N} unidade="" medida={ag => ag.qtd} classe="bi-g-topo" {...eA} dica={dicaAmb} {...triSia}/>)}
        {lado(B, 'Estabelecimento B', <Hierarquia titulo="Total de atendimentos" semSubtitulo linhas={ambHierB} niveis={N} unidade="" medida={ag => ag.qtd} classe="bi-g-topo" {...eB} dica={dicaAmb} {...triSia}/>)}</>}
      {aba === 'int' && <>{lado(A, 'Estabelecimento A', <Hierarquia titulo="Total de internações" semSubtitulo linhas={hierA} niveis={N} unidade="" medida={ag => ag.aih} classe="bi-g-topo" {...eA} dica={dicaInt} {...tri} {...cruz}/>)}
        {lado(B, 'Estabelecimento B', <Hierarquia titulo="Total de internações" semSubtitulo linhas={hierB} niveis={N} unidade="" medida={ag => ag.aih} classe="bi-g-topo" {...eB} dica={dicaInt} {...tri} {...cruz}/>)}</>}
      {aba === 'diaria' && <>
        {lado(A, 'Estabelecimento A', <Hierarquia titulo="Valor médio da diária" semSubtitulo linhas={hierA} niveis={N} unidade="moeda" ordem="asc" medida={diaria} classe="bi-g-topo" {...eA} {...tri} {...cruz}
          dica={(ag, caminho) => ['Seu valor médio da diária   ' + fmt(doB(caminho, diaria), 'moeda'), 'Quantidade de AIHs deste grupo   ' + fmt(ag.proc_rea), 'Permanência (dias)   ' + fmt(ag.dias)]}/>)}
        {lado(B, 'Estabelecimento B', <Hierarquia titulo="Valor médio da diária" semSubtitulo linhas={hierB} niveis={N} unidade="moeda" ordem="asc" medida={diaria} classe="bi-g-topo" {...eB} {...tri} {...cruz}
          dica={ag => ['Permanência (dias)   ' + fmt(ag.dias)]}/>)}</>}
      {aba === 'perm' && <>
        {lado(A, 'Estabelecimento A', <Hierarquia titulo="Média de permanência" semSubtitulo linhas={hierA} niveis={N} unidade="dec1" medida={ag => media(ag, 'diarias')} classe="bi-g-topo" {...eA} {...tri} {...cruz}
          dica={(ag, caminho) => ['Média de permanência do seu hospital   ' + fmt(doB(caminho, g => media(g, 'dias')), 'dec1'), 'Total de internações   ' + fmt(ag.aih), 'Permanência total   ' + fmt(ag.dias)]}/>)}
        {lado(B, 'Estabelecimento B', <Hierarquia titulo="Média de permanência" semSubtitulo linhas={hierB} niveis={N} unidade="dec1" medida={ag => media(ag, 'dias')} classe="bi-g-topo" {...eB} {...tri} {...cruz}
          dica={ag => ['Permanência total   ' + fmt(ag.dias), 'Total de internações   ' + fmt(ag.aih)]}/>)}</>}
      {aba === 'evo' && <>{lado(A, 'Estabelecimento A', <G titulo="História · valor médio da diária" subtitulo="Por mês de faturamento." forma="linha" unidade="moeda" classe="bi-g-alto" legenda={false} serie={{ cor: { '': '#3a9d5d' } }} itens={evo(e.evoA)}/>)}
        {lado(B, 'Estabelecimento B', <G titulo="História · valor médio da diária" subtitulo="Por mês de faturamento." forma="linha" unidade="moeda" classe="bi-g-alto" legenda={false} itens={evo(e.evoB)}/>)}</>}
    </div>
  </>;
}

export function EvolucaoMAC({ dados: e, filtros, setFiltros, cruzar, opcoes, aba: abaUrl, mudarAba: definirAba }) {
  const aba = abaAtual(abaUrl, 'taxa-de-evolucao');
  const abas = ABAS_PAGINA['taxa-de-evolucao'];
  const anterior = chave => { const [a, m] = chave.split('-').map(Number); return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`; };
  const diariaDe = x => x ? dividir(x.valor, x.dias) : null;
  const mapa = linhas => new Map(linhas.map(x => [x.mes, x]));
  const dia = mapa(e.diaria), sia = mapa(e.sia);
  // Mês anterior sem linha = vazio; DIVIDE com denominador 0 devolve 0 (diária e SIA) ou vazio (faturamento SIH).
  // Textos das dicas: o valor usado em cada lado da comparação (mês atual e mês anterior).
  const textoDiaria = x => x ? `${fmt(diariaDe(x), 'moeda')}  (${fmt(Number(x.valor), 'moeda')} ÷ ${fmt(Number(x.dias))} diárias)` : 'sem dados';
  const textoValor = x => x ? fmt(num(x.valor), 'moeda') : 'sem dados';
  const mom = (m, valorDe, zero, texto) => {
    const meses = [...m.keys()].sort().filter(k => !anosSel.length || anosSel.includes(Number(k.slice(0, 4))));
    return meses.map(k => {
      const atual = valorDe(m.get(k)) ?? 0, ant = m.has(anterior(k)) ? valorDe(m.get(anterior(k))) : null;
      let v = null;
      if (ant != null) v = ant === 0 ? (zero ? 0 : null) : 100 * (atual - ant) / ant;
      return { nome: rotuloMes(k), valor: v, dica: [`${rotuloMes(k)}   ${texto(m.get(k))}`, `${rotuloMes(anterior(k))}   ${texto(m.get(anterior(k)))}`] };
    });
  };
  // Os dados trazem todos os anos: o 1º mês do MoM compara com dezembro do ano anterior e o YoY precisa do ano anterior ao escolhido.
  const anosSel = (filtros.ano || []).map(Number);
  const anosComDado = [...new Set(e.anoMes.map(x => Number(x.ano)))].sort((x, y) => x - y);
  // YoY: um único ano, comparado mês a mês com o ano anterior; o ano mais antigo não tem com o que comparar e fica de fora.
  const anosYoY = anosComDado.slice(1), anoYoY = anosSel.length === 1 && anosYoY.includes(anosSel[0]) ? anosSel[0] : anosYoY.at(-1);
  useEffect(() => {
    if (aba === 'yoy' && anoYoY != null && !(anosSel.length === 1 && anosSel[0] === anoYoY)) setFiltros(f => ({ ...f, ano: [String(anoYoY)] }));
  }, [aba, anoYoY, filtros.ano]);
  const yoy = MESES.map((nome, i) => {
    const doAno = ano => e.anoMes.find(x => Number(x.ano) === ano && Number(x.mes) === i + 1);
    const atual = doAno(anoYoY), ant = doAno(anoYoY - 1);
    if (!atual) return null;
    const a = diariaDe(atual), p = diariaDe(ant);
    return { nome, valor: p == null || a == null ? null : p === 0 ? 0 : 100 * (a - p) / p, dica: [`${nome} de ${anoYoY}   ${textoDiaria(atual)}`, `${nome} de ${anoYoY - 1}   ${textoDiaria(ant)}`] };
  }).filter(Boolean);
  // O seletor anual fica no cabeçalho do gráfico, à direita do título.
  const seletorAno = aba === 'yoy'
    ? <BotoesFiltro rotuloAria="Ano comparado com o anterior" itens={(opcoes.ano || []).filter(([id]) => anosYoY.includes(Number(id)))} filtros={{ ...filtros, ano: [String(anoYoY)] }} chave="ano" cruzar={cruzar} obrigatorio/>
    : <BotoesFiltro rotuloAria="Ano (Ctrl+clique soma anos)" itens={opcoes.ano || []} filtros={filtros} chave="ano" cruzar={cruzar} unico={false}/>;
  return <>
    <Abas rotulo="Tela da taxa de evolução" opcoes={abas} valor={aba} aoMudar={definirAba}/>
    {aba === 'diaria' && <G controle={seletorAno} titulo="Valor médio das diárias de internação - evolução em relação ao mês anterior (MoM%)" subtitulo="Linha tracejada: variação zero." forma="linha" unidade="taxa" classe="bi-g-topo bi-full" legenda={false} serie={{ linhaZero: true }}
      itens={mom(dia, x => diariaDe(x), true, textoDiaria)}/>}
    {aba === 'sia' && <G controle={seletorAno} titulo="Faturamento ambulatorial - evolução em relação ao mês anterior (MoM%)" subtitulo="Linha tracejada: variação zero." forma="linha" unidade="taxa" classe="bi-g-topo bi-full" legenda={false} serie={{ linhaZero: true }}
      itens={mom(sia, x => num(x.valor), true, textoValor)}/>}
    {aba === 'sih' && <G controle={seletorAno} titulo="Faturamento hospitalar - evolução em relação ao mês anterior (MoM%)" subtitulo="Linha tracejada: variação zero." forma="linha" unidade="taxa" classe="bi-g-topo bi-full" legenda={false} serie={{ linhaZero: true }}
      itens={mom(dia, x => num(x.valor), false, textoValor)}/>}
    {aba === 'yoy' && <G controle={seletorAno} titulo="Valor médio das diárias de internação - evolução em relação ao ano anterior (YoY%)" subtitulo={`Cada mês de ${anoYoY} contra o mesmo mês de ${anoYoY - 1}. Linha tracejada: variação zero.`} forma="linha" unidade="taxa" classe="bi-g-topo bi-full" legenda={false} serie={{ linhaZero: true }} itens={yoy}/>}
  </>;
}

// Botões de ano (filtro de ano único): clique escolhe o ano; clique no ano escolhido volta para todos os anos.
function BotoesAno({ filtros, setFiltros, anos, chave = 'ano' }) {
  const atual = filtros[chave] || [];
  const escolher = a => setFiltros(f => ({ ...f, [chave]: (f[chave] || []).length === 1 && f[chave][0] === a ? [] : [a] }));
  return <div className="bi-periodo-barra"><div className="bi-anos" data-filtro={chave} role="group" aria-label="Ano">
    <button type="button" className={'btn' + (!atual.length ? ' atual' : '')} aria-pressed={!atual.length} onClick={() => setFiltros(f => ({ ...f, [chave]: [] }))}>Todos</button>
    {anos.map(a => <button key={a} type="button" className={'btn' + (atual.includes(a) ? ' atual' : '')} aria-pressed={atual.includes(a)} onClick={() => escolher(a)}>{a}</button>)}
  </div></div>;
}

export function EspecialidadesMAC({ dados: e, filtros, setFiltros, opcoes }) {
  const arvore = e.arvore.map(x => ({ ...x, valor: Number(x.valor), qtd: Number(x.qtd) }));
  const hier = e.hierarquia.map(x => ({ ...x, valor_total: Number(x.valor_total), aih: Number(x.aih), dias: Number(x.dias) }));
  const N = ['n1', 'n2', 'n3'], trilhaEsp = trilhaNoFiltro(filtros, setFiltros, ['procGrupoSel', 'procSubSel']);
  return <>
    <BotoesAno filtros={filtros} setFiltros={setFiltros} anos={(opcoes.anoEsp || []).map(x => x[0])}/>
    <Arvore titulo="Decomposição do faturamento" subtitulo="Valor e percentual do faturamento total (SIA + SIH). Clique num item para detalhar o próximo nível."
      linhas={arvore} niveis={['n1', 'n2', 'n3', 'n4', 'n5', 'n6']} rotulos={['Setor', 'Tipo de procedimento', 'Grupo', 'Subgrupo', 'Procedimento', 'CID sensível à APS']} rotuloRaiz="Faturamento"
      medida={ag => ag.valor} texto={(ag, total) => fmt(ag.valor, 'moeda') + '  ·  ' + percentual(ag.valor, total)} dica={ag => ['Quantidade: ' + fmt(ag.qtd)]}/>
    <div className="bi-grids">
      <Hierarquia titulo="Valor médio de AIH" subtitulo="Grupo › Subgrupo › Procedimento." linhas={hier} {...trilhaEsp} niveis={N} unidade="moeda" ordem="nome" medida={ag => dividir(ag.valor_total, ag.aih)} dica={ag => ['Contagem de N_AIH   ' + fmt(ag.aih)]} classe="bi-g-topo"/>
      <Hierarquia titulo="Média de permanência" subtitulo="Grupo › Subgrupo › Procedimento." linhas={hier} {...trilhaEsp} niveis={N} unidade="dec1" ordem="nome" medida={ag => dividir(ag.dias, ag.aih)} classe="bi-g-topo"/>
      <div className="bi-full"><G titulo="Valor médio mensal das diárias de internação" forma="linha" unidade="moeda" classe="bi-g-medio" legenda={false}
        itens={e.mensal.map(x => ({ nome: MESES[Number(x.mes) - 1], valor: dividir(x.valor, x.dias) }))}/></div>
    </div>
  </>;
}

export function ReprocessamentosMAC({ dados: e, filtros, setFiltros, opcoes }) {
  const c = um(e.cartoes);
  const total = num(c.rejeitadas) || null;
  const taxa = total ? 100 * Number(c.reprocessadas ?? 0) / total : null;
  const tom = taxa == null ? undefined : taxa < 50 ? 'alerta' : taxa < 80 ? 'atencao' : undefined; // cor da taxa, repetida na diferença
  const vazio = 'Sem AIH rejeitadas para os filtros selecionados.';
  return <>
    <Cartoes classe="bi-reprocess-cards bi-reprocess-tres" itens={[['AIH rejeitadas', n(total)], ['Taxa de reprocessamento', taxa == null ? null : fmt(taxa, 'taxa'), tom], ['Valor rejeitado', moeda(c.valor_rejeitado)],
      ['Ganhos em reprocessamentos', moeda(c.ganhos)], ['Perdas em reprocessamentos', moeda(Math.abs(Number(c.perdas) || 0))], ['Diferença entre perdas e ganhos', moeda(c.diferenca), tom]]}/>
    <div className="bi-grids bi-reprocess-grid">
      <G titulo="Erros mais frequentes" subtitulo="Erros das AIH rejeitadas com alta nos últimos 6 meses." forma="barra" classe="bi-g-alto" cor={{ '': 'atencao' }} legenda={false} mensagemVazia={vazio} itens={plano(e.erros)}/>
      <Grafico titulos={['Situação geral do processamento das AIHs']} subtitulo="AIH rejeitadas com alta nos últimos 6 meses." tipo="rosca" inicial="valor" alternavel={false} classe="bi-g-alto" mensagemVazia={vazio}
        itens={e.situacao.map(x => ({ id: x.nome, nome: x.nome, valor: Number(x.valor), cor: x.nome === 'Não reprocessada' ? 'atencao' : undefined }))}/>
    </div>
  </>;
}

const mesNome = m => m == null ? '' : MESES[Number(m) - 1];
// Tabelas de detalhe: filtro por coluna, ordenação composta e cartões calculados sobre TODAS as linhas (ver tabela-avancada.jsx).
export function DetalheSIHMAC({ dados: e }) {
  return <>
    <p className="bi-nota">Ano e mês vêm do SIA (mês de processamento), que não tem relação com o SIH: cada mês repete os totais do SIH.</p>
    <TabelaAvancada ajustarAltura nome="Detalhe SIH" colunas={[['ano', 'Ano', null, 'ano'], ['mes', 'Mês', mesNome, 'mes'], ['codigo', 'Código', null, 'digitos'], ['procedimento', 'Procedimento', null, 'texto'],
      ['val_sp', 'Valor SP', moeda, 'numero'], ['val_sh', 'Valor SH', moeda, 'numero'], ['val_tot', 'Valor total', moeda, 'numero'],
      ['aih', 'AIH', n, 'numero'], ['dias', 'Diárias (DIAS_PERM)', n, 'numero'], ['diagnostico', 'Diagnóstico principal', null, 'alfanum']]} linhas={e.tabela}/>
  </>;
}
export function DetalheSIAMAC({ dados: e }) {
  return <TabelaAvancada ajustarAltura nome="Detalhe SIA" colunas={[['ano', 'Ano', null, 'ano'], ['mes', 'Mês', mesNome, 'mes'], ['codigo', 'Código', null, 'digitos'], ['procedimento', 'Procedimento', null, 'texto'],
    ['qtdpro', 'Qtd. apres.', n, 'numero'], ['qtdapr', 'Qtd. aprov.', n, 'numero'], ['valpro', 'Vlr. apres.', moeda, 'numero'], ['valapr', 'Vlr. aprov.', moeda, 'numero'],
    ['qtd_nao', 'Qtd. não aprovada', v => Number(v) > 0 ? n(v) : '', 'numero'], ['val_nao', 'Vlr. não aprovado', v => Number(v) > 0 ? moeda(v) : '', 'numero'], ['subgrupo', 'Subgrupo', null, 'texto']]} linhas={e.tabela}/>;
}
export function ServicosProfissionaisMAC({ dados: e }) {
  return <TabelaAvancada ajustarAltura nome="Serviços profissionais" colunas={[['competencia', 'Competência', rotuloMes, 'competencia'], ['aih', 'Número da AIH', null, 'digitos'], ['codigo', 'Código', null, 'digitos'],
    ['procedimento', 'Procedimentos secundários', null, 'texto'], ['valor', 'Valor do ato', moeda, 'numero'], ['qtd', 'Qtd. do procedimento', n, 'numero']]} linhas={e.tabela}/>;
}
// Os cartões somam as parcelas das linhas que passam pelos filtros das colunas: mudam a cada tecla digitada.
const somar = (linhas, campo) => linhas.reduce((s, l) => s + (Number(l[campo]) || 0), 0);
export function ReprocessamentosAIHMAC({ dados: e }) {
  return <TabelaAvancada ajustarAltura nome="Reprocessamentos AIH" vazio="Sem AIH rejeitadas para os filtros selecionados." linhas={e.tabela}
    topo={linhas => <Cartoes classe="bi-cards-auto" itens={[['Ganhos em reprocessamentos', moeda(somar(linhas, 'ganho'))], ['Perdas em reprocessamentos', moeda(Math.abs(somar(linhas, 'perda')))],
      ['Diferença entre perdas e ganhos', moeda(somar(linhas, 'diferenca_geral'))]]}/>}
    colunas={[['situacao', 'Situação geral', null, 'texto'], ['aih', 'AIH', null, 'digitos'], ['erro', 'Erro', null, 'texto'], ['rejeicao', 'Mês da rejeição', rotuloMes, 'competencia'],
      ['aprovacao', 'Mês da aprovação', rotuloMes, 'competencia'], ['procedimento', 'Procedimento realizado', null, 'texto'],
      ['rejeitado', 'Valor rejeitado', moeda, 'numero'], ['aprovado', 'Valor aprovado', moeda, 'numero'], ['diferenca', 'Diferença', moeda, 'numero']]}/>;
}

// Navegação entre as tabelas de detalhe: "Voltar" leva ao Início (os botões das quatro tabelas ficam lá e no grupo Detalhe do menu lateral).
export const DETALHES_MAC = ['detalhe-sih', 'detalhe-sia', 'servicos-profissionais', 'reprocessamentos-aih'];
export function NavDetalheMAC({ estudo, atual }) {
  const base = '#/mac/' + estudo.id + '/';
  return <Navbar rotulo="Tabelas de detalhe" itens={DETALHES_MAC.map(rota => ({ id: rota, titulo: PAGINAS_MAC[rota][0], href: base + rota, atual: atual === rota }))}/>;
}

// Filtros cruzados de cada página: aparecem como filtro aplicado (chip), não no painel de filtros. [chave, rótulo, 'cruzado', opções, formatador]
const X = {
  periodo: ['periodoSel', 'Período', 'cruzado', null, rotuloPeriodo], estab: ['estabSel', 'Estabelecimento', 'cruzado'], proc: ['procSel', 'Procedimento principal', 'cruzado'],
  siaProc: ['siaProcSel', 'Procedimento', 'cruzado'], cbo: ['cboSel', 'CBO', 'cruzado'], sexo: ['sexoSel', 'Gênero', 'cruzado'],
  municipio: ['municipioSel', 'Residência', 'cruzado', null, id => id.split('|').reverse().join('/')],
  spProc: ['spProcSel', 'Procedimento secundário', 'cruzado'],
  bpaC: ['bpaC', 'BPA consolidado', 'cruzado', null, () => 'ignorado'],
  uf: ['ufSel', 'UF de residência', 'cruzado'], tipo: ['tipoSel', 'Tipo de unidade', 'cruzado'], siaGrupo: ['siaGrupoSel', 'Grupo', 'cruzado'], siaSub: ['siaSubSel', 'Subgrupo', 'cruzado'],
  procGrupo: ['procGrupoSel', 'Grupo', 'cruzado'], procSub: ['procSubSel', 'Subgrupo', 'cruzado'], spGrupo: ['spGrupoSel', 'Grupo', 'cruzado'], spSub: ['spSubSel', 'Subgrupo', 'cruzado']
};
export const BASE = [['unidades', 'Estabelecimento'], ['tipoUnidade', 'Tipo de unidade']];
// Filtro em árvore Grupo › Subgrupo › Procedimento (marcar um nível marca tudo o que há dentro dele). O 4º item diz de qual tabela vêm as opções.
const PROC = origem => ['procedimento', 'Grupo, subgrupo e procedimento', 'arvore', origem];
// Nas tabelas de detalhe, Procedimento, Ano e Erro são filtrados pelas próprias colunas; o painel fica só com o que a tabela não mostra.
const SIH_FILTROS = BASE;
// rota → [título, componente, consulta, campos do painel de filtros ([chave, rótulo, 'unico'?, chave das opções?]), fonte, rótulo no menu (opcional)]
export const PAGINAS_MAC = {
  'cnes': ['CNES', CNESMAC, 'cnes', [...BASE, ['especialidadeSel', 'Especialidade', 'cruzado']], 'CNES (DATASUS)'],
  'faturamento': ['Faturamento', FaturamentoMAC, 'faturamento', [['ano', 'Ano', 'fixo'], ...BASE], 'SIA/SIH (DATASUS)'],
  'faturamento-e-saida': ['Defasagem do faturamento · por mês de faturamento', FaturamentoSaidaMAC, 'faturamentoSaida', [['anoFat', 'Ano de faturamento', 'fixo'], ['mesFat', 'Mês de faturamento', 'fixo'], ['carater', 'Caráter de atendimento'], ['resolutividade', 'CIDs sensíveis à APS'], PROC('procedimentoSih'), ...BASE], 'SIH/SUS (DATASUS)', 'Defasagem do faturamento'],
  'saida-e-faturamento': ['Defasagem do faturamento · por mês de alta', SaidaFaturamentoMAC, 'saidaFaturamento', [['anoSaida', 'Ano de alta', 'fixo'], ['mesSaida', 'Mês de alta', 'fixo'], ['carater', 'Caráter de atendimento'], ['resolutividade', 'CIDs sensíveis à APS'], PROC('procedimentoSih'), ...BASE], 'SIH/SUS (DATASUS)'],
  'producao-ambulatorial': ['Produção Ambulatorial', AmbulatorialMAC, 'ambulatorial', [['ano', 'Ano', 'cruzado'], ['tipoProducao', 'Tipo de produção'], ['municipio', 'Município de residência do paciente', 'cruzado'], PROC('procedimentoSia'), ...BASE,
    X.periodo, X.bpaC, X.sexo, X.municipio, X.uf, X.tipo, X.cbo, X.siaGrupo, X.siaSub, X.siaProc, X.estab], 'SIA/SUS (DATASUS)'],
  'internacoes': ['Internações', InternacoesMAC, 'internacoes', [['ano', 'Ano'], ['carater', 'Caráter de atendimento'], ['leito', 'Leito'], ['resolutividade', 'CID principal sensível à Atenção Básica?', 'unico'], ['complexidade', 'Complexidade'], PROC('procedimentoSih'), ...BASE,
    X.periodo, X.procGrupo, X.procSub, X.proc, X.estab], 'SIH/SUS (DATASUS)'],
  'producao-hospitalar': ['Produção hospitalar', HospitalarMAC, 'hospitalar', [['ano', 'Ano'], PROC('procedimentoSp'), ...BASE, X.periodo, X.spGrupo, X.spSub, X.spProc], 'SIH/SUS (DATASUS)'],
  'comparativo': ['Comparativo', ComparativoMAC, 'comparativo', [['anoA', 'Ano A', 'fixo'], ['anoB', 'Ano B', 'fixo', 'ano'], X.procGrupo, X.procSub, X.proc, X.siaGrupo, X.siaSub], 'SIA/SIH (DATASUS)'],
  'taxa-de-evolucao': ['Taxa de evolução', EvolucaoMAC, 'evolucao', [['procedimento', 'Análise por procedimento', 'arvore'], ['ano', 'Ano', 'fixo'], ...BASE], 'SIA/SIH (DATASUS)'],
  'especialidades': ['Especialidades', EspecialidadesMAC, 'especialidades', [['ano', 'Ano', 'cruzado', 'anoEsp'], ...BASE, X.procGrupo, X.procSub], 'SIA/SIH (DATASUS)'],
  'reprocessamentos': ['Reprocessamentos', ReprocessamentosMAC, 'reprocessamentos', [['mesAlta', 'Mês da alta'], ...BASE], 'SIH/SUS (DATASUS)'],
  'detalhe-sih': ['SIH', DetalheSIHMAC, 'detalheSIH', SIH_FILTROS, 'SIH/SUS (DATASUS)'],
  'detalhe-sia': ['SIA', DetalheSIAMAC, 'detalheSIA', SIH_FILTROS, 'SIA/SUS (DATASUS)'],
  'servicos-profissionais': ['Serviços profissionais', ServicosProfissionaisMAC, 'detalheSP', SIH_FILTROS, 'SIH/SUS (DATASUS), serviços profissionais'],
  'reprocessamentos-aih': ['Reprocessamentos AIH', ReprocessamentosAIHMAC, 'detalheReproc', [['mesAlta', 'Mês da alta'], ...BASE], 'SIH/SUS (DATASUS)']
};
