/* Painel Criterium — roteamento, layout, autenticação e notificações */
import { get, post, definirAoExpirar } from './api.js';
import { $, $$, esc, ic, iniciais, toast, relativo, modal, lerForm, mostrarErros, comBotao, ROT, falha } from './ui.js';
import { telaLogin, telaRecuperar, telaRedefinir, telaSolicitar } from './views/login.js';
import { telaDashboard } from './views/dashboard.js';
import { telaImoveis } from './views/imoveis.js';
import { telaImovel } from './views/imovel-form.js';
import { telaClientes, telaCliente } from './views/clientes.js';
import { telaConsultas, telaConsulta } from './views/consultas.js';
import { telaRelatorios } from './views/relatorios.js';
import { telaNotificacoes } from './views/notificacoes.js';
import { telaConfiguracoes } from './views/configuracoes.js';
import { telaUsuarios } from './views/usuarios.js';

export const estado = { usuario: null, site: null, naoLidas: 0 };
const LOGO_PADRAO = 'https://criteriumimobiliaria.com.br/wp-content/uploads/2023/02/logotipo-criterium.webp';

/* ---------- Rotas ---------- */
const ROTAS = [
  { re: /^#\/?$/, tela: telaDashboard, titulo: 'Dashboard', menu: 'dashboard' },
  { re: /^#\/imoveis\/novo$/, tela: () => telaImovel(null), titulo: 'Adicionar imóvel', menu: 'imoveis', sub: 'novo' },
  { re: /^#\/imoveis\/(\d+)$/, tela: m => telaImovel(+m[1]), titulo: 'Editar imóvel', menu: 'imoveis' },
  { re: /^#\/imoveis$/, tela: telaImoveis, titulo: 'Imóveis', menu: 'imoveis', sub: q => (q.destaque === '1' ? 'destaques' : 'todos') },
  { re: /^#\/clientes\/novo$/, tela: () => telaCliente(null), titulo: 'Novo cliente', menu: 'clientes' },
  { re: /^#\/clientes\/(\d+)$/, tela: m => telaCliente(+m[1]), titulo: 'Cliente', menu: 'clientes' },
  { re: /^#\/clientes$/, tela: telaClientes, titulo: 'Clientes', menu: 'clientes', sub: q => (q.status === 'novo' ? 'novos' : 'todos') },
  { re: /^#\/consultas\/(\d+)$/, tela: m => telaConsulta(+m[1]), titulo: 'Consulta', menu: 'consultas' },
  { re: /^#\/consultas$/, tela: telaConsultas, titulo: 'Consultas', menu: 'consultas', sub: q => q.status || 'todas' },
  { re: /^#\/relatorios$/, tela: telaRelatorios, titulo: 'Relatórios', menu: 'relatorios' },
  { re: /^#\/notificacoes$/, tela: telaNotificacoes, titulo: 'Notificações', menu: 'notificacoes' },
  { re: /^#\/configuracoes$/, tela: telaConfiguracoes, titulo: 'Configurações', menu: 'configuracoes', admin: true },
  { re: /^#\/usuarios$/, tela: telaUsuarios, titulo: 'Usuários', menu: 'usuarios', admin: true }
];

const MENU = [
  { id: 'dashboard', href: '#/', icone: 'dashboard', texto: 'Dashboard' },
  { id: 'imoveis', href: '#/imoveis', icone: 'building', texto: 'Imóveis', sub: [['todos', '#/imoveis', 'Todos os imóveis'], ['novo', '#/imoveis/novo', 'Adicionar imóvel'], ['destaques', '#/imoveis?destaque=1', 'Imóveis em destaque']] },
  { id: 'clientes', href: '#/clientes', icone: 'users', texto: 'Clientes', sub: [['todos', '#/clientes', 'Todos os clientes'], ['novos', '#/clientes?status=novo', 'Novos clientes']] },
  { id: 'consultas', href: '#/consultas', icone: 'inbox', texto: 'Consultas', contador: 'pendentes', sub: [['todas', '#/consultas', 'Todas as consultas'], ['pendente', '#/consultas?status=pendente', 'Pendentes'], ['em_atendimento', '#/consultas?status=em_atendimento', 'Em atendimento']] },
  { id: 'relatorios', href: '#/relatorios', icone: 'chart', texto: 'Relatórios' },
  { id: 'notificacoes', href: '#/notificacoes', icone: 'bell', texto: 'Notificações', contador: 'notificacoes' },
  { sep: true },
  { id: 'configuracoes', href: '#/configuracoes', icone: 'settings', texto: 'Configurações', admin: true },
  { id: 'usuarios', href: '#/usuarios', icone: 'usercog', texto: 'Usuários', admin: true },
  { id: 'sair', href: '#/sair', icone: 'logout', texto: 'Sair' }
];

let rotaAtual = null;
let pendentes = 0;

function layout() {
  const u = estado.usuario;
  const logo = estado.site?.logo || LOGO_PADRAO;
  $('#app').innerHTML = `
  <div class="app" id="shell">
    <aside class="side" aria-label="Menu do painel">
      <a class="side__brand" href="#/"><img src="${esc(logo)}" alt="Criterium Imobiliária"><small>Painel</small></a>
      <nav class="side__nav" id="nav"></nav>
      <div class="side__foot"><a href="/" target="_blank" rel="noopener">${'Ver site'} ↗</a></div>
    </aside>
    <div class="overlay" data-acao="fechar-menu"></div>
    <div class="main">
      <header class="top">
        <button class="btn btn--quiet btn--icon top__burger" data-acao="abrir-menu" aria-label="Abrir menu">${ic('menu')}</button>
        <div class="top__title" id="titulo"></div>
        <div class="top__actions">
          <div class="rel">
            <button class="btn btn--quiet btn--icon bell" id="sino" aria-label="Notificações" aria-haspopup="true">${ic('bell')}<span class="bell__n" id="sino-n" hidden></span></button>
            <div class="pop pop--wide" id="pop-notif" hidden></div>
          </div>
          <div class="rel">
            <button class="user-btn" id="usuario-btn" aria-haspopup="true">
              <span class="avatar">${esc(iniciais(u.nome))}</span>
              <span class="user-btn__txt"><b>${esc(u.nome.split(' ')[0])}</b><small>${ROT.papel[u.papel]}</small></span>
            </button>
            <div class="pop" id="pop-usuario" hidden>
              <div class="pop__head"><div><h4>${esc(u.nome)}</h4><small class="muted">${esc(u.email)}</small></div></div>
              <div class="pop__list">
                <button class="pop__item" data-acao="minha-senha">${ic('lock')} Alterar minha senha</button>
                <a href="/" target="_blank" rel="noopener">${ic('globe')} Ver o site</a>
                <a href="#/sair">${ic('logout')} Sair</a>
              </div>
            </div>
          </div>
        </div>
      </header>
      <main class="content" id="tela" tabindex="-1"></main>
    </div>
  </div>`;
  desenharMenu();
}

function desenharMenu(ativo, sub) {
  const nav = $('#nav');
  if (!nav) return;
  const admin = estado.usuario?.papel === 'admin';
  nav.innerHTML = MENU.filter(m => !m.admin || admin).map(m => {
    if (m.sep) return '<div class="nav__sep"></div>';
    const n = m.contador === 'pendentes' ? pendentes : m.contador === 'notificacoes' ? estado.naoLidas : 0;
    const on = m.id === ativo;
    return `<a class="nav__item ${on ? 'is-active' : ''}" href="${m.href}" ${on ? 'aria-current="page"' : ''}>${ic(m.icone)}<span>${m.texto}</span>${n ? `<span class="nav__count">${n > 99 ? '99+' : n}</span>` : ''}</a>
      ${m.sub && on ? `<div class="nav__sub">${m.sub.map(([k, h, t]) => `<a href="${h}" class="${k === sub ? 'is-active' : ''}">${t}</a>`).join('')}</div>` : ''}`;
  }).join('');
}

export function definirTitulo(t, sub = '') {
  const el = $('#titulo');
  if (el) el.innerHTML = `${esc(t)}${sub ? ` <span>· ${esc(sub)}</span>` : ''}`;
  document.title = `${t} — Painel Criterium`;
}

async function rotear() {
  const hash = location.hash || '#/';
  const caminho = hash.split('?')[0];
  const q = Object.fromEntries(new URLSearchParams(hash.split('?')[1] || ''));

  // Telas públicas do painel
  if (caminho.startsWith('#/redefinir/')) return telaRedefinir(caminho.slice('#/redefinir/'.length));
  if (caminho === '#/recuperar') return telaRecuperar();
  if (caminho === '#/solicitar' && !estado.usuario) return telaSolicitar();
  if (caminho === '#/sair') return sair();

  if (!estado.usuario) {
    try {
      const r = await get('/auth/me', { silencioso: true });
      estado.usuario = r.usuario;
      estado.emailConfigurado = r.emailConfigurado;
    } catch {
      return telaLogin(location.hash && !['#/', '#/login'].includes(caminho) ? location.hash : '#/');
    }
  }
  if (caminho === '#/login') { location.hash = '#/'; return; }
  if (!$('#shell')) {
    if (!estado.site) { try { estado.site = await (await fetch('/api/public/config')).json(); } catch { estado.site = {}; } }
    layout();
    atualizarContadores();
  }

  const rota = ROTAS.find(r => r.re.test(caminho));
  document.body.classList.remove('menu-open');
  $('#shell')?.classList.remove('menu-open');
  fecharPops();
  if (!rota) {
    $('#tela').innerHTML = falha('Página não encontrada.', false);
    return;
  }
  if (rota.admin && estado.usuario.papel !== 'admin') {
    $('#tela').innerHTML = `<div class="empty-state">${ic('lock')}<h3>Acesso restrito</h3><p>Somente administradores podem abrir esta área.</p><a href="#/" class="btn btn--ghost">Voltar ao dashboard</a></div>`;
    return;
  }
  rotaAtual = rota;
  definirTitulo(rota.titulo);
  desenharMenu(rota.menu, typeof rota.sub === 'function' ? rota.sub(q) : rota.sub);
  const tela = $('#tela');
  tela.scrollTop = 0;
  window.scrollTo(0, 0);
  try {
    await rota.tela(caminho.match(rota.re), q);
  } catch (e) {
    console.error(e);
    tela.innerHTML = falha(e.message || 'Erro inesperado.');
  }
}

async function sair() {
  try { await post('/auth/logout'); } catch { /* sessão já encerrada */ }
  estado.usuario = null;
  clearInterval(estado.timer);
  location.replace('#/login');
  telaLogin('#/');
}

/* ---------- Notificações (contador a cada 60 s) ---------- */
export async function atualizarContadores() {
  try {
    const [n, c] = await Promise.all([get('/notificacoes/contador'), get('/consultas?status=pendente&por_pagina=1')]);
    estado.naoLidas = n.naoLidas;
    pendentes = c.total;
    const el = $('#sino-n');
    if (el) { el.hidden = !n.naoLidas; el.textContent = n.naoLidas > 99 ? '99+' : n.naoLidas; }
    if (rotaAtual) {
      const q = Object.fromEntries(new URLSearchParams((location.hash.split('?')[1]) || ''));
      desenharMenu(rotaAtual.menu, typeof rotaAtual.sub === 'function' ? rotaAtual.sub(q) : rotaAtual.sub);
    }
  } catch { /* silencioso */ }
  clearTimeout(estado.timer);
  estado.timer = setTimeout(atualizarContadores, 60_000);
}

const ICONE_NOTIF = { acesso: 'key', cliente: 'userplus', consulta: 'inbox', contato: 'mail', anuncio: 'home', imovel: 'building' };
export const iconeNotif = t => ICONE_NOTIF[t] || 'bell';

async function abrirNotificacoes() {
  const pop = $('#pop-notif');
  if (!pop.hidden) return fecharPops();
  fecharPops();
  pop.hidden = false;
  pop.innerHTML = `<div class="pop__head"><h4>Notificações</h4><button class="btn btn--quiet btn--xs" data-acao="ler-todas">Marcar todas como lidas</button></div><div class="pop__list"><div class="loading-state"><span class="spinner"></span></div></div>`;
  try {
    const r = await get('/notificacoes?por_pagina=8');
    pop.querySelector('.pop__list').innerHTML = r.itens.length ? `<ul class="feed">${r.itens.map(n => `
      <li class="${n.lida ? '' : 'is-unread'}"><a class="feed__link" href="${esc(n.link || '#/notificacoes')}" data-notif="${n.id}">
        <span class="kpi__ic">${ic(iconeNotif(n.tipo))}</span>
        <span class="feed__main"><b>${esc(n.titulo)}</b><small>${esc(n.mensagem || '')}</small></span>
        <span class="feed__time">${n.lida ? '' : '<span class="dot"></span>'}${relativo(n.criado_em)}</span></a></li>`).join('')}</ul>`
      : '<div class="empty-state"><h3>Tudo em dia</h3><p>Novos contatos e consultas do site aparecem aqui.</p></div>';
    pop.insertAdjacentHTML('beforeend', '<div class="pop__foot"><a class="link" href="#/notificacoes">Ver todas as notificações</a></div>');
  } catch (e) {
    pop.querySelector('.pop__list').innerHTML = `<div class="empty-state"><p>${esc(e.message)}</p></div>`;
  }
}

function fecharPops() { $$('.pop').forEach(p => { p.hidden = true; }); }

function minhaSenha() {
  const m = modal({
    titulo: 'Alterar minha senha',
    corpo: `<form id="f-senha" novalidate>
      <label class="field"><span>Senha atual</span><input type="password" name="atual" autocomplete="current-password" required></label>
      <label class="field"><span>Nova senha</span><input type="password" name="nova" autocomplete="new-password" required minlength="8"><small class="hint">Mínimo de 8 caracteres, com letras e números.</small></label>
      <label class="field"><span>Repita a nova senha</span><input type="password" name="repete" autocomplete="new-password" required></label>
    </form>`,
    rodape: '<button class="btn btn--ghost" data-fechar>Cancelar</button><button class="btn btn--dark" form="f-senha">Salvar nova senha</button>'
  });
  const f = $('#f-senha', m.el);
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const d = lerForm(f);
    if (d.nova !== d.repete) return mostrarErros(f, { message: 'As senhas não conferem.', campos: { repete: 'Digite a mesma senha nos dois campos.' } });
    await comBotao(m.el.querySelector('[form=f-senha]'), async () => {
      try {
        await post('/auth/minha-senha', { atual: d.atual, nova: d.nova });
        toast('Senha alterada. Outras sessões abertas foram encerradas.');
        m.fechar();
      } catch (err) { mostrarErros(f, err); }
    });
  });
}

/* ---------- Eventos globais ---------- */
document.addEventListener('click', async e => {
  const t = e.target;
  if (t.closest('#sino')) { e.preventDefault(); return abrirNotificacoes(); }
  if (t.closest('#usuario-btn')) { const p = $('#pop-usuario'); const aberto = !p.hidden; fecharPops(); p.hidden = aberto; return; }
  const acao = t.closest('[data-acao]')?.dataset.acao;
  if (acao === 'abrir-menu') $('#shell').classList.add('menu-open');
  if (acao === 'fechar-menu') $('#shell').classList.remove('menu-open');
  if (acao === 'minha-senha') { fecharPops(); minhaSenha(); }
  if (acao === 'recarregar') rotear();
  if (acao === 'ler-todas') {
    await post('/notificacoes/lidas').catch(() => {});
    fecharPops(); atualizarContadores(); toast('Notificações marcadas como lidas.');
  }
  const notif = t.closest('[data-notif]');
  if (notif) { post(`/notificacoes/${notif.dataset.notif}/lida`).then(atualizarContadores).catch(() => {}); fecharPops(); }
  if (!t.closest('.rel')) fecharPops();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') { fecharPops(); $('#shell')?.classList.remove('menu-open'); } });

definirAoExpirar(() => {
  if (!estado.usuario) return;
  estado.usuario = null;
  clearTimeout(estado.timer);
  toast('Sua sessão expirou. Entre novamente.', 'erro');
  telaLogin(location.hash);
});

export function aposLogin(usuario, destino) {
  estado.usuario = usuario;
  $('#app').innerHTML = '';
  if (location.hash === destino) rotear(); else location.hash = destino || '#/';
}

window.addEventListener('hashchange', rotear);
rotear();
