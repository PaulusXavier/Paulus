// Mapa de Boa Vista: bairros pintados pela quantidade, com o contorno real (OpenStreetMap), no aparelho.
import test from 'node:test';
import assert from 'node:assert/strict';
import { graficoDesenhar } from '../shared/grafico-cadeia.mjs';
import { graficoMenuResponder } from '../shared/grafico-menu.mjs';
import { MAPA_BAIRROS_GEO } from '../shared/mapa-bairros-geo.mjs';

const bairros = ['Centro', 'Treze de Setembro', 'Pricumã', 'Caçari', 'Mecejana', 'Caranã', 'Jardim Caranã', 'Bairro Inventado'];
let csv = 'Bairro;Idade\n'; let k = 0;
bairros.forEach((b, i) => { for (let j = 0; j < (bairros.length - i) * 3; j++) csv += b + ';' + (20 + (k++ % 50)) + '\n'; });

test('o contorno tem os bairros e o quadro principal', () => {
  assert.ok(MAPA_BAIRROS_GEO.bairros.length >= 60);
  assert.equal(MAPA_BAIRROS_GEO.caixa.length, 4);
  assert.ok(MAPA_BAIRROS_GEO.bairros.some((b) => b.n === 'Centro'));
});
test('pinta cada bairro com contorno, junta grafias e avisa o que ficou sem contorno', () => {
  const r = graficoDesenhar('mapa de Boa Vista de contagem por Bairro', csv);
  assert.equal(r.grafico.tipo, 'mapabv');
  assert.equal(r.grafico.itens.length, bairros.length - 1);
  assert.equal(r.grafico.itens[0].rot, 'Centro');
  assert.ok(r.grafico.itens.some((i) => i.rot === '13 de Setembro'), 'Treze de Setembro = 13 de Setembro');
  assert.ok(r.grafico.itens.some((i) => i.rot === 'Caranã') && r.grafico.itens.some((i) => i.rot === 'Jardim Caranã'), 'Caranã e Jardim Caranã são bairros diferentes');
  assert.ok((r.svg.match(/<path /g) || []).length >= MAPA_BAIRROS_GEO.bairros.filter((b) => !b.f).length);
  assert.ok(!/NaN|undefined|Infinity/.test(r.svg));
  assert.match(r.svg, /Contorno: ©/);
  assert.match(r.texto, /Sem contorno no mapa \(1 de 8 nomes[^)]*\): Bairro Inventado/);
  assert.match(r.texto, /OpenStreetMap/);
});
test('pedidos por texto: coroplético e "mapa de bairros" desenham o mapa; zonas e "em blocos" continuam em blocos; "mapa de blocos" é treemap', () => {
  assert.equal(graficoDesenhar('coroplético de contagem por Bairro', csv).grafico.tipo, 'mapabv');
  assert.equal(graficoDesenhar('mapa de bairros de contagem por Bairro', csv).grafico.tipo, 'mapabv');
  assert.equal(graficoDesenhar('mapa em blocos de contagem por Bairro', csv).grafico.tipo, 'blocos');
  assert.equal(graficoDesenhar('mapa de zonas de contagem por Bairro', csv).grafico.tipo, 'blocos');
  assert.equal(graficoDesenhar('mapa de blocos de contagem por Bairro', csv).grafico.tipo, 'treemap');
});
test('soma, filtro e título valem; média é recusada; nomes de fora de Boa Vista não viram mapa', () => {
  const r = graficoDesenhar('mapa de Boa Vista de soma de Idade por Bairro onde Idade >= 40 com título "Idade por bairro"', csv);
  assert.equal(r.grafico.tipo, 'mapabv');
  assert.match(r.svg, /Idade por bairro/);
  assert.match(r.texto, /Filtro: Idade >= 40/);
  const m = graficoDesenhar('mapa de Boa Vista de média de Idade por Bairro', csv);
  assert.ok(m && !m.svg && /média/.test(m.texto));
  const fora = graficoDesenhar('mapa de Boa Vista de contagem por Cidade', 'Cidade;Idade\nManaus;30\nBelém;40\nRecife;50\nManaus;31\n');
  assert.ok(fora && !fora.svg && /Não reconheci bairros de Boa Vista/.test(fora.texto));
});
test('o menu de gráficos oferece o mapa quando a coluna Bairro bate com o contorno, e não quando não bate', () => {
  const tentar = (p, t) => graficoDesenhar(p, t);
  const comBairro = graficoMenuResponder('gráficos', csv, tentar);
  assert.ok(JSON.stringify(comBairro).includes('mapa de Boa Vista de contagem por Bairro'));
  const sem = 'Bairro;Idade\n' + ['Alfa', 'Beta', 'Gama', 'Alfa', 'Beta', 'Gama', 'Delta'].map((b, i) => b + ';' + (20 + i)).join('\n') + '\n';
  assert.ok(!JSON.stringify(graficoMenuResponder('gráficos', sem, tentar)).includes('mapa de Boa Vista'));
});
test('um bairro muito maior que os demais liga a escala em raiz quadrada; o CSV lista nome no mapa, valor e o que ficou sem contorno', () => {
  let c = 'Bairro;Idade\n'; for (let i = 0; i < 60; i++) c += 'Centro;30\n'; ['Pricumã', 'Caçari', 'Mecejana', 'Asa Branca'].forEach((b) => { c += b + ';30\n' + b + ';31\n'; }); c += 'Lugar Inventado;30\n';
  const r = graficoDesenhar('mapa de Boa Vista de contagem por Bairro', c);
  assert.equal(r.grafico.escala, 'raiz');
  assert.match(r.svg, /raiz quadrada/);
  assert.match(r.texto, /raiz quadrada/);
  assert.match(r.csv, /^Bairro no mapa;/);
  assert.match(r.csv, /\(sem contorno\);1;[^;]*;Lugar Inventado/);
  assert.equal(graficoDesenhar('mapa de Boa Vista de contagem por Bairro', csv).grafico.escala, 'linear');
  assert.match(graficoDesenhar('mapa de Boa Vista de contagem por Bairro', csv).svg, /\.bv path:hover/);
});
test('"em quintis" pinta em cinco faixas com legenda de intervalos; bairro fora do quadro ganha um quadro à parte', () => {
  const nomes = bairros.slice(0, 7).concat(['Colina Park']);
  let c = 'Bairro;Idade\n'; nomes.forEach((b, i) => { for (let j = 0; j <= i * 2; j++) c += b + ';30\n'; });
  const r = graficoDesenhar('mapa de Boa Vista em quintis de contagem por Bairro', c);
  assert.equal(r.grafico.tipo, 'mapabv');
  assert.equal(r.grafico.escala, 'faixas');
  assert.equal(r.grafico.cortes.length, 4);
  assert.match(r.svg, /sem registro/);
  assert.match(r.svg, /≤ /);
  assert.match(r.svg, /Colina Park: /);
  assert.match(r.texto, /quintis/);
  assert.ok(!/NaN|undefined|Infinity/.test(r.svg));
});
test('visão 3D: "mapa 3D de Boa Vista" desenha prismas (paredes e topo), com altura pela quantidade, e o plano continua igual', () => {
  const r = graficoDesenhar('mapa 3D de Boa Vista de contagem por Bairro', csv);
  assert.equal(r.grafico.tipo, 'mapabv');
  assert.equal(r.grafico.vista, '3d');
  assert.match(r.grafico.titulo, /^Mapa 3D de Boa Vista/);
  assert.match(r.svg, /class="tp"/);
  assert.ok((r.svg.match(/class="tp"/g) || []).length >= MAPA_BAIRROS_GEO.bairros.filter((b) => !b.f).length);
  assert.ok(!/NaN|undefined|Infinity/.test(r.svg));
  assert.match(r.texto, /Visão 3D/);
  assert.equal(graficoDesenhar('mapa de Boa Vista em 3D de soma de Idade por Bairro', csv).grafico.vista, '3d');
  assert.equal(graficoDesenhar('mapa de Boa Vista de contagem por Bairro', csv).grafico.vista, '2d');
  const q = graficoDesenhar('mapa 3D de Boa Vista em quintis de contagem por Bairro', csv);
  assert.equal(q.grafico.escala, 'faixas'); assert.equal(q.grafico.vista, '3d'); assert.match(q.svg, /≤ /);
});
test('nomes em destaque: bairros pequenos ganham rótulo ao lado com linha até o bairro, sem sobrepor e dentro do mapa', () => {
  let c = 'Bairro;Idade\n'; MAPA_BAIRROS_GEO.bairros.filter((b) => !b.f).forEach((b, i) => { for (let j = 0; j <= (i * 7) % 30; j++) c += b.n + ';30\n'; });
  const r = graficoDesenhar('mapa de Boa Vista de contagem por Bairro', c);
  assert.ok((r.svg.match(/<circle /g) || []).length >= 5, 'há rótulos ao lado com ponto no bairro');
  const nomes = r.grafico.itens.filter((i) => i.v > 0).length;
  const comNome = (r.svg.match(/font-size:1[01](?:\.5)?px;font-weight:700/g) || []).length;
  assert.ok(comNome >= Math.min(nomes, 20), 'a maioria dos bairros mostra o nome (' + comNome + ' de ' + nomes + ')');
  const ret = [...r.svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)" rx="3" fill="#fff" fill-opacity="\.82"/g)].map((m) => m.slice(1).map(Number));
  for (let i = 0; i < ret.length; i++) for (let j = i + 1; j < ret.length; j++) { const [a, b, w, h] = ret[i], [x, y, w2, h2] = ret[j]; assert.ok(a + w <= x + 0.2 || x + w2 <= a + 0.2 || b + h <= y + 0.2 || y + h2 <= b + 0.2, 'rótulos sobrepostos'); }
  assert.ok(!/NaN|undefined|Infinity/.test(r.svg));
});
