import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dpResponder } from '../shared/duvidas-portugues.mjs';

test('responde as formas comuns de perguntar', () => {
  for (const [t, re] of [['mas ou mais?', /porém/], ['Qual o certo: menos ou menas?', /menos/], ['qual a diferença entre ratificar e retificar', /confirmar/],
    ['quando usar crase?', /fusão/], ['é exceção ou excessão?', /exceção/], ['devo escrever onde ou aonde', /aonde/], ['quando usar o porquê', /substantivo/],
    ['o certo é para eu fazer ou para mim fazer?', /para eu fazer/], ['seção ou sessão?', /cessão/], ['me explica os porquês', /substantivo/], ['como usar a crase', /fusão/],
    ['tampouco e tão pouco, qual a diferença?', /também não/], ['se eu ver ou se eu vir?', /vier/], ['a partir ou apartir', /separado/]]) assert.match(dpResponder(t)?.texto || '', re, t);
});

test('outros assuntos seguem para o chat normal', () => {
  for (const t of ['CRAS ou CREAS?', 'mas ou menos isso', 'quando usar o CadÚnico', 'qual a diferença entre PAIF e PAEFI', 'vou hoje ou amanhã?', 'faça um ofício', 'me explique o CadÚnico', 'como usar o Excel', 'isso ou aquilo']) {
    assert.equal(dpResponder(t), null, t);
  }
});
