import React, { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DICA, alternarOrdenacao, criarPredicado, direcaoInicial, ehMedida, filtrarOrdenar, inferirTipo, mascarar, LIMITE } from './tabela-logica.js';

// Tabela com filtro de texto por coluna (com máscara conforme o tipo do dado), ordenação composta, largura de coluna ajustável
// (arrastar a borda; duplo clique ajusta ao conteúdo) e renderização limitada a `passo` linhas.
// Filtros, ordenação e `topo(linhasFiltradas)` (cartões, totais) usam SEMPRE todas as `linhas`; o limite vale só para o que é desenhado.
//  colunas: [campo, título, formato?, opções?]  ·  opções: tipo (string) ou { tipo, casas, chave }
//    tipos: texto · digitos · alfanum · ano · mes · competencia · numero · percentual (se omitido, é inferido dos dados)
//    casas: casas decimais que o filtro compara (padrão 2) · chave: outro campo que define a ordem da coluna (ex.: número do mês)
const PLACEHOLDER = { texto: 'Filtrar', digitos: 'Nº', alfanum: 'Código', ano: 'AAAA', mes: 'Mês', competencia: 'MM/AAAA', numero: '>0 · 1..9', percentual: '>10 · 5..20' };
const ROTULO_ORDEM = {
  texto: ['A→Z', 'Z→A', 'de A a Z', 'de Z a A'], alfanum: ['A→Z', 'Z→A', 'de A a Z', 'de Z a A'],
  numero: ['1→9', '9→1', 'do menor ao maior', 'do maior ao menor'], percentual: ['1→9', '9→1', 'do menor ao maior', 'do maior ao menor'],
  digitos: ['1→9', '9→1', 'crescente', 'decrescente'], ano: ['1→9', '9→1', 'crescente', 'decrescente'],
  mes: ['cron.', 'cron.', 'do mais antigo ao mais recente', 'do mais recente ao mais antigo'], competencia: ['cron.', 'cron.', 'do mais antigo ao mais recente', 'do mais recente ao mais antigo']
};
const LARGURA_MIN = 64, LARGURA_INICIAL_MAX = 340, LARGURA_AUTO_MAX = 640, FOLGA_CABECALHO = 62;

const textoDaCelula = (c, l) => { const v = l[c.campo]; return v == null ? '' : String(c.formato ? c.formato(v, l) ?? '' : v); };

function medidor(el) {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  const estilo = el ? getComputedStyle(el) : null;
  const fonte = estilo ? `${estilo.fontStyle} ${estilo.fontWeight} ${estilo.fontSize} ${estilo.fontFamily}` : '13px sans-serif';
  const negrito = estilo ? `600 ${estilo.fontSize} ${estilo.fontFamily}` : '600 13px sans-serif';
  return { texto: t => { ctx.font = fonte; return ctx.measureText(t).width; }, titulo: t => { ctx.font = negrito; return ctx.measureText(t).width; } };
}
// Largura que cabe o título e o maior conteúdo da coluna, olhando TODAS as linhas.
function larguraIdeal(c, linhas, m, maximo) {
  let w = m.titulo(c.titulo) + FOLGA_CABECALHO;
  let maior = 0;
  for (const l of linhas) { const t = textoDaCelula(c, l); if (t.length > 0) { const x = m.texto(t); if (x > maior) maior = x; } }
  return Math.round(Math.min(Math.max(w, maior + 26, LARGURA_MIN), maximo));
}

export function TabelaAvancada({ colunas: especificacao, linhas, vazio = 'Sem registros para os filtros selecionados.', classe = '', passo = 100, classeCelula, dicaCelula, topo, nome = 'tabela', ajustarAltura = false }) {
  // As colunas costumam chegar como array novo a cada render: a identidade só muda se campo, título ou opções mudarem.
  const idEspecificacao = especificacao.map(c => c[0] + '~' + c[1] + '~' + JSON.stringify(c[3] ?? '')).join('|');
  const cols = useMemo(() => especificacao.map(([campo, titulo, formato, op]) => {
    const o = typeof op === 'string' ? { tipo: op } : op || {};
    return { campo, titulo, formato, tipo: o.tipo || inferirTipo(campo, linhas), casas: o.casas, chave: o.chave };
  }), [idEspecificacao, linhas]); // eslint-disable-line react-hooks/exhaustive-deps
  const assinatura = cols.map(c => c.campo).join('|');

  const total = linhas?.length || 0;
  const [filtros, setFiltros] = useState({}), [ordem, setOrdem] = useState([]), [visiveis, setVisiveis] = useState(passo), [larguras, setLarguras] = useState({});
  const tabelaRef = useRef(null), arrasto = useRef(null), rolagemRef = useRef(null), fimRef = useRef(null), [disponivel, setDisponivel] = useState(0);
  // Largura útil da área da tabela (sem a barra vertical): decide se a barra horizontal é mesmo necessária.
  useLayoutEffect(() => {
    const el = rolagemRef.current; if (!el) return;
    const medir = () => setDisponivel(el.clientWidth);
    medir(); const ro = new ResizeObserver(medir); ro.observe(el);
    return () => ro.disconnect();
  }, [!total]); // eslint-disable-line react-hooks/exhaustive-deps
  const filtrosAtrasados = useDeferredValue(filtros);

  const filtradas = useMemo(() => filtrarOrdenar(linhas || [], cols, filtrosAtrasados, ordem), [linhas, cols, filtrosAtrasados, ordem]);
  const filtrando = filtrosAtrasados !== filtros;
  useEffect(() => { setVisiveis(passo); }, [filtrosAtrasados, ordem, linhas, passo]);
  // Rolagem infinita: quando o fim da tabela se aproxima da tela, desenha mais `passo` linhas (o observador é refeito a cada lote, para continuar se o fim ainda estiver visível).
  useEffect(() => {
    const fim = fimRef.current; if (!fim) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) setVisiveis(a => Math.min(a + passo, filtradas.length)); }, { root: rolagemRef.current, rootMargin: '300px' });
    io.observe(fim);
    return () => io.disconnect();
  }, [visiveis, filtradas.length, passo]);

  // Larguras iniciais: ajustadas ao conteúdo (as que o usuário já mexeu são preservadas).
  useLayoutEffect(() => {
    if (!tabelaRef.current || !linhas?.length) return;
    const m = medidor(tabelaRef.current.querySelector('td') || tabelaRef.current);
    setLarguras(atual => {
      const proximo = {}; let mudou = false;
      for (const c of cols) { if (atual[c.campo]) proximo[c.campo] = atual[c.campo]; else { proximo[c.campo] = larguraIdeal(c, linhas, m, LARGURA_INICIAL_MAX); mudou = true; } }
      return mudou || Object.keys(atual).length !== cols.length ? proximo : atual;
    });
  }, [assinatura, linhas]);

  const ajustar = useCallback(campo => {
    const c = cols.find(x => x.campo === campo), m = medidor(tabelaRef.current?.querySelector('td') || tabelaRef.current);
    setLarguras(a => ({ ...a, [campo]: larguraIdeal(c, linhas, m, LARGURA_AUTO_MAX) }));
  }, [cols, linhas]);
  const ajustarTodas = () => { const m = medidor(tabelaRef.current?.querySelector('td') || tabelaRef.current); setLarguras(Object.fromEntries(cols.map(c => [c.campo, larguraIdeal(c, linhas, m, LARGURA_AUTO_MAX)]))); };

  const comecarArrasto = (ev, campo) => {
    if (ev.button !== 0) return;
    ev.preventDefault(); ev.currentTarget.setPointerCapture(ev.pointerId);
    // Com a tabela esticada para preencher o espaço, as larguras exibidas são maiores que as guardadas: o arrasto parte das exibidas.
    const reais = {}; tabelaRef.current?.querySelectorAll('thead th').forEach((th, i) => { reais[cols[i].campo] = Math.round(th.getBoundingClientRect().width); });
    setLarguras(l => ({ ...l, ...reais }));
    arrasto.current = { campo, x: ev.clientX, w: reais[campo] || larguras[campo] || LARGURA_MIN };
  };
  const arrastar = ev => { const a = arrasto.current; if (a) setLarguras(l => ({ ...l, [a.campo]: Math.max(LARGURA_MIN, Math.round(a.w + ev.clientX - a.x)) })); };
  const soltar = () => { arrasto.current = null; };
  const teclaAlca = (ev, campo) => {
    if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') { ev.preventDefault(); setLarguras(l => ({ ...l, [campo]: Math.max(LARGURA_MIN, (l[campo] || LARGURA_MIN) + (ev.key === 'ArrowRight' ? 16 : -16)) })); }
    else if (ev.key === 'Enter') { ev.preventDefault(); ajustar(campo); }
  };

  const filtrosAtivos = cols.filter(c => (filtros[c.campo] || '').trim()).length;
  // ajustarAltura: a área de rolagem ocupa a altura que sobra na janela (do topo da tabela até o rodapé da página), para a página não rolar.
  // Reajusta quando a janela muda, quando os cartões acima mudam de altura e quando o filtro altera a quantidade de linhas.
  useLayoutEffect(() => {
    const el = rolagemRef.current;
    if (!ajustarAltura || !el) return;
    const art = el.closest('article') || document.body;
    const encaixar = () => {
      const topo = el.getBoundingClientRect().top + window.scrollY;
      const abaixo = art.getBoundingClientRect().bottom - el.getBoundingClientRect().bottom;
      el.style.maxHeight = Math.max(220, Math.floor(window.innerHeight - topo - abaixo - 4)) + 'px';
    };
    encaixar();
    window.addEventListener('resize', encaixar);
    const acima = el.closest('.bi-tav'), obs = new ResizeObserver(encaixar);
    [...(acima?.children || [])].filter(c => c !== el).forEach(c => obs.observe(c));
    return () => { window.removeEventListener('resize', encaixar); obs.disconnect(); el.style.maxHeight = ''; };
  }, [ajustarAltura, filtradas.length, total, filtrosAtivos]);

  if (!total) return <div className="bi-panel-empty">{vazio}</div>;

  const largura = cols.reduce((s, c) => s + (larguras[c.campo] || LARGURA_MIN), 0);
  // Se as colunas cabem (com 2px de tolerância para arredondamento e bordas), a tabela ocupa 100% e não há rolagem horizontal.
  const cabe = disponivel > 0 && largura <= disponivel + 2;
  const mostradas = filtradas.slice(0, visiveis);
  const fmtN = n => n.toLocaleString('pt-BR');

  return <div className={'bi-tav ' + classe}>
    {topo?.(filtradas)}
    <div className="bi-tav-barra">
      <span role="status" aria-live="polite">{filtradas.length === total ? `${fmtN(total)} linhas` : `${fmtN(filtradas.length)} de ${fmtN(total)} linhas`}{filtrando ? ' · atualizando…' : ''}</span>
      <div className="bi-tav-acoes">
        <button type="button" className="btn" disabled={!filtrosAtivos} onClick={() => setFiltros({})}>Limpar filtros{filtrosAtivos ? ` (${filtrosAtivos})` : ''}</button>
        <button type="button" className="btn" disabled={!ordem.length} onClick={() => setOrdem([])}>Limpar ordenação{ordem.length ? ` (${ordem.length})` : ''}</button>
        <button type="button" className="btn" onClick={ajustarTodas} title="Ajusta a largura de todas as colunas ao conteúdo">Ajustar colunas</button>
      </div>
    </div>
    <div ref={rolagemRef} className={'bi-table-scroll bi-tav-scroll' + (ajustarAltura ? ' bi-tav-ajusta' : '')} style={cabe ? { overflowX: 'hidden' } : undefined}>
      <table ref={tabelaRef} style={{ width: cabe ? '100%' : largura, minWidth: '100%', tableLayout: 'fixed' }} aria-label={nome}>
        <colgroup>{cols.map(c => <col key={c.campo} style={{ width: larguras[c.campo] || LARGURA_MIN }}/>)}</colgroup>
        <thead><tr>{cols.map(c => {
          const pos = ordem.findIndex(o => o.campo === c.campo), o = ordem[pos];
          const rotulos = ROTULO_ORDEM[c.tipo] || ROTULO_ORDEM.texto, inicial = direcaoInicial(c.tipo);
          const proxima = !o ? inicial : o.dir === inicial ? (inicial === 'asc' ? 'desc' : 'asc') : null;
          const textoOrdem = d => rotulos[d === 'asc' ? 2 : 3];
          const predicado = criarPredicado(c.tipo, filtros[c.campo], { casas: c.casas });
          const direita = ehMedida(c.tipo);
          return <th key={c.campo} scope="col" className={direita ? 'bi-tav-num' : ''} aria-sort={o ? (o.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
            <div className="bi-tav-cab">
              <span className="bi-tav-tit" title={c.titulo}>{c.titulo}</span>
              <button type="button" className={'bi-tav-ord' + (o ? ' ativo' : '')} onClick={() => setOrdem(a => alternarOrdenacao(a, c.campo, c.tipo))}
                aria-label={`Ordenar ${c.titulo}: ${proxima ? textoOrdem(proxima) : 'remover ordenação'}`}
                title={o ? `Ordenado ${textoOrdem(o.dir)}${ordem.length > 1 ? ` (critério ${pos + 1} de ${ordem.length})` : ''}. Clique para ${proxima ? 'inverter' : 'remover'}.` : `Ordenar ${textoOrdem(inicial)}`}>
                {o ? <>{rotulos[o.dir === 'asc' ? 0 : 1]}{ordem.length > 1 && <sup>{pos + 1}</sup>}</> : '⇅'}
              </button>
            </div>
            <input type="text" className={'bi-tav-filtro' + (predicado.incompleto ? ' invalido' : '') + (direita ? ' bi-tav-num' : '')} value={filtros[c.campo] || ''}
              inputMode={ehMedida(c.tipo) ? 'decimal' : ['digitos', 'ano'].includes(c.tipo) ? 'numeric' : 'text'} autoComplete="off" spellCheck={false}
              maxLength={LIMITE[c.tipo] || 60} placeholder={PLACEHOLDER[c.tipo] || 'Filtrar'} title={DICA[c.tipo] || DICA.texto} aria-label={`Filtrar ${c.titulo}`}
              aria-invalid={predicado.incompleto ? 'true' : undefined}
              onChange={ev => { const v = mascarar(c.tipo, ev.target.value); setFiltros(f => ({ ...f, [c.campo]: v })); }}
              onKeyDown={ev => { if (ev.key === 'Escape' && filtros[c.campo]) { ev.stopPropagation(); setFiltros(f => ({ ...f, [c.campo]: '' })); } }}/>
            <span className="bi-tav-alca" role="separator" aria-orientation="vertical" aria-label={`Largura de ${c.titulo}`} tabIndex={0} title="Arraste para redimensionar · duplo clique ajusta ao conteúdo"
              onPointerDown={ev => comecarArrasto(ev, c.campo)} onPointerMove={arrastar} onPointerUp={soltar} onPointerCancel={soltar}
              onDoubleClick={() => ajustar(c.campo)} onKeyDown={ev => teclaAlca(ev, c.campo)}/>
          </th>;
        })}</tr></thead>
        <tbody>
          {mostradas.map((l, i) => <tr key={i}>{cols.map(c => {
            const t = textoDaCelula(c, l);
            return <td key={c.campo} className={(ehMedida(c.tipo) ? 'bi-tav-num ' : '') + (classeCelula?.(c.campo, l) || '')} title={dicaCelula?.(c.campo, l) || t || undefined}>{t}</td>;
          })}</tr>)}
          {!filtradas.length && <tr><td className="bi-tav-vazio" colSpan={cols.length}>Nenhuma linha corresponde aos filtros das colunas.</td></tr>}
        </tbody>
      </table>
      {visiveis < filtradas.length && <div ref={fimRef} className="bi-tav-fim" aria-hidden="true"/>}
    </div>
  </div>;
}
