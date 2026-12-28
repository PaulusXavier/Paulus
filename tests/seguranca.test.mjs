import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const s = { window: {}, URL };
vm.runInNewContext(readFileSync(new URL('../console/seguranca.js', import.meta.url), 'utf8'), s);
const { analisarTexto, avaliar } = s.window.PaulusSeguranca._teste;

test('segurança: golpe é apontado e endereço oficial não', () => {
  assert.equal(analisarTexto('URGENTE: conta Caixa bloqueada, acesse http://caixa-seguro.top e informe a senha').nivel, 'ruim');
  assert.equal(analisarTexto('https://gov.br.cadastro-unico.com/entrar').nivel, 'aviso');
  assert.equal(analisarTexto('https://www.gov.br/inss').nivel, 'ok');
  assert.equal(analisarTexto('https://www.caixa.gov.br').nivel, 'ok');
  assert.equal(analisarTexto('Reunião amanhã às 9h no CRAS').nivel, 'ok');
});

test('segurança: script e guardador de fora são apontados', () => {
  const base = { scripts: ['https://a.com/x.js'], quadros: [], origem: 'https://a.com', sws: ['https://a.com/sw.js'], dados: {}, seguro: true, cofre: true, bloqueios: [] };
  assert.ok(avaliar(base).every((i) => i.nivel === 'ok'));
  assert.equal(avaliar({ ...base, scripts: ['https://mau.example/x.js'] })[0].nivel, 'ruim');
  assert.equal(avaliar({ ...base, sws: ['https://a.com/outro.js'] })[1].nivel, 'ruim');
});

test('segurança: imitação com número e programa para baixar', () => {
  assert.notEqual(analisarTexto('https://ca1xa-acesso.com').nivel, 'ok');
  assert.notEqual(analisarTexto('https://nubank.seguro-app.net').nivel, 'ok');
  assert.equal(analisarTexto('https://exemplo.com/atualizar.apk').nivel, 'ruim');
  assert.equal(analisarTexto('https://www.itau.com.br').nivel, 'ok');
});
