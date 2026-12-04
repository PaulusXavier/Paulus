// Leitura de corpo de pedido com teto REAL de bytes + cabeçalhos de segurança das respostas do Worker.
// O Content-Length pode faltar (envio em partes) ou mentir; request.text() puxaria o corpo inteiro para a memória
// antes de qualquer conferência. Aqui a leitura para assim que passa do limite. Devolve { texto } ou { grande: true }.
export async function lerTextoLimitado(request, limite) {
  const declarado = Number(request.headers.get('Content-Length'));
  if (Number.isFinite(declarado) && declarado > limite * 4) return { grande: true };   // UTF-8: até 4 bytes por caractere
  if (!request.body || typeof request.body.getReader !== 'function') {
    const t = await request.text();
    return t.length > limite ? { grande: true } : { texto: t };
  }
  const leitor = request.body.getReader();
  const dec = new TextDecoder();
  let total = 0, texto = '';
  try {
    for (;;) {
      const r = await leitor.read();
      if (r.done) break;
      const parte = r.value instanceof Uint8Array ? r.value : new Uint8Array(r.value);
      total += parte.byteLength;
      if (total > limite * 4) { try { await leitor.cancel(); } catch (e) { /* encerrado */ } return { grande: true }; }
      texto += dec.decode(parte, { stream: true });
      if (texto.length > limite) { try { await leitor.cancel(); } catch (e) { /* encerrado */ } return { grande: true }; }
    }
    texto += dec.decode();
  } catch (e) { return { grande: true }; }
  return texto.length > limite ? { grande: true } : { texto: texto };
}

// A API só devolve JSON, texto de fluxo ou áudio; nada é página.
export const CABECALHOS_SEGURANCA = Object.freeze({
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()'
});
