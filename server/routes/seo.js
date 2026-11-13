/*
 * robots.txt, sitemap.xml e llms.txt gerados pelo servidor:
 * usam o endereço público (PUBLIC_URL) e a lista atual de imóveis publicados.
 */
import express from 'express';
import { db } from '../db.js';
import { config } from '../config.js';
import { rota } from '../lib/http.js';
import { lerConfiguracoes } from '../lib/site.js';
import { sqlVisivel, SQL_PRECO } from '../lib/imoveis.js';

const r = express.Router();
const CACHE = 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400';
const PAGINAS = [
  ['/', 'Página inicial', 'daily', '1.0'],
  ['/imoveis.html', 'Imóveis à venda e para alugar', 'daily', '0.9'],
  ['/sobre.html', 'Sobre a Criterium', 'monthly', '0.6'],
  ['/contato.html', 'Fale conosco', 'monthly', '0.6'],
  ['/area-do-cliente.html', 'Área do cliente', 'yearly', '0.3']
];

async function imoveisPublicos() {
  const c = await lerConfiguracoes();
  return db.many(
    `select i.codigo, i.titulo, i.finalidade, i.tipo, i.bairro, i.cidade, i.quartos, i.area_util, i.resumo, i.atualizado_em, ${SQL_PRECO} as preco
       from imoveis i where ${sqlVisivel(c.exibir_negociados)} order by i.prioridade desc, i.publicado_em desc nulls last limit 5000`
  );
}

const xml = s => String(s ?? '').replace(/[<>&'"]/g, ch => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[ch]));
const urlImovel = cod => `${config.publicUrl}/imovel.html?id=${encodeURIComponent(cod)}`;

r.get('/robots.txt', (_req, res) => {
  res.type('text/plain').set('Cache-Control', CACHE).send(
    `User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /api/\n\nSitemap: ${config.publicUrl}/sitemap.xml\n`
  );
});

r.get('/sitemap.xml', rota(async (_req, res) => {
  const itens = await imoveisPublicos();
  const hoje = new Date().toISOString().slice(0, 10);
  const urls = [
    ...PAGINAS.map(([p, , freq, pri]) => `  <url><loc>${xml(config.publicUrl + p)}</loc><lastmod>${hoje}</lastmod><changefreq>${freq}</changefreq><priority>${pri}</priority></url>`),
    ...itens.map(i => `  <url><loc>${xml(urlImovel(i.codigo))}</loc><lastmod>${new Date(i.atualizado_em).toISOString().slice(0, 10)}</lastmod><changefreq>weekly</changefreq><priority>0.8</priority></url>`)
  ];
  res.type('application/xml').set('Cache-Control', CACHE)
    .send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`);
}));

/* llms.txt — formato de https://llmstxt.org: título (H1), resumo em citação, seções H2 com listas de links */
r.get('/llms.txt', rota(async (_req, res) => {
  const c = await lerConfiguracoes();
  const itens = await imoveisPublicos();
  const brl = v => (v ? Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }) : 'valor sob consulta');
  const linhaImovel = i => {
    const detalhes = [
      i.finalidade === 'venda' ? 'Venda' : 'Locação', i.tipo, i.bairro && `${i.bairro}, ${i.cidade}`,
      i.quartos ? `${i.quartos} quarto(s)` : null, i.area_util ? `${Number(i.area_util)} m²` : null,
      i.finalidade === 'venda' ? brl(i.preco) : `${brl(i.preco)}/mês`
    ].filter(Boolean).join(' · ');
    return `- [${i.titulo} (código ${i.codigo})](${urlImovel(i.codigo)}): ${detalhes}`;
  };
  const texto = `# ${c.nome || 'Criterium Imobiliária'}

> Imobiliária em São Paulo (${c.endereco_bairro || 'Penha de França'}) com mais de 40 anos de atuação em compra, venda, locação e administração de imóveis. CRECI ${c.creci || '04402-J'}.

Atendimento: ${c.horario || 'segunda a sexta, das 9h às 18h'}. Telefone ${c.telefone || ''}${c.whatsapp ? `, WhatsApp https://wa.me/${String(c.whatsapp).replace(/\D/g, '')}` : ''}, e-mail ${c.email_vendas || ''}. Endereço: ${[c.endereco_rua, c.endereco_bairro, c.endereco_cidade, c.endereco_uf].filter(Boolean).join(', ')}.
Os valores e a disponibilidade dos imóveis mudam com frequência; confirme sempre na página do imóvel ou com a equipe.

## Páginas
${PAGINAS.map(([p, t]) => `- [${t}](${config.publicUrl}${p})`).join('\n')}

## Imóveis disponíveis
${itens.length ? itens.map(linhaImovel).join('\n') : '- Nenhum imóvel publicado no momento.'}

## Optional
- [Mapa do site](${config.publicUrl}/sitemap.xml)
`;
  res.type('text/plain; charset=utf-8').set('Cache-Control', CACHE).send(texto);
}));

export default r;
