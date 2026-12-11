// Armadilhas de contagem, jogos de estratégia, grafos e portas lógicas no aparelho (v0.69.0): sem IA, sem rede, sem gastar cota.
// FONTE ÚNICA: navegador e testes.
//
//   lgkResponder(texto) -> { texto, analise, avisos } ou null (quando a mensagem não é um destes problemas)
//
// 1) NUMERAR PÁGINAS ("quantos algarismos para numerar um livro de 150 páginas?", "usei 189 algarismos: quantas páginas?",
//    "quantas vezes aparece o algarismo 7 de 1 a 100?").
// 2) POSTES, CORTES E ANDARES ("rua de 100 m com poste a cada 10 m", "cortar a tábua em 5 partes", "do 1º ao 5º andar leva 20 s"):
//    a pegadinha do "mais um" e do "menos um", sempre com as leituras possíveis lado a lado.
// 3) POSIÇÃO NA FILA ("é o 5º da frente e o 8º de trás: quantas pessoas?" = 5 + 8 − 1).
// 4) MÚLTIPLOS ("quantos múltiplos de 7 entre 1 e 100?", "divisíveis por 3 ou 5", "por 3 e por 5", "nem por 3 nem por 5").
// 5) TORNEIO ELIMINATÓRIO e BARRA DE CHOCOLATE (n − 1 jogos; m·n − 1 quebras: cada jogo/quebra muda a contagem em 1).
// 6) GRAFOS ("7 pessoas, cada uma com 3 amigos: é possível?", "graus 3, 3, 3 e 5: dá para percorrer sem repetir?", pontes de Königsberg).
// 7) JOGOS DE ESTRATÉGIA: subtração (pilha de N, tirar de 1 a K, quem pega o último vence ou perde) e Nim de várias pilhas.
//    Calcula por resto da divisão / XOR e mostra a jogada vencedora.
// 8) PORTAS LÓGICAS (AND, OR, NOT, NAND, NOR, XOR, XNOR): saída com entradas dadas, tabela-verdade, meio somador/somador completo,
//    "só com NAND". Os operadores precisam vir em MAIÚSCULAS no enunciado (para não sequestrar frases comuns).
// 9) CUBO PINTADO (quantos cubinhos têm 3, 2, 1 ou 0 faces pintadas) e CASA DOS POMBOS GENERALIZADA ("garantir 3 da mesma cor entre
//    4 cores"; "garantir uma de cada cor" com as quantidades da urna).
// Tudo é conta exata e a resposta mostra o raciocínio. Enunciado com restrição que o módulo não lê: ele CALA e a IA responde.
// Nomes com prefixo "lgk".

import { LGC_AVISO, lgcSA, lgcMd } from './logica.mjs';

const lgkR = function (t, a) { return { texto: t, analise: a, avisos: [LGC_AVISO] }; };
const LGK_EXT = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, cem: 100 };
const LGK_NUM = '(\\d{1,3}(?:\\.\\d{3})+|\\d+|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|vinte|trinta|quarenta|cinquenta|cem)';
const lgkN = function (s) {
  s = String(s == null ? '' : s).trim();
  if (/^\d{1,3}(?:\.\d{3})+$/.test(s)) return Number(s.replace(/\./g, ''));
  if (/^\d+$/.test(s)) return Number(s);
  return Object.prototype.hasOwnProperty.call(LGK_EXT, s) ? LGK_EXT[s] : null;
};
const lgkF = function (n) { return Number(n).toLocaleString('pt-BR'); };
const lgkMdc = function (a, b) { while (b) { const r = a % b; a = b; b = r; } return a; };
const lgkMmc = function (a, b) { return a / lgkMdc(a, b) * b; };

// ------------------------------------------------------------------ 1) numerar páginas

const lgkAlgarismos = function (n) { let s = 0; for (let len = 1, lo = 1; lo <= n; len++, lo *= 10) { const hi = Math.min(n, lo * 10 - 1); s += (hi - lo + 1) * len; } return s; };

function lgkPaginas(t) {
  let m;
  if (!/algarismos?|digitos?/.test(t)) return null;
  // quantas vezes aparece o algarismo D de A a B
  if ((m = new RegExp('algarismo\\s+(\\d)\\b[^?]*?(?:de|entre)\\s+' + LGK_NUM + '\\s+(?:a|ate|e)\\s+' + LGK_NUM).exec(t)) && /quantas?\s+vezes|quantos?/.test(t)) {
    const d = m[1], a = lgkN(m[2]), b = lgkN(m[3]);
    if (a != null && b != null && b >= a && b <= 5000000) {
      let c = 0; for (let i = a; i <= b; i++) { const s = String(i); for (let k = 0; k < s.length; k++) if (s[k] === d) c++; }
      return lgkR('Conto em cada casa (unidades, dezenas, centenas...), sem esquecer números como 77, que usam o algarismo duas vezes.\n\n**Resposta: o algarismo ' + d + ' aparece ' + lgkF(c) + ' vezes de ' + lgkF(a) + ' a ' + lgkF(b) + '** (contado número por número).', 'logica-algarismos');
    }
  }
  if (!/(?:numera|pagina|enumera|folhas?)/.test(t)) return null;
  // inverso: "usou 189 algarismos: quantas páginas?"
  if ((m = new RegExp(LGK_NUM + '\\s+(?:algarismos?|digitos?)').exec(t)) && /quantas\s+(?:paginas|folhas)|numero\s+de\s+paginas|ultima\s+pagina/.test(t)) {
    const total = lgkN(m[1]); if (total == null || total < 1 || total > 1e12) return null;
    let resto = total, pags = 0; const linhas = [];
    for (let len = 1; resto > 0; len++) {
      const qtd = 9 * Math.pow(10, len - 1), custo = qtd * len, ini = Math.pow(10, len - 1);
      if (resto >= custo) { linhas.push('- páginas de ' + len + ' algarismo' + (len > 1 ? 's' : '') + ' (' + lgkF(ini) + ' a ' + lgkF(ini * 10 - 1) + '): ' + lgkF(qtd) + ' × ' + len + ' = ' + lgkF(custo)); resto -= custo; pags += qtd; }
      else {
        linhas.push('- sobram ' + lgkF(resto) + ' algarismos para páginas de ' + len + ' algarismos');
        if (resto % len !== 0) return lgkR('Vou gastando os algarismos por faixa:\n' + linhas.join('\n') + '\n\n**Resposta: não fecha.** Sobram ' + lgkF(resto) + ' algarismos e cada página dessa faixa usa ' + len + ': ' + lgkF(resto) + ' não é múltiplo de ' + len + '. Confira o número de algarismos do enunciado.', 'logica-algarismos');
        pags += resto / len; resto = 0;
      }
    }
    return lgkR('Vou gastando os algarismos por faixa:\n' + linhas.join('\n') + '\n\n**Resposta: ' + lgkF(pags) + ' páginas** (conferi: numerar de 1 a ' + lgkF(pags) + ' usa ' + lgkF(lgkAlgarismos(pags)) + ' algarismos).', 'logica-algarismos');
  }
  // direto: "quantos algarismos para numerar um livro de 150 páginas?"
  if ((m = new RegExp(LGK_NUM + '\\s+(?:paginas|folhas)').exec(t)) && /quantos?\s+(?:algarismos?|digitos?)/.test(t)) {
    const n = lgkN(m[1]); if (n == null || n < 1 || n > 1e12) return null;
    const linhas = []; let tot = 0;
    for (let len = 1, lo = 1; lo <= n; len++, lo *= 10) {
      const hi = Math.min(n, lo * 10 - 1), q = hi - lo + 1; tot += q * len;
      linhas.push('- de ' + lgkF(lo) + ' a ' + lgkF(hi) + ': ' + lgkF(q) + ' páginas × ' + len + ' = ' + lgkF(q * len));
    }
    return lgkR('Conto por faixa (a numeração começa na página 1):\n' + linhas.join('\n') + '\n\n**Resposta: ' + lgkF(tot) + ' algarismos.**', 'logica-algarismos');
  }
  return null;
}

// ------------------------------------------------------------------ 2) postes, cortes, andares

function lgkPostes(t) {
  let m;
  // postes / árvores em um trecho
  if (/(?:postes?|arvores?|estacas?|marcos?|placas?|lampadas?|bancos?|mudas?)/.test(t) && /quant/.test(t)) {
    const un = '(km|quilometros?|metros?|m|cm)';
    const ac = new RegExp('a cada\\s+' + LGK_NUM + '\\s*' + un + '\\b').exec(t);
    if (ac) {
      const resto = t.slice(0, ac.index) + ' ' + t.slice(ac.index + ac[0].length);
      const co = new RegExp(LGK_NUM + '\\s*' + un + '\\b').exec(resto);
      const norm = function (u) { return /^k|^quil/.test(u) ? 1000 : /^cm/.test(u) ? 0.01 : 1; };
      if (co) {
        const esp = lgkN(ac[1]) * norm(ac[2]), comp = lgkN(co[1]) * norm(co[2]);
        const inter = comp / esp;
        if (esp > 0 && Number.isInteger(Math.round(inter * 1e6) / 1e6) && Math.abs(inter - Math.round(inter)) < 1e-9 && inter >= 1 && inter <= 1e6) {
          const n = Math.round(inter), circ = /circular|redonda|anel|fechad|circunferencia|perimetro|volta\s+completa|em torno|ao redor|contorno/.test(t);
          const compTxt = lgkF(lgkN(co[1])) + ' ' + co[2], espTxt = lgkF(lgkN(ac[1])) + ' ' + ac[2];
          if (circ) return lgkR('Em um percurso **fechado** o último intervalo volta ao primeiro ponto, então não sobra um ponto a mais: ' + compTxt + ' ÷ ' + espTxt + ' = **' + lgkF(n) + '** (o número de pontos é igual ao de intervalos).\n\n**Resposta: ' + lgkF(n) + '.**', 'logica-postes');
          let modo = 'ambas';
          if (/(?:nao|sem)[^.?!]{0,40}(?:extremidades|pontas|extremos)/.test(t)) modo = 'sem';
          else if (/(?:uma\s+so|somente\s+uma|apenas\s+uma|so\s+uma|em\s+uma)\s+(?:das\s+)?(?:extremidade|ponta|extremo)|so\s+no\s+(?:inicio|comeco)|apenas\s+no\s+(?:inicio|comeco)/.test(t)) modo = 'uma';
          const explicito = modo !== 'ambas' || /ambas\s+as\s+(?:extremidades|pontas)|duas\s+(?:extremidades|pontas)|(?:inicio|comeco)\s+e\s+(?:no\s+)?fim|nos\s+(?:dois|dois|2)\s+extremos|em\s+ambos/.test(t);
          const val = { ambas: n + 1, uma: n, sem: n - 1 }[modo];
          const tab = lgcMd(['Situação', 'Quantidade'], [['Ponto nas duas pontas', String(n + 1)], ['Ponto em uma só ponta', String(n)], ['Sem ponto nas pontas', String(n - 1)], ['Percurso circular (fechado)', String(n)]]);
          return lgkR('Trecho reto de ' + compTxt + ' dividido em ' + compTxt.split(' ')[0] + ' ÷ ' + espTxt.split(' ')[0] + ' = **' + lgkF(n) + ' intervalos**. A pegadinha é que o número de pontos depende das pontas:\n\n' + tab + '\n\n**Resposta: ' + lgkF(val) + '**' + (modo === 'ambas' ? ' se há ponto no começo e no fim (o mais comum).' : modo === 'uma' ? ' (ponto em uma só ponta).' : ' (sem ponto nas pontas).') + (explicito ? '' : ' O enunciado não diz; se for diferente, use a tabela.'), 'logica-postes');
        }
      }
    }
  }
  // cortes: "cortar a tábua em 5 partes, cada corte leva 3 minutos"
  if (/(?:cort|serr|pica)/.test(t) && (m = new RegExp('em\\s+' + LGK_NUM + '\\s+(?:partes|pedacos|toras|tabuas|fatias|pecas|tiras)').exec(t))) {
    const tm = new RegExp(LGK_NUM + '\\s*(segundos?|minutos?|horas?|min|s|h)\\b').exec(t.slice(m.index + m[0].length));
    const n = lgkN(m[1]);
    if (tm && n >= 2 && /cada\s+(?:corte|serrada)|por\s+corte/.test(t) && /quanto\s+tempo|quantos\s+(?:minutos|segundos|horas)/.test(t)) {
      const c = n - 1, tt = lgkN(tm[1]);
      return lgkR('Cada corte em linha reta aumenta o número de pedaços em 1, então para ter ' + n + ' partes são necessários **' + c + ' cortes** (não ' + n + ').\n\nTempo: ' + c + ' cortes × ' + lgkF(tt) + ' ' + tm[2] + ' = **' + lgkF(c * tt) + ' ' + tm[2] + '** (não ' + n + ' × ' + lgkF(tt) + ').\n\n**Resposta: ' + lgkF(c * tt) + ' ' + tm[2] + '.**', 'logica-cortes');
    }
  }
  // andares: "do 1º ao 5º andar leva 20 s; quanto do 1º ao 9º?"
  if (/andar/.test(t) && /quanto\s+tempo|quantos\s+(?:segundos|minutos)/.test(t)) {
    const re = new RegExp('(?:do|de)\\s+(?:o\\s+)?' + LGK_NUM + '\\s*[ºo°]?\\s*(?:andar\\s+)?(?:ao|ate(?:\\s+o)?|para\\s+o)\\s+' + LGK_NUM + '\\s*[ºo°]?\\s*andar', 'g');
    const trechos = []; let mm; while ((mm = re.exec(t))) trechos.push([lgkN(mm[1]), lgkN(mm[2])]);
    const tm = new RegExp(LGK_NUM + '\\s*(segundos?|s|minutos?|min)\\b').exec(t);
    if (trechos.length === 2 && tm && trechos.every(function (x) { return x[0] != null && x[1] != null && x[1] > x[0]; })) {
      const i1 = trechos[0][1] - trechos[0][0], i2 = trechos[1][1] - trechos[1][0], tt = lgkN(tm[1]);
      const r = tt * i2 / i1;
      return lgkR('Subir do ' + trechos[0][0] + 'º ao ' + trechos[0][1] + 'º andar são **' + i1 + ' lances** (' + trechos[0][1] + ' − ' + trechos[0][0] + '), não ' + trechos[0][1] + '. Cada lance leva ' + lgkF(Math.round(tt / i1 * 100) / 100) + ' ' + tm[2] + '. Do ' + trechos[1][0] + 'º ao ' + trechos[1][1] + 'º andar são ' + i2 + ' lances.\n\n**Resposta: ' + lgkF(Math.round(r * 100) / 100) + ' ' + tm[2] + '.**', 'logica-postes');
    }
  }
  return null;
}

// ------------------------------------------------------------------ 3) posição na fila

function lgkFila(t) {
  const f = new RegExp('(\\d+)\\s*[ºo°ª]?\\s*(?:lugar\\s+|posicao\\s+)?(?:da|na|de)\\s+frente').exec(t);
  const b = new RegExp('(\\d+)\\s*[ºo°ª]?\\s*(?:lugar\\s+|posicao\\s+)?(?:de\\s+tras|da\\s+tras|atras|do\\s+fim|do\\s+final|do\\s+fundo)').exec(t);
  if (!f || !b || !/quantas?\s+(?:pessoas|alunos|criancas|carros|livros|pecas|elementos|fichas)|quantos\s+(?:\w+\s+)?(?:tem|ha|sao|existem)|total/.test(t) || !/fila|fileira|linha|prateleira|pilha|posicao|lugar/.test(t)) return null;
  const x = Number(f[1]), y = Number(b[1]); if (x < 1 || y < 1 || x + y > 1e9) return null;
  return lgkR('Quem está na posição ' + x + ' contando da frente e ' + y + ' contando de trás é contado **duas vezes** se somarmos ' + x + ' + ' + y + '. Por isso: ' + x + ' + ' + y + ' − 1.\n\n**Resposta: ' + (x + y - 1) + ' pessoas na fila.** (Conferência: ' + (x - 1) + ' na frente + 1 ele(a) + ' + (y - 1) + ' atrás = ' + (x + y - 1) + '.)', 'logica-fila');
}

// ------------------------------------------------------------------ 4) múltiplos

function lgkMultiplos(t) {
  if (!/quantos|quantas/.test(t) || !/multiplos?|divisiveis|divisivel/.test(t)) return null;
  let r = new RegExp('(?:entre\\s+' + LGK_NUM + '\\s+e\\s+' + LGK_NUM + '|de\\s+' + LGK_NUM + '\\s+(?:a|ate)\\s+' + LGK_NUM + ')').exec(t);
  let lo, hi;
  if (r) { lo = lgkN(r[1] != null ? r[1] : r[3]); hi = lgkN(r[2] != null ? r[2] : r[4]); }
  else if ((r = new RegExp('ate\\s+' + LGK_NUM).exec(t))) { lo = 1; hi = lgkN(r[1]); }
  else return null;
  if (lo == null || hi == null || hi < lo || hi > 1e15 || lo < 0) return null;
  const cnt = function (k) { return Math.floor(hi / k) - Math.floor((lo - 1) / k); };
  const dup = new RegExp('(?:multiplos?\\s+(?:nem\\s+)?de|divisiveis\\s+(?:nem\\s+)?por|divisivel\\s+(?:nem\\s+)?por)\\s+' + LGK_NUM + '\\s+(e|ou|nem)\\s+(?:por\\s+|de\\s+)?' + LGK_NUM).exec(t);
  const total = hi - lo + 1;
  if (dup) {
    const x = lgkN(dup[1]), y = lgkN(dup[3]), conj = dup[2];
    if (!x || !y || x < 1 || y < 1) return null;
    const neg = /nao\s+(?:sao|e|eh)|\bnem\b/.test(t);
    if (neg && conj === 'e') return null;
    const a = cnt(x), b = cnt(y), l = lgkMmc(x, y), ab = cnt(l), uni = a + b - ab;
    const linhas = ['- múltiplos de ' + x + ': ' + lgkF(a), '- múltiplos de ' + y + ': ' + lgkF(b), '- múltiplos de ambos (MMC = ' + lgkF(l) + '): ' + lgkF(ab)];
    let resp, desc;
    if (neg) { linhas.push('- por ' + x + ' ou por ' + y + ' (inclusão-exclusão): ' + lgkF(a) + ' + ' + lgkF(b) + ' − ' + lgkF(ab) + ' = ' + lgkF(uni)); linhas.push('- por nenhum dos dois: ' + lgkF(total) + ' − ' + lgkF(uni) + ' = ' + lgkF(total - uni)); resp = total - uni; desc = 'números que não são divisíveis nem por ' + x + ' nem por ' + y; }
    else if (conj === 'ou') { linhas.push('- por ' + x + ' ou por ' + y + ' (inclusão-exclusão): ' + lgkF(a) + ' + ' + lgkF(b) + ' − ' + lgkF(ab) + ' = ' + lgkF(uni)); resp = uni; desc = 'números divisíveis por ' + x + ' ou por ' + y; }
    else { resp = ab; desc = 'números divisíveis por ' + x + ' e por ' + y; }
    return lgkR('De ' + lgkF(lo) + ' a ' + lgkF(hi) + ' (' + lgkF(total) + ' números):\n' + linhas.join('\n') + '\n\n**Resposta: ' + lgkF(resp) + ' ' + desc + '.**', 'logica-multiplos');
  }
  const um = new RegExp('(?:multiplos?\\s+de|divisiveis\\s+por|divisivel\\s+por)\\s+' + LGK_NUM).exec(t);
  if (!um || /\bnem\b|nao\s+sao/.test(t)) return null;
  const k = lgkN(um[1]); if (!k || k < 1) return null;
  const nota = /entre/.test(t) && (lo % k === 0 || hi % k === 0) ? ' (contei ' + lgkF(lo) + ' e ' + lgkF(hi) + ' como incluídos; se "entre" excluir as pontas, tire os que forem múltiplos delas)' : '';
  return lgkR('Múltiplos de ' + k + ' até ' + lgkF(hi) + ': ⌊' + lgkF(hi) + ' ÷ ' + k + '⌋ = ' + lgkF(Math.floor(hi / k)) + '. Até ' + lgkF(lo - 1) + ': ⌊' + lgkF(lo - 1) + ' ÷ ' + k + '⌋ = ' + lgkF(Math.floor((lo - 1) / k)) + '. Diferença: ' + lgkF(cnt(k)) + '.\n\n**Resposta: ' + lgkF(cnt(k)) + ' múltiplos' + (nota ? '**' + nota + '.' : '.**'), 'logica-multiplos');
}

// ------------------------------------------------------------------ 5) torneio e chocolate

function lgkEliminacao(t) {
  let m;
  if (/mata-?\s?mata|eliminatori|eliminacao|eliminado|perdeu\s+(?:esta|sai|esta fora)/.test(t) && /(?:quantos?\s+(?:jogos|partidas|confrontos|duelos)|numero\s+de\s+(?:jogos|partidas))/.test(t) && (m = new RegExp(LGK_NUM + '\\s+(?:times?|equipes?|jogadores?|participantes?|selecoes|tenistas|competidores|clubes?|atletas)').exec(t))) {
    const n = lgkN(m[1]); if (n >= 2 && n <= 1e12) {
      const rod = Math.ceil(Math.log2(n) - 1e-12);
      const pot = (n & (n - 1)) === 0 && n <= 2147483647;
      return lgkR('Cada jogo elimina **exatamente um** participante, e no fim sobra um campeão: precisam ser eliminados ' + lgkF(n) + ' − 1 = ' + lgkF(n - 1) + '. Logo, ' + lgkF(n - 1) + ' jogos, qualquer que seja o chaveamento.\n\n**Resposta: ' + lgkF(n - 1) + ' jogos.**' + (pot ? '' : ' (Com ' + lgkF(n) + ' não é potência de 2, alguns passam direto em uma rodada; ' + rod + ' rodadas = ⌈log₂ ' + lgkF(n) + '⌉.)'), 'logica-eliminatoria');
    }
  }
  if (/chocolate|barra|tablete/.test(t) && /quebra|quebrar|partir|dividir|cortes?/.test(t) && /quantas?\s+(?:quebras|vezes|cortes)|numero\s+de\s+(?:quebras|cortes)/.test(t) && (m = /(\d+)\s*(?:x|×|por)\s*(\d+)/.exec(t))) {
    const a = Number(m[1]), b = Number(m[2]), n = a * b; if (n >= 2 && n <= 1e12) return lgkR('Cada quebra divide **um** pedaço em dois, aumentando o total em 1. Começamos com 1 pedaço e queremos ' + lgkF(n) + ' quadradinhos: ' + lgkF(n) + ' − 1 quebras, de qualquer jeito (a ordem não importa).\n\n**Resposta: ' + lgkF(n - 1) + ' quebras.**', 'logica-chocolate');
  }
  return null;
}

// ------------------------------------------------------------------ 6) grafos

function lgkGrafos(t) {
  let m;
  if (/konigsberg|koenigsberg|sete\s+pontes/.test(t)) return lgkR('As sete pontes de Königsberg ligam 4 regiões (vértices) e os graus são **5, 3, 3 e 3**: os quatro são ímpares.\n\nEuler provou que só dá para percorrer todas as pontes **sem repetir nenhuma** se houver 0 vértices de grau ímpar (volta ao início) ou exatamente 2 (começa em um e termina no outro). Aqui são 4.\n\n**Resposta: é impossível.**', 'logica-grafos');
  // apertos de mão / amizades: n pessoas, cada uma com exatamente k
  if ((m = new RegExp(LGK_NUM + '\\s+(?:pessoas|alunos|criancas|times|cidades|computadores|pontos|vertices|jogadores)[^?.]{0,80}?(?:exatamente\\s+|cada\\s+(?:uma|um)\\s+(?:\\w+\\s+){0,3})' + LGK_NUM + '\\s+(?:amigos?|amigas?|apertos?|ligacoes|conexoes|estradas?|vizinhos?|colegas|cabos?|conhecidos)').exec(t)) && /possivel|existe|pode|poderia/.test(t)) {
    const n = lgkN(m[1]), k = lgkN(m[2]); if (n >= 2 && k >= 0 && n <= 1e9 && k <= 1e9) {
      const soma = n * k;
      if (soma % 2 === 1) return lgkR('Cada ligação (aperto, amizade, estrada) é contada **duas vezes** na soma dos graus. Aqui a soma seria ' + lgkF(n) + ' × ' + lgkF(k) + ' = ' + lgkF(soma) + ', que é **ímpar** (e deveria ser o dobro do número de ligações).\n\n**Resposta: é impossível.**', 'logica-grafos');
      if (k > n - 1) return lgkR('Cada pessoa só pode se ligar às outras ' + lgkF(n - 1) + ', então ' + lgkF(k) + ' ligações por pessoa é demais.\n\n**Resposta: é impossível.**', 'logica-grafos');
      return lgkR('A soma dos graus seria ' + lgkF(n) + ' × ' + lgkF(k) + ' = ' + lgkF(soma) + ', que é par, e ' + lgkF(k) + ' ≤ ' + lgkF(n - 1) + ': não há obstáculo. Com essas duas condições, **existe** um grupo assim (por exemplo, dispondo as pessoas em círculo e ligando cada uma às mais próximas).\n\n**Resposta: é possível** (' + lgkF(soma / 2) + ' ligações).', 'logica-grafos');
    }
  }
  // graus dos vértices e trilha de Euler
  if ((m = /graus?\s+(?:de\s+)?(\d+(?:\s*(?:,|e)\s*\d+)+)/.exec(t)) && /percorr|sem\s+repetir|euler|trilha|desenhar|levantar\s+o\s+lapis|passar\s+por\s+todas/.test(t)) {
    const gs = m[1].split(/\s*(?:,|e)\s*/).map(Number); if (gs.length < 2 || gs.length > 200) return null;
    const soma = gs.reduce(function (a, b) { return a + b; }, 0), imp = gs.filter(function (g) { return g % 2 === 1; }).length;
    let txt = 'Graus: ' + gs.join(', ') + '. Soma = ' + lgkF(soma) + ' → ';
    if (soma % 2 === 1) return lgkR(txt + 'ímpar, e a soma dos graus é sempre o dobro do número de arestas. **Esse grafo não existe.**', 'logica-grafos');
    txt += 'arestas = ' + lgkF(soma / 2) + ' (a soma dos graus é sempre o dobro do número de arestas, então tem de ser par).\n\nVértices de grau ímpar: **' + imp + '**.\n\n';
    const resp = imp === 0 ? '**Resposta: sim, e dá para voltar ao ponto de partida** (circuito de Euler: nenhum vértice de grau ímpar).' : imp === 2 ? '**Resposta: sim,** começando em um dos dois vértices ímpares e terminando no outro (trilha de Euler).' : '**Resposta: não, é impossível** (com ' + imp + ' vértices de grau ímpar não há trilha de Euler).';
    return lgkR(txt + resp + '\n\n(A regra pressupõe grafo conexo: todas as arestas na mesma "peça".)', 'logica-grafos');
  }
  return null;
}

// ------------------------------------------------------------------ 7) jogos de estratégia

function lgkJogos(t) {
  let m;
  if (!/quem|vence|ganha|estrategia/.test(t)) return null;
  const misere = /(?:pega|retira|tira|apanha|pegar|retirar|tirar)\s+(?:o\s+)?ultim[oa][^.?!]{0,25}(?:perde|derrotado|eliminado)|(?:perde|derrotado)[^.?!]{0,25}(?:pega|retira|tira)\s+(?:o\s+)?ultim/.test(t);
  const normal = !misere && /(?:pega|retira|tira|apanha|pegar|retirar|tirar|faz|fizer)[^.?!]{0,20}ultim[oa][^.?!]{0,25}(?:vence|ganha|venc|ganh)|(?:vence|ganha)[^.?!]{0,30}ultim/.test(t);
  // Nim
  if (/\bnim\b|pilhas/.test(t) && (m = /pilhas?\s+(?:de\s+|com\s+)?(\d+(?:\s*(?:,|e)\s*\d+)+)/.exec(t))) {
    if (misere || !normal) return null;
    const ps = m[1].split(/\s*(?:,|e)\s*/).map(Number); if (ps.length < 2 || ps.length > 10 || ps.some(function (p) { return p < 1 || p > 1e9; })) return null;
    const x = ps.reduce(function (a, b) { return a ^ b; }, 0), w = Math.max.apply(null, ps).toString(2).length;
    const bin = function (n) { return n.toString(2).padStart(w, '0'); };
    let r = '**Jogo (Nim):** pilhas ' + ps.join(', ') + '; em cada jogada tira-se qualquer quantidade (≥ 1) de **uma** pilha. Quem pega o último vence.\n\nXOR (soma "sem vai-um" em binário):\n' + ps.map(function (p) { return '- ' + p + ' = ' + bin(p); }).join('\n') + '\n- XOR = ' + bin(x) + ' = **' + x + '**\n\n';
    if (x === 0) return lgkR(r + '**Resposta: o segundo jogador tem estratégia vencedora** (o XOR já é 0). Quem começa só consegue estragar: depois de qualquer jogada o XOR deixa de ser 0, e o segundo volta a zerá-lo.', 'logica-nim');
    const i = ps.findIndex(function (p) { return (p ^ x) < p; }), tira = ps[i] - (ps[i] ^ x);
    return lgkR(r + '**Resposta: o primeiro jogador tem estratégia vencedora.** Jogada: tirar ' + tira + ' da pilha ' + (i + 1) + ' (de ' + ps[i] + ' para ' + (ps[i] ^ x) + '), deixando XOR = 0.\n\nDepois, a cada resposta do adversário, ele volta a deixar XOR 0 (isso é sempre possível quando o XOR não é 0, e quem recebe XOR 0 só consegue estragar).', 'logica-nim');
  }
  // jogo de subtração
  if ((misere || normal) && (m = new RegExp(LGK_NUM + '\\s+(?:palitos?|pedras?|fichas?|moedas?|bolas?|objetos?|fosforos?|pecas?|cartas?|itens?)').exec(t)) && /pilha|monte|conjunto|tem|ha|existem/.test(t)) {
    const n = lgkN(m[1]); let k = null, mk;
    if ((mk = new RegExp('1\\s*(?:a|ate)\\s*' + LGK_NUM).exec(t)) || (mk = new RegExp('1\\s*,\\s*2\\s*(?:ou|e)\\s*' + LGK_NUM).exec(t)) || (mk = new RegExp('(?:no\\s+maximo|ate)\\s+' + LGK_NUM).exec(t))) k = lgkN(mk[1]);
    if (!n || !k || n < 1 || k < 1 || n > 1e12 || k > 1e9) return null;
    const mod = k + 1, perde = misere ? n % mod === 1 % mod : n % mod === 0;
    const quem = perde ? 'o segundo jogador' : 'o primeiro jogador';
    const regra = misere ? 'Quem pega o ÚLTIMO perde.' : 'Quem pega o último vence.';
    let r = '**Jogo:** pilha de ' + lgkF(n) + ', cada jogada tira de 1 a ' + k + '. ' + regra + '\n\n**Resposta: ' + quem + ' tem estratégia vencedora.**';
    if (!perde) { const tira = misere ? (n - 1) % mod : n % mod; r += ' Primeira jogada: tirar ' + tira + ' (deixa ' + lgkF(n - tira) + ' para o adversário, uma posição perdedora).'; }
    r += '\n\nMétodo: as posições perdedoras para quem vai jogar são ' + (misere ? 'as que deixam resto 1 na divisão por ' + mod + ' (1, ' + (1 + mod) + ', ' + (1 + 2 * mod) + ', ...)' : 'os **múltiplos de ' + mod + '** (0, ' + mod + ', ' + 2 * mod + ', ...)') + '. ' + (misere ? 'O objetivo é sempre deixar o adversário numa dessas.' : 'Quem joga depois responde sempre com a jogada que **completa ' + mod + '** (se o outro tira x, tire ' + mod + ' − x) e mantém a pilha em múltiplo de ' + mod + ' até o fim.');
    return lgkR(r, 'logica-subtracao');
  }
  return null;
}

// ------------------------------------------------------------------ 8) portas lógicas

const LGK_PRIO = { OR: 1, NOR: 1, XOR: 2, XNOR: 2, AND: 3, NAND: 3 };
const lgkOp = function (op, a, b) {
  switch (op) { case 'AND': return a & b; case 'NAND': return 1 - (a & b); case 'OR': return a | b; case 'NOR': return 1 - (a | b); case 'XOR': return a ^ b; case 'XNOR': return 1 - (a ^ b); default: return 0; }
};

function lgkParseExpr(toks) {
  let i = 0;
  const prim = function () {
    const x = toks[i++];
    if (x === undefined) throw new Error('fim');
    if (x === '(') { const e = nivel(1); if (toks[i++] !== ')') throw new Error('parêntese'); return e; }
    if (x === 'NOT') return { t: 'not', a: prim() };
    if (/^[A-Z]$/.test(x)) return { t: 'var', n: x };
    if (x === '0' || x === '1') return { t: 'const', v: Number(x) };
    throw new Error('símbolo');
  };
  const nivel = function (p) {
    if (p > 3) return prim();
    let e = nivel(p + 1);
    while (i < toks.length && LGK_PRIO[toks[i]] === p) { const op = toks[i++]; e = { t: 'bin', op: op, a: e, b: nivel(p + 1) }; }
    return e;
  };
  const e = nivel(1);
  if (i !== toks.length) throw new Error('sobra');
  return e;
}
const lgkStr = function (e, topo) {
  if (e.t === 'var') return e.n; if (e.t === 'const') return String(e.v);
  if (e.t === 'not') return 'NOT ' + lgkStr(e.a, false);
  const s = lgkStr(e.a, false) + ' ' + e.op + ' ' + lgkStr(e.b, false);
  return topo ? s : '(' + s + ')';
};
const lgkVars = function (e, acc) { acc = acc || []; if (e.t === 'var') { if (acc.indexOf(e.n) < 0) acc.push(e.n); } else { if (e.a) lgkVars(e.a, acc); if (e.b) lgkVars(e.b, acc); } return acc; };
const lgkAval = function (e, env, passos) {
  let v;
  if (e.t === 'var') return env[e.n]; if (e.t === 'const') return e.v;
  if (e.t === 'not') v = 1 - lgkAval(e.a, env, passos);
  else v = lgkOp(e.op, lgkAval(e.a, env, passos), lgkAval(e.b, env, passos));
  if (passos) passos.push('- ' + lgkStr(e, true) + ' = ' + v);
  return v;
};
const LGK_PREC_TXT = 'Precedência que usei: NOT, depois AND/NAND, depois XOR/XNOR, depois OR/NOR; parênteses mandam.';

function lgkTabela(e, vars) {
  const linhas = []; let uns = 0;
  for (let k = 0; k < (1 << vars.length); k++) {
    const env = {}, row = [];
    vars.forEach(function (v, i) { env[v] = (k >> (vars.length - 1 - i)) & 1; row.push(String(env[v])); });
    const s = lgkAval(e, env); uns += s; row.push(String(s)); linhas.push(row);
  }
  return { md: lgcMd(vars.concat(['Saída']), linhas), uns: uns, total: linhas.length };
}

function lgkPortas(orig, t) {
  let m;
  if (/meio[\s-]*somador|half[\s-]*adder/.test(t)) return lgkR('**Meio somador** soma dois bits A e B: a **soma** é A XOR B e o **vai-um** (carry) é A AND B.\n\n' + lgcMd(['A', 'B', 'Soma = A XOR B', 'Vai-um = A AND B'], [[0, 0], [0, 1], [1, 0], [1, 1]].map(function (p) { return [p[0], p[1], p[0] ^ p[1], p[0] & p[1]].map(String); })) + '\n\nLeitura: 1 + 1 = 10 em binário (soma 0, vai-um 1).', 'logica-portas');
  if (/somador\s+completo|full[\s-]*adder/.test(t)) {
    const l = []; for (let k = 0; k < 8; k++) { const a = k >> 2 & 1, b = k >> 1 & 1, c = k & 1; l.push([a, b, c, a ^ b ^ c, (a & b) | (c & (a ^ b))].map(String)); }
    return lgkR('**Somador completo** soma A, B e o vai-um que veio de trás (Cin): **Soma = A XOR B XOR Cin** e **Cout = (A AND B) OR (Cin AND (A XOR B))**.\n\n' + lgcMd(['A', 'B', 'Cin', 'Soma', 'Cout'], l) + '\n\nLeitura: 1 + 1 + 1 = 11 em binário (soma 1, vai-um 1). Ligando somadores completos em fila, soma-se números de vários bits.', 'logica-portas');
  }
  if ((m = /(?:apenas|somente|so|unicamente)\s+(?:com\s+|usando\s+)?(?:portas?\s+)?(nand|nor)/.exec(t)) && /construir|montar|fazer|implementar|obter|criar|usando|com/.test(t) && /\bnot\b|\band\b|\bor\b|porta/.test(t)) {
    const nand = m[1] === 'nand', g = nand ? 'NAND' : 'NOR', d = nand ? 'AND' : 'OR', d2 = nand ? 'OR' : 'AND';
    return lgkR('**' + g + ' é universal:** com ela se constrói qualquer porta.\n\n- NOT A = A ' + g + ' A\n- A ' + d + ' B = (A ' + g + ' B) ' + g + ' (A ' + g + ' B)  (' + g + ' seguida de NOT)\n- A ' + d2 + ' B = (A ' + g + ' A) ' + g + ' (B ' + g + ' B)  (NOT em cada entrada e depois ' + g + ')\n\nConferência para A = 1, B = 0: NOT A = ' + lgkOp(g, 1, 1) + '; A ' + d + ' B = ' + lgkOp(g, lgkOp(g, 1, 0), lgkOp(g, 1, 0)) + '; A ' + d2 + ' B = ' + lgkOp(g, lgkOp(g, 1, 1), lgkOp(g, 0, 0)) + '.', 'logica-portas');
  }
  // "porta NAND com entradas 1 e 1"
  if ((m = /porta\s+(AND|OR|NAND|NOR|XOR|XNOR)\b[^?.]{0,25}?entradas?\s+([01])\s*(?:e|,)\s*([01])\b/i.exec(orig))) {
    const op = m[1].toUpperCase(), a = Number(m[2]), b = Number(m[3]);
    return lgkR('Porta ' + op + ' com entradas ' + a + ' e ' + b + ': **' + lgkOp(op, a, b) + '**.\n\n' + lgcMd(['A', 'B', op], [[0, 0], [0, 1], [1, 0], [1, 1]].map(function (p) { return [p[0], p[1], lgkOp(op, p[0], p[1])].map(String); })), 'logica-portas');
  }
  // expressão: precisa de operador em MAIÚSCULAS e palavra de pedido
  if (!/\b(?:AND|OR|NOT|NAND|NOR|XOR|XNOR)\b/.test(orig)) return null;
  if (!/tabela|saida|porta|circuito|express|avali|calcul|resultado|valor|booleana|verdade|simplific|equival/.test(t)) return null;
  const corridas = orig.match(/(?:\(|\)|\b(?:AND|OR|NOT|NAND|NOR|XOR|XNOR)\b|\b[A-Z]\b(?!\s*=)|\b[01]\b)(?:\s*(?:\(|\)|\b(?:AND|OR|NOT|NAND|NOR|XOR|XNOR)\b|\b[A-Z]\b(?!\s*=)|\b[01]\b))*/g) || [];
  let melhor = null;
  corridas.forEach(function (c) { if (/\b(?:AND|OR|NOT|NAND|NOR|XOR|XNOR)\b/.test(c) && (!melhor || c.length > melhor.length)) melhor = c; });
  if (!melhor) return null;
  let e; try { e = lgkParseExpr(melhor.match(/\(|\)|[A-Z]+|[01]/g)); } catch (x) { return null; }
  const vars = lgkVars(e).sort(); if (vars.length > 5) return null;
  const env = {}; let ok = true; const re = /\b([A-Z])\s*=\s*([01])\b/g; let a;
  while ((a = re.exec(orig))) env[a[1]] = Number(a[2]);
  vars.forEach(function (v) { if (env[v] === undefined) ok = false; });
  const exp = lgkStr(e, true);
  if (ok && vars.length && !/tabela/.test(t)) {
    const passos = []; const v = lgkAval(e, env, passos);
    return lgkR('Expressão: **' + exp + '** com ' + vars.map(function (x) { return x + ' = ' + env[x]; }).join(', ') + '.\n\nPassos (de dentro para fora):\n' + (passos.length ? passos.join('\n') : '- ' + exp + ' = ' + v) + '\n\n**Resposta: saída = ' + v + '.**\n\n' + LGK_PREC_TXT, 'logica-portas');
  }
  if (!vars.length) { const v = lgkAval(e, {}); return lgkR('Expressão: **' + exp + '** = **' + v + '**.\n\n' + LGK_PREC_TXT, 'logica-portas'); }
  const tb = lgkTabela(e, vars);
  return lgkR('Tabela-verdade de **' + exp + '**:\n\n' + tb.md + '\n\nSaída 1 em ' + tb.uns + ' de ' + tb.total + ' linhas.\n' + LGK_PREC_TXT, 'logica-portas');
}

// ------------------------------------------------------------------ 9) cubo pintado e pombos

function lgkCubo(t) {
  let m, n = null;
  if (!/cubo/.test(t) || !/pintad/.test(t) || !/cubinhos?|cubos\s+menores|dividid|cortad|fatiad|serrad/.test(t)) return null;
  if ((m = /(\d+)\s*(?:x|×)\s*(\d+)\s*(?:x|×)\s*(\d+)/.exec(t)) && m[1] === m[2] && m[2] === m[3]) n = Number(m[1]);
  else if ((m = new RegExp('(?:aresta|lado)\\s+(?:de\\s+)?' + LGK_NUM + '\\s*(?:cm|m)?').exec(t))) {
    const big = lgkN(m[1]), mm = new RegExp('cubinhos?\\s+de\\s+' + LGK_NUM + '\\s*(?:cm|m)?\\s*(?:de\\s+(?:aresta|lado))?').exec(t), small = mm ? lgkN(mm[1]) : 1;
    if (big && small && big % small === 0) n = big / small;
  } else if ((m = new RegExp('cubo\\s+de\\s+' + LGK_NUM + '\\s*(?:cm|m)\\s+de\\s+(?:aresta|lado)').exec(t))) n = lgkN(m[1]);
  if (!n || n < 2 || n > 1000) return null;
  const pedido = /nenhuma\s+face|sem\s+(?:tinta|pintura|face)|nao\s+(?:tem|tenha|possui|possuem|ficam?)\s+(?:nenhuma\s+)?(?:face\s+)?pintad|nenhum\s+lado|interior|0\s+faces/.test(t) ? 0 : /tres\s+faces|3\s+faces/.test(t) ? 3 : /duas\s+faces|2\s+faces/.test(t) ? 2 : /(?:\buma\s+(?:unica\s+)?face|\b1\s+face|somente uma|apenas uma)/.test(t) ? 1 : null;
  const c = { 3: 8, 2: 12 * (n - 2), 1: 6 * (n - 2) * (n - 2), 0: Math.pow(n - 2, 3) };
  const como = { 3: 'três faces (os 8 cantos)', 2: 'duas faces (as arestas, sem os cantos): 12 arestas × ' + (n - 2), 1: 'uma face (miolo de cada face): 6 faces × ' + (n - 2) + '²', 0: 'nenhuma face (o miolo): (' + n + ' − 2)³' };
  const tab = lgcMd(['Faces pintadas', 'Quantos', 'Como contar'], [3, 2, 1, 0].map(function (k) { return [String(k), lgkF(c[k]), como[k]]; }));
  const resp = pedido == null ? '' : '\n\n**Resposta: ' + lgkF(c[pedido]) + ' cubinhos ' + (pedido === 0 ? 'sem nenhuma face pintada' : 'com ' + pedido + (pedido === 1 ? ' face pintada' : ' faces pintadas')) + '.**';
  return lgkR('Cubo ' + n + ' × ' + n + ' × ' + n + ' = ' + lgkF(n * n * n) + ' cubinhos, pintado por fora:\n\n' + tab + '\n\nConferência: ' + lgkF(c[3]) + ' + ' + lgkF(c[2]) + ' + ' + lgkF(c[1]) + ' + ' + lgkF(c[0]) + ' = ' + lgkF(n * n * n) + ' ✓' + resp, 'logica-cubo');
}

const LGK_COR = '(vermelh\\w+|azu\\w+|verde\\w*|branc\\w+|pret\\w+|amarel\\w+|roxa?\\w*|laranja\\w*|rosa\\w*|marrom|marrons|cinza\\w*)';
function lgkPombos(t) {
  let m;
  if (!/garant|certeza|com\s+seguranca|no\s+pior\s+caso/.test(t) || !/quant/.test(t) || !/retir|tirar|tire|pegar|pegue|sorte|escuro/.test(t)) return null;
  // quantidades conhecidas por cor
  const qs = []; const re = new RegExp('(\\d+)\\s+(?:(?:bolas?|bolinhas?|meias?|fichas?|cartas?|pecas?|canetas?|objetos?|camisas?|luvas?)\\s+)?' + LGK_COR, 'g'); let x;
  while ((x = re.exec(t))) qs.push({ q: Number(x[1]), c: x[2] });
  if (qs.length >= 2) {
    const tot = qs.reduce(function (a, b) { return a + b.q; }, 0), desc = qs.map(function (z) { return z.q + ' ' + z.c; }).join(', ');
    if (/cada\s+cor|todas\s+as\s+cores|de\s+todas/.test(t)) {
      const sorted = qs.map(function (z) { return z.q; }).sort(function (a, b) { return b - a; }), antes = tot - sorted[sorted.length - 1];
      return lgkR('A urna tem ' + desc + ' (total ' + tot + '). No pior caso saem **todas** as das cores mais numerosas antes de aparecer uma da cor mais rara: ' + sorted.slice(0, -1).join(' + ') + ' = ' + antes + ', e mais uma garante a cor que faltava.\n\n**Resposta: ' + (antes + 1) + ' retiradas.**', 'logica-pombos');
    }
    if ((m = new RegExp('garantir\\s+(?:pelo\\s+menos\\s+)?' + LGK_NUM + '\\s+(?:\\w+\\s+)?(?:da|de)\\s+mesma\\s+cor').exec(t)) || /par\s+(?:da|de)\s+mesma\s+cor/.test(t)) {
      const r = m ? lgkN(m[1]) : 2; if (!r || r < 1 || r > Math.max.apply(null, qs.map(function (z) { return z.q; }))) return null;
      const soma = qs.reduce(function (a, b) { return a + Math.min(b.q, r - 1); }, 0);
      return lgkR('No pior caso saem até ' + (r - 1) + ' de cada cor (ou todas, se a cor tem menos): ' + qs.map(function (z) { return 'min(' + z.q + ', ' + (r - 1) + ')'; }).join(' + ') + ' = ' + soma + '. A retirada seguinte completa ' + r + ' da mesma cor.\n\n**Resposta: ' + (soma + 1) + ' retiradas.**', 'logica-pombos');
    }
    return null;
  }
  // só o número de cores: "garantir R da mesma cor entre K cores"
  const kc = new RegExp(LGK_NUM + '\\s+cores').exec(t), rr = new RegExp('(?:garantir|garantia\\s+de)\\s+(?:pelo\\s+menos\\s+)?' + LGK_NUM + '\\s+(?:\\w+\\s+)?(?:da|de|com)\\s+(?:a\\s+)?mesma\\s+cor').exec(t);
  if (kc && (rr || /par\s+(?:da|de)\s+mesma\s+cor|duas\s+(?:da|de)\s+mesma\s+cor/.test(t))) {
    const k = lgkN(kc[1]), r = rr ? lgkN(rr[1]) : 2; if (!k || !r || k < 1 || r < 2 || k > 1e6 || r > 1e6) return null;
    return lgkR('No **pior caso** você tira ' + (r - 1) + ' de cada uma das ' + k + ' categorias sem completar ' + r + ': ' + k + ' × ' + (r - 1) + ' = ' + k * (r - 1) + '. A próxima retirada necessariamente completa ' + r + ' iguais (princípio da casa dos pombos).\n\n**Resposta: ' + (k * (r - 1) + 1) + '.** (Assume que há pelo menos ' + r + ' de cada categoria.)', 'logica-pombos');
  }
  return null;
}

// ------------------------------------------------------------------ entrada

export function lgkAjudaTexto() {
  return 'Armadilhas de contagem, jogos e portas lógicas (no aparelho, sem IA): numerar páginas ("quantos algarismos para numerar 150 páginas?"), postes e cortes, andares, posição na fila, múltiplos e "divisíveis por 3 ou 5", jogos eliminatórios, grafos e Euler, jogo de palitos e Nim, portas lógicas (escreva AND, OR, NOT, NAND, NOR, XOR em maiúsculas), cubo pintado e casa dos pombos.';
}

export function lgkResponder(texto) {
  const orig = String(texto == null ? '' : texto).replace(/\s+/g, ' ').trim();
  if (!orig || orig.length > 600) return null;
  const t = lgcSA(orig);
  const fs = [lgkPaginas, lgkPostes, lgkFila, lgkMultiplos, lgkEliminacao, lgkGrafos, lgkJogos, lgkCubo, lgkPombos];
  try {
    for (let i = 0; i < fs.length; i++) { const r = fs[i](t); if (r) return r; }
    return lgkPortas(orig, t);
  } catch (e) { return null; }
}
