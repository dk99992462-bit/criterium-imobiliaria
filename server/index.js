/*
 * Criterium Imobiliária — servidor
 * Serve o site público (site/), o painel (/admin), as fotos (/media) e a API (/api).
 */
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { config, SITE_DIR, ADMIN_DIR, ROOT } from './config.js';
import { conectar, migrar } from './db.js';
import { tratarErros } from './lib/http.js';
import { usaSupabase } from './lib/armazenamento.js';
import { exigirLogin, protegerCsrf, limparSessoesExpiradas } from './lib/auth.js';
import { lerConfiguracoes, configPublica } from './lib/site.js';
import rotasPublicas from './routes/public.js';
import rotasAuth from './routes/admin/auth.js';
import rotasDashboard from './routes/admin/dashboard.js';
import rotasImoveis from './routes/admin/imoveis.js';
import rotasClientes from './routes/admin/clientes.js';
import rotasConsultas from './routes/admin/consultas.js';
import rotasGestao from './routes/admin/gestao.js';
import rotasSeo from './routes/seo.js';

export async function criarApp() {
  if (config.serverless && (!config.databaseUrl || !usaSupabase())) {
    throw new Error('Na Vercel configure DATABASE_URL, SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY (veja LEIA-ME.md).');
  }
  await conectar();
  const aplicadas = await migrar();
  if (aplicadas.length) console.log('[db] migrations aplicadas:', aplicadas.join(', '));
  if (!usaSupabase()) fs.mkdirSync(config.uploadDir, { recursive: true });

  const app = express();
  app.disable('x-powered-by');
  if (config.trustProxy) app.set('trust proxy', /^\d+$/.test(config.trustProxy) ? Number(config.trustProxy) : config.trustProxy);

  /* Cabeçalhos de segurança */
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Frame-Options': 'SAMEORIGIN',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
      'Cross-Origin-Opener-Policy': 'same-origin'
    });
    if (config.cookieSeguro) res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    next();
  });

  app.get('/healthz', (_req, res) => res.json({ ok: true }));

  /* API */
  app.use('/api', express.json({ limit: '200kb' }));
  app.use('/api/public', rotasPublicas);

  const admin = express.Router();
  admin.use(protegerCsrf);
  admin.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  admin.use('/auth', rotasAuth);
  admin.use(exigirLogin());
  admin.use('/dashboard', rotasDashboard);
  admin.use('/imoveis', rotasImoveis);
  admin.use('/clientes', rotasClientes);
  admin.use('/consultas', rotasConsultas);
  admin.use('/', rotasGestao);
  app.use('/api/admin', admin);
  app.use('/api', (_req, res) => res.status(404).json({ erro: 'Rota não encontrada.' }));

  /* data.js dinâmico: o site recebe os contatos atualizados das Configurações */
  app.get('/assets/js/data.js', async (_req, res, next) => {
    try {
      const c = configPublica(await lerConfiguracoes());
      const base = fs.readFileSync(path.join(SITE_DIR, 'assets/js/data.js'), 'utf8');
      // Guardado na CDN por 60 s: a página não espera o servidor a cada visita.
      // Mudanças em Configurações aparecem no site em até 1 minuto.
      res.type('application/javascript').set('Cache-Control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=86400')
        .send(`${base}\nObject.assign(window.CRITERIUM, ${JSON.stringify(c).replace(/</g, '\\u003c')}, { api: '/api/public' });\n`);
    } catch (e) { next(e); }
  });

  /* SEO e arquivos para buscadores e IA (gerados com os imóveis publicados) */
  app.use(rotasSeo);

  /* Fotos enviadas pelo painel (nomes aleatórios, cache longo) */
  app.use('/media', express.static(config.uploadDir, { immutable: true, maxAge: '365d', index: false, dotfiles: 'deny' }));

  /* Painel administrativo */
  app.get('/admin', (req, res, next) => (req.path === '/admin' && !req.originalUrl.startsWith('/admin/') ? res.redirect(302, '/admin/') : next()));
  app.use('/admin', (_req, res, next) => {
    res.set({
      'Cache-Control': 'no-cache',
      'X-Robots-Tag': 'noindex, nofollow',
      'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob: https:; style-src 'self'; font-src 'self'; script-src 'self'; connect-src 'self'; frame-src https://maps.google.com https://www.google.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
    });
    next();
  }, express.static(ADMIN_DIR, { index: 'index.html' }));

  /* Site público */
  app.use(express.static(SITE_DIR, { extensions: ['html'], maxAge: config.producao ? '1h' : 0 }));
  // 404 de verdade (status 404) para qualquer endereço inexistente; usa a versão otimizada do build se existir
  const pagina404 = [path.join(ROOT, 'public', '404.html'), path.join(SITE_DIR, '404.html')].find(p => fs.existsSync(p));
  app.use((req, res) => {
    if (req.accepts('html') && pagina404) return res.status(404).set('Cache-Control', 'public, max-age=0, s-maxage=3600').sendFile(pagina404);
    res.status(404).type('text/plain').send('Não encontrado.');
  });

  app.use(tratarErros);

  setInterval(() => limparSessoesExpiradas().catch(() => {}), 60 * 60_000).unref();
  return app;
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('server/index.js')) {
  const app = await criarApp();
  app.listen(config.port, () => {
    console.log(`Criterium rodando em ${config.publicUrl}`);
    console.log(`Painel: ${config.publicUrl}/admin/`);
  });
}
