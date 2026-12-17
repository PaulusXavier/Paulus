// Manchetes por RSS (sem IA, sem chave). Só endereços fixos: nada do usuário vira URL.
const FONTES = {
  brasil: [
    ['Google Notícias', 'https://news.google.com/rss?hl=pt-BR&gl=BR&ceid=BR:pt-419'],
    ['g1', 'https://g1.globo.com/rss/g1/'],
    ['Agência Brasil', 'https://agenciabrasil.ebc.com.br/rss/ultimasnoticias/feed.xml']
  ],
  roraima: [
    ['g1 Roraima', 'https://g1.globo.com/rss/g1/rr/roraima/'],
    ['Google Notícias', 'https://news.google.com/rss/search?q=Roraima+when:1d&hl=pt-BR&gl=BR&ceid=BR:pt-419']
  ]
};

const limpar = (s) => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Math.min(Number(n), 0x10ffff))).replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const campo = (bloco, tag) => limpar((new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`).exec(bloco) || [])[1]);

export function lerFeed(xml, maximo = 8) {
  const itens = [];
  for (const [, bloco] of String(xml).matchAll(/<item[\s>]([\s\S]*?)<\/item>/g)) {
    const titulo = campo(bloco, 'title').slice(0, 220), url = campo(bloco, 'link').replace(/\(/g, '%28').replace(/\)/g, '%29');
    if (!titulo || !/^https:\/\/\S+$/.test(url)) continue;
    const data = new Date(campo(bloco, 'pubDate'));
    const hora = isNaN(data) ? '' : data.toLocaleString('pt-BR', { timeZone: 'America/Boa_Vista', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    itens.push({ titulo, url, hora });
    if (itens.length >= maximo) break;
  }
  return itens;
}

export async function buscarNoticias(regiao, buscar = fetch) {
  const chave = regiao === 'roraima' ? 'roraima' : 'brasil';
  for (const [fonte, url] of FONTES[chave]) {
    try {
      const r = await buscar(url, { signal: AbortSignal.timeout(6000) });
      if (!r.ok) continue;
      const itens = lerFeed(await r.text());
      if (itens.length) return { regiao: chave, fonte, itens };
    } catch (e) { /* tenta a próxima fonte */ }
  }
  return { regiao: chave, fonte: '', itens: [] };
}
