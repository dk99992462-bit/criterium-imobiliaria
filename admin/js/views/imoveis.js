/* Imóveis — listagem com filtros, busca, paginação e ações rápidas */
import { get, patch, del } from '../api.js';
import { $, $$, esc, ic, brl, data, carregando, vazio, falha, paginador, badgeImovel, ROT, toast, confirmar, atrasar, trocarQuery, num } from '../ui.js';
import { estado, definirTitulo } from '../app.js';

export async function telaImoveis(_m, q) {
  const tela = $('#tela');
  const destaques = q.destaque === '1';
  definirTitulo(destaques ? 'Imóveis em destaque' : 'Imóveis');
  const f = { busca: '', finalidade: '', tipo: '', bairro: '', status: '', precoMin: '', precoMax: '', destaque: '', publicado: '', ordem: 'recentes', pagina: 1, ...q };
  const admin = estado.usuario.papel === 'admin';

  tela.innerHTML = `
    <div class="page-head">
      <div><h1>${destaques ? 'Imóveis em destaque' : 'Imóveis'}</h1>
        <p>${destaques ? 'Os destaques aparecem primeiro na página inicial do site.' : 'Cadastre, edite e publique os imóveis que aparecem no site.'}</p></div>
      <div class="page-head__actions"><a href="#/imoveis/novo" class="btn btn--dark">${ic('plus')} Adicionar imóvel</a></div>
    </div>
    <div class="card">
      <form class="toolbar" id="filtros" autocomplete="off">
        <label class="search"><span class="sr-only">Buscar</span>${ic('search')}<input name="busca" placeholder="Buscar por código, título ou endereço" value="${esc(f.busca)}"></label>
        <select name="finalidade" aria-label="Finalidade"><option value="">Venda e locação</option><option value="venda">Venda</option><option value="locacao">Locação</option></select>
        <select name="tipo" aria-label="Tipo"><option value="">Todos os tipos</option></select>
        <select name="bairro" aria-label="Bairro"><option value="">Todos os bairros</option></select>
        <select name="status" aria-label="Status"><option value="">Todos os status</option>${Object.entries(ROT.statusImovel).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
        <select name="publicado" aria-label="Publicação"><option value="">Publicados e rascunhos</option><option value="1">Publicados no site</option><option value="0">Rascunhos</option></select>
        <select name="faixa" aria-label="Faixa de preço">
          <option value="">Qualquer preço</option>
          <option value="0-5000">Até R$ 5 mil (aluguel)</option>
          <option value="5000-20000">R$ 5 mil a R$ 20 mil</option>
          <option value="0-500000">Até R$ 500 mil</option>
          <option value="500000-1000000">R$ 500 mil a R$ 1 mi</option>
          <option value="1000000-3000000">R$ 1 mi a R$ 3 mi</option>
          <option value="3000000-">Acima de R$ 3 mi</option>
        </select>
        <label class="check"><input type="checkbox" name="destaque" ${f.destaque === '1' ? 'checked' : ''}> Só destaques</label>
        <select name="ordem" aria-label="Ordenar"><option value="recentes">Mais recentes</option><option value="atualizados">Atualizados recentemente</option><option value="prioridade">Prioridade de exibição</option><option value="maior">Maior valor</option><option value="menor">Menor valor</option><option value="titulo">Título (A–Z)</option></select>
        <button type="button" class="btn btn--quiet btn--sm" id="limpar">Limpar</button>
      </form>
      <div id="lista">${carregando('Carregando imóveis…')}</div>
    </div>`;

  const form = $('#filtros');
  for (const k of ['finalidade', 'status', 'publicado', 'ordem']) form.elements[k].value = f[k] || form.elements[k].value;
  if (f.precoMin || f.precoMax) form.elements.faixa.value = `${f.precoMin || 0}-${f.precoMax || ''}`;

  get('/imoveis/opcoes').then(o => {
    form.elements.tipo.insertAdjacentHTML('beforeend', o.tipos.map(t => `<option>${esc(t)}</option>`).join(''));
    form.elements.bairro.insertAdjacentHTML('beforeend', o.bairros.map(t => `<option>${esc(t)}</option>`).join(''));
    form.elements.tipo.value = f.tipo; form.elements.bairro.value = f.bairro;
  }).catch(() => {});

  const ler = () => {
    const [min, max] = (form.elements.faixa.value || '-').split('-');
    return {
      busca: form.elements.busca.value.trim(), finalidade: form.elements.finalidade.value, tipo: form.elements.tipo.value,
      bairro: form.elements.bairro.value, status: form.elements.status.value, publicado: form.elements.publicado.value,
      destaque: form.elements.destaque.checked ? '1' : '', ordem: form.elements.ordem.value,
      precoMin: min && min !== '0' ? min : '', precoMax: max || ''
    };
  };

  async function carregar(pagina = 1) {
    const filtros = { ...ler(), pagina };
    trocarQuery({ ...filtros, pagina: pagina > 1 ? pagina : '', ordem: filtros.ordem === 'recentes' ? '' : filtros.ordem });
    const lista = $('#lista');
    lista.innerHTML = carregando('Carregando imóveis…');
    let r;
    try {
      r = await get('/imoveis?' + new URLSearchParams(Object.entries(filtros).filter(([, v]) => v)));
    } catch (e) { lista.innerHTML = falha(e.message); return; }
    const filtrando = Object.entries(filtros).some(([k, v]) => v && !['ordem', 'pagina'].includes(k));
    if (!r.itens.length) {
      lista.innerHTML = filtrando
        ? vazio({ icone: 'search', titulo: 'Nenhum imóvel com esses filtros', texto: 'Tente outra busca ou limpe os filtros.', acao: '<button class="btn btn--ghost" data-limpar>Limpar filtros</button>' })
        : vazio({ icone: 'building', titulo: 'Nenhum imóvel cadastrado ainda', texto: 'Cadastre o primeiro imóvel com fotos, valores e descrição. Ao publicar, ele aparece automaticamente no site.', acao: '<a href="#/imoveis/novo" class="btn btn--dark">Adicionar imóvel</a>' });
      $('[data-limpar]', lista)?.addEventListener('click', limpar);
      return;
    }
    lista.innerHTML = `<div class="table-wrap"><table class="table">
      <thead><tr><th>Imóvel</th><th class="hide-sm">Tipo</th><th class="hide-sm">Finalidade</th><th class="hide-sm">Bairro</th><th class="t-num">Valor</th><th>Status</th><th class="hide-sm">Cadastro</th><th class="t-actions">Ações</th></tr></thead>
      <tbody>${r.itens.map(i => `
        <tr data-id="${i.id}">
          <td><div class="cell-flex">
            ${i.capa ? `<img class="thumb thumb--lg" src="${esc(i.capa)}" alt="" loading="lazy">` : `<span class="thumb thumb--lg thumb--empty" title="Sem fotos">${ic('image')}</span>`}
            <div><div class="t-main clamp"><a href="#/imoveis/${i.id}">${esc(i.titulo)}</a></div>
              <div class="t-sub flex"><span class="code">${esc(i.codigo)}</span>${i.publicado ? '<span>No site</span>' : '<span class="badge badge--muted badge--plain">Rascunho</span>'}${i.destaque ? `<span class="star" title="Destaque">${ic('starfill')}</span>` : ''}${i.total_consultas ? `<span>${num(i.total_consultas)} consulta(s)</span>` : ''}</div></div>
          </div></td>
          <td class="hide-sm">${esc(i.tipo)}</td>
          <td class="hide-sm">${ROT.finalidade[i.finalidade]}</td>
          <td class="hide-sm">${esc(i.bairro || '—')}</td>
          <td class="t-num">${brl(i.preco)}${i.finalidade === 'locacao' && i.preco ? '<div class="t-sub">/mês</div>' : ''}</td>
          <td><select class="input btn--sm" data-status aria-label="Alterar status de ${esc(i.codigo)}">${Object.entries(ROT.statusImovel).map(([k, v]) => `<option value="${k}" ${k === i.status ? 'selected' : ''}>${v}</option>`).join('')}</select></td>
          <td class="hide-sm nowrap">${data(i.criado_em)}</td>
          <td class="t-actions">
            <button class="btn btn--quiet btn--xs btn--icon" data-destaque="${i.destaque ? 0 : 1}" title="${i.destaque ? 'Remover destaque' : 'Marcar como destaque'}" aria-label="${i.destaque ? 'Remover destaque' : 'Marcar como destaque'}">${ic(i.destaque ? 'starfill' : 'star')}</button>
            <a class="btn btn--quiet btn--xs btn--icon" href="/imovel.html?id=${encodeURIComponent(i.codigo)}" target="_blank" rel="noopener" title="Ver no site" aria-label="Ver no site">${ic('eye')}</a>
            <a class="btn btn--ghost btn--xs" href="#/imoveis/${i.id}">${ic('edit')} Editar</a>
            ${admin ? `<button class="btn btn--quiet btn--xs btn--icon" data-excluir title="Excluir" aria-label="Excluir">${ic('trash')}</button>` : ''}
          </td>
        </tr>`).join('')}</tbody></table></div>
      ${paginador(r)}`;

    $$('[data-pagina]', lista).forEach(b => b.addEventListener('click', () => carregar(+b.dataset.pagina)));
    $$('tr[data-id]', lista).forEach(tr => {
      const id = tr.dataset.id;
      const item = r.itens.find(x => String(x.id) === id);
      $('[data-status]', tr).addEventListener('change', async e => {
        try { await patch(`/imoveis/${id}/status`, { status: e.target.value }); toast(`Status de ${item.codigo} alterado para ${ROT.statusImovel[e.target.value]}.`); }
        catch (err) { toast(err.message, 'erro'); e.target.value = item.status; }
      });
      $('[data-destaque]', tr).addEventListener('click', async e => {
        const val = e.currentTarget.dataset.destaque === '1';
        try { await patch(`/imoveis/${id}/destaque`, { destaque: val }); toast(val ? 'Imóvel marcado como destaque.' : 'Destaque removido.'); carregar(pagina); }
        catch (err) { toast(err.message, 'erro'); }
      });
      $('[data-excluir]', tr)?.addEventListener('click', async () => {
        const ok = await confirmar({ titulo: 'Excluir imóvel?', texto: `O imóvel <b>${esc(item.codigo)} — ${esc(item.titulo)}</b> e todas as fotos serão apagados e ele sai do site. As consultas recebidas continuam no histórico. Esta ação não pode ser desfeita.`, botao: 'Excluir imóvel' });
        if (!ok) return;
        try { await del(`/imoveis/${id}`); toast('Imóvel excluído.'); carregar(pagina); }
        catch (err) { toast(err.message, 'erro'); }
      });
    });
  }

  const limpar = () => { form.reset(); form.elements.busca.value = ''; carregar(1); };
  $('#limpar').addEventListener('click', limpar);
  form.addEventListener('change', e => { if (e.target.name !== 'busca') carregar(1); });
  form.elements.busca.addEventListener('input', atrasar(() => carregar(1)));
  form.addEventListener('submit', e => { e.preventDefault(); carregar(1); });
  carregar(+f.pagina || 1);
}
