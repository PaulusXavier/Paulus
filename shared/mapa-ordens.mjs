// Ordens em português para o mapa 3D de Boa Vista ("mostre a população", "destaque as escolas", "vá para o Centro", "gire para a direita").
//
//   interpretarOrdem(texto, ctx) -> { entendeu, acoes: [...], sobrou: [frases que não entendi] }
//   pareceOrdemDoMapa(texto)     -> true se a frase tem cara de ordem para o mapa (para o console decidir sem o contexto do mapa)
//   EXEMPLOS_ORDENS              -> frases de exemplo (ajuda no mapa e no console)
//
// Puro: não mexe em tela nem em rede, e nada é executado aqui. Quem executa é o próprio mapa (modelos/mapa-boa-vista-3d-didatico-v1.html),
// que só aceita as ações listadas abaixo; texto livre nunca vira código. O mapa embute este arquivo (scripts/montar-mapa-boa-vista.mjs),
// então ele não pode importar nada nem usar recurso do navegador.
//
// ctx = { bairros: [{ id, nome }], camadas: [{ id, nome, curto }] }  (o mapa passa o que ele tem; sem ctx só não acha bairro por nome)
//
// Ações: camada {id} · destaque {q} · limpar_destaque · bairro {id|null, aprox?} · aba {id} · alternar {que, estado: true|false|null}
//        vista {nome} · zoom {fator} · giro {graus|norte} · panorama · altura {pct|delta} · reiniciar · imagem
//        comentar (o mapa comenta o que está na tela e sugere ordens) · ranking {n, dir} · apresentar {estado} · cena {passo|ir} · cena_salvar · roteiro_auto · erro {msg}
//        vizinhos {id|null} (bairros que fazem divisa) · comparar {x, y|null} (compara dois bairros: A e B)

const semAcento = (t) => String(t == null ? '' : t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const norm = (t) => semAcento(t).replace(/[^a-z0-9%]+/g, ' ').replace(/\s+/g, ' ').trim();
// igual ao nome-chave dos bairros no gerador do mapa ("Trinta e Um de Março" = "31 de março"; "Doutor Silvio Leite" = "Silvio Leite")
const chaveBairro = (t) => norm(t).replace(/\btrinta e um\b/g, '31').replace(/\btreze\b/g, '13').replace(/^bairro (?:d[aeo]s? )?/, '').replace(/^(?:doutor|dr) /, '').trim();

const VERBOS = 'mostre|mostrar|mostra|exiba|exibir|destaque|destacar|realce|realcar|marque|ilumine|pinte|va|ir|leve|selecione|escolha|abra|abrir|ligue|ligar|desligue|desligar|ative|ativar|desative|desativar|esconda|esconder|oculte|ocultar|gire|girar|rotacione|vire|aproxime|aproximar|afaste|afastar|amplie|volte|reinicie|redefina|salve|salvar|baixe|exporte|apresente|apresentar|inicie|comece|avance|troque|mude|coloque|ponha|limpe|tire|remova|deixe|quero|ache|encontre|procure|busque|localize|defina|ajuste|aumente|diminua|reduza|pare|saia|encerre|incline|olhe|veja|ver|compare|liste|quais|qual|quantos|quantas|quanto|adicione|guarde|grave|crie|monte|gere|pule';

const NUMEROS = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10 };
const numeroDe = (s) => { const m = /\b(\d{1,3}|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez)\b/.exec(s); return m ? (NUMEROS[m[1]] || +m[1]) : null; };

// ------------------------------------------------------------------ vocabulário
// camada = o que pinta e levanta os bairros (os ids são os de METRICAS no mapa). Do mais específico para o mais geral.
const CAMADAS = [
  ['razao', /\b(?:meus dados|minha tabela|minha planilha|tabela|planilha)\b.*\bpor (?:equipamento|unidade)s?\b/],
  ['meus', /\b(?:meus dados|minha tabela|minha planilha|minha camada|a tabela|a planilha|tabela colada|dados da tabela)\b/],
  ['dens', /\blugares por km\b|\bdensidade de lugares\b/],
  ['haeq', /\bhabitantes por equipamentos?\b/],
  ['eqkm', /\bequipamentos? por km\b/],
  ['viaskm2', /\bvias? (?:principais )?por km2?\b|\bdensidade de vias\b|\bkm de vias? por km2?\b/],
  ['vias', /\b(?:km|quilometros|extensao|quantidade|ranking) de (?:vias|avenidas|rodovias)\b|\bvias (?:por bairro|em cada bairro)\b|\b(?:mais|menos) (?:vias|avenidas)\b|\bvias principais\b/],
  ['verde', /\bareas? verdes?\b|\bcobertura verde\b|\b(?:porcentagem|percentual|%) (?:de |da area em )?(?:parques|pracas)\b|\b(?:mais|menos) (?:parques|pracas)\b|\bparques e pracas\b/],
  ['igara', /\b(?:km|quilometros|extensao|quantidade) de (?:rios|igarapes|riachos)\b|\b(?:mais|menos) (?:rios|igarapes)\b|\b(?:rios|igarapes) por bairro\b|\bigarapes\b/],
  ['lagos', /\b(?:area|areas|porcentagem|percentual|%) (?:de |da area em )?(?:agua|lagos|acudes|lagoas)\b|\b(?:mais|menos) (?:lagos|acudes|lagoas)\b|\blagos e acudes\b/],
  ['mpd', /\bmoradores por domicilio\b|\bpessoas por (?:casa|domicilio)\b/],
  ['dpop', /\bdensidade (?:demografica|populacional)\b|\bhabitantes por km\b|\bhab km\b|\bmoradores por km\b|\bdensidade\b/],
  ['zona', /\bzonas?\b(?! rural)/],
  ['ct', /\bconselhos? tutelares?\b|\bterritorios? (?:do |dos )?conselhos?\b/],
  ['dp', /\bdistritos? policia(?:l|is)\b|\bcircunscricao\b|\bcircunscricoes\b/],
  ['cras', /\bterritorios? (?:de atuacao |de cobertura |de atendimento )?(?:do |dos )?cras\b|\bcobertura (?:do |dos )?cras\b|\bcras cristiana\b|\bbairros (?:do|de) cras\b/],
  ['macro', /\bmacro ?areas?\b|\bmacroregioes? de saude\b/],
  ['env', /\benvelhecimento\b|\bidosos por 100\b/],
  ['rdep', /\bdependencia\b|\bdependentes\b/],
  ['vagos', /\bvagos?\b|\bsem moradores\b|\bdesocupad[oa]s?\b|\bimoveis vazios\b/],
  ['pbranca', /\b(?:pessoas )?(?:brancas?|brancos)\b/],
  ['rendaMed', /\b(?:renda|rendimento)s? mediana\b|\bmediana (?:de |da )?(?:renda|rendimento)s?\b/],
  ['renda', /\brendas?\b|\brendimentos?\b|\bsalarios? minimos?\b|\bsalarios?\b/],
  ['pindig', /\b(?:percentual|porcentagem|proporcao) (?:de |da )?(?:pessoas )?indigenas?\b|\bindigenas? (?:em )?(?:porcentagem|percentual)\b|% (?:de )?indigenas?\b/],
  ['indig', /\bindigenas?\b/],
  ['ppp', /\bpretas? e pardas?\b|\bpretos e pardos\b/],
  ['ocup', /\bdomicilios ocupados\b/],
  ['dom', /\b(?:domicilios|casas|moradias|residencias)\b/],
  ['dcentro', /\bdistancia (?:do|ao|ate o) centro\b|\bkm do centro\b|\blonge do centro\b|\bperto do centro\b/],
  ['pop', /\b(?:populacao|moradores|habitantes|gente|demografia)\b/],
  ['c14', /\bcriancas?\b|\b0 a 14\b/],
  ['i60', /\bidos[oa]s?\b|\b60 anos\b|\bterceira idade\b/],
  ['rsex', /\bhomens por 100\b|\brazao de sexo\b/],
  ['alf', /\balfabetiz\w*|\banalfabet\w*/],
  ['agua', /\bagua\b/],
  ['esg', /\besgoto\b/],
  ['lixo', /\blixo\b/],
  ['obit', /\bobitos?\b|\bmortes?\b|\bmortalidade\b/],
  ['equip', /\bequipamentos?\b/],
  ['area', /\b(?:area|tamanho|extensao|km2)\b/],
  ['saude', /\bsaude\b/],
  ['educ', /\beducacao\b|\bescolas e creches\b/],
  ['social', /\bassistencia social\b/],
  ['tot', /\blugares(?: mapeados)?\b|\btotal de lugares\b/]
];
// tipos de unidade: por padrão viram DESTAQUE (onde ficam); com "ranking/mais/menos/quantidade" viram a camada de contagem
const EQUIP = /\b(?:cras|creas|abrigos?|caps|ubs|upa|hospitais|hospital|escolas?|creches?|delegacias?|postos? de saude|unidades? de saude|centros? pop|conselho tutelar|cad ?unico|policia|bombeiros)\b/;
const EQUIP_PARA_CAMADA = [[/\b(?:escolas?|creches?)\b/, 'educ'], [/\b(?:ubs|upa|hospitais|hospital|postos? de saude|unidades? de saude|caps)\b/, 'saude'], [/\b(?:cras|creas|abrigos?|centros? pop|conselho tutelar)\b/, 'social']];

const TOGGLES = [
  ['regua', /\b(?:regua|medir (?:a )?distancia|medida de distancia)\b/],
  ['nomes', /\bnomes? (?:das? |dos? )?(?:ruas?|avenidas?|vias|rios|igarapes|pracas?|pontes?)(?: e (?:ruas?|avenidas?|vias|rios|igarapes|pracas?|pontes?))*\b/],
  ['rotulos', /\b(?:rotulos?|nomes? dos bairros|nomes)\b/],
  ['numeros', /\b(?:numeros|valores)\b/],
  ['aneis', /\baneis\b/],
  ['vias', /\b(?:vias|avenidas|rodovias|estradas)(?: principais)?\b/],
  ['rios', /\b(?:rios|igarapes|lagos|lagoas|acudes|riachos|cursos? d agua)(?: e (?:lagos|lagoas|acudes|igarapes|rios))?\b/],
  ['parques', /\b(?:parques|pracas|jardins)(?: e (?:pracas|jardins|parques))?\b/],
  ['holo', /\b(?:holograma|hologram\w*|holografic\w*|prometheus|scanner)\b/],
  ['plano', /\b(?:plano|achat\w+)\b/],
  ['girar', /\b(?:girar|gire|giro|rotacao|rotacionar)\b(?!.*\b(?:direita|esquerda|graus|norte)\b)/]
];
const ABAS = [['ficha', /\bficha\b/], ['rank', /\branking\b|\bclassificacao\b/], ['licoes', /\blicoes?\b/], ['desafio', /\bdesafio\b/], ['dados', /\bdados\b/], ['equip', /\bequip\b|\baba (?:de )?equipamentos\b/]];

// ------------------------------------------------------------------ bairros
function distancia(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  let ant = []; for (let j = 0; j <= b.length; j++) ant[j] = j;
  for (let i = 1; i <= a.length; i++) { const at = [i]; for (let j = 1; j <= b.length; j++) at[j] = Math.min(ant[j] + 1, at[j - 1] + 1, ant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); ant = at; }
  return ant[b.length];
}
const PREFIXOS = /^(?:jardim|conjunto|residencial|parque|vila|loteamento|setor) /;
function indiceBairros(bairros) {
  const lista = [], conta = new Map();
  (bairros || []).forEach((b) => {
    const k = chaveBairro(b.nome); if (!k) return;
    lista.push({ id: b.id, nome: b.nome, k: k });
    const curto = k.replace(PREFIXOS, ''); if (curto !== k && curto.length >= 6) conta.set(curto, (conta.get(curto) || 0) + 1);
  });
  const chaves = [];
  lista.forEach((b) => {
    chaves.push({ k: b.k, b: b });
    const curto = b.k.replace(PREFIXOS, ''); if (curto !== b.k && curto.length >= 6 && conta.get(curto) === 1 && !lista.some((x) => x.k === curto)) chaves.push({ k: curto, b: b });
  });
  chaves.sort((a, b) => b.k.length - a.k.length);
  return { lista: lista, chaves: chaves };
}
function acharBairro(s, ind) {
  const sn = ' ' + s.replace(/\btrinta e um\b/g, '31').replace(/\btreze\b/g, '13') + ' ';
  for (const c of ind.chaves) { if (sn.indexOf(' ' + c.k + ' ') >= 0) return { b: c.b, k: c.k }; }
  return null;
}
function bairroAproximado(s, ind) {
  const m = /\b(?:para|pro|ao|no|na|do|da|de|bairro|ficha)\s+(?:o |a )?(?:bairro )?(?:d[aeo]s? )?([a-z0-9][a-z0-9 ]{3,40})$/.exec(s);
  if (!m) return null;
  const cand = m[1].replace(/^(?:o|a|os|as|bairro|ficha|do|da|de) /, '').trim();
  if (cand.length < 5) return { nome: cand, b: null };
  let melhor = null, md = 3;
  ind.chaves.forEach((c) => { const d = distancia(cand, c.k); if (d < md) { md = d; melhor = c.b; } });
  return { nome: cand, b: melhor };
}

// ------------------------------------------------------------------ uma frase = uma ou mais ações
function camadaDe(s, ctx) {
  for (const c of CAMADAS) if (c[1].test(s)) return c[0];
  for (const c of (ctx && ctx.camadas) || []) {                       // camadas que esta versão do mapa tiver e esta lista não conhecer
    const n = norm(c.curto || c.nome); if (n.length >= 6 && s.indexOf(n) >= 0) return c.id;
  }
  return null;
}
function estadoDe(s) {
  if (/\b(?:desligu\w*|desativ\w*|escond\w*|ocult\w*|tire|retire|remov\w*|sem|apague|pare de|desabilit\w*|nao mostr\w*)\b/.test(s)) return false;
  if (/\b(?:ligu\w*|ativ\w*|mostr\w*|exib\w*|coloqu\w*|ponha|habilit\w*|quero|com|inclua|deixe|mantenha)\b/.test(s)) return true;
  return null;
}

function frase(bruta, ind, ctx) {
  let s = norm(bruta).replace(/\b(?:por favor|pf|pfv|paulus|ei|ola|oi|agora|ai|ali|entao)\b/g, ' ').replace(/\s+/g, ' ').trim();
  if (!s) return [];
  const A = [];
  s = s.replace(/\b(?:no|do|ao) mapa\b/g, ' ').replace(/\bmapa\b/g, ' ').replace(/\s+/g, ' ').trim();

  // comentário e sugestão feitos pelo próprio mapa, sem IA ("o que você vê?", "comente o mapa", "me dê ideias")
  if (/\b(?:comente|comentar|comentario|analise|analisar|interprete|insights?|curiosidades?|resum\w+ (?:d[oa] )?(?:isso|tela|visao)|explique (?:o que )?(?:isso|esta?|a tela|o que aparece)|o que (?:voce )?(?:ve|esta vendo|mostra|esta mostrando|aparece|da para (?:ver|concluir))|sugira|sugestoes?|ideias|o que (?:eu )?(?:posso|devo) (?:ver|olhar|fazer|pedir))\b/.test(s)) return [{ a: 'comentar' }];

  // perguntas de conhecimento ("como funciona o CRAS?", "telefone do CRAS Centro") são do Paulus, não do mapa
  if ((/^(?:como|por que|porque|o que|oque|explique|me explique|quando|quem)\b|\b(?:telefone|endereco|contato|horario de funcionamento)\b/.test(s)) && !/\b(?:mostre|destaque|ligue|desligue|gire|aproxime|afaste)\b/.test(s)) return [];

  // reiniciar / imagem
  if (/\b(?:reinici\w*|redefin\w*|resete\w*|zere\w*|limpe tudo|volte ao (?:inicio|comeco|padrao)|tela inicial|do zero)\b/.test(s)) return [{ a: 'reiniciar' }];
  if (/\b(?:salv\w*|baix\w*|export\w*|gere|tire|faca)\b.*\b(?:imagem|png|foto|print|figura)\b|\b(?:imagem|png) do mapa\b/.test(s)) return [{ a: 'imagem' }];

  // apresentação e cenas (só se acendem se o mapa tiver a aba Cenas)
  if (/\b(?:pare|saia|sair|encerre|termine|feche|finalize)\b.*\bapresenta\w*/.test(s)) return [{ a: 'apresentar', estado: false }];
  if (/\b(?:salve|salvar|adicione|adicionar|guarde|grave|crie|criar)\b.*\bcena\b/.test(s) && !/\broteiro\b/.test(s)) return [{ a: 'cena_salvar' }];
  const irCena = /\b(?:va|ir|volte|pule|mostre|abra|abrir|leve)\b.*\b(?:cena|slide)\s*(?:numero\s*)?(\d{1,2}|um|dois|tres|quatro|cinco|seis|sete|oito|nove|dez)\b/.exec(s);
  if (irCena) return [{ a: 'cena', ir: numeroDe(irCena[1]) }];
  if (/\b(?:proxima|proximo|seguinte|avance|avancar)\b/.test(s) && /\b(?:cena|slide|pagina|apresentacao|avance)\b/.test(s)) return [{ a: 'cena', passo: 1 }];
  if (/\b(?:cena|slide) anterior\b|\bvolte (?:uma )?(?:cena|slide)\b|\bretroceda\b/.test(s)) return [{ a: 'cena', passo: -1 }];
  if (/\broteiro automatico\b|\b(?:monte|gere|crie) (?:o |um )?roteiro\b/.test(s)) return [{ a: 'roteiro_auto' }];
  if (/\b(?:apresent\w+|modo apresentacao)\b/.test(s) && /\b(?:apresente|apresentar|inicie|comece|abra|entre|ative|quero|vamos|modo apresentacao|apresentacao)\b/.test(s)) return [{ a: 'apresentar', estado: true }];

  // vizinhos e comparação entre dois bairros ("vizinhos do Centro", "compare o Centro com Mecejana", "Centro versus Mecejana")
  const RE_COMP = /\b(?:compar\w*|confront\w*|versus|vs)\b/, RE_VIZ = /\b(?:vizinh\w*|divisa|fronteira|limita\w* com)\b/;
  if (RE_COMP.test(s) || RE_VIZ.test(s)) {
    const sn = ' ' + s.replace(/\btrinta e um\b/g, '31').replace(/\btreze\b/g, '13') + ' ';
    const um = ind.chaves.length ? acharBairro(s, ind) : null;
    if (RE_COMP.test(s)) {
      const dois = um ? acharBairro(sn.replace(' ' + um.k + ' ', ' ').trim(), ind) : null;
      if (um && dois && dois.b.id !== um.b.id) {
        const ordem = sn.indexOf(' ' + um.k + ' ') <= sn.indexOf(' ' + dois.k + ' ') ? [um, dois] : [dois, um];   // A é o que a pessoa citou primeiro
        return [{ a: 'comparar', x: ordem[0].b.id, y: ordem[1].b.id }];
      }
      return [{ a: 'comparar', x: um ? um.b.id : null, y: null }];
    }
    return [{ a: 'vizinhos', id: um ? um.b.id : null }];
  }

  // destaque
  // limpar não encerra a frase: "limpe o destaque e vista de cima" ainda manda a vista
  const RE_LIMPA_DEST = /\b(?:limpe|remova|tire|apague|desfaca|cancele|desligue)\b.*?\b(?:destaque|realce|marcacao)\b(?:\s+(?:d[aeo]s?|em|n[oa]s?)\s+[a-z0-9]+)?|\bsem destaque\b/, RE_SOLTA = /\b(?:desselecione|limpe a selecao|solte o bairro|tire a selecao|nenhum bairro|feche a ficha)\b/;
  if (RE_LIMPA_DEST.test(s)) { A.push({ a: 'limpar_destaque' }); s = s.replace(RE_LIMPA_DEST, ' ').replace(/\s+/g, ' ').trim(); }
  if (RE_SOLTA.test(s)) { A.push({ a: 'bairro', id: null }); s = s.replace(RE_SOLTA, ' ').replace(/\s+/g, ' ').trim(); }
  if (!s && A.length) return A;

  // câmera
  const vistaM = /\b(?:de cima|aerea|aereo|superior)\b/.test(s) ? 'de cima' : /\b(?:de lado|lateral|de perfil)\b/.test(s) ? 'de lado' : /\b(?:inclinada|inclinado|obliqua|diagonal|perspectiva)\b/.test(s) ? 'inclinada' : null;
  if (vistaM && /\b(?:vista|visao|camera|angulo|ver|olhar|olhe|mostre|coloque|mude|troque|ponha|deixe|de)\b/.test(s)) A.push({ a: 'vista', nome: vistaM });
  if (/\b(?:cidade inteira|toda a cidade|visao geral|panorama|ver tudo|mapa inteiro|enquadre a cidade)\b/.test(s)) A.push({ a: 'panorama' });
  else if (/\b(?:aproxim\w*|amplie|ampliar|zoom(?: in| mais)?|mais perto|chegue mais perto)\b/.test(s)) A.push({ a: 'zoom', fator: /\bmuito\b/.test(s) ? 2.2 : /\bum pouco|\bpouco\b/.test(s) ? 1.25 : 1.5 });
  else if (/\b(?:afast\w*|zoom out|zoom menos|mais longe|reduza o zoom|diminua o zoom)\b/.test(s)) A.push({ a: 'zoom', fator: /\bmuito\b/.test(s) ? 1 / 2.2 : /\bum pouco|\bpouco\b/.test(s) ? 1 / 1.25 : 1 / 1.5 });
  const gir = /\b(?:gir\w+|rotacion\w+|vire|olhe)\b.*\b(?:direita|esquerda)\b|\b(?:direita|esquerda)\b.*\b(?:gir\w+|rotacion\w+)\b/.exec(s);
  if (gir) { const g = /\b(\d{1,3}) graus\b/.exec(s), meia = /\bmeia volta\b/.test(s); A.push({ a: 'giro', graus: (meia ? 180 : g ? +g[1] : 45) * (/\bdireita\b/.test(s) ? 1 : -1) }); }
  else if (/\b(?:norte para cima|alinhe ao norte|norte no topo|volte ao norte)\b/.test(s)) A.push({ a: 'giro', norte: true });
  const alt = /\b(?:altura|exagero|relevo)\b.*?\b(\d{1,3})\s*%?/.exec(s);
  if (alt) A.push({ a: 'altura', pct: Math.min(150, +alt[1]) });
  else if (/\b(?:aumente|suba|eleve|mais)\b.*\b(?:altura|exagero)\b|\bmais alto\b/.test(s)) A.push({ a: 'altura', delta: 25 });
  else if (/\b(?:diminua|reduza|baixe|menos)\b.*\b(?:altura|exagero)\b|\bmenos alto\b/.test(s)) A.push({ a: 'altura', delta: -25 });

  if (!alt && !A.some((x) => x.a === 'altura') && /\b(?:volte|devolva|restaur\w*|desfaca|de|dê)\b.*\b(?:altura|3 ?d|relevo)\b/.test(s)) A.push({ a: 'alternar', que: 'plano', estado: false });

  // chaves liga/desliga (a palavra "números" etc. só conta aqui, antes de procurar camada e bairro)
  let resto = s;
  const MEDIDA_FISICA = /\b(?:ranking|mais|menos|maior|maiores|menor|menores|quais|quanto|quantos|quantas|porcentagem|percentual|km|quilometros|extensao|quantidade|densidade|area|areas|por bairro|por km|por km2|km2|em cada bairro)\b|%/;
  TOGGLES.forEach((t) => {
    if (!t[1].test(resto)) return;
    if (/^(?:vias|rios|parques)$/.test(t[0]) && MEDIDA_FISICA.test(resto)) return;   // "bairros com mais parques" pede a camada, não o desenho das vias, rios e parques
    if (t[0] === 'plano' && /\b(?:volte|devolva|restaur\w*|desfaca|de|tire|sem)\b.*\b(?:altura|3 ?d|relevo)\b|\bcom altura\b/.test(resto)) { A.push({ a: 'alternar', que: 'plano', estado: false }); resto = resto.replace(t[1], ' '); return; }
    if (A.some((x) => x.a === 'altura') && t[0] === 'plano') return;
    A.push({ a: 'alternar', que: t[0], estado: t[0] === 'plano' && /\b(?:deixe|ponha|coloque|fique)\b/.test(resto) && estadoDe(resto) !== false ? true : estadoDe(resto) });
    resto = resto.replace(t[1], ' ').replace(/\b(?:com|sem|os|as)\b/g, ' ');
  });
  resto = resto.replace(/\s+/g, ' ').trim();

  // bairro (antes de tirar "distância do centro" da frase, para o Centro não virar o bairro por engano)
  const restoSemDist = resto.replace(/\bdistancia (?:do|ao|ate o) centro\b|\bkm do centro\b|\blonge do centro\b|\bperto do centro\b/g, ' ');
  const ba = ind.chaves.length ? acharBairro(restoSemDist, ind) : null;
  let semBairro = restoSemDist; if (ba) semBairro = (' ' + semBairro + ' ').replace(' ' + ba.k + ' ', ' ').replace(/\b(?:no|na|do|da|de|em|ao|bairro)\s*$/, ' ').replace(/\s+/g, ' ').trim();

  // aba
  const abaCita = /\b(?:aba|painel|guia)\b/.test(resto), abrir = /\b(?:abra|abrir|va para|ir para|troque para|mude para)\b/.test(resto);
  for (const ab of ABAS) {
    if (!ab[1].test(resto)) continue;
    if (ab[0] === 'rank' || ((abaCita || abrir) && !(ab[0] === 'dados' && /\bmeus dados\b/.test(resto)))) { if (!(ab[0] === 'dados' && !abaCita && !abrir)) { A.push({ a: 'aba', id: ab[0] }); break; } }
  }

  // camada
  const paraCamada = ba ? (' ' + resto + ' ').replace(' ' + ba.k + ' ', ' ').replace(/\s+/g, ' ').trim() : resto;
  let cam = camadaDe(paraCamada, ctx);
  const comEquip = EQUIP.test(semBairro);
  const querRanking = /\b(?:maior|maiores|menor|menores|mais|menos|top|ranking|primeiros?|principais|quais bairros|qual bairro|pior|piores|melhor|melhores)\b/.test(semBairro) && /\bbairros?\b|\bqual\b|\bquais\b|\btop\b/.test(semBairro);
  const camadaExplicita = /\b(?:camada|quantidade|quantos|quantas|contagem|mapa de calor)\b/.test(semBairro);

  if (comEquip && !cam && !querRanking && !camadaExplicita) {
    // "destaque as escolas", "onde ficam os CRAS", "mostre os CAPS": vira destaque (termo limpo para o buscador do mapa)
    let q = semBairro.replace(/\b(?:destaque|destacar|realce|realcar|marque|ilumine|pinte|onde fica|onde ficam|onde esta|onde estao|localize|ache|encontre|procure|busque|mostre|mostrar|exiba|exibir|veja|ver|quero|quais|todos|todas|os|as|o|a|unidades?|de|da|do|dos|das|em|nos|nas|no|na|e)\b/g, ' ').replace(/\s+/g, ' ').trim();
    const orig = norm(bruta).replace(/\b(?:no|do|ao) mapa\b/g, ' ');
    // se sobrou algo além do tipo (ex.: nome de uma unidade), usa o texto limpo; senão a própria palavra do tipo
    if (!q) { const m = EQUIP.exec(orig); q = m ? m[0] : ''; }
    if (q) { A.push({ a: 'destaque', q: q }); if (ba) A.push({ a: 'bairro', id: ba.b.id }); return A; }
  }
  if (!cam && comEquip && (querRanking || camadaExplicita)) { for (const e of EQUIP_PARA_CAMADA) if (e[0].test(semBairro)) { cam = e[1]; break; } if (!cam) cam = 'equip'; }
  if (cam) A.push({ a: 'camada', id: cam });

  if (querRanking && !A.some((x) => x.a === 'bairro')) {
    const plural = /\b(?:maiores|menores|piores|melhores|quais|principais|primeiros|top)\b/.test(semBairro);
    A.push({ a: 'ranking', n: Math.min(10, numeroDe(semBairro.replace(/\b0 a 14\b|\b60 anos\b|\b100\b/g, ' ')) || (plural ? 5 : 1)), dir: /\b(?:menor|menores|menos|pior|piores|minimo)\b/.test(semBairro) ? 'menor' : 'maior' });
  }

  if (ba) A.push({ a: 'bairro', id: ba.b.id });
  else if (!A.length && /\b(?:va para|ir para|leve|selecione|escolha|ficha d[aeo]|abra o bairro|mostre o bairro|bairro)\b/.test(semBairro)) {
    const ap = bairroAproximado(semBairro, ind);
    if (ap && ap.b) A.push({ a: 'bairro', id: ap.b.id, aprox: true });
    else if (ap) A.push({ a: 'erro', msg: 'Não achei o bairro "' + ap.nome + '".' });
  }
  return A;
}

// ------------------------------------------------------------------ frase inteira
function partir(texto) {
  const bruto = semAcento(String(texto || '').slice(0, 600));
  return bruto.split(new RegExp('[;.!?]+|\\s+e depois\\s+|\\s+depois\\s+|\\s+em seguida\\s+|,\\s*(?=(?:' + VERBOS + ')\\b)|\\s+e\\s+(?=(?:' + VERBOS + '|comente|analise|sugira|o que (?:voce )?ve)\\b)')).map((p) => p.trim()).filter(Boolean);
}

export function interpretarOrdem(texto, ctx) {
  const ind = indiceBairros(ctx && ctx.bairros), acoes = [], sobrou = [];
  const partes = partir(texto);
  partes.forEach((p) => { const a = frase(p, ind, ctx); if (a.length) a.forEach((x) => acoes.push(x)); else sobrou.push(p); });
  return { entendeu: acoes.length > 0, acoes: acoes, sobrou: sobrou };
}

// Ações propostas por fora (a IA do Paulus): só passa o que estiver na lista fechada, com valores dentro de limites e ids que o mapa realmente tem.
// opcoes.ia = true tira as ações com efeito colateral (salvar imagem, salvar cena, reiniciar tudo). Texto livre nunca vira código.
const SO_USUARIO = new Set(['imagem', 'cena_salvar', 'roteiro_auto', 'reiniciar', 'erro']);
export function sanearAcoes(lista, ctx, opcoes) {
  const ia = !!(opcoes && opcoes.ia), saida = [];
  if (!Array.isArray(lista)) return saida;
  const bairros = new Set(((ctx && ctx.bairros) || []).map((b) => String(b.id))), camadas = new Set(((ctx && ctx.camadas) || []).map((c) => String(c.id)));
  const abas = new Set(ABAS.map((x) => x[0])), togs = new Set(TOGGLES.map((x) => x[0]));
  const num = (v, min, max) => { const n = Number(v); return isFinite(n) ? Math.min(max, Math.max(min, n)) : null; };
  for (const x of lista.slice(0, 12)) {
    if (!x || typeof x !== 'object' || typeof x.a !== 'string') continue;
    if (ia && SO_USUARIO.has(x.a)) continue;
    switch (x.a) {
      case 'camada': if (camadas.has(String(x.id)) && x.id !== 'meus' && x.id !== 'razao') saida.push({ a: 'camada', id: String(x.id) }); break;
      case 'destaque': { const q = String(x.q == null ? '' : x.q).replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80); if (q) saida.push({ a: 'destaque', q: q }); break; }
      case 'limpar_destaque': case 'panorama': case 'comentar': case 'cena_salvar': case 'roteiro_auto': case 'reiniciar': case 'imagem': saida.push({ a: x.a }); break;
      case 'bairro': if (x.id == null) saida.push({ a: 'bairro', id: null }); else if (bairros.has(String(x.id))) saida.push({ a: 'bairro', id: x.id }); break;
      case 'aba': if (abas.has(x.id)) saida.push({ a: 'aba', id: x.id }); break;
      case 'alternar': if (togs.has(x.que)) saida.push({ a: 'alternar', que: x.que, estado: typeof x.estado === 'boolean' ? x.estado : null }); break;
      case 'vista': if (['inclinada', 'de cima', 'de lado'].includes(x.nome)) saida.push({ a: 'vista', nome: x.nome }); break;
      case 'zoom': { const f = num(x.fator, 0.3, 3); if (f != null) saida.push({ a: 'zoom', fator: f }); break; }
      case 'giro': if (x.norte === true) saida.push({ a: 'giro', norte: true }); else { const g = num(x.graus, -360, 360); if (g != null) saida.push({ a: 'giro', graus: Math.round(g) }); } break;
      case 'altura': { const p = x.pct != null ? num(x.pct, 0, 150) : null, d = x.delta != null ? num(x.delta, -150, 150) : null; if (p != null) saida.push({ a: 'altura', pct: Math.round(p) }); else if (d != null) saida.push({ a: 'altura', delta: Math.round(d) }); break; }
      case 'ranking': { const n = num(x.n, 1, 10); if (n != null) saida.push({ a: 'ranking', n: Math.round(n), dir: x.dir === 'menor' ? 'menor' : 'maior' }); break; }
      case 'apresentar': saida.push({ a: 'apresentar', estado: x.estado !== false }); break;
      case 'cena': { const i = x.ir != null ? num(x.ir, 1, 50) : null, ps = x.passo != null ? num(x.passo, -1, 1) : null; if (i != null) saida.push({ a: 'cena', ir: Math.round(i) }); else if (ps) saida.push({ a: 'cena', passo: ps > 0 ? 1 : -1 }); break; }
      case 'vizinhos': if (x.id == null) saida.push({ a: 'vizinhos', id: null }); else if (bairros.has(String(x.id))) saida.push({ a: 'vizinhos', id: String(x.id) }); break;
      case 'comparar': { const bx = x.x != null && bairros.has(String(x.x)) ? String(x.x) : null, by = x.y != null && bairros.has(String(x.y)) && String(x.y) !== bx ? String(x.y) : null; if (bx || x.x == null) saida.push({ a: 'comparar', x: bx, y: by }); break; }
      case 'erro': saida.push({ a: 'erro', msg: String(x.msg || '').slice(0, 200) }); break;
      default: break;
    }
  }
  return saida;
}

// Decisão rápida (sem o contexto do mapa) de quem só precisa saber se vale mandar a frase para o mapa aberto.
const RE_PARECE = new RegExp('^(?:' + VERBOS + '|proxima|proximo|anterior|cena|slide|top|ranking|vizinhos?)\\b');
const RE_ASSUNTO = /\b(?:regua|camada|bairros?|mapa|populacao|moradores|habitantes|idos[oa]s?|criancas?|densidade|domicilios|escolas?|creches?|cras|creas|caps|ubs|hospitais|abrigos?|delegacias?|destaque|rotulos?|numeros|aneis|vias|rios|igarapes|lagos|parques|pracas|plano|vista|zoom|cena|roteiro|apresent\w*|ranking|esgoto|agua|lixo|alfabetiz\w*|indigenas?|centro|panorama|tabela|planilha|norte|direita|esquerda|altura)\b/;
export function pareceOrdemDoMapa(texto) {
  const s = norm(String(texto || '').slice(0, 400)); if (!s || s.split(' ').length > 40) return false;
  if (/\b(?:como|por que|porque|o que e|o que significa|explique|me explique|quando|quem|onde fica o cras de|telefone|endereco)\b/.test(s) && !/\b(?:mostre|destaque|ligue|desligue)\b/.test(s)) return false;
  if (/\b(?:comente|comentar|analise|interprete|sugira|sugestoes|insights?)\b.*\bmapa\b|\bo que (?:voce )?ve\b.*\bmapa\b/.test(s)) return true;
  return RE_PARECE.test(s) && RE_ASSUNTO.test(s);
}

// Com o mapa aberto, conversa livre sobre ele ("onde faltam creches?", "qual bairro tem mais crianças?") também vai ao mapa, onde a IA do Paulus ajuda.
// Perguntas de conhecimento (norma, telefone, "o que é...") continuam com o Paulus.
export function pareceConversaDoMapa(texto) {
  const s = norm(String(texto || '').slice(0, 400)); if (!s || s.split(' ').length > 40) return false;
  if (/\b(?:telefone|endereco|horario|contato|como funciona|o que e|o que significa|por que|porque|quem|norma|lei|portaria|decreto)\b/.test(s)) return false;
  return RE_ASSUNTO.test(s) || /\bmapa\b/.test(s);
}

export const EXEMPLOS_ORDENS = [
  'mostre a população', 'quais os 5 bairros com mais idosos', 'destaque as escolas', 'vá para o Centro', 'vista de cima',
  'ligue os números e esconda os nomes', 'gire para a direita', 'aproxime', 'mostre minha tabela', 'salve a imagem', 'apresente', 'modo holograma', 'esconda os rios', 'mostre as vias', 'mostre a área verde'
];
