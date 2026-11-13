/* Utilitários de interface do painel */

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];

/* Escapa texto para HTML (todo dado vindo da API passa por aqui) */
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- Ícones (traço 1.5px, mesmo estilo do site) ---------- */
const P = {
  dashboard: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  building: '<path d="M3 21h18M5 21V8l7-5 7 5v13M9 21v-5h6v5M9 11h.01M15 11h.01"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>',
  inbox: '<path d="M3 13h5l1.5 3h5L16 13h5M5 5h14l2 8v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-6z"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  usercog: '<circle cx="10" cy="8" r="4"/><path d="M3 21a7 7 0 0 1 10-6.3M18 15v1.5M18 21v1.5M15 18h-1.5M22.5 18H21"/><circle cx="18" cy="18" r="2"/>',
  logout: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/>',
  starfill: '<path fill="currentColor" d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
  download: '<path d="M12 4v12M7 11l5 5 5-5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  check: '<path d="m5 12 5 5L20 7"/>',
  phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  wa: '<path fill="currentColor" stroke="none" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2c-1.6 0-3.1-.4-4.4-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2c0 1.3.9 2.6 1.1 2.8.1.2 1.9 2.9 4.6 4 1.7.7 2.4.8 3.2.6.5-.1 1.5-.6 1.8-1.2.2-.6.2-1.1.1-1.2l-.4-.3z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h10"/>',
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  note: '<path d="M5 3h10l4 4v14H5zM14 3v5h5M8 13h8M8 17h5"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  userplus: '<circle cx="10" cy="8" r="4"/><path d="M3 21a7 7 0 0 1 14 0M19 8v6M16 11h6"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3M14 9l2 2"/>',
  home: '<path d="M3 11 12 4l9 7M5 10v10h14V10"/>',
  tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
  activity: '<path d="M3 12h4l3 8 4-16 3 8h4"/>',
  grip: '<circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/>',
  shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3z"/><path d="m9 12 2 2 4-4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  alert: '<path d="M12 3 2 20h20zM12 10v4M12 17h.01"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.9-3M4 4v4h4M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4"/>'
};
export const ic = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ''}</svg>`;

/* ---------- Formatadores ---------- */
const fmtBRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const fmtNum = new Intl.NumberFormat('pt-BR');
export const brl = v => (v === null || v === undefined || v === '' ? '—' : fmtBRL.format(v));
export const num = v => fmtNum.format(v || 0);
const TZ = { timeZone: 'America/Sao_Paulo' };
export const data = d => (d ? new Date(d).toLocaleDateString('pt-BR', TZ) : '—');
export const dataHora = d => (d ? new Date(d).toLocaleString('pt-BR', { ...TZ, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
export function relativo(d) {
  if (!d) return '—';
  const s = (Date.now() - new Date(d).getTime()) / 1000;
  if (s < 60) return 'agora';
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
  if (s < 86400 * 2) return 'ontem';
  if (s < 86400 * 7) return `há ${Math.floor(s / 86400)} dias`;
  return data(d);
}
export const iniciais = n => String(n || '?').trim().split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase();
export const soDigitos = t => String(t || '').replace(/\D/g, '');
export function linkWhats(tel, msg = '') {
  let d = soDigitos(tel);
  if (!d) return null;
  if (d.length <= 11) d = '55' + d;
  return `https://wa.me/${d}${msg ? '?text=' + encodeURIComponent(msg) : ''}`;
}
export const plural = (n, s, p) => `${num(n)} ${n === 1 ? s : p}`;

/* ---------- Dicionários de rótulos ---------- */
export const ROT = {
  statusImovel: { disponivel: 'Disponível', reservado: 'Reservado', vendido: 'Vendido', alugado: 'Alugado', inativo: 'Inativo' },
  corImovel: { disponivel: 'ok', reservado: 'warn', vendido: 'info', alugado: 'info', inativo: 'muted' },
  finalidade: { venda: 'Venda', locacao: 'Locação' },
  statusCliente: { novo: 'Novo contato', primeiro_atendimento: 'Primeiro atendimento', em_negociacao: 'Em negociação', visita_agendada: 'Visita agendada', proposta_enviada: 'Proposta enviada', fechado: 'Negócio fechado', nao_interessado: 'Não interessado' },
  corCliente: { novo: 'accent', primeiro_atendimento: 'info', em_negociacao: 'warn', visita_agendada: 'warn', proposta_enviada: 'warn', fechado: 'ok', nao_interessado: 'muted' },
  origem: { site_interesse: 'Site — interesse em imóvel', site_contato: 'Site — fale conosco', site_anuncio: 'Site — anunciar imóvel', manual: 'Cadastro manual', whatsapp: 'WhatsApp', telefone: 'Telefone', indicacao: 'Indicação', portal: 'Portal imobiliário', outro: 'Outro' },
  finCliente: { compra: 'Compra', locacao: 'Locação', vender: 'Quer vender', anunciar_locacao: 'Quer alugar seu imóvel' },
  statusConsulta: { pendente: 'Pendente', em_atendimento: 'Em atendimento', respondido: 'Respondido', convertido: 'Convertido', arquivado: 'Arquivado' },
  corConsulta: { pendente: 'danger', em_atendimento: 'warn', respondido: 'info', convertido: 'ok', arquivado: 'muted' },
  tipoConsulta: { interesse: 'Interesse em imóvel', contato: 'Fale conosco', anuncio: 'Anunciar imóvel' },
  canal: { whatsapp: 'WhatsApp', telefone: 'Telefone', email: 'E-mail', presencial: 'Presencial', outro: 'Outro' },
  papel: { admin: 'Administrador', atendente: 'Atendente' }
};
export const badge = (texto, cor = '') => `<span class="badge ${cor ? 'badge--' + cor : ''}">${esc(texto)}</span>`;
export const badgeImovel = s => badge(ROT.statusImovel[s] || s, ROT.corImovel[s]);
export const badgeCliente = s => badge(ROT.statusCliente[s] || s, ROT.corCliente[s]);
export const badgeConsulta = s => badge(ROT.statusConsulta[s] || s, ROT.corConsulta[s]);

/* ---------- Estados de tela ---------- */
export const carregando = (txt = 'Carregando…') => `<div class="loading-state"><span class="spinner"></span>${esc(txt)}</div>`;
export const vazio = ({ icone = 'inbox', titulo, texto = '', acao = '' }) =>
  `<div class="empty-state">${ic(icone)}<h3>${esc(titulo)}</h3>${texto ? `<p>${texto}</p>` : ''}${acao}</div>`;
export const falha = (msg, tentar = true) =>
  `<div class="empty-state">${ic('alert')}<h3>Não foi possível carregar.</h3><p>${esc(msg)}</p>${tentar ? `<button class="btn btn--ghost" data-acao="recarregar">${ic('refresh')} Tentar de novo</button>` : ''}</div>`;

/* ---------- Avisos rápidos (toast) ---------- */
export function toast(msg, tipo = 'ok') {
  const box = $('#toasts');
  const el = document.createElement('div');
  el.className = `toast ${tipo === 'erro' ? 'toast--erro' : ''}`;
  el.setAttribute('role', tipo === 'erro' ? 'alert' : 'status');
  el.innerHTML = `${ic(tipo === 'erro' ? 'alert' : 'check')}<span>${esc(msg)}</span>`;
  box.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .3s'; }, tipo === 'erro' ? 6000 : 3500);
  setTimeout(() => el.remove(), tipo === 'erro' ? 6400 : 3900);
}

/* ---------- Modal ---------- */
export function modal({ titulo, corpo, rodape = '', largo = false, aoAbrir }) {
  const d = document.createElement('dialog');
  d.className = `modal ${largo ? 'modal--wide' : ''}`;
  d.innerHTML = `<div class="modal__in">
    <div class="modal__head"><h3>${esc(titulo)}</h3><button type="button" class="btn btn--quiet btn--icon btn--sm" data-fechar aria-label="Fechar">${ic('close')}</button></div>
    <div class="modal__body">${corpo}</div>
    ${rodape ? `<div class="modal__foot">${rodape}</div>` : ''}
  </div>`;
  document.body.appendChild(d);
  const fechar = () => { d.close(); };
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', e => {
    if (e.target === d || e.target.closest('[data-fechar]')) fechar();
  });
  d.showModal();
  aoAbrir?.(d, fechar);
  return { el: d, fechar };
}

/* Confirmação antes de ações destrutivas */
export function confirmar({ titulo = 'Tem certeza?', texto, botao = 'Confirmar', perigo = true }) {
  return new Promise(ok => {
    let resp = false;
    const m = modal({
      titulo,
      corpo: `<p>${texto}</p>`,
      rodape: `<button class="btn btn--ghost" data-fechar>Cancelar</button><button class="btn ${perigo ? 'btn--danger' : 'btn--dark'}" data-sim>${esc(botao)}</button>`,
      aoAbrir: d => { d.querySelector('[data-sim]').focus(); }
    });
    m.el.querySelector('[data-sim]').addEventListener('click', () => { resp = true; m.fechar(); });
    m.el.addEventListener('close', () => ok(resp));
  });
}

/* ---------- Formulários ---------- */
export function lerForm(form) {
  const out = {};
  for (const el of form.elements) {
    if (!el.name || el.disabled) continue;
    if (el.type === 'checkbox') out[el.name] = el.checked;
    else if (el.type === 'radio') { if (el.checked) out[el.name] = el.value; }
    else out[el.name] = el.value;
  }
  return out;
}
export function limparErros(form) {
  $$('.is-invalid', form).forEach(x => x.classList.remove('is-invalid'));
  $$('.field__err', form).forEach(x => x.remove());
  $$('.alert--erro[data-form-erro]', form).forEach(x => x.remove());
}
export function mostrarErros(form, err) {
  limparErros(form);
  let primeiro = null;
  for (const [k, msg] of Object.entries(err.campos || {})) {
    const el = form.elements[k];
    const campo = (el?.closest ? el : el?.[0])?.closest?.('.field');
    if (!campo) continue;
    campo.classList.add('is-invalid');
    campo.insertAdjacentHTML('beforeend', `<small class="field__err">${esc(msg)}</small>`);
    primeiro = primeiro || campo;
  }
  if (primeiro) primeiro.scrollIntoView({ behavior: 'smooth', block: 'center' });
  toast(err.message, 'erro');
}
export async function comBotao(btn, fn) {
  btn.classList.add('is-loading');
  btn.disabled = true;
  try { return await fn(); } finally { btn.classList.remove('is-loading'); btn.disabled = false; }
}

/* ---------- Paginação ---------- */
export function paginador({ total, pagina, porPagina }) {
  if (!total) return '';
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  const de = (pagina - 1) * porPagina + 1;
  const ate = Math.min(total, pagina * porPagina);
  return `<div class="pager">
    <span>Mostrando ${num(de)}–${num(ate)} de ${num(total)}</span>
    ${paginas > 1 ? `<div class="pager__btns">
      <button class="btn btn--ghost btn--sm btn--icon" data-pagina="${pagina - 1}" ${pagina <= 1 ? 'disabled' : ''} aria-label="Página anterior">${ic('left')}</button>
      <span>Página ${pagina} de ${paginas}</span>
      <button class="btn btn--ghost btn--sm btn--icon" data-pagina="${pagina + 1}" ${pagina >= paginas ? 'disabled' : ''} aria-label="Próxima página">${ic('right')}</button>
    </div>` : ''}
  </div>`;
}

/* ---------- Gráfico de barras (SVG) ---------- */
export function graficoBarras(dados, { altura = 240, rotulo = d => d.rotulo, valor = d => d.valor, valor2, mostrarValores = true } = {}) {
  const W = 760, H = altura, padL = 34, padB = 28, padT = 16;
  const max = Math.max(1, ...dados.map(valor), ...(valor2 ? dados.map(valor2) : []));
  const passo = Math.max(1, Math.ceil(max / 4));
  const topo = passo * 4;
  const n = dados.length;
  const larg = (W - padL) / n;
  const barW = Math.max(4, Math.min(38, larg * (valor2 ? 0.34 : 0.6)));
  const y = v => padT + (H - padT - padB) * (1 - v / topo);
  const linhas = [0, 1, 2, 3, 4].map(i => {
    const v = passo * i;
    return `<line class="grid-line" x1="${padL}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text x="${padL - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  }).join('');
  const salto = n > 16 ? Math.ceil(n / 10) : 1;
  const barras = dados.map((d, i) => {
    const cx = padL + larg * i + larg / 2;
    const v = valor(d);
    const v2 = valor2 ? valor2(d) : null;
    const x1 = valor2 ? cx - barW - 1 : cx - barW / 2;
    let s = `<rect class="bar" x="${x1}" y="${y(v)}" width="${barW}" height="${Math.max(0, y(0) - y(v))}" rx="3"><title>${esc(rotulo(d, true))}: ${v}</title></rect>`;
    if (valor2) s += `<rect class="bar bar--alt" x="${cx + 1}" y="${y(v2)}" width="${barW}" height="${Math.max(0, y(0) - y(v2))}" rx="3"><title>${esc(rotulo(d, true))}: ${v2}</title></rect>`;
    if (mostrarValores && v && n <= 14 && !valor2) s += `<text class="val" x="${cx}" y="${y(v) - 6}" text-anchor="middle">${v}</text>`;
    if (i % salto === 0) s += `<text x="${cx}" y="${H - 8}" text-anchor="middle">${esc(rotulo(d))}</text>`;
    return s;
  }).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Gráfico de barras">${linhas}${barras}</svg>`;
}

/* Barras horizontais (ranking) — larguras aplicadas via JS por causa da CSP */
export function barrasH(itens, { rotulo, valor, sufixo = '' }) {
  const max = Math.max(1, ...itens.map(valor));
  return `<div class="hbars">${itens.map(i => `
    <div class="hbar"><span class="clamp">${rotulo(i)}</span><b>${num(valor(i))}${sufixo}</b>
    <div class="hbar__track"><div class="hbar__fill" data-w="${Math.round((valor(i) / max) * 100)}"></div></div></div>`).join('')}</div>`;
}
export function aplicarLarguras(raiz) {
  requestAnimationFrame(() => $$('[data-w]', raiz).forEach(el => { el.style.width = el.dataset.w + '%'; }));
}

/* Debounce para buscas */
export const atrasar = (fn, ms = 350) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

/* Lê ?a=b do hash (#/rota?a=b) */
export function query() {
  const i = location.hash.indexOf('?');
  return Object.fromEntries(new URLSearchParams(i >= 0 ? location.hash.slice(i + 1) : ''));
}
export function irPara(rota, params) {
  const qs = params ? new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined)).toString() : '';
  location.hash = rota + (qs ? '?' + qs : '');
}
/* Atualiza os filtros no hash sem recarregar a tela */
export function trocarQuery(params) {
  const base = location.hash.split('?')[0] || '#/';
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined && v !== false)).toString();
  history.replaceState(null, '', base + (qs ? '?' + qs : ''));
}
