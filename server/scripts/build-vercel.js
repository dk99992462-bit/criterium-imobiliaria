/*
 * Build da Vercel: monta public/ com o site e o painel, otimizados para carregar rápido.
 *   site/   → public/        (CSS minificado embutido em cada página, main.js minificado com hash)
 *   admin/  → public/admin/
 * Não vão para a publicação: as fotos antigas (site/assets/img/imoveis) e o data.js estático
 * (o data.js é gerado pela função, com os contatos das Configurações).
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { transform } from 'esbuild';
import { ROOT } from '../config.js';

const SITE = path.join(ROOT, 'site');
const DEST = path.join(ROOT, 'public');
const sep = path.sep;

fs.rmSync(DEST, { recursive: true, force: true });
fs.cpSync(SITE, DEST, {
  recursive: true,
  filter: src => !src.includes(`${sep}assets${sep}img${sep}imoveis`) && !src.endsWith('.DS_Store') && !src.endsWith(`${sep}assets${sep}js${sep}data.js`)
});
fs.cpSync(path.join(ROOT, 'admin'), path.join(DEST, 'admin'), { recursive: true, filter: src => !src.endsWith('.DS_Store') });

// 1) CSS: minificado e embutido no <head> — elimina a requisição que bloqueava a renderização
const cssBruto = fs.readFileSync(path.join(SITE, 'assets/css/style.css'), 'utf8');
const { code: css } = await transform(cssBruto, { loader: 'css', minify: true, target: ['chrome100', 'safari15', 'firefox100'] });

// 2) JS: main.js minificado; a versão (?v=) passa a ser o hash do conteúdo, para o cache longo ser seguro
const jsBruto = fs.readFileSync(path.join(SITE, 'assets/js/main.js'), 'utf8');
const { code: js } = await transform(jsBruto, { loader: 'js', minify: true, target: 'es2020' });
fs.writeFileSync(path.join(DEST, 'assets/js/main.js'), js);
const hashJs = crypto.createHash('sha256').update(js).digest('hex').slice(0, 10);
const hashCss = crypto.createHash('sha256').update(css).digest('hex').slice(0, 10);

// 3) Pré-conexão com o servidor das fotos dos imóveis (Supabase Storage)
const origemFotos = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const preconexao = origemFotos ? `<link rel="preconnect" href="${origemFotos}">` : '';

let paginas = 0;
for (const nome of fs.readdirSync(DEST).filter(f => f.endsWith('.html'))) {
  const arq = path.join(DEST, nome);
  let html = fs.readFileSync(arq, 'utf8');
  const link = /<link rel="stylesheet" href="assets\/css\/style\.css[^"]*">/;
  if (!link.test(html)) throw new Error(`${nome}: link do style.css não encontrado`);
  html = html.replace(link, () => `<style data-v="${hashCss}">${css}</style>`);
  html = html.replace(/assets\/js\/main\.js\?v=[^"]*/g, `assets/js/main.js?v=${hashJs}`);
  html = html.replace(/assets\/js\/data\.js\?v=[^"]*/g, 'assets/js/data.js');
  if (preconexao && /data-page="(home|imoveis|imovel)"/.test(html)) html = html.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n  ${preconexao}`);
  fs.writeFileSync(arq, html);
  paginas++;
}
// O style.css continua publicado (referência e cache do 404 da Vercel), mas minificado
fs.writeFileSync(path.join(DEST, 'assets/css/style.css'), css);

const kb = n => (Buffer.byteLength(n) / 1024).toFixed(1);
console.log(`public/ pronto: ${paginas} páginas · CSS embutido ${kb(css)} KB (era ${kb(cssBruto)} KB) · main.js ${kb(js)} KB (era ${kb(jsBruto)} KB)`);
