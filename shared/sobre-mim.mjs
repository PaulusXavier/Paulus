// "Sobre mim": o Paulus como a versão em IA do Paulo. Só o console usa; tudo aqui roda no aparelho.
// Duas fontes: (1) SM_BASE, apenas o que já é público no site Vita; (2) o que o Paulo ensina pelo chat,
// guardado SÓ no armazenamento do aparelho (nunca no repositório, que é público).
// Vai à IA apenas quando ele pede para escrever como ele (smBaseParaIA).
// Este arquivo é concatenado por scripts/build.mjs: imports em UMA linha, nomes com prefixo "sm".

import { temDadoPessoal } from './pii.mjs';
import { normalizar } from './busca.mjs';
import { detectarCrise } from './crise.mjs';

const SM_CHAVE = 'paulus:sobre-mim:v1';
const SM_MAX = 300;
const SM_MAX_TEXTO = 300;
const SM_CHAVE_TEXTOS = 'paulus:sobre-mim:textos:v1';
const SM_MAX_TEXTOS = 6;
const SM_MAX_AMOSTRA = 1500;

export const SM_BASE = {
  quem: 'Sou Paulo Luã Oliveira Xavier (CRP-20/09816), psicólogo no SUAS em Boa Vista, Roraima, e mestre em Antropologia Social (UFRR). Minha trajetória articula Psicologia, Antropologia e Direito.',
  formacao: 'Graduação em Psicologia (UFRR, 2015), especialização em Psicologia Jurídica (2018), mestrado em Antropologia Social (UFRR, 2020) e especialização em Psicologia Social (2022).',
  trabalho: 'Desde 2019 sou psicólogo no CRAS Cristiana Vicente Nunes (SEMADS). Desde 2023 também estou na SETRABES, no CAS Vila Jardim, e atuei na Coordenação Estadual da Política de Enfrentamento às Drogas. Fui professor substituto na UFRR em 2019.',
  pesquisa: 'Pesquiso o trabalho do psicólogo na Proteção Social Básica, a migração venezuelana e o povo Warao, relações interétnicas e a prevenção ao uso de substâncias psicoativas. Antes, Psicologia da Religião e violência escolar.',
  producao: 'Entre meus trabalhos: a dissertação sobre os Warao em Boa Vista (2020), o artigo sobre psicologia escolar e necessidades especiais (2015), dois capítulos de livro sobre os Warao (2020), o trabalho sobre ferramenta lúdica de prevenção, o TCC "A fé como sacronegócio" e "Psicologia e SUAS" (2022).',
  perfis: 'Lattes: http://lattes.cnpq.br/1651070118731757\nORCID: https://orcid.org/0000-0003-2031-2573\nSite: https://paulusxavier.github.io/Vita/'
};

const SM_PERGUNTAS = [
  'Como você se descreveria em poucas frases, fora do trabalho?',
  'Como você gosta de escrever e de falar? (formal, direto, com humor...)',
  'O que você mais valoriza no seu trabalho?',
  'O que te incomoda ou você não aceita numa resposta ou num texto?',
  'Quais são seus gostos: música, filmes, livros, comida?',
  'Como é um dia comum seu?',
  'Quais são seus planos para os próximos anos?',
  'Que opinião sua sobre o SUAS ou a Psicologia você quer que eu saiba?',
  'Quando precisa decidir algo difícil, como você decide?',
  'Que expressões ou frases você usa muito?',
  'Como você costuma cumprimentar e se despedir numa mensagem?',
  'Por que você escolheu a Psicologia?',
  'O que a Antropologia mudou no seu jeito de atender?',
  'Que autores ou leituras mais te formaram?',
  'O que você faz para descansar?',
  'Do que você tem orgulho na sua trajetória?',
  'O que você quer aprender agora?',
  'Que tipo de tarefa você prefere que eu faça por você?',
  'Que tipo de decisão você nunca quer que eu tome no seu lugar?',
  'O que as pessoas costumam entender errado sobre você?'
];

const SM_PALAVRAS_VAZIAS = 'qual quais que quem como onde quando o a os as um uma de do da dos das no na e eu meu minha meus minhas sobre gosto gostos gosta prefiro acho penso valorizo decido sou tenho mais favorito favorita favoritos favoritas preferido preferida mim me fale conte diga'.split(' ');
const SM_PARENTES = [['comida', 'prato', 'comer'], ['musica', 'cancao', 'banda', 'cantor', 'ouvir'], ['filme', 'cinema', 'serie'], ['livro', 'leitura', 'autor', 'autores', 'ler'], ['descansar', 'descanso', 'lazer', 'hobby'], ['plano', 'planos', 'futuro', 'objetivo'], ['escrever', 'escrita', 'texto'], ['trabalho', 'servico', 'cras']];

// Pergunta, comando ou pedido ao app: no meio da entrevista, isso não é resposta.
function smEhPedido(cru, n) {
  if (/\?$/.test(cru) || cru.charAt(0) === '/') return true;
  return /^(?:(?:abr|mostr|escrev|calcul|busc|pesquis|traduz|corrij|gere|gerar|crie|criar|faca um|faca uma|anot|adicion|esquec|apague|aprenda|exportar|copiar|restaurar)\w*|me (?:lembre|mostre|diga|fale|entreviste)|quanto |qual |quais |quem |onde |como (?:faco|se|funciona)|o que (?:e|sao|voce sabe)|(?:agenda|graficos|despesas|apartamento|mapa|pdf|noticias|filmes|hoje)$)/.test(n);
}

// Medidas simples do jeito de escrever, tiradas das amostras (sem IA).
function smEstilo(textos) {
  const tudo = textos.join(' ');
  const frases = tudo.split(/[.!?]+/).map(function (f) { return f.trim(); }).filter(Boolean);
  if (!frases.length) return '';
  const media = Math.round(tudo.split(/\s+/).filter(Boolean).length / frases.length);
  return 'Frases com cerca de ' + media + ' palavras (' + (media <= 12 ? 'curtas' : media <= 22 ? 'médias' : 'longas') + ').';
}

export function smCriar(cfg) {
  const o = cfg || {};
  let dep = o.armazenamento;
  if (!dep) { try { dep = localStorage; } catch (e) { dep = null; } }
  const volatil = {};
  let entrevista = -1;
  let puladas = {};

  function ler() {
    let d = null;
    try { d = JSON.parse((dep ? dep.getItem(SM_CHAVE) : volatil[SM_CHAVE]) || 'null'); } catch (e) { d = null; }
    return Array.isArray(d) ? d.filter(function (x) { return typeof x === 'string' && x; }).slice(0, SM_MAX) : [];
  }
  // Devolve false se o aparelho não deixou gravar: a resposta diz isso, em vez de fingir que guardou.
  function gravar(lista) {
    const s = JSON.stringify(lista);
    if (!dep) { volatil[SM_CHAVE] = s; return false; }
    try { dep.setItem(SM_CHAVE, s); return true; } catch (e) { return false; }
  }

  function lerTextos() {
    let d = null;
    try { d = JSON.parse((dep ? dep.getItem(SM_CHAVE_TEXTOS) : volatil[SM_CHAVE_TEXTOS]) || 'null'); } catch (e) { d = null; }
    return Array.isArray(d) ? d.filter(function (x) { return typeof x === 'string' && x; }).slice(-SM_MAX_TEXTOS) : [];
  }
  function gravarTextos(lista) {
    const s = JSON.stringify(lista);
    if (!dep) { volatil[SM_CHAVE_TEXTOS] = s; return false; }
    try { dep.setItem(SM_CHAVE_TEXTOS, s); return true; } catch (e) { return false; }
  }
  function recusar(t) { return temDadoPessoal(t) || !!detectarCrise(t) || /senha|password|token/.test(normalizar(t)); }

  // Amostra de texto escrito por ele: é o que ensina o jeito de escrever.
  function guardarTexto(bruto) {
    const inteiro = String(bruto).replace(/[<>]/g, ' ').replace(/[ \t]+/g, ' ').trim();
    if (inteiro.length < 80) return 'Cole um trecho maior (pelo menos umas três linhas) para eu perceber seu jeito.';
    if (recusar(inteiro)) return 'Não guardei: o texto tem cara de dado pessoal, senha ou tema de crise. Tire nomes e números e cole de novo.';
    const t = inteiro.slice(0, SM_MAX_AMOSTRA);
    const lista = lerTextos().filter(function (x) { return x !== t; }).concat(t).slice(-SM_MAX_TEXTOS);
    if (!gravarTextos(lista)) return 'Não consegui gravar neste aparelho.';
    return 'Guardei sua amostra (' + lista.length + ' de ' + SM_MAX_TEXTOS + '; a mais antiga sai quando passar disso).' + (inteiro.length > SM_MAX_AMOSTRA ? ' Fiquei com os primeiros ' + SM_MAX_AMOSTRA + ' caracteres.' : '') + ' ' + smEstilo(lista);
  }

  function guardar(itens) {
    const lista = ler();
    let novos = 0, recusados = 0, cheios = 0;
    itens.forEach(function (bruto) {
      const t = String(bruto).replace(/[<>]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[.;]+$/, '').slice(0, SM_MAX_TEXTO);
      if (!t) return;
      const n = normalizar(t);
      if (recusar(t)) { recusados++; return; }
      if (lista.some(function (x) { return normalizar(x) === n; })) return;
      if (lista.length >= SM_MAX) { cheios++; return; }
      lista.push(t); novos++;
    });
    const gravou = novos ? gravar(lista) : true;
    const partes = [];
    if (novos && gravou) partes.push('Aprendi (' + novos + '). Fica só neste aparelho.');
    if (novos && !gravou) partes.push('Não consegui gravar neste aparelho (armazenamento bloqueado ou cheio).');
    if (recusados) partes.push('Não guardei ' + recusados + ' item(ns) com cara de dado pessoal, senha ou tema de crise.');
    if (cheios) partes.push('A memória está cheia (' + SM_MAX + ' itens): apague algum antes.');
    return partes.join(' ') || 'Isso eu já sabia.';
  }

  function listar() {
    const l = ler();
    const base = SM_BASE.quem + '\n\n**Formação:** ' + SM_BASE.formacao + '\n\n**Trabalho:** ' + SM_BASE.trabalho + '\n\n**Pesquisa:** ' + SM_BASE.pesquisa;
    const meu = l.length ? '\n\n**O que você me ensinou (' + l.length + ')**\n' + l.map(function (x, i) { return (i + 1) + '. ' + x; }).join('\n') + '\n\nPara apagar: `esqueça o item 2 sobre mim`.' : '\n\nVocê ainda não me ensinou nada além do site. Escreva `me entreviste` ou `aprenda sobre mim: ...`.';
    const tx = lerTextos();
    return base + meu + '\n\n**Amostras do seu jeito de escrever:** ' + (tx.length ? tx.length + '. ' + smEstilo(tx) : 'nenhuma. Cole um texto seu depois de `meu texto:`.');
  }

  // Próxima pergunta ainda não respondida nem pulada: a entrevista continua de onde parou.
  function proxima() {
    const ja = ler().map(function (x) { return normalizar(x); });
    for (let i = 0; i < SM_PERGUNTAS.length; i++) {
      const p = normalizar(SM_PERGUNTAS[i].replace(/\s*\(.*\)$/, ''));
      if (!puladas[i] && !ja.some(function (x) { return x.indexOf(p) === 0; })) return i;
    }
    return -1;
  }

  function avancar(prefixo) {
    entrevista = proxima();
    if (entrevista < 0) return prefixo + 'Não há mais perguntas por agora. Veja tudo em `o que você sabe sobre mim`.';
    return prefixo + 'Pergunta ' + (entrevista + 1) + ' de ' + SM_PERGUNTAS.length + ': ' + SM_PERGUNTAS[entrevista] + '\n\n(Responda, ou escreva "pular" ou "parar".)';
  }

  // Devolve o texto da resposta, ou null quando o pedido não é comigo (segue o fluxo normal).
  function responder(texto) {
    const cru = String(texto == null ? '' : texto).trim();
    if (!cru) return null;
    if (detectarCrise(cru)) { entrevista = -1; return null; }
    const n = normalizar(cru.replace(/^\/eu\b/i, 'o que voce sabe sobre mim')).replace(/^(?:paulus|oi|ola) /, '');
    let m;

    if (/^(?:(?:continuar|continue) (?:a )?entrevista|me entreviste|entreviste me|me faca perguntas|quero te ensinar sobre mim)$/.test(n)) { puladas = {}; return avancar('Vamos lá. Não cite dados de outras pessoas. '); }
    if (entrevista >= 0) {
      if (/^(?:parar|pare|sair|chega|cancelar)$/.test(n)) { entrevista = -1; return 'Entrevista encerrada. O que você respondeu está guardado.'; }
      if (/^(?:pular|proxima|pula)$/.test(n)) { puladas[entrevista] = true; return avancar(''); }
      // pergunta, comando ou pedido ao app no meio da entrevista não é resposta: encerra e segue o fluxo normal
      if (smEhPedido(cru, n)) entrevista = -1;
      else {
        const i = entrevista, r = guardar([SM_PERGUNTAS[i].replace(/\s*\(.*\)$/, '') + ' ' + cru]);
        if (proxima() === i) puladas[i] = true;   // recusada ou não gravada: não repetir em seguida
        return avancar(r + '\n\n');
      }
    }

    // ensinar
    m = /^(?:paulus,?\s+)?(?:(?:aprenda|guarde|anote) sobre mim\s*:?|sobre mim\s*:|(?:aprenda|guarde|saiba) que(?=\s+(?:eu|meu|minha|meus|minhas|gosto|sou|tenho|prefiro|não|nao)\b))\s*([\s\S]+)$/i.exec(cru);
    if (m) return guardar(m[1].split(/\n|;/));

    // amostra de escrita
    m = /^(?:paulus,?\s+)?(?:meu texto|(?:um )?texto meu|como eu escrevo|exemplo de (?:como eu escrevo|meu texto))\s*:\s*([\s\S]+)$/i.exec(cru);
    if (m) return guardarTexto(m[1]);
    if (/^(?:esqueca|apague) (?:os |as )?(?:meus textos|minhas amostras)$/.test(n)) return gravarTextos([]) ? 'Apaguei as amostras de escrita.' : 'Não consegui apagar neste aparelho.';

    // corrigir um item
    m = /^(?:corrija|corrige|troque|mude) o item (\d+) sobre mim\s*:\s*([\s\S]+)$/i.exec(cru);
    if (m) {
      const l = ler(), i = Number(m[1]) - 1, t = m[2].replace(/[<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, SM_MAX_TEXTO);
      if (i < 0 || i >= l.length) return 'Não existe o item ' + m[1] + '.';
      if (!t || recusar(t)) return 'Não troquei: o texto novo está vazio ou tem cara de dado pessoal, senha ou tema de crise.';
      l[i] = t;
      return gravar(l) ? 'Corrigi o item ' + m[1] + '.' : 'Não consegui gravar neste aparelho.';
    }

    // apagar
    m = /^(?:esqueca|apague) o item (\d+) sobre mim$/.exec(n);
    if (m) {
      const l = ler(), i = Number(m[1]) - 1;
      if (i < 0 || i >= l.length) return 'Não existe o item ' + m[1] + '.';
      const fora = l.splice(i, 1)[0];
      return gravar(l) ? 'Apaguei: ' + fora : 'Não consegui apagar neste aparelho.';
    }
    if (/^(?:esqueca|apague) tudo sobre mim$/.test(n)) return 'Isso apaga ' + ler().length + ' item(ns) ensinados. Para confirmar, escreva: `confirmo apagar tudo sobre mim`.';
    if (n === 'confirmo apagar tudo sobre mim') return gravar([]) && gravarTextos([]) ? 'Apaguei o que você tinha me ensinado. Sobrou só o que é público no seu site.' : 'Não consegui apagar neste aparelho.';

    // cópia de segurança (JSON, para não quebrar item com ";" nem os textos)
    if (/^(?:exportar|copiar) sobre mim$/.test(n)) {
      if (!ler().length && !lerTextos().length) return 'Ainda não há nada ensinado para exportar.';
      return 'Copie e guarde. Para restaurar em outro aparelho, cole no chat:\n\n```\nrestaurar sobre mim: ' + JSON.stringify({ itens: ler(), textos: lerTextos() }) + '\n```';
    }
    m = /^restaurar sobre mim\s*:\s*([\s\S]+)$/i.exec(cru);
    if (m) {
      let d = null; try { d = JSON.parse(m[1]); } catch (e) { d = null; }
      if (!d || !Array.isArray(d.itens)) return 'Não li a cópia. Cole o texto inteiro que o `exportar sobre mim` gerou.';
      const r = d.itens.length ? guardar(d.itens) : '';
      const tx = (Array.isArray(d.textos) ? d.textos : []).filter(function (x) { return typeof x === 'string' && x.length >= 80; });
      tx.forEach(guardarTexto);
      return (r + (tx.length ? ' Restaurei as amostras de escrita.' : '')).trim() || 'A cópia está vazia.';
    }

    if (/^(?:o que (?:voce|vc) (?:ja )?(?:sabe|aprendeu) (?:sobre|de) mim|quem sou eu)$/.test(n)) return listar();
    if (/^(?:quem (?:e|eh) (?:voce|vc)|se apresente|apresente se|fale (?:sobre|de) voce)$/.test(n)) return 'Sou o Paulus, sua versão em IA. Falando como você:\n\n' + SM_BASE.quem + ' ' + SM_BASE.trabalho;
    if (/^(?:qual (?:e )?(?:a )?(?:sua|minha) formacao|(?:o que )?(?:voce|eu) (?:estudou|estudei)|(?:sua|minha) formacao)$/.test(n)) return SM_BASE.formacao;
    if (/^(?:onde (?:voce trabalha|eu trabalho)|(?:qual (?:e )?)?(?:o )?(?:seu|meu) trabalho)$/.test(n)) return SM_BASE.trabalho;
    if (/^(?:o que (?:voce|eu) pesquis[ao]|(?:quais (?:sao )?)?(?:as )?(?:suas|minhas) (?:pesquisas|linhas de pesquisa))$/.test(n)) return SM_BASE.pesquisa;
    if (/^(?:quais (?:sao )?)?(?:as )?(?:suas|minhas) (?:publicacoes|producoes)(?: academicas)?$/.test(n)) return SM_BASE.producao;
    if (/^(?:qual (?:e )?)?(?:o )?(?:seu|meu) (?:lattes|orcid|crp)$/.test(n)) return 'CRP-20/09816\n' + SM_BASE.perfis;

    // perguntas sobre o que foi ensinado: só responde se achar algo, senão segue o fluxo normal
    if (/^(?:(?:qual|quais) (?:e |sao )?(?:o |a |os |as )?(?:meu|minha|meus|minhas)|(?:do )?(?:o )?que (?:eu )?(?:mais )?(?:gosto|prefiro|acho|penso|valorizo)|como eu (?:gosto|prefiro|decido|escrevo|descanso)|(?:me )?(?:fale|conte|diga) (?:sobre |d[eoa]s? )?(?:os |as )?(?:meu|minha|meus|minhas))\b/.test(n)) {
      const chaves = n.split(' ').filter(function (w) { return w.length > 2 && SM_PALAVRAS_VAZIAS.indexOf(w) < 0; });
      const gosto = /\bgost/.test(n);
      if (!chaves.length && !gosto) return null;
      // dados do app (contas, tarefas, agenda...) têm resposta própria: não são comigo
      if (/\b(?:tarefas?|lembretes?|compras|contas?|despesas?|parcelas?|boletos?|aluguel|agenda|saldo|apartamento|vencimento|pendencias?)\b/.test(n)) return null;
      const achou = ler().filter(function (x) {
        const nx = ' ' + normalizar(x) + ' ';
        if (!chaves.length) return /\b(?:gost|ador|curt|favorit|preferid)/.test(nx);
        return chaves.every(function (w) {
          const grupo = SM_PARENTES.filter(function (g) { return g.indexOf(w) >= 0 || g.indexOf(w.replace(/s$/, '')) >= 0; })[0] || [w];
          return grupo.some(function (v) { return nx.indexOf(' ' + v.replace(/s$/, '')) >= 0; });
        });
      });
      if (achou.length) return 'Você me contou:\n' + achou.slice(0, 8).map(function (x) { return '- ' + x; }).join('\n');
    }
    return null;
  }

  // Itens para a IA, só quando o pedido é escrever como o Paulo ou sobre ele. Mesmo formato de baseApp (até 1500 caracteres cada).
  function baseParaIA(pergunta) {
    const n = normalizar(pergunta);
    if (!/\b(?:como eu|como se fosse eu|na minha voz|no meu estilo|em meu nome|minha (?:apresentacao|biografia|bio|minibio)|meu (?:curriculo|perfil|memorial)|sobre mim)\b/.test(n)) return [];
    const itens = [
      { titulo: 'Quem escreve (escreva em primeira pessoa, como ele, sem inventar fatos)', texto: SM_BASE.quem + ' ' + SM_BASE.trabalho, origem: 'site Vita' },
      { titulo: 'Formação e pesquisa', texto: (SM_BASE.formacao + ' ' + SM_BASE.pesquisa).slice(0, 1500), origem: 'site Vita' }
    ];
    // Primeiro o que tem a ver com o pedido, depois o mais recente, até caber em 1500 caracteres sem cortar item no meio.
    const chaves = n.split(' ').filter(function (w) { return w.length > 3 && SM_PALAVRAS_VAZIAS.indexOf(w) < 0; });
    const pontos = function (x) { const nx = normalizar(x); return (/escrev|falar|expresso|cumprimentar/.test(nx) ? 2 : 0) + chaves.filter(function (w) { return nx.indexOf(w) >= 0; }).length; };
    let meu = '';
    ler().reverse().sort(function (a, b) { return pontos(b) - pontos(a); }).forEach(function (x) { if (meu.length + x.length + 2 <= 1500) meu += x + '. '; });
    if (meu) itens.push({ titulo: 'O que ele contou sobre si', texto: meu.trim(), origem: 'aparelho' });
    const tx = lerTextos();
    if (tx.length) {
      const cabeca = smEstilo(tx) + ' Imite o tom e o vocabulário destas amostras, sem copiar o assunto: ';
      itens.push({ titulo: 'Como ele escreve', texto: (cabeca + tx.slice().reverse().join(' | ')).slice(0, 1500), origem: 'aparelho' });
    }
    return itens;
  }

  return { responder: responder, baseParaIA: baseParaIA, itens: ler };
}
