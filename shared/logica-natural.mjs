// Lógica em linguagem corrente, no aparelho (v0.110.0): sem IA, sem rede, sem gastar cota. FONTE ÚNICA: navegador e testes.
//
//   lgnResponder(texto) -> { texto, analise, avisos } ou null (quando a mensagem não é um destes pedidos)
//
// 1) DEDUÇÃO COM FRASES ("Se Ana vai, então Bruno vai. Se Bruno vai, Carla não vai. Carla foi. Ana foi?"): sim, não ou não dá
//    para saber, conferido por tabela-verdade. Só responde quando TODAS as frases foram lidas e os fatos casam com as condicionais.
// 2) "TODO / ALGUM / NENHUM" com pergunta ("posso concluir que...?", "o que se conclui?") e com pessoa ("João é psicólogo"):
//    testa todos os desenhos possíveis dos grupos (diagrama de Venn) e mostra o contraexemplo.
// 3) NEGAÇÃO E EQUIVALÊNCIA escritas de outros jeitos ("Chove e faz frio. Qual a negação?", "equivalente de se... então...",
//    "alguém sabe", "não é verdade que nenhum...").
// 4) DESIGUALDADES ("Se A > B e B > C, então A > C?").
// 5) CAIXAS COM PLACAS ("só uma diz a verdade: onde está o ouro?").
// 6) PEGADINHAS de prova (caracol no poço, ultrapassar o 2º, meses com 28 dias, roupas, relógio que atrasa, caras seguidas).
// Na dúvida devolve null e a pergunta segue o caminho de sempre. Nomes com prefixo "lgn".
import { LGC_AVISO, lgcSA, lgcLimpaFim, lgcCap, lgcResponder } from './logica.mjs';

function lgnR(texto, analise) { return { texto: texto, analise: analise, avisos: [LGC_AVISO] }; }
function lgnFrases(s) { return (String(s).match(/[^.?!;\n]+[.?!;]*/g) || []).map(function (f) { return { t: lgcLimpaFim(f), q: /\?\s*$/.test(f) }; }).filter(function (f) { return f.t; }); }

// ------------------------------------------------------------------ 1) dedução com frases

const LGN_IRREG = { vou: 'ir', vai: 'ir', vao: 'ir', vamos: 'ir', foi: 'ir', fui: 'ir', foram: 'ir', for: 'ir', forem: 'ir', ira: 'ir', irei: 'ir', iria: 'ir', va: 'ir', ir: 'ir',
  faz: 'faz', fez: 'faz', fiz: 'faz', fizer: 'faz', fazer: 'faz', faco: 'faz', fazem: 'faz', tem: 'ter', teve: 'ter', tenho: 'ter', tiver: 'ter', ter: 'ter', tive: 'ter' };
function lgnRaiz(w) {
  if (LGN_IRREG[w]) return LGN_IRREG[w];
  if (w.length <= 3) return w;
  let r = w.replace(/(?:ando|endo|indo|arem|erem|irem|aram|eram|iram|asse|esse|isse|ara|era|ira|ava|ou|ei|eu|iu|ar|er|ir|am|em)$/, '');
  if (r === w) r = w.replace(/[aoei]$/, '');
  r = r.replace(/gu$/, 'g').replace(/qu$/, 'c');
  return r.length >= 2 ? r : w;
}
// uma oração -> { k: chave sem negação, neg, txt: texto afirmativo } ou null (tem algo que este módulo não lê)
function lgnOracao(orig) {
  const txt = lgcLimpaFim(orig).replace(/\s+/g, ' ');
  let n = ' ' + lgcSA(txt) + ' ';
  if (/[,:()"“”]| (?:e|ou|mas|porque|quando|se|que|todo|toda|todos|todas|algum|alguma|alguns|algumas|nenhum|nenhuma|ninguem|alguem|nunca|jamais|nem|talvez|as vezes|sempre) /.test(n.replace(/ as vezes /, ' talvez '))) return null;
  const neg = / nao /.test(n);
  if ((n.match(/ nao /g) || []).length > 1) return null;
  const pal = n.replace(/ nao /, ' ').trim().split(' ').filter(function (w) { return !/^(?:eu|o|a|os|as|um|uma|ao|na|no|para|pra|entao)$/.test(w); });
  // futuro falado: "vou viajar" = "viajo"
  for (let i = pal.length - 2; i >= 0; i--) if (/^(?:vou|vai|vao|vamos)$/.test(pal[i]) && /^\p{L}{3,}(?:ar|er|ir)$/u.test(pal[i + 1])) pal.splice(i, 1);
  if (!pal.length || pal.length > 8) return null;
  return { k: pal.map(lgnRaiz).join(' '), neg: neg, txt: txt.replace(/(^|\s)n[ãa]o(?=\s)/i, '').trim() };
}
function lgnDeducao(orig) {
  const fr = lgnFrases(orig);
  if (fr.length < 2) return null;
  const perg = fr[fr.length - 1];
  if (!perg.q || fr.slice(0, -1).some(function (f) { return f.q; })) return null;
  const alvoTxt = perg.t.replace(/^(?:ent[ãa]o|logo|portanto)\s*,?\s*/i, '').replace(/^(?:(?:eu )?posso (?:concluir|afirmar|dizer)|pode-se concluir|podemos concluir|d[áa] para concluir|isso significa|isso quer dizer|[ée] verdade|[ée] certo)\s+que\s+/i, '');
  const alvo = lgnOracao(alvoTxt);
  if (!alvo) return null;
  const regras = [], fatos = [];
  for (let i = 0; i < fr.length - 1; i++) {
    const f = fr[i].t;
    const m = /^(?:e\s+)?se\s+(.+?)(?:\s*,\s*ent[ãa]o\s+|\s+ent[ãa]o\s+|\s*,\s*)(.+)$/i.exec(f);
    if (m) { const s1 = /^(\p{Lu}\p{Ll}+)\s/u.exec(m[1]); const a = lgnOracao(m[1]), b = lgnOracao(s1 && !/\s/.test(m[2].trim()) ? s1[1] + ' ' + m[2] : m[2]); if (!a || !b) return null; regras.push({ a: a, b: b }); continue; }
    const d = f.split(/\s+ou\s+/i);
    if (d.length === 2) { const suj = /^(?:ou\s+)?(\p{Lu}\p{Ll}+)\s/u.exec(d[0]); const x = lgnOracao(d[0].replace(/^ou\s+/i, '')), y = lgnOracao(suj && !/\s/.test(d[1].trim()) ? suj[1] + ' ' + d[1] : d[1]); if (!x || !y) return null; fatos.push([x, y]); continue; }
    const o = lgnOracao(f.replace(/^(?:mas|ora|e|sabe-se que|sabendo que)\s+/i, '')); if (!o) return null; fatos.push([o]);
  }
  if (!regras.length || !fatos.length) return null;
  const chaves = [], nomes = [];
  const id = function (o) { let i = chaves.indexOf(o.k); if (i < 0) { i = chaves.push(o.k) - 1; nomes.push(o.txt); } return i; };
  regras.forEach(function (r) { id(r.a); id(r.b); });
  // fato que não aparece em condicional nem em outro fato: provavelmente é a mesma ideia escrita de outro jeito; não arrisca
  const solto = function (o) { return chaves.indexOf(o.k) < 0 && fatos.filter(function (g) { return g.some(function (x) { return x.k === o.k; }); }).length < 2; };
  if (fatos.some(function (g) { return g.some(solto); })) return null;
  if (chaves.indexOf(alvo.k) < 0) return null;
  fatos.forEach(function (g) { g.forEach(id); });
  if (chaves.length > 10) return null;
  const lit = function (v, o) { return !!((v >> id(o)) & 1) !== o.neg; };
  const modelos = [];
  for (let v = 0; v < (1 << chaves.length); v++) {
    if (regras.every(function (r) { return !lit(v, r.a) || lit(v, r.b); }) && fatos.every(function (g) { return g.some(function (o) { return lit(v, o); }); })) modelos.push(v);
  }
  const fala = function (o) { return (o.neg ? 'NÃO é o caso: ' : '') + nomes[id(o)]; };
  let t = '**Premissas lidas:**\n' + regras.map(function (r) { return '- se (' + fala(r.a) + '), então (' + fala(r.b) + ')'; }).concat(fatos.map(function (g) { return '- ' + g.map(fala).join(' **ou** '); })).join('\n') + '\n\n';
  if (!modelos.length) return lnd('### As premissas se contradizem\n\n' + t + 'Não há situação em que todas sejam verdadeiras ao mesmo tempo, então não se conclui nada de útil. Confira o enunciado.');
  const vals = modelos.map(function (v) { return lit(v, alvo); });
  const todas = vals.every(Boolean), nenhuma = !vals.some(Boolean);
  const q = '"' + lgcCap(perg.t) + '?"';
  if (todas || nenhuma) return lnd('### ' + (todas ? 'Sim' : 'Não') + ': ' + (todas ? 'decorre das premissas' : 'as premissas mostram o contrário') + '\n\n' + t + 'Pergunta: ' + q + '\n\nTestei todas as combinações: em toda situação que respeita as premissas, a resposta é **' + (todas ? 'sim' : 'não') + '**.');
  let dica = '';
  if (regras.some(function (r) { return fatos.some(function (g) { return g.length === 1 && g[0].k === r.b.k && g[0].neg === r.b.neg; }) && r.a.k === alvo.k; })) dica = '\n\nÉ a **falácia da afirmação do consequente**: "se P, então Q" não garante que, tendo Q, houve P (pode haver outra causa).';
  else if (regras.some(function (r) { return fatos.some(function (g) { return g.length === 1 && g[0].k === r.a.k && g[0].neg !== r.a.neg; }) && r.b.k === alvo.k; })) dica = '\n\nÉ a **falácia da negação do antecedente**: negar P não permite negar Q.';
  return lnd('### Não dá para saber\n\n' + t + 'Pergunta: ' + q + '\n\nAs premissas permitem as duas respostas: há situação em que é verdade e situação em que é falso, sem contradizer nada.' + dica);
  function lnd(x) { return lgnR(x, 'logica-deducao-frases'); }
}

// ------------------------------------------------------------------ 2) categóricas com pergunta ou com pessoa

const LGN_Q = '(todo|toda|todos|todas|nenhum|nenhuma|algum|alguma|alguns|algumas)(?:\\s+(?:os|as|o|a|dos|das|do|da))?';
function lgnTermo(s) {
  let p = lgcSA(s).trim().split(/\s+/);
  if (p.length > 1 && /^(?:um|uma|uns|umas|o|a|os|as)$/.test(p[0])) p = p.slice(1);
  return p.map(function (w) {
    if (w.length <= 3) return w;
    w = w.replace(/(oes|aes)$/, 'ao').replace(/ais$/, 'al').replace(/ns$/, 'm').replace(/(r|z)es$/, '$1').replace(/([^siu])s$/, '$1').replace(/es$/, 'e');
    return w.length > 4 ? w.replace(/[oa]$/, '') : w;
  }).join(' ');
}
const lgnSemArt = function (s) { return lgcLimpaFim(s).replace(/^(?:um|uma|uns|umas)\s+/i, ''); };
function lgnCat(orig) {
  const o = lgcLimpaFim(orig).replace(/\s+/g, ' ');
  let m = new RegExp('^' + LGN_Q + '\\s+(.+?)\\s+(n[ãa]o\\s+)?(?:é|são)\\s+(.+)$', 'i').exec(o);
  if (m) {
    const q0 = lgcSA(m[1]), neg = !!m[3];
    const q = /^tod/.test(q0) ? (neg ? 'E' : 'A') : /^nenhu/.test(q0) ? 'E' : (neg ? 'O' : 'I');
    return { q: q, s: lgnTermo(m[2]), p: lgnTermo(m[4]), sn: lgnSemArt(m[2]), pn: lgnSemArt(m[4]), txt: o };
  }
  m = /^(\p{Lu}[\p{L}]*)\s+(n[ãa]o\s+)?é\s+(.+)$/u.exec(o);
  if (m && !/^(?:todo|toda|algum|alguma|nenhum|nenhuma|isso|ele|ela|se)$/i.test(m[1]) && m[3].split(' ').length <= 5) return { q: m[2] ? 'n' : 'i', nome: m[1], p: lgnTermo(m[3]), pn: lgnSemArt(m[3]), txt: o };
  return null;
}
// todos os desenhos: quais regiões têm gente (as dos indivíduos entram obrigatoriamente)
function lgnContra(prem, concl) {
  const termos = [], nomes = [];
  prem.concat([concl]).forEach(function (c) { if (c.s && termos.indexOf(c.s) < 0) termos.push(c.s); if (termos.indexOf(c.p) < 0) termos.push(c.p); if (c.nome && nomes.indexOf(c.nome) < 0) nomes.push(c.nome); });
  if (termos.length > 4 || nomes.length > 2) return undefined;
  const nR = 1 << termos.length;
  const tem = function (r, k) { return !!((r >> termos.indexOf(k)) & 1); };
  const vale = function (c, regs, onde) {
    if (c.nome) return tem(onde[nomes.indexOf(c.nome)], c.p) === (c.q === 'i');
    const ha = function (a, b) { return regs.some(function (r) { return tem(r, c.s) === a && tem(r, c.p) === b; }); };
    return c.q === 'A' ? !ha(true, false) : c.q === 'E' ? !ha(true, true) : c.q === 'I' ? ha(true, true) : ha(true, false);
  };
  let contra = null, comGente = false;
  for (let mod = 0; mod < (1 << nR); mod++) {
    const regs = []; for (let r = 0; r < nR; r++) if ((mod >> r) & 1) regs.push(r);
    for (let w = 0; w < Math.pow(nR, nomes.length); w++) {
      const onde = nomes.map(function (_, i) { return Math.floor(w / Math.pow(nR, i)) % nR; });
      if (onde.some(function (r) { return regs.indexOf(r) < 0; })) continue;
      if (!prem.every(function (c) { return vale(c, regs, onde); }) || vale(concl, regs, onde)) continue;
      const cheio = termos.every(function (k) { return regs.some(function (r) { return tem(r, k); }); });
      if (!contra || (cheio && !comGente)) { contra = { regs: regs, onde: onde }; comGente = cheio; }
    }
  }
  return contra ? { regs: contra.regs, onde: contra.onde, comGente: comGente, termos: termos, nomes: nomes } : null;
}
function lgnCategorica(orig) {
  const fr = lgnFrases(String(orig).replace(/\s*[,.]?\s*(?:esse|este|o)\s+(?:argumento|racioc[íi]nio)\s+[ée]\s+v[áa]lido\s*\??\s*$/i, '.').replace(/\s*[,.]\s*[ée]\s+v[áa]lido\s*\??\s*$/i, '.'));
  if (!fr.length) return null;
  const quant = function (s) { return new RegExp('^' + LGN_Q + '\\s', 'i').test(s); };
  let prem = [], concl = null, pedeConclusao = false;
  const se = /^\s*(?:se|sabendo que)\s+(.+?)\s+e\s+((?:todo|toda|todos|todas|nenhum|nenhuma|algum|alguma|alguns|algumas|\p{Lu}\p{Ll}+)\s.+?)\s*,\s*(.+?)\?\s*$/iu.exec(orig);
  const TIRA = /^(?:ent[ãa]o|logo|portanto)\s*,?\s*|^(?:(?:eu )?posso (?:concluir|afirmar)|pode-se concluir|podemos concluir|d[áa] para concluir|é correto (?:concluir|afirmar))\s+que\s+/i;
  const limpa = function (s) { let a; do { a = s; s = s.replace(TIRA, ''); } while (a !== s); return s; };
  if (se && quant(se[1])) { prem = [se[1], se[2]]; concl = limpa(se[3]); }
  else {
    for (let i = 0; i < fr.length; i++) {
      const f = fr[i].t;
      if (/^(?:o que (?:se |podemos |posso )?(?:conclu[ií]r?|conclui)|qual (?:é )?a conclus[ãa]o)/i.test(f)) { pedeConclusao = true; continue; }
      if (concl) return null;
      if (fr[i].q || /^(?:logo|portanto)\b/i.test(f)) concl = limpa(f); else prem.push(f);
    }
  }
  if (!prem.length || prem.length > 3 || (!concl && !pedeConclusao)) return null;
  const P = prem.map(lgnCat); if (!P.every(Boolean)) return null;
  if (!P.some(function (c) { return !c.nome; })) return null;
  const grupos = []; P.forEach(function (c) { if (c.s) grupos.push([c.s, c.sn]); grupos.push([c.p, c.pn]); });
  const nomeDe = function (k) { return (grupos.find(function (g) { return g[0] === k; }) || [k, k])[1]; };
  const lidas = P.map(function (c, i) { return 'P' + (i + 1) + ': ' + lgcCap(c.txt); }).join('\n');
  if (pedeConclusao && !concl) {
    const todos = []; grupos.forEach(function (g) { if (todos.indexOf(g[0]) < 0) todos.push(g[0]); });
    if (P.length < 2) return null;
    const achou = [];
    const junto = function (a, b) { return P.some(function (c) { return c.s && ((c.s === a && c.p === b) || (c.s === b && c.p === a)); }); };
    todos.forEach(function (a) { todos.forEach(function (b) {
      if (a === b || junto(a, b)) return;
      ['A', 'E', 'I', 'O'].forEach(function (q) {
        if ((q === 'E' || q === 'I') && todos.indexOf(a) > todos.indexOf(b)) return;
        if (lgnContra(P, { q: q, s: a, p: b }) === null) achou.push({ A: 'Todo ' + nomeDe(a) + ' é ' + nomeDe(b), E: 'Nenhum ' + nomeDe(a) + ' é ' + nomeDe(b), I: 'Algum ' + nomeDe(a) + ' é ' + nomeDe(b), O: 'Algum ' + nomeDe(a) + ' não é ' + nomeDe(b) }[q]);
      });
    }); });
    P.filter(function (c) { return c.nome; }).forEach(function (c) { todos.forEach(function (b) {
      if (P.some(function (x) { return x.nome === c.nome && x.p === b; })) return;
      ['i', 'n'].forEach(function (q) { if (lgnContra(P, { q: q, nome: c.nome, p: b }) === null) achou.push(c.nome + (q === 'i' ? ' é ' : ' não é ') + nomeDe(b)); });
    }); });
    return lgnR('### O que se conclui\n\n' + lidas + '\n\n' + (achou.length ? achou.map(function (x) { return '**∴ ' + x + '.**'; }).join('\n') + '\n\nConferido em todos os desenhos possíveis dos grupos.' : '**Nada novo se conclui com certeza** a partir dessas premissas: toda conclusão candidata tem contraexemplo.'), 'logica-conclusao');
  }
  const C = lgnCat(concl); if (!C) return null;
  const conhecidos = grupos.map(function (g) { return g[0]; });
  if (conhecidos.indexOf(C.p) < 0 || (C.s && conhecidos.indexOf(C.s) < 0) || (C.nome && !P.some(function (c) { return c.nome === C.nome; }))) return null;
  const x = lgnContra(P, C); if (x === undefined) return null;
  const cab = x === null ? 'VÁLIDO: a conclusão decorre' : !x.comGente ? 'VÁLIDO só se todo grupo citado tiver alguém' : 'INVÁLIDO: não dá para concluir';
  let t = '### Argumento ' + cab + '\n\n' + lidas + '\n∴ ' + lgcCap(C.txt) + '\n\n';
  if (x === null) t += 'Testei todos os desenhos possíveis dos grupos (diagrama de Venn): em nenhum as premissas são verdadeiras e a conclusão falsa.';
  else if (!x.comGente) t += 'Pela lógica moderna é inválido: "todo" e "nenhum" não garantem que exista alguém no grupo, e a conclusão afirma que existe. Na visão de Aristóteles (nenhum grupo vazio), é válido.';
  else {
    const desc = function (r) { return x.termos.map(function (k) { return ((r >> x.termos.indexOf(k)) & 1 ? 'é ' : 'não é ') + nomeDe(k); }).join(', '); };
    const gente = x.nomes.map(function (n, i) { return '- ' + n + ': ' + desc(x.onde[i]); }).concat(x.regs.filter(function (r) { return x.onde.indexOf(r) < 0; }).map(function (r) { return '- alguém que ' + desc(r); }));
    t += 'Contraexemplo em que as premissas valem e a conclusão é falsa:\n' + gente.join('\n');
  }
  return lgnR(t, 'logica-categorica');
}

// ------------------------------------------------------------------ 3) negação e equivalência em outros formatos

function lgnNegEquiv(orig) {
  let m = /^(.{3,160}?)[.;]\s*(?:qual\s+(?:é\s+)?a\s+nega[çc][ãa]o(?:\s+(?:disso|dessa frase|da frase|dela))?|negue(?:\s+(?:isso|essa frase))?)\s*\??$/i.exec(orig);
  if (m && !/[.?!]/.test(m[1])) return lgcResponder('negação de ' + m[1]);
  const asp = function (s) { return lgcLimpaFim(s).replace(/^["“'‘«]+|["”'’»]+$/g, ''); };
  m = /^(?:qual\s+(?:é\s+)?[ao]\s+)?(?:nega[çc][ãa]o|oposto|contr[áa]rio)(?:\s+l[óo]gic[oa])?\s+(?:de|da frase)\s+(.+?)\s*\??$/i.exec(orig);
  if (m) {
    const f = asp(m[1]), a = /^(algu[ée]m|ningu[ée]m)\s+(?!n[ãa]o\b)(.+)$/i.exec(f);
    if (a) {
      const al = /^alg/i.test(a[1]);
      return lgnR('### Negação de "' + f + '"\n\n**Negação:** ' + (al ? 'Ninguém ' : 'Alguém ') + a[2] + '.\n\nRegra: "alguém" (existe ao menos um) e "ninguém" (não existe nenhum) são a negação um do outro.', 'logica-negacao');
    }
    if (/\bl[óo]gic[oa]\b/i.test(orig.slice(0, orig.indexOf(m[1])))) return lgcResponder('negação de "' + f + '"');
  }
  m = /^(?:se\s+)?n[ãa]o\s+é\s+verdade\s+que\s+(.+?)(?:\s*,\s*(?:o que (?:se )?conclui|ent[ãa]o o qu[êe]|o que (?:é|podemos concluir)).*)?\s*\??$/i.exec(orig);
  if (m && new RegExp('^' + LGN_Q + '\\s', 'i').test(m[1])) return lgcResponder('negação de ' + asp(m[1]));
  m = /^(?:qual\s+(?:é\s+)?(?:a\s+)?(?:(?:frase|proposi[çc][ãa]o|senten[çc]a)\s+)?)?(?:equivalente|equival[êe]ncia)(?:\s+l[óo]gica)?\s+(?:de|da|a|à)\s+(.+?)\s*\??$/i.exec(orig);
  if (m) {
    const f = asp(m[1]), c = /^se\s+(.+?)(?:\s*,\s*ent[ãa]o\s+|\s+ent[ãa]o\s+|\s*,\s*)(.+)$/i.exec(f);
    if (c && !/[¬∧∨→↔]/.test(f)) {
      const p = lgcLimpaFim(c[1]), q = lgcLimpaFim(c[2]);
      const nao = function (s) { return /\bn[ãa]o\b/i.test(s) ? s.replace(/\bn[ãa]o\s+/i, '') : 'é falso que ' + s; };
      return lgnR('### Equivalentes de "se ' + p + ', então ' + q + '"\n\n- **Contrapositiva:** se ' + nao(q) + ', então ' + nao(p) + '.\n- **Com "ou":** ' + lgcCap(nao(p)) + ' ou ' + q + '.\n\nAs três dizem a mesma coisa (p → q ≡ ¬q → ¬p ≡ ¬p ∨ q).\n\n**Não equivalem:** "se ' + q + ', então ' + p + '" (recíproca) nem "se ' + nao(p) + ', então ' + nao(q) + '" (inversa). Ajuste a concordância do português se precisar.', 'logica-equivalencia');
    }
  }
  return null;
}

// ------------------------------------------------------------------ 4) desigualdades

function lgnDesigual(orig) {
  const s = orig.replace(/>=/g, '≥').replace(/<=/g, '≤');
  const re = /(?<![\p{L}\p{N}])([a-zA-Z])\s*([<>=≥≤])\s*([a-zA-Z])(?![\p{L}\p{N}])/gu;
  const rel = []; let m;
  while ((m = re.exec(s))) rel.push({ a: m[1], op: m[2], b: m[3], txt: m[1] + ' ' + m[2] + ' ' + m[3] });
  if (rel.length < 2 || !/\?\s*$/.test(s) || !/\bent[ãa]o\b|\blogo\b|posso concluir/i.test(s)) return null;
  const resto = lgcSA(s.replace(re, ' ')).replace(/\b(?:se|e|entao|logo|posso concluir que|sabendo que|temos que|tambem|necessariamente|[eé] verdade que)\b/g, ' ').replace(/[\s,.;:?]+/g, '');
  if (resto) return null;
  const alvo = rel.pop(), vars = [];
  rel.concat([alvo]).forEach(function (r) { [r.a, r.b].forEach(function (v) { if (vars.indexOf(v) < 0) vars.push(v); }); });
  if (vars.length > 6) return null;
  const n = vars.length, ok = function (r, x) { const a = x[vars.indexOf(r.a)], b = x[vars.indexOf(r.b)]; return r.op === '>' ? a > b : r.op === '<' ? a < b : r.op === '=' ? a === b : r.op === '≥' ? a >= b : a <= b; };
  let sim = null, nao = null;
  for (let w = 0; w < Math.pow(n, n); w++) {
    const x = vars.map(function (_, i) { return Math.floor(w / Math.pow(n, i)) % n; });
    if (!rel.every(function (r) { return ok(r, x); })) continue;
    if (ok(alvo, x)) sim = sim || x; else nao = nao || x;
  }
  const ex = function (x) { return vars.map(function (v, i) { return v + ' = ' + (x[i] + 1); }).join(', '); };
  const cab = !sim && !nao ? 'As premissas se contradizem' : !nao ? 'Sim, ' + alvo.txt + ' decorre' : !sim ? 'Não: ' + alvo.txt + ' é impossível aqui' : 'Não dá para saber';
  return lgnR('### ' + cab + '\n\nPremissas: ' + rel.map(function (r) { return r.txt; }).join('; ') + '.\n\n' + (sim && nao ? 'Vale com ' + ex(sim) + ' e falha com ' + ex(nao) + '.' : 'Testei todas as ordens possíveis (com empates) entre ' + vars.join(', ') + '.'), 'logica-desigualdade');
}

// ------------------------------------------------------------------ 5) caixas com placas

function lgnCaixas(orig) {
  const n0 = lgcSA(orig).replace(/\s+/g, ' ');
  const q = /\b(so|apenas|somente|exatamente) (uma|um|duas|dois) (?:das? (?:caixas?|placas?|frases?|inscric\w+) )?(?:diz|dizem|fala|falam|esta|estao|e|sao) (?:a |com a )?(verdade\w*|mentira|mente\w*|fals\w+)/.exec(n0)
    || /\b(so|apenas|somente|exatamente) (uma|um|duas|dois) (?:das? (?:caixas?|placas?|frases?|inscric\w+) )?(mente\w*)/.exec(n0);
  const cx = /\b(caixa|porta|bau|cofre)s?\b/.exec(n0);
  if (!q || !cx) return null;
  const re = new RegExp('(?:caixa|porta|bau|cofre) (\\d|a|b|c)\\s*(?:diz|afirma)?\\s*:\\s*["“\']?([^.;"”]+)', 'g');
  const falas = []; let m;
  while ((m = re.exec(n0))) falas.push({ id: m[1], f: m[2].trim() });
  if (falas.length < 2 || falas.length > 5) return null;
  const ids = falas.map(function (x) { return x.id; });
  const preds = falas.map(function (x, i) {
    const a = /^(?:o|a) (\w+) (nao )?esta (aqui|nesta \w+|(?:na|no) (?:caixa|porta|bau|cofre) (\d|a|b|c))$/.exec(x.f);
    if (!a) return null;
    const alvo = a[4] ? ids.indexOf(a[4]) : i;
    return alvo < 0 ? null : { coisa: a[1], f: function (onde) { return (onde === alvo) !== !!a[2]; } };
  });
  if (preds.some(function (p) { return !p; })) return null;
  let quantas = /^(?:um|uma)$/.test(q[2]) ? 1 : 2;
  if (!/^verdade/.test(q[3])) quantas = falas.length - quantas;
  const sols = ids.map(function (_, i) { return i; }).filter(function (o) { return preds.filter(function (p) { return p.f(o); }).length === quantas; });
  const nome = function (i) { return cx[1].replace('bau', 'baú') + ' ' + ids[i].toUpperCase(); };
  const em = /^(?:caixa|porta)$/.test(cx[1]) ? 'na ' : 'no ';
  const tab = ids.map(function (_, o) { return '- Se estiver ' + em + nome(o) + ': placas verdadeiras = ' + preds.filter(function (p) { return p.f(o); }).length + (sols.indexOf(o) >= 0 ? ' ✔' : ''); }).join('\n');
  return lgnR('### ' + (sols.length === 1 ? 'O ' + preds[0].coisa + ' está ' + em + '**' + nome(sols[0]) + '**' : sols.length ? 'O enunciado não basta: pode estar ' + sols.map(function (i) { return em + nome(i); }).join(' ou ') : 'Enunciado impossível') + '\n\nPrecisam ser verdadeiras exatamente ' + quantas + ' placa(s). Testando cada lugar:\n' + tab, 'logica-caixas');
}

// ------------------------------------------------------------------ 6) pegadinhas de prova

function lgnPegadinha(t) {
  let m;
  if (/\b(?:caracol|lesma|sapo)\b/.test(t) && /\b(?:poco|muro|parede|arvore|poste)\b/.test(t)) {
    const h = /(?:poco|muro|parede|arvore|poste)[^.?!]{0,25}?(\d+)\s*(?:m|metros)\b|(\d+)\s*(?:m|metros)[^.?!]{0,10}(?:de )?(?:profundidade|altura)/.exec(t);
    const s = /sobe (\d+)\s*(?:m|metros)\b/.exec(t), d = /(?:desce|escorrega|cai) (\d+)/.exec(t);
    if (h && s && d) {
      const H = +(h[1] || h[2]), S = +s[1], D = +d[1];
      if (S >= H) return lgnR('### 1 dia\n\nEle sobe ' + S + ' m no primeiro dia e já passa dos ' + H + ' m.', 'logica-pegadinha');
      if (S <= D || H > 1e9) return null;
      const dias = Math.ceil((H - S) / (S - D)) + 1;
      return lgnR('### Sai no **' + dias + 'º dia**\n\nA cada dia completo (sobe e desce) avança ' + (S - D) + ' m. Mas no último dia ele sai antes de escorregar: ao fim de ' + (dias - 1) + ' noites está a ' + (dias - 1) * (S - D) + ' m, e os ' + S + ' m do dia ' + dias + ' bastam para chegar a ' + H + ' m.', 'logica-pegadinha');
    }
  }
  if ((m = /ultrapass\w+ (?:o |a )?(?:(\d+) ?[oº°]?|(segundo|terceiro|quarto|quinto))(?: (?:colocado|lugar))?/.exec(t)) && /posicao|lugar/.test(t) && /corrida|prova|maratona/.test(t)) {
    const p = m[1] ? +m[1] : { segundo: 2, terceiro: 3, quarto: 4, quinto: 5 }[m[2]];
    if (p >= 2) return lgnR('### Você fica em **' + p + 'º lugar**\n\nVocê toma a posição de quem ultrapassou (' + p + 'º), e essa pessoa cai para ' + (p + 1) + 'º. Para ficar em ' + (p - 1) + 'º seria preciso ultrapassar o ' + (p - 1) + 'º.', 'logica-pegadinha');
  }
  if (/quantos meses (?:do ano )?(?:tem|possuem) 28 dias/.test(t)) return lgnR('### Todos os **12**\n\nTodo mês tem pelo menos 28 dias; só fevereiro pode parar no 28 (ou 29 em ano bissexto).', 'logica-pegadinha');
  if ((m = /(?:^|[.;] )(?:a mae|o pai) d[eo] (\w+) tem (?:\d+|tres|quatro|cinco|seis) filh[oa]s?\s*:?\s*[^?]*\b(?:e|\.\.\.)\s*(?:\.\.\.|_+|o outro|a outra|quem|qual|\?)/.exec(t))) return lgnR('### O nome que falta é **' + lgcCap(m[1]) + '**\n\nA frase começa dizendo de quem é a mãe (ou o pai): ' + lgcCap(m[1]) + ' é um dos filhos.', 'logica-pegadinha');
  if (/quantas (?:maneiras|formas|combinacoes|opcoes)|de quantos modos/.test(t) && /vestir|combinar|lanche|cardapio|montar/.test(t) && !/ ou |sem |pelo menos|mas |exceto|nao /.test(t)) {
    const itens = []; const re = /(\d+) (camisas?|camisetas?|blusas?|calcas?|saias?|bermudas?|sapatos?|pares de sapatos?|tenis|bones?|sanduiches?|sucos?|sobremesas?|bebidas?|pratos?)\b/g; let x;
    while ((x = re.exec(t))) itens.push([+x[1], x[2]]);
    if (itens.length >= 2 && itens.length <= 5) return lgnR('### **' + itens.reduce(function (a, i) { return a * BigInt(i[0]); }, 1n) + '** maneiras\n\nPrincípio multiplicativo, escolhendo um de cada: ' + itens.map(function (i) { return i[0] + ' (' + i[1].replace('calca', 'calça') + ')'; }).join(' × ') + '.', 'logica-contagem');
  }
  if ((m = /relogio (atrasa|adianta) (\d+) (?:minutos?|min) (?:por|a cada) hora/.exec(t))) {
    const a = /(?:acertado|ajustado|certo) (?:as|a) (\d{1,2})\s*h/.exec(t), b = /(?:que horas|quanto)[^?]*?(?:as|quando forem) (\d{1,2})\s*h/.exec(t);
    if (a && b && +a[1] < 24 && +b[1] < 24) {
      const horas = (+b[1] - +a[1] + 24) % 24, dif = horas * +m[2], mostra = (((+b[1] * 60 + (m[1] === 'atrasa' ? -dif : dif)) % 1440) + 1440) % 1440;
      return lgnR('### O relógio marca **' + Math.floor(mostra / 60) + 'h' + String(mostra % 60).padStart(2, '0') + '**\n\nDas ' + a[1] + 'h às ' + b[1] + 'h (hora certa) passam ' + horas + ' h; ' + horas + ' × ' + m[2] + ' = ' + dif + ' min ' + (m[1] === 'atrasa' ? 'de atraso' : 'adiantados') + '.', 'logica-pegadinha');
    }
  }
  if (/probabilidade|chance/.test(t) && (m = /(?:tirar|sair|obter|dar) (cara|coroa) (duas|tres|quatro|cinco|\d+) vezes (?:seguidas|consecutivas)/.exec(t))) {
    const k = { duas: 2, tres: 3, quatro: 4, cinco: 5 }[m[2]] || +m[2];
    if (k >= 1 && k <= 40) return lgnR('### 1/' + 2 ** k + ' (' + String(+(100 / 2 ** k).toPrecision(4)).replace('.', ',') + '%)\n\nCada lançamento de moeda honesta é independente, com chance 1/2: multiplica-se 1/2 por si mesmo ' + k + ' vezes.', 'logica-probabilidade');
  }
  return null;
}

export function lgnResponder(texto) {
  const orig = String(texto == null ? '' : texto).trim().replace(/\s+/g, ' ');
  if (!orig || orig.length > 1500) return null;
  const t = lgcSA(orig);
  return lgnPegadinha(t) || lgnCaixas(orig) || lgnDesigual(orig) || lgnNegEquiv(orig) || lgnCategorica(orig) || lgnDeducao(orig);
}
