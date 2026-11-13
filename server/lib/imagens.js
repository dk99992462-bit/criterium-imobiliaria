/*
 * Processamento de fotos: valida o arquivo pelo conteúdo (não pela extensão), corrige a rotação,
 * remove metadados (EXIF/GPS) e gera duas versões WebP: 1600 px (galeria) e 720 px (cards).
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { config } from '../config.js';
import { erro } from './http.js';

const FORMATOS = new Set(['jpeg', 'png', 'webp', 'heif', 'avif', 'tiff']);
export const TAMANHOS = { grande: 1600, card: 720 };

export async function salvarFotoImovel(imovelId, buffer) {
  let meta;
  try {
    meta = await sharp(buffer, { failOn: 'error' }).metadata();
  } catch {
    throw erro(400, 'Um dos arquivos não é uma imagem válida.');
  }
  if (!FORMATOS.has(meta.format)) throw erro(400, 'Formato não aceito. Envie JPG, PNG, WebP ou HEIC.');
  if ((meta.width || 0) < 400 || (meta.height || 0) < 300) throw erro(400, 'Foto muito pequena. Envie imagens com pelo menos 800 px de largura.');

  const dir = path.join(config.uploadDir, 'imoveis', String(imovelId));
  await fs.mkdir(dir, { recursive: true });
  const nome = crypto.randomBytes(9).toString('base64url');

  const base = sharp(buffer, { failOn: 'error' }).rotate();
  const grande = await base.clone()
    .resize({ width: TAMANHOS.grande, height: TAMANHOS.grande, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82 })
    .toFile(path.join(dir, `${nome}-1600.webp`));
  await base.clone()
    .resize({ width: TAMANHOS.card, height: TAMANHOS.card, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 78 })
    .toFile(path.join(dir, `${nome}-720.webp`));

  return { arquivo: nome, largura: grande.width, altura: grande.height };
}

export async function removerFotoImovel(imovelId, arquivo) {
  const dir = path.join(config.uploadDir, 'imoveis', String(imovelId));
  await Promise.all(['1600', '720'].map(s => fs.rm(path.join(dir, `${arquivo}-${s}.webp`), { force: true })));
}

export async function removerPastaImovel(imovelId) {
  await fs.rm(path.join(config.uploadDir, 'imoveis', String(imovelId)), { recursive: true, force: true });
}

export const urlFoto = (imovelId, arquivo, tamanho = '1600') => `/media/imoveis/${imovelId}/${arquivo}-${tamanho}.webp`;

export async function salvarLogo(buffer) {
  let meta;
  try {
    meta = await sharp(buffer, { failOn: 'error' }).metadata();
  } catch {
    throw erro(400, 'O arquivo enviado não é uma imagem válida.');
  }
  if (!['png', 'jpeg', 'webp'].includes(meta.format)) throw erro(400, 'Envie o logotipo em PNG, JPG ou WebP.');
  const dir = path.join(config.uploadDir, 'site');
  await fs.mkdir(dir, { recursive: true });
  const nome = `logo-${crypto.randomBytes(6).toString('base64url')}.webp`;
  await sharp(buffer).resize({ width: 1200, height: 600, fit: 'inside', withoutEnlargement: true }).webp({ quality: 90, alphaQuality: 100 }).toFile(path.join(dir, nome));
  return `/media/site/${nome}`;
}
