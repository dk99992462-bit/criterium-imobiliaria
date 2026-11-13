/*
 * Importa para o banco os imóveis do site antigo (server/seed/imoveis-originais.json),
 * com as fotos de site/assets/img/imoveis/<código>/. Pode rodar mais de uma vez: pula códigos já existentes.
 * Também disponível no painel: Configurações → Imóveis do site antigo.
 */
import { migrar, db } from '../db.js';
import { listaOriginais, importarOriginal } from '../lib/importacao.js';

await migrar();
let criados = 0;
for (const im of listaOriginais()) {
  const r = await importarOriginal(im.id);
  if (!r) { console.log(`- ${im.id}: já existe, pulando`); continue; }
  console.log(`+ ${r.codigo}: ${r.titulo} (${r.fotos} fotos)`);
  criados++;
}
console.log(`\n${criados} imóvel(is) importado(s).`);
await db.fechar();
