import express from 'express';
import multer from 'multer';
import { db } from '../../db.js';
import { rota, erro, validar, idParam, paginacao, Filtro } from '../../lib/http.js';
import { exigirAdmin } from '../../lib/auth.js';
import { TIPOS, STATUS, REGIOES, SQL_PRECO, proximoCodigo } from '../../lib/imoveis.js';
import { salvarFotoImovel, removerFotoImovel, removerPastaImovel, urlFoto } from '../../lib/imagens.js';
import { registrarAtividade, notificar } from '../../lib/registros.js';

const r = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024, files: 30 } });

const ROTULO_STATUS = { disponivel: 'Disponível', reservado: 'Reservado', vendido: 'Vendido', alugado: 'Alugado', inativo: 'Inativo' };

const ESQUEMA = {
  titulo: { tipo: 'texto', obrigatorio: true, min: 3, max: 160, msg: 'Informe o título do anúncio.' },
  finalidade: { tipo: 'enum', valores: ['venda', 'locacao'], obrigatorio: true, msg: 'Escolha a finalidade.' },
  tipo: { tipo: 'texto', obrigatorio: true, max: 60, msg: 'Escolha o tipo.' },
  status: { tipo: 'enum', valores: STATUS, padrao: 'disponivel' },
  resumo: { tipo: 'texto', max: 300 },
  descricao: { tipo: 'texto', max: 8000 },
  valor_venda: { tipo: 'numero', min: 0, max: 1e12 },
  valor_aluguel: { tipo: 'numero', min: 0, max: 1e9 },
  valor_condominio: { tipo: 'numero', min: 0, max: 1e8 },
  valor_iptu: { tipo: 'numero', min: 0, max: 1e8 },
  cep: { tipo: 'texto', max: 9 },
  estado: { tipo: 'texto', max: 2, padrao: 'SP' },
  cidade: { tipo: 'texto', max: 80, padrao: 'São Paulo' },
  bairro: { tipo: 'texto', max: 80 },
  regiao: { tipo: 'texto', max: 60 },
  rua: { tipo: 'texto', max: 160 },
  numero: { tipo: 'texto', max: 20 },
  complemento: { tipo: 'texto', max: 80 },
  mostrar_endereco: { tipo: 'booleano' },
  quartos: { tipo: 'inteiro', min: 0, max: 50, padrao: 0 },
  suites: { tipo: 'inteiro', min: 0, max: 50, padrao: 0 },
  banheiros: { tipo: 'inteiro', min: 0, max: 50, padrao: 0 },
  vagas: { tipo: 'inteiro', min: 0, max: 100, padrao: 0 },
  area_util: { tipo: 'numero', min: 0, max: 1e7 },
  area_total: { tipo: 'numero', min: 0, max: 1e8 },
  mobiliado: { tipo: 'booleano' },
  aceita_financiamento: { tipo: 'booleano' },
  aceita_permuta: { tipo: 'booleano' },
  comodidades: { tipo: 'lista', max: 80, maxItens: 60 },
  destaque: { tipo: 'booleano' },
  prioridade: { tipo: 'inteiro', min: 0, max: 100, padrao: 0 },
  publicado: { tipo: 'booleano' }
};
const COLUNAS = Object.keys(ESQUEMA);

/* Requisitos mínimos para aparecer no site */
async function checarPublicacao(d, imovelId, q = db) {
  const faltando = {};
  const preco = d.finalidade === 'venda' ? d.valor_venda : d.valor_aluguel;
  if (!preco) faltando[d.finalidade === 'venda' ? 'valor_venda' : 'valor_aluguel'] = 'Informe o valor para publicar.';
  if (!d.bairro) faltando.bairro = 'Informe o bairro para publicar.';
  if (!d.descricao || d.descricao.length < 40) faltando.descricao = 'Escreva uma descrição (mínimo 40 caracteres) para publicar.';
  const nFotos = imovelId ? Number((await q.query('select count(*) as n from imovel_fotos where imovel_id = $1', [imovelId])).rows[0].n) : 0;
  if (!nFotos) faltando._fotos = 'Adicione pelo menos uma foto para publicar.';
  if (Object.keys(faltando).length) {
    const msg = faltando._fotos && Object.keys(faltando).length === 1 ? faltando._fotos : 'Para publicar, complete os campos destacados.';
    throw erro(400, msg, faltando);
  }
}

async function carregar(id) {
  const i = await db.one(
    `select i.*, uc.nome as criado_por_nome, ua.nome as atualizado_por_nome,
            (select count(*) from consultas c where c.imovel_id = i.id) as total_consultas
       from imoveis i
       left join usuarios uc on uc.id = i.criado_por
       left join usuarios ua on ua.id = i.atualizado_por
      where i.id = $1`, [id]);
  if (!i) throw erro(404, 'Imóvel não encontrado.');
  const fotos = await db.many('select id, arquivo, largura, altura, ordem from imovel_fotos where imovel_id = $1 order by ordem, id', [id]);
  return {
    ...i,
    fotos: fotos.map(f => ({ id: f.id, largura: f.largura, altura: f.altura, url: urlFoto(id, f.arquivo, '1600'), thumb: urlFoto(id, f.arquivo, '720') }))
  };
}

r.get('/opcoes', rota(async (_req, res) => {
  const bairros = (await db.many(`select distinct bairro from imoveis where coalesce(bairro, '') <> '' order by 1`)).map(x => x.bairro);
  const regioes = (await db.many(`select distinct regiao from imoveis where coalesce(regiao, '') <> '' order by 1`)).map(x => x.regiao);
  const comodidades = (await db.many(`select distinct unnest(comodidades) as c from imoveis order by 1 limit 200`)).map(x => x.c);
  res.json({ tipos: TIPOS, status: STATUS, bairros, regioes: [...new Set([...REGIOES, ...regioes])].sort(), comodidades });
}));

r.get('/', rota(async (req, res) => {
  const q = req.query;
  const f = new Filtro();
  if (q.busca) {
    const termo = `%${String(q.busca).trim().slice(0, 80)}%`;
    f.add(p => { const t = p(termo); return `(i.codigo ilike ${t} or i.titulo ilike ${t} or i.rua ilike ${t} or i.bairro ilike ${t} or i.cidade ilike ${t})`; });
  }
  if (['venda', 'locacao'].includes(q.finalidade)) f.add(p => `i.finalidade = ${p(q.finalidade)}`);
  if (q.tipo) f.add(p => `i.tipo = ${p(String(q.tipo))}`);
  if (q.bairro) f.add(p => `i.bairro = ${p(String(q.bairro))}`);
  if (STATUS.includes(q.status)) f.add(p => `i.status = ${p(q.status)}`);
  if (q.destaque === '1') f.conds.push('i.destaque');
  if (q.publicado === '1') f.conds.push('i.publicado');
  if (q.publicado === '0') f.conds.push('not i.publicado');
  if (Number(q.precoMin) > 0) f.add(p => `${SQL_PRECO} >= ${p(Number(q.precoMin))}`);
  if (Number(q.precoMax) > 0) f.add(p => `${SQL_PRECO} <= ${p(Number(q.precoMax))}`);

  const ordens = {
    recentes: 'i.criado_em desc', antigos: 'i.criado_em asc', atualizados: 'i.atualizado_em desc',
    maior: `${SQL_PRECO} desc nulls last`, menor: `${SQL_PRECO} asc nulls last`, prioridade: 'i.prioridade desc, i.criado_em desc', titulo: 'i.titulo asc'
  };
  const ordem = ordens[q.ordem] || ordens.recentes;
  const { porPagina, offset, pagina } = paginacao(q, 15);
  const { total } = await db.one(`select count(*) as total from imoveis i ${f.where}`, f.params);
  const itens = await db.many(
    `select i.id, i.codigo, i.titulo, i.tipo, i.finalidade, i.bairro, i.cidade, i.status, i.publicado, i.destaque, i.prioridade,
            i.criado_em, i.atualizado_em, ${SQL_PRECO} as preco,
            (select arquivo from imovel_fotos f where f.imovel_id = i.id order by ordem, id limit 1) as capa,
            (select count(*) from imovel_fotos f where f.imovel_id = i.id) as total_fotos,
            (select count(*) from consultas c where c.imovel_id = i.id) as total_consultas
       from imoveis i ${f.where} order by ${ordem}, i.id desc limit ${porPagina} offset ${offset}`,
    f.params
  );
  res.json({ total, pagina, porPagina, itens: itens.map(i => ({ ...i, capa: i.capa ? urlFoto(i.id, i.capa, '720') : null })) });
}));

r.get('/:id', rota(async (req, res) => res.json(await carregar(idParam(req.params.id)))));

r.post('/', rota(async (req, res) => {
  const d = validar(req.body, ESQUEMA);
  d.publicado = false; // publicar só depois de ter fotos (POST /:id/publicacao ou PUT)
  const novo = await db.tx(async q => {
    const codigo = await proximoCodigo(q);
    const cols = ['codigo', ...COLUNAS, 'criado_por', 'atualizado_por'];
    const vals = [codigo, ...COLUNAS.map(c => d[c]), req.usuario.id, req.usuario.id];
    const { rows } = await q.query(
      `insert into imoveis (${cols.join(', ')}) values (${cols.map((_, i) => `$${i + 1}`).join(', ')}) returning id, codigo, titulo`,
      vals
    );
    return rows[0];
  });
  await registrarAtividade(req.usuario, 'criar', 'imovel', novo.id, `Cadastrou o imóvel ${novo.codigo} — ${novo.titulo}`);
  res.status(201).json(await carregar(novo.id));
}));

r.put('/:id', rota(async (req, res) => {
  const id = idParam(req.params.id);
  const antes = await db.one('select * from imoveis where id = $1', [id]);
  if (!antes) throw erro(404, 'Imóvel não encontrado.');
  const d = validar(req.body, ESQUEMA);
  if (d.publicado) await checarPublicacao(d, id);
  const sets = COLUNAS.map((c, i) => `${c} = $${i + 2}`);
  await db.query(
    `update imoveis set ${sets.join(', ')}, atualizado_por = $${COLUNAS.length + 2}, atualizado_em = now(),
       publicado_em = case when $${COLUNAS.indexOf('publicado') + 2}::boolean and publicado_em is null then now() else publicado_em end
     where id = $1`,
    [id, ...COLUNAS.map(c => d[c]), req.usuario.id]
  );

  const mudancas = [];
  const precoAntes = antes.finalidade === 'venda' ? antes.valor_venda : antes.valor_aluguel;
  const precoDepois = d.finalidade === 'venda' ? d.valor_venda : d.valor_aluguel;
  if (Number(precoAntes) !== Number(precoDepois)) mudancas.push('valor');
  if (antes.status !== d.status) mudancas.push(`status para ${ROTULO_STATUS[d.status]}`);
  if (!antes.publicado && d.publicado) mudancas.push('publicou no site');
  if (antes.publicado && !d.publicado) mudancas.push('tirou do site');
  await registrarAtividade(req.usuario, 'editar', 'imovel', id, `Atualizou o imóvel ${antes.codigo}${mudancas.length ? ' (' + mudancas.join(', ') + ')' : ''}`);
  if (!antes.publicado && d.publicado) {
    await notificar({ tipo: 'imovel', titulo: `Imóvel publicado: ${antes.codigo}`, mensagem: d.titulo, link: `#/imoveis/${id}` });
  }
  res.json(await carregar(id));
}));

/* Ações rápidas da listagem */
r.patch('/:id/status', rota(async (req, res) => {
  const id = idParam(req.params.id);
  const { status } = validar(req.body, { status: { tipo: 'enum', valores: STATUS, obrigatorio: true } });
  const i = await db.one('update imoveis set status = $2, atualizado_por = $3, atualizado_em = now() where id = $1 returning codigo', [id, status, req.usuario.id]);
  if (!i) throw erro(404, 'Imóvel não encontrado.');
  await registrarAtividade(req.usuario, 'status', 'imovel', id, `Alterou o status do imóvel ${i.codigo} para ${ROTULO_STATUS[status]}`);
  res.json({ ok: true });
}));

r.patch('/:id/publicacao', rota(async (req, res) => {
  const id = idParam(req.params.id);
  const { publicado } = validar(req.body, { publicado: { tipo: 'booleano' } });
  const i = await db.one('select * from imoveis where id = $1', [id]);
  if (!i) throw erro(404, 'Imóvel não encontrado.');
  if (publicado) await checarPublicacao(i, id);
  await db.query(
    `update imoveis set publicado = $2, publicado_em = case when $2 and publicado_em is null then now() else publicado_em end,
            atualizado_por = $3, atualizado_em = now() where id = $1`, [id, publicado, req.usuario.id]);
  await registrarAtividade(req.usuario, publicado ? 'publicar' : 'despublicar', 'imovel', id, `${publicado ? 'Publicou' : 'Tirou do site'} o imóvel ${i.codigo}`);
  if (publicado && !i.publicado) await notificar({ tipo: 'imovel', titulo: `Imóvel publicado: ${i.codigo}`, mensagem: i.titulo, link: `#/imoveis/${id}` });
  res.json({ ok: true });
}));

r.patch('/:id/destaque', rota(async (req, res) => {
  const id = idParam(req.params.id);
  const { destaque } = validar(req.body, { destaque: { tipo: 'booleano' } });
  const i = await db.one('update imoveis set destaque = $2, atualizado_por = $3, atualizado_em = now() where id = $1 returning codigo', [id, destaque, req.usuario.id]);
  if (!i) throw erro(404, 'Imóvel não encontrado.');
  await registrarAtividade(req.usuario, 'destaque', 'imovel', id, `${destaque ? 'Marcou' : 'Desmarcou'} o imóvel ${i.codigo} como destaque`);
  res.json({ ok: true });
}));

r.delete('/:id', exigirAdmin, rota(async (req, res) => {
  const id = idParam(req.params.id);
  const i = await db.one('delete from imoveis where id = $1 returning codigo, titulo', [id]);
  if (!i) throw erro(404, 'Imóvel não encontrado.');
  await removerPastaImovel(id);
  await registrarAtividade(req.usuario, 'excluir', 'imovel', id, `Excluiu o imóvel ${i.codigo} — ${i.titulo}`);
  res.json({ ok: true });
}));

/* Fotos */
r.post('/:id/fotos', upload.array('fotos', 30), rota(async (req, res) => {
  const id = idParam(req.params.id);
  const i = await db.one('select codigo from imoveis where id = $1', [id]);
  if (!i) throw erro(404, 'Imóvel não encontrado.');
  if (!req.files?.length) throw erro(400, 'Selecione ao menos uma foto.');
  const { n } = await db.one('select count(*) as n from imovel_fotos where imovel_id = $1', [id]);
  if (n + req.files.length > 60) throw erro(400, `Limite de 60 fotos por imóvel. Este já tem ${n}.`);
  let { max } = await db.one('select coalesce(max(ordem), -1) as max from imovel_fotos where imovel_id = $1', [id]);
  const erros = [];
  let enviadas = 0;
  for (const f of req.files) {
    try {
      const salvo = await salvarFotoImovel(id, f.buffer);
      await db.query('insert into imovel_fotos (imovel_id, arquivo, largura, altura, ordem) values ($1, $2, $3, $4, $5)',
        [id, salvo.arquivo, salvo.largura, salvo.altura, ++max]);
      enviadas++;
    } catch (e) {
      erros.push(`${f.originalname}: ${e.message}`);
    }
  }
  if (enviadas) {
    await db.query('update imoveis set atualizado_em = now(), atualizado_por = $2 where id = $1', [id, req.usuario.id]);
    await registrarAtividade(req.usuario, 'fotos', 'imovel', id, `Adicionou ${enviadas} foto(s) ao imóvel ${i.codigo}`);
  }
  const atual = await carregar(id);
  res.status(enviadas ? 201 : 400).json({ fotos: atual.fotos, enviadas, erros, erro: enviadas ? undefined : (erros[0] || 'Nenhuma foto enviada.') });
}));

r.put('/:id/fotos/ordem', rota(async (req, res) => {
  const id = idParam(req.params.id);
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number).filter(Number.isInteger) : [];
  const atuais = (await db.many('select id from imovel_fotos where imovel_id = $1', [id])).map(x => x.id);
  if (ids.length !== atuais.length || !ids.every(x => atuais.includes(x))) throw erro(400, 'Lista de fotos desatualizada. Recarregue a página.');
  await db.tx(async q => {
    for (let k = 0; k < ids.length; k++) await q.query('update imovel_fotos set ordem = $1 where id = $2 and imovel_id = $3', [k, ids[k], id]);
    await q.query('update imoveis set atualizado_em = now(), atualizado_por = $2 where id = $1', [id, req.usuario.id]);
  });
  res.json({ fotos: (await carregar(id)).fotos });
}));

r.delete('/:id/fotos/:fotoId', rota(async (req, res) => {
  const id = idParam(req.params.id);
  const fotoId = idParam(req.params.fotoId);
  const f = await db.one('delete from imovel_fotos where id = $1 and imovel_id = $2 returning arquivo', [fotoId, id]);
  if (!f) throw erro(404, 'Foto não encontrada.');
  await removerFotoImovel(id, f.arquivo);
  const restantes = await db.one('select count(*) as n from imovel_fotos where imovel_id = $1', [id]);
  let aviso = null;
  if (!restantes.n) {
    const i = await db.one('update imoveis set publicado = false where id = $1 and publicado returning codigo', [id]);
    if (i) aviso = 'O imóvel ficou sem fotos e saiu do site. Adicione fotos e publique de novo.';
  }
  await db.query('update imoveis set atualizado_em = now(), atualizado_por = $2 where id = $1', [id, req.usuario.id]);
  res.json({ fotos: (await carregar(id)).fotos, aviso });
}));

export default r;
