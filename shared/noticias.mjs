// Pedido de manchetes: reconhece "principais notícias do dia" e monta a resposta. Sem IA.
export function ntcPedido(texto) {
  const t = String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[?.!,]/g, ' ').replace(/\s+/g, ' ').trim();
  const m = /^(?:paulus )?(?:(?:me )?(?:mostre|diga|traga|procure|busque|quero(?: ver| saber)?) )?(?:(?:quais|qual) (?:sao |e )?)?(?:as )?(principais |ultimas )?(?:noticias|manchetes)( do dia| de hoje| hoje)?( (?:em|de|do) (?:roraima|boa vista)| (?:do|no) brasil)?$/.exec(t);
  if (!m || !(m[1] || m[2])) return null;
  return { regiao: /roraima|boa vista/.test(m[3] || '') ? 'roraima' : 'brasil' };
}

export function ntcResposta(d) {
  const itens = (d && d.itens) || [];
  if (!itens.length) return 'Não encontrei manchetes agora. Tente de novo em instantes.';
  const limpa = (s) => String(s).replace(/[\[\]*`]/g, '');
  return '### Principais notícias' + (d.regiao === 'roraima' ? ' de Roraima' : '') + '\n\n' +
    itens.map((n, i) => `${i + 1}. [${limpa(n.titulo)}](${n.url})${n.hora ? ' · ' + n.hora : ''}`).join('\n') +
    `\n\nFonte: ${d.fonte}. Toque no título para ler a matéria.`;
}
