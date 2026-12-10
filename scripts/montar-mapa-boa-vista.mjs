// Monta o modelo 3D de Boa Vista (modelos/mapa-boa-vista-3d-didatico-v1.html): um arquivo único, sem biblioteca e sem rede.
//
//   node scripts/montar-mapa-boa-vista.mjs [saida.html]
//
// Não precisa baixar nada: usa o que o Paulus já traz.
//   shared/mapa-bairros-geo.mjs  contorno dos bairros (OpenStreetMap, ODbL; simplificado; não é o limite oficial da Prefeitura)
//   shared/mapa-bairros.mjs      lugares com nome no OpenStreetMap, por bairro e categoria (contagem; não é cadastro oficial)
//   scripts/modelos/mapa-boa-vista.dados.json  fatos da cidade (Censo 2022, plano de 1944...) e notas de bairro, com a fonte
//   scripts/modelos/mapa-boa-vista.modelo.html gabarito (marcador /*__DADOS__*/null)
// O bairro é ligado aos lugares SÓ pelo nome (sem acento, caixa, "Doutor"/"Dr.", número por extenso) e pelas grafias que o próprio
// contorno traz; "Jardim X" nunca vira "X". O que não achar (loteamentos, conjuntos, zona rural) fica contado à parte, nunca inventado.
// Só contagem por bairro; nada de pessoa, família ou endereço de residência.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { MAPA_BAIRROS_GEO } from '../shared/mapa-bairros-geo.mjs';
import { MAPA_BAIRROS } from '../shared/mapa-bairros.mjs';
import { pontoDeRotulo, simplificar } from './montar-mapa-roraima.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
const KM = 0.0011132; // 1 unidade plana do contorno ≈ 1,1132 m (1e5 unidades por grau; 1° ≈ 111,32 km)

export function chave(s) {
  let t = String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  t = t.replace(/\btrinta e um\b/g, '31').replace(/\btreze\b/g, '13');
  return t.replace(/^bairro (?:d[aeo]s? )?/, '').replace(/^(?:doutor|dr) /, '').trim();   // "Doutor Silvio Leite" = "Silvio Leite"
}

// nomes curtos só para o rótulo no mapa (a ficha mostra o nome inteiro)
const CURTO = {
  'Vila dos Suboficiais e Sargentos da Aeronáutica': 'Vila Suboficiais',
  'Sítios de Recreio Jardim América': 'Jardim América',
  'Profª. Aracelis Souto Maior': 'Araceli Souto Maior',
  'Murilo Teixeira Cidade': 'Murilo T. Cidade',
  'Vila Militar do Exército': 'Vila Militar',
  'Nossa Senhora Aparecida': 'N. S. Aparecida',
  'Senador Hélio Campos': 'Hélio Campos',
  'Doutor Airton Rocha': 'Airton Rocha'
};

export function slug(s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }

const pares = (f) => { const r = []; for (let i = 0; i < f.length; i += 2) r.push([f[i], f[i + 1]]); return r; };
function areaPlana(anel) { // shoelace em unidades planas
  let s = 0;
  for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) s += anel[j][0] * anel[i][1] - anel[i][0] * anel[j][1];
  return Math.abs(s) / 2;
}

export function montarDados(base) {
  const geo = MAPA_BAIRROS_GEO.bairros.filter((b) => !b.f);
  const fora = MAPA_BAIRROS_GEO.bairros.filter((b) => b.f).map((b) => b.n);
  const [x0, y0, x1, y1] = MAPA_BAIRROS_GEO.caixa, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  // índice nome -> bairro do contorno
  const idx = new Map();
  geo.forEach((b, i) => { [b.n].concat(b.a || []).forEach((n) => { const k = chave(n); if (k && !idx.has(k)) idx.set(k, i); }); });
  const lugares = new Array(geo.length).fill(null), semContorno = [];
  let ligados = 0, soltos = 0;
  Object.entries(MAPA_BAIRROS.bairros).forEach(([nome, v]) => {
    const i = idx.get(chave(nome));
    if (i == null) { semContorno.push({ nome, t: v.t }); soltos += v.t; return; }
    const e = lugares[i] || { t: 0, c: {} };
    e.t += v.t; Object.entries(v.c).forEach(([k, n]) => { e.c[k] = (e.c[k] || 0) + n; });
    lugares[i] = e; ligados += v.t;
  });
  const bairros = geo.map((b, i) => {
    const partes = b.p.map((p) => {
      const pts = pares(p[0]).map(([x, y]) => [+((x - cx) * KM).toFixed(3), +(-(y - cy) * KM).toFixed(3)]);
      return simplificar(pts.concat([pts[0]]), 0.008).slice(0, -1);
    });
    const area = b.p.reduce((s, p) => s + areaPlana(pares(p[0])) - p.slice(1).reduce((u, h) => u + areaPlana(pares(h)), 0), 0) * KM * KM;
    const maior = partes.reduce((a, p) => (areaPlana(p) > areaPlana(a) ? p : a), partes[0]);
    const o = { id: slug(b.n), nome: b.n, partes, rotulo: pontoDeRotulo(maior.concat([maior[0]])).map((v) => +v.toFixed(3)), areaKm2: +area.toFixed(2), n: lugares[i] };
    if (CURTO[b.n]) o.rot = CURTO[b.n];
    if (b.a && b.a.length) o.al = b.a;                      // outras grafias, para ligar a tabela do usuário pelo nome
    const nota = base.notas[b.n]; if (nota) o.nota = nota;
    return o;
  });
  const ids = new Set(bairros.map((b) => b.id));
  if (ids.size !== bairros.length) throw new Error('id de bairro repetido');
  for (const n of Object.keys(base.notas)) if (!bairros.some((b) => b.nome === n)) throw new Error('nota para bairro que não existe no contorno: ' + n);
  return {
    v: 1, fonte: base.fonte, dataLugares: MAPA_BAIRROS.data, cidade: base.cidade, categorias: Object.keys(MAPA_BAIRROS.categorias), totalLugares: MAPA_BAIRROS.total,
    ligados, soltos, semContorno: semContorno.sort((a, b) => b.t - a.t), foraDoQuadro: fora, bairros
  };
}

export function montarHtml(base, gabarito) {
  if (!gabarito.includes('/*__DADOS__*/null')) throw new Error('gabarito sem o marcador /*__DADOS__*/null');
  return gabarito.replace('/*__DADOS__*/null', () => JSON.stringify(montarDados(base)));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const base = JSON.parse(readFileSync(join(AQUI, 'modelos', 'mapa-boa-vista.dados.json'), 'utf8'));
  const gab = readFileSync(join(AQUI, 'modelos', 'mapa-boa-vista.modelo.html'), 'utf8');
  const destino = process.argv[2] || join(AQUI, '..', 'modelos', 'mapa-boa-vista-3d-didatico-v1.html');
  const html = montarHtml(base, gab), d = montarDados(base);
  writeFileSync(destino, html);
  console.log('Gerado ' + destino + ' (' + Math.round(html.length / 1024) + ' KB): ' + d.bairros.length + ' bairros, ' + d.bairros.reduce((s, b) => s + b.partes.reduce((a, p) => a + p.length, 0), 0) + ' pontos.');
  console.log('Lugares ligados a bairro com contorno: ' + d.ligados + ' de ' + d.totalLugares + ' (sem contorno: ' + d.soltos + ' em ' + d.semContorno.length + ' nomes); bairros com lugar: ' + d.bairros.filter((b) => b.n).length + ' de ' + d.bairros.length + '.');
}
