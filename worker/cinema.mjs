// Filmes em cartaz nos cinemas de Boa Vista (Cine Super K, Cine Araújo Multiplex Pátio Roraima e Cine Yanomax no Ingresso.com).
// Sem IA e sem chave. Só endereços fixos: nada do usuário vira URL. Lê os três sites ao mesmo tempo; um fora do ar não derruba os outros.
// Os sites não têm API pública: o HTML é lido como a SEQUÊNCIA DE TEXTOS E LINKS da página (não depende de classes CSS), o que aguenta
// pequenas mudanças de layout. Se um site mudar demais, ele aparece como "falhou/sem sessões" e o chat manda o link.
const FONTES = [
  { id: 'superk', nome: 'Cine Super K', url: 'https://cinesuperk.com/', endereco: 'Av. Capitão Ene Garcez, 1883, Mecejana', ler: lerSuperK },
  { id: 'araujo', nome: 'Cine Araújo · Multiplex Pátio Roraima', url: 'https://cinearaujo.com.br/multiplex-patio-roraima/programacao', pagina: 'https://cinearaujo.com.br/multiplex-patio-roraima', endereco: 'Av. João Alencar, s/n, Sala 204 E, Cauamé', ler: lerAraujo },
  { id: 'yanomax', nome: 'Cine Yanomax (Ingresso.com)', url: 'https://www.ingresso.com/cinema/cine-yanomax?city=boa-vista', endereco: 'Av. Ville Roy, 1544, Caçari', api: lerYanomax }
];

const decodificar = (s) => String(s || '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(Math.min(parseInt(n, 16), 0x10ffff)))
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Math.min(Number(n), 0x10ffff))).replace(/&amp;/g, '&');

// HTML -> lista de textos na ordem da página. Cada texto pode trazer o endereço do link que o contém: { t, href }.
// Cada tag vira um separador; o texto de um link recebe o href (só dos links que passam em "querHref").
export function textosDaPagina(html, querHref) {
  const limpo = String(html || '').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|svg|noscript|template)\b[\s\S]*?<\/\1>/gi, ' ');
  const marcado = limpo.replace(/<a\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>/gi, (m, a, b) => {
    const h = decodificar(a != null ? a : b).trim();
    return querHref && querHref(h) ? '\u0003\u0001' + h + '\u0002' : '\u0003';
  }).replace(/<[^>]+>/g, '\u0003');
  const saida = [];
  for (const bruto of marcado.split('\u0003')) {
    let href = '', t = bruto;
    const m = /^\s*\u0001([^\u0002]*)\u0002([\s\S]*)$/.exec(bruto);
    if (m) { href = m[1]; t = m[2]; }
    t = decodificar(t.replace(/[\u0001\u0002]/g, '')).replace(/\s+/g, ' ').trim();
    if (t || href) saida.push({ t, href });
  }
  return saida;
}

const absoluta = (h, base) => { try { const u = new URL(h, base); return u.protocol === 'https:' ? u.href : ''; } catch (e) { return ''; } };
const minutos = (m) => { const n = Number(m); return n >= 60 ? `${Math.floor(n / 60)}h ${String(n % 60).padStart(2, '0')}min` : `${n}min`; };
const ehClasse = (t) => /^(L|A?(?:10|12|14|16|18))$/i.test(String(t).trim());

// ---------- Cine Super K: página inicial; os filmes em cartaz levam a /cartaz/index.php?filme=... ----------
export function lerSuperK(html) {
  const T = textosDaPagina(html, (h) => /\/cartaz\/index\.php\?filme=/i.test(h));
  const filmes = [], vistos = new Set();
  for (let i = 0; i < T.length; i++) {
    const { t, href } = T[i];
    if (!href || !t || /^(comprar|ver|saiba)/i.test(t)) continue;     // o botão "Comprar ingresso" repete o endereço; o título é o link com nome do filme
    const url = absoluta(href, 'https://cinesuperk.com/');
    if (!url || vistos.has(url)) continue;
    vistos.add(url);
    const f = { titulo: t.slice(0, 120), url, classificacao: '', generos: '', duracao: '' };
    for (let j = i - 1; j >= Math.max(0, i - 4); j--) if (ehClasse(T[j].t)) { f.classificacao = T[j].t.toUpperCase(); break; }
    for (let j = i + 1; j <= Math.min(T.length - 1, i + 4); j++) {
      const m = /^(.{2,80}?)\s*•\s*(\d{2,3})\s*min/i.exec(T[j].t) || /^(.{2,80}?)\s*[•·]\s*(?:Estreia\s*\d{1,2}\/\d{1,2}\s*[•·]\s*)?(\d{2,3})\s*min/i.exec(T[j].t);
      if (m) { f.generos = m[1].trim(); f.duracao = minutos(m[2]); break; }
      if (T[j].href) break;
    }
    filmes.push(f);
  }
  return { filmes, status: filmes.length ? 'ok' : 'sem_sessoes' };
}

// ---------- Cine Araújo: página de programação (blocos por dia; cada filme tem "Gênero:", "Duração:" e as sessões) ----------
export function lerAraujo(html, base = 'https://cinearaujo.com.br/') {
  const T = textosDaPagina(html, (h) => /\/filme\/\d+\//.test(h));
  const campo = (i, rotulo) => {
    const re = new RegExp('^' + rotulo + '\\s*:?\\s*(.*)$', 'i');
    const m = re.exec(T[i].t);
    if (!m) return null;
    return m[1] ? m[1].trim() : ((T[i + 1] && !T[i + 1].href ? T[i + 1].t : '') || '').trim();
  };
  const blocos = [];
  for (let i = 0; i < T.length; i++) {
    if (!/^g[eê]nero\s*:/i.test(T[i].t)) continue;
    blocos.push({ g: i, generos: campo(i, 'g[eê]nero') });
  }
  if (!blocos.length) return { filmes: [], status: 'sem_sessoes' };
  const primeiroG = blocos[0].g;
  let preVenda = false;
  // "Pré-Venda" como rótulo de seção: só vale depois do 1º filme (o menu do topo também tem esse texto)
  let idxPre = -1; for (let j = primeiroG + 1; j < T.length; j++) if (/^pr[eé]-venda$/i.test(T[j].t)) { idxPre = j; break; }
  const proximoG = (k) => (k + 1 < blocos.length ? blocos[k + 1].g : T.length);
  const vistos = new Map();        // chave -> filme
  const diaAtual = new Set();      // títulos já vistos no dia corrente (repetiu = começou outro dia)
  let dia = 1;
  for (let k = 0; k < blocos.length; k++) {
    const g = blocos[k].g;
    // classificação: texto logo antes de "Gênero"; título e link: até 8 textos antes
    let ini = g - 1, classificacao = '';
    if (ini >= 0 && ehClasse(T[ini].t)) { classificacao = T[ini].t.toUpperCase(); ini--; }
    let titulo = '', url = '', estreia = false;
    for (let j = ini; j >= Math.max(0, ini - 8); j--) {
      if (T[j].href && T[j].t && !/^(ver|garanta|comprar|assist)/i.test(T[j].t)) { titulo = T[j].t; url = absoluta(T[j].href, base); break; }
    }
    if (!titulo) for (let j = ini; j >= Math.max(0, ini - 3); j--) if (T[j].t && !/^(assist|ver |[-•])/i.test(T[j].t) && !T[j].href) { titulo = T[j].t; break; }
    if (!titulo) continue;
    for (let j = ini; j >= Math.max(0, ini - 10); j--) { if (/^estreia$/i.test(T[j].t)) { estreia = true; break; } if (/^pr[eé]-venda$/i.test(T[j].t)) break; }
    if (idxPre !== -1 && idxPre < g) preVenda = true;     // depois do rótulo de seção "Pré-Venda" todo filme novo é pré-venda
    const chave = titulo.toLowerCase();
    let duracao = '';
    for (let j = g + 1; j < Math.min(g + 4, proximoG(k)); j++) { const d = campo(j, 'dura[cç][aã]o'); if (d) { duracao = d; break; } }
    // sessões do bloco: do "Gênero" até o próximo "Gênero". "expirado" = já passou; "comprar" = disponível; "Esgotado" = sem lugar
    const trecho = T.slice(g, proximoG(k)).map((x) => x.t).join(' ');
    const sess = [];
    let versao = '';   // DUB/LEG/NAC aparece antes dos horários da sala
    for (const m of trecho.matchAll(/\b(DUB|LEG|NAC|Dublado|Legendado|Nacional)\b|\b([Ee]xpirado|[Cc]omprar|[Ee]sgotado)\s+(\d{1,2}:\d{2})\b/g)) {
      if (m[1]) versao = /^dub/i.test(m[1]) ? 'dub' : /^leg/i.test(m[1]) ? 'leg' : 'nac';
      else sess.push({ estado: m[2].toLowerCase(), hora: m[3].padStart(5, '0'), versao });
    }
    const juntar = (lista) => {
      const porHora = new Map();
      for (const s of lista) {
        const e = porHora.get(s.hora) || { hora: s.hora, esgotado: true, versoes: [] };
        if (s.estado !== 'esgotado') e.esgotado = false;
        if (s.versao && e.versoes.indexOf(s.versao) === -1) e.versoes.push(s.versao);
        porHora.set(s.hora, e);
      }
      return [...porHora.values()].sort((a, b) => a.hora.localeCompare(b.hora));
    };
    if (diaAtual.has(chave)) { dia++; diaAtual.clear(); }
    diaAtual.add(chave);
    let f = vistos.get(chave);
    if (!f) {
      f = { titulo: titulo.slice(0, 120), url, classificacao, generos: (blocos[k].generos || '').slice(0, 80), duracao, estreia, preVenda, sessoes: [], sessoesHoje: null };
      vistos.set(chave, f);
      if (dia === 1) {
        f.sessoes = juntar(sess.filter((s) => s.estado !== 'expirado'));
        f.sessoesHoje = f.sessoes.length;
      }
    } else if (!f.url && url) f.url = url;
    if (dia === 2 && !f.amanha) f.amanha = juntar(sess);
  }
  const filmes = [...vistos.values()];
  // sessões de hoje: só vale se a página tinha mais de um dia (senão não dá para saber que o 1º bloco é "hoje")
  if (dia === 1) for (const f of filmes) { f.sessoesHoje = null; f.sessoes = []; }
  return { filmes, status: filmes.length ? 'ok' : 'sem_sessoes' };
}

// ---------- Ingresso.com (Cine Yanomax): a página só monta as sessões no navegador, então lê a API de conteúdo do próprio Ingresso ----------
// Endereços fixos; os códigos da cidade e do cinema vêm da própria API. A API só responde a pedidos vindos do Brasil.
const ING_API = 'https://api-content.ingresso.com/v0';
const ING_DIA = (d) => d.toLocaleDateString('en-CA', { timeZone: 'America/Boa_Vista' });   // AAAA-MM-DD

// dias = [{ date, movies: [{ title, rooms: [{ sessions }] }] }]
export function lerSessoesIngresso(dias, agora = new Date()) {
  const hoje = ING_DIA(agora), amanha = ING_DIA(new Date(agora.getTime() + 24 * 3600e3));
  const filmes = new Map();
  for (const dia of Array.isArray(dias) ? dias : []) for (const m of dia.movies || []) {
    if (!m || !m.title) continue;
    let f = filmes.get(m.title);
    if (!f) {
      const nota = String(m.contentRating || ''), num = /\d{2}/.exec(nota);
      const poster = (m.images || []).find((i) => i.type === 'PosterPortrait') || (m.images || [])[0];
      const https = (u) => (/^https:\/\//.test(u || '') ? u : '');
      f = { titulo: String(m.title).slice(0, 120), url: https(m.siteURLByTheater || m.siteURL), imagem: https(poster && poster.url),
        classificacao: /livre/i.test(nota) ? 'L' : num ? num[0] : '', generos: (m.genres || []).join(', ').slice(0, 80),
        duracao: Number(m.duration) > 0 ? minutos(m.duration) : '', estreia: false, preVenda: /^true$/i.test(String(m.inPreSale)), sessoes: [], sessoesHoje: null, amanha: [] };
      filmes.set(m.title, f);
    }
    if (dia.date !== hoje && dia.date !== amanha) continue;
    f.preVenda = false;   // tem sessão hoje ou amanhã: está em cartaz
    const porHora = new Map();
    let haviaHoje = false;
    for (const sala of m.rooms || []) for (const s of sala.sessions || []) {
      if (!/^\d{1,2}:\d{2}$/.test(s.time || '')) continue;
      if (dia.date === hoje) {
        haviaHoje = true;
        const quando = new Date((s.realDate || s.date || {}).localDate);
        if (quando < agora) continue;
      }
      const hora = s.time.padStart(5, '0'), e = porHora.get(hora) || { hora, esgotado: false, versoes: [] };
      for (const tipo of s.types || []) {
        const v = /^(dub|leg|nac)/i.exec(tipo.alias || '');
        if (v && e.versoes.indexOf(v[1].toLowerCase()) === -1) e.versoes.push(v[1].toLowerCase());
      }
      porHora.set(hora, e);
    }
    const lista = [...porHora.values()].sort((x, y) => x.hora.localeCompare(y.hora));
    if (dia.date === hoje) { f.sessoes = lista; f.sessoesHoje = haviaHoje ? lista.length : null; }
    else f.amanha = lista;
  }
  const lidos = [...filmes.values()];
  return { filmes: lidos, status: lidos.length ? 'ok' : 'sem_sessoes' };
}

async function lerYanomax(f, buscar, agora) {
  const json = async (caminho) => {
    const r = await buscar(ING_API + caminho, { signal: AbortSignal.timeout(7000), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Paulus/1.0)', 'Accept': 'application/json' }, cf: { cacheTtl: 300, cacheEverything: true } });
    if (r.status === 204) return null;   // a API responde 204 quando não há nada
    if (!r.ok) throw new Error('Ingresso.com respondeu HTTP ' + r.status);
    return JSON.parse(await r.text());
  };
  const estados = await json('/states');
  const cidade = ((estados || []).find((e) => e.uf === 'RR') || { cities: [] }).cities.find((c) => c.urlKey === 'boa-vista');
  if (!cidade) throw new Error('Ingresso.com não listou Boa Vista');
  const cinemas = await json(`/theaters/city/${encodeURIComponent(cidade.id)}/partnership/home`);
  const cine = ((cinemas && cinemas.items) || []).find((c) => /yanomax/i.test(c.urlKey || c.name || ''));
  if (!cine) throw new Error('Ingresso.com não listou o Cine Yanomax');
  const dias = await json(`/sessions/city/${encodeURIComponent(cidade.id)}/theater/${encodeURIComponent(cine.id)}/partnership/home`);
  return lerSessoesIngresso(dias, agora);
}

// Pôster de cada filme (estilo MSN), melhor esforço: cada <img> da página vai para o filme cujo link está mais perto dela
// (assim o pôster de um filme nunca vira o do vizinho). Só https; sem ícones, logos, gif ou svg.
// Sem pôster, o cartão no console mostra um fundo colorido com as iniciais. Nunca derruba a leitura dos filmes.
export function postersDe(html, filmes, base) {
  const saida = filmes.map(() => '');
  try {
    const H = String(html || '').replace(/&amp;/g, '&');
    const norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const posicoes = filmes.map((f) => {
      const pos = [];
      try {
        const u = new URL(f.url);
        for (const c of [u.href, u.pathname + u.search]) { let i = H.indexOf(c); while (i !== -1 && pos.length < 12) { pos.push(i); i = H.indexOf(c, i + c.length); } }
      } catch (e) { /* sem endereço válido */ }
      return pos;
    });
    const melhores = filmes.map(() => null);
    for (const m of H.matchAll(/<img\b[^>]*>/gi)) {
      const tag = m[0];
      const src = (/\b(?:data-src|data-lazy-src|data-original|src)\s*=\s*(?:"([^"]+)"|'([^']+)')/i.exec(tag) || []);
      let raw = (src[1] || src[2] || '').trim();
      const ss = /\bsrcset\s*=\s*(?:"([^"]+)"|'([^']+)')/i.exec(tag);
      if (!raw && ss) raw = (ss[1] || ss[2]).split(',')[0].trim().split(/\s+/)[0];
      if (!raw || /^data:/i.test(raw)) continue;
      const url = absoluta(raw, base);
      if (!url || /\.(?:gif|svg)(?:\?|$)/i.test(url) || /(?:logo|icon|sprite|avatar|pixel|1x1|blank|placeholder|selo|flag)/i.test(url)) continue;
      const altN = norm((/\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag) || [])[1] || (/\balt\s*=\s*'([^']*)'/i.exec(tag) || [])[1]);
      // filme mais perto desta imagem
      let dono = -1, dist = Infinity;
      posicoes.forEach((pos, k) => { for (const p of pos) { const d = Math.abs(p - m.index); if (d < dist) { dist = d; dono = k; } } });
      if (dono < 0 || dist > 1800) continue;
      const t = norm(filmes[dono].titulo);
      const bonus = (t && altN && (altN.includes(t.slice(0, 12)) || t.includes(altN.slice(0, 12))) ? 1200 : 0) + (/(poster|cartaz|capa|cover|filme|movie)/i.test(url) ? 300 : 0);
      const nota = dist - bonus;
      if (!melhores[dono] || nota < melhores[dono].nota) melhores[dono] = { nota, url };
    }
    melhores.forEach((x, k) => { if (x) saida[k] = x.url; });
  } catch (e) { /* melhor esforço */ }
  return saida;
}

async function lerFonte(f, buscar, agora) {
  if (f.api) { const l = await f.api(f, buscar, agora); return { id: f.id, nome: f.nome, url: f.url, endereco: f.endereco, status: l.status, filmes: l.filmes }; }
  const r = await buscar(f.url, {
    signal: AbortSignal.timeout(7000),
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Paulus/1.0)', 'Accept': 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5', 'Accept-Language': 'pt-BR,pt;q=0.9' },
    cf: { cacheTtl: 300, cacheEverything: true }
  });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const html = String(await r.text()).slice(0, 3000000);
  const lido = f.ler(html);
  { const ims = postersDe(html, lido.filmes, f.url); lido.filmes.forEach((fl, k) => { if (!fl.imagem && ims[k]) fl.imagem = ims[k]; }); }
  return { id: f.id, nome: f.nome, url: f.pagina || f.url, endereco: f.endereco, status: lido.status, filmes: lido.filmes };
}

export async function buscarCinemas(buscar = fetch, agora = new Date()) {
  const FUSO = 'America/Boa_Vista';
  const lidas = await Promise.allSettled(FONTES.map((f) => lerFonte(f, buscar, agora).catch(() => lerFonte(f, buscar, agora))) /* 2ª tentativa antes de desistir */);
  const cinemas = lidas.map((x, i) => x.status === 'fulfilled' ? x.value : { id: FONTES[i].id, nome: FONTES[i].nome, url: FONTES[i].pagina || FONTES[i].url, endereco: FONTES[i].endereco, status: 'falhou', motivo: String((x.reason && x.reason.message) || '').slice(0, 120), filmes: [] });
  const dia = agora.toLocaleDateString('pt-BR', { timeZone: FUSO, weekday: 'long', day: 'numeric', month: 'long' });
  return { dia: dia.charAt(0).toUpperCase() + dia.slice(1), atualizado: agora.toLocaleTimeString('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' }), cinemas };
}
