// Mapa em blocos de bairros: cada bairro é um bloco colorido pela quantidade (sem contorno real), no aparelho.
import test from 'node:test';
import assert from 'node:assert/strict';
import { graficoDesenhar } from '../shared/grafico-cadeia.mjs';

const bairros = ['Centro', 'Treze de Setembro', 'Pricumã', 'Caçari', 'Mecejana', 'Bairro Inventado'];
let csv = 'Bairro;Idade\n'; let k = 0;
bairros.forEach((b, i) => { for (let j = 0; j < (bairros.length - i) * 3; j++) csv += b + ';' + (20 + (k++ % 50)) + '\n'; });

test('mapa em blocos desenha um bloco por bairro, do maior ao menor, e avisa grafia desconhecida', () => {
  const r = graficoDesenhar('mapa em blocos de contagem por Bairro', csv);
  assert.equal(r.grafico.tipo, 'blocos');
  assert.equal(r.grafico.itens.length, bairros.length);
  assert.equal(r.grafico.itens[0].rot, 'Centro');
  assert.ok((r.svg.match(/<rect /g) || []).length >= bairros.length);
  assert.ok(!/NaN|undefined|Infinity/.test(r.svg));
  assert.match(r.texto, /Bairro Inventado/);
  assert.match(r.texto, /Não é mapa geográfico/);
  assert.match(r.texto, /mapa de Boa Vista de contagem por bairro/);
});
test('"13 de Setembro" e "Treze de Setembro" são o mesmo bairro; "mapa em blocos" de zonas também funciona', () => {
  const c2 = 'Bairro;Idade\n' + ['13 de Setembro', 'Centro', 'Centro'].map((b) => b + ';30').join('\n') + '\n';
  const r = graficoDesenhar('mapa em blocos de contagem por Bairro', c2);
  assert.equal(r.grafico.tipo, 'blocos');
  assert.doesNotMatch(r.texto, /Não achei na lista/);
  assert.equal(graficoDesenhar('mapa de zonas de contagem por Bairro', csv).grafico.tipo, 'blocos');
});
test('filtro e título valem; média é recusada; "mapa de blocos" sozinho continua sendo treemap', () => {
  const r = graficoDesenhar('mapa em blocos de contagem por Bairro onde Idade >= 40 com título "Atendimentos por bairro"', csv);
  assert.equal(r.grafico.tipo, 'blocos');
  assert.match(r.svg, /Atendimentos por bairro/);
  assert.match(r.texto, /Filtro: Idade >= 40/);
  const m = graficoDesenhar('mapa em blocos de média de Idade por Bairro', csv);
  assert.ok(m && !m.svg && /média/.test(m.texto));
  assert.equal(graficoDesenhar('mapa de blocos de contagem por Bairro', csv).grafico.tipo, 'treemap');
});
