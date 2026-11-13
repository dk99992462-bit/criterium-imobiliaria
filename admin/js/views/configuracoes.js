/* Configurações do site (somente administrador) */
import { get, post, put, enviarArquivos } from '../api.js';
import { $, esc, ic, carregando, lerForm, mostrarErros, comBotao, toast } from '../ui.js';
import { estado } from '../app.js';

export async function telaConfiguracoes() {
  const tela = $('#tela');
  tela.innerHTML = carregando();
  const c = await get('/configuracoes');
  const campo = (nome, rotulo, extra = '', dica = '') => `<label class="field"><span>${rotulo}</span><input name="${nome}" value="${esc(c[nome] ?? '')}" ${extra}>${dica ? `<small class="hint">${dica}</small>` : ''}</label>`;

  tela.innerHTML = `
    <div class="page-head">
      <div><h1>Configurações</h1><p>Dados exibidos no cabeçalho, rodapé, botões de WhatsApp e página de contato do site.</p></div>
      <div class="page-head__actions"><a href="/" target="_blank" rel="noopener" class="btn btn--ghost">${ic('external')} Ver site</a></div>
    </div>
    <form id="f-config" novalidate>
      <div class="grid grid--main">
        <div class="stack">
          <section class="card">
            <div class="form-sec"><h3>Imobiliária</h3><p>Nome e frase de apresentação do rodapé.</p>
              <div class="row">${campo('nome', 'Nome da imobiliária', 'required maxlength="120"')}${campo('creci', 'CRECI', 'maxlength="30"')}</div>
              ${campo('slogan', 'Frase do rodapé', 'maxlength="200"')}
            </div>
            <div class="form-sec"><h3>Contato</h3><p>Usados nos links de WhatsApp, telefone e e-mail do site.</p>
              <div class="row">${campo('telefone', 'Telefone', 'required maxlength="30" placeholder="(11) 0000-0000"')}${campo('whatsapp', 'WhatsApp', 'required inputmode="tel"', 'Com DDD. Ex.: 11 99999-0000')}</div>
              <div class="row">${campo('email_vendas', 'E-mail comercial', 'type="email" required')}${campo('email_locacao', 'E-mail de locação', 'type="email"')}</div>
              ${campo('horario', 'Horário de atendimento', 'maxlength="120"')}
            </div>
            <div class="form-sec"><h3>Endereço</h3>
              ${campo('endereco_rua', 'Rua e número', 'maxlength="160"')}
              <div class="row row--4">${campo('endereco_bairro', 'Bairro', 'maxlength="80"')}${campo('endereco_cidade', 'Cidade', 'maxlength="80"')}${campo('endereco_uf', 'UF', 'maxlength="2"')}${campo('cep', 'CEP', 'maxlength="9"')}</div>
            </div>
            <div class="form-sec"><h3>Redes sociais e links</h3><p>Deixe em branco para esconder o ícone no rodapé.</p>
              <div class="row">${campo('instagram', 'Instagram', 'type="url" placeholder="https://instagram.com/…"')}${campo('facebook', 'Facebook', 'type="url" placeholder="https://facebook.com/…"')}</div>
              <div class="row">${campo('linkedin', 'LinkedIn', 'type="url"')}${campo('youtube', 'YouTube', 'type="url"')}</div>
              ${campo('area_cliente_url', 'Link da Área do cliente', 'type="url"', 'Portal externo aberto pelo botão "Área do cliente".')}
            </div>
          </section>
        </div>
        <aside class="stack">
          <section class="card"><div class="form-sec"><h3>Logotipo</h3><p>PNG ou WebP com fundo transparente, em versão clara (o site usa fundo escuro no topo e no rodapé).</p>
            <div class="gallery-view__main" id="logo-prev"><img src="${esc(c.logo_url)}" alt="Logotipo atual"></div>
            <label class="btn btn--ghost btn--block mt">${ic('upload')} Trocar logotipo<input type="file" id="logo" accept="image/png,image/webp,image/jpeg" hidden></label>
          </div></section>
          <section class="card"><div class="form-sec"><h3>Exibição no site</h3>
            <label class="switch"><span class="switch__txt"><b>Mostrar vendidos e alugados</b><small>Ligado: continuam no site com o selo "Vendido" ou "Alugado". Desligado: saem do site automaticamente.</small></span><input type="checkbox" name="exibir_negociados" ${c.exibir_negociados ? 'checked' : ''}></label>
          </div></section>
          <section class="card" id="importacao" hidden><div class="form-sec"><h3>Imóveis do site antigo</h3>
            <p>Traga para o sistema os imóveis que estavam no site anterior, com fotos. Os que já existem são ignorados.</p>
            <ul class="feed" id="imp-lista"></ul>
            <button type="button" class="btn btn--dark btn--block mt" id="imp-btn">${ic('download')} Importar imóveis</button>
          </div></section>
          <section class="card"><div class="form-sec"><h3>E-mails do sistema</h3>
            <p>${c._emailConfigurado ? `${ic('check')} Envio de e-mail configurado no servidor.` : 'O envio de e-mails (recuperação de senha e avisos) ainda não foi configurado no servidor. Veja o arquivo LEIA-ME, seção "E-mail".'}</p>
          </div></section>
        </aside>
      </div>
      <div class="savebar"><span class="savebar__info">As mudanças aparecem no site em até 1 minuto.</span><button class="btn btn--dark">${ic('check')} Salvar configurações</button></div>
    </form>`;

  /* Importação dos imóveis do site antigo */
  const desenharImportacao = lista => {
    $('#importacao').hidden = !lista.length;
    const faltam = lista.filter(i => !i.importado);
    $('#imp-lista').innerHTML = lista.map(i => `<li data-cod="${esc(i.codigo)}"><span class="feed__main"><b>${esc(i.codigo)} — ${esc(i.titulo)}</b><small>${i.fotos} fotos</small></span><span class="badge ${i.importado ? 'badge--ok' : 'badge--muted'}">${i.importado ? 'Importado' : 'Pendente'}</span></li>`).join('');
    $('#imp-btn').hidden = !faltam.length;
    $('#imp-btn').innerHTML = `${ic('download')} Importar ${faltam.length} imóvel(is)`;
    return faltam;
  };
  let faltam = [];
  get('/importacao').then(l => { faltam = desenharImportacao(l); }).catch(() => {});
  $('#imp-btn').addEventListener('click', e => comBotao(e.currentTarget, async () => {
    for (const i of faltam) {
      const li = $(`[data-cod="${CSS.escape(i.codigo)}"] .badge`);
      if (li) { li.className = 'badge badge--warn'; li.textContent = 'Importando…'; }
      try { await post(`/importacao/${encodeURIComponent(i.codigo)}`); }
      catch (err) { toast(err.message, 'erro'); break; }
    }
    faltam = desenharImportacao(await get('/importacao'));
    if (!faltam.length) toast('Imóveis importados e publicados no site.');
  }));

  const form = $('#f-config');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    await comBotao(form.querySelector('.savebar .btn'), async () => {
      try {
        await put('/configuracoes', lerForm(form));
        toast('Configurações salvas. O site já usa os novos dados.');
        estado.site = null;
      } catch (err) { mostrarErros(form, err); }
    });
  });
  $('#logo').addEventListener('change', async e => {
    const arq = e.target.files[0];
    if (!arq) return;
    const fd = new FormData();
    fd.append('logo', arq);
    try {
      const r = await enviarArquivos('/configuracoes/logo', fd);
      $('#logo-prev img').src = r.logo_url;
      document.querySelectorAll('.side__brand img').forEach(i => { i.src = r.logo_url; });
      toast('Logotipo atualizado no site.');
    } catch (err) { toast(err.message, 'erro'); }
    e.target.value = '';
  });
}
