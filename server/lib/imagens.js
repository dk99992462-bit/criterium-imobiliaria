/*
 * Processamento de fotos: valida o arquivo pelo conteúdo (não pela extensão), corrige a rotação,
 * remove metadados (EXIF/GPS) e gera duas versões WebP: 1600 px (galeria) e 720 px (cards).
 * O destino (disco ou Supabase Storage) é decidido em armazenamento.js.
 */
import crypto from 'node:crypto';
import sharp from 'sharp';
import { erro } from './http.js';
import { salvarArquivo, removerArquivos, removerPasta, urlPublica } from './armazenamento.js';

const FORMATOS = new Set(['jpeg', 'png', 'webp', 'heif', 'avif', 'tiff']);
export const TAMANHOS = { grande: 1600, card: 720 };

const caminhoFoto = (imovelId, arquivo, tamanho) => `imoveis/${imovelId}/${arquivo}-${tamanho}.webp`;

export async function salvarFotoImovel(imovelId, buffer) {
  let meta;
  try {
    meta = await sharp(buffer, { failOn: 'error' }).metadata();
  } catch {
    throw erro(400, 'Um dos arquivos não é uma imagem válida.');
  }
  if (!FORMATOS.has(meta.format)) throw erro(400, 'Formato não aceito. Envie JPG, PNG, WebP ou HEIC.');
  if ((meta.width || 0) < 400 || (meta.height || 0) < 300) throw erro(400, 'Foto muito pequena. Envie imagens com pelo menos 800 px de largura.');

  const nome = crypto.randomBytes(9).toString('base64url');
  const base = sharp(buffer, { failOn: 'error' }).rotate();
  const grande = await base.clone()
    .resize({ width: TAMANHOS.grande, height: TAMANHOS.grande, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer({ resolveWithObject: true });
  const card = await base.clone()
    .resize({ width: TAMANHOS.card, height: TAMANHOS.card, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 78 })
    .toBuffer();

  await salvarArquivo(caminhoFoto(imovelId, nome, '1600'), grande.data);
  await salvarArquivo(caminhoFoto(imovelId, nome, '720'), card);
  return { arquivo: nome, largura: grande.info.width, altura: grande.info.height };
}

export async function removerFotoImovel(imovelId, arquivo) {
  await removerArquivos(['1600', '720'].map(t => caminhoFoto(imovelId, arquivo, t)));
}

export async function removerPastaImovel(imovelId) {
  await removerPasta(`imoveis/${imovelId}`);
}

export const urlFoto = (imovelId, arquivo, tamanho = '1600') => urlPublica(caminhoFoto(imovelId, arquivo, tamanho));

export async function salvarLogo(buffer) {
  let meta;
  try {
    meta = await sharp(buffer, { failOn: 'error' }).metadata();
  } catch {
    throw erro(400, 'O arquivo enviado não é uma imagem válida.');
  }
  if (!['png', 'jpeg', 'webp'].includes(meta.format)) throw erro(400, 'Envie o logotipo em PNG, JPG ou WebP.');
  const nome = `site/logo-${crypto.randomBytes(6).toString('base64url')}.webp`;
  const dados = await sharp(buffer).resize({ width: 1200, height: 600, fit: 'inside', withoutEnlargement: true }).webp({ quality: 90, alphaQuality: 100 }).toBuffer();
  await salvarArquivo(nome, dados);
  return urlPublica(nome);
}
