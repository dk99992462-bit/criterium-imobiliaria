/* Notificações */
import { get, post } from '../api.js';
import { $, $$, esc, ic, carregando, vazio, paginador, relativo, dataHora, toast } from '../ui.js';
import { atualizarContadores, iconeNotif } from '../app.js';

export async function telaNotificacoes(_m, q) {
  const tela = $('#tela');
  let filtro = q.filtro || '';
  tela.innerHTML = `
    <div class="page-head">
      <div><h1>Notificações</h1><p>Novos clientes, consultas, formulários de contato e imóveis publicados.</p></div>
      <div class="page-head__actions"><button class="btn btn--ghost" id="ler">${ic('check')} Marcar todas como lidas</button></div>
    </div>
    <div class="card">
      <div class="chips-status mb"><button class="chip" data-f="">Todas</button><button class="chip" data-f="nao_lidas">Não lidas</button></div>
      <div id="lista">${carregando()}</div>
    </div>`;

  async function carregar(pagina = 1) {
    $$('[data-f]').forEach(b => b.classList.toggle('is-on', b.dataset.f === filtro));
    const el = $('#lista');
    const r = await get(`/notificacoes?pagina=${pagina}&por_pagina=20${filtro ? '&filtro=' + filtro : ''}`);
    el.innerHTML = r.itens.length ? `<ul class="feed">${r.itens.map(n => `
      <li class="${n.lida ? '' : 'is-unread'}"><a class="feed__link" href="${esc(n.link || '#/notificacoes')}" data-id="${n.id}">
        <span class="kpi__ic">${ic(iconeNotif(n.tipo))}</span>
        <span class="feed__main"><b>${esc(n.titulo)}</b><small>${esc(n.mensagem || '')}</small></span>
        <span class="feed__time" title="${dataHora(n.criado_em)}">${n.lida ? '' : '<span class="dot"></span> '}${relativo(n.criado_em)}</span></a></li>`).join('')}</ul>${paginador(r)}`
      : vazio({ icone: 'bell', titulo: filtro ? 'Nenhuma notificação não lida' : 'Nenhuma notificação', texto: 'Você será avisado aqui quando chegarem novos contatos e consultas pelo site.' });
    $$('[data-pagina]', el).forEach(b => b.addEventListener('click', () => carregar(+b.dataset.pagina)));
    $$('[data-id]', el).forEach(a => a.addEventListener('click', () => post(`/notificacoes/${a.dataset.id}/lida`).then(atualizarContadores).catch(() => {})));
  }
  $$('[data-f]').forEach(b => b.addEventListener('click', () => { filtro = b.dataset.f; carregar(1); }));
  $('#ler').addEventListener('click', async () => { await post('/notificacoes/lidas'); toast('Todas marcadas como lidas.'); atualizarContadores(); carregar(1); });
  await carregar(1);
}
