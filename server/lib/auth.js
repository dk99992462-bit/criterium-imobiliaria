/*
 * Autenticação do painel
 * - Senhas: scrypt (N=16384, r=8, p=1) com sal aleatório, comparação em tempo constante.
 * - Sessão: token aleatório de 256 bits em cookie httpOnly + SameSite=Strict; no banco só o SHA-256.
 * - CSRF: SameSite=Strict + cabeçalho X-Requested-With obrigatório + checagem de Origin.
 */
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { db } from '../db.js';
import { config } from '../config.js';
import { erro } from './http.js';

const scrypt = promisify(crypto.scrypt);
const N = 16384, R = 8, P = 1, KEYLEN = 64;
export const COOKIE = 'crt_sessao';

export async function hashSenha(senha) {
  const sal = crypto.randomBytes(16);
  const k = await scrypt(senha, sal, KEYLEN, { N, r: R, p: P });
  return `scrypt$${N}$${R}$${P}$${sal.toString('base64')}$${k.toString('base64')}`;
}

// Hash fixo usado quando o e-mail não existe, para o tempo de resposta não revelar contas.
const HASH_FALSO = 'scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$' + Buffer.alloc(64).toString('base64');

export async function verificarSenha(senha, armazenado = HASH_FALSO) {
  try {
    const [alg, n, r, p, salB64, keyB64] = armazenado.split('$');
    if (alg !== 'scrypt') return false;
    const esperado = Buffer.from(keyB64, 'base64');
    const k = await scrypt(String(senha), Buffer.from(salB64, 'base64'), esperado.length, { N: +n, r: +r, p: +p });
    return crypto.timingSafeEqual(k, esperado);
  } catch {
    return false;
  }
}

export function validarForcaSenha(s) {
  if (typeof s !== 'string' || s.length < 8) return 'A senha precisa ter pelo menos 8 caracteres.';
  if (s.length > 128) return 'A senha pode ter no máximo 128 caracteres.';
  if (!/[a-zA-Z]/.test(s) || !/\d/.test(s)) return 'Use letras e números na senha.';
  return null;
}

export const sha256 = s => crypto.createHash('sha256').update(s).digest('hex');
export const tokenAleatorio = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url');

export function senhaTemporaria() {
  const letras = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
  const nums = '23456789';
  let s = '';
  for (let i = 0; i < 8; i++) s += letras[crypto.randomInt(letras.length)];
  for (let i = 0; i < 4; i++) s += nums[crypto.randomInt(nums.length)];
  return s;
}

export function lerCookies(req) {
  const out = {};
  for (const par of (req.headers.cookie || '').split(';')) {
    const i = par.indexOf('=');
    if (i > 0) out[par.slice(0, i).trim()] = decodeURIComponent(par.slice(i + 1).trim());
  }
  return out;
}

function gravarCookie(res, valor, maxAgeSeg) {
  const partes = [
    `${COOKIE}=${valor}`, 'Path=/', 'HttpOnly', 'SameSite=Strict', `Max-Age=${maxAgeSeg}`
  ];
  if (config.cookieSeguro) partes.push('Secure');
  res.append('Set-Cookie', partes.join('; '));
}

export async function criarSessao(usuarioId, req, res) {
  const token = tokenAleatorio();
  const horas = config.sessaoHoras;
  await db.query(
    `insert into sessoes (id, usuario_id, expira_em, ip, user_agent) values ($1, $2, now() + ($3 || ' hours')::interval, $4, $5)`,
    [sha256(token), usuarioId, String(horas), req.ip, String(req.headers['user-agent'] || '').slice(0, 300)]
  );
  await db.query('update usuarios set ultimo_acesso = now() where id = $1', [usuarioId]);
  gravarCookie(res, token, horas * 3600);
}

export async function encerrarSessao(req, res) {
  const token = lerCookies(req)[COOKIE];
  if (token) await db.query('delete from sessoes where id = $1', [sha256(token)]);
  gravarCookie(res, '', 0);
}

/* Lê a sessão sem exigir login (usado na pré-visualização de imóveis não publicados) */
export async function usuarioDaSessao(req) {
  const token = lerCookies(req)[COOKIE];
  if (!token || token.length > 100) return null;
  const s = await db.one(
    `select s.id as sessao_id, s.expira_em, u.id, u.nome, u.email, u.papel
       from sessoes s join usuarios u on u.id = s.usuario_id
      where s.id = $1 and s.expira_em > now() and u.ativo`,
    [sha256(token)]
  );
  return s;
}

export function exigirLogin() {
  return async (req, res, next) => {
    try {
      const u = await usuarioDaSessao(req);
      if (!u) {
        gravarCookie(res, '', 0);
        return res.status(401).json({ erro: 'Sua sessão expirou. Entre novamente.' });
      }
      // Renovação deslizante: se passou da metade da validade, estende.
      const restante = new Date(u.expira_em).getTime() - Date.now();
      if (restante < (config.sessaoHoras * 3600 * 1000) / 2) {
        await db.query(`update sessoes set expira_em = now() + ($2 || ' hours')::interval where id = $1`, [u.sessao_id, String(config.sessaoHoras)]);
        gravarCookie(res, lerCookies(req)[COOKIE], config.sessaoHoras * 3600);
      }
      req.usuario = { id: u.id, nome: u.nome, email: u.email, papel: u.papel };
      next();
    } catch (e) {
      next(e);
    }
  };
}

export const exigirAdmin = (req, _res, next) => {
  if (req.usuario?.papel !== 'admin') return next(erro(403, 'Apenas administradores podem fazer isso.'));
  next();
};

/* Proteção CSRF para rotas que alteram dados */
export function protegerCsrf(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.get('X-Requested-With') !== 'criterium') return res.status(403).json({ erro: 'Requisição recusada.' });
  const origem = req.get('Origin');
  if (origem) {
    let host;
    try { host = new URL(origem).host; } catch { host = null; }
    if (host !== req.get('Host')) return res.status(403).json({ erro: 'Origem não permitida.' });
  }
  next();
}

export async function limparSessoesExpiradas() {
  await db.query('delete from sessoes where expira_em < now()');
  await db.query(`delete from tokens_senha where expira_em < now() - interval '1 day'`);
}
