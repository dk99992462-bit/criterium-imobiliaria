/*
 * Limitador de tentativas guardado no banco (janela deslizante).
 * Funciona com várias instâncias do servidor (Vercel) porque todas consultam a mesma tabela.
 */
import { db } from '../db.js';

export async function limitar({ chave, max, janelaMs }) {
  const seg = Math.ceil(janelaMs / 1000);
  const { n, primeira } = await db.one(
    `select count(*) as n, min(criado_em) as primeira from tentativas
      where chave = $1 and criado_em > now() - ($2 || ' seconds')::interval`,
    [chave, String(seg)]
  );
  if (n >= max) {
    const espera = Math.ceil((janelaMs - (Date.now() - new Date(primeira).getTime())) / 60000);
    return { bloqueado: true, minutos: Math.max(1, espera) };
  }
  await db.query('insert into tentativas (chave) values ($1)', [chave]);
  // faxina ocasional
  if (Math.random() < 0.02) db.query(`delete from tentativas where criado_em < now() - interval '1 day'`).catch(() => {});
  return { bloqueado: false };
}

export async function limparChave(chave) {
  await db.query('delete from tentativas where chave = $1', [chave]);
}
