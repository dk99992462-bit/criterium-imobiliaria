/*
 * Armazenamento de arquivos (fotos e logotipo).
 * - Com SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY: Supabase Storage, bucket público "midia" (produção na Vercel).
 * - Sem elas: disco local em UPLOAD_DIR, servido em /media (desenvolvimento ou VPS).
 * A chave service_role fica só no servidor; o navegador só recebe as URLs públicas das fotos.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config.js';

const BUCKET = 'midia';
const { url: SB_URL, chave: SB_KEY } = config.supabase;

export const usaSupabase = () => Boolean(SB_URL && SB_KEY);

export const urlPublica = caminho =>
  usaSupabase() ? `${SB_URL}/storage/v1/object/public/${BUCKET}/${caminho}` : `/media/${caminho}`;

const cab = extra => ({ Authorization: `Bearer ${SB_KEY}`, apikey: SB_KEY, ...extra });

let bucketPronto = false;
async function garantirBucket() {
  if (bucketPronto) return;
  const r = await fetch(`${SB_URL}/storage/v1/bucket`, {
    method: 'POST',
    headers: cab({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ id: BUCKET, name: BUCKET, public: true, file_size_limit: 10 * 1024 * 1024, allowed_mime_types: ['image/webp', 'image/png', 'image/jpeg'] })
  });
  const txt = r.ok ? '' : await r.text();
  if (r.ok || r.status === 409 || /exist|duplicate/i.test(txt)) { bucketPronto = true; return; }
  throw new Error(`Não foi possível preparar o armazenamento de fotos (${r.status}): ${txt.slice(0, 200)}`);
}

export async function salvarArquivo(caminho, buffer, tipo = 'image/webp') {
  if (!usaSupabase()) {
    const destino = path.join(config.uploadDir, caminho);
    await fs.mkdir(path.dirname(destino), { recursive: true });
    await fs.writeFile(destino, buffer);
    return;
  }
  await garantirBucket();
  const r = await fetch(`${SB_URL}/storage/v1/object/${BUCKET}/${caminho}`, {
    method: 'POST',
    // nomes de arquivo são aleatórios e nunca reaproveitados: cache de 1 ano é seguro
    headers: cab({ 'Content-Type': tipo, 'x-upsert': 'true', 'cache-control': 'max-age=31536000' }),
    body: buffer
  });
  if (!r.ok) throw new Error(`Falha ao salvar a foto (${r.status}): ${(await r.text()).slice(0, 200)}`);
}

/* Regrava um arquivo já existente (mesmo conteúdo) para atualizar o cabeçalho de cache */
export async function regravarComCache(caminho) {
  if (!usaSupabase()) return false;
  const atual = await fetch(urlPublica(caminho), { cache: 'no-store' });
  if (!atual.ok) return false;
  if (/max-age=31536000/.test(atual.headers.get('cache-control') || '')) return false;
  await salvarArquivo(caminho, Buffer.from(await atual.arrayBuffer()), atual.headers.get('content-type') || 'image/webp');
  return true;
}

export async function removerArquivos(caminhos) {
  if (!caminhos.length) return;
  if (!usaSupabase()) {
    await Promise.all(caminhos.map(c => fs.rm(path.join(config.uploadDir, c), { force: true })));
    return;
  }
  const r = await fetch(`${SB_URL}/storage/v1/object/${BUCKET}`, {
    method: 'DELETE',
    headers: cab({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ prefixes: caminhos })
  });
  if (!r.ok && r.status !== 404) console.error('[armazenamento] falha ao remover:', r.status, (await r.text()).slice(0, 200));
}

export async function removerPasta(prefixo) {
  if (!usaSupabase()) {
    await fs.rm(path.join(config.uploadDir, prefixo), { recursive: true, force: true });
    return;
  }
  const r = await fetch(`${SB_URL}/storage/v1/object/list/${BUCKET}`, {
    method: 'POST',
    headers: cab({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ prefix: prefixo, limit: 1000, offset: 0 })
  });
  if (!r.ok) return;
  const itens = await r.json();
  await removerArquivos(itens.filter(i => i.name).map(i => `${prefixo}/${i.name}`));
}
