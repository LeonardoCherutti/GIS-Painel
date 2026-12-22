// Worker do GIS Painel: login, sessão, proxy autenticado do R2 (/dados/*) e entrega do painel (assets) só para quem está logado.
import { assinar, sessaoDe, cookieSessao, cookieLimpo, criarHash, verificarSenha } from './auth.js';
import { validar, listar as listarDemandas, criar as criarDemanda, editar as editarDemanda, excluir as excluirDemanda, lerImagens, mudarStatus, notificacoes as notificacoesDe, marcarVistas, ehErroDemanda } from './demandas.js';

import * as metas from './metas.js';
import { listarEstudos } from './estudos.js';

const SEGURANCA = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY' };
const resposta = (dados, status = 200, extra = {}) => new Response(JSON.stringify(dados), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...SEGURANCA, ...extra } });

const MAX_POR_EMAIL = 5, MAX_POR_IP = 30, JANELA = 15 * 60;

async function login(req, env) {
  let corpo;
  try { corpo = await req.json(); } catch { return resposta({ erro: 'Requisição inválida.' }, 400); }
  const email = String(corpo.email || '').trim().toLowerCase(), senha = String(corpo.senha || '');
  if (!email || !senha || email.length > 254 || senha.length > 256) return resposta({ erro: 'Informe e-mail e senha.' }, 400);
  const ip = req.headers.get('CF-Connecting-IP') || 'desconhecido', agora = Math.floor(Date.now() / 1000);
  const n = await env.DB.prepare('SELECT COALESCE(SUM(email = ?1), 0) AS porEmail, COALESCE(SUM(ip = ?2), 0) AS porIp FROM tentativas WHERE ts > ?3').bind(email, ip, agora - JANELA).first();
  if (n.porEmail >= MAX_POR_EMAIL || n.porIp >= MAX_POR_IP) return resposta({ erro: 'Muitas tentativas. Aguarde alguns minutos e tente de novo.' }, 429, { 'Retry-After': String(JANELA) });
  const usuario = await env.DB.prepare('SELECT id, email, nome, senha_hash, ativo, versao FROM usuarios WHERE email = ?').bind(email).first();
  const certa = await verificarSenha(senha, usuario ? usuario.senha_hash : null);
  if (!usuario || !certa || !usuario.ativo) {
    await env.DB.batch([
      env.DB.prepare('INSERT INTO tentativas (email, ip, ts) VALUES (?, ?, ?)').bind(email, ip, agora),
      env.DB.prepare('DELETE FROM tentativas WHERE ts < ?').bind(agora - JANELA)
    ]);
    return resposta({ erro: 'E-mail ou senha incorretos.' }, 401);
  }
  await env.DB.prepare('DELETE FROM tentativas WHERE email = ?').bind(email).run();
  const token = await assinar(env, { u: usuario.id, e: usuario.email, n: usuario.nome, v: usuario.versao });
  return resposta({ ok: true }, 200, { 'Set-Cookie': cookieSessao(token) });
}

// Confere no banco se a conta continua ativa e se a senha não mudou desde o login.
async function contaValida(env, sessao) {
  const u = await env.DB.prepare('SELECT ativo, versao FROM usuarios WHERE id = ?').bind(sessao.u).first();
  return !!u && !!u.ativo && u.versao === sessao.v;
}

async function trocarSenha(req, env, sessao) {
  let corpo;
  try { corpo = await req.json(); } catch { return resposta({ erro: 'Requisição inválida.' }, 400); }
  const atual = String(corpo.atual || ''), nova = String(corpo.nova || '');
  if (nova.length < 10 || nova.length > 256) return resposta({ erro: 'A nova senha precisa ter pelo menos 10 caracteres.' }, 400);
  const usuario = await env.DB.prepare('SELECT id, email, nome, senha_hash, ativo, versao FROM usuarios WHERE id = ?').bind(sessao.u).first();
  if (!usuario || !usuario.ativo || usuario.versao !== sessao.v) return resposta({ erro: 'Sessão inválida.' }, 401);
  if (!await verificarSenha(atual, usuario.senha_hash)) return resposta({ erro: 'Senha atual incorreta.' }, 401);
  const versao = usuario.versao + 1;
  await env.DB.prepare('UPDATE usuarios SET senha_hash = ?, versao = ? WHERE id = ?').bind(await criarHash(nova), versao, usuario.id).run();
  const token = await assinar(env, { u: usuario.id, e: usuario.email, n: usuario.nome, v: versao });
  return resposta({ ok: true }, 200, { 'Set-Cookie': cookieSessao(token) });
}

// Demandas: lista, cadastro, edição e troca de status (gravação no R2, ver demandas.js). Qualquer pessoa logada vê e altera.
async function demandas(req, env, sessao) {
  if (!await contaValida(env, sessao)) return resposta({ erro: 'Sessão inválida.' }, 401, { 'Set-Cookie': cookieLimpo() });
  if (req.method === 'GET') return resposta({ demandas: await listarDemandas(env), eu: sessao.u });
  let corpo;
  try { corpo = await req.json(); } catch { return resposta({ erro: 'Requisição inválida.' }, 400); }
  try {
    if (corpo.acao === 'status') return resposta({ ok: true, demanda: await mudarStatus(env, Number(corpo.id), corpo.status, sessao.u) });
    if (corpo.acao === 'excluir') return resposta({ ok: true, id: (await excluirDemanda(env, Number(corpo.id), sessao.u)).id });
    if (corpo.acao !== 'criar' && corpo.acao !== 'editar') return resposta({ erro: 'Ação inválida.' }, 400);
    const ativos = (await env.DB.prepare('SELECT id FROM usuarios WHERE ativo = 1').all()).results.map(u => u.id);
    const campos = validar(corpo.demanda, ativos);
    const imagens = lerImagens(corpo.imagens);
    const demanda = corpo.acao === 'criar' ? await criarDemanda(env, campos, sessao.u, imagens) : await editarDemanda(env, Number(corpo.id), campos, sessao.u, imagens);
    return resposta({ ok: true, demanda });
  } catch (erro) {
    if (ehErroDemanda(erro)) return resposta({ erro: erro.message }, erro.status);
    throw erro;
  }
}

// Metas e problemas do município (monitoramento/<ibge6>/metas.json no R2, ver metas.js). Qualquer pessoa logada vê e altera.
async function metasMunicipio(req, env, url, sessao) {
  if (!await contaValida(env, sessao)) return resposta({ erro: 'Sessão inválida.' }, 401, { 'Set-Cookie': cookieLimpo() });
  try {
    if (req.method === 'GET') return resposta({ metas: await metas.ler(env, url.searchParams.get('ibge') || '') });
    let c;
    try { c = await req.json(); } catch { return resposta({ erro: 'Requisição inválida.' }, 400); }
    const ibge = String(c.ibge || '');
    const feitos = {
      criar: () => metas.criar(env, ibge, c.tipo, c.entrada, sessao.u),
      editar: () => metas.editar(env, ibge, c.tipo, String(c.id), c.entrada, sessao.u),
      excluir: () => metas.excluir(env, ibge, c.tipo, String(c.id)),
      estado: () => metas.mudarEstado(env, ibge, c.tipo, String(c.id), c.status, sessao.u),
      sincronizar: () => metas.sincronizar(env, ibge, c.valores)
    };
    if (!Object.hasOwn(feitos, c.acao)) return resposta({ erro: 'Ação inválida.' }, 400);
    return resposta({ ok: true, metas: await feitos[c.acao]() });
  } catch (erro) {
    if (metas.ehErroMetas(erro)) return resposta({ erro: erro.message }, erro.status);
    throw erro;
  }
}

// Sino do cabeçalho: demandas direcionadas a quem está logado e o que ainda não foi visualizado.
async function notificacoes(req, env, sessao) {
  if (!await contaValida(env, sessao)) return resposta({ erro: 'Sessão inválida.' }, 401, { 'Set-Cookie': cookieLimpo() });
  if (req.method === 'GET') {
    const n = await notificacoesDe(env, sessao.u), ids = [...new Set(n.itens.map(i => i.por))];
    const nomes = ids.length ? (await env.DB.prepare(`SELECT id, nome FROM usuarios WHERE id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all()).results : [];
    const porId = new Map(nomes.map(u => [u.id, u.nome]));
    return resposta({ ...n, itens: n.itens.map(i => ({ ...i, por: porId.get(i.por) ?? 'Alguém da equipe' })) });
  }
  let corpo;
  try { corpo = await req.json(); } catch { return resposta({ erro: 'Requisição inválida.' }, 400); }
  try { await marcarVistas(env, sessao.u, corpo.ate); return resposta({ ok: true }); }
  catch (erro) { if (ehErroDemanda(erro)) return resposta({ erro: erro.message }, erro.status); throw erro; }
}

// Nomes dos usuários do painel (para escolher membros e mostrar quem criou). Só id e nome; inativos entram marcados para resolver demandas antigas.
async function usuarios(env) {
  const { results } = await env.DB.prepare('SELECT id, nome, ativo FROM usuarios ORDER BY nome COLLATE NOCASE').all();
  return resposta({ usuarios: results.map(u => ({ id: u.id, nome: u.nome, ativo: !!u.ativo })) });
}

const CHAVE_VALIDA = /^(monitoramento|aps|mac|sigtap|tools)\/[A-Za-z0-9_.\-\/]+$/;

async function dados(req, env, url, sessao) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return resposta({ erro: 'Método não permitido.' }, 405, { Allow: 'GET, HEAD' });
  let chave;
  try { chave = decodeURIComponent(url.pathname.slice('/dados/'.length)); } catch { return resposta({ erro: 'Não encontrado.' }, 404); }
  if (!CHAVE_VALIDA.test(chave) || chave.includes('..')) return resposta({ erro: 'Não encontrado.' }, 404);
  // Cada estudo abre pelo manifesto: aproveita para revogar na hora contas desativadas ou com senha trocada.
  if (chave.endsWith('/manifest.json') && !await contaValida(env, sessao)) return resposta({ erro: 'Sessão inválida.' }, 401, { 'Set-Cookie': cookieLimpo() });
  const objeto = req.method === 'HEAD' ? await env.BUCKET.head(chave) : await env.BUCKET.get(chave, { range: req.headers, onlyIf: req.headers });
  if (!objeto) return resposta({ erro: 'Não encontrado.' }, 404);
  const cab = new Headers(SEGURANCA);
  objeto.writeHttpMetadata(cab);
  cab.set('ETag', objeto.httpEtag);
  cab.set('Accept-Ranges', 'bytes');
  cab.set('Cache-Control', 'private, no-cache');
  if (req.method === 'HEAD') { cab.set('Content-Length', String(objeto.size)); return new Response(null, { headers: cab }); }
  if (!('body' in objeto)) return new Response(null, { status: 304, headers: cab }); // If-None-Match bateu
  let status = 200, tamanho = objeto.size;
  if (objeto.range && req.headers.has('Range')) {
    const r = objeto.range;
    const inicio = r.suffix !== undefined ? objeto.size - r.suffix : (r.offset ?? 0);
    tamanho = r.suffix !== undefined ? r.suffix : (r.length ?? objeto.size - inicio);
    cab.set('Content-Range', `bytes ${inicio}-${inicio + tamanho - 1}/${objeto.size}`);
    status = 206;
  }
  cab.set('Content-Length', String(tamanho));
  return new Response(objeto.body, { status, headers: cab });
}

const PUBLICOS = new Set(['/favicon.ico', '/assets/gis-cor.webp', '/assets/gis-branco.webp']);

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    try {
      if (url.pathname.startsWith('/api/')) {
        if (req.method === 'POST') {
          const origem = req.headers.get('Origin');
          if ((origem && origem !== url.origin) || !(req.headers.get('Content-Type') || '').includes('application/json')) return resposta({ erro: 'Requisição recusada.' }, 403);
        }
        if (url.pathname === '/api/login' && req.method === 'POST') return await login(req, env);
        if (url.pathname === '/api/logout' && req.method === 'POST') return resposta({ ok: true }, 200, { 'Set-Cookie': cookieLimpo() });
        const sessao = await sessaoDe(req, env);
        if (!sessao) return resposta({ erro: 'Não autenticado.' }, 401);
        if (url.pathname === '/api/me' && req.method === 'GET') return await contaValida(env, sessao) ? resposta({ email: sessao.e, nome: sessao.n }) : resposta({ erro: 'Sessão inválida.' }, 401, { 'Set-Cookie': cookieLimpo() });
        if (url.pathname === '/api/senha' && req.method === 'POST') return await trocarSenha(req, env, sessao);
        if (url.pathname === '/api/notificacoes' && (req.method === 'GET' || req.method === 'POST')) return await notificacoes(req, env, sessao);
        if (url.pathname === '/api/estudos' && req.method === 'GET') return await contaValida(env, sessao) ? resposta({ estudos: await listarEstudos(env) }) : resposta({ erro: 'Sessão inválida.' }, 401, { 'Set-Cookie': cookieLimpo() });
        if (url.pathname === '/api/usuarios' && req.method === 'GET') return await contaValida(env, sessao) ? await usuarios(env) : resposta({ erro: 'Sessão inválida.' }, 401, { 'Set-Cookie': cookieLimpo() });
        if (url.pathname === '/api/demandas' && (req.method === 'GET' || req.method === 'POST')) return await demandas(req, env, sessao);
        if (url.pathname === '/api/metas' && (req.method === 'GET' || req.method === 'POST')) return await metasMunicipio(req, env, url, sessao);
        return resposta({ erro: 'Não encontrado.' }, 404);
      }
      if (PUBLICOS.has(url.pathname)) return env.ASSETS.fetch(req);
      const sessao = await sessaoDe(req, env);
      if (url.pathname.startsWith('/dados/')) return sessao ? await dados(req, env, url, sessao) : resposta({ erro: 'Não autenticado.' }, 401);
      if (!sessao) {
        // Quem navega sem sessão vê a tela de login (na mesma URL, para voltar ao mesmo lugar depois de entrar).
        if (req.method === 'GET' && (req.headers.get('Accept') || '').includes('text/html')) {
          const pagina = await env.ASSETS.fetch(new Request(url.origin + '/login'));
          return new Response(pagina.body, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', ...SEGURANCA } });
        }
        return resposta({ erro: 'Não autenticado.' }, 401);
      }
      if (url.pathname === '/login' || url.pathname === '/login.html') return Response.redirect(url.origin + '/', 302);
      return env.ASSETS.fetch(req);
    } catch (erro) {
      console.error(erro);
      return resposta({ erro: 'Erro interno.' }, 500);
    }
  }
};
