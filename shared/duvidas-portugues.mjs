// Dúvidas frequentes de português ("mas ou mais?", "quando usar crase?"), respondidas no aparelho: sem IA, sem rede e sem gastar cota.
// Só responde quando a pergunta é claramente sobre uma das fichas; o resto continua com os roteiros e a IA.
//   dpResponder(texto) -> { texto, avisos } | null

// [termos (sem acento, minúsculos), resposta]
const DP_FICHAS = [
  [['mas', 'mais'], '**mas** = porém: "Fui, mas voltei cedo."\n**mais** = quantidade, o contrário de menos: "Preciso de mais tempo."\nTeste: troque por "porém"; se couber, é "mas".'],
  [['mal', 'mau'], '**mal** é o contrário de **bem**: "dormiu mal", "o mal-estar".\n**mau** é o contrário de **bom**: "um mau dia", "mau humor".\nTeste: troque por bem ou bom.'],
  [['porque', 'por que', 'porque e por que', 'porques', 'os porques', 'por ques', 'uso dos porques', 'o porque'], '**por que**: em pergunta ou quando cabe "por qual motivo": "Por que faltou?", "Não sei por que faltou."\n**porque**: explica, responde: "Faltou porque adoeceu."\n**por quê**: no fim da frase: "Faltou por quê?"\n**porquê**: substantivo, com artigo: "o porquê da falta".'],
  [['ha', 'a'], '**há** indica tempo passado ou "existe": "Cheguei há duas horas", "há vagas".\n**a** indica tempo futuro ou distância: "Volto daqui a duas horas", "moro a 2 km".\nEvite "há dois anos atrás": "há" já diz que passou.'],
  [['onde', 'aonde'], '**onde** = lugar em que se está: "Onde você mora?"\n**aonde** = lugar para onde se vai (verbo que pede "a"): "Aonde você vai?"'],
  [['a fim', 'afim'], '**a fim de** = para, com vontade de: "Veio a fim de atualizar o cadastro."\n**afim** = semelhante, com afinidade: "áreas afins".'],
  [['senao', 'se nao'], '**senão** = caso contrário, a não ser: "Corra, senão perde o ônibus."\n**se não** = caso não: "Se não puder vir, avise."'],
  [['ao inves de', 'em vez de', 'ao inves', 'em vez'], '**em vez de** = no lugar de (vale para qualquer troca): "Em vez de ligar, mandou mensagem."\n**ao invés de** = ao contrário de (só para opostos): "Ao invés de subir, desceu."\nNa dúvida, use "em vez de".'],
  [['sessao', 'secao', 'cessao', 'seccao'], '**sessão**: período de tempo de uma reunião ou atendimento: "sessão de grupo".\n**seção** (ou secção): parte, setor: "seção de protocolo".\n**cessão**: ato de ceder: "cessão de servidor".'],
  [['descricao', 'discricao'], '**descrição** = ato de descrever: "descrição da situação".\n**discrição** = reserva, ser discreto: "atender com discrição".'],
  [['descriminar', 'discriminar'], '**discriminar** = distinguir ou segregar: "discriminar os valores".\n**descriminar** = deixar de ser crime.'],
  [['ratificar', 'retificar'], '**ratificar** = confirmar: "ratifico o parecer".\n**retificar** = corrigir: "retificar o endereço".'],
  [['iminente', 'eminente'], '**iminente** = prestes a acontecer: "risco iminente".\n**eminente** = ilustre, destacado: "eminente professora".'],
  [['mandado', 'mandato'], '**mandado** = ordem escrita de autoridade: "mandado judicial".\n**mandato** = período ou poderes de um representante: "mandato de conselheiro".'],
  [['cumprimento', 'comprimento'], '**cumprimento** = saudação ou ato de cumprir: "cumprimento do prazo".\n**comprimento** = medida: "comprimento da sala".'],
  [['tachar', 'taxar'], '**tachar** = qualificar (em geral mal): "foi tachado de negligente".\n**taxar** = cobrar taxa ou fixar preço.'],
  [['trafego', 'trafico'], '**tráfego** = trânsito: "tráfego intenso".\n**tráfico** = comércio ilegal.'],
  [['infringir', 'infligir'], '**infringir** = desrespeitar: "infringir a norma".\n**infligir** = aplicar pena ou sofrimento: "infligir castigo".'],
  [['deferir', 'diferir'], '**deferir** = conceder: "pedido deferido".\n**diferir** = ser diferente ou adiar.'],
  [['meio', 'meia', 'meio cansada', 'meia cansada'], '**meio** = um pouco (não varia): "Ela está meio cansada."\n**meia** = metade: "meia hora", "meio-dia e meia".'],
  [['menos', 'menas'], 'O certo é sempre **menos**: "menos pessoas". "Menas" não existe.'],
  [['anexo', 'anexa', 'em anexo'], '**anexo** concorda com o nome: "Segue anexa a ficha", "seguem anexos os relatórios".\n**em anexo** não varia: "segue em anexo a ficha".'],
  [['obrigado', 'obrigada'], 'Quem agradece decide: homem diz **obrigado**, mulher diz **obrigada**.'],
  [['para eu', 'para mim', 'para eu fazer', 'para mim fazer'], 'Antes de verbo no infinitivo, quem faz a ação é **eu**: "para eu fazer".\n**mim** fica quando não há ação dele: "Trouxe para mim."'],
  [['entre eu e voce', 'entre mim e voce', 'entre eu e ele', 'entre mim e ele'], 'Depois de "entre", use o pronome oblíquo: **entre mim e você**, "entre mim e ele".'],
  [['houve', 'houveram'], '**haver** no sentido de existir ou acontecer fica no singular: "Houve muitas faltas", "havia dez pessoas".\n"Houveram faltas" está errado.'],
  [['faz', 'fazem', 'faz dois anos', 'fazem dois anos'], '**fazer** indicando tempo fica no singular: "Faz dois anos", "vai fazer três meses".'],
  [['a nivel de', 'em nivel de'], 'Evite "a nível de". Use **em nível** quando há níveis de fato ("em nível federal"); nos outros casos, diga direto: "na equipe", "quanto a".'],
  [['de encontro a', 'ao encontro de', 'de encontro', 'ao encontro'], '**ao encontro de** = a favor: "A proposta vai ao encontro do que pensamos."\n**de encontro a** = contra, em choque: "O carro foi de encontro ao muro."'],
  [['excecao', 'excessao'], 'O certo é **exceção**. Já **excesso** se escreve com "ss".'],
  [['privilegio', 'previlegio'], 'O certo é **privilégio**.'],
  [['beneficente', 'beneficiente'], 'O certo é **beneficente**.'],
  [['empecilho', 'impecilho'], 'O certo é **empecilho**.'],
  [['reivindicar', 'reinvindicar'], 'O certo é **reivindicar**.'],
  [['a ver', 'haver'], '**a ver** = ter relação: "Isso não tem nada a ver."\n**haver** = existir: "Deve haver vagas."'],
  [['acerca de', 'a cerca de', 'ha cerca de', 'acerca', 'ha cerca'], '**acerca de** = sobre: "Falamos acerca do benefício."\n**a cerca de** = aproximadamente (distância ou futuro): "a cerca de 2 km".\n**há cerca de** = faz aproximadamente: "há cerca de um ano".'],
  [['tampouco', 'tao pouco'], '**tampouco** = também não: "Não ligou, tampouco veio."\n**tão pouco** = muito pouco: "Ganha tão pouco."'],
  [['demais', 'de mais'], '**demais** = muito ou os outros: "falou demais", "os demais servidores".\n**de mais** = o contrário de "de menos": "nada de mais".'],
  [['a medida que', 'na medida em que', 'a medida em que'], '**à medida que** = à proporção que: "Melhora à medida que participa."\n**na medida em que** = porque, já que.\n"À medida em que" está errado.'],
  [['sob', 'sobre'], '**sob** = embaixo de: "sob sigilo", "sob orientação".\n**sobre** = em cima de ou a respeito de: "sobre a mesa", "falar sobre a família".'],
  [['se eu ver', 'se eu vir', 'quando eu ver', 'quando eu vir'], 'No futuro do subjuntivo, o verbo **ver** faz **vir**: "Se eu vir a família, aviso."\nJá o verbo **vir** faz **vier**: "Quando eu vier."'],
  [['interviu', 'interveio'], 'O certo é **interveio**: "intervir" segue o verbo "vir" (veio, interveio).'],
  [['manteu', 'manteve'], 'O certo é **manteve**: "manter" segue o verbo "ter" (teve, manteve).'],
  [['reouve', 'reaveu'], 'O certo é **reouve**: "reaver" segue o verbo "haver".'],
  [['bastante', 'bastantes'], '**bastante** = muito (não varia): "bastante cansados".\nVaria quando equivale a "muitos": "bastantes famílias".'],
  [['quite', 'quites'], '**quite** concorda com a pessoa: "estou quite", "estamos quites".'],
  [['e proibido', 'e proibida', 'e proibido entrada', 'e proibida a entrada', 'e necessario', 'e necessaria'], 'Sem artigo, fica no masculino: "É proibido entrada", "É necessário paciência".\nCom artigo, concorda: "É proibida **a** entrada", "É necessária **a** paciência".'],
  [['so', 'sos', 'a sos'], '**só** = sozinho varia ("elas ficaram sós"); **só** = somente não varia ("só elas vieram").'],
  [['este', 'esse', 'esta e essa', 'isto', 'isso'], '**este/isto**: perto de quem fala, tempo atual ou o que ainda será dito.\n**esse/isso**: perto de quem ouve ou o que já foi dito: "Faltou. Isso preocupa."'],
  [['traz', 'tras'], '**traz** = do verbo trazer: "Ela traz os documentos."\n**trás** = parte posterior: "ficou para trás".'],
  [['viagem', 'viajem'], '**viagem** = substantivo: "boa viagem".\n**viajem** = verbo: "que eles viajem bem".'],
  [['concerto', 'conserto'], '**concerto** = apresentação musical.\n**conserto** = reparo.'],
  [['censo', 'senso'], '**censo** = contagem da população: "Censo SUAS".\n**senso** = juízo: "bom senso".'],
  [['acento', 'assento'], '**acento** = sinal gráfico.\n**assento** = lugar para sentar.'],
  [['ascender', 'acender'], '**ascender** = subir.\n**acender** = pôr fogo ou ligar.'],
  [['flagrante', 'fragrante'], '**flagrante** = no ato.\n**fragrante** = perfumado.'],
  [['absolver', 'absorver'], '**absolver** = inocentar.\n**absorver** = sugar, assimilar.'],
  [['imergir', 'emergir'], '**imergir** = mergulhar.\n**emergir** = vir à tona.'],
  [['precedente', 'procedente'], '**precedente** = que vem antes.\n**procedente** = que tem fundamento ou vem de um lugar.'],
  [['espectador', 'expectador'], '**espectador** = quem assiste.\n**expectador** = quem está na expectativa.'],
  [['concertesa', 'com certeza', 'concerteza'], 'O certo é **com certeza**, separado.'],
  [['de repente', 'derrepente'], 'O certo é **de repente**, separado.'],
  [['a partir', 'apartir'], 'O certo é **a partir**, separado e sem crase.'],
  [['por isso', 'porisso'], 'O certo é **por isso**, separado.'],
  [['mendigo', 'mendingo'], 'O certo é **mendigo**. Em documento, prefira "pessoa em situação de rua", quando for o caso.'],
  [['meteorologia', 'metereologia'], 'O certo é **meteorologia**.'],
  [['cabeleireiro', 'cabelereiro'], 'O certo é **cabeleireiro**.'],
  [['asterisco', 'asterico'], 'O certo é **asterisco**.'],
  [['prazeroso', 'prazeiroso'], 'O certo é **prazeroso**.'],
  [['crase', 'a crase'], '**Crase** é a fusão da preposição "a" com o artigo "a": **à**.\nTeste: troque a palavra feminina por uma masculina; se aparecer "ao", há crase: "fui à escola" (fui ao mercado).\nHá crase em horas ("às 8h") e em "à tarde", "à noite", "às vezes".\nNão há antes de palavra masculina, verbo ou pronome como "ela", "você", "essa".']
];

const DP_INDICE = new Map();
for (const [termos, resposta] of DP_FICHAS) for (const t of termos) DP_INDICE.set(t, resposta);

function dpNormal(s) {
  return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/["“”'‘’*]/g, '').replace(/\s+/g, ' ').trim().replace(/[?.!]+$/, '').trim();
}
const DP_INICIO = /^(?:(?:qual (?:e )?)?(?:o |a )?(?:certo|correto|correta|forma certa|forma correta)(?: e)?|como (?:se )?(?:escreve|fala|diz)|(?:eu )?(?:devo )?(?:escrevo|escrever|uso|usar|falo|falar|digo|dizer)|e|se escreve)\s*[:,]?\s+/;

// devolve a ficha só quando TODAS as alternativas são dela
function dpMesma(termos) {
  let achada = null;
  for (const bruto of termos) {
    const r = DP_INDICE.get(bruto.trim().replace(/^[:,]\s*/, ''));
    if (!r || (achada && r !== achada)) return null;
    achada = r;
  }
  return achada;
}

export function dpResponder(texto) {
  const t = dpNormal(texto);
  if (!t || t.length > 120) return null;
  let r = null, m;
  if ((m = /^(?:me )?(?:explique|explica|ensine|ensina)(?: me)? (?:sobre )?(?:o uso d[aeo]s? |a diferenca entre |o |a |os )?(.+)$/.exec(t)) ||
      (m = /^(?:como (?:se )?(?:usa|usar|uso)|regras? d[aeo]s?|uso d[aeo]s?) (?:o |a |os )?(.+)$/.exec(t))) r = dpMesma(m[1].split(/ (?:ou|e) /));
  else if ((m = /^(.+?) e (.+?),? qual (?:e )?a diferenca$/.exec(t))) r = dpMesma([m[1], m[2]]);
  else if ((m = /^(?:qual (?:e )?)?(?:a )?diferenca (?:entre|de) (.+?) (?:e|para) (.+)$/.exec(t))) r = dpMesma([m[1], m[2]]);
  else if ((m = /^quando (?:(?:eu )?(?:devo )?(?:usar|uso|usa|se usa|utilizar|colocar|coloco)) (?:o |a )?(.+)$/.exec(t))) r = dpMesma(m[1].split(/ (?:ou|e) /));
  else if (/ ou /.test(t)) {
    const semInicio = t.replace(DP_INICIO, '');
    r = dpMesma(semInicio.split(' ou ')) || dpMesma(t.split(' ou '));
  }
  return r ? { texto: r, avisos: ['Resposta de uma ficha de português guardada neste aparelho.'] } : null;
}
