/* Relatórios, notificações, atividades, equipe, configurações e usuários */
import express from 'express';
import multer from 'multer';
import { db } from '../../db.js';
import { rota, erro, validar, idParam, paginacao } from '../../lib/http.js';
import { exigirAdmin, hashSenha, validarForcaSenha, senhaTemporaria, sha256, tokenAleatorio } from '../../lib/auth.js';
import { registrarAtividade } from '../../lib/registros.js';
import { lerConfiguracoes, invalidarConfiguracoes } from '../../lib/site.js';
import { salvarLogo } from '../../lib/imagens.js';
import { enviarEmail, emailConfigurado } from '../../lib/email.js';
import { config } from '../../config.js';
import { serieMensal } from './dashboard.js';
import { situacaoOriginais, importarOriginal } from '../../lib/importacao.js';
import { regravarComCache } from '../../lib/armazenamento.js';

const r = express.Router();
const TZ = 'America/Sao_Paulo';

/* ---------- Relatórios ---------- */
r.get('/relatorios', rota(async (req, res) => {
  const hoje = new Date().toISOString().slice(0, 10);
  const de = /^\d{4}-\d{2}-\d{2}$/.test(req.query.de || '') ? req.query.de : new Date(Date.now() - 29 * 864e5).toISOString().slice(0, 10);
  const ate = /^\d{4}-\d{2}-\d{2}$/.test(req.query.ate || '') ? req.query.ate : hoje;
  const P = [de, ate];
  const periodo = `criado_em >= $1::date and criado_em < $2::date + 1`;

  const resumo = await db.one(`
    select
      (select count(*) from consultas where ${periodo}) as consultas,
      (select count(*) from consultas where ${periodo} and tipo = 'interesse') as interesse,
      (select count(*) from consultas where ${periodo} and tipo = 'contato') as contato,
      (select count(*) from consultas where ${periodo} and tipo = 'anuncio') as anuncio,
      (select count(*) from consultas where ${periodo} and status = 'convertido') as convertidas,
      (select count(*) from clientes where ${periodo}) as clientes_novos,
      (select count(*) from clientes where status = 'fechado' and atualizado_em >= $1::date and atualizado_em < $2::date + 1) as negocios_fechados,
      (select count(*) from imoveis where ${periodo}) as imoveis_novos`, P);

  const porDia = await db.many(
    `select to_char(d::date, 'YYYY-MM-DD') as dia, coalesce(c.total, 0)::int as total
       from generate_series($1::date, $2::date, interval '1 day') d
       left join (select (criado_em at time zone '${TZ}')::date as dia, count(*) as total from consultas where ${periodo} group by 1) c on c.dia = d::date
      order by d`, P);
  const topImoveis = await db.many(
    `select imovel_id, imovel_codigo as codigo, max(imovel_titulo) as titulo, count(*) as total
       from consultas where ${periodo} and imovel_codigo is not null group by imovel_id, imovel_codigo order by total desc limit 10`, P);
  const porOrigem = await db.many(`select origem as chave, count(*) as total from clientes where ${periodo} group by origem order by total desc`, P);
  const funil = await db.many(`select status as chave, count(*) as total from clientes group by status`);
  const consultasStatus = await db.many(`select status as chave, count(*) as total from consultas where ${periodo} group by status`, P);
  const imoveisStatus = await db.many(`select status as chave, count(*) as total from imoveis group by status`);
  const imoveisTipo = await db.many(`select tipo as chave, count(*) as total from imoveis group by tipo order by total desc`);
  const porResponsavel = await db.many(
    `select coalesce(u.nome, 'Sem responsável') as chave, count(*) as total,
            count(*) filter (where c.status = 'fechado') as fechados
       from clientes c left join usuarios u on u.id = c.responsavel_id group by 1 order by total desc`);

  res.json({ de, ate, resumo, porDia, topImoveis, porOrigem, funil, consultasStatus, imoveisStatus, imoveisTipo, porResponsavel, mensal: await serieMensal(12) });
}));

/* ---------- Atividades (auditoria) ---------- */
r.get('/atividades', rota(async (req, res) => {
  const { porPagina, offset, pagina } = paginacao(req.query, 30);
  const { total } = await db.one('select count(*) as total from atividades');
  const itens = await db.many('select * from atividades order by criado_em desc, id desc limit $1 offset $2', [porPagina, offset]);
  res.json({ total, pagina, porPagina, itens });
}));

/* ---------- Notificações ---------- */
r.get('/notificacoes/contador', rota(async (req, res) => {
  const { n } = await db.one(
    `select count(*) as n from notificacoes n
      where n.criado_em >= (select criado_em from usuarios where id = $1) - interval '30 days'
        and not exists (select 1 from notificacoes_lidas l where l.notificacao_id = n.id and l.usuario_id = $1)`, [req.usuario.id]);
  res.set('Cache-Control', 'no-store');
  res.json({ naoLidas: n });
}));

r.get('/notificacoes', rota(async (req, res) => {
  const { porPagina, offset, pagina } = paginacao(req.query, 20);
  const soNaoLidas = req.query.filtro === 'nao_lidas';
  const cond = `n.criado_em >= (select criado_em from usuarios where id = $1) - interval '30 days'
    ${soNaoLidas ? 'and l.notificacao_id is null' : ''}`;
  const { total } = await db.one(
    `select count(*) as total from notificacoes n left join notificacoes_lidas l on l.notificacao_id = n.id and l.usuario_id = $1 where ${cond}`, [req.usuario.id]);
  const itens = await db.many(
    `select n.*, (l.notificacao_id is not null) as lida
       from notificacoes n left join notificacoes_lidas l on l.notificacao_id = n.id and l.usuario_id = $1
      where ${cond} order by n.criado_em desc, n.id desc limit ${porPagina} offset ${offset}`, [req.usuario.id]);
  res.json({ total, pagina, porPagina, itens });
}));

r.post('/notificacoes/:id/lida', rota(async (req, res) => {
  await db.query('insert into notificacoes_lidas (notificacao_id, usuario_id) values ($1, $2) on conflict do nothing', [idParam(req.params.id), req.usuario.id]);
  res.json({ ok: true });
}));

r.post('/notificacoes/lidas', rota(async (req, res) => {
  await db.query(
    `insert into notificacoes_lidas (notificacao_id, usuario_id)
     select id, $1 from notificacoes on conflict do nothing`, [req.usuario.id]);
  res.json({ ok: true });
}));

/* ---------- CEP → endereço (ViaCEP), consultado pelo servidor ---------- */
r.get('/cep/:cep', rota(async (req, res) => {
  const cep = String(req.params.cep).replace(/\D/g, '');
  if (cep.length !== 8) throw erro(400, 'CEP inválido.');
  let j;
  try {
    const resp = await fetch(`https://viacep.com.br/ws/${cep}/json/`, { signal: AbortSignal.timeout(5000) });
    j = await resp.json();
  } catch {
    throw erro(502, 'Não foi possível consultar o CEP agora.');
  }
  if (!j || j.erro) throw erro(404, 'CEP não encontrado.');
  res.set('Cache-Control', 'private, max-age=86400');
  res.json({ rua: j.logradouro || '', bairro: j.bairro || '', cidade: j.localidade || '', uf: j.uf || '' });
}));

/* ---------- Importar imóveis do site antigo (um por vez, por causa do tempo de execução) ---------- */
r.get('/importacao', exigirAdmin, rota(async (_req, res) => {
  res.json(await situacaoOriginais());
}));

r.post('/importacao/:codigo', exigirAdmin, rota(async (req, res) => {
  let feito;
  try {
    feito = await importarOriginal(req.params.codigo);
  } catch (e) {
    throw erro(400, `Não foi possível importar ${req.params.codigo}: ${e.message}`);
  }
  if (feito) await registrarAtividade(req.usuario, 'criar', 'imovel', feito.id, `Importou do site antigo o imóvel ${feito.codigo} — ${feito.titulo} (${feito.fotos} fotos)`);
  res.json({ ok: true, importado: feito });
}));

/* ---------- Manutenção: corrige o cabeçalho de cache das fotos já enviadas (em lotes) ---------- */
r.post('/manutencao/cache-fotos', exigirAdmin, rota(async (req, res) => {
  const desde = Math.max(0, Number(req.query.desde) || 0);
  const fotos = await db.many('select id, imovel_id, arquivo from imovel_fotos where id > $1 order by id limit 15', [desde]);
  let regravadas = 0;
  for (const f of fotos) {
    for (const t of ['720', '1600']) {
      if (await regravarComCache(`imoveis/${f.imovel_id}/${f.arquivo}-${t}.webp`)) regravadas++;
    }
  }
  res.json({ processadas: fotos.length, regravadas, proximo: fotos.length ? fotos.at(-1).id : null });
}));

/* ---------- Equipe (para escolher responsável) ---------- */
r.get('/equipe', rota(async (_req, res) => {
  res.json(await db.many('select id, nome, papel from usuarios where ativo order by nome'));
}));

/* ---------- Configurações do site (somente administrador) ---------- */
const ESQ_CONFIG = {
  nome: { tipo: 'texto', obrigatorio: true, max: 120 },
  slogan: { tipo: 'texto', max: 200 },
  telefone: { tipo: 'texto', obrigatorio: true, max: 30 },
  whatsapp: { tipo: 'telefone', obrigatorio: true },
  email_vendas: { tipo: 'email', obrigatorio: true },
  email_locacao: { tipo: 'email' },
  endereco_rua: { tipo: 'texto', max: 160 },
  endereco_bairro: { tipo: 'texto', max: 80 },
  endereco_cidade: { tipo: 'texto', max: 80 },
  endereco_uf: { tipo: 'texto', max: 2 },
  cep: { tipo: 'texto', max: 9 },
  creci: { tipo: 'texto', max: 30 },
  horario: { tipo: 'texto', max: 120 },
  instagram: { tipo: 'url', max: 300 },
  facebook: { tipo: 'url', max: 300 },
  linkedin: { tipo: 'url', max: 300 },
  youtube: { tipo: 'url', max: 300 },
  area_cliente_url: { tipo: 'url', max: 500 },
  exibir_negociados: { tipo: 'booleano' }
};

r.get('/configuracoes', exigirAdmin, rota(async (_req, res) => {
  invalidarConfiguracoes();
  res.json({ ...(await lerConfiguracoes()), _emailConfigurado: emailConfigurado() });
}));

r.put('/configuracoes', exigirAdmin, rota(async (req, res) => {
  const d = validar(req.body, ESQ_CONFIG);
  d.whatsapp = d.whatsapp.replace(/\D/g, '');
  if (d.whatsapp.length <= 11) d.whatsapp = '55' + d.whatsapp;
  d.endereco_uf = (d.endereco_uf || 'SP').toUpperCase();
  await db.tx(async q => {
    for (const [k, v] of Object.entries(d)) {
      await q.query(
        `insert into configuracoes (chave, valor, atualizado_em, atualizado_por) values ($1, $2::jsonb, now(), $3)
         on conflict (chave) do update set valor = excluded.valor, atualizado_em = now(), atualizado_por = excluded.atualizado_por`,
        [k, JSON.stringify(v ?? ''), req.usuario.id]);
    }
  });
  invalidarConfiguracoes();
  await registrarAtividade(req.usuario, 'configuracoes', 'configuracao', null, 'Atualizou os dados de contato e as configurações do site');
  res.json({ ok: true });
}));

const uploadLogo = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });
r.post('/configuracoes/logo', exigirAdmin, uploadLogo.single('logo'), rota(async (req, res) => {
  if (!req.file) throw erro(400, 'Selecione o arquivo do logotipo.');
  const url = await salvarLogo(req.file.buffer);
  await db.query(
    `insert into configuracoes (chave, valor, atualizado_em, atualizado_por) values ('logo_url', $1::jsonb, now(), $2)
     on conflict (chave) do update set valor = excluded.valor, atualizado_em = now(), atualizado_por = excluded.atualizado_por`,
    [JSON.stringify(url), req.usuario.id]);
  invalidarConfiguracoes();
  await registrarAtividade(req.usuario, 'configuracoes', 'configuracao', null, 'Trocou o logotipo do site');
  res.json({ logo_url: url });
}));

/* ---------- Usuários do painel (somente administrador) ---------- */
r.get('/usuarios', exigirAdmin, rota(async (_req, res) => {
  res.json(await db.many(
    `select u.id, u.nome, u.email, u.papel, u.ativo, u.aprovado, u.solicitado_em, u.ultimo_acesso, u.criado_em,
            (select count(*) from clientes c where c.responsavel_id = u.id) as clientes
       from usuarios u order by u.aprovado, u.ativo desc, u.nome`));
}));

/* Pedidos de acesso feitos pela tela de login */
r.post('/usuarios/:id/aprovar', exigirAdmin, rota(async (req, res) => {
  const id = idParam(req.params.id);
  const { papel } = validar(req.body, { papel: { tipo: 'enum', valores: ['admin', 'atendente'], obrigatorio: true } });
  const u = await db.one(`update usuarios set aprovado = true, ativo = true, papel = $2, atualizado_em = now()
                           where id = $1 and not aprovado returning nome`, [id, papel]);
  if (!u) throw erro(404, 'Pedido não encontrado ou já aprovado.');
  await registrarAtividade(req.usuario, 'aprovar', 'usuario', id, `Aprovou o acesso de ${u.nome} como ${papel === 'admin' ? 'Administrador' : 'Atendente'}`);
  res.json({ ok: true });
}));

r.post('/usuarios/:id/recusar', exigirAdmin, rota(async (req, res) => {
  const id = idParam(req.params.id);
  const u = await db.one('delete from usuarios where id = $1 and not aprovado returning nome, email', [id]);
  if (!u) throw erro(404, 'Pedido não encontrado.');
  await registrarAtividade(req.usuario, 'recusar', 'usuario', null, `Recusou o pedido de acesso de ${u.nome} (${u.email})`);
  res.json({ ok: true });
}));

async function adminsAtivos(excetoId) {
  const { n } = await db.one(`select count(*) as n from usuarios where papel = 'admin' and ativo and id <> $1`, [excetoId]);
  return n;
}

r.post('/usuarios', exigirAdmin, rota(async (req, res) => {
  const d = validar(req.body, {
    nome: { tipo: 'texto', obrigatorio: true, min: 2, max: 120 },
    email: { tipo: 'email', obrigatorio: true },
    papel: { tipo: 'enum', valores: ['admin', 'atendente'], obrigatorio: true },
    senha: { tipo: 'texto', max: 128 }
  });
  const senha = d.senha || senhaTemporaria();
  const fraca = validarForcaSenha(senha);
  if (fraca) throw erro(400, fraca, { senha: fraca });
  const existe = await db.one('select 1 from usuarios where lower(email) = $1', [d.email]);
  if (existe) throw erro(409, 'Já existe um usuário com este e-mail.', { email: 'E-mail já cadastrado.' });
  const u = await db.one(`insert into usuarios (nome, email, senha_hash, papel) values ($1, $2, $3, $4) returning id, nome`,
    [d.nome, d.email, await hashSenha(senha), d.papel]);
  await registrarAtividade(req.usuario, 'criar', 'usuario', u.id, `Criou o acesso de ${u.nome} (${d.papel === 'admin' ? 'Administrador' : 'Atendente'})`);
  res.status(201).json({ id: u.id, senhaTemporaria: d.senha ? null : senha });
}));

r.put('/usuarios/:id', exigirAdmin, rota(async (req, res) => {
  const id = idParam(req.params.id);
  const d = validar(req.body, {
    nome: { tipo: 'texto', obrigatorio: true, min: 2, max: 120 },
    email: { tipo: 'email', obrigatorio: true },
    papel: { tipo: 'enum', valores: ['admin', 'atendente'], obrigatorio: true },
    ativo: { tipo: 'booleano' }
  });
  const antes = await db.one('select * from usuarios where id = $1', [id]);
  if (!antes) throw erro(404, 'Usuário não encontrado.');
  const perdeAdmin = antes.papel === 'admin' && antes.ativo && (d.papel !== 'admin' || !d.ativo);
  if (perdeAdmin && !(await adminsAtivos(id))) throw erro(400, 'É preciso manter pelo menos um administrador ativo.');
  if (id === req.usuario.id && !d.ativo) throw erro(400, 'Você não pode desativar o próprio acesso.');
  const dup = await db.one('select 1 from usuarios where lower(email) = $1 and id <> $2', [d.email, id]);
  if (dup) throw erro(409, 'Já existe um usuário com este e-mail.', { email: 'E-mail já cadastrado.' });
  await db.query('update usuarios set nome = $2, email = $3, papel = $4, ativo = $5, atualizado_em = now() where id = $1',
    [id, d.nome, d.email, d.papel, d.ativo]);
  if (!d.ativo || d.papel !== antes.papel) await db.query('delete from sessoes where usuario_id = $1', [id]);
  const mud = [];
  if (antes.papel !== d.papel) mud.push(`permissão: ${d.papel === 'admin' ? 'Administrador' : 'Atendente'}`);
  if (antes.ativo !== d.ativo) mud.push(d.ativo ? 'reativado' : 'desativado');
  await registrarAtividade(req.usuario, 'editar', 'usuario', id, `Atualizou o acesso de ${d.nome}${mud.length ? ' (' + mud.join(', ') + ')' : ''}`);
  res.json({ ok: true });
}));

/* Redefinir senha de outro usuário: gera senha temporária ou envia link por e-mail */
r.post('/usuarios/:id/senha', exigirAdmin, rota(async (req, res) => {
  const id = idParam(req.params.id);
  const { modo } = validar(req.body, { modo: { tipo: 'enum', valores: ['temporaria', 'email'], obrigatorio: true } });
  const u = await db.one('select id, nome, email from usuarios where id = $1', [id]);
  if (!u) throw erro(404, 'Usuário não encontrado.');
  if (modo === 'email') {
    if (!emailConfigurado()) throw erro(400, 'O envio de e-mails não está configurado no servidor. Use a senha temporária.');
    const token = tokenAleatorio();
    await db.query(`insert into tokens_senha (id, usuario_id, expira_em) values ($1, $2, now() + interval '24 hours')`, [sha256(token), id]);
    await enviarEmail({
      para: u.email,
      assunto: 'Crie sua nova senha — Painel Criterium',
      texto: `Olá, ${u.nome}.\n\nO administrador pediu a redefinição da sua senha do painel da Criterium Imobiliária.\nCrie a nova senha neste link (válido por 24 horas):\n\n${config.publicUrl}/admin/#/redefinir/${token}`
    });
    await registrarAtividade(req.usuario, 'senha', 'usuario', id, `Enviou link de redefinição de senha para ${u.nome}`);
    return res.json({ ok: true });
  }
  const senha = senhaTemporaria();
  await db.query('update usuarios set senha_hash = $2, atualizado_em = now() where id = $1', [id, await hashSenha(senha)]);
  await db.query('delete from sessoes where usuario_id = $1', [id]);
  await registrarAtividade(req.usuario, 'senha', 'usuario', id, `Gerou uma senha temporária para ${u.nome}`);
  res.json({ senhaTemporaria: senha });
}));

export default r;
