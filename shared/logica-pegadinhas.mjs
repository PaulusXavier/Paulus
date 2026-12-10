// Desafios locais do Paulus: respostas determinísticas, sem rede e sem cota.
// Reconhece formatos estritos; retorna null quando a pergunta não é desta classe.
import { LGC_AVISO } from './logica.mjs';
function lgzR(texto, analise) { return { texto, analise, avisos: [LGC_AVISO] }; }
function lgzDia(s) {
  const d = { domingo:0, segunda:1, 'segunda-feira':1, terca:2, 'terca-feira':2, quarta:3, 'quarta-feira':3, quinta:4, 'quinta-feira':4, sexta:5, 'sexta-feira':5, sabado:6 };
  return d[s] ?? null;
}

const LGZ_NOMES = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const LGZ_DIA_RE = '(domingo|segunda(?:-feira)?|terca(?:-feira)?|quarta(?:-feira)?|quinta(?:-feira)?|sexta(?:-feira)?|sabado)';
const LGZ_REF_RE = '(anteontem|depois de amanha|ontem|amanha|hoje)';
const LGZ_REF = { anteontem: -2, ontem: -1, hoje: 0, amanha: 1, 'depois de amanha': 2 };
const LGZ_REF_NOME = { anteontem: 'anteontem', ontem: 'ontem', hoje: 'hoje', amanha: 'amanhã', 'depois de amanha': 'depois de amanhã' };
function lgzCalendario(t) {
  const a = new RegExp(LGZ_REF_RE + '\\s+(?:foi|e|eh|era|sera|seria|caiu|cai|cairia)\\s+(?:numa?\\s+|em\\s+|um\\s+|uma\\s+)?' + LGZ_DIA_RE).exec(t);
  if (!a) return null;
  const hoje = (lgzDia(a[2]) - LGZ_REF[a[1]] + 700) % 7;
  const q1 = new RegExp('que dia(?: da semana)?\\s+(?:e|eh|foi|sera|seria|cai|caira)\\s+' + LGZ_REF_RE).exec(t) || new RegExp(LGZ_REF_RE + '\\s+(?:e|eh|foi|sera|seria)\\s+(?:que|qual)\\s+dia').exec(t);
  const intro0 = 'Se ' + LGZ_REF_NOME[a[1]] + ' ' + (LGZ_REF[a[1]] < 0 ? 'foi' : LGZ_REF[a[1]] > 0 ? 'é' : 'é') + ' ' + LGZ_NOMES[lgzDia(a[2])] + ', então hoje é **' + LGZ_NOMES[hoje] + '**. ';
  const intro = a[1] === 'hoje' ? 'Hoje é ' + LGZ_NOMES[hoje] + '. ' : intro0;
  if (q1 && q1[1] !== a[1]) {
    const d = (hoje + LGZ_REF[q1[1]] + 700) % 7;
    return intro + (q1[1] === 'hoje' ? 'Logo, ' : 'Logo, ') + LGZ_REF_NOME[q1[1]] + ' ' + (LGZ_REF[q1[1]] < 0 ? 'foi' : 'é') + ' **' + LGZ_NOMES[d] + '**.';
  }
  const f = /(?:daqui a|dentro de|em|apos|depois de)\s+(\d{1,6})\s+(dias?|semanas?)/.exec(t) || null;
  const b = /(?:ha\s+(\d{1,6})\s+(dias?|semanas?)|(\d{1,6})\s+(dias?|semanas?)\s+(?:atras|antes))/.exec(t);
  if (f || b) {
    const sinal = f ? 1 : -1, num = Number(f ? f[1] : (b[1] || b[3])), un = (f ? f[2] : (b[2] || b[4])), dias = num * (/^semana/.test(un) ? 7 : 1) * sinal;
    const d = (((hoje + dias) % 7) + 7) % 7;
    return intro + (f ? 'Daqui a ' : 'Há ') + num + ' ' + un + ' (' + Math.abs(dias) + ' dias, resto ' + (Math.abs(dias) % 7) + ' na divisão por 7) ' + (f ? 'será' : 'foi') + ' **' + LGZ_NOMES[d] + '**.';
  }
  return null;
}
export function lgzResponder(texto) {
  const raw = String(texto || ''), t = raw.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
  let m;
  // Princípio da casa dos pombos (garantia de repetição)
  if ((m = /(?:meias?|pares?|objetos?|pessoas?|aniversarios?)[^?\n]{0,100}(?:4 cores|quatro cores|cores|categorias|meses)|(?:13 pessoas|treze pessoas)[^?\n]{0,60}(?:mes|aniversario)/.exec(t)) && /garant|mes|anivers|escuro|cores/.test(t)) {
    const q = (t.match(/(\d+)\s*(?:cores|meses|categorias)/) || [])[1];
    if (q && /meias?|objetos?/.test(t)) { const k=Number(q); return lgzR('Pelo princípio da casa dos pombos, para garantir dois itens na mesma categoria no pior caso, são necessários **' + (k+1) + '** itens: primeiro pode sair um de cada uma das ' + k + ' categorias; o próximo força a repetição.','logica-pombos'); }
    if (/13 pessoas|treze pessoas/.test(t)) return lgzR('Há 12 meses e 13 pessoas. Pelo princípio da casa dos pombos, pelo menos duas pessoas fazem aniversário no mesmo mês.','logica-pombos');
  }
  if ((m = (/monty hall/.test(t) || (/(?:tres|3) portas/.test(t) && /(?:premio|carro|cabra|apresentador|escolh)/.test(t))))) return lgzR('**Trocar é melhor.** Ao escolher inicialmente, a chance de acertar é 1/3 e a de o prêmio estar em uma das outras portas é 2/3. O apresentador, que sabe onde está o prêmio, abre uma porta perdedora entre as não escolhidas; ao trocar, você ganha nos 2/3 dos casos em que sua escolha inicial estava errada.','logica-monty-hall');
  // Calendário: "Se ontem foi domingo, que dia é amanhã?", "Hoje é terça: que dia será daqui a 100 dias?". Acha o dia de hoje pela afirmação e só então responde.
  { const cal = lgzCalendario(t); if (cal) return lgzR(cal, 'logica-calendario'); }
  // Ângulo entre ponteiros
  if (/(?:angulo|ponteiros?)/.test(t) && ((m = /(?:angulo|ponteiros?).{0,35}?(\d{1,2})\s*h(?:oras?)?\s*(\d{1,2})?/.exec(t)) || (m = /(\d{1,2})\s*h(\d{2})/.exec(t)))) {
    const h=Number(m[1])%12, min=Number(m[2]||0); if(min<60){ const a=Math.abs(30*h+0.5*min-6*min), x=Math.min(a,360-a); return lgzR('Ponteiro dos minutos: 6° × '+min+' = '+(6*min)+'°. Ponteiro das horas: 30° × '+h+' + 0,5° × '+min+' = '+(30*h+0.5*min)+'°. Menor ângulo: **'+String(x).replace('.',',')+'°**.','logica-relogio'); }
  }
  // Wason: regra condicional, identificar falsificador.
  if (/wason|cartas?\s+e\s+k\s+4\s+7/.test(t) || (/se uma carta tem vogal/.test(t) && /numero par/.test(t))) return lgzR('Vire **E** e **7**. E é a carta que pode violar a regra se tiver número ímpar; 7 é a carta que pode violá-la se tiver vogal no verso. K não importa (a regra não fala de consoantes) e 4 não precisa ser virada (a regra não afirma que todo número par tenha vogal).','logica-wason');
  // Josephus: eliminação de k em círculo; fórmula iterativa, índices iniciados em 0.
  if ((m = /josephus[^\d]{0,30}(\d+)[^\d]{0,20}(?:de\s+)?(\d+)/.exec(t)) || (m = /(\d+)\s+pessoas?\s+em\s+circulo[^.?!]{0,30}(?:de\s+)?(\d+)[^.?!]{0,15}(?:em\s+3|3 em 3)/.exec(t))) {
    const n=Number(m[1]), k=Number(m[2]); if(n>0&&n<=100000&&k>0&&k<=n){let j=0;for(let i=1;i<=n;i++)j=(j+k)%i;return lgzR('Pela recorrência de Josephus, J(1,'+k+')=0 e J(i,'+k+')=(J(i−1,'+k+')+'+k+') mod i. O sobrevivente (numeração iniciada em 1) é **'+(j+1)+'**.','logica-josephus');}
  }
  // Contagem combinatória
  if ((m = /(\d+)\s+pessoas?[^.?!]{0,100}(?:apertos? de mao|cumpriment|todos se cumprimentam)/.exec(t))) { const n=Number(m[1]); if(n<=100000)return lgzR('Cada aperto corresponde a um par distinto: C('+n+',2) = '+n+'×'+(n-1)+'/2 = **'+(n*(n-1)/2)+'** apertos de mão.','logica-contagem'); }
  if ((m = /(?:turno e returno|ida e volta)[^.?!]{0,50}(\d+)\s+times?/.exec(t))) { const n=Number(m[1]); if(n<=10000)return lgzR('Em turno e returno, cada par de times joga duas vezes: '+n+'×('+n+'−1) = **'+n*(n-1)+'** jogos.','logica-contagem'); }
  if ((m = /diagonais?[^.?!]{0,60}poligono(?: de)?\s*(\d+)\s+(?:lados|vertices)/.exec(t)) || (m = /poligono(?: de)?\s*(\d+)\s+(?:lados|vertices)[^.?!]{0,40}diagonais?/.exec(t))) { const n=Number(m[1]); if(n>=3&&n<=100000)return lgzR('Cada vértice liga-se por diagonal a n−3 vértices, e cada diagonal foi contada duas vezes: n(n−3)/2 = '+n+'×'+(n-3)+'/2 = **'+n*(n-3)/2+'** diagonais.','logica-contagem'); }
  // Problemas de idades traduzíveis em equação linear simples.
  if ((m = /pai[^.?!]{0,50}(\d+)\s+vezes?[^.?!]{0,30}filho[^.?!]{0,60}(?:daqui a|em)\s+(\d+)\s+anos?[^.?!]{0,30}(?:dobro|duas vezes)/.exec(t))) { const k=Number(m[1]), a=Number(m[2]), filho=a/(k-2), pai=k*filho; if(k>2&&Number.isInteger(filho))return lgzR('Se o filho tem x anos, o pai tem '+k+'x. Daqui a '+a+' anos: '+k+'x + '+a+' = 2(x + '+a+'), então x = '+filho+'. **Filho: '+filho+' anos; pai: '+pai+' anos.**','logica-idades'); }
  return null;
}
