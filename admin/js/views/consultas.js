/* Consultas — formulários recebidos pelo site */
import { get, post, patch, del, baixar } from '../api.js';
import {
  $, $$, esc, ic, dataHora, relativo, carregando, vazio, falha, paginador, badgeConsulta, badgeCliente, ROT, toast, confirmar,
  atrasar, trocarQuery, lerForm, comBotao, linkWhats, modal, num
} from '../ui.js';
import { estado, definirTitulo, atualizarContadores } from '../app.js';

const STATUS = Object.keys(ROT.statusConsulta);
const TITULOS = { pendente: 'Consultas pendentes', em_atendimento: 'Em atendimento' };

export async function telaConsultas(_m, q) {
  const tela = $('#tela');
  definirTitulo(TITULOS[q.status] || 'Consultas');
  const f = { busca: '', status: '', tipo: '', imovel: '', de: '', ate: '', pagina: 1, ...q };
  let status = f.status;

  tela.innerHTML = `
    <div class="page-head">
      <div><h1>${TITULOS[status] || 'Consultas'}</h1><p>Formulários de interesse, contato e anúncio enviados pelo site.</p></div>
      <div class="page-head__actions"><button class="btn btn--ghost" id="exportar">${ic('download')} Exportar planilha</button></div>
    </div>
    <div class="card">
      <div class="chips-status" id="chips"></div>
      <form class="toolbar" id="filtros" autocomplete="off">
        <label class="search"><span class="sr-only">Buscar</span>${ic('search')}<input name="busca" placeholder="Buscar por nome, telefone, e-mail ou código do imóvel" value="${esc(f.busca)}"></label>
        <select name="tipo" aria-label="Tipo"><option value="">Todos os formulários</option>${Object.entries(ROT.tipoConsulta).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
        <select name="imovel" aria-label="Imóvel"><option value="">Qualquer imóvel</option></select>
        <input type="date" name="de" value="${esc(f.de)}" aria-label="De">
        <input type="date" name="ate" value="${esc(f.ate)}" aria-label="Até">
        <button type="button" class="btn btn--quiet btn--sm" id="limpar">Limpar</button>
      </form>
      <div id="lista">${carregando('Carregando consultas…')}</div>
    </div>`;
  const form = $('#filtros');
  form.elements.tipo.value = f.tipo;
  get('/imoveis?por_pagina=100&ordem=titulo').then(r => { form.elements.imovel.insertAdjacentHTML('beforeend', r.itens.map(i => `<option value="${i.id}">${esc(i.codigo)} — ${esc(i.titulo.slice(0, 40))}</option>`).join('')); form.elements.imovel.value = f.imovel; }).catch(() => {});

  let contagem = {};
  const chips = () => {
    const total = STATUS.filter(s => s !== 'arquivado').reduce((s, k) => s + (contagem[k] || 0), 0);
    $('#chips').innerHTML = `<button type="button" class="chip ${!status ? 'is-on' : ''}" data-st="">Abertas <small>${num(total)}</small></button>` +
      STATUS.map(k => `<button type="button" class="chip ${status === k ? 'is-on' : ''}" data-st="${k}">${ROT.statusConsulta[k]} <small>${num(contagem[k] || 0)}</small></button>`).join('') +
      `<button type="button" class="chip ${status === 'todas' ? 'is-on' : ''}" data-st="todas">Todas</button>`;
  };
  chips();
  $('#chips').addEventListener('click', e => {
    const b = e.target.closest('[data-st]'); if (!b) return;
    status = b.dataset.st; chips(); definirTitulo(TITULOS[status] || 'Consultas'); $('.page-head h1').textContent = TITULOS[status] || 'Consultas'; carregar(1);
  });

  async function carregar(pagina = 1) {
    const fl = { ...lerForm(form), status, pagina };
    trocarQuery({ ...fl, pagina: pagina > 1 ? pagina : '' });
    const lista = $('#lista');
    lista.innerHTML = carregando('Carregando consultas…');
    let r;
    try { r = await get('/consultas?' + new URLSearchParams(Object.entries(fl).filter(([, v]) => v))); }
    catch (e) { lista.innerHTML = falha(e.message); return; }
    contagem = r.contagem; chips();
    if (!r.itens.length) {
      lista.innerHTML = status === 'pendente'
        ? vazio({ icone: 'check', titulo: 'Nenhuma consulta pendente', texto: 'Tudo respondido por aqui. Novas consultas do site aparecem automaticamente.' })
        : vazio({ icone: 'inbox', titulo: 'Nenhuma consulta encontrada', texto: 'Quando um visitante preencher o formulário de interesse, de contato ou de anúncio no site, a consulta aparece aqui.' });
      return;
    }
    lista.innerHTML = `<div class="table-wrap"><table class="table">
      <thead><tr><th>Interessado</th><th>Imóvel / assunto</th><th class="hide-sm">Mensagem</th><th class="hide-sm">Recebida</th><th>Status</th><th class="t-actions"></th></tr></thead>
      <tbody>${r.itens.map(k => {
        const w = linkWhats(k.telefone, msgWhats(k));
        return `<tr class="${k.status === 'pendente' ? 'is-unread' : ''}">
          <td><div class="t-main"><a href="#/consultas/${k.id}">${esc(k.nome)}</a></div><div class="t-sub">${esc(k.telefone || '')}</div></td>
          <td>${k.imovel_codigo ? `<div class="t-main clamp">${esc(k.imovel_titulo || '')}</div><div class="t-sub"><span class="code">${esc(k.imovel_codigo)}</span></div>` : `<div>${ROT.tipoConsulta[k.tipo]}</div><div class="t-sub clamp">${esc(k.assunto || '')}</div>`}</td>
          <td class="hide-sm"><div class="clamp t-sub">${esc(k.mensagem || '—')}</div></td>
          <td class="hide-sm nowrap"><div>${dataHora(k.criado_em)}</div><div class="t-sub">${relativo(k.criado_em)}</div></td>
          <td>${badgeConsulta(k.status)}</td>
          <td class="t-actions">${w ? `<a class="btn btn--wa btn--xs" href="${w}" target="_blank" rel="noopener" data-responder="${k.id}" data-st="${k.status}" aria-label="Responder ${esc(k.nome)} pelo WhatsApp">${ic('wa')}<span class="hide-sm">Responder</span></a>` : ''}<a class="btn btn--ghost btn--xs" href="#/consultas/${k.id}">Abrir</a></td>
        </tr>`;
      }).join('')}</tbody></table></div>${paginador(r)}`;
    $$('[data-pagina]', lista).forEach(b => b.addEventListener('click', () => carregar(+b.dataset.pagina)));
    $$('[data-responder]', lista).forEach(a => a.addEventListener('click', () => {
      if (a.dataset.st === 'pendente') patch(`/consultas/${a.dataset.responder}`, { status: 'em_atendimento' }).then(() => { atualizarContadores(); setTimeout(() => carregar(pagina), 800); }).catch(() => {});
    }));
  }

  $('#limpar').addEventListener('click', () => { form.reset(); status = ''; chips(); carregar(1); });
  form.addEventListener('change', e => { if (e.target.name !== 'busca') carregar(1); });
  form.elements.busca.addEventListener('input', atrasar(() => carregar(1)));
  form.addEventListener('submit', e => { e.preventDefault(); carregar(1); });
  $('#exportar').addEventListener('click', e => comBotao(e.currentTarget, async () => {
    try { await baixar('/consultas/exportar.csv?' + new URLSearchParams(Object.entries({ ...lerForm(form), status }).filter(([, v]) => v)), 'consultas.csv'); toast('Planilha gerada.'); }
    catch (err) { toast(err.message, 'erro'); }
  }));
  carregar(+f.pagina || 1);
}

const msgWhats = k => {
  const nome = k.nome.split(' ')[0];
  if (k.imovel_codigo) return `Olá, ${nome}! Aqui é da Criterium Imobiliária. Recebemos seu interesse no imóvel ${k.imovel_codigo} (${k.imovel_titulo}). Podemos conversar?`;
  if (k.tipo === 'anuncio') return `Olá, ${nome}! Aqui é da Criterium Imobiliária. Recebemos seu contato sobre anunciar seu imóvel. Podemos conversar?`;
  return `Olá, ${nome}! Aqui é da Criterium Imobiliária. Recebemos sua mensagem pelo site.`;
};

export async function telaConsulta(id) {
  const tela = $('#tela');
  tela.innerHTML = carregando();
  const [k, eq] = await Promise.all([get(`/consultas/${id}`), get('/equipe')]);
  definirTitulo('Consulta', k.nome);
  const admin = estado.usuario.papel === 'admin';
  const w = linkWhats(k.telefone, msgWhats(k));
  const extras = k.dados || {};

  tela.innerHTML = `
    <a href="#/consultas" class="back">${ic('back')} Consultas</a>
    <div class="page-head">
      <div><h1>${esc(k.nome)}</h1><p>${ROT.tipoConsulta[k.tipo]} · recebida em ${dataHora(k.criado_em)} ${badgeConsulta(k.status)}</p></div>
      <div class="page-head__actions">
        ${w ? `<a class="btn btn--wa" href="${w}" target="_blank" rel="noopener" id="responder">${ic('wa')} Responder pelo WhatsApp</a>` : ''}
        ${k.email ? `<a class="btn btn--ghost" href="mailto:${esc(k.email)}?subject=${encodeURIComponent('Criterium Imobiliária — ' + (k.imovel_codigo ? 'Imóvel ' + k.imovel_codigo : 'seu contato'))}">${ic('mail')} E-mail</a>` : ''}
        ${admin ? `<button class="btn btn--quiet btn--icon" id="excluir" title="Excluir consulta" aria-label="Excluir consulta">${ic('trash')}</button>` : ''}
      </div>
    </div>
    <div class="grid grid--main">
      <div class="stack">
        <section class="card"><div class="card__head"><h2>Mensagem</h2></div><div class="card__body">
          ${k.imovel_codigo ? `<div class="flex mb"><span class="kpi__ic">${ic('building')}</span><div><div class="label">${esc(k.imovel_titulo || '')}</div><div class="small muted">Código ${esc(k.imovel_codigo)} ${k.imovel_id ? `· <a class="link" href="#/imoveis/${k.imovel_id}">abrir no painel</a> · <a class="link" href="/imovel.html?id=${encodeURIComponent(k.imovel_codigo)}" target="_blank" rel="noopener">ver no site</a>` : '· imóvel excluído'}</div></div></div>` : ''}
          ${k.assunto ? `<p class="mb"><b class="label">Assunto:</b> ${esc(k.assunto)}</p>` : ''}
          <div class="msg">${esc(k.mensagem || 'Sem mensagem.')}</div>
          ${k.tipo === 'anuncio' ? `<dl class="dl dl--2 mt"><div><dt>Deseja</dt><dd>${extras.finalidade === 'alugar' ? 'Alugar' : 'Vender'}</dd></div><div><dt>Tipo do imóvel</dt><dd>${esc(extras.tipo || '—')}</dd></div><div><dt>Bairro</dt><dd>${esc(extras.bairro || '—')}</dd></div></dl>` : ''}
          ${k.pagina ? `<p class="small muted mt">Enviada pela página <a class="link" href="${esc(k.pagina)}" target="_blank" rel="noopener">${esc(k.pagina)}</a></p>` : ''}
        </div></section>

        <section class="card"><div class="card__head"><h2>Atendimento</h2></div><div class="card__body">
          <form id="f-consulta">
            <div class="row">
              <label class="field"><span>Status</span><select name="status">${STATUS.map(s => `<option value="${s}" ${s === k.status ? 'selected' : ''}>${ROT.statusConsulta[s]}</option>`).join('')}</select></label>
              <label class="field"><span>Responsável</span><select name="responsavel_id"><option value="">Ninguém</option>${eq.map(u => `<option value="${u.id}" ${u.id === k.responsavel_id ? 'selected' : ''}>${esc(u.nome)}</option>`).join('')}</select></label>
            </div>
            <label class="field"><span>Observações internas</span><textarea name="observacoes" rows="4" maxlength="4000" placeholder="Anotações da equipe sobre esta consulta">${esc(k.observacoes || '')}</textarea></label>
            <div class="flex"><button class="btn btn--dark">${ic('check')} Salvar atendimento</button></div>
          </form>
        </div></section>

        ${k.outras.length ? `<section class="card"><div class="card__head"><h2>Outras consultas desta pessoa</h2></div>
          <ul class="feed">${k.outras.map(o => `<li><a class="feed__link" href="#/consultas/${o.id}"><span class="feed__main"><b>${o.imovel_codigo ? `${esc(o.imovel_codigo)} — ${esc(o.imovel_titulo || '')}` : ROT.tipoConsulta[o.tipo]}</b><small>${dataHora(o.criado_em)}</small></span>${badgeConsulta(o.status)}</a></li>`).join('')}</ul></section>` : ''}
      </div>
      <aside class="stack">
        <section class="card"><div class="card__head"><h2>Contato</h2></div><div class="card__body">
          <dl class="dl">
            <div><dt>Nome</dt><dd>${esc(k.nome)}</dd></div>
            <div><dt>Telefone / WhatsApp</dt><dd>${esc(k.telefone || '—')}</dd></div>
            <div><dt>E-mail</dt><dd>${k.email ? `<a class="link" href="mailto:${esc(k.email)}">${esc(k.email)}</a>` : '—'}</dd></div>
            <div><dt>Melhor horário</dt><dd>${esc(k.melhor_horario || 'Não informado')}</dd></div>
          </dl>
        </div></section>
        <section class="card"><div class="card__head"><h2>Cliente vinculado</h2></div><div class="card__body">
          ${k.cliente_id ? `<div class="flex between"><div><a class="link label" href="#/clientes/${k.cliente_id}">${esc(k.cliente_nome)}</a><div class="mt">${badgeCliente(k.cliente_status)}</div></div></div>
            <button class="btn btn--quiet btn--sm mt" id="vincular">${ic('link')} Vincular a outro cliente</button>`
          : `<p class="muted mb">Esta consulta não está ligada a um cadastro.</p>
            ${k.sugestoes.length ? `<p class="small mb">Possível cliente: ${k.sugestoes.map(s => `<a class="link" href="#/clientes/${s.id}">${esc(s.nome)}</a>`).join(', ')}</p>` : ''}
            <div class="flex"><button class="btn btn--dark btn--sm" id="criar-cliente">${ic('userplus')} Criar cliente</button><button class="btn btn--ghost btn--sm" id="vincular">${ic('link')} Vincular a existente</button></div>`}
          <p class="small muted mt">Consultas com o mesmo e-mail ou telefone entram automaticamente no mesmo cadastro.</p>
        </div></section>
      </aside>
    </div>`;

  const f = $('#f-consulta');
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const d = lerForm(f);
    d.responsavel_id = d.responsavel_id ? Number(d.responsavel_id) : null;
    await comBotao(f.querySelector('button'), async () => {
      try { await patch(`/consultas/${id}`, d); toast('Atendimento salvo.'); atualizarContadores(); telaConsulta(id); }
      catch (err) { toast(err.message, 'erro'); }
    });
  });
  $('#responder')?.addEventListener('click', () => {
    if (k.status === 'pendente') patch(`/consultas/${id}`, { status: 'em_atendimento' }).then(() => { atualizarContadores(); setTimeout(() => telaConsulta(id), 600); }).catch(() => {});
  });
  $('#criar-cliente')?.addEventListener('click', async e => comBotao(e.currentTarget, async () => {
    try { const r = await post(`/consultas/${id}/cliente`); toast('Cliente criado a partir da consulta.'); location.hash = `#/clientes/${r.cliente_id}`; }
    catch (err) { toast(err.message, 'erro'); }
  }));
  $('#vincular')?.addEventListener('click', () => vincular(id, k));
  $('#excluir')?.addEventListener('click', async () => {
    if (!(await confirmar({ titulo: 'Excluir consulta?', texto: 'A consulta será apagada. Prefira <b>Arquivar</b> se quiser manter o histórico. Esta ação não pode ser desfeita.', botao: 'Excluir consulta' }))) return;
    try { await del(`/consultas/${id}`); toast('Consulta excluída.'); atualizarContadores(); location.hash = '#/consultas'; } catch (err) { toast(err.message, 'erro'); }
  });
}

function vincular(id, k) {
  const m = modal({
    titulo: 'Vincular a um cliente',
    corpo: `<p class="mb">Busque o cadastro da pessoa por nome, telefone ou e-mail.</p>
      <label class="search field">${ic('search')}<input id="busca-cli" placeholder="Nome, telefone ou e-mail" value="${esc(k.nome.split(' ')[0])}"></label>
      <div id="res-cli"></div>`
  });
  const buscar = atrasar(async () => {
    const termo = $('#busca-cli', m.el).value.trim();
    const box = $('#res-cli', m.el);
    if (termo.length < 2) { box.innerHTML = ''; return; }
    box.innerHTML = carregando();
    try {
      const r = await get('/clientes?por_pagina=8&busca=' + encodeURIComponent(termo));
      box.innerHTML = r.itens.length ? `<ul class="feed">${r.itens.filter(c => c.id !== k.cliente_id).map(c => `<li><span class="feed__main"><b>${esc(c.nome)}</b><small>${esc([c.telefone, c.email].filter(Boolean).join(' · '))}</small></span><button class="btn btn--dark btn--xs" data-cli="${c.id}">Vincular</button></li>`).join('')}</ul>` : '<p class="muted">Nenhum cliente encontrado.</p>';
    } catch (err) { box.innerHTML = `<p class="muted">${esc(err.message)}</p>`; }
  }, 300);
  $('#busca-cli', m.el).addEventListener('input', buscar);
  buscar();
  m.el.addEventListener('click', async e => {
    const b = e.target.closest('[data-cli]'); if (!b) return;
    try { await patch(`/consultas/${id}/cliente`, { cliente_id: Number(b.dataset.cli) }); toast('Consulta vinculada ao cliente.'); m.fechar(); telaConsulta(id); }
    catch (err) { toast(err.message, 'erro'); }
  });
}
