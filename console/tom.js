/* Paulus — humor seco, na medida: só em resposta local de tarefa pessoal e quando não há notícia ruim. ES5 de propósito. */
(function (raiz) {
  'use strict';
  var FRASES = {
    pago: ['Um boleto a menos para fingir que não viu.', 'O dinheiro foi. Pelo menos foi para o lugar certo.', 'Registrado. A conta não vai sentir saudade.'],
    tocando: ['Bom gosto não está em julgamento. Hoje.', 'Registro técnico: há música no recinto.'],
    apartamento: ['O apartamento agradece o interesse. Por enquanto, em silêncio.', 'Parcela a parcela, vira chave.']
  };
  var SERIO = /\b(atras\w*|vencid\w*|multa|juros|divida\w*|erro|nao|sem dinheiro|apert\w*|preocup\w*|doen\w*|hospital|morr\w*|falec\w*|luto|crise|famili\w*|atendimento|beneficio|norma)\b/;
  var vez = {};
  function limpo(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  // area: 'despesas' | 'TOCANDO' | 'APARTAMENTO'. Devolve a resposta, às vezes com uma linha a mais.
  function temperar(area, pergunta, resposta) {
    var p = limpo(pergunta), r = limpo(resposta);
    if (SERIO.test(p) || SERIO.test(r)) return resposta;
    var tipo = area === 'despesas' ? (/\b(paguei|quitei)\b/.test(p) ? 'pago' : '') : area === 'TOCANDO' ? 'tocando' : area === 'APARTAMENTO' ? 'apartamento' : '';
    if (!tipo) return resposta;
    vez[tipo] = (vez[tipo] || 0) + 1;
    if (vez[tipo] % 3 !== 1) return resposta;   // uma em cada três: piada repetida cansa
    var lista = FRASES[tipo];
    return resposta + '\n\n' + lista[Math.floor(vez[tipo] / 3) % lista.length];
  }
  raiz.PaulusTom = { temperar: temperar };
})(typeof window !== 'undefined' ? window : globalThis);
