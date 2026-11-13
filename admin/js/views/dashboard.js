/* Dashboard — indicadores, gráficos e atividades recentes (tudo do banco) */
import { get } from '../api.js';
import { $, $$, esc, ic, num, relativo, carregando, graficoBarras, badgeImovel, badgeCliente, badgeConsulta, ROT } from '../ui.js';
import { estado } from '../app.js';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const diaCurto = s => { const [, m, d] = s.split('-'); return `${d}/${m}`; };
const mesCurto = (s, longo) => { const [a, m] = s.split('-'); return longo ? `${MESES[+m - 1]}/${a}` : MESES[+m - 1]; };

export async function telaDashboard() {
  const tela = $('#tela');
  tela.innerHTML = carregando('Carregando indicadores…');
  const d = await get('/dashboard');
  const k = d.indicadores;
  const primeiroNome = estado.usuario.nome.split(' ')[0];
  const hora = new Date().getHours();
  const saud = hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite';

  const kpi = (href, icone, rotulo, valor, sub = '', alerta = false) => `
    <a class="card kpi ${alerta && valor ? 'kpi--alert' : ''}" href="${href}">
      <div class="kpi__top"><span>${rotulo}</span><span class="kpi__ic">${ic(icone)}</span></div>
      <div class="kpi__v">${num(valor)}</div>
      ${sub ? `<div class="kpi__sub">${sub}</div>` : ''}
    </a>`;

  const vazioLista = t => `<div class="empty-state"><p>${t}</p></div>`;

  tela.innerHTML = `
    <div class="page-head">
      <div><h1>${saud}, ${esc(primeiroNome)}.</h1><p>Resumo da Criterium Imobiliária hoje.</p></div>
      <div class="page-head__actions">
        <a href="#/consultas?status=pendente" class="btn btn--ghost">${ic('inbox')} Ver pendentes</a>
        <a href="#/imoveis/novo" class="btn btn--dark">${ic('plus')} Adicionar imóvel</a>
      </div>
    </div>

    <div class="grid grid--kpi">
      ${kpi('#/imoveis', 'building', 'Imóveis cadastrados', k.imoveis_total, `${num(k.publicados)} publicados no site`)}
      ${kpi('#/imoveis?finalidade=venda&status=disponivel', 'tag', 'Disponíveis para venda', k.venda_disponiveis)}
      ${kpi('#/imoveis?finalidade=locacao&status=disponivel', 'key', 'Disponíveis para locação', k.locacao_disponiveis)}
      ${kpi('#/imoveis?status=vendido', 'check', 'Imóveis vendidos', k.vendidos)}
      ${kpi('#/imoveis?status=alugado', 'home', 'Imóveis alugados', k.alugados)}
      ${kpi('#/clientes', 'users', 'Clientes cadastrados', k.clientes_total, `${num(k.clientes_novos)} aguardando primeiro atendimento`)}
      ${kpi('#/consultas?tipo=contato', 'mail', 'Novos contatos', k.contatos_7d, 'Fale conosco e anúncios nos últimos 7 dias')}
      ${kpi('#/consultas?status=pendente', 'inbox', 'Consultas pendentes', k.consultas_pendentes, 'Aguardando resposta da equipe', true)}
    </div>

    <div class="card mt">
      <div class="card__head">
        <div><h2>Consultas recebidas</h2><p id="graf-resumo"></p></div>
        <div class="tabs" role="tablist">
          <button class="is-on" data-graf="7" role="tab">7 dias</button>
          <button data-graf="30" role="tab">30 dias</button>
          <button data-graf="mensal" role="tab">Comparativo mensal</button>
        </div>
      </div>
      <div class="card__body" id="graf"></div>
    </div>

    <div class="grid grid--2 mt">
      <div class="card">
        <div class="card__head"><h2>Últimas consultas</h2><a href="#/consultas" class="link small">Ver todas</a></div>
        ${d.ultimasConsultas.length ? `<ul class="feed">${d.ultimasConsultas.map(c => `
          <li><a class="feed__link" href="#/consultas/${c.id}">
            <span class="kpi__ic">${ic(c.tipo === 'interesse' ? 'building' : c.tipo === 'anuncio' ? 'home' : 'mail')}</span>
            <span class="feed__main"><b>${esc(c.nome)}</b><small>${c.imovel_codigo ? `Imóvel ${esc(c.imovel_codigo)} · ` : ''}${ROT.tipoConsulta[c.tipo]}</small></span>
            <span class="flex">${badgeConsulta(c.status)}<span class="feed__time">${relativo(c.criado_em)}</span></span></a></li>`).join('')}</ul>`
          : vazioLista('As consultas enviadas pelos formulários do site aparecem aqui.')}
      </div>
      <div class="card">
        <div class="card__head"><h2>Últimos clientes cadastrados</h2><a href="#/clientes" class="link small">Ver todos</a></div>
        ${d.ultimosClientes.length ? `<ul class="feed">${d.ultimosClientes.map(c => `
          <li><a class="feed__link" href="#/clientes/${c.id}">
            <span class="avatar">${esc(c.nome.split(' ').slice(0, 2).map(p => p[0]).join('').toUpperCase())}</span>
            <span class="feed__main"><b>${esc(c.nome)}</b><small>${ROT.origem[c.origem]}</small></span>
            <span class="flex">${badgeCliente(c.status)}<span class="feed__time">${relativo(c.criado_em)}</span></span></a></li>`).join('')}</ul>`
          : vazioLista('Ainda não há clientes. Eles são cadastrados automaticamente quando alguém preenche um formulário do site.')}
      </div>
      <div class="card">
        <div class="card__head"><h2>Últimos imóveis adicionados</h2><a href="#/imoveis" class="link small">Ver todos</a></div>
        ${d.ultimosImoveis.length ? `<ul class="feed">${d.ultimosImoveis.map(i => `
          <li><a class="feed__link" href="#/imoveis/${i.id}">
            ${i.capa ? `<img class="thumb" src="${esc(i.capa)}" alt="" loading="lazy">` : `<span class="thumb thumb--empty">${ic('image')}</span>`}
            <span class="feed__main"><b>${esc(i.titulo)}</b><small>Cód. ${esc(i.codigo)} · ${i.publicado ? 'Publicado' : 'Rascunho'}</small></span>
            <span class="flex">${badgeImovel(i.status)}<span class="feed__time">${relativo(i.criado_em)}</span></span></a></li>`).join('')}</ul>`
          : vazioLista('Cadastre o primeiro imóvel para ele aparecer no site.')}
      </div>
      <div class="card">
        <div class="card__head"><h2>Últimas alterações</h2>${estado.usuario.papel === 'admin' ? '<a href="#/relatorios" class="link small">Histórico completo</a>' : ''}</div>
        ${d.atividades.length ? `<ul class="feed">${d.atividades.map(a => `
          <li><span class="avatar">${esc((a.usuario_nome || 'S').split(' ').slice(0, 2).map(p => p[0]).join('').toUpperCase())}</span>
            <span class="feed__main"><b>${esc(a.descricao)}</b><small>${esc(a.usuario_nome || 'Site')}</small></span>
            <span class="feed__time">${relativo(a.criado_em)}</span></li>`).join('')}</ul>`
          : vazioLista('As alterações feitas pela equipe aparecem aqui.')}
      </div>
    </div>`;

  const desenhar = qual => {
    $$('[data-graf]').forEach(b => b.classList.toggle('is-on', b.dataset.graf === qual));
    const alvo = $('#graf');
    if (qual === 'mensal') {
      const atual = d.mensal.at(-1), anterior = d.mensal.at(-2);
      const varia = anterior?.total ? Math.round(((atual.total - anterior.total) / anterior.total) * 100) : null;
      $('#graf-resumo').textContent = `Este mês: ${num(atual.total)} consulta(s)${varia !== null ? ` · ${varia >= 0 ? '+' : ''}${varia}% em relação ao mês anterior` : ''}`;
      alvo.innerHTML = graficoBarras(d.mensal, { rotulo: (x, longo) => mesCurto(x.mes, longo), valor: x => x.total, valor2: x => x.clientes }) +
        '<div class="legend"><span><i></i>Consultas</span><span><i class="alt"></i>Novos clientes</span></div>';
    } else {
      const serie = qual === '7' ? d.serie7 : d.serie30;
      const total = serie.reduce((s, x) => s + x.total, 0);
      $('#graf-resumo').textContent = `${num(total)} consulta(s) nos últimos ${qual} dias`;
      alvo.innerHTML = graficoBarras(serie, { rotulo: x => diaCurto(x.dia), valor: x => x.total });
    }
  };
  $$('[data-graf]').forEach(b => b.addEventListener('click', () => desenhar(b.dataset.graf)));
  desenhar('7');
}
