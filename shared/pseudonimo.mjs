// Leitura de nome, CPF e NIS NO APARELHO (v0.34.0; NIS desde v0.43.0).
// A pessoa pode escrever "Maria Souza, CPF 123.456.789-09, NIS 123.45678.90-1, faltou": o aparelho troca nome, CPF e NIS por marcadores (PESSOA_1, CPF_1, NIS_1) ANTES de
// qualquer envio. A IA só vê os marcadores; a resposta volta com os marcadores e o aparelho os desfaz na tela. Quem é PESSOA_1 e qual é o CPF_1 / NIS_1
// ficam só na memória desta aba (nunca em disco, nunca na rede) e somem em limpar().
// Limite honesto: o nome só é trocado quando algum padrão o reconhece (shared/pii.mjs). Depois da troca o texto passa de novo pelo filtro
// completo; se sobrar telefone, e-mail, endereço, RG/NIS etc., NADA é enviado.
import { nomesNoTexto, nomesProprios } from './pii.mjs';

function psSemAcento(s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
function psEscapar(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

// CPF de verdade: 11 dígitos, não todos iguais, dois dígitos verificadores certos.
export function cpfValido(valor) {
  const d = String(valor).replace(/\D/g, '');
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  for (let n = 9; n <= 10; n++) {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(d.charAt(i)) * (n + 1 - i);
    const dv = ((soma * 10) % 11) % 10;
    if (dv !== Number(d.charAt(n))) return false;
  }
  return true;
}

const PS_RE_CPF = /(^|[^\d])(\d{3}\.?\d{3}\.?\d{3}-?\d{2})(?!\d)/g;
// Acha CPF no texto: formatado (com ponto ou traço) vale sempre; 11 dígitos colados só com a palavra "CPF" antes ou dígitos verificadores certos
// (senão pode ser NIS ou telefone, que continuam barrados pelo filtro).
export function cpfsNoTexto(texto) {
  const t = String(texto == null ? '' : texto);
  const achados = [];
  PS_RE_CPF.lastIndex = 0;
  let m;
  while ((m = PS_RE_CPF.exec(t)) !== null) {
    const bruto = m[2];
    const ini = m.index + m[1].length;
    const formatado = /[.\-]/.test(bruto);
    const rotulo = /cpf[^\d]{0,12}$/i.test(t.slice(Math.max(0, ini - 16), ini));
    if (formatado || rotulo || cpfValido(bruto)) achados.push(bruto);
    PS_RE_CPF.lastIndex = ini + bruto.length - 1;
  }
  return achados;
}

// NIS/PIS/NIT/PASEP: 11 dígitos; o último é verificador (pesos 3,2,9,8,7,6,5,4,3,2, módulo 11).
export function nisValido(valor) {
  const d = String(valor).replace(/\D/g, '');
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const pesos = [3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  let soma = 0;
  for (let i = 0; i < 10; i++) soma += Number(d.charAt(i)) * pesos[i];
  let dv = 11 - (soma % 11);
  if (dv >= 10) dv = 0;
  return dv === Number(d.charAt(10));
}

// Acha NIS no texto: com rótulo (NIS, PIS, NIT, PASEP, "número social") e 11 dígitos, colados ou com ponto/traço/espaço; ou no formato típico
// 123.45678.90-1 mesmo sem rótulo. Número com outra quantidade de dígitos não é lido (continua barrado pelo filtro). Devolve o texto como escrito.
const PS_RE_NIS_ROT = /(?:^|[^A-Za-z])(?:nis|pis|nit|pasep|n[uú]mero\s+social)(?![A-Za-z_])[^\d\n]{0,15}(\d(?:[.\-\s]?\d){10})(?![\d])/gi;
const PS_RE_NIS_FMT = /(^|[^\d])(\d{3}\.\d{5}\.\d{2}-\d)(?!\d)/g;
export function nisNoTexto(texto) {
  const t = String(texto == null ? '' : texto);
  const achados = [];
  let m;
  PS_RE_NIS_ROT.lastIndex = 0;
  while ((m = PS_RE_NIS_ROT.exec(t)) !== null) {
    achados.push(m[1]);
    PS_RE_NIS_ROT.lastIndex = m.index + m[0].length - 1 > m.index ? m.index + m[0].length - 1 : m.index + 1;
  }
  PS_RE_NIS_FMT.lastIndex = 0;
  while ((m = PS_RE_NIS_FMT.exec(t)) !== null) {
    if (!achados.some(function (a) { return a.replace(/\D/g, '') === m[2].replace(/\D/g, ''); })) achados.push(m[2]);
    PS_RE_NIS_FMT.lastIndex = m.index + m[0].length - 1 > m.index ? m.index + m[0].length - 1 : m.index + 1;
  }
  return achados;
}

const PS_RE_MARCADOR = /\b(PESSOA|CPF|NIS)[_ ]?(\d{1,3})\b/gi;

export function criarRegistro() {
  const pessoas = [];   // { token, partes:[...], chave }
  const cpfs = [];      // { token, original, digitos, valido }
  const niss = [];      // { token, original, digitos, valido }

  function achar(lista, chave) { for (let i = 0; i < lista.length; i++) if (lista[i].chave === chave) return lista[i]; return null; }

  function registrarNome(partes) {
    const uteis = partes.filter(function (p) { return p && p.length >= 2; });
    if (!uteis.length) return;
    const novas = uteis.map(psSemAcento);
    // mesma pessoa se as palavras de um nome estão todas no outro ("Maria" em "Maria Souza"; "Pedro Alves" em "João Pedro Alves"): une e mantém o marcador
    for (let i = 0; i < pessoas.length; i++) {
      const outra = pessoas[i];
      const velhas = outra.partes.map(psSemAcento);
      const novaDentro = novas.every(function (w) { return velhas.indexOf(w) !== -1; });
      const velhaDentro = velhas.every(function (w) { return novas.indexOf(w) !== -1; });
      if (novaDentro) return;
      if (velhaDentro) { outra.partes = uteis; outra.chave = novas.join(' '); return; }
    }
    pessoas.push({ token: 'PESSOA_' + (pessoas.length + 1), partes: uteis, chave: novas.join(' ') });
  }

  function registrarCpf(bruto) {
    const digitos = bruto.replace(/\D/g, '');
    if (cpfs.some(function (c) { return c.digitos === digitos; })) return;
    cpfs.push({ token: 'CPF_' + (cpfs.length + 1), original: bruto, digitos: digitos, valido: cpfValido(digitos) });
  }

  function registrarNis(bruto) {
    const digitos = bruto.replace(/\D/g, '');
    if (niss.some(function (c) { return c.digitos === digitos; })) return;
    niss.push({ token: 'NIS_' + (niss.length + 1), original: bruto, digitos: digitos, valido: nisValido(digitos) });
  }

  function trocarNumero(t, lista, d1) {
    lista.forEach(function (c) {
      const sep = '[.\\-\\s]?';
      const d = c.digitos;
      const miolo = d1 ? d.slice(0, 3) + sep + d.slice(3, 8) + sep + d.slice(8, 10) + sep + d.slice(10) : d.slice(0, 3) + sep + d.slice(3, 6) + sep + d.slice(6, 9) + sep + d.slice(9);
      const re = new RegExp('(^|[^\\d])' + miolo + '(?!\\d)', 'g');
      t = t.replace(re, function (m, antes) { return antes + c.token; });
    });
    return t;
  }

  // Troca o que o registro já conhece (nomes, partes dos nomes, CPFs e NIS) por marcadores.
  function ocultar(texto) {
    let t = String(texto == null ? '' : texto);
    // NIS antes do CPF: "NIS 123.456.789-09" (11 dígitos com a máscara do CPF) é NIS quando foi lido como NIS.
    t = trocarNumero(trocarNumero(t, niss, true), niss, false); // máscara de NIS (3.5.2-1) e, se foi escrito assim, a do CPF (3.3.3-2)
    t = trocarNumero(t, cpfs, false);
    // nomes completos primeiro (do mais longo para o mais curto), depois cada palavra do nome sozinha
    const lista = pessoas.slice().sort(function (a, b) { return b.partes.length - a.partes.length; });
    lista.forEach(function (p) {
      if (p.partes.length > 1) {
        const re = new RegExp('(^|[^A-Za-zÀ-ÿ])' + p.partes.map(psEscapar).join('(?:\\s+d[aeo]s?)?\\s+') + '(?![A-Za-zÀ-ÿ])', 'gi');
        t = t.replace(re, function (m, antes) { return antes + p.token; });
      }
    });
    lista.forEach(function (p) {
      p.partes.forEach(function (w) {
        if (w.length < 3) return;
        const re = new RegExp('(^|[^A-Za-zÀ-ÿ_])' + psEscapar(w) + '(?![A-Za-zÀ-ÿ_])', 'gi');
        t = t.replace(re, function (m, antes) { return antes + p.token; });
      });
    });
    // sobrenome e nome trocados um a um viram o mesmo marcador repetido: junta
    return t.replace(/\b(PESSOA_\d+)(?:\s+\1\b)+/g, '$1');
  }

  // Lê o texto: guarda nomes e CPFs novos e devolve o texto já com marcadores. null = nada a proteger.
  function proteger(texto) {
    const t = String(texto == null ? '' : texto);
    const nisAchados = nisNoTexto(t);
    const nisDig = nisAchados.map(function (n) { return n.replace(/\D/g, ''); });
    // o que foi lido como NIS não é lido de novo como CPF
    const cpfsAchados = cpfsNoTexto(t).filter(function (c) { return nisDig.indexOf(c.replace(/\D/g, '')) === -1; });
    const nomes = nomesNoTexto(t);
    // com CPF ou nome reconhecido na mensagem, nome próprio solto ("A Maria Souza faltou") também é de pessoa
    if (cpfsAchados.length || nisAchados.length || nomes.length) nomesProprios(t).forEach(function (n) { nomes.push(n); });
    if (!cpfsAchados.length && !nisAchados.length && !nomes.length && !pessoas.length && !cpfs.length && !niss.length) return null;
    nisAchados.forEach(registrarNis);
    cpfsAchados.forEach(registrarCpf);
    nomes.forEach(registrarNome);
    const saida = ocultar(t);
    if (saida === t) return null;
    const usados = [];
    const ver = /\b(PESSOA|CPF|NIS)_(\d{1,3})\b/g;
    let m;
    while ((m = ver.exec(saida)) !== null) if (usados.indexOf(m[0]) === -1) usados.push(m[0]);
    return { texto: saida, marcadores: usados, nota: notaParaIA(usados) };
  }

  function notaParaIA(usados) {
    if (!usados.length) return '';
    const validos = [], invalidos = [];
    usados.forEach(function (u) {
      const c = cpfs.filter(function (x) { return x.token === u; })[0] || niss.filter(function (x) { return x.token === u; })[0];
      if (c) (c.valido ? validos : invalidos).push(u);
    });
    let nota = ' [' + usados.join(', ') + (usados.length > 1 ? ' são marcadores' : ' é um marcador') + ' no lugar de dado pessoal que ficou no aparelho; escreva-' + (usados.length > 1 ? 'os' : 'o') + ' sempre iguais.';
    if (validos.length) nota += ' ' + validos.join(', ') + (validos.length > 1 ? ' têm' : ' tem') + ' dígitos verificadores válidos.';
    if (invalidos.length) nota += ' ' + invalidos.join(', ') + (invalidos.length > 1 ? ' têm' : ' tem') + ' dígitos verificadores inválidos.';
    return nota + ']';
  }

  // Desfaz os marcadores no texto que vai para a tela. Marcador desconhecido fica como está.
  function restaurar(texto) {
    if (typeof texto !== 'string' || (!pessoas.length && !cpfs.length && !niss.length)) return texto;
    return texto.replace(PS_RE_MARCADOR, function (m, tipo, n) {
      const token = tipo.toUpperCase() + '_' + Number(n);
      if (tipo.toUpperCase() === 'CPF') { const c = cpfs.filter(function (x) { return x.token === token; })[0]; return c ? c.original : m; }
      if (tipo.toUpperCase() === 'NIS') { const c = niss.filter(function (x) { return x.token === token; })[0]; return c ? c.original : m; }
      const p = pessoas.filter(function (x) { return x.token === token; })[0];
      return p ? p.partes.join(' ') : m;
    });
  }

  function limpar() { pessoas.length = 0; cpfs.length = 0; niss.length = 0; }
  function vazio() { return !pessoas.length && !cpfs.length && !niss.length; }
  return { proteger: proteger, ocultar: ocultar, restaurar: restaurar, limpar: limpar, vazio: vazio, cpfValido: cpfValido, nisValido: nisValido };
}
