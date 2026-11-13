/* Cadastro e edição de imóvel (com fotos, publicação e pré-visualização) */
import { get, post, put, patch, del, enviarArquivos } from '../api.js';
import { $, $$, esc, ic, carregando, dataHora, toast, confirmar, modal, mostrarErros, limparErros, comBotao, ROT, badgeImovel, num } from '../ui.js';
import { estado, definirTitulo } from '../app.js';

const NUMS = ['quartos', 'suites', 'banheiros', 'vagas'];
const MONEY = ['valor_venda', 'valor_aluguel', 'valor_condominio', 'valor_iptu'];
const UFS = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');

const paraNumero = v => {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(String(v).replace(/[^\d,]/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
const formatarMoeda = v => (v === null || v === undefined || v === '' ? '' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 2 }));

/* Reduz fotos grandes no navegador (máx. 2400 px, JPEG 90%) antes de enviar.
   O servidor gera as versões finais; aqui só evitamos enviar arquivos de 10+ MB. */
async function reduzirFoto(arq) {
  const LADO = 2400;
  if (!/^image\/(jpeg|png|webp)$/.test(arq.type)) return arq; // HEIC etc.: o servidor converte
  try {
    const bmp = await createImageBitmap(arq, { imageOrientation: 'from-image' });
    const escala = Math.min(1, LADO / Math.max(bmp.width, bmp.height));
    if (escala === 1 && arq.size <= 2.5 * 1024 * 1024) { bmp.close(); return arq; }
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * escala);
    c.height = Math.round(bmp.height * escala);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.9));
    return blob ? new File([blob], arq.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : arq;
  } catch {
    return arq;
  }
}

export async function telaImovel(id) {
  const tela = $('#tela');
  tela.innerHTML = carregando(id ? 'Carregando imóvel…' : 'Preparando formulário…');
  const [opcoes, im] = await Promise.all([get('/imoveis/opcoes'), id ? get(`/imoveis/${id}`) : Promise.resolve(null)]);
  const admin = estado.usuario.papel === 'admin';
  const v = im || { finalidade: 'venda', tipo: '', status: 'disponivel', estado: 'SP', cidade: 'São Paulo', quartos: 0, suites: 0, banheiros: 0, vagas: 0, comodidades: [], fotos: [], publicado: false, destaque: false, prioridade: 0, mostrar_endereco: false };
  let fotos = [...(v.fotos || [])];       // fotos já salvas
  let fila = [];                          // fotos escolhidas antes de salvar (imóvel novo)
  let comodidades = [...(v.comodidades || [])];
  let alterado = false;
  if (im) definirTitulo('Editar imóvel', im.codigo);

  const campo = (nome, rotulo, extra = '', tipo = 'text', dica = '') => `
    <label class="field"><span>${rotulo}</span><input type="${tipo}" name="${nome}" value="${esc(v[nome] ?? '')}" ${extra}>${dica ? `<small class="hint">${dica}</small>` : ''}</label>`;
  const dinheiro = (nome, rotulo, dica = '') => `
    <label class="field"><span>${rotulo}</span><div class="prefix"><b>R$</b><input name="${nome}" inputmode="decimal" data-moeda value="${esc(formatarMoeda(v[nome]))}" placeholder="0"></div>${dica ? `<small class="hint">${dica}</small>` : ''}</label>`;
  const contador = (nome, rotulo) => `
    <div class="field"><span>${rotulo}</span><div class="counter"><button type="button" data-menos="${nome}" aria-label="Diminuir ${rotulo}">−</button><input type="number" name="${nome}" min="0" max="50" value="${v[nome] ?? 0}" aria-label="${rotulo}"><button type="button" data-mais="${nome}" aria-label="Aumentar ${rotulo}">+</button></div></div>`;
  const chave = (nome, titulo, sub) => `
    <label class="switch"><span class="switch__txt"><b>${titulo}</b>${sub ? `<small>${sub}</small>` : ''}</span><input type="checkbox" name="${nome}" ${v[nome] ? 'checked' : ''}></label>`;

  tela.innerHTML = `
    <a href="#/imoveis" class="back">${ic('back')} Imóveis</a>
    <div class="page-head">
      <div><h1>${im ? esc(im.titulo) : 'Adicionar imóvel'}</h1>
        <p>${im ? `Código ${esc(im.codigo)} · ${badgeImovel(im.status)} ${im.publicado ? '<span class="badge badge--ok">Publicado no site</span>' : '<span class="badge badge--muted">Rascunho</span>'}` : 'Preencha os dados, adicione as fotos e publique quando estiver pronto.'}</p></div>
      ${im ? `<div class="page-head__actions"><a class="btn btn--ghost" href="/imovel.html?id=${encodeURIComponent(im.codigo)}" target="_blank" rel="noopener">${ic('external')} ${im.publicado ? 'Ver no site' : 'Pré-visualizar'}</a></div>` : ''}
    </div>

    <form id="f-imovel" novalidate autocomplete="off">
      <div class="grid grid--main">
        <div class="stack">
          <section class="card">
            <div class="form-sec">
              <h3>Informações principais</h3><p>O título e o resumo aparecem nos cards do site.</p>
              <label class="field"><span>Título do anúncio</span><input name="titulo" maxlength="160" required value="${esc(v.titulo || '')}" placeholder="Ex.: Sobrado com 3 suítes e quintal na Penha"></label>
              <div class="row row--3">
                <div class="field"><span>Código do imóvel</span><input value="${esc(v.codigo || 'Gerado ao salvar')}" disabled></div>
                <label class="field"><span>Finalidade</span><select name="finalidade"><option value="venda">Venda</option><option value="locacao">Locação</option></select></label>
                <label class="field"><span>Tipo</span><select name="tipo" required><option value="">Selecione</option>${[...new Set([...opcoes.tipos, v.tipo].filter(Boolean))].map(t => `<option>${esc(t)}</option>`).join('')}</select></label>
              </div>
              <label class="field"><span>Status</span><select name="status">${Object.entries(ROT.statusImovel).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select><small class="hint">Vendidos, alugados e inativos saem do site automaticamente (ajustável em Configurações).</small></label>
              <label class="field"><span>Resumo <em>(opcional, até 300 caracteres)</em></span><input name="resumo" maxlength="300" value="${esc(v.resumo || '')}" placeholder="Uma frase que destaque o imóvel"></label>
              <label class="field"><span>Descrição completa</span><textarea name="descricao" rows="8" maxlength="8000" placeholder="Descreva ambientes, acabamentos, vizinhança… Deixe uma linha em branco entre os parágrafos.">${esc(v.descricao || '')}</textarea></label>
            </div>
            <div class="form-sec">
              <h3>Valores</h3><p>Preencha o valor de venda ou de aluguel, conforme a finalidade.</p>
              <div class="row row--4">
                ${dinheiro('valor_venda', 'Valor de venda')}
                ${dinheiro('valor_aluguel', 'Valor do aluguel', 'Por mês')}
                ${dinheiro('valor_condominio', 'Condomínio', 'Por mês')}
                ${dinheiro('valor_iptu', 'IPTU', 'Anual (venda) ou mensal (locação)')}
              </div>
            </div>
          </section>

          <section class="card">
            <div class="form-sec">
              <h3>Localização</h3><p>Digite o CEP para preencher o endereço automaticamente.</p>
              <div class="row row--4">
                <label class="field"><span>CEP</span><input name="cep" inputmode="numeric" maxlength="9" value="${esc(v.cep || '')}" placeholder="00000-000"></label>
                <label class="field"><span>Estado</span><select name="estado">${UFS.map(u => `<option>${u}</option>`).join('')}</select></label>
                <label class="field"><span>Cidade</span><input name="cidade" maxlength="80" value="${esc(v.cidade || '')}"></label>
                <label class="field"><span>Bairro</span><input name="bairro" maxlength="80" list="dl-bairros" value="${esc(v.bairro || '')}"></label>
              </div>
              <div class="row row--4">
                <label class="field"><span>Rua</span><input name="rua" maxlength="160" value="${esc(v.rua || '')}"></label>
                <label class="field"><span>Número</span><input name="numero" maxlength="20" value="${esc(v.numero || '')}"></label>
                <label class="field"><span>Complemento</span><input name="complemento" maxlength="80" value="${esc(v.complemento || '')}"></label>
                <label class="field"><span>Região <em>(filtro do site)</em></span><input name="regiao" maxlength="60" list="dl-regioes" value="${esc(v.regiao || '')}" placeholder="Ex.: Zona Leste"></label>
              </div>
              <datalist id="dl-bairros">${opcoes.bairros.map(b => `<option value="${esc(b)}">`).join('')}</datalist>
              <datalist id="dl-regioes">${opcoes.regioes.map(b => `<option value="${esc(b)}">`).join('')}</datalist>
              ${chave('mostrar_endereco', 'Mostrar endereço completo no site', 'Desligado: o site mostra só bairro e cidade, e o mapa fica aproximado.')}
            </div>
          </section>

          <section class="card">
            <div class="form-sec">
              <h3>Características</h3>
              <div class="row row--4">${contador('quartos', 'Quartos')}${contador('suites', 'Suítes')}${contador('banheiros', 'Banheiros')}${contador('vagas', 'Vagas')}</div>
              <div class="row row--4">
                <label class="field"><span>Área útil</span><div class="suffix"><input type="number" name="area_util" min="0" step="0.01" value="${v.area_util ?? ''}"><b>m²</b></div></label>
                <label class="field"><span>Área total</span><div class="suffix"><input type="number" name="area_total" min="0" step="0.01" value="${v.area_total ?? ''}"><b>m²</b></div></label>
              </div>
              ${chave('mobiliado', 'Mobiliado')}
              ${chave('aceita_financiamento', 'Aceita financiamento')}
              ${chave('aceita_permuta', 'Aceita permuta')}
              <div class="field mt"><span>Comodidades e diferenciais</span>
                <div class="tagsinput" id="tags"><input id="tag-in" list="dl-comod" placeholder="Digite e tecle Enter (ex.: Piscina)" aria-label="Adicionar comodidade"></div>
                <datalist id="dl-comod">${opcoes.comodidades.map(c => `<option value="${esc(c)}">`).join('')}</datalist>
              </div>
            </div>
          </section>

          <section class="card">
            <div class="form-sec">
              <div class="flex between"><div><h3>Fotos</h3><p class="muted small">Arraste para mudar a ordem. A primeira foto é a capa do anúncio.</p></div>
                <button type="button" class="btn btn--ghost btn--sm" id="ver-galeria">${ic('image')} Visualizar galeria</button></div>
              <label class="drop mt" id="drop">${ic('upload')}<b>Clique para escolher</b> ou arraste as fotos aqui<br><small>JPG, PNG, WebP ou HEIC · até 15 MB cada · recomendado 1600 px ou mais</small>
                <input type="file" id="arquivos" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/avif" multiple hidden></label>
              <div class="progress" id="progresso" hidden><span></span></div>
              <div class="photos" id="fotos"></div>
            </div>
          </section>
        </div>

        <aside class="stack">
          <section class="card">
            <div class="form-sec">
              <h3>Publicação</h3>
              <p>${v.publicado ? 'Este imóvel está visível no site.' : 'Rascunhos ficam só no painel até você publicar.'}</p>
              ${chave('destaque', 'Imóvel em destaque', 'Aparece na seção de destaques da página inicial.')}
              <label class="field mt"><span>Prioridade de exibição</span><input type="number" name="prioridade" min="0" max="100" value="${v.prioridade ?? 0}"><small class="hint">De 0 a 100. Maior número aparece primeiro nas listagens.</small></label>
              <dl class="dl dl--2 mt">
                <div><dt>Cadastrado em</dt><dd>${im ? dataHora(im.criado_em) : '—'}</dd></div>
                <div><dt>Última atualização</dt><dd>${im ? dataHora(im.atualizado_em) : '—'}</dd></div>
                ${im ? `<div><dt>Publicado em</dt><dd>${im.publicado_em ? dataHora(im.publicado_em) : '—'}</dd></div>
                <div><dt>Consultas recebidas</dt><dd>${im.total_consultas ? `<a class="link" href="#/consultas?imovel=${im.id}&status=todas">${num(im.total_consultas)}</a>` : '0'}</dd></div>
                <div><dt>Cadastrado por</dt><dd>${esc(im.criado_por_nome || '—')}</dd></div>
                <div><dt>Atualizado por</dt><dd>${esc(im.atualizado_por_nome || '—')}</dd></div>` : ''}
              </dl>
            </div>
          </section>
          <div class="alert alert--info">${ic('info')}<span>Para publicar: título, valor, bairro, descrição (mín. 40 caracteres) e pelo menos uma foto.</span></div>
        </aside>
      </div>

      <div class="savebar">
        <div class="savebar__info" id="estado-form">${im ? `Atualizado ${dataHora(im.atualizado_em)}` : 'Imóvel ainda não salvo'}</div>
        ${im && admin ? `<button type="button" class="btn btn--danger-ghost" id="excluir">${ic('trash')} Excluir imóvel</button>` : ''}
        ${im && im.publicado
          ? `<button type="button" class="btn btn--ghost" data-salvar="rascunho">Tirar do site</button><button type="button" class="btn btn--dark" data-salvar="publicar">${ic('check')} Atualizar imóvel</button>`
          : `<button type="button" class="btn btn--ghost" data-salvar="rascunho">Salvar rascunho</button><button type="button" class="btn btn--accent" data-salvar="publicar">${ic('globe')} Publicar imóvel</button>`}
      </div>
    </form>`;

  const form = $('#f-imovel');
  form.elements.finalidade.value = v.finalidade;
  form.elements.tipo.value = v.tipo || '';
  form.elements.status.value = v.status;
  form.elements.estado.value = v.estado || 'SP';

  /* --------- Interações dos campos --------- */
  form.addEventListener('input', () => { alterado = true; $('#estado-form').textContent = 'Alterações não salvas'; });
  form.addEventListener('change', () => { alterado = true; $('#estado-form').textContent = 'Alterações não salvas'; });
  window.onbeforeunload = e => { if (alterado) { e.preventDefault(); e.returnValue = ''; } };

  $$('[data-moeda]', form).forEach(inp => inp.addEventListener('blur', () => { const n = paraNumero(inp.value); inp.value = n === null ? '' : formatarMoeda(n); }));
  form.addEventListener('click', e => {
    const mais = e.target.closest('[data-mais]'), menos = e.target.closest('[data-menos]');
    const alvo = mais?.dataset.mais || menos?.dataset.menos;
    if (!alvo) return;
    const inp = form.elements[alvo];
    inp.value = Math.max(0, Math.min(50, (+inp.value || 0) + (mais ? 1 : -1)));
    inp.dispatchEvent(new Event('change', { bubbles: true }));
  });

  // CEP → endereço (consulta pelo servidor)
  form.elements.cep.addEventListener('input', async e => {
    let d = e.target.value.replace(/\D/g, '').slice(0, 8);
    e.target.value = d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
    if (d.length !== 8) return;
    try {
      const r = await get(`/cep/${d}`);
      if (r.rua && !form.elements.rua.value) form.elements.rua.value = r.rua;
      if (r.bairro) form.elements.bairro.value = r.bairro;
      if (r.cidade) form.elements.cidade.value = r.cidade;
      if (r.uf) form.elements.estado.value = r.uf;
      toast('Endereço preenchido pelo CEP.');
      form.elements.numero.focus();
    } catch { /* CEP não encontrado: segue manual */ }
  });

  // Comodidades (tags)
  const tags = $('#tags'), tagIn = $('#tag-in');
  const desenharTags = () => {
    $$('.tg', tags).forEach(t => t.remove());
    tagIn.insertAdjacentHTML('beforebegin', comodidades.map((c, i) => `<span class="tg">${esc(c)}<button type="button" data-tag="${i}" aria-label="Remover ${esc(c)}">${ic('close')}</button></span>`).join(''));
  };
  const addTag = () => {
    const t = tagIn.value.trim().replace(/\s+/g, ' ');
    if (t && !comodidades.some(c => c.toLowerCase() === t.toLowerCase()) && comodidades.length < 60) { comodidades.push(t.slice(0, 80)); alterado = true; }
    tagIn.value = '';
    desenharTags();
  };
  tagIn.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addTag(); }
    if (e.key === 'Backspace' && !tagIn.value && comodidades.length) { comodidades.pop(); desenharTags(); }
  });
  tagIn.addEventListener('change', () => { if (opcoes.comodidades.includes(tagIn.value)) addTag(); });
  tags.addEventListener('click', e => { const b = e.target.closest('[data-tag]'); if (b) { comodidades.splice(+b.dataset.tag, 1); alterado = true; desenharTags(); } else tagIn.focus(); });
  desenharTags();

  /* --------- Fotos --------- */
  const grade = $('#fotos');
  const todas = () => (im ? fotos : fila);
  const desenharFotos = () => {
    const lista = todas();
    grade.innerHTML = lista.length ? lista.map((f, i) => `
      <div class="photo ${i === 0 ? 'is-main' : ''}" draggable="true" data-i="${i}">
        <img src="${esc(f.thumb || f.url)}" alt="Foto ${i + 1}" loading="lazy">
        ${i === 0 ? '<span class="photo__badge">Capa</span>' : ''}
        <span class="photo__n">${i + 1}</span>
        <div class="photo__actions">
          ${i ? `<button type="button" data-capa="${i}" title="Usar como capa" aria-label="Usar foto ${i + 1} como capa">${ic('star')}</button>` : ''}
          <button type="button" data-ampliar="${i}" title="Ampliar" aria-label="Ampliar foto ${i + 1}">${ic('eye')}</button>
          <button type="button" class="del" data-del="${i}" title="Excluir foto" aria-label="Excluir foto ${i + 1}">${ic('trash')}</button>
        </div>
        <div class="photo__move">
          <button type="button" data-mover="${i}:-1" aria-label="Mover para a esquerda" ${i === 0 ? 'disabled' : ''}>${ic('left')}</button>
          <button type="button" data-mover="${i}:1" aria-label="Mover para a direita" ${i === lista.length - 1 ? 'disabled' : ''}>${ic('right')}</button>
        </div>
      </div>`).join('')
      : `<p class="muted small">Nenhuma foto ainda.${im ? '' : ' As fotos escolhidas agora são enviadas quando você salvar.'}</p>`;
  };

  async function salvarOrdem(nova) {
    if (!im) { fila = nova; desenharFotos(); return; }
    const anterior = fotos;
    fotos = nova; desenharFotos();
    try { fotos = (await put(`/imoveis/${im.id}/fotos/ordem`, { ids: nova.map(f => f.id) })).fotos; desenharFotos(); toast('Ordem das fotos salva.'); }
    catch (err) { fotos = anterior; desenharFotos(); toast(err.message, 'erro'); }
  }
  const mover = (de, para) => {
    const l = [...todas()];
    if (para < 0 || para >= l.length || de === para) return;
    const [x] = l.splice(de, 1); l.splice(para, 0, x);
    salvarOrdem(l);
  };

  let arrastando = null;
  grade.addEventListener('dragstart', e => { const p = e.target.closest('.photo'); if (!p) return; arrastando = +p.dataset.i; p.classList.add('is-drag'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', p.dataset.i); });
  grade.addEventListener('dragend', () => { $$('.photo', grade).forEach(p => p.classList.remove('is-drag', 'is-target')); arrastando = null; });
  grade.addEventListener('dragover', e => { if (arrastando === null) return; e.preventDefault(); const p = e.target.closest('.photo'); $$('.photo', grade).forEach(x => x.classList.toggle('is-target', x === p)); });
  grade.addEventListener('drop', e => { e.preventDefault(); const p = e.target.closest('.photo'); if (p && arrastando !== null) mover(arrastando, +p.dataset.i); });
  grade.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.capa) mover(+b.dataset.capa, 0);
    if (b.dataset.mover) { const [i, d] = b.dataset.mover.split(':').map(Number); mover(i, i + d); }
    if (b.dataset.ampliar) galeria(+b.dataset.ampliar);
    if (b.dataset.del) {
      const i = +b.dataset.del;
      if (!im) { URL.revokeObjectURL(fila[i].url); fila.splice(i, 1); desenharFotos(); return; }
      if (!(await confirmar({ titulo: 'Excluir foto?', texto: 'A foto será apagada definitivamente.', botao: 'Excluir foto' }))) return;
      try {
        const r = await del(`/imoveis/${im.id}/fotos/${fotos[i].id}`);
        fotos = r.fotos; desenharFotos();
        if (r.aviso) toast(r.aviso, 'erro'); else toast('Foto excluída.');
        if (r.aviso) setTimeout(() => telaImovel(im.id), 400);
      } catch (err) { toast(err.message, 'erro'); }
    }
  });

  async function enviar(arquivos) {
    const imgs = [...arquivos].filter(f => /^image\//.test(f.type) || /\.(heic|heif)$/i.test(f.name));
    if (!imgs.length) return toast('Escolha arquivos de imagem.', 'erro');
    const grandes = imgs.filter(f => f.size > 15 * 1024 * 1024);
    if (grandes.length) toast(`${grandes.length} foto(s) com mais de 15 MB foram ignoradas.`, 'erro');
    const ok = imgs.filter(f => f.size <= 15 * 1024 * 1024);
    if (!ok.length) return;
    if (!im) {
      fila.push(...ok.map(f => ({ arquivo: f, url: URL.createObjectURL(f) })));
      alterado = true;
      desenharFotos();
      return;
    }
    await subir(im.id, ok);
  }

  async function subir(imovelId, arquivos) {
    const barra = $('#progresso');
    barra.hidden = false;
    const fill = barra.firstElementChild;
    let enviadas = 0;
    const erros = [];
    fill.style.width = '3%';
    arquivos = await Promise.all(arquivos.map(reduzirFoto));
    // envia de 2 em 2: cada envio fica abaixo do limite de 4,5 MB da hospedagem
    for (let i = 0; i < arquivos.length; i += 2) {
      const lote = arquivos.slice(i, i + 2);
      const fd = new FormData();
      lote.forEach(f => fd.append('fotos', f, f.name));
      try {
        const r = await enviarArquivos(`/imoveis/${imovelId}/fotos`, fd, p => { fill.style.width = `${Math.round(((i + p * lote.length) / arquivos.length) * 100)}%`; });
        enviadas += r.enviadas || 0;
        erros.push(...(r.erros || []));
        fotos = r.fotos || fotos;
        desenharFotos();
      } catch (err) { erros.push(err.message); }
    }
    fill.style.width = '100%';
    setTimeout(() => { barra.hidden = true; fill.style.width = '0'; }, 600);
    if (enviadas) toast(`${enviadas} foto(s) enviada(s).`);
    if (erros.length) toast(erros.slice(0, 2).join(' · '), 'erro');
    return enviadas;
  }

  const drop = $('#drop'), arq = $('#arquivos');
  arq.addEventListener('change', () => { enviar(arq.files); arq.value = ''; });
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { if (arrastando !== null) return; e.preventDefault(); drop.classList.add('is-over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, () => drop.classList.remove('is-over')));
  drop.addEventListener('drop', e => { if (arrastando !== null) return; e.preventDefault(); enviar(e.dataTransfer.files); });
  desenharFotos();

  function galeria(inicio = 0) {
    const lista = todas();
    if (!lista.length) return toast('Adicione fotos para visualizar a galeria.', 'erro');
    let atual = inicio;
    const m = modal({
      titulo: `Galeria — ${lista.length} foto(s)`, largo: true,
      corpo: `<div class="gallery-view"><div class="gallery-view__main"><img id="gv-img" alt=""></div>
        <div class="flex between"><button class="btn btn--ghost btn--sm" id="gv-ant">${ic('left')} Anterior</button><span class="muted small" id="gv-n"></span><button class="btn btn--ghost btn--sm" id="gv-prox">Próxima ${ic('right')}</button></div>
        <div class="gallery-view__strip">${lista.map((f, i) => `<button type="button" data-gv="${i}" aria-label="Foto ${i + 1}"><img src="${esc(f.thumb || f.url)}" alt=""></button>`).join('')}</div></div>`
    });
    const mostrar = i => {
      atual = (i + lista.length) % lista.length;
      $('#gv-img', m.el).src = lista[atual].url;
      $('#gv-n', m.el).textContent = `${atual + 1} de ${lista.length}${atual === 0 ? ' · capa' : ''}`;
      $$('[data-gv]', m.el).forEach(b => b.classList.toggle('is-on', +b.dataset.gv === atual));
    };
    $('#gv-ant', m.el).addEventListener('click', () => mostrar(atual - 1));
    $('#gv-prox', m.el).addEventListener('click', () => mostrar(atual + 1));
    m.el.addEventListener('click', e => { const b = e.target.closest('[data-gv]'); if (b) mostrar(+b.dataset.gv); });
    m.el.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') mostrar(atual - 1); if (e.key === 'ArrowRight') mostrar(atual + 1); });
    mostrar(atual);
  }
  $('#ver-galeria').addEventListener('click', () => galeria(0));

  /* --------- Salvar / publicar --------- */
  const dados = publicar => {
    const d = {};
    for (const el of form.elements) {
      if (!el.name || el.disabled) continue;
      d[el.name] = el.type === 'checkbox' ? el.checked : el.value;
    }
    for (const k of MONEY) d[k] = paraNumero(d[k]);
    for (const k of NUMS) d[k] = Number(d[k]) || 0;
    for (const k of ['area_util', 'area_total']) d[k] = d[k] === '' ? null : Number(d[k]);
    d.prioridade = Number(d.prioridade) || 0;
    d.comodidades = comodidades;
    d.publicado = publicar;
    return d;
  };

  async function salvar(modo, btn) {
    limparErros(form);
    const publicar = modo === 'publicar';
    const d = dados(publicar);
    // checagem rápida antes de ir ao servidor
    const faltam = {};
    if (!d.titulo || d.titulo.length < 3) faltam.titulo = 'Informe o título do anúncio.';
    if (!d.tipo) faltam.tipo = 'Escolha o tipo.';
    if (publicar) {
      if (!(d.finalidade === 'venda' ? d.valor_venda : d.valor_aluguel)) faltam[d.finalidade === 'venda' ? 'valor_venda' : 'valor_aluguel'] = 'Informe o valor para publicar.';
      if (!d.bairro) faltam.bairro = 'Informe o bairro para publicar.';
      if (!d.descricao || d.descricao.length < 40) faltam.descricao = 'Escreva uma descrição com pelo menos 40 caracteres.';
      if (!todas().length) faltam._fotos = 'Adicione pelo menos uma foto.';
    }
    if (Object.keys(faltam).length) {
      return mostrarErros(form, { message: faltam._fotos && Object.keys(faltam).length === 1 ? 'Adicione pelo menos uma foto para publicar.' : 'Complete os campos destacados.', campos: faltam });
    }

    await comBotao(btn, async () => {
      try {
        if (im) {
          await put(`/imoveis/${im.id}`, d);
          alterado = false;
          toast(publicar ? (im.publicado ? 'Imóvel atualizado no site.' : 'Imóvel publicado! Já está no site.') : (im.publicado ? 'Imóvel retirado do site e salvo como rascunho.' : 'Rascunho salvo.'));
          telaImovel(im.id);
          return;
        }
        // novo: cria como rascunho → envia fotos → publica
        const novo = await post('/imoveis', { ...d, publicado: false });
        alterado = false;
        if (fila.length) {
          const enviadas = await subir(novo.id, fila.map(f => f.arquivo));
          fila.forEach(f => URL.revokeObjectURL(f.url));
          if (!enviadas && publicar) {
            toast('Imóvel salvo como rascunho, mas as fotos não foram enviadas. Tente adicioná-las de novo.', 'erro');
            location.hash = `#/imoveis/${novo.id}`;
            return;
          }
        }
        if (publicar) {
          try { await patch(`/imoveis/${novo.id}/publicacao`, { publicado: true }); toast(`Imóvel ${novo.codigo} publicado! Já está no site.`); }
          catch (err) { toast(`Salvo como rascunho: ${err.message}`, 'erro'); }
        } else toast(`Rascunho ${novo.codigo} salvo.`);
        location.hash = `#/imoveis/${novo.id}`;
      } catch (err) {
        if (err.campos?._fotos) err.message = err.campos._fotos;
        mostrarErros(form, err);
      }
    });
  }
  $$('[data-salvar]').forEach(b => b.addEventListener('click', () => salvar(b.dataset.salvar, b)));
  form.addEventListener('submit', e => e.preventDefault());

  $('#excluir')?.addEventListener('click', async () => {
    const ok = await confirmar({ titulo: 'Excluir imóvel?', texto: `O imóvel <b>${esc(im.codigo)} — ${esc(im.titulo)}</b> e todas as ${fotos.length} foto(s) serão apagados e ele sai do site. As consultas continuam no histórico. Esta ação não pode ser desfeita.`, botao: 'Excluir imóvel' });
    if (!ok) return;
    try { await del(`/imoveis/${im.id}`); alterado = false; toast('Imóvel excluído.'); location.hash = '#/imoveis'; }
    catch (err) { toast(err.message, 'erro'); }
  });

  // limpa o aviso de saída ao trocar de tela
  const sair = () => { if (!location.hash.startsWith(`#/imoveis/${im?.id ?? 'novo'}`)) { window.onbeforeunload = null; window.removeEventListener('hashchange', sair); } };
  window.addEventListener('hashchange', sair);
}
