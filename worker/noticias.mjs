// Manchetes por RSS (sem IA, sem chave). Só endereços fixos: nada do usuário vira URL.
// Lê todas as fontes ao mesmo tempo, junta, tira repetidas e intercala (a 1ª fonte da lista vem primeiro).
// Publicam menos que os portais, por isso têm prazo maior (4º campo, em horas). Se o feed falhar, usa o Google Notícias.
const PSICOLOGIA = [
  ['CFP', 'https://site.cfp.org.br/feed/', 'https://news.google.com/rss/search?q=site:site.cfp.org.br+when:7d&hl=pt-BR&gl=BR&ceid=BR:pt-419', 168],
  ['APA (em inglês)', 'https://www.apa.org/news/apa/rss.xml', 'https://news.google.com/rss/search?q=site:apa.org/news+when:14d&hl=en-US&gl=US&ceid=US:en', 336]
];
const FONTES = {
  brasil: [
    ['g1', 'https://g1.globo.com/rss/g1/'],
    ['Agência Brasil', 'https://agenciabrasil.ebc.com.br/rss/ultimasnoticias/feed.xml'],
    ['Google Notícias', 'https://news.google.com/rss?hl=pt-BR&gl=BR&ceid=BR:pt-419'],
    // Portais dos ministérios (gov.br). Cada um tenta o RSS da coleção de notícias e, se não vier feed, lê a lista de notícias da página.
    ['MDS', 'https://www.gov.br/mds/pt-br/noticias-e-conteudos/Noticias/RSS', 'https://www.gov.br/mds/pt-br/noticias-e-conteudos/Noticias'],
    ['Ministério da Saúde', 'https://www.gov.br/saude/pt-br/assuntos/noticias/RSS', 'https://www.gov.br/saude/pt-br/assuntos/noticias'],
    ['MEC', 'https://www.gov.br/mec/pt-br/assuntos/noticias/RSS', 'https://www.gov.br/mec/pt-br/assuntos/noticias'],
    // Psicologia (CFP e APA), definidas acima.
    ...PSICOLOGIA
  ],
  roraima: [
    ['g1 Roraima', 'https://g1.globo.com/rss/g1/rr/roraima/'],
    ['Folha BV', 'https://www.folhabv.com.br/feed/', 'https://news.google.com/rss/search?q=site:folhabv.com.br+when:2d&hl=pt-BR&gl=BR&ceid=BR:pt-419'],
    ['Google Notícias', 'https://news.google.com/rss/search?q=Roraima+when:1d&hl=pt-BR&gl=BR&ceid=BR:pt-419'],
    ['Boa Vista', 'https://news.google.com/rss/search?q=%22Boa+Vista%22+Roraima+when:2d&hl=pt-BR&gl=BR&ceid=BR:pt-419']
  ]
};
// Temas: buscas fixas no Google Notícias. O nome do tema só escolhe uma linha desta lista; nada digitado vira URL.
const TEMAS = { politica: 'política', economia: 'economia', esportes: 'esportes', saude: 'saúde', educacao: 'educação', tecnologia: 'tecnologia', mundo: 'internacional', seguranca: '"segurança pública" OR polícia', 'assistencia social': '"assistência social"', psicologia: '(psicologia OR "saúde mental")' };
// Temas do g1 também leem o feed direto (vem com foto e resumo). Em Roraima ficam só as buscas, porque esses feeds são nacionais.
const SECAO_G1 = { politica: 'politica', economia: 'economia', tecnologia: 'tecnologia', mundo: 'mundo', saude: 'saude', educacao: 'educacao' };
const fontesDoTema = (tema, regiao) => (tema === 'psicologia' && regiao !== 'roraima' ? PSICOLOGIA : []).concat(regiao !== 'roraima' && Object.hasOwn(SECAO_G1, tema) ? [['g1', 'https://g1.globo.com/rss/g1/' + SECAO_G1[tema] + '/']] : []).concat([['Google Notícias', 'https://news.google.com/rss/search?q=' + encodeURIComponent((regiao === 'roraima' ? 'Roraima ' : '') + TEMAS[tema]) + '+when:2d&hl=pt-BR&gl=BR&ceid=BR:pt-419']]);
const MAX_ITENS = { brasil: 18, roraima: 14 };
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

// Junta as listas de cada fonte: tira velhas (mais de 48 h, salvo fonte com prazo próprio), repetidas e intercala uma de cada fonte por vez.
export function juntarFontes(listas, maximo = 10, agora = new Date()) {
  const filas = listas.map((l) => {
    const limite = agora.getTime() - (l.idadeH || IDADE_MAX_H) * 3600e3;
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
  const peso = (n) => { const k = chaveTitulo(n.titulo); return filas.filter((f) => f.itens.some((m) => parecidos(chaveTitulo(m.titulo), k))).length; };
  const pesos = new Map(saida.map((n) => [n, peso(n)]));
  for (const n of saida) n.cobertura = pesos.get(n);
  saida.sort((a, b) => pesos.get(b) - pesos.get(a));
  return { itens: saida, fontes: filas.map((f) => f.nome).filter((n) => usadas.has(n)) };
}

// Lista de notícias de uma página de portal gov.br (quando não há feed RSS): links de matéria no formato .../noticias/2026/título,
// na ordem da página (a mais nova primeiro). Título = texto do link (ou da imagem); foto = <img> logo antes ou depois do link; data só se a página mostrar dd/mm/aaaa perto.
export function lerListaGov(html, base, maximo = 8, agora = new Date()) {
  const H = String(html || '').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, ' ');
  const itens = [], vistos = new Set();
  const ano = new Date(agora.getTime() - 4 * 3600e3).getUTCFullYear();
  for (const m of H.matchAll(/<a\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>([\s\S]*?)<\/a>/gi)) {
    let url = '';
    try { const u = new URL(decodificar(m[1] || m[2]).trim(), base); u.hash = ''; url = u.protocol === 'https:' && /(^|\.)gov\.br$/.test(u.hostname) ? u.href : ''; } catch (e) { url = ''; }
    if (!url || vistos.has(url) || !/\/noticias[^?#]*\/20\d\d\/[^/?#]+/i.test(new URL(url).pathname)) continue;
    if (!new RegExp('/(' + ano + '|' + (ano - 1) + ')/').test(new URL(url).pathname)) continue;
    const titulo = limpar(m[3].replace(/<img\b[^>]*>/gi, ' ')).slice(0, 220);
    if (titulo.length < 15 || /^(leia|saiba|ver|veja|mais|continue|acesse)\b/i.test(titulo)) continue;
    vistos.add(url);
    const ini = m.index, fim = m.index + m[0].length;
    const em = H.slice(Math.max(0, ini - 700), fim + 900);
    const im = /<img\b[^>]*\b(?:data-src|src)\s*=\s*["']([^"']+)["']/i.exec(m[0]) || /<img\b[^>]*\b(?:data-src|src)\s*=\s*["']([^"']+)["']/i.exec(em);
    let imagem = '';
    if (im) { try { const iu = new URL(decodificar(im[1]), base); if (iu.protocol === 'https:' && !/\.(?:gif|svg)(?:\?|$)/i.test(iu.href) && !/(logo|icon|sprite|pixel)/i.test(iu.href)) imagem = iu.href; } catch (e) { imagem = ''; } }
    const dm = /\b(\d{2})\/(\d{2})\/(20\d\d)(?:[^0-9]{1,12}(\d{1,2})[h:](\d{2}))?/.exec(H.slice(fim, fim + 700));
    let ts = 0, hora = '';
    if (dm) { const d = new Date(`${dm[3]}-${dm[2]}-${dm[1]}T${String(dm[4] || '12').padStart(2, '0')}:${dm[5] || '00'}:00-04:00`); if (!isNaN(d)) { ts = d.getTime(); hora = formatarHora(d, agora); } }
    itens.push({ titulo, url, hora, ts, fonte: '', resumo: '', imagem });
    if (itens.length >= maximo) break;
  }
  return itens;
}

async function lerFonte([nome, url, pagina, idadeH], buscar, agora) {
  const tentativas = [url].concat(pagina ? [pagina] : []);
  let ultimo = null;
  for (const alvo of tentativas) {
    try {
      const r = await buscar(alvo, {
        signal: AbortSignal.timeout(6000),
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Paulus/1.0)', 'Accept': alvo === pagina ? 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5' : 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.5', 'Accept-Language': 'pt-BR,pt;q=0.9' },
        cf: { cacheTtl: 300, cacheEverything: true }
      });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const texto = String(await r.text()).slice(0, 1500000);
      const itens = /<(item|entry)[\s>]/.test(texto) ? lerFeed(texto, 12, agora) : (pagina ? lerListaGov(texto, alvo, 8, agora) : []);
      if (itens.length) return { nome, itens, idadeH };
      throw new Error('sem notícias');
    } catch (e) { ultimo = e; }
  }
  throw ultimo || new Error('falhou');
}

// Portais gov.br não mandam foto nem resumo na lista: busca o começo da página da matéria (og:image e og:description) para até 6 itens,
// ao mesmo tempo e com prazo curto. Só https em gov.br; qualquer falha deixa o item como está.
export function metaDaPagina(html) {
  const H = String(html || '').slice(0, 120000);
  const pega = (nome) => {
    for (const m of H.matchAll(/<meta\b[^>]*>/gi)) {
      const t = m[0];
      if (!new RegExp(`(?:property|name)\\s*=\\s*["']${nome}["']`, 'i').test(t)) continue;
      const c = /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(t);
      if (c) return decodificar(c[1] != null ? c[1] : c[2]).replace(/\s+/g, ' ').trim();
    }
    return '';
  };
  let imagem = pega('og:image') || pega('twitter:image');
  if (!/^https:\/\/[^\s"'<>]+$/.test(imagem) || /\.(?:gif|svg)(?:\?|$)/i.test(imagem) || /(logo|icon|sprite|pixel)/i.test(imagem)) imagem = '';
  let resumo = pega('og:description') || pega('description');
  if (resumo.length > 220) { const corte = resumo.slice(0, 220), ponto = Math.max(corte.lastIndexOf('. '), corte.lastIndexOf('! ')); resumo = ponto > 100 ? corte.slice(0, ponto + 1) : corte.replace(/\s+\S*$/, '') + '…'; }
  return { imagem, resumo: resumo.length < 40 ? '' : resumo };
}
async function enriquecerGov(itens, buscar) {
  const alvos = itens.filter((n) => (!n.imagem || !n.resumo) && /^https:\/\/(?:[a-z0-9-]+\.)*gov\.br\//i.test(n.url)).slice(0, 6);
  await Promise.allSettled(alvos.map(async (n) => {
    const r = await buscar(n.url, { signal: AbortSignal.timeout(3500), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Paulus/1.0)', 'Accept': 'text/html,*/*;q=0.5', 'Accept-Language': 'pt-BR,pt;q=0.9' }, cf: { cacheTtl: 900, cacheEverything: true } });
    if (!r.ok) return;
    const m = metaDaPagina(await r.text());
    if (!n.imagem && m.imagem) n.imagem = m.imagem;
    if (!n.resumo && m.resumo && !/^gov\.br$/i.test(m.resumo)) n.resumo = m.resumo;
  }));
}

export async function buscarNoticias(regiao, buscar = fetch, agora = new Date(), tema = '') {
  const chave = regiao === 'roraima' ? 'roraima' : 'brasil';
  const lidas = await Promise.allSettled((Object.hasOwn(TEMAS, tema) ? fontesDoTema(tema, chave) : FONTES[chave]).map((f) => lerFonte(f, buscar, agora)));
  const listas = lidas.filter((x) => x.status === 'fulfilled').map((x) => x.value);
  const { itens, fontes } = juntarFontes(listas, MAX_ITENS[chave], agora);
  try { await enriquecerGov(itens, buscar); } catch (e) { /* só enfeite */ }
  const atualizado = agora.toLocaleTimeString('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' });
  const dia = agora.toLocaleDateString('pt-BR', { timeZone: FUSO, weekday: 'long', day: 'numeric', month: 'long' });
  return { regiao: chave, tema: Object.hasOwn(TEMAS, tema) ? tema : '', fonte: fontes.join(', '), fontes, itens, atualizado, dia: dia.charAt(0).toUpperCase() + dia.slice(1), falhas: lidas.length - listas.length };
}
