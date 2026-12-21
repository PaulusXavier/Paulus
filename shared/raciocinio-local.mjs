// Raciocínio no aparelho (v0.104.0): sem IA, sem rede, sem gravar nada. FONTE ÚNICA: navegador (via build) e testes. Prefixo "rcl"/"RCL".
//
//   raciocinioLocalResponder(texto, { hoje, ultimaConta, ultimoNumero, calcular }) -> { texto, analise, avisos, conta? } ou null
//
// Cobre o que o chat deixava cair na IA (ou, sem rede, em trechos de norma sem relação):
//   1. Estatística de uma lista:  "desvio padrão de 2, 4, 4, 4, 5, 5, 7, 9", variância, amplitude, moda, coeficiente de variação (populacional E amostral, com a conta passo a passo)
//   2. Silogismo com letras ou palavras: "se todo A é B e todo B é C, todo A é C?" (Barbara, Celarent, Darii, Ferio) e o que NÃO se segue
//   3. Idades:                    "o pai tem 40 anos e o filho 10, em quantos anos o pai terá o dobro da idade do filho?"
//   4. Móveis que se encontram ou se alcançam: "dois trens partem de cidades a 300 km, a 60 e 90 km/h, quando se encontram?"
//   5. Etiquetas trocadas (3 caixas): o raciocínio por eliminação
//   6. Hora e dia de hoje (relógio do aparelho)
//   7. Seguimento de conta: depois de "15% de 480", "e 20%?" refaz a mesma conta com a taxa nova (precisa de calcular(texto) do chamador)
//   8. Seguimento sobre o resultado: "e o dobro disso?", "e a metade?", "e mais 10%", "e vezes 3"
// Cada resposta mostra a conta e diz o que conferiu; na dúvida o módulo devolve null e o pedido segue o fluxo normal.

const rclNorm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const rclFmt = (n, casas) => { if (!Number.isFinite(n)) return ''; const c = casas == null ? 4 : casas; return (Math.round(n * Math.pow(10, c)) / Math.pow(10, c)).toLocaleString('pt-BR', { maximumFractionDigits: c }); };
const RCL_AVISO = 'Resposta feita neste aparelho, sem IA e sem rede; a conta está no texto para você conferir.';
const rclResp = (texto, analise) => ({ texto: texto, analise: analise, avisos: [RCL_AVISO] });

// ------------------------------------------------------------------ 1. estatística de uma lista
function rclNumeros(s) {
  const m = String(s).match(/-?\d+(?:\.\d{3})*(?:,\d+)?|-?\d+(?:\.\d+)?/g) || [];
  return m.map((x) => (/,/.test(x) ? Number(x.replace(/\./g, '').replace(',', '.')) : /^-?\d{1,3}(\.\d{3})+$/.test(x) ? Number(x.replace(/\./g, '')) : Number(x))).filter(Number.isFinite);
}
const RCL_STAT = /\b(desvio(?: |-)?padrao|variancia|amplitude|coeficiente de variacao|cv|moda)\b/;
function rclEstatistica(texto) {
  const n = rclNorm(texto);
  const k = RCL_STAT.exec(n);
  if (!k || /\b(?:o que e|o que significa|como calcular|como se calcula|formula|explique|explica|diferenca)\b/.test(n)) return null;
  const nums = rclNumeros(texto.replace(/(\d)\s+e\s+(\d)/g, '$1; $2'));
  if (nums.length < 3 || nums.length > 200) return null;
  const N = nums.length, soma = nums.reduce((a, b) => a + b, 0), media = soma / N;
  const ss = nums.reduce((a, b) => a + (b - media) * (b - media), 0);
  const vp = ss / N, va = ss / (N - 1), dp = Math.sqrt(vp), da = Math.sqrt(va);
  const ord = nums.slice().sort((a, b) => a - b);
  const lista = nums.map((x) => rclFmt(x)).join(', ');
  let t = '### ' + (k[1].startsWith('desvio') ? 'Desvio padrão' : k[1].startsWith('variancia') ? 'Variância' : k[1].startsWith('amplitude') ? 'Amplitude' : k[1] === 'moda' ? 'Moda' : 'Coeficiente de variação') + ' de ' + lista + '\n\n';
  if (k[1] === 'amplitude') {
    t += '**Amplitude** = maior − menor = ' + rclFmt(ord[N - 1]) + ' − ' + rclFmt(ord[0]) + ' = **' + rclFmt(ord[N - 1] - ord[0]) + '**';
    return rclResp(t, 'amplitude');
  }
  if (k[1] === 'moda') {
    const c = new Map(); nums.forEach((x) => c.set(x, (c.get(x) || 0) + 1));
    const mx = Math.max.apply(null, Array.from(c.values()));
    const modas = Array.from(c.entries()).filter((e) => e[1] === mx).map((e) => e[0]);
    t += mx === 1 ? 'Nenhum valor se repete: **não há moda** (conjunto amodal).' : '**Moda: ' + modas.map((x) => rclFmt(x)).join(' e ') + '** (aparece ' + mx + ' vezes)' + (modas.length > 1 ? '; o conjunto é multimodal.' : '.');
    return rclResp(t, 'moda');
  }
  t += '- n = ' + N + ' · soma = ' + rclFmt(soma) + ' · **média** = ' + rclFmt(soma) + ' ÷ ' + N + ' = ' + rclFmt(media) + '\n';
  t += '- soma dos quadrados dos desvios (Σ(x − média)²) = ' + rclFmt(ss) + '\n\n';
  if (/^variancia/.test(k[1])) t += '**Variância populacional** = ' + rclFmt(ss) + ' ÷ ' + N + ' = **' + rclFmt(vp) + '**\n**Variância amostral** = ' + rclFmt(ss) + ' ÷ ' + (N - 1) + ' = **' + rclFmt(va) + '**\n';
  else if (/^desvio/.test(k[1])) t += '**Desvio padrão populacional** = √(' + rclFmt(ss) + ' ÷ ' + N + ') = √' + rclFmt(vp) + ' = **' + rclFmt(dp) + '**\n**Desvio padrão amostral** = √(' + rclFmt(ss) + ' ÷ ' + (N - 1) + ') = √' + rclFmt(va) + ' = **' + rclFmt(da) + '**\n';
  else t += '**CV populacional** = ' + rclFmt(dp) + ' ÷ ' + rclFmt(media) + ' = **' + (media ? rclFmt(100 * dp / Math.abs(media), 2) + '%' : 'indefinido (média 0)') + '**\n**CV amostral** = ' + rclFmt(da) + ' ÷ ' + rclFmt(media) + ' = **' + (media ? rclFmt(100 * da / Math.abs(media), 2) + '%' : 'indefinido') + '**\n';
  t += '\n**Qual usar:** se os valores são TODOS os casos que interessam (a população), use o populacional (÷ n); se são uma amostra de um grupo maior, use o amostral (÷ n − 1), que é o padrão de SPSS, Excel (DESVPAD.A) e R (sd).';
  return rclResp(t, 'estatistica');
}

// ------------------------------------------------------------------ 2. silogismo
const RCL_TERMO = '([a-zà-ú][a-zà-ú0-9 ]{0,30}?)';
function rclPremissa(s) {
  const n = String(s).toLowerCase().replace(/\s+/g, ' ').replace(/^(?:se|dado que|suponha que|sabendo que|considere que)\s+/, '').replace(/^(?:ent[aã]o|logo|portanto)\s+/, '').replace(/[.?!]+$/, '').trim();
  const V = '(?:[eé]|s[aã]o)', ART = '(?:um |uma |uns |umas |os |as |o |a )?';
  const termo = (x) => { const v = x.trim(); return v.length === 1 ? v.toUpperCase() : v; };
  let m;
  if ((m = new RegExp('^(?:todos?|toda|todas|qualquer|cada)\\s+(?:os |as |o |a )?' + RCL_TERMO + '\\s+' + V + '\\s+' + ART + RCL_TERMO + '$').exec(n))) return { q: 'A', s: termo(m[1]), p: termo(m[2]) };
  if ((m = new RegExp('^(?:nenhum|nenhuma|nenhuns|nenhumas)\\s+(?:dos |das |de |os |as |o |a )?' + RCL_TERMO + '\\s+' + V + '\\s+' + ART + RCL_TERMO + '$').exec(n))) return { q: 'E', s: termo(m[1]), p: termo(m[2]) };
  if ((m = new RegExp('^(?:algum|alguma|alguns|algumas|existe|existem)\\s+(?:dos |das |de |os |as |o |a )?' + RCL_TERMO + '\\s+' + V + '\\s+' + ART + RCL_TERMO + '$').exec(n))) return { q: 'I', s: termo(m[1]), p: termo(m[2]) };
  return null;
}
const rclFrase = (q, s, p) => (q === 'A' ? 'Todo ' + s + ' é ' + p : q === 'E' ? 'Nenhum ' + s + ' é ' + p : q === 'I' ? 'Algum ' + s + ' é ' + p : 'Algum ' + s + ' não é ' + p);
function rclSilogismo(texto) {
  const orig = String(texto).replace(/\s+/g, ' ').trim();
  if (orig.length > 400 || !/\b(?:todo|toda|todos|todas|nenhum|nenhuma|algum|alguma|alguns|algumas)\b/i.test(orig)) return null;
  // separa em orações por "e", vírgula, ponto, "então", "logo"
  const partes = orig.split(/\s*(?:,|;|\.|\?|\be\b(?=\s+(?:todo|toda|todos|todas|nenhum|nenhuma|algum|alguma|alguns|algumas)\b)|\bent[aã]o\b|\blogo\b|\bportanto\b)\s*/i).map((x) => x.trim()).filter(Boolean);
  const ps = partes.map(rclPremissa);
  const val = ps.filter(Boolean);
  if (val.length !== 3 || ps.filter((x) => !x).length > 1) return null;
  const [p1, p2, c] = val;
  const comuns = (a, b) => [[a.s, b.s], [a.s, b.p], [a.p, b.s], [a.p, b.p]].some((x) => x[0] === x[1]);
  if (!comuns(p1, p2)) return null;
  // figura 1 (termo médio sujeito da maior e predicado da menor) e figura 2 (predicado nas duas)
  let der = null, nome = '', maior = null, menor = null, M = '';
  for (const [a, b] of [[p1, p2], [p2, p1]]) {
    if (a.s === b.p && a.s !== a.p && a.q !== 'I') {   // figura 1: a = M→P, b = S→M
      const P = a.p, S = b.s; M = a.s;
      if (a.q === 'A' && b.q === 'A') { der = { q: 'A', s: S, p: P }; nome = 'Barbara'; }
      else if (a.q === 'E' && b.q === 'A') { der = { q: 'E', s: S, p: P }; nome = 'Celarent'; }
      else if (a.q === 'A' && b.q === 'I') { der = { q: 'I', s: S, p: P }; nome = 'Darii'; }
      else if (a.q === 'E' && b.q === 'I') { der = { q: 'O', s: S, p: P }; nome = 'Ferio'; }
      if (der) { maior = a; menor = b; break; }
    }
    if (a.p === b.p && a.s !== b.s && a.q !== 'I' && b.q !== 'I' && a.q !== b.q) {   // figura 2: a = P→M, b = S→M, uma universal negativa
      const P = a.s, S = b.s; M = a.p;
      if (a.q === 'E' && b.q === 'A') { der = { q: 'E', s: S, p: P }; nome = 'Cesare'; }
      else if (a.q === 'A' && b.q === 'E') { der = { q: 'E', s: S, p: P }; nome = 'Camestres'; }
      if (der) { maior = a; menor = b; break; }
    }
  }
  if (!der) return null;
  const dado = rclFrase(c.q, c.s, c.p), certo = rclFrase(der.q, der.s, der.p);
  const mesma = c.q === der.q && ((c.s === der.s && c.p === der.p) || (der.q === 'E' && c.s === der.p && c.p === der.s));
  let t = '### Silogismo (' + nome + ')\n\n**Premissas:** ' + rclFrase(p1.q, p1.s, p1.p) + '; ' + rclFrase(p2.q, p2.s, p2.p) + '.\n\n';
  t += '**O que se conclui:** ' + certo + '.\n\n';
  if (mesma) t += '**Sua conclusão (' + dado + ') é válida:** ela decorre das premissas pelo termo médio "' + M + '".';
  else t += '**Sua conclusão (' + dado + ') NÃO se segue só dessas premissas.** O que as premissas garantem é: ' + certo + '. Inverter o sentido de um "todo" é um erro comum: "todo A é B" não permite concluir "todo B é A".';
  t += '\n\n_Validade é só de forma: o raciocínio vale mesmo que as premissas sejam falsas no mundo real._';
  return rclResp(t, 'silogismo');
}

// ------------------------------------------------------------------ 3. idades
const RCL_MULT = { dobro: 2, duplo: 2, triplo: 3, quadruplo: 4, quintuplo: 5 };
function rclIdades(texto) {
  const n = rclNorm(texto);
  const k = /\b(dobro|triplo|quadruplo|quintuplo)\b/.exec(n);
  if (!k || !/\b(?:em quantos anos|daqui a quantos anos|quantos anos (?:faltam|depois)|quando)\b/.test(n)) return null;
  let idades = Array.from(n.matchAll(/\b(\d{1,3})\s*anos?\b/g)).map((m) => Number(m[1]));
  if (idades.length < 2) idades = Array.from(n.matchAll(/\b(\d{1,3})\b/g)).map((m) => Number(m[1]));
  if (idades.length !== 2 && idades.length < 2) return null;
  if (idades.length > 2) idades = idades.slice(0, 2);
  const [a, b] = idades.slice(0, 2);
  const mais = Math.max(a, b), menos = Math.min(a, b), mult = RCL_MULT[k[1]];
  const x = (mais - mult * menos) / (mult - 1);
  let t = '### Idades: quando a maior será ' + (mult === 2 ? 'o dobro' : 'o ' + k[1]) + ' da menor\n\n';
  t += 'Seja x o número de anos a partir de hoje. As idades serão ' + rclFmt(mais) + ' + x e ' + rclFmt(menos) + ' + x, e a maior deve ser ' + mult + ' vezes a menor:\n\n';
  t += rclFmt(mais) + ' + x = ' + mult + ' × (' + rclFmt(menos) + ' + x)  →  ' + rclFmt(mais) + ' + x = ' + rclFmt(mult * menos) + ' + ' + mult + 'x  →  x = ' + rclFmt(mais - mult * menos) + ' ÷ ' + (mult - 1) + ' = **' + rclFmt(x) + '**\n\n';
  if (x > 0) t += '**Em ' + rclFmt(x) + (x === 1 ? ' ano' : ' anos') + '**: ' + rclFmt(mais + x) + ' e ' + rclFmt(menos + x) + ' (' + rclFmt(mais + x) + ' = ' + mult + ' × ' + rclFmt(menos + x) + '). Conferi.';
  else if (x === 0) t += '**Já é hoje**: ' + rclFmt(mais) + ' = ' + mult + ' × ' + rclFmt(menos) + '.';
  else t += '**Isso já passou:** aconteceu há ' + rclFmt(-x) + ' anos (idades ' + rclFmt(mais + x) + ' e ' + rclFmt(menos + x) + '). Daqui para frente a razão só diminui, então nunca mais volta a ser ' + mult + ' vezes.';
  return rclResp(t, 'idades');
}

// ------------------------------------------------------------------ 4. encontro / alcance
function rclEncontro(texto) {
  const n = rclNorm(texto);
  if (!/\b(?:encontr|alcanc|ultrapass)/.test(n)) return null;
  const dist = /(\d+(?:[.,]\d+)?)\s*(?:km|quilometros)\b(?!\s*\/|\s*por|\s*h)/.exec(n);
  const UN = '(?:km\\s*\\/\\s*h|km por hora|quilometros por hora|km h)';
  const par = new RegExp('(\\d+(?:[.,]\\d+)?)\\s*(?:e|ou|,)\\s*(\\d+(?:[.,]\\d+)?)\\s*' + UN).exec(n);
  const vels = par ? [Number(par[1].replace(',', '.')), Number(par[2].replace(',', '.'))] : Array.from(n.matchAll(new RegExp('(\\d+(?:[.,]\\d+)?)\\s*' + UN, 'g'))).map((m) => Number(m[1].replace(',', '.')));
  if (!dist || vels.length < 2) return null;
  const d = Number(dist[1].replace(',', '.')), v1 = vels[0], v2 = vels[1];
  const oposto = /\b(?:encontr|um ao encontro|sentidos? (?:opostos?|contrarios?)|um para o outro)/.test(n) && !/\bmesmo sentido\b/.test(n) && !/\balcanc|ultrapass/.test(n);
  const v = oposto ? v1 + v2 : Math.abs(v1 - v2);
  if (v <= 0) return null;
  const h = d / v, min = h * 60;
  let t = '### ' + (oposto ? 'Encontro (sentidos opostos)' : 'Alcance (mesmo sentido)') + '\n\n';
  t += 'Velocidade relativa = ' + rclFmt(v1) + (oposto ? ' + ' : ' − ') + rclFmt(v2) + (oposto ? '' : ' (em módulo)') + ' = ' + rclFmt(v) + ' km/h.\n\n';
  t += 'Tempo = distância ÷ velocidade relativa = ' + rclFmt(d) + ' ÷ ' + rclFmt(v) + ' = **' + rclFmt(h) + ' h**' + (Number.isInteger(h) ? '' : ' (≈ ' + rclFmt(Math.floor(min / 60)) + ' h ' + rclFmt(Math.round(min % 60), 0) + ' min)') + '.\n\n';
  t += 'Posição: o primeiro percorre ' + rclFmt(v1) + ' × ' + rclFmt(h) + ' = **' + rclFmt(v1 * h) + ' km**' + (oposto ? ' e o segundo ' + rclFmt(v2 * h) + ' km (somam ' + rclFmt(d) + ' km). Conferi.' : ' e o segundo, ' + rclFmt(v2 * h) + ' km; a diferença, ' + rclFmt(Math.abs(v1 * h - v2 * h)) + ' km, é a vantagem inicial (igual à distância dada). Conferi.');
  t += '\n\n_Pressupõe saída ao mesmo tempo e velocidades constantes. Se um sair antes, diga quanto antes._';
  return rclResp(t, 'encontro');
}

// ------------------------------------------------------------------ 5. etiquetas trocadas
function rclEtiquetas(texto) {
  const n = rclNorm(texto);
  if (!/\betiquet/.test(n) || !/\b(?:troc|errad|incorret)/.test(n) || !/\b(?:caixa|saco|pote|urna|frasco)s?\b/.test(n)) return null;
  return rclResp('### Etiquetas todas trocadas (3 caixas)\n\nDica que resolve: **TODAS as etiquetas estão erradas**. Digamos que as caixas rotuladas são "A", "B" e "A+B" (misto).\n\n1. Retire **uma peça da caixa rotulada "A+B"**. Como o rótulo está errado, ela não é mista: o que sair dela mostra o conteúdo REAL (digamos que saiu A).\n2. Então a caixa "A+B" é a **A**.\n3. A caixa rotulada "B" não pode ser B (rótulo errado) e A já foi achada, logo ela é a **mista**.\n4. Sobra a caixa rotulada "A", que é a **B**.\n\nUma retirada basta, e sempre da caixa rotulada com o misto. Se tivesse saído B, é só trocar os papéis de A e B.', 'etiquetas');
}

// ------------------------------------------------------------------ 6. hora e dia
const RCL_DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const RCL_MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
function rclHora(texto, hoje) {
  const n = rclNorm(texto).replace(/[?!.]+$/, '').replace(/^(?:por favor |paulus |pode me dizer |me diz |me diga |voce sabe |sabe |poderia me dizer )+/, '');
  const d = hoje instanceof Date ? hoje : new Date();
  const p2 = (x) => String(x).padStart(2, '0');
  const dia = RCL_DIAS[d.getDay()] + ', ' + d.getDate() + ' de ' + RCL_MESES[d.getMonth()] + ' de ' + d.getFullYear();
  if (/^(?:que |qual (?:e )?a |as )?horas? (?:sao|e|que sao)(?: agora| ai)?$|^(?:que )?horas? (?:sao )?(?:agora|certa|atual)$|^qual (?:e )?a hora (?:certa|atual|agora)$|^que horas sao(?: agora)?$|^horas?$/.test(n)) return rclResp('Agora são **' + p2(d.getHours()) + ':' + p2(d.getMinutes()) + '** (relógio deste aparelho), ' + dia + '.', 'hora');
  if (/^(?:que |qual (?:e )?(?:o )?)?dia (?:e |eh )?(?:hoje|agora)$|^qual (?:e )?a data (?:de )?hoje$|^data (?:de )?hoje$|^hoje e que dia$|^em que dia estamos$/.test(n)) return rclResp('Hoje é **' + dia + '**.', 'dia');
  return null;
}

// ------------------------------------------------------------------ 6b. quem sou eu / o que faço sem rede
function rclApresentacao(texto) {
  const n = rclNorm(texto).replace(/[?!.]+$/, '').replace(/^(?:oi|ola|e ai|paulus)[, ]+/, '');
  if (!/^(?:quem e voce|quem e vc|o que (?:voce|vc) (?:sabe )?faz(?:er)?|o que (?:voce|vc) sabe fazer|quem e voce e o que (?:voce|vc) sabe fazer|o que faz o paulus|o que o paulus (?:faz|sabe fazer)|(?:voce|vc) (?:funciona|trabalha) sem internet|tem como (?:voce|vc) (?:funcionar|trabalhar) sem (?:internet|rede)|como (?:voce|vc) (?:funciona|trabalha) sem (?:internet|rede))$/.test(n)) return null;
  return rclResp('### Paulus\n\nSou o copiloto dos apps do Paulo Xavier (Argo SUAS, Anona, Toth, Umbrella). Com IA e internet, converso e redijo sob medida; **sem internet e sem IA** continuo útil, tudo neste aparelho:\n\n- **Contas e datas:** porcentagem, juros, fração, equação, mmc, conversões, dias entre datas, prazo em dias úteis (com feriados de Boa Vista e Roraima), idade, IMC.\n- **Raciocínio:** lógica (silogismo, negação, quem mente, enigmas), sequências, problemas de idade, encontro de móveis, estatística de uma lista (desvio padrão, variância, moda).\n- **Tabelas:** criar tabela, lista de presença, frequência, calendário, orçamento, 5W2H; ajustar ("mais 5 linhas", "some a coluna Valor") e baixar em CSV ou Excel; gráficos e contagens de planilhas anexadas.\n- **Base de normas** (Bolsa Família, CadÚnico, SUAS, BPC): trechos e frases com a fonte, que você confere no texto oficial.\n- **Boa Vista:** unidades, bairros, rotas; também PDF, revisão de ortografia e psicologia (conceitos, avaliação).\n\nO que depende de interpretar o seu caso ou de redigir texto novo fica para quando a IA voltar. Dados de pessoas não saem do aparelho nas respostas locais.', 'apresentacao');
}

// ------------------------------------------------------------------ 7. seguimento de conta ("e 20%?")
function rclSeguimento(texto, o) {
  const n = rclNorm(texto).replace(/[?!.]+$/, '').trim();
  const m = /^(?:e|e se|e com|e de|e para|e pra|agora)\s+(?:for\s+|fosse\s+|seria\s+)?(\d+(?:[.,]\d+)?)\s*(?:%|por ?cento)$/.exec(n);
  if (!m || !o || !o.ultimaConta || typeof o.calcular !== 'function') return null;
  const taxa = m[1];
  const ant = String(o.ultimaConta);
  if (!/\d\s*(?:%|por ?cento)/i.test(ant)) return null;
  const novo = ant.replace(/(\d+(?:[.,]\d+)?)\s*(%|por ?cento)/i, taxa + '$2');
  if (novo === ant) return null;
  const r = o.calcular(novo);
  if (!r) return null;
  return { reescrita: novo, conta: r };
}

// ------------------------------------------------------------------ 8. seguimento sobre o último resultado ("e o dobro disso?", "e a metade?", "e mais 10%")
const RCL_DE = '(?: disso| dele| desse valor| desse resultado)?';
const RCL_N = '(\\d+(?:,\\d+)?)';
const rclRe = (s) => new RegExp('^(?:e )?' + s + '$');
const RCL_OPS = [
  [rclRe('(?:o )?dobro' + RCL_DE), (x) => [x * 2, rclFmt(x) + ' × 2']],
  [rclRe('(?:o )?triplo' + RCL_DE), (x) => [x * 3, rclFmt(x) + ' × 3']],
  [rclRe('(?:a )?metade' + RCL_DE), (x) => [x / 2, rclFmt(x) + ' ÷ 2']],
  [rclRe('(?:mais|somando) ' + RCL_N + ' ?(?:%|por ?cento)'), (x, a) => [x * (1 + a / 100), rclFmt(x) + ' + ' + rclFmt(a) + '%']],
  [rclRe('(?:menos|tirando) ' + RCL_N + ' ?(?:%|por ?cento)'), (x, a) => [x * (1 - a / 100), rclFmt(x) + ' − ' + rclFmt(a) + '%']],
  [rclRe('(?:mais|somando) ' + RCL_N), (x, a) => [x + a, rclFmt(x) + ' + ' + rclFmt(a)]],
  [rclRe('(?:menos|tirando) ' + RCL_N), (x, a) => [x - a, rclFmt(x) + ' − ' + rclFmt(a)]],
  [rclRe('(?:vezes|multiplicado por) ' + RCL_N), (x, a) => [x * a, rclFmt(x) + ' × ' + rclFmt(a)]],
  [rclRe('(?:dividido por|divido por) ' + RCL_N), (x, a) => (a ? [x / a, rclFmt(x) + ' ÷ ' + rclFmt(a)] : null)]
];
// Lê o número de um resultado de conta ("15% de 480 = 72"). Só a primeira linha, terminada em "= número" (com ou sem R$); com unidade ou data, devolve NaN.
export function raciocinioLocalNumero(texto) {
  const linha = String(texto || '').split('\n')[0];
  const m = /=\s*\**(?:R\$\s?)?(-?(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d+)?)\**\s*$/.exec(linha);
  return m ? Number(m[1].replace(/\./g, '').replace(',', '.')) : NaN;
}
function rclSobreResultado(texto, o) {
  if (!Number.isFinite(o.ultimoNumero)) return null;
  const n = rclNorm(texto).replace(/[?!.]+$/, '').trim();
  for (const [re, f] of RCL_OPS) {
    const m = re.exec(n);
    if (!m) continue;
    const r = f(o.ultimoNumero, m[1] ? Number(m[1].replace(',', '.')) : 0);
    return r ? { texto: r[1] + ' = ' + rclFmt(r[0]) } : null;
  }
  return null;
}

// ------------------------------------------------------------------ entrada
export function raciocinioLocalResponder(texto, opcoes) {
  const o = opcoes || {};
  const bruto = String(texto == null ? '' : texto).replace(/\s+/g, ' ').trim();
  if (!bruto || bruto.length > 600) return null;
  const rs = [rclHora, rclApresentacao, rclEtiquetas, rclEstatistica, rclIdades, rclEncontro, rclSilogismo];
  for (const f of rs) { let r = null; try { r = f(bruto, o.hoje); } catch (e) { r = null; } if (r) return r; }
  const u = rclSobreResultado(bruto, o);
  if (u) return Object.assign(rclResp('', 'seguimento'), { conta: u });
  let s = null; try { s = rclSeguimento(bruto, o); } catch (e) { s = null; }
  if (s) return Object.assign(rclResp('', 'seguimento'), { seguimento: s });
  return null;
}
