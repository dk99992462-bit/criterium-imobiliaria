/* Usuários do painel (somente administrador) */
import { get, post, put } from '../api.js';
import { $, $$, esc, ic, carregando, relativo, data, modal, lerForm, mostrarErros, comBotao, toast, confirmar, ROT, iniciais, badge, num } from '../ui.js';
import { estado } from '../app.js';

export async function telaUsuarios() {
  const tela = $('#tela');
  tela.innerHTML = carregando();
  const todos = await get('/usuarios');
  const pedidos = todos.filter(u => !u.aprovado);
  const lista = todos.filter(u => u.aprovado);
  tela.innerHTML = `
    <div class="page-head">
      <div><h1>Usuários</h1><p>Quem pode acessar o painel. Administradores têm acesso completo; atendentes cuidam de imóveis, clientes e consultas.</p></div>
      <div class="page-head__actions"><button class="btn btn--dark" id="novo">${ic('userplus')} Adicionar usuário</button></div>
    </div>
    ${pedidos.length ? `<div class="card mb"><div class="card__head"><div><h2>Pedidos de acesso</h2><p>Pessoas que pediram acesso pela tela de login. Só entram depois de aprovadas.</p></div>${badge(`${pedidos.length} aguardando`, 'warn')}</div>
      <ul class="feed">${pedidos.map(u => `<li data-pedido="${u.id}">
        <span class="avatar">${esc(iniciais(u.nome))}</span>
        <span class="feed__main"><b>${esc(u.nome)}</b><small>${esc(u.email)} · pediu ${relativo(u.solicitado_em)}</small></span>
        <select class="input" data-papel aria-label="Permissão de ${esc(u.nome)}"><option value="atendente">Atendente</option><option value="admin">Administrador</option></select>
        <button class="btn btn--dark btn--xs" data-aprovar>${ic('check')} Aprovar</button>
        <button class="btn btn--ghost btn--xs" data-recusar>Recusar</button>
      </li>`).join('')}</ul></div>` : ''}
    <div class="card"><div class="table-wrap"><table class="table">
      <thead><tr><th>Usuário</th><th>Permissão</th><th>Situação</th><th class="hide-sm">Último acesso</th><th class="hide-sm">Clientes</th><th class="t-actions"></th></tr></thead>
      <tbody>${lista.map(u => `<tr>
        <td><div class="cell-flex"><span class="avatar">${esc(iniciais(u.nome))}</span><div><div class="t-main">${esc(u.nome)}${u.id === estado.usuario.id ? ' <span class="muted small">(você)</span>' : ''}</div><div class="t-sub">${esc(u.email)}</div></div></div></td>
        <td>${badge(ROT.papel[u.papel], u.papel === 'admin' ? 'dark' : 'accent')}</td>
        <td>${u.ativo ? badge('Ativo', 'ok') : badge('Desativado', 'muted')}</td>
        <td class="hide-sm">${u.ultimo_acesso ? relativo(u.ultimo_acesso) : 'Nunca entrou'}</td>
        <td class="hide-sm">${num(u.clientes)}</td>
        <td class="t-actions"><button class="btn btn--ghost btn--xs" data-senha="${u.id}">${ic('key')} Senha</button><button class="btn btn--ghost btn--xs" data-editar="${u.id}">${ic('edit')} Editar</button></td>
      </tr>`).join('')}</tbody></table></div></div>
    <div class="alert alert--info mt">${ic('shield')}<span>Não existe cadastro público: só um administrador cria acessos. Desativar um usuário encerra as sessões dele na hora e mantém o histórico de atendimentos.</span></div>`;

  const formUsuario = u => `<form id="f-user" novalidate>
    <label class="field"><span>Nome</span><input name="nome" required maxlength="120" value="${esc(u?.nome || '')}"></label>
    <label class="field"><span>E-mail de acesso</span><input name="email" type="email" required value="${esc(u?.email || '')}"></label>
    <label class="field"><span>Permissão</span><select name="papel">
      <option value="atendente" ${u?.papel === 'atendente' ? 'selected' : ''}>Atendente — imóveis, clientes e consultas</option>
      <option value="admin" ${u?.papel === 'admin' ? 'selected' : ''}>Administrador — acesso completo, configurações e usuários</option></select></label>
    ${u ? `<label class="switch"><span class="switch__txt"><b>Acesso ativo</b><small>Desligue para bloquear o login sem apagar o usuário.</small></span><input type="checkbox" name="ativo" ${u.ativo ? 'checked' : ''}></label>`
      : '<p class="small muted">Uma senha temporária será gerada e mostrada uma única vez para você repassar. No primeiro acesso, a pessoa pode trocá-la em "Alterar minha senha".</p>'}
  </form>`;

  const mostrarSenha = (nome, senha) => modal({
    titulo: 'Senha temporária',
    corpo: `<p>Repasse esta senha para <b>${esc(nome)}</b> por um canal seguro. Ela não será mostrada de novo.</p>
      <div class="secret"><span id="secret">${esc(senha)}</span><button class="btn btn--ghost btn--xs" id="copiar">${ic('copy')} Copiar</button></div>`,
    rodape: '<button class="btn btn--dark" data-fechar>Pronto</button>',
    aoAbrir: d => d.querySelector('#copiar').addEventListener('click', () => navigator.clipboard.writeText(senha).then(() => toast('Senha copiada.')))
  });

  $('#novo').addEventListener('click', () => {
    const m = modal({ titulo: 'Adicionar usuário', corpo: formUsuario(null), rodape: '<button class="btn btn--ghost" data-fechar>Cancelar</button><button class="btn btn--dark" id="ok">Criar acesso</button>' });
    const f = $('#f-user', m.el);
    const enviar = () => comBotao($('#ok', m.el), async () => {
      try { const r = await post('/usuarios', lerForm(f)); const nome = f.elements.nome.value; m.fechar(); telaUsuarios(); mostrarSenha(nome, r.senhaTemporaria); }
      catch (err) { mostrarErros(f, err); }
    });
    $('#ok', m.el).addEventListener('click', enviar);
    f.addEventListener('submit', e => { e.preventDefault(); enviar(); });
  });

  $$('[data-pedido]').forEach(li => {
    const u = pedidos.find(x => x.id === +li.dataset.pedido);
    $('[data-aprovar]', li).addEventListener('click', e => comBotao(e.currentTarget, async () => {
      const papel = $('[data-papel]', li).value;
      if (papel === 'admin' && !(await confirmar({ titulo: 'Aprovar como administrador?', texto: `${esc(u.nome)} terá acesso completo, incluindo Configurações e Usuários.`, botao: 'Aprovar como administrador', perigo: false }))) return;
      try { await post(`/usuarios/${u.id}/aprovar`, { papel }); toast(`${u.nome} já pode entrar no painel.`); telaUsuarios(); }
      catch (err) { toast(err.message, 'erro'); }
    }));
    $('[data-recusar]', li).addEventListener('click', async () => {
      if (!(await confirmar({ titulo: 'Recusar pedido?', texto: `O pedido de ${esc(u.nome)} (${esc(u.email)}) será apagado.`, botao: 'Recusar' }))) return;
      try { await post(`/usuarios/${u.id}/recusar`); toast('Pedido recusado.'); telaUsuarios(); }
      catch (err) { toast(err.message, 'erro'); }
    });
  });

  $$('[data-editar]').forEach(b => b.addEventListener('click', () => {
    const u = lista.find(x => x.id === +b.dataset.editar);
    const m = modal({ titulo: `Editar ${u.nome}`, corpo: formUsuario(u), rodape: '<button class="btn btn--ghost" data-fechar>Cancelar</button><button class="btn btn--dark" id="ok">Salvar</button>' });
    const f = $('#f-user', m.el);
    const enviar = () => comBotao($('#ok', m.el), async () => {
      const d = lerForm(f);
      if (u.ativo && !d.ativo && !(await confirmar({ titulo: 'Desativar acesso?', texto: `${esc(u.nome)} não conseguirá mais entrar no painel e será desconectado agora.`, botao: 'Desativar' }))) return;
      try { await put(`/usuarios/${u.id}`, d); toast('Usuário atualizado.'); m.fechar(); telaUsuarios(); }
      catch (err) { mostrarErros(f, err); }
    });
    $('#ok', m.el).addEventListener('click', enviar);
    f.addEventListener('submit', e => { e.preventDefault(); enviar(); });
  }));

  $$('[data-senha]').forEach(b => b.addEventListener('click', () => {
    const u = lista.find(x => x.id === +b.dataset.senha);
    const m = modal({
      titulo: `Redefinir senha de ${u.nome}`,
      corpo: `<p class="mb">Escolha como ${esc(u.nome.split(' ')[0])} vai receber o novo acesso. A senha atual deixa de funcionar e as sessões abertas são encerradas.</p>
        <label class="check"><input type="radio" name="modo" value="temporaria" checked> Gerar senha temporária agora (você repassa)</label>
        <label class="check"><input type="radio" name="modo" value="email" ${estado.emailConfigurado ? '' : 'disabled'}> Enviar link por e-mail para ${esc(u.email)}${estado.emailConfigurado ? '' : ' <span class="muted small">(e-mail não configurado no servidor)</span>'}</label>`,
      rodape: '<button class="btn btn--ghost" data-fechar>Cancelar</button><button class="btn btn--dark" id="ok">Redefinir senha</button>'
    });
    $('#ok', m.el).addEventListener('click', e => comBotao(e.currentTarget, async () => {
      const modo = m.el.querySelector('[name=modo]:checked').value;
      try {
        const r = await post(`/usuarios/${u.id}/senha`, { modo });
        m.fechar();
        if (r.senhaTemporaria) mostrarSenha(u.nome, r.senhaTemporaria); else toast(`Link enviado para ${u.email}.`);
      } catch (err) { toast(err.message, 'erro'); }
    }));
  }));
}
