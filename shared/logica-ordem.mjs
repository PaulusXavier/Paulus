// Ordenação lógica no aparelho (v0.53.0): "Ana é mais alta que Bia. Bia é mais alta que Carla. Quem é a mais baixa?"
// Sem IA, sem rede, sem gastar cota. FONTE ÚNICA: navegador e testes.
//
//   lgoResponder(texto) -> { texto, analise, avisos } ou null
//
// Lê comparações entre nomes próprios (mais alto/baixo, velho/novo, rápido/lento, pesado/leve, forte/fraco, rico/pobre, grande/pequeno,
// antes/depois, à esquerda/à direita, acima/abaixo) de UMA só dimensão por problema, enumera todas as ordens possíveis (até 8 nomes)
// e diz se a ordem é única, o que fica decidido e o que fica em aberto. Não lê "imediatamente", "ao lado de", "entre" nem empates.
// Nomes com prefixo "lgo".

import { LGC_AVISO, lgcSA } from './logica.mjs';

// dimensão: [palavra do lado "à frente" (1) e do lado "atrás" (-1)]; "frente" = primeiro da lista
const LGO_DIM = {
  altura: { rot: ['do mais alto ao mais baixo', 'altura'], mais: ['alto', 'alta', 'altos', 'altas'], menos: ['baixo', 'baixa', 'baixos', 'baixas'] },
  idade: { rot: ['do mais velho ao mais novo', 'idade'], mais: ['velho', 'velha', 'mais velho'], menos: ['novo', 'nova', 'jovem'] },
  velocidade: { rot: ['do mais rápido ao mais lento', 'velocidade'], mais: ['rapido', 'rapida'], menos: ['lento', 'lenta'] },
  peso: { rot: ['do mais pesado ao mais leve', 'peso'], mais: ['pesado', 'pesada'], menos: ['leve'] },
  forca: { rot: ['do mais forte ao mais fraco', 'força'], mais: ['forte'], menos: ['fraco', 'fraca'] },
  riqueza: { rot: ['do mais rico ao mais pobre', 'riqueza'], mais: ['rico', 'rica'], menos: ['pobre'] },
  tamanho: { rot: ['do maior ao menor', 'tamanho'], mais: ['grande', 'maior'], menos: ['pequeno', 'pequena', 'menor'] },
  qualidade: { rot: ['do melhor ao pior', 'qualidade'], mais: ['melhor'], menos: ['pior'] },
};
const LGO_NOME = '([A-ZÀ-Ý][\\p{L}]*)';
const lgoSA = lgcSA;

function lgoDimensao(pal) {
  const w = lgoSA(pal);
  for (const k of Object.keys(LGO_DIM)) { if (LGO_DIM[k].mais.indexOf(w) >= 0) return { dim: k, lado: 1 }; if (LGO_DIM[k].menos.indexOf(w) >= 0) return { dim: k, lado: -1 }; }
  return null;
}
const LGO_RELPOS = { antes: ['tempo', 1], depois: ['tempo', -1], esquerda: ['horizontal', 1], direita: ['horizontal', -1], acima: ['vertical', 1], abaixo: ['vertical', -1] };
const LGO_ROT_POS = { tempo: 'do primeiro ao último, na ordem de chegada ou ocorrência', horizontal: 'da esquerda para a direita', vertical: 'de cima para baixo' };

function lgoLer(orig) {
  const rel = []; let dim = null; const nomes = {}; const mistura = [];
  const reg = function (a, b, d, lado) {
    nomes[a] = 1; nomes[b] = 1;
    if (dim && dim !== d) mistura.push(d); dim = dim || d;
    rel.push(lado === 1 ? [a, b] : [b, a]); // [à frente, atrás]
  };
  let m;
  const r1 = new RegExp(LGO_NOME + '\\s+(?:(?:[ée]|est[áa]|ficou|chegou|foi|nasceu|corre)\\s+)?(?:mais\\s+)?(\\p{L}+)\\s+(?:do\\s+|da\\s+)?que\\s+(?:o\\s+|a\\s+)?' + LGO_NOME, 'gu');
  while ((m = r1.exec(orig))) { const d = lgoDimensao(m[2]); if (d) reg(m[1], m[3], d.dim, d.lado); }
  const r2 = new RegExp(LGO_NOME + '\\s+(?:(?:chegou|ficou|foi|est[áa]|fica|vem|nasceu|saiu|passou)\\s+)?(?:(?:[àa]|ao)\\s+)?(antes|depois|esquerda|direita|acima|abaixo)\\s+(?:de|do|da)\\s+(?:o\\s+|a\\s+)?' + LGO_NOME, 'gu');
  while ((m = r2.exec(orig))) { const p = LGO_RELPOS[lgoSA(m[2])]; reg(m[1], m[3], p[0], p[1]); }
  return { rel: rel, dim: dim, nomes: Object.keys(nomes), mistura: mistura };
}
function lgoPerms(n, ok) {
  const out = [], usados = [], cur = [];
  (function rec() {
    if (cur.length === n) { out.push(cur.slice()); return; }
    for (let i = 0; i < n; i++) { if (usados[i]) continue; usados[i] = true; cur.push(i); if (ok(cur)) rec(); cur.pop(); usados[i] = false; }
  })();
  return out;
}
const lgoLista = function (a) { return a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1]; };

function lgoPergunta(orig, dim) {
  const n = lgoSA(orig);
  const q = /\bquem\b[^?.]*\b(?:mais\s+)?(\p{L}+)/u.exec(n);
  if (/\bquem\b/.test(n) && /\bprimeir[oa]\b|\bquem\s+(?:[ée]|foi|ficou|chegou|vem)\s+(?:o\s+|a\s+)?(?:primeir)/.test(n)) return { topo: true };
  if (/\bquem\b/.test(n) && /\bultim[oa]\b/.test(n)) return { topo: false };
  if (q) {
    const md = /\bmais\s+(\p{L}+)/u.exec(n.slice(n.search(/\bquem\b/)));
    if (md) { const d = lgoDimensao(md[1]); if (d && d.dim === dim) return { topo: d.lado === 1 }; }
    const ps = /\bquem\b[^?.]*?\b(antes|depois|esquerda|direita|acima|abaixo)\b/.exec(n);
    if (ps) return { topo: LGO_RELPOS[ps[1]][1] === 1, pos: true };
  }
  return null;
}
export function lgoResponder(texto) {
  const orig = String(texto == null ? '' : texto).trim();
  if (!orig || orig.length > 3000) return null;
  const L = lgoLer(orig);
  if (L.rel.length < 2 || L.nomes.length < 3) return null;
  const feito = function (t) { return { texto: t, analise: 'logica-ordem', avisos: [LGC_AVISO] }; };
  if (L.mistura.length) return feito('Vi comparações de mais de uma dimensão (por exemplo altura e idade) no mesmo problema. Eu só ordeno uma dimensão por vez; separe em dois pedidos.');
  if (/\b(?:imediatamente|logo\s+(?:antes|depois)|ao\s+lado|entre\s+[A-ZÀ-Ý]|mesma\s+altura|empat|junto\s+d[eao])/iu.test(orig)) return feito('Vi "imediatamente", "ao lado", "entre" ou empate. Eu só leio comparações simples do tipo "A é mais alto que B". Reescreva só com esse tipo de frase, ou resolva à mão com um desenho.');
  if (L.nomes.length > 8) return feito('São ' + L.nomes.length + ' nomes; eu ordeno até 8.');
  const nomes = L.nomes, idx = {}; nomes.forEach(function (x, i) { idx[x] = i; });
  const rel = L.rel.map(function (r) { return [idx[r[0]], idx[r[1]]]; });
  const sol = lgoPerms(nomes.length, function (p) {
    const pos = {}; p.forEach(function (x, i) { pos[x] = i; });
    return rel.every(function (r) { return pos[r[0]] == null || pos[r[1]] == null || pos[r[0]] < pos[r[1]]; });
  });
  const dim = L.dim, rotulo = LGO_DIM[dim] ? LGO_DIM[dim].rot[0] : LGO_ROT_POS[dim];
  let t = '### Ordenação (' + (LGO_DIM[dim] ? LGO_DIM[dim].rot[1] : dim) + ')\n\n**Dados lidos:**\n' + L.rel.map(function (r) { return '- ' + r[0] + ' vem antes de ' + r[1] + ' (' + rotulo + ')'; }).join('\n') + '\n\n';
  if (!sol.length) return feito(t + '**Os dados se contradizem:** nenhuma ordem satisfaz todas as frases (há um ciclo, como A > B, B > C e C > A). Confira o enunciado.');
  const pergunta = lgoPergunta(orig, dim), sep = LGO_DIM[dim] ? ' > ' : ' → ';
  const quem = function (topo) { const s = {}; sol.forEach(function (p) { s[nomes[topo ? p[0] : p[p.length - 1]]] = 1; }); return Object.keys(s); };
  if (sol.length === 1) {
    t += '**A ordem é única** (' + rotulo + '): ' + sol[0].map(function (i) { return nomes[i]; }).join(sep) + '.\n\n';
    if (pergunta) t += '**Resposta:** ' + (pergunta.topo ? nomes[sol[0][0]] : nomes[sol[0][sol[0].length - 1]]) + ' (' + (pergunta.topo ? 'primeiro' : 'último') + ' da lista acima).\n\n';
    t += 'Método: testei as ' + lgoFat(nomes.length) + ' ordens possíveis dos ' + nomes.length + ' nomes e só uma respeita todas as frases.';
  } else {
    const fixos = [];
    for (let a = 0; a < nomes.length; a++) for (let b = 0; b < nomes.length; b++) if (a !== b && sol.every(function (p) { return p.indexOf(a) < p.indexOf(b); })) fixos.push(nomes[a] + ' antes de ' + nomes[b]);
    t += '**A ordem NÃO é única:** ' + sol.length + ' ordens respeitam todas as frases.\n\n**Exemplos:**\n' + sol.slice(0, 4).map(function (p) { return '- ' + p.map(function (i) { return nomes[i]; }).join(sep); }).join('\n') + (sol.length > 4 ? '\n- ... (e mais ' + (sol.length - 4) + ')' : '') + '\n\n';
    t += '**O que vale em todas:** ' + (fixos.length ? fixos.join('; ') : 'nada além das frases dadas') + '.\n\n';
    if (pergunta) { const q = quem(pergunta.topo); t += '**Resposta:** ' + (q.length === 1 ? q[0] + ' é o ' + (pergunta.topo ? 'primeiro' : 'último') + ' em todas as ordens possíveis.' : 'não dá para saber; pode ser ' + lgoLista(q) + '.') + '\n\n'; }
    t += 'Faltam informações para fechar a ordem. Se o problema deveria ter resposta única, releia o enunciado: pode haver uma frase que não foi lida.';
  }
  return feito(t);
}
function lgoFat(n) { let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; }
