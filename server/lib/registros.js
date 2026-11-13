/* Registro de atividades (auditoria) e notificações do painel */
import { db } from '../db.js';

export async function registrarAtividade(usuario, acao, entidade, entidadeId, descricao, q = db) {
  try {
    await q.query(
      `insert into atividades (usuario_id, usuario_nome, acao, entidade, entidade_id, descricao) values ($1, $2, $3, $4, $5, $6)`,
      [usuario?.id || null, usuario?.nome || 'Site', acao, entidade, entidadeId, descricao.slice(0, 500)]
    );
  } catch (e) {
    console.error('[atividade] falha ao registrar:', e.message);
  }
}

export async function notificar({ tipo, titulo, mensagem = null, link = null }, q = db) {
  await q.query(
    'insert into notificacoes (tipo, titulo, mensagem, link) values ($1, $2, $3, $4)',
    [tipo, titulo.slice(0, 200), mensagem ? String(mensagem).slice(0, 400) : null, link]
  );
}
