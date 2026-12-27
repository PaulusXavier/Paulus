import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { criarManipulador } from '../worker/handler.mjs';
import { APPS } from '../worker/apps.mjs';
import { esforcoDaResposta, limitarEsforco, criarLimpador } from '../worker/pensamento.mjs';

const base = JSON.parse(readFileSync(new URL('../knowledge/conhecimento.json', import.meta.url), 'utf8'));
const ORIGEM = 'https://paulusxavier.github.io';
const GPT = '@cf/openai/gpt-oss-120b';
const LLAMA = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const pedido = (corpo) => new Request('https://w.example/', { method: 'POST', headers: { Origin: ORIGEM, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
function ambiente(responder, extra) {
  const chamadas = [];
  return { chamadas, env: Object.assign({ ALLOWED_ORIGINS: ORIGEM, AI: { async run(modelo, params) { chamadas.push({ modelo, params }); return responder ? responder(modelo, params) : { response: 'ok' }; } } }, extra) };
}
const chamar = (env, corpo) => criarManipulador({ base, apps: APPS })(pedido(Object.assign({ app: 'argo' }, corpo)), env);

test('esforço acompanha a dificuldade', () => {
  assert.equal(esforcoDaResposta({ pergunta: 'mais curto', modo: 'refinamento' }), 'low');
  assert.equal(esforcoDaResposta({ pergunta: 'me fale do CRAS' }), 'medium');
  assert.equal(esforcoDaResposta({ pergunta: 'explique por que o vínculo importa' }), 'high');
  assert.equal(esforcoDaResposta({ pergunta: 'x', logica: true }), 'high');
  assert.equal(esforcoDaResposta({ pergunta: 'x', analise: true, temEsqueleto: true }), 'medium');
  assert.equal(limitarEsforco({ ESFORCO: 'medium' }, 'high'), 'medium');
  assert.equal(limitarEsforco({}, 'high'), 'high');
});

test('limpador: hífen e espaço especiais viram comuns e a marca 【】 some mesmo partida em pedaços', () => {
  const l = criarLimpador();
  assert.equal(l('art\u00a020\u2011A 【fon') + l('te†L1】 fim'), 'art 20-A  fim');
});

test('chat: a resposta final é do modelo de raciocínio, com esforço alto na pergunta difícil', async () => {
  const { env, chamadas } = ambiente();
  await chamar(env, { pergunta: 'explique por que o vínculo familiar importa no PAIF' });
  const f = chamadas.at(-1);
  assert.equal(f.modelo, GPT);
  assert.equal(f.params.reasoning_effort, 'high');
  assert.ok(f.params.max_tokens >= 5900);
  assert.match(f.params.messages[0].content, /ANTES DE ESCREVER/);
});

test('chat: se o modelo de raciocínio falhar, o 70B responde sem o parâmetro de esforço', async () => {
  const { env, chamadas } = ambiente((m) => { if (m === GPT) throw new Error('fora do ar'); return { response: 'do 70B' }; });
  const j = await (await chamar(env, { pergunta: 'como funciona o CRAS?' })).json();
  assert.equal(j.resposta, 'do 70B');
  assert.equal(chamadas.at(-1).modelo, LLAMA);
  assert.equal(chamadas.at(-1).params.reasoning_effort, undefined);
});

test('chat: tema de suicídio e desenho continuam no modelo de antes', async () => {
  for (const pergunta of ['como abordar ideação suicida no atendimento?', 'desenhe um gato']) {
    const { env, chamadas } = ambiente();
    await chamar(env, { pergunta });
    assert.equal(chamadas.at(-1).modelo, LLAMA, pergunta);
  }
});

test('chat em fluxo: pensamento vira sinal de vida e não aparece; o texto sai limpo', async () => {
  const enc = new TextEncoder();
  const { env } = ambiente(() => new ReadableStream({ start(c) {
    c.enqueue(enc.encode('data: {"choices":[{"delta":{"reasoning_content":"SEGREDO"}}]}\n\n'));
    c.enqueue(enc.encode('data: {"choices":[{"delta":{"content":"CRAS\u2011Centro"}}]}\n\ndata: [DONE]\n\n'));
    c.close();
  } }));
  const t = await (await chamar(env, { pergunta: 'como funciona o CRAS?', stream: true })).text();
  assert.match(t, /: pensando/);
  assert.match(t, /CRAS-Centro/);
  assert.doesNotMatch(t, /SEGREDO/);
});

test('a pergunta longa chega inteira à IA', async () => {
  const { env, chamadas } = ambiente();
  await chamar(env, { pergunta: 'uma família relata dificuldades no território. '.repeat(50) + 'FIM-DO-CASO' });
  assert.match(chamadas.at(-1).params.messages.at(-1).content, /FIM-DO-CASO/);
});
