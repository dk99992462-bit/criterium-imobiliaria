/*
 * Camada de acesso ao banco.
 * - Produção: PostgreSQL (DATABASE_URL) via `pg` — Supabase, Neon, RDS, VPS etc.
 * - Desenvolvimento: PGlite (PostgreSQL compilado para WebAssembly), sem instalar nada.
 * Ambos falam o mesmo SQL; o restante do sistema só usa db.query / db.tx.
 */
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

let impl = null;

const NUMERIC = 1700, INT8 = 20;
const toNum = v => (v === null ? null : Number(v));

export async function conectar() {
  if (impl) return impl;
  if (config.databaseUrl) {
    const pg = (await import('pg')).default;
    pg.types.setTypeParser(NUMERIC, toNum);
    pg.types.setTypeParser(INT8, toNum);
    const pool = new pg.Pool({
      connectionString: config.databaseUrl,
      ssl: config.databaseSsl ? { rejectUnauthorized: false } : undefined,
      // Na Vercel cada instância é pequena e de vida curta: poucas conexões, liberadas rápido.
      max: config.serverless ? 3 : 10,
      idleTimeoutMillis: config.serverless ? 5_000 : 30_000,
      connectionTimeoutMillis: 10_000
    });
    pool.on('error', e => console.error('[db] erro no pool:', e.message));
    impl = {
      tipo: 'postgres',
      query: (sql, params) => pool.query(sql, params),
      exec: sql => pool.query(sql),
      async tx(fn) {
        const c = await pool.connect();
        try {
          await c.query('BEGIN');
          const r = await fn({ query: (s, p) => c.query(s, p), exec: s => c.query(s) });
          await c.query('COMMIT');
          return r;
        } catch (e) {
          await c.query('ROLLBACK').catch(() => {});
          throw e;
        } finally {
          c.release();
        }
      },
      fechar: () => pool.end()
    };
  } else {
    const { PGlite } = await import('@electric-sql/pglite');
    const dir = path.join(config.dataDir, 'pglite');
    fs.mkdirSync(dir, { recursive: true });
    const parsers = { [NUMERIC]: toNum, [INT8]: toNum };
    const lite = new PGlite(dir, { parsers });
    await lite.waitReady;
    impl = {
      tipo: 'pglite',
      query: (sql, params) => lite.query(sql, params),
      exec: sql => lite.exec(sql),
      tx: fn => lite.transaction(t => fn({ query: (s, p) => t.query(s, p), exec: s => t.exec(s) })),
      fechar: () => lite.close()
    };
  }
  return impl;
}

export const db = {
  query: (sql, params = []) => impl.query(sql, params),
  one: async (sql, params = []) => (await impl.query(sql, params)).rows[0] || null,
  many: async (sql, params = []) => (await impl.query(sql, params)).rows,
  exec: sql => impl.exec(sql),
  tx: fn => impl.tx(fn),
  get tipo() { return impl?.tipo; },
  fechar: () => impl?.fechar()
};

export async function migrar() {
  await conectar();
  await db.exec(`create table if not exists schema_migrations (versao text primary key, aplicada_em timestamptz not null default now())`);
  const dir = path.join(path.dirname(new URL(import.meta.url).pathname), 'migrations');
  const feitas = new Set((await db.many('select versao from schema_migrations')).map(r => r.versao));
  const arquivos = fs.readdirSync(decodeURIComponent(dir)).filter(f => f.endsWith('.sql')).sort();
  const aplicadas = [];
  for (const f of arquivos) {
    if (feitas.has(f)) continue;
    const sql = fs.readFileSync(path.join(decodeURIComponent(dir), f), 'utf8');
    const aplicou = await db.tx(async t => {
      // trava: se duas instâncias iniciarem juntas, só uma aplica a migration
      await t.query('select pg_advisory_xact_lock(417301)');
      const { rows } = await t.query('select 1 from schema_migrations where versao = $1', [f]);
      if (rows.length) return false;
      await t.exec(sql); // vários comandos na mesma migration
      await t.query('insert into schema_migrations (versao) values ($1)', [f]);
      return true;
    });
    if (aplicou) aplicadas.push(f);
  }
  return aplicadas;
}
