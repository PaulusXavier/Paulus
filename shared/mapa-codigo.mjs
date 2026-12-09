// Mapa do código: o Paulus lê o PRÓPRIO repositório (módulos, exports, quem importa quem, testes, ciclos, órfãos) para se entender
// e apontar o que melhorar. Sem IA, sem rede e sem fs: recebe os textos dos arquivos e devolve dados. Quem lê o disco é
// scripts/mapa-codigo.mjs (gera knowledge/mapa-codigo.json); o Worker só importa esse JSON.
//
//   analisarModulo(caminho, texto)                      { caminho, linhas, resumo, exports, imports, dinamicos, pendencias, area }
//   montarMapa(arquivos, { modulosBundle, referencias }) mapa completo: módulos, totais, ciclos, órfãos, grandes, sem teste, bundle
//   lerModulosDoBuild(textoDoBuild)                      lista MODULOS de scripts/build.mjs
//   achadosDeSaude(mapa)                                 problemas e sugestões, em ordem de importância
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
  const pendencias = (t.match(/\b(?:TODO|FIXME|XXX|HACK)\b/g) || []).length;
  return { caminho: caminho, linhas: t ? t.split(/\r?\n/).length : 0, resumo: resumoDe(t), exports: exports, imports: imports, dinamicos: dinamicos, pendencias: pendencias, area: areaDe(caminho) };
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
    bundle: { lista: bundle, faltando: faltando, ordemErrada: ordemErrada, semBundle: semBundle }
  };
}

function plural(n, um, varios) { return n + ' ' + (n === 1 ? um : varios); }

export function achadosDeSaude(mapa) {
  const a = [];
  if (!mapa || !mapa.totais) return a;
  const b = mapa.bundle || {};
  for (const c of (b.faltando || []).slice(0, 5)) a.push({ nivel: 'erro', texto: c + ' está em MODULOS (scripts/build.mjs), mas o arquivo não existe.' });
  for (const c of (b.semBundle || []).slice(0, 5)) a.push({ nivel: 'erro', texto: c + ' é importado pelo navegador (client/paulus.mjs), mas falta em MODULOS: o pacote dist/paulus.v1.js vai quebrar.' });
  if ((b.ordemErrada || []).length) a.push({ nivel: 'aviso', texto: plural(b.ordemErrada.length, 'módulo vem', 'módulos vêm') + ' antes de quem importam na lista MODULOS (ex.: ' + b.ordemErrada[0].modulo + ' antes de ' + b.ordemErrada[0].precisa + '); só quebra se o código usar o importado na carga do arquivo, fora de função.' });
  for (const c of (mapa.ciclos || []).slice(0, 5)) a.push({ nivel: 'aviso', texto: 'Ciclo de importação: ' + c.join(' ↔ ') + '.' });
  if ((mapa.orfaos || []).length) a.push({ nivel: 'aviso', texto: plural(mapa.orfaos.length, 'módulo que ninguém importa, testa nem carrega', 'módulos que ninguém importa, testa nem carrega') + ': ' + mapa.orfaos.slice(0, 5).join(', ') + '.' });
  if ((mapa.semTeste || []).length) a.push({ nivel: 'aviso', texto: plural(mapa.semTeste.length, 'módulo', 'módulos') + ' de shared/ e worker/ sem teste direto nem indireto: ' + mapa.semTeste.slice(0, 8).join(', ') + '.' });
  for (const g of (mapa.grandes || []).slice(0, 3)) a.push({ nivel: 'sugestao', texto: g.caminho + ' tem ' + g.linhas + ' linhas: vale dividir por assunto (como já foi feito com grafico-fichas-1 a 5).' });
  if (mapa.totais.pendencias) a.push({ nivel: 'sugestao', texto: 'Há ' + plural(mapa.totais.pendencias, 'marcação', 'marcações') + ' TODO/FIXME no código.' });
  return a;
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
    linhas.push(ach.length ? 'Autoexame (do mais importante ao menos):' : 'Autoexame: nenhum problema estrutural encontrado.');
    for (const x of ach) linhas.push('- [' + x.nivel + '] ' + x.texto);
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
    totais: mapa.totais, ciclos: mapa.ciclos, orfaos: mapa.orfaos, grandes: mapa.grandes, semTeste: mapa.semTeste, centrais: mapa.centrais,
    bundle: { lista: [], faltando: mapa.bundle.faltando, ordemErrada: mapa.bundle.ordemErrada, semBundle: mapa.bundle.semBundle },
    modulos: mapa.modulos.filter(function (m) { return m.area !== 'tests'; }).map(function (m) {
      return { caminho: m.caminho, area: m.area, linhas: m.linhas, resumo: String(m.resumo || '').slice(0, 120), exports: (m.exports || []).slice(0, 8), usadoPor: m.usadoPor, pendencias: m.pendencias };
    })
  };
}
