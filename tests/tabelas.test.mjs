// Leitura e interpretação de tabelas: o Paulus ensina o método; as contas ficam com o programa e dado de pessoa não entra.
import test from 'node:test';
import assert from 'node:assert/strict';
import { escolherHabilidades, MAX_CORPO_HABILIDADE } from '../shared/habilidades.mjs';
import { lerTodas } from '../scripts/build-habilidades.mjs';
import { temDadoPessoal } from '../shared/pii.mjs';

const lista = lerTodas();
const tabelas = lista.filter(h => h.id.startsWith('tabelas-'));
const ids = (q, anteriores = []) => escolherHabilidades(lista, q, anteriores, 'argo').map(h => h.id);

test('há 36 roteiros de tabelas, dentro do teto, sem dado pessoal e sem marcação', () => {
  assert.ok(tabelas.length >= 36, 'roteiros de tabelas: ' + tabelas.length);
  for (const h of tabelas) {
    assert.ok(h.instrucoes.length <= MAX_CORPO_HABILIDADE, h.id);
    assert.equal(temDadoPessoal(h.instrucoes), false, h.id + ' tem dado pessoal');
    assert.ok(!/<\/?[a-z]/i.test(h.instrucoes), h.id + ' tem marcação');
  }
});

test('o roteiro de comunicar resultados é carregado (tinha ficado sem .md)', () => {
  assert.ok(lista.some(h => h.id === 'analise-dados-comunicar-resultados'));
});

test('a pergunta certa carrega o roteiro certo', () => {
  const casos = [
    ['quero aprender a ler tabelas', 'tabelas-visao-geral'],
    ['o que é cada coluna e a nota de rodapé da tabela', 'tabelas-anatomia'],
    ['de que é esse percentual da tabela cruzada', 'tabelas-cruzadas'],
    ['como ler a tabela de regressão linear com coeficientes', 'tabelas-regressao-ler'],
    ['como interpretar odds ratio na regressão logística', 'tabelas-regressao-logistica'],
    ['o que significam os asteriscos na tabela', 'tabelas-testes-significancia'],
    ['como ler a tabela 1 de um artigo', 'tabelas-artigos-cientificos'],
    ['como ler percentil na tabela do teste', 'tabelas-escores-percentis'],
    ['como ler tabela do censo suas', 'tabelas-censo-suas-rma'],
    ['tabela do ibge por bairro', 'tabelas-ibge-censo'],
    ['dados do cadúnico por faixa de renda', 'tabelas-cadunico-bolsa-familia'],
    ['tabela do datasus taxa de mortalidade', 'tabelas-saude-datasus'],
    ['distorção idade série tabela', 'tabelas-educacao-inep'],
    ['como tratar valores faltantes na tabela', 'tabelas-valores-faltantes'],
    ['o total da tabela não bate', 'tabelas-confere-fecha'],
    ['paradoxo de simpson', 'tabelas-simpson-confusao'],
    ['como proteger células pequenas na tabela lgpd', 'tabelas-sigilo-celulas-pequenas'],
    ['margem de erro da pesquisa por amostra', 'tabelas-amostra-margem-erro'],
    ['como explicar a tabela para a equipe em linguagem simples', 'tabelas-linguagem-simples'],
    ['me dá exercícios de tabelas', 'tabelas-exercicios-treino'],
    ['o que significa mediana', 'tabelas-glossario'],
    ['matriz de correlação como ler', 'tabelas-correlacao'],
    ['tabela de execução orçamentária', 'tabelas-financeiras-orcamento'],
    ['como converter tabela de pdf para colar', 'tabelas-colar-e-converter'],
    ['como escrever a interpretação da tabela no relatório', 'tabelas-interpretar-texto-pronto'],
  ];
  for (const [pergunta, esperado] of casos) {
    assert.ok(ids(pergunta).includes(esperado), pergunta + ' → ' + ids(pergunta).join(', '));
  }
});

test('perguntas comuns, sem tabela, não disparam roteiros de tabelas', () => {
  for (const q of ['como é a mesa da sala', 'visita domiciliar', 'como escrever um relatório técnico', 'como fazer tabela dinâmica no excel']) {
    assert.equal(ids(q).some(i => i.startsWith('tabelas-') && i !== 'tabelas-excel-preparar'), false, q);
  }
});

test('todo roteiro de tabelas avisa que dado de pessoa não entra, ou trata de glossário e exercícios', () => {
  for (const h of tabelas) {
    assert.ok(/dado de pessoa|dado pessoal|nome, CPF|ato do profissional|fict|n[ãa]o entra|uma ideia por vez/i.test(h.instrucoes), h.id);
  }
});
