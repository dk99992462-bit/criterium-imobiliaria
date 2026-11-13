/*
 * Registro de contatos vindos do site.
 * Identifica o cliente por e-mail OU telefone (normalizado) para não duplicar cadastros:
 * se já existir, a nova consulta é vinculada ao mesmo cliente e entra no histórico.
 */
import { db } from '../db.js';
import { normalizarTelefone } from './http.js';
import { notificar, registrarAtividade } from './registros.js';
import { enviarEmail } from './email.js';
import { config } from '../config.js';

const ORIGEM = { interesse: 'site_interesse', contato: 'site_contato', anuncio: 'site_anuncio' };
const TITULO_CONSULTA = { interesse: 'Nova consulta de imóvel', contato: 'Novo formulário de contato', anuncio: 'Novo pedido para anunciar imóvel' };
const TIPO_NOTIF = { interesse: 'consulta', contato: 'contato', anuncio: 'anuncio' };

export async function acharClientePorContato(q, email, telNorm, ignorarId = null) {
  const { rows } = await q.query(
    `select * from clientes
      where ((($1)::text is not null and lower(email) = ($1)::text) or (($2)::text is not null and telefone_norm = ($2)::text))
        and ($3::int is null or id <> $3)
      order by (lower(email) = ($1)::text) desc nulls last, id
      limit 1`,
    [email || null, telNorm || null, ignorarId]
  );
  return rows[0] || null;
}

/* dados: { tipo, nome, email, telefone, mensagem, assunto, melhor_horario, imovel (row|null), finalidade, extras, pagina } */
export async function registrarContato(dados) {
  const email = dados.email ? dados.email.toLowerCase() : null;
  const telNorm = normalizarTelefone(dados.telefone);

  const r = await db.tx(async t => {
    let cliente = await acharClientePorContato(t, email, telNorm);
    let novo = false;

    if (cliente) {
      const { rows } = await t.query(
        `update clientes set
            email = coalesce(email, $2), telefone = coalesce(telefone, $3), telefone_norm = coalesce(telefone_norm, $4),
            whatsapp = coalesce(whatsapp, $3), finalidade = coalesce(finalidade, $5),
            imovel_interesse_id = coalesce($6, imovel_interesse_id),
            tipo_desejado = coalesce(tipo_desejado, $7), regiao_desejada = coalesce(regiao_desejada, $8),
            status = case when status = 'nao_interessado' then 'novo' else status end,
            ultimo_contato_em = now(), atualizado_em = now()
          where id = $1 returning *`,
        [cliente.id, email, dados.telefone, telNorm, dados.finalidade || null, dados.imovel?.id || null,
          dados.imovel?.tipo || dados.extras?.tipo || null, dados.imovel?.bairro || dados.extras?.bairro || null]
      );
      cliente = rows[0];
    } else {
      novo = true;
      const { rows } = await t.query(
        `insert into clientes (nome, email, telefone, telefone_norm, whatsapp, origem, finalidade, tipo_desejado, regiao_desejada, imovel_interesse_id, ultimo_contato_em)
         values ($1, $2, $3, $4, $3, $5, $6, $7, $8, $9, now()) returning *`,
        [dados.nome, email, dados.telefone, telNorm, ORIGEM[dados.tipo], dados.finalidade || null,
          dados.imovel?.tipo || dados.extras?.tipo || null, dados.imovel?.bairro || dados.extras?.bairro || null, dados.imovel?.id || null]
      );
      cliente = rows[0];
    }

    const { rows: [consulta] } = await t.query(
      `insert into consultas (cliente_id, imovel_id, imovel_codigo, imovel_titulo, tipo, nome, email, telefone, assunto, mensagem, melhor_horario, dados, pagina)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) returning *`,
      [cliente.id, dados.imovel?.id || null, dados.imovel?.codigo || null, dados.imovel?.titulo || null, dados.tipo,
        dados.nome, email, dados.telefone, dados.assunto || null, dados.mensagem || null, dados.melhor_horario || null,
        JSON.stringify(dados.extras || {}), dados.pagina || null]
    );

    const desc = dados.tipo === 'interesse'
      ? `Consultou o imóvel ${dados.imovel?.codigo || ''} — ${dados.imovel?.titulo || ''}`.trim()
      : dados.tipo === 'anuncio' ? 'Pediu para anunciar um imóvel pelo site' : `Enviou o formulário de contato${dados.assunto ? ': ' + dados.assunto : ''}`;
    await t.query(
      `insert into interacoes (cliente_id, consulta_id, tipo, descricao) values ($1, $2, 'consulta', $3)`,
      [cliente.id, consulta.id, desc]
    );

    if (novo) {
      await notificar({ tipo: 'cliente', titulo: `Novo cliente: ${dados.nome}`, mensagem: 'Cadastrado automaticamente pelo site.', link: `#/clientes/${cliente.id}` }, t);
    }
    await notificar({
      tipo: TIPO_NOTIF[dados.tipo],
      titulo: TITULO_CONSULTA[dados.tipo],
      mensagem: `${dados.nome}${dados.imovel ? ' · ' + dados.imovel.codigo : ''}${dados.mensagem ? ' — ' + dados.mensagem.slice(0, 120) : ''}`,
      link: `#/consultas/${consulta.id}`
    }, t);
    await registrarAtividade(null, 'contato_site', 'consulta', consulta.id, `${TITULO_CONSULTA[dados.tipo]} de ${dados.nome}`, t);
    return { cliente, consulta, novo };
  });

  if (config.emailAvisos) {
    enviarEmail({
      para: config.emailAvisos,
      assunto: `${TITULO_CONSULTA[dados.tipo]} — ${dados.nome}`,
      texto: [
        `${TITULO_CONSULTA[dados.tipo]} pelo site.`, '',
        `Nome: ${dados.nome}`, `E-mail: ${email || '-'}`, `Telefone: ${dados.telefone || '-'}`,
        dados.imovel ? `Imóvel: ${dados.imovel.codigo} — ${dados.imovel.titulo}` : '',
        dados.melhor_horario ? `Melhor horário: ${dados.melhor_horario}` : '',
        dados.mensagem ? `\nMensagem:\n${dados.mensagem}` : '', '',
        `Abrir no painel: ${config.publicUrl}/admin/#/consultas/${r.consulta.id}`
      ].filter(l => l !== '').join('\n')
    }).catch(() => {});
  }
  return r;
}
