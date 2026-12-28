import { test } from 'node:test';
import assert from 'node:assert/strict';
import { revisarTexto, respostaDeRevisao } from '../shared/revisao-texto.mjs';

test('pega os erros novos e corrige os seguros', () => {
  const r = revisarTexto('Ela estava meia cansada e haviam muitas faltas. Seje breve. Se eu ver a mãe, aviso.');
  assert.equal(r.corrigido, 'Ela estava meio cansada e havia muitas faltas. Seja breve. Se eu vir a mãe, aviso.');
});

test('não marca frases certas', () => {
  for (const t of ['Meia hora depois, elas haviam saído.', 'Se ela vier, vamos ver a ficha.', 'A gente vai à reunião ao meio-dia e meia.', 'Ele nos foi apresentado.'])
    assert.deepEqual(revisarTexto(t).apontamentos, [], t);
});

test('formas curtas de pedir', () => {
  assert.match(respostaDeRevisao('corrija: houveram muitas faltas').corrigido, /houve muitas/);
  assert.ok(respostaDeRevisao('essa frase está certa: seje breve'));
  assert.equal(respostaDeRevisao('resuma: houveram faltas'), null);
});

test('mas, há, crase e plural em casos seguros', () => {
  assert.equal(revisarTexto('Ligamos, mais ela não atendeu. Faltou devido a falta de transporte e não sei o porque.').corrigido,
    'Ligamos, mas ela não atendeu. Faltou devido à falta de transporte e não sei o porquê.');
  for (const t of ['Moro aqui a muito tempo.', 'As vezes ela falta.', 'Porque faltou?', 'Visitamos as família ontem.', 'Prefiro ligar do que escrever.'])
    assert.equal(revisarTexto(t).apontamentos.filter((a) => !/^Acento/.test(a.regra)).length, 1, t);
});

test('não confunde frases certas parecidas', () => {
  for (const t of ['Voltamos daqui a pouco tempo.', 'Quero mais, não menos.', 'Devido à falta, remarcamos.', 'As vezes que fui, não havia ninguém.',
    'Faltou porque adoeceu.', 'As famílias e os usuários chegaram.', 'Ela as visita sempre.']) assert.deepEqual(revisarTexto(t).apontamentos, [], t);
});
