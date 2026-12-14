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

// Imagens coladas na descrição (variante Desenvolvimento): cada uma é um WebP já convertido no navegador (lado maior ≤ 1600 px, qualidade 85),
// guardado em tools/imagens/<demanda>-<n>.webp e citado no texto como "[Imagem #n]". O Worker confere tamanho e formato; a demanda lista em
// `imagens` só as que ainda aparecem no texto.
export const IMAGEM_MAX_BYTES = 450 * 1024, IMAGENS_MAX = 20;
const ETIQUETA = /\[Imagem #(\d+)\]/g;
export const chaveImagem = (id, n) => `tools/imagens/${id}-${n}.webp`;
const citadas = texto => [...new Set([...String(texto ?? '').matchAll(ETIQUETA)].map(m => Number(m[1])))];

export function lerImagens(entrada) {
  if (entrada == null) return [];
  if (!Array.isArray(entrada) || entrada.length > IMAGENS_MAX) falhar('Imagens demais na demanda.');
  const vistos = new Set();
  return entrada.map(i => {
    const n = Number(i?.n);
    if (!Number.isInteger(n) || n < 1 || n > 999 || vistos.has(n) || typeof i.dados !== 'string') falhar('Imagem inválida.');
    vistos.add(n);
    if (i.dados.length > Math.ceil(IMAGEM_MAX_BYTES / 3) * 4 + 4) falhar(`A Imagem #${n} passa do limite de ${IMAGEM_MAX_BYTES / 1024} KB.`);
    let bytes;
    try { bytes = Uint8Array.from(atob(i.dados), c => c.charCodeAt(0)); } catch { falhar(`A Imagem #${n} está corrompida.`); }
    if (bytes.length > IMAGEM_MAX_BYTES) falhar(`A Imagem #${n} passa do limite de ${IMAGEM_MAX_BYTES / 1024} KB.`);
    const texto = (de, ate) => String.fromCharCode(...bytes.subarray(de, ate));
    if (bytes.length < 12 || texto(0, 4) !== 'RIFF' || texto(8, 12) !== 'WEBP') falhar(`A Imagem #${n} não é um WebP válido.`);
    return { n, bytes };
  });
}

const gravarImagens = (env, id, imagens) => Promise.all(imagens.map(i => env.BUCKET.put(chaveImagem(id, i.n), i.bytes, { httpMetadata: { contentType: 'image/webp', cacheControl: 'private, no-cache' } })));
const apagarImagens = async (env, id, numeros) => { if (numeros.length) await env.BUCKET.delete(numeros.map(n => chaveImagem(id, n))); };

const agora = () => new Date().toISOString().slice(0, 19) + 'Z';

export async function criar(env, campos, usuario, imagens = []) {
  const demanda = await atualizar(env, doc => {
    const t = agora(), nova = { id: ++doc.seq, ...campos, status: 'a_fazer', criado_por: usuario, criado_em: t, atualizado_em: t, atualizado_por: usuario };
    const levadas = imagens.filter(i => citadas(campos.descricao).includes(i.n));
    if (levadas.length) nova.imagens = levadas.map(i => i.n).sort((a, b) => a - b);
    doc.demandas.push(nova);
    return nova;
  });
  if (demanda.imagens) {
    try { await gravarImagens(env, demanda.id, imagens.filter(i => demanda.imagens.includes(i.n))); }
    catch (e) { // sem as imagens a demanda ficaria incompleta: desfaz o cadastro
      await atualizar(env, doc => { doc.demandas = doc.demandas.filter(d => d.id !== demanda.id); }).catch(() => {});
      falhar('Não foi possível salvar as imagens. A demanda não foi cadastrada.', 502);
    }
  }
  return demanda;
}

export async function editar(env, id, campos, usuario, imagens = []) {
  const no = citadas(campos.descricao), novas = imagens.filter(i => no.includes(i.n));
  if (novas.length) {
    try { await gravarImagens(env, id, novas); } catch { falhar('Não foi possível salvar as imagens.', 502); }
  }
  let remover = [];
  const demanda = await atualizar(env, doc => {
    const i = doc.demandas.findIndex(d => d.id === id);
    if (i < 0) falhar('Demanda não encontrada.', 404);
    const atual = doc.demandas[i];
    if (atual.tipo !== campos.tipo) falhar('O tipo da demanda não pode mudar.');
    const { id: _i, status, criado_por, criado_em } = atual;
    const antes = atual.imagens || [], conhecidas = new Set([...antes, ...novas.map(n => n.n)]);
    const ficam = no.filter(n => conhecidas.has(n)).sort((a, b) => a - b);
    remover = antes.filter(n => !ficam.includes(n));
    doc.demandas[i] = { id, ...campos, ...(ficam.length ? { imagens: ficam } : {}), status, criado_por, criado_em, atualizado_em: agora(), atualizado_por: usuario };
    return doc.demandas[i];
  });
  await apagarImagens(env, id, remover).catch(() => {}); // sobra de arquivo não atrapalha: o texto já não cita a imagem
  return demanda;
}

// Exclusão definitiva; só quem criou a demanda pode excluí-la. O número não é reaproveitado (seq continua).
export async function excluir(env, id, usuario) {
  const removida = await atualizar(env, doc => {
    const i = doc.demandas.findIndex(d => d.id === id);
    if (i < 0) falhar('Demanda não encontrada.', 404);
    if (doc.demandas[i].criado_por !== usuario) falhar('Só quem criou a demanda pode excluí-la.', 403);
    return doc.demandas.splice(i, 1)[0];
  });
  await apagarImagens(env, id, removida.imagens || []).catch(() => {});
  return removida;
}

// Notificações: demandas direcionadas à pessoa (campo membros). É "nova" quando outra pessoa criou ou mexeu depois da última visualização,
// guardada por usuário em doc.vistas[usuario] (carimbo "visto até"). Textos prontos para o sino do cabeçalho, que não carrega o catálogo de rótulos.
const ROTULO_STATUS = { a_fazer: 'A fazer', em_andamento: 'Em andamento', aguardando_retorno: 'Aguardando retorno', em_revisao: 'Em revisão', concluida: 'Concluída', cancelada: 'Cancelada' };
const ROTULO_MODELO = { aps: 'APS', mac: 'MAC', mon: 'Monitoramento' };
export const LIMITE_NOTIFICACOES = 50;

export async function notificacoes(env, usuario) {
  const { doc } = await lerDocumento(env), visto = doc.vistas?.[usuario] || '';
  const minhas = doc.demandas.filter(d => d.membros?.includes(usuario)).sort((a, b) => b.atualizado_em.localeCompare(a.atualizado_em));
  const itens = minhas.slice(0, LIMITE_NOTIFICACOES).map(d => ({
    id: d.id, tipo: d.tipo, prioridade: d.prioridade, status: ROTULO_STATUS[d.status] ?? d.status,
    titulo: d.tipo === 'desenvolvimento' ? d.titulo : `Estudo ${d.modelos.map(m => ROTULO_MODELO[m] ?? m).join(', ')} · ${d.municipios.length} ${d.municipios.length === 1 ? 'município' : 'municípios'}`,
    por: d.atualizado_por, criada: d.criado_em === d.atualizado_em, em: d.atualizado_em,
    nova: d.atualizado_por !== usuario && d.atualizado_em > visto
  }));
  const novas = minhas.filter(d => d.atualizado_por !== usuario && d.atualizado_em > visto).length;
  return { itens, novas, ate: minhas.reduce((m, d) => d.atualizado_em > m ? d.atualizado_em : m, '') };
}

// Marca como vistas as notificações até `ate` (carimbo do item mais recente que a tela chegou a carregar; nunca recua).
export const marcarVistas = async (env, usuario, ate) => {
  if (typeof ate !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(ate)) falhar('Carimbo inválido.');
  return await atualizar(env, doc => {
    doc.vistas ??= {};
    if (!((doc.vistas[usuario] || '') >= ate)) doc.vistas[usuario] = ate;
  });
};

export const mudarStatus = (env, id, status, usuario) => atualizar(env, doc => {
  if (!STATUS.includes(status)) falhar('Status inválido.');
  const d = doc.demandas.find(x => x.id === id);
  if (!d) falhar('Demanda não encontrada.', 404);
  d.status = status; d.atualizado_em = agora(); d.atualizado_por = usuario;
  return d;
});
