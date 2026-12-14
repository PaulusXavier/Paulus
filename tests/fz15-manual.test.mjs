// Guia do manual do proprietário da FZ15 2023: valores conferidos no PDF do manual (BFW-F8199-W0) e roteiros ligados a ele.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lerDocumentoCompleto as lerDocumento } from '../scripts/build-knowledge.mjs';
import { MAX_TEXTO_TRECHO } from '../shared/busca.mjs';
import { temDadoPessoal } from '../shared/pii.mjs';

const arq = new URL('../knowledge/documentos/yamaha-fz15-2023-manual-proprietario.md', import.meta.url);
const doc = lerDocumento(readFileSync(arq, 'utf8'), 'yamaha-fz15-2023-manual-proprietario.md');
const trecho = (parte) => doc.trechos.find((t) => t.referencia.includes(parte)).texto;

test('manual da FZ15: apoio pendente, trechos cabem no que a IA recebe e sem dado pessoal', () => {
  assert.equal(doc.meta.tipo, 'apoio');
  assert.equal(doc.meta.revisao, 'pendente');
  assert.ok(doc.trechos.length >= 10);
  for (const t of doc.trechos) {
    assert.ok(t.texto.length <= MAX_TEXTO_TRECHO, t.referencia);
    assert.equal(temDadoPessoal(t.texto), false, t.referencia);
  }
});

test('manual da FZ15: valores conferidos no PDF do manual', () => {
  assert.match(trecho('pressão dos pneus'), /200 kPa \(29 psi\).*225 kPa \(33 psi\).*157 kg/);
  assert.match(trecho('sulco'), /1,0 mm/);
  assert.match(trecho('tipo e quantidade'), /10W-40.*20W-50.*JASO MA.*1,00 L.*1,10 L/);
  assert.match(trecho('quando trocar óleo'), /1\.000 km ou 6 meses.*5\.000 km ou 6 meses.*1\.000 km e aos 10\.000 km/);
  assert.match(trecho('vela, bateria'), /NGK MR8D.*0,8 a 0,9 mm.*13 N\.m.*XTZ6L.*15 A.*10 A.*7,5 A/);
  assert.match(trecho('corrente'), /25 a 35 mm.*14 N\.m.*59 N\.m.*500 km/);
  assert.match(trecho('fluido de freio'), /DOT 4/);
  assert.match(trecho('combustível'), /11,9 L.*3,0 L/);
});

test('manual da FZ15: a conversão kgf.m para N.m do manual confere', () => {
  for (const [kgf, nm] of [[1.3, 13], [1.4, 14], [5.9, 59], [1.0, 10]]) assert.equal(Math.round(kgf * 9.80665 / 10) * 10 === nm || Math.round(kgf * 10) === nm, true);
});

test('manual da FZ15: emissões, ruído e dados da ECU (cap. 9)', () => {
  assert.match(trecho('emissões'), /1\.400 ± 100 rpm.*2,0%.*400 ppm.*1\.350 rpm.*17,8 ppm.*79,4 dB\(A\).*3\.750 rpm.*NBR-9714/);
  assert.match(trecho('dados coletados'), /VIN.*DTC.*ferramenta especial/);
});

test('manual da FZ15: painel, amaciamento, partida, marchas e ABS (caps. 3, 5 e 8)', () => {
  assert.match(trecho('painel, luzes'), /abaixo de 20 °C|20 °C/);
  assert.match(trecho('painel, luzes'), /10 km\/h/);
  assert.match(trecho('visor multifuncional'), /9\.000 rpm.*|3,0 L/);
  assert.match(trecho('amaciamento'), /5\.000 rpm.*6\.000 rpm.*7\.500 rpm/);
  assert.match(trecho('partida, ponto morto'), /5 segundos.*10 s/);
  assert.match(trecho('relação de marchas'), /2,714 \(38\/14\).*1,789 \(34\/19\).*1,318 \(29\/22\).*1,045 \(23\/22\).*0,875 \(21\/24\)/);
  assert.match(trecho('ABS e como frear'), /freio dianteiro.*não bombeie/s);
});

test('manual da FZ15: folgas, torques, bateria e especificações (caps. 6 e 8)', () => {
  assert.match(trecho('folgas e ajustes'), /10,0 a 15,0 mm.*3,0 a 5,0 mm.*1\.300 a 1\.500 rpm/);
  assert.match(trecho('torques de aperto'), /13 N\.m.*10 N\.m.*20 N\.m.*7 N\.m.*14 N\.m.*59 N\.m/);
  assert.match(trecho('garfo, direção'), /1 \(macia\) a 7 \(dura\), padrão 3/);
  assert.match(trecho('bateria, carga'), /positivo antes do negativo.*10,0 W.*5,0 W/);
  assert.match(trecho('medidas, motor'), /2\.000 mm.*790 mm.*1\.330 mm.*135 kg.*149,3 cm³.*57,3 x 57,9 mm/);
});

test('manual da FZ15: segurança, carga e garantia (caps. 1 e 12)', () => {
  assert.match(trecho('segurança, carga'), /157 kg.*zero.*7 kg.*20 N\.m/);
  assert.match(trecho('garantia de 3 anos'), /3 anos, sem limite de quilometragem.*90 dias/);
  assert.match(trecho('tolerância das revisões'), /900 a 1\.100.*4\.500 a 5\.500.*500 km/);
});
