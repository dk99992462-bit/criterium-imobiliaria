/*
 * Build da Vercel: junta o site público e o painel em public/, que a Vercel serve pela CDN.
 *   site/   → public/
 *   admin/  → public/admin/
 * As fotos antigas (site/assets/img/imoveis) não vão para a publicação: os imóveis usam as fotos do Supabase.
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../config.js';

const destino = path.join(ROOT, 'public');
fs.rmSync(destino, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'site'), destino, {
  recursive: true,
  // data.js é gerado pela função (com os contatos das Configurações); a cópia estática não pode existir,
  // senão a Vercel serviria o arquivo em vez da versão dinâmica.
  filter: src => !src.includes(path.join('assets', 'img', 'imoveis')) && !src.endsWith('.DS_Store') && !src.endsWith(path.join('assets', 'js', 'data.js'))
});
fs.cpSync(path.join(ROOT, 'admin'), path.join(destino, 'admin'), { recursive: true, filter: src => !src.endsWith('.DS_Store') });
const n = fs.readdirSync(destino, { recursive: true }).length;
console.log(`public/ pronto (${n} arquivos).`);
