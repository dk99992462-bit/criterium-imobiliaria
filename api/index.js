/*
 * Entrada da Vercel: todas as rotas dinâmicas (/api/*, /assets/js/data.js) caem nesta função,
 * que reaproveita o mesmo servidor Express usado localmente.
 * Os arquivos estáticos (site e painel) são servidos direto pela CDN da Vercel (pasta public/).
 */
import { criarApp } from '../server/index.js';

let app;
export default async function handler(req, res) {
  app ||= await criarApp();
  return app(req, res);
}
