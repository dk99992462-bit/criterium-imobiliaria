(function () {
  const C = window.CRITERIUM;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const page = document.body.dataset.page;

  /* ---------- Ícones (linha, 1.5px) ---------- */
  const ICONS = {
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    'arrow-l': '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    area: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    bed: '<path d="M3 18v-6.5A2.5 2.5 0 0 1 5.5 9h13a2.5 2.5 0 0 1 2.5 2.5V18M3 15h18M3 18v2M21 18v2M6 9V6.5A1.5 1.5 0 0 1 7.5 5h9A1.5 1.5 0 0 1 18 6.5V9"/>',
    bath: '<path d="M4 12h16v2a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5v-2zM6 12V6a2 2 0 0 1 3.6-1.2M7 19l-1 2M17 19l1 2"/>',
    car: '<path d="M5 16V11l2-5h10l2 5v5M5 16h14M5 16v2M19 16v2M3 11h18M7.5 13.5h.01M16.5 13.5h.01"/>',
    suite: '<path d="M4 20V8l8-4 8 4v12M9 20v-6h6v6"/>',
    pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h10"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3M14 9l2 2"/>',
    home: '<path d="M3 11 12 4l9 7M5 10v10h14V10"/>',
    shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3z"/><path d="m9 12 2 2 4-4"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    check: '<path d="m5 12 5 5L20 7"/>',
    expand: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
    filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    fb: '<path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v6h4v-6h3l1-4h-4V8z"/>',
    linkedin: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 10v7M8 7v.01M12 17v-4a2 2 0 0 1 4 0v4M12 10v7"/>',
    yt: '<rect x="2.5" y="5.5" width="19" height="13" rx="4"/><path d="m10 9.5 5 2.5-5 2.5z"/>',
    insta: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".6" fill="currentColor"/>',
    wa: '<path fill="currentColor" stroke="none" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2c-1.6 0-3.1-.4-4.4-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2c0 1.3.9 2.6 1.1 2.8.1.2 1.9 2.9 4.6 4 1.7.7 2.4.8 3.2.6.5-.1 1.5-.6 1.8-1.2.2-.6.2-1.1.1-1.2l-.4-.3z"/>'
  };
  const sprite = '<svg width="0" height="0" style="position:absolute" aria-hidden="true">' +
    Object.entries(ICONS).map(([k, v]) => `<symbol id="i-${k}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${v}</symbol>`).join('') + '</svg>';
  document.body.insertAdjacentHTML('afterbegin', sprite);
  const ic = (n, cls = '') => `<svg class="ic ${cls}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  window.ic = ic;

  /* ---------- Utilidades ---------- */
  const brl = v => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
  const wa = (msg = 'Olá! Vim pelo site da Criterium e gostaria de atendimento.') => `https://wa.me/${C.whatsapp}?text=${encodeURIComponent(msg)}`;
  window.waLink = wa;
  const label = f => f === 'venda' ? 'Venda' : 'Locação';

  /* ---------- Header ---------- */
  const nav = [
    ['index.html', 'Home', 'home'],
    ['imoveis.html', 'Imóveis', 'imoveis'],
    ['sobre.html', 'Sobre nós', 'sobre'],
    ['contato.html', 'Fale conosco', 'contato']
  ];
  const navActive = page === 'imovel' ? 'imoveis' : page;
  const header = `
  <header class="hdr" id="hdr">
    <div class="hdr__in wrap">
      <a href="index.html" class="hdr__logo" aria-label="Criterium Imobiliária — página inicial"><img src="${C.logo}" alt="Criterium Imobiliária" width="400" height="119"></a>
      <nav class="hdr__nav" aria-label="Principal">
        ${nav.map(([h, t, k]) => `<a href="${h}" ${k === navActive ? 'aria-current="page"' : ''}>${t}</a>`).join('')}
      </nav>
      <div class="hdr__actions">
        <a class="hdr__client" href="area-do-cliente.html" ${page === 'cliente' ? 'aria-current="page"' : ''}>${ic('user')}<span>Área do cliente</span></a>
        <a class="btn btn--light btn--sm" href="${wa()}" target="_blank" rel="noopener">${ic('wa')}<span>WhatsApp</span></a>
        <button class="hdr__burger" aria-label="Abrir menu" aria-expanded="false" aria-controls="drawer">${ic('menu')}</button>
      </div>
    </div>
  </header>
  <div class="drawer" id="drawer" aria-hidden="true">
    <div class="drawer__top wrap">
      <img src="${C.logo}" alt="" class="drawer__logo" width="400" height="119" loading="lazy">
      <button class="drawer__close" aria-label="Fechar menu">${ic('close')}</button>
    </div>
    <nav class="drawer__nav wrap">
      ${nav.map(([h, t], i) => `<a href="${h}"><span>0${i + 1}</span>${t}</a>`).join('')}
      <a href="area-do-cliente.html"><span>05</span>Área do cliente</a>
    </nav>
    <div class="drawer__foot wrap">
      <a class="btn btn--light" href="${wa()}" target="_blank" rel="noopener">${ic('wa')} Chamar no WhatsApp</a>
      <p>${C.phone}<br>${C.emailVendas}</p>
    </div>
  </div>`;
  document.body.insertAdjacentHTML('afterbegin', header);

  const hdr = $('#hdr');
  const onScroll = () => hdr.classList.toggle('is-solid', window.scrollY > 40);
  onScroll(); window.addEventListener('scroll', onScroll, { passive: true });

  const drawer = $('#drawer'), burger = $('.hdr__burger');
  const toggleDrawer = open => {
    drawer.classList.toggle('is-open', open);
    drawer.setAttribute('aria-hidden', !open);
    burger.setAttribute('aria-expanded', open);
    document.documentElement.classList.toggle('no-scroll', open);
  };
  burger.addEventListener('click', () => toggleDrawer(true));
  $('.drawer__close').addEventListener('click', () => toggleDrawer(false));
  document.addEventListener('keydown', e => e.key === 'Escape' && toggleDrawer(false));

  /* ---------- Footer + WhatsApp flutuante ---------- */
  const footer = `
  <footer class="ftr">
    <div class="wrap">
      <div class="ftr__top">
        <div class="ftr__brand">
          <img src="${C.logo}" alt="Criterium Imobiliária" class="ftr__logo" width="400" height="119" loading="lazy">
          <p>${C.slogan || 'Há mais de 40 anos conectando pessoas a novas possibilidades no mercado imobiliário.'}</p>
          <div class="ftr__social">
            ${[['instagram', 'insta', 'Instagram'], ['facebook', 'fb', 'Facebook'], ['linkedin', 'linkedin', 'LinkedIn'], ['youtube', 'yt', 'YouTube']]
              .filter(([k]) => C[k]).map(([k, i, n]) => `<a href="${C[k]}" target="_blank" rel="noopener" aria-label="${n}">${ic(i)}</a>`).join('')}
            <a href="${wa()}" target="_blank" rel="noopener" aria-label="WhatsApp">${ic('wa')}</a>
          </div>
        </div>
        <div class="ftr__col">
          <h2>Navegação</h2>
          <a href="index.html">Home</a><a href="imoveis.html">Imóveis</a><a href="sobre.html">Sobre nós</a><a href="contato.html">Fale conosco</a><a href="area-do-cliente.html">Área do cliente</a>
        </div>
        <div class="ftr__col">
          <h2>Contato</h2>
          <a href="${C.phoneHref}">${C.phone}</a>
          <a href="mailto:${C.emailVendas}">${C.emailVendas}</a>
          ${C.emailLocacao ? `<a href="mailto:${C.emailLocacao}">${C.emailLocacao}</a>` : ''}
        </div>
        <div class="ftr__col">
          <h2>Endereço</h2>
          <p>${C.addressStreet || ''}<br>${C.addressDistrict ? C.addressDistrict + ', ' : ''}${C.addressCity || 'São Paulo'} — ${C.addressUf || 'SP'}${C.cep ? '<br>CEP ' + C.cep : ''}</p>
          <p class="ftr__muted">${C.hours}</p>
        </div>
      </div>
      <div class="ftr__bottom">
        <span>© ${new Date().getFullYear()} ${C.nome || 'Criterium Imobiliária'}. Todos os direitos reservados.</span>
        <span>CRECI: ${C.creci}</span>
      </div>
    </div>
  </footer>
  <a class="wa-float" href="${wa()}" target="_blank" rel="noopener" aria-label="Falar pelo WhatsApp">${ic('wa')}<span>Fale conosco</span></a>`;
  document.body.insertAdjacentHTML('beforeend', footer);

  /* ---------- API ---------- */
  const API = C.api || '/api/public';
  const getJSON = async url => {
    const r = await fetch(API + url, { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
    if (!r.ok) throw Object.assign(new Error('Falha ao carregar'), { status: r.status });
    return r.json();
  };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const preco = v => (v ? brl(v) : 'Sob consulta');
  const STATUS_TAG = { reservado: 'Reservado', vendido: 'Vendido', alugado: 'Alugado' };
  const plural = (n, s, p) => `${n} ${n === 1 ? s : p}`;
  const loading = txt => `<div class="loading" role="status"><span class="loading__dot"></span>${txt}</div>`;
  const falhou = `<div class="empty"><h3>Não foi possível carregar os imóveis.</h3><p>Verifique sua conexão e tente de novo, ou fale com a nossa equipe pelo WhatsApp.</p><div class="empty__cta"><button type="button" class="btn btn--ghost" data-recarregar>Tentar de novo</button><a class="btn btn--dark" href="${wa('Olá! Gostaria de ver os imóveis disponíveis.')}" target="_blank" rel="noopener">${ic('wa')} Falar com um especialista</a></div></div>`;
  document.addEventListener('click', e => { if (e.target.closest('[data-recarregar]')) location.reload(); });

  /* ---------- Card de imóvel ---------- */
  const card = im => {
    const url = `imovel.html?id=${encodeURIComponent(im.id)}`;
    const esp3 = page === 'imoveis'
      ? `${ic('bath')}<span>${plural(im.banheiros, 'banh.', 'banh.')}</span>`
      : `${ic('suite')}<span>${plural(im.suites, 'suíte', 'suítes')}</span>`;
    return `
    <article class="card reveal">
      <a href="${url}" class="card__media">
        ${im.foto ? `<img src="${esc(im.foto)}" alt="${esc(im.titulo)}" width="720" height="540" loading="lazy" decoding="async">` : ''}
        <span class="tag">${label(im.finalidade)}</span>
        ${STATUS_TAG[im.status] ? `<span class="tag tag--status">${STATUS_TAG[im.status]}</span>` : ''}
        <span class="card__code">Cód. ${esc(im.id)}</span>
      </a>
      <div class="card__body">
        <p class="card__loc">${ic('pin')} ${esc(im.bairro)}${im.bairro ? ', ' : ''}${esc(im.cidade.replace(/ — [A-Z]{2}$/, ''))}</p>
        <h3 class="card__title"><a href="${url}">${esc(im.titulo)}</a></h3>
        <ul class="specs">
          <li>${ic('area')}<span>${im.area ? `${im.area} m²` : '—'}</span></li>
          <li>${ic('bed')}<span>${im.quartos} qto${im.quartos === 1 ? '' : 's'}</span></li>
          <li>${esp3}</li>
          <li>${ic('car')}<span>${plural(im.vagas, 'vaga', 'vagas')}</span></li>
        </ul>
        <div class="card__foot">
          <div><small>${im.finalidade === 'venda' ? 'Valor de venda' : 'Aluguel'}</small><strong>${preco(im.preco)}</strong></div>
          <a href="${url}" class="link-arrow">Conhecer imóvel ${ic('arrow')}</a>
        </div>
      </div>
    </article>`;
  };

  /* ---------- Home ---------- */
  if (page === 'home') {
    const grid = $('#destaques');
    grid.innerHTML = loading('Carregando imóveis…');
    (async () => {
      try {
        let { itens } = await getJSON('/imoveis?destaque=1&por_pagina=8');
        if (!itens.length) ({ itens } = await getJSON('/imoveis?por_pagina=4'));
        grid.innerHTML = itens.length ? itens.map(card).join('')
          : `<div class="empty"><h3>Novas oportunidades em breve.</h3><p>Fale com a nossa equipe e conte o que você procura.</p><div class="empty__cta"><a class="btn btn--dark" href="${wa('Olá! Procuro um imóvel. Podem me ajudar?')}" target="_blank" rel="noopener">${ic('wa')} Falar com um especialista</a></div></div>`;
        observe();
      } catch { grid.innerHTML = falhou; }
    })();
    getJSON('/filtros').then(f => {
      const sel = $('#busca-bairro');
      f.bairros.forEach(b => sel.insertAdjacentHTML('beforeend', `<option>${esc(b)}</option>`));
      const tipo = $('.search select[name=tipo]');
      if (tipo && f.tipos.length) {
        tipo.innerHTML = '<option value="">Todos os tipos</option>' + f.tipos.map(t => `<option>${esc(t)}</option>`).join('');
      }
    }).catch(() => {});
    $$('[data-seg] input').forEach(r => r.addEventListener('change', () => {
      $$('[data-seg] label').forEach(l => l.classList.toggle('is-on', l.querySelector('input').checked));
    }));
  }

  /* ---------- Catálogo ---------- */
  if (page === 'imoveis') {
    const form = $('#filtros');
    const grid = $('#resultados');
    const mais = $('#mais');
    const fill = (name, values) => {
      const s = form.elements[name];
      values.forEach(v => s.insertAdjacentHTML('beforeend', `<option>${esc(v)}</option>`));
    };
    let pagina = 1, total = 0, carregados = 0, pedido = 0;

    const params = () => {
      const f = Object.fromEntries(new FormData(form));
      const p = new URLSearchParams();
      for (const [k, v] of Object.entries(f)) if (v && !(k === 'finalidade' && v === 'todos')) p.set(k, String(v).trim());
      p.set('ordem', $('#ordem').value);
      return p;
    };

    const render = async (acrescentar = false) => {
      const meu = ++pedido;
      pagina = acrescentar ? pagina + 1 : 1;
      const p = params();
      p.set('pagina', pagina);
      p.set('por_pagina', 12);
      if (!acrescentar) { grid.innerHTML = loading('Buscando imóveis…'); mais.hidden = true; }
      else mais.disabled = true;
      // URL compartilhável com os filtros atuais
      const url = new URLSearchParams(p); url.delete('pagina'); url.delete('por_pagina'); if (url.get('ordem') === 'recentes') url.delete('ordem');
      history.replaceState(null, '', url.toString() ? `?${url}` : location.pathname);
      try {
        const r = await getJSON(`/imoveis?${p}`);
        if (meu !== pedido) return;
        total = r.total;
        carregados = acrescentar ? carregados + r.itens.length : r.itens.length;
        $('#total').textContent = total === 1 ? '1 imóvel encontrado' : `${total} imóveis encontrados`;
        if (!total) {
          grid.innerHTML = `<div class="empty"><h3>Nenhum imóvel com esses filtros.</h3><p>Ajuste a busca ou fale com a nossa equipe — muitas oportunidades chegam antes de serem anunciadas.</p><div class="empty__cta"><button type="button" class="btn btn--ghost" id="limpar2">Limpar filtros</button><a class="btn btn--dark" href="${wa('Olá! Procuro um imóvel e não encontrei no site. Podem me ajudar?')}" target="_blank" rel="noopener">${ic('wa')} Falar com um especialista</a></div></div>`;
          $('#limpar2')?.addEventListener('click', clear);
        } else if (acrescentar) grid.insertAdjacentHTML('beforeend', r.itens.map(card).join(''));
        else grid.innerHTML = r.itens.map(card).join('');
        mais.hidden = carregados >= total;
        mais.disabled = false;
        observe();
      } catch {
        if (meu !== pedido) return;
        $('#total').textContent = '';
        grid.innerHTML = falhou;
      }
    };
    const clear = () => { form.reset(); render(); };

    // pré-preenche a partir da busca da home ou de um link compartilhado
    const qs = new URLSearchParams(location.search);
    getJSON('/filtros').then(f => {
      fill('regiao', f.regioes); fill('bairro', f.bairros); fill('tipo', f.tipos);
    }).catch(() => {}).finally(() => {
      qs.forEach((v, k) => {
        const el = form.elements[k];
        if (!el || k === 'finalidade' || k === 'quartos') return;
        if (el.tagName === 'SELECT' && ![...el.options].some(o => (o.value || o.text) === v)) el.insertAdjacentHTML('beforeend', `<option>${esc(v)}</option>`);
        el.value = v;
      });
      for (const k of ['finalidade', 'quartos']) {
        if (qs.has(k)) { const r = form.querySelector(`[name=${k}][value="${CSS.escape(qs.get(k))}"]`); if (r) r.checked = true; }
      }
      if (qs.get('ordem')) $('#ordem').value = qs.get('ordem');
      render();
    });

    form.addEventListener('submit', e => { e.preventDefault(); render(); document.body.classList.remove('filters-open'); $('#resultados').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    $('#limpar').addEventListener('click', clear);
    $('#ordem').addEventListener('change', () => render());
    $$('.seg input', form).forEach(r => r.addEventListener('change', () => render()));
    mais.addEventListener('click', () => render(true));
    $('#abrir-filtros').addEventListener('click', () => document.body.classList.add('filters-open'));
    $('#fechar-filtros').addEventListener('click', () => document.body.classList.remove('filters-open'));
  }

  /* ---------- Página do imóvel ---------- */
  if (page === 'imovel') {
    const id = new URLSearchParams(location.search).get('id');
    const box = $('#imovel');
    box.innerHTML = `<div class="wrap">${loading('Carregando imóvel…')}</div>`;
    const naoEncontrado = () => {
      document.title = 'Imóvel não encontrado — Criterium Imobiliária';
      box.innerHTML = `<div class="wrap"><div class="empty empty--page"><h1 class="h-display">Este imóvel não está mais disponível.</h1><p>Ele pode ter sido vendido, alugado ou retirado do site. Veja outras oportunidades ou fale com a nossa equipe.</p><div class="empty__cta"><a href="imoveis.html" class="btn btn--dark">Ver imóveis disponíveis</a><a class="btn btn--ghost" href="${wa('Olá! Procuro um imóvel. Podem me ajudar?')}" target="_blank" rel="noopener">${ic('wa')} Falar com um especialista</a></div></div></div>`;
    };
    (async () => {
      let im;
      try {
        if (!id) return naoEncontrado();
        im = await getJSON(`/imoveis/${encodeURIComponent(id)}`);
      } catch (e) {
        if (e.status === 404) return naoEncontrado();
        box.innerHTML = `<div class="wrap">${falhou}</div>`;
        return;
      }
      renderImovel(im);
      try {
        let { itens } = await getJSON(`/imoveis?excluir=${encodeURIComponent(im.id)}&finalidade=${im.finalidade}&por_pagina=3`);
        if (itens.length < 3) ({ itens } = await getJSON(`/imoveis?excluir=${encodeURIComponent(im.id)}&por_pagina=3`));
        $('#outros').innerHTML = itens.map(card).join('');
        if (!itens.length) $('#outros').closest('section').hidden = true;
        observe();
      } catch { $('#outros').closest('section').hidden = true; }
    })();

    function renderImovel(im) {
      document.title = `${im.titulo} — Criterium Imobiliária`;
      const desc = document.querySelector('meta[name=description]');
      if (desc && im.resumo) desc.content = im.resumo;
      const msg = `Olá! Tenho interesse no imóvel "${im.titulo}" (código ${im.id}). Podemos conversar?`;
      const local = im.endereco ? `${esc(im.endereco)}, ${esc(im.bairro)} — ${esc(im.cidade)}` : `${esc(im.bairro)} — ${esc(im.cidade)}`;
      const mapQ = encodeURIComponent(`${im.endereco ? im.endereco + ', ' : ''}${im.bairro}, ${im.cidade.replace(' — ', ', ')}`);
      const fotos = im.fotos.length ? im.fotos : [];
      const sim = b => (b ? 'Sim' : 'Não');
      const info = [
        ['Código do imóvel', esc(im.id)],
        ['Tipo', esc(im.tipo)],
        ['Finalidade', label(im.finalidade)],
        ['Condomínio', im.condominio ? brl(im.condominio) + '/mês' : 'Não se aplica'],
        ['IPTU', im.iptu ? brl(im.iptu) + (im.finalidade === 'locacao' ? '/mês' : '/ano') : 'Consulte'],
        im.areaTotal ? ['Área total', `${im.areaTotal} m²`] : null,
        ['Mobiliado', sim(im.mobiliado)],
        im.finalidade === 'venda' ? ['Aceita financiamento', sim(im.aceitaFinanciamento)] : null,
        im.finalidade === 'venda' ? ['Aceita permuta', sim(im.aceitaPermuta)] : null
      ].filter(Boolean);

      box.innerHTML = `
      <div class="wrap">
        ${im.previa ? `<p class="preview-bar">${ic('shield')} Pré-visualização do painel — este imóvel não está visível no site.</p>` : ''}
        <nav class="crumbs" aria-label="Você está em"><a href="index.html">Home</a><span>/</span><a href="imoveis.html">Imóveis</a><span>/</span><span>Cód. ${esc(im.id)}</span></nav>
        <div class="pd-head">
          <div>
            <span class="tag tag--outline">${label(im.finalidade)} · ${esc(im.tipo)}</span>
            ${STATUS_TAG[im.status] ? `<span class="tag tag--status tag--inline">${STATUS_TAG[im.status]}</span>` : ''}
            <h1 class="h-display pd-title">${esc(im.titulo)}</h1>
            <p class="pd-loc">${ic('pin')} ${local}</p>
          </div>
          <p class="pd-lead">Conheça todos os detalhes deste imóvel e descubra as possibilidades que ele oferece para o seu próximo momento.</p>
        </div>
        ${fotos.length ? `<div class="gallery">
          ${fotos.slice(0, 5).map((f, i) => `<button class="gallery__item ${i === 0 ? 'is-main' : ''}" data-idx="${i}" aria-label="Ampliar foto ${i + 1}">${i
            ? `<img src="${esc(im.fotosCard[i] || f)}" alt="${esc(im.titulo)} — foto ${i + 1}" width="720" height="540" loading="lazy" decoding="async">`
            : `<img src="${esc(f)}" srcset="${esc(im.fotosCard[0] || f)} 720w, ${esc(f)} 1600w" sizes="(max-width: 980px) 100vw, 60vw" alt="${esc(im.titulo)} — foto 1" width="1600" height="1200" fetchpriority="high">`}</button>`).join('')}
          <button class="gallery__all btn btn--light btn--sm" data-idx="0">${ic('expand')} Ver ${fotos.length === 1 ? 'a foto' : `as ${fotos.length} fotos`}</button>
        </div>` : ''}
        <div class="pd-grid">
          <div class="pd-main">
            <ul class="pd-specs">
              <li>${ic('area')}<strong>${im.area ? im.area + ' m²' : '—'}</strong><span>Área</span></li>
              <li>${ic('bed')}<strong>${im.quartos}</strong><span>Quartos</span></li>
              <li>${ic('suite')}<strong>${im.suites}</strong><span>Suítes</span></li>
              <li>${ic('bath')}<strong>${im.banheiros}</strong><span>Banheiros</span></li>
              <li>${ic('car')}<strong>${im.vagas}</strong><span>Vagas</span></li>
            </ul>
            <section class="pd-sec">
              <h2 class="h-sec">Sobre o imóvel</h2>
              ${im.resumo ? `<p class="pd-resumo">${esc(im.resumo)}</p>` : ''}
              ${im.descricao.map(p => `<p>${esc(p)}</p>`).join('')}
            </section>
            ${im.comodidades.length ? `<section class="pd-sec">
              <h2 class="h-sec">Características</h2>
              <ul class="amen">${im.comodidades.map(c => `<li>${ic('check')}${esc(c)}</li>`).join('')}</ul>
            </section>` : ''}
            <section class="pd-sec">
              <h2 class="h-sec">Localização</h2>
              <p class="pd-loc">${ic('pin')} ${local}${im.regiao ? ` · Região: ${esc(im.regiao)}` : ''}</p>
              ${im.endereco ? '' : '<p class="pd-note">Endereço completo informado no atendimento.</p>'}
              <div class="map"><iframe title="Mapa da localização do imóvel" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://maps.google.com/maps?q=${mapQ}&z=${im.endereco ? 15 : 14}&output=embed"></iframe></div>
            </section>
            <section class="pd-sec">
              <h2 class="h-sec">Informações adicionais</h2>
              <dl class="info">${info.map(([t, d]) => `<div><dt>${t}</dt><dd>${d}</dd></div>`).join('')}</dl>
            </section>
          </div>
          <aside class="pd-aside">
            <div class="price-box">
              <small>${im.finalidade === 'venda' ? 'Valor de venda' : 'Valor do aluguel'}</small>
              <strong class="price-box__v">${preco(im.preco)}</strong>
              ${im.condominio ? `<p class="price-box__c">Condomínio ${brl(im.condominio)}/mês</p>` : ''}
              <p class="price-box__code">Código ${esc(im.id)}</p>
              <a href="#interesse" class="btn btn--dark btn--block">Tenho interesse neste imóvel</a>
              <a href="${wa(msg)}" target="_blank" rel="noopener" class="btn btn--wa btn--block">${ic('wa')} Falar pelo WhatsApp</a>
              <p class="price-box__note">Atendimento: ${esc(C.hours || 'segunda a sexta, das 9h às 18h')}.</p>
            </div>
          </aside>
        </div>
        <section class="interest" id="interesse">
          <div>
            <h2 class="h-display">Gostou deste imóvel?</h2>
            <p>Deixe seu contato e um especialista da Criterium retorna com todas as informações e horários para visita.</p>
          </div>
          <form class="form js-form" data-tipo="interesse" data-imovel="${esc(im.id)}" novalidate>
            <div class="form__row">
              <label class="field"><span>Nome completo</span><input name="nome" required minlength="3" maxlength="120" autocomplete="name"></label>
              <label class="field"><span>Telefone / WhatsApp</span><input name="telefone" type="tel" required autocomplete="tel" placeholder="(11) 90000-0000"></label>
            </div>
            <div class="form__row">
              <label class="field"><span>E-mail</span><input name="email" type="email" required autocomplete="email"></label>
              <label class="field"><span>Melhor horário para contato</span><select name="melhor_horario"><option>Qualquer horário</option><option>Manhã (9h às 12h)</option><option>Tarde (12h às 18h)</option></select></label>
            </div>
            <label class="field"><span>Mensagem</span><textarea name="mensagem" rows="3" maxlength="2000">Olá! Tenho interesse no imóvel código ${esc(im.id)}.</textarea></label>
            <button class="btn btn--dark">Tenho interesse neste imóvel ${ic('arrow')}</button>
            <p class="form__ok" role="status" hidden>${ic('check')} Recebemos sua mensagem. Em breve, nossa equipe entrará em contato com você.</p>
          </form>
        </section>
      </div>`;
      prepararForms(box);

      /* Lightbox */
      if (fotos.length) {
        const lb = $('#lightbox'), lbImg = $('#lb-img'), lbCount = $('#lb-count');
        let idx = 0;
        const show = i => { idx = (i + fotos.length) % fotos.length; lbImg.src = fotos[idx]; lbImg.alt = `${im.titulo} — foto ${idx + 1}`; lbCount.textContent = `${idx + 1} / ${fotos.length}`; };
        const open = i => { show(i); lb.hidden = false; document.documentElement.classList.add('no-scroll'); $('#lb-close').focus(); };
        const close = () => { lb.hidden = true; document.documentElement.classList.remove('no-scroll'); };
        $$('[data-idx]', box).forEach(b => b.addEventListener('click', () => open(+b.dataset.idx)));
        $('#lb-prev').addEventListener('click', () => show(idx - 1));
        $('#lb-next').addEventListener('click', () => show(idx + 1));
        $('#lb-close').addEventListener('click', close);
        lb.addEventListener('click', e => e.target === lb && close());
        document.addEventListener('keydown', e => { if (lb.hidden) return; if (e.key === 'Escape') close(); if (e.key === 'ArrowLeft') show(idx - 1); if (e.key === 'ArrowRight') show(idx + 1); });
      }

      // dados estruturados (SEO)
      const ld = document.createElement('script'); ld.type = 'application/ld+json';
      ld.textContent = JSON.stringify({ '@context': 'https://schema.org', '@type': 'RealEstateListing', name: im.titulo, description: [im.resumo, ...im.descricao].filter(Boolean).join(' '), image: fotos.slice(0, 5).map(f => new URL(f, location.href).href), offers: im.preco ? { '@type': 'Offer', price: im.preco, priceCurrency: 'BRL' } : undefined, address: { '@type': 'PostalAddress', streetAddress: im.endereco || undefined, addressLocality: im.cidade.split(' — ')[0], addressRegion: im.cidade.split(' — ')[1] || 'SP', addressCountry: 'BR' } });
      document.head.appendChild(ld);
      observe();
    }
  }

  /* ---------- Links dinâmicos de WhatsApp / contato ---------- */
  $$('[data-wa]').forEach(a => { a.href = wa(a.dataset.wa || undefined); a.target = '_blank'; a.rel = 'noopener'; });
  $$('[data-area-cliente]').forEach(a => { a.href = C.areaCliente; a.target = '_blank'; a.rel = 'noopener'; });
  $$('[data-tel]').forEach(a => { a.href = C.phoneHref; a.textContent = C.phone; });
  $$('[data-email]').forEach(a => { const v = C[a.dataset.email]; if (v) { a.href = 'mailto:' + v; a.textContent = v; } else a.closest('.channel')?.remove(); });
  $$('[data-endereco]').forEach(el => { el.textContent = C.address; });
  $$('[data-horario]').forEach(el => { el.textContent = C.hours; });

  /* ---------- Modal "Anuncie seu imóvel" ---------- */
  document.body.insertAdjacentHTML('beforeend', `
  <dialog class="modal" id="anuncie" aria-labelledby="anuncie-t">
    <button type="button" class="modal__close" data-fechar aria-label="Fechar">${ic('close')}</button>
    <h2 id="anuncie-t" class="h-display">Anuncie seu imóvel com a Criterium.</h2>
    <p class="modal__lead">Conte um pouco sobre o imóvel. Um especialista retorna para combinar a avaliação.</p>
    <form class="form js-form" data-tipo="anuncio" novalidate>
      <div class="seg seg--form" role="radiogroup" aria-label="O que você deseja">
        <label><input type="radio" name="finalidade_anuncio" value="vender" checked><span>Quero vender</span></label>
        <label><input type="radio" name="finalidade_anuncio" value="alugar"><span>Quero alugar</span></label>
      </div>
      <div class="form__row">
        <label class="field"><span>Nome completo</span><input name="nome" required minlength="3" maxlength="120" autocomplete="name"></label>
        <label class="field"><span>Telefone / WhatsApp</span><input name="telefone" type="tel" required autocomplete="tel" placeholder="(11) 90000-0000"></label>
      </div>
      <label class="field"><span>E-mail</span><input name="email" type="email" required autocomplete="email"></label>
      <div class="form__row">
        <label class="field"><span>Tipo do imóvel</span><select name="tipo_imovel"><option value="">Selecione</option><option>Apartamento</option><option>Casa</option><option>Sobrado</option><option>Comercial</option><option>Terreno</option><option>Outro</option></select></label>
        <label class="field"><span>Bairro</span><input name="bairro" maxlength="80"></label>
      </div>
      <label class="field"><span>Mensagem (opcional)</span><textarea name="mensagem" rows="3" maxlength="2000"></textarea></label>
      <button class="btn btn--dark">Enviar ${ic('arrow')}</button>
      <p class="form__ok" role="status" hidden>${ic('check')} Recebemos seus dados. Em breve, um especialista entra em contato.</p>
      <p class="modal__alt">Prefere conversar agora? <a href="${wa('Olá! Tenho um imóvel e gostaria de anunciar com a Criterium.')}" target="_blank" rel="noopener">Chame no WhatsApp</a>.</p>
    </form>
  </dialog>`);
  const modal = $('#anuncie');
  $$('[data-anuncie]').forEach(b => b.addEventListener('click', e => { e.preventDefault(); modal.showModal(); }));
  modal.addEventListener('click', e => { if (e.target === modal || e.target.closest('[data-fechar]')) modal.close(); });

  /* ---------- Formulários → API (/api/public/contato) ---------- */
  function prepararForms(raiz = document) {
    $$('.js-form:not([data-pronto])', raiz).forEach(f => {
      f.dataset.pronto = '1';
      f.dataset.t = Date.now();
      f.setAttribute('novalidate', '');
      // campo isca anti-robô (invisível para pessoas)
      f.insertAdjacentHTML('afterbegin', '<label class="hp" aria-hidden="true">Site<input name="site" tabindex="-1" autocomplete="off"></label>');
      f.insertAdjacentHTML('beforeend', '<p class="form__err" role="alert" hidden></p>');
      f.addEventListener('submit', e => enviar(e, f));
      f.addEventListener('input', e => { e.target.closest('.field')?.classList.remove('is-invalid'); });
    });
  }
  const MSG = { nome: 'Informe seu nome completo.', email: 'Informe um e-mail válido.', telefone: 'Informe um telefone com DDD.', assunto: 'Escolha um assunto.', mensagem: 'Escreva sua mensagem.' };

  async function enviar(e, f) {
    e.preventDefault();
    const btn = f.querySelector('button:not([type=button])');
    const ok = f.querySelector('.form__ok');
    const err = f.querySelector('.form__err');
    ok.hidden = true; err.hidden = true;
    $$('.field', f).forEach(x => x.classList.remove('is-invalid'));
    $$('.field__msg', f).forEach(x => x.remove());

    const marcar = (nome, msg) => {
      const campo = f.elements[nome]?.closest?.('.field');
      if (!campo) return;
      campo.classList.add('is-invalid');
      campo.insertAdjacentHTML('beforeend', `<small class="field__msg">${esc(msg)}</small>`);
    };
    // validação no navegador (o servidor valida de novo)
    let invalido = null;
    $$('input, select, textarea', f).forEach(el => {
      if (!el.name || el.name === 'site') return;
      let bad = !el.checkValidity();
      if (el.name === 'telefone' && el.value.replace(/\D/g, '').length < 10) bad = true;
      if (bad) { marcar(el.name, MSG[el.name] || 'Confira este campo.'); invalido = invalido || el; }
    });
    if (invalido) { invalido.focus(); return; }

    const dados = Object.fromEntries(new FormData(f));
    dados.tipo = f.dataset.tipo || 'contato';
    if (f.dataset.imovel) dados.imovel = f.dataset.imovel;
    dados._t = Number(f.dataset.t);
    dados.pagina = location.pathname + location.search;
    btn.disabled = true;
    btn.classList.add('is-loading');
    try {
      const r = await fetch(API + '/contato', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dados) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        if (j.campos) Object.entries(j.campos).forEach(([k, v]) => marcar(k, v));
        throw new Error(j.erro || 'Não foi possível enviar agora.');
      }
      f.reset();
      f.dataset.t = Date.now();
      ok.hidden = false;
      ok.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (x) {
      err.innerHTML = `${esc(x.message)} Se preferir, <a href="${wa()}" target="_blank" rel="noopener">fale pelo WhatsApp</a>.`;
      err.hidden = false;
    } finally {
      btn.disabled = false;
      btn.classList.remove('is-loading');
    }
  }
  prepararForms();

  /* ---------- Revelação ao rolar ---------- */
  var io; // var: observe() pode ser chamado antes desta linha (catálogo)
  function observe() {
    if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) { $$('.reveal').forEach(el => el.classList.add('is-in')); return; }
    io = io || new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
    $$('.reveal:not(.is-in)').forEach(el => io.observe(el));
  }
  observe();
})();
