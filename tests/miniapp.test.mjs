import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { pedidoDeMiniApp, gerarMiniApp, validarMiniApp, respostaDeMiniApp, MAX_BYTES_MINIAPP } from '../shared/miniapp.mjs';
import { juntar } from '../scripts/build.mjs';

test('reconhece pedidos claros de app e deixa o resto seguir para a IA', () => {
  const sim = {
    'crie um app de checklist de visita domiciliar com: documentos; endereço; vacinas': 'checklist',
    'faça uma calculadora de renda per capita': 'renda',
    'monte um aplicativo de lista de presença para o grupo': 'presenca',
    'crie um contador de atendimentos': 'contador',
    'quero um sorteador de nomes': 'sorteio',
    'faça um cronômetro de 15 minutos': 'cronometro',
    'crie uma ferramenta de ficha de acolhida com: data; motivo; encaminhamento': 'ficha'
  };
  for (const [frase, modelo] of Object.entries(sim)) {
    const p = pedidoDeMiniApp(frase);
    assert.ok(p, frase); assert.equal(p.modelo, modelo, frase);
  }
  const nao = [
    'faça um checklist de visita domiciliar',                 // sem a palavra app: a IA escreve o texto
    'escreva um relatório técnico',
    'qual a renda per capita para o BPC?',                    // pergunta, não pedido de app
    'quanto é 15% de 1200',
    'crie um gráfico de barras de idade',
    'faça uma lista de presença em PDF',                      // sem "app": segue o fluxo normal
    'o que é um cronômetro?', ''
  ];
  for (const frase of nao) assert.equal(pedidoDeMiniApp(frase), null, frase);
});

test('lê título, itens e minutos da frase sem inventar', () => {
  const p = pedidoDeMiniApp('crie um app de checklist de visita domiciliar com: documentos; endereço da família; vacinas em dia e cartão do SUS.');
  assert.equal(p.titulo, 'Checklist: Visita domiciliar');
  assert.deepEqual(p.itens, ['documentos', 'endereço da família', 'vacinas em dia e cartão do SUS']);   // ";" separa; " e " dentro do item fica
  const v = pedidoDeMiniApp('faça um app de sorteio com Ana, Bruno e Carla');
  assert.deepEqual(v.itens, ['Ana', 'Bruno', 'Carla']);
  assert.equal(pedidoDeMiniApp('faça um cronômetro de 25 minutos').minutos, 25);
  assert.equal(pedidoDeMiniApp('faça um cronômetro').minutos, 0);
  const muitos = pedidoDeMiniApp('crie um app de checklist com: ' + Array.from({ length: 50 }, (_, i) => 'item ' + i).join('; '));
  assert.equal(muitos.itens.length, 30);
});

test('todos os modelos geram HTML que passa na conferência e tem script válido', () => {
  for (const modelo of ['renda', 'checklist', 'presenca', 'contador', 'sorteio', 'cronometro', 'ficha']) {
    const app = gerarMiniApp({ modelo, titulo: 'Teste ' + modelo, itens: ['um', 'dois'], minutos: 5 });
    assert.ok(app, modelo);
    const v = validarMiniApp(app.html);
    assert.deepEqual(v.problemas, [], modelo); assert.ok(v.ok);
    assert.ok(app.bytes < MAX_BYTES_MINIAPP, modelo + ' ' + app.bytes);
    assert.match(app.html, /Content-Security-Policy" content="default-src 'none'/);
    assert.match(app.nome, /^[a-z0-9-]+\.html$/);
    const script = /<script>\n([\s\S]*)\n<\/script>/.exec(app.html)[1];
    assert.doesNotThrow(() => new vm.Script(script), modelo);   // sintaxe do app
  }
});

test('texto da pessoa nunca vira código: "<", ">" e "</script>" saem e o resto é escapado', () => {
  const ruim = '</script><script>alert(1)</script><img src=x onerror=alert(2)>';
  const app = gerarMiniApp({ modelo: 'checklist', titulo: ruim, itens: [ruim, 'ok & "aspas"'] });
  assert.equal((app.html.match(/<script>/g) || []).length, 1);
  assert.equal((app.html.match(/<\/script>/g) || []).length, 1);
  assert.ok(!/<img/i.test(app.html));
  assert.ok(validarMiniApp(app.html).ok);
  // mesmo com "<" que sobrasse em dado, o JSON do script o escapa
  const direto = gerarMiniApp({ modelo: 'contador', titulo: 'x', itens: ['a b'] });
  assert.ok(!direto.html.includes(' '));
});

test('a conferência recusa rede, eval, frames, links e recurso externo', () => {
  const base = gerarMiniApp({ modelo: 'contador', titulo: 'x', itens: ['a'] }).html;
  const mexe = (trecho) => base.replace('</main>', trecho + '</main>');
  for (const mau of [
    '<script>fetch("a")</script>', '<script>new XMLHttpRequest()</script>', '<script>eval("1")</script>', '<script>new WebSocket("x")</script>',
    '<iframe src="data:text/html,x"></iframe>', '<a href="x">x</a>', '<img src="https://e.com/a.png">', '<p>https://exemplo.com</p>',
    '<script>navigator.sendBeacon("x")</script>', '<link rel="stylesheet" href="a.css">', '<form action="x"></form>', '<script>window.open("x")</script>'
  ]) assert.equal(validarMiniApp(mexe(mau)).ok, false, mau);
  assert.equal(validarMiniApp(base.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '')).ok, false);
  assert.equal(validarMiniApp(base + 'x'.repeat(MAX_BYTES_MINIAPP)).ok, false);
});

test('respostaDeMiniApp devolve o formato do console e avisa que roda no aparelho', () => {
  const r = respostaDeMiniApp('crie um app de checklist de visita com: documentos; endereço');
  assert.equal(r.tipo, 'miniapp'); assert.equal(r.miniapp.modelo, 'checklist');
  assert.match(r.miniapp.nome, /\.html$/); assert.match(r.texto, /Baixe o arquivo/); assert.match(r.texto, /2 itens/);
  assert.ok(r.avisos.some((a) => /sem IA/.test(a)));
  assert.equal(respostaDeMiniApp('bom dia'), null);
  const vazio = respostaDeMiniApp('crie um app de checklist');
  assert.match(vazio.texto, /Veio vazio/);
});

function carregar() {
  const sandbox = { self: {}, TextDecoder, AbortController, setTimeout, clearTimeout, navigator: { onLine: true }, fetch: async () => { throw new Error('sem rede: o mini-app é local'); } };
  vm.runInNewContext(juntar(), sandbox);
  return sandbox.self.Paulus;
}

test('o cliente gera o mini-app sem endpoint de IA e sem rede', async () => {
  const P = carregar(); P.init({ app: 'teste', conhecimentoUrl: '' });
  const r = await P.perguntar('crie um app de contador de atendimentos com: acolhidas; visitas');
  assert.equal(r.tipo, 'miniapp');
  assert.match(r.miniapp.html, /acolhidas/);
  // pedido parecido sem a palavra "app" não é sequestrado pelo gerador
  const r2 = await P.perguntar('o que é um contador de atendimentos?');
  assert.notEqual(r2.tipo, 'miniapp');
});

test('dado pessoal no pedido continua bloqueado antes de gerar o app', async () => {
  const P = carregar(); P.init({ app: 'teste', conhecimentoUrl: '' });
  const r = await P.perguntar('crie um app de sorteio com: Maria CPF 123.456.789-09; João');
  assert.equal(r.tipo, 'bloqueio');
});
