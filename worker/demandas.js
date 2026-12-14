// Demandas (tela Demandas): tarefas de prospecção de estudos e de correção do painel.
// Ficam num único JSON no R2 (tools/demandas.json). JSON, e não Parquet: são poucas centenas de registros, o arquivo é reescrito a cada
// alteração e o Worker não tem como gravar Parquet; o JSON compacto fica menor que o rodapé e o esquema de um Parquet nessa escala.
// Gravação com controle de concorrência: lê o arquivo com o ETag, altera e grava só se o ETag não mudou (senão tenta de novo).

export const CHAVE = 'tools/demandas.json';
export const TIPOS = ['prospeccao', 'desenvolvimento'];
export const MODELOS = ['aps', 'mac', 'mon'];
export const PRIORIDADES = ['baixa', 'media', 'alta'];
export const STATUS = ['a_fazer', 'em_andamento', 'aguardando_retorno', 'em_revisao', 'concluida', 'cancelada'];

const TENTATIVAS = 5;
const ID_MUNICIPIO = /^\d{7}$/, CAMINHO_TELA = /^[a-z0-9][a-z0-9\-/]{0,118}$/;

class ErroDemanda extends Error { constructor(mensagem, status = 400) { super(mensagem); this.status = status; } }
const falhar = (mensagem, status) => { throw new ErroDemanda(mensagem, status); };
export const ehErroDemanda = e => e instanceof ErroDemanda;

const texto = (valor, nome, { max, obrigatorio }) => {
  const t = typeof valor === 'string' ? valor.trim() : '';
  if (obrigatorio && !t) falhar(`Informe ${nome}.`);
  if (t.length > max) falhar(`${nome[0].toUpperCase() + nome.slice(1)} passa de ${max} caracteres.`);
  return t;
};
// Lista sem repetições, só com itens aceitos por `aceita`.
const lista = (valor, nome, { max, aceita, obrigatoria }) => {
  const itens = Array.isArray(valor) ? [...new Set(valor)] : [];
  if (obrigatoria && !itens.length) falhar(`Escolha ao menos ${nome}.`);
  if (itens.length > max) falhar(`Itens demais em ${nome}.`);
  if (!itens.every(aceita)) falhar(`Valor inválido em ${nome}.`);
  return itens;
};

// Confere e normaliza os campos enviados pelo formulário. `usuariosAtivos`: ids dos usuários que podem receber demandas.
export function validar(entrada, usuariosAtivos) {
  if (!entrada || typeof entrada !== 'object') falhar('Requisição inválida.');
  if (!TIPOS.includes(entrada.tipo)) falhar('Tipo de demanda inválido.');
  if (!PRIORIDADES.includes(entrada.prioridade)) falhar('Escolha a prioridade.');
  const modelos = lista(entrada.modelos, entrada.tipo === 'prospeccao' ? 'um modelo de estudo' : 'um painel', { max: 3, aceita: m => MODELOS.includes(m), obrigatoria: true });
  const base = { tipo: entrada.tipo, modelos, prioridade: entrada.prioridade };
  if (entrada.tipo === 'prospeccao') {
    const prazo = entrada.prazo ? String(entrada.prazo) : '';
    if (prazo && (!/^\d{4}-\d{2}-\d{2}$/.test(prazo) || Number.isNaN(Date.parse(prazo)))) falhar('Prazo inválido.');
    const ativos = new Set(usuariosAtivos);
    return {
      ...base,
      municipios: lista(entrada.municipios, 'um município', { max: 300, aceita: m => typeof m === 'string' && ID_MUNICIPIO.test(m), obrigatoria: true }),
      membros: lista(entrada.membros, 'um membro', { max: 60, aceita: m => Number.isInteger(m) && ativos.has(m), obrigatoria: true }),
      ...(prazo ? { prazo } : {})
    };
  }
  const telas = lista(entrada.telas, 'telas', { max: 60, aceita: t => typeof t === 'string' && CAMINHO_TELA.test(t) });
  const graficos = lista(entrada.graficos, 'gráficos', { max: 80, aceita: g => typeof g === 'string' && g.length > 0 && g.length <= 200 });
  return {
    ...base,
    titulo: texto(entrada.titulo, 'o título', { max: 140, obrigatorio: true }),
    descricao: texto(entrada.descricao, 'a descrição', { max: 4000, obrigatorio: true }),
    ...(telas.length ? { telas } : {}), ...(graficos.length ? { graficos } : {})
  };
}

const vazio = () => ({ v: 1, seq: 0, demandas: [] });

async function lerDocumento(env) {
  const objeto = await env.BUCKET.get(CHAVE);
  if (!objeto) return { doc: vazio(), etag: null };
  return { doc: await objeto.json(), etag: objeto.etag };
}

export async function listar(env) {
  return (await lerDocumento(env)).doc.demandas;
}

// Aplica `alterar(doc)` (devolve o resultado) e grava com condição; em conflito de gravação, relê e repete.
async function atualizar(env, alterar) {
  for (let i = 0; i < TENTATIVAS; i++) {
    const { doc, etag } = await lerDocumento(env);
    const resultado = alterar(doc);
    const gravado = await env.BUCKET.put(CHAVE, JSON.stringify(doc), {
      httpMetadata: { contentType: 'application/json', cacheControl: 'no-store' },
      onlyIf: etag ? { etagMatches: etag } : { etagDoesNotMatch: '*' }
    });
    if (gravado) return resultado;
  }
  falhar('Outra pessoa estava salvando ao mesmo tempo. Tente de novo.', 409);
}

const agora = () => new Date().toISOString().slice(0, 19) + 'Z';

export const criar = (env, campos, usuario) => atualizar(env, doc => {
  const t = agora(), demanda = { id: ++doc.seq, ...campos, status: 'a_fazer', criado_por: usuario, criado_em: t, atualizado_em: t, atualizado_por: usuario };
  doc.demandas.push(demanda);
  return demanda;
});

export const editar = (env, id, campos, usuario) => atualizar(env, doc => {
  const i = doc.demandas.findIndex(d => d.id === id);
  if (i < 0) falhar('Demanda não encontrada.', 404);
  const atual = doc.demandas[i];
  if (atual.tipo !== campos.tipo) falhar('O tipo da demanda não pode mudar.');
  const { id: _i, status, criado_por, criado_em } = atual;
  doc.demandas[i] = { id, ...campos, status, criado_por, criado_em, atualizado_em: agora(), atualizado_por: usuario };
  return doc.demandas[i];
});

// Exclusão definitiva; só quem criou a demanda pode excluí-la. O número não é reaproveitado (seq continua).
export const excluir = (env, id, usuario) => atualizar(env, doc => {
  const i = doc.demandas.findIndex(d => d.id === id);
  if (i < 0) falhar('Demanda não encontrada.', 404);
  if (doc.demandas[i].criado_por !== usuario) falhar('Só quem criou a demanda pode excluí-la.', 403);
  return doc.demandas.splice(i, 1)[0];
});

export const mudarStatus = (env, id, status, usuario) => atualizar(env, doc => {
  if (!STATUS.includes(status)) falhar('Status inválido.');
  const d = doc.demandas.find(x => x.id === id);
  if (!d) falhar('Demanda não encontrada.', 404);
  d.status = status; d.atualizado_em = agora(); d.atualizado_por = usuario;
  return d;
});
