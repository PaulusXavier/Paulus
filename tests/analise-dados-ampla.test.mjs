// Roteiros de análise de dados ampliados (v0.45): o pedido certo carrega o roteiro certo e cada roteiro respeita o teto e a privacidade.
import test from 'node:test';
import assert from 'node:assert/strict';
import { escolherHabilidades, MAX_CORPO_HABILIDADE } from '../shared/habilidades.mjs';
import { lerTodas } from '../scripts/build-habilidades.mjs';

const lista = lerTodas();
const ids = (q) => escolherHabilidades(lista, q, [], 'argo').map(h => h.id);
const NOVAS = ['comandos-paulus', 'pressupostos-normalidade', 'comparacoes-multiplas', 'outliers-atipicos', 'dados-ausentes', 'regressao-diagnostico', 'regressao-contagem-ordinal', 'mediacao-moderacao', 'bootstrap-permutacao', 'medidas-repetidas-misto', 'cluster-agrupamento', 'sobrevivencia-tempo-evento', 'epidemiologia-medidas', 'delineamentos-causalidade', 'caso-unico', 'qualitativa-conteudo', 'texto-nlp', 'redes-sociais', 'bayesiana', 'meta-analise-revisao', 'amostragem-ponderacao', 'sql-bancos', 'qualidade-reprodutibilidade', 'series-previsao', 'geoespacial-autocorrelacao', 'concordancia-avaliadores', 'calculo-amostra'].map(x => 'analise-dados-' + x);

test('os 27 roteiros novos existem, cabem no teto e permitem resposta longa', () => {
  for (const id of NOVAS) { const h = lista.find(x => x.id === id); assert.ok(h, id); assert.ok(h.instrucoes.length <= MAX_CORPO_HABILIDADE, id); assert.equal(h.texto, true, id); }
});

test('o pedido certo carrega o roteiro certo', () => {
  const casos = [
    ['que análises o paulus calcula na base anexada?', 'comandos-paulus'],
    ['meus dados não são normais, que teste uso? shapiro wilk deu significativo', 'pressupostos-normalidade'],
    ['fiz 20 testes, preciso de correção de bonferroni?', 'comparacoes-multiplas'],
    ['como tratar outliers na renda?', 'outliers-atipicos'],
    ['tenho muitos dados ausentes no questionário, faço imputação múltipla?', 'dados-ausentes'],
    ['como checar multicolinearidade e vif na regressão?', 'regressao-diagnostico'],
    ['regressão de poisson para contagem de atendimentos', 'regressao-contagem-ordinal'],
    ['como fazer mediação e moderação?', 'mediacao-moderacao'],
    ['intervalo de confiança por bootstrap da mediana', 'bootstrap-permutacao'],
    ['modelo misto para dados longitudinais com medidas repetidas', 'medidas-repetidas-misto'],
    ['análise de cluster com k-médias para perfis de famílias', 'cluster-agrupamento'],
    ['kaplan meier para tempo até o abandono do serviço', 'sobrevivencia-tempo-evento'],
    ['qual a diferença entre prevalência e incidência, risco relativo e odds ratio?', 'epidemiologia-medidas'],
    ['como avaliar o efeito de um programa com grupo de comparação e diferença em diferenças com grupo controle?', 'delineamentos-causalidade'],
    ['delineamento de caso único com linha de base e índice de mudança confiável', 'caso-unico'],
    ['como fazer análise de conteúdo de entrevistas e análise temática?', 'qualitativa-conteudo'],
    ['nuvem de palavras e mineração de texto das respostas abertas', 'texto-nlp'],
    ['análise de redes: centralidade e densidade da rede de serviços', 'redes-sociais'],
    ['o que é fator de bayes e estatística bayesiana?', 'bayesiana'],
    ['como fazer meta-análise e revisão sistemática, i2 e forest plot', 'meta-analise-revisao'],
    ['amostragem estratificada e ponderação amostral', 'amostragem-ponderacao'],
    ['quero aprender sql com group by e join, o excel travou com arquivo muito grande', 'sql-bancos'],
    ['como fazer um dicionário de dados e uma análise reproduzível?', 'qualidade-reprodutibilidade'],
    ['previsão de atendimentos do próximo mês, holt-winters ou arima', 'series-previsao'],
    ['autocorrelação espacial de moran e mapa de calor de kernel', 'geoespacial-autocorrelacao'],
    ['concordância entre avaliadores: kappa ponderado e icc, bland altman', 'concordancia-avaliadores'],
    ['tamanho de amostra para correlação e para comparar proporções', 'calculo-amostra']
  ];
  const falhas = [];
  for (const [q, esperado] of casos) if (!ids(q).includes('analise-dados-' + esperado)) falhas.push(q + ' -> ' + ids(q).join(', '));
  assert.deepEqual(falhas, []);
});

test('roteiros que citam dados de pessoa lembram que ficam no computador do serviço', () => {
  for (const id of ['analise-dados-sobrevivencia-tempo-evento', 'analise-dados-caso-unico', 'analise-dados-redes-sociais', 'analise-dados-texto-nlp', 'analise-dados-sql-bancos', 'analise-dados-regressao-contagem-ordinal', 'analise-dados-bootstrap-permutacao']) {
    assert.match(lista.find(x => x.id === id).instrucoes, /computador do serviço|prontuário|anonimiz|LGPD|não vai ao chat|nunca no chat|fica(m)? no/i, id);
  }
});

test('o roteiro de comandos só promete o que o Paulus calcula', () => {
  const t = lista.find(x => x.id === 'analise-dados-comandos-paulus').instrucoes;
  for (const k of ['explorar outliers', 'correlação parcial', 'regressão hierárquica', 'cluster de', 'fisher', 'tau de Kendall', 'tamanho da amostra', 'dados ausentes']) assert.ok(t.includes(k), k);
});
