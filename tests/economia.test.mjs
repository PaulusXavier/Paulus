// Economia em geral: o Paulus ensina conceito e conta; valor vigente vem das fontes oficiais, nunca do roteiro.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { escolherHabilidades, MAX_CORPO_HABILIDADE } from '../shared/habilidades.mjs';
import { lerTodas } from '../scripts/build-habilidades.mjs';
import { temDadoPessoal } from '../shared/pii.mjs';

const lista = lerTodas();
const eco = lista.filter(h => h.id.startsWith('economia-'));
const ids = (q, anteriores = []) => escolherHabilidades(lista, q, anteriores, 'argo').map(h => h.id);
const texto = id => lista.find(h => h.id === id).instrucoes;

test('há 33 roteiros de economia, dentro do teto, sem dado pessoal e sem marcação que quebre o prompt', () => {
  assert.ok(eco.length >= 33, 'roteiros de economia: ' + eco.length);
  for (const h of eco) {
    assert.ok(h.instrucoes.length <= MAX_CORPO_HABILIDADE, h.id);
    assert.equal(temDadoPessoal(h.instrucoes), false, h.id + ' tem dado pessoal');
    assert.ok(!/<\/?[a-z]/i.test(h.instrucoes), h.id + ' tem marcação');
  }
});

test('o pedido certo carrega o roteiro certo', () => {
  const casos = [
    ['quero aprender economia do zero', 'economia-visao-geral'],
    ['o que é custo de oportunidade', 'economia-escassez-custo-oportunidade'],
    ['como se formam os preços, lei da oferta e da demanda', 'economia-oferta-demanda'],
    ['o que é elasticidade preço da demanda', 'economia-elasticidade'],
    ['qual a diferença entre monopólio e oligopólio', 'economia-mercados-estruturas'],
    ['o que é externalidade e bem público', 'economia-falhas-mercado-bens-publicos'],
    ['o que é pib per capita', 'economia-pib-contas-nacionais'],
    ['qual a diferença entre ipca e inpc', 'economia-inflacao-indices'],
    ['como funciona a taxa selic e o copom', 'economia-juros-politica-monetaria'],
    ['como calcular juros compostos', 'economia-matematica-financeira'],
    ['por que o dólar sobe e o que acontece com a balança comercial', 'economia-cambio-balanca'],
    ['o que é superávit primário e dívida pública', 'economia-politica-fiscal-orcamento'],
    ['imposto progressivo e regressivo', 'economia-tributos'],
    ['como se mede a taxa de desocupação na pnad contínua', 'economia-mercado-trabalho'],
    ['o que é índice de gini', 'economia-desigualdade-pobreza'],
    ['o que faz um país crescer, crescimento e desenvolvimento', 'economia-crescimento-desenvolvimento'],
    ['o que é recessão e crise econômica', 'economia-ciclos-crises'],
    ['o que é aversão à perda na economia comportamental', 'economia-comportamental'],
    ['como fazer um orçamento familiar e reserva de emergência', 'economia-financas-pessoais'],
    ['estou endividado no cartão de crédito rotativo', 'economia-endividamento'],
    ['qual a diferença entre renda fixa e renda variável, tesouro direto', 'economia-investimentos-conceitos'],
    ['como funciona uma cooperativa e microcrédito', 'economia-solidaria-informal'],
    ['qual o efeito da transferência de renda na economia local', 'economia-protecao-social-gasto'],
    ['o que move a economia de roraima', 'economia-roraima-boa-vista'],
    ['como ler notícia de economia, ponto percentual ou por cento', 'economia-ler-indicadores-noticias'],
    ['diferença entre keynes e friedman, escolas de pensamento econômico', 'economia-escolas-pensamento'],
    ['glossário de economia', 'economia-glossario'],
    ['o que é vantagem comparativa e protecionismo', 'economia-comercio-internacional'],
    ['quanto do orçamento pode ir no aluguel, ônus excessivo com aluguel', 'economia-moradia-aluguel'],
    ['o que é economia do cuidado e trabalho doméstico não remunerado', 'economia-cuidado-genero'],
    ['quais são meus direitos do consumidor, código de defesa do consumidor', 'economia-consumo-direitos'],
    ['como explicar economia de forma simples para as famílias', 'economia-explicar-simples'],
    ['quero exercícios de economia para treinar', 'economia-treino-exercicios']
  ];
  for (const [q, esperado] of casos) assert.ok(ids(q).includes(esperado), q + ' -> ' + ids(q).join(', '));
});

test('pergunta comum do serviço não carrega roteiro de economia', () => {
  const comuns = [
    'como funciona o Bolsa Família', 'quem gere o Cadastro Único no município', 'como escrever um relatório técnico', 'como fazer visita domiciliar',
    'o que é o BPC', 'qual o prazo para recurso do descumprimento', 'como montar o PAF da família', 'idade mínima para o BPC',
    'quanto é o valor do Bolsa Família', 'como fazer tabela dinâmica no excel', 'como calcular renda per capita no excel', 'qual o horário do CRAS'
  ];
  for (const q of comuns) assert.deepEqual(ids(q).filter(i => i.startsWith('economia-')), [], q + ' -> ' + ids(q).join(', '));
});

test('valor vigente vem da fonte oficial, não do roteiro', () => {
  assert.match(texto('economia-visao-geral'), /fonte oficial/);
  assert.match(texto('economia-visao-geral'), /não sabe o valor atual/);
  assert.match(texto('economia-juros-politica-monetaria'), /Banco Central/);
  assert.match(texto('economia-inflacao-indices'), /não de memória/);
  assert.match(texto('economia-tributos'), /Receita Federal/);
  assert.match(texto('economia-investimentos-conceitos'), /Não recomenda produto/);
  assert.match(texto('economia-roraima-boa-vista'), /Não invente/);
  assert.match(texto('economia-escolas-pensamento'), /sem torcida/);
});

test('os exercícios resolvidos estão certos', () => {
  const t = texto('economia-treino-exercicios');
  assert.match(t, /12%/);
  assert.match(t, /1,20%/);
  assert.match(t, /1\.061,21/);
  assert.match(t, /5,77%/);
  assert.match(t, /-1,90%/);
  assert.match(t, /12,68%/);
  assert.ok(Math.abs(1.005 * 1.004 * 1.003 - 1.0120) < 5e-5);
  assert.equal((1000 * 1.02 ** 3).toFixed(2), '1061.21');
  assert.equal(((1.10 / 1.04 - 1) * 100).toFixed(2), '5.77');
  assert.equal(((1.03 / 1.05 - 1) * 100).toFixed(2), '-1.90');
  assert.equal(((1.01 ** 12 - 1) * 100).toFixed(2), '12.68');
  assert.equal(((1.02 ** 12 - 1) * 100).toFixed(2), '26.82');
});

test('o guia de apoio existe na base como material de apoio', () => {
  const md = readFileSync(new URL('../knowledge/documentos/economia-guia-apoio.md', import.meta.url), 'utf8');
  assert.match(md, /^---\r?\ndoc: economia-guia-apoio/);
  assert.match(md, /tipo: apoio/);
  assert.match(md, /não é norma/);
  assert.match(md, /Banco Central/);
  const catalogo = JSON.parse(readFileSync(new URL('../knowledge/catalogo.json', import.meta.url), 'utf8'));
  assert.ok(catalogo.some(c => c.doc === 'economia-guia-apoio' && c.tipo === 'apoio'));
});
