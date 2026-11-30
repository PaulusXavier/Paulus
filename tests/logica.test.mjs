import test from 'node:test';
import assert from 'node:assert/strict';
import { lgcResponder as R } from '../shared/logica.mjs';

const t = (q) => { const r = R(q); return r ? r.texto : null; };
const a = (q) => { const r = R(q); return r ? r.analise : null; };

test('tabela-verdade, tautologia, contradição e contingência', () => {
  assert.match(t('tabela-verdade de (p → q) ∧ ¬q'), /Contingência.*V em 1 de 4/);
  assert.match(t('p ∨ ¬p é tautologia?'), /tautologia/);
  assert.match(t('p ∧ ¬p é uma contradição?'), /Contradição/);
  assert.equal(a('tabela verdade de p xor q'), 'logica-tabela');
});
test('equivalência: condicional, recíproca e De Morgan', () => {
  assert.match(t('p → q é equivalente a ¬p ∨ q?'), /São equivalentes/);
  assert.match(t('p → q é equivalente a q → p?'), /NÃO são equivalentes/);
  assert.match(t('¬(p ∧ q) ≡ ¬p ∨ ¬q'), /São equivalentes/);
});
test('argumentos: formas válidas e falácias', () => {
  assert.match(t('p; p → q; logo q'), /VÁLIDO[\s\S]*Modus ponens/);
  assert.match(t('p → q, q ⊢ p'), /INVÁLIDO[\s\S]*afirmação do consequente/);
  assert.match(t('p → q, ¬q ⊢ ¬p'), /VÁLIDO[\s\S]*Modus tollens/);
  assert.match(t('p ∨ q; ¬p ⊢ q'), /Silogismo disjuntivo/);
  assert.match(t('Se chove, então a rua molha. Chove. Logo, a rua molha. É válido?'), /VÁLIDO[\s\S]*Legenda/);
  assert.match(t('Se chove, então a rua molha. A rua molha. Logo, chove. É válido?'), /INVÁLIDO/);
});
test('negação: símbolos, condicional em português e quantificadores', () => {
  assert.match(t('negação de p ∧ (q ∨ r)'), /¬p ∨ \(¬q ∧ ¬r\)/);
  assert.match(t('negação de se p então q'), /p ∧ ¬q/);
  assert.match(t('negue: Se o beneficiário falta, então o benefício é bloqueado'), /O beneficiário falta, e não é verdade que o benefício é bloqueado/);
  assert.match(t('Qual a negação de: Todos os atendidos recebem o benefício'), /Nem todos os atendidos recebem/);
  assert.match(t('a negação de Algum usuário não é atendido'), /Todo usuário é atendido/);
  assert.match(t('negação de Nenhum usuário é atendido'), /Algum usuário é atendido/);
});
test('contrapositiva, recíproca e inversa', () => {
  const r = t('contrapositiva de se chove então a rua molha');
  assert.match(r, /¬q → ¬p/); assert.match(r, /recíproca ≢ original/);
});
test('simplificação confere linha por linha', () => {
  assert.match(t('simplifique (p ∧ q) ∨ (p ∧ ¬q)'), /mais simples que achei:\*\* p\b/);
  assert.match(t('simplifique p ∧ (p ∨ q)'), /mais simples que achei:\*\* p\b/);
  assert.match(t('simplificar (p → q) ∧ (q → p)'), /Conferi, linha por linha/);
});
test('silogismo categórico: Barbara, termo médio, existência', () => {
  assert.match(t('Todos os psicólogos são profissionais. Todos os profissionais são éticos. Portanto, todos os psicólogos são éticos.'), /VÁLIDO[\s\S]*Barbara/);
  assert.match(t('Todo A é B. Todo C é B. Logo, todo A é C.'), /INVÁLIDO[\s\S]*termo médio/);
  assert.match(t('Nenhum A é B. Todo C é A. Logo, nenhum C é B.'), /Celarent/);
  assert.match(t('Todo A é B. Todo B é C. Logo, algum A é C.'), /pressuposto de existência/);
  assert.match(t('Alguns atendidos são idosos. Alguns idosos são beneficiários. Logo, alguns atendidos são beneficiários.'), /INVÁLIDO[\s\S]*particulares/);
});
test('puzzle de quem mente', () => {
  assert.match(t('Ana diz: Bia mente. Bia diz: Ana e eu falamos a verdade.'), /Ana diz a verdade; Bia mente/);
  assert.match(t('Ana diz: Bia mente. Bia diz: Ana mente.'), /2 soluções/);
  assert.match(t('A diz: B mente. B diz: A e eu mentimos. C diz: pelo menos um de nós mente.'), /A diz a verdade; B mente; C diz a verdade/);
});
test('não dispara em pergunta comum nem pega pedido de outro assunto', () => {
  for (const q of ['Vou ao CRAS logo cedo', 'qual o horário do CRAS?', 'quanto é 2 + 2', 'quanto é o valor do Bolsa Família?', 'Maria diz que Ana é atendida',
    'Preciso de um relatório. Logo cedo vou ao CRAS', 'qual a lógica do cadastro único?', 'faça um gráfico de barras', '']) assert.equal(R(q), null, q);
});
test('erro de fórmula devolve ajuda, não quebra', () => {
  assert.match(t('tabela-verdade de (p ∧'), /Não consegui ler/);
  assert.match(t('tabela-verdade de a b c d e f g h i j k l m n o p q r s t u v w x y z ∧ ∨'), /./);
});
test('fórmula com muitas proposições avisa o limite', () => {
  assert.match(t('tabela-verdade de p ∧ q ∧ r ∧ s ∧ t ∧ u ∧ v'), /até 6 proposições/);
});
