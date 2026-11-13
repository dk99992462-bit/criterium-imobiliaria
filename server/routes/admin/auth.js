import express from 'express';
import { db } from '../../db.js';
import { config } from '../../config.js';
import { rota, erro, validar } from '../../lib/http.js';
import {
  verificarSenha, criarSessao, encerrarSessao, exigirLogin, hashSenha, validarForcaSenha,
  sha256, tokenAleatorio
} from '../../lib/auth.js';
import { limitar, limparChave } from '../../lib/limites.js';
import { enviarEmail, emailConfigurado } from '../../lib/email.js';
import { registrarAtividade, notificar } from '../../lib/registros.js';

const r = express.Router();

/* ---------- Primeiro acesso ----------
 * Enquanto não existe nenhum usuário, o painel permite criar o primeiro administrador.
 * Para impedir que um estranho faça isso antes do dono, é exigido um código de uso único
 * que o servidor escreve apenas nos registros (logs) da hospedagem — só quem acessa a conta vê.
 */
const SETUP = 'primeiro_acesso';
const semUsuarios = async () => !(await db.one('select exists(select 1 from usuarios where aprovado) as e')).e;

async function garantirCodigoSetup() {
  const atual = await db.one('select valor from configuracoes where chave = $1', [SETUP]);
  if (atual && new Date(atual.valor.expira) > new Date()) return;
  const codigo = tokenAleatorio(6).replace(/[^a-zA-Z0-9]/g, 'x').slice(0, 8).toUpperCase();
  await db.query(
    `insert into configuracoes (chave, valor) values ($1, $2::jsonb)
     on conflict (chave) do update set valor = excluded.valor, atualizado_em = now()`,
    [SETUP, JSON.stringify({ hash: sha256(codigo), expira: new Date(Date.now() + 24 * 3600_000).toISOString() })]
  );
  console.log(`[primeiro-acesso] Código para criar o primeiro administrador: ${codigo} (válido por 24 h)`);
}

r.get('/situacao', rota(async (_req, res) => {
  const vazio = await semUsuarios();
  if (vazio) await garantirCodigoSetup();
  res.json({ primeiroAcesso: vazio });
}));

r.post('/primeiro-acesso', rota(async (req, res) => {
  const lim = await limitar({ chave: `setup:${req.ip}`, max: 8, janelaMs: 30 * 60_000 });
  if (lim.bloqueado) throw erro(429, `Muitas tentativas. Aguarde ${lim.minutos} min.`);
  if (!(await semUsuarios())) throw erro(403, 'O primeiro administrador já foi criado. Entre com e-mail e senha.');
  const d = validar(req.body, {
    codigo: { tipo: 'texto', obrigatorio: true, max: 20, msg: 'Informe o código de configuração.' },
    nome: { tipo: 'texto', obrigatorio: true, min: 2, max: 120, msg: 'Informe seu nome.' },
    email: { tipo: 'email', obrigatorio: true, msg: 'Informe seu e-mail.' },
    senha: { tipo: 'texto', obrigatorio: true, max: 128, msg: 'Crie uma senha.' }
  });
  const fraca = validarForcaSenha(d.senha);
  if (fraca) throw erro(400, fraca, { senha: fraca });
  const s = await db.one('select valor from configuracoes where chave = $1', [SETUP]);
  if (!s || new Date(s.valor.expira) < new Date() || sha256(d.codigo.trim().toUpperCase()) !== s.valor.hash) {
    throw erro(400, 'Código inválido ou expirado. Confira nos registros (Logs) da hospedagem.', { codigo: 'Código inválido ou expirado.' });
  }
  const u = await db.tx(async q => {
    const { rows: [ex] } = await q.query('select exists(select 1 from usuarios where aprovado) as e');
    if (ex.e) throw erro(403, 'O primeiro administrador já foi criado.');
    const { rows: [novo] } = await q.query(
      `insert into usuarios (nome, email, senha_hash, papel) values ($1, $2, $3, 'admin') returning id, nome, email, papel`,
      [d.nome, d.email, await hashSenha(d.senha)]);
    await q.query('delete from configuracoes where chave = $1', [SETUP]);
    return novo;
  });
  await criarSessao(u.id, req, res);
  await registrarAtividade(u, 'criar', 'usuario', u.id, `${u.nome} criou o primeiro acesso de administrador`);
  res.status(201).json({ usuario: u });
}));

r.post('/login', rota(async (req, res) => {
  const { email, senha } = validar(req.body, {
    email: { tipo: 'email', obrigatorio: true, msg: 'Informe seu e-mail.' },
    senha: { tipo: 'texto', obrigatorio: true, max: 200, msg: 'Informe sua senha.' }
  });
  const porIp = await limitar({ chave: `login-ip:${req.ip}`, max: 30, janelaMs: 15 * 60_000 });
  const chaveConta = `login:${email}:${req.ip}`;
  const porConta = await limitar({ chave: chaveConta, max: 6, janelaMs: 15 * 60_000 });
  if (porIp.bloqueado || porConta.bloqueado) {
    throw erro(429, `Muitas tentativas. Aguarde ${Math.max(porIp.minutos || 0, porConta.minutos || 0)} min e tente de novo.`);
  }
  const u = await db.one('select * from usuarios where lower(email) = $1', [email]);
  const ok = await verificarSenha(senha, u?.senha_hash);
  if (!u || !ok) throw erro(401, 'E-mail ou senha incorretos.');
  if (!u.aprovado) throw erro(403, 'Seu pedido de acesso ainda está aguardando a aprovação de um administrador.');
  if (!u.ativo) throw erro(403, 'Este acesso está desativado. Fale com o administrador.');
  await limparChave(chaveConta);
  await criarSessao(u.id, req, res);
  await registrarAtividade(u, 'login', 'usuario', u.id, `${u.nome} entrou no painel`);
  res.json({ usuario: { id: u.id, nome: u.nome, email: u.email, papel: u.papel } });
}));

/* Pedido de acesso pela tela de login: cria a conta bloqueada até um administrador aprovar.
 * A resposta é sempre a mesma, exista ou não o e-mail, para não revelar quem tem conta. */
r.post('/solicitar', rota(async (req, res) => {
  const lim = await limitar({ chave: `solicitar:${req.ip}`, max: 3, janelaMs: 60 * 60_000 });
  if (lim.bloqueado) throw erro(429, `Muitos pedidos seguidos. Tente de novo em ${lim.minutos} min.`);
  const d = validar(req.body, {
    nome: { tipo: 'texto', obrigatorio: true, min: 3, max: 120, msg: 'Informe seu nome completo.' },
    email: { tipo: 'email', obrigatorio: true, msg: 'Informe seu e-mail.' },
    senha: { tipo: 'texto', obrigatorio: true, max: 128, msg: 'Crie uma senha.' },
    site: { tipo: 'texto', max: 200 }
  });
  const fraca = validarForcaSenha(d.senha);
  if (fraca) throw erro(400, fraca, { senha: fraca });
  const resposta = { ok: true, mensagem: 'Pedido enviado. Você poderá entrar assim que um administrador aprovar o seu acesso.' };
  if (d.site) return res.json(resposta); // campo isca preenchido: robô
  if (await semUsuarios()) throw erro(400, 'O painel ainda não tem administrador. Use o primeiro acesso.');

  const { n } = await db.one('select count(*) as n from usuarios where not aprovado');
  if (n >= 20) throw erro(429, 'Há muitos pedidos de acesso aguardando aprovação. Fale com o administrador.');
  const existe = await db.one('select 1 from usuarios where lower(email) = $1', [d.email]);
  if (existe) return res.json(resposta);

  const u = await db.one(
    `insert into usuarios (nome, email, senha_hash, papel, ativo, aprovado, solicitado_em)
     values ($1, $2, $3, 'atendente', false, false, now()) returning id, nome, email`,
    [d.nome, d.email, await hashSenha(d.senha)]);
  await notificar({ tipo: 'acesso', titulo: `Pedido de acesso: ${u.nome}`, mensagem: `${u.email} quer acessar o painel. Aprove ou recuse em Usuários.`, link: '#/usuarios' });
  await registrarAtividade({ id: null, nome: u.nome }, 'solicitar', 'usuario', u.id, `${u.nome} (${u.email}) pediu acesso ao painel`);
  res.json(resposta);
}));

r.post('/logout', rota(async (req, res) => {
  await encerrarSessao(req, res);
  res.json({ ok: true });
}));

r.get('/me', exigirLogin(), (req, res) => res.json({ usuario: req.usuario, emailConfigurado: emailConfigurado() }));

/* Recuperação de senha: resposta sempre igual, exista ou não a conta */
r.post('/recuperar', rota(async (req, res) => {
  const { email } = validar(req.body, { email: { tipo: 'email', obrigatorio: true, msg: 'Informe seu e-mail.' } });
  const lim = await limitar({ chave: `recuperar:${req.ip}`, max: 5, janelaMs: 30 * 60_000 });
  if (lim.bloqueado) throw erro(429, `Muitas solicitações. Tente de novo em ${lim.minutos} min.`);
  const u = await db.one('select id, nome, email from usuarios where lower(email) = $1 and ativo', [email]);
  if (u) {
    const token = tokenAleatorio();
    await db.query('update tokens_senha set usado_em = now() where usuario_id = $1 and usado_em is null', [u.id]);
    await db.query(`insert into tokens_senha (id, usuario_id, expira_em) values ($1, $2, now() + interval '1 hour')`, [sha256(token), u.id]);
    const link = `${config.publicUrl}/admin/#/redefinir/${token}`;
    await enviarEmail({
      para: u.email,
      assunto: 'Redefinição de senha — Painel Criterium',
      texto: `Olá, ${u.nome}.\n\nRecebemos um pedido para redefinir sua senha do painel da Criterium Imobiliária.\nUse o link abaixo em até 1 hora:\n\n${link}\n\nSe você não pediu, ignore este e-mail. Sua senha continua a mesma.`
    });
  }
  res.json({ ok: true, mensagem: 'Se o e-mail estiver cadastrado, você receberá um link para criar uma nova senha em instantes.' });
}));

r.post('/redefinir', rota(async (req, res) => {
  const { token, senha } = validar(req.body, {
    token: { tipo: 'texto', obrigatorio: true, max: 100 },
    senha: { tipo: 'texto', obrigatorio: true, max: 200 }
  });
  const fraca = validarForcaSenha(senha);
  if (fraca) throw erro(400, fraca, { senha: fraca });
  const t = await db.one(
    `select t.id, t.usuario_id, u.nome from tokens_senha t join usuarios u on u.id = t.usuario_id
      where t.id = $1 and t.usado_em is null and t.expira_em > now() and u.ativo`,
    [sha256(token)]
  );
  if (!t) throw erro(400, 'Este link expirou ou já foi usado. Peça um novo.');
  await db.tx(async q => {
    await q.query('update usuarios set senha_hash = $2, atualizado_em = now() where id = $1', [t.usuario_id, await hashSenha(senha)]);
    await q.query('update tokens_senha set usado_em = now() where id = $1', [t.id]);
    await q.query('delete from sessoes where usuario_id = $1', [t.usuario_id]);
  });
  await registrarAtividade({ id: t.usuario_id, nome: t.nome }, 'senha', 'usuario', t.usuario_id, `${t.nome} redefiniu a senha pelo link de recuperação`);
  res.json({ ok: true });
}));

/* Troca da própria senha (logado) */
r.post('/minha-senha', exigirLogin(), rota(async (req, res) => {
  const { atual, nova } = validar(req.body, {
    atual: { tipo: 'texto', obrigatorio: true, max: 200, msg: 'Informe a senha atual.' },
    nova: { tipo: 'texto', obrigatorio: true, max: 200, msg: 'Informe a nova senha.' }
  });
  const u = await db.one('select senha_hash from usuarios where id = $1', [req.usuario.id]);
  if (!(await verificarSenha(atual, u.senha_hash))) throw erro(400, 'Senha atual incorreta.', { atual: 'Senha atual incorreta.' });
  const fraca = validarForcaSenha(nova);
  if (fraca) throw erro(400, fraca, { nova: fraca });
  await db.query('update usuarios set senha_hash = $2, atualizado_em = now() where id = $1', [req.usuario.id, await hashSenha(nova)]);
  // encerra as outras sessões, mantém a atual
  await db.query(`delete from sessoes where usuario_id = $1 and id <> $2`, [req.usuario.id, sha256((req.headers.cookie || '').match(/crt_sessao=([^;]+)/)?.[1] || '')]);
  await registrarAtividade(req.usuario, 'senha', 'usuario', req.usuario.id, `${req.usuario.nome} alterou a própria senha`);
  res.json({ ok: true });
}));

export default r;
