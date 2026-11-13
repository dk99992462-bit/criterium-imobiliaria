import express from 'express';
import { db } from '../../db.js';
import { rota, erro, validar, idParam, paginacao, Filtro, csvEscape, normalizarTelefone } from '../../lib/http.js';
import { exigirAdmin } from '../../lib/auth.js';
import { registrarAtividade } from '../../lib/registros.js';

const r = express.Router();
export const STATUS_CONSULTA = ['pendente', 'em_atendimento', 'respondido', 'convertido', 'arquivado'];
const ROTULO = { pendente: 'Pendente', em_atendimento: 'Em atendimento', respondido: 'Respondido', convertido: 'Convertido', arquivado: 'Arquivado' };
const TIPO = { interesse: 'Interesse em imóvel', contato: 'Fale conosco', anuncio: 'Anunciar imóvel' };

function filtros(q) {
  const f = new Filtro();
  if (q.busca) {
    const termo = String(q.busca).trim().slice(0, 80);
    const dig = termo.replace(/\D/g, '');
    f.add(p => {
      const t = p(`%${termo}%`);
      const c = [`k.nome ilike ${t}`, `k.email ilike ${t}`, `k.imovel_codigo ilike ${t}`, `k.imovel_titulo ilike ${t}`, `k.mensagem ilike ${t}`];
      if (dig.length >= 4) c.push(`regexp_replace(coalesce(k.telefone, ''), '\\D', '', 'g') like ${p(`%${dig}%`)}`);
      return `(${c.join(' or ')})`;
    });
  }
  if (STATUS_CONSULTA.includes(q.status)) f.add(p => `k.status = ${p(q.status)}`);
  else if (q.status !== 'todas') f.conds.push(`k.status <> 'arquivado'`); // arquivadas só aparecem quando pedidas
  if (['interesse', 'contato', 'anuncio'].includes(q.tipo)) f.add(p => `k.tipo = ${p(q.tipo)}`);
  if (Number(q.imovel) > 0) f.add(p => `k.imovel_id = ${p(Number(q.imovel))}`);
  if (Number(q.cliente) > 0) f.add(p => `k.cliente_id = ${p(Number(q.cliente))}`);
  if (/^\d{4}-\d{2}-\d{2}$/.test(q.de || '')) f.add(p => `k.criado_em >= ${p(q.de)}::date`);
  if (/^\d{4}-\d{2}-\d{2}$/.test(q.ate || '')) f.add(p => `k.criado_em < ${p(q.ate)}::date + 1`);
  return f;
}

const SELECT = `
  select k.*, c.nome as cliente_nome, c.status as cliente_status, u.nome as responsavel_nome
    from consultas k
    left join clientes c on c.id = k.cliente_id
    left join usuarios u on u.id = k.responsavel_id`;

r.get('/', rota(async (req, res) => {
  const f = filtros(req.query);
  const { porPagina, offset, pagina } = paginacao(req.query, 20);
  const { total } = await db.one(`select count(*) as total from consultas k ${f.where}`, f.params);
  const itens = await db.many(`${SELECT} ${f.where} order by k.criado_em desc, k.id desc limit ${porPagina} offset ${offset}`, f.params);
  const contagem = await db.many(`select status, count(*) as n from consultas group by status`);
  res.json({ total, pagina, porPagina, itens, contagem: Object.fromEntries(contagem.map(x => [x.status, x.n])) });
}));

r.get('/exportar.csv', rota(async (req, res) => {
  const f = filtros({ ...req.query, status: req.query.status || 'todas' });
  const itens = await db.many(`${SELECT} ${f.where} order by k.criado_em desc limit 20000`, f.params);
  const cab = ['Nº', 'Data', 'Tipo', 'Nome', 'E-mail', 'Telefone', 'Imóvel', 'Assunto', 'Mensagem', 'Melhor horário', 'Status', 'Responsável', 'Observações'];
  const linhas = itens.map(k => [
    k.id, new Date(k.criado_em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }), TIPO[k.tipo], k.nome, k.email, k.telefone,
    k.imovel_codigo ? `${k.imovel_codigo} — ${k.imovel_titulo}` : '', k.assunto, k.mensagem, k.melhor_horario, ROTULO[k.status], k.responsavel_nome, k.observacoes
  ].map(csvEscape).join(';'));
  await registrarAtividade(req.usuario, 'exportar', 'consulta', null, `Exportou ${itens.length} consulta(s) para planilha`);
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="consultas-criterium-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.set('Cache-Control', 'no-store');
  res.send('﻿' + [cab.join(';'), ...linhas].join('\r\n'));
}));

r.get('/:id', rota(async (req, res) => {
  const id = idParam(req.params.id);
  const k = await db.one(`${SELECT} where k.id = $1`, [id]);
  if (!k) throw erro(404, 'Consulta não encontrada.');
  const outras = k.cliente_id
    ? await db.many(`select id, tipo, imovel_codigo, imovel_titulo, status, criado_em from consultas where cliente_id = $1 and id <> $2 order by criado_em desc limit 20`, [k.cliente_id, id])
    : [];
  // Sugestões de vínculo quando a consulta está sem cliente
  const sugestoes = !k.cliente_id
    ? await db.many(`select id, nome, email, telefone from clientes where lower(email) = lower($1) or telefone_norm = $2 limit 5`, [k.email || '', normalizarTelefone(k.telefone) || ''])
    : [];
  res.json({ ...k, outras, sugestoes });
}));

r.patch('/:id', rota(async (req, res) => {
  const id = idParam(req.params.id);
  const antes = await db.one('select * from consultas where id = $1', [id]);
  if (!antes) throw erro(404, 'Consulta não encontrada.');
  const d = validar(req.body, {
    status: { tipo: 'enum', valores: STATUS_CONSULTA },
    observacoes: { tipo: 'texto', max: 4000 },
    responsavel_id: { tipo: 'inteiro', min: 1 }
  }, { parcial: true });
  const sets = [], vals = [id];
  for (const [k, v] of Object.entries(d)) { vals.push(v); sets.push(`${k} = $${vals.length}`); }
  if (!sets.length) return res.json({ ok: true });
  await db.tx(async q => {
    await q.query(`update consultas set ${sets.join(', ')}, atualizado_em = now() where id = $1`, vals);
    if (antes.cliente_id && d.status && d.status !== antes.status) {
      await q.query(`insert into interacoes (cliente_id, consulta_id, usuario_id, tipo, descricao) values ($1, $2, $3, 'status', $4)`,
        [antes.cliente_id, id, req.usuario.id, `Consulta${antes.imovel_codigo ? ' do imóvel ' + antes.imovel_codigo : ''} marcada como "${ROTULO[d.status]}"`]);
      if (['respondido', 'em_atendimento'].includes(d.status)) await q.query('update clientes set ultimo_contato_em = now() where id = $1', [antes.cliente_id]);
      // Primeiro atendimento: cliente sai de "Novo contato" automaticamente
      if (d.status !== 'arquivado') await q.query(`update clientes set status = 'primeiro_atendimento', atualizado_em = now() where id = $1 and status = 'novo'`, [antes.cliente_id]);
    }
    if (antes.cliente_id && d.observacoes && d.observacoes !== antes.observacoes) {
      await q.query(`insert into interacoes (cliente_id, consulta_id, usuario_id, tipo, descricao) values ($1, $2, $3, 'nota', $4)`,
        [antes.cliente_id, id, req.usuario.id, `Observação na consulta: ${d.observacoes.slice(0, 500)}`]);
    }
  });
  if (d.status && d.status !== antes.status) {
    await registrarAtividade(req.usuario, 'status', 'consulta', id, `Marcou a consulta de ${antes.nome} como "${ROTULO[d.status]}"`);
  }
  res.json({ ok: true });
}));

/* Vincula a consulta a outro cliente (ex.: mesma pessoa com e-mail e telefone diferentes) */
r.patch('/:id/cliente', rota(async (req, res) => {
  const id = idParam(req.params.id);
  const { cliente_id } = validar(req.body, { cliente_id: { tipo: 'inteiro', min: 1, obrigatorio: true } });
  const k = await db.one('select * from consultas where id = $1', [id]);
  if (!k) throw erro(404, 'Consulta não encontrada.');
  const c = await db.one('select id, nome from clientes where id = $1', [cliente_id]);
  if (!c) throw erro(404, 'Cliente não encontrado.');
  await db.tx(async q => {
    await q.query('update consultas set cliente_id = $2, atualizado_em = now() where id = $1', [id, cliente_id]);
    await q.query('update interacoes set cliente_id = $2 where consulta_id = $1', [id, cliente_id]);
    await q.query(`insert into interacoes (cliente_id, consulta_id, usuario_id, tipo, descricao) values ($1, $2, $3, 'sistema', $4)`,
      [cliente_id, id, req.usuario.id, `Consulta${k.imovel_codigo ? ' do imóvel ' + k.imovel_codigo : ''} vinculada a este cadastro`]);
    if (k.imovel_id) await q.query('update clientes set imovel_interesse_id = coalesce(imovel_interesse_id, $2) where id = $1', [cliente_id, k.imovel_id]);
  });
  await registrarAtividade(req.usuario, 'vincular', 'consulta', id, `Vinculou a consulta de ${k.nome} ao cliente ${c.nome}`);
  res.json({ ok: true });
}));

/* Cria um cliente a partir de uma consulta sem vínculo */
r.post('/:id/cliente', rota(async (req, res) => {
  const id = idParam(req.params.id);
  const k = await db.one('select * from consultas where id = $1', [id]);
  if (!k) throw erro(404, 'Consulta não encontrada.');
  if (k.cliente_id) throw erro(400, 'Esta consulta já está vinculada a um cliente.');
  const origem = { interesse: 'site_interesse', contato: 'site_contato', anuncio: 'site_anuncio' }[k.tipo];
  const novo = await db.tx(async q => {
    const { rows: [c] } = await q.query(
      `insert into clientes (nome, email, telefone, telefone_norm, whatsapp, origem, imovel_interesse_id, ultimo_contato_em)
       values ($1, $2, $3, $4, $3, $5, $6, $7) returning id`,
      [k.nome, k.email, k.telefone, normalizarTelefone(k.telefone), origem, k.imovel_id, k.criado_em]);
    await q.query('update consultas set cliente_id = $2 where id = $1', [id, c.id]);
    await q.query(`insert into interacoes (cliente_id, consulta_id, usuario_id, tipo, descricao) values ($1, $2, $3, 'sistema', 'Cadastro criado a partir de uma consulta')`, [c.id, id, req.usuario.id]);
    return c;
  });
  res.status(201).json({ cliente_id: novo.id });
}));

r.delete('/:id', exigirAdmin, rota(async (req, res) => {
  const id = idParam(req.params.id);
  const k = await db.one('delete from consultas where id = $1 returning nome', [id]);
  if (!k) throw erro(404, 'Consulta não encontrada.');
  await registrarAtividade(req.usuario, 'excluir', 'consulta', id, `Excluiu a consulta de ${k.nome}`);
  res.json({ ok: true });
}));

export default r;
