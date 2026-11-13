/* Configurações do site (cache curto em memória, invalidado ao salvar) */
import { db } from '../db.js';

let cache = null;
let cacheEm = 0;

export async function lerConfiguracoes() {
  if (cache && Date.now() - cacheEm < 30_000) return cache;
  const rows = await db.many('select chave, valor from configuracoes');
  cache = Object.fromEntries(rows.map(r => [r.chave, r.valor]));
  cacheEm = Date.now();
  return cache;
}
export const invalidarConfiguracoes = () => { cache = null; };

/* Formato consumido pelo site público (window.CRITERIUM) — mantém as chaves usadas em main.js */
export function configPublica(c) {
  const wa = String(c.whatsapp || '').replace(/\D/g, '');
  const telDigitos = String(c.telefone || '').replace(/\D/g, '');
  return {
    nome: c.nome,
    slogan: c.slogan,
    whatsapp: wa,
    phone: c.telefone,
    phoneHref: telDigitos ? `tel:+55${telDigitos}` : '',
    emailVendas: c.email_vendas,
    emailLocacao: c.email_locacao,
    addressStreet: c.endereco_rua,
    addressDistrict: c.endereco_bairro,
    addressCity: c.endereco_cidade,
    addressUf: c.endereco_uf,
    address: `${c.endereco_rua || ''}${c.endereco_bairro ? ` — ${c.endereco_bairro},` : ' —'} ${c.endereco_cidade || ''} — ${c.endereco_uf || ''}`.trim(),
    cep: c.cep,
    creci: c.creci,
    hours: c.horario,
    instagram: c.instagram,
    facebook: c.facebook,
    linkedin: c.linkedin,
    youtube: c.youtube,
    areaCliente: c.area_cliente_url,
    logo: c.logo_url
  };
}
