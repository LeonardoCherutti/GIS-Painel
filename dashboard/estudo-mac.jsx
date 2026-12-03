import React, { useState } from 'react';
import { Grafico, fmt, compactarTextoMoeda } from './graficos.jsx';
import { Cartoes, Tabela } from './ui.jsx';
import { Abas, Hierarquia, Arvore, TabelaLonga, percentual, agregadoDoCaminho, trilhaNoFiltro } from './estudo-ui.jsx';
import { MesesAlta } from './reprocessamentos.jsx';
import { MESES, rotuloMes } from './modelo-mac.js';

// Estudo MAC: 17 páginas. Medidas e regras: ver modelo-mac.js.
const n = v => v == null ? null : fmt(Number(v));
const moeda = v => v == null ? null : fmt(Number(v), 'moeda');
const num = v => v == null ? null : Number(v);
const um = e => e?.[0] || {};
const dividir = (a, b) => a == null || b == null || Number(b) === 0 ? null : Number(a) / Number(b);

const G = ({ titulo, subtitulo, itens, forma = 'coluna', unidade = '', classe = 'bi-g-medio', empilhado, rotulos, cor, legenda, mensagemVazia, selecionar, selecionados, controle, serie: extra }) =>
  <Grafico titulos={[titulo]} subtitulo={subtitulo} tipo="serie" serie={{ forma, empilhado, rotulos, cor, legenda, ...extra }} unidadeFixa={unidade} alternavel={false}
    classe={classe} itens={itens} mensagemVazia={mensagemVazia} selecionar={selecionar} selecionados={selecionados} controle={controle}/>;
// Hierarquia (drill-down) com a mesma alternância: quantidade (qtd) ou valor.
function HierarquiaQtdValor({ titulo, subtitulo, linhas, inicial = 'qtd', ...resto }) {
  const [medida, definirMedida] = useState(inicial), porValor = medida === 'valor';
  return <Hierarquia {...resto} titulo={titulo + (porValor ? ' (valor)' : ' (quantidade)')} subtitulo={subtitulo} linhas={linhas} unidade={porValor ? 'moeda' : ''} medidaId={medida}
    medida={ag => porValor ? ag.valor : ag.qtd} dica={ag => [porValor ? 'Quantidade de AIH   ' + fmt(ag.qtd) : 'Valor total   ' + fmt(ag.valor, 'moeda')]}
    controle={<button type="button" onClick={() => definirMedida(porValor ? 'qtd' : 'valor')}>{porValor ? 'Ver quantidade' : 'Ver valor'}</button>}/>;
}
// Mesmo fato em quantidade e em valor: um gráfico só, com o botão para alternar a medida.
function QtdOuValor({ titulo, subtitulo, qtd, valor, inicial = 'qtd', tipo = 'serie', ...resto }) {
  const [medida, definirMedida] = useState(inicial), porValor = medida === 'valor';
  if (tipo === 'rosca') return <Grafico titulos={[titulo + (porValor ? ' (valor)' : ' (quantidade)')]} subtitulo={subtitulo} tipo="rosca" inicial="valor" alternavel={false} unidadeFixa={porValor ? 'moeda' : ''}
    classe={resto.classe} itens={porValor ? valor : qtd} selecionar={resto.selecionar} selecionados={resto.selecionados}
    controle={<button type="button" onClick={() => definirMedida(porValor ? 'qtd' : 'valor')}>{porValor ? 'Ver quantidade' : 'Ver valor'}</button>}/>;
  return <G {...resto} titulo={titulo + (porValor ? ' (valor)' : ' (quantidade)')} subtitulo={subtitulo} unidade={porValor ? 'moeda' : ''} itens={porValor ? valor : qtd}
    controle={<button type="button" onClick={() => definirMedida(porValor ? 'qtd' : 'valor')}>{porValor ? 'Ver quantidade' : 'Ver valor'}</button>}/>;
}
// Filtro cruzado: o clique no gráfico filtra a página pela chave (Ctrl/Cmd+clique soma itens); o gráfico de origem destaca a seleção.
const cruzamento = (filtros, cruzar) => chave => ({ selecionar: (x, o) => cruzar(chave, x.id ?? x.nome, o), selecionados: filtros[chave] });
const folha = (filtros, cruzar, chave) => ({ aoFolha: (x, o) => cruzar(chave, x.id ?? x.nome, o), selecionados: filtros[chave] });
const plano = (linhas, dica) => linhas.map(x => ({ nome: x.nome, valor: num(x.valor), dica: dica?.(x) }));

// Eixo do tempo (bookmarks Amb_VerMensal/Anual e Hos_GrafMensal/Anual): anual por padrão; "Ver mensal" abre os meses dos anos escolhidos.
// Anos: clique escolhe um ano; Ctrl/Cmd+clique soma ou retira anos. Trocar a visão desfaz o período clicado nos gráficos.
function Periodo({ filtros, setFiltros, opcoes }) {
  const mensal = filtros.gran === 'mes';
  const anos = (opcoes.ano || []).map(x => x[0]);
  const alternar = () => setFiltros(f => f.gran === 'mes' ? { ...f, gran: 'ano', ano: [], periodoSel: [] }
    : { ...f, gran: 'mes', ano: f.ano.length ? f.ano : anos.slice(-1), periodoSel: [] });
  const escolher = (ano, ev) => setFiltros(f => {
    const atual = f.ano, varios = ev.ctrlKey || ev.metaKey;
    const proximo = varios ? (atual.includes(ano) ? atual.filter(a => a !== ano) : [...atual, ano].sort()) : atual.length === 1 && atual[0] === ano ? [] : [ano];
    return { ...f, ano: proximo, periodoSel: [] };
  });
  return <div className="bi-periodo-barra">
    {mensal && <div className="bi-anos" role="group" aria-label="Anos exibidos (Ctrl+clique para escolher vários)" title="Ctrl+clique para escolher vários anos">
      {anos.map(a => <button key={a} type="button" className={'btn' + (filtros.ano.includes(a) ? ' atual' : '')} aria-pressed={filtros.ano.includes(a)} onClick={ev => escolher(a, ev)}>{a}</button>)}</div>}
    <button type="button" className="btn bi-ver-periodo" onClick={alternar}>{mensal ? 'Ver anual' : 'Ver mensal'}</button>
  </div>;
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
    <p className="bi-inicio-credit">Fontes: SIA/SUS, SIH/SUS e CNES (DATASUS). Elaboração e metodologia: GIS – Gestão Inteligente em Saúde LTDA.</p>
  </section>;
}

const arvoreCNES = (titulo, subtitulo, linhas, rotulos, rotuloRaiz) =>
  <Arvore titulo={titulo} subtitulo={subtitulo} linhas={linhas.map(x => ({ ...x, valor: Number(x.valor) }))} niveis={rotulos.map((_, i) => 'n' + (i + 1))} rotulos={rotulos} rotuloRaiz={rotuloRaiz}
    texto={(ag, total) => n(ag.valor) + '  ·  ' + percentual(ag.valor, total)}/>;

export function CNESMAC({ dados: e }) {
  const [aba, definirAba] = useState('leitos');
  const abas = [['leitos', 'Leitos'], ['instalacoes', 'Instalações'], ['convenios', 'Convênios'], ['servicos', 'Serviços e classificações'], ['especialidades', 'Especialidades'], ['habilitacoes', 'Habilitações']];
  return <>
    <Abas rotulo="Cadastro CNES" opcoes={abas} valor={aba} aoMudar={definirAba}/>
    {aba === 'leitos' && <section className="bi-box"><h2>Leitos</h2><Tabela colunas={[['leito', 'Leito'], ['existentes', 'Existentes', n], ['sus', 'SUS', n]]} linhas={e.leitos}/></section>}
    {aba === 'instalacoes' && arvoreCNES('Instalação', 'Contagem de estruturas. Clique num item para detalhar o próximo nível.', e.estrutura, ['Setor', 'Instalação', 'Consultórios'], 'Estruturas')}
    {aba === 'convenios' && arvoreCNES('Convênios', 'Contagem de hospitais. Clique num item para detalhar o próximo nível.', e.convenios, ['Convênio', 'Tipo de atendimento'], 'Hospitais')}
    {aba === 'servicos' && arvoreCNES('Serviços', 'Contagem de serviços. Clique num item para detalhar o próximo nível.', e.servicos, ['Prestação', 'Município', 'Nome fantasia', 'Serviço', 'Classificação'], 'Serviços')}
    {aba === 'especialidades' && <section className="bi-box"><h2>Especialidades</h2><Tabela colunas={[['especialidade', 'Especialidades']]} linhas={e.especialidades}/></section>}
    {aba === 'habilitacoes' && <section className="bi-box"><h2>Habilitações</h2>
      <Tabela colunas={[['codigo', 'Código'], ['descricao', 'Descrição'], ['leitos', 'Leitos SUS'], ['portaria', 'Portaria'], ['data', 'Data Portaria']]} linhas={e.habilitacoes}/></section>}
  </>;
}

// Faturamento: cartões agrupados (geral, ambulatorial, hospitalar) e o ano em botões na página.
const GrupoCartoes = ({ titulo, itens }) => <section className="bi-grupo-cartoes"><h2>{titulo}</h2><Cartoes classe="bi-cards-auto" itens={itens}/></section>;
// Faturamento: três caixas (total, ambulatorial, hospitalar). Em cada uma, os anos à esquerda e, separados por uma linha, os valores à direita
// (título em cima, valor grande, descrição embaixo). O ano é um só filtro da página: Ctrl/Cmd+clique soma anos.
function CaixaFaturamento({ titulo, classe = '', filtros, cruzar, opcoes, valores }) {
  const atual = filtros.ano || [];
  return <fieldset className={'bi-fat-caixa ' + classe}><legend>{titulo}</legend>
    <div className="bi-fat-anos" role="group" aria-label="Ano" title="Ctrl+clique soma anos">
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
      ['Atendimentos', n(c.atendimentos), 'Quantidade total de atendimentos ambulatoriais no período selecionado'],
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
function BotoesFiltro({ rotulo, itens, filtros, chave, cruzar, unico = true, obrigatorio = false, aoEscolher }) {
  const atual = filtros[chave] || [];
  return <div className="bi-filtro-botoes">{rotulo && <span className="bi-filtro-rotulo">{rotulo}</span>}
    <div className="bi-anos" role="group" aria-label={rotulo}>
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
    <div className="bi-grids" style={{ gridTemplateColumns: '12rem 1fr', alignItems: 'stretch' }}>
      <div className="bi-aih-cartoes"><Cartoes classe="bi-cards-auto" itens={[['Total de internações', n(c.aih)]]}/><Cartoes classe="bi-cards-auto" itens={[['Valor total', moeda(c.valor)]]}/></div>
      <QtdOuValor titulo="AIHs" subtitulo={tituloEixo} forma="coluna" classe="bi-g-medio" legenda={false}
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
    <Periodo filtros={filtros} setFiltros={setFiltros} opcoes={opcoes}/>
    {(opcoes.docorig || []).length > 0 && <div className="bi-acoes-pagina"><label className="bi-check" title="O BPA consolidado não informa CBO nem residência do paciente">
      <input type="checkbox" checked={(filtros.bpaC || []).length > 0} onChange={() => setFiltros(f => ({ ...f, bpaC: (f.bpaC || []).length ? [] : ['ignorar'] }))}/>Ignorar BPA consolidado</label></div>}
    <Cartoes classe="bi-cards-auto" itens={[['Atendimentos ambulatoriais', n(c.atendimentos)], ['Procedimentos realizados', n(c.procedimentos)], ['Valor total ambulatorial', moeda(c.valor)]]}/>
    <div className="bi-grids">
      <div className="bi-full bi-grids" style={{ gridTemplateColumns: 'minmax(0, 5fr) minmax(0, 2fr)' }}>
        <QtdOuValor titulo="Produção ambulatorial" subtitulo="Aprovado e não aprovado por período: faturamento (valor) ou procedimentos realizados (quantidade)." forma="linha" inicial="valor" classe="bi-g-medio" cor={cor} serie={{ area: true }}
          qtd={linhaQtd} valor={linhaFat} {...sel('periodoSel')}/>
        <QtdOuValor titulo="Procedimentos realizados - por gênero" tipo="rosca" classe="bi-g-medio" qtd={e.sexo.map(x => ({ id: x.nome, nome: x.nome, valor: Number(x.valor) }))}
          valor={e.sexo.map(x => ({ id: x.nome, nome: x.nome, valor: Number(x.faturamento) }))} {...sel('sexoSel')}/>
      </div>
      <div className="bi-full bi-grids" style={{ gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 3fr)' }}>
      <Hierarquia titulo="Origem do cidadão" subtitulo="Estado e município de residência dos pacientes atendidos." linhas={e.origem.map(x => ({ ...x, qtd: Number(x.qtd), valor: Number(x.valor) }))}
        {...trilhaNoFiltro(filtros, setFiltros, ['ufSel'])} niveis={['uf', 'municipio']} medida={ag => ag.qtd} dica={ag => ['Valor total dos atendimentos   ' + fmt(ag.valor, 'moeda')]} classe="bi-g-topo"
        idFolha={(nome, trilha) => trilha[0] + '|' + nome} {...folha(filtros, cruzar, 'municipioSel')}/>
      <QtdOuValor titulo="Ambulatorial por CBO" subtitulo="Categorias profissionais com mais registros (quantidade) ou maior faturamento (valor) no período." forma="barra" classe="bi-g-topo" legenda={false}
        qtd={plano(e.cboQtd.map(x => ({ nome: x.nome, valor: x.qtd })))} valor={plano(e.cboValor)} {...sel('cboSel')}/>
      </div>
      <Hierarquia titulo="Ranking quantitativo por procedimento" subtitulo="Grupo › Subgrupo › Procedimento." linhas={e.procedimentoHierarquia.map(x => ({ ...x, qtd: Number(x.qtd), valor: Number(x.valor) }))}
        {...trilhaNoFiltro(filtros, setFiltros, ['siaGrupoSel', 'siaSubSel'])} niveis={['n1', 'n2', 'n3']} medida={ag => ag.qtd} dica={ag => ['Faturamento   ' + fmt(ag.valor, 'moeda')]} classe="bi-g-topo" {...folha(filtros, cruzar, 'siaProcSel')}/>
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
    <Periodo filtros={filtros} setFiltros={setFiltros} opcoes={opcoes}/>
    <Cartoes classe="bi-cards-auto" itens={[['Internações', n(c.aih)], ['Faturamento hospitalar', moeda(c.valor)], ['Valor dos serviços hospitalares', moeda(c.val_sh)], ['Valor dos serviços profissionais', moeda(c.val_sp)]]}/>
    <div className="bi-grids">
      <div className="bi-full"><QtdOuValor titulo="AIHs" subtitulo="Aprovadas e rejeitadas por período: quantidade ou valor total." forma="linha" classe="bi-g-medio" cor={cor} serie={{ area: true }} qtd={qtd} valor={valor} {...sel('periodoSel')}/></div>
      <G titulo="Valor dos serviços profissionais" subtitulo="Honorários dos profissionais (VAL_SP das AIHs aprovadas)." forma="linha" unidade="moeda" classe="bi-g-medio" legenda={false} itens={e.aprovadas.map(x => ({ id: x.mes, nome: rotuloPeriodo(x.mes), valor: num(x.val_sp) }))} {...sel('periodoSel')}/>
      <G titulo="Valor dos serviços hospitalares" subtitulo="Diárias, taxas, materiais, medicamentos e exames simples (VAL_SH)." forma="linha" unidade="moeda" classe="bi-g-medio" legenda={false} itens={e.aprovadas.map(x => ({ id: x.mes, nome: rotuloPeriodo(x.mes), valor: num(x.val_sh) }))} {...sel('periodoSel')}/>
      <div className="bi-full bi-grids" style={{ gridTemplateColumns: 'minmax(0, 3fr) minmax(0, 2fr)' }}>
      <HierarquiaQtdValor titulo="Procedimentos principais" subtitulo="Grupo › Sub-grupo › Procedimento principal das AIHs." linhas={e.hierarquia.map(x => ({ ...x, qtd: Number(x.qtd), valor: Number(x.valor) }))}
        {...trilhaNoFiltro(filtros, setFiltros, ['procGrupoSel', 'procSubSel'])} niveis={['n1', 'n2', 'n3']} classe="bi-g-alto" {...folha(filtros, cruzar, 'procSel')}/>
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
    <Periodo filtros={filtros} setFiltros={setFiltros} opcoes={opcoes}/>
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
export function ComparativoMAC({ dados: e, filtros, cruzar, opcoes }) {
  const [aba, definirAba] = useState('amb');
  const abas = [['amb', 'Ambulatorial por subgrupo'], ['int', 'Internações por subgrupo'], ['diaria', 'Valor médio da diária'], ['perm', 'Média de permanência'], ['evo', 'História']];
  const A = um(e.rotuloA).rotulo, B = um(e.rotuloB).rotulo;
  const lado = (rotulo, nome, conteudo) => {
    const a = nome.endsWith('A'), chave = a ? 'anoA' : 'anoB';
    return <div className={'bi-comparativo-lado ' + (a ? 'lado-a' : 'lado-b')}><div className="bi-box bi-comparativo-rotulo"><span>{nome}</span><strong>{rotulo}</strong></div>
      <BotoesFiltro rotulo="Ano" itens={opcoes[a ? 'anoA' : 'ano'] || []} filtros={filtros} chave={chave} cruzar={cruzar}/>{conteudo}</div>;
  };
  const eA = { cor: COR_A, espelhado: true }, eB = { cor: COR_B };
  const hierA = e.hierA.map(x => ({ ...x, valor_total: Number(x.valor_total), dias: Number(x.dias), diarias: Number(x.diarias), aih: Number(x.aih), proc_rea: Number(x.proc_rea) }));
  const hierB = e.hierB.map(x => ({ ...x, valor_total: Number(x.valor_total), dias: Number(x.dias), aih: Number(x.aih), proc_rea: Number(x.proc_rea) }));
  const N = ['n1', 'n2', 'n3'];
  const diaria = ag => dividir(ag.valor_total, ag.dias);
  const media = (ag, campo) => dividir(ag[campo], ag.aih);
  const doB = (caminho, medida) => { const ag = agregadoDoCaminho(hierB, N, caminho); return ag ? medida(ag) : null; };
  const doA = (caminho, medida) => { const ag = agregadoDoCaminho(hierA, N, caminho); return ag ? medida(ag) : null; };
  const evo = linhas => linhas.map(x => ({ nome: rotuloMes(x.mes), valor: dividir(x.valor_total, x.dias) }));
  const sub = linhas => linhas.map(x => ({ nome: x.nome, valor: Number(x.valor), dica: x.faturamento == null ? undefined : ['Valor total   ' + fmt(x.faturamento, 'moeda')] }));
  const ambA = e.ambA.map(x => ({ ...x, faturamento: undefined }));
  return <>
    <div className="bi-comparativo bi-comparar">
      {aba === 'amb' && <>{lado(A, 'Estabelecimento A', <G titulo="Total de atendimentos" forma="barra" classe="bi-g-topo" legenda={false} serie={eA} itens={sub(ambA)}/>)}
        {lado(B, 'Estabelecimento B', <G titulo="Total de atendimentos" forma="barra" classe="bi-g-topo" legenda={false} serie={eB} itens={sub(e.ambB)}/>)}</>}
      {aba === 'int' && <>{lado(A, 'Estabelecimento A', <G titulo="Total de internações" forma="barra" classe="bi-g-topo" legenda={false} serie={eA} itens={sub(e.intA).map((x, i) => ({ ...x, dica: ['Valor   ' + fmt(e.intA[i].faturamento, 'moeda')] }))}/>)}
        {lado(B, 'Estabelecimento B', <G titulo="Total de internações" forma="barra" classe="bi-g-topo" legenda={false} serie={eB} itens={sub(e.intB).map((x, i) => ({ ...x, dica: ['Valor   ' + fmt(e.intB[i].faturamento, 'moeda')] }))}/>)}</>}
      {aba === 'diaria' && <>
        {lado(A, 'Estabelecimento A', <Hierarquia titulo="Valor médio da diária" subtitulo="Grupo › Subgrupo › Procedimento, do menor para o maior valor." linhas={hierA} niveis={N} unidade="moeda" ordem="asc" medida={diaria} classe="bi-g-topo" {...eA}
          dica={(ag, caminho) => ['Seu valor médio da diária   ' + fmt(doB(caminho, diaria), 'moeda'), 'Quantidade de AIHs deste grupo   ' + fmt(ag.proc_rea), 'Permanência (dias)   ' + fmt(ag.dias)]}/>)}
        {lado(B, 'Estabelecimento B', <Hierarquia titulo="Valor médio da diária" subtitulo="Grupo › Subgrupo › Procedimento, do menor para o maior valor." linhas={hierB} niveis={N} unidade="moeda" ordem="asc" medida={diaria} classe="bi-g-topo" {...eB}
          dica={ag => ['Permanência (dias)   ' + fmt(ag.dias)]}/>)}</>}
      {aba === 'perm' && <>
        {lado(A, 'Estabelecimento A', <Hierarquia titulo="Média de permanência" subtitulo="Grupo › Subgrupo › Procedimento. No estabelecimento A, usa o total de diárias (QT_DIARIAS)." linhas={hierA} niveis={N} unidade="dec1" medida={ag => media(ag, 'diarias')} classe="bi-g-topo" {...eA}
          dica={(ag, caminho) => ['Média de permanência do seu hospital   ' + fmt(doB(caminho, g => media(g, 'dias')), 'dec1'), 'Total de internações   ' + fmt(ag.aih), 'Permanência total   ' + fmt(ag.dias)]}/>)}
        {lado(B, 'Estabelecimento B', <Hierarquia titulo="Média de permanência" subtitulo="Grupo › Subgrupo › Procedimento." linhas={hierB} niveis={N} unidade="dec1" medida={ag => media(ag, 'dias')} classe="bi-g-topo" {...eB}
          dica={ag => ['Permanência total   ' + fmt(ag.dias), 'Total de internações   ' + fmt(ag.aih)]}/>)}</>}
      {aba === 'evo' && <>{lado(A, 'Estabelecimento A', <G titulo="História · valor médio da diária" subtitulo="Por mês de faturamento." forma="linha" unidade="moeda" classe="bi-g-alto" legenda={false} serie={{ cor: { '': '#3a9d5d' } }} itens={evo(e.evoA)}/>)}
        {lado(B, 'Estabelecimento B', <G titulo="História · valor médio da diária" subtitulo="Por mês de faturamento." forma="linha" unidade="moeda" classe="bi-g-alto" legenda={false} itens={evo(e.evoB)}/>)}</>}
    </div>
    <div className="bi-abas-rodape"><Abas rotulo="Tela do comparativo" opcoes={abas} valor={aba} aoMudar={definirAba}/></div>
  </>;
}

// Seletor do procedimento analisado (o mesmo filtro "Análise por procedimento" do painel, direto na página).
function SeletorProcedimento({ filtros, setFiltros, opcoes }) {
  const atual = filtros.procedimento?.[0] || '';
  return <label className="bi-seletor"><span className="bi-filtro-rotulo">Análise por procedimento</span>
    <select value={atual} onChange={ev => setFiltros(f => ({ ...f, procedimento: ev.target.value ? [ev.target.value] : [] }))}>
      <option value="">Todos os procedimentos</option>
      {(opcoes.procedimento || []).map(([id, texto]) => <option key={id} value={id}>{texto}</option>)}
    </select></label>;
}

export function EvolucaoMAC({ dados: e, filtros, setFiltros, cruzar, opcoes }) {
  const [aba, definirAba] = useState('diaria');
  const abas = [['diaria', 'Valor médio da diária (mês a mês)'], ['sia', 'Faturamento ambulatorial (mês a mês)'], ['sih', 'Faturamento hospitalar (mês a mês)'], ['yoy', 'Valor médio da diária (ano a ano)']];
  const anterior = chave => { const [a, m] = chave.split('-').map(Number); return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`; };
  const diariaDe = x => x ? dividir(x.valor, x.dias) : null;
  const mapa = linhas => new Map(linhas.map(x => [x.mes, x]));
  const dia = mapa(e.diaria), sia = mapa(e.sia);
  // Mês anterior sem linha = vazio; DIVIDE com denominador 0 devolve 0 (diária e SIA) ou vazio (faturamento SIH).
  const mom = (m, valorDe, zero) => {
    const meses = [...m.keys()].sort();
    return meses.map(k => {
      const atual = valorDe(m.get(k)) ?? 0, ant = m.has(anterior(k)) ? valorDe(m.get(anterior(k))) : null;
      let v = null;
      if (ant != null) v = ant === 0 ? (zero ? 0 : null) : 100 * (atual - ant) / ant;
      return { nome: rotuloMes(k), valor: v };
    });
  };
  const anos = filtros.ano.length ? filtros.ano.map(Number) : [...new Set(e.anoMes.map(x => Number(x.ano)))];
  const yoy = MESES.map((nome, i) => {
    const soma = lista => { const ls = e.anoMes.filter(x => Number(x.mes) === i + 1 && lista.includes(Number(x.ano))); return ls.length ? { valor: ls.reduce((s, x) => s + Number(x.valor ?? 0), 0), dias: ls.reduce((s, x) => s + Number(x.dias ?? 0), 0) } : null; };
    const atual = soma(anos), anterior_ = soma(anos.map(a => a - 1));
    if (!atual) return null;
    const a = diariaDe(atual), p = diariaDe(anterior_);
    return { nome, valor: p == null || a == null ? null : p === 0 ? 0 : 100 * (a - p) / p };
  }).filter(Boolean);
  return <>
    <div className="bi-filtros-pagina">
      <BotoesFiltro rotulo="Ano (Ctrl+clique soma anos)" itens={opcoes.ano || []} filtros={filtros} chave="ano" cruzar={cruzar} unico={false}/>
      <SeletorProcedimento filtros={filtros} setFiltros={setFiltros} opcoes={opcoes}/>
    </div>
    {aba === 'diaria' && <G titulo="Valor médio das diárias de internação - evolução em relação ao mês anterior (MoM%)" subtitulo="Linha tracejada: variação zero." forma="linha" unidade="taxa" classe="bi-g-topo bi-full" legenda={false} serie={{ linhaZero: true }}
      itens={mom(dia, x => diariaDe(x), true)}/>}
    {aba === 'sia' && <G titulo="Faturamento ambulatorial - evolução em relação ao mês anterior (MoM%)" subtitulo="Linha tracejada: variação zero." forma="linha" unidade="taxa" classe="bi-g-topo bi-full" legenda={false} serie={{ linhaZero: true }}
      itens={mom(sia, x => num(x.valor), true)}/>}
    {aba === 'sih' && <G titulo="Faturamento hospitalar - evolução em relação ao mês anterior (MoM%)" subtitulo="Linha tracejada: variação zero." forma="linha" unidade="taxa" classe="bi-g-topo bi-full" legenda={false} serie={{ linhaZero: true }}
      itens={mom(dia, x => num(x.valor), false)}/>}
    {aba === 'yoy' && <G titulo="Valor médio das diárias de internação - evolução em relação ao ano anterior (YoY%)" subtitulo="Cada mês do ano contra o mesmo mês do ano anterior. Linha tracejada: variação zero." forma="linha" unidade="taxa" classe="bi-g-topo bi-full" legenda={false} serie={{ linhaZero: true }} itens={yoy}/>}
    <div className="bi-abas-rodape"><Abas rotulo="Tela da taxa de evolução" opcoes={abas} valor={aba} aoMudar={definirAba}/></div>
  </>;
}

// Botões de ano (filtro de ano único): clique escolhe o ano; clique no ano escolhido volta para todos os anos.
function BotoesAno({ filtros, setFiltros, anos, chave = 'ano' }) {
  const atual = filtros[chave] || [];
  const escolher = a => setFiltros(f => ({ ...f, [chave]: (f[chave] || []).length === 1 && f[chave][0] === a ? [] : [a] }));
  return <div className="bi-periodo-barra"><div className="bi-anos" role="group" aria-label="Ano">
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
  const vazio = 'Sem AIH rejeitadas para os filtros selecionados.';
  return <>
    <Cartoes classe="bi-reprocess-cards" itens={[['AIH rejeitadas', n(total)], ['Taxa de reprocessamento', taxa == null ? null : fmt(taxa, 'taxa')], ['Valor rejeitado', moeda(c.valor_rejeitado)], ['Diferença geral', moeda(c.diferenca)]]}/>
    <MesesAlta opcoes={opcoes.mesAlta} valor={filtros.mesAlta} aoMudar={lista => setFiltros(f => ({ ...f, mesAlta: lista }))}/>
    <div className="bi-grids bi-reprocess-grid">
      <G titulo="Erros mais frequentes" subtitulo="Erros das AIH rejeitadas com alta nos últimos 6 meses." forma="barra" classe="bi-g-alto" legenda={false} mensagemVazia={vazio} itens={plano(e.erros)}/>
      <Grafico titulos={['Situação geral do processamento das AIHs']} subtitulo="AIH rejeitadas com alta nos últimos 6 meses." tipo="rosca" inicial="valor" alternavel={false} classe="bi-g-alto" mensagemVazia={vazio}
        itens={e.situacao.map(x => ({ id: x.nome, nome: x.nome, valor: Number(x.valor) }))}/>
      <div className="bi-box bi-reprocess-total"><strong>{n(total) ?? '(Em branco)'}</strong><span>Total de internações</span></div>
    </div>
  </>;
}

export function DetalheMAC({ estudo, paginas }) {
  const itens = paginas.filter(([rota]) => ['detalhe-sih', 'detalhe-sia', 'servicos-profissionais', 'reprocessamentos-aih'].includes(rota));
  return <nav className="bi-inicio-grid" aria-label="Tabelas de detalhe">
    {itens.map(([rota, titulo]) => <a className="bi-inicio-tile" key={rota} href={'#/mac/' + estudo.id + '/' + rota}>{titulo}</a>)}
  </nav>;
}

const mesNome = m => m == null ? '' : MESES[Number(m) - 1];
export function DetalheSIHMAC({ dados: e }) {
  return <>
    <p className="bi-nota">Ano e mês vêm do SIA (mês de processamento), que não tem relação com o SIH: cada mês repete os totais do SIH.</p>
    <TabelaLonga colunas={[['ano', 'Ano'], ['mes', 'Mês', mesNome], ['codigo', 'Código'], ['procedimento', 'Procedimento'], ['val_sp', 'Valor SP', moeda], ['val_sh', 'Valor SH', moeda], ['val_tot', 'Valor total', moeda],
      ['aih', 'AIH', n], ['dias', 'Diárias (DIAS_PERM)', n], ['diagnostico', 'Diagnóstico principal']]}
      linhas={e.tabela.map(x => ({ ...x, vmd: dividir(x.val_tot, x.dias) }))}/>
  </>;
}
export function DetalheSIAMAC({ dados: e }) {
  return <TabelaLonga colunas={[['ano', 'Ano'], ['mes', 'Mês', mesNome], ['codigo', 'Código'], ['procedimento', 'Procedimento'], ['qtdpro', 'Qtd. apres.', n], ['qtdapr', 'Qtd. aprov.', n], ['valpro', 'Vlr. apres.', moeda], ['valapr', 'Vlr. aprov.', moeda],
    ['qtd_nao', 'Qtd. não aprovada', v => Number(v) > 0 ? n(v) : ''], ['val_nao', 'Vlr. não aprovado', v => Number(v) > 0 ? moeda(v) : ''], ['subgrupo', 'Subgrupo']]} linhas={e.tabela}/>;
}
export function ServicosProfissionaisMAC({ dados: e }) {
  return <TabelaLonga colunas={[['competencia', 'Competência', rotuloMes], ['aih', 'Número da AIH'], ['codigo', 'Código'], ['procedimento', 'Procedimentos secundários'], ['valor', 'Valor do ato', moeda], ['qtd', 'Qtd. do procedimento', n]]} linhas={e.tabela}/>;
}
export function ReprocessamentosAIHMAC({ dados: e }) {
  const c = um(e.cartoes);
  return <>
    <Cartoes classe="bi-cards-auto" itens={[['Ganhos em reprocessamentos', moeda(c.ganhos)], ['Perdas em reprocessamentos', moeda(c.perdas)], ['Diferença geral (perdas + ganhos em reprocessamentos)', moeda(c.diferenca)]]}/>
    <TabelaLonga vazio="Sem AIH rejeitadas para os filtros selecionados." colunas={[['situacao', 'Situação geral'], ['aih', 'AIH'], ['erro', 'Erro'], ['rejeicao', 'Mês da rejeição', rotuloMes], ['aprovacao', 'Mês da aprovação', rotuloMes],
      ['procedimento', 'Procedimento realizado'], ['rejeitado', 'Valor rejeitado', moeda], ['aprovado', 'Valor aprovado', moeda], ['diferenca', 'Diferença', moeda]]} linhas={e.tabela}/>
  </>;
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
const SIH_FILTROS = [['procedimento', 'Procedimento', 'unico'], ['ano', 'Ano', 'unico'], ['unidades', 'Estabelecimento'], ['tipoUnidade', 'Tipo de unidade']];
export const BASE = [['unidades', 'Estabelecimento'], ['tipoUnidade', 'Tipo de unidade']];
// rota → [título, componente, consulta, campos do painel de filtros ([chave, rótulo, 'unico'?, chave das opções?]), fonte, rótulo no menu (opcional)]
export const PAGINAS_MAC = {
  'cnes': ['CNES', CNESMAC, 'cnes', BASE, 'CNES (DATASUS)'],
  'faturamento': ['Faturamento', FaturamentoMAC, 'faturamento', [['ano', 'Ano', 'fixo'], ...BASE], 'SIA/SIH (DATASUS)'],
  'faturamento-e-saida': ['Defasagem do faturamento · por mês de faturamento', FaturamentoSaidaMAC, 'faturamentoSaida', [['anoFat', 'Ano de faturamento', 'fixo'], ['mesFat', 'Mês de faturamento', 'fixo'], ['carater', 'Caráter de atendimento'], ['resolutividade', 'CIDs sensíveis à APS'], ...BASE], 'SIH/SUS (DATASUS)', 'Defasagem do faturamento'],
  'saida-e-faturamento': ['Defasagem do faturamento · por mês de alta', SaidaFaturamentoMAC, 'saidaFaturamento', [['anoSaida', 'Ano de alta', 'fixo'], ['mesSaida', 'Mês de alta', 'fixo'], ['carater', 'Caráter de atendimento'], ['resolutividade', 'CIDs sensíveis à APS'], ...BASE], 'SIH/SUS (DATASUS)'],
  'producao-ambulatorial': ['Produção Ambulatorial', AmbulatorialMAC, 'ambulatorial', [['ano', 'Ano', 'cruzado'], ['tipoProducao', 'Tipo de produção'], ['municipio', 'Município de residência do paciente', 'cruzado'], ...BASE,
    X.periodo, X.bpaC, X.sexo, X.municipio, X.uf, X.tipo, X.cbo, X.siaGrupo, X.siaSub, X.siaProc, X.estab], 'SIA/SUS (DATASUS)'],
  'internacoes': ['Internações', InternacoesMAC, 'internacoes', [['ano', 'Ano'], ['carater', 'Caráter de atendimento'], ['leito', 'Leito'], ['resolutividade', 'CID principal sensível à Atenção Básica?', 'unico'], ['complexidade', 'Complexidade'], ...BASE,
    X.periodo, X.procGrupo, X.procSub, X.proc, X.estab], 'SIH/SUS (DATASUS)'],
  'producao-hospitalar': ['Produção hospitalar', HospitalarMAC, 'hospitalar', [['ano', 'Ano'], ...BASE, X.periodo, X.spGrupo, X.spSub, X.spProc], 'SIH/SUS (DATASUS)'],
  'comparativo': ['Comparativo', ComparativoMAC, 'comparativo', [['procedimento', 'Procedimento', 'unico'], ['unidadesA', 'Estabelecimento A'], ['tipoUnidadeA', 'Tipo de unidade A'], ['anoA', 'Ano A', 'fixo'], ['unidadesB', 'Estabelecimento B'], ['tipoUnidadeB', 'Tipo de unidade B'], ['anoB', 'Ano B', 'fixo', 'ano']], 'SIA/SIH (DATASUS)'],
  'taxa-de-evolucao': ['Taxa de evolução', EvolucaoMAC, 'evolucao', [['procedimento', 'Análise por procedimento', 'unico'], ['ano', 'Ano', 'fixo'], ...BASE], 'SIA/SIH (DATASUS)'],
  'especialidades': ['Especialidades', EspecialidadesMAC, 'especialidades', [['ano', 'Ano', 'cruzado', 'anoEsp'], ...BASE, X.procGrupo, X.procSub], 'SIA/SIH (DATASUS)'],
  'reprocessamentos': ['Reprocessamentos', ReprocessamentosMAC, 'reprocessamentos', [['mesAlta', 'Mês da alta'], ...BASE], 'SIH/SUS (DATASUS)'],
  'detalhe': ['Detalhe', DetalheMAC, null, [], 'DATASUS'],
  'detalhe-sih': ['SIH', DetalheSIHMAC, 'detalheSIH', SIH_FILTROS, 'SIH/SUS (DATASUS)'],
  'detalhe-sia': ['SIA', DetalheSIAMAC, 'detalheSIA', SIH_FILTROS, 'SIA/SUS (DATASUS)'],
  'servicos-profissionais': ['Serviços profissionais', ServicosProfissionaisMAC, 'detalheSP', SIH_FILTROS, 'SIH/SUS (DATASUS), serviços profissionais'],
  'reprocessamentos-aih': ['Reprocessamentos AIH', ReprocessamentosAIHMAC, 'detalheReproc', [['mesAlta', 'Mês da alta'], ['erro', 'Erro'], ...BASE], 'SIH/SUS (DATASUS)']
};
