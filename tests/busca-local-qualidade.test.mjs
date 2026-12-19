// Qualidade da busca LOCAL (sem IA, sem rede) em fala do dia a dia: cada caso é uma pergunta de quem trabalha no CRAS
// e o documento que TEM de aparecer entre as fontes. O conjunto completo mora em scripts/avaliar-local-casos.json
// (rode `node scripts/avaliar-local.mjs` para ver o que ainda falha); aqui ficam as travas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { avaliar, buscarComoOCliente } from '../scripts/avaliar-local.mjs';

const docs = (q) => buscarComoOCliente(q).map((x) => x.trecho.doc);

test('busca local: o conjunto de casos não piora (piso de acerto entre as 4 fontes)', () => {
  const r = avaliar();
  assert.ok(r.n >= 100, 'conjunto de casos encolheu: ' + r.n);
  assert.equal(r.vazios, 0, 'pergunta sem nenhuma fonte');
  assert.ok(r.top4 >= 0.95, 'acerto nas 4 fontes caiu para ' + (100 * r.top4).toFixed(1) + '%: ' + r.falhas.map((f) => f.q).join(' | '));
  assert.ok(r.top1 >= 0.68, 'acerto na 1ª fonte caiu para ' + (100 * r.top1).toFixed(1) + '%');
});

test('busca local: data de pagamento dita com o mês vai para o calendário operacional', () => {
  assert.ok(docs('quando cai o bolsa familia em dezembro').includes('pbf-calendario-operacional-2026'));
  assert.ok(docs('em que mês vai ser paga a folha de novembro').includes('pbf-calendario-operacional-2026'));
  assert.ok(docs('pagamento do bolsa familia mês de junho').includes('pbf-calendario-operacional-2026'));
});

test('busca local: história de Boa Vista e contagem de indígenas em Roraima acham o documento certo', () => {
  assert.ok(docs('quem fundou boa vista').includes('boa-vista-historia-fundacao'));
  assert.ok(docs('quantos indígenas moram em roraima').includes('roraima-povos-indigenas-2022'));
  assert.ok(docs('quantos venezuelanos foram interiorizados').includes('roraima-operacao-acolhida-2026'));
});

test('busca local: cadastro vencido, apoio matricial, internação e financiamento chegam na palavra da norma', () => {
  assert.ok(docs('cadastro unico venceu de 2 anos').includes('cadunico-mds'));
  assert.ok(docs('o que é matriciamento').some((d) => /atencao-basica|caps|raps/.test(d)));
  assert.ok(docs('comunidade terapêutica pode receber quem').includes('lei-13840-2019-drogas-resumo'));
  assert.ok(docs('quem financia a assistência social').some((d) => /decreto-7788|nob-suas|loas|pnas/.test(d)));
  assert.ok(docs('o que diz a constituição sobre assistência social').includes('cf-1988-extratos'));
});

test('busca local: o que já funcionava não é tocado (termo raro solto não derruba o assunto certo)', () => {
  assert.equal(docs('o que é o PAIF')[0] !== undefined, true);
  assert.ok(docs('quem pode receber cesta básica').includes('decreto-6307-2007'));
  assert.ok(docs('meu bolsa família foi cortado').includes('bolsa-familia-2026'));
  assert.ok(docs('quantos psicólogos tem nos CRAS de Boa Vista?').includes('censo-suas-2025-roraima-psicologos'));
});
