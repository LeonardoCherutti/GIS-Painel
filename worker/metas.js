// Metas e problemas do município (tela Metas e problemas do Monitoramento): cadastro feito direto no painel.
// Ficam num único JSON na raiz da pasta do município no R2 (monitoramento/<ibge6>/metas.json), fora das pastas de versão dos Parquets,
// de modo que a publicação de dados novos pelo Pipeline nunca o apaga. Um único arquivo por município, sempre reescrito (nunca um arquivo novo):
// cadastro, edição, exclusão e o estado das metas calculado pelo painel alteram este mesmo arquivo.
// Gravação com controle de concorrência: lê o arquivo com o ETag, altera e grava só se o ETag não mudou (senão tenta de novo).

export const chaveMetas = ibge => `monitoramento/${ibge}/metas.json`;
export const ID_MUNICIPIO = /^\d{6}$/;

export const SETORES = ['faturamento', 'cnes', 'gestao', 'regulacao', 'atencao_primaria', 'media_alta_complexidade', 'vigilancia', 'assistencia_farmaceutica',
  'financeiro', 'recursos_humanos', 'infraestrutura', 'outros'];
export const PRIORIDADES = ['baixa', 'media', 'alta'];
export const STATUS_PROBLEMA = ['aberto', 'em_andamento', 'resolvido', 'cancelado'];
export const STATUS_META = ['pendente', 'em_andamento', 'atingida', 'nao_atingida'];
export const SENTIDOS = ['maior', 'menor'];

const MAX_ITENS = 500, TENTATIVAS = 5;
const CODIGO_INDICADOR = /^[A-Z0-9_]{2,60}$/, DATA = /^\d{4}-\d{2}-\d{2}$/, COMPETENCIA = /^\d{6}$/;

class ErroMetas extends Error { constructor(mensagem, status = 400) { super(mensagem); this.status = status; } }
const falhar = (mensagem, status) => { throw new ErroMetas(mensagem, status); };
export const ehErroMetas = e => e instanceof ErroMetas;

const texto = (valor, nome, { max, obrigatorio }) => {
  const t = typeof valor === 'string' ? valor.trim() : '';
  if (obrigatorio && !t) falhar(`Informe ${nome}.`);
  if (t.length > max) falhar(`${nome[0].toUpperCase() + nome.slice(1)} passa de ${max} caracteres.`);
  return t;
};
const escolha = (valor, aceitos, mensagem) => { if (!aceitos.includes(valor)) falhar(mensagem); return valor; };
const dataValida = valor => DATA.test(valor) && !Number.isNaN(Date.parse(valor));

export const hojeIso = (agora = new Date()) => agora.toISOString().slice(0, 10);
const carimbo = () => new Date().toISOString().slice(0, 19) + 'Z';

// Campos comuns: descrição, setor, prioridade e prazo (opcional).
function comuns(entrada) {
  if (!entrada || typeof entrada !== 'object') falhar('Requisição inválida.');
  const prazo = entrada.prazo ? String(entrada.prazo) : '';
  if (prazo && !dataValida(prazo)) falhar('Prazo inválido.');
  return {
    descricao: texto(entrada.descricao, 'a descrição', { max: 1000, obrigatorio: true }),
    setor: escolha(entrada.setor, SETORES, 'Escolha o setor.'),
    prioridade: escolha(entrada.prioridade, PRIORIDADES, 'Escolha a prioridade.'),
    ...(prazo ? { prazo } : {})
  };
}

export const validarProblema = entrada => ({ ...comuns(entrada), status: escolha(entrada.status ?? 'aberto', STATUS_PROBLEMA, 'Estado inválido.') });

// Meta: vinculada a um indicador (indicador + valor-alvo + sentido), o estado é calculado pelo painel; sem indicador, o estado é manual.
// `problemas`: ids dos problemas existentes (uma meta pode estar ligada a um deles).
export function validarMeta(entrada, problemas = []) {
  const base = comuns(entrada);
  const problema = entrada.problema ? String(entrada.problema) : '';
  if (problema && !problemas.includes(problema)) falhar('O problema relacionado não existe.');
  const codigo = entrada.indicador ? String(entrada.indicador) : '';
  const campos = { ...base, ...(problema ? { problema } : {}), status: escolha(entrada.status ?? 'pendente', STATUS_META, 'Estado inválido.') };
  if (!codigo) return campos;
  if (!CODIGO_INDICADOR.test(codigo)) falhar('Indicador inválido.');
  const alvo = typeof entrada.valor_alvo === 'string' ? Number(entrada.valor_alvo.replace(',', '.')) : entrada.valor_alvo;
  if (typeof alvo !== 'number' || !Number.isFinite(alvo) || Math.abs(alvo) > 1e12) falhar('Informe o valor-alvo do indicador.');
  return { ...campos, indicador: codigo, valor_alvo: alvo, sentido: escolha(entrada.sentido, SENTIDOS, 'Escolha se a meta é de alta ou de queda do indicador.') };
}

// Estado de uma meta, dados o valor mais recente do indicador e a data de hoje. Só mexe no que o painel consegue inferir:
//  - meta vinculada a indicador e com valor: atingida quando o valor alcança o alvo; senão, não atingida se o prazo venceu, ou em andamento;
//  - demais casos (sem indicador ou sem valor): o estado é do usuário, e só passa sozinho para "não atingida" quando o prazo vence com a meta
//    ainda pendente ou em andamento.
export function estadoDaMeta(meta, valor, hoje) {
  const vencida = !!meta.prazo && meta.prazo < hoje;
  if (meta.indicador && typeof valor === 'number' && Number.isFinite(valor)) {
    if (meta.sentido === 'menor' ? valor <= meta.valor_alvo : valor >= meta.valor_alvo) return 'atingida';
    return vencida ? 'nao_atingida' : 'em_andamento';
  }
  return vencida && (meta.status === 'pendente' || meta.status === 'em_andamento') ? 'nao_atingida' : meta.status;
}

const vazio = () => ({ v: 1, seq: { problema: 0, meta: 0 }, problemas: [], metas: [] });

async function lerDocumento(env, ibge) {
  const objeto = await env.BUCKET.get(chaveMetas(ibge));
  if (!objeto) return { doc: vazio(), etag: null };
  return { doc: await objeto.json(), etag: objeto.etag };
}

export async function ler(env, ibge) {
  if (!ID_MUNICIPIO.test(ibge)) falhar('Município inválido.');
  return (await lerDocumento(env, ibge)).doc;
}

// Aplica `alterar(doc)`, que devolve { resultado, alterado }, e grava com condição; sem alteração, nada é gravado.
// Em conflito de gravação, relê e repete.
async function atualizar(env, ibge, alterar) {
  for (let i = 0; i < TENTATIVAS; i++) {
    const { doc, etag } = await lerDocumento(env, ibge);
    const { resultado, alterado } = alterar(doc);
    if (!alterado) return { doc, resultado };
    const gravado = await env.BUCKET.put(chaveMetas(ibge), JSON.stringify(doc), {
      httpMetadata: { contentType: 'application/json', cacheControl: 'no-store' },
      onlyIf: etag ? { etagMatches: etag } : { etagDoesNotMatch: '*' }
    });
    if (gravado) return { doc, resultado };
  }
  falhar('Outra pessoa estava salvando ao mesmo tempo. Tente de novo.', 409);
}

const LISTA = { problema: 'problemas', meta: 'metas' };
const PREFIXO = { problema: 'P', meta: 'M' };
const lista = (doc, tipo) => doc[LISTA[tipo] ?? falhar('Tipo inválido.')];

export async function criar(env, ibge, tipo, entrada, usuario) {
  if (!ID_MUNICIPIO.test(ibge)) falhar('Município inválido.');
  if (!await env.BUCKET.head(`monitoramento/${ibge}/manifest.json`)) falhar('Município sem monitoramento publicado.', 404);
  return (await atualizar(env, ibge, doc => {
    const itens = lista(doc, tipo);
    if (itens.length >= MAX_ITENS) falhar('Limite de itens cadastrados atingido.');
    const campos = tipo === 'problema' ? validarProblema(entrada) : validarMeta(entrada, doc.problemas.map(p => p.id));
    const t = carimbo(), id = PREFIXO[tipo] + ++doc.seq[tipo];
    const novo = { id, ...campos, criado_por: usuario, criado_em: t, atualizado_por: usuario, atualizado_em: t };
    itens.push(novo);
    return { resultado: novo, alterado: true };
  })).doc;
}

export async function editar(env, ibge, tipo, id, entrada, usuario) {
  if (!ID_MUNICIPIO.test(ibge)) falhar('Município inválido.');
  return (await atualizar(env, ibge, doc => {
    const itens = lista(doc, tipo), i = itens.findIndex(x => x.id === id);
    if (i < 0) falhar('Registro não encontrado.', 404);
    const atual = itens[i];
    const campos = tipo === 'problema' ? validarProblema(entrada) : validarMeta(entrada, doc.problemas.map(p => p.id));
    const { criado_por, criado_em } = atual;
    // Meta vinculada a indicador: o estado vem do cálculo do painel, não do formulário.
    if (tipo === 'meta' && campos.indicador) {
      campos.status = atual.indicador === campos.indicador ? atual.status : 'pendente';
      for (const c of ['valor_atual', 'competencia']) if (atual.indicador === campos.indicador && atual[c] != null) campos[c] = atual[c];
    }
    itens[i] = { id, ...campos, criado_por, criado_em, atualizado_por: usuario, atualizado_em: carimbo() };
    return { resultado: itens[i], alterado: true };
  })).doc;
}

// Exclusão definitiva. O número não é reaproveitado (seq continua). Metas ligadas ao problema excluído ficam sem problema.
export async function excluir(env, ibge, tipo, id) {
  if (!ID_MUNICIPIO.test(ibge)) falhar('Município inválido.');
  return (await atualizar(env, ibge, doc => {
    const itens = lista(doc, tipo), i = itens.findIndex(x => x.id === id);
    if (i < 0) falhar('Registro não encontrado.', 404);
    itens.splice(i, 1);
    if (tipo === 'problema') for (const m of doc.metas) if (m.problema === id) delete m.problema;
    return { resultado: id, alterado: true };
  })).doc;
}

// Estado manual (metas sem indicador e problemas). Meta vinculada a indicador tem o estado calculado.
export async function mudarEstado(env, ibge, tipo, id, status, usuario) {
  if (!ID_MUNICIPIO.test(ibge)) falhar('Município inválido.');
  return (await atualizar(env, ibge, doc => {
    const itens = lista(doc, tipo), item = itens.find(x => x.id === id);
    if (!item) falhar('Registro não encontrado.', 404);
    escolha(status, tipo === 'problema' ? STATUS_PROBLEMA : STATUS_META, 'Estado inválido.');
    if (item.indicador) falhar('O estado desta meta é calculado a partir do indicador.');
    if (item.status === status) return { resultado: item, alterado: false };
    Object.assign(item, { status, atualizado_por: usuario, atualizado_em: carimbo() });
    return { resultado: item, alterado: true };
  })).doc;
}

// Inferência do painel: recebe o valor mais recente de cada indicador vinculado (`valores`: [{ id, valor_atual, competencia }]) e atualiza o
// estado e o valor atual das metas. Também vence sozinhas as metas sem indicador cujo prazo passou. Só grava se algo mudou.
export async function sincronizar(env, ibge, valores, agora = new Date()) {
  if (!ID_MUNICIPIO.test(ibge)) falhar('Município inválido.');
  if (!Array.isArray(valores) || valores.length > MAX_ITENS) falhar('Requisição inválida.');
  const dados = new Map();
  for (const v of valores) {
    const numero = v?.valor_atual;
    if (typeof v?.id !== 'string' || (numero != null && (typeof numero !== 'number' || !Number.isFinite(numero)))) falhar('Valor inválido.');
    if (v.competencia != null && !COMPETENCIA.test(String(v.competencia))) falhar('Competência inválida.');
    dados.set(v.id, { valor: numero ?? null, competencia: v.competencia ? String(v.competencia) : null });
  }
  const hoje = hojeIso(agora);
  return (await atualizar(env, ibge, doc => {
    let alterado = false;
    for (const m of doc.metas) {
      const novo = dados.get(m.id), valor = m.indicador ? (novo ? novo.valor : (m.valor_atual ?? null)) : null;
      const status = estadoDaMeta(m, valor, hoje), competencia = novo?.competencia ?? m.competencia ?? null;
      const mudou = status !== m.status || (m.indicador && novo && (valor !== (m.valor_atual ?? null) || competencia !== (m.competencia ?? null)));
      if (!mudou) continue;
      m.status = status;
      if (m.indicador && novo) {
        if (valor == null) { delete m.valor_atual; delete m.competencia; } else { m.valor_atual = valor; m.competencia = competencia; }
      }
      m.atualizado_em = carimbo(); m.atualizado_por = null; // alteração feita pelo painel, não por uma pessoa
      alterado = true;
    }
    return { resultado: null, alterado };
  })).doc;
}
