// Manchetes por RSS (sem IA, sem chave). Só endereços fixos: nada do usuário vira URL.
// Lê todas as fontes ao mesmo tempo, junta, tira repetidas e intercala (a 1ª fonte da lista vem primeiro).
const FONTES = {
  brasil: [
    ['g1', 'https://g1.globo.com/rss/g1/'],
    ['Agência Brasil', 'https://agenciabrasil.ebc.com.br/rss/ultimasnoticias/feed.xml'],
    ['Google Notícias', 'https://news.google.com/rss?hl=pt-BR&gl=BR&ceid=BR:pt-419']
  ],
  roraima: [
    ['g1 Roraima', 'https://g1.globo.com/rss/g1/rr/roraima/'],
    ['Google Notícias', 'https://news.google.com/rss/search?q=Roraima+when:1d&hl=pt-BR&gl=BR&ceid=BR:pt-419']
  ]
};
const MAX_ITENS = { brasil: 10, roraima: 8 };
const IDADE_MAX_H = 48;

const limpar = (s) => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Math.min(Number(n), 0x10ffff))).replace(/&amp;/g, '&')
  .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const campo = (bloco, tag) => limpar((new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`).exec(bloco) || [])[1]);

// Resumo curto da matéria: pega o <description>, corta antes de listas de "veja também" e limita a ~220 letras.
const decodificar = (s) => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, ' ')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Math.min(Number(n), 0x10ffff))).replace(/&amp;/g, '&');
export function resumoDe(bloco, titulo) {
  const bruto = (/<(?:description|summary|content)(?:\s[^>]*)?>([\s\S]*?)<\/(?:description|summary|content)>/.exec(bloco) || [])[1];
  if (!bruto) return '';
  let t = decodificar(bruto).split(/<(?:ul|ol|li)\b/i)[0].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const norm = (x) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (t.length < 40 || norm(t).startsWith(norm(titulo).slice(0, 40))) return '';   // Google só repete o título
  if (t.length <= 220) return t;
  const corte = t.slice(0, 220), ponto = Math.max(corte.lastIndexOf('. '), corte.lastIndexOf('! '), corte.lastIndexOf('? '));
  return ponto > 100 ? corte.slice(0, ponto + 1) : corte.replace(/\s+\S*$/, '') + '…';
}

// Foto da matéria (estilo MSN): <media:content>, <media:thumbnail>, <enclosure> de imagem ou o primeiro <img> da descrição. Só https; senão vazio.
export function imagemDe(bloco) {
  const b = String(bloco);
  const ok = (u) => { u = decodificar(u).trim(); return /^https:\/\/[^\s"'<>]+$/.test(u) && !/\.(?:gif|svg)(?:\?|$)/i.test(u) && !/(?:pixel|tracking|1x1|blank)/i.test(u) ? u : ''; };
  const eImg = (tag) => /type=["']image\//i.test(tag) || /medium=["']image["']/i.test(tag) || (!/type=|medium=/i.test(tag));
  for (const m of b.matchAll(/<media:(?:content|thumbnail)\b([^>]*)>/gi)) {
    const u = (/url=["']([^"']+)["']/i.exec(m[1]) || [])[1];
    if (u && eImg(m[1]) && ok(u)) return ok(u);
  }
  for (const m of b.matchAll(/<enclosure\b([^>]*)>/gi)) {
    const u = (/url=["']([^"']+)["']/i.exec(m[1]) || [])[1];
    if (u && /type=["']image\//i.test(m[1]) && ok(u)) return ok(u);
  }
  const desc = decodificar((/<(?:description|content|summary)(?:\s[^>]*)?>([\s\S]*?)<\/(?:description|content|summary)>/.exec(b) || [])[1] || '');
  const im = /<img\b[^>]*\bsrc=["']([^"']+)["']/i.exec(desc);
  return im ? ok(im[1]) : '';
}

const FUSO = 'America/Boa_Vista';
const dia = (d) => d.toLocaleDateString('pt-BR', { timeZone: FUSO });
function formatarHora(data, agora) {
  if (isNaN(data)) return '';
  const h = data.toLocaleTimeString('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' });
  if (dia(data) === dia(agora)) return 'hoje ' + h;
  return data.toLocaleDateString('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit' }) + ' ' + h;
}

// Lê RSS (<item>) e Atom (<entry>). Devolve { titulo, url, hora, ts, fonte }.
export function lerFeed(xml, maximo = 12, agora = new Date()) {
  const itens = [];
  for (const [, , bloco] of String(xml).matchAll(/<(item|entry)[\s>]([\s\S]*?)<\/\1>/g)) {
    let titulo = campo(bloco, 'title');
    let url = campo(bloco, 'link') || ((/<link[^>]*href=["']([^"']+)["']/.exec(bloco) || [])[1] || '');
    url = limpar(url).replace(/\(/g, '%28').replace(/\)/g, '%29');
    // Google Notícias põe "Título - Veículo": o veículo vem também em <source>.
    let fonte = campo(bloco, 'source');
    if (fonte && titulo.endsWith(' - ' + fonte)) titulo = titulo.slice(0, -(fonte.length + 3)).trim();
    titulo = titulo.slice(0, 220);
    if (!titulo || !/^https:\/\/\S+$/.test(url)) continue;
    const data = new Date(campo(bloco, 'pubDate') || campo(bloco, 'published') || campo(bloco, 'updated') || campo(bloco, 'dc:date'));
    itens.push({ titulo, url, hora: formatarHora(data, agora), ts: isNaN(data) ? 0 : data.getTime(), fonte, resumo: resumoDe(bloco, titulo), imagem: imagemDe(bloco) });
    if (itens.length >= maximo) break;
  }
  return itens;
}

const chaveTitulo = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((p) => p.length > 2);
function parecidos(a, b) {
  const A = new Set(a), B = new Set(b);
  if (!A.size || !B.size) return false;
  let comuns = 0; for (const p of A) if (B.has(p)) comuns++;
  return comuns / Math.min(A.size, B.size) >= 0.7 && comuns >= 3;
}

// Junta as listas de cada fonte: tira velhas (mais de 48 h), repetidas e intercala uma de cada fonte por vez.
export function juntarFontes(listas, maximo = 10, agora = new Date()) {
  const limite = agora.getTime() - IDADE_MAX_H * 3600e3;
  const filas = listas.map((l) => {
    const recentes = l.itens.filter((n) => !n.ts || n.ts >= limite);
    return { nome: l.nome, itens: recentes.length ? recentes : [] };
  });
  const saida = [], chaves = [], usadas = new Set();
  for (let i = 0; saida.length < maximo && filas.some((f) => i < f.itens.length); i++) {
    for (const f of filas) {
      const n = f.itens[i];
      if (!n || saida.length >= maximo) continue;
      const k = chaveTitulo(n.titulo);
      if (chaves.some((c) => parecidos(c, k))) continue;
      chaves.push(k); usadas.add(f.nome);
      saida.push(Object.assign({}, n, { fonte: n.fonte || f.nome }));
    }
  }
  return { itens: saida, fontes: filas.map((f) => f.nome).filter((n) => usadas.has(n)) };
}

async function lerFonte([nome, url], buscar, agora) {
  const r = await buscar(url, {
    signal: AbortSignal.timeout(6000),
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Paulus/1.0)', 'Accept': 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.5' },
    cf: { cacheTtl: 300, cacheEverything: true }
  });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const xml = String(await r.text()).slice(0, 1500000);
  return { nome, itens: lerFeed(xml, 12, agora) };
}

export async function buscarNoticias(regiao, buscar = fetch, agora = new Date()) {
  const chave = regiao === 'roraima' ? 'roraima' : 'brasil';
  const lidas = await Promise.allSettled(FONTES[chave].map((f) => lerFonte(f, buscar, agora)));
  const listas = lidas.filter((x) => x.status === 'fulfilled').map((x) => x.value);
  const { itens, fontes } = juntarFontes(listas, MAX_ITENS[chave], agora);
  const atualizado = agora.toLocaleTimeString('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' });
  const dia = agora.toLocaleDateString('pt-BR', { timeZone: FUSO, weekday: 'long', day: 'numeric', month: 'long' });
  return { regiao: chave, fonte: fontes.join(', '), fontes, itens, atualizado, dia: dia.charAt(0).toUpperCase() + dia.slice(1), falhas: lidas.length - listas.length };
}
