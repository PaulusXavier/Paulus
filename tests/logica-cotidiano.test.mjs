import test from 'node:test';
import assert from 'node:assert/strict';
import { lgtResponder } from '../shared/logica-cotidiano.mjs';

const casos = [
  ['Se chove, a rua molha. A rua molhou. Logo, choveu. É válido?', /inválido[\s\S]*consequente/],
  ['Se chove, a rua molha. A rua não molhou. Logo, não choveu. É válido?', /Modus tollens/],
  ['Em um grupo de 30 famílias, 18 recebem Bolsa Família, 12 participam do SCFV e 5 as duas coisas. Quantas não participam de nenhuma?', /Nenhum: 30 − 25 = 5/],
  ['Quantas pessoas preciso reunir para garantir que duas façam aniversário no mesmo mês?', /Resposta: 13/],
  ['João é filho de Pedro. Pedro é filho de Carlos. O que Carlos é de João?', /avô/],
  ['Numa fila, Pedro é o 7º da frente para trás e o 12º de trás para frente. Quantas pessoas há na fila?', /18 pessoas/],
  ['Tenho 8 bolas e uma é mais pesada. Qual o mínimo de pesagens na balança para achar?', /2 pesagem/],
  ['O pai de Maria tem 5 filhas: Lala, Lele, Lili, Lolo. Qual o nome da quinta?', /Maria/],
  ['Três caixas estão com rótulos errados: maçãs, laranjas e mistas. Quantas frutas preciso tirar?', /mistas/],
];
test('lógica do cotidiano responde', () => {
  for (const [p, re] of casos) assert.match(lgtResponder(p)?.texto ?? '', re, p);
});
test('lógica do cotidiano não invade outros pedidos', () => {
  for (const p of ['Quantas famílias há na fila do CRAS?', 'Como faço um relatório?', 'João é filho de Pedro.']) assert.equal(lgtResponder(p), null, p);
});
