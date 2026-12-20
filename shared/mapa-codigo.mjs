// Mapa do código: o Paulus lê o PRÓPRIO repositório (módulos, exports, quem importa quem, testes, ciclos, órfãos) para se entender
// e apontar o que melhorar. Sem IA, sem rede e sem fs: recebe os textos dos arquivos e devolve dados. Quem lê o disco é
// scripts/mapa-codigo.mjs (gera knowledge/mapa-codigo.json); o Worker só importa esse JSON.
//
//   analisarModulo(caminho, texto)                      { caminho, linhas, resumo, exports, imports, dinamicos, pendencias, area }
//   montarMapa(arquivos, { modulosBundle, referencias }) mapa completo: módulos, totais, ciclos, órfãos, grandes, sem teste, bundle
//   lerModulosDoBuild(textoDoBuild)                      lista MODULOS de scripts/build.mjs
//   achadosDeSaude(mapa)                                 problemas e sugestões com peso (0-100), tipo e pedido pronto, do mais importante ao menos
//   proximosPassos(mapa, n)                              os n primeiros achados, numerados
//   buscarNoMapa(mapa, pergunta)                         módulos que combinam com a pergunta (nome, resumo ou função exportada)
//   mapaComoTexto(mapa, pergunta, { max })               texto para a ficha de si (<voce>), com teto de tamanho
//   compactarMapa(mapa)                                  versão enxuta para o Worker (o limite do plano gratuito é apertado)
//
// O que isto NÃO faz: não executa código, não entende o que cada função faz (só o que o comentário de abertura diz) e não vê o
// que foi alterado depois do último build. Quem usa precisa dizer isso.

export const MAX_LINHAS_GRANDE = 900;
export const AREAS = ['shared', 'worker', 'client', 'console', 'scripts', 'tests'];

function semAcento(s) { return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }

function areaDe(caminho) {
  const p = String(caminho).split('/')[0];
  return AREAS.indexOf(p) !== -1 ? p : 'outros';
}

// Primeira linha útil do comentário de abertura (// ou /* */), sem aspas decorativas.
function resumoDe(texto) {
  const linhas = String(texto).replace(/^#!.*\n/, '').split(/\r?\n/);
  const achadas = [];
  let bloco = false;
  for (const l of linhas.slice(0, 25)) {
    const t = l.trim();
    if (!t) { if (achadas.length) break; else continue; }
    if (bloco) {
      const fim = t.indexOf('*/') !== -1;
      const limpa = t.replace(/\*\/.*$/, '').replace(/^\*+\s?/, '').trim();
      if (limpa) achadas.push(limpa);
      if (fim) break;
      continue;
    }
    if (t.startsWith('//')) { achadas.push(t.replace(/^\/\/+\s?/, '').trim()); continue; }
    if (t.startsWith('/*')) {
      const fim = t.indexOf('*/') !== -1;
      const limpa = t.replace(/^\/\*+!?\s?/, '').replace(/\*\/.*$/, '').trim();
      if (limpa) achadas.push(limpa);
      if (fim) { if (achadas.length) break; else continue; }
      bloco = true;
      continue;
    }
    break;
  }
  const util = achadas.filter(function (x) { return x && !/^[-=_*#\s]+$/.test(x) && !/^(use strict|eslint)/i.test(x); });
  return (util[0] || '').replace(/\s+/g, ' ').slice(0, 160);
}

function resolver(de, alvo) {
  if (!/^\.{1,2}\//.test(alvo)) return null;
  const partes = String(de).split('/').slice(0, -1);
  for (const seg of alvo.split('/')) {
    if (seg === '.' || seg === '') continue;
    if (seg === '..') partes.pop(); else partes.push(seg);
  }
  return partes.join('/');
}

export function analisarModulo(caminho, texto) {
  const t = String(texto == null ? '' : texto);
  const exports = [];
  const add = function (n) { if (n && exports.indexOf(n) === -1) exports.push(n); };
  let m;
  const reDecl = /^export\s+(?:async\s+)?(?:function\*?|const|let|var|class)\s+([A-Za-z_$][\w$]*)/gm;
  while ((m = reDecl.exec(t))) add(m[1]);
  const reLista = /^export\s*\{([^}]*)\}/gm;
  while ((m = reLista.exec(t))) {
    for (const p of m[1].split(',')) { const nome = p.trim().split(/\s+as\s+/).pop().trim(); if (nome) add(nome); }
  }
  if (/^export\s+default\b/m.test(t)) add('default');
  const imports = [];
  const rePrim = /^(?:import|export)\s[^'"\n;]*?from\s*['"]([^'"]+)['"]|^import\s*['"]([^'"]+)['"]/gm;
  while ((m = rePrim.exec(t))) { const r = resolver(caminho, m[1] || m[2]); if (r && imports.indexOf(r) === -1) imports.push(r); }
  const dinamicos = [];
  const reDin = /\b(?:import|require)\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g;
  while ((m = reDin.exec(t))) { const r = resolver(caminho, m[1]); if (r && dinamicos.indexOf(r) === -1 && imports.indexOf(r) === -1) dinamicos.push(r); }
  // o próprio mapa e seus testes citam TODO/FIXME como texto, não como pendência
  const pendencias = /(^|\/)(mapa-codigo|codigo)(\.test)?\.mjs$/.test(caminho) ? 0 : (t.match(MARCA_PENDENCIA) || []).length;
  const q = qualidadeDe(t);
  return { caminho: caminho, linhas: t ? t.split(/\r?\n/).length : 0, resumo: resumoDe(t), exports: exports, imports: imports, dinamicos: dinamicos, pendencias: pendencias, area: areaDe(caminho),
    funcoes: q.funcoes, linhasLongas: q.linhasLongas, catchVazios: q.catchVazios, consoleLog: q.consoleLog, usaEval: q.usaEval };
}

// Pendência de verdade: marca logo depois de abrir um comentário (// TODO, /* FIXME, * XXX, # HACK) e fora de palavra.
// Antes, \b contava "MÉTODO" (o É não é letra para o \b) e "TODO INÍCIO DE ANO" (português: "todo" = cada) como pendências.
export const MARCA_PENDENCIA = /(?:\/\/|\/\*|\*|#)[ \t]*(?:TODO|FIXME|XXX|HACK)(?![\p{L}\p{N}_])(?![ \t]+\p{Lu}{2,})/gu;

export const MAX_LINHAS_FUNCAO = 120;
export const LINHA_LONGA = 300;

// Métricas baratas e sem executar nada. Função = "function nome(" até a linha que fecha na mesma indentação (o código do projeto é formatado
// assim); funções de uma linha só contam 1. Não pega arrow function sem nome, e diz-se isso no autoexame.
function qualidadeDe(t) {
  const linhas = t.split(/\r?\n/);
  const funcoes = [];
  let total = 0, longas = 0;
  for (let i = 0; i < linhas.length; i++) {
    const l = linhas[i];
    if (l.length > LINHA_LONGA) longas++;
    const m = /^(\s*)(?:export\s+)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)\s*\(/.exec(l);
    if (!m) continue;
    total++;
    if (/\}\s*;?\s*(\/\/.*)?$/.test(l) && l.indexOf('{') !== -1 && !/\{\s*(\/\/.*)?$/.test(l)) continue; // uma linha só
    const fecha = m[1] + '}';
    let j = i + 1;
    while (j < linhas.length && linhas[j].replace(/\s+$/, '').replace(/[;,]$/, '').replace(/\)$/, '') !== fecha) j++;
    const n = j - i + 1;
    if (j < linhas.length && n > 60) funcoes.push({ nome: m[2], linhas: n });
  }
  const semComentarios = t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  return {
    funcoes: { total: total, longas: funcoes.sort(function (a, b) { return b.linhas - a.linhas; }).slice(0, 5) },
    linhasLongas: longas,
    catchVazios: (semComentarios.match(/catch\s*(?:\([^)]*\))?\s*\{\s*\}/g) || []).length,
    consoleLog: (semComentarios.match(/\bconsole\.(?:log|debug)\s*\(/g) || []).length,
    usaEval: (semComentarios.match(/(?:^|[^.\w$])(?:eval\s*\(|new\s+Function\s*\()/g) || []).length
  };
}

function identificadores(texto) {
  const set = new Set();
  const re = /[A-Za-z_$][\w$]*/g;
  let m;
  while ((m = re.exec(texto))) set.add(m[0]);
  return set;
}

function hash2(str) {
  let a = 2166136261, b = 5381;
  for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b, 33) ^ c; }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

// Blocos de 6 linhas úteis iguais em arquivos diferentes (fora dos testes): candidatos a virar uma função só.
function duplicadosEntre(lista) {
  const vistos = new Map();
  const pares = new Map();
  for (const a of lista) {
    const area = areaDe(a.caminho);
    if (area === 'tests' || area === 'scripts' || area === 'outros') continue;
    const uteis = String(a.texto || '').split(/\r?\n/).map(function (l) { return l.trim().replace(/\s+/g, ' '); })
      .filter(function (l) { return l.length >= 30 && !/^(\/\/|\/\*|\*|import |export \{|[)}\]\s;,]+$)/.test(l); });
    const proprios = new Set();
    for (let i = 0; i + 6 <= uteis.length; i++) {
      const h = hash2(uteis.slice(i, i + 6).join('\n'));
      if (proprios.has(h)) continue;
      proprios.add(h);
      const outros = vistos.get(h);
      if (outros) { for (const o of outros) { const k = o + '|' + a.caminho; pares.set(k, (pares.get(k) || 0) + 1); } outros.push(a.caminho); }
      else vistos.set(h, [a.caminho]);
    }
  }
  return Array.from(pares).filter(function (x) { return x[1] >= 12; })
    .map(function (x) { const ab = x[0].split('|'); return { a: ab[0], b: ab[1], linhas: x[1] + 5 }; })
    .sort(function (x, y) { return y.linhas - x.linhas; }).slice(0, 10);
}

// Lista MODULOS de scripts/build.mjs (ordem em que o bundle do navegador é montado).
export function lerModulosDoBuild(textoDoBuild) {
  const m = /const\s+MODULOS\s*=\s*\[([\s\S]*?)\]\s*;/.exec(String(textoDoBuild || ''));
  if (!m) return [];
  const saida = [];
  const re = /['"]([^'"]+)['"]/g;
  let x;
  while ((x = re.exec(m[1]))) saida.push(x[1]);
  return saida;
}

function achar(mapaPorCaminho, alvo) {
  const cands = [alvo, alvo + '.mjs', alvo + '.js', alvo + '/index.mjs', alvo + '/index.js'];
  for (const c of cands) if (mapaPorCaminho.has(c)) return c;
  return null;
}

// Componentes fortemente conectados (Tarjan, iterativo o bastante para grafos de centenas de nós).
function ciclosDe(nos, vizinhos) {
  let indice = 0;
  const idx = new Map(), baixo = new Map(), pilha = [], naPilha = new Set(), saida = [];
  function visitar(v) {
    idx.set(v, indice); baixo.set(v, indice); indice++;
    pilha.push(v); naPilha.add(v);
    for (const w of vizinhos(v)) {
      if (!idx.has(w)) { visitar(w); baixo.set(v, Math.min(baixo.get(v), baixo.get(w))); }
      else if (naPilha.has(w)) baixo.set(v, Math.min(baixo.get(v), idx.get(w)));
    }
    if (baixo.get(v) === idx.get(v)) {
      const comp = [];
      let w;
      do { w = pilha.pop(); naPilha.delete(w); comp.push(w); } while (w !== v);
      if (comp.length > 1 || vizinhos(v).indexOf(v) !== -1) saida.push(comp.sort());
    }
  }
  for (const v of nos) if (!idx.has(v)) visitar(v);
  return saida.sort(function (a, b) { return a[0] < b[0] ? -1 : 1; });
}

export function montarMapa(arquivos, opcoes) {
  const o = opcoes || {};
  const lista = (arquivos || []).filter(function (a) { return a && a.caminho; });
  const modulos = lista.map(function (a) { return analisarModulo(a.caminho, a.texto); });
  const porCaminho = new Map(modulos.map(function (m) { return [m.caminho, m]; }));
  for (const m of modulos) {
    m.imports = m.imports.map(function (x) { return achar(porCaminho, x); }).filter(Boolean);
    m.dinamicos = m.dinamicos.map(function (x) { return achar(porCaminho, x); }).filter(Boolean);
    m.usadoPor = [];
  }
  for (const m of modulos) for (const d of m.imports.concat(m.dinamicos)) porCaminho.get(d).usadoPor.push(m.caminho);

  // quais módulos algum teste alcança (direto ou pelos imports)
  const testes = modulos.filter(function (m) { return m.area === 'tests'; });
  const alcancados = new Set();
  const fila = testes.map(function (t) { return t.caminho; });
  while (fila.length) {
    const c = fila.pop();
    if (alcancados.has(c)) continue;
    alcancados.add(c);
    const m = porCaminho.get(c);
    for (const d of m.imports.concat(m.dinamicos)) fila.push(d);
  }
  const diretos = new Set();
  for (const t of testes) for (const d of t.imports.concat(t.dinamicos)) diretos.add(d);
  // teste que só LÊ o arquivo (readFileSync, vm, new URL) também cobre: vale o nome do arquivo citado no texto do teste
  const textoTestes = lista.filter(function (a) { return areaDe(a.caminho) === 'tests'; }).map(function (a) { return String(a.texto || ''); }).join('\n');
  for (const m of modulos) {
    if (m.area === 'tests') continue;
    if (textoTestes.indexOf('/' + m.caminho.split('/').pop()) !== -1 || textoTestes.indexOf("'" + m.caminho.split('/').pop()) !== -1) { diretos.add(m.caminho); alcancados.add(m.caminho); }
  }

  const refs = (o.referencias || []).join('\n');
  const bundle = o.modulosBundle || [];
  const noBundle = new Set(bundle);
  const orfaos = modulos.filter(function (m) {
    if (m.area === 'tests' || m.area === 'scripts' || noBundle.has(m.caminho)) return false;
    if (m.usadoPor.length) return false;
    if (m.caminho === 'worker/index.mjs' || m.caminho === 'sw.js') return false; // pontos de entrada (wrangler.toml, navegador)
    const base = m.caminho.split('/').pop();
    return refs.indexOf(m.caminho) === -1 && refs.indexOf(base) === -1;
  }).map(function (m) { return m.caminho; }).sort();

  const grandes = modulos.filter(function (m) { return m.area !== 'tests' && m.linhas > MAX_LINHAS_GRANDE; })
    .sort(function (a, b) { return b.linhas - a.linhas; }).map(function (m) { return { caminho: m.caminho, linhas: m.linhas }; });
  const semTeste = modulos.filter(function (m) { return (m.area === 'shared' || m.area === 'worker') && m.caminho !== 'worker/index.mjs' && !alcancados.has(m.caminho); })
    .map(function (m) { return m.caminho; }).sort();

  const ciclos = ciclosDe(modulos.map(function (m) { return m.caminho; }), function (c) { return porCaminho.get(c).imports; });

  // bundle do navegador: o que o client importa tem de estar em MODULOS, e antes de quem o usa
  const posicao = new Map(bundle.map(function (c, i) { return [c, i]; }));
  const faltando = bundle.filter(function (c) { return !porCaminho.has(c); });
  const ordemErrada = [];
  for (const c of bundle) {
    const m = porCaminho.get(c);
    if (!m) continue;
    for (const d of m.imports) if (posicao.has(d) && posicao.get(d) > posicao.get(c)) ordemErrada.push({ modulo: c, precisa: d });
  }
  const semBundle = [];
  if (bundle.length && porCaminho.has('client/paulus.mjs')) {
    const vistos = new Set();
    const pilha = ['client/paulus.mjs'];
    while (pilha.length) {
      const c = pilha.pop();
      if (vistos.has(c)) continue;
      vistos.add(c);
      for (const d of porCaminho.get(c).imports) pilha.push(d);
    }
    for (const c of vistos) if (!noBundle.has(c) && (c.startsWith('shared/') || c.startsWith('client/'))) semBundle.push(c);
    semBundle.sort();
  }

  // exports que nenhum outro arquivo cita (nem teste, nem página): código que pode sair ou deixar de ser exportado
  const ids = new Map(lista.map(function (a) { return [a.caminho, identificadores(String(a.texto || ''))]; }));
  const idsRef = identificadores(refs);
  const exportsMortos = [];
  for (const m of modulos) {
    if (m.area !== 'shared' && m.area !== 'worker') continue;
    const mortos = m.exports.filter(function (n) {
      if (n === 'default' || idsRef.has(n)) return false;
      for (const [c, set] of ids) if (c !== m.caminho && set.has(n)) return false;
      return true;
    });
    if (mortos.length) exportsMortos.push({ caminho: m.caminho, total: m.exports.length, nomes: mortos.slice(0, 6), quantos: mortos.length });
  }
  exportsMortos.sort(function (a, b) { return b.quantos - a.quantos; });

  const funcoesLongas = [];
  for (const m of modulos) if (m.area !== 'tests') for (const f of m.funcoes.longas) if (f.linhas > MAX_LINHAS_FUNCAO) funcoesLongas.push({ caminho: m.caminho, nome: f.nome, linhas: f.linhas });
  funcoesLongas.sort(function (a, b) { return b.linhas - a.linhas; });
  const emCodigo = modulos.filter(function (m) { return m.area !== 'tests'; });
  const riscos = {
    eval: emCodigo.filter(function (m) { return m.usaEval && m.area !== 'scripts'; }).map(function (m) { return m.caminho; }),
    consoleLog: emCodigo.filter(function (m) { return m.consoleLog && (m.area === 'shared' || m.area === 'worker'); }).map(function (m) { return m.caminho; }),
    catchVazio: emCodigo.filter(function (m) { return m.catchVazios; }).map(function (m) { return { caminho: m.caminho, quantos: m.catchVazios }; }).sort(function (a, b) { return b.quantos - a.quantos; }),
    linhasLongas: emCodigo.filter(function (m) { return m.linhasLongas >= 10; }).map(function (m) { return { caminho: m.caminho, quantos: m.linhasLongas }; }).sort(function (a, b) { return b.quantos - a.quantos; }),
    semResumo: emCodigo.filter(function (m) { return (m.area === 'shared' || m.area === 'worker') && !m.resumo; }).map(function (m) { return m.caminho; }),
    muitosImports: emCodigo.filter(function (m) { return m.imports.length >= 25; }).map(function (m) { return { caminho: m.caminho, quantos: m.imports.length }; }).sort(function (a, b) { return b.quantos - a.quantos; })
  };

  const porArea = {};
  for (const m of modulos) {
    const a = porArea[m.area] || (porArea[m.area] = { arquivos: 0, linhas: 0 });
    a.arquivos++; a.linhas += m.linhas;
  }
  const contagem = {};
  for (const m of modulos) contagem[m.caminho] = m.usadoPor.length;
  const centrais = modulos.filter(function (m) { return m.area !== 'tests' && m.usadoPor.length >= 5; })
    .sort(function (a, b) { return b.usadoPor.length - a.usadoPor.length || (a.caminho < b.caminho ? -1 : 1); })
    .slice(0, 8).map(function (m) { return { caminho: m.caminho, usadoPor: m.usadoPor.length }; });

  return {
    modulos: modulos.map(function (m) {
      return { caminho: m.caminho, area: m.area, linhas: m.linhas, resumo: m.resumo, exports: m.exports, imports: m.imports, usadoPor: m.usadoPor.length,
        testado: diretos.has(m.caminho), alcancadoPorTeste: alcancados.has(m.caminho), pendencias: m.pendencias };
    }),
    totais: { arquivos: modulos.length, linhas: modulos.reduce(function (s, m) { return s + m.linhas; }, 0), porArea: porArea,
      pendencias: modulos.reduce(function (s, m) { return s + m.pendencias; }, 0) },
    ciclos: ciclos, orfaos: orfaos, grandes: grandes, semTeste: semTeste, centrais: centrais,
    funcoesLongas: funcoesLongas.slice(0, 10), duplicados: duplicadosEntre(lista), exportsMortos: exportsMortos.slice(0, 12),
    totalExportsMortos: exportsMortos.reduce(function (s, x) { return s + x.quantos; }, 0), riscos: riscos, fatos: o.fatos || null,
    bundle: { lista: bundle, faltando: faltando, ordemErrada: ordemErrada, semBundle: semBundle }
  };
}

function plural(n, um, varios) { return n + ' ' + (n === 1 ? um : varios); }

// Cada achado: { nivel, pontos (0-100, quanto vale resolver primeiro), tipo, texto, acao (pedido pronto para colar no Claude) }.
// Ordem: pontos decrescentes. Os pesos são julgamento meu, não medida: erro que quebra o pacote > risco de segurança > ciclo/sem teste > resto.
export function achadosDeSaude(mapa) {
  const a = [];
  if (!mapa || !mapa.totais) return a;
  const por = function (nivel, pontos, tipo, texto, acao) { a.push({ nivel: nivel, pontos: pontos, tipo: tipo, texto: texto, acao: acao || '' }); };
  const b = mapa.bundle || {};
  const r = mapa.riscos || {};
  for (const c of (b.faltando || []).slice(0, 5)) por('erro', 100, 'bundle', c + ' está em MODULOS (scripts/build.mjs), mas o arquivo não existe.', 'Tire ' + c + ' da lista MODULOS em scripts/build.mjs (ou recrie o arquivo) e rode npm run build.');
  for (const c of (b.semBundle || []).slice(0, 5)) por('erro', 100, 'bundle', c + ' é importado pelo navegador (client/paulus.mjs), mas falta em MODULOS: o pacote dist/paulus.v1.js vai quebrar.', 'Inclua ' + c + ' na lista MODULOS de scripts/build.mjs, antes de quem o usa, e rode npm run build.');
  if ((r.eval || []).length) por('aviso', 80, 'seguranca', 'eval ou new Function em ' + r.eval.slice(0, 4).join(', ') + ': executa texto como código.', 'Troque o eval/new Function de ' + r.eval[0] + ' por código normal ou uma tabela de funções, com teste.');
  if ((mapa.ciclos || []).length) { const c = mapa.ciclos[0]; por('aviso', 55 + Math.min(10, mapa.ciclos.length), 'ciclo', 'Ciclo de importação: ' + c.join(' ↔ ') + (mapa.ciclos.length > 1 ? ' (e mais ' + (mapa.ciclos.length - 1) + ')' : '') + '.', 'Desfaça o ciclo ' + c.join(' ↔ ') + ': mova o que cada lado usa do outro para um terceiro módulo; rode npm test e npm run mapa:verificar.'); }
  if ((mapa.semTeste || []).length) por('aviso', 50, 'teste', plural(mapa.semTeste.length, 'módulo', 'módulos') + ' de shared/ e worker/ sem teste direto nem indireto: ' + mapa.semTeste.slice(0, 8).join(', ') + '.', 'Escreva tests/' + mapa.semTeste[0].split('/').pop().replace(/\.mjs$/, '') + '.test.mjs para ' + mapa.semTeste[0] + ' (caso comum, limite e entrada inválida).');
  const fl = (mapa.funcoesLongas || [])[0];
  if (fl) por('aviso', 45, 'funcao', plural(mapa.funcoesLongas.length, 'função passa', 'funções passam') + ' de ' + MAX_LINHAS_FUNCAO + ' linhas; a maior: ' + fl.nome + ' em ' + fl.caminho + ' (' + fl.linhas + ' linhas).', 'Divida a função ' + fl.nome + ' de ' + fl.caminho + ' em funções menores com nome claro, sem mudar o comportamento; teste antes e depois.');
  const du = (mapa.duplicados || [])[0];
  if (du) por('aviso', 40, 'duplicacao', plural(mapa.duplicados.length, 'par', 'pares') + ' de arquivos repetem blocos de código; o maior: ' + du.a + ' e ' + du.b + ' (cerca de ' + du.linhas + ' linhas iguais).', 'Junte o trecho repetido de ' + du.a + ' e ' + du.b + ' numa função única e use-a nos dois; rode npm test.');
  const f = mapa.fatos;
  if (f && f.versoes) {
    const v = f.versoes;
    const difs = [v.cliente && v.cliente !== v.pacote ? 'client/paulus.mjs diz ' + v.cliente : '', v.readme && v.readme !== v.pacote ? 'README diz ' + v.readme : ''].filter(Boolean);
    if (difs.length) por('aviso', 60, 'versao', 'A versão do package.json é ' + v.pacote + ', mas ' + difs.join(' e ') + '.', 'Alinhe a versão ' + v.pacote + ' em package.json, client/paulus.mjs (versao) e README.');
  }
  if (f && f.habilidades) {
    const h = f.habilidades;
    if (h.readme && h.readme !== h.reais) por('sugestao', 20, 'docs', 'O README diz ' + h.readme + ' habilidades, mas há ' + h.reais + '.', 'Atualize no README o número de habilidades para ' + h.reais + '.');
    if ((h.conflitos || []).length) por('aviso', 25, 'habilidades', plural(h.conflitos.length, 'gatilho repetido', 'gatilhos repetidos') + ' em mais de um roteiro (ex.: "' + h.conflitos[0].gatilho + '" em ' + h.conflitos[0].ids.join(' e ') + '): só entram até 2 roteiros por pergunta.', 'Diferencie o gatilho "' + h.conflitos[0].gatilho + '" entre ' + h.conflitos[0].ids.join(' e ') + ' em habilidades/*.md.');
  }
  if ((r.catchVazio || []).length) por('aviso', 30, 'erro-silencioso', plural(r.catchVazio.length, 'arquivo tem', 'arquivos têm') + ' catch vazio (erro engolido sem comentário): ' + r.catchVazio.slice(0, 3).map(function (x) { return x.caminho + ' (' + x.quantos + ')'; }).join(', ') + '.', 'Em ' + r.catchVazio[0].caminho + ', troque o catch vazio por tratamento real ou um comentário dizendo por que ignorar.');
  if ((mapa.orfaos || []).length) por('aviso', 30, 'orfao', plural(mapa.orfaos.length, 'módulo que ninguém importa, testa nem carrega', 'módulos que ninguém importa, testa nem carrega') + ': ' + mapa.orfaos.slice(0, 5).join(', ') + '.', 'Confirme se ' + mapa.orfaos[0] + ' ainda é usado; se não, apague-o.');
  if ((r.consoleLog || []).length) por('aviso', 25, 'log', 'console.log em ' + r.consoleLog.slice(0, 4).join(', ') + ' (código de shared/ e worker/ não deveria registrar na saída).', 'Remova o console.log de ' + r.consoleLog[0] + '.');
  if ((r.muitosImports || []).length) por('sugestao', 25, 'acoplamento', r.muitosImports[0].caminho + ' importa ' + r.muitosImports[0].quantos + ' módulos: muito acoplamento.', 'Avalie dividir ' + r.muitosImports[0].caminho + ' por assunto.');
  if ((b.ordemErrada || []).length) por('aviso', 20, 'ordem', plural(b.ordemErrada.length, 'módulo vem', 'módulos vêm') + ' antes de quem importam na lista MODULOS (ex.: ' + b.ordemErrada[0].modulo + ' antes de ' + b.ordemErrada[0].precisa + '); só quebra se o código usar o importado na carga do arquivo, fora de função.', 'Em scripts/build.mjs, ponha ' + b.ordemErrada[0].precisa + ' antes de ' + b.ordemErrada[0].modulo + ' na lista MODULOS e rode npm test.');
  for (const g of (mapa.grandes || []).slice(0, 3)) por('sugestao', 30 + Math.min(10, Math.round(g.linhas / 500)), 'grande', g.caminho + ' tem ' + g.linhas + ' linhas: vale dividir por assunto (como já foi feito com grafico-fichas-1 a 5).', 'Divida ' + g.caminho + ' por assunto em arquivos novos que o antigo reexporta, sem mudar comportamento; rode npm test.');
  if ((mapa.totalExportsMortos || 0) > 0) { const e = mapa.exportsMortos[0]; por('sugestao', 18, 'export-sem-uso', plural(mapa.totalExportsMortos, 'export', 'exports') + ' que nenhum outro arquivo usa (ex.: ' + e.nomes.slice(0, 3).join(', ') + ' em ' + e.caminho + '): código a remover ou a deixar de exportar.', 'Em ' + e.caminho + ', remova ou deixe de exportar: ' + e.nomes.join(', ') + '.'); }
  if ((r.linhasLongas || []).length) por('sugestao', 15, 'legibilidade', r.linhasLongas[0].caminho + ' tem ' + r.linhasLongas[0].quantos + ' linhas com mais de ' + LINHA_LONGA + ' caracteres: difícil de ler e de revisar.', 'Quebre as linhas longas de ' + r.linhasLongas[0].caminho + ' em várias linhas.');
  if ((r.semResumo || []).length) por('sugestao', 10, 'docs', plural(r.semResumo.length, 'módulo', 'módulos') + ' sem comentário de abertura: ' + r.semResumo.slice(0, 4).join(', ') + '.', 'Escreva o comentário de abertura (o que faz, o que não faz) em ' + r.semResumo[0] + '.');
  if (mapa.totais.pendencias) por('sugestao', 12, 'pendencia', 'Há ' + plural(mapa.totais.pendencias, 'marcação', 'marcações') + ' TODO/FIXME no código.', 'Liste os TODO/FIXME (grep -rn "TODO\\|FIXME" shared worker client console) e resolva ou apague os velhos.');
  return a.sort(function (x, y) { return y.pontos - x.pontos; });
}

// "O que melhorar primeiro": os n achados de maior peso, com o pedido pronto para o Claude.
export function proximosPassos(mapa, n) {
  return achadosDeSaude(mapa).slice(0, n || 5).map(function (x, i) { return { ordem: i + 1, pontos: x.pontos, nivel: x.nivel, o_que: x.texto, pedido: x.acao }; });
}

const PARADAS = new Set(('a o as os um uma de do da dos das em no na nos nas por para com sem sobre e ou que se qual quais como onde fica ficam qual quem '
  + 'fazer faz funcao funcoes modulo modulos arquivo arquivos codigo seu sua meu minha voce paulus esta esse essa isso ser tem ter').split(' '));

function palavras(s) { return semAcento(s).split(/[^a-z0-9]+/).filter(function (p) { return p.length >= 3 && !PARADAS.has(p); }); }

export function buscarNoMapa(mapa, pergunta, max) {
  if (!mapa || !mapa.modulos) return [];
  const q = palavras(pergunta);
  if (!q.length) return [];
  const pont = [];
  for (const m of mapa.modulos) {
    if (m.area === 'tests') continue;
    const nome = semAcento(m.caminho), res = semAcento(m.resumo), ex = semAcento((m.exports || []).join(' '));
    let p = 0;
    for (const w of q) {
      const raiz = w.length > 5 ? w.slice(0, w.length - 1) : w;
      if (nome.indexOf(raiz) !== -1) p += 3;
      if (ex.indexOf(raiz) !== -1) p += 2;
      if (res.indexOf(raiz) !== -1) p += 1;
    }
    if (p > 0) pont.push({ m: m, p: p });
  }
  pont.sort(function (a, b) { return b.p - a.p || b.m.usadoPor - a.m.usadoPor; });
  return pont.slice(0, max || 4).map(function (x) { return x.m; });
}

const SAUDE = /\b(melhor\w*|falta\w*|problem\w*|erros?|saude|evoluir|revisar|dividir|refator\w*|ciclos?|orfaos?|sem teste|testes?|pendenc\w*|divida)\b/;

export function mapaComoTexto(mapa, pergunta, opcoes) {
  const max = (opcoes && opcoes.max) || 2600;
  if (!mapa || !mapa.totais) return '';
  const t = mapa.totais;
  const areas = AREAS.concat(['outros']).filter(function (k) { return t.porArea[k]; }).map(function (k) { return t.porArea[k].arquivos + ' em ' + k + '/'; });
  const linhas = ['MEU CÓDIGO (mapa gerado do repositório no último build; não vejo o que mudou depois)',
    '- ' + t.arquivos + ' arquivos de código (' + t.linhas.toLocaleString('pt-BR') + ' linhas): ' + areas.join(', ') + '.'];
  const q = semAcento(pergunta);
  if (SAUDE.test(q)) {
    const ach = achadosDeSaude(mapa);
    linhas.push(ach.length ? 'Autoexame (do que mais vale resolver ao que menos; o peso é julgamento meu, de 0 a 100):' : 'Autoexame: nenhum problema estrutural encontrado.');
    for (const x of ach.slice(0, 9)) linhas.push('- [' + x.nivel + ' ' + x.pontos + '] ' + x.texto + (x.acao ? ' Pedido pronto: ' + x.acao : ''));
    linhas.push('O autoexame não vê: lógica errada, regra de norma desatualizada, desempenho real nem o que mudou depois do build; só estrutura, tamanho, duplicação, testes e riscos de leitura do texto.');
  }
  const achados = buscarNoMapa(mapa, pergunta);
  if (achados.length) {
    linhas.push('Módulos que combinam com a pergunta:');
    for (const m of achados) linhas.push('- ' + m.caminho + ' (' + m.linhas.toLocaleString('pt-BR') + ' linhas): ' + (m.resumo || 'sem comentário de abertura') + (m.exports.length ? ' | funções: ' + m.exports.slice(0, 6).join(', ') : ''));
  }
  if (!SAUDE.test(q) && !achados.length && mapa.centrais && mapa.centrais.length) {
    linhas.push('Módulos mais usados pelos outros: ' + mapa.centrais.slice(0, 5).map(function (c) { return c.caminho + ' (' + c.usadoPor + ')'; }).join('; ') + '.');
  }
  linhas.push('Eu não altero meu próprio código nem rodo os testes: eu leio este mapa e sugiro; quem aplica a mudança é o Paulo, com o Claude.');
  let texto = linhas.join('\n');
  if (texto.length > max) texto = texto.slice(0, max).replace(/\n[^\n]*$/, '') + '\n- (mapa cortado por tamanho)';
  return texto;
}

// Versão para o Worker: sem a lista de imports (o grafo já virou ciclos/órfãos/sem teste) e com resumo curto.
export function compactarMapa(mapa) {
  return {
    totais: mapa.totais, ciclos: mapa.ciclos, orfaos: mapa.orfaos, grandes: mapa.grandes.slice(0, 10), semTeste: mapa.semTeste, centrais: mapa.centrais,
    funcoesLongas: mapa.funcoesLongas, duplicados: mapa.duplicados, exportsMortos: mapa.exportsMortos.slice(0, 8), totalExportsMortos: mapa.totalExportsMortos,
    riscos: mapa.riscos, fatos: mapa.fatos,
    bundle: { lista: [], faltando: mapa.bundle.faltando, ordemErrada: mapa.bundle.ordemErrada, semBundle: mapa.bundle.semBundle },
    modulos: mapa.modulos.filter(function (m) { return m.area !== 'tests'; }).map(function (m) {
      return { caminho: m.caminho, area: m.area, linhas: m.linhas, resumo: String(m.resumo || '').slice(0, 120), exports: (m.exports || []).slice(0, 8), usadoPor: m.usadoPor, pendencias: m.pendencias };
    })
  };
}
