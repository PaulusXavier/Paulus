import test from 'node:test';
import assert from 'node:assert/strict';
import { lgeResponder as R } from '../shared/logica-enigma.mjs';

const EINSTEIN = `Existem 5 casas de cores diferentes, lado a lado. Em cada casa vive uma pessoa de nacionalidade diferente.
As Variáveis:

* Cor: amarela, azul, branca, verde, vermelha
* Nacionalidade: alemão, dinamarquês, inglês, norueguês, sueco
* Bebida: água, café, chá, cerveja, leite
* Cigarro: Blends, Blue Master, Dunhill, Pall Mall, Prince
* Animal: cachorros, cavalos, gatos, pássaros, peixes

As Dicas:

1. O Inglês vive na casa Vermelha.
2. O Sueco tem Cachorros como animais de estimação.
3. O Dinamarquês bebe Chá.
4. A casa Verde fica do lado esquerdo da casa Branca.
5. O homem que vive na casa Verde bebe Café.
6. O homem que fuma Pall Mall cria Pássaros.
7. O homem que vive na casa Amarela fuma Dunhill.
8. O homem que vive na casa do meio bebe Leite.
9. O Norueguês vive na primeira casa.
10. O homem que fuma Blends vive ao lado do que tem Gatos.
11. O homem que cria Cavalos vive ao lado do que fuma Dunhill.
12. O homem que fuma Blue Master bebe Cerveja.
13. O Alemão fuma Prince.
14. O Norueguês vive ao lado da casa Azul.
15. O homem que fuma Blends é vizinho do que bebe Água.

A Pergunta:
Afinal, quem cria os Peixes?`;

test('enigma de Einstein: o Alemão cria os Peixes, solução única, 15 dicas conferidas', () => {
  const r = R(EINSTEIN);
  assert.equal(r.analise, 'logica-enigma');
  assert.match(r.texto, /\*\*Resposta: Alemão\.\*\*/);
  assert.match(r.texto, /Solução única/);
  assert.match(r.texto, /\| \*\*Cor\*\* \| Amarela \| Azul \| Vermelha \| Verde \| Branca \|/);
  assert.match(r.texto, /\| \*\*Animal\*\* \| Gatos \| Cavalos \| Pássaros \| Peixes \| Cachorros \|/);
  assert.equal((r.texto.match(/ ✓/g) || []).length, 15);
  assert.doesNotMatch(r.texto, / ✗/);
});
test('mesmo enunciado em uma linha só (o app junta as linhas) e com outras perguntas', () => {
  const um = EINSTEIN.replace(/\s+/g, ' ');
  assert.match(R(um).texto, /Resposta: Alemão/);
  assert.match(R(um.replace(/Afinal, quem cria os Peixes\?/, 'Quem bebe Água?')).texto, /Resposta: Norueguês/);
  assert.match(R(um.replace(/Afinal, quem cria os Peixes\?/, 'Qual a cor da casa de quem bebe Água?')).texto, /Resposta: Amarela/);
  assert.match(R(um.replace(/Afinal, quem cria os Peixes\?/, 'Em que casa vive o Sueco?')).texto, /Resposta: casa 5/);
});
test('dicas que se contradizem: aponta o grupo mínimo', () => {
  const r = R(EINSTEIN.replace('13. O Alemão fuma Prince.', '13. O Alemão não fuma Prince.').replace('15. O homem que fuma Blends é vizinho do que bebe Água.', '15. O Alemão vive na casa Vermelha.'));
  assert.match(r.texto, /Sem solução/);
  assert.match(r.texto, /Grupo mínimo[^\n]*dicas/);
});
test('dicas insuficientes: diz que há mais de uma solução em vez de chutar', () => {
  const r = R(EINSTEIN.replace('15. O homem que fuma Blends é vizinho do que bebe Água.', '').replace('14. O Norueguês vive ao lado da casa Azul.', ''));
  assert.match(r.texto, /não bastam/);
  assert.doesNotMatch(r.texto, /Solução única/);
});
test('dica que não entendo é avisada, não ignorada em silêncio', () => {
  const r = R(EINSTEIN.replace('13. O Alemão fuma Prince.', '13. Ninguém sabe nada sobre o Prince.'));
  assert.match(r.texto, /Não consegui ler a dica 13/);
});
test('não responde a mensagens que não são enigma', () => {
  assert.equal(R('p → q, q ⊢ p'), null);
  assert.equal(R('quanto é 15% de 1200?'), null);
  assert.equal(R('As dicas: leia o manual.'), null);
});

test('mensagem curta pedindo o enigma de Einstein usa a versão clássica', () => {
  const r = R('resolva o enigma de Einstein: quem tem o peixe?');
  assert.match(r.texto, /versão clássica/);
  assert.match(r.texto, /Resposta: Alemão/);
});
test('dicas com "ou" e "entre", rótulos em minúscula e passo a passo', () => {
  const r = R(`Categorias:
cor: vermelha, verde, azul
nome: Ana, Beto, Caio
Pistas:
1. Ana mora na casa vermelha.
2. Beto mora entre Ana e Caio.
3. Caio mora na casa azul.
4. Ana mora na primeira casa.
Pergunta: qual a cor da casa de Beto?`);
  assert.match(r.texto, /Resposta: Verde/);
  assert.match(r.texto, /Passo a passo/);
  const ou = R(`Variáveis:
* Cor: vermelha, verde, azul
* Nome: Ana, Beto, Caio
Dicas:
1. Ana mora na casa vermelha.
2. Beto mora na casa azul ou na casa verde.
3. Caio mora na primeira casa.
4. Ana mora na terceira casa.
5. Caio mora na casa verde.
Pergunta: qual a cor da casa de Beto?`);
  assert.match(ou.texto, /Resposta: Azul/);
});

test('formatos de colagem: marcador "-", "•", sem marcador, negrito, títulos com #, CRLF, espaço não separável', () => {
  const plano = EINSTEIN.replace(/\s+/g, ' ');
  const variantes = [
    EINSTEIN.replace(/^\* /gm, '- '),
    plano.replace(/ \* /g, ' - '),
    plano.replace(/ \* /g, ' • '),
    plano.replace(/ \* /g, ' '),
    EINSTEIN.replace('As Variáveis:', '**As Variáveis:**').replace('As Dicas:', '**As Dicas:**').replace('A Pergunta:', '**A Pergunta:**'),
    EINSTEIN.replace('As Variáveis:', '## As Variáveis:').replace('As Dicas:', '## As Dicas:'),
    EINSTEIN.replace(/\n/g, '\r\n'),
    EINSTEIN.replace(/ /g, ' '),
    EINSTEIN.replace(/^(\d+)\./gm, '$1)'),
  ];
  variantes.forEach((v, i) => {
    const r = R(v);
    assert.ok(r, 'variante ' + i + ' não foi reconhecida');
    assert.match(r.texto, /Resposta: Alemão/, 'variante ' + i);
    assert.doesNotMatch(r.texto, /Não consegui ler/, 'variante ' + i);
  });
});
