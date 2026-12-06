// Abas que abrem só digitando o nome: "apartamento", "gráficos", "despesas", "mapa", "pdf"...
// O teste lê os rótulos reais do console (console.js e ferramentas.js), registra-os no cliente e confere que:
//   - o nome sozinho (ou com "abrir", "por favor"...) abre a aba;
//   - uma pergunta que só cita o nome continua indo para a IA (não abre nada).
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { juntar } from '../scripts/build.mjs';

const fonte = readFileSync(new URL('../console/console.js', import.meta.url), 'utf8') + '\n' + readFileSync(new URL('../console/ferramentas.js', import.meta.url), 'utf8');

function acoesDoConsole() {
  const lista = [];
  const re = /registrarAcao\(\{\s*id:\s*'(painel-[a-z-]+)'[^\n]*?rotulos:\s*\[([^\]]*)\]([^\n]*)/g;
  let m;
  while ((m = re.exec(fonte))) {
    const rotulos = m[2].split(',').map((x) => x.trim().replace(/^'|'$/g, '')).filter(Boolean);
    lista.push({ id: m[1], rotulos, nome: /nome:\s*true/.test(m[3]) });
  }
  return lista;
}

function montar() {
  const sandbox = { self: {}, fetch: async () => { throw new Error('sem rede'); }, TextDecoder, AbortController, setTimeout, clearTimeout, navigator: { onLine: true } };
  vm.runInNewContext(juntar(), sandbox);
  const P = sandbox.self.Paulus;
  P.init({ app: 'paulus' });
  const aberto = [];
  for (const a of acoesDoConsole()) P.registrarAcao({ id: a.id, titulo: a.id, rotulos: a.rotulos, nome: a.nome, executar: () => aberto.push(a.id) });
  return { P, aberto };
}

const NOMES = {
  apartamento: 'painel-apartamento', despesas: 'painel-despesas', 'gráficos': 'painel-graficos', graficos: 'painel-graficos', pdf: 'painel-central-pdf',
  mapa: 'painel-mapa', 'relatórios': 'painel-relatorios', agenda: 'painel-agenda', notas: 'painel-notas', compras: 'painel-notas', clima: 'painel-clima', cota: 'painel-cota'
};

test('o nome da aba, sozinho, abre a aba', async () => {
  for (const [texto, id] of Object.entries(NOMES)) {
    const { P, aberto } = montar();
    const r = await P.perguntar(texto);
    assert.equal(r.tipo, 'acao', texto);
    assert.deepEqual(aberto, [id], texto);
  }
});

test('com "abrir" e cortesia também abre', async () => {
  for (const texto of ['abrir apartamento', 'abre os gráficos', 'por favor despesas', 'abrir a agenda', 'abrir pdf']) {
    const { P, aberto } = montar();
    const r = await P.perguntar(texto);
    assert.equal(r.tipo, 'acao', texto);
    assert.equal(aberto.length, 1, texto);
  }
});

test('pergunta que só cita o nome não abre aba (segue para a IA/base)', async () => {
  for (const texto of ['como funciona o mapa de Roraima?', 'quanto falta pagar do apartamento da Maria?', 'o que é um gráfico de pizza e quando usar', 'quais despesas posso incluir no CadÚnico?']) {
    const { P, aberto } = montar();
    await P.perguntar(texto).catch(() => null);
    assert.deepEqual(aberto, [], texto);
  }
});

test('todas as abas da barra têm ação por nome registrada', () => {
  const ids = acoesDoConsole().filter((a) => a.nome).map((a) => a.id);
  for (const id of ['painel-apartamento', 'painel-despesas', 'painel-graficos', 'painel-central-pdf', 'painel-mapa', 'painel-relatorios', 'painel-agenda', 'painel-notas']) {
    assert.ok(ids.includes(id), id);
  }
});
