import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Carrega o .env da raiz do projeto, se existir (Node 20.12+).
// ENV_FILE permite usar outro arquivo, ex.: ENV_FILE=.env.producao npm run importar-imoveis
const envFile = path.resolve(ROOT, process.env.ENV_FILE || '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

const env = process.env;
const bool = (v, d = false) => (v === undefined || v === '' ? d : ['1', 'true', 'sim', 'yes'].includes(String(v).toLowerCase()));
const abs = p => (path.isAbsolute(p) ? p : path.join(ROOT, p));

// Remove parâmetros de SSL da URL (ex.: ?sslmode=require&supa=...): o SSL é configurado em db.js,
// e o "sslmode" da URL sobrescreveria essa configuração no driver pg.
function limparUrlBanco(u) {
  if (!u) return '';
  try {
    const url = new URL(u);
    for (const k of ['sslmode', 'supa', 'sslrootcert', 'sslcert', 'sslkey']) url.searchParams.delete(k);
    return url.toString();
  } catch {
    return u;
  }
}

export const config = {
  port: Number(env.PORT || 3000),
  producao: env.NODE_ENV === 'production',
  publicUrl: (env.PUBLIC_URL || `http://localhost:${env.PORT || 3000}`).replace(/\/$/, ''),
  // Sem DATABASE_URL o sistema usa PGlite (PostgreSQL embutido) em DATA_DIR/pglite — ideal para desenvolvimento.
  // POSTGRES_URL é o nome criado pela integração oficial Supabase ↔ Vercel (pooler de transações).
  databaseUrl: limparUrlBanco(env.DATABASE_URL || env.POSTGRES_URL || ''),
  databaseSsl: bool(env.DATABASE_SSL, /supabase\.(co|com)/.test(env.DATABASE_URL || env.POSTGRES_URL || '')),
  dataDir: abs(env.DATA_DIR || 'data'),
  uploadDir: abs(env.UPLOAD_DIR || path.join(env.DATA_DIR || 'data', 'uploads')),
  sessaoHoras: Number(env.SESSION_HOURS || 12),
  cookieSeguro: bool(env.COOKIE_SECURE, env.NODE_ENV === 'production'),
  trustProxy: env.TRUST_PROXY || (env.NODE_ENV === 'production' ? '1' : ''),
  smtp: {
    host: env.SMTP_HOST || '',
    port: Number(env.SMTP_PORT || 587),
    secure: bool(env.SMTP_SECURE, false),
    user: env.SMTP_USER || '',
    pass: env.SMTP_PASS || '',
    from: env.SMTP_FROM || 'Criterium Imobiliária <nao-responda@criteriumimobiliaria.com.br>'
  },
  // Fotos no Supabase Storage (produção na Vercel). Sem estas variáveis, as fotos ficam no disco (UPLOAD_DIR).
  supabase: {
    url: (env.SUPABASE_URL || '').replace(/\/$/, ''),
    chave: env.SUPABASE_SERVICE_ROLE_KEY || ''
  },
  serverless: Boolean(env.VERCEL),
  // E-mail opcional que recebe um aviso a cada novo contato do site (além da notificação no painel).
  emailAvisos: env.LEADS_EMAIL || ''
};

export const SITE_DIR = path.join(ROOT, 'site');
export const ADMIN_DIR = path.join(ROOT, 'admin');
