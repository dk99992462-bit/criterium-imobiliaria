import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Carrega o .env da raiz do projeto, se existir (Node 20.12+).
const envFile = path.join(ROOT, '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

const env = process.env;
const bool = (v, d = false) => (v === undefined || v === '' ? d : ['1', 'true', 'sim', 'yes'].includes(String(v).toLowerCase()));
const abs = p => (path.isAbsolute(p) ? p : path.join(ROOT, p));

export const config = {
  port: Number(env.PORT || 3000),
  producao: env.NODE_ENV === 'production',
  publicUrl: (env.PUBLIC_URL || `http://localhost:${env.PORT || 3000}`).replace(/\/$/, ''),
  // Sem DATABASE_URL o sistema usa PGlite (PostgreSQL embutido) em DATA_DIR/pglite — ideal para desenvolvimento.
  databaseUrl: env.DATABASE_URL || '',
  databaseSsl: bool(env.DATABASE_SSL, false),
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
  // E-mail opcional que recebe um aviso a cada novo contato do site (além da notificação no painel).
  emailAvisos: env.LEADS_EMAIL || ''
};

export const SITE_DIR = path.join(ROOT, 'site');
export const ADMIN_DIR = path.join(ROOT, 'admin');
