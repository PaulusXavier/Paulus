import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { lgdResponder as D } from '../shared/logica-deducao.mjs';
import { lgsResponder as S } from '../shared/logica-sequencia.mjs';
import { lgcNovoCtx, lgcLer, lgcAval, lgcVariaveis, lgcOrdenar, lgcLinhas } from '../shared/logica.mjs';
import { juntar } from '../scripts/build.mjs';

const dt = (q) => { const r = D(q); return r ? r.texto : null; };
const da = (q) => { const r = D(q); return r ? r.analise : null; };
const st = (q) => { const r = S(q); return r ? r.texto : null; };

test('dedução: modus ponens encadeado, com linhas numeradas e a regra de cada passo', () => {
  const q = 'Deduza r a partir de p → q, q → r e p';
  assert.equal(da(q), 'logica-deducao');
  assert.match(dt(q), /\| 4 \| q \| Modus ponens — 1, 3 \|/);
  assert.match(dt(q), /\| 5 \| r \| Modus ponens — 2, 4 \|/);
  assert.match(dt(q), /conferida por tabela-verdade/);
});
test('dedução: o mesmo pedido com ⊢, "prove" e "premissas ... deduza"', () => {
  assert.match(dt('p → q, q → r, p ⊢ r, mostre a dedução'), /Modus ponens — 2, 4/);
  assert.match(dt('Prove que p → r a partir de p → q, q → r'), /Silogismo hipotético — 1, 2/);
  assert.match(dt('Dadas as premissas: p → q; ¬q ∨ r; p. Deduza r.'), /Silogismo disjuntivo — 2, 4/);
});
test('dedução: modus tollens, dilema, simplificação, conjunção, De Morgan', () => {
  assert.match(dt('Deduza ¬p a partir de p → q, ¬q'), /Modus tollens — 1, 2/);
  assert.match(dt('Deduza r a partir de p ∨ q, p → r, q → r'), /Dilema construtivo — 1, 2, 3/);
  assert.match(dt('Deduza p ∧ q a partir de p ∧ r, q ∧ s'), /Simplificação[\s\S]*Conjunção — 3, 4/);
  assert.match(dt('Deduza ¬p ∨ ¬q a partir de ¬(p ∧ q)'), /De Morgan — 1/);
});
test('dedução: prova condicional e redução ao absurdo mostram bloco de hipótese', () => {
  const pc = dt('Deduza p → (q ∧ r) a partir de p → q, p → r');
  assert.match(pc, /Hipótese \(prova condicional\)/);
  assert.match(pc, /Prova condicional — hipótese 3, chegou-se a 6/);
  assert.match(pc, /│ q ∧ r/);
  const ab = dt('Deduza p a partir de ¬p → p');
  assert.match(ab, /Hipótese \(para o absurdo\)/);
  assert.match(ab, /Redução ao absurdo — hipótese 2; contradição entre 2 e 3/);
});
test('dedução: argumento inválido mostra contraexemplo e NÃO inventa prova', () => {
  const t = dt('p → q, q ⊢ p. Faça a dedução');
  assert.match(t, /inválido/); assert.match(t, /p = F, q = V/); assert.doesNotMatch(t, /Justificativa/);
  assert.match(dt('Deduza q a partir de p → q'), /inválido/);
});
test('dedução: frases em português, com legenda', () => {
  const t = dt('Se chove, então a rua molha. A rua não molha. Prove que não chove. Dedução');
  assert.match(t, /Legenda/); assert.match(t, /Modus tollens — 1, 2/);
  assert.match(dt('Se estudo, passo. Se passo, viajo. Estudo. Deduza que viajo.'), /Modus ponens — 2, 4/);
});
test('dedução: o pedido sobra no fim ("..., deduza") sem virar proposição', () => {
  const t = dt('p → q, r → s, ¬q ∨ ¬s ⊢ ¬p ∨ ¬r, deduza');
  assert.doesNotMatch(t, /Legenda/); assert.match(t, /Dilema construtivo|Silogismo/);
});
test('dedução: premissas contraditórias são ditas', () => {
  assert.match(dt('Deduza q a partir de p, ¬p'), /se contradizem/);
});
test('dedução: não rouba conversa comum', () => {
  for (const q of ['Qual a prova do teorema de Pitágoras?', 'me prove que você é útil', 'a prova de matemática é amanhã', 'oi, tudo bem?'])
    assert.equal(D(q), null, q);
});
test('dedução: 400 argumentos sorteados, veredito sempre igual ao da tabela-verdade', () => {
  let seed = 777; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const V = ['p', 'q', 'r'], ops = ['∧', '∨', '→', '↔'];
  const gen = (d) => { if (d === 0 || rnd() < 0.3) return V[Math.floor(rnd() * 3)]; if (rnd() < 0.2) return '¬(' + gen(d - 1) + ')'; return '(' + gen(d - 1) + ' ' + ops[Math.floor(rnd() * 4)] + ' ' + gen(d - 1) + ')'; };
  for (let i = 0; i < 400; i++) {
    const prem = [...Array(1 + Math.floor(rnd() * 3))].map(() => gen(2)), c = gen(2);
    const ctx = lgcNovoCtx(), fs = [...prem, c].map((x) => lgcLer(x, ctx));
    const vs = lgcOrdenar(fs.reduce((o, f) => lgcVariaveis(f, o), {}));
    const valido = lgcLinhas(vs).every((e) => !fs.slice(0, -1).every((f) => lgcAval(f, e)) || lgcAval(fs[fs.length - 1], e));
    const t = dt('Deduza ' + c + ' a partir de ' + prem.join('; '));
    assert.ok(t, 'sem resposta: ' + c);
    assert.equal(/inválido/.test(t), !valido, 'veredito errado: ' + prem.join('; ') + ' ⊢ ' + c);
  }
});
test('valores: condicional falsa e disjunção verdadeira decidem p, q e r', () => {
  const t = dt('Sabendo que (p → q) é falsa e r ∨ q é verdadeira, determine os valores de p, q e r');
  assert.equal(da('Sabendo que (p → q) é falsa e r ∨ q é verdadeira, determine os valores de p, q e r'), 'logica-valores');
  assert.match(t, /\| p \| V \|/); assert.match(t, /\| q \| F \|/); assert.match(t, /\| r \| V \|/);
});
test('valores: o que fica em aberto é dito, e a pergunta final é avaliada em todas as situações', () => {
  assert.match(dt('Sabendo que p ∨ q é verdadeira, qual o valor lógico de p ∧ q?'), /não dá para saber/);
  assert.match(dt('Sabendo que p ∧ q é falsa e p é verdadeira, qual o valor lógico de ¬q ∨ r?'), /\*\*V\*\* em todas/);
});
test('valores: dados que se contradizem não viram resposta', () => {
  assert.match(dt('Sabendo que p é verdadeira e p é falsa, determine o valor de p'), /se contradizem/);
});
test('conclui: modus tollens em português', () => {
  const t = dt('Se chove, então a rua molha. A rua não molha. O que se conclui?');
  assert.equal(da('Se chove, então a rua molha. A rua não molha. O que se conclui?'), 'logica-conclusao');
  assert.match(t, /"chove" \(p\) é \*\*falso\*\*/); assert.match(t, /Modus tollens/);
});
test('conclui: cadeia de condicionais com a premissa dada', () => {
  assert.match(dt('Se estudo, passo. Se passo, viajo. Estudo. O que se conclui?'), /"viajo" \(r\) é \*\*verdadeiro\*\*/);
});
test('conclui: quando nada fica decidido, diz que qualquer conclusão seria chute', () => {
  assert.match(dt('p → q, q → r. O que se conclui?'), /Nada fica decidido/);
});

test('sequência: polinômio de grau 2 com termo geral e diferenças', () => {
  const t = st('Qual o próximo termo da sequência 2, 6, 12, 20, 30?');
  assert.match(t, /42, 56, 72/); assert.match(t, /aₙ = n² \+ n/); assert.match(t, /2ª diferença/);
});
test('sequência: PA, PG, Fibonacci, primos, quadrados, frações', () => {
  assert.match(st('Próximo termo: 5, 8, 11, 14'), /17, 20, 23/);
  assert.match(st('Qual o próximo número da sequência 3, 6, 12, 24, 48?'), /96, 192, 384/);
  assert.match(st('Sequência: 1, 1, 2, 3, 5, 8, 13. Qual o próximo?'), /21, 34, 55/);
  assert.match(st('Qual o próximo número: 2, 3, 5, 7, 11, 13'), /17, 19, 23/);
  assert.match(st('Qual o próximo termo: 0, 1, 8, 27, 64'), /125, 216, 343/);
  assert.match(st('Qual o próximo termo da sequência 1/2, 1/4, 1/8, 1/16'), /1\/32, 1\/64, 1\/128/);
});
test('sequência: termo escondido, enésimo termo e quantidade pedida', () => {
  assert.match(st('Complete a sequência: 2, 4, ?, 16, 32'), /Termo que faltava:\*\* 8 \(posição 3\)/);
  assert.match(st('Qual o 10º termo da sequência 4, 7, 10, 13?'), /Termo 10:\*\* 31/);
  assert.match(st('Sequência 2, 5, 10, 17, 26. Quais os próximos 5 termos?'), /37, 50, 65, 82, 101/);
});
test('sequência: recorrências, intercaladas e operações alternadas', () => {
  assert.match(st('Qual o próximo da sequência 1, 2, 5, 14, 41?'), /122, 365, 1094/);
  assert.match(st('Qual o próximo termo: 1, 10, 2, 20, 3, 30'), /4, 40, 5/);
  assert.match(st('Sequência: 2, 6, 7, 21, 22, 66 próximo'), /67, 201, 202/);
});
test('sequência: letras e dias da semana', () => {
  assert.match(st('Qual a próxima letra da sequência A, C, E, G?'), /I, K, M/);
  assert.match(st('Qual o próximo dia: segunda, quarta, sexta'), /domingo, terça-feira, quinta-feira/);
});
test('sequência: avisa quando outra regra também encaixa com outro resultado', () => {
  const t = st('Qual o próximo termo 2, 3, 5, 8');
  assert.match(t, /13, 21, 34/); assert.match(t, /Atenção: outra regra também encaixa/);
  assert.doesNotMatch(st('Qual o próximo termo da sequência 1, 2, 4, 8?'), /Atenção/);
});
test('sequência: não rouba perguntas sem pedido de sequência', () => {
  assert.equal(S('a sequência 1, 2, 3 tem quantos termos?'), null);
  assert.equal(S('o CEP é 69300, 000'), null);
  assert.equal(S('oi'), null);
});

function carregar() {
  const sandbox = { self: {}, fetch: async () => { throw new Error('sem rede'); }, TextDecoder, AbortController, setTimeout, clearTimeout, navigator: { onLine: true } };
  vm.runInNewContext(juntar(), sandbox);
  const P = sandbox.self.Paulus; P.init({ app: 'paulus' }); return P;
}
test('navegador: dedução, valores, conclusão e sequência saem como lógica, sem IA', async () => {
  const P = carregar();
  for (const [q, re] of [['Deduza r a partir de p → q, q → r e p', /Modus ponens/], ['Sabendo que p ∧ q é falsa e p é verdadeira, qual o valor lógico de ¬q ∨ r?', /V\*\* em todas/], ['Se chove, então a rua molha. A rua não molha. O que se conclui?', /falso/], ['Qual o próximo termo da sequência 2, 6, 12, 20, 30?', /42, 56, 72/]]) {
    const r = await P.perguntar(q);
    assert.equal(r.tipo, 'logica', q); assert.match(r.texto, re);
  }
});
test('navegador: quantificadores e ordenação (estavam fora do pacote) agora respondem', async () => {
  const P = carregar();
  const r1 = await P.perguntar('∀x P(x) → ∃x P(x) é válida?');
  assert.equal(r1.tipo, 'logica');
  const r2 = await P.perguntar('Ana é mais alta que Bia. Bia é mais alta que Carla. Quem é a mais alta?');
  assert.equal(r2.tipo, 'logica'); assert.match(r2.texto, /Ana/);
});
