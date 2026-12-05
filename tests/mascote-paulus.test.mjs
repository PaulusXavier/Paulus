import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { respostaDoPedido } from '../shared/calculo-mais.mjs';
import { lerPedidoDeQr } from '../shared/qrcode.mjs';
import { lgcResponder } from '../shared/logica.mjs';

const src = readFileSync(new URL('../console/console.js', import.meta.url), 'utf8');

test('console.js continua com sintaxe válida e traz a personalidade do mascote', () => {
  assert.doesNotThrow(() => new vm.Script(src));
  for (const marca of ['reagirMascote', "humor: function", 'festa: function', 'paulus.dicas', "tp === 'logica'", "'voto-bom'"]) assert.ok(src.includes(marca), marca);
});
test('as dicas do mascote só prometem o que o Paulus faz de verdade', () => {
  assert.match(respostaDoPedido('quanto é 15% de 1.200?').texto, /180/);
  assert.match(respostaDoPedido('30 dias úteis a partir de 02/12/2026').texto, /15\/01\/2027/);
  assert.ok(lerPedidoDeQr('gerar qr code de https://exemplo.org'));
  assert.ok(lgcResponder('tabela-verdade de p → q'));
  assert.ok(lgcResponder('p → q, q ⊢ p'));
  for (const d of ['tabela-verdade de p → q', 'p → q, q ⊢ p', 'quanto é 15% de 1.200?', '30 dias úteis a partir de 02/12/2026', 'gerar qr code']) assert.ok(src.includes(d), d);
});
test('mascote nunca reage a socorro nem a erro', () => {
  assert.match(src, /tp === 'crise' \|\| tp === 'erro' \|\| tp === 'sem_resposta'/);
});

test('mascote: novas expressões, reações a gráfico/tabela/PDF/rota e silêncio em assuntos pesados', () => {
  for (const marca of ["'orgulhoso'", "'concentrado'", "'surpreso'", "tp === 'grafico'", "tp === 'tabela' || tp === 'consulta'", "tp === 'tabela-grande'", 'Ainda trabalhando nisso', 'Feliz Dia do Psicólogo']) assert.ok(src.includes(marca), marca);
  assert.match(src, /tp === 'violencia' \|\| tp === 'suicidio' \|\| tp === 'agressao' \|\| tp === 'clinica'\) return;/);
  // o silêncio vem ANTES de qualquer reação alegre
  assert.ok(src.indexOf("tp === 'violencia' || tp === 'suicidio'") < src.indexOf("nucleo.humor('alegre', 900)"));
});
test('mascote: as dicas novas prometem só o que existe (sistemas CAS e gráfico/tabela por tabela anexada)', () => {
  for (const d of ['Digite dados cas, rma cas ou registro diário cas', 'gráfico de barras por bairro', 'quantos por bairro']) assert.ok(src.includes(d), d);
});
