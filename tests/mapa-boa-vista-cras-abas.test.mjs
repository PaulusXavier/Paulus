import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const gab = readFileSync(new URL('../scripts/modelos/mapa-boa-vista.modelo.html', import.meta.url), 'utf8');
// Pega uma função do gabarito: do "function nome" até a primeira "}" no começo de linha (ou a própria linha).
function funcao(nome) {
  const i = gab.indexOf('function ' + nome + '(');
  const linha = gab.slice(i, gab.indexOf('\n', i));
  if (/\}\s*(\/\/.*)?$/.test(linha) && linha.split('{').length === linha.split('}').length) return linha;
  return gab.slice(i, gab.indexOf('\n}', i) + 2);
}
const M = [{ eq: [['CRAS Cristiana', 'social', 'Rua A']] }, { eq: [['CRAS Centenário', 'social', 'Rua B']] }];
const base = funcao('chaveTexto') + '\n' + funcao('crasPorNomeAba');
const porNome = new Function('M', base + '; return crasPorNomeAba;')(M);

test('aba chamada só "CRAS" não vira a primeira unidade', () => {
  assert.equal(porNome('CRAS'), null);
  assert.equal(porNome('CRAS Centenário').nome, 'CRAS Centenário');
  assert.equal(porNome('Cristiana').nome, 'CRAS Cristiana');
});

test('conta NIS que aparece em mais de um CRAS', () => {
  const geral = { cabec: ['NIS'], linhas: [['1'], ['2'], ['3']] };
  const aba = (nome, ...nis) => ({ nome, tabela: { cabec: ['NIS'], linhas: nis.map((n) => [n]) } });
  const TAB = { abas: [{ nome: 'Geral', tabela: geral }, aba('Cristiana', '1', '2', '2'), aba('Centenário', '2', '3')] };
  const fn = new Function('M', 'TAB', 'COL_CRAS', 'colunaFamilia', base + '\n' + funcao('acrescentarCras') + '; return acrescentarCras;')(M, TAB, 'CRAS (pelas abas)', () => 0);
  assert.equal(fn(geral).crasDup, 1);
});

test('privacidade esconde os bairros mais longe', () => {
  const z = { det: ['Rua A', 'Mais longe: X (1 família)'] };
  const ver = (priv) => new Function('PRIV', funcao('detVisivel') + '\n; return detVisivel;')(priv)(z);
  assert.deepEqual(ver(true), ['Rua A']);
  assert.equal(ver(false).length, 2);
});
