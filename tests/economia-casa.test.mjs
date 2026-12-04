// Economia pessoal no console: despesas do mês e acompanhamento do apartamento. Só vale no console (apps: paulus).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { escolherHabilidades, MAX_CORPO_HABILIDADE } from '../shared/habilidades.mjs';
import { lerTodas } from '../scripts/build-habilidades.mjs';
import { temDadoPessoal } from '../shared/pii.mjs';

const lista = lerTodas();
const casa = lista.filter(h => /^economia-(despesas|apto)-/.test(h.id));
const ids = (q, app = 'paulus') => escolherHabilidades(lista, q, [], app).map(h => h.id);
const texto = id => lista.find(h => h.id === id).instrucoes;

test('há 16 roteiros de despesas e apartamento, só para o console, dentro do teto e sem dado pessoal', () => {
  assert.equal(casa.length, 16);
  for (const h of casa) {
    assert.deepEqual(h.apps, ['paulus'], h.id);
    assert.ok(h.instrucoes.length <= MAX_CORPO_HABILIDADE, h.id);
    assert.equal(temDadoPessoal(h.instrucoes), false, h.id);
    assert.ok(!/<\/?[a-z]/i.test(h.instrucoes), h.id);
  }
});

test('o pedido certo carrega o roteiro certo', () => {
  const casos = [
    ['como controlar minhas despesas do mês', 'economia-despesas-controle-mensal'],
    ['qual a diferença entre despesa fixa e variável', 'economia-despesas-fixas-variaveis-sazonais'],
    ['minhas contas vencem antes de eu receber, fluxo de caixa pessoal', 'economia-despesas-orcamento-fluxo-caixa'],
    ['como ler o gráfico dos últimos 12 meses das despesas, média ou mediana', 'economia-despesas-ler-resumo-media'],
    ['como calcular o consumo de energia em kwh do ar condicionado', 'economia-despesas-energia-agua-internet'],
    ['quanto custa pagar uma conta atrasada, multa e juros', 'economia-despesas-atraso-juros-multa'],
    ['quanto guardar por mês para a reserva de emergência', 'economia-despesas-reserva-metas'],
    ['pagar aluguel e parcela do apartamento ao mesmo tempo', 'economia-despesas-aluguel-e-parcela'],
    ['como funciona comprar apartamento na planta com parcelamento direto', 'economia-apto-autofinanciamento-planta'],
    ['o que é incc e por que o boleto do apartamento veio reajustado', 'economia-apto-indices-incc-igpm'],
    ['sac ou price no financiamento do saldo do apartamento', 'economia-apto-saldo-chaves-financiamento'],
    ['quanto guardar até as chaves e qual o custo total do apartamento', 'economia-apto-orcamento-ate-chaves'],
    ['e se a obra atrasar além da tolerância de 180 dias, posso fazer distrato', 'economia-apto-atraso-obra-rescisao-distrato'],
    ['como fazer a vistoria do apartamento e quais os custos de morar', 'economia-apto-custos-morar-chaves-vistoria'],
    ['vale a pena comprar ou alugar', 'economia-apto-comprar-ou-alugar'],
    ['como conferir boleto do apartamento e evitar golpe do boleto falso', 'economia-apto-documentos-boletos-golpes']
  ];
  for (const [q, esperado] of casos) assert.ok(ids(q).includes(esperado), q + ' -> ' + ids(q).join(', '));
});

test('não vale nos apps do SUAS e não dispara em pergunta comum do console', () => {
  assert.deepEqual(ids('como controlar minhas despesas do mês', 'argo').filter(i => /^economia-(despesas|apto)-/.test(i)), []);
  assert.deepEqual(ids('o que é incc e por que o boleto do apartamento veio reajustado', 'anona').filter(i => /^economia-apto-/.test(i)), []);
  const comuns = ['como funciona o Bolsa Família', 'como fazer visita domiciliar', 'o que é o BPC', 'quanto é 15% de 1200', 'como montar o PAF da família', 'qual o horário do CRAS'];
  for (const q of comuns) assert.deepEqual(ids(q).filter(i => /^economia-(despesas|apto)-/.test(i)), [], q);
});

test('contrato, boleto e fontes oficiais mandam; o Paulus não vê o painel', () => {
  assert.match(texto('economia-apto-autofinanciamento-planta'), /não vê os dados dos painéis/);
  assert.match(texto('economia-apto-autofinanciamento-planta'), /precedência/);
  assert.match(texto('economia-apto-indices-incc-igpm'), /nunca de memória/);
  assert.match(texto('economia-apto-atraso-obra-rescisao-distrato'), /não substitui advogado/);
  assert.match(texto('economia-despesas-energia-agua-internet'), /nunca de memória/);
  assert.match(texto('economia-apto-comprar-ou-alugar'), /não recomenda comprar/);
});

test('as contas dos exemplos estão certas', () => {
  const P = 100000, i = 0.01, n = 120;
  const pmt = P * i / (1 - (1 + i) ** -n);
  assert.equal(pmt.toFixed(2), '1434.71');
  assert.equal((P / n + P * i).toFixed(2), '1833.33');
  assert.equal((P / n * (1 + i)).toFixed(2), '841.67');
  assert.equal((i * P * (n + 1) / 2).toFixed(0), '60500');
  assert.equal((pmt * n - P).toFixed(0), '72165');
  assert.equal((60000 * 0.008 / (1.008 ** 24 - 1)).toFixed(2), '2277.63');
  assert.equal((1.005 * 1.006 * 1.004).toFixed(4), '1.0151');
  assert.equal((2000 * 0.01 / 30 * 10).toFixed(2), '6.67');
  assert.equal((1.08 / 1.05 - 1).toFixed(3), '0.029');
  assert.equal(1.2 * 8 * 30, 288);
  assert.equal(18000 / 300000, 0.06);
  const t = texto('economia-apto-saldo-chaves-financiamento');
  for (const s of ['1.833,33', '841,67', '60.500', '1.434,71', '72.165']) assert.ok(t.includes(s), s);
});

test('o guia de apoio existe na base como material de apoio', () => {
  const md = readFileSync(new URL('../knowledge/documentos/economia-despesas-apartamento-guia-apoio.md', import.meta.url), 'utf8');
  assert.match(md, /^---\r?\ndoc: economia-despesas-apartamento-guia-apoio/);
  assert.match(md, /tipo: apoio/);
  assert.match(md, /não é norma/);
  const catalogo = JSON.parse(readFileSync(new URL('../knowledge/catalogo.json', import.meta.url), 'utf8'));
  assert.ok(catalogo.some(c => c.doc === 'economia-despesas-apartamento-guia-apoio' && c.tipo === 'apoio'));
});
