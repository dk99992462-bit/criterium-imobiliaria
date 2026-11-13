/* Primeiro acesso (código de uso único nos logs) e importação dos imóveis do site antigo pelo painel */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'criterium-setup-'));
process.env.DATA_DIR = tmp;
process.env.DATABASE_URL = '';

const logs = [];
const logOriginal = console.log;
console.log = (...a) => { logs.push(a.join(' ')); };

const { criarApp } = await import('../index.js');
const { db } = await import('../db.js');
let server, base, cookie = '';

const api = async (metodo, url, corpo) => {
  const r = await fetch(base + url, {
    method: metodo,
    headers: { 'X-Requested-With': 'criterium', 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined
  });
  const sc = r.headers.get('set-cookie');
  if (sc) cookie = sc.split(';')[0];
  return { status: r.status, dados: await r.json() };
};

before(async () => {
  const app = await criarApp();
  await new Promise(ok => { server = app.listen(0, ok); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { console.log = logOriginal; server?.close(); await db.fechar(); fs.rmSync(tmp, { recursive: true, force: true }); });

test('primeiro acesso exige o código dos logs e só funciona uma vez', async () => {
  const s = await api('GET', '/api/admin/auth/situacao');
  assert.equal(s.dados.primeiroAcesso, true);
  const linha = logs.find(l => l.includes('[primeiro-acesso]'));
  assert.ok(linha, 'o código deve ser escrito nos logs');
  const codigo = linha.match(/administrador: (\S+)/)[1];

  const errado = await api('POST', '/api/admin/auth/primeiro-acesso', { codigo: 'ERRADO12', nome: 'Dono', email: 'dono@x.test', senha: 'Senha1234' });
  assert.equal(errado.status, 400);
  assert.equal((await db.one('select count(*) as n from usuarios')).n, 0);

  const ok = await api('POST', '/api/admin/auth/primeiro-acesso', { codigo: codigo.toLowerCase(), nome: 'Dono', email: 'dono@x.test', senha: 'Senha1234' });
  assert.equal(ok.status, 201, JSON.stringify(ok.dados));
  assert.equal(ok.dados.usuario.papel, 'admin');
  assert.equal((await api('GET', '/api/admin/auth/me')).status, 200, 'já entra logado');

  const de_novo = await api('POST', '/api/admin/auth/primeiro-acesso', { codigo, nome: 'Intruso', email: 'i@x.test', senha: 'Senha1234' });
  assert.equal(de_novo.status, 403);
  assert.equal((await api('GET', '/api/admin/auth/situacao')).dados.primeiroAcesso, false);
});

test('importa um imóvel do site antigo pelo painel, com fotos, e publica', async () => {
  const lista = (await api('GET', '/api/admin/importacao')).dados;
  assert.equal(lista.length, 4);
  assert.ok(lista.every(i => !i.importado));
  const r = await api('POST', `/api/admin/importacao/${lista[3].codigo}`);
  assert.equal(r.status, 200, JSON.stringify(r.dados));
  assert.ok(r.dados.importado.fotos > 5);
  // repetir não duplica
  assert.equal((await api('POST', `/api/admin/importacao/${lista[3].codigo}`)).dados.importado, null);
  const pub = await api('GET', `/api/public/imoveis/${lista[3].codigo}`);
  assert.equal(pub.status, 200);
  assert.equal(pub.dados.fotos.length, r.dados.importado.fotos);
});

test('pedido de acesso só entra depois da aprovação de um administrador', async () => {
  const adminCookie = cookie;
  cookie = '';
  const pedir = corpo => api('POST', '/api/admin/auth/solicitar', corpo);
  const r = await pedir({ nome: 'Nova Corretora', email: 'nova@x.test', senha: 'Senha1234' });
  assert.equal(r.status, 200);
  // e-mail já existente: mesma resposta, nada criado
  const dup = await pedir({ nome: 'Outra', email: 'dono@x.test', senha: 'Senha1234' });
  assert.equal(dup.status, 200);
  assert.equal((await db.one(`select count(*) as n from usuarios where lower(email) = 'dono@x.test'`)).n, 1);

  const antes = await api('POST', '/api/admin/auth/login', { email: 'nova@x.test', senha: 'Senha1234' });
  assert.equal(antes.status, 403);
  assert.match(antes.dados.erro, /aguardando/);

  cookie = adminCookie;
  const lista = (await api('GET', '/api/admin/usuarios')).dados;
  const pedido = lista.find(u => u.email === 'nova@x.test');
  assert.equal(pedido.aprovado, false);
  assert.ok((await api('GET', '/api/admin/notificacoes')).dados.itens.some(n => n.tipo === 'acesso'));
  assert.equal((await api('POST', `/api/admin/usuarios/${pedido.id}/aprovar`, { papel: 'atendente' })).status, 200);

  cookie = '';
  const depois = await api('POST', '/api/admin/auth/login', { email: 'nova@x.test', senha: 'Senha1234' });
  assert.equal(depois.status, 200);
  assert.equal(depois.dados.usuario.papel, 'atendente');
  // atendente aprovado não consegue aprovar outros
  await pedir({ nome: 'Terceiro', email: 't@x.test', senha: 'Senha1234' });
  const t = await db.one(`select id from usuarios where email = 't@x.test'`);
  assert.equal((await api('POST', `/api/admin/usuarios/${t.id}/aprovar`, { papel: 'admin' })).status, 403);
  cookie = adminCookie;
  assert.equal((await api('POST', `/api/admin/usuarios/${t.id}/recusar`)).status, 200);
  assert.equal(await db.one(`select id from usuarios where email = 't@x.test'`), null);
});
