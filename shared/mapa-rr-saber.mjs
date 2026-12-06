// O que o Paulus sabe do mapa de Roraima SEM chamar a IA: vizinhança dos municípios, extremos, linha do Equador, fronteiras e tamanho relativo.
// Tudo sai do contorno dos 15 municípios (shared/mapa-rr-geo.mjs, IBGE via geodata-br, CC0) ou de fato geográfico bem estabelecido.
// Contorno simplificado: coordenadas e áreas são aproximadas e NÃO servem para medir fronteira. Na dúvida devolve null e a pergunta segue para a IA.
import { normalizar } from './busca.mjs';
import { MAPA_RR_GEO } from './mapa-rr-geo.mjs';

export const RR_FONTE_MAPA = {
  documento: 'Mapa de Roraima por município (contorno IBGE)',
  norma: 'Contorno simplificado dos 15 municípios (IBGE, via geodata-br, CC0), calculado pelo Paulus. É aproximado: não serve para medir área nem fronteira',
  ano: 2026,
  tipo: 'apoio'
};

// Municípios que dividem limite entre si (calculado do contorno; o teste tests/mapa-rr-saber.test.mjs refaz a conta e confere).
export const RR_VIZINHOS = {
  'Alto Alegre': ['Amajari', 'Mucajaí', 'Iracema', 'Boa Vista'],
  'Amajari': ['Alto Alegre', 'Pacaraima', 'Boa Vista'],
  'Boa Vista': ['Alto Alegre', 'Bonfim', 'Cantá', 'Amajari', 'Mucajaí', 'Normandia', 'Pacaraima'],
  'Bonfim': ['Cantá', 'Boa Vista', 'Normandia', 'Caracaraí'],
  'Cantá': ['Bonfim', 'Caracaraí', 'Boa Vista', 'Mucajaí', 'Iracema'],
  'Caracaraí': ['Rorainópolis', 'Iracema', 'Cantá', 'Caroebe', 'Bonfim', 'São João da Baliza', 'São Luiz'],
  'Caroebe': ['São João da Baliza', 'Caracaraí'],
  'Iracema': ['Mucajaí', 'Caracaraí', 'Alto Alegre', 'Cantá'],
  'Mucajaí': ['Iracema', 'Alto Alegre', 'Boa Vista', 'Cantá'],
  'Normandia': ['Uiramutã', 'Pacaraima', 'Bonfim', 'Boa Vista'],
  'Pacaraima': ['Amajari', 'Uiramutã', 'Normandia', 'Boa Vista'],
  'Rorainópolis': ['Caracaraí', 'São Luiz', 'São João da Baliza'],
  'São João da Baliza': ['Caroebe', 'São Luiz', 'Rorainópolis', 'Caracaraí'],
  'São Luiz': ['Rorainópolis', 'São João da Baliza', 'Caracaraí'],
  'Uiramutã': ['Normandia', 'Pacaraima']
};

// Fronteira internacional, só onde o fato é bem conhecido.
const FRONTEIRA = {
  venezuela: { rotulo: 'Venezuela', municipios: ['Pacaraima', 'Amajari', 'Uiramutã', 'Alto Alegre'] },
  guiana: { rotulo: 'Guiana', municipios: ['Uiramutã', 'Normandia', 'Bonfim'] }
};

const COS = Math.cos(2.1 * Math.PI / 180);
const lat = (y) => -y / 1000;
const lon = (x) => x / 1000 / COS;
let cache = null;

function medidas() {
  if (cache) return cache;
  const R = 111.19, lista = (MAPA_RR_GEO && MAPA_RR_GEO.municipios) || [];
  cache = lista.map((m) => {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, area = 0;
    m.p.forEach((parte) => parte.forEach((r, i) => {
      let a = 0;
      for (let k = 0; k < r.length; k += 2) {
        const k2 = (k + 2) % r.length;
        a += r[k] * r[k2 + 1] - r[k2] * r[k + 1];
        if (i === 0) { x0 = Math.min(x0, r[k]); x1 = Math.max(x1, r[k]); y0 = Math.min(y0, r[k + 1]); y1 = Math.max(y1, r[k + 1]); }
      }
      area += (i === 0 ? 1 : -1) * Math.abs(a / 2);
    }));
    return { n: m.n, norte: lat(y0), sul: lat(y1), oeste: lon(x0), leste: lon(x1), km2: Math.round(area * R * R / 1e6 / 100) * 100 };
  });
  return cache;
}

function nomeDoMunicipio(n) {
  const chaves = Object.keys(RR_VIZINHOS).concat(['São Luís']);
  const alvo = chaves.filter((c) => new RegExp('(?:^| )' + normalizar(c).replace(/ /g, ' ') + '(?: |$)').test(n));
  if (!alvo.length) return null;
  const melhor = alvo.sort((a, b) => b.length - a.length)[0];
  return melhor === 'São Luís' ? 'São Luiz' : melhor;
}

const lista = (a) => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1];
const grau = (v) => Math.abs(v).toFixed(2).replace('.', ',') + '°';
const AVISO = 'Contorno simplificado do IBGE: coordenadas e áreas são aproximadas; para limite oficial confira o IBGE.';

export function respostaDeMapaRR(pergunta) {
  const n = normalizar(String(pergunta == null ? '' : pergunta));
  if (!n || n.split(' ').length > 22) return null;
  if (/\b(?:suicid\w*|violencia|abuso\w*|crise|me matar|denunci\w*)\b/.test(n)) return null;
  if (/\b(?:caso|situacao|posso|devo|meu|minha)\b/.test(n)) return null;
  const resp = (texto) => ({ texto: texto + '\n' + AVISO, fontes: [RR_FONTE_MAPA] });
  const naoRR = /\b(?:amazonas|para|manaus|brasil|venezuela|guiana)\b/.test(n) && !/\b(?:roraima|boa vista)\b/.test(n) && !nomeDoMunicipio(n);
  const fala = /\b(?:roraima|municipios?|boa vista)\b/.test(n) || !!nomeDoMunicipio(n);

  // vizinhos
  const mun = nomeDoMunicipio(n);
  if (mun && /\b(?:divisa|divisas|faz\w* (?:limite|fronteira|divisa)|limites?|vizinhos?|vizinhas?|margeia|confronta|cerca\w*|ao lado)\b/.test(n) && !/\b(?:venezuela|guiana)\b/.test(n)) {
    const v = RR_VIZINHOS[mun];
    return resp('**' + mun + '** (RR) tem divisa com ' + v.length + ' municípios de Roraima: ' + lista(v) + '.');
  }
  // fronteira internacional
  const pais = /\bvenezuela\b/.test(n) ? 'venezuela' : /\bguiana\b/.test(n) ? 'guiana' : null;
  if (pais && /\b(?:fronteira|divisa|faz\w* (?:limite|fronteira|divisa)|limite|faz\w* fronteira)\b/.test(n) && fala) {
    const f = FRONTEIRA[pais];
    if (mun) return resp(f.municipios.includes(mun) ? '**' + mun + '** faz fronteira com a ' + f.rotulo + '.' : 'Pelo que o Paulus tem, **' + mun + '** não está na lista dos municípios de fronteira com a ' + f.rotulo + ' (' + lista(f.municipios) + '). Confirme no IBGE.');
    return resp('Municípios de Roraima na fronteira com a **' + f.rotulo + '**: ' + lista(f.municipios) + '.');
  }
  if (/\bquais\b/.test(n) && /\bmunicipios\b/.test(n) && /\b(?:fronteira internacional|fazem fronteira)\b/.test(n) && fala) {
    return resp('Fronteira com a **Venezuela**: ' + lista(FRONTEIRA.venezuela.municipios) + '. Fronteira com a **Guiana**: ' + lista(FRONTEIRA.guiana.municipios) + '.');
  }
  // Equador
  if (/\b(?:equador|hemisferio sul)\b/.test(n) && fala) {
    const sul = medidas().filter((m) => m.sul < 0 && m.norte > 0).map((m) => m.n);
    return resp('A linha do Equador cruza o sul de Roraima, nos municípios de **' + lista(sul) + '**. Quase todo o estado fica no hemisfério norte; Boa Vista é a única capital brasileira inteira ao norte do Equador.');
  }
  // extremos
  const ext = [[/\b(?:mais ao norte|extremo norte|ponto mais ao norte|mais setentrional)\b/, 'norte', 'mais ao norte', (m) => grau(m.norte) + ' N'],
    [/\b(?:mais ao sul|extremo sul)\b/, 'sul', 'mais ao sul', (m) => m.sul < 0 ? grau(m.sul) + ' S' : grau(m.sul) + ' N'],
    [/\b(?:mais a leste|extremo leste)\b/, 'leste', 'mais a leste', (m) => grau(m.leste) + ' O'],
    [/\b(?:mais a oeste|extremo oeste)\b/, 'oeste', 'mais a oeste', (m) => grau(m.oeste) + ' O']];
  for (const [re, dir, rot, fmt] of ext) {
    if (re.test(n) && /\bmunicipio\b/.test(n) && fala) {
      const ms = medidas().slice().sort((a, b) => dir === 'norte' || dir === 'leste' ? b[dir] - a[dir] : dir === 'sul' ? a.sul - b.sul : a.oeste - b.oeste);
      const m = dir === 'leste' ? medidas().slice().sort((a, b) => b.leste - a.leste)[0] : dir === 'oeste' ? medidas().slice().sort((a, b) => a.oeste - b.oeste)[0] : ms[0];
      const base = dir === 'sul' ? m.sul : m[dir];
      return resp('O município ' + rot + ' em Roraima é **' + m.n + '** (limite em torno de ' + fmt(m) + ', pelo contorno simplificado).' + (dir === 'norte' ? ' É em Uiramutã que fica o Monte Caburaí, ponto extremo norte do Brasil.' : ''));
    }
  }
  if (/\b(?:ponto extremo|extremo norte)\b/.test(n) && /\b(?:roraima|brasil)\b/.test(n) && /\bnorte\b/.test(n)) {
    return resp('O ponto extremo norte do Brasil é o **Monte Caburaí**, no município de **Uiramutã** (RR), na fronteira com a Guiana.');
  }
  // tamanho
  if (/\b(?:maior|menor)\b/.test(n) && /\bmunicipio\b/.test(n) && /\b(?:roraima|area|territorio|extensao)\b/.test(n) && !/\b(?:populacao|habitantes|populoso|populosa)\b/.test(n)) {
    const ms = medidas().slice().sort((a, b) => b.km2 - a.km2), maior = /\bmaior\b/.test(n);
    const m = maior ? ms[0] : ms[ms.length - 1];
    return resp('Pelo contorno, o ' + (maior ? 'maior' : 'menor') + ' município de Roraima em área é **' + m.n + '** (cerca de ' + m.km2.toLocaleString('pt-BR') + ' km², estimativa).');
  }
  // lista
  if (/\bquantos municipios\b/.test(n) && /\broraima\b/.test(n) && !naoRR) {
    return resp('Roraima tem **15 municípios**: ' + lista(Object.keys(RR_VIZINHOS)) + '.');
  }
  return null;
}
