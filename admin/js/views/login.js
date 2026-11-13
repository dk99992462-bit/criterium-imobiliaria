/* Login, recuperação e redefinição de senha */
import { get, post } from '../api.js';
import { $, esc, ic, lerForm, mostrarErros, limparErros, comBotao } from '../ui.js';
import { aposLogin } from '../app.js';

const LOGO = 'https://criteriumimobiliaria.com.br/wp-content/uploads/2023/02/logotipo-criterium.webp';

function moldura(conteudo) {
  document.title = 'Entrar — Painel Criterium';
  $('#app').innerHTML = `
  <div class="auth">
    <div class="auth__art">
      <img src="${LOGO}" alt="Criterium Imobiliária">
      <div>
        <h2>Gestão imobiliária <b>em um só lugar.</b></h2>
        <p>Imóveis, clientes e consultas do site reunidos em um painel simples, feito para o dia a dia da equipe Criterium.</p>
      </div>
      <small>Área restrita · acesso somente para a equipe</small>
    </div>
    <div class="auth__form"><div class="auth__box">${conteudo}</div></div>
  </div>`;
}

const campoSenha = (nome, rotulo, auto) => `
  <label class="field"><span>${rotulo}</span>
    <div class="pw"><input type="password" name="${nome}" autocomplete="${auto}" required>
    <button type="button" data-ver aria-label="Mostrar senha" aria-pressed="false">${ic('eye')}</button></div>
  </label>`;

function ligarVerSenha(raiz) {
  raiz.querySelectorAll('[data-ver]').forEach(b => b.addEventListener('click', () => {
    const inp = b.previousElementSibling;
    const mostrar = inp.type === 'password';
    inp.type = mostrar ? 'text' : 'password';
    b.innerHTML = ic(mostrar ? 'eyeoff' : 'eye');
    b.setAttribute('aria-pressed', mostrar);
    b.setAttribute('aria-label', mostrar ? 'Ocultar senha' : 'Mostrar senha');
    inp.focus();
  }));
}

export async function telaLogin(destino = '#/') {
  try {
    const s = await get('/auth/situacao', { silencioso: true });
    if (s.primeiroAcesso) return telaPrimeiroAcesso();
  } catch { /* segue para o login normal */ }
  moldura(`
    <h1>Entrar no painel</h1>
    <p>Use o e-mail e a senha cadastrados pelo administrador.</p>
    <form id="f-login" novalidate>
      <label class="field"><span>E-mail</span><input type="email" name="email" autocomplete="username" required autofocus></label>
      ${campoSenha('senha', 'Senha', 'current-password')}
      <div class="auth__links"><span></span><a href="#/recuperar">Esqueci minha senha</a></div>
      <button class="btn btn--dark btn--block" type="submit">Entrar ${ic('arrow')}</button>
    </form>
    <p class="auth__alt">Ainda não tem acesso? <a href="#/solicitar">Solicitar acesso</a></p>
    <p class="auth__foot">Novos acessos só funcionam depois da aprovação de um administrador.</p>`);
  const f = $('#f-login');
  ligarVerSenha(f);
  f.addEventListener('submit', async e => {
    e.preventDefault();
    limparErros(f);
    const d = lerForm(f);
    if (!d.email || !d.senha) return mostrarErros(f, { message: 'Preencha e-mail e senha.', campos: { ...(d.email ? {} : { email: 'Informe seu e-mail.' }), ...(d.senha ? {} : { senha: 'Informe sua senha.' }) } });
    await comBotao(f.querySelector('button[type=submit]'), async () => {
      try {
        const r = await post('/auth/login', d);
        aposLogin(r.usuario, destino.startsWith('#/redefinir') || destino === '#/sair' ? '#/' : destino);
      } catch (err) {
        f.insertAdjacentHTML('afterbegin', `<div class="alert alert--erro" data-form-erro>${ic('alert')}<span>${esc(err.message)}</span></div>`);
        f.elements.senha.value = '';
        f.elements.senha.focus();
      }
    });
  });
}

function telaPrimeiroAcesso() {
  moldura(`
    <h1>Primeiro acesso</h1>
    <p>Ainda não há administradores. Crie o seu acesso para começar a usar o painel.</p>
    <div class="alert alert--info">${ic('shield')}<span>Por segurança, é preciso o <b>código de configuração</b> que aparece nos registros da hospedagem (Vercel → projeto → <b>Logs</b>, procure por "primeiro-acesso").</span></div>
    <form id="f-setup" novalidate>
      <label class="field"><span>Código de configuração</span><input name="codigo" autocomplete="off" required maxlength="20" autofocus></label>
      <label class="field"><span>Seu nome</span><input name="nome" autocomplete="name" required maxlength="120"></label>
      <label class="field"><span>E-mail de acesso</span><input type="email" name="email" autocomplete="username" required></label>
      ${campoSenha('senha', 'Crie uma senha', 'new-password')}
      ${campoSenha('repete', 'Repita a senha', 'new-password')}
      <button class="btn btn--dark btn--block" type="submit">Criar acesso e entrar ${ic('arrow')}</button>
    </form>
    <p class="auth__foot">Use pelo menos 8 caracteres, com letras e números. Este formulário some depois que o primeiro administrador é criado.</p>`);
  const f = $('#f-setup');
  ligarVerSenha(f);
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const d = lerForm(f);
    if (d.senha !== d.repete) return mostrarErros(f, { message: 'As senhas não conferem.', campos: { repete: 'Digite a mesma senha nos dois campos.' } });
    await comBotao(f.querySelector('button[type=submit]'), async () => {
      try {
        const r = await post('/auth/primeiro-acesso', { codigo: d.codigo, nome: d.nome, email: d.email, senha: d.senha });
        aposLogin(r.usuario, '#/configuracoes');
      } catch (err) { mostrarErros(f, err); }
    });
  });
}

export function telaSolicitar() {
  moldura(`
    <a href="#/login" class="back">${ic('back')} Voltar para o login</a>
    <h1>Solicitar acesso</h1>
    <p>Preencha seus dados. Um administrador da Criterium vai analisar o pedido e liberar o seu acesso.</p>
    <form id="f-sol" novalidate>
      <label class="hp" aria-hidden="true">Site<input name="site" tabindex="-1" autocomplete="off"></label>
      <label class="field"><span>Nome completo</span><input name="nome" autocomplete="name" required maxlength="120" autofocus></label>
      <label class="field"><span>E-mail</span><input type="email" name="email" autocomplete="username" required></label>
      ${campoSenha('senha', 'Crie uma senha', 'new-password')}
      ${campoSenha('repete', 'Repita a senha', 'new-password')}
      <button class="btn btn--dark btn--block" type="submit">Enviar pedido</button>
    </form>
    <p class="auth__foot">Use pelo menos 8 caracteres, com letras e números. Você recebe acesso de Atendente ou Administrador, conforme a aprovação.</p>`);
  const f = $('#f-sol');
  ligarVerSenha(f);
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const d = lerForm(f);
    if (d.senha !== d.repete) return mostrarErros(f, { message: 'As senhas não conferem.', campos: { repete: 'Digite a mesma senha nos dois campos.' } });
    await comBotao(f.querySelector('button[type=submit]'), async () => {
      try {
        const r = await post('/auth/solicitar', { nome: d.nome, email: d.email, senha: d.senha, site: d.site });
        f.innerHTML = `<div class="alert alert--ok">${ic('check')}<span>${esc(r.mensagem)}</span></div><a href="#/login" class="btn btn--ghost btn--block">Voltar para o login</a>`;
      } catch (err) { mostrarErros(f, err); }
    });
  });
}

export function telaRecuperar() {
  moldura(`
    <a href="#/login" class="back">${ic('back')} Voltar para o login</a>
    <h1>Recuperar senha</h1>
    <p>Informe o e-mail do seu acesso. Enviaremos um link para você criar uma nova senha.</p>
    <form id="f-rec" novalidate>
      <label class="field"><span>E-mail</span><input type="email" name="email" autocomplete="username" required autofocus></label>
      <button class="btn btn--dark btn--block" type="submit">Enviar link</button>
    </form>
    <p class="auth__foot">Não recebeu? Confira a caixa de spam ou peça ao administrador para redefinir sua senha em Usuários.</p>`);
  const f = $('#f-rec');
  f.addEventListener('submit', async e => {
    e.preventDefault();
    await comBotao(f.querySelector('button'), async () => {
      try {
        const r = await post('/auth/recuperar', lerForm(f));
        f.innerHTML = `<div class="alert alert--ok">${ic('check')}<span>${esc(r.mensagem)}</span></div><a href="#/login" class="btn btn--ghost btn--block">Voltar para o login</a>`;
      } catch (err) { mostrarErros(f, err); }
    });
  });
}

export function telaRedefinir(token) {
  moldura(`
    <h1>Criar nova senha</h1>
    <p>Escolha uma senha com pelo menos 8 caracteres, misturando letras e números.</p>
    <form id="f-redef" novalidate>
      ${campoSenha('senha', 'Nova senha', 'new-password')}
      ${campoSenha('repete', 'Repita a nova senha', 'new-password')}
      <button class="btn btn--dark btn--block" type="submit">Salvar e entrar</button>
    </form>`);
  const f = $('#f-redef');
  ligarVerSenha(f);
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const d = lerForm(f);
    if (d.senha !== d.repete) return mostrarErros(f, { message: 'As senhas não conferem.', campos: { repete: 'Digite a mesma senha nos dois campos.' } });
    await comBotao(f.querySelector('button[type=submit]'), async () => {
      try {
        await post('/auth/redefinir', { token: decodeURIComponent(token), senha: d.senha });
        f.innerHTML = `<div class="alert alert--ok">${ic('check')}<span>Senha criada com sucesso. Entre com a nova senha.</span></div><a href="#/login" class="btn btn--dark btn--block">Ir para o login</a>`;
        history.replaceState(null, '', '#/login');
      } catch (err) { mostrarErros(f, err); }
    });
  });
}
