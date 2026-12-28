// Grade de associação ("quem é quem") no aparelho (v0.69.0): sem IA, sem rede, sem gastar cota. FONTE ÚNICA: navegador e testes.
//
//   lgaResponder(texto) -> { texto, analise, avisos } ou null (quando a mensagem não é um problema deste tipo)
//
// O problema clássico de concurso: "Ana, Bia e Carla são médica, advogada e professora, não necessariamente nessa ordem.
// Ana não é médica. Bia não é advogada. Carla não é professora. Quem é a médica?"
// Também com mais categorias, em linhas ("Profissão: médica, advogada, professora" / "Cidade: Boa Vista, Pacaraima, Caracaraí").
//
// O que lê: cada categoria é uma lista de N valores (2 a 6) e cada pessoa tem UM valor de cada categoria. As dicas podem ser
//   "X é Y", "X não é Y", "X não é nem Y nem Z", "nem X nem Y é Z", "X é Y ou Z", "X é Y e não é Z" (o sujeito pode ser qualquer valor).
// O que NÃO lê: comparações e posições (mais velho que, ao lado de, antes de, primeiro...): essas frases são listadas como não lidas
//   e a resposta só vale "com as dicas que li". Quem tem casas lado a lado usa o módulo de enigmas (logica-enigma.mjs).
// Como resolve: testa todas as combinações (com poda), CONTA as soluções, diz se é única e, se as dicas se contradizem, mostra o
// grupo mínimo de dicas que briga. Cada dica é conferida na solução mostrada. Se o problema for grande demais, o módulo CALA.
// Nomes com prefixo "lga".

import { LGC_AVISO, lgcSA, lgcMd } from './logica.mjs';

const LGA_N_MIN = 2, LGA_N_MAX = 6, LGA_CATS_MAX = 4, LGA_PASSOS_MAX = 3000000, LGA_GUARDAR = 500;

const lgaCap = function (s) { s = String(s); return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; };
const LGA_ARTIGO = /^(?:o|a|os|as|um|uma|uns|umas)$/;
const lgaPalavras = function (s) { return lgcSA(s).match(/[\p{L}\p{N}]+/gu) || []; };

// raiz da palavra: tira o s do plural e a/o final (médica = médico; professoras = professor)
function lgaRaiz(w) {
  if (w.length > 4 && w.charAt(w.length - 1) === 's') w = w.slice(0, -1);
  if (w.length > 3 && /[ao]$/.test(w)) w = w.slice(0, -1);
  return w;
}

// ------------------------------------------------------------------ leitura das categorias

const LGA_NOME = '\\p{Lu}\\p{L}*';
const LGA_NOMES = '(' + LGA_NOME + '(?:\\s*,\\s*' + LGA_NOME + ')*\\s+e\\s+' + LGA_NOME + ')';
const LGA_VERBOS = '(s[ãa]o|trabalham(?:\\s+como)?|moram\\s+em|gostam\\s+de|t[êe]m|possuem|estudam|cursam|bebem|comem|usam|dirigem|pilotam|praticam|torcem\\s+para|nasceram\\s+em|ocupam)';
const LGA_PRON = '(?:eles|elas|todos|todas|cada\\s+um[a]?|os\\s+\\p{L}+|as\\s+\\p{L}+)';
const LGA_ROTULO = { sao: 'É', trabalham: 'Trabalha como', moram: 'Mora em', gostam: 'Gosta de', tem: 'Tem', possuem: 'Tem', estudam: 'Estuda', cursam: 'Estuda', bebem: 'Bebe', comem: 'Come', usam: 'Usa', dirigem: 'Dirige', pilotam: 'Pilota', praticam: 'Pratica', torcem: 'Torce para', nasceram: 'Nasceu em', ocupam: 'Ocupa' };

function lgaLista(s) {
  s = String(s).replace(/[.!?\s]+$/, '')
    .replace(/,?\s*(?:n[ãa]o\s+necessariamente\s+(?:nessa|nesta|nesse|neste)\s+ordem|em\s+(?:alguma|outra)\s+ordem|n[ãa]o\s+(?:nessa|nesta)\s+ordem|respectivamente)\s*$/i, '');
  const itens = s.split(/\s*,\s*|\s+e\s+|\s+ou\s+/).map(function (x) { return x.trim().replace(/^(?:o|a|os|as|um|uma)\s+(?=\S)/i, ''); }).filter(Boolean);
  if (itens.length < LGA_N_MIN || itens.length > LGA_N_MAX) return null;
  if (itens.some(function (x) { return x.split(/\s+/).length > 3 || /\bn[ãa]o\b/i.test(x); })) return null;
  return itens;
}
const lgaNomesLista = function (s) { return s.split(/\s*,\s*|\s+e\s+/).map(function (x) { return x.trim(); }).filter(Boolean); };

// devolve { cats: [{rot, vals}], resto: [sentenças que não são categorias] } ou null
function lgaLerCategorias(sentencas) {
  const cats = [], resto = []; let m;
  for (let i = 0; i < sentencas.length; i++) {
    const s = sentencas[i];
    if (/\?\s*$/.test(s)) { resto.push(s); continue; }
    // "Ana, Bia e Carla são médica, advogada e professora"
    if ((m = new RegExp('^' + LGA_NOMES + '\\s+' + LGA_VERBOS + '\\s+(.+)$', 'u').exec(s))) {
      const nomes = lgaNomesLista(m[1]), vals = lgaLista(m[3]);
      const v = lgcSA(m[2]).split(/\s+/)[0], rot = LGA_ROTULO[v] || 'Característica ' + (cats.length || 1);
      if (vals && nomes.length >= LGA_N_MIN && nomes.length <= LGA_N_MAX && vals.length === nomes.length) {
        if (!cats.length) { cats.push({ rot: 'Pessoa', vals: nomes }); cats.push({ rot: rot, vals: vals }); continue; }
        if (nomes.length === cats[0].vals.length) { cats.push({ rot: rot, vals: vals }); continue; }
      }
    }
    // "Elas moram em Boa Vista, Pacaraima e Caracaraí"
    if (cats.length && (m = new RegExp('^' + LGA_PRON + '\\s+' + LGA_VERBOS + '\\s+(.+)$', 'iu').exec(s))) {
      const vals = lgaLista(m[2]), v = lgcSA(m[1]).split(/\s+/)[0];
      if (vals && vals.length === cats[0].vals.length) { cats.push({ rot: LGA_ROTULO[v] || 'Característica ' + cats.length, vals: vals }); continue; }
    }
    // "Profissão: psicólogo, assistente social, pedagogo"
    if ((m = /^([^:]{1,40}):\s*(.+)$/.exec(s))) {
      const vals = lgaLista(m[2]);
      if (vals && (!cats.length || vals.length === cats[0].vals.length)) {
        if (!cats.length) cats.push({ rot: 'Pessoa', vals: vals });
        else cats.push({ rot: lgaCap(m[1].trim()), vals: vals });
        continue;
      }
    }
    resto.push(s);
  }
  if (cats.length < 2 || cats.length > LGA_CATS_MAX) return null;
  return { cats: cats, n: cats[0].vals.length, resto: resto };
}

// ------------------------------------------------------------------ marcação das menções

function lgaEntidades(cats) {
  const lista = [], vistos = {};
  for (let c = 0; c < cats.length; c++) {
    for (let j = 0; j < cats[c].vals.length; j++) {
      const pal = lgaPalavras(cats[c].vals[j]);
      const toks = pal.filter(function (w, i) { return !(i === 0 && LGA_ARTIGO.test(w) && pal.length > 1); }).map(lgaRaiz);
      if (!toks.length) return null;
      const k = toks.join(' ');
      if (vistos[k]) return null; // dois valores iguais: ambíguo demais
      vistos[k] = 1; lista.push({ c: c, j: j, toks: toks });
    }
  }
  return lista.sort(function (a, b) { return b.toks.length - a.toks.length; });
}

// transforma a frase em { ms: [menções], gaps: [palavras entre as menções] }
function lgaMarcar(frase, ents) {
  const toks = lgaPalavras(frase), ms = [], gaps = [[]];
  for (let i = 0; i < toks.length;) {
    let achou = null;
    for (let e = 0; e < ents.length && !achou; e++) {
      const en = ents[e]; let ok = i + en.toks.length <= toks.length;
      for (let k = 0; ok && k < en.toks.length; k++) if (lgaRaiz(toks[i + k]) !== en.toks[k]) ok = false;
      if (ok) achou = en;
    }
    if (achou) { ms.push({ c: achou.c, j: achou.j }); gaps.push([]); i += achou.toks.length; }
    else { if (!LGA_ARTIGO.test(toks[i])) gaps[gaps.length - 1].push(toks[i]); i++; }
  }
  return { ms: ms, gaps: gaps };
}

// ------------------------------------------------------------------ leitura das dicas

const LGA_FILL = /^(?:e|sao|mora|moram|trabalha|trabalham|como|em|gosta|gostam|de|do|da|dos|das|tem|possui|possuem|estuda|estudam|cursa|cursam|bebe|bebem|come|comem|usa|usam|dirige|dirigem|pilota|pilotam|pratica|praticam|torce|torcem|para|nasceu|nasceram|ocupa|ocupam|no|na|nos|nas)$/;
function lgaVerbo(g) {
  if (!g.length) return null;
  let neg = false, verbo = false;
  for (let i = 0; i < g.length; i++) {
    if (g[i] === 'nao' || g[i] === 'nem') { neg = true; continue; }
    if (!LGA_FILL.test(g[i])) return null;
    verbo = true;
  }
  return verbo ? { neg: neg } : null;
}
const lgaPar = function (a, b, neg) { return { t: neg ? 'ne' : 'eq', a: a, b: b }; };

// devolve lista de relações ou null (frase não lida)
function lgaFrase(mk) {
  const ms = mk.ms, g = mk.gaps, c = ms.length, j = function (x) { return x.join(' '); };
  if (c < 2 || c > 5 || g[c].length) return null;
  if (c === 3 && j(g[0]) === 'nem' && j(g[1]) === 'nem') { const v = lgaVerbo(g[2]); return v && !v.neg ? [lgaPar(ms[2], ms[0], true), lgaPar(ms[2], ms[1], true)] : null; }
  if (c === 3 && j(g[0]) === '' && j(g[1]) === 'ou') { const v = lgaVerbo(g[2]); return v && !v.neg ? [{ t: 'or', a: ms[2], b: ms[0], d: ms[1] }] : null; }
  if (g[0].length) return null;
  const v1 = lgaVerbo(g[1]); if (!v1) return null;
  if (c === 2) return [lgaPar(ms[0], ms[1], v1.neg)];
  const rest = g.slice(2, c).map(j);
  if (v1.neg && rest.every(function (x) { return x === 'nem' || x === 'nem e'; })) return ms.slice(1).map(function (m) { return lgaPar(ms[0], m, true); });
  if (c !== 3) return null;
  const g2 = g[2];
  if (g2[0] === 'ou') {
    const resto = g2.slice(1); if (resto.length && !lgaVerbo(resto)) return null;
    if (resto.indexOf('nao') >= 0) return null;
    return v1.neg ? [lgaPar(ms[0], ms[1], true), lgaPar(ms[0], ms[2], true)] : [{ t: 'or', a: ms[0], b: ms[1], d: ms[2] }];
  }
  if (g2[0] === 'e' || g2[0] === 'mas') {
    const v2 = lgaVerbo(g2.slice(1)); if (!v2) return null;
    return [lgaPar(ms[0], ms[1], v1.neg), lgaPar(ms[0], ms[2], v2.neg)];
  }
  return null;
}

// ------------------------------------------------------------------ solução

function lgaResolver(k, n, rels, primeira) {
  const nv = (k - 1) * n, sols = [], assign = new Array(nv), usado = new Array(k).fill(0);
  let total = 0, passos = 0, estourou = false, parar = false;
  const pos = function (m) { return m.c === 0 ? m.j : assign[(m.c - 1) * n + m.j]; };
  const idx = function (m) { return m.c === 0 ? -1 : (m.c - 1) * n + m.j; };
  const porVar = []; for (let v = 0; v < nv; v++) porVar.push([]);
  const fixas = [];
  rels.forEach(function (r) {
    const ms = r.t === 'or' ? [r.a, r.b, r.d] : [r.a, r.b], lim = Math.max.apply(null, ms.map(idx));
    if (lim < 0) fixas.push(r); else porVar[lim].push(r);
  });
  const vale = function (r) {
    const a = pos(r.a);
    if (r.t === 'eq') return a === pos(r.b);
    if (r.t === 'ne') return a !== pos(r.b);
    return a === pos(r.b) || a === pos(r.d);
  };
  if (!fixas.every(vale)) return { total: 0, sols: sols, passos: 0, estourou: false, arrumacoes: Math.pow(fat(n), k - 1) };
  const rec = function (v) {
    if (parar) return;
    if (++passos > LGA_PASSOS_MAX) { estourou = true; parar = true; return; }
    if (v === nv) { total++; if (sols.length < LGA_GUARDAR) sols.push(assign.slice()); if (primeira) parar = true; return; }
    const c = 1 + Math.floor(v / n);
    for (let p = 0; p < n; p++) {
      if (usado[c] >> p & 1) continue;
      usado[c] |= 1 << p; assign[v] = p;
      if (porVar[v].every(vale)) rec(v + 1);
      usado[c] &= ~(1 << p);
      if (parar) return;
    }
  };
  rec(0);
  return { total: total, sols: sols, passos: passos, estourou: estourou, arrumacoes: Math.pow(fat(n), k - 1) };
}
function fat(n) { let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; }

// ------------------------------------------------------------------ frases

function lgaSentencas(orig) {
  let s = String(orig).replace(/\r/g, '\n').replace(/(^|\s)\d{1,2}[.)]\s+(?=\p{Lu})/gu, '$1');
  const out = [];
  s.split(/\n+/).forEach(function (linha) {
    linha.split(/(?<=[.;!?])\s+/).forEach(function (p) {
      p = p.trim().replace(/[.;!]+$/, '').trim();
      if (p) out.push(p);
    });
  });
  return out;
}

const lgaPessoaDe = function (cats, n, sol, c, j) { return c === 0 ? j : sol[(c - 1) * n + j]; };
const lgaLinha = function (cats, n, sol, p) {
  const row = [cats[0].vals[p]];
  for (let c = 1; c < cats.length; c++) for (let j = 0; j < n; j++) if (sol[(c - 1) * n + j] === p) row.push(lgaCap(cats[c].vals[j]));
  return row;
};
const lgaRotuloMen = function (cats, m) { return lgaCap(cats[m.c].vals[m.j]); };

export function lgaAjudaTexto() {
  return 'Grade lógica "quem é quem" (no aparelho, sem IA): escreva as pessoas e as categorias ("Ana, Bia e Carla são médica, advogada e professora, não necessariamente nessa ordem") ou em linhas ("Profissão: ..., ..., ..."), depois as dicas ("Ana não é médica", "Bia é advogada ou professora", "nem Ana nem Bia é médica") e a pergunta. Eu conto as soluções e aviso se as dicas não bastam ou se se contradizem.';
}

export function lgaResponder(texto) {
  const orig = String(texto == null ? '' : texto).trim();
  if (orig.length < 30 || orig.length > 1500) return null;
  // "Maria, João e Pedro têm profissões diferentes: médico, advogado e professor" = "… são médico, advogado e professor" (senão "profissões diferentes" virava parte do 1º valor)
  const limpo = orig.replace(/(?:^|(?<=\s))(?:t[êe]m|exercem|possuem)\s+(?:[\p{L}]+\s+){0,2}?(?:diferentes|distintas|distintos)\s*:\s*/giu, 'são ');
  try { return lgaMontar(limpo); } catch (e) { return null; }
}

function lgaMontar(orig) {
  const sentencas = lgaSentencas(orig);
  if (sentencas.length < 2) return null;
  const lc = lgaLerCategorias(sentencas); if (!lc) return null;
  const cats = lc.cats, n = lc.n, k = cats.length;
  if (n < LGA_N_MIN || n > LGA_N_MAX) return null;
  const ents = lgaEntidades(cats); if (!ents) return null;
  // dicas x pergunta
  const dicas = [], naoLidas = []; let pergunta = null;
  lc.resto.forEach(function (s) {
    const mk = lgaMarcar(s, ents);
    if (/\?\s*$/.test(s) || /^(?:quem|qual|quais|onde|que)\b/i.test(lgcSA(s))) { if (!pergunta) pergunta = { txt: s, mk: mk }; return; }
    const rels = lgaFrase(mk);
    if (rels) dicas.push({ txt: s, rels: rels, ms: mk.ms }); else naoLidas.push(s);
  });
  if (dicas.length < (pergunta ? 1 : 2)) return null;
  const rels = [].concat.apply([], dicas.map(function (d) { return d.rels; }));
  const res = lgaResolver(k, n, rels, false);
  if (res.estourou) return null;
  const ncat = k, titulo = '### Grade lógica: ' + n + ' pessoas, ' + ncat + ' categorias, ' + dicas.length + ' dica' + (dicas.length === 1 ? '' : 's') + '\n\n';
  const avisoNL = naoLidas.length ? '\n\n**Não li estas frases** (a resposta vale só com as dicas que li): ' + naoLidas.map(function (s) { return '"' + s + '"'; }).join('; ') + '.' : '';
  const leituras = '\n\nLeituras que fiz: "X é Y" = a mesma pessoa; "não é" = pessoas diferentes; "X é Y ou Z" = uma das duas (cada categoria nunca repete valores).';

  if (res.total === 0) {
    // grupo mínimo que já briga
    let grupo = null;
    for (let tam = 1; tam <= Math.min(3, dicas.length) && !grupo; tam++) {
      const idx = []; const comb = function (ini, rest) {
        if (grupo) return;
        if (!rest) { const r = lgaResolver(k, n, [].concat.apply([], idx.map(function (i) { return dicas[i].rels; })), true); if (!r.estourou && r.total === 0) grupo = idx.slice(); return; }
        for (let i = ini; i < dicas.length && !grupo; i++) { idx.push(i); comb(i + 1, rest - 1); idx.pop(); }
      };
      comb(0, tam);
    }
    const g = grupo || dicas.map(function (d, i) { return i; });
    return { texto: titulo + '**Sem solução: as dicas se contradizem.** Nenhuma combinação cumpre todas ao mesmo tempo.\n\nGrupo mínimo que já briga: as dicas ' + g.map(function (i) { return i + 1; }).join(', ') + ' (' + g.map(function (i) { return (i + 1) + '. "' + dicas[i].txt + '"'; }).join('; ') + '). Confira se foram bem copiadas.' + avisoNL, analise: 'logica-grade', avisos: [LGC_AVISO] };
  }

  const sol = res.sols[0];
  const tabela = lgcMd(cats.map(function (c) { return c.rot; }), (function () { const l = []; for (let p = 0; p < n; p++) l.push(lgaLinha(cats, n, sol, p)); return l; })());
  const conf = dicas.map(function (d, i) {
    const ok = d.rels.every(function (r) {
      const pa = lgaPessoaDe(cats, n, sol, r.a.c, r.a.j);
      if (r.t === 'eq') return pa === lgaPessoaDe(cats, n, sol, r.b.c, r.b.j);
      if (r.t === 'ne') return pa !== lgaPessoaDe(cats, n, sol, r.b.c, r.b.j);
      return pa === lgaPessoaDe(cats, n, sol, r.b.c, r.b.j) || pa === lgaPessoaDe(cats, n, sol, r.d.c, r.d.j);
    });
    const vistos = {}, mostra = d.ms.filter(function (m) { const key = m.c + ':' + m.j; if (m.c === 0 || vistos[key]) return false; vistos[key] = 1; return true; })
      .map(function (m) { return lgaRotuloMen(cats, m) + ' = ' + cats[0].vals[lgaPessoaDe(cats, n, sol, m.c, m.j)]; });
    return '- ' + (i + 1) + '. ' + d.txt + (mostra.length ? ' — ' + mostra.join('; ') : '') + ' ' + (ok ? '✓' : '✗');
  }).join('\n');
  const como = '\n\n**Como cheguei:** cada pessoa tem um valor de cada categoria, sem repetir. Fixei a ordem dos nomes e testei as formas de encaixar as outras categorias (' + res.arrumacoes.toLocaleString('pt-BR') + ' arrumações no total, cortando cedo as que já quebravam uma dica). ' + res.total + (res.total === 1 ? ' sobrou.' : ' sobraram.');

  // resposta à pergunta (uma menção só)
  let respostas = null, textoResp = '';
  if (pergunta && pergunta.mk.ms.length === 1) {
    const m = pergunta.mk.ms[0];
    respostas = res.sols.map(function (s) {
      if (m.c === 0) return lgaLinha(cats, n, s, m.j).slice(1).join(', ');
      return cats[0].vals[lgaPessoaDe(cats, n, s, m.c, m.j)];
    });
  }
  const distintas = respostas ? respostas.filter(function (x, i) { return respostas.indexOf(x) === i; }) : [];
  const cap500 = res.total > res.sols.length;

  if (res.total === 1) {
    if (respostas) textoResp = '\n\n**Resposta: ' + (pergunta.mk.ms[0].c === 0 ? cats[0].vals[pergunta.mk.ms[0].j] + ' é ' + respostas[0] : respostas[0]) + '.**';
    return { texto: titulo + '**Solução única.**\n\n' + tabela + textoResp + '\n\n**Conferência das dicas:**\n' + conf + como + leituras + avisoNL, analise: 'logica-grade', avisos: [LGC_AVISO] };
  }
  // várias soluções
  let cab = '**As dicas não bastam: há ' + res.total + ' soluções.**';
  if (respostas && !cap500) {
    if (distintas.length > 1) cab += ' A resposta à pergunta muda de uma solução para outra (' + distintas.join(' / ') + '), então falta uma dica.';
    else cab += ' Ainda assim, a resposta à pergunta é a mesma em todas: **' + (pergunta.mk.ms[0].c === 0 ? cats[0].vals[pergunta.mk.ms[0].j] + ' é ' + distintas[0] : distintas[0]) + '.**';
  } else cab += ' Falta uma dica para fechar.';
  const decidido = [], aberto = [];
  for (let c = 1; c < k; c++) for (let j = 0; j < n; j++) {
    const p0 = res.sols[0][(c - 1) * n + j], fixo = res.sols.every(function (s) { return s[(c - 1) * n + j] === p0; });
    (fixo ? decidido : aberto).push(fixo ? lgaCap(cats[c].vals[j]) + ' = ' + cats[0].vals[p0] : lgaCap(cats[c].vals[j]));
  }
  return { texto: titulo + cab + '\n\nUma das soluções possíveis:\n\n' + tabela + (decidido.length ? '\n\n**Já decidido em todas as soluções:** ' + decidido.join('; ') + '.' : '') + (aberto.length ? '\n\n**Ainda em aberto:** ' + aberto.join(', ') + '.' : '') + '\n\n**Conferência das dicas (na primeira solução):**\n' + conf + como + leituras + avisoNL, analise: 'logica-grade', avisos: [LGC_AVISO] };
}
