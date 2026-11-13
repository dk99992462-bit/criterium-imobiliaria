import express from 'express';
import { db } from '../../db.js';
import { rota, erro, validar, idParam, paginacao, Filtro, normalizarTelefone, csvEscape } from '../../lib/http.js';
import { exigirAdmin } from '../../lib/auth.js';
import { acharClientePorContato } from '../../lib/leads.js';
import { registrarAtividade } from '../../lib/registros.js';

const r = express.Router();

export const STATUS_CLIENTE = ['novo', 'primeiro_atendimento', 'em_negociacao', 'visita_agendada', 'proposta_enviada', 'fechado', 'nao_interessado'];
export const ROTULO_CLIENTE = {
  novo: 'Novo contato', primeiro_atendimento: 'Primeiro atendimento', em_negociacao: 'Em negociação',
  visita_agendada: 'Visita agendada', proposta_enviada: 'Proposta enviada', fechado: 'Negócio fechado', nao_interessado: 'Não interessado'
};
const ORIGENS = ['site_interesse', 'site_contato', 'site_anuncio', 'manual', 'whatsapp', 'telefone', 'indicacao', 'portal', 'outro'];
const ROTULO_ORIGEM = {
  site_interesse: 'Site — interesse em imóvel', site_contato: 'Site — fale conosco', site_anuncio: 'Site — anunciar imóvel',
  manual: 'Cadastro manual', whatsapp: 'WhatsApp', telefone: 'Telefone', indicacao: 'Indicação', portal: 'Portal imobiliário', outro: 'Outro'
};
const FINALIDADES = ['compra', 'locacao', 'vender', 'anunciar_locacao'];
const ROTULO_FIN = { compra: 'Compra', locacao: 'Locação', vender: 'Quer vender', anunciar_locacao: 'Quer alugar seu imóvel' };

const ESQUEMA = {
  nome: { tipo: 'texto', obrigatorio: true, min: 2, max: 160, msg: 'Informe o nome.' },
  email: { tipo: 'email' },
  telefone: { tipo: 'telefone' },
  whatsapp: { tipo: 'telefone' },
  origem: { tipo: 'enum', valores: ORIGENS, padrao: 'manual' },
  finalidade: { tipo: 'enum', valores: FINALIDADES },
  tipo_desejado: { tipo: 'texto', max: 60 },
  regiao_desejada: { tipo: 'texto', max: 120 },
  preco_min: { tipo: 'numero', min: 0, max: 1e12 },
  preco_max: { tipo: 'numero', min: 0, max: 1e12 },
  quartos_desejados: { tipo: 'inteiro', min: 0, max: 20 },
  imovel_interesse_id: { tipo: 'inteiro', min: 1 },
  observacoes: { tipo: 'texto', max: 4000 },
  status: { tipo: 'enum', valores: STATUS_CLIENTE, padrao: 'novo' },
  responsavel_id: { tipo: 'inteiro', min: 1 }
};
const COLS = Object.keys(ESQUEMA);

function filtros(q) {
  const f = new Filtro();
  if (q.busca) {
    const termo = String(q.busca).trim().slice(0, 80);
    const dig = termo.replace(/\D/g, '');
    f.add(p => {
      const t = p(`%${termo}%`);
      const conds = [`c.nome ilike ${t}`, `c.email ilike ${t}`];
      if (dig.length >= 4) conds.push(`c.telefone_norm like ${p(`%${dig}%`)}`);
      return `(${conds.join(' or ')})`;
    });
  }
  if (STATUS_CLIENTE.includes(q.status)) f.add(p => `c.status = ${p(q.status)}`);
  if (FINALIDADES.includes(q.finalidade)) f.add(p => `c.finalidade = ${p(q.finalidade)}`);
  if (ORIGENS.includes(q.origem)) f.add(p => `c.origem = ${p(q.origem)}`);
  if (/^\d{4}-\d{2}-\d{2}$/.test(q.de || '')) f.add(p => `c.criado_em >= ${p(q.de)}::date`);
  if (/^\d{4}-\d{2}-\d{2}$/.test(q.ate || '')) f.add(p => `c.criado_em < ${p(q.ate)}::date + 1`);
  if (Number(q.imovel) > 0) f.add(p => { const v = p(Number(q.imovel)); return `(c.imovel_interesse_id = ${v} or exists (select 1 from consultas k where k.cliente_id = c.id and k.imovel_id = ${v}))`; });
  if (q.responsavel === 'nenhum') f.conds.push('c.responsavel_id is null');
  else if (Number(q.responsavel) > 0) f.add(p => `c.responsavel_id = ${p(Number(q.responsavel))}`);
  return f;
}

const SELECT_LISTA = `
  select c.id, c.nome, c.email, c.telefone, c.whatsapp, c.origem, c.finalidade, c.status, c.criado_em, c.ultimo_contato_em,
         c.responsavel_id, u.nome as responsavel_nome, c.tipo_desejado, c.regiao_desejada, c.preco_min, c.preco_max, c.quartos_desejados,
         c.observacoes, i.codigo as imovel_codigo, i.titulo as imovel_titulo, c.imovel_interesse_id,
         (select count(*) from consultas k where k.cliente_id = c.id) as total_consultas
    from clientes c
    left join usuarios u on u.id = c.responsavel_id
    left join imoveis i on i.id = c.imovel_interesse_id`;

r.get('/', rota(async (req, res) => {
  const f = filtros(req.query);
  const { porPagina, offset, pagina } = paginacao(req.query, 20);
  const ordem = req.query.ordem === 'antigos' ? 'c.criado_em asc' : req.query.ordem === 'nome' ? 'c.nome asc' : req.query.ordem === 'contato' ? 'c.ultimo_contato_em desc nulls last' : 'c.criado_em desc';
  const { total } = await db.one(`select count(*) as total from clientes c ${f.where}`, f.params);
  const itens = await db.many(`${SELECT_LISTA} ${f.where} order by ${ordem}, c.id desc limit ${porPagina} offset ${offset}`, f.params);
  res.json({ total, pagina, porPagina, itens });
}));

r.get('/exportar.csv', rota(async (req, res) => {
  const f = filtros(req.query);
  const itens = await db.many(`${SELECT_LISTA} ${f.where} order by c.criado_em desc limit 20000`, f.params);
  const cab = ['Código', 'Nome', 'E-mail', 'Telefone', 'WhatsApp', 'Status', 'Origem', 'Finalidade', 'Tipo desejado', 'Região desejada',
    'Preço mínimo', 'Preço máximo', 'Quartos', 'Imóvel de interesse', 'Responsável', 'Consultas', 'Cadastrado em', 'Último contato', 'Observações'];
  const data = d => (d ? new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '');
  const linhas = itens.map(c => [
    c.id, c.nome, c.email, c.telefone, c.whatsapp, ROTULO_CLIENTE[c.status], ROTULO_ORIGEM[c.origem], ROTULO_FIN[c.finalidade] || '',
    c.tipo_desejado, c.regiao_desejada, c.preco_min, c.preco_max, c.quartos_desejados,
    c.imovel_codigo ? `${c.imovel_codigo} — ${c.imovel_titulo}` : '', c.responsavel_nome, c.total_consultas,
    data(c.criado_em), data(c.ultimo_contato_em), c.observacoes
  ].map(csvEscape).join(';'));
  await registrarAtividade(req.usuario, 'exportar', 'cliente', null, `Exportou ${itens.length} cliente(s) para planilha`);
  const nome = `clientes-criterium-${new Date().toISOString().slice(0, 10)}.csv`;
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="${nome}"`);
  res.set('Cache-Control', 'no-store');
  // BOM + ";" para o Excel em português abrir com acentos e colunas corretas
  res.send('﻿' + [cab.join(';'), ...linhas].join('\r\n'));
}));

r.get('/:id', rota(async (req, res) => {
  const id = idParam(req.params.id);
  const c = await db.one(`${SELECT_LISTA} where c.id = $1`, [id]);
  if (!c) throw erro(404, 'Cliente não encontrado.');
  const consultas = await db.many(
    `select k.id, k.tipo, k.imovel_id, k.imovel_codigo, k.imovel_titulo, k.mensagem, k.assunto, k.melhor_horario, k.status, k.criado_em
       from consultas k where k.cliente_id = $1 order by k.criado_em desc`, [id]);
  const historico = await db.many(
    `select h.id, h.tipo, h.canal, h.descricao, h.criado_em, h.consulta_id, u.nome as usuario_nome
       from interacoes h left join usuarios u on u.id = h.usuario_id
      where h.cliente_id = $1 order by h.criado_em desc, h.id desc limit 300`, [id]);
  res.json({ ...c, consultas, historico });
}));

async function checarDuplicado(d, ignorarId = null) {
  const tel = normalizarTelefone(d.telefone || d.whatsapp);
  if (!d.email && !tel) return;
  const existe = await acharClientePorContato(db, d.email, tel, ignorarId);
  if (existe) throw Object.assign(erro(409, `Já existe um cliente com este e-mail ou telefone: ${existe.nome}.`), { campos: { _duplicado: existe.id } });
}

r.post('/', rota(async (req, res) => {
  const d = validar(req.body, ESQUEMA);
  if (!d.email && !d.telefone && !d.whatsapp) throw erro(400, 'Informe ao menos um e-mail ou telefone.', { telefone: 'Informe telefone ou e-mail.' });
  await checarDuplicado(d);
  const c = await db.tx(async q => {
    const cols = [...COLS, 'telefone_norm'];
    const vals = [...COLS.map(k => d[k]), normalizarTelefone(d.telefone || d.whatsapp)];
    const { rows: [novo] } = await q.query(
      `insert into clientes (${cols.join(', ')}) values (${cols.map((_, i) => `$${i + 1}`).join(', ')}) returning id, nome`, vals);
    await q.query(`insert into interacoes (cliente_id, usuario_id, tipo, descricao) values ($1, $2, 'sistema', $3)`,
      [novo.id, req.usuario.id, `Cliente cadastrado manualmente por ${req.usuario.nome}`]);
    return novo;
  });
  await registrarAtividade(req.usuario, 'criar', 'cliente', c.id, `Cadastrou o cliente ${c.nome}`);
  res.status(201).json({ id: c.id });
}));

r.put('/:id', rota(async (req, res) => {
  const id = idParam(req.params.id);
  const antes = await db.one('select * from clientes where id = $1', [id]);
  if (!antes) throw erro(404, 'Cliente não encontrado.');
  const d = validar(req.body, ESQUEMA);
  if (!d.email && !d.telefone && !d.whatsapp) throw erro(400, 'Informe ao menos um e-mail ou telefone.', { telefone: 'Informe telefone ou e-mail.' });
  await checarDuplicado(d, id);
  await db.tx(async q => {
    const sets = COLS.map((k, i) => `${k} = $${i + 2}`);
    await q.query(`update clientes set ${sets.join(', ')}, telefone_norm = $${COLS.length + 2}, atualizado_em = now() where id = $1`,
      [id, ...COLS.map(k => d[k]), normalizarTelefone(d.telefone || d.whatsapp)]);
    if (antes.status !== d.status) {
      await q.query(`insert into interacoes (cliente_id, usuario_id, tipo, descricao) values ($1, $2, 'status', $3)`,
        [id, req.usuario.id, `Etapa alterada de "${ROTULO_CLIENTE[antes.status]}" para "${ROTULO_CLIENTE[d.status]}"`]);
    }
    if ((antes.responsavel_id || null) !== (d.responsavel_id || null)) {
      const u = d.responsavel_id ? (await q.query('select nome from usuarios where id = $1', [d.responsavel_id])).rows[0] : null;
      await q.query(`insert into interacoes (cliente_id, usuario_id, tipo, descricao) values ($1, $2, 'atribuicao', $3)`,
        [id, req.usuario.id, u ? `Atendimento atribuído a ${u.nome}` : 'Responsável removido']);
    }
  });
  await registrarAtividade(req.usuario, 'editar', 'cliente', id, `Atualizou o cadastro de ${d.nome}`);
  res.json({ ok: true });
}));

r.patch('/:id/status', rota(async (req, res) => {
  const id = idParam(req.params.id);
  const { status } = validar(req.body, { status: { tipo: 'enum', valores: STATUS_CLIENTE, obrigatorio: true } });
  const antes = await db.one('select nome, status from clientes where id = $1', [id]);
  if (!antes) throw erro(404, 'Cliente não encontrado.');
  if (antes.status === status) return res.json({ ok: true });
  await db.tx(async q => {
    await q.query('update clientes set status = $2, atualizado_em = now() where id = $1', [id, status]);
    await q.query(`insert into interacoes (cliente_id, usuario_id, tipo, descricao) values ($1, $2, 'status', $3)`,
      [id, req.usuario.id, `Etapa alterada de "${ROTULO_CLIENTE[antes.status]}" para "${ROTULO_CLIENTE[status]}"`]);
  });
  await registrarAtividade(req.usuario, 'status', 'cliente', id, `Moveu ${antes.nome} para "${ROTULO_CLIENTE[status]}"`);
  res.json({ ok: true });
}));

r.patch('/:id/responsavel', rota(async (req, res) => {
  const id = idParam(req.params.id);
  const { responsavel_id } = validar(req.body, { responsavel_id: { tipo: 'inteiro', min: 1 } });
  const c = await db.one('select nome from clientes where id = $1', [id]);
  if (!c) throw erro(404, 'Cliente não encontrado.');
  const u = responsavel_id ? await db.one('select nome from usuarios where id = $1 and ativo', [responsavel_id]) : null;
  if (responsavel_id && !u) throw erro(400, 'Usuário não encontrado ou inativo.');
  await db.tx(async q => {
    await q.query('update clientes set responsavel_id = $2, atualizado_em = now() where id = $1', [id, responsavel_id]);
    await q.query(`insert into interacoes (cliente_id, usuario_id, tipo, descricao) values ($1, $2, 'atribuicao', $3)`,
      [id, req.usuario.id, u ? `Atendimento atribuído a ${u.nome}` : 'Responsável removido']);
  });
  await registrarAtividade(req.usuario, 'atribuir', 'cliente', id, u ? `Atribuiu ${c.nome} a ${u.nome}` : `Removeu o responsável de ${c.nome}`);
  res.json({ ok: true });
}));

/* Observações internas e contatos realizados */
r.post('/:id/interacoes', rota(async (req, res) => {
  const id = idParam(req.params.id);
  const d = validar(req.body, {
    tipo: { tipo: 'enum', valores: ['nota', 'contato'], obrigatorio: true },
    canal: { tipo: 'enum', valores: ['whatsapp', 'telefone', 'email', 'presencial', 'outro'] },
    descricao: { tipo: 'texto', obrigatorio: true, max: 4000, msg: 'Escreva o registro.' }
  });
  const c = await db.one('select nome from clientes where id = $1', [id]);
  if (!c) throw erro(404, 'Cliente não encontrado.');
  await db.tx(async q => {
    await q.query('insert into interacoes (cliente_id, usuario_id, tipo, canal, descricao) values ($1, $2, $3, $4, $5)',
      [id, req.usuario.id, d.tipo, d.tipo === 'contato' ? d.canal || 'outro' : null, d.descricao]);
    if (d.tipo === 'contato') await q.query('update clientes set ultimo_contato_em = now(), atualizado_em = now() where id = $1', [id]);
  });
  await registrarAtividade(req.usuario, d.tipo === 'contato' ? 'contato' : 'nota', 'cliente', id,
    d.tipo === 'contato' ? `Registrou contato com ${c.nome}` : `Adicionou observação em ${c.nome}`);
  res.status(201).json({ ok: true });
}));

r.delete('/:id/interacoes/:iid', exigirAdmin, rota(async (req, res) => {
  const ok = await db.one(`delete from interacoes where id = $1 and cliente_id = $2 and tipo in ('nota', 'contato') returning id`,
    [idParam(req.params.iid), idParam(req.params.id)]);
  if (!ok) throw erro(404, 'Registro não encontrado ou não pode ser removido.');
  res.json({ ok: true });
}));

r.delete('/:id', exigirAdmin, rota(async (req, res) => {
  const id = idParam(req.params.id);
  const c = await db.one('delete from clientes where id = $1 returning nome', [id]);
  if (!c) throw erro(404, 'Cliente não encontrado.');
  await registrarAtividade(req.usuario, 'excluir', 'cliente', id, `Excluiu o cliente ${c.nome}`);
  res.json({ ok: true });
}));

export default r;
