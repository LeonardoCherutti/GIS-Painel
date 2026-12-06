// Gerencia os usuários do painel (tabela usuarios no D1). Só o administrador usa; não há cadastro público.
//   node scripts/usuarios.mjs criar <email> "<Nome>"   → cria a conta e mostra a senha inicial (uma vez)
//   node scripts/usuarios.mjs senha <email>            → gera nova senha e derruba as sessões abertas
//   node scripts/usuarios.mjs desativar <email>        → bloqueia o acesso (vale no próximo estudo aberto ou em até 12 h)
//   node scripts/usuarios.mjs ativar <email>
//   node scripts/usuarios.mjs listar
// Acrescente --local para usar o banco de teste local (wrangler dev) em vez do banco real.
import { pbkdf2Sync, randomBytes, randomInt } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const ITERACOES = 100000; // igual a worker/auth.js
const BANCO = 'gis-painel-db';
const argumentos = process.argv.slice(2), local = argumentos.includes('--local');
const [comando, email, nome] = argumentos.filter(a => a !== '--local');
const falhar = msg => { console.error(msg); process.exit(1); };

function sql(comandoSql) {
  const saida = execFileSync(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'd1', 'execute', BANCO, local ? '--local' : '--remote', '--json', '--command', comandoSql], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  return JSON.parse(saida)[0];
}
const emailOk = e => /^[^\s'";\\]+@[^\s'";\\]+\.[^\s'";\\]+$/.test(e || '') && e.length <= 254;
const existe = e => { if (!sql(`SELECT 1 AS ok FROM usuarios WHERE email = '${e}'`).results.length) falhar('E-mail não encontrado.'); };
function novaSenha() {
  const letras = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 16 }, () => letras[randomInt(letras.length)]).join('');
}
function hash(senha) {
  const sal = randomBytes(16);
  return `pbkdf2$${ITERACOES}$${sal.toString('base64')}$${pbkdf2Sync(senha, sal, ITERACOES, 32, 'sha256').toString('base64')}`;
}

if (comando === 'listar') {
  console.table(sql('SELECT email, nome, ativo, criado_em FROM usuarios ORDER BY email').results);
} else if (!emailOk(email)) {
  falhar('Uso: node scripts/usuarios.mjs <criar|senha|desativar|ativar|listar> <email> ["Nome"] [--local]');
} else {
  const e = email.trim().toLowerCase();
  if (comando === 'criar') {
    if (!nome) falhar('Informe o nome: node scripts/usuarios.mjs criar <email> "Nome Sobrenome"');
    const senha = novaSenha();
    sql(`INSERT INTO usuarios (email, nome, senha_hash) VALUES ('${e}', '${nome.replaceAll("'", "''")}', '${hash(senha)}')`);
    console.log(`Conta criada.\n  e-mail: ${e}\n  senha inicial: ${senha}\nEnvie por um canal seguro; a pessoa deve trocar a senha no primeiro acesso.`);
  } else if (comando === 'senha') {
    const senha = novaSenha();
    existe(e);
    sql(`UPDATE usuarios SET senha_hash = '${hash(senha)}', versao = versao + 1 WHERE email = '${e}'`);
    console.log(`Nova senha de ${e}: ${senha}`);
  } else if (comando === 'desativar' || comando === 'ativar') {
    existe(e);
    sql(`UPDATE usuarios SET ativo = ${comando === 'ativar' ? 1 : 0}, versao = versao + 1 WHERE email = '${e}'`);
    console.log(`${e}: ${comando === 'ativar' ? 'ativado' : 'desativado'}.`);
  } else falhar('Comando desconhecido: ' + comando);
}
