/* Clientes (CRM) — lista, cadastro, detalhe, etapas, histórico e exportação */
import { get, post, put, patch, del, baixar } from '../api.js';
import {
  $, $$, esc, ic, brl, data, dataHora, relativo, carregando, vazio, falha, paginador, badgeCliente, badgeConsulta, ROT, toast, confirmar,
  atrasar, trocarQuery, lerForm, mostrarErros, comBotao, linkWhats, iniciais, num
} from '../ui.js';
import { estado, definirTitulo } from '../app.js';

const ETAPAS = Object.keys(ROT.statusCliente);
let equipeCache = null;
const equipe = async () => (equipeCache ||= await get('/equipe'));

export async function telaClientes(_m, q) {
  const tela = $('#tela');
  const novos = q.status === 'novo' && Object.keys(q).length === 1;
  definirTitulo(novos ? 'Novos clientes' : 'Clientes');
  const f = { busca: '', status: '', finalidade: '', origem: '', responsavel: '', de: '', ate: '', imovel: '', ordem: '', pagina: 1, ...q };

  tela.innerHTML = `
    <div class="page-head">
      <div><h1>${novos ? 'Novos clientes' : 'Clientes'}</h1><p>${novos ? 'Contatos que ainda não receberam o primeiro atendimento.' : 'Todos os contatos do site e cadastros feitos pela equipe.'}</p></div>
      <div class="page-head__actions">
        <button class="btn btn--ghost" id="exportar">${ic('download')} Exportar planilha</button>
        <a href="#/clientes/novo" class="btn btn--dark">${ic('userplus')} Novo cliente</a>
      </div>
    </div>
    <div class="card">
      <div class="chips-status" id="chips"></div>
      <form class="toolbar" id="filtros" autocomplete="off">
        <label class="search"><span class="sr-only">Buscar</span>${ic('search')}<input name="busca" placeholder="Buscar por nome, telefone ou e-mail" value="${esc(f.busca)}"></label>
        <select name="finalidade" aria-label="Finalidade"><option value="">Qualquer finalidade</option>${Object.entries(ROT.finCliente).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
        <select name="origem" aria-label="Origem"><option value="">Qualquer origem</option>${Object.entries(ROT.origem).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
        <select name="responsavel" aria-label="Responsável"><option value="">Qualquer responsável</option><option value="nenhum">Sem responsável</option></select>
        <select name="imovel" aria-label="Imóvel de interesse"><option value="">Qualquer imóvel</option></select>
        <label class="field" title="Cadastrado a partir de"><span class="sr-only">De</span><input type="date" name="de" value="${esc(f.de)}" aria-label="Cadastrado a partir de"></label>
        <label class="field" title="Cadastrado até"><span class="sr-only">Até</span><input type="date" name="ate" value="${esc(f.ate)}" aria-label="Cadastrado até"></label>
        <select name="ordem" aria-label="Ordenar"><option value="">Mais recentes</option><option value="contato">Último contato</option><option value="nome">Nome (A–Z)</option><option value="antigos">Mais antigos</option></select>
        <button type="button" class="btn btn--quiet btn--sm" id="limpar">Limpar</button>
      </form>
      <div id="lista">${carregando('Carregando clientes…')}</div>
    </div>`;

  const form = $('#filtros');
  let status = f.status;
  for (const k of ['finalidade', 'origem', 'ordem']) form.elements[k].value = f[k];
  equipe().then(u => { form.elements.responsavel.insertAdjacentHTML('beforeend', u.map(x => `<option value="${x.id}">${esc(x.nome)}</option>`).join('')); form.elements.responsavel.value = f.responsavel; }).catch(() => {});
  get('/imoveis?por_pagina=100&ordem=titulo').then(r => { form.elements.imovel.insertAdjacentHTML('beforeend', r.itens.map(i => `<option value="${i.id}">${esc(i.codigo)} — ${esc(i.titulo.slice(0, 40))}</option>`).join('')); form.elements.imovel.value = f.imovel; }).catch(() => {});

  const chips = () => {
    $('#chips').innerHTML = `<button type="button" class="chip ${!status ? 'is-on' : ''}" data-st="">Todos</button>` +
      ETAPAS.map(k => `<button type="button" class="chip ${status === k ? 'is-on' : ''}" data-st="${k}">${ROT.statusCliente[k]}</button>`).join('');
  };
  chips();
  $('#chips').addEventListener('click', e => { const b = e.target.closest('[data-st]'); if (b) { status = b.dataset.st; chips(); carregar(1); } });

  const ler = () => ({ ...lerForm(form), status });
  async function carregar(pagina = 1) {
    const fl = { ...ler(), pagina };
    trocarQuery({ ...fl, pagina: pagina > 1 ? pagina : '' });
    const lista = $('#lista');
    lista.innerHTML = carregando('Carregando clientes…');
    let r;
    try { r = await get('/clientes?' + new URLSearchParams(Object.entries(fl).filter(([, v]) => v))); }
    catch (e) { lista.innerHTML = falha(e.message); return; }
    const filtrando = Object.entries(fl).some(([k, v]) => v && !['pagina', 'ordem'].includes(k));
    if (!r.itens.length) {
      lista.innerHTML = filtrando
        ? vazio({ icone: 'search', titulo: 'Nenhum cliente encontrado', texto: 'Confira a busca ou limpe os filtros.' })
        : vazio({ icone: 'users', titulo: 'Nenhum cliente ainda', texto: 'Quem preencher um formulário do site entra aqui automaticamente. Você também pode cadastrar contatos recebidos por telefone ou WhatsApp.', acao: '<a href="#/clientes/novo" class="btn btn--dark">Cadastrar cliente</a>' });
      return;
    }
    lista.innerHTML = `<div class="table-wrap"><table class="table">
      <thead><tr><th>Cliente</th><th class="hide-sm">Contato</th><th>Etapa</th><th class="hide-sm">Interesse</th><th class="hide-sm">Responsável</th><th class="hide-sm">Cadastro</th><th class="t-actions"></th></tr></thead>
      <tbody>${r.itens.map(c => {
        const w = linkWhats(c.whatsapp || c.telefone, `Olá, ${c.nome.split(' ')[0]}! Aqui é da Criterium Imobiliária.`);
        return `<tr>
          <td><div class="cell-flex"><span class="avatar">${esc(iniciais(c.nome))}</span><div>
            <div class="t-main"><a href="#/clientes/${c.id}">${esc(c.nome)}</a></div>
            <div class="t-sub">${ROT.origem[c.origem]}${c.total_consultas ? ` · ${num(c.total_consultas)} consulta(s)` : ''}</div></div></div></td>
          <td class="hide-sm"><div>${esc(c.telefone || c.whatsapp || '—')}</div><div class="t-sub clamp">${esc(c.email || '')}</div></td>
          <td>${badgeCliente(c.status)}</td>
          <td class="hide-sm"><div>${ROT.finCliente[c.finalidade] || '—'}</div><div class="t-sub clamp">${c.imovel_codigo ? `${esc(c.imovel_codigo)} · ${esc(c.imovel_titulo)}` : esc(c.regiao_desejada || '')}</div></td>
          <td class="hide-sm">${esc(c.responsavel_nome || '—')}</td>
          <td class="hide-sm nowrap"><div>${data(c.criado_em)}</div><div class="t-sub">${c.ultimo_contato_em ? 'Contato ' + relativo(c.ultimo_contato_em) : ''}</div></td>
          <td class="t-actions">${w ? `<a class="btn btn--wa btn--xs" href="${w}" target="_blank" rel="noopener" aria-label="WhatsApp de ${esc(c.nome)}">${ic('wa')}<span class="hide-sm">WhatsApp</span></a>` : ''}<a class="btn btn--ghost btn--xs" href="#/clientes/${c.id}">Abrir</a></td>
        </tr>`;
      }).join('')}</tbody></table></div>${paginador(r)}`;
    $$('[data-pagina]', lista).forEach(b => b.addEventListener('click', () => carregar(+b.dataset.pagina)));
  }

  $('#limpar').addEventListener('click', () => { form.reset(); status = ''; chips(); carregar(1); });
  form.addEventListener('change', e => { if (e.target.name !== 'busca') carregar(1); });
  form.elements.busca.addEventListener('input', atrasar(() => carregar(1)));
  form.addEventListener('submit', e => { e.preventDefault(); carregar(1); });
  $('#exportar').addEventListener('click', e => comBotao(e.currentTarget, async () => {
    try { await baixar('/clientes/exportar.csv?' + new URLSearchParams(Object.entries(ler()).filter(([, v]) => v)), 'clientes.csv'); toast('Planilha gerada (abre no Excel).'); }
    catch (err) { toast(err.message, 'erro'); }
  }));
  carregar(+f.pagina || 1);
}

/* ---------- Formulário (novo / editar) ---------- */
async function formCliente(c, aoSalvar) {
  const [eq, ims] = await Promise.all([equipe(), get('/imoveis?por_pagina=100&ordem=titulo')]);
  const v = c || { origem: 'manual', status: 'novo' };
  const sel = (nome, opcoes, vazioTxt) => `<select name="${nome}">${vazioTxt !== undefined ? `<option value="">${vazioTxt}</option>` : ''}${Object.entries(opcoes).map(([k, t]) => `<option value="${k}" ${String(v[nome] ?? '') === String(k) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  return `<form id="f-cliente" novalidate autocomplete="off">
    <div class="form-sec">
      <h3>Dados de contato</h3><p>Informe pelo menos telefone ou e-mail. O sistema avisa se o contato já existir.</p>
      <label class="field"><span>Nome completo</span><input name="nome" required maxlength="160" value="${esc(v.nome || '')}"></label>
      <div class="row row--3">
        <label class="field"><span>Telefone</span><input name="telefone" type="tel" value="${esc(v.telefone || '')}" placeholder="(11) 90000-0000"></label>
        <label class="field"><span>WhatsApp <em>(se diferente)</em></span><input name="whatsapp" type="tel" value="${esc(v.whatsapp || '')}"></label>
        <label class="field"><span>E-mail</span><input name="email" type="email" value="${esc(v.email || '')}"></label>
      </div>
      <div class="row row--3">
        <label class="field"><span>Origem do contato</span>${sel('origem', ROT.origem)}</label>
        <label class="field"><span>Etapa do atendimento</span>${sel('status', ROT.statusCliente)}</label>
        <label class="field"><span>Responsável</span>${sel('responsavel_id', Object.fromEntries(eq.map(u => [u.id, u.nome])), 'Ninguém ainda')}</label>
      </div>
    </div>
    <div class="form-sec">
      <h3>O que o cliente procura</h3>
      <div class="row row--3">
        <label class="field"><span>Finalidade</span>${sel('finalidade', ROT.finCliente, 'Não informada')}</label>
        <label class="field"><span>Tipo de imóvel desejado</span><input name="tipo_desejado" maxlength="60" value="${esc(v.tipo_desejado || '')}" placeholder="Ex.: Apartamento"></label>
        <label class="field"><span>Bairro ou região</span><input name="regiao_desejada" maxlength="120" value="${esc(v.regiao_desejada || '')}"></label>
      </div>
      <div class="row row--4">
        <label class="field"><span>Preço mínimo</span><div class="prefix"><b>R$</b><input name="preco_min" inputmode="numeric" value="${v.preco_min ? Number(v.preco_min).toLocaleString('pt-BR') : ''}"></div></label>
        <label class="field"><span>Preço máximo</span><div class="prefix"><b>R$</b><input name="preco_max" inputmode="numeric" value="${v.preco_max ? Number(v.preco_max).toLocaleString('pt-BR') : ''}"></div></label>
        <label class="field"><span>Quartos</span><input name="quartos_desejados" type="number" min="0" max="20" value="${v.quartos_desejados ?? ''}"></label>
        <label class="field"><span>Imóvel de interesse</span>${sel('imovel_interesse_id', Object.fromEntries(ims.itens.map(i => [i.id, `${i.codigo} — ${i.titulo.slice(0, 40)}`])), 'Nenhum')}</label>
      </div>
      <label class="field"><span>Observações</span><textarea name="observacoes" rows="3" maxlength="4000">${esc(v.observacoes || '')}</textarea></label>
    </div>
  </form>`;
}

function lerCliente(form) {
  const d = lerForm(form);
  for (const k of ['preco_min', 'preco_max']) d[k] = d[k] ? Number(d[k].replace(/\D/g, '')) : null;
  for (const k of ['quartos_desejados', 'imovel_interesse_id', 'responsavel_id']) d[k] = d[k] === '' ? null : Number(d[k]);
  return d;
}

async function tratarDuplicado(form, err) {
  if (err.status === 409 && err.campos?._duplicado) {
    const ok = await confirmar({ titulo: 'Cliente já cadastrado', texto: `${esc(err.message)}<br><br>Deseja abrir o cadastro existente?`, botao: 'Abrir cadastro', perigo: false });
    if (ok) location.hash = `#/clientes/${err.campos._duplicado}`;
    return;
  }
  mostrarErros(form, err);
}

/* ---------- Detalhe do cliente ---------- */
export async function telaCliente(id) {
  const tela = $('#tela');
  tela.innerHTML = carregando();
  if (!id) {
    tela.innerHTML = `<a href="#/clientes" class="back">${ic('back')} Clientes</a>
      <div class="page-head"><div><h1>Novo cliente</h1><p>Cadastre contatos que chegaram por telefone, WhatsApp, indicação ou visita.</p></div></div>
      <div class="card">${await formCliente(null)}<div class="savebar"><a href="#/clientes" class="btn btn--ghost">Cancelar</a><button class="btn btn--dark" id="salvar">${ic('check')} Salvar cliente</button></div></div>`;
    const form = $('#f-cliente');
    const salvar = () => comBotao($('#salvar'), async () => {
      try { const r = await post('/clientes', lerCliente(form)); toast('Cliente cadastrado.'); location.hash = `#/clientes/${r.id}`; }
      catch (err) { tratarDuplicado(form, err); }
    });
    $('#salvar').addEventListener('click', salvar);
    form.addEventListener('submit', e => { e.preventDefault(); salvar(); });
    return;
  }

  const [c, eq] = await Promise.all([get(`/clientes/${id}`), equipe()]);
  definirTitulo('Cliente', c.nome);
  const admin = estado.usuario.papel === 'admin';
  const w = linkWhats(c.whatsapp || c.telefone, `Olá, ${c.nome.split(' ')[0]}! Aqui é da Criterium Imobiliária.`);
  const idx = ETAPAS.indexOf(c.status);
  const ICONE_H = { nota: 'note', contato: 'phone', status: 'activity', consulta: 'inbox', atribuicao: 'user', sistema: 'info' };
  const faixa = c.preco_min || c.preco_max ? `${c.preco_min ? brl(c.preco_min) : '—'} a ${c.preco_max ? brl(c.preco_max) : '—'}` : '—';

  tela.innerHTML = `
    <a href="#/clientes" class="back">${ic('back')} Clientes</a>
    <div class="page-head">
      <div class="profile"><span class="avatar avatar--lg">${esc(iniciais(c.nome))}</span>
        <div><h1>${esc(c.nome)}</h1><p>${ROT.origem[c.origem]} · cliente desde ${data(c.criado_em)}</p></div></div>
      <div class="page-head__actions">
        ${w ? `<a class="btn btn--wa" href="${w}" target="_blank" rel="noopener">${ic('wa')} WhatsApp</a>` : ''}
        ${c.telefone ? `<a class="btn btn--ghost" href="tel:${esc(c.telefone.replace(/[^\d+]/g, ''))}">${ic('phone')} Ligar</a>` : ''}
        ${c.email ? `<a class="btn btn--ghost" href="mailto:${esc(c.email)}">${ic('mail')} E-mail</a>` : ''}
        <button class="btn btn--ghost" id="editar">${ic('edit')} Editar</button>
        ${admin ? `<button class="btn btn--quiet btn--icon" id="excluir" title="Excluir cliente" aria-label="Excluir cliente">${ic('trash')}</button>` : ''}
      </div>
    </div>

    <div class="card mb"><div class="card__body">
      <div class="flex between mb"><b class="label">Etapa do atendimento</b><span class="muted small">Clique para mudar</span></div>
      <div class="stage" id="etapas">${ETAPAS.map((k, i) => `<button type="button" data-etapa="${k}" class="${k === c.status ? (k === 'nao_interessado' ? 'is-lost' : 'is-on') : (i < idx && c.status !== 'nao_interessado' && k !== 'nao_interessado' ? 'is-done' : '')}">${ROT.statusCliente[k]}</button>`).join('')}</div>
    </div></div>

    <div class="grid grid--main">
      <div class="stack">
        <section class="card">
          <div class="card__head"><h2>Histórico de atendimento</h2></div>
          <div class="card__body">
            <form class="note-form mb" id="f-nota">
              <div class="tabs" role="tablist"><button type="button" class="is-on" data-tipo="contato">Registrar contato</button><button type="button" data-tipo="nota">Observação interna</button></div>
              <div class="field"><textarea name="descricao" rows="3" maxlength="4000" placeholder="Ex.: Liguei e agendamos visita para sábado às 10h." aria-label="Descrição"></textarea></div>
              <div class="note-form__row">
                <select name="canal" class="input" aria-label="Canal">${Object.entries(ROT.canal).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
                <button class="btn btn--dark">${ic('plus')} Adicionar ao histórico</button>
              </div>
            </form>
            ${c.historico.length ? `<ul class="timeline">${c.historico.map(h => `
              <li><span class="tl__ic tl__ic--${h.tipo}">${ic(ICONE_H[h.tipo] || 'info')}</span>
                <p>${esc(h.descricao)}</p>
                <small>${dataHora(h.criado_em)}${h.usuario_nome ? ` · ${esc(h.usuario_nome)}` : ' · Site'}${h.canal ? ` · ${ROT.canal[h.canal]}` : ''}${h.tipo === 'nota' ? ' · Observação' : ''}
                ${h.consulta_id ? ` · <a class="link" href="#/consultas/${h.consulta_id}">ver consulta</a>` : ''}
                ${admin && ['nota', 'contato'].includes(h.tipo) ? ` · <button class="btn btn--quiet btn--xs" data-del-h="${h.id}">remover</button>` : ''}</small></li>`).join('')}</ul>`
            : '<p class="muted">Nenhum registro ainda.</p>'}
          </div>
        </section>

        <section class="card">
          <div class="card__head"><h2>Consultas deste cliente</h2><span class="muted small">${c.consultas.length} no total</span></div>
          ${c.consultas.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Data</th><th>Assunto</th><th>Status</th><th></th></tr></thead><tbody>
            ${c.consultas.map(k => `<tr><td class="nowrap">${dataHora(k.criado_em)}</td>
              <td><div class="t-main">${k.imovel_codigo ? `${esc(k.imovel_codigo)} — ${esc(k.imovel_titulo || '')}` : ROT.tipoConsulta[k.tipo]}</div><div class="t-sub clamp">${esc(k.mensagem || k.assunto || '')}</div></td>
              <td>${badgeConsulta(k.status)}</td><td class="t-actions"><a class="btn btn--ghost btn--xs" href="#/consultas/${k.id}">Abrir</a></td></tr>`).join('')}
            </tbody></table></div>` : '<div class="card__body muted">Nenhuma consulta pelo site.</div>'}
        </section>
      </div>

      <aside class="stack">
        <section class="card"><div class="card__head"><h2>Dados</h2></div><div class="card__body">
          <dl class="dl">
            <div><dt>Telefone</dt><dd>${esc(c.telefone || '—')}</dd></div>
            ${c.whatsapp && c.whatsapp !== c.telefone ? `<div><dt>WhatsApp</dt><dd>${esc(c.whatsapp)}</dd></div>` : ''}
            <div><dt>E-mail</dt><dd>${c.email ? `<a class="link" href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : '—'}</dd></div>
            <div><dt>Responsável</dt><dd><select class="input" id="resp" aria-label="Responsável"><option value="">Ninguém</option>${eq.map(u => `<option value="${u.id}" ${u.id === c.responsavel_id ? 'selected' : ''}>${esc(u.nome)}</option>`).join('')}</select></dd></div>
            <div><dt>Último contato</dt><dd>${c.ultimo_contato_em ? dataHora(c.ultimo_contato_em) : '—'}</dd></div>
          </dl>
        </div></section>
        <section class="card"><div class="card__head"><h2>Interesse</h2></div><div class="card__body">
          <dl class="dl">
            <div><dt>Finalidade</dt><dd>${ROT.finCliente[c.finalidade] || '—'}</dd></div>
            <div><dt>Imóvel de interesse</dt><dd>${c.imovel_codigo ? `<a class="link" href="#/imoveis/${c.imovel_interesse_id}">${esc(c.imovel_codigo)} — ${esc(c.imovel_titulo)}</a>` : '—'}</dd></div>
            <div><dt>Tipo desejado</dt><dd>${esc(c.tipo_desejado || '—')}</dd></div>
            <div><dt>Bairro ou região</dt><dd>${esc(c.regiao_desejada || '—')}</dd></div>
            <div><dt>Faixa de preço</dt><dd>${faixa}</dd></div>
            <div><dt>Quartos</dt><dd>${c.quartos_desejados ?? '—'}</dd></div>
            ${c.observacoes ? `<div><dt>Observações</dt><dd class="msg">${esc(c.observacoes)}</dd></div>` : ''}
          </dl>
        </div></section>
      </aside>
    </div>`;

  $('#etapas').addEventListener('click', async e => {
    const b = e.target.closest('[data-etapa]');
    if (!b || b.dataset.etapa === c.status) return;
    try { await patch(`/clientes/${id}/status`, { status: b.dataset.etapa }); toast(`Etapa alterada para "${ROT.statusCliente[b.dataset.etapa]}".`); telaCliente(id); }
    catch (err) { toast(err.message, 'erro'); }
  });
  $('#resp').addEventListener('change', async e => {
    try { await patch(`/clientes/${id}/responsavel`, { responsavel_id: e.target.value ? Number(e.target.value) : null }); toast('Responsável atualizado.'); telaCliente(id); }
    catch (err) { toast(err.message, 'erro'); }
  });

  const fn = $('#f-nota');
  let tipo = 'contato';
  $$('[data-tipo]', fn).forEach(b => b.addEventListener('click', () => {
    tipo = b.dataset.tipo;
    $$('[data-tipo]', fn).forEach(x => x.classList.toggle('is-on', x === b));
    fn.elements.canal.hidden = tipo !== 'contato';
    fn.elements.descricao.placeholder = tipo === 'contato' ? 'Ex.: Liguei e agendamos visita para sábado às 10h.' : 'Anotação visível só para a equipe.';
  }));
  fn.addEventListener('submit', async e => {
    e.preventDefault();
    const descricao = fn.elements.descricao.value.trim();
    if (!descricao) { fn.elements.descricao.focus(); return toast('Escreva o que aconteceu antes de adicionar.', 'erro'); }
    await comBotao(fn.querySelector('button:not([type=button])'), async () => {
      try { await post(`/clientes/${id}/interacoes`, { tipo, canal: fn.elements.canal.value, descricao }); toast('Registro adicionado ao histórico.'); telaCliente(id); }
      catch (err) { toast(err.message, 'erro'); }
    });
  });
  $$('[data-del-h]').forEach(b => b.addEventListener('click', async () => {
    if (!(await confirmar({ titulo: 'Remover registro?', texto: 'Este registro sai do histórico do cliente.', botao: 'Remover' }))) return;
    try { await del(`/clientes/${id}/interacoes/${b.dataset.delH}`); toast('Registro removido.'); telaCliente(id); } catch (err) { toast(err.message, 'erro'); }
  }));

  $('#editar').addEventListener('click', async () => {
    const { modal: abrir } = await import('../ui.js');
    const m = abrir({ titulo: 'Editar cliente', largo: true, corpo: await formCliente(c), rodape: `<button class="btn btn--ghost" data-fechar>Cancelar</button><button class="btn btn--dark" id="salvar-c">${ic('check')} Salvar alterações</button>` });
    $('.modal__body', m.el).classList.add('card__body--flush');
    const form = $('#f-cliente', m.el);
    const salvar = () => comBotao($('#salvar-c', m.el), async () => {
      try { await put(`/clientes/${id}`, lerCliente(form)); toast('Cliente atualizado.'); m.fechar(); telaCliente(id); }
      catch (err) { tratarDuplicado(form, err); }
    });
    $('#salvar-c', m.el).addEventListener('click', salvar);
    form.addEventListener('submit', e => { e.preventDefault(); salvar(); });
  });
  $('#excluir')?.addEventListener('click', async () => {
    const ok = await confirmar({ titulo: 'Excluir cliente?', texto: `O cadastro de <b>${esc(c.nome)}</b> e todo o histórico de atendimento serão apagados. As consultas recebidas continuam na lista de consultas, sem vínculo. Esta ação não pode ser desfeita.`, botao: 'Excluir cliente' });
    if (!ok) return;
    try { await del(`/clientes/${id}`); toast('Cliente excluído.'); location.hash = '#/clientes'; } catch (err) { toast(err.message, 'erro'); }
  });
}
