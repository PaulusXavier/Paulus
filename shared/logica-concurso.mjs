// Lógica de concurso no aparelho (v0.57.0): sem IA, sem rede, sem gastar cota. FONTE ÚNICA: navegador e testes.
//
//   lgqResponder(texto) -> { texto, analise, avisos } ou null (quando a mensagem não é um destes problemas)
//
// 1) QUEM É O CULPADO ("Ana: fui eu. Bia: foi a Ana. Carla: não fui eu. Apenas uma diz a verdade. Quem é a culpada?"):
//    enumera culpado × quem diz a verdade e CONFERE cada fala. Diz se a resposta é única ou se o enunciado não basta.
// 2) AFIRMAÇÕES SOBRE A PRÓPRIA LISTA ("1. Exatamente uma afirmação desta lista é falsa. 2. Exatamente duas ...").
//    Enumera as 2^n combinações de verdadeiro/falso e mostra as que não se contradizem.
// 3) PARENTESCO POR CADEIA ("Qual o parentesco do filho do filho do meu avô comigo?"): compõe as relações numa árvore
//    genealógica e lista TODAS as possibilidades (ex.: o filho do meu pai pode ser meu irmão ou eu mesmo).
// Só lê o que entende por inteiro: fala que não consegue ler faz o módulo calar (e a IA responde). Nomes com prefixo "lgq".

import { LGC_AVISO, lgcSA } from './logica.mjs';

const lgqRes = function (texto, analise) { return { texto: texto, analise: analise, avisos: [LGC_AVISO] }; };
const LGQ_NUM = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, nenhum: 0, nenhuma: 0, ninguem: 0 };
const lgqNumero = function (w) { w = lgcSA(w); if (/^\d+$/.test(w)) return parseInt(w, 10); return Object.prototype.hasOwnProperty.call(LGQ_NUM, w) ? LGQ_NUM[w] : null; };

// ------------------------------------------------------------------ 1) culpado

const LGQ_DIZ = '(?:disse|diz|afirmou|afirma|declarou|declara|falou|fala|garantiu|garante|alegou|alega|jurou|jura)';

function lgqClausula(c, speaker, nomes) {
  // devolve função (culpado, verdades) -> bool, ou null
  c = c.trim().replace(/^(?:que\s+|e\s+|mas\s+)+/, '').replace(/\s+/g, ' ');
  if (!c) return null;
  const idx = function (s) { for (let i = 0; i < nomes.length; i++) if (lgcSA(nomes[i]) === lgcSA(s)) return i; return -1; };
  const nm = '(' + nomes.map(function (x) { return lgcSA(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|') + ')';
  let m;
  if (/^(?:eu\s+)?(?:fui\s+eu|sou\s+(?:o\s+|a\s+)?culpad[oa]|(?:eu\s+)?(?:fiz|roubei|quebrei|cometi|peguei)\b.*|eu\s+sou\s+(?:o\s+|a\s+)?(?:autor|autora|ladrao|ladra))$/.test(c)) return function (cu) { return cu === speaker; };
  if (/^(?:nao\s+fui\s+eu|eu\s+nao\s+(?:fui|sou|fiz|roubei|quebrei|cometi|peguei)\b.*|(?:eu\s+)?sou\s+inocente|nao\s+sou\s+(?:o\s+|a\s+)?culpad[oa]|nao\s+fiz\b.*|nao\s+roubei\b.*|nao\s+quebrei\b.*)$/.test(c)) return function (cu) { return cu !== speaker; };
  if (c === 'eu') return function (cu) { return cu === speaker; };
  if ((m = new RegExp('^(?:o\\s+|a\\s+)?culpad[oa]\\s+(?:e|foi)\\s+(?:o\\s+|a\\s+)?' + nm + '$').exec(c))) { const i = idx(m[1]); return function (cu) { return cu === i; }; }
  if ((m = new RegExp('^(?:o\\s+|a\\s+)?culpad[oa]\\s+nao\\s+(?:e|foi)\\s+(?:o\\s+|a\\s+)?' + nm + '$').exec(c))) { const i = idx(m[1]); return function (cu) { return cu !== i; }; }
  if ((m = new RegExp('^(?:o\\s+|a\\s+)?' + nm + '\\s+(?:e|foi)\\s+(?:o\\s+|a\\s+)?(?:culpad[oa]|autor[a]?|ladrao|ladra|quem\\s+(?:fez|roubou|quebrou))$').exec(c))) { const i = idx(m[1]); return function (cu) { return cu === i; }; }
  if ((m = new RegExp('^(?:foi|e|fez|foi\\s+o|foi\\s+a|foi\\s+quem\\s+fez)\\s+(?:o\\s+|a\\s+)?' + nm + '$').exec(c))) { const i = idx(m[1]); return function (cu) { return cu === i; }; }
  if ((m = new RegExp('^(?:o\\s+|a\\s+)?' + nm + '\\s+(?:e\\s+)?(?:inocente|nao\\s+(?:e|foi)\\s+(?:o\\s+|a\\s+)?(?:culpad[oa]|autor[a]?|ladrao|ladra))$').exec(c))) { const i = idx(m[1]); return function (cu) { return cu !== i; }; }
  if ((m = new RegExp('^nao\\s+(?:foi|e|fez)\\s+(?:o\\s+|a\\s+)?' + nm + '$').exec(c))) { const i = idx(m[1]); return function (cu) { return cu !== i; }; }
  if ((m = new RegExp('^(?:o\\s+|a\\s+)?' + nm + '\\s+(?:mente|esta\\s+mentindo|e\\s+mentiros[oa]|nao\\s+(?:diz|fala)\\s+a\\s+verdade|nao\\s+esta\\s+falando\\s+a\\s+verdade)$').exec(c))) { const i = idx(m[1]); return function (cu, t) { return !t[i]; }; }
  if ((m = new RegExp('^(?:o\\s+|a\\s+)?' + nm + '\\s+(?:diz|fala|esta\\s+falando|esta\\s+dizendo)\\s+a\\s+verdade$').exec(c))) { const i = idx(m[1]); return function (cu, t) { return !!t[i]; }; }
  return null;
}

function lgqCulpado(orig, n) {
  if (!/\b(?:culpad[oa]s?|ladrao|ladra|autor[a]?\s+d[oae]|quem\s+(?:roubou|quebrou|fez|cometeu|pegou|foi o responsavel))\b/.test(n) || !/\b(?:apenas|somente|so|exatamente|todos|ninguem)\b/.test(n)) return null;
  const limpo = String(orig).replace(/["“”‘’«»]/g, '').replace(/\r/g, '');
  const sentencas = limpo.split(/(?<=[.;!?\n])\s+|\n+/).map(function (s) { return s.trim(); }).filter(Boolean);
  const falas = []; // { nome, conteudo }
  // formato "Nome: conteúdo" ou "Nome disse: conteúdo"
  const reFala = new RegExp('^([A-ZÀ-Ý][\\p{L}]+)\\s*(?:' + LGQ_DIZ + ')?\\s*[:,]\\s*(.+?)[.;!?]*$', 'u');
  const reFala2 = new RegExp('^([A-ZÀ-Ý][\\p{L}]+)\\s+' + LGQ_DIZ + '\\s+(?:que\\s+)?(.+?)[.;!?]*$', 'u');
  const resto = [];
  for (let i = 0; i < sentencas.length; i++) {
    const s = sentencas[i].replace(/^[-*•\d.)\s]+(?=[A-ZÀ-Ý])/, '');
    let m = reFala.exec(s) || reFala2.exec(s);
    if (m && !/\bum d(?:eles|elas)\b/.test(lgcSA(s)) && !/^(?:apenas|somente|exatamente|todos|ninguem)$/i.test(lgcSA(m[1]))) falas.push({ nome: m[1], txt: m[2] }); else resto.push(sentencas[i]);
  }
  if (falas.length < 2 || falas.length > 7) return null;
  const nomes = falas.map(function (f) { return f.nome; });
  if (new Set(nomes.map(lgcSA)).size !== nomes.length) return null;
  // cada fala vira uma conjunção/disjunção de cláusulas
  const conteudos = [];
  for (let i = 0; i < falas.length; i++) {
    const c = lgcSA(falas[i].txt).replace(/[.!?]+$/, '');
    let partes, modo = 'e';
    if (/\bou\b/.test(c)) { partes = c.split(/\s+ou\s+|,\s*ou\s+/); modo = 'ou'; }
    else partes = c.split(/\s*,\s*|\s+e\s+|\s+mas\s+/);
    const fs = [];
    for (let j = 0; j < partes.length; j++) { const f = lgqClausula(partes[j], i, nomes); if (!f) return null; fs.push(f); }
    conteudos.push(function (cu, t) { return modo === 'ou' ? fs.some(function (f) { return f(cu, t); }) : fs.every(function (f) { return f(cu, t); }); });
  }
  // condição sobre quantos dizem a verdade / mentem
  const regra = lgcSA(resto.join(' '));
  const n2 = nomes.length;
  let cond = null, descr = '';
  let m = /\b(apenas|somente|so|exatamente)\s+(um|uma|dois|duas|tres|quatro|cinco|\d+)\s+(?:d\w+\s+)?(?:\w+\s+)?(?:(?:esta|estao)\s+)?(diz|disse|fala|falou|falam|dizem|disseram|falaram|falando|dizendo|mente|mentem|mentiu|mentiram|mentindo)/.exec(regra);
  if (m) {
    const k = lgqNumero(m[2]); const liar = /^ment/.test(m[3]);
    if (k === null) return null;
    cond = function (t) { return t.filter(function (x) { return x === !liar; }).length === k; };
    descr = 'exatamente ' + k + (liar ? ' mente' + (k > 1 ? 'm' : '') : ' diz' + (k > 1 ? 'em' : '') + ' a verdade');
  } else if ((m = /\btodos\s+(?:eles\s+)?(mentem|mentiram|falam\s+a\s+verdade|dizem\s+a\s+verdade|disseram\s+a\s+verdade)/.exec(regra))) {
    const liar = /^ment/.test(m[1]); cond = function (t) { return t.every(function (x) { return x === !liar; }); }; descr = liar ? 'todos mentem' : 'todos dizem a verdade';
  } else if (/\bninguem\s+(?:diz|fala|disse|falou)\s+a\s+verdade/.test(regra)) { cond = function (t) { return t.every(function (x) { return !x; }); }; descr = 'ninguém diz a verdade'; }
  if (!cond) return null;
  const sols = [];
  for (let cu = 0; cu < n2; cu++) for (let mask = 0; mask < (1 << n2); mask++) {
    const t = []; for (let i = 0; i < n2; i++) t.push(!!((mask >> i) & 1));
    if (!cond(t)) continue;
    let ok = true;
    for (let i = 0; i < n2 && ok; i++) if (conteudos[i](cu, t) !== t[i]) ok = false;
    if (ok) sols.push({ cu: cu, t: t });
  }
  let txt = '### Quem é o culpado\n\n**Falas lidas:**\n' + falas.map(function (f) { return '- ' + f.nome + ': ' + f.txt; }).join('\n') + '\n\n**Regra do enunciado:** ' + descr + '. Um só culpado. Testei ' + n2 + ' × ' + (1 << n2) + ' combinações (quem é o culpado × quem diz a verdade) e conferi cada fala.\n\n';
  if (!sols.length) txt += '**Nenhuma combinação funciona**: as falas e a regra se contradizem (ou li alguma fala de modo diferente do seu). Confira o enunciado.';
  else {
    const culpados = Array.from(new Set(sols.map(function (s) { return s.cu; })));
    if (sols.length === 1) txt += '**Resposta: o culpado é ' + nomes[sols[0].cu] + '.** Dizem a verdade: ' + (nomes.filter(function (x, i) { return sols[0].t[i]; }).join(', ') || 'ninguém') + '. Mentem: ' + (nomes.filter(function (x, i) { return !sols[0].t[i]; }).join(', ') || 'ninguém') + '.';
    else if (culpados.length === 1) txt += '**Resposta: o culpado é ' + nomes[culpados[0]] + '**, mas há ' + sols.length + ' jeitos de distribuir quem fala a verdade (isso o enunciado não decide).';
    else txt += '**O enunciado não basta**: há ' + sols.length + ' combinações possíveis, com culpado diferente em cada grupo (' + culpados.map(function (c) { return nomes[c]; }).join(', ') + ').';
  }
  return lgqRes(txt, 'logica-culpado');
}

// ------------------------------------------------------------------ 2) afirmações sobre a própria lista

function lgqItemLista(s) {
  const c = lgcSA(s).replace(/[.;!]+$/, '').replace(/\s+/g, ' ').trim();
  const sujeito = '(?:d[ao]s\\s+)?(?:as\\s+)?(?:afirmac(?:ao|oes)|afirmativas?|frases?|sentencas?|itens?|assertivas?|proposicoes?)';
  const lugar = '(?:\\s+(?:desta|nesta|dessa|nessa|da|na)\\s+(?:lista|prova|quadro|folha|sequencia)|\\s+(?:acima|abaixo|aqui|dessa lista|desta lista))?';
  let m;
  const cont = function (kind, k, vf) {
    const v = /^verdad/.test(vf);
    return function (t) { const q = t.filter(function (x) { return x === v; }).length; return kind === 'ex' ? q === k : kind === 'min' ? q >= k : q <= k; };
  };
  if ((m = new RegExp('^(?:nesta lista,?\\s+)?(exatamente|pelo\\s+menos|ao\\s+menos|no\\s+maximo|no\\s+minimo)\\s+(\\d+|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez)\\s+' + sujeito + lugar + '\\s+(?:e|sao|esta|estao)?\\s*(verdadeir|fals)\\w*$').exec(c)) || (m = new RegExp('^(?:nesta lista,?\\s+)?(exatamente|pelo\\s+menos|ao\\s+menos|no\\s+maximo|no\\s+minimo)\\s+(\\d+|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez)\\s+(?:d\\w+\\s+)?' + sujeito + '?' + lugar + '\\s+(?:e|sao|esta|estao)?\\s*(verdadeir|fals)\\w*$').exec(c))) {
    const k = lgqNumero(m[2]); if (k === null) return null;
    return cont(/exat/.test(m[1]) ? 'ex' : /maximo/.test(m[1]) ? 'max' : 'min', k, m[3]);
  }
  if ((m = new RegExp('^(?:nesta lista,?\\s+)?(?:nenhuma|nenhum)\\s+' + sujeito.replace('(?:d[ao]s\\s+)?', '') + lugar + '\\s+(?:e|esta)\\s+(verdadeir|fals)\\w*$').exec(c))) return cont('ex', 0, m[1]);
  if ((m = new RegExp('^(?:nesta lista,?\\s+)?(?:todas|todos)\\s+(?:as\\s+|os\\s+)?' + sujeito.replace('(?:d[ao]s\\s+)?(?:as\\s+)?', '') + lugar + '\\s+(?:sao|estao)\\s+(verdadeir|fals)\\w*$').exec(c))) { const v = /^verdad/.test(m[1]); return function (t) { return t.every(function (x) { return x === v; }); }; }
  return null;
}
function lgqLista(orig, n) {
  if (!/\b(?:afirmac|afirmativ|frase|sentenc|assertiv|iten)/.test(n) || !/\b(?:lista|abaixo|acima|quadro|prova)\b/.test(n) || /\banterior/.test(n)) return null;
  const itens = [];
  const re = /(?:^|\n)\s*(?:\d+|[a-j])[.)\-:]\s*([^\n]+)/gi;
  let m;
  while ((m = re.exec(orig))) itens.push(m[1].trim());
  if (itens.length < 2) { const p = orig.split(/\s+(?=\d+[.)]\s)/).slice(1).map(function (x) { return x.replace(/^\d+[.)]\s*/, '').trim(); }); if (p.length >= 2) { itens.length = 0; Array.prototype.push.apply(itens, p); } }
  if (itens.length < 2 || itens.length > 12) return null;
  const fs = [];
  for (let i = 0; i < itens.length; i++) { const f = lgqItemLista(itens[i]); if (!f) return null; fs.push(f); }
  const N = itens.length, sols = [];
  for (let mask = 0; mask < (1 << N); mask++) {
    const t = []; for (let i = 0; i < N; i++) t.push(!!((mask >> i) & 1));
    let ok = true;
    for (let i = 0; i < N && ok; i++) if (fs[i](t) !== t[i]) ok = false;
    if (ok) sols.push(t);
  }
  let txt = '### Afirmações sobre a própria lista\n\n**Itens lidos:**\n' + itens.map(function (x, i) { return (i + 1) + '. ' + x; }).join('\n') + '\n\nTestei as ' + (1 << N) + ' combinações de verdadeiro/falso; cada item tem de ser verdadeiro exatamente quando o que ele diz é o caso.\n\n';
  if (!sols.length) txt += '**Nenhuma combinação é coerente**: a lista se contradiz (ou li algum item diferente do que você quis dizer).';
  else if (sols.length === 1) { const t = sols[0]; txt += '**Única solução:** ' + t.map(function (v, i) { return (i + 1) + ' ' + (v ? 'verdadeira' : 'falsa'); }).join('; ') + '. Há ' + t.filter(Boolean).length + ' verdadeira' + (t.filter(Boolean).length === 1 ? '' : 's') + ' e ' + t.filter(function (v) { return !v; }).length + ' falsa' + (t.filter(function (v) { return !v; }).length === 1 ? '' : 's') + '.'; }
  else txt += '**' + sols.length + ' soluções coerentes** (o enunciado não decide):\n' + sols.map(function (t, k) { return (k + 1) + '. ' + t.map(function (v, i) { return (i + 1) + (v ? 'V' : 'F'); }).join(' '); }).join('\n');
  return lgqRes(txt, 'logica-lista');
}

// ------------------------------------------------------------------ 3) parentesco

// Cada palavra vira passos primitivos: P = ir ao pai/mãe, C = ir a um filho, S = ir a um irmão (outra pessoa, mesmos pais).
const LGQ_PASSOS = { pai: 'P', mae: 'P', avo: 'PP', bisavo: 'PPP', filho: 'C', filha: 'C', neto: 'CC', neta: 'CC', bisneto: 'CCC', bisneta: 'CCC', irmao: 'S', irma: 'S', tio: 'PS', tia: 'PS', sobrinho: 'SC', sobrinha: 'SC', primo: 'PSC', prima: 'PSC' };
const LGQ_SEXO = { pai: 'm', mae: 'f', filho: 'm', filha: 'f', irmao: 'm', irma: 'f', neto: 'm', neta: 'f', bisneto: 'm', bisneta: 'f', tio: 'm', tia: 'f', sobrinho: 'm', sobrinha: 'f', primo: 'm', prima: 'f' };

// Simula a árvore: cada nó é (a, caminho): ancestral de nível a na linha de "eu" e depois uma descida por filhos numerados.
// Em C e S a pessoa pode ser alguém já visitado ou uma nova: devolve TODAS as relações possíveis (u, d).
function lgqComposto(passos) {
  const chaveNo = function (a, path) { return a + '|' + path.join('.'); };
  let estados = [{ a: 0, path: [], filhos: {}, prox: 1 }];
  const clone = function (e) { const f = {}; for (const k in e.filhos) f[k] = e.filhos[k].slice(); return { a: e.a, path: e.path.slice(), filhos: f, prox: e.prox }; };
  const conhecidos = function (e, a, path) { return e.filhos[chaveNo(a, path)] || []; };
  const addFilho = function (e, a, path, k) { const kk = chaveNo(a, path); if (!e.filhos[kk]) e.filhos[kk] = []; if (e.filhos[kk].indexOf(k) < 0) e.filhos[kk].push(k); };
  const sobe = function (e) { if (e.path.length) e.path.pop(); else e.a += 1; };
  for (let i = 0; i < passos.length; i++) {
    const prox = [];
    for (let j = 0; j < estados.length; j++) {
      const e = estados[j];
      if (passos[i] === 'P') { const t = clone(e); sobe(t); prox.push(t); continue; }
      if (passos[i] === 'C') {
        const ks = conhecidos(e, e.a, e.path);
        for (let q = 0; q < ks.length; q++) { const t = clone(e); t.path.push(ks[q]); prox.push(t); }
        if (!e.path.length && e.a >= 1) { const t = clone(e); t.a -= 1; prox.push(t); } // o filho que está na linha de "eu"
        const t2 = clone(e); const k = t2.prox++; addFilho(t2, e.a, e.path, k); t2.path.push(k); prox.push(t2);
        continue;
      }
      // S: sobe ao pai e desce a OUTRO filho
      const t0 = clone(e);
      const veio = e.path.length ? e.path[e.path.length - 1] : 'linha';
      sobe(t0);
      const ks = conhecidos(t0, t0.a, t0.path);
      for (let q = 0; q < ks.length; q++) if (ks[q] !== veio) { const t = clone(t0); t.path.push(ks[q]); prox.push(t); }
      const t2 = clone(t0); const k = t2.prox++; addFilho(t2, t0.a, t0.path, k); t2.path.push(k); prox.push(t2);
    }
    const vistos = {}, unicos = [];
    for (let j = 0; j < prox.length; j++) { const k = prox[j].a + '|' + prox[j].path.join('.') + '|' + JSON.stringify(prox[j].filhos); if (!vistos[k]) { vistos[k] = 1; unicos.push(prox[j]); } }
    estados = unicos.slice(0, 5000);
  }
  const rs = {};
  for (let i = 0; i < estados.length; i++) rs[estados[i].a + ',' + estados[i].path.length] = [estados[i].a, estados[i].path.length];
  return Object.keys(rs).map(function (k) { return rs[k]; }).sort(function (x, y) { return x[0] - y[0] || x[1] - y[1]; });
}

function lgqNomeParentesco(u, d, sexo) {
  const f = sexo === 'f', M = function (a, b) { return f ? b : a; };
  const asc = [['você mesmo', 'você mesma'], ['pai', 'mãe'], ['avô', 'avó'], ['bisavô', 'bisavó'], ['trisavô', 'trisavó'], ['tataravô', 'tataravó']];
  const des = [null, ['filho', 'filha'], ['neto', 'neta'], ['bisneto', 'bisneta'], ['trineto', 'trineta'], ['tataraneto', 'tataraneta']];
  if (d === 0) return u < asc.length ? M(asc[u][0], asc[u][1]) : 'ancestral direto de ' + u + 'º grau';
  if (u === 0) return d < des.length ? M(des[d][0], des[d][1]) : 'descendente direto de ' + d + 'º grau';
  if (u === 1 && d === 1) return M('irmão', 'irmã');
  if (d === 1) return u === 2 ? M('tio', 'tia') : u === 3 ? M('tio-avô', 'tia-avó') : M('tio', 'tia') + ' de ' + (u - 1) + 'º grau acima';
  if (u === 1) return d === 2 ? M('sobrinho', 'sobrinha') : d === 3 ? M('sobrinho-neto', 'sobrinha-neta') : M('sobrinho', 'sobrinha') + ' de ' + d + 'º grau abaixo';
  if (u === d) return M('primo', 'prima') + ' de ' + (u - 1) + 'º grau' + (u === 2 ? ' (primo-irmão)' : '');
  return M('primo', 'prima') + ' de ' + (Math.min(u, d) - 1) + 'º grau, ' + Math.abs(u - d) + ' geração' + (Math.abs(u - d) > 1 ? 'ões' : '') + (u > d ? ' acima' : ' abaixo') + ' de você';
}

function lgqParentesco(orig, n) {
  if (!/\b(?:parentesco|relacao|que (?:e|seria|sera) (?:de|para) mim|o que (?:e|sera|seria) (?:de|para) mim|quem (?:e|seria|sera)|e meu|e minha|o que (?:meu|minha)|para mim|de mim|comigo)\b/.test(n) || !/\b(?:meu|minha)\b/.test(n)) return null;
  const rel = '(pai|mae|filho|filha|irmao|irma|avo|neto|neta|bisavo|bisneto|bisneta|tio|tia|sobrinho|sobrinha|primo|prima)';
  const re = new RegExp('(?:^|[^a-z])(?:o|a)?\\s*(' + rel + '(?:\\s+(?:do|da|de)\\s+(?:o\\s+|a\\s+)?' + rel + ')*)\\s+(?:do|da|de)\\s+(?:meu|minha)\\s+' + rel + '(?![a-z])');
  const m = re.exec(n.replace(/[?!,;]/g, ' '));
  if (!m) return null;
  const ordem = m[0].match(new RegExp('\\b' + rel + '\\b', 'g'));
  if (!ordem || ordem.length < 2 || ordem.length > 6) return null;
  const interno = ordem.slice().reverse();
  const passos = interno.map(function (w) { return LGQ_PASSOS[w]; }).join('');
  // pai/mãe depois de ir a um filho depende do outro genitor (cônjuge), que a árvore não conhece: não arrisco
  if (/C.*P/.test(passos)) return null;
  const ext = ordem[0];
  let sexo = LGQ_SEXO[ext];
  if (!sexo) { const t = String(orig).toLowerCase(); const mm = (ext === 'avo' ? /(?:^|[^\p{L}])av([ôó])(?![\p{L}])/u : /bisav([ôó])(?![\p{L}])/u).exec(t); sexo = mm ? (mm[1] === 'ô' ? 'm' : 'f') : '?'; }
  const rs = lgqComposto(passos.split(''));
  if (!rs.length) return null;
  const nomes = [];
  for (let i = 0; i < rs.length; i++) {
    const nm = sexo === '?' ? lgqNomeParentesco(rs[i][0], rs[i][1], 'm') + ' / ' + lgqNomeParentesco(rs[i][0], rs[i][1], 'f') : lgqNomeParentesco(rs[i][0], rs[i][1], sexo);
    if (nomes.indexOf(nm) < 0) nomes.push(nm);
  }
  let txt = '### Parentesco\n\n**Cadeia lida** (de dentro para fora, a partir de você): ' + interno.join(' → ') + '.\n\n';
  if (nomes.length === 1) txt += '**Resposta: ' + nomes[0] + '** de você.';
  else txt += '**Depende de quem são as pessoas.** Possibilidades: ' + nomes.map(function (x) { return '**' + x + '**'; }).join(' ou ') + '. Isso acontece quando a cadeia sobe a um pai ou avô e desce de novo: a pessoa pode ser você mesmo, um irmão, um tio... O mais comum nas provas é supor pessoas diferentes de você; aí vale a possibilidade mais distante.';
  txt += '\n\nMétodo: monto a árvore da família, subindo (pai, mãe, avô...) e descendo (filho, neto...) a cada relação, e anoto todos os casos em que duas pessoas podem ser a mesma. Só trato cadeias de sangue; casamento (cunhado, sogro, genro) e cadeias que sobem de novo depois de descer a um filho (ex.: a mãe do filho do meu irmão) dependem do cônjuge e eu não calculo.';
  return lgqRes(txt, 'logica-parentesco');
}

// ------------------------------------------------------------------ porta

export function lgqAjudaTexto() {
  return 'Lógica de concurso no aparelho, sem IA:\n- "Ana: fui eu. Bia: foi a Ana. Carla: não fui eu. Apenas uma diz a verdade. Quem é a culpada?"\n- lista numerada: "1. Exatamente uma afirmação desta lista é falsa. 2. Exatamente duas afirmações desta lista são falsas."\n- "Qual o parentesco do filho do filho do meu avô comigo?"';
}

export function lgqResponder(texto) {
  const orig = String(texto == null ? '' : texto).trim();
  if (!orig || orig.length > 6000) return null;
  const n = lgcSA(orig).replace(/\s+/g, ' ');
  try { return lgqCulpado(orig, n) || lgqLista(orig, n) || lgqParentesco(orig, n) || null; } catch (e) { return null; }
}
