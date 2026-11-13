import { migrar, db } from '../db.js';

const aplicadas = await migrar();
console.log(aplicadas.length ? `Migrations aplicadas: ${aplicadas.join(', ')}` : 'Banco já está atualizado.');
await db.fechar();
