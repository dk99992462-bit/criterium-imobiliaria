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
import { registrarAtividade } from '../../lib/registros.js';

const r = express.Router();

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
  if (!u.ativo) throw erro(403, 'Este acesso está desativado. Fale com o administrador.');
  await limparChave(chaveConta);
  await criarSessao(u.id, req, res);
  await registrarAtividade(u, 'login', 'usuario', u.id, `${u.nome} entrou no painel`);
  res.json({ usuario: { id: u.id, nome: u.nome, email: u.email, papel: u.papel } });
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
