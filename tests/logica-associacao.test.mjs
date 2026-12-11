import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lgaResponder as A, lgaAjudaTexto } from '../shared/logica-associacao.mjs';

const t = (q) => { const r = A(q); return r ? r.texto : null; };
const BASE = 'Ana, Bia e Carla são médica, advogada e professora, não necessariamente nessa ordem. ';

test('quem é quem com solução única: responde e mostra a tabela conferida', () => {
  const r = t(BASE + 'Ana é professora. Bia não é médica. Quem é a médica?');
  assert.match(r, /\*\*Resposta: Carla\.\*\*/);
  assert.match(r, /Solução única/);
  assert.match(r, /\| Bia \| Advogada \|/);
  assert.match(r, /✓/);
  assert.doesNotMatch(r, /✗/);
});

test('conta as soluções: "ninguém na própria letra" com 3 pessoas tem 2 soluções, não uma', () => {
  const r = t(BASE + 'Ana não é médica. Bia não é advogada. Carla não é professora. Quem é a médica?');
  assert.match(r, /há 2 soluções/);
  assert.match(r, /falta uma dica/);
});

test('dicas que se contradizem: aponta o grupo mínimo', () => {
  const r = t(BASE + 'Ana é médica. Bia é médica. Quem é a advogada?');
  assert.match(r, /Sem solução/);
  assert.match(r, /dicas 1, 2/);
});

test('nem...nem, "nem X nem Y é Z" e "ou"', () => {
  assert.match(t(BASE + 'Ana não é médica nem advogada. Quem é a médica?'), /há 2 soluções/);
  assert.match(t(BASE + 'Nem Ana nem Bia é médica. Ana é professora. Quem é a advogada?'), /\*\*Resposta: Bia\.\*\*/);
  const r = t(BASE + 'Carla é médica ou advogada. Ana não é médica e não é advogada. Quem é a advogada?');
  assert.match(r, /há 2 soluções/);
});

test('três categorias em linhas, com numeração e rótulo "Pessoa" na primeira coluna', () => {
  const r = t('Três colegas do CRAS: Paulo, Rita e Sônia.\nProfissão: psicólogo, assistente social, pedagogo\nCidade: Boa Vista, Pacaraima, Caracaraí\n1. Paulo não é pedagogo nem assistente social.\n2. Rita mora em Pacaraima.\n3. O assistente social não mora em Boa Vista.\nQuem mora em Caracaraí?');
  assert.match(r, /3 pessoas, 3 categorias, 3 dicas/);
  assert.match(r, /\| Pessoa \| Profissão \| Cidade \|/);
  assert.match(r, /Psicólogo = Paulo/);
  assert.match(r, /Pacaraima = Rita/);
});

test('comparações e posições não são lidas: a frase é listada e a resposta vale só com as dicas lidas', () => {
  const r = t(BASE + 'Ana é mais velha que Bia. Carla é médica. Bia não é advogada. Quem é a professora?');
  assert.match(r, /Não li estas frases/);
  assert.match(r, /Ana é mais velha que Bia/);
});

// Conferência independente: gera enunciados sorteados e compara a contagem com uma enumeração própria de permutações.
test('confere o resultado contra uma contagem independente (muitos enunciados sorteados)', () => {
  let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const nomes = ['Ana', 'Bia', 'Carla', 'Dani'], vals = ['médica', 'advogada', 'professora', 'engenheira'];
  const perms = (n) => { const r = []; const f = (a, u) => { if (a.length === n) { r.push(a); return; } for (let i = 0; i < n; i++) if (!u.includes(i)) f(a.concat(i), u.concat(i)); }; f([], []); return r; };
  let testados = 0;
  for (let it = 0; it < 60; it++) {
    const n = 3 + (it % 2), P = perms(n), secreta = P[Math.floor(rnd() * P.length)];
    const dicas = [], clues = [];
    for (let d = 0; d < 1 + Math.floor(rnd() * 4); d++) {
      const i = Math.floor(rnd() * n), j = Math.floor(rnd() * n), certo = secreta[i] === j;
      const neg = !certo; // dica verdadeira sobre a solução secreta
      dicas.push(neg ? nomes[i] + ' não é ' + vals[j] + '.' : nomes[i] + ' é ' + vals[j] + '.');
      clues.push([i, j, neg]);
    }
    // se a dica "não é" for sorteada com certo=true ela vira "é": sempre verdadeira
    const enun = nomes.slice(0, n - 1).join(', ') + ' e ' + nomes[n - 1] + ' são ' + vals.slice(0, n - 1).join(', ') + ' e ' + vals[n - 1] + '. ' + dicas.join(' ') + ' Quem é a ' + vals[0] + '?';
    const esperado = P.filter((p) => clues.every(([i, j, neg]) => (p[i] === j) !== neg)).length;
    const r = t(enun);
    assert.ok(r, enun);
    if (esperado === 1) assert.match(r, /Solução única/);
    else assert.match(r, new RegExp('há ' + esperado + ' soluções'));
    testados++;
  }
  assert.equal(testados, 60);
});

test('não sequestra o que não é grade lógica', () => {
  assert.equal(A('Maria, João e Pedro são amigos. João é mais alto. Quem é o mais alto?'), null);
  assert.equal(A('Qual a capital do Brasil e como chegar lá partindo de Boa Vista?'), null);
  assert.equal(A('Ana é médica. Bia é advogada. Quem é a professora na nossa equipe do CRAS?'), null);
});

test('ligação no app e no build; a ajuda existe', () => {
  assert.match(readFileSync(new URL('../client/paulus.mjs', import.meta.url), 'utf8'), /lgaResponder\(tLongo\)/);
  assert.match(readFileSync(new URL('../scripts/build.mjs', import.meta.url), 'utf8'), /shared\/logica-associacao\.mjs/);
  assert.match(lgaAjudaTexto(), /quem é quem/);
});
