// Compreensão de palavras da língua portuguesa, no aparelho: sem IA, sem rede e sem gastar cota.
// Usa o dicionário pt-BR que o corretor já traz (vendor/spell/pt.dic e pt.aff, VERO/LibreOffice) e faz o caminho INVERSO
// das regras dele: de "fizeram" volta para "fazer", de "cidadãos" para "cidadão", de "perdi" para "perder".
//
//   ptCriarLexico(aff, dic) -> léxico
//     .origens(palavra)    [{ lema, verbo }]   de onde a palavra vem (vazio = o dicionário não conhece)
//     .conhece(palavra)    boolean
//     .corrigir(palavra)   [{ palavra, tipo: 'acento' | 'som' | 'letra' }]   só para o que ele não conhece
//     .entender(frase)     { frase (com as correções seguras), termos (palavras de origem), correcoes }
//   ptPedidoDePalavra(texto) -> { tipo: 'origem' | 'existe' | 'escrita', palavra } | null
//   ptResponderPalavra(pedido, lexico) -> { texto, avisos }
//
// O dicionário não traz definições nem sinônimos: "o que significa X?" continua com a base e a IA.

const PT_LETRAS = 'abcdefghijlmnopqrstuvxzáàâãéêíóôõúç';
const PT_SEM_EXPANSAO = new Set(('a o as os um uma uns umas de do da dos das em no na nos nas por para com sem sob sobre e ou mas que se ao aos ' +
  'qual quais como quem onde quando porque pelo pela pelos pelas seu sua seus suas meu minha ele ela eles elas eu voce nos isso essa esse este esta ' +
  'mais muito menos já ja nao não sim so só tambem também entre ate até pra pro pras pros tá ta tão tao né ne vc vcs pq tb tbm').split(' '));
// Trocas que soam igual (ou quase) em português: é o erro de quem escreve como se fala.
const PT_SONS = [['ss', 'ç'], ['ç', 'ss'], ['s', 'ç'], ['ç', 's'], ['c', 'ss'], ['ss', 'c'], ['s', 'c'], ['c', 's'], ['s', 'z'], ['z', 's'], ['x', 'ch'], ['ch', 'x'],
  ['g', 'j'], ['j', 'g'], ['x', 's'], ['s', 'x'], ['x', 'z'], ['s', 'ss'], ['ss', 's'], ['l', 'u'], ['u', 'l'], ['o', 'u'], ['u', 'o'],
  ['e', 'i'], ['i', 'e'], ['am', 'ão'], ['ão', 'am'], ['n', 'm'], ['m', 'n'], ['rr', 'r'], ['r', 'rr']];

const PT_COMUNS = new Set('ser ir estar ter haver poder vir ver dar fazer dizer querer saber trazer pôr ficar passar levar receber perder'.split(' '));

// O dicionário gera "ser" e "ir" a partir de lemas artificiais ("fui" viria de "for", "vou" de "vá"): a resposta certa é dada aqui.
const PT_SER_IR = (function () {
  const m = new Map();
  for (const [formas, lemas] of [
    ['fui foi fomos foram fora foras fôramos fosse fosses fôssemos fossem for fores formos forem foste fostes', ['ser', 'ir']],
    ['vou vais vai vamos ides vão vá vás vades', ['ir']]
  ]) for (const f of formas.split(' ')) m.set(f, lemas);
  return m;
})();

function ptMinusculas(s) { return String(s == null ? '' : s).toLocaleLowerCase('pt-BR').normalize('NFC'); }
function ptSemAcento(s) { return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
// Flags minúsculas do dicionário são as de conjugação verbal; maiúsculas e números, as de nomes.
function ptEhVerbo(lema, flags) { return /(?:[aeio]r|ôr)$/.test(lema) && /[a-wrt]/.test(flags); }

function ptLerRegras(aff) {
  const sufixos = new Map(), prefixos = new Map();
  for (const linha of String(aff).split('\n')) {
    if (linha.charCodeAt(1) !== 70 || linha.charCodeAt(2) !== 88) continue;      // só SFX e PFX
    const p = linha.trim().split(/\s+/);
    if (p.length < 5 || (p[0] !== 'SFX' && p[0] !== 'PFX')) continue;             // cabeçalho tem 4 campos
    const tira = p[2] === '0' ? '' : p[2];
    let poe = p[3].split('/')[0];
    if (poe === '0') poe = '';
    if (poe.indexOf('-') !== -1) continue;                                        // pronome colado ("-se"): separado pelo hífen
    const prefixo = p[0] === 'PFX';
    let cond = null;
    if (p[4] !== '.') { try { cond = new RegExp(prefixo ? '^(?:' + p[4] + ')' : '(?:' + p[4] + ')$'); } catch (e) { continue; } }
    const mapa = prefixo ? prefixos : sufixos;
    let lista = mapa.get(poe);
    if (!lista) mapa.set(poe, lista = []);
    lista.push({ flag: p[1], tira, cond });
  }
  return { sufixos, prefixos };
}

function ptLerPalavras(dic) {
  const m = new Map();
  for (const linha of String(dic).split('\n')) {
    const s = linha.trim();
    if (!s) continue;
    const i = s.indexOf('/');
    const lema = i < 0 ? s : s.slice(0, i);
    if (lema !== lema.toLowerCase()) continue;                                    // nomes próprios e siglas ficam de fora
    const flags = i < 0 ? '' : s.slice(i + 1).split(/\s/)[0];
    m.set(lema, (m.get(lema) || '') + flags);
  }
  return m;
}

export function ptCriarLexico(aff, dic, extras) {
  const { sufixos, prefixos } = ptLerRegras(aff);
  const palavras = ptLerPalavras(dic);
  for (const x of extras || []) { const k = ptMinusculas(x); if (k && !palavras.has(k)) palavras.set(k, ''); }

  function porSufixo(w, achados) {
    for (let i = 0; i <= w.length; i++) {                                         // 0: a forma inteira troca o lema ("fui" <- "ir")
      const lista = sufixos.get(w.slice(i));
      if (!lista) continue;
      const tronco = w.slice(0, i);
      for (const r of lista) {
        const lema = tronco + r.tira;
        const flags = palavras.get(lema);
        if (flags === undefined || flags.indexOf(r.flag) === -1 || (r.cond && !r.cond.test(lema))) continue;
        if (!achados.has(lema)) achados.set(lema, ptEhVerbo(lema, r.flag) && ptEhVerbo(lema, flags));
      }
    }
  }

  function origensSimples(w) {
    const supletivo = PT_SER_IR.get(w);
    if (supletivo) return supletivo.map(function (lema) { return { lema, verbo: true }; });
    const achados = new Map();
    const direto = palavras.get(w);
    if (direto !== undefined) achados.set(w, ptEhVerbo(w, direto));
    porSufixo(w, achados);
    if (!achados.size) {                                                          // só então tenta prefixo ("refizeram")
      for (const [poe, lista] of prefixos) {
        if (!poe || !w.startsWith(poe) || w.length - poe.length < 3) continue;
        for (const r of lista) {
          const base = r.tira + w.slice(poe.length);
          if (r.cond && !r.cond.test(base)) continue;
          const tentativas = new Map();
          if (palavras.has(base)) tentativas.set(base, ptEhVerbo(base, palavras.get(base)));
          porSufixo(base, tentativas);
          for (const [lema, verbo] of tentativas) if ((palavras.get(lema) || '').indexOf(r.flag) !== -1) achados.set(poe + lema.slice(r.tira.length), verbo);
        }
      }
    }
    // os verbos do dia a dia primeiro ("posso": poder antes de "possar")
    return Array.from(achados, function (par) { return { lema: par[0], verbo: par[1] }; })
      .sort(function (a, b) { return (PT_COMUNS.has(b.lema) ? 1 : 0) - (PT_COMUNS.has(a.lema) ? 1 : 0); });
  }

  function origens(palavra) {
    const w = ptMinusculas(palavra).trim();
    if (!w) return [];
    const inteira = origensSimples(w);
    if (inteira.length || w.indexOf('-') < 0) return inteira;
    const partes = w.split('-');                                                  // "encaminhá-lo", "mudou-se"
    if (!/^(?:me|te|se|lhe|lhes|nos|vos|o|a|os|as|lo|la|los|las|no|na|nas)$/.test(partes[partes.length - 1])) return [];
    const verbo = partes[0].replace(/á$/, 'ar').replace(/ê$/, 'er').replace(/ô$/, 'or');
    return origensSimples(verbo).filter(function (o) { return o.verbo; });
  }

  function conhece(palavra) { return origens(palavra).length > 0; }

  function corrigir(palavra, limite) {
    const w = ptMinusculas(palavra).trim();
    if (w.length < 3 || w.length > 30 || !/^\p{L}+$/u.test(w) || conhece(w)) return [];
    const max = limite || 4;
    const vistas = new Set([w]), saida = [];
    function tentar(c, tipo) {
      if (saida.length >= max || vistas.has(c)) return;
      vistas.add(c);
      if (conhece(c)) saida.push({ palavra: c, tipo });
    }
    // 1) falta ou sobra de acento e cedilha (até duas letras)
    const ACENTOS = { a: 'áâãà', e: 'éê', i: 'í', o: 'óôõ', u: 'ú', c: 'ç' };
    const nua = ptSemAcento(w);
    tentar(nua, 'acento');
    const uma = [];
    for (let i = 0; i < nua.length; i++) for (const a of ACENTOS[nua[i]] || '') uma.push(nua.slice(0, i) + a + nua.slice(i + 1));
    for (const c of uma) tentar(c, 'acento');
    for (const c of uma) for (let i = 0; i < c.length; i++) for (const a of ACENTOS[c[i]] || '') tentar(c.slice(0, i) + a + c.slice(i + 1), 'acento');
    // 2) troca de som parecido
    for (const [de, para] of PT_SONS) for (let i = w.indexOf(de); i >= 0; i = w.indexOf(de, i + 1)) tentar(w.slice(0, i) + para + w.slice(i + de.length), 'som');
    if (w[0] !== 'h') tentar('h' + w, 'som');
    // som trocado E sem acento ("asistencia" -> "assistência")
    for (const [de, para] of PT_SONS) for (let i = w.indexOf(de); i >= 0; i = w.indexOf(de, i + 1)) {
      const c = w.slice(0, i) + para + w.slice(i + de.length);
      for (let j = 0; j < c.length; j++) for (const a of ACENTOS[c[j]] || '') tentar(c.slice(0, j) + a + c.slice(j + 1), 'som');
    }
    // 3) uma letra trocada de lugar, a mais, a menos ou errada (a primeira letra é mantida)
    if (w.length >= 5) {
      for (let i = 1; i < w.length - 1; i++) tentar(w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2), 'letra');
      for (let i = 1; i < w.length; i++) tentar(w.slice(0, i) + w.slice(i + 1), 'letra');
      for (let i = 1; i <= w.length; i++) for (const l of PT_LETRAS) tentar(w.slice(0, i) + l + w.slice(i), 'letra');
      for (let i = 1; i < w.length; i++) for (const l of PT_LETRAS) tentar(w.slice(0, i) + l + w.slice(i + 1), 'letra');
    }
    return saida;
  }

  // Entre várias grafias possíveis só há escolha quando todas são a mesma palavra ("fiscaliza"/"fiscalizá") ou uma só é de verbo comum ("faço").
  function escolher(candidatas) {
    if (candidatas.length < 2) return candidatas[0] || null;
    const lidas = candidatas.map(function (c) { return { c, os: origens(c.palavra) }; });
    const comuns = lidas.filter(function (x) { return x.os.some(function (o) { return PT_COMUNS.has(o.lema); }); });
    if (comuns.length === 1) return comuns[0].c;
    const primeiro = lidas[0].os.map(function (o) { return o.lema; });
    return lidas.every(function (x) { return x.os.some(function (o) { return primeiro.indexOf(o.lema) !== -1; }); }) ? candidatas[0] : null;
  }

  // Lê a frase palavra por palavra. A correção só entra quando há escolha clara (acento, depois som; uma letra, só em palavra longa): nada de chute.
  function entender(frase) {
    const termos = [], correcoes = [];
    const vistos = new Set();
    let n = 0;
    const limpa = ptMinusculas(frase).replace(/\p{L}+(?:-\p{L}+)*/gu, function (w) {
      if (++n > 60 || w.length < 2 || PT_SEM_EXPANSAO.has(w)) return w;
      let os = origens(w), usada = w;
      if (!os.length && w.length >= 4) {
        const c = corrigir(w);
        const acento = c.filter(function (x) { return x.tipo === 'acento'; });
        const som = c.filter(function (x) { return x.tipo === 'som'; });
        const certa = escolher(acento.length ? acento : som.length ? som : w.length >= 8 ? c : []);
        if (certa) { usada = certa.palavra; correcoes.push({ de: w, para: usada }); os = origens(usada); }
      }
      for (const o of os.slice(0, 3)) if (o.lema !== w && !vistos.has(o.lema)) { vistos.add(o.lema); termos.push(o.lema); }
      return usada;
    });
    return { frase: limpa, termos, correcoes };
  }

  return { origens, conhece, corrigir, entender, tamanho: palavras.size };
}

// Perguntas sobre UMA palavra. Gatilhos estritos: "como se escreve um ofício?" não é daqui.
const PT_ALVO = '(?:(?:a )?palavra )?["“\'‘]?(\\p{L}+(?:-\\p{L}+)*)["”\'’]?';
const PT_PEDIDOS = [
  ['origem', new RegExp('^(?:(?:de )?(?:que|qual) verbo (?:vem|é)|qual (?:é )?(?:o infinitivo|o verbo|a origem gramatical|a forma de dicion[aá]rio) (?:de|da|do)) ' + PT_ALVO + '$', 'iu')],
  ['existe', new RegExp('^(?:existe a palavra ["“\'‘]?(\\p{L}+(?:-\\p{L}+)*)["”\'’]?|(?:a )?palavra ["“\'‘]?(\\p{L}+(?:-\\p{L}+)*)["”\'’]? existe)(?: (?:em|no) portugu[eê]s)?$', 'iu')],
  ['escrita', new RegExp('^(?:como (?:é que )?se escreve|qual (?:é )?(?:a grafia|o jeito certo de escrever)(?: de| da)?) ' + PT_ALVO + '$', 'iu')]
];

export function ptPedidoDePalavra(texto) {
  const t = String(texto == null ? '' : texto).replace(/\s+/g, ' ').trim().replace(/[?.!]+$/, '').trim();
  for (const [tipo, re] of PT_PEDIDOS) {
    const m = re.exec(t);
    if (m) return { tipo, palavra: m.slice(1).find(Boolean) };
  }
  return null;
}

export function ptResponderPalavra(pedido, lexico) {
  const w = ptMinusculas(pedido.palavra);
  const os = lexico.origens(w);
  const avisos = ['Conferido no dicionário de português (VERO/pt-BR) deste aparelho. Ele não traz definições nem sinônimos.'];
  if (!os.length) {
    const s = lexico.corrigir(w).map(function (x) { return x.palavra; });
    return { texto: 'Não encontrei “' + w + '” no dicionário.' + (s.length ? ' Você quis dizer: ' + s.join(', ') + '?' : ' Pode ser nome próprio, gíria, estrangeirismo ou erro de digitação.'), avisos };
  }
  const verbos = os.filter(function (o) { return o.verbo; }).map(function (o) { return o.lema; });
  const nomes = os.filter(function (o) { return !o.verbo; }).map(function (o) { return o.lema; });
  if (pedido.tipo === 'escrita') return { texto: 'Se escreve “' + w + '”: a palavra está no dicionário.', avisos };
  if (pedido.tipo === 'origem') {
    if (!verbos.length) return { texto: '“' + w + '” está no dicionário, mas não como forma de verbo.', avisos };
    return { texto: '“' + w + '” vem do verbo ' + verbos.join(' ou ') + '.' + (nomes.length ? ' Também é forma de ' + nomes.join(', ') + ' (substantivo, adjetivo ou outra classe).' : ''), avisos };
  }
  const partes = [];
  if (verbos.length) partes.push('verbo ' + verbos.join(' ou '));
  if (nomes.length) partes.push('substantivo, adjetivo ou outra classe');
  return { texto: 'Sim, “' + w + '” existe em português: ' + partes.join('; também ') + '.', avisos };
}
