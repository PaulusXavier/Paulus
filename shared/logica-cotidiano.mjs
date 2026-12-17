// Lógica do dia a dia: argumento em frases, conjuntos, casa dos pombos, parentesco,
// fila, balança e charadas clássicas. Local, sem rede. Na dúvida, retorna null.
import { LGC_AVISO, lgcSA } from './logica.mjs';

const R = (texto, analise) => ({ texto, analise, avisos: [LGC_AVISO] });
const NUM = { uma: 1, um: 1, duas: 2, dois: 2, tres: 3, quatro: 4, cinco: 5 };
const num = (s) => NUM[s] ?? Number(s);

function argumento(t) {
  const m = /^se ([^.,]+?)(?:, ?(?:entao )?| entao )([^.]+)\. ([^.]+)\. (?:logo|portanto),? ([^.?]+)[.?]/.exec(t);
  if (!m || !/valido|valida|correto|conclu/.test(t)) return null;
  const radicais = (s) => s.split(/\s+/).filter((w) => w.length > 2 && w !== 'nao').map((w) => w.slice(0, 4)).sort().join(' ');
  const ler = (s) => {
    const k = radicais(s), neg = /\bnao\b/.test(s);
    for (const [p, base] of [['p', m[1]], ['q', m[2]]]) if (k && k === radicais(base)) return { p, v: neg === /\bnao\b/.test(base) };
    return null;
  };
  const b = ler(m[3]), c = ler(m[4]);
  if (!b || !c || b.p === c.p) return null;
  let nome, ok = false, porque;
  if (b.p === 'p' && b.v && c.v) { nome = 'Modus ponens'; ok = true; porque = 'A condição aconteceu, então a consequência segue.'; }
  else if (b.p === 'q' && !b.v && !c.v) { nome = 'Modus tollens'; ok = true; porque = 'A consequência não aconteceu, então a condição também não.'; }
  else if (b.p === 'q' && b.v && c.v) { nome = 'Falácia da afirmação do consequente'; porque = 'A consequência pode ter acontecido por outra causa.'; }
  else if (b.p === 'p' && !b.v && !c.v) { nome = 'Falácia da negação do antecedente'; porque = 'Sem a condição, a consequência ainda pode acontecer por outro motivo.'; }
  else return null;
  return R(`### ${ok ? 'Argumento válido' : 'Argumento inválido'}\n\n**${nome}.** ${porque}\n\n- p: ${m[1]}\n- q: ${m[2]}`, 'logica-argumento');
}

function conjuntos(t) {
  if (!/nenhu/.test(t)) return null;
  const m = /(?:grupo de|de|entre|ha|sao) (\d+) [^,.]+, (\d+) [^,.]+?(?:,| e) (\d+) [^,.]+? e (\d+) [^,.]*?(?:as duas|os dois|ambos|ambas)/.exec(t);
  if (!m) return null;
  const [T, A, B, I] = m.slice(1).map(Number), U = A + B - I;
  if (I > Math.min(A, B) || U > T) return R('Os números são **inconsistentes**: a interseção ou a união passa do limite. Confira os dados.', 'logica-conjuntos-dois');
  return R(`### Dois conjuntos\n\n- Só o primeiro: ${A} − ${I} = ${A - I}\n- Só o segundo: ${B} − ${I} = ${B - I}\n- Os dois: ${I}\n- Pelo menos um: ${A} + ${B} − ${I} = ${U}\n- **Nenhum: ${T} − ${U} = ${T - U}**`, 'logica-conjuntos-dois');
}

function pombos(t) {
  if (!/garant|certeza/.test(t)) return null;
  const m = /\b(\d+|duas|dois|tres|quatro|cinco)\b[^?]{0,50}?mesmo (mes|dia da semana|signo)/.exec(t);
  if (!m) return null;
  const n = num(m[1]), k = m[2] === 'dia da semana' ? 7 : 12;
  if (n < 2) return null;
  return R(`### Princípio da casa dos pombos\n\nHá ${k} opções. No pior caso, cada uma recebe ${n - 1}: ${k} × ${n - 1} = ${k * (n - 1)}. A próxima pessoa completa o grupo.\n\n**Resposta: ${k * (n - 1) + 1}**`, 'logica-pombos');
}

function parentesco(orig) {
  const N = '([A-ZÀ-Ý][\\p{L}]+)';
  const fatos = [...orig.matchAll(new RegExp(`${N} é (filho|filha|irmão|irmã) de ${N}`, 'gu'))];
  const q = new RegExp(`[Oo] que ${N} é (?:de|do|da|para) ${N}`, 'u').exec(orig);
  if (fatos.length !== 2 || !q) return null;
  const [[, a, r1, b], [, c, r2, d]] = fatos;
  if (b !== c || !r1.startsWith('filh') || a === d) return null;
  const f = r1 === 'filha', irmao = r2.startsWith('irm');
  let rel;
  if (q[1] === d && q[2] === a) rel = irmao ? 'tio (ou tia, se for mulher)' : 'avô (ou avó, se for mulher)';
  else if (q[1] === a && q[2] === d) rel = irmao ? (f ? 'sobrinha' : 'sobrinho') : (f ? 'neta' : 'neto');
  else return null;
  // irmão de quem é pai/mãe: "B é irmão de D" torna D tio de A
  return R(`**${q[1]}** é ${rel} de **${q[2]}**.\n\n- ${a} é ${r1} de ${b}\n- ${b} é ${r2} de ${d}`, 'logica-parentesco-cadeia');
}

function fila(t) {
  if (!/fila/.test(t) || !/quant[ao]s/.test(t)) return null;
  const a = /(\d+)[ºªo°]?[^,.?0-9]{0,30}?(?:da frente|a partir da frente|do comeco|do inicio)/.exec(t);
  const b = /(\d+)[ºªo°]?[^,.?0-9]{0,30}?(?:de tras|do fim|do final)/.exec(t);
  if (!a || !b) return null;
  return R(`A pessoa é contada duas vezes, então: ${a[1]} + ${b[1]} − 1 = **${+a[1] + +b[1] - 1} pessoas**.`, 'logica-fila');
}

function balanca(t) {
  const m = /(\d+) (?:bolas|moedas|esferas|pecas)/.exec(t);
  if (!m || !/balanca|pesage/.test(t) || !/mais (pesada|leve)/.test(t) || /diferente/.test(t)) return null;
  const n = Number(m[1]);
  if (n < 2 || n > 100000) return null;
  let k = 0;
  for (let c = 1; c < n; c *= 3) k++;
  return R(`### Balança de dois pratos\n\nCada pesagem tem 3 resultados (esquerda, direita, equilíbrio). Divida os suspeitos em 3 grupos o mais iguais possível e fique com o grupo indicado.\n\n**Mínimo que garante: ${k} pesagem(ns)**, pois 3^${k} ≥ ${n}.`, 'logica-balanca');
}

function charadas(t, orig) {
  const p = /(?:pai|mae) d[eoa] ([A-ZÀ-Ý]\p{L}+) tem (?:\d+|tres|quatro|cinco) filh[oa]s?/u.exec(orig.replace(/mãe/g, 'mae'));
  if (p && /qual (?:e )?o nome d/.test(t)) return R(`**${p[1]}.** O enunciado já diz que é o pai (ou a mãe) de ${p[1]}; a sequência dos outros nomes é distração.`, 'logica-charada-nome');
  if (/caixas?/.test(t) && /rotul|etiquet/.test(t) && /errad|trocad/.test(t) && /mist/.test(t)) {
    return R('**Uma única fruta, da caixa rotulada “mistas”.** Como o rótulo está errado, ela só tem um tipo, e a fruta revela qual. Das outras duas, a que tem o rótulo do tipo que sobrou não pode ser dele, então é a mista; a última fica com o restante.', 'logica-charada-caixas');
  }
  return null;
}

export function lgtResponder(texto) {
  const orig = String(texto ?? '').trim();
  if (!orig || orig.length > 600) return null;
  const t = lgcSA(orig).replace(/\s+/g, ' ');
  return argumento(t) || conjuntos(t) || pombos(t) || parentesco(orig) || fila(t) || balanca(t) || charadas(t, orig);
}
