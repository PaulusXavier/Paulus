import test from 'node:test';
import assert from 'node:assert';
import { criarMemoria, memInstrucoes } from '../client/memoria.mjs';
import { instrucoesComoTexto } from '../worker/prompt.mjs';

const dep = () => { const v = {}; return { getItem: (k) => v[k] || null, setItem: (k, x) => { v[k] = String(x); } }; };

test('resposta guardada não volta quando a fonte muda', () => {
  let versao = 'a1';
  const m = criarMemoria({ app: 'paulus', armazenamento: dep(), versaoDoc: () => versao });
  const q = 'qual a diferença entre PAIF e PAEFI';
  m.guardarResposta({ tipo: 'ia', pergunta: q, texto: 'O PAIF é da proteção básica; o PAEFI, da especial.', docs: ['tipificacao'], fontes: [] });
  assert.ok(m.recentePara(q));
  versao = 'b2';
  assert.equal(m.recentePara(q), null);
});

test('instruções: geral e por app, sem dado pessoal', () => {
  const i = memInstrucoes(dep());
  assert.ok(i.definir('geral', 'Seja direto.'));
  assert.ok(i.definir('verbus', 'Sem tópicos.'));
  assert.equal(i.paraEnvio('verbus'), 'Seja direto. Sem tópicos.');
  assert.equal(i.definir('geral', 'meu CPF é 529.982.247-25'), false);
  assert.match(instrucoesComoTexto('Seja direto.'), /Seja direto/);
});
