// Modelos 3D didáticos (v0.20.0; mapa 3D de Roraima em v0.21.0): o Paulus tem modelos-base prontos (arquivos .html em modelos/) e, quando a pessoa pede
// "me manda o modelo 3D do sistema solar", o programa reconhece o pedido NO APARELHO, sem IA e sem rede, e devolve o arquivo
// para baixar. O código do modelo nunca passa pela IA (são milhares de linhas; um modelo gratuito não as reproduz com fidelidade).
// Tema novo: o Paulus entrega a base (o Sistema Solar, ou o mapa de Roraima quando o pedido é de mapa), explica o que trocar e manda montar o arquivo completo no Claude, no chat.
//
//   lerPedidoDeModelo(texto)    -> { modelo, tema, novoTema } ou null
//   respostaDeModelo(texto)     -> { texto, modelo, novoTema, avisos } ou null
//   urlDoModelo(modelo, base)   -> endereço do arquivo (base padrão: "modelos/")
//
// Perguntas sobre dados, lições, roteiro, adaptação ou revisão NÃO são tratadas aqui: seguem para a IA com as habilidades
// modelo-3d-didatico, modelo-3d-didatico-dados e modelo-3d-didatico-qualidade.

import { normalizar } from './busca.mjs';

export const MODELOS_3D = [
  {
    id: 'sistema-solar',
    nome: 'Sistema Solar 3D · Edição Didática',
    versao: 'v6',
    arquivo: 'sistema-solar-3d-didatico-v6.html',
    resumo: 'Sol, oito planetas, Plutão, luas e o cometa Halley em 3D, com ficha de cada corpo, laboratório de gravidade e distância, lições guiadas, quiz e comparação de tamanhos.',
    recursos: [
      'visão 3D com arraste e zoom',
      'ficha de cada corpo (estatísticas, composição, camadas, conceito didático)',
      'laboratório de gravidade, peso, salto e tempo de viagem',
      'lições guiadas e quiz',
      'comparação de tamanhos',
      'órbitas, rastros, rótulos, zona habitável, inclinação do eixo e escala real',
      'temas de cor e controle de velocidade'
    ],
    // assuntos que o modelo cobre (já normalizados: sem acento, minúsculos)
    assuntos: ['sistema solar', 'planeta', 'planetas', 'sol', 'astronomia', 'orbita', 'orbitas', 'luas', 'cometa']
  },
  {
    id: 'mapa-roraima',
    nome: 'Roraima 3D · Edição Didática',
    versao: 'v1',
    arquivo: 'mapa-roraima-3d-didatico-v1.html',
    resumo: 'Mapa 3D de Roraima com os 15 municípios em relevo: a altura e a cor mostram população, área, densidade ou percentual indígena, com ficha de cada município, ranking, lições guiadas e desafio.',
    recursos: [
      'mapa 3D com arraste, giro e zoom (mouse, toque e teclado)',
      'altura e cor por população, área, densidade ou % indígena',
      'ficha de cada município (população, área, densidade, notas)',
      'ranking ordenável pelo mesmo critério',
      'lições guiadas (capital, território, densidade, povos indígenas, fronteiras)',
      'desafio com perguntas e jogo de achar o município no mapa',
      'modo plano, nomes ligados ou desligados e bússola'
    ],
    assuntos: ['roraima', 'mapa', 'municipios', 'estado de roraima']
  },
  {
    id: 'mapa-boa-vista',
    nome: 'Boa Vista 3D · Edição Didática',
    versao: 'v1',
    arquivo: 'mapa-boa-vista-3d-didatico-v1.html',
    resumo: 'Mapa 3D dos bairros de Boa Vista: a altura e a cor mostram quantos lugares com nome (saúde, escolas, assistência social...) há em cada bairro no OpenStreetMap, a área ou os lugares por km², com ficha de cada bairro, ranking, lições guiadas e desafio.',
    recursos: [
      'mapa 3D dos bairros com arraste, giro e zoom (mouse, toque e teclado)',
      'altura e cor por lugares mapeados, saúde, escolas e creches, assistência social, área ou lugares por km²',
      'ficha de cada bairro (o que está mapeado, área, notas sobre a cidade)',
      'caixa Destacar no mapa: digite CRAS, CREAS ou abrigos (ou CAPS, UBS, escolas...) e os bairros com essas unidades sobem e acendem, cada tipo com uma cor',
      'aba Dados: cole uma tabela (ou abra um .csv) e os seus números aparecem em altura e cor nos bairros',
      'ranking ordenável pelo mesmo critério',
      'lições guiadas (plano em leque de 1944, Centro, crescimento da cidade, uso no serviço)',
      'desafio com perguntas e jogo de achar o bairro no mapa',
      'modo plano, nomes ligados ou desligados, grade de 2 km e bússola'
    ],
    assuntos: ['boa vista', 'bairros', 'bairro', 'cidade de boa vista']
  },
  {
    id: 'fz15',
    nome: 'Yamaha FZ15 3D · Edição Didática',
    versao: 'v2',
    arquivo: 'fz15-3d-didatico-v2.html',
    resumo: 'Modelo 3D da Yamaha Fazer FZ15 ABS 2023, com formas detalhadas (tanque, quadro, motor com aletas, escapamento, corrente, rodas de 5 raios), em 16 conjuntos (motor, tanque, rodas, freios, corrente, bateria...), em modo sólido ou holograma, com vista explodida, ficha de cada peça com os dados do manual do proprietário, lições guiadas e desafio.',
    recursos: [
      'moto 3D com arraste, giro e zoom (mouse, toque e teclado)',
      'modo sólido, raio-X (tecla X) e holograma (tecla H)',
      'botões de vista: 3/4, direita, esquerda, frente, traseira e topo',
      'vista explodida: o controle afasta as peças',
      'cor da moto (azul, preto, vermelho ou neutro, as cores da 2023)',
      'ficha de cada peça com os números do manual (pneus, óleo, corrente, vela, bateria, freios)',
      'lições guiadas (motor e vela, tanque, pneus, freios e ABS, corrente, bateria, escapamento)',
      'desafio com perguntas e jogo de achar a peça na moto'
    ],
    assuntos: ['fz15', 'fz 15', 'fazer 15', 'moto', 'yamaha']
  }
];

export const MODELO_PASTA_PADRAO = 'modelos/';

const RE_3D = /\b(3 ?d|tridimensional|tres dimensoes)\b/;
const RE_MODELO = /\b(modelo|modelos|maquete|maquetes|simulador|simuladores|simulacao|simulacoes)\b/;
const RE_SISTEMA_SOLAR = /\bsistema solar\b/;
const RE_MAPA = /\b(mapa|mapas|roraima|municipio|municipios)\b/;
const RE_MAQUETE = /\b(maquete|maquetes|relevo)\b/;
const RE_ARQUIVO = /\b(arquivo|html|app|aplicativo|pagina|base)\b/;
// perguntas de ajuda sobre o modelo (dados, lições, roteiro, adaptação, revisão...) vão para a IA com as habilidades
const RE_AJUDA = /\b(dados|campos|licao|licoes|quiz|roteiro|adapt\w*|troc\w*|revis\w*|checklist|qualidade|erro|erros|corrig\w*|melhor\w*|como|explic\w*|expliq\w*|ensin\w*|aprend\w*|sabe|sabia|consegue|pode)\b/;
const RE_ENVIO = /\b(mand\w*|envi\w*|baix\w*|quero|queria|preciso|gere|gera|gerar|faca|fazer|faz|crie|criar|cria|monte|montar|me da|me de|abra|abrir|mostr\w*|tem)\b/;

function achaTema(norm) {
  // tema depois de "modelo 3d ..." (ex.: "modelo 3d do corpo humano" -> "corpo humano")
  const m = /\b(?:3 ?d|tridimensional|mapa|mapas|modelo|modelos|maquete|maquetes|simulador|simuladores|simulacao|simulacoes|didatico|didaticos|interativo|interativos)\s+(?:(?:3 ?d|didatico|didaticos|interativo|interativos)\s+)*(?:de|do|da|dos|das|sobre)\s+(.+)$/.exec(norm);
  if (!m) return '';
  let t = m[1].split(/\b(?:igual|como|que|com|usando|baseado|parecido|no estilo|nos moldes|para mim|pra mim|pelo|pela)\b/)[0];
  t = t.replace(/\s+em\s+(?:3 ?d|tres dimensoes)\b.*$/, '').replace(/^(?:o|a|os|as|um|uma|uns|umas)\s+/, '').replace(/\s+(?:por favor|pf|pfv|obrigado|obrigada)$/, '').trim();
  return t.slice(0, 60);
}

const MODELO_SOLAR = () => MODELOS_3D.find((m) => m.id === 'sistema-solar');
const MODELO_MAPA = () => MODELOS_3D.find((m) => m.id === 'mapa-roraima');
const MODELO_MAPA_BV = () => MODELOS_3D.find((m) => m.id === 'mapa-boa-vista');
const MODELO_FZ15 = () => MODELOS_3D.find((m) => m.id === 'fz15');
// "modelo 3d da moto fz15", "fz15 em 3d", "maquete da fz15", "fz15 holográfica": a moto do Paulo (o pedido precisa citar a moto)
const RE_MOTO = /\b(fz ?15|fazer ?15|moto|motos|motocicleta|yamaha)\b/;
// "mapa 3d de boa vista" e "maquete 3d dos bairros" são a cidade; "mapa 3d de roraima" (ou dos municípios) segue sendo o estado
// ("mapa 3d dos bairros" sem outra cidade também é Boa Vista; "bairros de Manaus" não)
function ehBoaVista(norm, tema) { return (/\bboa vista\b/.test(norm) && !/\b(roraima|municipio|municipios)\b/.test(norm)) || /^(?:(?:os|as)\s+)?bairros?$/.test(tema) || (/\bbairros?\b/.test(norm) && !/\b(roraima|municipio|municipios)\b/.test(norm) && !/\bbairros? (?:de|do|da|dos|das) /.test(norm)); }

// "mapa 3d de roraima" -> 'roraima'; "modelo 3d do mapa de roraima" -> 'roraima'; "mapa 3d" -> ''
function temaDoMapa(norm, tema) {
  let t = String(tema || '').replace(/^(?:o\s+)?(?:mapa|mapas|maquete|maquetes)\s+(?:(?:3 ?d|didatico|didaticos|interativo|interativos)\s+)*(?:de|do|da|dos|das)\s+/, '');
  if (/^(?:mapa|mapas|maquete|maquetes|municipio|municipios)$/.test(t)) t = '';
  return t;
}
function ehMapaDeRoraima(tema) { return !tema || /\broraima\b/.test(tema); }

function ehSistemaSolar(norm, tema) {
  if (RE_SISTEMA_SOLAR.test(norm)) return true;
  if (!tema) return true; // "me manda um modelo 3D" sem tema: a base é o Sistema Solar
  const palavras = tema.split(' ');
  return MODELO_SOLAR().assuntos.some(function (a) { return palavras.indexOf(a) >= 0 || tema === a; });
}

export function lerPedidoDeModelo(texto) {
  // atalhos: "mapa3d", "bv" (Boa Vista), "mapa 3d da cidade/capital" = o mapa de Boa Vista
  const norm = normalizar(texto).replace(/\bmapa ?3 ?d\b/g, 'mapa 3d').replace(/\bbv\b/g, 'boa vista').replace(/\b(da|na|de) (cidade|capital)\b/g, 'de boa vista');
  if (!norm || norm.length > 400) return null;
  // "faça um mapa 3d de roraima COMO o do sistema solar" compara; "COMO adaptar o modelo" pede ajuda. Só a comparação de quem pede algo escapa de RE_AJUDA.
  const semComparacao = RE_ENVIO.test(norm) ? norm.replace(/\bcomo (?=(?:o|a|os|as|no|na|nos|nas|tem|em|esse|essa|este|esta|aquele|aquela)\b)/g, '') : norm;
  if (RE_AJUDA.test(semComparacao)) return null;
  const tem3d = RE_3D.test(norm), temModelo = RE_MODELO.test(norm), solar = RE_SISTEMA_SOLAR.test(norm);
  const temVerbo = RE_ENVIO.test(norm), curto = norm.split(' ').length <= 8;
  // a moto: precisa de "3d" (ou maquete, ou holograma) e de uma palavra da moto; mapa e Sistema Solar não entram aqui
  if (RE_MOTO.test(norm) && (tem3d || RE_MAQUETE.test(norm) || /\bholograma|hologr\w+\b/.test(norm)) && !/\b(mapa|mapas|roraima|boa vista|bairros?|municipios?|sistema solar)\b/.test(norm) && (temVerbo || curto)) {
    return { modelo: MODELO_FZ15(), tema: '', novoTema: '' };
  }
  // "faça um mapa 3d de roraima como o do sistema solar" é mapa; "mapa do sistema solar 3d" continua sendo o Sistema Solar
  const ehMapa = (tem3d || RE_MAQUETE.test(norm)) && !/\b(mental|mentais|conceitual|conceituais)\b/.test(norm)
    && (/\b(roraima|municipio|municipios|boa vista|bairros?)\b/.test(norm) || (RE_MAPA.test(norm) && !solar));
  let pedido = false;
  if (ehMapa) pedido = temVerbo || curto;                                               // "mapa 3D de Roraima", "me manda o mapa em 3d"
  else if (tem3d && temModelo) pedido = temVerbo || curto;                                   // "modelo 3D do corpo humano" também vale como pedido
  else if (solar && (temModelo || tem3d || RE_ARQUIVO.test(norm))) pedido = temVerbo;    // "me manda o arquivo do sistema solar"
  else if (tem3d && /\b(planeta|planetas)\b/.test(norm)) pedido = temVerbo;
  if (!pedido) return null;
  const tema = achaTema(norm);
  if (ehMapa) {
    const t = temaDoMapa(norm, tema);
    if (ehBoaVista(norm, t)) return { modelo: MODELO_MAPA_BV(), tema: t, novoTema: '' };
    return { modelo: MODELO_MAPA(), tema: t, novoTema: ehMapaDeRoraima(t) ? '' : temaComAcento(texto, norm, t) };
  }
  const base = MODELO_SOLAR();
  return { modelo: base, tema: tema, novoTema: ehSistemaSolar(norm, tema) ? '' : temaComAcento(texto, norm, tema) };
}

// O tema é achado no texto sem acento; para mostrar à pessoa, volta a grafia que ela digitou (átomo, célula).
function temaComAcento(texto, norm, tema) {
  if (!tema) return tema;
  const originais = String(texto).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const normais = norm.split(' ');
  const n = tema.split(' ').length;
  if (originais.length !== normais.length) return tema;
  for (let i = normais.length - n; i >= 0; i--) {
    if (normais.slice(i, i + n).join(' ') === tema) return originais.slice(i, i + n).join(' ');
  }
  return tema;
}

export function urlDoModelo(modelo, pasta) {
  const p = String(pasta || MODELO_PASTA_PADRAO);
  return (p.endsWith('/') ? p : p + '/') + modelo.arquivo;
}

export function respostaDeModelo(texto) {
  const p = lerPedidoDeModelo(texto);
  if (!p) return null;
  const m = p.modelo, mapa = m.id === 'mapa-roraima' || m.id === 'mapa-boa-vista';
  const base = 'Tenho um modelo-base pronto: ' + m.nome + ' (' + m.versao + '). ' + m.resumo + '\n\n'
    + 'É um arquivo único (.html): abre no navegador do celular ou do computador, sem internet e sem instalar nada. '
    + 'Ele traz: ' + m.recursos.join('; ') + '.';
  if (m.id === 'fz15') {
    return {
      texto: base + '\n\nUse o botão para baixar. Os números (pneus, óleo, corrente, vela, bateria, freios, fusíveis) vêm do manual do proprietário da FZ15 ABS 2023, com a página em cada ficha. O desenho é esquemático: as proporções são aproximadas e não são o projeto da Yamaha. Aperte H para alternar entre sólido e holograma.',
      modelo: m, novoTema: '', avisos: ['O arquivo é entregue pronto, direto do Paulus, sem passar pela IA. Para decisão de segurança (freio, pneu, corrente), confira o manual da moto ou uma oficina autorizada.']
    };
  }
  if (!p.novoTema) {
    if (m.id === 'mapa-boa-vista') {
      return {
        texto: base + '\n\nUse o botão para baixar. Contornos e lugares vêm do OpenStreetMap, já guardados no Paulus; a área é calculada do contorno e os lugares por km² são calculados no próprio mapa. O mapa conta lugares com nome, não serviços oficiais: para endereço e telefone, use o diretório do Argo. Para ver os seus próprios números no mapa, abra a aba Dados, cole a tabela (bairro e valor) e o mapa liga cada linha ao bairro pelo nome; os dados ficam só na página.',
        modelo: m, novoTema: '', avisos: ['O arquivo é entregue pronto, direto do Paulus, sem passar pela IA. A altura é exagerada para comparar e não representa relevo. O OpenStreetMap é colaborativo e incompleto: mais lugares mapeados não quer dizer mais serviço, e bairro cinza está sem registro (não é zero). Loteamentos e conjuntos sem contorno próprio ficam de fora. Só contagem por bairro, sem dado de pessoa.']
      };
    }
    if (mapa) {
      return {
        texto: base + '\n\nUse o botão para baixar. Os números (população do Censo 2022, área e percentual indígena) vêm do arquivo do Argo; a densidade é calculada no próprio mapa. Para trocar ou acrescentar dados, peça "dados do modelo 3D" que eu explico os campos e escrevo o que você quiser.',
        modelo: m, novoTema: '', avisos: ['O arquivo é entregue pronto, direto do Paulus, sem passar pela IA. A altura é exagerada para comparar e não representa relevo. Município sem dado aparece em cinza (não quer dizer zero). Confira os números na fonte oficial antes de citar.']
      };
    }
    return {
      texto: base + '\n\nUse o botão para baixar. Para trocar o conteúdo (lições, quiz, corpos), peça "dados do modelo 3D" que eu explico os campos e escrevo o que você quiser.',
      modelo: m, novoTema: '', avisos: ['O arquivo é entregue pronto, direto do Paulus, sem passar pela IA. Alguns nomes na base usam a grafia de Portugal (Vénus, Neptuno).']
    };
  }
  if (mapa) {
    return {
      texto: 'O modelo-base de mapa que eu tenho é o de Roraima (' + m.nome + ', ' + m.versao + '), e é por ele que começo qualquer mapa novo.\n\n'
        + 'Para "' + p.novoTema + '" eu não monto o arquivo inteiro sozinho: são milhares de linhas, e a IA que roda aqui não as reproduz com fidelidade. O que eu faço:\n'
        + '1) Baixe a base pelo botão.\n'
        + '2) O motor de desenho (relevo por município, giro, zoom, ficha, ranking, lições e desafio) serve para outro estado ou região. O que muda são os contornos (GeoJSON do IBGE) e a tabela de dados. Eu escrevo os dados: peça "dados do modelo 3D de ' + p.novoTema + '". O ajuste do código e a geração do arquivo se fazem no Claude, no chat, anexando a base e pedindo "faça no estilo deste".\n'
        + '3) Se o tema não é um mapa (corpo humano, átomo), peça "roteiro de modelo 3D de ' + p.novoTema + '" (objetivo de aprendizagem, partes, lições e quiz).\n\n'
        + 'Quem revisa o conteúdo é o professor ou o profissional que vai usar.',
      modelo: m, novoTema: p.novoTema, avisos: ['A base é entregue pronta, no aparelho, sem passar pela IA. Mapa de outra área exige novos contornos e novos dados.']
    };
  }
  return {
    texto: 'O modelo-base que eu tenho é o do Sistema Solar (' + m.nome + ', ' + m.versao + '), e é por ele que começo qualquer modelo novo.\n\n'
      + 'Para "' + p.novoTema + '" eu não monto o arquivo inteiro sozinho: são milhares de linhas, e a IA que roda aqui não as reproduz com fidelidade. O que eu faço:\n'
      + '1) Baixe a base pelo botão.\n'
      + '2) Se o tema tem partes que giram em torno de um centro (átomo, luas de Júpiter, galáxia), o desenho de órbitas serve, mas o código tem partes presas ao Sistema Solar. Eu escrevo os dados: peça "dados do modelo 3D de ' + p.novoTema + '". O ajuste do código se faz no Claude.\n'
      + '3) Se o tema não tem órbita, peça "roteiro de modelo 3D de ' + p.novoTema + '" (objetivo de aprendizagem, partes, lições e quiz). O arquivo completo você monta no Claude, no chat, anexando a base e pedindo "faça no estilo deste".\n\n'
      + 'Quem revisa o conteúdo é o professor ou o profissional que vai usar.',
    modelo: m, novoTema: p.novoTema, avisos: ['A base é entregue pronta, no aparelho, sem passar pela IA. Tema novo exige adaptar o motor ou os dados.']
  };
}
