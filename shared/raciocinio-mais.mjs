// Matemática e lógica EM PALAVRAS, no aparelho, sem IA e sem rede (v0.138.0).
// Cobre o que caía em "não encontrei" ou era respondido errado pelos atalhos genéricos: problema do "um número", consecutivos, soma e produto,
// cabeças e patas, idades no passado/futuro, média com valor faltando, porcentagem em frase, rachar conta, preço por unidade, combustível,
// primos, comparar e ordenar frações, dia da semana de qualquer data, ano bissexto, combinatória e probabilidade comuns, ângulo do relógio,
// condicional escrita em português (modus ponens/tollens e as duas falácias), caixas com uma frase verdadeira e sequências de letras.
// REGRA: o padrão tem de cobrir a pergunta INTEIRA. Sobrou texto que não foi lido, devolve null (melhor passar adiante que responder errado).
//   rmxResponder(texto) -> { texto, analise, avisos } ou null
// Nomes com prefixo "rmx" (no navegador os módulos viram um arquivo só). Sem lookbehind e sem BigInt (Safari/iOS antigos).

import { formatarNumero } from './calculo.mjs';
import { lgcResponder } from './logica.mjs';

const RMX_AVISO = 'Resposta feita neste aparelho, sem IA e sem gastar cota. Confira se o enunciado foi lido do jeito que você quis dizer.';
const rmxR = function (analise, titulo, linhas) { return { texto: '### ' + titulo + '\n\n' + linhas.join('\n\n'), analise: 'mais-' + analise, avisos: [RMX_AVISO] }; };
const rmxF = function (x) { return formatarNumero(Math.abs(x) < 1e-12 ? 0 : x, { casas: 4 }).replace(/^([+−-]?)≈ /, '$1'); };
const rmxDin = function (x) { return 'R$ ' + formatarNumero(x, { casas: 2, fixas: true }); };

// minúsculas, sem acento, sem pontuação final; número com ponto de milhar vira número corrido e vírgula decimal vira ponto
function rmxNorm(t) {
  return String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/r\$\s*/g, '')
    .replace(/(\d)\.(?=\d{3}(?!\d))/g, '$1').replace(/(\d),(?=\d)/g, '$1.').replace(/\s+/g, ' ').trim()
    .replace(/^(?:por favor,? |paulus,? )+/, '').replace(/[\s?.!]+$/, '');
}
const RMX_PAL = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12 };
const rmxNum = function (s) { if (s === undefined || s === null) return NaN; return Object.prototype.hasOwnProperty.call(RMX_PAL, s) ? RMX_PAL[s] : Number(s); };
const RMX_N = '(-?\\d+(?:\\.\\d+)?)';
const RMX_Q = '(\\d+|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze)';
const rmxRe = function (s) { return new RegExp('^(?:' + s.replace(/§N/g, RMX_N).replace(/§Q/g, RMX_Q) + ')$'); };
const rmxMdc = function (a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { const t = a % b; a = b; b = t; } return a || 1; };
const rmxFrac = function (n, d) { const g = rmxMdc(n, d); n /= g; d /= g; if (d < 0) { n = -n; d = -d; } return d === 1 ? String(n) : n + '/' + d; };

// ------------------------------------------------------------------ "um número ..."

const RMX_MULT = { dobro: 2, triplo: 3, quadruplo: 4, quintuplo: 5 };
const RMX_PARTE = { metade: 2, 'terca parte': 3, 'um terco': 3, 'quarta parte': 4, 'um quarto': 4, 'quinta parte': 5, 'um quinto': 5 };
const RMX_TERMO = /^(?:o |a )?(?:(dobro|triplo|quadruplo|quintuplo) (?:de um|do) numero|(metade|terca parte|um terco|quarta parte|um quarto|quinta parte|um quinto) (?:de um|do) numero|(?:um|qual|que|o) numero)\b/;

// devolve { a, b } de a·x + b, ou null se sobrar qualquer coisa sem leitura
function rmxExpr(s) {
  let m = RMX_TERMO.exec(s);
  if (!m) return null;
  let a = m[1] ? RMX_MULT[m[1]] : m[2] ? 1 / RMX_PARTE[m[2]] : 1, b = 0, resto = s.slice(m[0].length);
  const passos = [
    [/^,? (?:somad[oa]|adicionad[oa]|junt[oa]) (?:com |a |ao )?(?:o seu |a sua |seu |sua )?(dobro|triplo|quadruplo|quintuplo|metade|terca parte|quarta parte)\b/, function (k) { a += RMX_MULT[k] || 1 / RMX_PARTE[k]; }],
    [/^,? (?:mais|com|\+) (?:o |a )?(?:seu |sua )(dobro|triplo|quadruplo|quintuplo|metade|terca parte|quarta parte)\b/, function (k) { a += RMX_MULT[k] || 1 / RMX_PARTE[k]; }],
    [/^,? (?:(?:somad[oa]|adicionad[oa]) (?:com |a |ao )?|mais |\+ ?|aumentad[oa] (?:de |em )|acrescid[oa] (?:de |em ))(\d+(?:\.\d+)?)\b/, function (k) { b += Number(k); }],
    [/^,? (?:menos |- ?|diminuid[oa] (?:de |em )|subtraid[oa] (?:de |em )|reduzid[oa] (?:de |em ))(\d+(?:\.\d+)?)\b/, function (k) { b -= Number(k); }],
    [/^,? (?:multiplicad[oa] por|vezes) (\d+(?:\.\d+)?)\b/, function (k) { a *= Number(k); b *= Number(k); }],
    [/^,? dividid[oa] por (\d+(?:\.\d+)?)\b/, function (k) { a /= Number(k); b /= Number(k); }]
  ];
  while (resto) {
    let achou = false;
    for (let i = 0; i < passos.length && !achou; i++) { const p = passos[i][0].exec(resto); if (p) { passos[i][1](p[1]); resto = resto.slice(p[0].length); achou = true; } }
    if (!achou) return null;
  }
  return { a: a, b: b };
}

function rmxUmNumero(n) {
  let s = n.replace(/,? (?:que numero (?:e )?(?:esse|este)|qual (?:e )?(?:o )?numero|qual e ele|que numero e|descubra o numero)$/, '');
  s = s.replace(/^(?:a soma (?:de|entre) um numero (?:e|com) )(o seu |seu |a sua |sua )?(dobro|triplo|quadruplo|quintuplo|metade|terca parte)\b/, 'um numero somado com seu $2')
    .replace(/^a soma (?:de|entre) um numero (?:e|com) (\d+(?:\.\d+)?)\b/, 'um numero somado a $1')
    .replace(/\b(?:somado|adicionado) (?:ao|a) seu\b/, 'somado com seu');
  const m = /^(.+?),? (?:e igual a|igual a|=|e|da|resulta em|resulta|fica) (-?\d+(?:\.\d+)?)$/.exec(s);
  if (!m) return null;
  const e = rmxExpr(m[1]);
  if (!e || !e.a) return null;
  const c = Number(m[2]), x = (c - e.b) / e.a;
  const coef = e.a === 1 ? 'x' : (Math.abs(e.a - Math.round(e.a)) < 1e-9 ? rmxF(e.a) + 'x' : Math.abs(1 / e.a - Math.round(1 / e.a)) < 1e-9 ? 'x/' + rmxF(1 / e.a) : rmxF(e.a) + 'x');
  const eq = coef + (e.b ? (e.b > 0 ? ' + ' : ' − ') + rmxF(Math.abs(e.b)) : '') + ' = ' + rmxF(c);
  return rmxR('numero', 'O número é ' + rmxF(x), ['Chamando o número de x: **' + eq + '**', 'Daí x = **' + rmxF(x) + '**.', 'Conferência: ' + (e.a === 1 ? rmxF(x) : rmxF(e.a) + ' × ' + rmxF(x)) + (e.b ? (e.b > 0 ? ' + ' : ' − ') + rmxF(Math.abs(e.b)) : '') + ' = ' + rmxF(e.a * x + e.b) + '.']);
}

function rmxConsecutivos(n) {
  const m = rmxRe('(?:a )?soma de §Q numeros(?: inteiros| naturais)?( pares| impares)? consecutivos(?: inteiros)? (?:e|da|e igual a) §N(?:,? (?:quais|que) (?:sao|numeros)(?: eles| sao (?:esses|eles))?| (?:quais sao|determine) (?:os numeros|eles))?').exec(n);
  if (!m) return null;
  const q = rmxNum(m[1]), passo = m[2] ? 2 : 1, s = Number(m[3]);
  if (q < 2 || q > 20) return null;
  const a = (s - passo * q * (q - 1) / 2) / q;
  const ok = Number.isInteger(a) && (!m[2] || Math.abs(a % 2) === (m[2].indexOf('impar') >= 0 ? 1 : 0));
  if (!ok) return rmxR('consecutivos', 'Não existe', ['Não há ' + q + ' números' + (m[2] || '') + ' consecutivos inteiros com soma ' + rmxF(s) + ' (o primeiro daria ' + rmxF(a) + ').']);
  const L = []; for (let i = 0; i < q; i++) L.push(a + passo * i);
  return rmxR('consecutivos', 'Os números são ' + L.join(', '), ['Chamando o primeiro de x: ' + q + 'x + ' + (passo * q * (q - 1) / 2) + ' = ' + rmxF(s) + ', então x = ' + a + '.', 'Conferência: ' + L.join(' + ') + ' = ' + rmxF(s) + '.']);
}

function rmxParDeNumeros(n) {
  let m = rmxRe('(?:a )?soma de dois numeros e §N e (?:o )?(?:seu )?produto e §N(?:,? (?:quais|que) (?:sao|numeros)(?: eles| sao)?)?').exec(n), s, p, d;
  if (m) {
    s = Number(m[1]); p = Number(m[2]); d = s * s - 4 * p;
    if (d < 0) return rmxR('soma-produto', 'Não há números reais', ['x² − ' + rmxF(s) + 'x + ' + rmxF(p) + ' = 0 tem Δ = ' + rmxF(d) + ' < 0.']);
    const x = (s + Math.sqrt(d)) / 2, y = s - x;
    return rmxR('soma-produto', 'Os números são ' + rmxF(x) + ' e ' + rmxF(y), ['São as raízes de x² − Sx + P = 0: x² − ' + rmxF(s) + 'x + ' + rmxF(p) + ' = 0.', 'Conferência: soma ' + rmxF(x + y) + ', produto ' + rmxF(x * y) + '.']);
  }
  m = rmxRe('(?:a )?diferenca (?:de|entre) dois numeros e §N e (?:o )?(?:seu )?produto e §N(?:,? (?:quais|que) (?:sao|numeros)(?: eles| sao)?)?').exec(n);
  if (!m) return null;
  d = Number(m[1]); p = Number(m[2]);
  const delta = d * d + 4 * p;
  if (delta < 0) return rmxR('diferenca-produto', 'Não há números reais', ['y² + ' + rmxF(d) + 'y − ' + rmxF(p) + ' = 0 não tem raiz real.']);
  const y1 = (-d + Math.sqrt(delta)) / 2, y2 = (-d - Math.sqrt(delta)) / 2;
  return rmxR('diferenca-produto', rmxF(y1 + d) + ' e ' + rmxF(y1) + (delta ? ' (ou ' + rmxF(y2 + d) + ' e ' + rmxF(y2) + ')' : ''), ['y(y + ' + rmxF(d) + ') = ' + rmxF(p) + ' → y² + ' + rmxF(d) + 'y − ' + rmxF(p) + ' = 0.', 'Conferência: (' + rmxF(y1 + d) + ') × (' + rmxF(y1) + ') = ' + rmxF((y1 + d) * y1) + '.']);
}

const RMX_PATAS = { galinha: 2, pato: 2, ganso: 2, ave: 2, passaro: 2, coelho: 4, porco: 4, vaca: 4, boi: 4, cavalo: 4, ovelha: 4, cabra: 4, cachorro: 4, gato: 4, moto: 2, motos: 2, bicicleta: 2, carro: 4, triciclo: 3 };
function rmxCabecas(n) {
  const bicho = '(galinha|pato|ganso|ave|passaro|coelho|porco|vaca|boi|cavalo|ovelha|cabra|cachorro|gato|moto|bicicleta|carro|triciclo)s?';
  const m = new RegExp('^(?:em )?(?:uma? |um )?(?:[a-z]+ )?(?:ha |tem |existem |com )?' + bicho + ' e ' + bicho + '(?:,| sao| num total de| com um total de|, num total de| somando)* (\\d+) (?:cabecas|animais|veiculos) e (\\d+) (?:patas|pes|pernas|rodas)[.,;]? (?:quant(?:os|as) (?:sao (?:os |as )?)?' + bicho + '(?: e quant(?:os|as) ' + bicho + ')?(?: ha| sao| existem| tem)?|quantos de cada)$').exec(n);
  if (!m) return null;
  const a = m[1], b = m[2], c = Number(m[3]), p = Number(m[4]), pa = RMX_PATAS[a], pb = RMX_PATAS[b];
  if (pa === pb) return null;
  const y = (p - pa * c) / (pb - pa), x = c - y;
  const unid = /moto|bicicleta|carro|triciclo/.test(a + b) ? 'rodas' : 'patas';
  if (!Number.isInteger(y) || x < 0 || y < 0) return rmxR('cabecas', 'Não há solução', ['Com ' + c + ' e ' + p + ' ' + unid + ' não dá número inteiro e positivo de ' + a + 's e ' + b + 's.']);
  return rmxR('cabecas', a + 's: ' + x + ' · ' + b + 's: ' + y, ['x + y = ' + c + ' e ' + pa + 'x + ' + pb + 'y = ' + p + '.', 'Conferência: ' + pa + ' × ' + x + ' + ' + pb + ' × ' + y + ' = ' + p + ' ' + unid + '.']);
}

function rmxIdadeTempo(n) {
  const m = rmxRe('daqui a §Q anos,? (?:terei|eu terei|vou ter) (?:o )?(dobro|triplo) da idade que (?:eu )?tinha ha §Q anos(?: atras)?[,.;]? (?:quantos anos (?:eu )?tenho(?: hoje| agora)?|qual (?:e )?(?:a )?minha idade)').exec(n);
  if (!m) return null;
  const a = rmxNum(m[1]), k = RMX_MULT[m[2]], b = rmxNum(m[3]), x = (a + k * b) / (k - 1);
  return rmxR('idade-tempo', 'Você tem ' + rmxF(x) + ' anos', ['x + ' + a + ' = ' + k + ' × (x − ' + b + '), então x = ' + rmxF(x) + '.', 'Conferência: daqui a ' + a + ' anos, ' + rmxF(x + a) + ' = ' + k + ' × ' + rmxF(x - b) + '.']);
}

// ------------------------------------------------------------------ geometria inversa, média, porcentagem, dinheiro

function rmxGeometriaInversa(n) {
  let m = rmxRe('(?:um |o )?quadrado (?:tem|de|com) (area|perimetro) (?:de |igual a )?§N(?: (?:cm|m|km)2?)?,? (?:qual (?:e )?(?:o |a )?(?:seu |sua )?|calcule (?:o |a )?)(perimetro|area|lado)(?: dele)?').exec(n);
  if (m && m[1] !== m[3]) {
    const v = Number(m[2]), l = m[1] === 'area' ? Math.sqrt(v) : v / 4;
    const r = m[3] === 'area' ? l * l : m[3] === 'perimetro' ? 4 * l : l;
    return rmxR('quadrado', (m[3] === 'area' ? 'Área' : m[3] === 'lado' ? 'Lado' : 'Perímetro') + ' = ' + rmxF(r), ['Lado = ' + (m[1] === 'area' ? '√' + rmxF(v) : rmxF(v) + ' ÷ 4') + ' = ' + rmxF(l) + '.', 'Perímetro = 4 × lado = ' + rmxF(4 * l) + '; área = lado² = ' + rmxF(l * l) + '.']);
  }
  m = rmxRe('(?:o )?perimetro de um retangulo e §N(?: (?:cm|m))? e (?:o )?(?:comprimento|a base|base) e (?:o )?(dobro|triplo|quadruplo) (?:da |de )?(?:largura|altura)[,.;]? (?:qual (?:e )?(?:a )?(?:sua )?|calcule a )(area|largura|comprimento)(?: dele)?').exec(n);
  if (!m) return null;
  const p = Number(m[1]), k = RMX_MULT[m[2]], l = p / (2 * (k + 1)), c = k * l;
  const q = m[3] === 'area' ? 'Área = ' + rmxF(c * l) : m[3] === 'largura' ? 'Largura = ' + rmxF(l) : 'Comprimento = ' + rmxF(c);
  return rmxR('retangulo', q, ['2 × (' + k + 'x + x) = ' + rmxF(p) + ', então a largura é ' + rmxF(l) + ' e o comprimento ' + rmxF(c) + '.', 'Área = ' + rmxF(c * l) + '.']);
}

function rmxMediaFalta(n) {
  const m = rmxRe('(?:a )?media (?:de|entre) §Q (?:numeros|notas|valores) e §N[.,;]? (?:(?:quatro|tres|dois|cinco|seis) deles|(?:as |os )?outr[oa]s?(?: \\w+)?|§Q deles) sao ((?:\\d+(?:\\.\\d+)?(?:, | e )?)+)[.,;]? (?:qual (?:e )?(?:o |a )?(?:[a-z]+)(?: numero| nota| valor)?(?: que falta)?)').exec(n);
  if (!m) return null;
  const q = rmxNum(m[1]), media = Number(m[2]), l = m[m.length - 1].split(/, | e /).filter(Boolean).map(Number);
  if (l.length !== q - 1) return null;
  const soma = l.reduce(function (a, b) { return a + b; }, 0), x = q * media - soma;
  return rmxR('media-falta', 'O que falta é ' + rmxF(x), ['Soma total = média × quantidade = ' + rmxF(media) + ' × ' + q + ' = ' + rmxF(q * media) + '.', 'Soma dos conhecidos = ' + rmxF(soma) + '; diferença = **' + rmxF(x) + '**.']);
}

function rmxPorcentagem(n) {
  let m = rmxRe('(?:quanto (?:e|fica) )?(?:um )?(?:(desconto|aumento|acrescimo|reajuste) de §N ?% (?:em|sobre|de)(?: um(?:a)? (?:valor|preco|produto|compra) de)? §N|§N ?% de (desconto|aumento|acrescimo) (?:em|sobre)(?: um(?:a)? (?:valor|preco|produto|compra) de)? §N)(?: reais)?').exec(n);
  let tipo, p, v;
  if (m) { tipo = m[1] || m[5]; p = Number(m[2] || m[4]); v = Number(m[3] || m[6]); }
  else {
    m = rmxRe('(?:um |o |meu )?(?:salario|preco|valor|produto|aluguel|conta)(?: de)? §N(?: reais)? (?:teve|recebeu|ganhou|sofreu|com)(?: um)? (desconto|aumento|acrescimo|reajuste) de §N ?%,? (?:qual (?:e )?(?:o )?(?:novo )?(?:valor|salario|preco)(?: final)?|quanto (?:fica|passa a ser|vai ficar))').exec(n);
    if (m) { v = Number(m[1]); tipo = m[2]; p = Number(m[3]); }
  }
  if (m) {
    const d = v * p / 100, f = tipo === 'desconto' ? v - d : v + d;
    return rmxR('porcentagem', 'Fica ' + rmxDin(f), [rmxF(p) + '% de ' + rmxDin(v) + ' = ' + rmxDin(d) + ' de ' + (tipo === 'desconto' ? 'desconto' : 'aumento') + '.', rmxDin(v) + (tipo === 'desconto' ? ' − ' : ' + ') + rmxDin(d) + ' = **' + rmxDin(f) + '**.']);
  }
  m = rmxRe('(?:qual (?:e )?(?:a )?porcentagem (?:que )?§N (?:e|representa) (?:de|em relacao a) §N|§N (?:e|representa) quantos por ?cento de §N|quantos por ?cento §N (?:e|representa) de §N)').exec(n);
  if (m) {
    const a = Number(m[1] || m[3] || m[5]), b = Number(m[2] || m[4] || m[6]);
    if (!b) return null;
    return rmxR('quantos-por-cento', rmxF(a / b * 100) + '%', [rmxF(a) + ' ÷ ' + rmxF(b) + ' × 100 = **' + rmxF(a / b * 100) + '%**.']);
  }
  m = rmxRe('§Q (aumentos|descontos) (?:sucessivos|seguidos) de §N ?% (?:equivale|equivalem|correspondem|corresponde|dao) a (?:quanto|que (?:porcentagem|percentual)|qual (?:percentual|porcentagem))(?: de (?:aumento|desconto))?').exec(n);
  if (!m) return null;
  const k = rmxNum(m[1]), s = m[2] === 'aumentos' ? 1 : -1, f = Math.pow(1 + s * Number(m[3]) / 100, k);
  return rmxR('sucessivos', (s > 0 ? 'Aumento' : 'Desconto') + ' total de ' + rmxF(Math.abs(f - 1) * 100) + '%', ['Os percentuais se multiplicam, não se somam: (1 ' + (s > 0 ? '+' : '−') + ' ' + rmxF(Number(m[3])) + '%)^' + k + ' = ' + rmxF(f) + '.']);
}

function rmxDinheiro(n) {
  let m = rmxRe('§Q (?:amigos|pessoas|colegas) (?:dividem|racham|vao dividir|vao rachar) (?:igualmente )?(?:uma |a )?conta de §N(?: reais)?(?: (?:com|mais) §N ?% de (?:gorjeta|taxa(?: de servico)?|servico))?,? (?:quanto (?:cada um(?: deles)? paga|paga cada(?: um)?|fica para cada(?: um)?))').exec(n);
  if (m) {
    const q = rmxNum(m[1]), v = Number(m[2]), g = Number(m[3] || 0), t = v * (1 + g / 100);
    if (!q) return null;
    return rmxR('rachar', 'Cada um paga ' + rmxDin(t / q), ['Total' + (g ? ' com ' + rmxF(g) + '%' : '') + ': ' + rmxDin(t) + '.', rmxDin(t) + ' ÷ ' + q + ' = **' + rmxDin(t / q) + '**.']);
  }
  m = rmxRe('(?:se )?§Q ([a-z]+) custam §N(?: reais)?,? (?:entao )?quanto (?:custam|custarao|vao custar|custa) §Q(?: \\2| deles| delas| [a-z]+)?').exec(n);
  if (m && !/^(?:dias|horas|anos|meses)$/.test(m[2])) {
    const a = rmxNum(m[1]), v = Number(m[3]), b = rmxNum(m[4]);
    if (!a) return null;
    return rmxR('preco-unidade', b + ' custam ' + rmxDin(v / a * b), ['Cada um custa ' + rmxDin(v) + ' ÷ ' + a + ' = ' + rmxDin(v / a) + '.', rmxDin(v / a) + ' × ' + b + ' = **' + rmxDin(v / a * b) + '**.']);
  }
  m = rmxRe('(?:um |o |meu )?(?:carro|moto|veiculo) faz §N (?:km|quilometros) (?:com (?:um|1) litro|por litro|/l)[,.;]? (?:(?:e )?(?:a |o )?(?:gasolina|etanol|alcool|diesel|litro|combustivel)(?: (?:custa|a|esta|e))* §N(?: reais)?(?: o litro| por litro)?)[,.;]? quanto (?:custa|gasto|vou gastar|se gasta)(?: (?:uma |a )?viagem)?(?: de| para (?:rodar|andar|percorrer)| em)? §N (?:km|quilometros)').exec(n);
  if (m) {
    const km = Number(m[1]), preco = Number(m[2]), d = Number(m[3]);
    if (!km) return null;
    return rmxR('combustivel', 'Custa ' + rmxDin(d / km * preco), ['Litros: ' + rmxF(d) + ' ÷ ' + rmxF(km) + ' = ' + rmxF(d / km) + ' L.', 'Custo: ' + rmxF(d / km) + ' × ' + rmxDin(preco) + ' = **' + rmxDin(d / km * preco) + '**.']);
  }
  m = rmxRe('(?:um |o |uma |a )?(?:reservatorio|tanque|caixa d\'?agua|caixa) (?:de|com) §N litros (?:perde|gasta|esvazia|consome|vaza) §N litros (?:por|a cada) (hora|minuto|dia)[.,;]? (?:em )?quanto tempo (?:ele |ela )?(?:esvazia|fica vazi[oa]|acaba|vai esvaziar)').exec(n);
  if (!m) return null;
  const v = Number(m[1]), r = Number(m[2]);
  if (!r) return null;
  return rmxR('esvaziar', 'Esvazia em ' + rmxF(v / r) + ' ' + m[3] + (v / r === 1 ? '' : 's'), [rmxF(v) + ' ÷ ' + rmxF(r) + ' = **' + rmxF(v / r) + '**.']);
}

function rmxRazao(n) {
  const m = rmxRe('(?:a )?razao entre (?:o numero de )?([a-z]+) e (?:o numero de )?([a-z]+) e (?:de )?(\\d+) ?(?::|/|para) ?(\\d+) e (?:ha|sao|existem|tem) (?:ao todo )?(\\d+) ([a-z]+)(?: ao todo| no total)?[,.;]? quant[oa]s (?:sao (?:os |as )?)?([a-z]+)(?: ha| sao| existem| tem)?').exec(n);
  if (!m) return null;
  const a = Number(m[3]), b = Number(m[4]), t = Number(m[5]), qual = m[7] === m[1] ? a : m[7] === m[2] ? b : null;
  if (qual === null) return null;
  const x = t * qual / (a + b);
  return rmxR('razao', m[7] + ': ' + rmxF(x), ['São ' + (a + b) + ' partes iguais; cada parte = ' + t + ' ÷ ' + (a + b) + ' = ' + rmxF(t / (a + b)) + '.', m[7] + ' = ' + qual + ' partes = **' + rmxF(x) + '**.' + (Number.isInteger(x) ? '' : ' Não deu número inteiro: confira os dados.')]);
}

// ------------------------------------------------------------------ números

function rmxPrimo(x) { if (x < 2 || !Number.isInteger(x)) return false; if (x < 4) return true; if (x % 2 === 0) return false; for (let d = 3; d * d <= x; d += 2) if (x % d === 0) return false; return true; }
const RMX_DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
function rmxData(d, m, a) { const x = new Date(Date.UTC(2000, m - 1, d)); x.setUTCFullYear(a); return x.getUTCDate() === d && x.getUTCMonth() === m - 1 ? x : null; }
function rmxValor(s) { const f = /^(-?\d+) ?\/ ?(\d+)$/.exec(s); if (f) return Number(f[2]) ? Number(f[1]) / Number(f[2]) : NaN; return /^-?\d+(?:\.\d+)?%?$/.test(s) ? (s.slice(-1) === '%' ? Number(s.slice(0, -1)) / 100 : Number(s)) : NaN; }

function rmxNumeros(n) {
  let m = /^(?:quais (?:sao )?(?:os )?|liste (?:os )?)?(?:numeros )?primos (?:existem )?(?:entre|de) (\d+) (?:e|a|ate) (\d+)$/.exec(n);
  if (m) {
    const a = Number(m[1]), b = Number(m[2]);
    if (b - a > 5000 || b < a || b > 1e9) return null;
    const L = []; for (let i = a; i <= b; i++) if (rmxPrimo(i)) L.push(i);
    return rmxR('primos', L.length + ' primos entre ' + a + ' e ' + b, [L.join(', ') || 'Nenhum.']);
  }
  m = /^(?:qual (?:e )?)?(?:o )?(?:(proximo|primeiro|menor) (?:numero )?primo (?:depois de|apos|maior (?:que|do que))|(maior|ultimo) (?:numero )?primo (?:antes de|menor (?:que|do que))|(anterior) (?:numero )?primo (?:a|de)) (\d+)$/.exec(n);
  if (m) {
    const x = Number(m[4]); if (x > 1e12) return null;
    const passo = m[1] ? 1 : -1; let p = x + passo;
    while (p > 1 && !rmxPrimo(p)) p += passo;
    if (p < 2) return rmxR('primo', 'Não há primo menor que ' + x, ['O menor primo é 2.']);
    return rmxR('primo', (passo > 0 ? 'Próximo' : 'Anterior') + ' primo: ' + p, ['Testei a divisibilidade até a raiz quadrada de cada candidato ' + (passo > 0 ? 'depois' : 'antes') + ' de ' + x + '.']);
  }
  m = /^(?:simplifi(?:que|car) |reduza )(?:a fracao )?(\d+) ?\/ ?(\d+)$/.exec(n);
  if (m && Number(m[2])) {
    const a = Number(m[1]), b = Number(m[2]), g = rmxMdc(a, b);
    return rmxR('fracao', a + '/' + b + ' = ' + rmxFrac(a, b), ['mdc(' + a + ', ' + b + ') = ' + g + '; dividi numerador e denominador por ' + g + '.']);
  }
  m = /^(?:simplifi(?:que|car) )(?:a )?(?:raiz(?: quadrada)? de |√ ?)(\d+)$/.exec(n);
  if (m) {
    const x = Number(m[1]); if (x > 1e12 || x < 1) return null;
    let k = 1; for (let d = 2; d * d <= x; d++) while (x % (d * d * k * k) === 0) k *= d;
    const r = x / (k * k);
    return rmxR('raiz', '√' + x + ' = ' + (r === 1 ? k : (k === 1 ? '' : k) + '√' + r), [k === 1 ? 'Não há quadrado perfeito para tirar de dentro da raiz.' : x + ' = ' + (k * k) + ' × ' + r + ', e √' + (k * k) + ' = ' + k + '.', '≈ ' + rmxF(Math.sqrt(x))]);
  }
  const v = '(-?\\d+(?:\\.\\d+)?%?|-?\\d+ ?/ ?\\d+)';
  m = new RegExp('^(?:qual (?:e )?(?:o |a )?)?(maior|menor)(?: fracao| numero)?(?: entre)?:? ' + v + ' (?:ou|e) ' + v + '$').exec(n);
  if (m) {
    const a = rmxValor(m[2]), b = rmxValor(m[3]);
    if (!isFinite(a) || !isFinite(b)) return null;
    if (a === b) return rmxR('comparar', 'São iguais', [m[2] + ' = ' + m[3] + ' = ' + rmxF(a) + '.']);
    const r = (m[1] === 'maior') === (a > b) ? m[2] : m[3];
    return rmxR('comparar', 'O ' + m[1] + ' é ' + r.replace('.', ','), [m[2].replace('.', ',') + ' ≈ ' + rmxF(a) + '; ' + m[3].replace('.', ',') + ' ≈ ' + rmxF(b) + '.']);
  }
  m = /^(?:ordene|coloque em ordem|ordenar)(?: (crescente|decrescente))?:?(?: os numeros| as fracoes)?:? (.+?)(?: em ordem (crescente|decrescente))?$/.exec(n);
  if (m) {
    const itens = m[2].split(/ ?; ?|, | e /).filter(Boolean), vals = itens.map(rmxValor);
    if (itens.length < 2 || vals.some(function (x) { return !isFinite(x); })) return null;
    const desc = (m[1] || m[3]) === 'decrescente';
    const o = itens.map(function (t, i) { return [t.replace('.', ','), vals[i]]; }).sort(function (a, b) { return desc ? b[1] - a[1] : a[1] - b[1]; });
    return rmxR('ordenar', o.map(function (x) { return x[0]; }).join(desc ? ' > ' : ' < '), ['Em decimal: ' + o.map(function (x) { return x[0] + ' = ' + rmxF(x[1]); }).join(' · ') + '.']);
  }
  m = /^(?:em )?(?:que|qual) (?:foi (?:o )?)?dia (?:da|de) semana (?:(?:foi|e|sera|cai|caiu|caira|era) )?(?:o dia |em |no dia |a data )?(\d{1,2})\/(\d{1,2})\/(\d{4})(?: (?:foi|e|sera|cai|caiu|caira))?$/.exec(n);
  if (m) {
    const d = rmxData(Number(m[1]), Number(m[2]), Number(m[3]));
    if (!d) return rmxR('dia-semana', 'Essa data não existe', ['Confira o dia e o mês.']);
    return rmxR('dia-semana', m[1].padStart(2, '0') + '/' + m[2].padStart(2, '0') + '/' + m[3] + ': ' + RMX_DIAS[d.getUTCDay()], ['Calendário gregoriano' + (Number(m[3]) < 1583 ? ' (antes de 1582 usava-se o juliano, então o dia histórico pode ser outro)' : '') + '.']);
  }
  m = /^(?:o ano (?:de )?)?(\d{4}) (?:e|foi|sera) (?:um )?(?:ano )?bissexto$/.exec(n) || /^(?:o ano (?:de )?)?(\d{4}) (?:e|foi|sera) (?:um )?ano bissexto$/.exec(n);
  if (m) {
    const a = Number(m[1]), sim = (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0;
    return rmxR('bissexto', sim ? 'Sim, ' + a + ' é bissexto' : 'Não, ' + a + ' não é bissexto', ['Regra: divisível por 4, menos os de fim de século que não dividem por 400.']);
  }
  m = /^(?:qual (?:e )?(?:a )?)?soma (?:de todos )?(?:os |dos )(?:(\d+) primeiros (?:numeros )?(naturais|inteiros positivos|pares|impares)|(?:numeros )?(?:naturais |inteiros )?(?:de )?(\d+) (?:a|ate) (\d+))$/.exec(n);
  if (m) {
    if (m[1]) {
      const k = Number(m[1]), r = m[2] === 'pares' ? k * (k + 1) : m[2] === 'impares' ? k * k : k * (k + 1) / 2;
      if (k > 1e6) return null;
      return rmxR('soma-serie', 'Soma = ' + rmxF(r), [(m[2] === 'pares' ? 'n(n + 1)' : m[2] === 'impares' ? 'n²' : 'n(n + 1)/2') + ' com n = ' + k + '.']);
    }
    const a = Number(m[3]), b = Number(m[4]); if (b < a || b > 1e7) return null;
    return rmxR('soma-serie', 'Soma = ' + rmxF((a + b) * (b - a + 1) / 2), ['(primeiro + último) × quantidade ÷ 2 = (' + a + ' + ' + b + ') × ' + (b - a + 1) + ' ÷ 2.']);
  }
  m = /^(?:escreva |converta |como se escreve )?(?:o numero )?(\d{1,4}) (?:em|para) (?:algarismos |numeros |numerais )?romanos?$/.exec(n);
  if (m && Number(m[1]) >= 1 && Number(m[1]) <= 3999) {
    let x = Number(m[1]), r = '';
    [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']].forEach(function (p) { while (x >= p[0]) { r += p[1]; x -= p[0]; } });
    return rmxR('romanos', m[1] + ' = ' + r, ['Em algarismos romanos.']);
  }
  m = /^(?:quanto (?:e|da) )?(\d+(?:\.\d+)?) ?(?:\/|÷|dividido por) ?0$/.exec(n);
  if (m) return rmxR('div-zero', 'Divisão por zero não existe', ['Nenhum número multiplicado por 0 dá ' + rmxF(Number(m[1])) + (Number(m[1]) ? '' : ' de forma única') + ', então a conta não tem resultado.']);
  m = /^(?:um )?relogio (?:marca |marcando )?(\d{1,2})(?::|h)(\d{2})[,.;]? (?:qual (?:e )?)?(?:o )?angulo (?:formado )?(?:entre )?(?:os )?ponteiros$/.exec(n) || /^(?:qual (?:e )?)?(?:o )?angulo (?:formado )?entre os ponteiros (?:de um relogio )?(?:as|quando sao) (\d{1,2})(?::|h)(\d{2})$/.exec(n);
  if (m && Number(m[1]) < 24 && Number(m[2]) < 60) {
    const h = Number(m[1]) % 12, mi = Number(m[2]), d = Math.abs(30 * h + mi / 2 - 6 * mi), r = Math.min(d, 360 - d);
    return rmxR('relogio', 'Ângulo de ' + rmxF(r) + '°', ['Ponteiro das horas: 30 × ' + h + ' + ' + mi + '/2 = ' + rmxF(30 * h + mi / 2) + '°.', 'Ponteiro dos minutos: 6 × ' + mi + ' = ' + (6 * mi) + '°.', 'Diferença menor: **' + rmxF(r) + '°**.']);
  }
  return null;
}

// ------------------------------------------------------------------ combinatória e probabilidade

function rmxComb(n, k) { if (k < 0 || k > n) return 0; let r = 1; for (let i = 1; i <= k; i++) r = r * (n - k + i) / i; return Math.round(r); }
const rmxProb = function (f, t) { return '**' + rmxFrac(f, t) + '** (' + rmxF(f / t * 100) + '%)'; };
const rmxCor = function (c) { return c.replace(/s$/, '').replace(/(vermelh|pret|branc|amarel)o$/, '$1a').replace(/azui$/, 'azul'); };

function rmxContagem(n) {
  let m = rmxRe('(?:de )?quant[ao]s (?:maneiras|formas|modos)(?: diferentes)? (?:podem )?§Q (?:pessoas|amigos|criancas|convidados) (?:podem )?(?:se )?(?:sentam|sentar|sentar-se|ficar|sentados)(?: em| ao redor de| em torno de) (?:uma )?(?:mesa redonda|roda|circulo)').exec(n);
  if (m) {
    const k = rmxNum(m[1]); if (k < 2 || k > 18) return null;
    let f = 1; for (let i = 2; i < k; i++) f *= i;
    return rmxR('mesa-redonda', rmxF(f) + ' maneiras', ['Permutação circular: (n − 1)! = ' + (k - 1) + '!, porque girar a mesa não muda a arrumação.']);
  }
  m = rmxRe('quantas (?:comissoes|equipes|grupos) (?:diferentes )?(?:de|com) §Q (homens|meninos) e §Q (mulheres|meninas) (?:se (?:formam|podem formar)|podem ser formad[ao]s|posso formar|e possivel formar) (?:com|a partir de|de um grupo (?:de|com)) §Q \\2 e §Q \\4').exec(n);
  if (m) {
    const a = rmxNum(m[1]), b = rmxNum(m[3]), A = rmxNum(m[5]), B = rmxNum(m[6]);
    if (a > A || b > B || A > 60 || B > 60) return null;
    const x = rmxComb(A, a), y = rmxComb(B, b);
    return rmxR('comissoes', rmxF(x * y) + ' comissões', ['C(' + A + ',' + a + ') × C(' + B + ',' + b + ') = ' + x + ' × ' + y + ' = **' + (x * y) + '**.']);
  }
  m = rmxRe('(?:em )?(?:uma )?(?:urna|caixa|sacola|saco) (?:tem |com |ha |contem )?§Q bolas? (vermelhas?|azuis|azul|verdes?|pretas?|brancas?|amarelas?) e §Q(?: bolas?)? (vermelhas?|azuis|azul|verdes?|pretas?|brancas?|amarelas?)[.,;]? (?:qual (?:e )?(?:a )?)?probabilidade de (?:se )?(?:tirar|sair(?:em)?|retirar|sortear) (?:(§Q) (?:bolas? )?(vermelhas?|azuis|azul|verdes?|pretas?|brancas?|amarelas?)|uma (?:bola )?de cada cor)(?: (sem|com) reposicao)?').exec(n.replace(/§/g, ''));
  if (m) {
    const c1 = rmxCor(m[2]), c2 = rmxCor(m[4]), n1 = rmxNum(m[1]), n2 = rmxNum(m[3]), T = n1 + n2, com = m[m.length - 1] === 'com';
    const cores = m.slice(5, -1).filter(function (x) { return x && /^[a-z]+$/.test(x) && isNaN(rmxNum(x)); });
    const q = m.slice(5, -1).map(rmxNum).filter(function (x) { return !isNaN(x); })[0];
    if (c1 === c2) return null;
    if (!cores.length) {
      const f = 2 * n1 * n2, t = com ? T * T : T * (T - 1);
      return rmxR('urna', 'Uma de cada cor: ' + rmxFrac(f, t), ['2 × (' + n1 + '/' + T + ') × (' + n2 + '/' + (com ? T : T - 1) + ') = ' + rmxProb(f, t) + (com ? ' (com reposição).' : ' (sem reposição).')]);
    }
    const cor = rmxCor(cores[0]), tem = cor === c1 ? n1 : cor === c2 ? n2 : null;
    if (tem === null || !q || q > 6 || q > T) return null;
    let f = 1, t = 1; const passos = [];
    for (let i = 0; i < q; i++) { const a = com ? tem : tem - i, b = com ? T : T - i; f *= Math.max(0, a); t *= b; passos.push('(' + Math.max(0, a) + '/' + b + ')'); }
    return rmxR('urna', 'Probabilidade ' + rmxFrac(f, t), [passos.join(' × ') + ' = ' + rmxProb(f, t) + (q > 1 ? (com ? ' (com reposição).' : ' (sem reposição; é o usual quando não se diz).') : '.')]);
  }
  m = /^(?:qual (?:e )?(?:a )?)?probabilidade de (?:se )?(?:tirar|sair|retirar) (?:um |uma )?(as|rei|dama|valete|figura|carta de (?:copas|espadas|ouros|paus)|carta (?:vermelha|preta)|copas|espadas|ouros|paus) (?:de|em|num|de um) (?:um )?baralho(?: comum| de 52 cartas)?$/.exec(n);
  if (m) {
    const x = m[1], f = /^(?:as|rei|dama|valete)$/.test(x) ? 4 : x === 'figura' ? 12 : /vermelha|preta/.test(x) ? 26 : 13;
    return rmxR('baralho', 'Probabilidade ' + rmxFrac(f, 52), ['Baralho de 52 cartas, sem coringas: ' + f + ' favoráveis em 52 = ' + rmxProb(f, 52) + '.' + (x === 'figura' ? ' Figura = valete, dama ou rei.' : '')]);
  }
  m = rmxRe('(?:numa|em uma|uma) gaveta (?:ha|tem|com) §Q meias ([a-z]+) e §Q ([a-z]+)[.,;]? quantas (?:meias )?(?:(?:devo|preciso) )?(?:tirar|retirar|pegar)(?: (?:no escuro|sem olhar))? para (?:garantir|ter certeza de (?:ter|formar)) (?:um )?par( (?:da mesma cor|de meias [a-z]+|[a-z]+))?').exec(n);
  if (m) {
    const c1 = rmxCor(m[2]), c2 = rmxCor(m[4]), q = m[5] ? rmxCor(m[5].trim().replace(/^de meias /, '')) : '';
    if (q === c1 || q === c2) {
      const outras = q === c1 ? rmxNum(m[3]) : rmxNum(m[1]);
      return rmxR('meias', (outras + 2) + ' meias', ['No pior caso saem primeiro todas as ' + outras + ' da outra cor; só então mais 2 garantem o par ' + q + '.']);
    }
    if (q && q !== 'da mesma cor') return null;
    return rmxR('meias', '3 meias', ['Há 2 cores: as duas primeiras podem sair diferentes, a terceira repete uma delas (casa dos pombos).']);
  }
  return null;
}

// ------------------------------------------------------------------ lógica em português

const RMX_VAZIAS = { a: 1, o: 1, as: 1, os: 1, um: 1, uma: 1, esta: 1, estao: 1, fica: 1, ficou: 1, e: 1, foi: 1, ele: 1, ela: 1, entao: 1, logo: 1, portanto: 1, se: 1, nao: 1, nem: 1, nunca: 1, hoje: 1, de: 1, da: 1, do: 1, eu: 1 };
function rmxRaizes(s) { return s.split(/[^a-z0-9]+/).filter(function (w) { return w && !RMX_VAZIAS[w]; }).map(function (w) { return w.slice(0, 4); }); }
const rmxNegada = function (s) { return /\b(?:nao|nem|nunca)\b/.test(s); };
function rmxMesma(a, b) { const x = rmxRaizes(a), y = rmxRaizes(b); if (!x.length || !y.length) return false; const menor = x.length <= y.length ? x : y, maior = menor === x ? y : x; return maior.length - menor.length <= 1 && menor.every(function (r) { return maior.indexOf(r) >= 0; }); }

function rmxCondicional(texto) {
  const bruto = String(texto).replace(/\s+/g, ' ').trim().replace(/^(?:p\s*:\s*)/i, '').replace(/[,;.?]?\s*(?:o argumento\s+)?(?:isso\s+)?(?:é|e)\s+(?:um\s+argumento\s+)?v[áa]lido\s*\??$/i, '');
  const partes = bruto.split(/\s*[.;]\s+|\s*[.;]$/).filter(Boolean);
  if (partes.length !== 3 || !/^(?:logo|portanto|ent[ãa]o|assim|conclui-se que)\b/i.test(partes[2])) return null;
  const p1 = rmxNorm(partes[0]), p2 = rmxNorm(partes[1]), c = rmxNorm(partes[2]).replace(/^(?:logo|portanto|entao|assim|conclui-se que),? /, '');
  if (!/^se /.test(p1)) return null;
  const corpo = p1.slice(3), cortes = [];
  const sep = /^(.+?)(?:, ?entao |, ?| entao )(.+)$/.exec(corpo);
  if (sep) cortes.push([sep[1], sep[2]]);
  else { const w = corpo.split(' '); for (let i = 1; i < w.length; i++) cortes.push([w.slice(0, i).join(' '), w.slice(i).join(' ')]); }
  const achados = [];
  cortes.forEach(function (ct) {
    const P = ct[0], Q = ct[1];
    [[P, Q, 'p', 'q'], [Q, P, 'q', 'p']].forEach(function (o) {
      if (rmxMesma(p2, o[0]) && rmxMesma(c, o[1]) && !rmxMesma(p2, o[1])) achados.push({ P: P, Q: Q, de: o[2], para: o[3], n2: rmxNegada(p2) !== rmxNegada(o[0]), nc: rmxNegada(c) !== rmxNegada(o[1]), peso: rmxRaizes(P).length && rmxRaizes(Q).length });
    });
  });
  if (!achados.length) return null;
  const a = achados[0];
  if (achados.some(function (x) { return x.de !== a.de || x.n2 !== a.n2 || x.nc !== a.nc; })) return null;
  const F = [
    ['p', false, 'q', false, true, 'Modus ponens', 'Quando p é verdadeira, a condicional obriga q.'],
    ['q', true, 'p', true, true, 'Modus tollens', 'Se p fosse verdadeira, q também seria; como q é falsa, p é falsa.'],
    ['q', false, 'p', false, false, 'Falácia da afirmação do consequente', 'q pode acontecer por outro motivo: com p falsa e q verdadeira, as duas premissas valem e a conclusão falha.'],
    ['p', true, 'q', true, false, 'Falácia da negação do antecedente', 'Sem p, a condicional não diz nada sobre q: com p falsa e q verdadeira, as premissas valem e a conclusão falha.']
  ];
  const f = F.filter(function (x) { return x[0] === a.de && x[1] === a.n2 && x[2] === a.para && x[3] === a.nc; })[0];
  if (!f) return null;
  const s = function (l, neg) { return (neg ? '¬' : '') + l; };
  return rmxR('condicional', 'Argumento ' + (f[4] ? 'VÁLIDO' : 'INVÁLIDO') + ': ' + f[5], ['p: ' + a.P + '\nq: ' + a.Q, 'p → q; ' + s(a.de, a.n2) + '; logo ' + s(a.para, a.nc) + '.', f[6]]);
}

// "qual a contrapositiva de 'se estudo, passo'": põe o "então" que o leitor de fórmulas espera
function rmxVirgulaSe(texto) {
  const m = /^(.*?\b(?:nega[çc][ãa]o|negue|contrapositiva|rec[íi]proca|inversa|equivalente)\b.*?\bse\s+[^,"“”]+),\s*(?!ent[ãa]o\b)([^,]+?)([\s"“”'?.!]*)$/i.exec(String(texto).replace(/\s+/g, ' ').trim());
  if (!m) return null;
  return lgcResponder(m[1] + ' então ' + m[2] + m[3]);
}

function rmxCaixas(n) {
  const coisa = '(?:o |a )?(ouro|premio|tesouro|anel|carro|presente)';
  const re = new RegExp('caixa (\\d) (?:diz|afirma):? ["\']?' + coisa + ' (nao )?esta (aqui|nesta caixa|na caixa (\\d))["\']?', 'g');
  if (!/^(?:ha |existem )?(?:tres|duas|quatro|3|2|4) caixas\b/.test(n)) return null;
  const falas = []; let m;
  while ((m = re.exec(n))) falas.push({ dona: Number(m[1]), neg: !!m[3], alvo: m[5] ? Number(m[5]) : Number(m[1]), txt: m[0], coisa: m[2] });
  const total = rmxNum(n.match(/(tres|duas|quatro|3|2|4) caixas/)[1]);
  const regra = /(?:so|apenas|somente|exatamente) (uma|um|duas|dois) (?:das )?(?:frases?|inscric\w+|placas?|afirmac\w+|caixas?)? ?(?:e |sao |diz |dizem )?(?:a )?(verdadeir\w|fals\w|verdade|mentira)/.exec(n);
  const todas = (n.match(/caixa \d (?:diz|afirma)/g) || []).length;
  if (!regra || falas.length !== total || todas !== total) return null;
  const k = rmxNum(regra[1]), falsa = /^(?:fals|mentira)/.test(regra[2]), verd = falsa ? total - k : k;
  const sols = [];
  for (let c = 1; c <= total; c++) if (falas.filter(function (f) { return (f.alvo === c) !== f.neg; }).length === verd) sols.push(c);
  const tab = []; for (let c = 1; c <= total; c++) tab.push('- ' + falas[0].coisa + ' na caixa ' + c + ': ' + falas.map(function (f) { return 'frase ' + f.dona + ' ' + ((f.alvo === c) !== f.neg ? 'V' : 'F'); }).join(', '));
  const titulo = sols.length === 1 ? 'Está na caixa ' + sols[0] : sols.length ? 'O enunciado não decide: pode ser ' + sols.join(' ou ') : 'O enunciado se contradiz';
  return rmxR('caixas', titulo, ['Regra: exatamente ' + verd + ' frase(s) verdadeira(s). Testei cada caixa:\n' + tab.join('\n')]);
}

const RMX_SEQ_NOMES = [['meses', 'janeiro fevereiro marco abril maio junho julho agosto setembro outubro novembro dezembro'], ['dias da semana', 'domingo segunda terca quarta quinta sexta sabado'], ['números por extenso', 'um dois tres quatro cinco seis sete oito nove dez onze doze treze quatorze quinze']];
function rmxLetras(n) {
  const m = /^(?:qual (?:e )?(?:o |a )?(?:proxim[oa])(?: (?:letra|termo|par))?(?: da sequencia)?|complete(?: a sequencia)?|continue(?: a sequencia)?):? ([a-z]{1,2}(?:[ ,]+[a-z]{1,2}){1,11})(?:[ ,]*(?:\.\.\.|_+|\?))?$/.exec(n);
  if (!m) return null;
  const t = m[1].split(/[ ,]+/);
  if (t.every(function (x) { return x.length === 1; }) && t.length >= 4) {
    for (let i = 0; i < RMX_SEQ_NOMES.length; i++) {
      const nomes = RMX_SEQ_NOMES[i][1].split(' '), ini = nomes.map(function (x) { return x[0]; }).join('');
      const pos = ini.indexOf(t.join(''));
      if (pos >= 0 && pos + t.length < nomes.length) { const prox = nomes[pos + t.length]; return rmxR('iniciais', 'Próxima letra: ' + prox[0].toUpperCase(), ['São as iniciais de ' + RMX_SEQ_NOMES[i][0] + ': a seguinte é a de **' + prox + '**.']); }
    }
    return null;
  }
  if (t.length >= 3 && t.every(function (x) { return x.length === 2; })) {
    const col = [0, 1].map(function (j) {
      const c = t.map(function (x) { return x.charCodeAt(j) - 97; }), d = c[1] - c[0];
      if (!c.every(function (v, i) { return !i || v - c[i - 1] === d; })) return null;
      const p = c[c.length - 1] + d; return p >= 0 && p < 26 ? { l: String.fromCharCode(65 + p), d: d } : null;
    });
    if (!col[0] || !col[1]) return null;
    const passo = function (d) { return d === 0 ? 'repete' : (d > 0 ? 'avança ' : 'volta ') + Math.abs(d); };
    return rmxR('pares-letras', 'Próximo: ' + col[0].l + col[1].l, ['A 1ª letra ' + passo(col[0].d) + ' e a 2ª ' + passo(col[1].d) + ' a cada termo.']);
  }
  return null;
}

// Ilha dos que só dizem a verdade ou só mentem, com "são do mesmo tipo" (o leitor de cavaleiros e patifes não lê essa frase): testa todas as combinações.
function rmxTipos(texto) {
  const n = rmxNorm(texto);
  if (!/\b(?:do mesmo tipo|de tipos? diferentes?)\b/.test(n)) return null;
  const re = /\b([a-e]) (?:diz|afirma|disse):? ["']?([^"'.;]+)["']?/g, falas = []; let m;
  while ((m = re.exec(n))) falas.push({ quem: m[1], txt: m[2].trim() });
  if (falas.length < 2) return null;
  const nomes = [];
  falas.forEach(function (f) { [f.quem].concat((f.txt.match(/\b[b-d]\b|\ba(?= (?:e|mente|diz|fala|eh?) )/g) || [])).forEach(function (x) { if (nomes.indexOf(x) < 0) nomes.push(x); }); });
  if (nomes.length > 5) return null;
  nomes.sort();
  const V = '(?:verdadeir[oa]|cavaleir[oa]|honest[oa]|sincer[oa])', M = '(?:mentiros[oa]|patife)';
  const conds = falas.map(function (f) {
    let x;
    if ((x = /^([a-e]) e ([a-e]) (?:sao|somos) (do mesmo tipo|de tipos? diferentes?)$/.exec(f.txt))) return function (w) { return (w[x[1]] === w[x[2]]) === (x[3] === 'do mesmo tipo'); };
    if ((x = new RegExp('^(eu|[a-e]) (?:sou|e) (?:um |uma )?(?:(' + V + ')|' + M + ')$').exec(f.txt))) { const a = x[1] === 'eu' ? f.quem : x[1], v = !!x[2]; return function (w) { return w[a] === v; }; }
    if ((x = /^([a-e]) (?:(mente)|(?:diz|fala) a verdade)$/.exec(f.txt))) return function (w) { return w[x[1]] === !x[2]; };
    return null;
  });
  if (conds.some(function (c) { return !c; })) return null;
  const sols = [];
  for (let b = 0; b < (1 << nomes.length); b++) {
    const w = {}; nomes.forEach(function (x, i) { w[x] = !!(b & (1 << i)); });
    if (falas.every(function (f, i) { return conds[i](w) === w[f.quem]; })) sols.push(w);
  }
  if (!sols.length) return rmxR('tipos', 'O enunciado se contradiz', ['Nenhuma combinação de verdadeiros e mentirosos respeita todas as falas.']);
  const nome = function (x) { return x.toUpperCase(); };
  const linhas = sols.map(function (w) { return '- ' + nomes.map(function (x) { return nome(x) + ': ' + (w[x] ? 'diz a verdade' : 'mente'); }).join(' · '); });
  const fixos = nomes.filter(function (x) { return sols.every(function (w) { return w[x] === sols[0][x]; }); });
  return rmxR('tipos', sols.length === 1 ? 'Solução única' : 'Há ' + sols.length + ' soluções possíveis', [linhas.join('\n'), sols.length > 1 ? (fixos.length ? 'Certo em todas: ' + fixos.map(function (x) { return nome(x) + (sols[0][x] ? ' diz a verdade' : ' mente'); }).join(', ') + '. O resto o enunciado não decide.' : 'O enunciado não decide ninguém.') : 'Testei as ' + (1 << nomes.length) + ' combinações.']);
}

// Multiplicação exata de inteiros grandes (além de 2^53 a conta comum arredonda)
function rmxGrande(n) {
  const m = /^(?:(?:quanto (?:e|da)|calcule) )?(\d{1,40}) ?(?:x|\*|×|vezes) ?(\d{1,40})$/.exec(n);
  if (!m || Number(m[1]) * Number(m[2]) <= 9007199254740991) return null;
  const a = m[1].split('').reverse(), b = m[2].split('').reverse(), r = [];
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) r[i + j] = (r[i + j] || 0) + Number(a[i]) * Number(b[j]);
  for (let i = 0, v = 0; i < r.length || v; i++) { const x = (r[i] || 0) + v; r[i] = x % 10; v = Math.floor(x / 10); }
  const s = r.reverse().join('').replace(/^0+(?=\d)/, '');
  return rmxR('grande', s.replace(/\B(?=(\d{3})+$)/g, '.'), [m[1] + ' × ' + m[2] + ' = **' + s + '** (valor exato, ' + s.length + ' algarismos).']);
}

// ------------------------------------------------------------------ cotidiano: contas, unidades e horas

const rmxHora = function (min) { const t = ((min % 1440) + 1440) % 1440; return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); };
const rmxDur = function (min) { const h = Math.floor(min / 60), m = min % 60; return (h ? h + ' h' : '') + (h && m ? ' ' : '') + (m || !h ? m + ' min' : ''); };

function rmxExpressaoFalada(n) {
  // "o cubo de 4 menos 10": o "cubo de" vale só para o 4; sem isto a conta virava 4 − 10
  const m = rmxRe('(?:(?:quanto (?:e|da)|calcule|qual (?:e )?) )?(?:o )?(quadrado|cubo|dobro|triplo) de §N(?: (mais|menos|vezes|dividido por) §N)?').exec(n);
  if (m) {
    const x = Number(m[2]), base = m[1] === 'quadrado' ? x * x : m[1] === 'cubo' ? x * x * x : RMX_MULT[m[1]] * x;
    const y = Number(m[4]), r = !m[3] ? base : m[3] === 'mais' ? base + y : m[3] === 'menos' ? base - y : m[3] === 'vezes' ? base * y : y ? base / y : NaN;
    if (!isFinite(r)) return null;
    return rmxR('falada', rmxF(r), ['O ' + m[1] + ' de ' + rmxF(x) + ' é ' + rmxF(base) + (m[3] ? '; depois ' + m[3] + ' ' + rmxF(y) + ' = **' + rmxF(r) + '**.' : '.')]);
  }
  const v = /^(?:qual (?:e )?(?:o )?valor (?:numerico )?de|quanto (?:e|vale)|calcule) (-?\d*)x ?(?:([+-]) ?(\d+(?:\.\d+)?))? (?:quando|se|para) x ?(?:=|e|for|vale) ?(-?\d+(?:\.\d+)?)$/.exec(n);
  if (v) {
    const a = v[1] === '' ? 1 : v[1] === '-' ? -1 : Number(v[1]), b = v[3] ? Number(v[3]) * (v[2] === '-' ? -1 : 1) : 0, x = Number(v[4]);
    return rmxR('valor-numerico', rmxF(a * x + b), ['Trocando x por ' + rmxF(x) + ': ' + rmxF(a) + ' × ' + rmxF(x) + (b ? (b > 0 ? ' + ' : ' − ') + rmxF(Math.abs(b)) : '') + ' = **' + rmxF(a * x + b) + '**.']);
  }
  const w = /^se (\d*)x ?([+-]) ?(\d+) ?= ?(-?\d+),? (?:quanto (?:e|vale)|qual (?:e )?(?:o )?valor de) (\d*)x$/.exec(n);
  if (!w) return null;
  const a = Number(w[1] || 1), x = (Number(w[4]) - (w[2] === '-' ? -1 : 1) * Number(w[3])) / a, k = Number(w[5] || 1);
  return rmxR('valor-numerico', (w[5] || '') + 'x = ' + rmxF(k * x), ['Primeiro x = ' + rmxF(x) + '; então ' + (w[5] || '') + 'x = **' + rmxF(k * x) + '**.']);
}

function rmxUnidadesCompostas(n) {
  let m = rmxRe('quantos metros (?:tem|sao|ha em)?(?: em)? ?§N ?km e §N ?(?:m|metros)').exec(n);
  if (m) { const r = Number(m[1]) * 1000 + Number(m[2]); return rmxR('composta', rmxF(r) + ' m', [rmxF(Number(m[1])) + ' km = ' + rmxF(Number(m[1]) * 1000) + ' m, mais ' + rmxF(Number(m[2])) + ' m.']); }
  m = rmxRe('quantos minutos (?:sao|tem|ha em)?(?: em)? ?§N ?(?:h|horas?) e §N ?(?:min|minutos?)').exec(n);
  if (m) { const r = Number(m[1]) * 60 + Number(m[2]); return rmxR('composta', rmxF(r) + ' minutos', [m[1] + ' × 60 + ' + m[2] + ' = **' + rmxF(r) + '**.']); }
  if (/^quantas semanas (?:tem|ha em) (?:um |1 )?ano$/.test(n)) return rmxR('semanas', '52 semanas e 1 dia', ['365 = 52 × 7 + 1 (no ano bissexto, 52 semanas e 2 dias).']);
  m = rmxRe('(?:um |o )?terreno (?:de|com|mede) §N ?(?:m|metros)? (?:por|x) §N ?(?:m|metros)? (?:tem )?(?:quantos (?:metros quadrados|m2)|qual (?:e )?(?:a )?(?:sua )?area)').exec(n);
  if (m) { const r = Number(m[1]) * Number(m[2]); return rmxR('terreno', rmxF(r) + ' m²', [m[1] + ' × ' + m[2] + ' = **' + rmxF(r) + ' m²**.']); }
  m = rmxRe('quantos litros (?:cabem|tem|vao) (?:em |numa |na |em uma )?(?:uma )?(?:caixa|piscina|tanque|reservatorio)(?: de)? §N ?m? ?(?:x|por) ?§N ?m? ?(?:x|por) ?§N ?(?:m|metros)').exec(n);
  if (m) { const r = Number(m[1]) * Number(m[2]) * Number(m[3]); return rmxR('litros', rmxF(r * 1000) + ' litros', ['Volume = ' + rmxF(Number(m[1])) + ' × ' + rmxF(Number(m[2])) + ' × ' + rmxF(Number(m[3])) + ' = ' + rmxF(r) + ' m³; 1 m³ = 1.000 L.']); }
  return null;
}

function rmxHoras(n) {
  const H = '(\\d{1,2})(?::(\\d{2})|h(\\d{2})?)';
  const min = function (h, a, b) { return Number(h) * 60 + Number(a || b || 0); };
  let m = new RegExp('^(?:sai|comecei|entrei|inicio)(?: (?:as|de))? ' + H + ' e (?:cheguei|terminei|sai|voltei|fim)(?: (?:as|de))? ' + H + '[,.;]? (?:quanto tempo (?:levou|levei|passou|durou|foi|fiquei)|qual (?:foi )?(?:a )?duracao)$').exec(n)
    || new RegExp('^quanto tempo (?:ha |tem |passou )?(?:das|de) ' + H + ' (?:as|ate(?: as)?|a) ' + H + '$').exec(n);
  if (m) {
    const a = min(m[1], m[2], m[3]), b = min(m[4], m[5], m[6]);
    if (a >= 1440 || b >= 1440) return null;
    const d = (b - a + 1440) % 1440;
    return rmxR('duracao', rmxDur(d), ['De ' + rmxHora(a) + ' até ' + rmxHora(b) + (b < a ? ' do dia seguinte' : '') + ': **' + rmxDur(d) + '** (' + d + ' minutos).']);
  }
  m = new RegExp('^(?:se )?(?:agora )?(?:sao|for) ' + H + ' e (?:se )?passa(?:m|rem) (\\d+) (horas?|minutos?)[,.;]? que horas (?:sao|serao)$').exec(n);
  let base, q, un;
  if (m) { base = min(m[1], m[2], m[3]); q = Number(m[4]); un = m[5]; }
  else {
    m = new RegExp('^que horas (?:sao|serao) daqui a (\\d+) (horas?|minutos?) se agora (?:sao|for) ' + H + '$').exec(n);
    if (!m) return null;
    q = Number(m[1]); un = m[2]; base = min(m[3], m[4], m[5]);
  }
  const fim = base + (un[0] === 'h' ? q * 60 : q), dias = Math.floor(fim / 1440);
  return rmxR('que-horas', rmxHora(fim) + (dias ? ' (' + dias + ' dia' + (dias > 1 ? 's' : '') + ' depois)' : ''), [rmxHora(base) + ' + ' + q + ' ' + un + ' = **' + rmxHora(fim) + '**.']);
}

function rmxTrocos(n) {
  let m = rmxRe('(?:paguei|comprei algo de|uma compra de) §N(?: reais)? (?:com|paguei com) (?:uma nota de )?§N(?: reais)?[,.;]? (?:qual (?:e )?(?:o )?troco|quanto (?:e )?(?:o |de )?troco)').exec(n);
  if (m) { const d = Number(m[2]) - Number(m[1]); return d < 0 ? rmxR('troco', 'Faltam ' + rmxDin(-d), ['O valor pago é menor que a compra.']) : rmxR('troco', 'Troco: ' + rmxDin(d), [rmxDin(Number(m[2])) + ' − ' + rmxDin(Number(m[1])) + '.']); }
  m = rmxRe('(?:dividi|dividir|repartir|reparti) §N ([a-z]+) entre §Q ([a-z]+)[,.;]? (?:quant[ao]s (?:sobram|restam|sobraram)|quant[ao]s (?:cada (?:um|uma)(?: [a-z]+)? (?:recebe|ganha)) e quant[ao]s sobram)').exec(n);
  if (m) {
    const a = Number(m[1]), b = rmxNum(m[3]);
    if (!b || !Number.isInteger(a)) return null;
    return rmxR('resto', 'Sobram ' + (a % b), [a + ' = ' + b + ' × ' + Math.floor(a / b) + ' + ' + (a % b) + ': cada um recebe ' + Math.floor(a / b) + '.']);
  }
  m = rmxRe('quant[ao]s (caixas|pacotes|onibus|carros|viagens|sacos|duzias) (?:de|com) §N ([a-z]+) (?:eu )?(?:preciso|sao necessari[ao]s) para (?:levar |guardar |colocar )?§N \\3').exec(n);
  if (m) {
    const c = Number(m[2]), t = Number(m[4]); if (!c) return null;
    const k = Math.ceil(t / c);
    return rmxR('quantas-caixas', k + ' ' + m[1], [rmxF(t) + ' ÷ ' + rmxF(c) + ' = ' + rmxF(t / c) + '; arredonda para cima: **' + k + '** (sobram ' + rmxF(k * c - t) + ' lugares).']);
  }
  m = rmxRe('(?:um |o )?(?:produto|item|aparelho|movel) custa §N(?: reais)? a vista ou (?:em )?§Q (?:parcelas|vezes|prestacoes) de §N(?: reais)?[,.;]? quanto (?:eu )?(?:pago|se paga|fica) a mais (?:parcelado|a prazo|nas parcelas)').exec(n);
  if (m) {
    const v = Number(m[1]), k = rmxNum(m[2]), p = Number(m[3]), t = k * p;
    return rmxR('parcelado', rmxDin(t - v) + ' a mais', ['Parcelado: ' + k + ' × ' + rmxDin(p) + ' = ' + rmxDin(t) + '.', 'Diferença: ' + rmxDin(t - v) + ' (' + rmxF((t - v) / v * 100) + '% sobre o preço à vista; não é a taxa de juros mensal).']);
  }
  m = rmxRe('(?:uma |a )?(?:pizza|bolo|torta|barra) (?:foi )?(?:cortad[oa]|dividid[oa]) em §Q (?:fatias|pedacos|partes)(?: iguais)? e (?:eu )?comi §Q[,.;]? (?:que|qual) fracao (sobrou|restou|comi)').exec(n);
  if (m) {
    const t = rmxNum(m[1]), c = rmxNum(m[2]); if (!t || c > t) return null;
    const k = m[3] === 'comi' ? c : t - c;
    return rmxR('fatias', (m[3] === 'comi' ? 'Você comeu ' : 'Sobrou ') + rmxFrac(k, t), [k + ' de ' + t + ' partes = **' + rmxFrac(k, t) + '**.']);
  }
  return null;
}

function rmxIdadesMais(n) {
  let m = rmxRe('(?:a )?idade de ([a-z]+) e (?:o )?(dobro|triplo|quadruplo) da (?:idade )?de ([a-z]+)[,.;]? (?:e )?daqui a §Q anos (?:sera|vai ser) (?:o )?(dobro|triplo)[,.;]? (?:quais (?:sao )?(?:as )?(?:suas )?idades(?: atuais)?|qual (?:e )?(?:a )?idade de cada(?: um)?|quantos anos tem cada(?: um)?)').exec(n);
  if (m) {
    const k = RMX_MULT[m[2]], t = rmxNum(m[4]), j = RMX_MULT[m[5]];
    if (k <= j) return null;
    const x = t * (j - 1) / (k - j), N = function (w) { return w.charAt(0).toUpperCase() + w.slice(1); };
    return rmxR('idades-futuras', N(m[1]) + ': ' + rmxF(k * x) + ' anos; ' + N(m[3]) + ': ' + rmxF(x) + ' anos', [k + 'x + ' + t + ' = ' + j + ' × (x + ' + t + '), então x = ' + rmxF(x) + '.', 'Conferência: daqui a ' + t + ' anos, ' + rmxF(k * x + t) + ' = ' + j + ' × ' + rmxF(x + t) + '.']);
  }
  m = rmxRe('(?:a )?soma das idades de (?:um )?([a-z]+) e (?:um |seu |sua )?([a-z]+) e §N(?: anos)? e (?:o |a )?\\1 e §N anos mais velh[oa](?: que (?:o |a )?\\2)?[,.;]? (?:qual (?:e )?(?:a )?idade (?:de cada(?: um)?|d[oe] (?:\\1|\\2))|quais (?:sao )?(?:as )?idades)').exec(n);
  if (!m) return null;
  const s = Number(m[3]), d = Number(m[4]);
  return rmxR('idades-soma', m[1] + ': ' + rmxF((s + d) / 2) + ' anos; ' + m[2] + ': ' + rmxF((s - d) / 2) + ' anos', ['(' + s + ' − ' + d + ') ÷ 2 = ' + rmxF((s - d) / 2) + ' é o mais novo; somando ' + d + ', ' + rmxF((s + d) / 2) + '.']);
}

function rmxAlgarismos(n) {
  const m = rmxRe('(?:um )?numero de (?:dois|2) algarismos (?:cuja|tem a) soma (?:dos algarismos )?(?:e )?§N e (?:ao |quando se )?(?:inverter|invertido|trocar a ordem)(?: os algarismos)?,? (?:ele )?(aumenta|diminui) §N(?: unidades)?[,.;]? (?:qual(?: e)?(?: o numero| ele)?|que numero e(?: esse)?)').exec(n);
  if (!m) return null;
  const sinal = m[2] === 'aumenta' ? 1 : -1, sols = [];
  for (let x = 10; x <= 99; x++) { const d = Math.floor(x / 10), u = x % 10; if (d + u === Number(m[1]) && (10 * u + d) - x === sinal * Number(m[3])) sols.push(x); }
  return rmxR('algarismos', sols.length ? 'O número é ' + sols.join(' ou ') : 'Não existe', ['Testei todos os números de 10 a 99 com soma ' + m[1] + ' cujo inverso ' + m[2] + ' ' + m[3] + '.']);
}

function rmxTrensETorneiras(n) {
  let m = rmxRe('(?:dois|2) trens de §N ?m(?:etros)?(?: cada)?,? um a §N ?km/h e (?:o )?outro a §N ?km/h,? (?:em )?(sentidos opostos|sentidos contrarios|mesmo sentido)[,.;]? (?:em )?quanto tempo (?:para |levam para |demoram para |leva para )?(?:se cruzarem|se cruzam|cruzar(?:em)?|se ultrapassarem|ultrapassar)').exec(n);
  if (m) {
    const L = Number(m[1]), a = Number(m[2]), b = Number(m[3]), rel = /mesmo/.test(m[4]) ? Math.abs(a - b) : a + b;
    if (!rel) return null;
    const t = 2 * L / (rel / 3.6);
    return rmxR('trens', rmxF(t) + ' segundos', ['Distância a vencer = soma dos comprimentos = ' + rmxF(2 * L) + ' m.', 'Velocidade relativa = ' + rmxF(rel) + ' km/h = ' + rmxF(rel / 3.6) + ' m/s; tempo = **' + rmxF(t) + ' s**.']);
  }
  m = rmxRe('(?:tres|quatro|duas|3|4|2) torneiras enchem (?:um tanque )?em ((?:§N(?:, | e )?)+) horas?[,.;]? (?:e )?(?:juntas|as (?:tres|duas|quatro) juntas)(?:,? (?:em )?quanto tempo(?: levam| demoram)?)?').exec(n);
  if (m) {
    const l = m[1].split(/, | e /).filter(Boolean).map(Number);
    if (l.length < 2 || l.some(function (x) { return !x; })) return null;
    const taxa = l.reduce(function (a, x) { return a + 1 / x; }, 0);
    return rmxR('torneiras', rmxF(1 / taxa) + ' h' + (Number.isInteger(Math.round(1e6 / taxa) / 1e6) ? '' : ' (' + rmxDur(Math.round(60 / taxa)) + ')'), ['Por hora enchem ' + l.map(function (x) { return '1/' + x; }).join(' + ') + ' = ' + rmxF(taxa) + ' do tanque.', 'Tempo = 1 ÷ ' + rmxF(taxa) + '.']);
  }
  m = rmxRe('(?:uma )?torneira enche (?:um |o )?(?:tanque )?em §N horas? e (?:um |o )?ralo (?:o )?esvazia em §N(?: horas?)?[,.;]? (?:com )?(?:os (?:dois )?abertos,? )?(?:em )?quanto tempo(?: (?:enche|fica cheio|leva para encher))?').exec(n);
  if (!m) return null;
  const e = Number(m[1]), v = Number(m[2]), t = 1 / (1 / e - 1 / v);
  if (!(t > 0) || !isFinite(t)) return rmxR('torneira-ralo', 'O tanque nunca enche', ['O ralo esvazia tão ou mais depressa do que a torneira enche.']);
  return rmxR('torneira-ralo', rmxF(t) + ' horas', ['Saldo por hora: 1/' + e + ' − 1/' + v + ' = ' + rmxF(1 / e - 1 / v) + ' do tanque.', 'Tempo = **' + rmxF(t) + ' h**.']);
}

function rmxContagemMais(n) {
  let m = rmxRe('(?:de )?quantas (?:formas|maneiras) (?:posso formar|se pode formar|podemos formar|formar) (?:uma )?senhas? com §Q letras e §Q (?:numeros|algarismos|digitos)').exec(n);
  if (m) {
    const l = rmxNum(m[1]), d = rmxNum(m[2]); if (l + d > 12) return null;
    const r = Math.pow(26, l) * Math.pow(10, d);
    return rmxR('senha', rmxF(r) + ' senhas', ['26^' + l + ' × 10^' + d + ' = **' + rmxF(r) + '**.', 'Considerei letras primeiro e números depois, 26 letras, podendo repetir. Se a ordem entre letras e números for livre, multiplique por C(' + (l + d) + ',' + l + ') = ' + rmxComb(l + d, l) + '.']);
  }
  m = /^qual (?:e )?(?:o )?poligono (?:que )?tem (\d+) diagonais$/.exec(n);
  if (m) {
    const d = Number(m[1]), k = (3 + Math.sqrt(9 + 8 * d)) / 2;
    return Number.isInteger(k) && k >= 3 ? rmxR('poligono', 'Polígono de ' + k + ' lados', ['n(n − 3)/2 = ' + d + ' → n = ' + k + '.']) : rmxR('poligono', 'Nenhum', ['Não há polígono com ' + d + ' diagonais: n(n − 3)/2 não dá esse valor com n inteiro.']);
  }
  m = rmxRe('(?:qual (?:e )?(?:a )?)?probabilidade de (?:sair |tirar |obter )?(?:pelo menos|ao menos) (?:uma|1) (cara|coroa) em §Q (?:lancamentos|jogadas)(?: de (?:uma )?moeda)?').exec(n);
  if (!m) return null;
  const k = rmxNum(m[2]); if (k > 30) return null;
  const t = Math.pow(2, k);
  return rmxR('pelo-menos', 'Probabilidade ' + rmxFrac(t - 1, t), ['Pelo complemento: 1 − (1/2)^' + k + ' = ' + rmxProb(t - 1, t) + '.']);
}

function rmxSequenciaFalta(n) {
  let m = /^(?:qual (?:e )?(?:o )?)?(?:numero|termo) (?:que )?(?:falta|esta faltando)(?: na sequencia)?:? ((?:(?:-?\d+(?:\.\d+)?|_+|\?|x)(?:, | ?; ?| )?){4,12})$/.exec(n);
  if (m) {
    const t = m[1].trim().split(/, | ?; ?| /).filter(Boolean), i = t.findIndex(function (x) { return !/^-?\d/.test(x); });
    if (i < 0 || t.filter(function (x) { return !/^-?\d/.test(x); }).length !== 1) return null;
    const v = t.map(Number), pos = []; for (let k = 0; k < t.length; k++) if (k !== i) pos.push(k);
    const d = (v[pos[1]] - v[pos[0]]) / (pos[1] - pos[0]), a0 = v[pos[0]] - d * pos[0];
    if (pos.every(function (k) { return Math.abs(a0 + d * k - v[k]) < 1e-9; })) return rmxR('falta', 'Falta ' + rmxF(a0 + d * i), ['Progressão aritmética de razão ' + rmxF(d) + '.']);
    const q = Math.pow(v[pos[1]] / v[pos[0]], 1 / (pos[1] - pos[0])), g0 = v[pos[0]] / Math.pow(q, pos[0]);
    if (pos.every(function (k) { return Math.abs(g0 * Math.pow(q, k) - v[k]) < 1e-6; })) return rmxR('falta', 'Falta ' + rmxF(g0 * Math.pow(q, i)), ['Progressão geométrica de razão ' + rmxF(q) + '.']);
    return null;
  }
  m = /^qual (?:e )?(?:o )?(?:numero )?(?:que )?(?:nao pertence|esta sobrando|e o intruso|o intruso)(?: (?:ao grupo|a sequencia|na sequencia))?:? (\d+(?:(?:, | e | )\d+){3,11})$/.exec(n);
  if (m) {
    const v = m[1].split(/, | e | /).filter(Boolean).map(Number);
    const testes = [['ser par', function (x) { return x % 2 === 0; }], ['ser ímpar', function (x) { return x % 2 === 1; }], ['ser primo', rmxPrimo], ['ser quadrado perfeito', function (x) { return Number.isInteger(Math.sqrt(x)); }]];
    for (let i = 0; i < testes.length; i++) {
      const fora = v.filter(function (x) { return !testes[i][1](x); });
      if (fora.length === 1) return rmxR('intruso', 'O intruso é ' + fora[0], ['É o único que não satisfaz “' + testes[i][0] + '”. Outra regra poderia apontar outro número.']);
    }
    return null;
  }
  m = rmxRe('§N esta para §N assim como §N esta para(?: quanto| que numero)?').exec(n);
  if (!m || !Number(m[1])) return null;
  const a = Number(m[1]), b = Number(m[2]), c = Number(m[3]);
  return rmxR('analogia', rmxF(c * b / a), ['Pela proporção (mesma razão): ' + rmxF(b) + ' ÷ ' + rmxF(a) + ' = ' + rmxF(b / a) + ', e ' + rmxF(c) + ' × ' + rmxF(b / a) + ' = **' + rmxF(c * b / a) + '**.', 'Se a ideia for a mesma diferença, seria ' + rmxF(c + b - a) + '.']);
}

// ------------------------------------------------------------------ conceitos de lógica e charadas

const RMX_CONCEITOS = {
  proposicao: ['Proposição', 'Frase declarativa que é verdadeira ou falsa (nunca as duas). Perguntas e ordens não são proposições.'],
  tautologia: ['Tautologia', 'Fórmula verdadeira em todas as linhas da tabela-verdade. Exemplo: p ∨ ¬p (“chove ou não chove”).'],
  contradicao: ['Contradição', 'Fórmula falsa em todas as linhas. Exemplo: p ∧ ¬p.'],
  contingencia: ['Contingência', 'Fórmula que é verdadeira em algumas linhas e falsa em outras. Exemplo: p → q.'],
  silogismo: ['Silogismo', 'Argumento com duas premissas e uma conclusão. Exemplo: todo A é B; todo B é C; logo todo A é C.'],
  premissa: ['Premissa', 'Afirmação dada como ponto de partida de um argumento; a conclusão é o que se tira das premissas.'],
  falacia: ['Falácia', 'Raciocínio que parece válido mas não é. Exemplo: “se chove, a rua molha; a rua está molhada; logo choveu”.'],
  contrapositiva: ['Contrapositiva', 'De p → q é ¬q → ¬p. Tem sempre o mesmo valor lógico da original.'],
  reciproca: ['Recíproca', 'De p → q é q → p. Não é equivalente à original.'],
  'modus ponens': ['Modus ponens', 'p → q; p; logo q.'],
  'modus tollens': ['Modus tollens', 'p → q; ¬q; logo ¬p.'],
  argumento: ['Argumento válido', 'É válido quando não há como as premissas serem verdadeiras e a conclusão falsa. Validade não garante que as premissas sejam verdadeiras.']
};
function rmxConceito(n) {
  const m = /^(?:o que (?:e|significa)|defina|definicao de|explique o que e) (?:uma |um |a |o )?(proposicao|tautologia|contradicao|contingencia|silogismo|premissa|falacia|contrapositiva|reciproca|modus ponens|modus tollens|argumento valido|argumento)(?: (?:em|na) logica)?$/.exec(n);
  if (m) { const c = RMX_CONCEITOS[m[1].replace(' valido', '')]; return rmxR('conceito', c[0], [c[1]]); }
  const q = /^quando (?:e que )?["']?(p (e|ou) q|se p(?:,)? entao q|p se e somente se q)["']? (?:e|fica) (falso|falsa|verdadeiro|verdadeira)$/.exec(n);
  if (!q) return null;
  const op = q[2] || (/^se p/.test(q[1]) ? 'se' : 'sse'), v = /^verd/.test(q[3]);
  const T = { e: ['p e q (p ∧ q)', 'só quando p e q são verdadeiras', 'quando pelo menos uma das duas é falsa'], ou: ['p ou q (p ∨ q)', 'quando pelo menos uma das duas é verdadeira', 'só quando p e q são falsas'], se: ['se p então q (p → q)', 'quando p é falsa ou q é verdadeira', 'só quando p é verdadeira e q é falsa'], sse: ['p se e somente se q (p ↔ q)', 'quando p e q têm o mesmo valor', 'quando p e q têm valores diferentes'] }[op];
  return rmxR('conectivo', T[0] + ' é ' + (v ? 'verdadeira' : 'falsa') + ' ' + (v ? T[1] : T[2]), ['Verdadeira ' + T[1] + '; falsa ' + T[2] + '.']);
}

const RMX_CHARADAS = [
  [/^uma mae tem (\d+|quatro|tres|cinco|seis|duas) filhas e cada (?:filha|uma) tem um irmao[,.;]? quantos filhos (?:ela )?tem(?: ao todo| a mae)?$/, function (m) { const k = rmxNum(m[1]); return [(k + 1) + ' filhos', 'As ' + k + ' filhas dividem o mesmo irmão.']; }],
  [/^o que pesa mais,? (?:um |1 )?(?:kg|quilo) de (?:algodao|penas?) ou (?:um |1 )?(?:kg|quilo) de (?:ferro|chumbo)$/, function () { return ['Pesam o mesmo', 'Os dois têm 1 kg; o algodão só ocupa mais espaço.']; }],
  [/^um aviao cai (?:bem )?na fronteira[^.]*[,.;] onde (?:se )?(?:enterram|sao enterrados) os sobreviventes$/, function () { return ['Não se enterram sobreviventes', 'Sobrevivente está vivo.']; }],
  [/^quantas vezes (?:se )?(?:posso|e possivel|da para|podemos) subtrair (\d+) de (\d+)$/, function (m) { return ['Na charada, uma vez só', 'Depois da primeira, já não é mais de ' + m[2] + '. Na conta comum: ' + m[2] + ' ÷ ' + m[1] + ' = ' + rmxF(Number(m[2]) / Number(m[1])) + ' vezes.']; }],
  [/^(?:se )?(?:eu )?(?:divido|dividir) (\d+) por (?:meio|1\/2) e (?:somo|somar) (\d+)[,.;]? quanto (?:da|e|fica)$/, function (m) { const r = 2 * Number(m[1]) + Number(m[2]); return [rmxF(r), 'Dividir por 1/2 é multiplicar por 2: ' + m[1] + ' × 2 + ' + m[2] + ' = ' + r + '.']; }],
  [/^um (?:pastor|fazendeiro) tem (\d+) (ovelhas|vacas|galinhas) e todas,? menos (\d+),? (?:morrem|morreram|fogem|fugiram)[,.;]? quant[ao]s (?:sobram|restam|ficam|sobraram)$/, function (m) { return ['Sobram ' + m[3], '“Todas menos ' + m[3] + '” quer dizer que ' + m[3] + ' ficaram.']; }],
  [/^(?:se )?(?:alguem|a) (?:diz|afirma):? ["']?eu (?:sou mentiroso|estou mentindo|sempre minto)["']?[,.;]? isso e possivel$/, function () { return ['É o paradoxo do mentiroso', 'Quem SEMPRE mente não pode dizer “eu sempre minto”: se fosse verdade, teria dito a verdade. Quem às vezes fala a verdade pode dizer a frase, que então é falsa. “Esta frase é falsa” não admite valor lógico nenhum.']; }],
  [/^(?:numa|em uma) familia (?:ha|tem) (?:2|dois) pais e (?:2|dois) filhos,? mas (?:so|apenas) (?:3|tres) pessoas[,.;]? como(?: e possivel)?$/, function () { return ['São avô, pai e filho', 'O do meio é pai de um e filho do outro, por isso é contado duas vezes.']; }]
];
function rmxCharada(n) {
  for (let i = 0; i < RMX_CHARADAS.length; i++) { const m = RMX_CHARADAS[i][0].exec(n); if (m) { const r = RMX_CHARADAS[i][1](m); return rmxR('charada', r[0], [r[1]]); } }
  return null;
}

function rmxDiasRelativos(n) {
  const m = /^(?:se )?daqui a (\d+) dias (?:sera|vai ser|e) (domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira| feira)?[,.;]? que dia (?:da semana )?(foi ontem|e hoje|sera amanha|foi anteontem)$/.exec(n);
  if (!m) return null;
  const alvo = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'].indexOf(m[2]), hoje = ((alvo - Number(m[1])) % 7 + 7) % 7;
  const k = /anteontem/.test(m[3]) ? -2 : /ontem/.test(m[3]) ? -1 : /amanha/.test(m[3]) ? 1 : 0, r = ((hoje + k) % 7 + 7) % 7;
  return rmxR('dia-relativo', RMX_DIAS[r], ['Hoje é ' + RMX_DIAS[hoje] + ' (' + m[1] + ' dias antes de ' + RMX_DIAS[alvo] + ').']);
}

// "todos os gatos são felinos e Tom é um gato": instância de um "todo"
function rmxInstancia(n) {
  const m = /^(?:se )?tod[oa]s? (?:os |as )?([a-z]+) sao ([a-z]+) e ([a-z]+) e (?:um |uma )?([a-z]+)[,.;]? o que (?:se )?(?:conclui|posso concluir|da para concluir)$/.exec(n);
  if (!m) return null;
  const raiz = function (w) { return w.replace(/s$/, ''); };
  if (raiz(m[1]) !== raiz(m[4])) return rmxR('instancia', 'Nada se conclui', ['A regra fala de ' + m[1] + ', e ' + m[3] + ' foi dito ser ' + m[4] + '.']);
  const nome = m[3].charAt(0).toUpperCase() + m[3].slice(1);
  return rmxR('instancia', nome + ' é ' + raiz(m[2]), ['Todo ' + raiz(m[1]) + ' é ' + raiz(m[2]) + '; ' + nome + ' é ' + m[4] + '; logo ' + nome + ' é ' + raiz(m[2]) + '.']);
}

// "pelo menos um aluno faltou" nega-se com "nenhum"; "é verdade que se a então b... logo se c então a?" vira fórmula
function rmxFrasesDeLogica(texto) {
  const t = String(texto).replace(/\s+/g, ' ').trim();
  let m = /^(?:qual (?:é |e )?(?:a )?)?(?:nega[çc][ãa]o (?:de|da frase)|negue)\s*:?\s*["“']?(?:pelo menos um|ao menos um|existe um)\s+([\p{L}-]+)(?:\s+que)?\s+([^"”'?.]+)["”'?.\s]*$/iu.exec(t);
  if (m) return rmxR('nega-existe', 'Nenhum ' + m[1] + ' ' + m[2].trim(), ['Negar “pelo menos um” é dizer “nenhum” (ou: “todo ' + m[1] + ' não ' + m[2].trim() + '”).']);
  m = /^(?:é |e )?(?:verdade|v[áa]lido) que se (\p{L}) ent[ãa]o (\p{L})[,;] se (\p{L}) ent[ãa]o (\p{L})[,;] logo se (\p{L}) ent[ãa]o (\p{L})\s*\??$/iu.exec(t);
  if (!m) return null;
  const L = m.slice(1).map(function (x) { return x.toLowerCase(); }), v = {};
  const nomes = L.filter(function (x, i) { return L.indexOf(x) === i; });
  if (nomes.length > 6) return null;
  let contra = null;
  for (let b = 0; b < (1 << nomes.length) && !contra; b++) {
    nomes.forEach(function (x, i) { v[x] = !!(b & (1 << i)); });
    if ((!v[L[0]] || v[L[1]]) && (!v[L[2]] || v[L[3]]) && !(!v[L[4]] || v[L[5]])) contra = nomes.map(function (x) { return x + ' = ' + (v[x] ? 'V' : 'F'); }).join(', ');
  }
  return rmxR('cadeia', contra ? 'Não é válido' : 'É válido', [contra ? 'Contraexemplo (premissas verdadeiras, conclusão falsa): ' + contra + '.' : 'Não há combinação com premissas verdadeiras e conclusão falsa.']);
}

// ------------------------------------------------------------------ entrada

const RMX_REGRAS = [rmxConsecutivos, rmxParDeNumeros, rmxUmNumero, rmxCabecas, rmxIdadeTempo, rmxGeometriaInversa, rmxMediaFalta, rmxPorcentagem, rmxDinheiro, rmxRazao, rmxNumeros, rmxContagem, rmxCaixas, rmxLetras, rmxGrande, rmxExpressaoFalada, rmxUnidadesCompostas, rmxHoras, rmxTrocos, rmxIdadesMais, rmxAlgarismos,
  rmxTrensETorneiras, rmxContagemMais, rmxSequenciaFalta, rmxConceito, rmxCharada, rmxDiasRelativos, rmxInstancia];

export function rmxResponder(texto) {
  const orig = String(texto == null ? '' : texto).trim();
  if (orig.length < 6 || orig.length > 600) return null;
  try {
    let n = rmxNorm(orig);
    for (let i = 0; i < RMX_REGRAS.length; i++) {
      // "quanto é ..." só sai quando a regra não o usa
      const r = RMX_REGRAS[i](n) || RMX_REGRAS[i](n.replace(/^(?:calcule|resolva|descubra|determine):? /, ''));
      if (r) return r;
    }
    const c = rmxTipos(orig) || rmxFrasesDeLogica(orig) || rmxCondicional(orig) || rmxVirgulaSe(orig);
    return c || null;
  } catch (e) { return null; }
}
