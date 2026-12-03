import test from 'node:test';
import assert from 'node:assert/strict';
import { lgcResponder as C } from '../shared/logica.mjs';
import { lgmResponder as R } from '../shared/logica-mais.mjs';

const t = (q) => { const r = R(q); return r ? r.texto : null; };
const a = (q) => { const r = R(q); return r ? r.analise : null; };

test('conectivos novos em logica.mjs: somente se, a menos que, desde que, nem...nem, ou...ou', () => {
  const x = (q) => C(q).texto;
  assert.match(x('tabela-verdade de p somente se q'), /Tabela-verdade de p → q/);
  assert.match(x('tabela-verdade de p a menos que q'), /¬q → p/);
  assert.match(x('tabela-verdade de p desde que q'), /q → p/);
  assert.match(x('tabela-verdade de nem p nem q'), /¬p ∧ ¬q/);
  assert.match(x('tabela-verdade de ou p ou q'), /p ⊕ q/);
});
test('condição necessária e suficiente', () => {
  assert.match(t('p é condição suficiente para q'), /Tradução:\*\* p → q/);
  assert.match(t('p é condição necessária para q'), /Tradução:\*\* q → p/);
  assert.match(t('p é condição necessária e suficiente para q'), /Tradução:\*\* p ↔ q/);
  assert.match(t('Chover é condição suficiente para a rua ficar molhada?'), /Legenda/);
  assert.equal(a('p é condição necessária para q'), 'logica-condicao');
});
test('consistência: modelo, grupo mínimo e recusa com quantificadores', () => {
  assert.match(t('As afirmações são consistentes: p → q; q → r; p'), /SIM \(consistentes\)/);
  assert.match(t('Consistentes? p ∨ q; ¬p; ¬q; r → p'), /NÃO[\s\S]*A1, A2, A3/);
  assert.match(t('As afirmações são consistentes: Todo mundo vota; ninguém vota'), /quantificador/);
});
test('conjuntos: união, interseção desconhecida, três conjuntos e dados impossíveis', () => {
  assert.match(t('conjuntos n(A)=60, n(B)=50, n(A∩B)=20, quanto é n(A∪B)?'), /= 90/);
  assert.match(t('conjuntos: n(A∪B)=90, n(A)=60, n(B)=50, qual n(A∩B)?'), /n\(A ∩ B\) = 20/);
  assert.match(t('conjuntos n(A)=10 n(B)=12 n(C)=8 n(A∩B)=4 n(A∩C)=3 n(B∩C)=2 n(A∩B∩C)=1 total=30'), /n\(A ∪ B ∪ C\) = 22[\s\S]*fora de todos = 8/);
  assert.match(t('conjuntos n(A)=10, n(B)=5, n(A∩B)=8'), /impossíveis/);
});
test('Bayes: valor preditivo positivo conferido por contagem', () => {
  const r = t('prevalência 1%, sensibilidade 90%, especificidade 95%: chance com teste positivo?');
  assert.match(r, /900 ÷ 5850 = \*\*15,38%\*\*/);
  assert.match(r, /não é diagnóstico/);
  assert.match(t('prevalência 1%, sensibilidade 90%'), /três números/);
});
test('falácias informais e lista', () => {
  assert.match(t('o que é espantalho?'), /INFORMAL/);
  assert.match(t('explique ad hominem'), /ataque|atacando/i);
  assert.match(t('quais falácias você conhece?'), /Ladeira escorregadia/);
});
test('não invade conversa comum nem o módulo antigo', () => {
  assert.equal(R('oi tudo bem'), null);
  assert.equal(R('quais as regras do bolsa família?'), null);
  assert.equal(R('tabela-verdade de p → q'), null);
  assert.ok(C('tabela-verdade de p → q'));
});

test('predicados: negação, contramodelo, validade exata e equivalência', () => {
  assert.match(t('negação de ∀x ∃y R(x,y)'), /Negação:\*\* ∃x ∀y ¬R\(x, y\)[\s\S]*Conferido/);
  assert.match(t('∀x ∃y R(x,y) ⊢ ∃y ∀x R(x,y)'), /INVÁLIDO[\s\S]*Contramodelo[\s\S]*R = \{\(1, 2\), \(2, 1\)\}/);
  assert.match(t('∀x (P(x) → Q(x)); P(a) ⊢ Q(a)'), /VÁLIDO[\s\S]*Resultado de prova/);
  assert.match(t('∀x (P(x) → Q(x)); ∃x P(x) ⊢ ∃x Q(x)'), /VÁLIDO/);
  assert.match(t('∀x P(x) → ∃x P(x) é válida?'), /\*\*Válida\*\*/);
  assert.match(t('∃x P(x) → ∀x P(x) é válida?'), /Contingente/);
  assert.match(t('∀x (P(x) → Q(x)) ≡ ¬∃x (P(x) ∧ ¬Q(x))'), /São equivalentes/);
  assert.match(t('∀x (P(x) → Q(x)) ≡ ∃x (P(x) ∧ Q(x))'), /NÃO são equivalentes/);
  assert.match(t('para todo x, P(x)'), /Análise de ∀x P\(x\)/);
  assert.equal(a('∀x ∃y R(x,y) ⊢ ∃y ∀x R(x,y)'), 'logica-predicados-argumento');
  assert.equal(R('existe uma ajuda para isso?'), null);
});
test('ordenação: ordem única, dados insuficientes, ciclo e dimensões misturadas', () => {
  assert.match(t('Ana é mais alta que Bia. Bia é mais alta que Carla. Quem é a mais baixa?'), /Ana > Bia > Carla[\s\S]*Resposta:\*\* Carla/);
  assert.match(t('Ana é mais alta que Bia. Carla é mais alta que Bia. Quem é a mais alta?'), /NÃO é única[\s\S]*não dá para saber/);
  assert.match(t('Luís chegou antes de Maria. Maria chegou antes de João. João chegou antes de Luís.'), /se contradizem/);
  assert.match(t('Ana é mais alta que Bia. Bia é mais velha que Carla.'), /mais de uma dimensão/);
  assert.match(t('Pedro está à esquerda de Rui. Rui está à esquerda de Sara. Quem está mais à direita?'), /Resposta:\*\* Sara/);
  assert.equal(a('Ana é mais alta que Bia. Bia é mais alta que Carla.'), 'logica-ordem');
  assert.equal(R('Qual é a capital do Brasil?'), null);
});
