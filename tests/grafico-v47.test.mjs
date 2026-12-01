import test from 'node:test';
import assert from 'node:assert/strict';
import { graficoV47EhPedido, graficoV47Responder as R } from '../shared/grafico-v47.mjs';

function base() {
  const bairros = ['Centro', 'Caimbé', 'Pintolândia'];
  let csv = 'Data;Bairro;Idade;Atividade;Inicio;Fim\n', k = 0;
  for (let m = 1; m <= 10; m++) for (let j = 0; j < 3 + m; j++) {
    k++;
    const p = (n) => String(n).padStart(2, '0');
    csv += `${p(1 + j % 27)}/${p(m)}/2026;${bairros[(j + m) % 3]};${20 + ((j * 7 + m) % 40)};Ativ ${k};${p(1 + k % 20)}/${p(1 + k % 9)}/2026;${p(10 + k % 15)}/${p(2 + k % 9)}/2026\n`;
  }
  return csv;
}

test('reconhece só os pedidos deste módulo', () => {
  for (const t of ['previsão de contagem por mês', 'barras divergentes de média de Idade por Bairro', 'gantt', 'ranking ao longo do tempo de contagem por mês e Bairro']) assert.ok(graficoV47EhPedido(t), t);
  for (const t of ['previsão do tempo para amanhã', 'gráfico de barras de Bairro', 'oi']) assert.equal(graficoV47EhPedido(t), false, t);
});

test('cada tipo desenha SVG e conta os registros usados', () => {
  const csv = base();
  for (const t of ['previsão de contagem por mês próximos 4 meses', 'barras divergentes de média de Idade por Bairro', 'barras divergentes de média de Idade por Bairro referência 40', 'gantt', 'ranking ao longo do tempo de contagem por mês e Bairro']) {
    const r = R(t, csv);
    assert.ok(r && r.svg && r.svg.startsWith('<svg'), t);
    assert.match(r.texto, /registros usados/, t);
    assert.match(r.texto, /não saiu deste aparelho/, t);
  }
});

test('sem tabela ou fora do escopo devolve null', () => {
  assert.equal(R('previsão do tempo para amanhã', base()), null);
});
