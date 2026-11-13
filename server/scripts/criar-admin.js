/*
 * Cria (ou redefine) um administrador pelo terminal.
 * Uso interativo:   npm run criar-admin
 * Uso automatizado: ADMIN_NOME="Fulano" ADMIN_EMAIL="x@y.com" ADMIN_SENHA="..." npm run criar-admin
 */
import readline from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { migrar, db } from '../db.js';
import { hashSenha, validarForcaSenha } from '../lib/auth.js';

await migrar();

let { ADMIN_NOME: nome, ADMIN_EMAIL: email, ADMIN_SENHA: senha } = process.env;
if (!nome || !email || !senha) {
  const rl = readline.createInterface({ input: stdin, output: stdout });
  nome = nome || (await rl.question('Nome do administrador: ')).trim();
  email = email || (await rl.question('E-mail de acesso: ')).trim();
  if (!senha) {
    // oculta a senha enquanto digita
    const escrever = rl._writeToOutput;
    rl._writeToOutput = s => (s.includes('Senha') ? escrever.call(rl, s) : escrever.call(rl, '*'));
    senha = await rl.question('Senha (mín. 8 caracteres, letras e números): ');
    rl._writeToOutput = escrever;
    stdout.write('\n');
  }
  rl.close();
}
email = String(email).toLowerCase();
if (!nome || nome.length < 2) { console.error('Nome inválido.'); process.exit(1); }
if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { console.error('E-mail inválido.'); process.exit(1); }
const fraca = validarForcaSenha(senha);
if (fraca) { console.error(fraca); process.exit(1); }

const existe = await db.one('select id from usuarios where lower(email) = $1', [email]);
if (existe) {
  await db.query(`update usuarios set nome = $2, senha_hash = $3, papel = 'admin', ativo = true, atualizado_em = now() where id = $1`, [existe.id, nome, await hashSenha(senha)]);
  await db.query('delete from sessoes where usuario_id = $1', [existe.id]);
  console.log(`Administrador atualizado: ${email}`);
} else {
  await db.query(`insert into usuarios (nome, email, senha_hash, papel) values ($1, $2, $3, 'admin')`, [nome, email, await hashSenha(senha)]);
  console.log(`Administrador criado: ${email}`);
}
await db.fechar();
