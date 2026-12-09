// Lê o repositório e gera knowledge/mapa-codigo.json: o mapa do próprio código que o Paulus usa para se entender (veja docs/CODIGO.md).
// Uso:  npm run mapa            gera o JSON e imprime o autoexame
//       node scripts/mapa-codigo.mjs --verificar    só imprime o autoexame; sai com código 1 se houver "erro" (lista MODULOS do build quebrada)

import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { lerTodas } from './build-habilidades.mjs';
import { montarMapa, lerModulosDoBuild, achadosDeSaude, compactarMapa } from '../shared/mapa-codigo.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const SAIDA = join(RAIZ, 'knowledge', 'mapa-codigo.json');
const PASTAS = ['shared', 'worker', 'client', 'console', 'scripts', 'tests'];
const IGNORAR = new Set(['node_modules', 'dist', '.git', '.wrangler', 'vendor', 'modelos']);

function percorrer(pasta, rel, saida) {
  for (const nome of readdirSync(join(pasta))) {
    if (IGNORAR.has(nome)) continue;
    const cheio = join(pasta, nome);
    const r = rel ? rel + '/' + nome : nome;
    const st = statSync(cheio);
    if (st.isDirectory()) percorrer(cheio, r, saida);
    else if (/\.(mjs|js|cjs)$/.test(nome) && st.size < 2000000) saida.push({ caminho: r, texto: readFileSync(cheio, 'utf8') });
  }
  return saida;
}

// Fatos de fora do código que podem ficar desatualizados: versões (package.json x client x README) e habilidades (README x pasta, gatilhos repetidos).
function lerFatos(base) {
  const ler = function (f) { const c = join(base, f); return existsSync(c) ? readFileSync(c, 'utf8') : ''; };
  const pega = function (re, t) { const m = re.exec(t); return m ? m[1] : ''; };
  const readme = ler('README.md');
  const fatos = { versoes: {
    pacote: pega(/"version":\s*"([^"]+)"/, ler('package.json')),
    cliente: pega(/versao:\s*'([^']+)'/, ler('client/paulus.mjs')),
    readme: pega(/Versão atual:\*\*\s*([0-9.]+)/, readme)
  } };
  try {
    const lista = lerTodas();
    const porGatilho = new Map();
    for (const h of lista) for (const g of h.gatilhos) {
      if (g.length < 2) continue;
      const k = g.slice().sort().join(' ');
      if (!porGatilho.has(k)) porGatilho.set(k, new Set());
      porGatilho.get(k).add(h.id);
    }
    const conflitos = Array.from(porGatilho).filter(function (x) { return x[1].size > 1; }).map(function (x) { return { gatilho: x[0], ids: Array.from(x[1]).slice(0, 3) }; });
    fatos.habilidades = { readme: Number(pega(/Habilidades:\*\*\s*(\d+)/, readme)) || 0, reais: lista.length, conflitos: conflitos.slice(0, 10), totalConflitos: conflitos.length };
  } catch (e) { fatos.habilidades = null; }
  return fatos;
}

export function gerarMapa(raiz) {
  const base = raiz || RAIZ;
  const arquivos = [];
  for (const p of PASTAS) if (existsSync(join(base, p))) percorrer(join(base, p), p, arquivos);
  if (existsSync(join(base, 'sw.js'))) arquivos.push({ caminho: 'sw.js', texto: readFileSync(join(base, 'sw.js'), 'utf8') });
  const referencias = [];
  for (const f of ['console/index.html', 'sw.js', 'wrangler.toml', 'package.json']) if (existsSync(join(base, f))) referencias.push(readFileSync(join(base, f), 'utf8'));
  // arquivos de código em scripts/ e tests/ também referenciam (npm scripts, console/*.html)
  const build = join(base, 'scripts', 'build.mjs');
  const modulosBundle = existsSync(build) ? lerModulosDoBuild(readFileSync(build, 'utf8')) : [];
  return montarMapa(arquivos, { modulosBundle: modulosBundle, referencias: referencias, fatos: lerFatos(base) });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const mapa = gerarMapa();
  const ach = achadosDeSaude(mapa);
  if (process.argv.includes('--verificar')) {
    for (const a of ach) console.log('[' + a.nivel + '] ' + a.texto);
    if (!ach.length) console.log('Nenhum problema estrutural.');
    process.exit(ach.some(function (a) { return a.nivel === 'erro'; }) ? 1 : 0);
  }
  writeFileSync(SAIDA, JSON.stringify(compactarMapa(mapa)));
  console.log(mapa.totais.arquivos + ' arquivos, ' + mapa.totais.linhas + ' linhas em knowledge/mapa-codigo.json');
  for (const a of ach) console.log('  [' + a.nivel + '] ' + a.texto);
}