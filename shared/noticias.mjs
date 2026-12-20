// Pedido de manchetes: reconhece "principais notícias do dia" (e variações) e monta a resposta. Sem IA.
const ntcSemAcento = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// Palavras que podem acompanhar o pedido; qualquer outra palavra (ex.: "escrever", "mural", "bolsa") deixa a frase para a IA.
const NTC_LIVRES = new Set(('paulus me mostre mostra mostrar diga fale traga trazer procure busque buscar quero queria gostaria ver saber ler ' +
  'quais qual quem sao e eh as os o a de do da dos das no na nos nas em por favor pode poderia voce algumas novas ' +
  'principais ultimas recentes noticias noticia manchetes manchete novidades dia hoje agora brasil roraima boa vista rr ' +
  'o que esta estao acontecendo aconteceu rolou ai').split(' '));

export function ntcPedido(texto) {
  const t = ntcSemAcento(texto).replace(/[?.!,;:]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || t.length > 90) return null;
  const palavras = t.split(' ');
  if (palavras.length > 12 || palavras.some((p) => !NTC_LIVRES.has(p))) return null;
  const pedeNoticia = /\b(noticias?|manchetes?|novidades)\b/.test(t);
  const pedeAconteceu = /\bo que (esta acontecendo|aconteceu|rolou)\b/.test(t) && /\b(hoje|agora)\b/.test(t);
  if (!pedeNoticia && !pedeAconteceu) return null;
  return { regiao: /\b(roraima|boa vista|rr)\b/.test(t) ? 'roraima' : 'brasil' };
}

// Leitura em duas partes: "Em destaque" (cartões com resumo, fonte e hora) e "Mais notícias" (lista curta).
// Dados para os cartões do console (estilo MSN): só o que a tela precisa, com endereços https. null se não há notícia.
export function ntcCartoes(d) {
  const itens = ((d && d.itens) || []).filter((n) => n && n.titulo && /^https:\/\//.test(n.url || ''));
  if (!itens.length) return null;
  return { regiao: d.regiao === 'roraima' ? 'roraima' : 'brasil', dia: d.dia || '', atualizado: d.atualizado || '', fontes: d.fontes || [], falhas: d.falhas || 0,
    itens: itens.map((n) => ({ titulo: String(n.titulo), url: n.url, resumo: n.resumo || '', fonte: n.fonte || '', hora: n.hora || '', imagem: /^https:\/\//.test(n.imagem || '') ? n.imagem : '' })) };
}

export function ntcResposta(d) {
  const itens = (d && d.itens) || [];
  if (!itens.length) return 'Não consegui ler as manchetes agora (as fontes não responderam). Tente de novo em instantes.';
  const limpa = (s) => String(s).replace(/[\[\]*`>#]/g, '').trim();
  const meta = (n) => [n.fonte, n.hora].filter(Boolean).map(limpa).join(' · ');
  const nDestaque = Math.min(itens.length, d.regiao === 'roraima' ? 3 : 4);
  const cartoes = itens.slice(0, nDestaque).map((n, i) => {
    const linhas = [`> **${i + 1}. [${limpa(n.titulo)}](${n.url})**`];
    if (n.resumo) linhas.push('> ' + limpa(n.resumo));
    if (meta(n)) linhas.push('> ' + meta(n));
    return linhas.join('\n');
  });
  const demais = itens.slice(nDestaque).map((n, i) => `- [${limpa(n.titulo)}](${n.url})${meta(n) ? ' — ' + meta(n) : ''}`);
  const fontes = (d.fontes && d.fontes.length ? d.fontes : [d.fonte]).filter(Boolean).join(', ');
  const quando = [d.dia, d.atualizado ? `atualizado às ${d.atualizado} (horário de Boa Vista)` : ''].filter(Boolean).join(' · ');
  return ['### Principais notícias' + (d.regiao === 'roraima' ? ' de Roraima' : ' do Brasil'),
    quando,
    '#### Em destaque',
    cartoes.join('\n\n'),
    demais.length ? '#### Mais notícias\n\n' + demais.join('\n') : '',
    `Fontes: ${fontes}. Toque no título para ler a matéria.` +
      (d.falhas ? (d.falhas === 1 ? ' Uma fonte não respondeu agora.' : ` ${d.falhas} fontes não responderam agora.`) : '')
  ].filter(Boolean).join('\n\n');
}
