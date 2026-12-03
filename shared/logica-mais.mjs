// Lógica no aparelho, parte 2 (v0.53.0): sem IA, sem rede, sem gastar cota. FONTE ÚNICA: navegador e testes.
//
//   lgmResponder(texto) -> { texto, analise, avisos } ou null (quando a mensagem não é um destes pedidos)
//
// Condição necessária e/ou suficiente ("p é condição suficiente para q"); consistência de um conjunto de afirmações
// (podem ser todas verdadeiras? se não, qual é o grupo mínimo que se contradiz); conjuntos por inclusão-exclusão (2 e 3 conjuntos,
// com um valor desconhecido); probabilidade condicional de Bayes (prevalência, sensibilidade, especificidade); catálogo de falácias informais.
// Também encaminha para logica-pred.mjs (quantificadores) e logica-ordem.mjs (ordenação). Reusa o leitor de fórmulas de logica.mjs. Nomes com prefixo "lgm". Tudo conferido por enumeração ou por conta: nunca "de cabeça".

import { LGC_AVISO, LGC_VARS_MAX, lgcSA, lgcVF, lgcCap, lgcLimpaFim, lgcNovoCtx, lgcReservar, lgcLer, lgcTenta, lgcPareceFormula, lgcAval, lgcStr, lgcVariaveis, lgcOrdenar, lgcLinhas, lgcMd, lgcLegenda, lgcEmPortugues, lgcTirarEnfeite, lgcTabelaResp } from './logica.mjs';
import { lgpResponder } from './logica-pred.mjs';
import { lgoResponder } from './logica-ordem.mjs';

const lgmNum = function (x) { const r = Math.round(x * 1e6) / 1e6; return String(r).replace('.', ','); };
const lgmPct = function (x, d) { return (x * 100).toFixed(d == null ? 2 : d).replace('.', ',') + '%'; };

// ------------------------------------------------------------------ condição necessária e/ou suficiente

const LGM_COND = /^(.+?)\s+(?:[ée]|seria|ser[áa]|era)\s+(?:uma\s+)?condi[çc][ãa]o\s+(necess[áa]ria\s+e\s+suficiente|suficiente\s+e\s+necess[áa]ria|necess[áa]ria|suficiente)\s+(?:para|pra|de)\s+(?:que\s+)?(.+)$/iu;

function lgmCondicao(orig) {
  const m = LGM_COND.exec(lgcTirarEnfeite(orig).replace(/\?+\s*$/, ''));
  if (!m) return null;
  const a = lgcLimpaFim(m[1]), b = lgcLimpaFim(m[3]), tipo = lgcSA(m[2]);
  if (!a || !b) return null;
  const ctx = lgcNovoCtx(); lgcReservar(ctx, [a, b]);
  const A = lgcLer(a, ctx), B = lgcLer(b, ctx);
  const ambas = /necessaria\s+e\s+suficiente|suficiente\s+e\s+necessaria/.test(tipo), nec = !ambas && /^necessaria/.test(tipo);
  const ast = ambas ? { t: 'iff', a: A, b: B } : nec ? { t: 'imp', a: B, b: A } : { t: 'imp', a: A, b: B };
  const sa = lgcStr(A), sb = lgcStr(B);
  let t = '### "' + lgcLimpaFim(a) + '" é condição ' + (ambas ? 'necessária e suficiente' : nec ? 'necessária' : 'suficiente') + ' para "' + lgcLimpaFim(b) + '"\n\n';
  t += lgcLegenda(ctx);
  t += '**Tradução:** ' + lgcStr(ast) + '\n\n';
  if (ambas) t += '- Suficiente: ' + sa + ' → ' + sb + ' (basta A para ter B).\n- Necessária: ' + sb + ' → ' + sa + ' (sem A, não há B).\n- Juntas: ' + sa + ' ↔ ' + sb + ' (A acontece exatamente quando B acontece).\n\n';
  else if (nec) t += '- "Necessária" quer dizer que sem ela não há: a conclusão aponta de volta. Se ' + sb + ' acontece, então ' + sa + ' tem de ter acontecido.\n- Forma equivalente (contrapositiva): ¬' + (A.t === 'var' ? sa : '(' + sa + ')') + ' → ¬' + (B.t === 'var' ? sb : '(' + sb + ')') + '.\n- Ter ' + sa + ' NÃO garante ' + sb + ' (isso seria suficiente).\n\n';
  else t += '- "Suficiente" quer dizer que basta: ' + sa + ' acontecendo, ' + sb + ' acontece.\n- Forma equivalente (contrapositiva): ¬' + (B.t === 'var' ? sb : '(' + sb + ')') + ' → ¬' + (A.t === 'var' ? sa : '(' + sa + ')') + '.\n- ' + sb + ' acontecer NÃO garante ' + sa + ' (isso seria necessária).\n\n';
  const tab = lgcTabelaResp(ast, lgcNovoCtx(), 'tabela');
  if (tab) t += tab.replace(/^###[^\n]*\n\n/, '');
  t += '\n\nMacete: **S**uficiente → seta sai de quem é **S**uficiente (A → B). **N**ecessária → a seta chega nela (B → A). "Somente se" e "condição necessária" dizem a mesma coisa: "A somente se B" é A → B, e B é necessária para A.';
  return t;
}

// ------------------------------------------------------------------ consistência

function lgmPartes(s) {
  return s.split(/;|\n|\.(?=\s|$)/).map(lgcLimpaFim).filter(Boolean);
}
function lgmConsistencia(orig) {
  const n = lgcSA(orig);
  if (!/\b(?:consistentes?|inconsistentes?|consistencia|compativeis|podem\s+(?:ser\s+)?(?:todas?\s+)?verdadeiras?|ao\s+mesmo\s+tempo\s+verdadeiras?|satisfativeis|contradizem)\b/.test(n)) return null;
  const i = orig.search(/[:：]/);
  let corpo = i >= 0 ? orig.slice(i + 1) : orig.replace(/^\s*(?:ser[áa]\s+que\s+)?(?:[ée]\s+)?(?:consistentes?|inconsistentes?|compat[íi]veis)\s*\??\s*/iu, '');
  corpo = corpo.replace(/\b(?:s[ãa]o|ser[ãa]o|est[ãa]o|podem\s+ser)\b[^.;\n]*\b(?:consistentes?|inconsistentes?|compat[íi]veis|verdadeiras?)\b[^.;\n]*\??\s*$/iu, '');
  const partes = lgmPartes(corpo).filter(function (p) { return !/^(?:ser[aá]\s+que|verifique|confira|diga|veja)\b/i.test(lgcSA(p)); });
  if (partes.length < 2) return null;
  const ctx = lgcNovoCtx(); lgcReservar(ctx, partes);
  const asts = partes.map(function (p) { return lgcLer(p, ctx); });
  if (ctx.nl && /(?<![a-z])(?:todo|toda|todos|todas|nenhum|nenhuma|ninguem|algum|alguma|alguns|algumas|sempre|nunca|tudo|nada|ao\s+menos|no\s+maximo|mais\s+de|menos\s+de)(?![a-z])/.test(lgcSA(corpo))) return 'Estas afirmações têm quantificador ou quantidade (todo, nenhum, algum, sempre, nunca...). Eu só consigo conferir consistência quando cada frase é uma proposição independente, e aqui o sentido de uma interfere na outra ("todo mundo vota" e "ninguém vota" se contradizem, mas eu as leria como duas proposições soltas). Troque por letras e conectivos (p → q; ¬q...) ou pergunte em forma de silogismo ("Todo A é B. Nenhum B é C. Logo...").';
  const vs = lgcOrdenar(asts.reduce(function (acc, a) { return Object.assign(acc, lgcVariaveis(a)); }, {}));
  if (vs.length > LGC_VARS_MAX) return 'Há ' + vs.length + ' proposições (' + (1 << vs.length) + ' linhas). Eu confiro até ' + LGC_VARS_MAX + '; divida o conjunto ou use uma planilha.';
  const linhas = lgcLinhas(vs);
  const okTodas = function (idx, e) { return idx.every(function (k) { return lgcAval(asts[k], e); }); };
  const todos = asts.map(function (_, k) { return k; });
  const modelo = linhas.find(function (e) { return okTodas(todos, e); });
  let t = '### As afirmações podem ser todas verdadeiras? ' + (modelo ? 'SIM (consistentes)' : 'NÃO (inconsistentes)') + '\n\n' + lgcLegenda(ctx);
  t += asts.map(function (a, k) { return 'A' + (k + 1) + ': ' + lgcStr(a) + (lgcSA(partes[k]).replace(/\s+/g, '') === lgcSA(lgcStr(a)).replace(/\s+/g, '') ? '' : '  — ' + partes[k]); }).join('\n') + '\n\n';
  if (modelo) {
    t += '**Consistentes.** Existe uma situação em que todas valem: ' + vs.map(function (v) { return v + ' = ' + lgcVF(modelo[v]); }).join(', ') + '.\n\n';
    t += lgcMd(vs.concat(asts.map(function (_, k) { return 'A' + (k + 1); })), linhas.filter(function (e) { return okTodas(todos, e); }).slice(0, 16).map(function (e) { return vs.map(function (v) { return lgcVF(e[v]); }).concat(asts.map(function () { return 'V'; })); })) + '\n\nEssas são as linhas (até 16) em que todas são verdadeiras.' + (ctx.nl ? '\n\nCuidado: cada frase foi lida como uma proposição separada. Se duas delas falam da mesma coisa com palavras diferentes, escreva igual e peça de novo.' : '');
  } else {
    // grupo mínimo que já se contradiz: tenta tirar uma afirmação de cada vez
    let nucleo = todos.slice();
    for (let k = 0; k < todos.length; k++) {
      const sem = nucleo.filter(function (x) { return x !== todos[k]; });
      if (sem.length && !linhas.some(function (e) { return okTodas(sem, e); })) nucleo = sem;
    }
    t += '**Inconsistentes.** Em nenhuma das ' + linhas.length + ' linhas todas são verdadeiras ao mesmo tempo.\n\n';
    t += 'Grupo mínimo que já se contradiz: ' + nucleo.map(function (k) { return 'A' + (k + 1); }).join(', ') + (nucleo.length < asts.length ? ' (as outras não participam do conflito).' : ' (nenhuma pode sair).');
    t += '\n\nUm conjunto inconsistente permite concluir QUALQUER coisa (todo argumento a partir dele é válido), mas isso não serve de prova: é sinal de que alguma premissa precisa mudar.';
  }
  return t;
}

// ------------------------------------------------------------------ conjuntos (inclusão-exclusão)

const LGM_CHAVE = '([A-Ca-c](?:\\s*[∩∪]\\s*[A-Ca-c]){0,2})';
function lgmChaveConj(s, letras) {
  const l = s.replace(/\s+/g, '').toUpperCase();
  if (l.indexOf('∪') >= 0) {
    const cj = l.split('∪').sort().join('');
    return cj === letras.slice().sort().join('') ? 'U' : null;
  }
  return l.split('∩').sort().join('');
}
function lgmConjuntos(orig) {
  if (!/(?:\bn\s*\(|\|[^|]{1,12}\|)/i.test(orig) || !/(?:conjuntos?|uni[ãa]o|interse[çc][ãa]o|inclus[ãa]o|elementos|pessoas|alunos|\bn\s*\()/i.test(orig)) return null;
  const re = new RegExp('(?:\\bn\\s*\\(\\s*' + LGM_CHAVE + '\\s*\\)|\\|\\s*' + LGM_CHAVE + '\\s*\\|)\\s*=\\s*(\\d+(?:[.,]\\d+)?)', 'gi');
  const raw = []; let m;
  while ((m = re.exec(orig))) raw.push([m[1] || m[2], m[3]]);
  if (!raw.length) return null;
  const todasL = {}; raw.forEach(function (r) { (r[0].match(/[A-Ca-c]/g) || []).forEach(function (c) { todasL[c.toUpperCase()] = 1; }); });
  const nS = todasL.C ? 3 : 2, letras = nS === 3 ? ['A', 'B', 'C'] : ['A', 'B'];
  const v = {};
  for (const r of raw) {
    const k = lgmChaveConj(r[0], letras);
    if (!k) return 'Só sei ' + (nS === 3 ? 'a união dos três conjuntos (A ∪ B ∪ C)' : 'a união A ∪ B') + ': n(' + lgcLimpaFim(r[0]) + ') não é um dos valores que eu aceito.';
    v[k] = parseFloat(r[1].replace(',', '.'));
  }
  const norm = lgcSA(orig);
  const tot = /(?:total|universo|ao todo|no total|grupo de)\D{0,15}(\d+)/.exec(norm) || /(\d+)\s+(?:pessoas|alunos|elementos|clientes|familias)\s+no\s+total/.exec(norm);
  if (tot && v.T == null) v.T = parseInt(tot[1], 10);
  const fora = /(?:nenhum\s+d\w+\s+(?:dois|tres|conjuntos)|nenhum\s+dos\s+\w+|fora\s+(?:dos|de)\s+\w+)\D{0,12}(\d+)/.exec(norm);
  if (fora && v.N == null) v.N = parseInt(fora[1], 10);
  const sub = function (k) { return k.split('').sort().join(''); };
  const eqs = nS === 2
    ? [[['U', 1], ['A', -1], ['B', -1], ['AB', 1]], [['T', 1], ['U', -1], ['N', -1]]]
    : [[['U', 1], ['A', -1], ['B', -1], ['C', -1], ['AB', 1], ['AC', 1], ['BC', 1], ['ABC', -1]], [['T', 1], ['U', -1], ['N', -1]]];
  Object.keys(v).forEach(function (k) { if (k !== 'U' && k !== 'T' && k !== 'N') { const s2 = sub(k); if (s2 !== k) { v[s2] = v[k]; delete v[k]; } } });
  const nome = function (k) { return k === 'U' ? 'n(' + letras.join(' ∪ ') + ')' : k === 'T' ? 'total' : k === 'N' ? 'fora de todos' : 'n(' + k.split('').join(' ∩ ') + ')'; };
  const passos = [];
  for (let rod = 0; rod < 6; rod++) {
    for (const eq of eqs) {
      const faltam = eq.filter(function (c) { return v[c[0]] == null; });
      if (faltam.length === 1) {
        const f = faltam[0], resto = eq.filter(function (c) { return c !== f; }).reduce(function (s2, c) { return s2 + c[1] * v[c[0]]; }, 0);
        v[f[0]] = -resto / f[1]; passos.push(nome(f[0]) + ' = ' + lgmNum(v[f[0]]) + '  (pela equação ' + eq.map(function (c, i) { return (i ? (c[1] > 0 ? ' + ' : ' − ') : (c[1] < 0 ? '−' : '')) + (c[0] === 'U' ? 'n(' + letras.join(' ∪ ') + ')' : c[0] === 'T' ? 'total' : c[0] === 'N' ? 'fora' : 'n(' + c[0].split('').join(' ∩ ') + ')'); }).join('') + ' = 0)');
      }
    }
  }
  const dados = Object.keys(v).filter(function (k) { return !passos.some(function (p) { return p.indexOf(nome(k) + ' =') === 0; }); });
  let t = '### Conjuntos: inclusão-exclusão com ' + nS + ' conjuntos\n\n**Fórmula:** ' + (nS === 2 ? 'n(A ∪ B) = n(A) + n(B) − n(A ∩ B)' : 'n(A ∪ B ∪ C) = n(A) + n(B) + n(C) − n(A ∩ B) − n(A ∩ C) − n(B ∩ C) + n(A ∩ B ∩ C)') + '\nSe há total: total = união + fora de todos.\n\n';
  t += '**Dados:** ' + (dados.map(function (k) { return nome(k) + ' = ' + lgmNum(v[k]); }).join('; ') || '—') + '\n\n';
  if (!passos.length) return t + 'Não há nada para descobrir: todos os valores já foram dados (ou faltam dois ou mais, e uma equação só resolve UMA incógnita). Diga quais valores você tem.';
  t += '**Passos:**\n' + passos.map(function (p) { return '- ' + p; }).join('\n') + '\n\n';
  const bad = Object.keys(v).filter(function (k) { return v[k] < 0 || Math.abs(v[k] - Math.round(v[k])) > 1e-9; });
  if (bad.length) return t + '**Atenção:** o resultado de ' + bad.map(nome).join(', ') + ' deu negativo ou não inteiro. Os dados são impossíveis (contagem de pessoas não pode ser assim). Confira os números.';
  if (nS === 2 && v.A != null && v.B != null && v.AB != null) {
    if (v.AB > Math.min(v.A, v.B)) return t + '**Atenção:** a interseção (' + v.AB + ') não pode ser maior que um dos conjuntos. Dados impossíveis.';
    t += '**Regiões do diagrama:** só A = ' + (v.A - v.AB) + '; só B = ' + (v.B - v.AB) + '; A e B = ' + v.AB + (v.N != null ? '; fora = ' + v.N : '') + '.';
  } else if (nS === 3 && ['A', 'B', 'C', 'AB', 'AC', 'BC', 'ABC'].every(function (k) { return v[k] != null; })) {
    const r = { ABC: v.ABC, AB: v.AB - v.ABC, AC: v.AC - v.ABC, BC: v.BC - v.ABC };
    r.A = v.A - r.AB - r.AC - v.ABC; r.B = v.B - r.AB - r.BC - v.ABC; r.C = v.C - r.AC - r.BC - v.ABC;
    if (Object.keys(r).some(function (k) { return r[k] < 0; })) return t + '**Atenção:** alguma região do diagrama daria negativa. Dados impossíveis.';
    t += '**Regiões do diagrama:** só A = ' + r.A + '; só B = ' + r.B + '; só C = ' + r.C + '; só A e B = ' + r.AB + '; só A e C = ' + r.AC + '; só B e C = ' + r.BC + '; os três = ' + r.ABC + (v.N != null ? '; fora = ' + v.N : '') + '.';
  }
  return t + '\n\nDica: comece pelo centro do diagrama (a interseção) e vá para fora; assim nenhum elemento é contado duas vezes.';
}

// ------------------------------------------------------------------ probabilidade de Bayes

function lgmValor(txt, rotulo) {
  const m = new RegExp('(?:' + rotulo + ')[^0-9]{0,25}(\\d+(?:[.,]\\d+)?)\\s*(%|por\\s*cento)?', 'i').exec(txt);
  if (!m) return null;
  let x = parseFloat(m[1].replace(',', '.'));
  if (m[2]) x /= 100; else if (x > 1) x /= 100;
  return x >= 0 && x <= 1 ? x : null;
}
function lgmBayes(orig) {
  const n = lgcSA(orig);
  if (!/(?:prevalencia|incidencia|taxa\s+base|probabilidade\s+previa)/.test(n) || !/(?:sensibilidade|especificidade|falso[s]?\s+positivo|taxa\s+de\s+acerto)/.test(n)) return null;
  const P = lgmValor(n, 'prevalencia|incidencia|taxa\\s+base|probabilidade\\s+previa');
  let Se = lgmValor(n, 'sensibilidade|taxa\\s+de\\s+verdadeiro[s]?\\s+positivo[s]?|acerta\\s+nos\\s+doentes');
  let Sp = lgmValor(n, 'especificidade|taxa\\s+de\\s+verdadeiro[s]?\\s+negativo[s]?');
  const FP = lgmValor(n, 'falso[s]?\\s+positivo[s]?');
  if (Sp == null && FP != null) Sp = 1 - FP;
  if (P == null || Se == null || Sp == null) return 'Para calcular preciso de três números: prevalência, sensibilidade e especificidade (ou taxa de falsos positivos). Exemplo: "prevalência 1%, sensibilidade 90%, especificidade 95%: qual a chance de ter a condição com teste positivo?"';
  const N = 100000, doentes = Math.round(N * P), sadios = N - doentes, vp = Math.round(doentes * Se), fn = doentes - vp, vn = Math.round(sadios * Sp), fp = sadios - vn;
  const vpp = vp + fp ? vp / (vp + fp) : null, vpn = vn + fn ? vn / (vn + fn) : null;
  let t = '### Teste positivo: qual a chance real? (teorema de Bayes)\n\n**Dados:** prevalência ' + lgmPct(P) + '; sensibilidade ' + lgmPct(Se) + '; especificidade ' + lgmPct(Sp) + '.\n\n';
  t += '**Em ' + N.toLocaleString('pt-BR') + ' pessoas:**\n\n' + lgcMd(['', 'Teste positivo', 'Teste negativo', 'Total'], [['Tem a condição', String(vp), String(fn), String(doentes)], ['Não tem', String(fp), String(vn), String(sadios)], ['Total', String(vp + fp), String(fn + vn), String(N)]]) + '\n\n';
  if (vpp != null) t += '**Valor preditivo positivo (VPP):** ' + vp + ' ÷ ' + (vp + fp) + ' = **' + lgmPct(vpp) + '** — entre os que testam positivo, esta fração realmente tem a condição.\n';
  if (vpn != null) t += '**Valor preditivo negativo (VPN):** ' + vn + ' ÷ ' + (vn + fn) + ' = **' + lgmPct(vpn) + '** — entre os que testam negativo, esta fração realmente não tem.\n';
  t += '\nBayes: P(condição | positivo) = P(positivo | condição) × P(condição) ÷ P(positivo) = ' + lgmNum(Se) + ' × ' + lgmNum(P) + ' ÷ ' + lgmNum(Se * P + (1 - Sp) * (1 - P)) + '.\n\n';
  if (vpp != null && vpp < 0.5 && P < 0.2) t += 'Leitura: com condição rara, a maior parte dos positivos é falso positivo, mesmo com teste bom. É a "falácia da taxa-base": ignorar a prevalência. ';
  t += 'Isto é conta de probabilidade com os números que você deu; não é diagnóstico nem substitui avaliação profissional. Sensibilidade e especificidade de um instrumento real vêm do manual dele.';
  return t;
}

// ------------------------------------------------------------------ falácias informais

const LGM_FAL = [
  { id: 'ad-hominem', nome: 'Ad hominem (ataque à pessoa)', re: /ad\s*hominem|ataque\s+a\s+pessoa|ataque\s+pessoal/, def: 'Rejeitar o argumento atacando quem o apresenta, e não as razões dele.', ex: '"Você não pode opinar sobre o benefício, nem terminou a faculdade."', resp: 'Separe quem fala do que é dito: o argumento vale ou cai pelas razões, não pelo caráter ou pela biografia de quem o diz.' },
  { id: 'espantalho', nome: 'Espantalho', re: /espantalho|straw\s*man/, def: 'Distorcer ou exagerar a posição do outro e atacar a versão distorcida.', ex: '"Você quer revisar o protocolo? Então quer acabar com todas as regras."', resp: 'Reformule a posição original ("o que eu disse foi...") e peça que respondam a ela.' },
  { id: 'falsa-dicotomia', nome: 'Falsa dicotomia (falso dilema)', re: /falsa\s+dicotomia|falso\s+dilema|preto\s+e\s+branco/, def: 'Apresentar só duas opções quando existem outras.', ex: '"Ou a família aceita o serviço hoje, ou não quer ajuda."', resp: 'Mostre uma terceira opção. A falácia some quando há alternativa intermediária.' },
  { id: 'apelo-autoridade', nome: 'Apelo à autoridade', re: /apelo\s+a\s+autoridade|ad\s*verecundiam/, def: 'Tratar algo como verdadeiro só porque uma autoridade disse, sem as razões, ou citar autoridade fora da sua área.', ex: '"Um famoso ator disse que esse tratamento funciona."', resp: 'Consultar especialista na área é razoável; o problema é a autoridade ser o único apoio ou não ter competência naquele assunto.' },
  { id: 'ad-populum', nome: 'Apelo à popularidade (ad populum)', re: /ad\s*populum|apelo\s+a\s+popularidade|apelo\s+ao\s+povo|apelo\s+a\s+maioria/, def: 'Concluir que algo é verdadeiro ou certo porque muita gente acredita ou faz.', ex: '"Todo mundo faz assim, então está certo."', resp: 'Quantidade de adeptos não é evidência de verdade. Peça as razões.' },
  { id: 'ladeira', nome: 'Ladeira escorregadia', re: /ladeira\s+escorregadia|bola\s+de\s+neve|slippery/, def: 'Afirmar que um primeiro passo levará, sem prova, a uma cadeia de consequências extremas.', ex: '"Se flexibilizarmos esta regra, daqui a pouco ninguém cumprirá nenhuma."', resp: 'Pergunte pela força de cada elo: cada passo precisa de justificativa própria.' },
  { id: 'peticao-principio', nome: 'Petição de princípio (círculo vicioso)', re: /peticao\s+de\s+principio|circulo\s+vicioso|raciocinio\s+circular|begging\s+the\s+question/, def: 'A conclusão já está embutida nas premissas: o argumento "prova" o que já supôs.', ex: '"A norma é justa porque o que é justo está na norma."', resp: 'Procure uma premissa que só repita a conclusão com outras palavras.' },
  { id: 'post-hoc', nome: 'Falsa causa (post hoc)', re: /post\s*hoc|falsa\s+causa|correlacao\s+(?:nao\s+)?(?:e|implica)\s+causa|cum\s+hoc/, def: 'Concluir que A causou B só porque A veio antes de B (ou aparecem juntos).', ex: '"Depois que mudou de turma, o aluno piorou; a turma é a causa."', resp: 'Peça outras explicações possíveis (terceiro fator, acaso, causa inversa) e comparação com casos sem A.' },
  { id: 'generalizacao', nome: 'Generalização apressada', re: /generalizacao\s+apressada|generalizacao\s+indevida|amostra\s+pequena/, def: 'Tirar uma regra geral de poucos casos ou de casos não representativos.', ex: '"Atendi duas famílias dessa região e faltaram; as famílias de lá não se comprometem."', resp: 'Pergunte: quantos casos, como foram escolhidos, e há contraexemplos?' },
  { id: 'tu-quoque', nome: 'Tu quoque ("e você?")', re: /tu\s*quoque|e\s+voce\s+tambem/, def: 'Responder a uma crítica apontando que quem criticou também faz o mesmo.', ex: '"Você me cobra pontualidade, mas já chegou atrasado."', resp: 'A incoerência de quem critica não torna a crítica falsa.' },
  { id: 'ignorancia', nome: 'Apelo à ignorância', re: /apelo\s+a\s+ignorancia|ad\s*ignorantiam/, def: 'Dizer que algo é verdadeiro porque ninguém provou que é falso (ou o contrário).', ex: '"Não há prova de que não funciona, então funciona."', resp: 'Quem afirma carrega o ônus da prova; falta de prova contrária não é prova.' },
  { id: 'arenque', nome: 'Arenque vermelho (desvio do assunto)', re: /arenque\s+vermelho|red\s+herring|desvio\s+d[eo]\s+assunto|fugir\s+do\s+assunto/, def: 'Introduzir um assunto irrelevante para desviar a atenção da questão.', ex: '"Falar de fila de atendimento? Mas e o orçamento do ano passado?"', resp: 'Reconheça o outro tema e volte à pergunta original.' },
  { id: 'apelo-emocao', nome: 'Apelo à emoção', re: /apelo\s+a\s+emocao|apelo\s+emocional|apelo\s+a\s+piedade/, def: 'Usar medo, pena ou raiva no lugar de razões para convencer.', ex: '"Pense nas crianças: quem é contra essa medida não tem coração."', resp: 'Emoção pode ser relevante, mas não substitui evidência. Pergunte o que a medida realmente faz.' },
  { id: 'no-true-scotsman', nome: 'Nenhum verdadeiro escocês (mudar a definição)', re: /verdadeiro\s+escoces|no\s+true\s+scotsman|mudar\s+a\s+definicao/, def: 'Diante de um contraexemplo, redefinir o grupo para excluí-lo.', ex: '"Nenhum profissional dedicado falta." — "Mas o João faltou." — "Então não é dedicado."', resp: 'Veja se a definição foi alterada só para salvar a afirmação.' },
  { id: 'composicao-divisao', nome: 'Composição e divisão', re: /falacia\s+d[ae]\s+(?:composicao|divisao)|composicao\s+e\s+divisao/, def: 'Composição: o que vale para as partes valeria para o todo. Divisão: o que vale para o todo valeria para cada parte.', ex: '"O time é excelente, logo cada jogador é excelente."', resp: 'Propriedade do conjunto nem sempre passa para os elementos, e vice-versa.' },
];
function lgmFalacia(orig) {
  const n = lgcSA(orig);
  const hit = LGM_FAL.find(function (f) { return f.re.test(n); });
  const pede = /\b(?:falacia|falacias|sofisma|argumento\s+falho|o\s+que\s+e|explique|exemplo|significa)\b/.test(n);
  if (hit && (pede || /^[\s"]*(?:ad\s*hominem|espantalho|ladeira|post\s*hoc|tu\s*quoque|arenque)/.test(n))) {
    return '### ' + hit.nome + '\n\n**O que é:** ' + hit.def + '\n\n**Exemplo:** ' + hit.ex + '\n\n**Como responder:** ' + hit.resp + '\n\nEsta é uma falácia INFORMAL: depende do conteúdo e do contexto, e não de uma forma que se confira por tabela-verdade. O que se confere por tabela é a falácia FORMAL (afirmação do consequente, negação do antecedente). Um argumento com falácia pode ter conclusão verdadeira; ele só não a prova.';
  }
  if (/\b(?:quais|lista|principais|tipos)\b.*\bfalacias?\b|\bfalacias?\b.*\b(?:quais|lista|principais|tipos)\b|\blista\s+de\s+falacias\b/.test(n)) {
    return '### Falácias informais que eu explico\n\n' + LGM_FAL.map(function (f) { return '- **' + f.nome + '**: ' + f.def; }).join('\n') + '\n\nPergunte, por exemplo, "o que é espantalho?" para ver exemplo e como responder. As falácias formais (afirmação do consequente, negação do antecedente) eu confiro por tabela-verdade quando você escreve o argumento.';
  }
  return null;
}

// ------------------------------------------------------------------ roteador

export function lgmResponder(texto) {
  const orig = String(texto == null ? '' : texto).trim();
  if (!orig || orig.length > 4000) return null;
  const feito = function (t, analise) { return { texto: t, analise: analise, avisos: [LGC_AVISO] }; };
  const etapas = [['logica-condicao', lgmCondicao], ['logica-consistencia', lgmConsistencia], ['logica-bayes', lgmBayes], ['logica-conjuntos', lgmConjuntos], ['logica-falacia', lgmFalacia]];
  const ext = lgcTenta(function () { return lgpResponder(orig) || lgoResponder(orig); });
  if (ext && ext.texto) return ext;
  for (const e of etapas) {
    const r = lgcTenta(function () { return e[1](orig); });
    if (typeof r === 'string') return feito(r, e[0]);
    if (r && r.erro && e[0] !== 'logica-falacia' && lgcPareceFormula(orig) && e[0] === 'logica-condicao') return feito('Não consegui ler isso como lógica. ' + r.erro, 'logica-erro');
  }
  return null;
}
