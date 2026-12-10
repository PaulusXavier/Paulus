// Raciocínio lógico de concurso no aparelho (v0.70.0): sem IA, sem rede, sem gastar cota. FONTE ÚNICA: navegador e testes.
//
//   lgrResponder(texto) -> { texto, analise, avisos } ou null (quando a mensagem não é um destes problemas ou tem restrição que o módulo não lê)
//
// 1) ANÁLISE COMBINATÓRIA: fila e mesa redonda (n!, (n−1)!), anagramas de uma palavra (com letras repetidas; começando/terminando por letra,
//    vogal ou consoante), comissões e duplas C(n,k), pódio/cargos A(n,k), números e senhas de k algarismos (com e sem repetição).
// 2) PROBABILIDADE: um dado, dois dados (soma, números iguais), moedas (pelo menos uma, exatamente k), urna de bolas (uma retirada; duas
//    retiradas com ou sem reposição, só quando o enunciado diz qual).
// 3) EQUAÇÕES DE CABEÇA: soma e diferença, idades (dobro/triplo + soma; pai e filho "daqui a n anos"), tijolo, taco e bola.
// 4) TAXAS: torneiras/trabalho em conjunto (inclusive com ralo), máquinas e operários (regra de três composta), trem e ponte,
//    velocidade média de ida e volta, "dobra a cada dia" (metade do lago), encontros periódicos (MMC).
// 5) CONTAGEM EM FIGURA: quadrados e retângulos em tabuleiro/grade; quantidade de divisores; resto e último algarismo de potência.
// Tudo é conta exata (BigInt onde cresce) e a resposta mostra o raciocínio. Se o enunciado tem restrição que o módulo não lê
// ("pelo menos", "sempre juntos", "sem repetição" não dito...), ele CALA e a IA responde. Nomes com prefixo "lgr".

import { LGC_AVISO, lgcSA } from './logica.mjs';

const lgrR = function (t, a) { return { texto: t, analise: a, avisos: [LGC_AVISO] }; };
const LGR_EXT = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, quinze: 15, vinte: 20 };
const LGR_NUM = '(\\d+(?:[.,]\\d+)*|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|treze|quatorze|quinze|vinte)';

function lgrN(s) {
  s = String(s == null ? '' : s).trim();
  if (Object.prototype.hasOwnProperty.call(LGR_EXT, s)) return LGR_EXT[s];
  if (/^\d{1,3}(?:\.\d{3})+$/.test(s)) return Number(s.replace(/\./g, ''));
  if (/^\d+(?:,\d+)?$/.test(s)) return Number(s.replace(',', '.'));
  if (/^\d+\.\d+$/.test(s)) return Number(s);
  return null;
}
const lgrSep = function (b) { return String(b).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
function lgrFmt(x) {
  if (typeof x === 'bigint') return lgrSep(x.toString());
  if (Number.isInteger(x)) return lgrSep(String(x));
  return String(Math.round(x * 10000) / 10000).replace('.', ',');
}
const lgrGcd = function (a, b) { a = BigInt(a); b = BigInt(b); while (b) { const t = a % b; a = b; b = t; } return a < 0n ? -a : a; };
function lgrFrac(a, b) { a = BigInt(a); b = BigInt(b); const g = lgrGcd(a, b) || 1n; return [a / g, b / g]; }
function lgrFracTxt(a, b) {
  const f = lgrFrac(a, b);
  const dec = Number(a) / Number(b);
  const pct = Math.round(dec * 10000) / 100;
  return '**' + (f[1] === 1n ? f[0].toString() : f[0] + '/' + f[1]) + '** (' + String(Math.round(dec * 10000) / 10000).replace('.', ',') + ' ou ' + String(pct).replace('.', ',') + '%)';
}
function lgrFat(n) { let r = 1n; for (let i = 2n; i <= BigInt(n); i++) r *= i; return r; }
function lgrArr(n, k) { let r = 1n; for (let i = 0; i < k; i++) r *= BigInt(n - i); return r; }
function lgrComb(n, k) { if (k < 0 || k > n) return 0n; k = Math.min(k, n - k); let r = 1n; for (let i = 1; i <= k; i++) r = r * BigInt(n - k + i) / BigInt(i); return r; }
const lgrInt = function (x, max) { return x !== null && Number.isInteger(x) && x >= 0 && x <= max; };

// ------------------------------------------------------------------ 1) combinatória

const LGR_SUBST = '(?:pessoas|alunos|amigos|criancas|livros|objetos|carros|bandeiras|estudantes|candidatos|atletas|funcionarios|clientes|volumes|convidados|jogadores|professores|colegas|irmaos|filhos|pacientes|usuarios|servidores|tecnicos|psicologos|assistentes|familias|casais)';
const LGR_RESTRICAO_FILA = /(?:juntos|juntas|separad|ao lado|nao (?:podem|pode|fica|quer|querem|sentam)|sempre|primeiro|ultimo|extremidade|exceto|entre si|dois a dois|casais|somente|apenas|homens|mulheres|meninos|meninas|rapazes|mocas|vizinh|alternad|pelo menos|no minimo|no maximo|exatamente|obrigatori|presidente|vice|ficar|fiquem|ficando|antes de|depois de|entre)/;

function lgrFila(n) {
  const m = new RegExp('de quantas (?:maneiras|formas|modos) (?:diferentes |distintas )?(?:podem |podemos |pode |podera |poderiam )?(?:se )?(?:' + LGR_NUM + ' ' + LGR_SUBST + ')[^.?!]*').exec(n);
  if (!m) return null;
  const k = lgrN(m[1]);
  if (!lgrInt(k, 200) || k < 2) return null;
  if (!/(?:sentar|sentarem|organizar|organizarem|alinhar|alinharem|enfileirar|dispor|arrumar|colocar|ordenar|posicionar|arranjar|dispostos|dispostas|sentadas|sentados)/.test(n)) return null;
  const rest = n.slice(m.index);
  const par = /([a-z]+) e ([a-z]+) (?:ficam|fiquem|ficarem|sentam|sentem|devem ficar|querem ficar|desejam ficar|estao|estiverem) (?:sempre )?junt[oa]s?(?![a-z])/.exec(rest);
  const rest2 = par ? rest.replace(par[0], ' ') : rest;
  if (LGR_RESTRICAO_FILA.test(rest2.replace(/lado a lado/g, 'lado'))) return null;
  const circ = /mesa redonda|redonda|em roda|circular|circulo|ciranda|roda gigante|em volta/.test(rest);
  const mc = new RegExp(LGR_NUM + ' (?:cadeiras|poltronas|lugares|assentos|vagas)').exec(rest);
  if (par) {
    if (mc || k < 3) return null;
    const v = circ ? 2n * lgrFat(k - 2) : 2n * lgrFat(k - 1);
    return lgrR('### Permutação com um par sempre junto\n\nTrate ' + par[1].toUpperCase() + ' e ' + par[2].toUpperCase() + ' como **um bloco**: sobram ' + (k - 1) + ' elementos para ' + (circ ? 'a mesa redonda: (' + (k - 1) + ' − 1)! = ' + lgrFmt(lgrFat(k - 2)) : 'a fila: ' + (k - 1) + '! = ' + lgrFmt(lgrFat(k - 1))) + '. Dentro do bloco os dois trocam de lugar: × 2.\n\n**' + lgrFmt(v) + '** maneiras.', 'logica-combinatoria');
  }
  if (circ) {
    if (mc) return null;
    return lgrR('### Permutação circular\n\nNuma mesa redonda só importa a posição **relativa**: fixa-se uma pessoa e as outras ' + (k - 1) + ' se arranjam em volta.\n\n(' + k + ' − 1)! = ' + lgrFmt(lgrFat(k - 1)) + '\n\n**Resposta: ' + lgrFmt(lgrFat(k - 1)) + ' maneiras** (considerando rotações iguais como a mesma disposição).', 'logica-combinatoria');
  }
  if (mc) {
    const c = lgrN(mc[1]);
    if (!lgrInt(c, 200) || c < k) return null;
    if (c > k) return lgrR('### Arranjo\n\n' + k + ' pessoas em ' + c + ' lugares, com a ordem importando: A(' + c + ',' + k + ') = ' + c + '!/(' + (c - k) + ')! = **' + lgrFmt(lgrArr(c, k)) + '** maneiras.', 'logica-combinatoria');
  } else if (!/(?:fila|lado a lado|prateleira|banco|linha|fileira|fotografia|foto|ordem|ordenar|alinhar|enfileirar|dispor|sequencia)/.test(rest)) return null;
  return lgrR('### Permutação simples\n\nO primeiro lugar tem ' + k + ' escolhas, o segundo ' + (k - 1) + ', e assim por diante: ' + k + '! = ' + (k <= 8 ? Array.from({ length: k }, function (_, i) { return k - i; }).join(' × ') + ' = ' : '') + '**' + lgrFmt(lgrFat(k)) + '** maneiras.', 'logica-combinatoria');
}

function lgrContaAnagramas(letras) {
  const f = {}; letras.forEach(function (c) { f[c] = (f[c] || 0) + 1; });
  let t = lgrFat(letras.length); Object.keys(f).forEach(function (c) { t /= lgrFat(f[c]); });
  return { total: t, freq: f };
}
function lgrAnagramas(n) {
  const m = /anagramas?[^?"]{0,45}?palavra\s+["'(]*([a-z]{2,20})["')]*/.exec(n) || /anagramas?\s+d[aeo]s?\s+["'(]*([a-z]{2,20})["')]*/.exec(n) || /letras\s+(?:d[ao]\s+)?palavra\s+["'(]*([a-z]{2,20})["')]*[^?]*?(?:palavras|anagramas|permutac|formad)/.exec(n) || /(?:palavras|permutac\w*)[^?]{0,60}?letras\s+(?:d[ao]\s+)?(?:palavra\s+)?["'(]*([a-z]{2,20})["')]*/.exec(n);
  if (!m || /^(?:da|de|do|com|palavra|tem|possui|e|a|o)$/.test(m[1])) return null;
  const pal = m[1];
  const quals = [];
  let resto = n.replace(m[0], ' ');
  const reQ = /(?:que\s+)?(comecam|iniciam|terminam|acabam)\s+(?:com|em|por)\s+(?:a\s+)?(?:letra\s+)?(vogal|consoante|[a-z])(?![a-z])/g; let q;
  while ((q = reQ.exec(resto))) quals.push({ ini: /^(?:comecam|iniciam)$/.test(q[1]), v: q[2] });
  resto = resto.replace(reQ, ' ');
  if (/(?:juntas?|juntos|lado a lado|vogais|consoantes|alfabetica|dicionario|posicao|\d+\s*[ºo°]|primeiro|ultimo|nao (?:comecam|terminam)|pelo menos|sem repet)/.test(resto)) return null;
  if (quals.length > 1) return null;
  const letras = pal.split('');
  const base = lgrContaAnagramas(letras);
  const dist = Object.keys(base.freq);
  let txt = '### Anagramas de ' + pal.toUpperCase() + '\n\n';
  const rep = dist.filter(function (c) { return base.freq[c] > 1; });
  if (!quals.length) {
    txt += letras.length + ' letras' + (rep.length ? ', com repetição (' + rep.map(function (c) { return c.toUpperCase() + ' ×' + base.freq[c]; }).join(', ') + '): divide-se pelo fatorial de cada repetição.' : ', todas diferentes.') + '\n\n';
    txt += letras.length + '!' + rep.map(function (c) { return ' / ' + base.freq[c] + '!'; }).join('') + ' = **' + lgrFmt(base.total) + '** anagramas.';
    txt += '\n\nAnagrama aqui é qualquer arrumação das letras, mesmo sem sentido.';
    return lgrR(txt, 'logica-combinatoria');
  }
  const q1 = quals[0];
  const conj = q1.v === 'vogal' ? dist.filter(function (c) { return 'aeiou'.indexOf(c) >= 0; }) : q1.v === 'consoante' ? dist.filter(function (c) { return 'aeiou'.indexOf(c) < 0; }) : dist.filter(function (c) { return c === q1.v; });
  let soma = 0n; const partes = [];
  conj.forEach(function (c) {
    const sobra = letras.slice(); sobra.splice(sobra.indexOf(c), 1);
    const r = lgrContaAnagramas(sobra).total; soma += r; partes.push(c.toUpperCase() + ': ' + lgrFmt(r));
  });
  txt += 'Quando o anagrama ' + (q1.ini ? 'começa' : 'termina') + ' com ' + (q1.v === 'vogal' || q1.v === 'consoante' ? 'uma ' + q1.v : 'a letra ' + q1.v.toUpperCase()) + ', fixa-se a letra nesse lugar e arrumam-se as outras ' + (letras.length - 1) + '.\n\n';
  if (!conj.length) txt += 'Essa palavra não tem ' + (q1.v === 'vogal' || q1.v === 'consoante' ? q1.v : 'a letra ' + q1.v.toUpperCase()) + ': **0** anagramas.';
  else txt += (conj.length > 1 ? partes.join('; ') + '\n\nSoma: ' : '') + '**' + lgrFmt(soma) + '** anagramas.';
  return lgrR(txt, 'logica-combinatoria');
}

const LGR_GRUPOS = '(?:comissoes|comissao|equipes|equipe|grupos|grupo|duplas|dupla|trios|trio|comites|bancas|times|delegacoes|combinacoes|subconjuntos|misturas)';
const LGR_RESTRICAO_COMB = /(?:pelo menos|ao menos|no minimo|no maximo|exatamente|nao pode|nao podem|obrigatori|inclu|sempre|homens|mulheres|rapazes|mocas|meninos|meninas|casais?|medicos|engenheiros|psicologos e|brasileiros|estrangeiros|duas? (?:mulheres|homens)|juntos|separad|ficar|fiquem|participa|participar|\bou\b)/;
function lgrComissao(n) {
  let m = new RegExp('\\b' + LGR_GRUPOS + '\\b[^0-9?]{0,30}?\\bde ' + LGR_NUM + '\\b[^0-9?]{0,60}?\\b(?:com|entre|dentre|de um total de|de um grupo de|de uma turma de|de|em)\\s+' + LGR_NUM + '\\b').exec(n);
  let k, t;
  const md = new RegExp('quant(?:as|os)\\s+(duplas|trios)\\b[^0-9?]{0,40}?\\b(?:com|entre|dentre|de um grupo de|de)\\s+' + LGR_NUM + '\\b').exec(n);
  if (md) { k = md[1] === 'duplas' ? 2 : 3; t = lgrN(md[2]); } else if (m) { k = lgrN(m[1]); t = lgrN(m[2]); } else {
    m = new RegExp('(?:escolher|selecionar|sortear|formar|convidar|eleger|escolhermos|escolhidos|sorteados)\\s+' + LGR_NUM + '\\b[^0-9?]{0,40}?(?:dentre|entre|de um grupo de|de uma turma de|de um total de|de)\\s+' + LGR_NUM + '\\b').exec(n);
    if (!m || !/de quantas (?:maneiras|formas|modos)|quantos (?:grupos|modos)|quantas (?:escolhas|possibilidades)/.test(n)) return null;
    k = lgrN(m[1]); t = lgrN(m[2]);
  }
  if (!lgrInt(k, 400) || !lgrInt(t, 400) || k < 1 || k > t) return null;
  if (LGR_RESTRICAO_COMB.test(n)) return null;
  const semOrdem = /sem (?:importar|considerar|levar em conta) a ordem|ordem nao importa|nao importa a ordem/.test(n);
  const cargos = ['presidente', 'vice', 'tesoureiro', 'tesoureira', 'secretario', 'secretaria', 'podio', 'cargos', 'funcoes diferentes', 'lugares', '1o lugar', 'primeiro lugar'].filter(function (w) { return n.indexOf(w) >= 0; });
  if (!semOrdem && cargos.length) {
    return lgrR('### Arranjo (a ordem importa)\n\nCom cargos ou posições diferentes, trocar quem fica em cada um muda o resultado: A(' + t + ',' + k + ') = ' + t + '!/(' + (t - k) + ')! = **' + lgrFmt(lgrArr(t, k)) + '**.', 'logica-combinatoria');
  }
  const c = lgrComb(t, k);
  return lgrR('### Combinação (a ordem não importa)\n\nEscolher ' + k + ' entre ' + t + ' quando só interessa **quem** entra: C(' + t + ',' + k + ') = ' + t + '!/(' + k + '! · ' + (t - k) + '!) = **' + lgrFmt(c) + '**.' + (k !== 1 ? '\n\n> Considerei que a ordem de escolha não importa (comissão, equipe, grupo). Se houver cargos diferentes, o resultado é outro: A(' + t + ',' + k + ') = ' + lgrFmt(lgrArr(t, k)) + '.' : ''), 'logica-combinatoria');
}

function lgrAlgarismos(n) {
  let m = new RegExp('quantos numeros (?:naturais |inteiros )?(?:de|com) ' + LGR_NUM + ' algarismos?( distintos| diferentes| sem repeticao| sem repetir)?').exec(n);
  if (m) {
    const k = lgrN(m[1]);
    if (!lgrInt(k, 30) || k < 1) return null;
    if (/(?:par|impar|multiplo|divisiv|maior|menor|comec|termin|primo|soma|contenha|contem|ao menos|pelo menos|palindrom|capicua|\bzero\b|\bpossam)/.test(n.replace(m[0], ' ').replace(/(?:que )?podem ser formados|existem|ha|tem/g, ' '))) return null;
    if (m[2]) {
      if (k > 10) return lgrR('### Números de ' + k + ' algarismos distintos\n\nComo só há 10 algarismos (0 a 9), não existe número com mais de 10 algarismos todos diferentes: **0**.', 'logica-combinatoria');
      const v = k === 1 ? 9n : 9n * lgrArr(9, k - 1);
      return lgrR('### Números de ' + k + ' algarismos distintos\n\nO primeiro algarismo não pode ser 0: 9 escolhas. Os outros ' + (k - 1) + ', sem repetir: ' + (k > 1 ? Array.from({ length: k - 1 }, function (_, i) { return 9 - i; }).join(' × ') : '—') + '.\n\n9' + (k > 1 ? ' × ' + Array.from({ length: k - 1 }, function (_, i) { return 9 - i; }).join(' × ') : '') + ' = **' + lgrFmt(v) + '**.', 'logica-combinatoria');
    }
    const v = 9n * 10n ** BigInt(k - 1);
    return lgrR('### Números de ' + k + ' algarismos\n\nPrimeiro algarismo: 9 escolhas (1 a 9); cada um dos outros ' + (k - 1) + ': 10 escolhas.\n\n9 × 10^' + (k - 1) + ' = **' + lgrFmt(v) + '**.', 'logica-combinatoria');
  }
  m = new RegExp('senhas? de ' + LGR_NUM + ' (digitos|letras|algarismos)( distintos| distintas| diferentes| sem repeticao| sem repetir)?').exec(n);
  if (m && /quantas senhas|quantas (?:sao|existem|podem)/.test(n)) {
    const k = lgrN(m[1]);
    if (!lgrInt(k, 30) || k < 1) return null;
    if (/(?:pelo menos|ao menos|comec|termin|\bpar\b|impar|maiuscul|minuscul|alfanumeric|simbolo|\be (?:letras|numeros|digitos)|letras e|numeros e|nao (?:pode|podem)|primeir|ultim)/.test(n.replace(m[0], ' '))) return null;
    const base = m[2] === 'letras' ? 26 : 10;
    if (m[3]) {
      if (k > base) return lgrR('### Senhas sem repetição\n\nSó há ' + base + ' símbolos e a senha pede ' + k + ' sem repetir: **0**.', 'logica-combinatoria');
      return lgrR('### Senhas de ' + k + ' ' + m[2] + ' sem repetição\n\nA(' + base + ',' + k + ') = ' + Array.from({ length: k }, function (_, i) { return base - i; }).join(' × ') + ' = **' + lgrFmt(lgrArr(base, k)) + '**.', 'logica-combinatoria');
    }
    return lgrR('### Senhas de ' + k + ' ' + m[2] + ' (com repetição permitida)\n\n' + base + '^' + k + ' = **' + lgrFmt(BigInt(base) ** BigInt(k)) + '**.\n\n> Se a senha não puder repetir símbolo, diga "sem repetição": o resultado muda.', 'logica-combinatoria');
  }
  return null;
}

// ------------------------------------------------------------------ 2) probabilidade

const LGR_COR = { verm: 'vermelha', azul: 'azul', verd: 'verde', bran: 'branca', pret: 'preta', amar: 'amarela', lara: 'laranja', roxa: 'roxa', rosa: 'rosa', marr: 'marrom', cinz: 'cinza' };
function lgrProb(n) {
  if (!/probabilidade|chance/.test(n)) return null;
  if (/(?:condicional|dado que|sabendo que|given|pelo menos duas|independente|uniao|interseccao|\bou\b.*\bou\b)/.test(n)) return null;
  // dois dados
  if (/(?:dois dados|2 dados|um par de dados|dois dados honestos)/.test(n)) {
    const f = function (p) { let c = 0; for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) if (p(a, b)) c++; return c; };
    let c = null, desc = '';
    let m;
    if ((m = new RegExp('soma[^0-9?]{0,25}?(maior ou igual a|menor ou igual a|maior que|menor que|igual a|seja|for|=|de)?\\s*' + LGR_NUM).exec(n))) {
      const s = lgrN(m[2]); if (!lgrInt(s, 12)) return null;
      const op = m[1] || '';
      if (/maior ou igual/.test(op)) { c = f(function (a, b) { return a + b >= s; }); desc = 'soma ≥ ' + s; }
      else if (/menor ou igual/.test(op)) { c = f(function (a, b) { return a + b <= s; }); desc = 'soma ≤ ' + s; }
      else if (/maior/.test(op)) { c = f(function (a, b) { return a + b > s; }); desc = 'soma > ' + s; }
      else if (/menor/.test(op)) { c = f(function (a, b) { return a + b < s; }); desc = 'soma < ' + s; }
      else { c = f(function (a, b) { return a + b === s; }); desc = 'soma = ' + s; }
    } else if (/(?:numeros iguais|mesmo numero|faces iguais|dois numeros iguais|numeros? repetidos?|dupla)/.test(n)) { c = f(function (a, b) { return a === b; }); desc = 'os dois números iguais'; }
    else return null;
    return lgrR('### Dois dados\n\nEspaço amostral: 6 × 6 = 36 resultados igualmente prováveis. Favoráveis (' + desc + '): ' + c + '.\n\nProbabilidade = ' + c + '/36 = ' + lgrFracTxt(c, 36) + '.', 'logica-probabilidade');
  }
  // um dado
  if (/(?:^|\s)(?:um|1) dado(?!s)/.test(n) || /\bdado\b/.test(n) && !/dados/.test(n)) {
    const preds = [];
    let m;
    if (/\b(?:numero |face )?par\b/.test(n)) preds.push(['par', function (x) { return x % 2 === 0; }]);
    if (/\bimpar\b/.test(n)) preds.push(['ímpar', function (x) { return x % 2 === 1; }]);
    if (/\bprimo\b/.test(n)) preds.push(['primo', function (x) { return [2, 3, 5].indexOf(x) >= 0; }]);
    if ((m = new RegExp('maior ou igual a ' + LGR_NUM).exec(n))) { const k = lgrN(m[1]); preds.push(['≥ ' + k, function (x) { return x >= k; }]); }
    else if ((m = new RegExp('menor ou igual a ' + LGR_NUM).exec(n))) { const k = lgrN(m[1]); preds.push(['≤ ' + k, function (x) { return x <= k; }]); }
    else if ((m = new RegExp('maior que ' + LGR_NUM).exec(n))) { const k = lgrN(m[1]); preds.push(['> ' + k, function (x) { return x > k; }]); }
    else if ((m = new RegExp('menor que ' + LGR_NUM).exec(n))) { const k = lgrN(m[1]); preds.push(['< ' + k, function (x) { return x < k; }]); }
    if ((m = new RegExp('multiplo de ' + LGR_NUM).exec(n))) { const k = lgrN(m[1]); if (k) preds.push(['múltiplo de ' + k, function (x) { return x % k === 0; }]); }
    if (!preds.length && (m = new RegExp('(?:sair|obter|tirar|cair|dar|aparecer|ser)\\s+(?:o\\s+)?(?:numero|face)\\s+' + LGR_NUM).exec(n))) { const k = lgrN(m[1]); preds.push(['= ' + k, function (x) { return x === k; }]); }
    if (preds.length !== 1) return null;
    const lst = [1, 2, 3, 4, 5, 6].filter(preds[0][1]);
    return lgrR('### Um dado\n\nEspaço amostral: {1, 2, 3, 4, 5, 6} (6 faces igualmente prováveis). Favoráveis (' + preds[0][0] + '): {' + (lst.join(', ') || '—') + '}, ou seja, ' + lst.length + '.\n\nProbabilidade = ' + lst.length + '/6 = ' + lgrFracTxt(lst.length, 6) + '.', 'logica-probabilidade');
  }
  // moedas
  if (/moedas?/.test(n)) {
    const mn = new RegExp(LGR_NUM + ' (?:lancamentos|vezes|moedas)').exec(n);
    const t = mn ? lgrN(mn[1]) : (/\bduas moedas\b/.test(n) ? 2 : null);
    if (!lgrInt(t, 60) || t < 1) return null;
    let m;
    const total = 2n ** BigInt(t);
    if ((m = /pelo menos (?:uma|1) (cara|coroa)/.exec(n))) return lgrR('### ' + t + ' lançamentos de moeda\n\nO contrário de "pelo menos uma ' + m[1] + '" é "nenhuma ' + m[1] + '" (todas as outras): 1 caso entre ' + lgrFmt(total) + '.\n\nProbabilidade = 1 − 1/' + lgrFmt(total) + ' = ' + lgrFracTxt(total - 1n, total) + '.', 'logica-probabilidade');
    if ((m = new RegExp('exatamente ' + LGR_NUM + ' (caras?|coroas?)').exec(n))) { const k = lgrN(m[1]); if (!lgrInt(k, t)) return null; const c = lgrComb(t, k); return lgrR('### ' + t + ' lançamentos de moeda\n\nEspaço amostral: 2^' + t + ' = ' + lgrFmt(total) + '. Favoráveis: escolher em quais ' + k + ' lançamentos sai ' + m[2].replace(/s$/, '') + ': C(' + t + ',' + k + ') = ' + lgrFmt(c) + '.\n\nProbabilidade = ' + lgrFracTxt(c, total) + '.', 'logica-probabilidade'); }
    if (/(?:todas|todos|so|apenas|somente)[^?]{0,20}(?:caras?|coroas?)|(?:caras?|coroas?) (?:seguidas|em todos)/.test(n)) return lgrR('### ' + t + ' lançamentos de moeda\n\nSó 1 resultado favorável entre 2^' + t + ' = ' + lgrFmt(total) + '.\n\nProbabilidade = ' + lgrFracTxt(1n, total) + '.', 'logica-probabilidade');
    return null;
  }
  // urna
  if (/\burna|caixa|saco|sacola|bolas?/.test(n)) {
    const re = /(\d+)\s+(?:bolas?\s+|bolinhas?\s+)?(vermelh\w*|azu\w*|verde\w*|branc\w*|pret\w*|amarel\w*|laranja\w*|roxa\w*|rosa\w*|marrom|marrons|cinza\w*)/g;
    const cores = {}; let m, total = 0, nc = 0;
    while ((m = re.exec(n))) { const ch = m[2].slice(0, 4); if (cores[ch] === undefined) { cores[ch] = 0; nc++; } cores[ch] += Number(m[1]); total += Number(m[1]); }
    if (nc < 2 || total < 2 || total > 1000) return null;
    const idx = n.indexOf('probabilidade'); const q = idx >= 0 ? n.slice(idx) : n.slice(n.lastIndexOf('?') > 0 ? 0 : 0);
    const alvo = Object.keys(cores).filter(function (ch) { return new RegExp('(?:ser|seja|sair|saia|sejam|saiam|ambas|todas|todos|retirar|retirada|tirar|pegar|sortear|sorteada|extrair|escolher)[^?]{0,25}\\b' + ch).test(q); });
    if (alvo.length !== 1) return null;
    const a = cores[alvo[0]];
    const nome = LGR_COR[alvo[0]] || alvo[0];
    const duas = /duas bolas|2 bolas|duas retiradas|retirar duas|retiram duas|retirando duas|sorteadas duas|ambas|as duas/.test(n);
    if (!duas) {
      if (/(?:duas|tres|quatro|2|3|4) (?:bolas|retiradas)|retiradas|retiradas? sucessiv/.test(n)) return null;
      return lgrR('### Urna: uma retirada\n\n' + total + ' bolas no total, ' + a + ' da cor pedida.\n\nProbabilidade = ' + a + '/' + total + ' = ' + lgrFracTxt(a, total) + '.', 'logica-probabilidade');
    }
    const sem = /sem reposicao|sem devolver|nao (?:e |sao )?devolvid|nao devolv|de uma (?:so )?vez|simultaneamente|ao mesmo tempo|de uma so vez/.test(n);
    const com = /com reposicao|devolvid|devolve|repondo|repoe/.test(n) && !sem;
    if (sem === com) return null;
    if (sem) { if (a < 2) return lgrR('### Urna: duas retiradas sem reposição\n\nHá menos de 2 bolas dessa cor: probabilidade **0**.', 'logica-probabilidade'); return lgrR('### Urna: duas retiradas sem reposição\n\nPrimeira ' + nome + ': ' + a + '/' + total + '. Como não volta, a segunda ' + nome + ': ' + (a - 1) + '/' + (total - 1) + '.\n\nProbabilidade = ' + a + '/' + total + ' × ' + (a - 1) + '/' + (total - 1) + ' = ' + lgrFracTxt(a * (a - 1), total * (total - 1)) + '.', 'logica-probabilidade'); }
    return lgrR('### Urna: duas retiradas com reposição\n\nCada retirada é independente: ' + a + '/' + total + ' × ' + a + '/' + total + ' = ' + lgrFracTxt(a * a, total * total) + '.', 'logica-probabilidade');
  }
  return null;
}

// ------------------------------------------------------------------ 3) equações de cabeça

function lgrEquacoes(n) {
  let m;
  if ((m = new RegExp('soma de dois numeros (?:e|eh|igual a|vale)? ?' + LGR_NUM + '\\b[^?]*?diferenca (?:entre eles |deles )?(?:e|eh|igual a|vale)? ?' + LGR_NUM).exec(n))) {
    const s = lgrN(m[1]), d = lgrN(m[2]);
    if (s === null || d === null || d > s) return null;
    return lgrR('### Soma e diferença\n\nSe x + y = ' + lgrFmt(s) + ' e x − y = ' + lgrFmt(d) + ', somando as duas: 2x = ' + lgrFmt(s + d) + '.\n\nx = **' + lgrFmt((s + d) / 2) + '** e y = **' + lgrFmt((s - d) / 2) + '**.\n\nConferência: ' + lgrFmt((s + d) / 2) + ' + ' + lgrFmt((s - d) / 2) + ' = ' + lgrFmt(s) + '; ' + lgrFmt((s + d) / 2) + ' − ' + lgrFmt((s - d) / 2) + ' = ' + lgrFmt(d) + '.', 'logica-equacao');
  }
  // idades: A tem o dobro da idade de B; juntos somam S
  if ((m = new RegExp('([a-z]+) tem (?:o (dobro|triplo|quadruplo|quintuplo)|(\\d+) vezes|(metade)) (?:a |o |da |de |do )?(?:idade |anos )?(?:d[eoa] )?([a-z]+)[^?]*?(?:juntos|juntas|somam|soma das idades|ao todo|total|em conjunto)[^0-9?]*?(\\d+)\\s*anos?').exec(n)) || (m = new RegExp('([a-z]+) tem (?:o (dobro|triplo|quadruplo|quintuplo)|(\\d+) vezes|(metade)) (?:a |o |da |de |do )?(?:idade |anos )?(?:d[eoa] )?([a-z]+)[^?]*?\\b(?:juntos|juntas|somam|ao todo|total|soma das idades|soma)\\b[^0-9?]*?(\\d+)').exec(n))) {
    const mapa = { dobro: 2, triplo: 3, quadruplo: 4, quintuplo: 5 };
    const k = m[4] ? 0.5 : (m[2] ? mapa[m[2]] : Number(m[3]));
    const S = Number(m[6]);
    if (!k || !isFinite(S) || m[1] === m[5] || /^(?:que|eles|elas|ela|ele)$/.test(m[1] + '|' + m[5])) return null;
    const B = S / (1 + k), A = k * B;
    if (!(B > 0)) return null;
    const lbl = function (s) { return s.charAt(0).toUpperCase() + s.slice(1); };
    return lgrR('### Idades\n\n' + lbl(m[1]) + ' = ' + (m[4] ? 'metade de ' : k + ' × ') + lbl(m[5]) + '. Juntas: ' + lbl(m[5]) + ' + ' + (m[4] ? 'metade' : k + ' × ' + lbl(m[5])) + ' = ' + lgrFmt(1 + k) + ' partes = ' + S + '.\n\n1 parte = ' + S + '/' + lgrFmt(1 + k) + ' = ' + lgrFmt(B) + '.\n\n**' + lbl(m[5]) + ': ' + lgrFmt(B) + ' anos; ' + lbl(m[1]) + ': ' + lgrFmt(A) + ' anos.**' + (Number.isInteger(A) && Number.isInteger(B) ? '' : '\n\n> As idades não deram inteiras: confira o enunciado.'), 'logica-equacao');
  }
  // pai e filho: hoje k vezes; daqui a a anos, m vezes
  if ((m = /(?:o |a )?([a-z]+) tem (?:(\d+) vezes|o (dobro|triplo|quadruplo)) (?:a |da |de )?(?:idade )?(?:d[oae] )?([a-z]+)[^?]*?(?:daqui a|dentro de|em) (\d+) anos?[^?]*?(?:tera|sera|terao|serao|tem|vai ter)\s+(?:o |a )?(?:(\d+) vezes|(dobro|triplo|quadruplo))/.exec(n))) {
    const mp = { dobro: 2, triplo: 3, quadruplo: 4 };
    const k = m[2] ? Number(m[2]) : mp[m[3]], a = Number(m[5]), mm = m[6] ? Number(m[6]) : mp[m[7]];
    if (k <= mm || !isFinite(a) || a <= 0 || mm < 1) return null;
    const f = a * (mm - 1) / (k - mm);
    if (!(f > 0)) return null;
    const lbl = function (s) { return s.charAt(0).toUpperCase() + s.slice(1); };
    return lgrR('### Idades hoje e depois\n\nChame ' + m[4] + ' de x. Hoje ' + m[1] + ' tem ' + k + 'x. Daqui a ' + a + ' anos: ' + k + 'x + ' + a + ' = ' + mm + ' · (x + ' + a + ').\n\n' + k + 'x + ' + a + ' = ' + mm + 'x + ' + (mm * a) + ' → ' + (k - mm === 1 ? '' : (k - mm)) + 'x = ' + (mm * a - a) + ' → x = ' + lgrFmt(f) + '.\n\n**' + lbl(m[4]) + ': ' + lgrFmt(f) + ' anos; ' + lbl(m[1]) + ': ' + lgrFmt(k * f) + ' anos.**\n\nConferência: daqui a ' + a + ' anos, ' + lgrFmt(k * f + a) + ' = ' + mm + ' × ' + lgrFmt(f + a) + '.' + (Number.isInteger(f) ? '' : '\n\n> Idade não inteira: confira o enunciado.'), 'logica-equacao');
  }
  // tijolo
  if ((m = new RegExp('pesa ' + LGR_NUM + ' ?(kg|quilos?|quilogramas?|g|gramas?)? ?mais (?:meio|metade|1/2)(?: d[eoa])? ([a-z]+)').exec(n))) {
    const x = lgrN(m[1]); if (x === null || x <= 0) return null;
    const un = m[2] || '';
    return lgrR('### O objeto que pesa "' + lgrFmt(x) + (un ? ' ' + un : '') + ' mais meio dele mesmo"\n\nPeso = ' + lgrFmt(x) + ' + (1/2) · peso. Então a outra metade do peso vale ' + lgrFmt(x) + ': peso = 2 × ' + lgrFmt(x) + ' = **' + lgrFmt(2 * x) + (un ? ' ' + un : '') + '**.\n\nConferência: ' + lgrFmt(x) + ' + ' + lgrFmt(x) + ' = ' + lgrFmt(2 * x) + '.', 'logica-equacao');
  }
  // taco e bola
  if ((m = new RegExp('([a-z]+) e (?:uma?|o|a) ([a-z]+) custam?\\s*(?:juntos?|juntas?|ao todo|no total)?\\s*(?:r\\$)?\\s*' + LGR_NUM + '[^?]*?(?:o|a|um|uma) ([a-z]+) custa\\s*(?:r\\$)?\\s*' + LGR_NUM + '\\s*(?:reais?)?\\s*a mais (?:do )?que (?:o|a)?\\s*([a-z]+)').exec(n))) {
    const S = lgrN(m[3]), D = lgrN(m[5]);
    const nomes = [m[1], m[2]];
    if (S === null || D === null || D >= S || nomes.indexOf(m[4]) < 0 || nomes.indexOf(m[6]) < 0 || m[4] === m[6]) return null;
    const menor = (S - D) / 2, maior = menor + D;
    const f2 = function (x) { return 'R$ ' + (Math.round(x * 100) / 100).toFixed(2).replace('.', ','); };
    return lgrR('### Preço dos dois itens\n\nChame ' + m[6] + ' de x. Então ' + m[4] + ' = x + ' + f2(D) + '. Juntos: x + (x + ' + f2(D) + ') = ' + f2(S) + ' → 2x = ' + f2(S - D) + ' → x = ' + f2(menor) + '.\n\n**' + m[6] + ': ' + f2(menor) + '; ' + m[4] + ': ' + f2(maior) + '.**\n\nConferência: ' + f2(menor) + ' + ' + f2(maior) + ' = ' + f2(S) + ' e ' + f2(maior) + ' − ' + f2(menor) + ' = ' + f2(D) + '.\n\n> Armadilha comum: responder ' + f2(S - D) + ' para o mais barato. Aí a diferença seria ' + f2(S - 2 * (S - D)) + '... confira sempre pela diferença.', 'logica-equacao');
  }
  return null;
}

// ------------------------------------------------------------------ 4) taxas

const LGR_UN = { h: 60, hora: 60, horas: 60, min: 1, minuto: 1, minutos: 1, dia: 1440, dias: 1440 };
function lgrDuracao(minutos) {
  const t = Math.round(minutos * 1000) / 1000;
  const h = Math.floor(t / 60), mi = t - h * 60;
  const mm = Math.round(mi * 100) / 100;
  if (t < 60) return lgrFmt(t) + ' min';
  if (!mm) return h + ' h';
  return h + ' h ' + lgrFmt(mm) + ' min (' + lgrFmt(Math.round(t / 60 * 10000) / 10000) + ' h)';
}
function lgrTorneiras(n) {
  if (!/(?:juntas?|juntos|ao mesmo tempo|simultaneamente|em conjunto|abert[oa]s?|trabalhando|funcionando)/.test(n) || !/(?:quanto tempo|em quantas|quantas horas|quantos minutos|quantos dias|levam|leva|demora)/.test(n)) return null;
  const frases = n.split(/[.;?!]/).filter(Boolean);
  const itens = [];
  const NEG = /(?:esvazia|esvaziar|ralo|vazamento|escoa|escoar|vazar|dreno)/, POS = /(?:enche|encher|enchem|abastece|completa|faz|fazem|pinta|pintam|constroi|constroem|realiza|realizam|limpa|limpam|produz|produzem|digita|digitam|lava|lavam|descarrega|descarregam|monta|montam|escreve|escrevem|corta|cortam|termina|terminam|sozinh)/;
  for (const f of frases) {
    const ts = [...f.matchAll(new RegExp('\\bem ' + LGR_NUM + ' ?(horas?|h|minutos?|min|dias?)\\b', 'g'))];
    let ant = 0, sinalAnt = 0;
    for (let i = 0; i < ts.length; i++) {
      const seg = f.slice(ant, ts[i].index);
      const v = lgrN(ts[i][1]); if (v === null || v <= 0) return null;
      const sinal = NEG.test(seg) ? -1 : (POS.test(seg) ? 1 : (sinalAnt || (NEG.test(f) ? -1 : (POS.test(f) ? 1 : 0))));
      ant = ts[i].index + ts[i][0].length; sinalAnt = sinal;
      if (!sinal) continue;
      itens.push({ s: sinal, t: v * LGR_UN[ts[i][2]] });
    }
  }
  if (itens.length < 2 || itens.length > 4) return null;
  const pos = itens.filter(function (i) { return i.s > 0; });
  if (!pos.length) return null;
  const taxa = itens.reduce(function (a, i) { return a + i.s / i.t; }, 0);
  if (!(taxa > 0)) return lgrR('### Trabalho em conjunto\n\nQuem esvazia é mais rápido que quem enche: o tanque **nunca** enche (a taxa líquida é zero ou negativa).', 'logica-taxas');
  const T = 1 / taxa;
  const um = Math.min.apply(null, itens.map(function (i) { return i.t; }));
  const un = um >= 1440 ? 'dias' : (um >= 60 ? 'horas' : 'minutos');
  const f = un === 'dias' ? 1440 : (un === 'horas' ? 60 : 1);
  const partes = itens.map(function (i) { return (i.s < 0 ? '−' : '+') + ' 1/' + lgrFmt(i.t / f); });
  return lgrR('### Trabalho em conjunto\n\nCada um faz, por ' + (un === 'dias' ? 'dia' : un === 'horas' ? 'hora' : 'minuto') + ', uma fração do todo: ' + itens.map(function (i) { return '1/' + lgrFmt(i.t / f); }).join(', ') + (itens.some(function (i) { return i.s < 0; }) ? ' (quem esvazia entra com sinal negativo)' : '') + '.\n\nJuntos: ' + partes.join(' ').replace(/^\+ /, '') + ' = ' + lgrFmt(Math.round(taxa * f * 1e6) / 1e6) + ' do todo por ' + (un === 'dias' ? 'dia' : un === 'horas' ? 'hora' : 'minuto') + '.\n\nTempo = 1 ÷ ' + lgrFmt(Math.round(taxa * f * 1e6) / 1e6) + ' = **' + lgrDuracao(T) + '**.', 'logica-taxas');
}

function lgrMaquinas(n) {
  if (!/(?:quanto tempo|quantos dias|quantas horas|quantos minutos|em quanto tempo)/.test(n)) return null;
  const m5 = new RegExp('(?:se )?' + LGR_NUM + ' (?:maquinas?|operarios?|pedreiros?|homens|pessoas|funcionarios|trabalhadores|costureiras?|impressoras?|torneiras?|bombas?|pintores?|tecnicos?|assistentes?) [a-z ]{0,25}? ' + LGR_NUM + ' [a-z]+ em ' + LGR_NUM + ' (?:minutos?|horas?|dias?|segundos?|semanas?)[^?]*?(?:quanto tempo|quantos dias|quantas horas|quantos minutos|em quanto tempo)[^0-9?]*?' + LGR_NUM + ' (?:maquinas?|operarios?|pedreiros?|homens|pessoas|funcionarios|trabalhadores|costureiras?|impressoras?|torneiras?|bombas?|pintores?|tecnicos?|assistentes?)[^0-9?]*?' + LGR_NUM + ' [a-z]+').exec(n);
  if (m5) {
    const w1 = lgrN(m5[1]), u1 = lgrN(m5[2]), t1 = lgrN(m5[3]), w2 = lgrN(m5[4]), u2 = lgrN(m5[5]);
    if ([w1, u1, t1, w2, u2].some(function (x) { return x === null || x <= 0; })) return null;
    const t2 = t1 * (u2 / u1) * (w1 / w2);
    const un = (/(?:em \S+ )(minutos?|horas?|dias?|segundos?|semanas?)/.exec(n.slice(m5.index)) || [0, ''])[1];
    return lgrR('### Regra de três composta\n\nCada trabalhador faz, por ' + un.replace(/s$/, '') + ', ' + lgrFmt(u1) + '/(' + lgrFmt(w1) + ' × ' + lgrFmt(t1) + ') = ' + lgrFmt(Math.round(u1 / (w1 * t1) * 1e6) / 1e6) + ' unidade.\n\nPara ' + lgrFmt(u2) + ' unidades com ' + lgrFmt(w2) + ': tempo = ' + lgrFmt(t1) + ' × (' + lgrFmt(u2) + '/' + lgrFmt(u1) + ') × (' + lgrFmt(w1) + '/' + lgrFmt(w2) + ') = **' + lgrFmt(Math.round(t2 * 1e6) / 1e6) + ' ' + un + '**.\n\n> Considerei que todos trabalham no mesmo ritmo e que mais gente não atrapalha.', 'logica-taxas');
  }
  const m3 = new RegExp('(?:se )?' + LGR_NUM + ' (?:operarios?|pedreiros?|homens|pessoas|funcionarios|trabalhadores|pintores?|maquinas?) (?:fazem|constroem|pintam|levam|terminam|concluem|limpam|montam|cavam|produzem|realizam|fazem|completam)[^0-9?]{0,40}? em ' + LGR_NUM + ' (dias?|horas?|minutos?|semanas?)[^?]*?(?:quanto tempo|quantos dias|quantas horas|quantos minutos|em quanto tempo)[^0-9?]*?' + LGR_NUM + ' (?:operarios?|pedreiros?|homens|pessoas|funcionarios|trabalhadores|pintores?|maquinas?)').exec(n);
  if (m3) {
    const w1 = lgrN(m3[1]), t1 = lgrN(m3[2]), w2 = lgrN(m3[4]);
    if ([w1, t1, w2].some(function (x) { return x === null || x <= 0; })) return null;
    const t2 = t1 * w1 / w2;
    return lgrR('### Regra de três inversa\n\nMais gente, menos tempo: o produto "pessoas × tempo" é o mesmo (' + lgrFmt(w1) + ' × ' + lgrFmt(t1) + ' = ' + lgrFmt(w1 * t1) + ').\n\nCom ' + lgrFmt(w2) + ': tempo = ' + lgrFmt(w1 * t1) + '/' + lgrFmt(w2) + ' = **' + lgrFmt(Math.round(t2 * 1e6) / 1e6) + ' ' + m3[3] + '**.\n\n> Considerei o mesmo ritmo para todos e a mesma tarefa.', 'logica-taxas');
  }
  return null;
}

function lgrTrem(n) {
  const m = new RegExp('trem de ' + LGR_NUM + ' ?m(?:etros)?\\b[^?]*?(?:atravessa|passa por|cruza|passa sobre|percorre)[^0-9?]*?(?:ponte|tunel|plataforma|estacao)[^0-9?]*?' + LGR_NUM + ' ?m(?:etros)?\\b[^?]*?(?:velocidade de |a )' + LGR_NUM + ' ?(km/h|m/s|km por hora|metros por segundo)').exec(n);
  if (!m || !/(?:quanto tempo|quantos segundos|em quanto)/.test(n)) return null;
  const L1 = lgrN(m[1]), L2 = lgrN(m[2]), v = lgrN(m[3]);
  if ([L1, L2, v].some(function (x) { return x === null || x <= 0; })) return null;
  const kmh = /km/.test(m[4]);
  const ms = kmh ? v / 3.6 : v;
  const t = (L1 + L2) / ms;
  return lgrR('### Trem atravessando uma ponte\n\nO trem termina de atravessar quando o **fim** dele sai da ponte: ele anda o comprimento da ponte mais o próprio comprimento.\n\nDistância = ' + lgrFmt(L2) + ' + ' + lgrFmt(L1) + ' = ' + lgrFmt(L1 + L2) + ' m.' + (kmh ? '\n\nVelocidade: ' + lgrFmt(v) + ' km/h ÷ 3,6 = ' + lgrFmt(Math.round(ms * 10000) / 10000) + ' m/s.' : '') + '\n\nTempo = ' + lgrFmt(L1 + L2) + ' ÷ ' + lgrFmt(Math.round(ms * 10000) / 10000) + ' = **' + lgrFmt(Math.round(t * 1000) / 1000) + ' s**.', 'logica-taxas');
}

function lgrVelMedia(n) {
  if (!/velocidade media/.test(n) || !/(?:ida e volta|na volta|de volta|volta)/.test(n)) return null;
  const vs = [...n.matchAll(new RegExp(LGR_NUM + ' ?(?:km/h|km por hora)', 'g'))].map(function (x) { return lgrN(x[1]); });
  if (vs.length !== 2 || vs.some(function (x) { return !(x > 0); })) return null;
  if (/(?:metade do tempo|mesmo tempo|metade do percurso e|durante)/.test(n) && !/mesma distancia|mesmo percurso|mesmo caminho/.test(n)) return null;
  const h = 2 * vs[0] * vs[1] / (vs[0] + vs[1]);
  return lgrR('### Velocidade média de ida e volta\n\nNa mesma distância, a média é **harmônica**, não aritmética: o carro passa mais tempo na velocidade menor.\n\nVm = 2 · v₁ · v₂ / (v₁ + v₂) = 2 × ' + lgrFmt(vs[0]) + ' × ' + lgrFmt(vs[1]) + ' / (' + lgrFmt(vs[0]) + ' + ' + lgrFmt(vs[1]) + ') = **' + lgrFmt(Math.round(h * 10000) / 10000) + ' km/h**.\n\n> A média simples (' + lgrFmt((vs[0] + vs[1]) / 2) + ') seria a armadilha.', 'logica-taxas');
}

function lgrDobra(n) {
  if (!/(?:dobra|dobram|duplica|duplicam)/.test(n) || !/a cada|todo|todos os|por (?:dia|hora|minuto)/.test(n)) return null;
  const m = new RegExp('(?:em|leva|levam|demora|demoram|precisa de|ocupa em|cobre em)\\s+' + LGR_NUM + ' (dias|horas|minutos|semanas|meses|anos)[^?]*?(?:cobr|encher|enche|ocup|complet|tomar|toma|invad)').exec(n) || new RegExp('(?:cobr|encher|enche|ocup|complet|invad)\\w*[^?]*?(?:em|ao fim de|depois de)\\s+' + LGR_NUM + ' (dias|horas|minutos|semanas|meses|anos)').exec(n);
  if (!m) return null;
  const N = lgrN(m[1]);
  if (!lgrInt(N, 1000) || N < 2) return null;
  let f = null, desc = '';
  if (/metade/.test(n)) { f = 1; desc = 'metade'; } else if (/(?:um quarto|1\/4)/.test(n)) { f = 2; desc = 'um quarto'; } else if (/(?:um oitavo|1\/8)/.test(n)) { f = 3; desc = 'um oitavo'; } else return null;
  if (f >= N) return null;
  return lgrR('### Crescimento que dobra\n\nSe a área dobra a cada período, o dia anterior ao fim tem **a metade** do tamanho final.\n\nCobre tudo em ' + N + ' ' + m[2] + '; então cobre ' + desc + ' em **' + (N - f) + ' ' + m[2] + '**' + (f > 1 ? ' (' + f + ' períodos antes, porque cada período volta à metade)' : ' (1 período antes)') + '.\n\n> Armadilha comum: responder ' + lgrFmt(N / 2) + ' (metade do tempo).', 'logica-taxas');
}

function lgrMmc(n) {
  const re = new RegExp('a cada ' + LGR_NUM + ' (minutos?|horas?|dias?|semanas?|meses|segundos?)', 'g');
  const as = [...n.matchAll(re)];
  if (as.length < 2 || as.length > 4) return null;
  if (!/(?:novamente|de novo|juntos|ao mesmo tempo|coincid|se encontr|simultane|voltam a|proxima vez|primeira vez)/.test(n) || !/(?:quando|quanto tempo|quantos|em quanto|depois de)/.test(n)) return null;
  const un = as[0][2].replace(/s$/, '').replace(/^mese$/, 'mes');
  if (!as.every(function (x) { return x[2].replace(/s$/, '') === as[0][2].replace(/s$/, ''); })) return null;
  const vs = as.map(function (x) { return lgrN(x[1]); });
  if (vs.some(function (x) { return !Number.isInteger(x) || x < 1 || x > 100000; })) return null;
  const g = function (a, b) { return b ? g(b, a % b) : a; };
  const mmc = vs.reduce(function (a, b) { return a / g(a, b) * b; });
  return lgrR('### Encontros que se repetem (MMC)\n\nOs eventos coincidem no primeiro múltiplo comum: **MMC(' + vs.join(', ') + ') = ' + lgrFmt(mmc) + '**.\n\nSerão **' + lgrFmt(mmc) + ' ' + as[0][2] + '** depois do primeiro encontro.' + (as[0][2].startsWith('minuto') && mmc >= 60 ? ' (' + lgrDuracao(mmc) + ')' : ''), 'logica-taxas');
}

// ------------------------------------------------------------------ 5) contagem em figura, divisores, potências

function lgrTabuleiro(n) {
  const m = /quantos (quadrados|retangulos)(?: diferentes| distintos)?[^?]{0,50}?(tabuleiro|grade|quadriculado|malha)/.exec(n);
  if (!m || /triangulo/.test(n)) return null;
  let a, b;
  const mm = /(\d+)\s*(?:x|por)\s*(\d+)/.exec(n);
  if (mm) { a = Number(mm[1]); b = Number(mm[2]); } else if (/xadrez|damas/.test(n)) { a = 8; b = 8; } else return null;
  if (!lgrInt(a, 300) || !lgrInt(b, 300) || a < 1 || b < 1) return null;
  if (m[1] === 'quadrados') {
    let t = 0n; const termos = [];
    for (let k = 1; k <= Math.min(a, b); k++) { const q = BigInt((a - k + 1) * (b - k + 1)); t += q; termos.push(k + '×' + k + ': ' + (a - k + 1) + '·' + (b - k + 1) + ' = ' + q); }
    return lgrR('### Quadrados em uma grade ' + a + '×' + b + '\n\nPara cada lado k, o quadrado k×k pode ocupar (' + a + ' − k + 1) × (' + b + ' − k + 1) posições.\n\n' + (termos.length <= 10 ? termos.join('\n') + '\n\n' : '') + 'Total = **' + lgrFmt(t) + '** quadrados' + (a === b ? ' (soma dos quadrados 1² + 2² + … + ' + a + '²)' : '') + '.\n\n> Contei quadrados de todos os tamanhos, não só as casinhas.', 'logica-contagem-figura');
  }
  const t = lgrComb(a + 1, 2) * lgrComb(b + 1, 2);
  return lgrR('### Retângulos em uma grade ' + a + '×' + b + '\n\nUm retângulo fica definido por 2 das ' + (a + 1) + ' linhas verticais e 2 das ' + (b + 1) + ' horizontais: C(' + (a + 1) + ',2) × C(' + (b + 1) + ',2) = ' + lgrFmt(lgrComb(a + 1, 2)) + ' × ' + lgrFmt(lgrComb(b + 1, 2)) + ' = **' + lgrFmt(t) + '** retângulos (os quadrados também são retângulos).', 'logica-contagem-figura');
}

function lgrDivisores(n) {
  const m = /quantos divisores (?:positivos |naturais |inteiros positivos )?(?:tem|possui|ha em|existem em|de)\s+(?:o numero\s+)?(\d{1,15})\b/.exec(n);
  if (!m) return null;
  let x = Number(m[1]); if (!(x >= 1) || x > 1e12) return null;
  const orig = x, fs = [];
  for (let p = 2; p * p <= x; p++) { let e = 0; while (x % p === 0) { x /= p; e++; } if (e) fs.push([p, e]); }
  if (x > 1) fs.push([x, 1]);
  const tot = fs.reduce(function (a, f) { return a * (f[1] + 1); }, 1);
  return lgrR('### Divisores de ' + lgrFmt(orig) + '\n\nFatoração: ' + (fs.length ? fs.map(function (f) { return f[1] > 1 ? f[0] + '^' + f[1] : String(f[0]); }).join(' × ') : '1') + '.\n\nCada expoente e conta (e + 1) escolhas: ' + (fs.length ? fs.map(function (f) { return '(' + f[1] + ' + 1)'; }).join(' × ') : '1') + ' = **' + tot + '** divisores positivos' + (orig === 1 ? '.' : (tot === 2 ? ' (é primo).' : '.')), 'logica-contagem-figura');
}

function lgrModPow(b, e, m) { let r = 1n; b %= m; while (e > 0n) { if (e & 1n) r = r * b % m; b = b * b % m; e >>= 1n; } return r; }
function lgrPotencia(n) {
  let m = /(?:resto d[aeo] divisao d[eo]|resto de)\s*(\d{1,6})\s*(?:\^|\*\*|elevado a)\s*(\d{1,9})\s*(?:por|dividido por|\/|:|na base)\s*(\d{1,9})\b/.exec(n) || /(\d{1,6})\s*(?:\^|\*\*)\s*(\d{1,9})\s*(?:mod|%)\s*(\d{1,9})\b/.exec(n);
  let desc;
  if (m) desc = 'resto de ' + m[1] + '^' + m[2] + ' por ' + m[3];
  else if ((m = /(dois )?ultimos? algarismos? d[eoa]s?\s*(\d{1,6})\s*(?:\^|\*\*|elevado a)\s*(\d{1,9})/.exec(n))) { m = [m[0], m[2], m[3], m[1] ? '100' : '10']; desc = (m[3] === '100' ? 'dois últimos algarismos' : 'último algarismo') + ' de ' + m[1] + '^' + m[2]; }
  else return null;
  const a = BigInt(m[1]), e = BigInt(m[2]), mod = BigInt(m[3]);
  if (mod < 2n) return null;
  const r = lgrModPow(a, e, mod);
  const seq = []; let cur = 1n; const vistos = {}; let ciclo = null;
  for (let k = 1; k <= 60; k++) { cur = cur * a % mod; const key = cur.toString(); if (vistos[key] !== undefined) { ciclo = { ini: vistos[key], len: k - vistos[key] }; break; } vistos[key] = k; seq.push(key); }
  let t = '### ' + desc.charAt(0).toUpperCase() + desc.slice(1) + '\n\n';
  t += 'Potências de ' + m[1] + ' módulo ' + m[3] + ': ' + seq.slice(0, 12).join(', ') + (seq.length > 12 ? ', …' : '') + '.\n\n';
  if (ciclo) t += (ciclo.ini === 1 ? 'O padrão se repete a cada **' + ciclo.len + '** potências' : 'A partir da potência ' + ciclo.ini + ', o padrão se repete a cada **' + ciclo.len + '**') + '; o expoente ' + m[2] + ' cai na posição ' + (ciclo.ini === 1 ? ((Number(e - 1n) % ciclo.len) + 1) : (Number(e) < ciclo.ini ? Number(e) : ciclo.ini + ((Number(e) - ciclo.ini) % ciclo.len))) + ' do ciclo.\n\n';
  t += 'Resultado: **' + r + '**.\n\n(Conferido por exponenciação modular exata.)';
  return lgrR(t, 'logica-potencia');
}

// ------------------------------------------------------------------ entrada

export function lgrAjudaTexto() {
  return 'Raciocínio lógico de concurso no aparelho, sem IA:\n- "Quantos anagramas tem a palavra ARARA?", "De quantas maneiras 5 pessoas podem sentar em fila?", "Quantas comissões de 3 pessoas com 8 pessoas?"\n- "Qual a probabilidade de sair soma 7 em dois dados?", "pelo menos uma cara em 4 lançamentos"\n- "Torneira enche em 6 h e outra em 3 h: juntas?", "3 máquinas fazem 3 peças em 3 min; 100 máquinas, 100 peças?"\n- "Tijolo pesa 1 kg mais meio tijolo", idades, "quantos quadrados em um tabuleiro 8x8?", "resto de 2^100 por 7", "quantos divisores tem 360?"';
}

export function lgrResponder(texto) {
  const orig = String(texto == null ? '' : texto).trim();
  if (!orig || orig.length > 1500) return null;
  const n = lgcSA(orig).replace(/[“”«»]/g, '"').replace(/\s+/g, ' ');
  const fs = [lgrAnagramas, lgrFila, lgrComissao, lgrAlgarismos, lgrProb, lgrEquacoes, lgrTorneiras, lgrMaquinas, lgrTrem, lgrVelMedia, lgrDobra, lgrMmc, lgrTabuleiro, lgrDivisores, lgrPotencia];
  for (const f of fs) { let r = null; try { r = f(n); } catch (e) { r = null; } if (r) return r; }
  return null;
}
