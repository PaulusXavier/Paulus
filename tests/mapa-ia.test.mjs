import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { criarManipulador } from '../worker/handler.mjs';
import { APPS } from '../worker/apps.mjs';
import { sanearAcoes, interpretarOrdem, pareceConversaDoMapa, pareceOrdemDoMapa } from '../shared/mapa-ordens.mjs';
import { sanearContextoMapa, lerRespostaMapa } from '../worker/mapa-ia.mjs';

const base = JSON.parse(readFileSync(new URL('../knowledge/conhecimento.json', import.meta.url), 'utf8'));
const ORIGEM = 'https://paulusxavier.github.io';
const MAPA = {
  bairros: [{ id: 'centro', nome: 'Centro' }, { id: 'caimbe', nome: 'Caimbé' }],
  camadas: [{ id: 'pop', nome: 'População', curto: 'moradores' }, { id: 'educ', nome: 'Escolas e creches', curto: 'escolas e creches' }, { id: 'meus', nome: 'Meus dados', curto: 'meus' }],
  estado: { camada: 'pop' }, resumo: { camadas: [{ id: 'pop', maiores: [['Centro', 1000]] }] }
};
const pedido = (corpo, ip = '2.2.2.2') => new Request('https://x.workers.dev', { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip, Origin: ORIGEM }, body: JSON.stringify(corpo) });
const ambiente = (saida) => { const chamadas = []; return { chamadas, env: { ALLOWED_ORIGINS: ORIGEM, AI: { async run(m, p) { chamadas.push(p); return { response: saida }; } } } }; };

test('sanearAcoes: só lista fechada, ids que o mapa tem, números limitados; IA não salva imagem nem reinicia', () => {
  const r = sanearAcoes([
    { a: 'camada', id: 'educ' }, { a: 'destaque', q: '<script>CRAS</script>' }, { a: 'camada', id: 'inventada' }, { a: 'camada', id: 'meus' }, { a: 'bairro', id: 'centro' }, { a: 'bairro', id: 'x' },
    { a: 'zoom', fator: 99 }, { a: 'ranking', n: 500, dir: 'menor' }, { a: 'imagem' }, { a: 'reiniciar' }, { a: 'rm -rf' }, { a: 'alternar', que: 'holo', estado: true },
    { a: 'alternar', que: 'senha' }, { a: 'vista', nome: 'de baixo' }, 'texto', null
  ], MAPA, { ia: true });
  assert.deepEqual(r.map((x) => x.a), ['camada', 'destaque', 'bairro', 'zoom', 'ranking', 'alternar']);
  assert.equal(r[3].fator, 3); assert.equal(r[4].n, 10); assert.equal(r[4].dir, 'menor'); assert.ok(!/[<>]/.test(r[1].q));
  assert.equal(sanearAcoes([{ a: 'imagem' }], MAPA).length, 1, 'sem a opção ia, vale o que o usuário pediria');
  assert.equal(sanearAcoes(new Array(40).fill({ a: 'panorama' }), MAPA).length, 12);
});

test('ordens novas: comentar sem IA e conversa livre com o mapa aberto', () => {
  for (const f of ['o que você vê?', 'comente o mapa', 'me dê sugestões']) assert.deepEqual(interpretarOrdem(f, MAPA).acoes, [{ a: 'comentar' }], f);
  assert.ok(pareceConversaDoMapa('onde faltam creches perto do centro?'));
  assert.ok(pareceConversaDoMapa('qual bairro tem mais crianças'));
  assert.ok(!pareceConversaDoMapa('o que é o CRAS?') && !pareceConversaDoMapa('telefone do CRAS Cauamé') && !pareceConversaDoMapa('bom dia'));
  assert.ok(pareceOrdemDoMapa('comente o mapa'));
});

test('worker modo mapa: monta o pedido com camadas, bairros, resumo e conversa; devolve só ações válidas', async () => {
  const { env, chamadas } = ambiente('Claro! ```json\n{"acoes":[{"a":"camada","id":"educ"},{"a":"ranking","n":3,"dir":"menor"},{"a":"imagem"},{"a":"camada","id":"meus"},{"a":"bairro","id":"fantasma"}],"resposta":"As menores são **Caimbé**.","sugestoes":["modo holograma"]}\n```');
  const m = criarManipulador({ base, apps: APPS });
  const r = await m(pedido({ modo: 'mapa', app: 'paulus', pergunta: 'onde faltam creches?', historico: [{ papel: 'usuario', texto: 'mostre a população' }], mapa: MAPA }), env);
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.deepEqual(j.mapa.acoes, [{ a: 'camada', id: 'educ' }, { a: 'ranking', n: 3, dir: 'menor' }], 'imagem, camada do usuário e bairro inventado ficam de fora');
  assert.deepEqual(j.mapa.sugestoes, ['modo holograma']);
  assert.equal(chamadas.length, 1); assert.equal(chamadas[0].temperature, 0);
  const u = chamadas[0].messages[1].content;
  assert.match(u, /educ = Escolas e creches/); assert.match(u, /centro = Centro/); assert.match(u, /<mapa>\n\{"camadas"/);
  assert.match(u, /Pessoa: mostre a população/); assert.match(u, /<mensagem>\nonde faltam creches\?\n<\/mensagem>/);
});

test('worker modo mapa: sem contexto, saída ruim ou dado pessoal viram mapa null e nunca derrubam', async () => {
  const m = criarManipulador({ base, apps: APPS });
  let a = ambiente('{"acoes":[]}');
  assert.equal((await (await m(pedido({ modo: 'mapa', pergunta: 'mostre idosos' }), a.env)).json()).mapa, null);
  assert.equal(a.chamadas.length, 0, 'sem mapa não chama a IA');
  a = ambiente('não sei responder isso');
  assert.equal((await (await m(pedido({ modo: 'mapa', pergunta: 'mostre idosos', mapa: MAPA }), a.env)).json()).mapa, null);
  a = ambiente('{"acoes":[{"a":"panorama"}]}');
  const j = await (await m(pedido({ modo: 'mapa', pergunta: 'o CPF 123.456.789-09 mora onde', mapa: MAPA }), a.env)).json();
  assert.ok(!j.mapa); assert.equal(a.chamadas.length, 0, 'dado pessoal não chega à IA');
});

test('contexto do mapa: limites de tamanho e campos fechados; lerRespostaMapa descarta resposta vazia', () => {
  const c = sanearContextoMapa({ bairros: MAPA.bairros, camadas: MAPA.camadas, resumo: { x: 'a'.repeat(50000) } });
  assert.ok(c.resumo.length <= 24000);
  assert.equal(sanearContextoMapa({ bairros: [], camadas: [] }), null);
  assert.equal(lerRespostaMapa('{"acoes":[{"a":"hack"}],"resposta":""}', MAPA), null);
  assert.equal(lerRespostaMapa('{"acoes":[],"resposta":"O mapa mostra bairros."}', MAPA).resposta, 'O mapa mostra bairros.');
});
