// Lógica das tabelas com filtro por coluna e ordenação composta (sem React, para poder ser testada isoladamente).
// Tudo aqui opera sobre TODAS as linhas recebidas; quem desenha limita só o que vai para a tela.

export const normalizar = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

// Mês (1–12) a partir de número ou de nome (inteiro ou abreviado: "mar", "março").
export function chaveMes(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return v >= 1 && v <= 12 ? v : null;
  const t = normalizar(v).trim();
  if (/^\d{1,2}$/.test(t)) { const m = Number(t); return m >= 1 && m <= 12 ? m : null; }
  if (t.length < 3) return null;
  const i = MESES.findIndex(m => m.startsWith(t.slice(0, 3)));
  return i < 0 ? null : i + 1;
}

// Competência como número AAAAMM, a partir de 'AAAA-MM', 'AAAAMM', 'MM/AAAA' ou 'jan/AAAA'.
export function chaveCompetencia(v) {
  if (v == null || v === '') return null;
  const t = normalizar(v).trim();
  let m = /^(\d{4})-(\d{1,2})/.exec(t) || /^(\d{4})(\d{2})$/.exec(t);
  if (m) return Number(m[1]) * 100 + Number(m[2]);
  m = /^(\d{1,2})[/-](\d{4})$/.exec(t);
  if (m) return Number(m[2]) * 100 + Number(m[1]);
  m = /^([a-z]{3,})\.?[/ -]+(\d{4})$/.exec(t);
  if (m) { const mes = chaveMes(m[1]); return mes ? Number(m[2]) * 100 + mes : null; }
  return null;
}
const doisDigitos = n => String(n).padStart(2, '0');
export const competenciaMMAAAA = v => { const k = chaveCompetencia(v); return k == null ? '' : doisDigitos(k % 100) + '/' + Math.floor(k / 100); };

// Tipos de coluna: texto, digitos (códigos, AIH), alfanum (CID), ano, mes, competencia, numero, percentual.
export const ehMedida = tipo => tipo === 'numero' || tipo === 'percentual';
export const ehNumerico = ehMedida;

export function inferirTipo(campo, linhas) {
  let vistos = 0, numeros = 0, competencias = 0;
  for (const l of linhas) {
    const v = l[campo];
    if (v == null || v === '') continue;
    if (++vistos > 300) break;
    if (typeof v === 'number') numeros++;
    else if (typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v)) competencias++;
  }
  if (vistos && numeros === vistos) return 'numero';
  if (vistos && competencias === vistos) return 'competencia';
  return 'texto';
}

// ---------------------------------------------------------------- Máscara dos campos de filtro
export const LIMITE = { texto: 60, digitos: 20, alfanum: 12, ano: 4, mes: 12, competencia: 12, numero: 30, percentual: 30 };
export function mascarar(tipo, entrada) {
  let s = String(entrada ?? '');
  switch (tipo) {
    case 'digitos': s = s.replace(/\D/g, ''); break;
    case 'ano': s = s.replace(/\D/g, ''); break;
    case 'alfanum': s = s.replace(/[^0-9A-Za-z.]/g, '').toUpperCase(); break;
    case 'mes': s = s.replace(/[^0-9A-Za-zÀ-ÿ]/g, ''); break;
    case 'competencia': {
      s = s.replace(/[^0-9A-Za-zÀ-ÿ/]/g, '');
      if (/^\d*$/.test(s)) { s = s.slice(0, 6); if (s.length > 2) s = s.slice(0, 2) + '/' + s.slice(2); }
      else { const [a, ...r] = s.split('/'); s = a.slice(0, 9) + (r.length ? '/' + r.join('').replace(/\D/g, '').slice(0, 4) : ''); }
      break;
    }
    case 'numero': case 'percentual':
      s = s.replace(/[^0-9.,<>=!-]/g, ''); break;
    default: s = s.replace(/[\u0000-\u001f\u007f]/g, '');
  }
  return s.slice(0, LIMITE[tipo] || LIMITE.texto);
}

export const DICA = {
  texto: 'Contém (ignora acentos e maiúsculas)', digitos: 'Somente números', alfanum: 'Código (ex.: A09)', ano: 'AAAA', mes: 'Nome ou nº do mês', competencia: 'MM/AAAA ou mmm/AAAA',
  numero: 'Ex.: >1000 · 10..50 · =0', percentual: 'Ex.: >10 · 5..20 (em %)'
};

// ---------------------------------------------------------------- Filtro numérico estilo planilha: >n  >=n  <n  <=n  =n  <>n  n  a..b
function numeroBR(texto) {
  const t = texto.replace(/\s/g, '').replace(/\./g, '').replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  return Number(t);
}
export function analisarExpressaoNumerica(texto) {
  const s = String(texto ?? '').trim();
  if (!s) return null;
  if (s.includes('..')) {
    const [a, b, ...resto] = s.split('..');
    if (resto.length) return { erro: true };
    const x = numeroBR(a), y = numeroBR(b ?? '');
    return x == null || y == null ? { erro: true } : { op: 'entre', a: Math.min(x, y), b: Math.max(x, y) };
  }
  const m = /^(>=|<=|<>|!=|>|<|=)?(.*)$/.exec(s);
  const x = numeroBR(m[2]);
  if (x == null) return { erro: true };
  return { op: m[1] === '!=' ? '<>' : m[1] || '=', a: x };
}
function predicadoNumerico(texto, escala = 1, casas = 2) {
  const e = analisarExpressaoNumerica(texto);
  if (!e) return { vazio: true };
  if (e.erro) return { incompleto: true };
  const f = 10 ** casas, arred = v => Math.round(v * f + (v < 0 ? -1e-9 : 1e-9)) / f;
  const teste = v => {
    if (v == null || v === '' || !Number.isFinite(Number(v))) return false;
    const x = arred(Number(v) * escala);
    switch (e.op) {
      case 'entre': return x >= arred(e.a) && x <= arred(e.b);
      case '>': return x > arred(e.a); case '>=': return x >= arred(e.a);
      case '<': return x < arred(e.a); case '<=': return x <= arred(e.a);
      case '<>': return x !== arred(e.a);
      default: return x === arred(e.a);
    }
  };
  return { teste };
}

// Predicado de uma coluna: { vazio } sem filtro, { incompleto } para expressão ainda inválida (não filtra), { teste(valor, texto) }.
export function criarPredicado(tipo, texto, opcoes = {}) {
  const bruto = String(texto ?? '').trim();
  if (!bruto) return { vazio: true };
  if (tipo === 'numero') return predicadoNumerico(bruto, 1, opcoes.casas ?? 2);
  if (tipo === 'percentual') return predicadoNumerico(bruto, 100, opcoes.casas ?? 2);
  const q = normalizar(bruto);
  if (tipo === 'ano' || tipo === 'digitos') return { teste: (v, t) => normalizar(t ?? v).includes(q) };
  if (tipo === 'alfanum') return { teste: (v, t) => normalizar(t ?? v).includes(q) };
  if (tipo === 'mes') {
    if (/^\d+$/.test(q)) return { teste: v => chaveMes(v) === Number(q) };
    return { teste: (v, t) => normalizar(t ?? v).includes(q) || normalizar(typeof v === 'number' ? MESES[v - 1] : v).includes(q) };
  }
  if (tipo === 'competencia') {
    return { teste: (v, t) => normalizar(t ?? v).includes(q) || competenciaMMAAAA(v).includes(q) || normalizar(v).includes(q) };
  }
  const termos = q.split(/\s+/).filter(Boolean);
  return { teste: (v, t) => { const alvo = normalizar(t ?? v); return termos.every(x => alvo.includes(x)); } };
}

// ---------------------------------------------------------------- Ordenação
const collator = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });
export function chaveOrdenacao(tipo, v) {
  if (v == null || v === '') return null;
  switch (tipo) {
    case 'numero': case 'percentual': case 'ano': { const n = Number(v); return Number.isFinite(n) ? n : null; }
    case 'mes': return chaveMes(v);
    case 'competencia': return chaveCompetencia(v);
    default: return String(v);
  }
}
const textual = tipo => !['numero', 'percentual', 'ano', 'mes', 'competencia'].includes(tipo);

// Direção da 1ª ordenação: texto/código A→Z; medidas e períodos começam do maior / mais recente.
export const direcaoInicial = tipo => textual(tipo) ? 'asc' : 'desc';

// Ordenação composta (regra do Excel, "do mais significativo ao menos"): `ordem` = [{ campo, dir }], o 1º é a chave principal.
//  - Coluna já ordenada: inverte a direção no mesmo lugar; no terceiro clique sai da lista (as demais continuam).
//  - Coluna nova que AGRUPA (texto, código, ano, mês, competência): vira a chave principal e as anteriores ficam como desempate dentro de cada grupo.
//  - Coluna nova que MEDE (valores, quantidades, percentuais): é um ranking global, que as ordenações anteriores quebrariam, então elas se desfazem.
export function alternarOrdenacao(ordem, campo, tipo) {
  const i = ordem.findIndex(o => o.campo === campo);
  const inicial = direcaoInicial(tipo);
  if (i >= 0) {
    if (ordem[i].dir === inicial) return ordem.map((o, j) => j === i ? { ...o, dir: inicial === 'asc' ? 'desc' : 'asc' } : o);
    return ordem.filter((_, j) => j !== i);
  }
  const nova = { campo, dir: inicial };
  return ehMedida(tipo) ? [nova] : [nova, ...ordem];
}

// Aplica filtros (valor por campo) e ordenação sobre todas as linhas. `colunas`: [{ campo, tipo, formato, casas }].
export function filtrarOrdenar(linhas, colunas, filtros, ordem) {
  const porCampo = new Map(colunas.map(c => [c.campo, c]));
  const ativos = [];
  for (const c of colunas) {
    const p = criarPredicado(c.tipo, filtros[c.campo], { casas: c.casas });
    if (p.teste) ativos.push([c, p.teste]);
  }
  // Texto formatado de cada célula só é calculado para colunas filtradas por texto.
  let saida = linhas;
  if (ativos.length) {
    saida = linhas.filter(l => ativos.every(([c, teste]) => {
      const v = l[c.campo];
      return ehMedida(c.tipo) ? teste(v) : teste(v, v == null ? '' : c.formato ? c.formato(v, l) ?? '' : v);
    }));
  }
  const chaves = ordem.filter(o => porCampo.has(o.campo));
  if (!chaves.length) return saida;
  const pre = saida.map((l, i) => ({ l, i, k: chaves.map(o => { const c = porCampo.get(o.campo); return c.chave ? chaveOrdenacao('numero', l[c.chave]) : chaveOrdenacao(c.tipo, l[o.campo]); }) }));
  pre.sort((a, b) => {
    for (let j = 0; j < chaves.length; j++) {
      const x = a.k[j], y = b.k[j];
      if (x == null || y == null) { if (x == null && y == null) continue; return x == null ? 1 : -1; } // vazios sempre por último
      const c = typeof x === 'number' && typeof y === 'number' ? x - y : collator.compare(String(x), String(y));
      if (c) return chaves[j].dir === 'desc' ? -c : c;
    }
    return a.i - b.i;
  });
  return pre.map(p => p.l);
}
