/* API pública consumida pelo site (sem login) */
import express from 'express';
import { db } from '../db.js';
import { rota, erro, validar, Filtro, paginacao } from '../lib/http.js';
import { lerConfiguracoes, configPublica } from '../lib/site.js';
import { SQL_PRECO, sqlVisivel, fotosDe, cardPublico, detalhePublico } from '../lib/imoveis.js';
import { usuarioDaSessao } from '../lib/auth.js';
import { limitar } from '../lib/limites.js';
import { registrarContato } from '../lib/leads.js';

const r = express.Router();

/* Cache na CDN da Vercel: respostas iguais para todos ficam guardadas por alguns segundos
   (s-maxage) e são atualizadas em segundo plano (stale-while-revalidate). O navegador sempre revalida. */
const CDN = s => `public, max-age=0, s-maxage=${s}, stale-while-revalidate=300`;

r.get('/config', rota(async (_req, res) => {
  res.set('Cache-Control', CDN(60));
  res.json(configPublica(await lerConfiguracoes()));
}));

/* Opções dos filtros a partir dos imóveis visíveis */
r.get('/filtros', rota(async (_req, res) => {
  const c = await lerConfiguracoes();
  const vis = sqlVisivel(c.exibir_negociados);
  const col = async campo => (await db.many(
    `select distinct ${campo} as v from imoveis i where ${vis} and coalesce(${campo}, '') <> '' order by 1`
  )).map(x => x.v);
  res.set('Cache-Control', CDN(60));
  res.json({ regioes: await col('i.regiao'), bairros: await col('i.bairro'), tipos: await col('i.tipo') });
}));

/* Listagem com filtros (catálogo, destaques da home, "outras oportunidades") */
r.get('/imoveis', rota(async (req, res) => {
  const q = req.query;
  const c = await lerConfiguracoes();
  const f = new Filtro();
  f.conds.push(sqlVisivel(c.exibir_negociados));
  const int = v => (v !== undefined && v !== '' && Number.isFinite(+v) ? Math.max(0, Math.floor(+v)) : null);

  if (q.codigo) f.add(p => `i.codigo ilike ${p('%' + String(q.codigo).trim().slice(0, 30) + '%')}`);
  if (q.finalidade === 'venda' || q.finalidade === 'locacao') f.add(p => `i.finalidade = ${p(q.finalidade)}`);
  if (q.regiao) f.add(p => `i.regiao = ${p(String(q.regiao))}`);
  if (q.bairro) f.add(p => `i.bairro = ${p(String(q.bairro))}`);
  if (q.tipo) f.add(p => `i.tipo = ${p(String(q.tipo))}`);
  for (const k of ['quartos', 'suites', 'banheiros', 'vagas']) if (int(q[k])) f.add(p => `i.${k} >= ${p(int(q[k]))}`);
  if (int(q.precoMin)) f.add(p => `${SQL_PRECO} >= ${p(int(q.precoMin))}`);
  if (int(q.precoMax)) f.add(p => `${SQL_PRECO} <= ${p(int(q.precoMax))}`);
  if (q.destaque === '1') f.conds.push('i.destaque');
  if (q.excluir) f.add(p => `i.codigo <> ${p(String(q.excluir))}`);

  const ordem = {
    menor: `${SQL_PRECO} asc nulls last, i.id desc`,
    maior: `${SQL_PRECO} desc nulls last, i.id desc`,
    recentes: `i.prioridade desc, i.publicado_em desc nulls last, i.id desc`
  }[q.ordem] || `i.prioridade desc, i.publicado_em desc nulls last, i.id desc`;

  const { porPagina, offset, pagina } = paginacao(q, 12);
  const [{ total }] = await db.many(`select count(*) as total from imoveis i ${f.where}`, f.params);
  const rows = await db.many(
    `select i.*, ${SQL_PRECO} as preco from imoveis i ${f.where} order by ${ordem} limit ${porPagina} offset ${offset}`,
    f.params
  );
  const fotos = await fotosDe(rows.map(x => x.id));
  res.set('Cache-Control', CDN(30));
  res.json({ total, pagina, porPagina, itens: rows.map(i => cardPublico(i, fotos.get(i.id))) });
}));

/* Detalhe. Usuários logados no painel podem pré-visualizar imóveis não publicados. */
r.get('/imoveis/:codigo', rota(async (req, res) => {
  const codigo = String(req.params.codigo).slice(0, 40);
  const c = await lerConfiguracoes();
  const i = await db.one(`select i.*, ${SQL_PRECO} as preco, (${sqlVisivel(c.exibir_negociados)}) as visivel from imoveis i where lower(i.codigo) = lower($1)`, [codigo]);
  if (!i) throw erro(404, 'Imóvel não encontrado.');
  let previa = false;
  if (!i.visivel) {
    const u = await usuarioDaSessao(req);
    if (!u) throw erro(404, 'Este imóvel não está mais disponível.');
    previa = true;
  }
  const fotos = (await fotosDe([i.id])).get(i.id) || [];
  // a pré-visualização do painel nunca pode ficar no cache compartilhado
  res.set('Cache-Control', previa ? 'private, no-store' : CDN(30));
  res.json({ ...detalhePublico(i, fotos), previa });
}));

/* Formulários do site (interesse, contato, anúncio) */
const HORARIOS = ['Manhã (9h às 12h)', 'Tarde (12h às 18h)', 'Qualquer horário'];

r.post('/contato', rota(async (req, res) => {
  const b = req.body || {};

  // Anti-spam: campo isca invisível + tempo mínimo de preenchimento + limite por IP
  const t = Number(b._t);
  const decorrido = Date.now() - t;
  if (b.site || !Number.isFinite(t) || decorrido < 2500 || decorrido > 24 * 3600_000) {
    return res.json({ ok: true }); // resposta neutra: o robô não descobre que foi barrado
  }
  const lim = await limitar({ chave: `form:${req.ip}`, max: 6, janelaMs: 15 * 60_000 });
  if (lim.bloqueado) throw erro(429, `Muitos envios seguidos. Tente de novo em ${lim.minutos} min ou fale pelo WhatsApp.`);

  const d = validar(b, {
    tipo: { tipo: 'enum', valores: ['interesse', 'contato', 'anuncio'], obrigatorio: true },
    nome: { tipo: 'texto', obrigatorio: true, min: 3, max: 120, msg: 'Informe seu nome.' },
    email: { tipo: 'email', obrigatorio: true, msg: 'Informe seu e-mail.' },
    telefone: { tipo: 'telefone', obrigatorio: true, msg: 'Informe seu telefone com DDD.' },
    mensagem: { tipo: 'texto', max: 2000 },
    assunto: { tipo: 'texto', max: 120 },
    melhor_horario: { tipo: 'enum', valores: HORARIOS },
    imovel: { tipo: 'texto', max: 40 },
    finalidade_anuncio: { tipo: 'enum', valores: ['vender', 'alugar'] },
    tipo_imovel: { tipo: 'texto', max: 60 },
    bairro: { tipo: 'texto', max: 80 },
    pagina: { tipo: 'texto', max: 300 }
  });

  let imovel = null;
  if (d.tipo === 'interesse') {
    if (!d.imovel) throw erro(400, 'Imóvel não informado.');
    imovel = await db.one('select id, codigo, titulo, tipo, bairro, finalidade from imoveis where lower(codigo) = lower($1)', [d.imovel]);
    if (!imovel) throw erro(400, 'Imóvel não encontrado.');
  }

  let finalidade = null;
  if (imovel) finalidade = imovel.finalidade === 'venda' ? 'compra' : 'locacao';
  else if (d.tipo === 'anuncio') finalidade = d.finalidade_anuncio === 'alugar' ? 'anunciar_locacao' : 'vender';
  else if (/comprar/i.test(d.assunto || '')) finalidade = 'compra';
  else if (/alugar um/i.test(d.assunto || '')) finalidade = 'locacao';
  else if (/vender|anunciar/i.test(d.assunto || '')) finalidade = 'vender';

  await registrarContato({
    tipo: d.tipo,
    nome: d.nome,
    email: d.email,
    telefone: d.telefone,
    mensagem: d.mensagem,
    assunto: d.tipo === 'anuncio' ? `Anunciar para ${d.finalidade_anuncio === 'alugar' ? 'locação' : 'venda'}` : d.assunto,
    melhor_horario: d.melhor_horario,
    imovel,
    finalidade,
    extras: d.tipo === 'anuncio' ? { finalidade: d.finalidade_anuncio, tipo: d.tipo_imovel, bairro: d.bairro } : {},
    pagina: d.pagina
  });
  res.status(201).json({ ok: true });
}));

export default r;
