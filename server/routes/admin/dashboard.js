import express from 'express';
import { db } from '../../db.js';
import { rota } from '../../lib/http.js';
import { urlFoto } from '../../lib/imagens.js';

const r = express.Router();
const TZ = 'America/Sao_Paulo';

/* Série diária de consultas, preenchendo dias sem registro com zero */
export async function serieDiaria(dias) {
  return db.many(
    `select to_char(d::date, 'YYYY-MM-DD') as dia, coalesce(c.total, 0)::int as total
       from generate_series((now() at time zone '${TZ}')::date - ($1::int - 1), (now() at time zone '${TZ}')::date, interval '1 day') d
       left join (
         select (criado_em at time zone '${TZ}')::date as dia, count(*) as total
           from consultas where criado_em >= now() - ($1::int || ' days')::interval - interval '1 day'
          group by 1
       ) c on c.dia = d::date
      order by d`,
    [dias]
  );
}

export async function serieMensal(meses) {
  return db.many(
    `select to_char(g.m, 'YYYY-MM') as mes, coalesce(c.total, 0)::int as total, coalesce(n.total, 0)::int as clientes
       from generate_series(date_trunc('month', now() at time zone '${TZ}') - (($1::int - 1) || ' months')::interval,
                            date_trunc('month', now() at time zone '${TZ}'), interval '1 month') as g(m)
       left join (select date_trunc('month', criado_em at time zone '${TZ}') as m, count(*) as total from consultas group by 1) c on c.m = g.m
       left join (select date_trunc('month', criado_em at time zone '${TZ}') as m, count(*) as total from clientes group by 1) n on n.m = g.m
      order by g.m`,
    [meses]
  );
}

r.get('/', rota(async (_req, res) => {
  const ind = await db.one(`
    select
      (select count(*) from imoveis) as imoveis_total,
      (select count(*) from imoveis where finalidade = 'venda' and status = 'disponivel') as venda_disponiveis,
      (select count(*) from imoveis where finalidade = 'locacao' and status = 'disponivel') as locacao_disponiveis,
      (select count(*) from imoveis where status = 'vendido') as vendidos,
      (select count(*) from imoveis where status = 'alugado') as alugados,
      (select count(*) from imoveis where publicado) as publicados,
      (select count(*) from clientes) as clientes_total,
      (select count(*) from clientes where status = 'novo') as clientes_novos,
      (select count(*) from consultas where tipo in ('contato', 'anuncio') and criado_em >= now() - interval '7 days') as contatos_7d,
      (select count(*) from consultas where status = 'pendente') as consultas_pendentes,
      (select count(*) from consultas where criado_em >= now() - interval '7 days') as consultas_7d,
      (select count(*) from consultas where criado_em >= now() - interval '30 days') as consultas_30d`);

  const ultimosClientes = await db.many(
    `select id, nome, origem, status, criado_em from clientes order by criado_em desc limit 5`);
  const ultimasConsultas = await db.many(
    `select id, nome, tipo, imovel_codigo, imovel_titulo, status, criado_em from consultas order by criado_em desc limit 5`);
  const ultimosImoveis = await db.many(
    `select i.id, i.codigo, i.titulo, i.status, i.publicado, i.criado_em,
            (select arquivo from imovel_fotos f where f.imovel_id = i.id order by ordem, id limit 1) as capa
       from imoveis i order by i.criado_em desc limit 5`);
  const atividades = await db.many(
    `select id, usuario_nome, acao, entidade, entidade_id, descricao, criado_em from atividades
      where acao <> 'login' order by criado_em desc limit 8`);

  res.json({
    indicadores: ind,
    serie7: await serieDiaria(7),
    serie30: await serieDiaria(30),
    mensal: await serieMensal(12),
    ultimosClientes,
    ultimasConsultas,
    ultimosImoveis: ultimosImoveis.map(i => ({ ...i, capa: i.capa ? urlFoto(i.id, i.capa, '720') : null })),
    atividades
  });
}));

export default r;
