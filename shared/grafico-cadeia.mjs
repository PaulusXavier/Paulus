// Cadeia única que desenha um gráfico a partir de um pedido em texto e de uma tabela (no aparelho, sem IA e sem rede).
// FONTE ÚNICA: o chat, o menu "que gráficos dá para fazer?", a prévia do painel de gráficos e os testes usam esta mesma ordem.
// Antes cada um montava a sua cadeia, e o app esquecia o módulo v47 (previsão, ranking no tempo, gantt): o teste passava e o app não desenhava.
//
//   graficoDesenhar(pedido, tabelaCsv) -> resposta de gráfico ({ svg, texto, grafico, ... }) ou null (não é pedido de gráfico)
//
// Ordem: pbi (cartão/KPI, tabela e matriz visuais, fita, decomposição, painel) → v47 (previsão, divergentes, gantt, bump) → novos (likert, slope, haltere, IC, ROC, bala, tiras) → extras (dispersão, bolhas,
// violino, densidade, controle, cascata, funil, radar, medidor...) → mais (barras, colunas, áreas, mapa de calor...) → simples.
// “com título "..."” vale para todos: o trecho sai do pedido antes de escolher o tipo e entra de volta no desenho.
import { graficoResponder } from './grafico.mjs';
import { graficoMaisResponder } from './grafico-mais.mjs';
import { graficoExtraResponder } from './grafico-extra.mjs';
import { graficoV47Responder } from './grafico-v47.mjs';
import { graficoNovosResponder, graficoSemTitulo, graficoTituloPersonalizado } from './grafico-novos.mjs';
import { agruparMinimo } from './tabela-agrupar.mjs';
import { aparenciaLer, aparenciaAplicar } from './grafico-aparencia.mjs';
import { temaPowerBI, temaCorSvg } from './grafico-tema-pbi.mjs';
import { graficoPbiResponder } from './grafico-pbi.mjs';

// Proteção de grupos pequenos ("ocultando grupos com menos de 5 casos"): só entrega o desenho de quem aplicou a proteção
// (o gráfico vem marcado com `protegido`). Os demais não são desenhados: é melhor avisar do que mostrar grupo pequeno em silêncio.
export function graficoDesenhar(pedido, tabelaCsv) {
  // “com aparência (paleta=...; orientação=...)” sai do pedido antes de escolher o tipo e é aplicada ao desenho pronto (shared/grafico-aparencia.mjs)
  const ap = aparenciaLer(pedido);
  const base = ap ? ap.pedido : pedido;
  const tg = graficoSemTitulo(base);
  const r = graficoTituloPersonalizado(base, graficoPbiResponder(tg, tabelaCsv, graficoDesenhar) || graficoV47Responder(tg, tabelaCsv) || graficoNovosResponder(tg, tabelaCsv) || graficoExtraResponder(tg, tabelaCsv) || graficoMaisResponder(tg, tabelaCsv) || graficoResponder(tg, tabelaCsv));
  const k = agruparMinimo(tg);
  if (k && r && r.svg && !(r.grafico && r.grafico.protegido)) {
    return {
      tipo: 'grafico', analise: 'grafico', sensivel: true, fontes: [], pergunta: '', docs: [], avisos: ['A tabela foi processada neste aparelho; não foi enviada à IA nem à rede.'],
      texto: 'Você pediu para ocultar grupos com menos de ' + k + ' casos, mas este tipo de gráfico ainda não aplica essa proteção, então não o desenhei. Aplicam: barras, colunas, pizza, linhas, áreas, mapa de calor, tabela e matriz visuais, fita, pareto, treemap, waffle, funil, cascata, radar, pirâmide, boxplot, violino, densidade, acumulada, QQ, sankey, nuvem, tiras e média com IC. Para os demais, tire a proteção e confira os grupos pequenos antes de compartilhar.'
    };
  }
  const final = temaPowerBI(ap && r && r.svg ? aparenciaAplicar(r, ap.opcoes, tabelaCsv) : r);   // tema Power BI por cima de qualquer tipo de gráfico (shared/grafico-tema-pbi.mjs)
  // "tema=escuro" / "tema=alto-contraste" (aparência): troca fundo, texto e grade depois do tema Power BI
  if (ap && ap.opcoes && ap.opcoes.tema && final && final.svg) return Object.assign({}, final, { svg: temaCorSvg(final.svg, ap.opcoes.tema) });
  return final;
}
