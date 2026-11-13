/* Importação dos imóveis do site antigo (server/seed + site/assets/img/imoveis) — usada pelo script e pelo painel */
import fs from 'node:fs';
import path from 'node:path';
import { db } from '../db.js';
import { ROOT, SITE_DIR } from '../config.js';
import { salvarFotoImovel, removerPastaImovel } from './imagens.js';

export function listaOriginais() {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'server/seed/imoveis-originais.json'), 'utf8'));
}

export async function situacaoOriginais() {
  const lista = listaOriginais();
  const existentes = new Set((await db.many('select lower(codigo) as c from imoveis where lower(codigo) = any($1::text[])', [lista.map(i => i.id.toLowerCase())])).map(r => r.c));
  return lista.map(i => ({ codigo: i.id, titulo: i.titulo, fotos: i.fotos.length, importado: existentes.has(i.id.toLowerCase()) }));
}

/* Importa um imóvel (pelo código). Retorna null se já existir. */
export async function importarOriginal(codigo) {
  const im = listaOriginais().find(i => i.id.toLowerCase() === String(codigo).toLowerCase());
  if (!im) throw new Error(`Imóvel ${codigo} não está na lista do site antigo.`);
  const ja = await db.one('select id from imoveis where lower(codigo) = lower($1)', [im.id]);
  if (ja) return null;

  const [cidade, uf] = String(im.cidade || 'São Paulo — SP').split(' — ');
  const { id } = await db.one(
    `insert into imoveis (codigo, titulo, finalidade, tipo, status, publicado, publicado_em, destaque, resumo, descricao,
       valor_venda, valor_aluguel, valor_condominio, cidade, estado, bairro, regiao, rua, mostrar_endereco,
       quartos, suites, banheiros, vagas, area_util, comodidades, criado_em)
     values ($1, $2, $3, $4, 'disponivel', false, $5::date, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, true,
       $17, $18, $19, $20, $21, $22, $5::date) returning id`,
    [im.id, im.titulo, im.finalidade, im.tipo, im.publicado, Boolean(im.destaque), im.resumo, (im.descricao || []).join('\n\n'),
      im.finalidade === 'venda' ? im.preco : null, im.finalidade === 'locacao' ? im.preco : null, im.condominio || null,
      cidade, uf || 'SP', im.bairro, im.regiao, im.endereco, im.quartos, im.suites, im.banheiros, im.vagas, im.area, im.comodidades || []]
  );
  try {
    let ordem = 0;
    for (const rel of im.fotos) {
      const arq = path.join(SITE_DIR, rel);
      if (!fs.existsSync(arq)) continue;
      const f = await salvarFotoImovel(id, fs.readFileSync(arq));
      await db.query('insert into imovel_fotos (imovel_id, arquivo, largura, altura, ordem) values ($1, $2, $3, $4, $5)', [id, f.arquivo, f.largura, f.altura, ordem++]);
    }
    // só publica depois que as fotos estão salvas
    if (ordem) await db.query('update imoveis set publicado = true where id = $1', [id]);
    return { id, codigo: im.id, titulo: im.titulo, fotos: ordem };
  } catch (e) {
    // não deixa um imóvel pela metade: desfaz e permite tentar de novo
    await db.query('delete from imoveis where id = $1', [id]);
    await removerPastaImovel(id).catch(() => {});
    throw e;
  }
}
