/* Regras compartilhadas de imóveis: preço, visibilidade no site e formato público */
import { db } from '../db.js';
import { urlFoto } from './imagens.js';

export const TIPOS = ['Apartamento', 'Casa', 'Sobrado', 'Casa de condomínio', 'Cobertura', 'Studio', 'Kitnet', 'Comercial', 'Sala comercial', 'Galpão', 'Terreno', 'Chácara', 'Outro'];
export const STATUS = ['disponivel', 'reservado', 'vendido', 'alugado', 'inativo'];
export const REGIOES = ['Centro', 'Zona Leste', 'Zona Norte', 'Zona Oeste', 'Zona Sul', 'Grande São Paulo', 'Litoral', 'Interior', 'Penha', 'Cangaíba'];

export const SQL_PRECO = `(case when i.finalidade = 'venda' then i.valor_venda else i.valor_aluguel end)`;

/* Regra de exibição no site: publicado, não inativo; vendidos/alugados só se a configuração permitir */
export const sqlVisivel = exibirNegociados =>
  exibirNegociados
    ? `i.publicado and i.status <> 'inativo'`
    : `i.publicado and i.status in ('disponivel', 'reservado')`;

export async function fotosDe(imovelIds) {
  if (!imovelIds.length) return new Map();
  const rows = await db.many(
    'select id, imovel_id, arquivo, largura, altura, ordem from imovel_fotos where imovel_id = any($1::int[]) order by imovel_id, ordem, id',
    [imovelIds]
  );
  const m = new Map();
  for (const r of rows) {
    if (!m.has(r.imovel_id)) m.set(r.imovel_id, []);
    m.get(r.imovel_id).push(r);
  }
  return m;
}

const enderecoPublico = i => {
  if (!i.mostrar_endereco || !i.rua) return null;
  return [i.rua, i.numero].filter(Boolean).join(', ') + (i.complemento ? ` — ${i.complemento}` : '');
};

const paragrafos = t => String(t || '').split(/\n\s*\n|\r\n\s*\r\n/).map(s => s.trim()).filter(Boolean);

/* Card (listagens) */
export function cardPublico(i, fotos = []) {
  return {
    id: i.codigo,
    titulo: i.titulo,
    finalidade: i.finalidade,
    tipo: i.tipo,
    status: i.status,
    preco: i.preco === null || i.preco === undefined ? null : Number(i.preco),
    condominio: i.valor_condominio,
    area: i.area_util ?? i.area_total,
    quartos: i.quartos,
    suites: i.suites,
    banheiros: i.banheiros,
    vagas: i.vagas,
    bairro: i.bairro || '',
    regiao: i.regiao || '',
    cidade: `${i.cidade}${i.estado ? ' — ' + i.estado : ''}`,
    destaque: i.destaque,
    publicado: i.publicado_em,
    foto: fotos[0] ? urlFoto(i.id, fotos[0].arquivo, '720') : null
  };
}

/* Página do imóvel */
export function detalhePublico(i, fotos = []) {
  const desc = paragrafos(i.descricao);
  return {
    ...cardPublico(i, fotos),
    iptu: i.valor_iptu,
    areaUtil: i.area_util,
    areaTotal: i.area_total,
    endereco: enderecoPublico(i),
    resumo: i.resumo || '',
    descricao: desc,
    comodidades: i.comodidades || [],
    mobiliado: i.mobiliado,
    aceitaFinanciamento: i.aceita_financiamento,
    aceitaPermuta: i.aceita_permuta,
    publicadoNoSite: i.publicado,
    fotos: fotos.map(f => urlFoto(i.id, f.arquivo, '1600')),
    fotosCard: fotos.map(f => urlFoto(i.id, f.arquivo, '720'))
  };
}

export async function proximoCodigo(q = db) {
  for (let t = 0; t < 20; t++) {
    const { rows } = await q.query(`select 'CR' || nextval('imoveis_codigo_seq') as c`);
    const c = rows[0].c;
    const { rows: ex } = await q.query('select 1 from imoveis where lower(codigo) = lower($1)', [c]);
    if (!ex.length) return c;
  }
  throw new Error('Não foi possível gerar um código de imóvel.');
}
