// Gera shared/mapa-bairros-geo.mjs: contorno simplificado dos bairros de Boa Vista (RR), para o "Mapa de Boa Vista (bairros)" da Central de Gráficos.
// Fonte: GeoJSON do OpenStreetMap (overpass-turbo; ODbL, © colaboradores do OpenStreetMap). Guarde o arquivo em scripts/dados/ ou passe o caminho.
//   node scripts/gerar-mapa-bairros-geo.mjs [caminho/do/export.geojson]
// Entram só polígonos de bairro (admin_level 10 ou place=neighbourhood/suburb/quarter); o limite do município (admin_level 9) fica de fora.
// Coordenadas viram inteiros planos (1 unidade ≈ 1,1 m; x cresce para leste, y para o sul), simplificados por Douglas-Peucker.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const origem = process.argv[2] || join(RAIZ, 'scripts/dados/bairros-boa-vista.geojson');
const TOL = 12;            // tolerância da simplificação (unidades ≈ metros)
const FORA = 12000;        // bairro com centro a mais de ~13 km da mediana fica fora do quadro (aparece nas notas)

// Outras grafias usadas em shared/mapa-bairros.mjs, em tabelas do Argo e no dia a dia para o mesmo bairro.
const ALIAS = {
  '13 de Setembro': ['Treze de Setembro', '13 de Setembro'],
  '31 de março': ['Trinta e Um de Março', '31 de março'],
  'Estados': ['Bairro dos Estados'],
  'Nossa Senhora Aparecida': ['Aparecida', 'N. Sra. Aparecida'],
  'Distrito Industrial': ['Distrito Industrial Governador Aquilino Mota Duarte'],
  'Doutor Airton Rocha': ['Dr. Airton Rocha'],
  'Sílvio Botelho': ['Doutor Silvio Botelho', 'Dr. Silvio Botelho'],
  'Silvio Leite': ['Doutor Silvio Leite', 'Dr. Silvio Leite'],
  'Profª. Aracelis Souto Maior': ['Professora Araceli Souto Maior', 'Professora Aracelis Souto Maior', 'Araceli', 'Aracelis'],
  'Calungá': ['Calunga'],
  'Jardim Caranã': ['Jardim Carana'],
  'Caimbé': ['Caimbe'],
  'Jardim das Copaíbas': ['Jardim das Copaibas'],
  'Vila dos Suboficiais e Sargentos da Aeronáutica': ['Vila dos Suboficiais e Sargentos da Aeronautica'],
  'Sítios de Recreio Jardim América': ['Sitios de Recreio Jardim America', 'Jardim América']
};

const gj = JSON.parse(readFileSync(origem, 'utf8'));
const polis = gj.features.filter((f) => f.geometry && /^(Multi)?Polygon$/.test(f.geometry.type) && f.properties && f.properties.name &&
  (f.properties.admin_level === '10' || /^(neighbourhood|suburb|quarter)$/.test(f.properties.place || '')));
if (polis.length < 40) throw new Error('Poucos bairros no GeoJSON (' + polis.length + '). É o arquivo certo?');

const todos = []; polis.forEach((f) => { (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).forEach((pl) => pl.forEach((r) => r.forEach((p) => todos.push(p)))); });
const lon0 = Math.min(...todos.map((p) => p[0])), lat0 = Math.max(...todos.map((p) => p[1])), cosf = Math.cos((lat0 * Math.PI) / 180);
const proj = (p) => [Math.round((p[0] - lon0) * cosf * 1e5), Math.round((lat0 - p[1]) * 1e5)];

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
const area = (r) => { let s = 0; for (let i = 0; i < r.length; i++) { const j = (i + 1) % r.length; s += r[i][0] * r[j][1] - r[j][0] * r[i][1]; } return Math.abs(s) / 2; };
function anel(r, minimo) {
  let p = r.map(proj).filter((q, i, a) => !i || q[0] !== a[i - 1][0] || q[1] !== a[i - 1][1]);
  if (p.length > 1 && p[0][0] === p[p.length - 1][0] && p[0][1] === p[p.length - 1][1]) p = p.slice(0, -1);
  p = dp(p.concat([p[0]]), TOL).slice(0, -1);
  return p.length >= 3 && area(p) >= minimo ? p : null;
}

const saida = polis.map((f) => {
  const nome = f.properties.name.trim(), pl = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  const partes = pl.map((aneis) => aneis.map((r, i) => anel(r, i === 0 ? 400 : 1500)).filter(Boolean)).filter((a) => a.length && a[0]);
  const todosP = partes.flat(2), cx = todosP.reduce((a, p) => a + p[0], 0) / todosP.length, cy = todosP.reduce((a, p) => a + p[1], 0) / todosP.length;
  return { n: nome, a: ALIAS[nome] || [], cx: cx, cy: cy, ar: partes.reduce((a, an) => a + area(an[0]) - an.slice(1).reduce((s, r) => s + area(r), 0), 0), partes: partes };
});
const med = (v) => v.slice().sort((a, b) => a - b)[Math.floor(v.length / 2)], mx = med(saida.map((b) => b.cx)), my = med(saida.map((b) => b.cy));
saida.forEach((b) => { b.fora = Math.hypot(b.cx - mx, b.cy - my) > FORA; });
const dentro = saida.filter((b) => !b.fora).flatMap((b) => b.partes.flat(2));
const caixa = [Math.min(...dentro.map((p) => p[0])), Math.min(...dentro.map((p) => p[1])), Math.max(...dentro.map((p) => p[0])), Math.max(...dentro.map((p) => p[1]))];
saida.sort((a, b) => b.ar - a.ar);   // maiores primeiro: os pequenos (dentro de outros) ficam por cima

const lin = saida.map((b) => '{"n":' + JSON.stringify(b.n) + (b.a.length ? ',"a":' + JSON.stringify(b.a) : '') + ',"c":[' + Math.round(b.cx) + ',' + Math.round(b.cy) + ']' + (b.fora ? ',"f":1' : '') +
  ',"p":' + JSON.stringify(b.partes.map((an) => an.map((r) => r.flat()))) + '}');
const texto = '// GERADO por scripts/gerar-mapa-bairros-geo.mjs a partir do GeoJSON do OpenStreetMap (ODbL, © colaboradores do OpenStreetMap). Não edite à mão.\n' +
  '// Contorno simplificado dos bairros de Boa Vista (RR). Unidades planas (1 ≈ 1,1 m): x para leste, y para o sul. p = partes; cada parte = anéis [x0,y0,x1,y1,...]; o 1º é o contorno, os demais são buracos.\n' +
  '// c = centro; f = 1 quando o bairro fica longe do quadro principal; caixa = limites do quadro principal. Contorno colaborativo: não é limite oficial da Prefeitura.\n' +
  'export const MAPA_BAIRROS_GEO = {"fonte":"OpenStreetMap (ODbL)","caixa":' + JSON.stringify(caixa) + ',"bairros":[\n' + lin.join(',\n') + '\n]};\n';
writeFileSync(join(RAIZ, 'shared/mapa-bairros-geo.mjs'), texto);
console.log('mapa-bairros-geo.mjs:', saida.length, 'bairros,', Math.round(texto.length / 1024) + ' KB, fora do quadro:', saida.filter((b) => b.fora).map((b) => b.n).join(', ') || 'nenhum', 'caixa', caixa.join(' '));
