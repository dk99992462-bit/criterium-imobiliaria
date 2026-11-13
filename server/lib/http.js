/* Erros HTTP, wrapper assíncrono e validação de entrada */

export class ErroHttp extends Error {
  constructor(status, mensagem, campos) {
    super(mensagem);
    this.status = status;
    this.campos = campos;
  }
}
export const erro = (status, msg, campos) => new ErroHttp(status, msg, campos);

export const rota = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export function tratarErros(err, req, res, _next) {
  if (err instanceof ErroHttp) {
    return res.status(err.status).json({ erro: err.message, campos: err.campos });
  }
  if (err?.type === 'entity.too.large') return res.status(413).json({ erro: 'Conteúdo muito grande.' });
  if (err?.type === 'entity.parse.failed') return res.status(400).json({ erro: 'Dados inválidos.' });
  if (err?.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ erro: 'Cada foto pode ter no máximo 15 MB.' });
  if (err?.code === 'LIMIT_FILE_COUNT') return res.status(413).json({ erro: 'Envie no máximo 30 fotos por vez.' });
  if (err?.code === '23505') return res.status(409).json({ erro: 'Já existe um registro com esses dados.' });
  if (err?.code === '23514' || err?.code === '22P02') return res.status(400).json({ erro: 'Algum campo tem um valor inválido.' });
  console.error(`[erro] ${req.method} ${req.originalUrl}`, err);
  res.status(500).json({ erro: 'Erro interno. Tente novamente em instantes.' });
}

/*
 * Validação declarativa. Exemplo:
 *   const d = validar(req.body, { nome: { tipo: 'texto', obrigatorio: true, max: 120 } });
 * Tipos: texto, email, telefone, inteiro, numero, booleano, enum, lista, data, url
 */
const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validar(entrada, esquema, { parcial = false } = {}) {
  const src = entrada && typeof entrada === 'object' ? entrada : {};
  const out = {};
  const campos = {};
  for (const [k, r] of Object.entries(esquema)) {
    if (parcial && !(k in src)) continue;
    let v = src[k];
    if (typeof v === 'string') v = v.trim();
    const vazio = v === undefined || v === null || v === '';
    if (vazio) {
      if (r.obrigatorio) campos[k] = r.msg || 'Campo obrigatório.';
      else out[k] = r.tipo === 'booleano' ? Boolean(r.padrao) : r.tipo === 'lista' ? [] : (r.padrao ?? null);
      continue;
    }
    switch (r.tipo) {
      case 'texto':
      case 'url':
        v = String(v);
        if (r.max && v.length > r.max) { campos[k] = `Use no máximo ${r.max} caracteres.`; continue; }
        if (r.min && v.length < r.min) { campos[k] = `Use pelo menos ${r.min} caracteres.`; continue; }
        if (r.tipo === 'url' && !/^https?:\/\/[^\s]+$/i.test(v)) { campos[k] = 'Informe um endereço começando com https://'; continue; }
        break;
      case 'email':
        v = String(v).toLowerCase();
        if (v.length > 160 || !RE_EMAIL.test(v)) { campos[k] = 'E-mail inválido.'; continue; }
        break;
      case 'telefone': {
        v = String(v);
        const d = v.replace(/\D/g, '');
        if (d.length < 10 || d.length > 13) { campos[k] = 'Telefone inválido. Inclua o DDD.'; continue; }
        break;
      }
      case 'inteiro':
        v = Number(v);
        if (!Number.isInteger(v)) { campos[k] = 'Informe um número inteiro.'; continue; }
        if (r.min !== undefined && v < r.min) { campos[k] = `Mínimo ${r.min}.`; continue; }
        if (r.max !== undefined && v > r.max) { campos[k] = `Máximo ${r.max}.`; continue; }
        break;
      case 'numero':
        v = typeof v === 'number' ? v : Number(String(v).replace(/\./g, '').replace(',', '.'));
        if (!Number.isFinite(v)) { campos[k] = 'Informe um valor numérico.'; continue; }
        if (r.min !== undefined && v < r.min) { campos[k] = `Mínimo ${r.min}.`; continue; }
        if (r.max !== undefined && v > r.max) { campos[k] = `Máximo ${r.max}.`; continue; }
        break;
      case 'booleano':
        v = v === true || v === 'true' || v === '1' || v === 1 || v === 'on';
        break;
      case 'enum':
        if (!r.valores.includes(v)) { campos[k] = 'Opção inválida.'; continue; }
        break;
      case 'lista':
        if (!Array.isArray(v)) v = String(v).split(/\n|;/);
        v = v.map(x => String(x).trim()).filter(Boolean).slice(0, r.maxItens || 60).map(x => x.slice(0, r.max || 120));
        break;
      case 'data':
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v)) || Number.isNaN(Date.parse(v))) { campos[k] = 'Data inválida.'; continue; }
        break;
      default:
        break;
    }
    out[k] = v;
  }
  if (Object.keys(campos).length) throw erro(400, 'Confira os campos destacados.', campos);
  return out;
}

export const idParam = v => {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw erro(404, 'Registro não encontrado.');
  return n;
};

export function paginacao(q, padrao = 20) {
  const porPagina = Math.min(100, Math.max(1, Number(q.por_pagina) || padrao));
  const pagina = Math.max(1, Number(q.pagina) || 1);
  return { porPagina, pagina, offset: (pagina - 1) * porPagina };
}

/* Montador simples de WHERE com parâmetros posicionais */
export class Filtro {
  constructor() { this.conds = []; this.params = []; }
  p(v) { this.params.push(v); return `$${this.params.length}`; }
  add(sqlFn) { this.conds.push(sqlFn(this.p.bind(this))); return this; }
  get where() { return this.conds.length ? 'where ' + this.conds.join(' and ') : ''; }
}

export const normalizarTelefone = t => {
  let d = String(t || '').replace(/\D/g, '');
  if (d.length >= 12 && d.startsWith('55')) d = d.slice(2);
  return d || null;
};

export const csvEscape = v => {
  if (v === null || v === undefined) return '';
  const s = v instanceof Date ? v.toISOString() : String(v);
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
