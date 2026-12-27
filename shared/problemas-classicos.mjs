// Problemas clássicos de lógica e matemática: no aparelho, sem IA e sem rede. Prefixo "pbc"/"PBC".
// Gatilhos estritos: na dúvida devolve null e o pedido segue o fluxo normal.
const pbcNorm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim().replace(/[?!.]+$/, '');
const pbcNum = (s) => Number(String(s).replace(/\.(?=\d{3}\b)/g, '').replace(',', '.'));
const pbcF = (x) => (Math.round(x * 10000) / 10000).toLocaleString('pt-BR', { maximumFractionDigits: 4 });
const N = '(\\d+(?:[.,]\\d+)*)';
const PBC_DIAS = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
const PBC_NOMES = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

const pbcComb = (n, k) => { let c = 1; for (let i = 1; i <= k; i++) c = c * (n - k + i) / i; return c; };

const PBC = [
  // nota que falta para a média
  [new RegExp('^a media de ' + N + ' (?:notas|numeros|valores) e ' + N + '\\. (?:quatro|tres|duas|dois|os outros|as outras|\\d+) (?:delas |deles )?sao ([\\d, e]+)\\. qual (?:e )?(?:a|o) (?:quinta|quarta|terceir[ao]|sext[ao]|que falta|outr[ao]|ultim[ao])(?: nota| numero| valor)?$'), (m) => {
    const q = pbcNum(m[1]), med = pbcNum(m[2]), v = (m[3].match(/\d+(?:,\d+)?/g) || []).map(pbcNum);
    if (v.length !== q - 1) return null;
    const s = v.reduce((a, b) => a + b, 0);
    return 'Valor que falta: ' + pbcF(q * med - s) + '\n\n1. Soma necessária: ' + q + ' × ' + pbcF(med) + ' = ' + pbcF(q * med) + '.\n2. Soma conhecida: ' + pbcF(s) + '.\n3. Diferença: ' + pbcF(q * med - s) + '.';
  }],
  [new RegExp('^(?:quantas )?(?:comiss\\w+|grupos|equipes) de ' + N + ' (?:pessoas )?(?:posso formar|podem ser formad\\w+|da para formar) (?:com|de|entre) ' + N + '(?: pessoas)?$|^quantas (?:comiss\\w+|grupos|equipes) de ' + N + ' (?:pessoas )?(?:posso formar|podem ser formad\\w+|da para formar) (?:com|de|entre) ' + N + '(?: pessoas)?$'), (m) => {
    const k = pbcNum(m[1] || m[3]), n = pbcNum(m[2] || m[4]);
    if (!Number.isInteger(k) || !Number.isInteger(n) || k > n || n > 50) return null;
    let c = 1; for (let i = 1; i <= k; i++) c = c * (n - k + i) / i;
    return 'São ' + pbcF(c) + ' grupos.\n\nA ordem não importa, então é combinação: C(' + n + ', ' + k + ') = ' + n + '! ÷ (' + k + '! × ' + (n - k) + '!).';
  }],
  [new RegExp('^(?:qual (?:e )?a )?soma dos ' + N + ' primeiros (?:numeros )?(naturais|inteiros positivos|impares|pares|quadrados)$'), (m) => {
    const n = pbcNum(m[1]); if (!Number.isInteger(n) || n < 1 || n > 100000) return null;
    const [r, f] = m[2] === 'impares' ? [n * n, 'n²'] : m[2] === 'pares' ? [n * (n + 1), 'n(n + 1)'] : m[2] === 'quadrados' ? [n * (n + 1) * (2 * n + 1) / 6, 'n(n + 1)(2n + 1) ÷ 6'] : [n * (n + 1) / 2, 'n(n + 1) ÷ 2'];
    return 'Soma = ' + pbcF(r) + '\n\nFórmula: ' + f + ', com n = ' + n + '. (Pares e naturais contados a partir de 2 e de 1.)';
  }],
  [/^quantas diagonais tem (?:um |uma )?(?:poligono de (\d+) lados|(quadrado|pentagono|hexagono|heptagono|octogono|eneagono|decagono|dodecagono|icosagono))$/, (m) => {
    const n = m[1] ? Number(m[1]) : { quadrado: 4, pentagono: 5, hexagono: 6, heptagono: 7, octogono: 8, eneagono: 9, decagono: 10, dodecagono: 12, icosagono: 20 }[m[2]];
    return n < 3 ? null : 'São ' + pbcF(n * (n - 3) / 2) + ' diagonais.\n\nFórmula: n(n − 3) ÷ 2 = ' + n + ' × ' + (n - 3) + ' ÷ 2.';
  }],
  [/^quantos zeros (?:tem |ha )?(?:no )?(?:final|fim) (?:de|do) (\d{1,7}) ?(?:!|fatorial)$/, (m) => {
    let n = Number(m[1]), t = 0; const p = [];
    for (let d = 5; d <= n; d *= 5) { p.push(Math.floor(n / d)); t += Math.floor(n / d); }
    return n + '! termina em ' + t + ' zeros.\n\nCada zero vem de um par 2 × 5, e há menos fatores 5: ' + (p.join(' + ') || '0') + ' = ' + t + '.';
  }],
  [new RegExp('(?:apertos de mao|cumprimentos)[^\\d]* ' + N + ' pessoas$'), (m) => {
    const n = pbcNum(m[1]); return 'São ' + pbcF(n * (n - 1) / 2) + ' apertos de mão.\n\nCada par se cumprimenta uma vez: ' + n + ' × ' + (n - 1) + ' ÷ 2.';
  }],
  // princípio da casa dos pombos
  [/^quantas pessoas .*garantir que (?:duas|2) .*aniversario no mesmo (mes|dia da semana|dia)$/, (m) => {
    const c = m[1] === 'mes' ? 12 : m[1] === 'dia' ? 366 : 7;
    return (c + 1) + ' pessoas.\n\nCasa dos pombos: no pior caso, as ' + c + ' primeiras caem em posições diferentes; a seguinte repete uma delas.';
  }],
  [/(?:minimo de meias|quantas meias)[^.]*garantir um par[^.]*?(\d+) cores$/, (m) => (Number(m[1]) + 1) + ' meias.\n\nNo pior caso saem ' + m[1] + ' de cores diferentes; a próxima forma o par.'],
  [new RegExp('^se hoje (?:e|for) (domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira)?, que dia (?:sera|cai) (?:daqui a|em|depois de) ' + N + ' dias$'), (m) => {
    const i = PBC_DIAS.indexOf(m[1]), d = pbcNum(m[2]);
    return 'Será ' + PBC_NOMES[(i + d) % 7] + '.\n\n' + d + ' ÷ 7 deixa resto ' + (d % 7) + '; avance esse número de dias a partir de ' + PBC_NOMES[i] + '.';
  }],
  [/angulo .*ponteiros.* (?:as )?(\d{1,2})(?::|h)(\d{2})?(?: ?min)?$/, (m) => {
    const h = Number(m[1]), min = Number(m[2] || 0); if (h > 23 || min > 59) return null;
    let a = Math.abs((h % 12) * 30 + min / 2 - min * 6); if (a > 180) a = 360 - a;
    return 'Menor ângulo: ' + pbcF(a) + '°.\n\nPonteiro das horas: ' + pbcF((h % 12) * 30 + min / 2) + '°. Ponteiro dos minutos: ' + min * 6 + '°.';
  }],
  [new RegExp('^a soma de dois numeros e ' + N + ' e a diferenca (?:entre eles )?e ' + N + '(?:\\. quais (?:sao|os numeros))?$'), (m) => {
    const s = pbcNum(m[1]), d = pbcNum(m[2]), a = (s + d) / 2;
    return 'Os números são ' + pbcF(a) + ' e ' + pbcF(s - a) + '.\n\nMaior = (soma + diferença) ÷ 2; menor = soma − maior.';
  }],
  [new RegExp('^o (dobro|triplo|quadruplo) de um numero (mais|menos) ' + N + ' e (?:igual a )?' + N + '(?:\\. qual (?:e )?o numero)?$'), (m) => {
    const k = { dobro: 2, triplo: 3, quadruplo: 4 }[m[1]], b = pbcNum(m[3]) * (m[2] === 'mais' ? 1 : -1), r = pbcNum(m[4]);
    return 'O número é ' + pbcF((r - b) / k) + '.\n\n' + k + 'x ' + (b < 0 ? '− ' : '+ ') + pbcF(Math.abs(b)) + ' = ' + pbcF(r) + ', logo x = ' + pbcF(r - b) + ' ÷ ' + k + '.';
  }],
  [new RegExp('^uma torneira enche .*? em ' + N + ' (horas|minutos) e (?:a )?outra em ' + N + ' \\2\\. juntas'), (m) => {
    const a = pbcNum(m[1]), b = pbcNum(m[3]);
    return 'Juntas levam ' + pbcF(a * b / (a + b)) + ' ' + m[2] + '.\n\nSomam-se as vazões: 1/' + pbcF(a) + ' + 1/' + pbcF(b) + ' por unidade de tempo; o tempo é o inverso.';
  }],
  [new RegExp('^divid(?:a|ir) ' + N + ' em partes (diretamente |inversamente )?proporcionais (?:a|aos numeros) ([\\d, e]+)$'), (m) => {
    const t = pbcNum(m[1]), v = (m[3].match(/\d+/g) || []).map(Number); if (v.length < 2 || v.includes(0)) return null;
    const p = m[2] === 'inversamente ' ? v.map((x) => 1 / x) : v, s = p.reduce((a, b) => a + b, 0);
    return 'Partes: ' + p.map((x) => pbcF(t * x / s)).join(' · ') + '\n\nCada parte é ' + pbcF(t) + ' × seu peso ÷ soma dos pesos' + (m[2] === 'inversamente ' ? ' (pesos = inversos)' : '') + '.';
  }],
  [new RegExp('^um capital de ' + N + ' rendeu ' + N + ' de juros simples em ' + N + ' (meses|anos|dias)\\. qual (?:e |foi )?a taxa'), (m) => {
    const c = pbcNum(m[1]), j = pbcNum(m[2]), n = pbcNum(m[3]), u = { meses: 'ao mês', anos: 'ao ano', dias: 'ao dia' }[m[4]];
    return 'Taxa: ' + pbcF(100 * j / (c * n)) + '% ' + u + '.\n\ni = J ÷ (C × t) = ' + pbcF(j) + ' ÷ (' + pbcF(c) + ' × ' + pbcF(n) + ').';
  }],
  [new RegExp('^misturando ' + N + ' litros? .*?a ' + N + ' ?% com ' + N + ' litros? .*?a ' + N + ' ?%, qual (?:e )?a concentracao'), (m) => {
    const [v1, c1, v2, c2] = m.slice(1, 5).map(pbcNum);
    return 'Concentração final: ' + pbcF((v1 * c1 + v2 * c2) / (v1 + v2)) + '%.\n\nMédia ponderada pelos volumes: (' + v1 + ' × ' + c1 + '% + ' + v2 + ' × ' + c2 + '%) ÷ ' + (v1 + v2) + '.';
  }],
  [new RegExp('^quantas (?:comissoes|equipes|grupos) de ' + N + ' (?:pessoas )?(?:posso formar |da para formar |podem ser formad[ao]s )?(?:em|num|de|com) um grupo de ' + N + '(?: pessoas)?$'), (m) => {
    const k = pbcNum(m[1]), n = pbcNum(m[2]); return k > n || n > 50 ? null : 'São ' + pbcF(pbcComb(n, k)) + ' grupos.\n\nCombinação C(' + n + ', ' + k + '): a ordem não importa.';
  }],
  [new RegExp('^quantos triangulos (?:posso formar|podem ser formados) com ' + N + ' pontos(?:,)? (?:dos quais )?(?:nao colineares|sem tres colineares)$'), (m) => {
    const n = pbcNum(m[1]); return n < 3 || n > 200 ? null : 'São ' + pbcF(pbcComb(n, 3)) + ' triângulos.\n\nCada escolha de 3 pontos forma um: C(' + n + ', 3).';
  }],
  [new RegExp('^de quant[ao]s (?:modos|formas|maneiras) .*escolher (?:um )?presidente e (?:um )?vice(?:-presidente)? (?:entre|em um grupo de) ' + N + ' pessoas$'), (m) => {
    const n = pbcNum(m[1]); return pbcF(n * (n - 1)) + ' maneiras.\n\nOs cargos são diferentes, então a ordem importa: ' + n + ' × ' + (n - 1) + '.';
  }],
  [new RegExp('^soma (?:da|de uma) pa com primeiro termo ' + N + ', razao ' + N + ' e ' + N + ' termos$'), (m) => {
    const [a, r, n] = m.slice(1, 4).map(pbcNum), u = a + (n - 1) * r;
    return 'Soma = ' + pbcF(n * (a + u) / 2) + '\n\n1. Último termo: ' + a + ' + ' + (n - 1) + ' × ' + r + ' = ' + pbcF(u) + '.\n2. Soma: ' + n + ' × (' + a + ' + ' + pbcF(u) + ') ÷ 2.';
  }],
  [new RegExp('^(?:um )?quadrado tem perimetro (?:de |igual a )?' + N + '(?: ?c?m)?\\. qual (?:e )?(?:a )?(?:sua )?area$'), (m) => {
    const l = pbcNum(m[1]) / 4; return 'Área = ' + pbcF(l * l) + '\n\nLado = ' + m[1] + ' ÷ 4 = ' + pbcF(l) + '; área = lado².';
  }],
  [new RegExp('hipotenusa .*catetos (?:de )?' + N + ' e ' + N + '$'), (m) => {
    const a = pbcNum(m[1]), b = pbcNum(m[2]); return 'Hipotenusa = ' + pbcF(Math.hypot(a, b)) + '\n\nPitágoras: √(' + a + '² + ' + b + '²).';
  }],
  [/^(?:quanto e )?(?:a )?soma dos angulos internos de (?:um |uma )?(triangulo|quadrilatero|pentagono|hexagono|heptagono|octogono|eneagono|decagono|dodecagono)$/, (m) => {
    const n = { triangulo: 3, quadrilatero: 4, pentagono: 5, hexagono: 6, heptagono: 7, octogono: 8, eneagono: 9, decagono: 10, dodecagono: 12 }[m[1]];
    return (n - 2) * 180 + '°.\n\nFórmula: (n − 2) × 180°, com n = ' + n + '.';
  }],
  [new RegExp('faz ' + N + ' km (?:por|com um) litro\\. quantos litros (?:para|gasta em|em) ' + N + ' km$'), (m) => pbcF(pbcNum(m[2]) / pbcNum(m[1])) + ' litros.\n\nDistância ÷ consumo: ' + m[2] + ' ÷ ' + m[1] + '.'],
  [new RegExp('^se hoje (?:e|for) (domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira)?, que dia (?:foi|era) ha ' + N + ' dias(?: atras)?$'), (m) => {
    const d = pbcNum(m[2]); return 'Foi ' + PBC_NOMES[(((PBC_DIAS.indexOf(m[1]) - d) % 7) + 7) % 7] + '.\n\n' + d + ' ÷ 7 deixa resto ' + (d % 7) + '; volte esse número de dias.';
  }],
  [new RegExp('^daqui a ' + N + ' anos (?:eu )?(?:terei|vou ter) ' + N + '(?: anos)?\\. quantos anos (?:eu )?tenho(?: hoje)?$'), (m) => 'Hoje: ' + pbcF(pbcNum(m[2]) - pbcNum(m[1])) + ' anos.\n\n' + m[2] + ' − ' + m[1] + '.'],
  [/^quant[ao]s (segundos|minutos|horas) (?:tem|ha em) (?:um|uma) (hora|dia|semana|ano)$/, (m) => {
    const seg = { hora: 3600, dia: 86400, semana: 604800, ano: 31536000 }[m[2]], u = { segundos: 1, minutos: 60, horas: 3600 }[m[1]];
    return seg <= u ? null : pbcF(seg / u) + ' ' + m[1] + '.' + (m[2] === 'ano' ? '\n\nAno comum, de 365 dias.' : '');
  }],
  [new RegExp('urna .*?' + N + ' (?:bolas )?(\\w+) e ' + N + ' (?:bolas )?(\\w+).*probabilidade de (?:tirar|sair)(?: uma)?(?: bola)? (\\w+)$'), (m) => {
    const a = pbcNum(m[1]), b = pbcNum(m[3]), r = (x) => x.slice(0, 4), q = r(m[5]) === r(m[2]) ? a : r(m[5]) === r(m[4]) ? b : null;
    return q === null ? null : 'Probabilidade: ' + q + '/' + (a + b) + ' ≈ ' + pbcF(100 * q / (a + b)) + '%.\n\nCasos favoráveis ÷ total de bolas.';
  }],
  [new RegExp('razao entre (\\w+) e (\\w+) e (?:de )?' + N + ' (?:para|:) ?' + N + ' e ha ' + N + ' [\\w ]+?\\. quant[ao]s (?:sao )?(\\w+)$'), (m) => {
    const a = pbcNum(m[3]), b = pbcNum(m[4]), t = pbcNum(m[5]), p = m[6] === m[1] ? a : m[6] === m[2] ? b : null;
    return p === null ? null : pbcF(t * p / (a + b)) + ' ' + m[6] + '.\n\nSão ' + (a + b) + ' partes; cada uma vale ' + pbcF(t / (a + b)) + '.';
  }],
  [new RegExp('garantir que (?:pelo menos )?' + N + ' (?:pessoas )?facam aniversario no mesmo mes$'), (m) => {
    const k = pbcNum(m[1]); return (12 * (k - 1) + 1) + ' pessoas.\n\nPior caso: ' + (k - 1) + ' em cada um dos 12 meses, mais uma.';
  }],
  [/chance .*mega[- ]?sena .*(?:jogo|aposta) (?:de|com) 6 (?:numeros|dezenas)$/, () => '1 em 50.063.860.\n\nSão C(60, 6) combinações possíveis e um jogo simples cobre uma.'],
  [/bastao e uma bola custam (?:r\$ ?)?1,10 .*bastao custa (?:r\$ ?)?1(?:,00)?(?: real)? a mais .*quanto custa a bola$/, () => 'A bola custa R$ 0,05.\n\nbola + (bola + 1,00) = 1,10, logo bola = 0,05. A resposta intuitiva, 0,10, daria total de 1,20.'],
  // conjuntos (inclusão e exclusão)
  [/(\d+) pessoas, (\d+) gostam de [^,]+?, (\d+) de [^,]+? e (\d+) dos dois\. quant[ao]s nao gostam de nenhum/, (m) => {
    const [t, a, b, i] = m.slice(1, 5).map(Number), u = a + b - i;
    return i > a || i > b || u > t ? null : 'Não gostam de nenhum: ' + (t - u) + '.\n\n1. Pelo menos um: ' + a + ' + ' + b + ' − ' + i + ' = ' + u + '.\n2. Nenhum: ' + t + ' − ' + u + ' = ' + (t - u) + '.';
  }],
  [/^(?:qual (?:e )?a )?negacao (?:de|da frase|da proposicao)? ?:? ?"?(todo|toda|algum|alguma|nenhum|nenhuma) (\w+) e (\w+)"?$/, (m) => {
    const [, q, s, p] = m, fem = /a$/.test(q), um = fem ? 'alguma' : 'algum';
    const r = /^tod/.test(q) ? um + ' ' + s + ' não é ' + p : /^algu/.test(q) ? (fem ? 'nenhuma ' : 'nenhum ') + s + ' é ' + p : um + ' ' + s + ' é ' + p;
    return 'Negação: “' + r + '”.\n\nNegar “todo” pede um contraexemplo; negar “algum” é dizer “nenhum”, e vice-versa. (Termos mostrados sem acento.)';
  }]
];

export function problemasClassicosResponder(texto) {
  const n = pbcNorm(texto);
  if (!n || n.length > 300) return null;
  for (const [re, f] of PBC) {
    const m = re.exec(n);
    const r = m && f(m);
    if (r) return { texto: r, analise: 'problema-classico', avisos: ['Resposta feita neste aparelho, sem IA e sem rede; a conta está no texto para você conferir.'] };
  }
  return null;
}
