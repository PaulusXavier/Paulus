// Quem escreve a resposta do chat e quanto pensa antes de escrever (v0.132.0).
// O modelo de raciocínio (gpt-oss-120b) redige a resposta final; o Llama 70B fica de reserva. O esforço de pensamento acompanha a dificuldade,
// para gastar a cota onde ela rende: ajuste de texto e consulta = low; conversa comum = medium; análise, conta, lógica e caso = high.
//   MODELO_CHAT  opcional: modelo da resposta final (MODELO, se definido, continua valendo).
//   ESFORCO      opcional: teto do esforço ("low", "medium" ou "high"; padrão "high"). Baixe se a cota do dia acabar cedo.

import { normalizar } from '../shared/busca.mjs';

export const MODELO_CHAT_PADRAO = '@cf/openai/gpt-oss-120b';
const NIVEIS = ['low', 'medium', 'high'];

export function modeloDoChat(env) { return env.MODELO_CHAT || env.MODELO || MODELO_CHAT_PADRAO; }
export function aceitaEsforco(modelo) { return /gpt-oss/i.test(String(modelo || '')); }

export function limitarEsforco(env, esforco) {
  const teto = NIVEIS.indexOf(String((env && env.ESFORCO) || '').toLowerCase());
  const i = NIVEIS.indexOf(esforco);
  return NIVEIS[teto < 0 ? i : Math.min(i, teto)];
}

const RE_DIFICIL = /\b(por que|porque sera|explique|explica|analis\w+|compar\w+|diferenca|planej\w+|plano|estrateg\w+|calcul\w+|resolv\w+|demonstr\w+|prove|argument\w+|avali\w+|interpret\w+|justifi\w+|priori\w+|decid\w+|escolh\w+|vale a pena|o que fazer|como (?:lidar|conduzir|abordar|resolver|organizar)|qual (?:o |a )?melhor|pros e contras|passo a passo|e se)\b/;

// Devolve 'low' | 'medium' | 'high'.
export function esforcoDaResposta({ pergunta = '', modo = 'normal', analise = false, temEsqueleto = false, temCaderno = false, quantitativo = false, matematica = false, logica = false, partes = 0 }) {
  if (modo === 'refinamento' || modo === 'consulta' || modo === 'continuar') return 'low';
  // Caderno já resolvido e conferido: a resposta só redige.
  if (temCaderno) return 'low';
  // Esqueleto de análise pronto (pensado em "high"): redigir com atenção basta.
  if (temEsqueleto) return 'medium';
  // Conta já feita pelo programa: só explicar.
  if (quantitativo && !matematica && !logica) return 'medium';
  if (matematica || logica || analise || modo === 'contestacao' || partes >= 2) return 'high';
  const n = normalizar(String(pergunta || ''));
  if (RE_DIFICIL.test(n) || n.split(/\s+/).length >= 35) return 'high';
  return 'medium';
}

export const BLOCO_PENSADOR = `ANTES DE ESCREVER (no seu raciocínio interno, que não aparece)
- Diga a si mesmo o que foi perguntado de verdade e o que a pessoa vai fazer com a resposta. Considere pelo menos duas leituras ou dois caminhos antes de escolher.
- Em problema com etapas, conta ou lógica: resolva, depois confira por um segundo caminho ou testando um caso-limite. Se a conferência falhar, refaça.
- Releia o rascunho como quem quer derrubá-lo: algum fato, número, nome ou artigo sem fonte? alguma condição da pergunta ignorada? Corrija antes de responder.
NA RESPOSTA
- Só a resposta, em português do Brasil, no tamanho e no formato pedidos acima: sem tabelas, sem títulos, sem LaTeX, sem marcas como 【 】 e sem narrar o raciocínio interno. Raciocinar mais não é escrever mais.`;

export function comBlocoPensador(mensagens) {
  return mensagens.map(function (m, i) { return i === 0 && m.role === 'system' ? { role: m.role, content: m.content + '\n\n' + BLOCO_PENSADOR } : m; });
}

// O gpt-oss gosta de hífen e espaço "especiais" (quebram telefone, artigo e a conferência de citações) e de marcas 【fonte】.
// Devolve uma função com estado, porque a marca pode vir partida em vários pedaços do fluxo.
export function criarLimpador() {
  let dentro = false;
  return function (pedaco) {
    let saida = '';
    for (const c of String(pedaco || '')) {
      if (c === '【') { dentro = true; continue; }
      if (dentro) { if (c === '】') dentro = false; else if (c === '\n') { dentro = false; saida += c; } continue; }
      if (c === '\u2010' || c === '\u2011') saida += '-';
      else if (c === '\u00a0' || c === '\u202f' || c === '\u2009') saida += ' ';
      else saida += c;
    }
    return saida;
  };
}
