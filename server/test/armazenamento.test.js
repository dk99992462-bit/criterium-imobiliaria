/*
 * Modo de produção das fotos (Supabase Storage), com as respostas do Supabase simuladas.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';

process.env.SUPABASE_URL = 'https://exemplo.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'chave-de-teste';

const chamadas = [];
globalThis.fetch = async (url, opts = {}) => {
  chamadas.push({ url: String(url), metodo: opts.method || 'GET', headers: opts.headers || {}, corpo: opts.body });
  if (String(url).endsWith('/storage/v1/object/list/midia')) {
    return new Response(JSON.stringify([{ name: 'a-1600.webp' }, { name: 'a-720.webp' }]), { status: 200 });
  }
  if (String(url).endsWith('/storage/v1/bucket')) return new Response('{"statusCode":"409","error":"Duplicate"}', { status: 400 });
  return new Response('{}', { status: 200 });
};

const { salvarFotoImovel, removerFotoImovel, removerPastaImovel, urlFoto } = await import('../lib/imagens.js');

test('fotos vão para o Supabase Storage com a chave só no servidor', async () => {
  const img = await sharp({ create: { width: 2000, height: 1300, channels: 3, background: '#a3824f' } }).jpeg().toBuffer();
  const f = await salvarFotoImovel(7, img);
  assert.equal(f.largura, 1600);

  const uploads = chamadas.filter(c => c.url.includes('/storage/v1/object/midia/imoveis/7/'));
  assert.equal(uploads.length, 2);
  assert.ok(uploads.every(u => u.metodo === 'POST' && u.headers['Content-Type'] === 'image/webp'));
  assert.ok(uploads.every(u => u.headers.Authorization === 'Bearer chave-de-teste'));
  assert.ok(uploads.every(u => u.headers['cache-control'] === 'max-age=31536000'));
  assert.ok(uploads.some(u => u.url.endsWith(`${f.arquivo}-1600.webp`)) && uploads.some(u => u.url.endsWith(`${f.arquivo}-720.webp`)));
  // bucket "já existe" não é erro
  assert.ok(chamadas.some(c => c.url.endsWith('/storage/v1/bucket')));

  assert.equal(urlFoto(7, f.arquivo, '720'), `https://exemplo.supabase.co/storage/v1/object/public/midia/imoveis/7/${f.arquivo}-720.webp`);
});

test('excluir foto e pasta do imóvel no Supabase', async () => {
  chamadas.length = 0;
  await removerFotoImovel(7, 'abc');
  const del = chamadas.find(c => c.metodo === 'DELETE');
  assert.deepEqual(JSON.parse(del.corpo).prefixes, ['imoveis/7/abc-1600.webp', 'imoveis/7/abc-720.webp']);

  chamadas.length = 0;
  await removerPastaImovel(7);
  assert.ok(chamadas[0].url.endsWith('/object/list/midia'));
  assert.deepEqual(JSON.parse(chamadas[1].corpo).prefixes, ['imoveis/7/a-1600.webp', 'imoveis/7/a-720.webp']);
});
