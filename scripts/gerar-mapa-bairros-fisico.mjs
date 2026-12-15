// Gera shared/mapa-bairros-fisico.mjs: vias principais, rios e igarapés, lagos e açudes e parques de Boa Vista (RR),
// no MESMO plano dos contornos dos bairros (shared/mapa-bairros-geo.mjs): 1 unidade ≈ 1,1132 m, x para leste, y para o sul.
//
//   node scripts/gerar-mapa-bairros-fisico.mjs [export.geojson]
//
// Entrada: export do OpenStreetMap (ODbL, © colaboradores do OpenStreetMap), por padrão scripts/dados/boa-vista-vias-rios.geojson.
// O export traz só vias de três classes (tronco, primária, secundária): ruas de bairro NÃO estão nele. O mapa diz isso.
// Origem da projeção (lon0, lat0): a dos contornos dos bairros, que o gerador deles não gravou; foi recuperada alinhando os vértices dos
// bairros às vias do próprio export (277 de 1.022 vértices caem sobre via, contra 45 com a origem aproximada). Erro esperado: poucos metros.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { MAPA_BAIRROS_GEO } from '../shared/mapa-bairros-geo.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
export const LON0 = -60.94975, LAT0 = 2.91955;
const COSF = Math.cos((LAT0 * Math.PI) / 180);
export const projeta = (lon, lat) => [Math.round((lon - LON0) * COSF * 1e5), Math.round((LAT0 - lat) * 1e5)];

const [bx0, by0, bx1, by1] = MAPA_BAIRROS_GEO.caixa, MARGEM = 2500;     // ≈ 2,8 km em volta do quadro da cidade
const CAIXA = [bx0 - MARGEM, by0 - MARGEM, bx1 + MARGEM, by1 + MARGEM];
const dentroCaixa = (p) => p[0] >= CAIXA[0] && p[0] <= CAIXA[2] && p[1] >= CAIXA[1] && p[1] <= CAIXA[3];

function dp(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1; const pilha = [[0, pts.length - 1]];
  while (pilha.length) {
    const [a, b] = pilha.pop(); let dm = 0, im = -1; const [ax, ay] = pts[a], [bx, by] = pts[b], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    for (let i = a + 1; i < b; i++) {
      const t = l2 ? Math.max(0, Math.min(1, ((pts[i][0] - ax) * dx + (pts[i][1] - ay) * dy) / l2)) : 0, ex = ax + t * dx - pts[i][0], ey = ay + t * dy - pts[i][1], d = Math.sqrt(ex * ex + ey * ey);
      if (d > dm) { dm = d; im = i; }
    }
    if (dm > tol && im > 0) { keep[im] = 1; pilha.push([a, im], [im, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const semRepetidos = (p) => p.filter((q, i, a) => !i || q[0] !== a[i - 1][0] || q[1] !== a[i - 1][1]);
const plano = (pts) => pts.flatMap((q) => q);
const CLASSE = { trunk: 0, trunk_link: 0, primary: 1, primary_link: 1, secondary: 2, secondary_link: 2 };

export function gerar(gj) {
  const vias = [], rios = [], aguas = [], parques = [];
  for (const f of gj.features) {
    const g = f.geometry, p = f.properties || {}; if (!g) continue;
    const nome = p.name || undefined;
    if (g.type === 'LineString') {
      let pts = semRepetidos(g.coordinates.map((c) => projeta(c[0], c[1])));
      if (pts.length < 2 || !pts.some(dentroCaixa)) continue;
      pts = dp(pts, 2);
      if (p.highway in CLASSE) {
        const o = { c: CLASSE[p.highway], p: plano(pts) }; if (nome) o.n = nome; if (p.bridge === 'yes' || p.bridge === 'viaduct') o.b = 1; if (p.tunnel === 'yes' || p.tunnel === 'culvert') o.t = 1;
        vias.push(o);
      } else if (p.waterway === 'river' || p.waterway === 'stream') {
        const o = { k: p.waterway === 'river' ? 'r' : 'i', p: plano(pts) }; if (nome) o.n = nome; if (p.tunnel === 'yes' || p.tunnel === 'culvert') o.t = 1;
        rios.push(o);
      }
    } else if (g.type === 'Polygon' || g.type === 'MultiPolygon') {
      const alvo = p.natural === 'water' ? aguas : /^(park|garden)$/.test(p.leisure || '') ? parques : null; if (!alvo) continue;
      const polis = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
      for (const pl of polis) {
        const aneis = pl.map((r) => dp(semRepetidos(r.map((c) => projeta(c[0], c[1]))), 2)).filter((r) => r.length >= 4);
        if (!aneis.length || !aneis[0].some(dentroCaixa)) continue;
        const o = { p: aneis.map((r) => plano(r.slice(0, -1))) }; if (nome) o.n = nome; if (alvo === aguas && p.water) o.w = p.water;
        alvo.push(o);
      }
    }
  }
  return { fonte: 'OpenStreetMap (ODbL)', lido: '2026-12-15', origem: { lon0: LON0, lat0: LAT0 }, vias, rios, aguas, parques };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const origem = process.argv[2] || join(AQUI, 'dados', 'boa-vista-vias-rios.geojson');
  const d = gerar(JSON.parse(readFileSync(origem, 'utf8')));
  const linhas = (nome, a) => 'export const ' + nome + ' = [\n' + a.map((x) => JSON.stringify(x)).join(',\n') + '\n];\n';
  const saida = '// GERADO por scripts/gerar-mapa-bairros-fisico.mjs a partir de um export do OpenStreetMap (ODbL, © colaboradores do OpenStreetMap). Não edite à mão.\n' +
    '// Mesmo plano de shared/mapa-bairros-geo.mjs (1 unidade ≈ 1,1132 m; x para leste, y para o sul). Só vias de 3 classes (c: 0 tronco, 1 primária, 2 secundária;\n' +
    '// b = ponte ou viaduto; t = túnel ou bueiro), rios (k: r rio, i igarapé), águas (lagos, açudes, viveiros) e parques e praças. Rua de bairro não está no export.\n' +
    'export const FISICO_META = ' + JSON.stringify({ fonte: d.fonte, lido: d.lido, origem: d.origem }) + ';\n' +
    linhas('FISICO_VIAS', d.vias) + linhas('FISICO_RIOS', d.rios) + linhas('FISICO_AGUAS', d.aguas) + linhas('FISICO_PARQUES', d.parques) +
    'export const MAPA_FISICO = { ...FISICO_META, vias: FISICO_VIAS, rios: FISICO_RIOS, aguas: FISICO_AGUAS, parques: FISICO_PARQUES };\n';
  writeFileSync(join(AQUI, '..', 'shared', 'mapa-bairros-fisico.mjs'), saida);
  const nv = (a) => a.reduce((s, x) => s + (x.p.length ? (Array.isArray(x.p[0]) ? x.p.reduce((u, r) => u + r.length / 2, 0) : x.p.length / 2) : 0), 0);
  console.log('vias', d.vias.length, nv(d.vias), 'pts | rios', d.rios.length, nv(d.rios), '| águas', d.aguas.length, nv(d.aguas), '| parques', d.parques.length, nv(d.parques), '| ' + Math.round(saida.length / 1024) + ' KB');
}
