/*
 * Testes de ponta a ponta da API (banco PGlite temporário, servidor real em porta aleatória).
 * Rodar: npm test
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'criterium-test-'));
process.env.DATA_DIR = tmp;
process.env.DATABASE_URL = '';
process.env.NODE_ENV = 'test';

const { criarApp } = await import('../index.js');
const { db } = await import('../db.js');
const { hashSenha } = await import('../lib/auth.js');

let server, base;
const cookies = {};

async function api(metodo, url, { corpo, quem, form, semCsrf } = {}) {
  const headers = {};
  if (!semCsrf) headers['X-Requested-With'] = 'criterium';
  if (quem && cookies[quem]) headers.Cookie = cookies[quem];
  let body;
  if (form) body = form;
  else if (corpo !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(corpo); }
  const r = await fetch(base + url, { method: metodo, headers, body, redirect: 'manual' });
  const sc = r.headers.get('set-cookie');
  if (sc && quem) cookies[quem] = sc.split(';')[0];
  const tipo = r.headers.get('content-type') || '';
  return { status: r.status, dados: tipo.includes('json') ? await r.json() : await r.text(), headers: r.headers };
}
const t0 = () => Date.now() - 5000;

before(async () => {
  const app = await criarApp();
  await new Promise(ok => { server = app.listen(0, ok); });
  base = `http://127.0.0.1:${server.address().port}`;
  await db.query(`insert into usuarios (nome, email, senha_hash, papel) values ('Admin', 'admin@x.test', $1, 'admin'), ('Ana', 'ana@x.test', $1, 'atendente')`, [await hashSenha('Senha1234')]);
});
after(async () => { server?.close(); await db.fechar(); fs.rmSync(tmp, { recursive: true, force: true }); });

test('rotas do painel exigem login e cabeçalho anti-CSRF', async () => {
  assert.equal((await api('GET', '/api/admin/dashboard')).status, 401);
  assert.equal((await api('POST', '/api/admin/auth/login', { corpo: { email: 'admin@x.test', senha: 'Senha1234' }, semCsrf: true })).status, 403);
  const errado = await api('POST', '/api/admin/auth/login', { corpo: { email: 'admin@x.test', senha: 'errada123' } });
  assert.equal(errado.status, 401);
  const ok = await api('POST', '/api/admin/auth/login', { corpo: { email: 'admin@x.test', senha: 'Senha1234' }, quem: 'admin' });
  assert.equal(ok.status, 200);
  assert.match(ok.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/);
  await api('POST', '/api/admin/auth/login', { corpo: { email: 'ana@x.test', senha: 'Senha1234' }, quem: 'ana' });
  assert.equal((await api('GET', '/api/admin/auth/me', { quem: 'admin' })).dados.usuario.papel, 'admin');
});

test('atendente não acessa configurações nem usuários', async () => {
  assert.equal((await api('GET', '/api/admin/configuracoes', { quem: 'ana' })).status, 403);
  assert.equal((await api('GET', '/api/admin/usuarios', { quem: 'ana' })).status, 403);
  assert.equal((await api('GET', '/api/admin/clientes', { quem: 'ana' })).status, 200);
});

let imovelId, codigo;
test('cadastro de imóvel: rascunho, fotos, publicação e site público', async () => {
  const r = await api('POST', '/api/admin/imoveis', {
    quem: 'ana',
    corpo: { titulo: 'Casa de teste na Mooca', finalidade: 'venda', tipo: 'Casa', valor_venda: '850.000', bairro: 'Mooca', regiao: 'Zona Leste',
      quartos: 3, suites: 1, banheiros: 2, vagas: 2, area_util: 140, rua: 'Rua Secreta', numero: '99', mostrar_endereco: false,
      descricao: 'Casa ampla, com quintal, churrasqueira e ótima localização perto do metrô.' }
  });
  assert.equal(r.status, 201, JSON.stringify(r.dados));
  imovelId = r.dados.id; codigo = r.dados.codigo;
  assert.match(codigo, /^CR\d+$/);
  assert.equal(r.dados.valor_venda, 850000);

  // não publica sem foto
  const semFoto = await api('PATCH', `/api/admin/imoveis/${imovelId}/publicacao`, { quem: 'ana', corpo: { publicado: true } });
  assert.equal(semFoto.status, 400);
  assert.equal((await api('GET', `/api/public/imoveis/${codigo}`)).status, 404);

  const img = await sharp({ create: { width: 1200, height: 800, channels: 3, background: '#a3824f' } }).jpeg().toBuffer();
  const fd = new FormData();
  fd.append('fotos', new Blob([img], { type: 'image/jpeg' }), 'a.jpg');
  fd.append('fotos', new Blob([img], { type: 'image/jpeg' }), 'b.jpg');
  fd.append('fotos', new Blob([Buffer.from('não é imagem')], { type: 'image/jpeg' }), 'falsa.jpg');
  const up = await api('POST', `/api/admin/imoveis/${imovelId}/fotos`, { quem: 'ana', form: fd });
  assert.equal(up.status, 201);
  assert.equal(up.dados.enviadas, 2);
  assert.equal(up.dados.erros.length, 1);

  // reordenar: segunda vira capa
  const ids = up.dados.fotos.map(f => f.id).reverse();
  const ord = await api('PUT', `/api/admin/imoveis/${imovelId}/fotos/ordem`, { quem: 'ana', corpo: { ids } });
  assert.equal(ord.dados.fotos[0].id, ids[0]);

  const pub = await api('PATCH', `/api/admin/imoveis/${imovelId}/publicacao`, { quem: 'ana', corpo: { publicado: true } });
  assert.equal(pub.status, 200);

  const pubDet = await api('GET', `/api/public/imoveis/${codigo}`);
  assert.equal(pubDet.status, 200);
  assert.equal(pubDet.dados.endereco, null, 'endereço oculto não pode vazar');
  assert.ok(!JSON.stringify(pubDet.dados).includes('Rua Secreta'));
  assert.equal(pubDet.dados.fotos.length, 2);
  const foto = await fetch(base + pubDet.dados.fotos[0]);
  assert.equal(foto.status, 200);
  assert.equal(foto.headers.get('content-type'), 'image/webp');

  const lista = await api('GET', '/api/public/imoveis?bairro=Mooca&precoMax=900000&quartos=3');
  assert.equal(lista.dados.total, 1);
  assert.equal((await api('GET', '/api/public/imoveis?bairro=Mooca&precoMax=800000')).dados.total, 0);

  // vendido sai do site (configuração padrão)
  await api('PATCH', `/api/admin/imoveis/${imovelId}/status`, { quem: 'ana', corpo: { status: 'vendido' } });
  assert.equal((await api('GET', '/api/public/imoveis?bairro=Mooca')).dados.total, 0);
  assert.equal((await api('GET', `/api/public/imoveis/${codigo}`)).status, 404);
  // mas o painel pode pré-visualizar
  assert.equal((await api('GET', `/api/public/imoveis/${codigo}`, { quem: 'ana' })).dados.previa, true);
  await api('PATCH', `/api/admin/imoveis/${imovelId}/status`, { quem: 'ana', corpo: { status: 'disponivel' } });
});

test('formulários do site: anti-spam, validação e cliente sem duplicar', async () => {
  // robô: preencheu o campo isca → resposta neutra, nada gravado
  await api('POST', '/api/public/contato', { semCsrf: true, corpo: { tipo: 'contato', nome: 'Bot', email: 'b@b.com', telefone: '11999999999', site: 'x', _t: t0() } });
  // rápido demais
  await api('POST', '/api/public/contato', { semCsrf: true, corpo: { tipo: 'contato', nome: 'Bot', email: 'b@b.com', telefone: '11999999999', _t: Date.now() } });
  assert.equal((await db.one('select count(*) as n from consultas')).n, 0);

  const inval = await api('POST', '/api/public/contato', { semCsrf: true, corpo: { tipo: 'contato', nome: 'J', email: 'x', telefone: '12', _t: t0() } });
  assert.equal(inval.status, 400);
  assert.ok(inval.dados.campos.email && inval.dados.campos.telefone && inval.dados.campos.nome);

  const a = await api('POST', '/api/public/contato', { semCsrf: true, corpo: { tipo: 'interesse', imovel: codigo, nome: 'João Silva', email: 'joao@ex.com', telefone: '(11) 98888-7777', melhor_horario: 'Manhã (9h às 12h)', mensagem: 'Quero visitar', _t: t0() } });
  assert.equal(a.status, 201);
  // mesmo telefone com DDI, e-mail diferente → mesmo cliente
  const b = await api('POST', '/api/public/contato', { semCsrf: true, corpo: { tipo: 'contato', nome: 'João', email: 'joao.trabalho@ex.com', telefone: '+55 11 98888-7777', assunto: 'Quero comprar um imóvel', _t: t0() } });
  assert.equal(b.status, 201);
  await api('POST', '/api/public/contato', { semCsrf: true, corpo: { tipo: 'anuncio', nome: 'Paula Dona', email: 'paula@ex.com', telefone: '11977776666', finalidade_anuncio: 'alugar', tipo_imovel: 'Apartamento', bairro: 'Tatuapé', _t: t0() } });

  const clientes = await api('GET', '/api/admin/clientes', { quem: 'admin' });
  assert.equal(clientes.dados.total, 2);
  const joao = clientes.dados.itens.find(c => c.nome === 'João Silva');
  assert.equal(joao.total_consultas, 2);
  assert.equal(joao.imovel_codigo, codigo);
  assert.equal(joao.finalidade, 'compra');

  const det = await api('GET', `/api/admin/clientes/${joao.id}`, { quem: 'admin' });
  assert.equal(det.dados.consultas.length, 2);
  assert.ok(det.dados.historico.length >= 2);

  const notif = await api('GET', '/api/admin/notificacoes/contador', { quem: 'admin' });
  assert.ok(notif.dados.naoLidas >= 5); // 2 clientes + 3 consultas + imóvel publicado
});

test('CRM: status, responsável, observações, consulta e exportação', async () => {
  const { itens } = (await api('GET', '/api/admin/clientes?busca=98888', { quem: 'ana' })).dados;
  assert.equal(itens.length, 1);
  const id = itens[0].id;
  const equipe = (await api('GET', '/api/admin/equipe', { quem: 'ana' })).dados;
  const ana = equipe.find(u => u.nome === 'Ana');
  assert.equal((await api('PATCH', `/api/admin/clientes/${id}/responsavel`, { quem: 'admin', corpo: { responsavel_id: ana.id } })).status, 200);
  assert.equal((await api('PATCH', `/api/admin/clientes/${id}/status`, { quem: 'ana', corpo: { status: 'visita_agendada' } })).status, 200);
  assert.equal((await api('POST', `/api/admin/clientes/${id}/interacoes`, { quem: 'ana', corpo: { tipo: 'contato', canal: 'whatsapp', descricao: 'Confirmou visita sábado 10h' } })).status, 201);
  const det = (await api('GET', `/api/admin/clientes/${id}`, { quem: 'ana' })).dados;
  assert.equal(det.status, 'visita_agendada');
  assert.equal(det.responsavel_nome, 'Ana');
  assert.ok(det.historico.some(h => h.descricao.includes('sábado')));

  const consultas = (await api('GET', '/api/admin/consultas?status=pendente', { quem: 'ana' })).dados;
  assert.equal(consultas.total, 3);
  const k = consultas.itens.find(x => x.tipo === 'interesse');
  assert.equal(k.melhor_horario, 'Manhã (9h às 12h)');
  assert.equal((await api('PATCH', `/api/admin/consultas/${k.id}`, { quem: 'ana', corpo: { status: 'respondido', observacoes: 'Enviei fotos extras' } })).status, 200);

  // vincular a consulta de anúncio ao João e voltar
  const anuncio = consultas.itens.find(x => x.tipo === 'anuncio');
  assert.equal((await api('PATCH', `/api/admin/consultas/${anuncio.id}/cliente`, { quem: 'ana', corpo: { cliente_id: id } })).status, 200);
  assert.equal((await api('GET', `/api/admin/consultas/${anuncio.id}`, { quem: 'ana' })).dados.cliente_id, id);

  const csv = await api('GET', '/api/admin/clientes/exportar.csv', { quem: 'ana' });
  assert.equal(csv.status, 200);
  assert.ok(csv.dados.replace(/^\uFEFF/, '').startsWith('Código;Nome'));
  assert.ok(csv.dados.includes('Visita agendada'));

  // manual duplicado → 409
  const dup = await api('POST', '/api/admin/clientes', { quem: 'ana', corpo: { nome: 'Outro', telefone: '11 98888-7777' } });
  assert.equal(dup.status, 409);

  // atendente não exclui
  assert.equal((await api('DELETE', `/api/admin/clientes/${id}`, { quem: 'ana' })).status, 403);
});

test('dashboard e relatórios usam dados reais', async () => {
  const d = (await api('GET', '/api/admin/dashboard', { quem: 'ana' })).dados;
  assert.equal(d.indicadores.imoveis_total, 1);
  assert.equal(d.indicadores.clientes_total, 2);
  assert.equal(d.serie7.length, 7);
  assert.equal(d.serie30.length, 30);
  assert.equal(d.serie7.at(-1).total, 3);
  assert.equal(d.mensal.length, 12);
  const rel = (await api('GET', '/api/admin/relatorios', { quem: 'ana' })).dados;
  assert.equal(rel.resumo.consultas, 3);
  assert.equal(rel.topImoveis[0].codigo, codigo);
});

test('configurações refletem no site e usuários', async () => {
  const cfg = (await api('GET', '/api/admin/configuracoes', { quem: 'admin' })).dados;
  const novo = { ...cfg, telefone: '(11) 3333-4444', whatsapp: '11 93333-4444' };
  delete novo._emailConfigurado;
  const put = await api('PUT', '/api/admin/configuracoes', { quem: 'admin', corpo: novo });
  assert.equal(put.status, 200, JSON.stringify(put.dados));
  const js = await (await fetch(base + '/assets/js/data.js')).text();
  assert.ok(js.includes('"whatsapp":"5511933334444"'));
  assert.ok(js.includes('(11) 3333-4444'));

  const u = await api('POST', '/api/admin/usuarios', { quem: 'admin', corpo: { nome: 'Carlos', email: 'carlos@x.test', papel: 'atendente' } });
  assert.equal(u.status, 201);
  assert.ok(u.dados.senhaTemporaria.length >= 10);
  const login = await api('POST', '/api/admin/auth/login', { corpo: { email: 'carlos@x.test', senha: u.dados.senhaTemporaria }, quem: 'carlos' });
  assert.equal(login.status, 200);
  // desativar derruba a sessão
  await api('PUT', `/api/admin/usuarios/${u.dados.id}`, { quem: 'admin', corpo: { nome: 'Carlos', email: 'carlos@x.test', papel: 'atendente', ativo: false } });
  assert.equal((await api('GET', '/api/admin/dashboard', { quem: 'carlos' })).status, 401);
  // não pode remover o último admin
  const me = (await api('GET', '/api/admin/auth/me', { quem: 'admin' })).dados.usuario;
  assert.equal((await api('PUT', `/api/admin/usuarios/${me.id}`, { quem: 'admin', corpo: { nome: 'Admin', email: 'admin@x.test', papel: 'atendente', ativo: true } })).status, 400);
});

test('recuperação de senha e logout', async () => {
  const r = await api('POST', '/api/admin/auth/recuperar', { corpo: { email: 'ninguem@x.test' } });
  assert.equal(r.status, 200);
  assert.equal((await api('POST', '/api/admin/auth/redefinir', { corpo: { token: 'invalido', senha: 'NovaSenha1' } })).status, 400);
  assert.equal((await api('POST', '/api/admin/auth/logout', { quem: 'ana' })).status, 200);
  assert.equal((await api('GET', '/api/admin/dashboard', { quem: 'ana' })).status, 401);
});

test('excluir imóvel (admin) remove fotos e mantém o histórico de consultas', async () => {
  assert.equal((await api('DELETE', `/api/admin/imoveis/${imovelId}`, { quem: 'admin' })).status, 200);
  const k = await db.one('select imovel_id, imovel_codigo from consultas where imovel_codigo = $1 limit 1', [codigo]);
  assert.equal(k.imovel_id, null);
  assert.equal(k.imovel_codigo, codigo);
  assert.ok(!fs.existsSync(path.join(tmp, 'uploads', 'imoveis', String(imovelId))));
});

test('SEO: robots.txt, sitemap.xml, llms.txt, 404 real e cache da CDN', async () => {
  const robots = await fetch(base + '/robots.txt');
  assert.equal(robots.status, 200);
  assert.match(robots.headers.get('content-type'), /text\/plain/);
  const tr = await robots.text();
  assert.match(tr, /^User-agent: \*/m);
  assert.match(tr, /^Disallow: \/admin\//m);
  assert.match(tr, /^Sitemap: https?:\/\/.+\/sitemap\.xml$/m);

  const sm = await fetch(base + '/sitemap.xml');
  assert.match(sm.headers.get('content-type'), /xml/);
  assert.match(await sm.text(), /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);

  const llms = await (await fetch(base + '/llms.txt')).text();
  assert.match(llms, /^# .+\n\n> .+/);          // H1 + resumo em citação (llmstxt.org)
  assert.match(llms, /^## Imóveis disponíveis$/m);

  const nada = await fetch(base + '/ai-catalog.json', { headers: { Accept: 'text/html' } });
  assert.equal(nada.status, 404);

  const lista = await fetch(base + '/api/public/imoveis');
  assert.match(lista.headers.get('cache-control'), /s-maxage=30/);
  const dados = await fetch(base + '/assets/js/data.js');
  assert.match(dados.headers.get('cache-control'), /s-maxage=60/);
});
