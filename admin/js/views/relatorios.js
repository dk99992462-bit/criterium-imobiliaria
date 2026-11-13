/* Relatórios — período escolhido, funil, origens, imóveis mais consultados e auditoria */
import { get, baixar } from '../api.js';
import { $, $$, esc, ic, num, carregando, graficoBarras, barrasH, aplicarLarguras, ROT, dataHora, paginador, toast, comBotao, trocarQuery } from '../ui.js';
import { estado } from '../app.js';

const hoje = () => new Date().toISOString().slice(0, 10);
const diasAtras = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

export async function telaRelatorios(_m, q) {
  const tela = $('#tela');
  const per = { de: q.de || diasAtras(29), ate: q.ate || hoje() };
  tela.innerHTML = `
    <div class="page-head">
      <div><h1>Relatórios</h1><p>Desempenho comercial a partir dos dados reais do site e do CRM.</p></div>
      <form class="page-head__actions" id="periodo">
        <select class="input" name="atalho" aria-label="Período">
          <option value="7">Últimos 7 dias</option><option value="30">Últimos 30 dias</option><option value="90">Últimos 90 dias</option>
          <option value="mes">Este mês</option><option value="ano">Este ano</option><option value="custom">Personalizado</option>
        </select>
        <input class="input" type="date" name="de" value="${per.de}" aria-label="De">
        <input class="input" type="date" name="ate" value="${per.ate}" aria-label="Até">
        <button type="button" class="btn btn--ghost" id="csv">${ic('download')} Consultas do período</button>
      </form>
    </div>
    <div id="rel">${carregando('Montando relatório…')}</div>`;

  const f = $('#periodo');
  f.elements.atalho.value = q.de ? 'custom' : '30';
  f.elements.atalho.addEventListener('change', () => {
    const v = f.elements.atalho.value;
    const d = new Date();
    if (v === 'custom') return;
    f.elements.ate.value = hoje();
    f.elements.de.value = v === 'mes' ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01` : v === 'ano' ? `${d.getFullYear()}-01-01` : diasAtras(+v - 1);
    carregar();
  });
  ['de', 'ate'].forEach(k => f.elements[k].addEventListener('change', () => { f.elements.atalho.value = 'custom'; carregar(); }));
  $('#csv').addEventListener('click', e => comBotao(e.currentTarget, async () => {
    try { await baixar(`/consultas/exportar.csv?status=todas&de=${f.elements.de.value}&ate=${f.elements.ate.value}`, 'consultas.csv'); toast('Planilha gerada.'); }
    catch (err) { toast(err.message, 'erro'); }
  }));

  async function carregar() {
    const de = f.elements.de.value, ate = f.elements.ate.value;
    trocarQuery(f.elements.atalho.value === 'custom' ? { de, ate } : {});
    const box = $('#rel');
    box.innerHTML = carregando('Montando relatório…');
    const r = await get(`/relatorios?de=${de}&ate=${ate}`);
    const s = r.resumo;
    const taxa = s.consultas ? Math.round((s.convertidas / s.consultas) * 100) : 0;
    const kpi = (rot, v, sub = '') => `<div class="card kpi"><div class="kpi__top"><span>${rot}</span></div><div class="kpi__v">${v}</div>${sub ? `<div class="kpi__sub">${sub}</div>` : ''}</div>`;
    const lista = (arr, mapa) => arr.length ? barrasH(arr, { rotulo: i => esc(mapa ? (mapa[i.chave] || i.chave) : i.chave), valor: i => i.total }) : '<p class="muted">Sem dados no período.</p>';
    const funilOrd = Object.keys(ROT.statusCliente).map(k => ({ chave: k, total: r.funil.find(x => x.chave === k)?.total || 0 }));
    const dia = s2 => { const [, m, d] = s2.split('-'); return `${d}/${m}`; };

    box.innerHTML = `
      <div class="grid grid--kpi">
        ${kpi('Consultas recebidas', num(s.consultas), `${num(s.interesse)} de imóveis · ${num(s.contato)} contato · ${num(s.anuncio)} anúncio`)}
        ${kpi('Novos clientes', num(s.clientes_novos))}
        ${kpi('Consultas convertidas', num(s.convertidas), `${taxa}% das consultas do período`)}
        ${kpi('Negócios fechados', num(s.negocios_fechados), `${num(s.imoveis_novos)} imóvel(is) cadastrado(s) no período`)}
      </div>
      <div class="card mt"><div class="card__head"><h2>Consultas por dia</h2></div><div class="card__body">
        ${graficoBarras(r.porDia, { rotulo: x => dia(x.dia), valor: x => x.total })}</div></div>
      <div class="grid grid--2 mt">
        <div class="card"><div class="card__head"><h2>Imóveis mais consultados</h2></div><div class="card__body">
          ${r.topImoveis.length ? barrasH(r.topImoveis, { rotulo: i => `${i.imovel_id ? `<a class="link" href="#/imoveis/${i.imovel_id}">${esc(i.codigo)}</a>` : esc(i.codigo)} — ${esc(i.titulo || '')}`, valor: i => i.total }) : '<p class="muted">Sem consultas de imóveis no período.</p>'}</div></div>
        <div class="card"><div class="card__head"><h2>Funil de clientes</h2><p>Situação atual de todos os clientes</p></div><div class="card__body">${lista(funilOrd, ROT.statusCliente)}</div></div>
        <div class="card"><div class="card__head"><h2>Origem dos novos clientes</h2></div><div class="card__body">${lista(r.porOrigem, ROT.origem)}</div></div>
        <div class="card"><div class="card__head"><h2>Status das consultas do período</h2></div><div class="card__body">${lista(r.consultasStatus, ROT.statusConsulta)}</div></div>
        <div class="card"><div class="card__head"><h2>Imóveis por status</h2></div><div class="card__body">${lista(r.imoveisStatus, ROT.statusImovel)}</div></div>
        <div class="card"><div class="card__head"><h2>Clientes por responsável</h2></div><div class="card__body">
          ${r.porResponsavel.length ? barrasH(r.porResponsavel, { rotulo: i => `${esc(i.chave)} <span class="muted small">· ${num(i.fechados)} fechado(s)</span>`, valor: i => i.total }) : '<p class="muted">Sem dados.</p>'}</div></div>
      </div>
      <div class="card mt"><div class="card__head"><h2>Comparativo mensal</h2><div class="legend"><span><i></i>Consultas</span><span><i class="alt"></i>Novos clientes</span></div></div><div class="card__body">
        ${graficoBarras(r.mensal, { rotulo: (x, longo) => { const [a, m] = x.mes.split('-'); return longo ? `${MESES[+m - 1]}/${a}` : MESES[+m - 1]; }, valor: x => x.total, valor2: x => x.clientes })}</div></div>
      <div class="card mt" id="atividades"><div class="card__head"><h2>Histórico de alterações</h2><p>Quem fez o quê no painel</p></div><div id="ativ">${carregando()}</div></div>`;
    aplicarLarguras(box);
    atividades(1);
  }

  async function atividades(pagina) {
    try {
      const r = await get(`/atividades?pagina=${pagina}&por_pagina=15`);
      const el = $('#ativ');
      if (!el) return; // usuário saiu da tela
      el.innerHTML = r.itens.length ? `<ul class="feed">${r.itens.map(a => `<li><span class="avatar">${esc((a.usuario_nome || 'S').split(' ').slice(0, 2).map(p => p[0]).join('').toUpperCase())}</span><span class="feed__main"><b>${esc(a.descricao)}</b><small>${esc(a.usuario_nome || 'Site')}</small></span><span class="feed__time">${dataHora(a.criado_em)}</span></li>`).join('')}</ul>${paginador(r)}` : '<div class="card__body muted">Nenhuma alteração registrada.</div>';
      $$('[data-pagina]', el).forEach(b => b.addEventListener('click', () => atividades(+b.dataset.pagina)));
    } catch (e) { const el = $('#ativ'); if (el) el.innerHTML = `<div class="card__body muted">${esc(e.message)}</div>`; }
  }

  carregar().catch(e => { $('#rel').innerHTML = `<div class="card"><div class="empty-state"><p>${esc(e.message)}</p></div></div>`; });
}
