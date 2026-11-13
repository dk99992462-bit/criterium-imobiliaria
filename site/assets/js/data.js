/*
 * Configuração do site público.
 * Os valores abaixo são o padrão. Com o servidor rodando (npm start), este arquivo é entregue
 * já com os dados de contato salvos em Painel → Configurações, e os imóveis vêm da API (/api/public).
 */

window.CRITERIUM = {
  whatsapp: '551126465966',
  phone: '(11) 2646-5966',
  phoneHref: 'tel:+551126465966',
  emailVendas: 'vendas@criteriumimobiliaria.com.br',
  emailLocacao: 'locacao@criteriumimobiliaria.com.br',
  address: 'Rua Rodovalho Junior, 252 — Penha de França, São Paulo — SP',
  cep: '03605-000',
  creci: '04402-J',
  hours: 'Segunda a sexta, das 9h às 18h',
  instagram: 'https://www.instagram.com/criterium.imobiliaria/',
  areaCliente: 'https://locacaonet.basissistemas.com.br/locacao/login.xhtml?res=240',
  logo: '/assets/img/site/logo-criterium.webp'
};
/* As fotografias do site ficam em assets/img/site (AVIF + WebP), declaradas direto no HTML e no CSS.
   Elas têm cache de 1 ano: ao trocar por fotos próprias da Criterium, use NOMES NOVOS
   (ex.: hero2-1280.avif) e atualize as referências no HTML e no style.css. */
