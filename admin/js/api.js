/* Cliente da API do painel: JSON, cabeçalho anti-CSRF e tratamento de sessão expirada */

export class ErroApi extends Error {
  constructor(status, mensagem, campos) {
    super(mensagem);
    this.status = status;
    this.campos = campos || {};
  }
}

let aoExpirar = () => {};
export const definirAoExpirar = fn => { aoExpirar = fn; };

export async function api(metodo, url, corpo, { form, silencioso } = {}) {
  const headers = { 'X-Requested-With': 'criterium', Accept: 'application/json' };
  let body;
  if (form) body = form;
  else if (corpo !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(corpo); }
  let r;
  try {
    r = await fetch('/api/admin' + url, { method: metodo, headers, body, credentials: 'same-origin' });
  } catch {
    throw new ErroApi(0, 'Sem conexão com o servidor. Verifique sua internet e tente de novo.');
  }
  const json = (r.headers.get('content-type') || '').includes('json') ? await r.json().catch(() => ({})) : {};
  if (r.status === 401 && !url.startsWith('/auth/login') && !silencioso) aoExpirar();
  if (!r.ok) throw new ErroApi(r.status, json.erro || 'Algo deu errado. Tente novamente.', json.campos);
  return json;
}

export const get = (url, opts) => api('GET', url, undefined, opts);
export const post = (url, corpo, opts) => api('POST', url, corpo, opts);
export const put = (url, corpo) => api('PUT', url, corpo);
export const patch = (url, corpo) => api('PATCH', url, corpo);
export const del = url => api('DELETE', url);

/* Upload com progresso (XMLHttpRequest permite acompanhar o envio) */
export function enviarArquivos(url, form, aoProgresso) {
  return new Promise((ok, falha) => {
    const x = new XMLHttpRequest();
    x.open('POST', '/api/admin' + url);
    x.setRequestHeader('X-Requested-With', 'criterium');
    x.responseType = 'json';
    x.upload.onprogress = e => e.lengthComputable && aoProgresso?.(e.loaded / e.total);
    x.onload = () => {
      const j = x.response || {};
      if (x.status === 401) { aoExpirar(); return falha(new ErroApi(401, 'Sessão expirada.')); }
      if (x.status >= 400 && !j.enviadas) return falha(new ErroApi(x.status, j.erro || 'Falha no envio.'));
      ok(j);
    };
    x.onerror = () => falha(new ErroApi(0, 'Falha de conexão durante o envio.'));
    x.send(form);
  });
}

/* Download autenticado (CSV) */
export async function baixar(url, nomePadrao) {
  const r = await fetch('/api/admin' + url, { headers: { 'X-Requested-With': 'criterium' }, credentials: 'same-origin' });
  if (r.status === 401) { aoExpirar(); return; }
  if (!r.ok) throw new ErroApi(r.status, 'Não foi possível gerar o arquivo.');
  const blob = await r.blob();
  const nome = (r.headers.get('content-disposition') || '').match(/filename="([^"]+)"/)?.[1] || nomePadrao;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
