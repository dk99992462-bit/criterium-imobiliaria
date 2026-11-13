/* Limitador de tentativas em memória (janela deslizante simples). */
const baldes = new Map();

export function limitar({ chave, max, janelaMs }) {
  const agora = Date.now();
  const lista = (baldes.get(chave) || []).filter(t => agora - t < janelaMs);
  if (lista.length >= max) {
    baldes.set(chave, lista);
    const espera = Math.ceil((janelaMs - (agora - lista[0])) / 60000);
    return { bloqueado: true, minutos: Math.max(1, espera) };
  }
  lista.push(agora);
  baldes.set(chave, lista);
  return { bloqueado: false };
}

export function limparChave(chave) { baldes.delete(chave); }

// Faxina periódica para não crescer sem limite
setInterval(() => {
  const agora = Date.now();
  for (const [k, v] of baldes) if (!v.some(t => agora - t < 3600_000)) baldes.delete(k);
}, 10 * 60_000).unref();
