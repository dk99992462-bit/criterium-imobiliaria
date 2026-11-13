/*
 * Importa para o banco os imóveis que estavam no site antigo (server/seed/imoveis-originais.json),
 * com as fotos de site/assets/img/imoveis/<código>/. Pode rodar mais de uma vez: pula códigos já existentes.
 */
import fs from 'node:fs';
import path from 'node:path';
import { migrar, db } from '../db.js';
import { ROOT, SITE_DIR } from '../config.js';
import { salvarFotoImovel } from '../lib/imagens.js';

await migrar();
const lista = JSON.parse(fs.readFileSync(path.join(ROOT, 'server/seed/imoveis-originais.json'), 'utf8'));
let criados = 0;

for (const im of lista) {
  const ja = await db.one('select id from imoveis where lower(codigo) = lower($1)', [im.id]);
  if (ja) { console.log(`- ${im.id}: já existe, pulando`); continue; }
  const [cidade, uf] = String(im.cidade || 'São Paulo — SP').split(' — ');
  const { id } = await db.one(
    `insert into imoveis (codigo, titulo, finalidade, tipo, status, publicado, publicado_em, destaque, resumo, descricao,
       valor_venda, valor_aluguel, valor_condominio, cidade, estado, bairro, regiao, rua, mostrar_endereco,
       quartos, suites, banheiros, vagas, area_util, comodidades, criado_em)
     values ($1, $2, $3, $4, 'disponivel', true, $5::date, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, true,
       $17, $18, $19, $20, $21, $22, $5::date) returning id`,
    [im.id, im.titulo, im.finalidade, im.tipo, im.publicado, Boolean(im.destaque), im.resumo, (im.descricao || []).join('\n\n'),
      im.finalidade === 'venda' ? im.preco : null, im.finalidade === 'locacao' ? im.preco : null, im.condominio || null,
      cidade, uf || 'SP', im.bairro, im.regiao, im.endereco, im.quartos, im.suites, im.banheiros, im.vagas, im.area, im.comodidades || []]
  );
  let ordem = 0;
  for (const rel of im.fotos) {
    const arq = path.join(SITE_DIR, rel);
    if (!fs.existsSync(arq)) { console.warn(`  foto ausente: ${rel}`); continue; }
    const f = await salvarFotoImovel(id, fs.readFileSync(arq));
    await db.query('insert into imovel_fotos (imovel_id, arquivo, largura, altura, ordem) values ($1, $2, $3, $4, $5)', [id, f.arquivo, f.largura, f.altura, ordem++]);
  }
  console.log(`+ ${im.id}: ${im.titulo} (${ordem} fotos)`);
  criados++;
}
console.log(`\n${criados} imóvel(is) importado(s).`);
await db.fechar();
