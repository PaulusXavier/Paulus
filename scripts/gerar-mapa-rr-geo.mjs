// Gera shared/mapa-rr-geo.mjs: contorno simplificado dos 15 municípios de Roraima para o gráfico "mapa de Roraima por município".
//
//   node scripts/gerar-mapa-rr-geo.mjs mun.json
//
// Entrada: GeoJSON dos municípios (IBGE via geodata-br, CC0), o mesmo do montar-mapa-roraima:
//   curl -o mun.json https://raw.githubusercontent.com/tbrugz/geodata-br/master/geojson/geojs-14-mun.json
// Saída: unidades planas (1 ≈ 111 m): x para leste, y para o sul. Só dado público de município; nada de pessoa.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { simplificar, pontoDeRotulo } from './montar-mapa-roraima.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
const ESC = 1000;   // unidades por grau
const ALIAS = { 'São Luiz': ['São Luís', 'São Luiz do Anauá', 'São Luís do Anauá'], 'Rorainópolis': ['Rorainopolis'], 'Uiramutã': ['Uiramuta'] };

export function montarGeo(geojson) {
  const feats = geojson.features.slice().sort((a, b) => a.properties.name.localeCompare(b.properties.name, 'pt-BR'));
  const lat0 = 2.1, cosl = Math.cos(lat0 * Math.PI / 180);
  const proj = ([lon, lat]) => [Math.round(lon * cosl * ESC), Math.round(-lat * ESC)];
  const municipios = feats.map((f) => {
    const g = f.geometry;
    const partes = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : null;
    if (!partes) throw new Error(f.properties.name + ': geometria ' + g.type + ' não suportada');
    const p = partes.map((aneis) => aneis.map((anel) => {
      const s = simplificar(anel, 0.003).map(proj), flat = [];
      s.forEach(([x, y], i) => { if (i === 0 || x !== s[i - 1][0] || y !== s[i - 1][1]) flat.push(x, y); });
      return flat;
    }));
    const maior = p.slice().sort((a, b) => b[0].length - a[0].length)[0][0], pares = [];
    for (let i = 0; i < maior.length; i += 2) pares.push([maior[i], maior[i + 1]]);
    const m = { n: f.properties.name };
    if (ALIAS[m.n]) m.a = ALIAS[m.n];
    m.c = pontoDeRotulo(pares).map(Math.round); m.p = p;
    return m;
  });
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  municipios.forEach((m) => m.p.forEach((pt) => { const r = pt[0]; for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); y0 = Math.min(y0, r[i + 1]); y1 = Math.max(y1, r[i + 1]); } }));
  return { fonte: 'IBGE via geodata-br (CC0)', caixa: [x0, y0, x1, y1], municipios };
}

export function moduloTexto(geo) {
  return '// GERADO por scripts/gerar-mapa-rr-geo.mjs a partir do GeoJSON dos municípios (IBGE, via geodata-br, CC0). Não edite à mão.\n' +
    '// Contorno simplificado dos 15 municípios de Roraima. Unidades planas (1 ≈ 111 m): x para leste, y para o sul. p = partes; cada parte = anéis [x0,y0,x1,y1,...]; o 1º é o contorno, os demais são buracos.\n' +
    '// c = ponto de rótulo; a = outras grafias do nome; caixa = limites do estado. Simplificado: não serve para medir área nem fronteira.\n' +
    'export const MAPA_RR_GEO = {"fonte":' + JSON.stringify(geo.fonte) + ',"caixa":' + JSON.stringify(geo.caixa) + ',"municipios":[\n' +
    geo.municipios.map((m) => JSON.stringify(m)).join(',\n') + '\n]};\n';
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const entrada = process.argv[2];
  if (!entrada) { console.error('uso: node scripts/gerar-mapa-rr-geo.mjs mun.json'); process.exit(1); }
  const geo = montarGeo(JSON.parse(readFileSync(entrada, 'utf8')));
  const destino = join(AQUI, '..', 'shared', 'mapa-rr-geo.mjs'), txt = moduloTexto(geo);
  writeFileSync(destino, txt);
  console.log('Gerado ' + destino + ' (' + Math.round(txt.length / 1024) + ' KB): ' + geo.municipios.length + ' municípios, caixa ' + geo.caixa.join(','));
}
