// Enunciados em português (v0.70.0): o Paulus entende o PROBLEMA escrito em palavras e resolve a conta no aparelho, exata, sem IA e sem rede.
//
// As regras de calculo-mais.mjs reconhecem formas fixas ("15% de 1200", "juros compostos de ... a ... por ..."). Quem escreve do jeito de todo dia
// ("o produto custava 80 e passou a custar 92, qual o aumento?", "trinta por cento de oitocentos e cinquenta", "3 pedreiros fazem o muro em 12 dias,
// e 4 pedreiros?") não casava com nenhuma e a conta ia para a IA, que erra conta. Aqui:
//   enzNormalizar(n)   número por extenso vira algarismo ("trinta por cento de oitocentos e cinquenta" -> "30 por cento de 850")
//   ENZ_ANTES          regras que valem ANTES das de calculo-mais (a regra antiga responde pela metade: "mmc e mdc" só dava o mdc)
//   ENZ_DEPOIS         regras que só entram se nenhuma de calculo-mais reconheceu o pedido (nada que já funcionava muda)
//   enzSaida(itens, n) monta o resultado no mesmo formato de calculo-mais (enunciado inteiro cabe: até 60 palavras)
//
// Cada regra recebe o texto já normalizado (sem acento, minúsculas, "r$" tirado, espaços únicos) e devolve uma lista de itens ou null.
// Item: { rotulo, expressao, valor, texto, moeda, bool, erro, sensivel }, o mesmo de calculo-mais.mjs. Nomes com prefixo "enz" (no navegador os
// módulos viram um arquivo só). Sem dependência além de calculo.mjs. Contagens usam inteiro exato (BigInt); o resto, número com a conta à mostra.
// Regra de ouro: na dúvida, devolve null (a IA responde com a conta que o programa conseguiu fazer). Suposição feita entra escrita no resultado.

import { formatarNumero, arredondarCasas } from './calculo.mjs';

const ENZ_NUM = '(\\d[\\d.]*(?:,\\d+)?)';

// ------------------------------------------------------------------ utilidades

function enzNum(s) {
  let t = String(s == null ? '' : s).replace(/[.,]+$/, '');
  if (t.indexOf(',') >= 0) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(?:\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  const v = Number(t);
  return isFinite(v) ? v : NaN;
}

function enzNumeros(s) {
  return (String(s).match(new RegExp(ENZ_NUM, 'g')) || []).map(enzNum).filter(function (x) { return isFinite(x); });
}

// Lista de números com sinal ("4, 8, 15 e -3"); "4,8" é decimal, "4, 8" são dois números.
function enzLista(s) {
  return (String(s).match(/-?\d+(?:\.\d{3})*(?:,\d+|\.\d{1,2}(?!\d))?/g) || []).map(function (x) {
    let t = x;
    if (t.indexOf(',') >= 0) t = t.replace(/\./g, '').replace(',', '.');
    else if (/^-?\d{1,3}(?:\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
    return Number(t);
  }).filter(function (x) { return isFinite(x); });
}

function enzF(x, casas) { return formatarNumero(x, { casas: casas == null ? 4 : casas }); }
// Valor já arredondado de propósito: sem o "≈" automático.
function enzA(x, casas) { return formatarNumero(arredondarCasas(x, casas), { casas: casas }); }
function enzM(x) { return formatarNumero(x, { moeda: true }); }
function enzP(x) { return x < 0 ? '(' + enzF(x) + ')' : enzF(x); }

function enzItem(rotulo, expressao, valor, texto, extra) {
  return Object.assign({ rotulo: rotulo, expressao: expressao, valor: valor, texto: texto, moeda: false, bool: false, erro: false, sensivel: false }, extra || {});
}
function enzErro(texto) { return enzItem('', '', null, texto, { erro: true }); }

function enzMdcBig(a, b) { if (a < 0n) a = -a; if (b < 0n) b = -b; while (b) { const t = a % b; a = b; b = t; } return a; }
function enzFatBig(k) { let f = 1n; for (let i = 2n; i <= BigInt(k); i++) f *= i; return f; }
function enzBigTexto(v) { return v.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
function enzCombBig(n, k) { let r = 1n; for (let i = 1n; i <= BigInt(k); i++) r = r * (BigInt(n) - BigInt(k) + i) / i; return r; }

// Fração p/q simplificada em texto ("1/6"); inteiro quando q = 1.
function enzFracao(p, q) {
  p = BigInt(p); q = BigInt(q);
  const g = enzMdcBig(p, q) || 1n;
  p /= g; q /= g;
  return q === 1n ? String(p) : p + '/' + q;
}

// Probabilidade p/q: "1/6 ≈ 16,67%".
function enzProb(p, q) {
  const v = Number(p * 1000000n / q) / 10000;
  return enzFracao(p, q) + ' ≈ ' + enzA(v, 2) + '%';
}

function enzTem(obj, k) { return Object.prototype.hasOwnProperty.call(obj, k); }
function enzNomeProprio(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

// ------------------------------------------------------------------ número por extenso -> algarismo

const ENZ_UNID = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9 };
const ENZ_DEZ = { dez: 10, onze: 11, doze: 12, treze: 13, catorze: 14, quatorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19 };
const ENZ_DEZENAS = { vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90 };
const ENZ_CENTENAS = { cem: 100, cento: 100, duzentos: 200, duzentas: 200, trezentos: 300, trezentas: 300, quatrocentos: 400, quatrocentas: 400,
  quinhentos: 500, quinhentas: 500, seiscentos: 600, seiscentas: 600, setecentos: 700, setecentas: 700, oitocentos: 800, oitocentas: 800,
  novecentos: 900, novecentas: 900 };

function enzEhNumeroPalavra(w) {
  return enzTem(ENZ_UNID, w) || enzTem(ENZ_DEZ, w) || enzTem(ENZ_DEZENAS, w) || enzTem(ENZ_CENTENAS, w) || w === 'mil' || w === 'milhao' || w === 'milhoes';
}

// Lê a sequência de palavras de número que começa em i. Devolve { valor, fim } (fim exclusivo) ou null.
function enzLerSequencia(pal, pos, i) {
  let total = 0, g = 0, j = i, fim = i, usou = false;
  while (j < pal.length) {
    if (j > i && pos[j - 1] !== '') break; // pontuação encerra o número
    let k = j, w = pal[j];
    if (w === 'e') {
      if (!usou || j + 1 >= pal.length) break;
      k = j + 1; w = pal[k];
    }
    if (enzTem(ENZ_CENTENAS, w)) { if (g !== 0) break; g = ENZ_CENTENAS[w]; }
    else if (enzTem(ENZ_DEZ, w)) { if (g % 100 !== 0) break; g += ENZ_DEZ[w]; }
    else if (enzTem(ENZ_DEZENAS, w)) { if (g % 100 !== 0) break; g += ENZ_DEZENAS[w]; }
    else if (enzTem(ENZ_UNID, w)) { const r = g % 100; if (g % 10 !== 0 || (r >= 10 && r < 20)) break; g += ENZ_UNID[w]; }
    else if (w === 'mil') { if (g === 0 && usou) break; total += (g || 1) * 1000; g = 0; }
    else if (w === 'milhao' || w === 'milhoes') { if ((g === 0 && usou) || total !== 0) break; total += (g || 1) * 1000000; g = 0; }
    else break;
    usou = true; fim = k + 1; j = k + 1;
  }
  if (!usou) return null;
  if (fim - i === 1 && (pal[i] === 'um' || pal[i] === 'uma' || pal[i] === 'cento')) return null; // artigo ("um produto") ou "por cento", não número
  if (i > 0 && pal[i - 1] === 'por' && pal[i] === 'cento') return null;
  return { valor: total + g, fim: fim };
}

// "trinta por cento de oitocentos e cinquenta" -> "30 por cento de 850"; "2 milhoes" -> "2000000". Só mexe em palavra de número.
export function enzNormalizar(n) {
  const tokens = String(n == null ? '' : n).split(' ');
  const pre = [], pal = [], pos = [];
  tokens.forEach(function (t) {
    const m = /^([^a-z0-9]*)([a-z]+)([^a-z0-9]*)$/.exec(t);
    if (m) { pre.push(m[1]); pal.push(m[2]); pos.push(m[3]); } else { pre.push(''); pal.push('\u0000'); pos.push(''); }
  });
  const saida = [];
  let i = 0;
  while (i < tokens.length) {
    let r = enzEhNumeroPalavra(pal[i]) ? enzLerSequencia(pal, pos, i) : null;
    // "2 milhoes", "3 mil": a palavra de escala depois de um algarismo é tratada abaixo, não aqui
    if (r && (pal[i] === 'mil' || pal[i] === 'milhao' || pal[i] === 'milhoes') && saida.length && /^[\d.,]+$/.test(saida[saida.length - 1])) r = null;
    if (r) { saida.push(pre[i] + String(r.valor) + pos[r.fim - 1]); i = r.fim; }
    else { saida.push(tokens[i]); i++; }
  }
  // "2 milhoes", "1,5 mil": o número que já veio em algarismo
  return saida.join(' ').replace(/(\d+(?:,\d+)?)\s+(mil|milhao|milhoes)\b/g, function (tudo, num, esc) {
    const v = enzNum(num) * (esc === 'mil' ? 1000 : 1000000);
    return isFinite(v) && Math.abs(v) < 1e15 ? String(Math.round(v)) : tudo;
  });
}

// ------------------------------------------------------------------ mmc e mdc juntos (a regra antiga só dava o mdc)

function enzMmcMdc(n) {
  if (!/\bmmc\b/.test(n) || !/\bmdc\b/.test(n)) return null;
  const nums = enzNumeros(n).filter(function (x) { return Number.isInteger(x) && x > 0; });
  if (nums.length < 2 || nums.length > 8) return null;
  const big = nums.map(function (x) { return BigInt(x); });
  let mdc = big[0], mmc = big[0];
  for (let i = 1; i < big.length; i++) { mdc = enzMdcBig(mdc, big[i]); mmc = mmc / enzMdcBig(mmc, big[i]) * big[i]; }
  const lista = nums.map(function (x) { return enzF(x, 0); }).join('; ');
  return [enzItem('mmc', 'mmc(' + lista + ')', Number(mmc), enzBigTexto(mmc)), enzItem('mdc', 'mdc(' + lista + ')', Number(mdc), enzBigTexto(mdc))];
}

// ------------------------------------------------------------------ variação percentual ("custava 80 e passou a custar 92")

function enzVariacao(n) {
  if (/\d\s*(?:%|por cento)/.test(n)) return null;
  if (!/\b(?:aument\w*|reduc\w*|desconto|variac\w*|percentual|porcentagem|por cento|subiu|caiu|cresc\w*|queda|barateou|encareceu|valoriz\w*)\b/.test(n)) return null;
  if (!/\b(?:custava|era|valia|estava|tinha|ganhava|pagava|vendia|antes|inicialmente|passou|subiu|caiu|ficou|agora|hoje)\b/.test(n)) return null;
  const nums = enzNumeros(n);
  if (nums.length !== 2 || nums[0] === 0) return null;
  let a = nums[0], b = nums[1];
  const p1 = n.search(/\d/), marca = n.search(/\b(?:passou|agora|hoje|ficou|atualmente)\b/);
  if (marca >= 0 && marca < p1) { a = nums[1]; b = nums[0]; }
  const v = (b - a) / Math.abs(a) * 100;
  const dif = b - a;
  return [enzItem('variação percentual', '(' + enzF(b) + ' − ' + enzF(a) + ') ÷ ' + enzF(Math.abs(a)) + ' × 100', v,
    (v > 0 ? '+' : '') + enzF(v) + '%' + (v > 0 ? ' (aumento' : v < 0 ? ' (redução' : ' (sem variação') + (dif ? ' de ' + enzF(Math.abs(dif)) : '') + ')')];
}

// ------------------------------------------------------------------ juros (capital, taxa e prazo escritos no enunciado)

const ENZ_MESES = { mes: 1, meses: 1, ano: 12, anos: 12, semestre: 6, semestres: 6, trimestre: 3, trimestres: 3, bimestre: 2, bimestres: 2, dia: 1 / 30, dias: 1 / 30 };

function enzJuros(n) {
  if (!/\b(?:juros|montante|rendimento|rende|rendeu)\b/.test(n)) return null;
  const re = new RegExp(ENZ_NUM + '\\s*(?:%|por cento)\\s*(?:(?:ao|por|a)\\s*\\.?\\s*(mes|ano|dia|semestre|trimestre|bimestre)\\b|a\\.\\s?(m|a)\\b\\.?)');
  const mt = re.exec(n);
  if (!mt) return null;
  const taxa = enzNum(mt[1]) / 100;
  const unTaxa = mt[2] || (mt[3] === 'm' ? 'mes' : 'ano');
  const resto = n.replace(mt[0], ' ');
  const rp = new RegExp(ENZ_NUM + '\\s*(meses|mes|anos|ano|semestres|trimestres|bimestres|dias)\\b', 'g');
  let prazoMeses = 0, achouPrazo = false, sobra = resto, m;
  while ((m = rp.exec(resto)) !== null) { prazoMeses += enzNum(m[1]) * ENZ_MESES[m[2]]; achouPrazo = true; sobra = sobra.replace(m[0], ' '); }
  if (!achouPrazo || !isFinite(taxa) || taxa <= 0) return null;
  const cm = new RegExp('(?:capital|principal|valor)\\s+(?:inicial\\s+)?(?:de\\s+|e\\s+|=\\s*)?' + ENZ_NUM).exec(sobra)
    || new RegExp('(?:investi|apliquei|emprestei|financiei|depositei|emprestimo\\s+de|aplicacao\\s+de|dividas?\\s+de)\\s+' + ENZ_NUM).exec(sobra);
  let capital = cm ? enzNum(cm[1]) : NaN;
  if (!isFinite(capital)) { const l = enzNumeros(sobra); if (l.length === 1) capital = l[0]; }
  if (!isFinite(capital) || capital <= 0) return null;
  const periodos = prazoMeses / ENZ_MESES[unTaxa];
  if (!isFinite(periodos) || periodos <= 0 || periodos > 1200) return null;
  const simples = /\bsimples\b/.test(n);
  const nota = [];
  if (!simples && !/\bcompost\w*/.test(n)) nota.push('Você não disse se os juros são simples ou compostos: usei compostos (o normal em investimento e financiamento).');
  if (unTaxa === 'dia' || /\bdias\b/.test(n)) nota.push('Mês de 30 dias.');
  if (Math.abs(periodos - Math.round(periodos)) > 1e-9) nota.push('Prazo fracionado: ' + enzF(periodos, 4) + ' período(s) da taxa.');
  let montante, expr;
  if (simples) { montante = capital * (1 + taxa * periodos); expr = enzF(capital) + ' × (1 + ' + enzF(taxa) + ' × ' + enzF(periodos) + ')'; }
  else { montante = capital * Math.pow(1 + taxa, periodos); expr = enzF(capital) + ' × (1 + ' + enzF(taxa) + ')^' + enzF(periodos); }
  const itens = [enzItem('montante (juros ' + (simples ? 'simples' : 'compostos') + ')', expr, montante, enzM(montante), { moeda: true }),
    enzItem('juros', 'montante − capital', montante - capital, enzM(montante - capital), { moeda: true })];
  if (nota.length) itens.push(enzItem('observação', '', null, nota.join(' ')));
  return itens;
}

// ------------------------------------------------------------------ estatística descritiva de uma lista

function enzDescritiva(n) {
  if (/\b(?:ponderad\w*|geometric\w*|harmonic\w*|movel|moveis|velocidade|km|quilometros?)\b|\dh\d/.test(n)) return null;
  const chaves = [['media', /\bmedia\b/], ['mediana', /\bmediana\b/], ['moda', /\bmoda\b/], ['dp', /\bdesvio(?:\s+padrao)?\b|\bdp\b/],
    ['variancia', /\bvariancia\b/], ['amplitude', /\bamplitude\b/]];
  const quer = chaves.filter(function (c) { return c[1].test(n); }).map(function (c) { return c[0]; });
  if (!quer.length) return null;
  let ultimo = 0;
  chaves.forEach(function (c) { const m = c[1].exec(n); if (m) ultimo = Math.max(ultimo, m.index + m[0].length); });
  let nums = enzLista(n.slice(ultimo));
  if (nums.length < 2) nums = enzLista(n.slice(0, ultimo));
  if (nums.length < 2 || nums.length > 500) return null;
  const k = nums.length, soma = nums.reduce(function (s, x) { return s + x; }, 0), media = soma / k;
  const ord = nums.slice().sort(function (a, b) { return a - b; });
  const med = k % 2 ? ord[(k - 1) / 2] : (ord[k / 2 - 1] + ord[k / 2]) / 2;
  const ss = nums.reduce(function (s, x) { return s + (x - media) * (x - media); }, 0);
  const dados = nums.length <= 12 ? nums.map(function (x) { return enzF(x); }).join('; ') : k + ' valores';
  const itens = [];
  if (quer.indexOf('media') >= 0) itens.push(enzItem('média', enzF(soma) + ' ÷ ' + k, media, enzF(media)));
  if (quer.indexOf('mediana') >= 0) itens.push(enzItem('mediana', 'valor do meio de ' + dados + ' (em ordem)', med, enzF(med)));
  if (quer.indexOf('moda') >= 0) {
    const f = new Map(); nums.forEach(function (x) { f.set(x, (f.get(x) || 0) + 1); });
    const mx = Math.max.apply(null, Array.from(f.values()));
    itens.push(mx === 1 ? enzItem('moda', '', null, 'não há moda: nenhum valor se repete') : enzItem('moda', 'valor mais frequente (' + mx + ' vezes)', null, Array.from(f.entries()).filter(function (e) { return e[1] === mx; }).map(function (e) { return enzF(e[0]); }).join(' e ')));
  }
  if (quer.indexOf('variancia') >= 0 && k > 1) {
    itens.push(enzItem('variância amostral (÷ n − 1)', 'Σ(x − média)² ÷ ' + (k - 1), ss / (k - 1), enzF(ss / (k - 1))));
    itens.push(enzItem('variância populacional (÷ n)', 'Σ(x − média)² ÷ ' + k, ss / k, enzF(ss / k)));
  }
  if (quer.indexOf('dp') >= 0 && k > 1) {
    itens.push(enzItem('desvio padrão amostral (÷ n − 1)', '√(Σ(x − média)² ÷ ' + (k - 1) + ')', Math.sqrt(ss / (k - 1)), enzF(Math.sqrt(ss / (k - 1)))));
    itens.push(enzItem('desvio padrão populacional (÷ n)', '√(Σ(x − média)² ÷ ' + k + ')', Math.sqrt(ss / k), enzF(Math.sqrt(ss / k))));
  }
  if (quer.indexOf('amplitude') >= 0) itens.push(enzItem('amplitude', enzF(ord[k - 1]) + ' − ' + enzP(ord[0]), ord[k - 1] - ord[0], enzF(ord[k - 1] - ord[0])));
  return itens.length ? itens : null;
}

// ------------------------------------------------------------------ velocidade, distância e tempo

function enzHorasDoTexto(s) {
  let h = 0, ok = false, m;
  if ((m = new RegExp(ENZ_NUM + '\\s*(?:h|horas?)(?![a-z])\\s*(?:e\\s*)?(?:(\\d{1,2})\\s*(?:min\\w*)?|(meia))?').exec(s))) {
    h += enzNum(m[1]); ok = true;
    if (m[2]) h += Number(m[2]) / 60; else if (m[3]) h += 0.5;
    s = s.replace(m[0], ' ');
  }
  if ((m = new RegExp(ENZ_NUM + '\\s*min\\w*').exec(s))) { h += enzNum(m[1]) / 60; ok = true; s = s.replace(m[0], ' '); }
  if ((m = new RegExp(ENZ_NUM + '\\s*(?:seg\\w*|s)\\b').exec(s))) { h += enzNum(m[1]) / 3600; ok = true; }
  return ok && isFinite(h) && h > 0 ? h : NaN;
}

function enzTextoHoras(h) {
  const mt = Math.round(h * 60), hh = Math.floor(mt / 60), mm = mt % 60;
  return (hh ? hh + ' h' : '') + (hh && mm ? ' ' : '') + (mm || !hh ? mm + ' min' : '');
}

function enzVelocidade(n) {
  let m = new RegExp(ENZ_NUM + '\\s*(km|quilometros?|metros?|m)\\b\\s+em\\s+([^?]+)').exec(n);
  if (m && /\bvelocidade|\bkm\s*\/\s*h|\bpor\s+hora|\bquantos\s+km\s+por\b/.test(n)) {
    const d = enzNum(m[1]), h = enzHorasDoTexto(m[3]);
    if (!(d > 0) || !isFinite(h)) return null;
    const km = /^k|^q/.test(m[2]) ? d : d / 1000;
    const v = km / h;
    return [enzItem('velocidade média', enzF(km) + ' km ÷ ' + enzF(h) + ' h (' + enzTextoHoras(h) + ')', v, enzF(v) + ' km/h'),
      enzItem('em metros por segundo', enzF(v) + ' ÷ 3,6', v / 3.6, enzF(v / 3.6) + ' m/s')];
  }
  const vm = new RegExp(ENZ_NUM + '\\s*(?:km\\s*\\/\\s*h|km por hora|quilometros por hora)').exec(n);
  if (!vm) return null;
  const v = enzNum(vm[1]);
  const resto = n.replace(vm[0], ' ');
  const tm = /\b(?:durante|por|em)\s+([^?]+)/.exec(resto);
  if (tm && /\b(?:quantos\s+km|quantos\s+quilometros|distancia|percorre|percorr\w+)\b/.test(n)) {
    const h = enzHorasDoTexto(tm[1]);
    if (isFinite(h) && v > 0) return [enzItem('distância', enzF(v) + ' km/h × ' + enzF(h) + ' h (' + enzTextoHoras(h) + ')', v * h, enzF(v * h) + ' km')];
  }
  const dm = new RegExp(ENZ_NUM + '\\s*km\\b(?!\\s*/)').exec(resto);
  if (dm && /\b(?:quanto\s+tempo|quantas\s+horas|tempo)\b/.test(n) && v > 0) {
    const d = enzNum(dm[1]);
    return [enzItem('tempo', enzF(d) + ' km ÷ ' + enzF(v) + ' km/h', d / v, enzF(d / v) + ' h (' + enzTextoHoras(d / v) + ')')];
  }
  return null;
}

// ------------------------------------------------------------------ permutação, círculo, arranjo e anagramas

function enzPermutacao(n) {
  const an = /\banagramas?\b/.test(n) ? (/\bpalavra\s+([a-z]{2,20})\b/.exec(n) || /\banagramas?\s+(?:da|de|do)\s+([a-z]{2,20})\b/.exec(n)) : null;
  if (an) {
    const p = an[1], cont = {};
    p.split('').forEach(function (c) { cont[c] = (cont[c] || 0) + 1; });
    let den = 1n; const reps = [];
    Object.keys(cont).forEach(function (c) { if (cont[c] > 1) { den *= enzFatBig(cont[c]); reps.push(c.toUpperCase() + ' ×' + cont[c]); } });
    const r = enzFatBig(p.length) / den;
    return [enzItem('anagramas de ' + p.toUpperCase(), p.length + '!' + (reps.length ? ' ÷ (' + Object.keys(cont).filter(function (c) { return cont[c] > 1; }).map(function (c) { return cont[c] + '!'; }).join(' × ') + ')' : ''),
      Number(r), enzBigTexto(r) + (reps.length ? ' (letras repetidas: ' + reps.join(', ') + ')' : ''))];
  }
  if (!/\b(?:quantas|quantos)\s+(?:maneiras|formas|modos|ordens|filas|jeitos)\b/.test(n)) return null;
  if (/\b(?:escolher|comissao|grupo|subconjunto|dupla|trio|pares|time|equipe|sorte\w*)\b/.test(n)) return null;
  const nums = enzNumeros(n).filter(function (x) { return Number.isInteger(x); });
  if (!/\b(?:fila|sentar|sentadas?|enfileir\w*|ordem|alinhar|organizar|posicionar|ordenar|dispor|permut\w*|lugares|cadeiras|podio|vagas|posicoes)\b/.test(n)) return null;
  if (/\b(?:lugares|cadeiras|podio|vagas|posicoes)\b/.test(n) || /\bpodio\b/.test(n)) {
    const N = nums[0], K = /\bpodio\b/.test(n) && nums.length === 1 ? 3 : nums[1];
    if (!(N >= 1 && K >= 1 && K <= N && N <= 60) || nums.length > 2) return null;
    let r = 1n; for (let i = 0; i < K; i++) r *= BigInt(N - i);
    return [enzItem('arranjo A(' + N + ', ' + K + ')', N + '!' + ' ÷ ' + (N - K) + '!', Number(r), enzBigTexto(r) + ' maneiras (a ordem importa)')];
  }
  if (nums.length !== 1) return null;
  const N = nums[0];
  if (!(N >= 1 && N <= 60)) return null;
  if (/\b(?:circulo|circular|roda|mesa\s+redonda|redonda)\b/.test(n)) {
    const r = enzFatBig(N - 1);
    return [enzItem('permutação circular', '(' + N + ' − 1)!', Number(r), enzBigTexto(r) + ' maneiras (rotações iguais contam uma vez)')];
  }
  const r = enzFatBig(N);
  return [enzItem('permutação', N + '!', Number(r), enzBigTexto(r) + ' maneiras')];
}

// ------------------------------------------------------------------ "7 fatorial dividido por 5 fatorial"

function enzFatorialDiv(n) {
  const m = new RegExp(ENZ_NUM + '\\s*(?:!|fatorial)\\s*(?:dividido\\s+por|\\/|÷|sobre|:)\\s*' + ENZ_NUM + '\\s*(?:!|fatorial)').exec(n);
  if (!m) return null;
  const a = enzNum(m[1]), b = enzNum(m[2]);
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0 || a > 500 || b > 500) return null;
  const fa = enzFatBig(a), fb = enzFatBig(b);
  const q = enzFracao(fa, fb);
  const txt = q.indexOf('/') < 0 ? enzBigTexto(BigInt(q)) : q;
  return [enzItem('divisão de fatoriais', a + '! ÷ ' + b + '!', q.indexOf('/') < 0 ? Number(q) : Number(fa) / Number(fb), txt)];
}

// ------------------------------------------------------------------ progressão aritmética e geométrica

function enzProgressao(n) {
  const pa = /\bprogressao\s+aritmetica\b|\bpa\b/.test(n), pg = /\bprogressao\s+geometrica\b|\bpg\b/.test(n);
  if (pa === pg) return null;
  const a1m = new RegExp('(?:\\ba\\s*1|primeiro\\s+termo)\\s*(?:=|:|e|de)?\\s*(-?' + ENZ_NUM + ')').exec(n);
  const rm = new RegExp('(?:razao|\\br|\\bq)\\s*(?:=|:|e|de)?\\s*(-?' + ENZ_NUM + ')').exec(n);
  if (!a1m || !rm) return null;
  const a1 = enzNum(a1m[1]), r = enzNum(rm[1]);
  if (!isFinite(a1) || !isFinite(r)) return null;
  const sm = /\bsoma\s+dos\s+(\d{1,4})\s+primeiros|\bsoma\s+dos\s+primeiros\s+(\d{1,4})/.exec(n);
  const sem = n.replace(a1m[0], ' ').replace(rm[0], ' ');
  const tm = /\btermo\s+(?:de\s+ordem\s+|numero\s+|n\s*=\s*)?(\d{1,4})\b/.exec(sem) || /\b(\d{1,4})\s*[ºo°]?\s*termo\b/.exec(sem) || /\ba\s*(\d{1,4})\b(?!\s*=)/.exec(sem);
  const infinita = pg && /\binfinit\w*|\binfinito\b/.test(n) && /\bsoma\b/.test(n);
  const itens = [];
  const sn = sm ? Number(sm[1] || sm[2]) : NaN, tn = tm ? Number(tm[1]) : NaN;
  if (infinita) {
    if (Math.abs(r) >= 1) return [enzErro('A soma infinita só existe quando |q| < 1.')];
    return [enzItem('soma dos infinitos termos', 'a₁ ÷ (1 − q)', a1 / (1 - r), enzF(a1 / (1 - r)))];
  }
  if (isFinite(tn) && tn >= 1) {
    const v = pa ? a1 + (tn - 1) * r : a1 * Math.pow(r, tn - 1);
    itens.push(enzItem('termo a' + tn, pa ? enzF(a1) + ' + (' + tn + ' − 1) × ' + enzP(r) : enzF(a1) + ' × ' + enzP(r) + '^(' + tn + ' − 1)', v, enzF(v)));
  }
  if (isFinite(sn) && sn >= 1) {
    let v, e;
    if (pa) { v = sn * (2 * a1 + (sn - 1) * r) / 2; e = sn + ' × (2 × ' + enzP(a1) + ' + (' + sn + ' − 1) × ' + enzP(r) + ') ÷ 2'; }
    else if (r === 1) { v = a1 * sn; e = enzF(a1) + ' × ' + sn; }
    else { v = a1 * (Math.pow(r, sn) - 1) / (r - 1); e = enzF(a1) + ' × (' + enzP(r) + '^' + sn + ' − 1) ÷ (' + enzP(r) + ' − 1)'; }
    itens.push(enzItem('soma dos ' + sn + ' primeiros', e, v, enzF(v)));
  }
  return itens.length ? itens : null;
}

// ------------------------------------------------------------------ raízes de polinômio de grau 3 ou 4 (raízes racionais + resto)

function enzPolinomio(n) {
  if (!/\b(?:raizes?|zeros?|resolva|fatore|fatorar|equacao)\b/.test(n) || /\b[yz]\b/.test(n)) return null;
  const t0 = n.replace(/³/g, '^3').replace(/⁴/g, '^4').replace(/²/g, '^2').replace(/\*\*/g, '^');
  const im = /(?:de|:|resolva|equacao)\s+([-+0-9x^*\s.]+?)(?:\s*=\s*0)?\s*$/.exec(t0.replace(/\s*\?\s*$/, ''));
  if (!im || !/x\s*\^\s*[34]/.test(im[1])) return null;
  const expr = im[1].replace(/\s+/g, '');
  const coef = {};
  const re = /([+-]?)(\d+)?\*?(x(?:\^(\d+))?)?/g;
  let m, usado = 0;
  while ((m = re.exec(expr)) !== null) {
    if (m[0] === '') { re.lastIndex++; continue; }
    if (!m[2] && !m[3]) continue;
    const g = m[3] ? (m[4] ? Number(m[4]) : 1) : 0;
    const c = (m[1] === '-' ? -1 : 1) * (m[2] ? Number(m[2]) : 1);
    coef[g] = (coef[g] || 0) + c; usado += m[0].length;
  }
  if (usado !== expr.length) return null;
  let grau = 0; Object.keys(coef).forEach(function (g) { if (coef[g] !== 0) grau = Math.max(grau, Number(g)); });
  if (grau < 3 || grau > 4) return null;
  let p = []; for (let g = grau; g >= 0; g--) p.push(BigInt(coef[g] || 0));
  // c(num/den) · den^grau = Σ c[i] · num^(d−i) · den^i: zero exato, sem ponto flutuante
  const zero = function (c, num, den) { const d = c.length - 1; let s = 0n; for (let i = 0; i <= d; i++) s += c[i] * num ** BigInt(d - i) * den ** BigInt(i); return s === 0n; };
  const divisores = function (v) { v = v < 0n ? -v : v; const r = []; for (let i = 1n; i * i <= v && i < 100000n; i++) if (v % i === 0n) { r.push(i); if (i * i !== v) r.push(v / i); } return r; };
  const raizes = [];
  let guard = 0;
  while (p.length > 3 && guard++ < 6) {
    let acho = null;
    const a0 = p[p.length - 1], an = p[0];
    if (a0 === 0n) acho = [0n, 1n];
    else {
      const ps = divisores(a0), qs = divisores(an);
      for (const q of qs) { for (const pp of ps) { for (const s of [1n, -1n]) { if (!acho && enzMdcBig(pp, q) === 1n && zero(p, s * pp, q)) acho = [s * pp, q]; } if (acho) break; } if (acho) break; }
    }
    if (!acho) break;
    raizes.push(acho);
    // divide por (den·x − num): b_k = (c_k + num·b_{k−1}) ÷ den, exata porque num/den é raiz (lema de Gauss)
    const num = acho[0], den = acho[1], b = [];
    let ant = 0n, ok = true;
    for (let i = 0; i < p.length - 1; i++) { const v = p[i] + num * ant; if (v % den !== 0n) { ok = false; break; } ant = v / den; b.push(ant); }
    if (!ok) break;
    p = b;
  }
  if (!raizes.length || p.length > 3) return null; // sobrou grau 3: raízes irracionais, deixa para a IA
  const fmt = function (r) { return r[1] === 1n ? String(r[0]) : r[0] + '/' + r[1]; };
  const contagem = {}; raizes.forEach(function (r) { const k = fmt(r); contagem[k] = (contagem[k] || 0) + 1; });
  const partes = Object.keys(contagem).map(function (k) { return 'x = ' + k + (contagem[k] > 1 ? ' (raiz dupla ou tripla: ×' + contagem[k] + ')' : ''); });
  const itens = [];
  let resto = null;
  if (p.length === 3) {
    const A = Number(p[0]), B = Number(p[1]), C = Number(p[2]), D = B * B - 4 * A * C;
    if (D >= 0) {
      const sq = Math.sqrt(D);
      if (Number.isInteger(sq)) { partes.push('x = ' + enzF((-B + sq) / (2 * A)), 'x = ' + enzF((-B - sq) / (2 * A))); }
      else partes.push('x ≈ ' + enzF((-B + sq) / (2 * A)), 'x ≈ ' + enzF((-B - sq) / (2 * A)));
      resto = 'o fator restante ' + A + 'x² + ' + B + 'x + ' + C + ' (Δ = ' + D + ')';
    } else { partes.push('sem raízes reais no fator restante ' + A + 'x² + ' + B + 'x + ' + C + ' (Δ = ' + D + ' < 0)'); }
  } else if (p.length === 2) {
    const A = Number(p[0]), B = Number(p[1]);
    if (A !== 0) { const x = -B / A; partes.push(Number.isInteger(x) ? 'x = ' + x : 'x = ' + enzF(x)); }
  }
  itens.push(enzItem('raízes de ' + im[1].trim(), 'busca de raízes racionais (divisores de a₀ ÷ divisores de aₙ) e divisão do polinômio', null, partes.join('; ')));
  if (resto) itens.push(enzItem('conferência', '', null, 'cada raiz racional foi testada por substituição exata (resultado 0); o que sobrou do polinômio, ' + resto + ', saiu pela fórmula de Bhaskara'));
  else itens.push(enzItem('conferência', '', null, 'cada raiz foi testada por substituição exata (resultado 0)'));
  return itens;
}

// ------------------------------------------------------------------ probabilidade: dados, baralho e moeda

function enzDistDados(k) {
  let d = new Map([[0, 1n]]);
  for (let i = 0; i < k; i++) {
    const nd = new Map();
    d.forEach(function (c, s) { for (let f = 1; f <= 6; f++) nd.set(s + f, (nd.get(s + f) || 0n) + c); });
    d = nd;
  }
  return d;
}

function enzProbabilidade(n) {
  if (!/\bprobabilidade|\bchance\b|\bqual\s+a\s+chance\b/.test(n)) return null;
  let m = /\b([2-4])\s+dados\b/.exec(n) || (/\bdois\s+dados\b/.test(n) ? [0, '2'] : null);
  if (m && /\bsoma\b/.test(n)) {
    const k = Number(m[1]), d = enzDistDados(k), total = 6n ** BigInt(k);
    const sm = /\bsoma\b([^\d]{0,40})(\d{1,2})/.exec(n);
    if (!sm) return null;
    const alvo = Number(sm[2]), ctx = sm[1];
    let op = '=', fav = 0n;
    if (/\b(?:maior\s+ou\s+igual|pelo\s+menos|no\s+minimo|ao\s+menos)\b/.test(n)) op = '≥';
    else if (/\b(?:menor\s+ou\s+igual|no\s+maximo|ate)\b/.test(n)) op = '≤';
    else if (/\b(?:maior\s+que|acima\s+de|mais\s+de)\b/.test(n)) op = '>';
    else if (/\b(?:menor\s+que|abaixo\s+de|menos\s+de)\b/.test(n)) op = '<';
    d.forEach(function (c, s) { if ((op === '=' && s === alvo) || (op === '≥' && s >= alvo) || (op === '≤' && s <= alvo) || (op === '>' && s > alvo) || (op === '<' && s < alvo)) fav += c; });
    return [enzItem('probabilidade (soma ' + op + ' ' + alvo + ' em ' + k + ' dados)', fav + ' ÷ ' + total + ' casos', Number(fav) / Number(total), enzProb(fav, total))];
  }
  if (m && Number(m[1]) === 2 && /\b(?:numeros?\s+iguais|mesmo\s+numero|faces?\s+iguais|dados\s+iguais|dupla)\b/.test(n)) return [enzItem('probabilidade (dois dados iguais)', '6 ÷ 36 casos', 1 / 6, enzProb(6n, 36n))];
  const classes = [[/\bases?\b/, 4, 'ases'], [/\breis?\b/, 4, 'reis'], [/\b(?:damas?|rainhas?)\b/, 4, 'damas'], [/\bvaletes?\b/, 4, 'valetes'], [/\bfiguras?\b/, 12, 'figuras'],
    [/\bcopas\b/, 13, 'copas'], [/\bouros\b/, 13, 'ouros'], [/\bespadas\b/, 13, 'espadas'], [/\bpaus\b/, 13, 'paus'], [/\bcartas?\s+vermelhas?\b/, 26, 'cartas vermelhas'], [/\bcartas?\s+pretas?\b/, 26, 'cartas pretas']];
  if (/\bbaralho\b|\b52\s+cartas\b|\bcartas\b/.test(n)) {
    const cl = classes.find(function (c) { return c[0].test(n); });
    if (cl) {
      const mm = new RegExp('\\b(\\d{1,2})\\s+(?:' + cl[2].replace(/s$/, '') + '\\w*|cartas?\\s+\\w+)').exec(n) || /\b(\d{1,2})\s+\w+\s+(?:seguid\w+|consecutiv\w+)/.exec(n);
      const draws = mm ? Number(mm[1]) : 1;
      const K = cl[1];
      if (draws < 1 || draws > K) return null;
      const com = /\bcom\s+reposicao\b/.test(n);
      let pn = 1n, pd = 1n;
      for (let i = 0; i < draws; i++) { pn *= BigInt(com ? K : K - i); pd *= BigInt(com ? 52 : 52 - i); }
      const nota = com ? 'com reposição' : (/\bsem\s+reposicao\b/.test(n) ? 'sem reposição' : 'sem reposição (suposição: cartas tiradas em sequência não voltam ao baralho)');
      const cad = []; for (let i = 0; i < draws; i++) cad.push(com ? K + '/52' : (K - i) + '/' + (52 - i));
      return [enzItem('probabilidade (' + draws + ' ' + cl[2] + ' em sequência, ' + nota + ')', cad.join(' × '), Number(pn * 1000000n / pd) / 1000000, enzProb(pn, pd))];
    }
  }
  if (/\bmoedas?\b/.test(n)) {
    const nm = /\b(\d{1,2})\s+(?:lancamentos|vezes|moedas)\b/.exec(n);
    const km = /\b(?:exatamente\s+|pelo\s+menos\s+|no\s+minimo\s+|no\s+maximo\s+|ao\s+menos\s+)?(\d{1,2})\s+(?:caras?|coroas?)\b/.exec(n);
    if (!km) return null;
    const K = Number(km[1]);
    if (/\b(?:seguidas?|consecutiv\w+)\b/.test(n) && (!nm || Number(nm[1]) === K)) return [enzItem('probabilidade (' + K + ' iguais seguidas)', '(1/2)^' + K, Math.pow(0.5, K), enzProb(1n, 2n ** BigInt(K)))];
    if (!nm) return null;
    const N = Number(nm[1]);
    if (K > N || N > 60) return null;
    const modo = /\b(?:pelo\s+menos|no\s+minimo|ao\s+menos)\b/.test(n) ? '≥' : /\bno\s+maximo\b/.test(n) ? '≤' : '=';
    let fav = 0n;
    for (let j = 0; j <= N; j++) if ((modo === '=' && j === K) || (modo === '≥' && j >= K) || (modo === '≤' && j <= K)) fav += enzCombBig(N, j);
    return [enzItem('probabilidade (' + modo + ' ' + K + ' em ' + N + ' lançamentos)', fav + ' ÷ 2^' + N, Number(fav * 1000000n / 2n ** BigInt(N)) / 1000000, enzProb(fav, 2n ** BigInt(N)))];
  }
  return null;
}

// ------------------------------------------------------------------ regra de três escrita em frase (direta, inversa e composta)

const ENZ_AGENTES = /^(?:pedreir|operari|trabalhador|maquina|torneira|pessoa|homem|mulher|funcionari|costureira|caminha|bomba|trator|encanador|pintor|padeiro|cozinheir|professor|medico|enfermeir|tecnic|digitador|servente|eletricista|impressora|computador|motor|fiscal|atendente|colhedor|lavador|carregador|ajudante|assistente|psicolog)/;
const ENZ_TEMPO = /^(?:segundo|minuto|hora|dia|semana|mes|ano|quinzena)/;
const ENZ_DIRETA = /^(?:real|reais|litro|kg|quilo|grama|metro|km|quilometro|peca|unidade|pagina|garrafa|caixa|copia|ovo|pao|bolo|dose|sacola|cesta|familia|visita|consulta|atendimento|prato|refeicao|cartao)/;
function enzSing(s) { return String(s).replace(/(?:oes|aes)$/, 'ao').replace(/(?:es)$/, 'e').replace(/s$/, ''); }

function enzRegraTres(n) {
  if (!/\bquant[oa]s?\b/.test(n)) return null;
  // Composta: A agentes fazem B itens em C tempo; D agentes ... E itens ... quanto tempo / quantos itens
  let m = new RegExp(ENZ_NUM + '\\s+([a-z]+)\\s+(?:[a-z]+\\s+){0,2}?' + ENZ_NUM + '\\s+([a-z]+)\\s+(?:[a-z]+\\s+){0,2}?em\\s+' + ENZ_NUM + '\\s+([a-z]+)').exec(n);
  if (m) {
    const X = enzSing(m[2]), Y = enzSing(m[4]), Z = enzSing(m[6]);
    if (ENZ_TEMPO.test(Z) && X !== Y && !ENZ_TEMPO.test(X) && !ENZ_TEMPO.test(Y)) {
      const A = enzNum(m[1]), B = enzNum(m[3]), C = enzNum(m[5]);
      const resto = n.slice(m.index + m[0].length);
      const dm = new RegExp(ENZ_NUM + '\\s+' + m[2].slice(0, Math.max(4, m[2].length - 2)) + '\\w*').exec(resto);
      const em = new RegExp(ENZ_NUM + '\\s+' + m[4].slice(0, Math.max(4, m[4].length - 2)) + '\\w*').exec(resto);
      const fm = new RegExp('(?:em|durante|por)\\s+' + ENZ_NUM + '\\s+' + m[6].slice(0, Math.max(3, m[6].length - 2)) + '\\w*').exec(resto);
      if (dm && em && A > 0 && B > 0 && C > 0 && !fm) {
        const D = enzNum(dm[1]), E = enzNum(em[1]);
        if (D > 0 && E > 0) {
          const t = C * (E / B) * (A / D);
          return [enzItem('tempo (regra de três composta)', enzF(C) + ' × (' + enzF(E) + ' ÷ ' + enzF(B) + ') × (' + enzF(A) + ' ÷ ' + enzF(D) + ')', t, enzF(t) + ' ' + m[6]),
            enzItem('como pensar', '', null, 'o ritmo de cada um não muda: ' + enzF(B) + ' ÷ (' + enzF(A) + ' × ' + enzF(C) + ') = ' + enzF(B / (A * C)) + ' por unidade de tempo.')];
        }
      }
      if (dm && fm && A > 0 && B > 0 && C > 0 && !em) {
        const D = enzNum(dm[1]), F = enzNum(fm[1]);
        if (D > 0 && F > 0) {
          const q = B * (D / A) * (F / C);
          return [enzItem('quantidade (regra de três composta)', enzF(B) + ' × (' + enzF(D) + ' ÷ ' + enzF(A) + ') × (' + enzF(F) + ' ÷ ' + enzF(C) + ')', q, enzF(q) + ' ' + m[4])];
        }
      }
    }
  }
  // Simples: A X ... B Y ... C X ... quanto(s) Y
  const mm = [];
  const rr = new RegExp(ENZ_NUM + '\\s*(km\\s*\\/\\s*h|[a-z]+)', 'g'); let t, fim2 = 0;
  while ((t = rr.exec(n)) !== null) { mm.push([enzNum(t[1]), t[2].replace(/\s+/g, '')]); if (mm.length === 2) fim2 = rr.lastIndex; }
  if (mm.length !== 3) return null;
  const x1 = enzSing(mm[0][1]), y = enzSing(mm[1][1]), x3 = enzSing(mm[2][1]);
  if (x1 !== x3 || x1 === y) return null;
  if (!/\bquant[oa]s?\b/.test(n.slice(fim2))) return null;
  const A = mm[0][0], B = mm[1][0], C = mm[2][0];
  if (!(A > 0 && B > 0 && C > 0)) return null;
  let inversa = null;
  if (/^km\/h$/.test(mm[0][1]) && ENZ_TEMPO.test(y)) inversa = true;
  else if (ENZ_AGENTES.test(x1) && ENZ_TEMPO.test(y)) inversa = true;
  else if (ENZ_TEMPO.test(x1) && !ENZ_AGENTES.test(y)) inversa = false;
  else if (ENZ_DIRETA.test(y) || ENZ_DIRETA.test(x1)) inversa = false;
  if (inversa === null) return null;
  const v = inversa ? A * B / C : B * C / A;
  const nomeX = mm[0][1], nomeY = mm[1][1];
  return [enzItem('regra de três ' + (inversa ? 'inversa' : 'direta'), inversa ? enzF(A) + ' × ' + enzF(B) + ' ÷ ' + enzF(C) : enzF(B) + ' × ' + enzF(C) + ' ÷ ' + enzF(A), v, enzF(v) + ' ' + nomeY),
    enzItem('como pensar', '', null, inversa ? 'mais ' + nomeX + ', menos ' + nomeY + ' (o produto ' + enzF(A * B) + ' fica fixo).' : 'mais ' + nomeX + ', mais ' + nomeY + ' (a razão ' + enzF(B / A) + ' ' + nomeY + ' por ' + x1 + ' fica fixa).')];
}

// ------------------------------------------------------------------ renda per capita e fração do salário mínimo escritas em frase

function enzRenda(n) {
  const sm = new RegExp('salario\\s+minimo\\s*(?:de\\s+|e\\s+|=\\s*|:\\s*|vale\\s+)?' + ENZ_NUM).exec(n);
  const salMin = sm ? enzNum(sm[1]) : NaN;
  const pm = new RegExp('(?:somos|sao|moram|vivem|residem|temos)\\s+' + ENZ_NUM + '(?:\\s+(?:pessoas|na\\s+casa|em\\s+casa|moradores))?').exec(n)
    || new RegExp(ENZ_NUM + '\\s+(?:pessoas|moradores|membros|integrantes)\\b').exec(n);
  const im = new RegExp('(?:renda|salario|ganho|ganhamos|recebo|recebemos|total)[^\\d]{0,40}?' + ENZ_NUM).exec(n.replace(sm ? sm[0] : '', ' '));
  const itens = [];
  if (pm && im && /\bper\s+capita\b|\bpor\s+pessoa\b/.test(n)) {
    const renda = enzNum(im[1]), pes = enzNum(pm[1]);
    if (!(pes >= 1) || !Number.isInteger(pes) || !(renda >= 0) || renda === enzNum(pm[1]) && im[1] === pm[1]) return null;
    const pc = renda / pes;
    itens.push(enzItem('renda per capita', enzF(renda) + ' ÷ ' + enzF(pes), pc, enzM(pc), { moeda: true }));
    if (isFinite(salMin) && salMin > 0) {
      itens.push(enzItem('em relação ao salário mínimo (' + enzM(salMin) + ')', enzM(pc) + ' ÷ ' + enzM(salMin), pc / salMin, enzF(pc / salMin, 3) + ' do salário mínimo' + (pc <= salMin / 4 ? ' (até ¼)' : pc <= salMin / 2 ? ' (acima de ¼ e até ½)' : ' (acima de ½)')));
    }
    return itens;
  }
  if (isFinite(salMin) && salMin > 0) {
    const fr = /\b(meio|metade|1\s*\/\s*2)\s+(?:de\s+um\s+)?salario/.test(n) ? [0.5, 'meio salário mínimo']
      : /\b(?:um\s+quarto|1\s*\/\s*4)\s+(?:de\s+um\s+)?salario/.test(n) ? [0.25, '¼ do salário mínimo']
      : null;
    if (fr) return [enzItem(fr[1], enzM(salMin) + ' × ' + enzF(fr[0]), salMin * fr[0], enzM(salMin * fr[0]), { moeda: true })];
  }
  return null;
}

// ------------------------------------------------------------------ painel

export const ENZ_ANTES = [enzMmcMdc];
export const ENZ_DEPOIS = [enzVariacao, enzJuros, enzVelocidade, enzDescritiva, enzFatorialDiv, enzPermutacao, enzProgressao, enzPolinomio, enzProbabilidade, enzRegraTres, enzRenda];

// Mesmo formato de cmxSaida (calculo-mais.mjs), com folga para o enunciado inteiro: até 60 palavras e sem pergunta de norma ou de caso concreto.
export function enzSaida(itens, n) {
  const palavras = String(n).replace(/[^a-z]+/g, ' ').split(' ').filter(Boolean).length;
  const contexto = /\b(?:direito|elegivel|elegibilidade|incluir|bpc|cras|creas|loas|suas|cadunico|bolsa|beneficio|relatorio|parecer)\b/.test(n);
  return { itens: itens, soConta: palavras <= 60 && !contexto, sensivel: false, origem: 'especial' };
}