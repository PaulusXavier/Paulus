// Enigmas de lógica (v0.54.0): "problema de Einstein", "zebra", casas lado a lado, quem mora onde. Sem IA, sem rede, sem gastar cota.
// FONTE ÚNICA: navegador e testes.
//
//   lgeResponder(texto) -> { texto, analise, avisos } ou null (quando a mensagem não é um enigma deste tipo)
//
// O que o enunciado precisa ter: categorias em lista ("Cor: amarela, azul, ..."), dicas numeradas e, se quiser, uma pergunta.
// Como resolve: cada valor (inglês, vermelha, peixes...) vira uma incógnita "em que casa está"; cada dica vira uma restrição
// (mesma casa, ao lado, imediatamente à esquerda/direita, posição fixa, negação). Resolve por propagação de restrições + busca,
// CONTA as soluções (para dizer se a solução é única) e CONFERE cada dica na solução final. Nada de "chute": se as dicas se
// contradizem ou não bastam, diz isso (e, na contradição, qual é o grupo mínimo de dicas que briga).

import { LGC_AVISO, lgcSA, lgcMd, lgcTenta } from './logica.mjs';

const LGE_N_MIN = 3, LGE_N_MAX = 8, LGE_NOS_MAX = 300000, LGE_SOLUCOES_MAX = 50;

const lgeCap = function (s) { s = String(s); return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; };
const lgeEsc = function (s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
const lgeBits = function (n) { return (1 << n) - 1; };
const lgeConta = function (m) { let c = 0; while (m) { c += m & 1; m >>= 1; } return c; };
const lgeUnico = function (m) { return m && !(m & (m - 1)); };
const lgePosDe = function (m) { let p = 0; while (!((m >> p) & 1)) p++; return p; };

// ------------------------------------------------------------------ leitura do enunciado

// "As cores são amarela, azul e verde." vira "* cores: amarela, azul e verde"; lista numerada sem título ganha o título "Dicas:"
function lgeNormalizar(texto) {
  let t = String(texto).replace(/\r/g, '').replace(/[ \t]+/g, ' ');
  t = t.replace(/(^|[\n.:]\s*)(?:as|os)\s+(\p{L}+(?:\s+de\s+\p{L}+)?)\s+s[ãa]o\s*:?\s+((?:[\p{L} ]+?,\s*){1,}[\p{L} ]+?)(?=\s*(?:\.|\n|$))\.?/giu, function (_, antes, nome, lista) { return antes + '\n* ' + lgeCap(nome) + ': ' + lista; });
  if (!/(?:dicas?|pistas?|regras?|condi[çc][õo]es|informa[çc][õo]es)(?:\s*:|(?=\s+(?:1\s*[.)]|[*•]\s|-\s)))/i.test(t)) {
    const m = /(?:^|\s)1\s*[.)]\s+(?=\p{Lu}[^]*?\s2\s*[.)]\s[^]*?\s3\s*[.)]\s)/u.exec(t);
    if (m) t = t.slice(0, m.index) + '\nDicas: ' + t.slice(m.index);
  }
  return t;
}

function lgeCortar(texto) {
  const t = lgeNormalizar(texto);
  const iDicas = t.search(/(?:^|[\s*•\-])(?:as\s+)?(?:dicas?|pistas?|regras?|condi[çc][õo]es|informa[çc][õo]es)(?:\s*:|(?=\s+(?:1\s*[.)]|[*•]\s|-\s)))/i);
  if (iDicas < 0) return null;
  const mDicas = /(?:as\s+)?(?:dicas?|pistas?|regras?|condi[çc][õo]es|informa[çc][õo]es)(?:\s*:|(?=\s+(?:1\s*[.)]|[*•]\s|-\s)))/i.exec(t.slice(iDicas));
  const aposDicas = iDicas + mDicas.index + mDicas[0].length;
  const resto = t.slice(aposDicas);
  const iPerg = resto.search(/(?:^|[\s*•\-])(?:a\s+)?pergunta\s*:/i);
  const dicas = iPerg >= 0 ? resto.slice(0, iPerg) : resto;
  let pergunta = '';
  if (iPerg >= 0) pergunta = resto.slice(iPerg).replace(/^[\s*•\-]*(?:a\s+)?pergunta\s*:/i, '');
  else { const m = /([^.?!]*\?)\s*$/.exec(dicas.trim()); if (m) pergunta = m[1]; }
  // pergunta feita no texto de abertura ("descubra quem é o dono do peixe")
  if (!/\?/.test(pergunta)) { const d = /(?:descubr[ae]|descobrir|determine|encontre|diga)\s+(quem\s[^.?!:;\n]{3,80}?)(?=\s+(?:a\s+partir|com\s+base|usando|sabendo)\b|[.?!:;\n]|$)/i.exec(t.slice(0, iDicas)); if (d) pergunta = d[1] + '?'; }
  const iVar = t.search(/(?:^|[\s*•\-])(?:as\s+)?(?:vari[áa]veis|categorias|atributos)\s*:/i);
  let cats = t.slice(iVar >= 0 ? iVar : 0, iDicas);
  cats = cats.replace(/(?:^|[\s*•\-])(?:as\s+)?(?:vari[áa]veis|categorias|atributos)\s*:/i, ' ');
  return { cats: cats, dicas: dicas, pergunta: pergunta.trim() };
}

function lgeCategorias(txt) {
  const a = lgeCategoriasCom(txt, /(?:^|[\s*•\-])(\p{Lu}[\p{L}]*(?:\s+(?:de|do|da)\s+\p{L}+)?)\s*:\s*/gu);
  // sem maiúscula nos rótulos ("cor: azul, verde..."): só vale no começo de linha ou depois de marcador
  return a.length >= 2 ? a : lgeCategoriasCom(txt, /(?:^|\n|[*•]\s*|-\s+)(\p{L}[\p{L}]*(?:\s+(?:de|do|da)\s+\p{L}+)?)\s*:\s*/gu);
}
function lgeCategoriasCom(txt, re) {
  const marcas = []; let m;
  while ((m = re.exec(txt))) marcas.push({ nome: m[1].trim(), ini: m.index, fim: m.index + m[0].length });
  const cats = [];
  marcas.forEach(function (mk, i) {
    const fim = i + 1 < marcas.length ? marcas[i + 1].ini : txt.length;
    let lista = txt.slice(mk.fim, fim).replace(/[*•]+/g, ' ').replace(/\s+/g, ' ').replace(/[\s.;\-–—#]+$/g, '').trim();
    if (!lista) return;
    let vals = lista.split(/\s*[,;]\s*/);
    if (vals.length === 1) vals = lista.split(/\s+e\s+/);
    else { const u = vals[vals.length - 1].split(/\s+e\s+/); if (u.length === 2 && !/\s/.test(u[1]) ) vals = vals.slice(0, -1).concat(u); }
    vals = vals.map(function (v) { return v.replace(/^(?:e|ou)\s+/i, '').replace(/[.\s]+$/g, '').trim(); }).filter(Boolean);
    if (vals.length >= LGE_N_MIN) cats.push({ nome: mk.nome, vals: vals });
  });
  return cats;
}

function lgeDicas(txt) {
  const t = txt.replace(/\s+/g, ' ').trim();
  const itens = [];
  // numeração sequencial 1., 2., ... (não confunde com números dentro da frase)
  let pos = 0, k = 1, achou = [];
  for (;;) {
    const re = new RegExp('(?:^|\\s)' + k + '\\s*[.)\\-:]\\s+', 'g'); re.lastIndex = pos;
    const m = re.exec(t); if (!m) break;
    achou.push({ k: k, ini: m.index, fim: m.index + m[0].length }); pos = m.index + m[0].length; k++;
  }
  if (achou.length >= 3) achou.forEach(function (a, i) { itens.push(t.slice(a.fim, i + 1 < achou.length ? achou[i + 1].ini : t.length).trim()); });
  else t.split(/(?<=[.;])\s+/).forEach(function (s) { if (s.trim()) itens.push(s.trim()); });
  return itens.map(function (s) { return s.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
}

// ------------------------------------------------------------------ valores citados numa frase

function lgeVariantes(vn) {
  const v = new Set([vn]);
  if (/s$/.test(vn)) v.add(vn.slice(0, -1)); else { v.add(vn + 's'); v.add(vn + 'es'); }
  if (/ao$/.test(vn)) { v.add(vn.slice(0, -2) + 'aes'); v.add(vn.slice(0, -2) + 'oes'); v.add(vn + 's'); }
  if (/o$/.test(vn)) { v.add(vn.slice(0, -1) + 'a'); v.add(vn.slice(0, -1) + 'os'); v.add(vn.slice(0, -1) + 'as'); }
  if (/a$/.test(vn)) { v.add(vn.slice(0, -1) + 'o'); v.add(vn.slice(0, -1) + 'as'); v.add(vn.slice(0, -1) + 'os'); }
  return Array.from(v);
}
function lgeIndice(cats) {
  const mapa = new Map(), conflito = new Set();
  cats.forEach(function (c, ci) {
    c.vals.forEach(function (val, vi) {
      lgeVariantes(lgcSA(val).replace(/\s+/g, ' ').trim()).forEach(function (f) {
        const outro = mapa.get(f);
        if (outro && (outro.ci !== ci || outro.vi !== vi)) conflito.add(f); else mapa.set(f, { ci: ci, vi: vi });
      });
    });
  });
  conflito.forEach(function (f) { mapa.delete(f); });
  const formas = Array.from(mapa.keys()).sort(function (a, b) { return b.length - a.length; });
  const re = formas.length ? new RegExp('(?<![\\p{L}\\p{N}])(' + formas.map(lgeEsc).join('|') + ')(?![\\p{L}\\p{N}])', 'gu') : null;
  return { mapa: mapa, re: re };
}
function lgeCitados(norm, ind) {
  if (!ind.re) return [];
  ind.re.lastIndex = 0;
  const r = []; let m;
  while ((m = ind.re.exec(norm))) { const x = ind.mapa.get(m[1]); if (x) r.push({ ci: x.ci, vi: x.vi, ini: m.index }); }
  return r;
}

// ------------------------------------------------------------------ dica -> restrição

// kind: same | next | left (a imediatamente à esquerda de b) | right | before (a em algum lugar à esquerda de b) | after | pos
function lgeRestricao(frase, ind, n) {
  const norm = lgcSA(frase).replace(/\s+/g, ' ');
  let ms = lgeCitados(norm, ind);
  // o mesmo valor repetido na frase conta uma vez
  const vistos = new Set(); ms = ms.filter(function (x) { const k = x.ci + ':' + x.vi; if (vistos.has(k)) return false; vistos.add(k); return true; });
  if (!ms.length) return null;
  const neg = /(?<![a-z])(?:nao|nunca|jamais)(?![a-z])/.test(norm);
  const out = [];
  const ordinais = { primeir: 1, segund: 2, terceir: 3, quart: 4, quint: 5, sext: 6, setim: 7, oitav: 8 };
  let posFixa = null;
  const mo = /(?<![a-z])(primeir|segund|terceir|quart|quint|sext|setim|oitav)[oa]\s+(?:casa|posicao|lugar)/.exec(norm);
  if (mo) posFixa = ordinais[mo[1]];
  else if (/(?<![a-z])(?:casa|posicao|lugar)\s+(?:numero\s+)?(\d)(?![0-9])/.test(norm)) posFixa = parseInt(/(?:casa|posicao|lugar)\s+(?:numero\s+)?(\d)/.exec(norm)[1], 10);
  else if (/(?<![a-z])(?:ultim[oa])\s+(?:casa|posicao|lugar)|(?<![a-z])(?:casa|posicao)\s+(?:do\s+)?(?:extremo\s+direito|final)/.test(norm)) posFixa = n;
  else if (/(?<![a-z])(?:primeir[oa]|extrema\s+esquerda|ponta\s+esquerda)(?![a-z])/.test(norm) && /(?<![a-z])(?:vive|mora|fica|esta|casa)(?![a-z])/.test(norm)) posFixa = 1;
  else if (/(?<![a-z])(?:meio|centro|central)(?![a-z])/.test(norm) && n % 2 === 1) posFixa = (n + 1) / 2;
  const nome = function (x) { return [x.ci, x.vi]; };
  if (posFixa != null) {
    if (posFixa < 1 || posFixa > n) return null;
    ms.forEach(function (x) { out.push({ kind: 'pos', a: nome(x), k: posFixa, neg: neg }); });
    if (ms.length > 1 && !neg) for (let i = 1; i < ms.length; i++) out.push({ kind: 'same', a: nome(ms[0]), b: nome(ms[i]), neg: false });
    return out;
  }
  if (/(?<![a-z])entre(?![a-z])/.test(norm) && ms.length === 3) return [{ kind: 'between', a: nome(ms[0]), b: nome(ms[1]), c: nome(ms[2]), neg: neg }];
  const imediato = /lado\s+(?:esquerdo|direito)|imediatamente|logo\s+(?:a|à)\s+(?:esquerda|direita)|ao\s+lado\s+(?:esquerdo|direito)|ao\s+lado\s[^.;]{0,40}?(?<![a-z])(?:a|à)\s+(?:esquerda|direita)/.test(norm);
  let kind = null;
  const colado = /(?:logo|imediatamente|bem|exatamente)\s+(antes|depois|apos)(?![a-z])/.exec(norm), solto = /(?<![a-z])(antes|depois|apos)\s+(?:de|da|do|das|dos)(?![a-z])/.exec(norm);
  if (colado) kind = colado[1] === 'antes' ? 'left' : 'right';
  else if (solto) kind = solto[1] === 'antes' ? 'before' : 'after';
  else if (/esquerda|esquerdo/.test(norm) && !/direita|direito/.test(norm)) kind = imediato ? 'left' : 'before';
  else if (/direita|direito/.test(norm) && !/esquerda|esquerdo/.test(norm)) kind = imediato ? 'right' : 'after';
  else if (/(?<![a-z])(?:ao\s+lado|vizinh[oa]s?|proxim[oa]s?\s+(?:a|ao|da|do|de)|adjacente|junto\s+(?:a|ao|da|do))(?![a-z])/.test(norm)) kind = 'next';
  if (kind) {
    if (ms.length !== 2) return null;
    return [{ kind: kind, a: nome(ms[0]), b: nome(ms[1]), neg: neg }];
  }
  if (ms.length === 3 && /(?<![a-z])ou(?![a-z])/.test(norm) && !neg) return [{ kind: 'oneof', a: nome(ms[0]), b: nome(ms[1]), c: nome(ms[2]), neg: false }];
  if (ms.length < 2) return null;
  for (let i = 1; i < ms.length; i++) out.push({ kind: 'same', a: nome(ms[0]), b: nome(ms[i]), neg: neg });
  return out;
}

const LGE_TESTE = {
  same: function (pa, pb) { return pa === pb; },
  next: function (pa, pb) { return Math.abs(pa - pb) === 1; },
  left: function (pa, pb) { return pb - pa === 1; },
  right: function (pa, pb) { return pa - pb === 1; },
  before: function (pa, pb) { return pa < pb; },
  after: function (pa, pb) { return pa > pb; },
};

// ------------------------------------------------------------------ solucionador

function lgeResolver(cats, n, restricoes, opcoes) {
  const o = opcoes || {};
  const C = cats.length, V = C * n;
  const id = function (ci, vi) { return ci * n + vi; };
  const R = restricoes.map(function (r) {
    const a = id(r.a[0], r.a[1]), b = r.b ? id(r.b[0], r.b[1]) : -1, c = r.c ? id(r.c[0], r.c[1]) : -1;
    return { clue: r.clue, kind: r.kind, a: a, b: b, c: c, k: r.k, neg: r.neg };
  });
  const ok = function (r, pa, pb, pc) {
    let v;
    if (r.kind === 'pos') v = pa === r.k - 1;
    else if (r.kind === 'between') v = (pb < pa && pa < pc) || (pc < pa && pa < pb);
    else if (r.kind === 'oneof') v = pa === pb || pa === pc;
    else v = LGE_TESTE[r.kind](pa, pb);
    return r.neg ? !v : v;
  };
  const cheio = lgeBits(n);
  const raiz = new Array(V).fill(cheio);
  let nos = 0, estourou = false;

  // devolve falso se alguma incógnita ficou sem casa possível; registra deduções quando log != null
  function propaga(D, log) {
    let mudou = true;
    const poe = function (v, m, causa) {
      if (D[v] === m) return true;
      const antes = D[v]; D[v] = m;
      if (!m) return false;
      if (log && lgeUnico(m) && !lgeUnico(antes)) log.push({ v: v, pos: lgePosDe(m), causa: causa });
      mudou = true; return true;
    };
    // unárias já aplicadas na raiz pela revisão abaixo
    while (mudou) {
      mudou = false;
      for (const r of R) {
        if (r.kind === 'pos') {
          let m = 0; for (let p = 0; p < n; p++) if (((D[r.a] >> p) & 1) && ok(r, p, 0)) m |= 1 << p;
          if (!poe(r.a, m, 'dica ' + r.clue)) return false;
        } else if (r.c >= 0) {
          let ma = 0, mb = 0, mc = 0;
          for (let pa = 0; pa < n; pa++) if ((D[r.a] >> pa) & 1) for (let pb = 0; pb < n; pb++) if ((D[r.b] >> pb) & 1) for (let pc = 0; pc < n; pc++) if (((D[r.c] >> pc) & 1) && ok(r, pa, pb, pc)) { ma |= 1 << pa; mb |= 1 << pb; mc |= 1 << pc; }
          if (!poe(r.a, ma, 'dica ' + r.clue) || !poe(r.b, mb, 'dica ' + r.clue) || !poe(r.c, mc, 'dica ' + r.clue)) return false;
        } else {
          let ma = 0, mb = 0;
          for (let pa = 0; pa < n; pa++) if ((D[r.a] >> pa) & 1) for (let pb = 0; pb < n; pb++) if (((D[r.b] >> pb) & 1) && ok(r, pa, pb)) { ma |= 1 << pa; mb |= 1 << pb; }
          if (!poe(r.a, ma, 'dica ' + r.clue) || !poe(r.b, mb, 'dica ' + r.clue)) return false;
        }
      }
      // cada casa tem exatamente um valor de cada categoria
      for (let c = 0; c < C; c++) {
        let usados = 0;
        for (let i = 0; i < n; i++) if (lgeUnico(D[id(c, i)])) { if (usados & D[id(c, i)]) return false; usados |= D[id(c, i)]; }
        for (let i = 0; i < n; i++) { const v = id(c, i); if (!lgeUnico(D[v])) { const m = D[v] & ~usados; if (m !== D[v] && !poe(v, m, 'cada casa tem um de cada')) return false; } }
        for (let p = 0; p < n; p++) {
          let so = -1, qtd = 0;
          for (let i = 0; i < n; i++) if ((D[id(c, i)] >> p) & 1) { qtd++; so = i; }
          if (qtd === 0) return false;
          if (qtd === 1 && !lgeUnico(D[id(c, so)]) && !poe(id(c, so), 1 << p, 'sobrou só um lugar para ele na categoria')) return false;
        }
      }
    }
    return true;
  }

  const solucoes = []; let ramos = 0;
  const fim = function () { return estourou || solucoes.length >= (o.max || 2); };
  function busca(D, nivel) {
    if (fim()) return;
    if (++nos > LGE_NOS_MAX) { estourou = true; return; }
    if (!propaga(D, null)) return;
    let melhor = -1, tam = 99;
    for (let v = 0; v < V; v++) { const q = lgeConta(D[v]); if (q > 1 && q < tam) { tam = q; melhor = v; } }
    if (melhor < 0) { solucoes.push(D.map(lgePosDe)); return; }
    if (nivel === 0) ramos = tam;
    for (let p = 0; p < n; p++) if ((D[melhor] >> p) & 1) { const E = D.slice(); E[melhor] = 1 << p; busca(E, nivel + 1); if (fim()) return; }
  }
  const D0 = raiz.slice(), log = [];
  const viavel = propaga(D0, log);
  const fixadasSoPropagando = viavel ? D0.filter(lgeUnico).length : 0;
  if (viavel) busca(D0.slice(), 0);
  return { solucoes: solucoes, estourou: estourou, log: log, fixadas: fixadasSoPropagando, total: V, id: id, nos: nos, ramos: ramos, ok: ok, R: R };
}

// ------------------------------------------------------------------ apresentação

function lgeTabela(cats, n, sol) {
  const cols = [''].concat(Array.from({ length: n }, function (_, i) { return 'Casa ' + (i + 1); }));
  const linhas = cats.map(function (c, ci) {
    const l = new Array(n).fill('');
    c.vals.forEach(function (v, vi) { l[sol[ci * n + vi]] = lgeCap(v); });
    return ['**' + c.nome + '**'].concat(l);
  });
  return lgcMd(cols, linhas);
}

function lgeResposta(cats, n, ind, perguntaTxt, sol) {
  const q = lgcSA(perguntaTxt || '').replace(/\s+/g, ' ');
  if (!q) return null;
  const cit = lgeCitados(q, ind);
  const quem = /(?<![a-z])(?:quem|qual\s+(?:e\s+)?(?:a\s+)?(?:pessoa|nacionalidade)|de\s+que\s+nacionalidade)(?![a-z])/.test(q);
  const casa = /(?<![a-z])(?:qual\s+(?:e\s+)?a\s+casa|em\s+que\s+casa|onde\s+(?:vive|mora|fica|esta)|em\s+qual\s+casa|qual\s+(?:a\s+)?posicao)(?![a-z])/.test(q);
  // categoria perguntada: a que aparece pelo nome na pergunta e não é a do valor citado
  const citadas = new Set(cit.map(function (x) { return x.ci; }));
  let alvo = -1;
  cats.forEach(function (c, ci) {
    if (alvo >= 0 || citadas.has(ci)) return;
    const pal = lgcSA(c.nome).split(/\s+/).filter(function (w) { return w.length > 2 && !/^(?:de|do|da)$/.test(w); });
    if (pal.some(function (w) { const raiz = w.length > 5 ? w.slice(0, -2) : w; return new RegExp('(?<![a-z])' + lgeEsc(raiz)).test(q); })) alvo = ci;
  });
  if (alvo < 0 && quem) {
    cats.forEach(function (c, ci) { if (alvo < 0 && !citadas.has(ci) && /nacionalid|pessoa|morador|dono|nome|profiss|origem|pais|proprietar/.test(lgcSA(c.nome))) alvo = ci; });
  }
  if (!cit.length) return null;
  const ref = cit[0], p = sol[ref.ci * n + ref.vi];
  const linhaCasa = cats.map(function (c, ci) { return c.vals.find(function (_, vi) { return sol[ci * n + vi] === p; }); });
  const descCasa = 'casa ' + (p + 1) + ' (' + linhaCasa.filter(function (_, ci) { return ci !== alvo; }).join(', ') + ')';
  if (alvo >= 0) return { principal: lgeCap(linhaCasa[alvo]), detalhe: 'Fica na ' + descCasa + '.', casa: p + 1 };
  if (casa) return { principal: 'casa ' + (p + 1), detalhe: 'Nela: ' + linhaCasa.join(', ') + '.', casa: p + 1 };
  return { principal: null, detalhe: 'O que você citou está na casa ' + (p + 1) + ': ' + linhaCasa.join(', ') + '.', casa: p + 1 };
}

const LGE_CLASSICO = 'As Variáveis: * Cor: amarela, azul, branca, verde, vermelha * Nacionalidade: alemão, dinamarquês, inglês, norueguês, sueco * Bebida: água, café, chá, cerveja, leite * Cigarro: Blends, Blue Master, Dunhill, Pall Mall, Prince * Animal: cachorros, cavalos, gatos, pássaros, peixes As Dicas: 1. O Inglês vive na casa Vermelha. 2. O Sueco tem Cachorros como animais de estimação. 3. O Dinamarquês bebe Chá. 4. A casa Verde fica do lado esquerdo da casa Branca. 5. O homem que vive na casa Verde bebe Café. 6. O homem que fuma Pall Mall cria Pássaros. 7. O homem que vive na casa Amarela fuma Dunhill. 8. O homem que vive na casa do meio bebe Leite. 9. O Norueguês vive na primeira casa. 10. O homem que fuma Blends vive ao lado do que tem Gatos. 11. O homem que cria Cavalos vive ao lado do que fuma Dunhill. 12. O homem que fuma Blue Master bebe Cerveja. 13. O Alemão fuma Prince. 14. O Norueguês vive ao lado da casa Azul. 15. O homem que fuma Blends é vizinho do que bebe Água. A Pergunta: ';
function lgeEnigma(orig) {
  let partes = lgeCortar(orig);
  // "resolva o enigma de Einstein" sem dados: usa a versão clássica (a pergunta pode vir na própria mensagem: "quem tem o peixe?")
  if (!partes && /(?:enigma|problema|desafio|charada)\s+(?:d[eo]\s+)?(?:albert\s+)?(?:einstein|zebra)|(?:einstein|zebra)'?s?\s+(?:puzzle|riddle)/i.test(lgcSA(orig)) && orig.length < 300) {
    const q = /(?:quem|qual|onde|em\s+que)[^?]*\?/i.exec(orig);
    partes = lgeCortar(LGE_CLASSICO + (q ? q[0] : 'Quem cria os Peixes?'));
    if (partes) partes.classico = true;
  }
  if (!partes) return null;
  const cats = lgeCategorias(partes.cats);
  if (cats.length < 2) return null;
  const n = cats[0].vals.length;
  if (n < LGE_N_MIN || n > LGE_N_MAX || cats.some(function (c) { return c.vals.length !== n; })) return null;
  const dicas = lgeDicas(partes.dicas);
  if (dicas.length < 3) return null;
  // valores repetidos entre categorias tornam a leitura ambígua
  const todos = [].concat.apply([], cats.map(function (c) { return c.vals.map(function (v) { return lgcSA(v).trim(); }); }));
  if (new Set(todos).size !== todos.length) return 'Há o mesmo valor em duas categorias (ou repetido dentro de uma). Para eu não confundir, deixe cada valor aparecer em uma só categoria.';
  const ind = lgeIndice(cats);
  const restr = [], naoLi = [];
  dicas.forEach(function (d, i) {
    const rs = lgeRestricao(d, ind, n);
    if (!rs || !rs.length) naoLi.push({ i: i + 1, txt: d });
    else rs.forEach(function (r) { r.clue = i + 1; restr.push(r); });
  });
  if (naoLi.length === dicas.length) return null;
  const ctx = { cats: cats, n: n };
  const res = lgeResolver(cats, n, restr, { max: LGE_SOLUCOES_MAX });
  let t = '### Enigma de lógica: ' + cats.length + ' categorias, ' + n + ' casas, ' + dicas.length + ' dicas\n\n' + (partes.classico ? '(Você não mandou o enunciado, então usei a versão clássica do enigma de Einstein, com as 15 dicas de sempre. Se o seu for diferente, cole-o aqui.)\n\n' : '');
  const avisoNaoLi = naoLi.length ? '**Não consegui ler ' + (naoLi.length === 1 ? 'a dica' : 'as dicas') + ' ' + naoLi.map(function (x) { return x.i; }).join(', ') + '** (' + naoLi.map(function (x) { return '"' + x.txt + '"'; }).join('; ') + '). Eu entendo: "X vive na casa Y / tem / bebe / fuma Y" (mesma casa), "ao lado / vizinho", "do lado esquerdo / direito" (imediato), "à esquerda / direita de" (em algum lugar), "primeira / última / do meio" e negações ("não"). Reescreva essa dica nesses moldes se quiser que eu a use.\n\n' : '';
  if (res.estourou && !res.solucoes.length) return t + 'A busca passou do limite que eu me imponho (' + LGE_NOS_MAX.toLocaleString('pt-BR') + ' tentativas) sem fechar. Confira se as dicas foram lidas certo ou simplifique o enigma.';
  if (!res.solucoes.length) {
    // grupo mínimo de dicas que se contradiz (remove uma por vez)
    let nucleo = Array.from(new Set(restr.map(function (r) { return r.clue; })));
    for (const c of nucleo.slice()) {
      const sem = nucleo.filter(function (x) { return x !== c; });
      const rr = lgeResolver(cats, n, restr.filter(function (r) { return sem.indexOf(r.clue) >= 0; }), { max: 1 });
      if (!rr.solucoes.length && !rr.estourou) nucleo = sem;
    }
    return t + avisoNaoLi + '**Sem solução: as dicas se contradizem.** Nenhuma arrumação das casas cumpre todas ao mesmo tempo.\n\nGrupo mínimo que já briga: dicas ' + nucleo.join(', ') + ' (' + nucleo.map(function (k) { return k + '. ' + dicas[k - 1]; }).join(' ') + ')\n\nConfira se alguma delas foi copiada errada ou se "esquerda/direita" está no sentido que você quis.';
  }
  const sol = res.solucoes[0];
  const unica = res.solucoes.length === 1 && !res.estourou;
  const resp = lgeResposta(cats, n, ind, partes.pergunta, sol);
  const respostas = res.solucoes.map(function (s) { const r = lgeResposta(cats, n, ind, partes.pergunta, s); return r ? r.principal || String(r.casa) : ''; });
  const mesmaResp = respostas.every(function (x) { return x === respostas[0]; });
  t += avisoNaoLi;
  if (unica) {
    if (resp && resp.principal) t += '**Resposta: ' + resp.principal + '.** ' + resp.detalhe + '\n\n';
    else if (resp) t += '**Resposta:** ' + resp.detalhe + '\n\n';
    t += '**Solução única** (conferi todas as arrumações possíveis: só uma cumpre as dicas).\n\n' + lgeTabela(cats, n, sol) + '\n\n';
  } else {
    t += '**As dicas não bastam: há ' + (res.solucoes.length >= LGE_SOLUCOES_MAX ? 'pelo menos ' + res.solucoes.length : res.solucoes.length) + ' soluções.**' + (resp && mesmaResp && respostas[0] ? ' Mesmo assim, a resposta à pergunta é a mesma em todas: **' + respostas[0] + '**.' : '') + '\n\nDuas delas:\n\n' + lgeTabela(cats, n, res.solucoes[0]) + '\n\n' + lgeTabela(cats, n, res.solucoes[1]) + '\n\n';
    if (resp && !mesmaResp) t += 'A resposta à pergunta muda de uma solução para outra (' + Array.from(new Set(respostas)).slice(0, 5).join(' / ') + '), então falta uma dica.\n\n';
    if (naoLi.length) t += '(Isso pode ser só porque a dica não lida acima ficou de fora.)\n\n';
  }
  // conferência dica a dica na solução mostrada
  const nomeV = function (v) { return lgeCap(cats[Math.floor(v / n)].vals[v % n]); };
  const porDica = {}; res.R.forEach(function (r) { (porDica[r.clue] = porDica[r.clue] || []).push(r); });
  t += '**Conferência das dicas' + (unica ? '' : ' (na primeira solução)') + ':**\n' + dicas.map(function (d, i) {
    const rs = porDica[i + 1];
    if (!rs) return '- ' + (i + 1) + '. ' + d + ' — (não lida)';
    const casas = []; rs.forEach(function (r) { [r.a, r.b, r.c].forEach(function (v) { if (v >= 0) { const s = nomeV(v) + ' = casa ' + (sol[v] + 1); if (casas.indexOf(s) < 0) casas.push(s); } }); });
    const certo = rs.every(function (r) { return res.ok(r, sol[r.a], r.b >= 0 ? sol[r.b] : 0, r.c >= 0 ? sol[r.c] : 0); });
    return '- ' + (i + 1) + '. ' + d + ' — ' + casas.join('; ') + (certo ? ' ✓' : ' ✗');
  }).join('\n') + '\n\n';
  t += '**Como cheguei:** leio cada dica como uma regra sobre "em que casa está" cada valor. Só ligando as regras e a ideia de que cada casa tem um de cada categoria, já fixei ' + res.fixadas + ' de ' + res.total + ' valores' + (res.fixadas < res.total ? '; o resto exigiu testar hipóteses e descartar as que se contradizem (' + res.nos + ' tentativas no total)' : '') + '.';
  if (res.log.length) {
    t += '\n\n**Passo a passo (na ordem em que as deduções saem):**\n' + res.log.map(function (e, i) {
      const m = /^dica (\d+)$/.exec(e.causa);
      const why = m ? 'pela dica ' + m[1] + ' ("' + dicas[+m[1] - 1].replace(/[.\s]+$/, '') + '")' : e.causa === 'cada casa tem um de cada' ? 'porque cada casa tem um valor de cada categoria e as outras casas já estão ocupadas' : 'porque só essa casa ainda cabia para ele na categoria';
      return (i + 1) + '. ' + nomeV(e.v) + ' fica na casa ' + (e.pos + 1) + ' ' + why + '.';
    }).join('\n');
    if (res.fixadas < res.total) t += '\n\nDaí em diante as dicas sozinhas não fecham: testei a hipótese de cada casa possível para a incógnita mais restrita e descartei as que quebram alguma dica.';
  }
  t += '\n\nLeituras que fiz: "do lado esquerdo/direito" = imediatamente ao lado (sem casa no meio); "ao lado" e "vizinho" valem para os dois lados; "primeira casa" = ponta esquerda; "casa do meio" = a central.';
  return t;
}

export function lgeResponder(texto) {
  const orig = String(texto == null ? '' : texto).trim();
  if (!orig || orig.length > 8000) return null;
  const r = lgcTenta(function () { return lgeEnigma(orig); });
  if (typeof r === 'string') return { texto: r, analise: 'logica-enigma', avisos: [LGC_AVISO] };
  return null;
}
