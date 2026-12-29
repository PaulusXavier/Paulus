import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { conferirTrecho, limparSaida, avisosDaSugestao, MAX_TRECHO } from '../shared/trecho.mjs';
import { criarManipulador } from '../worker/handler.mjs';
import { criarSessao, criarHashDeSenha } from '../worker/auth.mjs';
import { APPS } from '../worker/apps.mjs';

const BARRADOS = [
  'João Pedro faltou ao grupo.', 'A usuária Maria relatou dificuldades.', 'joana não compareceu', 'Ontem o Kelvin faltou.', 'Kelvin relatou insônia.',
  'Entreguei o documento a Raimunda.', 'Visita à família Souza Lima.', 'A família do Sr. Almeida', 'CPF 123.456.789-01', 'O NIS é 12345678901.',
  'o menino wendel faltou', 'A filha kemily está doente.', 'Aparecida não veio.', 'Mora no Tancredo Neves com São Pedro Alves.', 'RG 123456', 'Processo 0801234-55.2026', 'Ligar para (95) 99123-4567', 'Contato: fulano@exemplo.org', 'Residente na Rua das Flores, 120.'
];
const LIBERADOS = [
  'A família foi encaminhada ao CRAS para acompanhamento pelo PAIF.',
  'O usuário não compareceu ao atendimento agendado em 12/03/2026.',
  'Conforme a Lei 8.742/1993, o Benefício de Prestação Continuada é de R$ 1.621,00.',
  'a equipe vai fazer a visita na proxima semana pq a familia pediu',
  'Foram atendidas 35 famílias em Boa Vista, Roraima.',
  'A equipe atende idosos do Caranã e do Pintolândia.',
  'A família reside no bairro São Pedro.',
  'A mãe também faltou e o pai não veio.',
  'O filho mais velho está na escola.'
];

test('trecho: nome, documento, contato e endereço são barrados', () => {
  for (const t of BARRADOS) assert.equal(conferirTrecho(t).ok, false, t);
});
test('trecho: texto técnico sem identificação passa', () => {
  for (const t of LIBERADOS) assert.equal(conferirTrecho(t).ok, true, t + ' -> ' + conferirTrecho(t).texto);
});
test('trecho: vazio e grande demais não passam', () => {
  assert.equal(conferirTrecho('  ').motivo, 'vazio');
  assert.equal(conferirTrecho('a '.repeat(MAX_TRECHO)).motivo, 'grande');
});
test('trecho: a cópia do Verbus roda sozinha e decide igual', () => {
  execFileSync(process.execPath, ['scripts/gerar-trecho-verbus.mjs'], { cwd: new URL('../', import.meta.url) });
  const caixa = { window: {} };
  vm.runInNewContext(readFileSync(new URL('../dist/trecho-regras.js', import.meta.url), 'utf8'), caixa);
  for (const t of BARRADOS.concat(LIBERADOS)) assert.equal(caixa.window.VerbusTrecho.conferirTrecho(t).ok, conferirTrecho(t).ok, t);
});
test('trecho: saída limpa e avisos', () => {
  assert.equal(limparSaida('Texto corrigido: "Olá."'), 'Olá.');
  assert.equal(avisosDaSugestao('não veio em 2 dias', 'veio em 3 dias').length, 3);
});

const ORIGEM = 'https://paulusxavier.github.io';
async function cenario() {
  const chamadas = [];
  const env = {
    ALLOWED_ORIGINS: ORIGEM, AUTH_SEGREDO: 'x'.repeat(40), USUARIOS: JSON.stringify({ teste: await criarHashDeSenha('senha-de-teste-123') }),
    AI: { async run(m, p) { chamadas.push(p); return { response: 'Texto pronto.' }; } }
  };
  const { token } = await criarSessao(env, 'teste', {});
  return { env, chamadas, token };
}
const pedido = (corpo, token) => new Request('https://w.exemplo.workers.dev/trecho', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json', Origin: ORIGEM, 'CF-Connecting-IP': '9.9.9.9' }, token ? { Authorization: 'Bearer ' + token } : {}), body: JSON.stringify(corpo) });

test('Worker /trecho: devolve a sugestão', async () => {
  const m = criarManipulador({ base: [], apps: APPS });
  const { env, chamadas, token } = await cenario();
  const r = await m(pedido({ tarefa: 'corrigir', trecho: 'a familia pediu visita' }, token), env);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).sugestao, 'Texto pronto.');
  assert.equal(chamadas.length, 1);
});
test('Worker /trecho: sem sessão, com nome ou com tarefa inválida não chama a IA', async () => {
  const m = criarManipulador({ base: [], apps: APPS });
  const { env, chamadas, token } = await cenario();
  assert.equal((await m(pedido({ tarefa: 'corrigir', trecho: 'texto' }), env)).status, 401);
  assert.equal((await m(pedido({ tarefa: 'corrigir', trecho: 'João Pedro faltou.' }, token), env)).status, 422);
  assert.equal((await m(pedido({ tarefa: 'traduzir', trecho: 'texto' }, token), env)).status, 400);
  assert.equal((await m(pedido({ tarefa: 'corrigir', trecho: 'texto' }), { ALLOWED_ORIGINS: ORIGEM, AI: env.AI })).status, 404);
  assert.equal(chamadas.length, 0);
});
