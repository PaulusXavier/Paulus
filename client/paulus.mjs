// Paulus: copiloto do navegador. SEM DOM: quem desenha o chat/mascote é cada app.
//
// Ordem de cada pergunta (tudo no aparelho, exceto o passo 7):
//   1. dado pessoal na pergunta  -> bloqueia, nada sai do aparelho
//   2. pedido de socorro         -> telefones de emergência na hora
//   3. "abrir ..."               -> ação registrada pelo app (pede confirmação se mexe em dados)
//   4. "buscar ..."              -> busca registrada pelo app, executada AQUI; o resultado NÃO vai para a IA
//      (passos 3 e 4 são pulados com { semAcoes: true }, para apps que já tratam isso antes)
//   4c. pedido de geografia     -> coordenadas, "perto de", distância entre dois lugares, bairro, endereço no padrão (shared/geo.mjs), sem IA.
//   4a. pedido de modelo 3D      -> entrega o modelo-base (shared/modelos.mjs), sem IA
//   4b. pedido de rota          -> ordem, km e tempo calculados no aparelho (shared/rota.mjs), sem IA
//   0b. pedido de edição de PDF  -> editado no aparelho com pdf-lib (shared/pdf.mjs); o arquivo NUNCA sai do aparelho. Roda logo após o socorro,
//      antes do filtro de dado pessoal, porque preencher uma ficha exige nome e o texto não vai a servidor nenhum.
//   5. normas (base offline)     -> trechos com citação
//   6. (reservado para provedores locais do app, ver docs/INTEGRACAO.md)
//   7. IA (Worker), em streaming, só com: pergunta filtrada, últimas mensagens e fichas PÚBLICAS
//   8. se a IA falhar ou estiver offline -> resposta da base de normas ou "não encontrei"
//
// Este arquivo é concatenado com shared/*.mjs por scripts/build.mjs (dist/paulus.v1.js).
// Por isso: imports em UMA linha, e nomes de função sem repetir entre os módulos.

import { temDadoPessoal } from '../shared/pii.mjs';
import { criarRegistro } from '../shared/pseudonimo.mjs';
import { docPreparar } from '../shared/documento.mjs';
import { detectarCrise } from '../shared/crise.mjs';
import { pslResponder } from '../shared/psicologia-local.mjs';
import { glossarioAchar } from '../shared/glossario-termos.mjs';
import { respostaLocalDeIdioma, paraBusca, idiomaDoPedido, avisoPessoalNoIdioma } from '../shared/idioma.mjs';
import { normalizar, tokenizar, criarIndice, criarIndiceEmFatias, buscarFontes, fonteDe, vigenciaTexto, K_PADRAO } from '../shared/busca.mjs';
import { semSentido, respostaSemSentido, consultaLocal } from '../shared/interpretacao-local.mjs';
import { ptCriarLexico, ptPedidoDePalavra, ptResponderPalavra } from '../shared/portugues.mjs';
import { dpResponder } from '../shared/duvidas-portugues.mjs';
import { classificarPedido, ehRefinamento, pedidoSobreResposta, consultaDoPedido, consultaReescrita, trechosParaOPedido, pedidoDeMatematica, pareceAjuste, ehSeguimento, expandirAbreviacoes, soAtributo, semRodeios, ehSaudacao, ehMarcaDeHistorico } from '../shared/pedido.mjs';
import { marcarFontesUsadas, citacoesSemFonte } from '../shared/verificacao.mjs';
import { respostaDoPedido } from '../shared/calculo-mais.mjs';
import { responderPorExtracao } from '../shared/resposta-extrativa.mjs';
import { respostaDeSaudacao } from '../shared/saudacao-local.mjs';
import { respostaDeMiniApp } from '../shared/miniapp.mjs';
import { respostaDeMapaRR } from '../shared/mapa-rr-saber.mjs';
import { respostaDeContagem, respostaDeUnidade, respostaDeFatoBoaVista, respostaDePolitica, respostaDaBase } from '../shared/resposta-local.mjs';
import { respostaDeBalcao, continuacaoDeBalcao } from '../shared/guia-bairros.mjs';
import { respostaDeBoaVista, bvResumoDoQueSei, bvFichasDaBase } from '../shared/boa-vista-saber.mjs';
import { respostaDeMatematicaLocal, respostaDeMatematicaDireta } from '../shared/matematica-local.mjs';
import { mexResponder } from '../shared/matematica-exata.mjs';
import { problemasClassicosResponder } from '../shared/problemas-classicos.mjs';
import { rmxResponder } from '../shared/raciocinio-mais.mjs';
import { lgcResponder } from '../shared/logica.mjs';
import { lgnResponder } from '../shared/logica-natural.mjs';
import { ntcPedido, ntcResposta, ntcCartoes } from '../shared/noticias.mjs';
import { flmPedido, flmFiltrar, flmChave, flmResposta, flmCartoes } from '../shared/cinema.mjs';
import { lgtResponder } from '../shared/logica-cotidiano.mjs';
import { lgmResponder } from '../shared/logica-mais.mjs';
import { lgeResponder } from '../shared/logica-enigma.mjs';
import { lgdResponder } from '../shared/logica-deducao.mjs';
import { lgsResponder } from '../shared/logica-sequencia.mjs';
import { lgjResponder } from '../shared/logica-jogos.mjs';
import { lgqResponder } from '../shared/logica-concurso.mjs';
import { lgzResponder } from '../shared/logica-pegadinhas.mjs';
import { lgrResponder } from '../shared/logica-raciocinio.mjs';
import { lgaResponder } from '../shared/logica-associacao.mjs';
import { lgkResponder } from '../shared/logica-estrategia.mjs';
import { lgbResponder } from '../shared/logica-busca.mjs';
import { psiLerTabela, psiRespostaDoPedido, psiSemBase } from '../shared/psicometria.mjs';
import { graficoResponder, graficoSVG } from '../shared/grafico.mjs';
import { agruparResponder } from '../shared/tabela-agrupar.mjs';
import { tabelaCriarResponder, tabelaCriarEhPedido } from '../shared/tabela-criar.mjs';
import { raciocinioLocalResponder, raciocinioLocalNumero } from '../shared/raciocinio-local.mjs';
import { graficoMaisResponder, graficoMaisSVG } from '../shared/grafico-mais.mjs';
import { graficoExtraResponder, graficoExtraSVG } from '../shared/grafico-extra.mjs';
import { graficoNovosResponder, graficoNovosSVG, graficoTituloPersonalizado, graficoSemTitulo } from '../shared/grafico-novos.mjs';
import { tabelaLimpar, tabelaEscolherAba } from '../shared/tabela-limpa.mjs';
import { cadastroExpandir, cadastroAbaPorTema, cadastroResumoTexto } from '../shared/cadastro-cas.mjs';
import { ccIndexar, ccBuscarPessoas, ccBuscarCursos, ccBuscarCampo, ccComando, ccFicha, ccFichaAoa, ccFichaTexto, ccCurso, ccCursoAbas, ccCursoTexto, ccResumoTexto, ccFichaPdf, ccCursoPdf, ccListaPdf, ccListaAbas } from '../shared/consulta-cadastro.mjs';
import { rmaExpandir, rmaAbaPorTema, rmaResumoTexto } from '../shared/rma-cas.mjs';
import { repercussaoExpandir, repercussaoAbaPorTema } from '../shared/repercussao-bf.mjs';
import { graficoMenuResponder } from '../shared/grafico-menu.mjs';
import { graficoDesenhar } from '../shared/grafico-cadeia.mjs';
import { graficoCompreensaoResponder, graficoComoLer } from '../shared/grafico-compreensao.mjs';
import { graficoChatLer, graficoChatPreparar, graficoChatMesclar, graficoChatResponder, graficoChatComando, graficoChatPerfil, graficoChatPanorama, graficoChatResumoTexto } from '../shared/grafico-chat.mjs';
import { consultaResponder } from '../shared/consulta-tabela.mjs';
import { buscaChatResponder, buscaChatResponderIndice, buscaChatBaixarPedido } from '../shared/busca-chat.mjs';
import { estRespostaDoPedido } from '../shared/est-posthoc.mjs';
import { spssRespostaDoPedido } from '../shared/est-spss.mjs';
import { spss2RespostaDoPedido } from '../shared/est-spss2.mjs';
import { afcRespostaDoPedido, afcSemBase } from '../shared/est-afc.mjs';
import { cinRespostaDoPedido, cinSemBase } from '../shared/est-cinematica.mjs';
import { relRespostaDoPedido } from '../shared/est-relatorio.mjs';
import { respostaDeRota, lerPedidoDeRota } from '../shared/rota.mjs';
import { respostaDeModelo, lerPedidoDeModelo, urlDoModelo, MODELOS_3D } from '../shared/modelos.mjs';
import { lerPedidoDeQr, respostaDeQr, qrExtrairLinks, qrGerar, qrArquivo, qrCapacidadeBytes } from '../shared/qrcode.mjs';
import { desenhoResponder, desenhoSVG, desenhoDeBloco, desenhoLerPedido, DESENHO_TIPOS, DESENHO_TEMAS } from '../shared/desenho.mjs';
import { respostaDeGeo, geoTipoDePedido, geoLerCoordenadas, geoFormatarCoordenadas, geoNormalizarEndereco, geoMontarEndereco, geoPerto, geoFontes, geoLinksDeRota, geoParaGpx, geoParaKml, geoDistanciaKm } from '../shared/geo.mjs';
import { respostaDeTerritorioCT, territoriosCT } from '../shared/territorio-ct.mjs';
import { respostaDeDistritoPolicial, distritosPoliciais } from '../shared/distrito-policial.mjs';
import { respostaDeSaudeMentalTerritorio, territoriosSaudeMental } from '../shared/saude-mental-territorio.mjs';
import { respostaDeEquipeCras, equipeCrasCristiana } from '../shared/equipe-cras-cristiana.mjs';
import { revisarTexto, respostaDeRevisao } from '../shared/revisao-texto.mjs';
import { ORT_EXTRA, ortPalavras, ortAgrupar, ortAplicar, ortEscolhasSeguras, ortResumo } from '../shared/ortografia.mjs';
import { respostaDePdf, lerPedidoDePdf, editarPdf, protegerPdfLocal, removerSenhaPdfLocal, listaPaginasPdf, resolverPaginasPdf, descreverCamposPdf } from '../shared/pdf.mjs';
import { lerPedidoDeCentral, instrucaoDeCentral, textoDeCentral } from '../shared/pdf-central.mjs';
import { pdfChatLer, pdfChatMenuTexto, pdfChatMencionaArquivo } from '../shared/pdf-chat.mjs';
import { ehComandoCentralPdf, lerPaginasDaCentral, CENTRAL_PDF_GRUPOS, CENTRAL_PDF_FERRAMENTAS, ferramentaDaCentral, montarPedidoCentral, sugestoesDaCentral, tarjaPorTecla, buscarNaCentral } from '../shared/pdf-central-local.mjs';
import { filtrarPixels } from '../shared/pdf-extra.mjs';
import { lerPedidoPdfMais, executarPdfMais, palavrasDoTesseract } from '../shared/pdf-mais.mjs';
import { ordenarVisitas, analisarEnderecoVisita, EXPLICACAO_VISITAS, ordenarComSugestao, ruasDasVisitas, aprenderVizinhanca, vizinhancaVazia, resumoVizinhanca, explicacaoDaOrdem } from '../shared/visitas.mjs';
import { compactarHistorico, sanearEstado, mesclarEstado, estadoComoTexto, deveEsclarecer, soPerguntou } from '../shared/conversa.mjs';
import { separarControles, ocultarControles, RE_ID_ACAO } from '../shared/sugestoes.mjs';
import { interpretarNavegacao, acoesParecidas, descricaoPadraoAcao } from '../shared/navegacao.mjs';
import { respostaDoGuia } from '../shared/guia-app.mjs';
import { respostaRelatorios } from '../shared/relatorios-guia.mjs';
import { falaTexto, falaDividir, falaResumir, falaTrechos, falaAprender, falaDicionario } from '../shared/fala.mjs';
import { SKINS } from './skins.mjs';
import { criarMemoria, memEhSensivel, memInstrucoes } from './memoria.mjs';
import { cmdListar, cmdMontar } from './comandos.mjs';
import { smCriar } from '../shared/sobre-mim.mjs';
import { createRoutineManager, createLocalStorageAdapter } from '../shared/rotinas.mjs';

const AVISO_PESSOAL = 'Para proteger as famílias, não consigo analisar mensagens com nome, documento, telefone ou endereço residencial. Reescreva a pergunta sem identificar ninguém.';

// Igual ao limite do Worker (worker/prompt.mjs). Antes eram 5 aqui, e o Argo mandava até 10 (lista de bairros, "liste todos").
const MAX_FICHAS = 10;
const MAX_ACOES_ENVIADAS = 40;

const PADRAO = {
  app: '',
  endpoint: '',            // endereço do Worker; vazio = IA desligada
  maxPergunta: 4000,
  modelosUrl: '',          // pasta dos modelos 3D didáticos (padrão: modelos/, ao lado da página); o arquivo só é baixado quando a pessoa clica
  centralPdf: false,       // true no app que TEM a Central de PDF (Argo SUAS): o texto diz "faço pela Central"; nos outros, "no Argo SUAS peça..."
  pdfJsUrl: '',            // onde está o pdf.min.mjs (padrão: na mesma pasta do paulus.v1.js); usado só nas ferramentas "mais" de PDF (ler texto, buscar, tarja real...)
  ocrUrl: '',              // pasta do OCR local (tesseract.js + idioma; padrão: tesseract/, ao lado do paulus.v1.js); carregado só quando um PDF escaneado precisa ser lido
  pdfLibUrl: '',           // onde está o pdf-lib.min.js (padrão: na mesma pasta do paulus.v1.js); carregado só no primeiro pedido de PDF
  jszipUrl: '',            // onde está o jszip.min.js (padrão: na mesma pasta do paulus.v1.js); só PDF → Word e Word → PDF
  pdfEncryptUrl: '',       // biblioteca local AES-256; carregada só para proteger PDFs
  pdfProtegerLocal: false, // exige interface local própria para senha; true apenas no console
  cidade: '',              // 'Boa Vista, RR': acrescentada ao nome nos links de rota feitos só com texto
  maxHistorico: 10,        // últimas mensagens (5 trocas) que vão inteiras à IA; as perguntas mais antigas vão num resumo curto (shared/conversa.mjs)
  porMinuto: 8,            // limite local (o Worker também limita)
  minIntervaloMs: 1200,
  primeiroByteMs: 90000,   // o Worker só começa a mandar depois dos passos de raciocínio (Esc/Parar cancela antes)
  silencioMs: 45000,
  memoria: true,           // aprende com o uso, só no aparelho (veja client/memoria.mjs); false = desligada
  aoNegar: null,           // chamada quando o Worker responde 401 (sessão vencida ou sem login): o app volta à tela de login
  token: null,             // sessão do login (texto ou função que devolve o texto); vai no cabeçalho Authorization
  portugues: true,         // compreensão de palavras do português no aparelho (shared/portugues.mjs): conjugação, plural, erro de escrita; false = desligada
  dicionarioUrl: '',       // pasta com pt.aff e pt.dic (padrão: spell/, ao lado do paulus.v1.js); só baixa quando é preciso
  lexico: null,            // para quem não tem fetch (testes, Node): função que devolve { aff, dic }
  boaVistaLocal: true,     // perguntas sobre Boa Vista (unidades, bairros, lugares, a cidade) respondidas no aparelho, ANTES da IA (shared/boa-vista-saber.mjs); false = tudo vai para a IA como antes
  pseudonimizar: true,     // nome e CPF digitados são lidos no aparelho e trocados por marcadores antes de ir à IA (shared/pseudonimo.mjs); false = volta a bloquear
  perfil: ''               // id opaco da conta no app (nunca e-mail/nome): memórias separadas por pessoa no mesmo navegador
};

let cfg = Object.assign({}, PADRAO);
const estado = {
  ultimoBV: '',     // última pergunta respondida pelo módulo de Boa Vista (para "e o horário?")
  ultimosPdf: [],   // PDFs/Word da última conversa com anexo: só na memória do aparelho, para "agora numere as páginas" sem anexar de novo
  base: [],
  indice: null,
  acoes: [],
  siteLivre: null,
  buscas: [],
  historico: [],
  pessoas: criarRegistro(),   // quem é PESSOA_1 e qual é o CPF_1: só nesta aba, só em memória
  envios: [],
  fichas: null,
  pontos: null,
  lugares: null,
  bairros: null,
  ruas: null,
  lugaresUrl: '',
  lugaresPronto: null,
  aparelho: null,
  mem: criarMemoria({ app: '' }),
  sobreMim: smCriar(),
  // Cota da IA esgotada (aviso do Worker): até quando o app não tenta a IA (ate) e quando a cota renova de verdade (renova), em ms.
  pausaIA: { ate: 0, renova: 0, motivo: '' },
  // Uso sem internet: perguntas que só a base respondeu (a IA estava fora) e quem quer saber quando o estado da IA muda. Só na sessão: nada vai para o disco.
  pendentes: [],
  qrAnexo: null,
  psi: { chave: '', tabela: null },   // base de dados lida do anexo (CSV/TSV/TXT), só em memória; nada é guardado nem enviado
  ouvintes: [],
  ultimoAviso: '|0|0',   // estado parado: sem pausa, sem pendências
  lexico: null,     // Promise do léxico do português (carregado na primeira necessidade)
  pronto: Promise.resolve()
};

// ------------------------------------------------------------------ configuração

// Devolve o controle ao navegador por um instante (toques, rolagem e animações seguem andando durante trabalhos longos).
function cederAoNavegador() {
  return new Promise(function (resolve) {
    if (typeof MessageChannel === 'function') { const c = new MessageChannel(); c.port1.onmessage = function () { c.port1.close(); resolve(); }; c.port2.postMessage(0); }
    else setTimeout(resolve, 0);
  });
}

const DIC_URL_PADRAO = (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) ? document.currentScript.src.replace(/[^\/]*([?#].*)?$/, 'spell/') : '';

// Léxico do português: o dicionário pesa ~6 MB, então só é lido quando alguém precisa; o sw.js do console já o guarda para uso sem internet.
// Devolve null se desligado ou se não der para carregar (o chat segue como antes) e tenta de novo na próxima vez.
function carregarLexico() {
  if (cfg.portugues === false) return Promise.resolve(null);
  if (estado.lexico) return estado.lexico;
  const pasta = cfg.dicionarioUrl ? String(cfg.dicionarioUrl).replace(/\/?$/, '/') : DIC_URL_PADRAO;
  const ler = typeof cfg.lexico === 'function' ? Promise.resolve().then(cfg.lexico)
    : pasta && typeof fetch === 'function' ? Promise.all(['pt.aff', 'pt.dic'].map(function (n) {
      return fetch(pasta + n, { credentials: 'omit' }).then(function (r) { if (!r.ok) throw new Error(n); return r.text(); });
    })).then(function (x) { return { aff: x[0], dic: x[1] }; }) : null;
  if (!ler) return Promise.resolve(null);
  const p = ler.then(function (d) { return ptCriarLexico(d.aff, d.dic, ORT_EXTRA.split(' ')); })
    .catch(function () { if (estado.lexico === p) estado.lexico = null; return null; });
  estado.lexico = p;
  return p;
}

// Impressão digital do texto de um documento na base carregada: muda quando qualquer trecho dele muda.
const versoesPorBase = new WeakMap();
function versaoDoDocumento(doc) {
  const base = estado.base;
  if (!Array.isArray(base)) return '';
  let cache = versoesPorBase.get(base);
  if (!cache) { cache = {}; versoesPorBase.set(base, cache); }
  if (cache[doc] === undefined) {
    let n = 0, h = 2166136261;
    for (const t of base) {
      if (!t || t.doc !== doc) continue;
      n++;
      const s = String(t.texto || '');
      for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    }
    cache[doc] = n ? (h >>> 0).toString(36) : '';
  }
  return cache[doc];
}

function definirBase(lista) {
  estado.base = Array.isArray(lista) ? lista : [];
  estado.indice = criarIndice(estado.base);
}

// token: texto, função ou função assíncrona (ex.: () => firebase.auth().currentUser.getIdToken()); vale o que ela devolver na hora do pedido.
async function cabecalhosDoPedido() {
  const h = { 'Content-Type': 'application/json', 'Accept': 'text/event-stream, application/json' };
  let t = cfg.token;
  try { if (typeof t === 'function') t = await t(); } catch (e) { t = ''; }
  if (t && typeof t === 'string') h.Authorization = 'Bearer ' + t;
  return h;
}

// Voz própria (v0.22.0): pede ao Worker (rota /voz) o áudio do texto na voz clonada e devolve um Blob de áudio.
// Devolve null quando a voz própria não está ligada, o servidor está fora do ar ou a rede falhou: quem chamou fala com a voz do navegador.
// Depois de um 404/503 não insiste por 5 minutos, para a conversa não esperar à toa.
let vozIndisponivelAte = 0;
async function vozDoServidor(texto, sinal) {
  const t = String(texto == null ? '' : texto).trim();
  if (!t || !cfg.endpoint || Date.now() < vozIndisponivelAte) return null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  try {
    const resp = await fetch(cfg.endpoint + '/voz', { method: 'POST', headers: await cabecalhosDoPedido(), body: JSON.stringify({ texto: t.slice(0, 1500) }), signal: sinal });
    if (!resp.ok) { if (resp.status === 404 || resp.status >= 500) vozIndisponivelAte = Date.now() + 300000; return null; }
    const b = await resp.blob();
    return b && b.size > 100 && /^audio\//.test(b.type || '') ? b : null;
  } catch (e) {
    return null;
  }
}

// Endpoints auxiliares do Worker. Pesquisa e páginas são públicas; PDFs são baixados para extração local,
// e áudio só é enviado quando a pessoa escolhe explicitamente a transcrição por IA.
async function pedidoAuxiliar(caminho, corpo, opcoes) {
  const o = opcoes || {};
  if (!cfg.endpoint) throw new Error('O Worker do Paulus não está configurado.');
  const cab = await cabecalhosDoPedido();
  cab.Accept = 'application/json';
  if (o.audio) cab['Content-Type'] = o.audio.type || 'audio/webm';
  const resp = await fetch(cfg.endpoint + caminho, {
    method: o.method || 'POST', headers: cab, body: o.audio || JSON.stringify(corpo || {}),
    credentials: 'omit', referrerPolicy: 'no-referrer', signal: o.signal
  });
  if (resp.status === 401 && typeof cfg.aoNegar === 'function') {
    const falha = new Error('Sessão inválida ou vencida.'); falha.status = 401; try { cfg.aoNegar(falha); } catch (e) { /* o app decide */ }
  }
  if (!resp.ok) {
    let j = {}; try { j = await resp.json(); } catch (e) { /* sem JSON */ }
    const erro = new Error(j && j.erro ? String(j.erro) : 'Pedido indisponível (' + resp.status + ').'); erro.status = resp.status; throw erro;
  }
  return resp;
}
async function pesquisarWeb(consulta, sinal) {
  const r = await pedidoAuxiliar('/pesquisa', { query: String(consulta || '').slice(0, 500) }, { signal: sinal });
  return r.json();
}
async function lerPaginaWeb(url, sinal, consulta) {
  const corpo = { url: String(url || '').slice(0, 2048) };
  const q = String(consulta || '').slice(0, 200);
  if (q && !temDadoPessoal(q)) corpo.query = q;   // o Worker escolhe, na página inteira, os trechos sobre o termo
  const r = await pedidoAuxiliar('/pesquisa/pagina', corpo, { signal: sinal });
  return r.json();
}
async function baixarPdfPublico(url, sinal) {
  const r = await pedidoAuxiliar('/pesquisa/pdf', { url: String(url || '').slice(0, 2048) }, { signal: sinal });
  const tipo = String(r.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
  if (tipo !== 'application/pdf') throw new Error('A resposta não é um PDF.');
  return new Uint8Array(await r.arrayBuffer());
}
async function iniciarInvestigacao(pergunta, sinal) {
  const r = await pedidoAuxiliar('/investigacao', { query: String(pergunta || '').slice(0, 400) }, { signal: sinal });
  return r.json();
}
async function estadoInvestigacao(id, sinal) {
  const safe = String(id || '');
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(safe)) throw new Error('ID de investigação inválido.');
  const r = await pedidoAuxiliar('/investigacao/' + encodeURIComponent(safe), null, { method: 'GET', signal: sinal });
  return r.json();
}
// Guarda o que a pesquisa na web respondeu, para a próxima pergunta ("e qual o prazo?") continuar o assunto.
function anotarTroca(pergunta, resposta) {
  const p = String(pergunta || '').trim(), r = String(resposta || '').trim();
  if (!p || !r || temDadoPessoal(p) || detectarCrise(p)) return false;
  estado.historico.push({ papel: 'usuario', texto: p.slice(0, 1000) }, { papel: 'paulus', texto: r.slice(0, 3500) });
  estado.historico = estado.historico.slice(-cfg.maxHistorico * 4);
  return true;
}
async function transcreverAudio(audio, sinal) {
  if (!audio || typeof audio.arrayBuffer !== 'function') throw new Error('Selecione um arquivo de áudio.');
  const r = await pedidoAuxiliar('/voz-ia', null, { audio: audio, signal: sinal });
  return r.json();
}

function init(opcoes) {
  const o = opcoes || {};
  cfg = Object.assign({}, PADRAO, o);
  cfg.app = String(o.app || '').toLowerCase();
  cfg.endpoint = String(o.endpoint || '').replace(/\/+$/, '');
  estado.fichas = typeof o.fichas === 'function' ? o.fichas : null;
  // Rotas (shared/rota.mjs): diretório de unidades com coordenadas ([{nome, lat, lng}] ou função) e posição de quem pergunta (função ou {lat, lng}). O Paulus nunca pede o GPS.
  estado.pontos = Array.isArray(o.pontos) || typeof o.pontos === 'function' ? o.pontos : null;
  // Geografia (shared/geo.mjs): mapa de lugares (arquivo do importar-mapa, ou lista), bairros e ruas, todos PÚBLICOS. lugaresUrl baixa o JSON uma vez, sob demanda.
  estado.lugares = o.lugares && (typeof o.lugares === 'object' || typeof o.lugares === 'function') ? o.lugares : null;
  estado.bairros = Array.isArray(o.bairros) || typeof o.bairros === 'function' ? o.bairros : null;
  estado.ruas = Array.isArray(o.ruas) || typeof o.ruas === 'function' ? o.ruas : null;
  estado.lugaresUrl = !estado.lugares && o.lugaresUrl ? String(o.lugaresUrl) : '';
  estado.lugaresPronto = null;
  estado.aparelho = o.aparelho || null;
  estado.historico = [];
  estado.envios = [];
  estado.lexico = null;
  estado.mem = criarMemoria({ app: cfg.app, perfil: o.perfil, armazenamento: o.armazenamento, agora: o.agora, ativa: o.memoria !== false, versaoDoc: versaoDoDocumento });
  estado.instrucoes = memInstrucoes(o.armazenamento);
  estado.sobreMim = smCriar({ armazenamento: o.armazenamento });
  if (Array.isArray(o.conhecimento)) {
    definirBase(o.conhecimento);
  } else if (o.conhecimentoUrl && typeof fetch === 'function') {
    // Base grande (13 MB): não é baixada nem indexada no instante em que o app abre, para a tela aparecer e responder primeiro.
    // Começa assim que o navegador fica livre (ou já, se alguém perguntar antes) e o índice é montado em fatias, sem travar a tela.
    let iniciada = null;
    const carregar = function () {
      if (iniciada) return iniciada;
      iniciada = fetch(o.conhecimentoUrl, { credentials: 'omit', cache: 'no-cache' }) // revalida a cada abertura: base nova chega sozinha, e sem mudança o servidor responde 304 (não baixa de novo)
        .then(function (r) { return r.ok ? r.json() : []; })
        .then(function (lista) {
          estado.base = Array.isArray(lista) ? lista : [];
          return criarIndiceEmFatias(estado.base, cederAoNavegador).then(function (ix) { estado.indice = ix; });
        })
        .catch(function () { definirBase([]); });
      return iniciada;
    };
    estado.pronto = new Promise(function (resolve) {
      const comecar = function () { resolve(carregar()); };
      estado.iniciarBase = comecar;
      if (typeof requestIdleCallback === 'function') requestIdleCallback(comecar, { timeout: 1500 });
      else setTimeout(comecar, 400);
    });
  }
  return Paulus;
}

// Ação de navegação. { id, rotulos:['mapa','mapa de unidades'], titulo?:'Mapa de unidades', descricao?, executar(), confirmar?:true }
// Além de "abrir ...", a IA pode PROPOR a ação como botão (r.acoes); quem toca é a pessoa.
// Ações que alteram ou apagam dados DEVEM ter confirmar:true.
function registrarAcao(a) {
  if (!a || !a.id || typeof a.executar !== 'function' || !Array.isArray(a.rotulos) || !a.rotulos.length) {
    throw new Error('Paulus.registrarAcao: use { id, rotulos:[...], executar() }');
  }
  estado.acoes = estado.acoes.filter(function (x) { return x.id !== a.id; });
  estado.acoes.push({ id: a.id, titulo: String(a.titulo || a.rotulos[0] || a.id), rotulos: a.rotulos.map(normalizar).filter(Boolean), descricao: a.descricao || descricaoPadraoAcao(a.id), palavras: Array.isArray(a.palavras) ? a.palavras.map(String).slice(0, 20) : [], executar: a.executar, confirmar: !!a.confirmar, fechar: !!a.fechar, nome: !!a.nome, abrirBusca: typeof a.abrirBusca === 'function' ? a.abrirBusca : null });
}

// Abridor de endereço digitado ("globo.com", "abrir uol.com.br"). { abrir(url) }: o app decide como abrir a aba (e avisa se o navegador barrar).
// O núcleo só entrega endereços https de domínios comuns, sem usuário/senha na URL.
function registrarSiteLivre(abrir) {
  if (abrir !== null && typeof abrir !== 'function') throw new Error('Paulus.registrarSiteLivre: use uma função abrir(url) ou null');
  estado.siteLivre = abrir;
}

// Busca dentro do app. { id, rotulos:['unidade','equipamento'], buscar(consulta) -> [{titulo, detalhe?, abrir?()}] }
// Roda no aparelho; o que ela devolve nunca é enviado à IA.
function registrarBusca(b) {
  if (!b || !b.id || typeof b.buscar !== 'function') throw new Error('Paulus.registrarBusca: use { id, rotulos:[...], buscar(consulta) }');
  estado.buscas = estado.buscas.filter(function (x) { return x.id !== b.id; });
  estado.buscas.push({ id: b.id, rotulos: (b.rotulos || []).map(normalizar).filter(Boolean), buscar: b.buscar });
}

function limpar() { estado.ultimosPdf = []; estado.historico = []; estado.ultimaContaLocal = ''; estado.ultimoNumeroLocal = NaN; estado.ultimoBV = ''; estado.ultimoBairro = ''; estado.ultimaLocal = null; estado.ultimoAux = null; estado.pendentes = []; estado.pessoas.limpar(); avisarMudancaIA(); }
function skin(app) { return SKINS[String(app || cfg.app).toLowerCase()] || null; }
function iaLigada() {
  return !!cfg.endpoint && (typeof navigator === 'undefined' || navigator.onLine !== false);
}

// ------------------------------------------------------------------ cota da IA esgotada

const PAUSA_PADRAO_MS = 10 * 60 * 1000;   // sem hora no aviso do Worker: testa a IA de novo em 10 minutos

// A IA está em pausa porque o Worker avisou que a cota do dia acabou? Enquanto estiver, o app nem pergunta: responde direto com a base de normas.
function iaPausada(agora) {
  return (typeof agora === 'number' ? agora : Date.now()) < estado.pausaIA.ate;
}

// Guarda o aviso do Worker ({ cota, renova, tentarEm } em ISO, ou os mesmos campos no erro). A pausa nunca passa da renovação.
function pausarIA(aviso, agora) {
  const t = typeof agora === 'number' ? agora : Date.now();
  const a = aviso || {};
  const renova = Date.parse(a.renova);
  const tentar = Date.parse(a.tentarEm);
  let ate = Number.isFinite(tentar) && tentar > t ? tentar : t + PAUSA_PADRAO_MS;
  if (Number.isFinite(renova) && renova > t) ate = Math.min(ate, renova);
  estado.pausaIA = { ate: ate, renova: Number.isFinite(renova) && renova > t ? renova : 0, motivo: 'cota' };
  avisarMudancaIA();
}

// Falha de rede (o pedido nem chegou ao Worker: sem sinal, rede cativa, tempo esgotado): por 30 s as próximas perguntas nem esperam pela rede.
// Evita 20 s de espera a cada pergunta em rede ruim. Volta sozinha quando o navegador avisa que a internet voltou.
const PAUSA_REDE_MS = 30 * 1000;
function pausarPorRede(agora) {
  const t = typeof agora === 'number' ? agora : Date.now();
  estado.pausaIA = { ate: t + PAUSA_REDE_MS, renova: 0, motivo: 'rede' };
  avisarMudancaIA();
}

// Por que a IA não está disponível agora? 'cota' | 'rede' | '' (disponível, ou nunca configurada).
function motivoSemIA() {
  if (iaPausada()) return estado.pausaIA.motivo || 'cota';
  if (cfg.endpoint && !iaLigada()) return 'rede';
  return '';
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  // Internet voltou: a pausa por rede acaba na hora (a de cota continua até a hora dela).
  window.addEventListener('online', function () { if (estado.pausaIA.motivo === 'rede') retomarIA(); else avisarMudancaIA(); });
  window.addEventListener('offline', function () { avisarMudancaIA(); });
}

function retomarIA() { estado.pausaIA = { ate: 0, renova: 0, motivo: '' }; avisarMudancaIA(); }

// "20:00" no horário do aparelho; '' se não souber a hora.
function horaLocal(ms) {
  if (!ms) return '';
  try { return new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; }
}

// Frase curta para os avisos e mensagens: quando a IA volta.
function quandoVoltaIA() {
  if (motivoSemIA() === 'rede') return 'Estou sem conexão com a IA agora (sem internet ou sinal fraco). Volto a usá-la assim que a conexão voltar.';
  const h = horaLocal(estado.pausaIA.renova);
  return h ? 'A cota gratuita da IA acabou por hoje e renova às ' + h + ' (horário do aparelho). Vou testar a IA de novo de tempos em tempos.' : 'A cota gratuita da IA acabou por hoje. Vou testar a IA de novo de tempos em tempos.';
}

// Estado para o app mostrar uma faixa ("IA em pausa até 20:00"): { pausada, renova (ms ou 0), renovaEm ('HH:MM' ou '') }.
function estadoDaIA() {
  const m = motivoSemIA();
  return { pausada: !!m, motivo: m, renova: m === 'cota' ? estado.pausaIA.renova : 0, renovaEm: m === 'cota' ? horaLocal(estado.pausaIA.renova) : '' };
}

// Avisos de mudança (v0.27.0): o app mostra uma faixa "sem internet" ou "IA de volta" sem ficar consultando. fn({ pausada, motivo, renova, renovaEm, pendentes }).
// Só dispara quando o estado muda de verdade (cada resposta bem-sucedida chama retomarIA e não deve gerar aviso). Devolve a função que cancela.
function chaveDoEstadoIA() { const e = estadoDaIA(); return e.motivo + '|' + e.renova + '|' + estado.pendentes.length; }
function avisarMudancaIA() {
  const chave = chaveDoEstadoIA();
  if (chave === estado.ultimoAviso) return;
  estado.ultimoAviso = chave;
  const e = Object.assign({}, estadoDaIA(), { pendentes: estado.pendentes.length });
  estado.ouvintes.slice().forEach(function (fn) { try { fn(e); } catch (x) { /* um app com erro não derruba os outros */ } });
}
function aoMudarIA(fn) {
  if (typeof fn !== 'function') return function () {};
  estado.ouvintes.push(fn);
  return function () { estado.ouvintes = estado.ouvintes.filter(function (x) { return x !== fn; }); };
}

// Perguntas que só a base respondeu porque a IA estava fora (sem internet, sinal fraco ou cota). Até 5, sem repetir, só nesta sessão.
// Quando a IA volta, o app pode oferecer "refazer com a IA" (refazerPendentes). A pergunta já passou pelo filtro de dados pessoais.
const MAX_PENDENTES = 5;
function registrarPendente(pergunta) {
  const q = String(pergunta || '').trim().slice(0, 600);
  if (!q) return;
  const n = normalizar(q);
  estado.pendentes = estado.pendentes.filter(function (p) { return normalizar(p.pergunta) !== n; });
  estado.pendentes.push({ pergunta: q, ts: Date.now() });
  if (estado.pendentes.length > MAX_PENDENTES) estado.pendentes = estado.pendentes.slice(-MAX_PENDENTES);
}
function removerPendente(pergunta) {
  const n = normalizar(String(pergunta || ''));
  estado.pendentes = estado.pendentes.filter(function (p) { return normalizar(p.pergunta) !== n; });
}
function pendentesIA() { return estado.pendentes.map(function (p) { return { pergunta: p.pergunta, ts: p.ts }; }); }

// Refaz, uma a uma e em ordem, as perguntas pendentes, enquanto a IA estiver disponível. Para na primeira que a IA não puder responder.
// Devolve [{ pergunta, resposta }] só com as que a IA respondeu de fato.
async function refazerPendentes(opcoes) {
  const saida = [];
  while (estado.pendentes.length && iaLigada() && !iaPausada()) {
    const p = estado.pendentes.shift();
    const r = await perguntar(p.pergunta, Object.assign({}, opcoes || {}, { semAcoes: true }));
    if (r && r.tipo === 'ia' && !r.deMemoria) saida.push({ pergunta: p.pergunta, resposta: r });
    else if (motivoSemIA()) break;   // a IA caiu de novo: perguntar() já guardou a pergunta de volta como pendente
  }
  avisarMudancaIA();
  return saida;
}

// ------------------------------------------------------------------ ações e buscas

const REG_ACAO = /^(abrir|abra|abre|ir para|ir pra|va para|va pra|me leve|leve me|mostrar|mostre|navegar)\b\s*(.*)$/;
// Verbos de fechar: só valem se o app registrou uma ação com esse rótulo; senão a frase segue para a IA.
// Verbos mais soltos ("chama o sibec", "acessar o cadunico", "entrar no drive"): só valem se a frase for SÓ o pedido
// (verbo + nome de uma ação registrada + palavras de ligação). Qualquer outra palavra manda a frase para a IA,
// para "chamar o conselho tutelar, como faço?" ou "acessar o PAIF para quê?" não virarem abertura de tela.
const REG_ACAO_SOLTO = /^(chamar|chame|chama|acessar|acesse|acessa|entrar no|entrar na|entrar nos|entrar nas|entrar em|entre no|entre na|entre nos|entre nas|entre em|iniciar|inicie|lancar|lance|carregar|carregue|vai para|vai pra|ir ao|ir a|va ao|va a)\b\s*(.*)$/;
const REG_FECHAR = /^(fechar|feche|fecha|encerrar|encerre|encerra|terminar|termine|termina|finalizar|finalize|finaliza|sair|saia)\b\s*(.*)$/;
// Palavras que podem sobrar numa frase que é SÓ o pedido de fechar ("terminar esta conversa agora"). Qualquer outra manda a frase para a IA:
// "terminar a conversa com o cidadão, como faço?" é pergunta, não comando, e não pode apagar a conversa.
const SOBRA_FECHAR = { esta: 1, essa: 1, este: 1, esse: 1, atual: 1, aberta: 1, aberto: 1, ja: 1, logo: 1, aqui: 1, com: 1, paulus: 1, boa: 1, vista: 1, rota: 1, rotas: 1 };
const REG_BUSCA = /^(buscar|busque|procurar|procure|achar|ache|encontrar|encontre)\b\s*(.*)$/;

function acharPorRotulo(lista, alvo) {
  const texto = ' ' + alvo + ' ';
  let melhor = null, tam = 0;
  for (const item of lista) {
    for (const r of item.rotulos) {
      if (r.length > tam && texto.indexOf(' ' + r + ' ') !== -1) { melhor = item; tam = r.length; }
    }
  }
  return melhor;
}

// Palavras de ligação que podem sobrar numa frase que é só o pedido de abrir.
const LIGACAO = { e: 1, o: 1, a: 1, os: 1, as: 1, tambem: 1, depois: 1, mais: 1, um: 1, uma: 1, app: 1, apps: 1, aplicativo: 1, aplicativos: 1, aba: 1, abas: 1, site: 1, sites: 1, sistema: 1, pagina: 1, link: 1, por: 1, favor: 1, pra: 1, para: 1, mim: 1, agora: 1, pelo: 1, pela: 1, no: 1, na: 1, nos: 1, nas: 1, do: 1, da: 1, dos: 1, das: 1, de: 1 };

// "abrir o Argo e o Anona": várias ações de uma vez, só se TODAS as partes forem reconhecidas e nenhuma pedir confirmação.
function tratarVariasAcoes(resto, fechando) {
  if (fechando) return null;
  let sobra = ' ' + resto + ' ';
  const achadas = [];
  // rótulos mais longos primeiro, para "argo suas" não ser comido por "argo"
  const pares = [], posicao = new Map();
  estado.acoes.forEach(function (a) { if (!a.fechar) a.rotulos.forEach(function (r) { pares.push([r, a]); }); });
  pares.sort(function (x, y) { return y[0].length - x[0].length; });
  for (const par of pares) {
    const chave = ' ' + par[0] + ' ';
    if (sobra.indexOf(chave) !== -1 && achadas.indexOf(par[1]) === -1) {
      achadas.push(par[1]); posicao.set(par[1], (' ' + resto + ' ').indexOf(chave));
      sobra = sobra.split(chave).join(' ');
    }
  }
  if (achadas.length < 2 || achadas.length > 6) return null;
  achadas.sort(function (x, y) { return posicao.get(x) - posicao.get(y); });
  // só vale se o resto da frase for ligação ("e", "o", "tambem"...): qualquer palavra estranha cancela o lote
  if (sobra.split(/\s+/).filter(Boolean).some(function (w) { return !LIGACAO[w]; })) return null;
  if (achadas.some(function (a) { return a.confirmar; })) return null;
  achadas.forEach(function (a) { a.executar(); estado.mem.aprenderAcao(a.id); });
  return { tipo: 'acao', acao: achadas.map(function (a) { return a.id; }).join(','), texto: 'Pronto: ' + achadas.map(function (a) { return a.titulo; }).join(', ') + '.', executada: true };
}

// Verbo solto: devolve a resposta só se TODA a frase for o pedido; senão null (e a frase segue para a IA).
function tratarAcaoSolta(resto) {
  const varias = tratarVariasAcoes(resto, false);
  if (varias) return varias;
  const a = acharPorRotulo(estado.acoes.filter(function (x) { return !x.fechar; }), resto);
  if (!a) return null;
  let sobra = ' ' + resto + ' ';
  a.rotulos.slice().sort(function (x, y) { return y.length - x.length; }).forEach(function (r) { sobra = sobra.split(' ' + r + ' ').join(' '); });
  if (sobra.split(/\s+/).filter(Boolean).some(function (w) { return !LIGACAO[w]; })) return null;
  return tratarAcao(resto);
}

// Nome solto ("youtube", "gmail", "google e gmail"): ações registradas com { nome: true } abrem só digitando o nome, SEM verbo.
// Só vale se a frase inteira for o nome (ou vários nomes) mais palavras de ligação; qualquer outra palavra manda a frase para a IA
// ("como criar um e-mail no gmail" é pergunta, não abre nada). Ações que pedem confirmação nunca entram.
function tratarNomeSolto(alvo) {
  const lista = estado.acoes.filter(function (x) { return x.nome && !x.fechar && !x.confirmar; });
  if (!lista.length) return null;
  let sobra = ' ' + alvo + ' ';
  const achadas = [], pos = new Map();
  const pares = [];
  lista.forEach(function (a) { a.rotulos.forEach(function (r) { pares.push([r, a]); }); });
  pares.sort(function (x, y) { return y[0].length - x[0].length; });
  pares.forEach(function (par) {
    const chave = ' ' + par[0] + ' ';
    if (sobra.indexOf(chave) !== -1 && achadas.indexOf(par[1]) === -1) {
      achadas.push(par[1]); pos.set(par[1], (' ' + alvo + ' ').indexOf(chave));
      sobra = sobra.split(chave).join(' ');
    }
  });
  if (!achadas.length || achadas.length > 4) return null;
  if (sobra.split(/\s+/).filter(Boolean).some(function (w) { return !LIGACAO[w]; })) return null;
  achadas.sort(function (x, y) { return pos.get(x) - pos.get(y); });
  achadas.forEach(function (a) { a.executar(); estado.mem.aprenderAcao(a.id); });
  return { tipo: 'acao', acao: achadas.map(function (a) { return a.id; }).join(','), texto: 'Pronto: ' + achadas.map(function (a) { return a.titulo; }).join(', ') + '.', executada: true };
}

// Endereço digitado ("globo.com", "www.uol.com.br", "abrir https://exemplo.org/pagina"): abre direto, só se a frase for SÓ o endereço
// (com verbo/cortesia/ligação opcionais). Só https, só domínios de terminação comum, nada de usuário@ nem porta; e-mail e nome de arquivo ficam de fora.
const TLDS_SITE = { com: 1, br: 1, org: 1, net: 1, edu: 1, gov: 1, mil: 1, int: 1, io: 1, app: 1, dev: 1, info: 1, me: 1, tv: 1, co: 1, ai: 1, pt: 1, ar: 1, us: 1, uk: 1, shop: 1, store: 1, online: 1, site: 1, tech: 1, blog: 1, news: 1, art: 1, xyz: 1, club: 1, live: 1, digital: 1, cloud: 1, ch: 1, nl: 1, be: 1, at: 1, se: 1, ie: 1, nz: 1, au: 1, in: 1, bo: 1, ve: 1, ec: 1, de: 1, fr: 1, es: 1, it: 1, jp: 1, cn: 1, ca: 1, mx: 1, cl: 1, uy: 1, py: 1, pe: 1 };
const VERBO_ENDERECO = { abrir: 1, abra: 1, abre: 1, acessar: 1, acesse: 1, acessa: 1, chamar: 1, chame: 1, chama: 1, entrar: 1, entre: 1, ir: 1, va: 1, vai: 1, leve: 1, me: 1, mostrar: 1, mostre: 1, navegar: 1, visitar: 1, visite: 1, ao: 1, a: 1, pagina: 1, por: 1, favor: 1, paulus: 1, pode: 1, poderia: 1, voce: 1, quero: 1, que: 1, preciso: 1, vamos: 1, vamo: 1, entao: 1, agora: 1 };
function urlDeEndereco(palavra) {
  let p = String(palavra || '').trim().replace(/^[("'“‘<]+/, '').replace(/[)"'”’>.,;:!?]+$/, '');
  if (!p || p.length > 200 || /[@\s]/.test(p)) return '';
  const m = /^(?:https?:\/\/)?((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+([a-z]{2,10}))(\/[^\s]*)?$/i.exec(p);
  if (!m) return '';
  if (!TLDS_SITE[m[2].toLowerCase()]) return '';
  if (m[3] && /^\/+[^/]*[<>"{}|\\^`]/.test(m[3])) return '';
  return 'https://' + m[1].toLowerCase() + (m[3] || '');
}
function tratarEnderecoSolto(t) {
  if (typeof estado.siteLivre !== 'function') return null;
  const palavras = String(t || '').trim().split(/\s+/).filter(Boolean);
  if (!palavras.length || palavras.length > 7) return null;
  let url = '';
  for (const p of palavras) {
    const u = urlDeEndereco(p);
    if (u) { if (url) return null; url = u; continue; }   // dois endereços na mesma frase: segue para a IA
    const w = normalizar(p);
    if (w && !VERBO_ENDERECO[w] && !LIGACAO[w]) return null;
  }
  if (!url) return null;
  const host = url.replace(/^https:\/\//, '').split('/')[0];
  estado.siteLivre(url);
  return { tipo: 'acao', acao: 'site-livre', texto: 'Pronto: abrindo ' + host + '.', executada: true };
}

// "pesquisar tênis no mercado livre", "buscar lofi no youtube", "pesquisar ECA no google": só vale com verbo de pesquisa + assunto + "no/na/em" + site
// registrado com abrirBusca. Sem assunto ("buscar no youtube") ou com site desconhecido, segue o caminho de sempre. O assunto sai como foi digitado.
function tratarBuscaNoSite(t) {
  const m = /^\s*(?:(?:por favor|paulus|pode|poderia|voce pode|voce poderia|você pode|você poderia|quero que voce|quero que você|preciso que voce|preciso que você)\s+)*(?:pesquisar|pesquise|pesquisa|buscar|busque|procurar|procure)\s+(.+)\s+(?:no|na|nos|nas|pelo|pela|em)\s+(?:o\s+|a\s+)?(.+?)\s*[.!?]*\s*$/i.exec(String(t || ''));
  if (!m) return null;
  const assunto = m[1].trim();
  if (!assunto || assunto.length > 200) return null;
  const alvo = normalizar(m[2]).replace(/^(?:o|a|os|as|site|app|aplicativo)\s+/, '');
  const a = estado.acoes.filter(function (x) { return x.abrirBusca && !x.fechar && !x.confirmar; })
    .filter(function (x) { return x.rotulos.indexOf(alvo) !== -1; })[0];
  if (!a) return null;
  a.abrirBusca(assunto);
  estado.mem.aprenderAcao(a.id);
  return { tipo: 'acao', acao: a.id + ':busca', texto: 'Pronto: pesquisando "' + assunto + '" em ' + a.titulo + '.', executada: true };
}

// Site pelo NOME, fora do catálogo ("abrir o site da Natura", "abrir natura"): o Paulus não adivinha endereço (evita site falso),
// pesquisa o nome no Google. Com a palavra "site"/"portal" a pessoa disse o que quer e a pesquisa abre direto; sem ela, o Paulus pergunta antes,
// porque o nome vai para o Google e pode ser o de uma pessoa. Dado pessoal reconhecível nunca vai.
const RE_PEDIDO_SITE = /^\s*(?:(?:por favor|paulus|pode|poderia|você pode|voce pode|você poderia|voce poderia|quero que você|quero que voce|preciso que você|preciso que voce|agora)[\s,]+)*(?:abrir|abra|abre|acessar|acesse|acessa)\s+(?:(?:o|a)\s+)?((?:site|portal|página|pagina)\s+(?:(?:oficial|da|do|de|das|dos)\s+)*)?(.+?)(?:[\s,]+(?:por favor|pra mim|para mim|agora))*\s*[.!]*\s*$/i;
const NAO_E_SITE = /(^| )(um|uma|meu|minha|meus|minhas|esse|essa|este|esta|aquele|aquela|isso|isto|arquivo|arquivos|documento|documentos|pasta|ficha|fichas|cadastro|prontuario|relatorio|relatorios|planilha|planilhas|tabela|conversa|familia|usuario|usuaria|paciente|atendimento|caso|processo|encaminhamento|anexo|foto|fotos|camera|aba|tela|painel|menu|janela|app|aplicativo|chamado|contato|mao|conta|vaga|beneficio)( |$)/;
function tratarSitePorNome(t, soExplicito) {
  if (typeof estado.siteLivre !== 'function') return null;
  const m = RE_PEDIDO_SITE.exec(String(t || ''));
  if (!m) return null;
  const explicito = /^(site|portal)/i.test(m[1] || '');
  if (soExplicito && !explicito) return null;
  const nome = m[2].trim().replace(/^(?:o|a|os|as)\s+/i, '');
  const chave = normalizar(nome);
  if (!chave || nome.length > 60 || chave.split(' ').length > (explicito ? 7 : 4)) return null;
  if (/[?@<>]|\d{5,}/.test(nome) || temDadoPessoal(t)) return null;
  if (!explicito && NAO_E_SITE.test(chave)) return null;
  if (/^(site|sites|pagina|portal|link)$/.test(chave)) return null;
  if (explicito) {
    // Nome que o app já conhece (tela, sistema ou site) segue o caminho de sempre.
    // Confere com e sem o "site"/"portal" da frase, porque há nome cadastrado que o inclui ("portal de periodicos").
    const rotulos = [];
    estado.acoes.forEach(function (a) { if (!a.fechar) rotulos.push.apply(rotulos, a.rotulos); });
    rotulos.sort(function (x, y) { return y.length - x.length; });
    const conhecido = [normalizar(m[1] + nome), chave].some(function (frase) {
      let sobra = ' ' + frase + ' ';
      rotulos.forEach(function (r) { sobra = sobra.split(' ' + r + ' ').join(' '); });
      return sobra.split(/\s+/).filter(Boolean).every(function (w) { return LIGACAO[w] || w === 'portal' || w === 'oficial'; });
    });
    if (conhecido) return null;
  }
  const abrir = function () { estado.siteLivre('https://www.google.com/search?q=' + encodeURIComponent(nome)); };
  if (!explicito) return { tipo: 'acao', acao: 'site-pesquisa', texto: 'Não tenho o endereço de "' + nome + '". Posso pesquisar no Google?', pedeConfirmacao: true, confirmar: abrir };
  abrir();
  return { tipo: 'acao', acao: 'site-pesquisa', texto: 'Pronto: pesquisando "' + nome + '" no Google. Toque no site certo nos resultados.', executada: true };
}

// Verbo de fechar: só vale se a frase for SÓ o pedido e houver ação de fechar registrada com aquele rótulo; senão null (segue para a IA).
function tratarFechar(resto) {
  const a = acharPorRotulo(estado.acoes.filter(function (x) { return x.fechar; }), resto);
  if (!a) return null;
  let sobra = ' ' + resto + ' ';
  a.rotulos.slice().sort(function (x, y) { return y.length - x.length; }).forEach(function (r) { sobra = sobra.split(' ' + r + ' ').join(' '); });
  if (sobra.split(/\s+/).filter(Boolean).some(function (w) { return !LIGACAO[w] && !SOBRA_FECHAR[w]; })) return null;
  return tratarAcao(resto, true);
}

// Duas ou três telas combinam com o pedido: em vez de chutar, pergunta "você quis dizer?" com um botão que já ABRE a escolhida
// (e grava o apelido, para a próxima vez abrir direto).
function duvidaDeAcao(frase, candidatas) {
  const aprendivel = normalizar(frase).split(' ').filter(Boolean).length <= 4;
  return {
    tipo: 'acao_desconhecida',
    texto: 'Você quis dizer qual destas?',
    opcoes: candidatas.map(function (x) { return x.titulo; }),
    opcoesAcoes: candidatas.map(function (x) { return { id: x.id, rotulo: x.titulo, executar: function () { return x.executar(); } }; }),
    aprender: function (id) { return aprendivel ? estado.mem.vincular(frase, id) : (estado.mem.aprenderAcao(id), true); },
    duvida: true
  };
}

// Pedido de abrir uma tela dito do jeito do dia a dia ("quero ver quanto gastei", "onde fica a música?", "despezas"): shared/navegacao.mjs.
// Só roda depois dos atalhos exatos e de todos os respondedores locais; pergunta de conteúdo ("o que é um gráfico de pizza?") não passa daqui.
function tratarNavegacaoNatural(t, prefixoId) {
  const lista = estado.acoes.filter(function (x) { return !x.fechar && (!prefixoId || x.id.indexOf(prefixoId) === 0); });
  if (!lista.length) return null;
  let r = null;
  try { r = interpretarNavegacao(t, lista); } catch (e) { r = null; }
  if (!r) return null;
  if (r.tipo === 'duvida') {
    const cand = r.ids.map(function (id) { return lista.filter(function (x) { return x.id === id; })[0]; }).filter(Boolean);
    return cand.length > 1 ? duvidaDeAcao(t, cand) : null;
  }
  const a = lista.filter(function (x) { return x.id === r.id; })[0];
  if (!a) return null;
  if (a.confirmar) return { tipo: 'acao', acao: a.id, texto: 'Posso fazer isso, mas preciso da sua confirmação.', pedeConfirmacao: true, confirmar: function () { estado.mem.aprenderAcao(a.id); return a.executar(); } };
  const dito = a.executar();
  estado.mem.aprenderAcao(a.id);
  return { tipo: 'acao', acao: a.id, texto: typeof dito === 'string' && dito ? dito : 'Abri: ' + a.titulo + '.', executada: true, entendidoComo: r.motivo };
}

// Guia do app: o texto vem de shared/guia-app.mjs; as ações de aba que o app registrou viram botões "Abrir ..." (quem toca é a pessoa).
function tratarGuiaDoApp(t) {
  let g = null;
  try { g = respostaDoGuia(t, estado.acoes, { semIA: !iaLigada() }); } catch (e) { g = null; }
  if (!g) return null;
  const botoes = (g.abrir || []).map(function (id) {
    const a = estado.acoes.filter(function (x) { return x.id === id; })[0];
    return a ? { id: a.id, rotulo: 'Abrir ' + a.titulo, confirmar: a.confirmar, executar: a.executar } : null;
  }).filter(Boolean);
  return { tipo: 'guia', texto: g.texto, fontes: [], avisos: [], local: true, sugestoes: g.sugestoes || [], acoes: botoes, painel: g.painel || '' };
}

// Guia de Relatórios locais: o chat explica cada etapa (passo a passo, limites, arquivo gerado, privacidade) e abre a aba pelo botão; o texto vem de
// shared/relatorios-guia.mjs, no aparelho, sem IA e sem rede. Os arquivos continuam sendo escolhidos na janela de Relatórios locais, nunca no chat.
function tratarGuiaRelatorios(t) {
  let g = null;
  const ult = estado.relUltima && Date.now() - estado.relUltima.quando < 15 * 60 * 1000 ? { etapa: estado.relUltima.etapa } : null;
  try { g = respostaRelatorios(t, estado.acoes, ult); } catch (e) { g = null; }
  if (!g) return null;
  estado.relUltima = g.etapa ? { etapa: g.etapa, quando: Date.now() } : null;
  const botoes = (g.abrir || []).map(function (id) {
    const a = estado.acoes.filter(function (x) { return x.id === id; })[0];
    return a ? { id: a.id, rotulo: 'Abrir ' + a.titulo, confirmar: a.confirmar, executar: a.executar } : null;
  }).filter(Boolean);
  return { tipo: 'guia', texto: g.texto, fontes: [], avisos: [], local: true, sugestoes: g.sugestoes || [], acoes: botoes, painel: 'painel-relatorios' };
}

function tratarAcao(resto, fechando) {
  const varias = tratarVariasAcoes(resto, fechando);
  if (varias) return varias;
  // Apelido que a pessoa ensinou ("cadunico" -> tela X) vale antes do rótulo cadastrado pelo app.
  const idApelido = estado.mem.apelidoDe(resto.trim());
  const doVerbo = estado.acoes.filter(function (x) { return !!x.fechar === !!fechando; });
  let a = (idApelido && doVerbo.filter(function (x) { return x.id === idApelido; })[0]) || acharPorRotulo(doVerbo, resto);
  // Não achou pelo nome exato: tenta pelo jeito de falar (plural, erro de digitação, sinônimo) antes de desistir.
  if (!a && !fechando) {
    const parecidas = acoesParecidas(resto, doVerbo, 3);
    if (parecidas.length && (parecidas.length === 1 || parecidas[0].pontos - parecidas[1].pontos >= 0.1)) a = doVerbo.filter(function (x) { return x.id === parecidas[0].id; })[0] || null;
    else if (parecidas.length > 1) return duvidaDeAcao(resto, parecidas.map(function (p) { return doVerbo.filter(function (x) { return x.id === p.id; })[0]; }).filter(Boolean));
  }
  if (!a) {
    return {
      tipo: 'acao_desconhecida',
      texto: 'Não encontrei essa tela ou função neste app.',
      opcoes: doVerbo.map(function (x) { return x.rotulos[0]; }),
      // Para o app oferecer "era esta?": ao tocar numa opção, aprender(id) grava o apelido e da próxima vez o Paulus já sabe.
      opcoesAcoes: doVerbo.map(function (x) { return { id: x.id, rotulo: x.titulo }; }),
      aprender: function (id) { return estado.mem.vincular(resto, id); }
    };
  }
  if (a.confirmar) {
    return { tipo: 'acao', acao: a.id, texto: 'Posso fazer isso, mas preciso da sua confirmação.', pedeConfirmacao: true, confirmar: function () { estado.mem.aprenderAcao(a.id); return a.executar(); } };
  }
  const dito = a.executar();
  estado.mem.aprenderAcao(a.id);
  // executar() pode devolver o texto da resposta ("Mapa fechado.", "Não há mapa aberto."); sem texto, "Pronto."
  return { tipo: 'acao', acao: a.id, texto: typeof dito === 'string' && dito ? dito : 'Pronto.', executada: true };
}

async function tratarBusca(resto) {
  const escolhidas = [];
  const alvo = acharPorRotulo(estado.buscas, resto);
  if (alvo) escolhidas.push(alvo); else Array.prototype.push.apply(escolhidas, estado.buscas);
  if (!escolhidas.length) return { tipo: 'sem_resposta', texto: 'Este app ainda não tem buscas ligadas ao Paulus.' };
  const itens = [];
  for (const b of escolhidas) {
    try {
      const r = await Promise.resolve(b.buscar(resto));
      if (Array.isArray(r)) Array.prototype.push.apply(itens, r);
    } catch (e) { /* uma busca com problema não derruba as outras */ }
  }
  const lista = itens.slice(0, 20);
  return {
    tipo: 'busca',
    texto: lista.length ? 'Encontrei ' + lista.length + ' resultado(s) neste aparelho.' : 'Não encontrei nada para essa busca.',
    itens: lista
  };
}

// ------------------------------------------------------------------ IA

function estourouLimiteLocal() {
  const agora = Date.now();
  estado.envios = estado.envios.filter(function (t) { return agora - t < 60000; });
  if (estado.envios.length >= cfg.porMinuto) return 'Muitas perguntas seguidas. Aguarde um minuto.';
  const ultimo = estado.envios[estado.envios.length - 1] || 0;
  if (agora - ultimo < cfg.minIntervaloMs) return 'Calma, uma pergunta de cada vez.';
  estado.envios.push(agora);
  return '';
}

// A conversa inteira conta: as últimas mensagens vão inteiras e as perguntas mais antigas vão só como pergunta (curtas),
// para o Worker montar o resumo "o que já foi perguntado". Em pedido de ajuste ("mais curto"), a ÚLTIMA resposta vai maior (até 3000),
// senão a IA reescreve só o começo dela.
function historicoParaEnvio(externo, ajuste) {
  const c = compactarHistorico(Array.isArray(externo) ? externo : estado.historico, { recentes: cfg.maxHistorico });
  const lista = c.antigas.map(function (t) { return { papel: 'usuario', texto: t }; }).concat(c.recentes);
  let ultima = -1;
  lista.forEach(function (h, i) { if (h && h.papel !== 'usuario') ultima = i; });
  return lista.map(function (h, i) {
    return { papel: h.papel, texto: estado.pessoas.ocultar(String(h.texto).slice(0, ajuste && i === ultima ? 3000 : 1200)) };
  });
}

function fichasPublicas(texto, aba, externas) {
  if (Array.isArray(externas)) return externas.slice(0, MAX_FICHAS);
  if (!estado.fichas) return [];
  try {
    const r = estado.fichas(texto, aba);
    return Array.isArray(r) ? r.slice(0, MAX_FICHAS) : [];
  } catch (e) { return []; }
}

function telefonesConhecidos(fichas) {
  const set = {};
  for (const f of fichas) {
    const t = String((f && f.telefones) || '');
    (t.match(/\d[\d\s().-]{6,}\d/g) || []).forEach(function (n) { set[n.replace(/\D/g, '').slice(-8)] = 1; });
  }
  return set;
}

// Telefone no texto da IA: com ou sem DDD, fixo (8 dígitos), celular (9) e 0800. Não casa dentro de número maior
// (protocolo, CPF). Sem lookbehind (Safari antigo): o caractere antes do número entra no padrão e é descartado.
const RE_TELEFONE = /(^|[^\d])(0800[\s.-]?\d{3}[\s.-]?\d{3,4}|(?:\(?\d{2}\)?[\s.-]?)?9?\d{4}[\s.-]?\d{4})(?!\d)/g;

function telefonesNoTexto(texto) {
  const achados = [];
  const t = String(texto);
  let m;
  RE_TELEFONE.lastIndex = 0;
  while ((m = RE_TELEFONE.exec(t)) !== null) {
    achados.push(m[2]);
    RE_TELEFONE.lastIndex = m.index + m[0].length; // o caractere seguinte (não-dígito) pode abrir o próximo
  }
  return achados;
}

// Confere se a IA citou telefone que não veio das fichas. Devolve a lista dos desconhecidos.
function telefonesDesconhecidos(texto, fichas) {
  const conhecidos = telefonesConhecidos(fichas);
  return telefonesNoTexto(texto).filter(function (n) {
    if (/^(?:19|20)\d{2}[-\s.]+(?:19|20)\d{2}$/.test(n.trim())) return false; // "2023-2026" é intervalo de anos
    return !conhecidos[n.replace(/\D/g, '').slice(-8)];
  });
}

// Ações que a IA pode PROPOR neste app: as registradas ou as passadas na chamada (opcoes.acoes, para apps com o próprio cérebro).
// Cada uma: { id, rotulo|titulo, descricao?, confirmar?, executar? }. Só id, nome e descrição vão ao Worker; nada executa sozinho.
// O que o app sabe abrir/fazer, em até MAX_ACOES_ENVIADAS itens. Com muitas ações (o console tem dezenas de sites e sistemas),
// as TELAS do app vêm primeiro e depois as mais parecidas com a pergunta; assim a IA sempre enxerga a aba certa para propor.
function acoesDisponiveis(externas, texto) {
  const lista = Array.isArray(externas) ? externas : estado.acoes;
  const saida = [];
  for (const a of lista) {
    if (!a || !RE_ID_ACAO.test(String(a.id || ''))) continue;
    const rotulo = String(a.rotulo || a.titulo || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!rotulo) continue;
    saida.push({ id: String(a.id), rotulo: rotulo, descricao: String(a.descricao || '').replace(/\s+/g, ' ').trim().slice(0, 100), confirmar: !!a.confirmar, executar: a.executar, rotulos: a.rotulos, palavras: a.palavras, titulo: a.titulo, nome: a.nome });
  }
  if (saida.length <= MAX_ACOES_ENVIADAS) return saida;
  const escolhidas = [], vistas = new Set();
  const pegar = function (a) { if (a && !vistas.has(a.id) && escolhidas.length < MAX_ACOES_ENVIADAS) { vistas.add(a.id); escolhidas.push(a); } };
  if (texto) acoesParecidas(texto, saida, 8).forEach(function (p) { pegar(saida.find(function (a) { return a.id === p.id; })); });
  saida.filter(function (a) { return /^(painel|modo|rel|modelo|nova|salvar)-/.test(a.id); }).forEach(pegar);
  saida.forEach(pegar);
  return escolhidas;
}

function lerSSE(resp, ganchos, controle) {
  return new Promise(function (resolve, reject) {
    const leitor = resp.body.getReader();
    const dec = new TextDecoder();
    let buf = '', acumulado = '', fontes = [], habilidades = [], citaveis = null, imagem = null, externa = false, recebeu = false, fim = false;
    function ler() {
      leitor.read().then(function (r) {
        controle.tique();
        if (r.done) { fim = true; }
        else buf += dec.decode(r.value, { stream: true });
        const linhas = buf.split('\n');
        buf = fim ? '' : linhas.pop();
        for (const l of linhas) {
          const t = l.trim();
          if (t.indexOf('data:') !== 0) continue;
          const corpo = t.slice(5).trim();
          if (!corpo || corpo === '[DONE]') continue;
          let ev;
          try { ev = JSON.parse(corpo); } catch (e) { continue; }
          if (ev.erro) { reject(new Error(String(ev.erro))); return; }
          if (Array.isArray(ev.fontes)) { fontes = ev.fontes; if (ganchos.onFontes) ganchos.onFontes(fontes); }
          if (Array.isArray(ev.habilidades)) { habilidades = ev.habilidades.map(String).slice(0, 3); if (ganchos.onHabilidades) ganchos.onHabilidades(habilidades); }
          if (ev.citaveis && typeof ev.citaveis === 'object') citaveis = ev.citaveis;
          if (ev.imagem && typeof ev.imagem === 'object') imagem = ev.imagem;
          if (ev.externa === true) externa = true;
          // Resposta reescrita pelo Worker (citação sem fonte tirada): substitui o texto já mostrado.
          if (typeof ev.corrigido === 'string' && ev.corrigido.trim()) {
            acumulado = ev.corrigido;
            if (ganchos.onToken) ganchos.onToken('', ocultarControles(acumulado));
          }
          if (typeof ev.t === 'string') {
            recebeu = true;
            acumulado += ev.t;
            // Os rótulos "AÇÕES NO APP:" e "SUGESTÕES:" (e o que vem depois) nunca chegam à tela.
            if (ganchos.onToken) ganchos.onToken(ev.t, ocultarControles(acumulado));
          }
        }
        if (fim) {
          if (!recebeu) reject(new Error('Resposta vazia.')); else resolve({ texto: acumulado, fontes: fontes, habilidades: habilidades, citaveis: citaveis, imagem: imagem, externa: externa });
        } else ler();
      }).catch(reject);
    }
    ler();
  });
}

// Imagem que o app manda ler: data URI JPEG, PNG ou WebP, já reduzida (console/docs.js). O Worker confere de novo (assinatura do arquivo e tamanho).
const IMAGEM_MAX_ENVIO = 1200000;
function imagemValida(img) {
  return !!img && typeof img === 'object' && typeof img.dados === 'string' && img.dados.length <= IMAGEM_MAX_ENVIO && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(img.dados);
}
function imagensValidas(lista) {
  return Array.isArray(lista) && lista.length > 0 && lista.length <= 5 && lista.every(imagemValida);
}

// Leitura da imagem que o Worker devolve ({ nome, texto, perdidos }): o app a mantém "em uso" e as próximas perguntas seguem como documento anexado.
function imagemLidaSaneada(l) {
  if (!l || typeof l !== 'object' || typeof l.texto !== 'string' || !l.texto.trim()) return null;
  const paginasTotal = Math.max(1, Math.min(10000, Number(l.paginasTotal) || 1));
  return { nome: String(l.nome || 'imagem').replace(/[\r\n\t]+/g, ' ').slice(0, 120), texto: l.texto.slice(0, 8000), perdidos: Math.max(0, Math.min(999, Number(l.perdidos) || 0)), paginas: Math.max(1, Math.min(paginasTotal, Number(l.paginas) || 1)), paginasTotal: paginasTotal, pdfEscaneado: l.pdfEscaneado === true };
}

async function pedirIA(texto, opcoes) {
  const bloqueio = estourouLimiteLocal();
  if (bloqueio) return { tipo: 'erro', texto: bloqueio };

  // Documento anexado: só trechos escolhidos e sem dado pessoal saem do aparelho.
  let documento = null;
  if (opcoes.documento) {
    documento = docPreparar(opcoes.documento, texto);
    if (!documento || !documento.trechos.length) return { tipo: 'bloqueio', texto: 'Não consegui usar o documento: os trechos têm dados pessoais (nome, CPF/e-mail...) ou não há texto. Anexe uma versão sem identificação das pessoas.', fontes: [], avisos: [] };
  }
  if (opcoes.imagens !== undefined && !imagensValidas(opcoes.imagens)) return { tipo: 'erro', texto: 'Não consegui preparar as páginas do PDF escaneado. Tente anexar um PDF com texto ou até cinco páginas menores.', fontes: [], avisos: [] };
  const fichas = fichasPublicas(texto, opcoes.aba, opcoes.fichas);
  const corpo = {
    app: cfg.app,
    pergunta: texto,
    pagina: String(opcoes.aba || '').slice(0, 80),
    historico: historicoParaEnvio(opcoes.historico, (function (h) { return ehRefinamento(texto, h) || !!pedidoSobreResposta(texto, h); })(Array.isArray(opcoes.historico) ? opcoes.historico : estado.historico)),
    fichas: fichas,
    documento: documento ? { nome: documento.nome, trechos: documento.trechos } : undefined,
    // Foto já reduzida no aparelho (console/docs.js): o Worker a lê com um modelo de visão e só o texto lido, sem dado pessoal, segue adiante.
    imagem: imagemValida(opcoes.imagem) ? { nome: String(opcoes.imagem.nome || 'imagem').slice(0, 120), dados: opcoes.imagem.dados } : undefined,
    // Páginas de PDF escaneado renderizadas no aparelho; somente até cinco páginas, com consentimento confirmado no console.
    imagens: opcoes.imagens ? opcoes.imagens.map(function (img) { return { nome: String(img.nome || 'página').slice(0, 120), dados: img.dados }; }) : undefined,
    pdfEscaneado: opcoes.imagens ? opcoes.pdfEscaneado === true : undefined,
    paginasTotal: opcoes.imagens ? Math.max(opcoes.imagens.length, Math.min(10000, Number(opcoes.paginasTotal) || opcoes.imagens.length)) : undefined,
    stream: true
  };
  // O que a conversa já firmou (unidade, bairro, município, assunto), montado pelo app. Só campos fechados e curtos.
  const firmado = sanearEstado(opcoes.estado);
  if (firmado) corpo.estado = firmado;
  // Segunda tentativa depois de uma resposta que só perguntou: a IA assume a premissa mais provável e responde.
  if (opcoes.semPerguntar === true) corpo.semPerguntar = true;
  // O que o app sabe abrir/fazer: a IA só pode propor ids desta lista.
  const acoes = acoesDisponiveis(opcoes.acoes, texto);
  if (acoes.length) corpo.acoes = acoes.map(function (a) { return { id: a.id, rotulo: a.rotulo, descricao: a.descricao }; });
  // O que o Paulus aprendeu sobre o estilo da pessoa: só códigos de lista fechada e ids públicos de documentos (nunca texto livre).
  const prefs = memEhSensivel(texto) ? null : estado.mem.paraEnvio();
  if (prefs) corpo.preferencias = prefs;
  const instr = estado.instrucoes ? estado.instrucoes.paraEnvio(cfg.app) : '';
  if (instr) corpo.instrucoes = instr;
  // Visão geral do diretório (totais por grupo), montada pelo app. Só vai quando o app a manda.
  if (typeof opcoes.panorama === 'string' && opcoes.panorama.trim()) corpo.panorama = opcoes.panorama.trim().slice(0, 3000);

  // Base do app (verbetes, valores de referência, calendários): só texto público do próprio app, até 4 itens.
  // "Escreva como eu": só o console pede (opcoes.sobreMim); o que foi ensinado vai à IA apenas nesse tipo de pedido.
  const baseDoApp = (opcoes.sobreMim && !memEhSensivel(texto) ? estado.sobreMim.baseParaIA(texto) : []).concat(Array.isArray(opcoes.baseApp) ? opcoes.baseApp : []);
  if (baseDoApp.length) {
    const base = baseDoApp.slice(0, 4).map(function (b) {
      return { titulo: String((b && b.titulo) || '').slice(0, 100), texto: String((b && b.texto) || '').slice(0, 1500), origem: String((b && b.origem) || '').slice(0, 200) };
    }).filter(function (b) { return b.titulo && b.texto; });
    if (base.length) corpo.baseApp = base;
  }

  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  let timer = null;
  const armar = function (ms) {
    if (timer) clearTimeout(timer);
    timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, ms);
  };
  const controle = { tique: function () { armar(cfg.silencioMs); } };
  armar(cfg.primeiroByteMs);
  if (opcoes.sinal && ctrl) {
    if (opcoes.sinal.aborted) ctrl.abort();
    else opcoes.sinal.addEventListener('abort', function () { ctrl.abort(); });
  }

  try {
    const resp = await fetch(cfg.endpoint, {
      method: 'POST',
      headers: await cabecalhosDoPedido(),
      body: JSON.stringify(corpo),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: ctrl ? ctrl.signal : undefined
    });
    if (!resp.ok) {
      // O Worker explica a falha em { erro } (limite por minuto, cota do dia...). Guarda o motivo para o app poder mostrá-lo.
      let motivo = '', aviso = null;
      try { const j = await resp.json(); motivo = j && j.erro ? String(j.erro).slice(0, 200) : ''; if (j && j.cota === true) aviso = { renova: j.renova, tentarEm: j.tentarEm }; } catch (e) { /* corpo sem JSON */ }
      const falha = new Error('IA indisponível (' + resp.status + ').');
      falha.status = resp.status;
      falha.motivo = motivo;
      if (aviso) { falha.cota = true; falha.aviso = aviso; }
      if (resp.status === 401 && typeof cfg.aoNegar === 'function') { try { cfg.aoNegar(falha); } catch (e) { /* o app decide */ } }
      throw falha;
    }
    const tipo = String(resp.headers.get('Content-Type') || '');
    let saida;
    if (tipo.indexOf('event-stream') !== -1 && resp.body && resp.body.getReader) {
      saida = await lerSSE(resp, opcoes, controle);
    } else {
      const j = await resp.json();
      if (!j || typeof j.resposta !== 'string' || !j.resposta) throw new Error(j && j.erro ? String(j.erro) : 'Resposta vazia.');
      saida = { texto: j.resposta, fontes: Array.isArray(j.fontes) ? j.fontes : [], habilidades: Array.isArray(j.habilidades) ? j.habilidades.map(String).slice(0, 3) : [], citaveis: j.citaveis && typeof j.citaveis === 'object' ? j.citaveis : null, imagem: j.imagem && typeof j.imagem === 'object' ? j.imagem : null, externa: j.externa === true };
      if (opcoes.onToken) opcoes.onToken(saida.texto, ocultarControles(saida.texto));
    }
    const partes = separarControles(saida.texto, acoes.map(function (a) { return a.id; }));
    saida.texto = partes.texto || saida.texto;
    const propostas = partes.acoes.map(function (id) {
      const a = acoes.filter(function (x) { return x.id === id; })[0];
      return { id: a.id, rotulo: a.rotulo, confirmar: a.confirmar, executar: a.executar };
    });
    const avisos = ['Resposta gerada por IA. Confira antes de usar em atendimento.'];
    // IA de reserva (Worker: worker/reserva-externa.mjs): a cota da Cloudflare acabou e a resposta veio de outro provedor.
    if (saida.externa) avisos.push('Esta resposta veio de uma IA de reserva de outro provedor, porque a cota gratuita da IA principal acabou. Pode diferir do estilo habitual: confira antes de usar em atendimento.');
    const lida = imagemLidaSaneada(saida.imagem);
    if (lida) avisos.push((lida.pdfEscaneado ? 'PDF escaneado: ' + lida.paginas + ' de ' + lida.paginasTotal + ' página(s) lida(s) por IA de visão; ' : 'Imagem "' + lida.nome + '": lida por um programa de visão; ') + 'pode errar letras e números. Confira no original.' + (lida.perdidos ? ' ' + lida.perdidos + ' linha(s) com dados pessoais ficaram de fora da leitura.' : ''));
    if (telefonesDesconhecidos(saida.texto, fichas).length) {
      avisos.push('A IA citou um telefone que não consta no diretório. Confirme com a unidade antes de passar adiante.');
    }
    // Artigo ou lei na resposta que não estava nos trechos que a IA leu: avisa (o texto não é alterado).
    const vistos = (Array.isArray(opcoes.historico) ? opcoes.historico : estado.historico).filter(function (h) { return h && h.papel !== 'usuario'; }).map(function (h) { return String(h.texto); });
    const semFonte = citacoesSemFonte(saida.texto, saida.citaveis, saida.fontes, vistos);
    if (semFonte.length) {
      avisos.push('A IA citou ' + semFonte.slice(0, 3).join(', ') + ', que não aparece nas normas consultadas. Confira no texto oficial antes de usar.');
    }
    return { tipo: 'ia', texto: saida.texto, fontes: marcarFontesUsadas(saida.texto, saida.fontes), sugestoes: partes.sugestoes, acoes: propostas, avisos: avisos, habilidades: saida.habilidades || [], geradoPorIA: true, externa: saida.externa === true, imagemLida: imagemLidaSaneada(saida.imagem) };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// ------------------------------------------------------------------ resposta offline

// Corta no fim de uma frase para o trecho caber numa resposta (a fonte completa segue citada).
function resumirTrecho(texto, max) {
  const t = String(texto || '');
  if (t.length <= max) return t;
  const corte = t.slice(0, max);
  const fim = Math.max(corte.lastIndexOf('. '), corte.lastIndexOf('; '));
  return (fim > max * 0.5 ? corte.slice(0, fim + 1) : corte.replace(/\s+\S*$/, '')) + ' [...]';
}

function respostaDasNormas(achados, pergunta) {
  // Sem IA e sem estar "em pausa" (app só local, offline): as frases da base que respondem ao tipo da pergunta, com fonte numerada, em vez de um bloco de texto.
  if (pergunta) {
    let ext = null;
    try { ext = responderPorExtracao(pergunta, achados); } catch (e) { ext = null; }
    if (ext) return { tipo: 'norma', extrativa: true, frases: ext.frases, texto: ext.texto, fontes: achados.map(function (a) { return fonteDe(a.trecho, a); }), avisos: ext.avisos };
  }
  const melhor = achados[0].trecho;
  return {
    tipo: 'norma',
    texto: resumirTrecho(melhor.texto, 900),
    fontes: achados.map(function (a) { return fonteDe(a.trecho, a); }),
    avisos: [melhor.tipo && melhor.tipo !== 'norma'
      ? 'Trecho de ' + (melhor.tipo === 'apoio' ? 'material de apoio' : 'orientação técnica') + ' (não é norma legal: orienta, não obriga). Confira o documento original.'
      : 'Trecho da base de normas do Paulus. Confira o texto oficial vigente.']
  };
}

// Sem IA o app não escreve resposta, só mostra a norma: então mostra a PARTE do trecho que mais fala do que foi perguntado
// (janela de frases com mais palavras da pergunta), não o começo. Sem palavra em comum, cai no começo, como antes.
const PALAVRAS_VAZIAS_OFFLINE = /^(para|como|qual|quais|quem|onde|quando|sobre|pode|posso|devo|deve|isso|esse|essa|esta|este|ser|tem|uma|uns|das|dos|com|que|por|nos|nas|mais|muito|fazer|preciso)$/;
function trechoRelevante(texto, pergunta, max) {
  const t = String(texto || '');
  if (t.length <= max) return t;
  const termos = normalizar(pergunta).split(/\s+/).filter(function (w) { return w.length > 3 && !PALAVRAS_VAZIAS_OFFLINE.test(w); }).map(function (w) { return w.slice(0, 6); });
  const frases = t.match(/[^.;:!?\n]+[.;:!?]?\s*/g) || [t];
  const pontos = frases.map(function (f) { const n = normalizar(f); return termos.filter(function (x, i) { return termos.indexOf(x) === i && n.indexOf(x) !== -1; }).length; });
  let melhor = { ini: 0, fim: 0, pts: 0 };
  for (let i = 0; i < frases.length; i++) {
    let len = 0, pts = 0, j = i;
    while (j < frases.length && (len + frases[j].length <= max || j === i)) { len += frases[j].length; pts += pontos[j]; j++; }
    if (pts > melhor.pts) melhor = { ini: i, fim: j, pts: pts };
  }
  if (!melhor.pts) return resumirTrecho(t, max);
  let r = frases.slice(melhor.ini, melhor.fim).join('').trim();
  if (r.length > max) r = resumirTrecho(r, max);
  return (melhor.ini > 0 ? '[...] ' : '') + r + (melhor.fim < frases.length && !/\[\.\.\.\]$/.test(r) ? ' [...]' : '');
}

// Cota da IA esgotada: em vez de um trecho só, mostra até 3 dos mais ligados à pergunta (de documentos diferentes quando dá), cada um com a sua referência,
// e diz com franqueza que isto não é uma resposta elaborada. Mesmo formato de respostaDasNormas (tipo 'norma'), com semIA/cotaEsgotada/renova para o app.
function respostaDasNormasSemIA(achados, pergunta) {
  // Primeiro tenta a extração de frases (shared/resposta-extrativa.mjs): as frases da base que respondem ao TIPO da pergunta, cada uma com a fonte numerada,
  // e depois os trechos completos dessas fontes. Sem frase que cubra a pergunta, segue como antes (até 3 trechos).
  let ext = null;
  try { ext = responderPorExtracao(pergunta, achados); } catch (e) { ext = null; }
  if (ext) {
    const completos = ext.fontes.map(function (i, k) {
      const t = achados[i].trecho;
      const rotulo = [t.titulo || t.doc, t.referencia].filter(Boolean).join(' — ');
      return '[' + (k + 1) + '] ' + (rotulo ? rotulo + '\n' : '') + trechoRelevante(t.texto, pergunta, 550);
    });
    return {
      tipo: 'norma', extrativa: true, frases: ext.frases,
      semIA: true, motivoSemIA: motivoSemIA(), cotaEsgotada: motivoSemIA() === 'cota', renova: estado.pausaIA.renova,
      texto: (motivoSemIA() === 'rede' ? 'Estou sem conexão com a IA agora' : 'Estou sem a IA agora') + ', então não monto uma resposta sob medida, mas separei da base de normas as frases que respondem à sua pergunta.\n\n' +
        ext.texto + '\n\nOs trechos completos, para dar contexto:\n\n' + completos.join('\n\n'),
      fontes: achados.map(function (a) { return fonteDe(a.trecho, a); }),
      avisos: [quandoVoltaIA()].concat(ext.avisos)
    };
  }
  const escolhidos = [];
  const docsVistos = [];
  achados.forEach(function (a) {
    if (escolhidos.length >= 3) return;
    const d = a.trecho.doc;
    if (d && docsVistos.indexOf(d) !== -1) return;
    if (d) docsVistos.push(d);
    escolhidos.push(a);
  });
  // Poucos documentos diferentes: completa com os próximos trechos, até 3.
  achados.forEach(function (a) { if (escolhidos.length < 3 && escolhidos.indexOf(a) === -1) escolhidos.push(a); });
  const porTrecho = escolhidos.length === 1 ? 900 : 550;
  const blocos = escolhidos.map(function (a, i) {
    const t = a.trecho;
    const rotulo = [t.titulo || t.doc, t.referencia].filter(Boolean).join(' — ');
    return (escolhidos.length > 1 ? (i + 1) + ') ' : '') + (rotulo ? rotulo + '\n' : '') + trechoRelevante(t.texto, pergunta, porTrecho);
  });
  const tecnicos = escolhidos.some(function (a) { return a.trecho.tipo && a.trecho.tipo !== 'norma'; });
  return {
    tipo: 'norma',
    semIA: true, motivoSemIA: motivoSemIA(), cotaEsgotada: motivoSemIA() === 'cota', renova: estado.pausaIA.renova,
    texto: (motivoSemIA() === 'rede' ? 'Estou sem conexão com a IA agora' : 'Estou sem a IA agora') + ', então não consigo montar uma resposta sob medida. Estes são os trechos da base de normas mais ligados à sua pergunta:\n\n' + blocos.join('\n\n'),
    fontes: achados.map(function (a) { return fonteDe(a.trecho, a); }),
    avisos: [quandoVoltaIA(),
      tecnicos ? 'Parte dos trechos é material de apoio ou orientação técnica (não é norma legal: orienta, não obriga). Confira o documento original.' : 'Trechos da base de normas do Paulus, sem interpretação do seu caso. Confira o texto oficial vigente.']
  };
}

// Mesmo formato de uma resposta da IA (os apps já sabem mostrar), marcada como vinda da memória e com a data.
function respostaAprovada(a, pergunta) {
  let quando = '';
  try { quando = ' em ' + new Date(a.ts).toLocaleDateString('pt-BR'); } catch (e) { /* sem data */ }
  return {
    tipo: 'ia', texto: a.r, fontes: a.f, sugestoes: [], acoes: [], geradoPorIA: true, deMemoria: true, pergunta: pergunta, docs: a.d,
    avisos: ['Resposta que você aprovou' + quando + ', mostrada porque a IA não respondeu agora. Pode estar desatualizada: confira a norma antes de usar em atendimento.']
  };
}

// ------------------------------------------------------------------ memória (o que o Paulus aprende com o uso)

// O app chama quando a pessoa reage a uma resposta: 'bom' (👍), 'ruim' (👎), 'mais_curto', 'mais_detalhe', 'outro_jeito', 'copiou'.
// r é o resultado de perguntar() (ele já traz pergunta e docs). Para apps com o próprio cérebro: avaliar({ pergunta, texto, fontes }, sinal).
function avaliar(r, sinal) {
  const ok = estado.mem.avaliar(r, sinal);
  // 👎 numa resposta com assunto vira lacuna ("o que escrever a seguir"). sem_resposta já foi anotada ao responder, então não conta de novo.
  if (ok && sinal === 'ruim' && r && r.pergunta && r.tipo !== 'sem_resposta') lacunaRegistrar(r.pergunta, 'ruim', r.docs);
  return ok;
}

// ------------------------------------------------------------------ lacunas: o que faltou na base (sem texto de caso)

// Assunto de uma pergunta SEM guardar a pergunta: até 5 palavras minúsculas, sem ordem e sem frase, e só as que já existem no
// vocabulário público da base (a raiz aparece em pelo menos 2 trechos). Nome próprio provável (maiúscula no meio da frase) é descartado.
// Palavra que a base não conhece não é guardada: só marca "fora" (assunto novo). Pergunta com dado pessoal ou tema sensível não deixa nada.
// Devolve { termos, fora } ou null. É um filtro por padrões, não uma garantia.
function lacunaAssunto(pergunta) {
  const t = String(pergunta == null ? '' : pergunta);
  if (!t.trim() || temDadoPessoal(t) || memEhSensivel(t)) return null;
  const df = estado.indice && estado.indice.df ? estado.indice.df : null;
  if (!df) return null;
  const re = /[A-Za-zÀ-ÿ]+/g;
  const termos = [];
  let fora = false, m;
  while ((m = re.exec(t))) {
    const palavra = m[0];
    const antes = t.slice(0, m.index);
    const inicioDeFrase = /^\s*$/.test(antes) || /[.!?]\s*$/.test(antes);
    const maiuscula = palavra.charAt(0) !== palavra.charAt(0).toLowerCase();
    const sigla = palavra.length <= 6 && palavra === palavra.toUpperCase();
    if (maiuscula && !sigla && !inicioDeFrase) continue;      // provável nome de pessoa ou lugar
    const w = normalizar(palavra);
    const raizes = tokenizar(w);
    if (!raizes.length || w.length < 3) continue;             // palavra de ligação
    if ((df[raizes[0]] || 0) >= 2) { if (termos.indexOf(w) < 0) termos.push(w); }
    else fora = true;
  }
  termos.sort(function (a, b) { return (df[tokenizar(a)[0]] || 0) - (df[tokenizar(b)[0]] || 0) || (a < b ? -1 : 1); });
  const escolhidos = termos.slice(0, 5);
  if (!escolhidos.length && !fora) return null;
  return { termos: escolhidos, fora: fora || termos.length > escolhidos.length };
}

function lacunaRegistrar(pergunta, tipo, docs) {
  try {
    const a = lacunaAssunto(pergunta);
    if (a) estado.mem.registrarLacuna({ tipo: tipo, termos: a.termos, fora: a.fora, docs: docs });
  } catch (e) { /* a fila é um extra: nunca atrapalha a resposta */ }
}

// Sugestões para o mascote: o que a pessoa mais pergunta e abre, completado com as sugestões padrão do app.
function sugestoesPessoais(n) {
  const max = n || 3;
  const lista = estado.mem.frequentes(max).map(function (x) { return x.texto; });
  estado.mem.acoesFrequentes(max).forEach(function (x) {
    const a = estado.acoes.filter(function (y) { return y.id === x.id; })[0];
    if (a) lista.push('abrir ' + a.titulo.toLowerCase());
  });
  const padrao = (skin() || {}).sugestoes || [];
  padrao.forEach(function (p) { if (lista.indexOf(p) === -1) lista.push(p); });
  return lista.slice(0, max);
}

const memoria = {
  lacunas: function (n) { return estado.mem.lacunas(n); },
  lacunasTexto: function (n) { return estado.mem.lacunasTexto(n, estado.base); },
  anotarLacuna: function (texto) { return estado.mem.anotarLacuna(texto); },
  resumo: function () { return estado.mem.resumo(estado.base); },
  ativa: function () { return estado.mem.ativa(); },
  ligar: function (sim) { estado.mem.ligar(sim); },
  esquecer: function (parte) { return estado.mem.esquecer(parte); },
  exportar: function () { return estado.mem.exportar(); },
  importar: function (json) { return estado.mem.importar(json); },
  vincular: function (frase, idAcao) { return estado.mem.vincular(frase, idAcao); },
  registrarUsoAcao: function (id) { estado.mem.aprenderAcao(id); },
  frequentes: function (n) { return estado.mem.frequentes(n); }
};

// ------------------------------------------------------------------ PDF

// Endereço padrão do pdf-lib: a mesma pasta de onde veio este script (capturado na carga, quando document.currentScript existe).
const PDF_URL_PADRAO = (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) ? document.currentScript.src.replace(/[^\/]*([?#].*)?$/, 'pdf-lib.min.js') : '';
const PDF_ENCRYPT_URL_PADRAO = (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) ? document.currentScript.src.replace(/[^\/]*([?#].*)?$/, 'pdf-encrypt.umd.js') : '';
const PDFJS_URL_PADRAO = (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) ? document.currentScript.src.replace(/[^\/]*([?#].*)?$/, 'pdf.min.mjs') : '';
const JSZIP_URL_PADRAO = (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) ? document.currentScript.src.replace(/[^\/]*([?#].*)?$/, 'jszip.min.js') : '';
let pdfZipPromessa = null;
let pdfLibPromessa = null;
let pdfJsPromessa = null;
let pdfEncryptPromessa = null;

function pdfCarregarLib() {
  const g = typeof globalThis !== 'undefined' ? globalThis : self;
  if (cfg.PDFLib && cfg.PDFLib.PDFDocument) return Promise.resolve(cfg.PDFLib);
  if (g.PDFLib && g.PDFLib.PDFDocument) return Promise.resolve(g.PDFLib);
  if (pdfLibPromessa) return pdfLibPromessa;
  const url = cfg.pdfLibUrl || PDF_URL_PADRAO;
  if (!url || typeof document === 'undefined') return Promise.reject(new Error('pdf-lib indisponível'));
  pdfLibPromessa = new Promise(function (resolve, reject) {
    const s = document.createElement('script');
    s.src = url; s.async = true;
    s.onload = function () { g.PDFLib && g.PDFLib.PDFDocument ? resolve(g.PDFLib) : reject(new Error('pdf-lib não carregou')); };
    s.onerror = function () { reject(new Error('pdf-lib não carregou')); };
    document.head.appendChild(s);
  }).catch(function (e) { pdfLibPromessa = null; throw e; });
  return pdfLibPromessa;
}

// JSZip (vendor/jszip.min.js): um .docx é um ZIP. Carregado só em PDF → Word e Word → PDF.
function pdfCarregarZip() {
  const g = typeof globalThis !== 'undefined' ? globalThis : self;
  if (cfg.JSZip) return Promise.resolve(cfg.JSZip);
  if (g.JSZip) return Promise.resolve(g.JSZip);
  if (pdfZipPromessa) return pdfZipPromessa;
  const url = cfg.jszipUrl || JSZIP_URL_PADRAO;
  if (!url || typeof document === 'undefined') return Promise.reject(new Error('jszip indisponível'));
  pdfZipPromessa = new Promise(function (resolve, reject) {
    const s = document.createElement('script');
    s.src = url; s.async = true;
    s.onload = function () { g.JSZip ? resolve(g.JSZip) : reject(new Error('jszip não carregou')); };
    s.onerror = function () { reject(new Error('jszip não carregou')); };
    document.head.appendChild(s);
  }).catch(function (e) { pdfZipPromessa = null; throw e; });
  return pdfZipPromessa;
}

// pdf.js (leitor): ES module carregado só quando um pedido "mais" precisa ler texto ou desenhar a página.
function pdfCarregarJs() {
  if (pdfJsPromessa) return pdfJsPromessa;
  const url = cfg.pdfJsUrl || PDFJS_URL_PADRAO;
  if (!url || typeof document === 'undefined') return Promise.reject(new Error('pdf.js indisponível'));
  pdfJsPromessa = import(url).then(function (m) {
    if (m.GlobalWorkerOptions) m.GlobalWorkerOptions.workerSrc = url.replace(/[^\/]*([?#].*)?$/, 'pdf.worker.min.mjs');
    return m;
  }).catch(function (e) { pdfJsPromessa = null; throw e; });
  return pdfJsPromessa;
}

// OCR local (tesseract.js, pasta tesseract/ do app): lê o texto de página escaneada NO APARELHO. A imagem nunca sai daqui. Baixa uma vez e fica em cache (service worker).
// Devolve async (bytesDaImagem) -> { largura, altura, palavras } ou rejeita se o leitor/idioma não estiverem disponíveis (o Paulus então diz que o OCR não está disponível).
const OCR_BASE_PADRAO = (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) ? document.currentScript.src.replace(/[^\/]*([?#].*)?$/, 'tesseract/') : '';
let ocrPromessa = null;

async function ocrIdioma(base) {
  for (const lang of ['por', 'eng']) {
    for (const gzip of [true, false]) {
      try {
        const r = await fetch(base + 'lang/' + lang + '.traineddata' + (gzip ? '.gz' : ''), { cache: 'force-cache' });
        if (r.ok && (await r.arrayBuffer()).byteLength > 100000) return { lang: lang, gzip: gzip };
      } catch (e) { /* tenta o próximo */ }
    }
  }
  throw new Error('idioma do OCR indisponível');
}

function pdfCarregarOcr() {
  if (ocrPromessa) return ocrPromessa;
  const base = cfg.ocrUrl || OCR_BASE_PADRAO || (typeof document !== 'undefined' ? new URL('tesseract/', document.baseURI).href : '');
  if (!base || typeof document === 'undefined') return Promise.reject(new Error('OCR indisponível'));
  ocrPromessa = (async function () {
    const g = typeof globalThis !== 'undefined' ? globalThis : self;
    if (!g.Tesseract) {
      await new Promise(function (ok, falha) {
        const sc = document.createElement('script');
        sc.src = base + 'tesseract.min.js'; sc.async = true; sc.onload = ok; sc.onerror = function () { falha(new Error('tesseract não carregou')); };
        document.head.appendChild(sc);
      });
    }
    const idioma = await ocrIdioma(base);
    const w = await g.Tesseract.createWorker(idioma.lang, 1, { workerPath: base + 'worker.min.js', corePath: base + 'core', langPath: base + 'lang', workerBlobURL: false, gzip: idioma.gzip });
    await w.setParameters({ tessedit_pageseg_mode: '3', preserve_interword_spaces: '1' });
    return async function (bytes) {
      const blob = new Blob([bytes], { type: 'image/png' });
      const bmp = await createImageBitmap(blob);
      const r = await w.recognize(blob, {}, { blocks: true });
      const res = { largura: bmp.width, altura: bmp.height, palavras: palavrasDoTesseract(r && r.data) };
      if (bmp.close) bmp.close();
      return res;
    };
  })();
  ocrPromessa.catch(function () { ocrPromessa = null; });
  return ocrPromessa;
}

// Desenha a página em canvas (para tarja real, comprimir por imagem e PDF→imagens). Tarjas vêm em coordenadas do PDF; o pdf.js converte (já considera rotação).
function pdfRenderizador(pdfjs, bytes) {
  let docP = null;
  return async function (indice, op) {
    if (!docP) docP = pdfjs.getDocument({ wasmUrl: String((pdfjs.GlobalWorkerOptions || {}).workerSrc || '').replace(/[^\/]*$/, 'pdfjs-wasm/') || undefined, data: new Uint8Array(bytes), isEvalSupported: false }).promise;
    const doc = await docP, pg = await doc.getPage(indice + 1), vp = pg.getViewport({ scale: op.escala || 2 });
    const c = document.createElement('canvas');
    c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    await pg.render({ canvasContext: ctx, viewport: vp }).promise;
    ctx.fillStyle = '#000';
    (op.tarjas || []).forEach(function (t) {
      const a = vp.convertToViewportPoint(t.x, t.y), b = vp.convertToViewportPoint(t.x + t.w, t.y + t.h), r = [a[0], a[1], b[0], b[1]];   // pdf.js 6 não tem mais convertToViewportRectangle
      ctx.fillRect(Math.min(r[0], r[2]), Math.min(r[1], r[3]), Math.abs(r[2] - r[0]), Math.abs(r[3] - r[1]));
    });
    (op.tarjasFracao || []).forEach(function (t) { ctx.fillRect(Math.floor(t.x * c.width), Math.floor(t.y * c.height), Math.ceil(t.w * c.width) + 1, Math.ceil(t.h * c.height) + 1); });   // tarja manual: fração da imagem (origem em cima à esquerda)
    if (op.filtro) { const px = ctx.getImageData(0, 0, c.width, c.height); filtrarPixels(px.data, op.filtro, c.width); ctx.putImageData(px, 0, 0); }
    const png = op.formato === 'png';
    const blob = await new Promise(function (r) { c.toBlob(r, png ? 'image/png' : 'image/jpeg', op.qualidade || 0.9); });
    if (!blob) throw new Error('canvas vazio');
    return new Uint8Array(await blob.arrayBuffer());
  };
}

function pdfEhPdf(a) {
  const b = a && a.bytes;
  return !!(b && b.length > 4 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46);
}

// Arquivo Word: pelo nome (.docx/.doc) ou, sem extensão, pelos bytes de um ZIP (PK) que não seja PDF.
function pdfEhWord(a) {
  if (!a) return false;
  if (/\.(docx?|docm|dotx?)$/i.test(a.nome || a.name || '')) return true;
  const b = a.bytes;
  return !!(b && b.length > 4 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04 && !/\.(zip|xlsx|pptx|jpe?g|png)$/i.test(a.nome || a.name || ''));
}

// Liga o OCR só quando o pedido lê texto E o PDF tem página sem texto (PDF digitado nunca baixa o OCR). Se o OCR não carregar, segue sem ele e a resposta explica.
const PDF_OPS_COM_TEXTO = { pdfParaWord: 1, ocr: 1, texto: 1, buscar: 1, trechos: 1, resumo: 1, dados: 1, contar: 1, tabela: 1, tarjar: 1, destacar: 1, paginasTermo: 1, duplicadas: 1 };
async function pdfLigarOcr(deps, bytes, pedido) {
  if (!pedido || !PDF_OPS_COM_TEXTO[pedido.op] || !deps.pdfjs) return;
  try {
    const doc = await deps.pdfjs.getDocument({ wasmUrl: String((deps.pdfjs.GlobalWorkerOptions || {}).workerSrc || '').replace(/[^\/]*$/, 'pdfjs-wasm/') || undefined, data: new Uint8Array(bytes), isEvalSupported: false }).promise;
    let escaneada = false;
    for (let i = 1; i <= doc.numPages && !escaneada; i++) {
      const c = await (await doc.getPage(i)).getTextContent();
      if (!c.items.some(function (it) { return typeof it.str === 'string' && it.str.trim(); })) escaneada = true;
    }
    if (!escaneada) return;
    deps.ocr = await pdfCarregarOcr();
  } catch (e) { delete deps.ocr; }
}

// Ferramentas "mais" (ler texto, buscar, tarja real, destacar, comprimir, PDF→imagens, em branco, recorte, A4, várias por folha, comparar, links, tabela→CSV).
// Só com PDF anexado; tudo no aparelho.
async function tratarPdfMais(t, o, lidos) {
  if (!lidos.some(pdfEhPdf)) return null;
  const pedido = lerPedidoPdfMais(t, { temArquivo: true });
  if (!pedido) return null;
  const pdfs = lidos.filter(pdfEhPdf);
  let PDFLib = null, pdfjs = null;
  try { PDFLib = await pdfCarregarLib(); } catch (e) { PDFLib = null; }
  try { pdfjs = await pdfCarregarJs(); } catch (e) { pdfjs = null; }
  if (!PDFLib) return { tipo: 'pdf', ok: false, texto: 'O editor de PDF não carregou neste aparelho. Tente de novo com internet.', arquivos: [], precisaArquivo: false, campos: [], naoSuporta: [], avisos: [], fontes: [], pergunta: '', docs: [] };
  const deps = { PDFLib: PDFLib, pdfjs: pdfjs };
  if (pdfjs && typeof document !== 'undefined') deps.renderizar = pdfRenderizador(pdfjs, pdfs[0].bytes);
  if (deps.renderizar) await pdfLigarOcr(deps, pdfs[0].bytes, pedido);
  const r = await executarPdfMais(pedido, pdfs, deps);
  if (!Array.isArray(o.historico)) {
    estado.historico.push({ papel: 'usuario', texto: '[pedido de ferramenta de PDF, feito no aparelho]' }, { papel: 'paulus', texto: '[resposta sobre o PDF, feita no aparelho]' });
    estado.historico = estado.historico.slice(-cfg.maxHistorico * 4);
  }
  return { tipo: 'pdf', ok: !!r.ok, texto: r.texto, arquivos: r.arquivos || [], conteudo: r.conteudo || '', achados: r.achados, precisaArquivo: false, campos: [], naoSuporta: [], avisos: r.arquivos && r.arquivos.length ? ['Feito neste aparelho: o PDF não foi enviado a nenhum servidor. Confira o arquivo novo antes de usar.'] : [], fontes: [], pergunta: '', docs: [] };
}

function pdfCarregarEncrypt() {
  const g = typeof globalThis !== 'undefined' ? globalThis : self;
  if (cfg.PDFEncrypt && typeof cfg.PDFEncrypt.encryptPDF === 'function') return Promise.resolve(cfg.PDFEncrypt);
  if (g.PDFEncrypt && typeof g.PDFEncrypt.encryptPDF === 'function') return Promise.resolve(g.PDFEncrypt);
  if (pdfEncryptPromessa) return pdfEncryptPromessa;
  const url = cfg.pdfEncryptUrl || PDF_ENCRYPT_URL_PADRAO;
  if (!url || typeof document === 'undefined') return Promise.reject(new Error('proteção PDF indisponível'));
  if (typeof isSecureContext !== 'undefined' && !isSecureContext) return Promise.reject(new Error('contexto seguro necessário'));
  if (!g.crypto || !g.crypto.subtle) return Promise.reject(new Error('Web Crypto indisponível'));
  pdfEncryptPromessa = new Promise(function (resolve, reject) {
    const s = document.createElement('script');
    s.src = url; s.async = true;
    s.onload = function () { g.PDFEncrypt && typeof g.PDFEncrypt.encryptPDF === 'function' ? resolve(g.PDFEncrypt) : reject(new Error('módulo não carregou')); };
    s.onerror = function () { reject(new Error('módulo não carregou')); };
    document.head.appendChild(s);
  }).catch(function (e) { pdfEncryptPromessa = null; throw e; });
  return pdfEncryptPromessa;
}

// Aceita File/Blob do navegador ou { nome, bytes }.
async function pdfLerArquivos(lista) {
  const saida = [];
  for (let i = 0; i < (lista || []).length; i++) {
    const a = lista[i];
    if (!a) continue;
    // Navegadores atuais dão a File/Blob um MÉTODO bytes(): só vale como bytes se NÃO for função (senão cai no arrayBuffer()).
    if (a.bytes && typeof a.bytes !== 'function') saida.push({ nome: a.nome || a.name || 'documento', bytes: a.bytes });
    else if (typeof a.arrayBuffer === 'function') saida.push({ nome: a.name || a.nome || 'documento', bytes: new Uint8Array(await a.arrayBuffer()) });
  }
  return saida;
}

// Foto em outro formato (WebP, HEIC que o navegador abre...) vira PNG para entrar no PDF.
async function pdfImagemParaPng(bytes) {
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') return null;
  const bmp = await createImageBitmap(new Blob([bytes]));
  const c = document.createElement('canvas');
  c.width = bmp.width; c.height = bmp.height;
  c.getContext('2d').drawImage(bmp, 0, 0);
  const blob = await new Promise(function (r) { c.toBlob(r, 'image/png'); });
  return blob ? new Uint8Array(await blob.arrayBuffer()) : null;
}

async function pdfEditarNoAparelho(operacoes, arquivos, opcoes) {
  const lidos = await pdfLerArquivos(arquivos);
  const PDFLib = await pdfCarregarLib();
  return editarPdf(operacoes, lidos, Object.assign({ PDFLib: PDFLib, converterImagem: pdfImagemParaPng }, opcoes || {}));
}

function pdfBlob(arquivo) { return new Blob([arquivo.bytes], { type: arquivo.tipo || 'application/pdf' }); }

// Baixa o arquivo editado (o app pode preferir mostrar um botão e chamar isto no clique).
function pdfBaixar(arquivo) {
  const url = URL.createObjectURL(pdfBlob(arquivo));
  const a = document.createElement('a');
  a.href = url; a.download = arquivo.nome; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
}

// Pedido de edição de PDF ("juntar", "remover a página 2", "preencher o campo X com Y"): feito no aparelho, sem IA e sem rede para o arquivo.
function respostaDeCentral(t, central, temArq, o) {
  const comCentral = !!cfg.centralPdf;
  if (!Array.isArray(o.historico)) {
    estado.historico.push({ papel: 'usuario', texto: '[pedido para a Central de PDF, lido no aparelho]' }, { papel: 'paulus', texto: '[resposta sobre a Central de PDF, feita no aparelho]' });
    estado.historico = estado.historico.slice(-cfg.maxHistorico * 4);
  }
  return { tipo: 'pdf', ok: !!(central.etapas && central.etapas.length), texto: textoDeCentral(central, { temArquivo: temArq, comCentral: comCentral }), arquivos: [], precisaArquivo: false, campos: [], naoSuporta: [], central: central, avisos: [], fontes: [], pergunta: '', docs: [] };
}
// Nada do pedido entra no histórico que vai à IA (pode ter nome e dado de família): fica só uma marca neutra.
function pdfChatResposta(t, o, ok, texto, arquivos) {
  if (!Array.isArray(o.historico)) {
    estado.historico.push({ papel: 'usuario', texto: '[pedido para a Central de PDF, lido no aparelho]' }, { papel: 'paulus', texto: '[resposta sobre a Central de PDF, feita no aparelho]' });
    estado.historico = estado.historico.slice(-cfg.maxHistorico * 4);
  }
  return { tipo: 'pdf', ok: ok, texto: texto, arquivos: arquivos || [], precisaArquivo: false, campos: [], naoSuporta: [], avisos: [], fontes: [], pergunta: '', docs: [] };
}
async function tratarPdf(t, o) {
  let arquivos = Array.isArray(o.arquivos) ? o.arquivos : [];
  const ehAnexoPdf = function (a) { return /\.(pdf|docx?)$/i.test(String(a && (a.name || a.nome) || '')); };
  const anexoNovo = arquivos.length > 0;
  if (arquivos.some(ehAnexoPdf)) estado.ultimosPdf = arquivos.filter(ehAnexoPdf).slice(0, 20);
  // Sem anexo novo, mas o pedido fala do "pdf"/"arquivo" e é uma ferramenta de PDF: usa o arquivo da conversa (nunca sai do aparelho).
  else if (!arquivos.length && estado.ultimosPdf && estado.ultimosPdf.length && pdfChatMencionaArquivo(t)) {
    const cx = { temArquivo: true, nPdfs: estado.ultimosPdf.filter(function (a) { return /\.pdf$/i.test(String(a.name || a.nome || '')); }).length, nWords: estado.ultimosPdf.filter(function (a) { return /\.docx?$/i.test(String(a.name || a.nome || '')); }).length };
    let serve = false;
    try { const q = pdfChatLer(t, cx); serve = !!(q && q.id && !q.menu); } catch (e) { serve = false; }
    if (!serve) { try { const q2 = lerPedidoDePdf(t, { temArquivo: true }); serve = !!(q2 && (q2.operacoes || []).length && !(q2.operacoes || []).some(function (op) { return op.op === 'erro' || (op.op === 'juntar' && estado.ultimosPdf.length < 2); })); } catch (e) { serve = false; } }
    if (!serve) { try { const q3 = lerPedidoPdfMais(t, { temArquivo: true }); serve = !!(q3 && q3.op !== 'textoPdf' && !((q3.op === 'comparar' || q3.op === 'intercalar') && estado.ultimosPdf.length < 2)); } catch (e) { serve = false; } }
    if (serve) arquivos = estado.ultimosPdf;
  }
  const temArq = arquivos.length > 0;
  o = Object.assign({}, o, { arquivos: arquivos });
  // Texto digitado na conversa vira PDF (sem anexo): "criar um pdf com o texto: ..."
  if (!temArq) {
    const pt = lerPedidoPdfMais(t, { temArquivo: false });
    if (pt && pt.op === 'textoPdf') {
      let PDFLib = null;
      try { PDFLib = await pdfCarregarLib(); } catch (e) { PDFLib = null; }
      if (!PDFLib) return { tipo: 'pdf', ok: false, texto: 'O editor de PDF não carregou neste aparelho. Tente de novo com internet.', arquivos: [], precisaArquivo: false, campos: [], naoSuporta: [], avisos: [], fontes: [], pergunta: '', docs: [] };
      const r = await executarPdfMais(pt, [], { PDFLib: PDFLib });
      if (!Array.isArray(o.historico)) {
        estado.historico.push({ papel: 'usuario', texto: '[pedido para transformar texto em PDF, feito no aparelho]' }, { papel: 'paulus', texto: '[PDF criado no aparelho]' });
        estado.historico = estado.historico.slice(-cfg.maxHistorico * 4);
      }
      return { tipo: 'pdf', ok: !!r.ok, texto: r.texto, arquivos: r.arquivos || [], precisaArquivo: false, campos: [], naoSuporta: [], avisos: r.arquivos && r.arquivos.length ? ['Feito neste aparelho: o texto não foi enviado a nenhum servidor. Confira o arquivo novo antes de usar.'] : [], fontes: [], pergunta: '', docs: [] };
    }
  }
  // Central de PDF no chat: menu de ferramentas (com ou sem anexo).
  const chatMenu = pdfChatLer(t, { anexoNovo: anexoNovo, temArquivo: temArq, nPdfs: arquivos.filter(function (a) { return /\.pdf$/i.test(String(a && (a.name || a.nome) || '')); }).length, nWords: arquivos.filter(function (a) { return /\.docx?$/i.test(String(a && (a.name || a.nome) || '')); }).length });
  if (chatMenu && chatMenu.menu) return pdfChatResposta(t, o, true, pdfChatMenuTexto(CENTRAL_PDF_GRUPOS, CENTRAL_PDF_FERRAMENTAS), []);
  const proprio = lerPedidoDePdf(t, { temArquivo: temArq });
  // Ferramentas "mais" (tarja real, comprimir, texto...): com PDF anexado e sem operação de edição do pdf.mjs, o Paulus faz aqui mesmo.
  if (temArq && !(proprio && (proprio.operacoes || []).length)) {
    try {
      const m = await tratarPdfMais(t, o, await pdfLerArquivos(arquivos));
      if (m) return m;
    } catch (e) { /* cai no comportamento anterior (Central de PDF) */ }
  }
  // Reduzir, recortar, dados ocultos, texto, PDF ↔ Word/JPG, remover senha, tarja, assinatura...: quem faz é a Central de PDF do app (Argo SUAS).
  // O Paulus só entende o pedido e responde com o que a Central fará (ou aponta o caminho); o arquivo não é lido nem enviado.
  // Ferramentas da Central de PDF pedidas em português (metadados, trechos, mover página, PDF ↔ Word...): mesmo motor da Central, no aparelho.
  if (temArq && chatMenu && chatMenu.id) {
    if (chatMenu.abrir) return pdfChatResposta(t, o, true, 'Essa ferramenta tem tela própria. Digite **central de pdf** para abri-la com os arquivos anexados.', []);
    try {
      const r = await pdfCentralExecutar(chatMenu.id, chatMenu.valores, arquivos, null, null);
      if (r && r.erro) return pdfChatResposta(t, o, false, r.erro, []);
      if (r && (r.senha || r.senhaAbrir || r.zipSenha)) return pdfChatResposta(t, o, true, 'Senha nunca vai no chat. Digite **central de pdf** e use o campo local da ferramenta.', []);
      if (r) return r;
    } catch (e) { /* segue para os leitores antigos */ }
  }
  const central = lerPedidoDeCentral(t, { temArquivo: temArq });
  // Remover senha: no console (campo local de senha) o Paulus executa; nos demais apps segue encaminhado à Central de PDF do Argo.
  if (temArq && cfg.pdfProtegerLocal && central && (central.etapas || []).some(function (e) { return e.ferramenta === 'Unlock'; }) && arquivos.some(function (a) { return /\.pdf$/i.test(String(a && (a.name || a.nome) || '')); })) {
    if (!Array.isArray(o.historico)) {
      estado.historico.push({ papel: 'usuario', texto: '[pedido para remover senha de PDF, tratado no aparelho]' }, { papel: 'paulus', texto: '[campo local de senha aberto no aparelho]' });
      estado.historico = estado.historico.slice(-cfg.maxHistorico * 4);
    }
    return { tipo: 'pdf', ok: true, texto: 'Para remover a senha, digite a **senha de abrir** no campo abaixo (nunca no chat). Eu não adivinho nem quebro senha. A cópia sai sem senha, com cada página como imagem e o texto invisível por cima; perde formulários preenchíveis e links. Use só em arquivo seu ou com autorização de quem o gerou.', arquivos: [], precisaArquivo: false, requerSenhaAbrir: true, campos: [], naoSuporta: [], avisos: [], fontes: [], pergunta: '', docs: [] };
  }
  const pedidoProteger = !!(proprio && (proprio.operacoes || []).some(function (op) { return op.op === 'proteger'; }));
  if (central && (!(proprio && (proprio.operacoes || []).length) || (pedidoProteger && !cfg.pdfProtegerLocal))) return respostaDeCentral(t, central, temArq, o);
  if (!proprio) return null;
  if (pedidoProteger && !cfg.pdfProtegerLocal) return { tipo: 'pdf', ok: false, texto: 'Não escreva a senha na conversa. Abra a Central de PDF do Argo SUAS e digite-a somente no campo local da ferramenta Proteger com senha.', arquivos: [], precisaArquivo: false, campos: [], naoSuporta: [], avisos: [], fontes: [], pergunta: '', docs: [] };
  let r = null;
  try {
    const lidos = await pdfLerArquivos(arquivos);
    if (proprio.operacoes.some(function (op) { return op.op === 'proteger'; })) {
      r = await respostaDePdf(t, lidos, { protegerLocal: cfg.pdfProtegerLocal });
    } else {
      let PDFLib = null;
      if (lidos.length) { try { PDFLib = await pdfCarregarLib(); } catch (e) { PDFLib = null; } }
      r = await respostaDePdf(t, lidos, { PDFLib: PDFLib, converterImagem: pdfImagemParaPng });
    }
  } catch (e) { r = null; }
  if (!r) return null;
  if (!Array.isArray(o.historico)) {
    estado.historico.push({ papel: 'usuario', texto: '[pedido de edição de PDF, feito no aparelho]' }, { papel: 'paulus', texto: '[resposta sobre o PDF, feita no aparelho]' });
    estado.historico = estado.historico.slice(-cfg.maxHistorico * 4);
  }
  return { tipo: 'pdf', ok: !!r.ok, texto: r.texto, arquivos: r.arquivos || [], precisaArquivo: !!r.precisaArquivo, requerSenha: !!r.requerSenha, campos: r.campos || [], naoSuporta: r.naoSuporta || [], avisos: r.arquivos && r.arquivos.length ? ['Feito neste aparelho: o PDF e a senha não foram enviados a nenhum servidor. Confira a cópia antes de usar.'] : [], fontes: [], pergunta: '', docs: [] };
}

async function pdfProteger(arquivos, senha) {
  if (!cfg.pdfProtegerLocal) return { ok: false, texto: 'A proteção local por senha não está habilitada neste app.', arquivos: [], avisos: [] };
  try {
    const lidos = await pdfLerArquivos(arquivos);
    const PDFEncrypt = await pdfCarregarEncrypt();
    return await protegerPdfLocal(lidos, senha, PDFEncrypt);
  } catch (e) {
    return { ok: false, texto: 'A proteção AES-256 precisa de HTTPS ou localhost e da biblioteca local disponível. O original não foi alterado.', arquivos: [], avisos: [] };
  }
}

// Remover senha (v0.49.0): o pdf.js abre o PDF com a senha digitada no campo local e desenha cada página (JPEG + texto com posição); quem monta a cópia é removerSenhaPdfLocal.
// Devolve async (bytes, senha) -> { numPaginas, pagina(i), destruir() } ou rejeita com { codigo: 'senha-necessaria' | 'senha-incorreta' }.
function pdfAbrirComSenha(pdfjs) {
  return async function (bytes, senha) {
    let doc;
    try {
      doc = await pdfjs.getDocument({ wasmUrl: String((pdfjs.GlobalWorkerOptions || {}).workerSrc || '').replace(/[^\/]*$/, 'pdfjs-wasm/') || undefined, data: new Uint8Array(bytes), password: senha || undefined, isEvalSupported: false }).promise;
    } catch (e) {
      const er = new Error('abrir');
      if (e && e.name === 'PasswordException') er.codigo = e.code === 2 ? 'senha-incorreta' : 'senha-necessaria';
      throw er;
    }
    return {
      numPaginas: doc.numPages,
      pagina: async function (i) {
        const pg = await doc.getPage(i + 1), vp = pg.getViewport({ scale: 1 }), vp2 = pg.getViewport({ scale: 2 });
        const c = document.createElement('canvas');
        c.width = Math.ceil(vp2.width); c.height = Math.ceil(vp2.height);
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
        await pg.render({ canvasContext: ctx, viewport: vp2 }).promise;
        const blob = await new Promise(function (ok) { c.toBlob(ok, 'image/jpeg', 0.85); });
        if (!blob) throw new Error('canvas vazio');
        const imagem = new Uint8Array(await blob.arrayBuffer());
        c.width = 1; c.height = 1;   // libera a memória do canvas grande (celular)
        const tc = await pg.getTextContent(), itens = [];
        tc.items.forEach(function (it) {
          if (it.str && it.str.trim()) { const m = pdfjs.Util.transform(vp.transform, it.transform); itens.push({ str: it.str, x: m[4], y: vp.height - m[5], tamanho: Math.hypot(m[2], m[3]) || Math.hypot(m[0], m[1]) }); }
        });
        return { largura: vp.width, altura: vp.height, imagem: imagem, itens: itens };
      },
      destruir: function () { return doc.destroy(); }
    };
  };
}
async function pdfRemoverSenha(arquivos, senha) {
  if (!cfg.pdfProtegerLocal) return { ok: false, texto: 'A remoção local de senha não está habilitada neste app.', arquivos: [], avisos: [] };
  try {
    const lidos = await pdfLerArquivos(arquivos);
    const PDFLib = await pdfCarregarLib(), pdfjs = await pdfCarregarJs();
    return await removerSenhaPdfLocal(lidos, senha, { PDFLib: PDFLib, abrir: pdfAbrirComSenha(pdfjs) });
  } catch (e) {
    return { ok: false, texto: 'Não consegui remover a senha neste aparelho: faltou carregar o leitor ou o editor de PDF. O original não foi alterado.', arquivos: [], avisos: [] };
  }
}

// ---- Central de PDF do console (painel de botões): tudo no aparelho. Nada do que se faz aqui vai à IA nem entra no histórico da conversa.
// pdfCentralInfo lê só o necessário para sugerir ferramentas e devolve números (páginas, com texto, campos, autor, tamanho), nunca conteúdo.
async function pdfCentralInfo(arquivos) {
  const lidos = await pdfLerArquivos(arquivos), pdfs = lidos.filter(pdfEhPdf);
  const info = { nArquivos: lidos.length, nPdfs: pdfs.length, nWords: lidos.filter(pdfEhWord).length, paginas: 0, comTexto: 0, campos: 0, temAutor: false, bytes: 0 };
  if (!pdfs.length) return info;
  info.bytes = pdfs[0].bytes.length;
  try {
    const PDFLib = await pdfCarregarLib();
    const d = await PDFLib.PDFDocument.load(pdfs[0].bytes, { ignoreEncryption: true, updateMetadata: false });
    info.paginas = d.getPageCount();
    try { info.campos = d.getForm().getFields().length; } catch (e) { info.campos = 0; }
    try { info.temAutor = !!String(d.getAuthor() || '').trim(); } catch (e) { info.temAutor = false; }
  } catch (e) { /* sem a biblioteca ou arquivo protegido: segue só com o tamanho */ }
  try {
    const pdfjs = await pdfCarregarJs();
    let doc;
    try { doc = await pdfjs.getDocument({ wasmUrl: String((pdfjs.GlobalWorkerOptions || {}).workerSrc || '').replace(/[^\/]*$/, 'pdfjs-wasm/') || undefined, data: new Uint8Array(pdfs[0].bytes), isEvalSupported: false }).promise; } catch (e0) { if (e0 && e0.name === 'PasswordException') { info.protegido = true; return info; } info.danificado = true; throw e0; }   // o leitor não abriu: sugere Reparar
    const total = doc.numPages, olhar = Math.min(total, 40);
    let com = 0;
    for (let i = 1; i <= olhar; i++) {
      const c = await (await doc.getPage(i)).getTextContent();
      if (c.items.some(function (it) { return typeof it.str === 'string' && it.str.trim(); })) com++;
    }
    if (!info.paginas) info.paginas = total;
    info.comTexto = olhar === total ? com : Math.round(com / olhar * total);
  } catch (e) { info.comTexto = info.paginas ? info.paginas : 0; /* sem leitor: não sugere OCR à toa */ }
  return info;
}
// Campos preenchíveis do 1º PDF, para a tela "Preencher o formulário": [{ nome, tipo, opcoes, valor, marcado, multilinha, maxLen, somenteLeitura }]. Só lê.
async function pdfCentralCampos(arquivos) {
  const lidos = await pdfLerArquivos(arquivos), pdfs = lidos.filter(pdfEhPdf);
  if (!pdfs.length) return [];
  const PDFLib = await pdfCarregarLib();
  const d = await PDFLib.PDFDocument.load(pdfs[0].bytes, { ignoreEncryption: true, updateMetadata: false });
  return descreverCamposPdf(PDFLib, d);
}
// Miniaturas das páginas do 1º PDF (v0.50.0), para escolher, reordenar, girar, remover e tarjar à mão. Tudo no aparelho.
// Devolve { total, pagina(i, largura) -> { url, largura, altura } (url de blob; largura/altura = página a 100%), fechar() }. PDF com senha rejeita com { codigo: 'senha' }.
async function pdfCentralMiniaturas(arquivos) {
  const lidos = await pdfLerArquivos(arquivos), pdfs = lidos.filter(pdfEhPdf);
  if (!pdfs.length) throw new Error('sem pdf');
  const pdfjs = await pdfCarregarJs(), urls = [];
  let doc;
  try { doc = await pdfjs.getDocument({ wasmUrl: String((pdfjs.GlobalWorkerOptions || {}).workerSrc || '').replace(/[^\/]*$/, 'pdfjs-wasm/') || undefined, data: new Uint8Array(pdfs[0].bytes), isEvalSupported: false }).promise; } catch (e) {
    const er = new Error('abrir'); if (e && e.name === 'PasswordException') er.codigo = 'senha'; throw er;
  }
  let aberto = true;
  return {
    total: doc.numPages,
    pagina: async function (i, largura) {
      if (!aberto) throw new Error('fechado');
      const pg = await doc.getPage(i + 1), vp1 = pg.getViewport({ scale: 1 }), esc = Math.min(4, Math.max(0.1, (largura || 150) / vp1.width)), vp = pg.getViewport({ scale: esc });
      const c = document.createElement('canvas'); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
      const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
      await pg.render({ canvasContext: ctx, viewport: vp }).promise;
      const blob = await new Promise(function (ok) { c.toBlob(ok, 'image/jpeg', 0.72); });
      c.width = 1; c.height = 1;
      if (!blob) throw new Error('canvas vazio');
      const url = URL.createObjectURL(blob); urls.push(url);
      return { url: url, largura: vp1.width, altura: vp1.height };
    },
    fechar: function () { aberto = false; urls.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) { /* segue */ } }); urls.length = 0; try { doc.destroy(); } catch (e) { /* segue */ } }
  };
}
// Executa o botão escolhido. Devolve { erro } (valor digitado inválido), { senha: true } (o console abre o formulário local) ou um resultado no formato do console.
async function pdfCentralExecutar(id, valores, arquivos, info, progresso) {
  const inf = info || await pdfCentralInfo(arquivos);
  const m = montarPedidoCentral(id, valores, { total: inf.paginas, nArquivos: inf.nArquivos, nPdfs: inf.nPdfs, nWords: inf.nWords });
  if (m.erro) return { erro: m.erro };
  if (m.via === 'senha') return { senha: true, rotulo: m.rotulo };
  if (m.via === 'zip-senha') return { zipSenha: true, rotulo: m.rotulo };
  if (m.via === 'senha-abrir') return { senhaAbrir: true, rotulo: m.rotulo };
  let lidos = await pdfLerArquivos(arquivos);
  // Ferramenta de um PDF só (preencher): se vierem vários, usa o primeiro, como diz a descrição.
  if (m.apenasPrimeiro) { const um = (m.pedido && m.pedido.op === 'wordParaPdf' ? lidos.filter(pdfEhWord) : lidos.filter(pdfEhPdf))[0]; lidos = um ? [um] : lidos; }
  const soUm = m.soUm && lidos[0] ? ['Há mais de um PDF anexado; esta ferramenta usa um só. Trabalhei em "' + lidos[0].nome + '".'] : [];
  let r;
  try {
    if (m.via === 'editar') {
      const PDFLib = await pdfCarregarLib();
      r = await editarPdf(m.operacoes, lidos, { PDFLib: PDFLib, converterImagem: pdfImagemParaPng });
    } else {
      const doWord = !!(m.pedido && m.pedido.op === 'wordParaPdf'), pdfs = doWord ? lidos.filter(pdfEhWord) : lidos.filter(pdfEhPdf);
      let PDFLib = null, pdfjs = null, JSZip = null;
      try { PDFLib = await pdfCarregarLib(); } catch (e) { PDFLib = null; }
      if (!doWord) { try { pdfjs = await pdfCarregarJs(); } catch (e) { pdfjs = null; } }
      if (m.pedido && (m.pedido.op === 'pdfParaWord' || doWord)) { try { JSZip = await pdfCarregarZip(); } catch (e) { JSZip = null; } }
      if (!PDFLib) return { tipo: 'pdf', ok: false, texto: 'O editor de PDF não carregou neste aparelho. Tente de novo com internet.', arquivos: [], precisaArquivo: false, campos: [], naoSuporta: [], avisos: [], fontes: [], pergunta: '', docs: [] };
      const deps = { PDFLib: PDFLib, pdfjs: pdfjs, JSZip: JSZip };
      if (typeof progresso === 'function') deps.progresso = progresso;
      if (!doWord && pdfs.length && pdfjs && typeof document !== 'undefined') deps.renderizar = pdfRenderizador(pdfjs, pdfs[0].bytes);
      if (!doWord && deps.renderizar) await pdfLigarOcr(deps, pdfs[0].bytes, m.pedido);
      r = await executarPdfMais(m.pedido, pdfs, deps);
    }
  } catch (e) {
    r = { ok: false, texto: 'Não consegui fazer isso neste aparelho. O arquivo original não foi alterado.', arquivos: [] };
  }
  const gerou = !!(r.arquivos && r.arquivos.length);
  return { tipo: 'pdf', ok: !!r.ok, texto: r.texto, arquivos: r.arquivos || [], conteudo: r.conteudo || '', achados: r.achados, precisaArquivo: false, campos: r.campos || [], naoSuporta: [], avisos: soUm.concat(r.avisos || [], gerou ? ['Feito neste aparelho: o PDF não foi enviado a nenhum servidor. Confira o arquivo novo antes de usar.'] : []), fontes: [], pergunta: '', docs: [] };
}

// ------------------------------------------------------------------ rota

async function tratarRota(t, o) {
  if (!lerPedidoDeRota(t)) return null;
  let aparelho = o.aparelho !== undefined ? o.aparelho : estado.aparelho;
  try { if (typeof aparelho === 'function') aparelho = await aparelho(); } catch (e) { aparelho = null; }
  let rota = null;
  await geoCarregarLugares();
  try { rota = respostaDeRota(t, { pontos: o.pontos || estado.pontos, aparelho: aparelho, cidade: o.cidade || cfg.cidade, lugares: o.lugares || estado.lugares, bairros: o.bairros || estado.bairros, ruas: o.ruas || estado.ruas }); } catch (e) { rota = null; }
  if (!rota) return null;
  if (!Array.isArray(o.historico) && !rota.semHistorico) {
    estado.historico.push({ papel: 'usuario', texto: t }, { papel: 'paulus', texto: rota.texto });
    estado.historico = estado.historico.slice(-cfg.maxHistorico * 4);
  }
  const avisos = rota.estimativa ? ['Rota estimada no aparelho, sem IA e sem trânsito. Confira no app de mapas.'] : rota.aproximada ? ['Sem coordenadas, o link do mapa segue a ordem que você escreveu.'] : [];
  return { tipo: 'rota', destino: rota.destino || null, texto: rota.texto, links: rota.links, svg: rota.svg, geojson: rota.geojson, gpx: rota.gpx || '', kml: rota.kml || '', paradas: rota.paradas, km: rota.km, minutos: rota.minutos, modo: rota.modo || '', volta: !!rota.volta, bloqueio: !!rota.bloqueio, fontes: [], avisos: avisos, pergunta: t, docs: [] };
}

// ------------------------------------------------------------------ modelos 3D didáticos

// Pedido de modelo 3D ("me manda o modelo 3D do sistema solar"): o programa reconhece no aparelho e devolve o arquivo-base para baixar. Sem IA e sem rede para decidir.
function tratarModelo(t, o) {
  const m = respostaDeModelo(t);
  if (!m) return null;
  if (!Array.isArray(o.historico)) {
    estado.historico.push({ papel: 'usuario', texto: t }, { papel: 'paulus', texto: m.texto });
    estado.historico = estado.historico.slice(-cfg.maxHistorico * 4);
  }
  return { tipo: 'modelo', texto: m.texto, modelo: m.modelo, novoTema: m.novoTema, arquivos: [{ nome: m.modelo.arquivo, rotulo: m.modelo.nome, url: urlDoModelo(m.modelo, cfg.modelosUrl) }], fontes: [], avisos: m.avisos, pergunta: t, docs: [] };
}

// Baixa o arquivo do modelo. Se o navegador não deixar baixar por script, abre o arquivo numa aba nova.
function modeloBaixar(modelo) {
  const url = urlDoModelo(modelo, cfg.modelosUrl);
  const abrir = function () { try { window.open(url, '_blank', 'noopener'); } catch (e) { /* segue */ } };
  if (typeof fetch !== 'function' || typeof document === 'undefined') { abrir(); return Promise.resolve(false); }
  return fetch(url, { credentials: 'omit' }).then(function (r) {
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.blob();
  }).then(function (blob) {
    const u = URL.createObjectURL(new Blob([blob], { type: 'text/html;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = u; a.download = modelo.arquivo; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
    return true;
  }).catch(function () { abrir(); return false; });
}

// ------------------------------------------------------------------ geografia

// Baixa o mapa de lugares uma vez, só quando a pergunta é de geografia ou rota. Falha de rede = segue sem o mapa (só o diretório do app).
function geoCarregarLugares() {
  if (!estado.lugaresUrl || typeof fetch !== 'function') return Promise.resolve();
  if (!estado.lugaresPronto) {
    estado.lugaresPronto = fetch(estado.lugaresUrl, { credentials: 'omit' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { if (j && typeof j === 'object') estado.lugares = j; })
      .catch(function () { estado.lugaresPronto = null; });
  }
  return estado.lugaresPronto;
}

async function tratarGeo(t, o, tipo) {
  await geoCarregarLugares();
  let aparelho = o.aparelho !== undefined ? o.aparelho : estado.aparelho;
  try { if (typeof aparelho === 'function') aparelho = await aparelho(); } catch (e) { aparelho = null; }
  let g = null;
  try { g = respostaDeGeo(t, { pontos: o.pontos || estado.pontos, lugares: o.lugares || estado.lugares, bairros: o.bairros || estado.bairros, ruas: o.ruas || estado.ruas, aparelho: aparelho, cidade: o.cidade || cfg.cidade }); } catch (e) { g = null; }
  if (!g) return null;
  // Conversão, endereço digitado e "perto daqui" podem apontar uma casa ou a pessoa: ficam no aparelho e não entram no histórico.
  if (!g.sensivel && !Array.isArray(o.historico)) {
    estado.historico.push({ papel: 'usuario', texto: t }, { papel: 'paulus', texto: g.texto });
    estado.historico = estado.historico.slice(-cfg.maxHistorico * 4);
  }
  const avisos = g.sensivel ? ['Feito neste aparelho, sem IA e sem rede. Não foi guardado no histórico.'] : ['Resposta calculada no aparelho, sem IA. Distâncias em linha reta; o mapa colaborativo pode estar desatualizado.'];
  return { tipo: 'geo', tipoGeo: g.tipoGeo, texto: g.texto, links: g.links, lugares: g.lugares, geojson: g.geojson, km: g.km, kmRuas: g.kmRuas, minutos: g.minutos, endereco: g.endereco || null, lat: g.lat, lng: g.lng, naoAchou: !!g.naoAchou, ambiguo: !!g.ambiguo, sensivel: !!g.sensivel, fontes: [], avisos: avisos, pergunta: g.sensivel ? '' : t, docs: [] };
}

// ------------------------------------------------------------------ pergunta


// Análises psicométricas e estatísticas (alfa de Cronbach, fatorial, correlação, teste t, ANOVA, qui-quadrado, regressão...) sobre a base anexada:
// tudo no aparelho, sem IA e sem rede, portanto sem gastar cota. A base e o resultado não entram no histórico nem na memória de respostas.
function respostaDePsicometria(t, o) {
  const doc = o.documento && typeof o.documento.texto === 'string' ? o.documento : null;
  if (!doc) {
    const rot = spssRespostaDoPedido(t, null) || spss2RespostaDoPedido(t, null);
    const guiaNova = rot ? null : (afcSemBase(t) || cinSemBase(t));
    if (guiaNova) return { tipo: 'psicometria', analise: 'guia', texto: guiaNova, sensivel: false, fontes: [], avisos: ['Resposta feita neste aparelho, sem IA e sem gastar cota.'], pergunta: '', docs: [] };
    if (rot) return { tipo: 'psicometria', analise: rot.analise, texto: rot.texto, sensivel: false, fontes: [], avisos: rot.avisos, pergunta: '', docs: [] };
    const guia = (!o.arquivos || !o.arquivos.length) ? psiSemBase(t) : null;
    return guia ? { tipo: 'psicometria', texto: guia, sensivel: true, fontes: [], avisos: ['Resposta feita neste aparelho, sem IA e sem gastar cota.'], pergunta: '', docs: [] } : null;
  }
  const chave = String(doc.nome || '') + '|' + doc.texto.length;
  if (estado.psi.chave !== chave) { let tb = null; try { tb = psiLerTabela(doc.texto); } catch (e) { tb = null; } estado.psi = { chave: chave, tabela: tb }; }
  if (!estado.psi.tabela) return null;
  let r = null;
  try { r = relRespostaDoPedido(t, estado.psi.tabela, { nomeArquivo: doc.nome }) || cinRespostaDoPedido(t, estado.psi.tabela) || afcRespostaDoPedido(t, estado.psi.tabela) || spss2RespostaDoPedido(t, estado.psi.tabela) || spssRespostaDoPedido(t, estado.psi.tabela) || estRespostaDoPedido(t, estado.psi.tabela) || psiRespostaDoPedido(t, estado.psi.tabela); } catch (e) { r = null; }
  if (!r) return null;
  const avisos = r.avisos.slice();
  if (doc.texto.length >= 599000) avisos.push('O arquivo é muito grande e foi lido só até o limite do aplicativo: as últimas linhas podem ter ficado de fora.');
  return { tipo: 'psicometria', analise: r.analise, texto: r.texto, sensivel: true, fontes: [], avisos: avisos, pergunta: '', docs: [] };
}

// Resposta de conta feita no aparelho. Idade e nascimento (sensivel) nunca entram no histórico.
function respostaDeCalculo(t, o, conta) {
  if (!conta.sensivel && !Array.isArray(o.historico)) {
    estado.historico.push({ papel: 'usuario', texto: t }, { papel: 'paulus', texto: conta.texto });
    estado.historico = estado.historico.slice(-cfg.maxHistorico * 4);
  }
  return {
    tipo: 'calculo', texto: conta.texto, itens: conta.itens, sensivel: !!conta.sensivel, fontes: [],
    avisos: [conta.sensivel ? 'Conta feita no aparelho, sem IA. Não foi guardada no histórico. Confira as datas que você digitou.' : 'Conta feita no aparelho, sem IA. Confira os números que você digitou.'],
    pergunta: conta.sensivel ? '' : t, docs: []
  };
}

// Pergunta com nome ou CPF: o texto que sai do aparelho só tem marcadores. O pedido original não vai a nenhum atalho local nem ao histórico nem à
// memória de respostas: nada do que foi digitado fica guardado, e a resposta (com os dados reais refeitos) não é lembrada depois.
async function responderComNomeLocal(pr, o, comImagem) {
  const idioma = idiomaDoPedido(pr.texto, o.historico || estado.historico);
  if (temDadoPessoal(pr.texto)) return { tipo: 'bloqueio', texto: avisoPessoalNoIdioma(idioma, AVISO_PESSOAL) };
  if ((!iaLigada() || iaPausada()) && idioma && (idioma.resposta === 'es' || idioma.resposta === 'en')) return { tipo: 'bloqueio', texto: avisoPessoalNoIdioma(idioma, AVISO_PESSOAL) };
  if (!iaLigada() || iaPausada()) return { tipo: 'bloqueio', semIA: true, texto: 'Li o nome/CPF aqui no aparelho e ele não saiu daqui, mas para analisar preciso da IA, que não está disponível agora. ' + (iaLigada() ? quandoVoltaIA() : 'Volte quando houver internet.') + ' Se puder, reescreva a pergunta sem identificar a pessoa.', fontes: [], avisos: [] };
  const o2 = Object.assign({}, o);
  if (typeof o.onToken === 'function') o2.onToken = function (a, b) { o.onToken(estado.pessoas.restaurar(a), estado.pessoas.restaurar(b)); };
  try {
    const r = await pedirIA(pr.texto + pr.nota, o2);
    retomarIA();
    if (r && r.tipo === 'ia') {
      const protegido = r.texto;
      r.texto = estado.pessoas.restaurar(r.texto);
      if (Array.isArray(r.sugestoes)) r.sugestoes = r.sugestoes.map(function (x) { return typeof x === 'string' ? estado.pessoas.restaurar(x) : x; });
      if (!Array.isArray(o.historico)) {
        estado.historico.push({ papel: 'usuario', texto: pr.texto }, { papel: 'paulus', texto: protegido });
        estado.historico = estado.historico.slice(-cfg.maxHistorico * 4);
      }
      r.sensivel = true; r.pergunta = ''; r.docs = [];
      r.avisos = (r.avisos || []).concat(['Nome e CPF foram lidos neste aparelho e trocados por marcadores antes do envio: a IA não recebeu os dados reais. Não foi guardado na memória do Paulus.']);
    }
    return r;
  } catch (e) {
    if (o.sinal && o.sinal.aborted) return { tipo: 'erro', texto: 'Interrompido.' };
    if (e && e.status === 429) return { tipo: 'erro', texto: e.motivo || 'Muitas perguntas seguidas. Aguarde um minuto.', limite: true };
    if (e && e.cota) pausarIA(e.aviso);
    else if (e && !e.status) pausarPorRede();
    return { tipo: 'erro', texto: 'Não consegui consultar a IA agora (' + ((e && e.motivo) || 'tente de novo em instantes') + '). O nome e o CPF continuam só neste aparelho.' };
  }
}

// Envolve o fluxo principal: registra como pendente o que só a base respondeu enquanto a IA estava fora, e tira da fila o que a IA respondeu.
async function perguntar(texto, opcoes) {
  estado.qrAnexo = null;
  const anterior = estado.historico[estado.historico.length - 1];
  const r = await perguntarFluxo(texto, opcoes);
  lembrarContexto(r, opcoes, texto, estado.historico[estado.historico.length - 1] !== anterior);
  const anexoQr = estado.qrAnexo; estado.qrAnexo = null;
  if (anexoQr && r && typeof r === 'object' && r.tipo !== 'bloqueio' && r.tipo !== 'crise') { r.qrs = anexoQr.qrs; r.avisos = (r.avisos || []).concat(anexoQr.avisos); }
  if (r && typeof r === 'object' && r.pergunta) {
    if (r.tipo === 'ia' && !r.deMemoria) { if (estado.pendentes.length) removerPendente(r.pergunta); }
    else if (motivoSemIA() && !r.boaVista && (r.tipo === 'norma' || r.deMemoria)) { registrarPendente(r.pergunta); r.pendente = true; }
    avisarMudancaIA();
  }
  return r;
}

// Memória de contexto, só na conversa aberta (nada é gravado). O último número vale só até a próxima resposta que não seja conta,
// para "e o dobro disso?" nunca usar um resultado de um assunto antigo. Resposta de norma dada sem IA entra no histórico, para
// "quem tem direito a ele?" herdar o assunto; pergunta com dado pessoal ou assunto sensível fica de fora.
// Tipos que respondem um assunto no aparelho sem guardar o conteúdo: entra só uma marca, para "e quem pode?" não voltar ao assunto de antes.
const TIPOS_OUTRO_ASSUNTO = { portugues: 1, busca: 1, calculo: 1, matematica: 1, logica: 1, psicometria: 1, grafico: 1, desenho: 1, tabela: 1, consulta: 1, rota: 1, geo: 1, modelo: 1, qr: 1, miniapp: 1, revisao: 1, espanhol: 1, ingles: 1, psicologia: 1, guia: 1 };
const MARCA_OUTRO_ASSUNTO = '[outro assunto, respondido no aparelho]';
function lembrarOutroAssunto(r, texto) {
  if (!r || !TIPOS_OUTRO_ASSUNTO[r.tipo]) return;
  const t = String(texto == null ? '' : texto).replace(/\s+/g, ' ').trim().slice(0, cfg.maxPergunta);
  // Só a explicação de psicologia (conceito público) entra com o texto, para "mais curto" e "e na escola?" funcionarem.
  const guarda = r.tipo === 'psicologia' && t && !temDadoPessoal(t) && !memEhSensivel(t);
  estado.historico.push({ papel: 'usuario', texto: guarda ? t : MARCA_OUTRO_ASSUNTO }, { papel: 'paulus', texto: guarda ? String(r.texto).slice(0, 1200) : MARCA_OUTRO_ASSUNTO });
  estado.historico = estado.historico.slice(-cfg.maxHistorico * 4);
}

function lembrarContexto(r, opcoes, texto, jaGuardado) {
  const conta = r && r.tipo === 'calculo' && !r.sensivel;
  if (!r || (r.noticias === undefined && r.filmes === undefined)) estado.ultimoAux = null;
  estado.ultimoNumeroLocal = conta ? raciocinioLocalNumero(r.texto) : NaN;
  if (!conta) estado.ultimaContaLocal = '';
  if (opcoes && Array.isArray(opcoes.historico)) return;
  if (r && !r.boaVista) estado.ultimoBV = '';
  if (r && !r.boaVista && !/^(guia-local|saude-mental-territorio|territorio-ct|territorio-dp)$/.test(r.tipo)) estado.ultimaLocal = null;
  if (!jaGuardado) lembrarOutroAssunto(r, texto);
  if (!r || r.tipo !== 'norma' || r.boaVista || !r.pergunta || jaGuardado) return;
  if (temDadoPessoal(r.pergunta) || memEhSensivel(r.pergunta)) return;
  estado.historico.push({ papel: 'usuario', texto: r.pergunta }, { papel: 'paulus', texto: String(r.texto).slice(0, 1200) });
  estado.historico = estado.historico.slice(-cfg.maxHistorico * 4);
}

async function perguntarFluxo(texto, opcoes) {
  let o = opcoes || {};
  // Com imagem ou páginas de PDF escaneado, nenhum atalho local (PDF, conta, idioma, rota, busca...) responde no lugar da leitura visual.
  // O socorro e o filtro de dado pessoal continuam valendo sobre o texto da pergunta.
  const comImagem = imagemValida(o.imagem) || imagensValidas(o.imagens);
  if (comImagem) o = Object.assign({}, o, { semPdf: true, semGeo: true, semRevisao: true, semCalculo: true, semEspanhol: true, semAcoes: true, semModelos: true, semQr: true, semRota: true, arquivos: [] });
  const t = String(texto == null ? '' : texto).replace(/\s+/g, ' ').trim().slice(0, cfg.maxPergunta);
  if (!t) return { tipo: 'erro', texto: 'Escreva uma pergunta.' };

  // Socorro vem ANTES do filtro: "Maria Souza quer se matar" precisa mostrar os telefones, não só pedir para reescrever.
  // (Nada sai do aparelho neste passo.)
  const crise = detectarCrise(t);
  if (crise) return crise;

  // Enigma de Einstein e parecidos, colado inteiro: é resolvido aqui e nada sai do aparelho, por isso vem antes do filtro de dado pessoal
  // ("o norueguês vive na casa... 2." parece endereço para o filtro). Exige lista de categorias e dicas; o socorro continua valendo sobre o texto todo.
  if (!o.semLogica && !comImagem && !o.documento) {
    const todo = String(texto == null ? '' : texto).trim();
    if (todo.length <= 8000 && /(?:dicas?|pistas?|regras?|condi[çc][õo]es|informa[çc][õo]es)(?:\s*:|\s+(?:1\s*[.)]|[*•]\s|-\s))|\s1\s*[.)]\s[^]*\s2\s*[.)]\s[^]*\s3\s*[.)]\s/i.test(todo) && !detectarCrise(todo.replace(/\s+/g, ' '))) {
      let en = null; try { en = lgeResponder(todo); } catch (e) { en = null; }
      if (en) return { tipo: 'logica', texto: en.texto, analise: en.analise, sensivel: true, fontes: [], avisos: en.avisos, pergunta: '', docs: [] };
    }
  }

  // Pergunta sobre UMA palavra ("de que verbo vem fizeram?", "como se escreve exceção?"): o dicionário responde no aparelho, sem IA e sem cota.
  if (!comImagem && !o.documento) {
    // Dúvida comum ("mas ou mais?"): ficha no aparelho, sem precisar do dicionário.
    const dp = cfg.portugues === false ? null : dpResponder(t);
    if (dp) return { tipo: 'portugues', local: true, fontes: [], pergunta: '', docs: [], texto: dp.texto, avisos: dp.avisos };
    const pp = ptPedidoDePalavra(t);
    const lex = pp ? await carregarLexico() : null;
    if (lex) return Object.assign({ tipo: 'portugues', local: true, fontes: [], pergunta: '', docs: [] }, ptResponderPalavra(pp, lex));
  }

  // Planilhas lidas na aba Gráficos → Buscar pessoa ou curso (o console passa o índice em o.cadastroIndice): pedido explícito de pessoa, curso, CPF/NIS ou coluna + valor
  // é respondido AQUI, no aparelho, antes dos outros atalhos. Nome solto fica para mais adiante (depois dos atalhos), para não atrapalhar conversa. Sem IA, sem rede, fora do histórico.
  if (!comImagem && !o.documento && o.cadastroIndice) {
    let bi = null; try { bi = buscaChatResponderIndice(t, o.cadastroIndice, { estrito: true }); } catch (e) { bi = null; }
    if (bi) return bi;
  }

  // Notícias do dia: o Worker lê o RSS de portais; não usa a IA.
  // Acompanhamento curto ("e de esportes?", "só os infantis", "e no Super K?") continua o último pedido de notícias ou filmes.
  const anterior = !comImagem && !o.documento && t.length <= 60 && /^(?:e|s[oó]|apenas)\s/i.test(t) ? estado.ultimoAux : null;
  const resto = anterior ? t.replace(/^(?:e|s[oó]|apenas)\s+/i, '') : '';
  let ntc = !comImagem && !o.documento ? ntcPedido(t) : null;
  if (!ntc && anterior && anterior.tipo === 'ntc') {
    const s = ntcPedido('notícias ' + resto);
    if (s && (s.tema || /roraima|boa vista|brasil/i.test(resto))) ntc = Object.assign({ regiao: /brasil/i.test(resto) ? 'brasil' : (s.regiao === 'roraima' ? 'roraima' : anterior.pedido.regiao) }, s.tema || anterior.pedido.tema ? { tema: s.tema || anterior.pedido.tema } : {});
  }
  if (ntc) {
    let texto, cartoes = null;
    try { const dn = await (await pedidoAuxiliar('/noticias', ntc, { signal: o.signal })).json(); texto = ntcResposta(dn); cartoes = ntcCartoes(dn);
      // Worker antigo (sem publicar a versão nova) ignora o tema: avisa em vez de parecer que filtrou.
      if (ntc.tema && !dn.tema) texto = 'O servidor ainda não separa notícias por tema; estas são as gerais.\n\n' + texto;
      if (ntc.tema && !dn.tema) cartoes = null;
      estado.ultimoAux = { tipo: 'ntc', pedido: ntc };
    }
    catch (e) { return { tipo: 'erro', texto: 'Não consegui buscar as notícias agora: ' + e.message }; }
    return { tipo: 'busca', texto: texto, noticias: cartoes, formatado: true, fontes: [], avisos: [], pergunta: '', docs: [] };
  }

  // Filmes em cartaz em Boa Vista: o Worker lê os sites dos cinemas; não usa a IA.
  let flm = !comImagem && !o.documento ? flmPedido(t) : null;
  if (!flm && anterior && anterior.tipo === 'flm') {
    const s = flmPedido('filmes ' + resto);
    if (s && s.filtro) flm = { fonte: 'cinemas', filtro: Object.assign({}, anterior.pedido.filtro, s.filtro) };
  }
  // Depois de uma lista de filmes, "que horas passa Duna?" vale sem a palavra "filme", mas só para um título que estava na lista.
  const lista = estado.ultimoAux;
  if (!flm && !comImagem && !o.documento && lista && lista.tipo === 'flm') {
    const m = /^(?:e )?(?:(?:que horas|quando|onde) (?:que )?(?:passa|vai passar)|(?:o )?hor[aá]rios? (?:de|do|da)) (?:o |a )?(.{3,60}?)(?: (hoje|amanh[aã]))?[?.!]*$/i.exec(t);
    if (m && (lista.titulos || []).some(function (x) { return flmChave(x).indexOf(flmChave(m[1])) !== -1; })) flm = { fonte: 'cinemas', filtro: Object.assign({ titulo: m[1] }, /amanh/i.test(m[2] || '') ? { dia: 'amanha' } : {}) };
  }
  if (flm) {
    let texto, cartoes = null;
    try { const dc = flmFiltrar(await (await pedidoAuxiliar('/cinema', { fonte: 'cinemas' }, { signal: o.signal })).json(), flm.filtro); texto = flmResposta(dc); cartoes = flmCartoes(dc); estado.ultimoAux = { tipo: 'flm', pedido: flm, titulos: cartoes ? cartoes.filmes.map(function (f) { return f.titulo; }) : (lista && lista.titulos) || [] }; }
    catch (e) { return { tipo: 'erro', texto: 'Não consegui buscar os filmes agora: ' + e.message }; }
    return { tipo: 'busca', texto: texto, filmes: cartoes, formatado: true, fontes: [], avisos: [], pergunta: '', docs: [] };
  }

  // Matemática e lógica em palavras (shared/raciocinio-mais.mjs): só responde quando lê a pergunta inteira; vem antes dos atalhos genéricos, que erravam parte delas.
  if (!o.semLogica && !o.semCalculo && !comImagem && !(o.documento && typeof o.documento.texto === 'string')) {
    const rm = rmxResponder(t);
    if (rm) return { tipo: 'logica', texto: rm.texto, analise: rm.analise, sensivel: true, fontes: [], avisos: rm.avisos, pergunta: '', docs: [] };
  }

  // Problemas clássicos (média com nota faltante, combinações, pombos, relógio, misturas...): antes da conta genérica, no aparelho.
  if (!o.semLogica && !o.semCalculo && !comImagem && !(o.documento && typeof o.documento.texto === 'string')) {
    let pc = null; try { pc = problemasClassicosResponder(t); } catch (e) { pc = null; }
    if (pc) return { tipo: 'logica', texto: pc.texto, analise: pc.analise, sensivel: true, fontes: [], avisos: pc.avisos, pergunta: '', docs: [] };
  }

  // Raciocínio no aparelho (shared/raciocinio-local.mjs): desvio padrão/variância/moda de uma lista, silogismo com letras, idades, encontro de móveis, etiquetas trocadas, hora e dia de hoje
  // e seguimento de conta ("e 20%?"). Antes da lógica para o desvio padrão não virar "sequência". Sem IA, sem rede, fora do histórico.
  if (!o.semLogica && !comImagem && !(o.documento && typeof o.documento.texto === 'string')) {
    // Matemática exata primeiro: sistema linear, lista de números, dízima, polinômio e conta grande.
    const mx = o.semCalculo ? null : mexResponder(t);
    if (mx) return { tipo: 'logica', texto: mx.texto, analise: mx.analise, sensivel: true, fontes: [], avisos: mx.avisos, pergunta: '', docs: [] };
    let rc = null; try { rc = raciocinioLocalResponder(t, { hoje: new Date(), ultimaConta: estado.ultimaContaLocal, ultimoNumero: estado.ultimoNumeroLocal, calcular: function (s) { return respostaDoPedido(s); } }); } catch (e) { rc = null; }
    if (rc && rc.seguimento) { estado.ultimaContaLocal = rc.seguimento.reescrita; return respostaDeCalculo(rc.seguimento.reescrita, o, rc.seguimento.conta); }
    if (rc && rc.conta) { estado.ultimaContaLocal = ''; return respostaDeCalculo(t, o, rc.conta); }
    if (rc) return { tipo: 'logica', texto: rc.texto, analise: rc.analise, sensivel: true, fontes: [], avisos: rc.avisos, pergunta: '', docs: [] };
  }

  // Lógica (tabela-verdade, argumento válido ou não, negação, silogismo, quem mente): no aparelho, sem IA e sem rede. Gatilhos estritos; não entra no histórico.
  if (!o.semLogica && !comImagem && !(o.documento && typeof o.documento.texto === 'string')) {
    // Enigma de lógica (casas, cores, quem cria os peixes): o enunciado passa de maxPergunta, então lê o texto inteiro (até 8000), só para este atalho.
    const tLongo = String(texto == null ? '' : texto).replace(/\s+/g, ' ').trim().slice(0, 8000);
    let lg = null; try { lg = (tLongo.length > t.length ? lgeResponder(tLongo) : null) || lgeResponder(t) || lgdResponder(t) || lgsResponder(t) || lgjResponder(t) || lgqResponder(tLongo) || lgaResponder(tLongo) || lgkResponder(t) || lgbResponder(t) || lgzResponder(t) || lgrResponder(t) || lgnResponder(tLongo) || lgcResponder(t) || lgmResponder(t) || lgtResponder(t); } catch (e) { lg = null; }
    if (lg) return { tipo: 'logica', texto: lg.texto, analise: lg.analise, sensivel: true, fontes: [], avisos: lg.avisos, pergunta: '', docs: [] };
  }

  // Explicar um gráfico ("o que é um boxplot?", "como ler um mapa de calor?"): fichas no aparelho, sem IA e sem rede, antes de desenhar qualquer coisa.
  if (!comImagem) {
    let gc = null; try { gc = graficoCompreensaoResponder(t); } catch (e) { gc = null; }
    if (gc) return gc;
  }

  // Só o nome da aba ("gráficos", "abrir gráficos") SEM tabela anexada abre o painel de Gráficos (se o app o registrou), em vez de só explicar como anexar.
  // Com tabela anexada, \"gráficos\" continua mostrando o menu de gráficos possíveis para ela (abaixo).
  if (!comImagem && !(o.documento && typeof o.documento.texto === 'string') && /^(?:(?:por favor|abrir|abra|abre|ver|mostrar|mostre|quero|usar|use)\s+)*(?:o\s+|os\s+)?graficos?$/.test(normalizar(t))) {
    const ag = estado.acoes.find(function (x) { return x.id === 'painel-graficos'; });
    if (ag) { ag.executar(); estado.mem.aprenderAcao(ag.id); return { tipo: 'acao', acao: ag.id, texto: 'Pronto: ' + ag.titulo + '.', executada: true }; }
  }

  // Criar tabela no aparelho ("crie uma tabela com as colunas ...", "lista de presença", "frequência de março", "mais 5 linhas", "some a coluna Valor"): sem IA, sem rede, antes do filtro (o que a pessoa digita não sai daqui) e fora do histórico.
  if (!o.semCriarTabela && !comImagem) {
    let tc = null; try { tc = tabelaCriarResponder(texto, { ultima: o.ultimaTabelaCriada, hoje: new Date(), temDocumento: !!(o.documento && typeof o.documento.texto === 'string') }); } catch (e) { tc = null; }
    if (tc) return tc;
  }

  // Gráficos: cálculo e desenho locais, antes do filtro e da IA; a tabela nunca sai do aparelho.
  if (!comImagem) {
    // planilha com título acima do cabeçalho, linha de TOTAL abaixo ou datas do Excel (45672): arruma antes de tudo, no aparelho
    // arquivo com várias abas: “gráficos da aba Visitas” escolhe a aba; sem isso vale a primeira com conteúdo
    // cadastro no molde responsáveis + dependentes + oficinas (CAS): ganha as abas Famílias, Dependentes e Oficinas (cada responsável = uma família); sem "aba X" no pedido, a aba vem pelo assunto
    // RMA do CAS (blocos mensais por ano + abas de eventos): vira RMA mensal, RMA anual, Eventos, Relatórios, Visitas e Verificações
    // Repercussão do Bolsa Família (.xls/.xlsx do MDS, uma aba por CRAS): vira Famílias, Integrantes, Resumo por CRAS e Verificações, sem nome, NIS, CPF, endereço nem telefone
    const docCad = repercussaoExpandir(rmaExpandir(cadastroExpandir(o.documento)));
    let escolha = tabelaEscolherAba(docCad, t);
    // Busca de pessoa, curso ou dado do cadastro anexado ("maria silva", "ficha de ...", "telefone da ...", "cpf ...", "curso balé", "bairro ..."): no aparelho, sem IA e sem rede.
    // Só vale com planilha de abas (cadastro do CAS) e sem "aba X" no pedido; a resposta é sensível e não entra no histórico.
    if (!escolha.aba && o.documento) { let bc = null; try { bc = buscaChatResponder(escolha.pergunta, o.documento); } catch (e) { bc = null; } if (bc) return bc; }
    // sem planilha anexada, mas com planilhas lidas na aba Buscar pessoa ou curso: o mesmo atendimento, agora também com nome solto
    if (!o.documento && o.cadastroIndice) { let bx = null; try { bx = buscaChatResponderIndice(escolha.pergunta, o.cadastroIndice, {}); } catch (e) { bx = null; } if (bx) return bx; }
    if (!escolha.aba && docCad && (docCad.cadastro || docCad.rma || docCad.repercussao)) { const fa = docCad.repercussao ? repercussaoAbaPorTema(docCad, t) : docCad.rma ? rmaAbaPorTema(docCad, t) : cadastroAbaPorTema(docCad, t); if (fa) escolha = { texto: fa.texto, pergunta: escolha.pergunta, aba: fa.nome, abas: escolha.abas }; }
    const tx = escolha.pergunta;
    const tabelaGrafico = docCad && typeof docCad.texto === 'string' ? tabelaLimpar(escolha.texto).texto : '';
    // habilidades da Central de Gráficos no chat (shared/grafico-chat.mjs): panorama da tabela, resumo das colunas e ajuste do último gráfico ("agora em tons frios", "deixe horizontal"); no aparelho, sem IA
    if (tabelaGrafico) {
      let gch = null; try { gch = graficoChatResponder(tx, tabelaGrafico, { desenhar: function (p) { return graficoDesenhar(p, tabelaGrafico); }, ultimoPedido: o.ultimoGraficoPedido }); } catch (e) { gch = null; }
      if (gch) return gch;
    }
    // só "gráficos" (ou "que gráficos dá para fazer?") com tabela anexada: abre o menu de opções para esta tabela, cada botão já testado
    const menuGraficos = graficoMenuResponder(tx, tabelaGrafico, function (p) { return graficoDesenhar(p, tabelaGrafico); }, { aba: escolha.aba, abas: escolha.abas });
    if (menuGraficos) return menuGraficos;
    // cadeia única (shared/grafico-cadeia.mjs): previsão, divergentes, gantt, ranking no tempo, novos, extras, mais e simples, com título e proteção de grupos pequenos
    // palavras de aparência no pedido ("em tons quentes", "tema escuro", "barras deitadas", "do maior para o menor") viram a cláusula "com aparência (...)" que o motor entende
    const txGrafico = tabelaGrafico ? graficoChatPreparar(tx) : tx;
    const grafico = graficoDesenhar(txGrafico, tabelaGrafico);
    if (grafico && grafico.svg) grafico.pedidoGrafico = txGrafico;   // o console guarda para ajustar, salvar como receita e refazer
    if (grafico && grafico.svg && typeof grafico.texto === 'string') { try { const cl = graficoComoLer(grafico.grafico); if (cl) grafico.texto += '\n\n' + cl; } catch (e) { /* segue sem o bloco */ } }
    if (grafico) { if (escolha.aba && grafico.svg) grafico.sugestoes = ['quais outros gráficos dá para fazer na aba ' + escolha.aba + '?']; return grafico; }
    // Tabela agrupada (contagem/soma/média por coluna, tabela cruzada, faixas, datas, filtros, top N, CSV): no aparelho, sem IA.
    const agrupada = agruparResponder(tx, tabelaGrafico);
    if (agrupada) return agrupada;
    // Consulta de um dado da tabela anexada ("telefone da Maria", "linha 5", "quantos em Centro"): no aparelho, antes do filtro, sem IA.
    const consulta = consultaResponder(tx, tabelaGrafico);
    if (consulta) return consulta;
  }
  // Análise de dados (psicometria/estatística) sobre CSV/TSV anexado: no aparelho, antes do filtro (a base não passa por ele e não sai daqui).
  if (!o.semPsicometria && !comImagem) {
    const psi = respostaDePsicometria(t, o);
    if (psi) return psi;
  }

  // Edição de PDF: tudo no aparelho, por isso vem antes do filtro (preencher uma ficha exige nome e documento no texto do pedido).
  if (!o.semPdf) {
    const pdf = await tratarPdf(t, o);
    if (pdf) return pdf;
  }

  // Conversão de coordenada e padronização de endereço: no aparelho, antes do filtro (o texto do pedido traz o endereço e não vai a servidor nenhum).
  if (!o.semGeo) {
    const tg = geoTipoDePedido(t);
    if (tg === 'endereco' || tg === 'conversao') {
      const g0 = await tratarGeo(t, o, tg);
      if (g0) return g0;
    }
  }

  // Pedido de correção de ortografia ("corrija a ortografia e a gramática: ..."): feito no aparelho, sem IA e sem rede, antes do filtro de dado pessoal
  // (o texto a corrigir pode ter nome). Não entra no histórico.
  if (!o.semRevisao) {
    const rev = respostaDeRevisao(t);
    if (rev) return { tipo: 'revisao', texto: rev.texto, apontamentos: rev.apontamentos, corrigido: rev.corrigido, original: rev.original, sensivel: true, fontes: [], avisos: ['Correção feita neste aparelho, sem IA e sem rede. Não foi guardada no histórico. Só pega erros comuns: leia o resultado.'], pergunta: '', docs: [] };
  }

  // Datas e prazos ("30 dias úteis a partir de 02/12/2026", "idade de quem nasceu em 15/05/1990"): no aparelho, antes do filtro, porque a data de
  // nascimento faz o filtro bloquear. Idade é dado sensível: a resposta não entra no histórico.
  if (!o.semCalculo) {
    const dt = respostaDoPedido(t);
    if (dt && dt.origem === 'datas') return respostaDeCalculo(t, o, dt);
  }

  // Nome e CPF: lidos aqui, no aparelho. Viram marcadores (PESSOA_1, CPF_1) antes de qualquer envio; a resposta da IA volta com os marcadores
  // e é refeita na tela. Sobrou outro dado pessoal (telefone, endereço, RG...) depois da troca? Aí bloqueia como sempre.
  if (cfg.pseudonimizar !== false) {
    const pr = estado.pessoas.proteger(t);
    if (pr) return responderComNomeLocal(pr, o, comImagem);
  }
  if (temDadoPessoal(t)) return { tipo: 'bloqueio', texto: avisoPessoalNoIdioma(idiomaDoPedido(t, o.historico || estado.historico), AVISO_PESSOAL) };

  // Sequência de letras ou símbolos sem sentido ("asdfgh", "kkkkkk", "???"): pede para reescrever, sem IA e sem gastar cota.
  // Com foto ou documento anexado o texto pode ser só "?" ou "isso", então segue o fluxo normal.
  if (!comImagem && !o.documento && semSentido(t)) return { tipo: 'sem_resposta', texto: respostaSemSentido(), fontes: [], avisos: [], pergunta: '', docs: [] };

  // QR Code: geração local no aparelho; o filtro de dados pessoais acima continua valendo.
  if (!o.semQr) {
    const qp = lerPedidoDeQr(t);
    if (qp) {
      const semIA = !iaLigada() || iaPausada();
      const qr = respostaDeQr(qp, { semIA: semIA, quandoVolta: semIA ? quandoVoltaIA() : '' });
      if (qr && (!qp.extra || semIA || !qr.qrs.length || qr.bloqueado)) return { tipo: 'qr', texto: qr.texto, qrs: qr.qrs, fontes: [], avisos: qr.avisos.concat(['Gerado neste aparelho; não foi enviado à IA.']), semIA: semIA, pergunta: '', docs: [] };
      if (qr) estado.qrAnexo = { qrs: qr.qrs, avisos: qr.avisos };
    }
  }

  // Desenho local (fluxograma, organograma, mapa mental, linha do tempo, ciclo, pirâmide, funil, Venn) quando o conteúdo vem na própria frase:
  // layout automático no aparelho, sem IA, sem rede e sem cota. Depois do filtro de dado pessoal; sem conteúdo suficiente, segue para a IA (bloco ```diagrama).
  if (!o.semDesenho && !comImagem && !(o.documento && typeof o.documento.texto === 'string')) {
    let dz = null; try { dz = desenhoResponder(t); } catch (e) { dz = null; }
    if (dz) return dz;
  }

  // Mini-app em HTML único (calculadora de renda per capita, checklist, contador, sorteio, cronômetro, presença, ficha): gerado no aparelho, sem IA, rede ou cota.
  // Só quando o pedido é claramente de app/ferramenta (shared/miniapp.mjs); sem isso, o pedido segue o fluxo normal e a IA escreve o texto.
  if (!o.semMiniApp && !comImagem && !(o.documento && typeof o.documento.texto === 'string')) {
    let ma = null; try { ma = respostaDeMiniApp(t); } catch (e) { ma = null; }
    if (ma) return ma;
  }

  // Conhecimento de psicologia (conceitos, autores, abordagens, psicopatologia, avaliação, psicologia social), comparação e busca por tema: no aparelho, sem IA e sem rede.
  // Só pergunta de conceito; caso concreto, tema de risco, tarefa e norma seguem o fluxo normal. Não entra no histórico.
  if (!o.semPsicologia && !comImagem && !(o.documento && typeof o.documento.texto === 'string')) {
    let ps = null; try { ps = pareceAjuste(t) ? null : pslResponder(semRodeios(expandirAbreviacoes(t))); } catch (e) { ps = null; }
    if (ps) return ps;
  }

  // Glossários, frases, falsos amigos e trilhas de estudo PT↔ES/PT↔EN: no aparelho, sem IA e sem rede. Não entra no histórico.
  if (!o.semEspanhol) {
    const esp = respostaLocalDeIdioma(t, o.historico || estado.historico);
    if (esp) return { tipo: esp.idioma === 'en' ? 'ingles' : 'espanhol', tipoLocal: esp.tipoLocal, texto: esp.texto, fontes: [], avisos: ['Resposta feita neste aparelho, sem IA e sem rede. Confira o sentido com a pessoa atendida.'], pergunta: '', docs: [] };
  }

  // Endereço de site digitado sozinho ("globo.com", "abrir exemplo.org/busca?x=1"): antes da conta, para "?x=1" não virar equação.
  if (!o.semAcoes) {
    const fim = tratarEnderecoSolto(t);
    if (fim) return fim;
  }

  // Mensagem que É só uma conta ("quanto é 15% de 1200?", "mediana de 3, 5 e 9", "IMC de 70 kg e 1,75 m", "30 dias úteis a partir de 02/12/2026"):
  // o programa resolve no aparelho, exato, sem rede e sem gastar a cota da IA. Datas e idade já foram tratadas antes do filtro de dado pessoal.
  // Pergunta com mais assunto ("renda per capita de 3200 / 4, posso incluir no BPC?") segue para a IA, que recebe a conta já feita.
  if (!o.semCalculo) {
    const conta = respostaDoPedido(t);
    if (conta) { estado.ultimaContaLocal = t; return respostaDeCalculo(t, o, conta); }
    // Derivada, integral ou limite pedido de forma direta: resolvido no aparelho, conferido por conta numérica, sem gastar a cota da IA.
    const mdir = respostaDeMatematicaDireta(t);
    if (mdir) return { tipo: 'matematica', texto: mdir.texto, itens: mdir.itens, resolvida: true, parcial: false, topicos: mdir.topicos, fontes: [], avisos: mdir.avisos.slice(), pergunta: '', docs: [] };
  }

  if (!o.semAcoes) {
    // cortesia no começo não atrapalha o comando: "por favor, termine a conversa", "pode fechar o mapa", "paulus, abre o argo"
    const alvo = normalizar(t).replace(/^((por favor|paulus|pode|poderia|voce pode|voce poderia|quero que voce|preciso que voce|vamos|vamo|entao|agora)\s+)+/, '');
    const bsite = tratarBuscaNoSite(t);
    if (bsite) return bsite;
    const psite = tratarSitePorNome(t, true);
    if (psite) return psite;
    let m = REG_ACAO.exec(alvo);
    if (m) { const r = tratarAcao(m[2]); return (r.tipo === 'acao_desconhecida' && tratarSitePorNome(t, false)) || r; }
    m = REG_ACAO_SOLTO.exec(alvo);
    if (m) { const solta = tratarAcaoSolta(m[2]) || tratarSitePorNome(t, false); if (solta) return solta; }
    m = REG_FECHAR.exec(alvo);
    if (m) { const fecha = tratarFechar(m[2]); if (fecha) return fecha; }
    m = REG_BUSCA.exec(alvo);
    if (m && !respostaDeSaudeMentalTerritorio(t) && !respostaDeBalcao(t, bvFichasDaBase(estado.base), estado.base)) return tratarBusca(m[2]);   // "procure a UBS do bairro" é pergunta de unidade, não busca no app
    const soNome = tratarNomeSolto(alvo);
    if (soNome) return soNome;
  }

  // "Quero ver o sistema solar em 3D", "abre o mapa 3D de Roraima": o app tem a página do modelo, então abre em outra aba ("me manda o modelo" continua entregando o arquivo).
  if (!o.semAcoes && !o.semModelos && !comImagem) {
    const nm = tratarNavegacaoNatural(t, 'modelo-');
    if (nm) return nm;
  }
  // Pedido de modelo 3D didático ("me manda o modelo 3D do sistema solar"): entrega o modelo-base no aparelho, sem IA.
  if (!o.semModelos) {
    const mod = tratarModelo(t, o);
    if (mod) return mod;
  }

  // Pedido de rota ("traçar rota saindo do CRAS X: A, B e C, voltando ao CRAS X"): o programa ordena e mede no aparelho; endereço de residência é recusado.
  if (!o.semRota) {
    const rota = await tratarRota(t, o);
    if (rota) return rota;
  }

  // Pedidos de local do dia a dia e continuações ("e o telefone?", "e no Buritis?"): no aparelho (shared/guia-bairros.mjs).
  if (!o.semGeo && !comImagem) {
    const seg = continuacaoDeBalcao(t, estado.ultimaLocal);
    if (seg && seg.resposta) return { tipo: 'guia-local', texto: seg.resposta, fontes: [], avisos: [], pergunta: t, docs: [] };
    if (seg && seg.pergunta) return perguntarFluxo(seg.pergunta, o);
    if (estado.iniciarBase && /\b(defensoria|identidade|rg|certid|cart[oó]rio|registro civil|mulher|deam|maternidade|hospital|cad[uú]nico|cadastro [uú]nico|cras|creas|rede|encaminh|refer[eê]ncia)/i.test(t)) { estado.iniciarBase(); await estado.pronto; }
    const guia = respostaDeBalcao(t, bvFichasDaBase(estado.base), estado.base);
    if (guia) { estado.ultimaLocal = { pergunta: t, texto: guia.texto }; return { tipo: 'guia-local', texto: guia.texto, fontes: [], avisos: [], pergunta: t, docs: [] }; }
  }
  // Referências territoriais de CAPS e UBS com psicólogo, conforme macroáreas explícitas do Argo.
  if (!o.semGeo) {
    const sm = respostaDeSaudeMentalTerritorio(t);
    if (sm) estado.ultimaLocal = { pergunta: t, texto: sm.texto };
    if (sm) return { tipo: 'saude-mental-territorio', tipoSaude: sm.tipoSaude, texto: sm.texto, fontes: [], avisos: [], pergunta: '', docs: [] };
  }
  // Equipe técnica do CRAS Cristiana Vicente Nunes e o território dividido por técnico(a): diretório local do Argo, sem IA/rede.
  if (!o.semGeo) {
    const eq = respostaDeEquipeCras(t);
    if (eq) return { tipo: 'equipe-cras', tipoEquipe: eq.tipoEquipe, texto: eq.texto, fontes: [], avisos: [], pergunta: '', docs: [] };
  }
  // Circunscrições dos Distritos Policiais: diretório local do Argo, sem IA/rede e sem inferência por proximidade.
  if (!o.semGeo) {
    const dp = respostaDeDistritoPolicial(t);
    if (dp) estado.ultimaLocal = { pergunta: t, texto: dp.texto };
    if (dp) return { tipo: 'territorio-dp', tipoTerritorio: dp.tipoTerritorio, texto: dp.texto, fontes: [], avisos: [], pergunta: '', docs: [] };
  }
  // Territórios dos Conselhos Tutelares de Boa Vista: diretório local do Argo, sem IA/rede e sem inferir por CRAS.
  if (!o.semGeo) {
    const ct = respostaDeTerritorioCT(t);
    if (ct) estado.ultimaLocal = { pergunta: t, texto: ct.texto };
    if (ct) return { tipo: 'territorio-ct', tipoTerritorio: ct.tipoTerritorio, texto: ct.texto, fontes: [], avisos: [], pergunta: '', docs: [] };
  }
  // Coordenadas, "perto de", distância e bairro de lugares públicos: o programa responde com o que o app passou, sem chutar.
  if (!o.semGeo) {
    const tg = geoTipoDePedido(t);
    if (tg) {
      const g = await tratarGeo(t, o, tg);
      if (g) return g;
    }
  }

  // Guia do app ("o que você faz no aplicativo?", "quais abas tem?", "como uso a aba despesas?", "o que posso pedir pelo chat?"): no aparelho, sem IA,
  // sem rede e sem cota (shared/guia-app.mjs). Pergunta de conceito ("o que é um boxplot?") não entra aqui. Não vai para o histórico de perguntas frequentes.
  if (!o.semGuia && !comImagem && !(o.documento && typeof o.documento.texto === 'string')) {
    const guiaRel = tratarGuiaRelatorios(t);
    if (guiaRel) return guiaRel;
    const guia = tratarGuiaDoApp(t);
    if (guia) return guia;
  }

  // Último atalho antes da base de normas e da IA: pedido de abrir uma aba dito do jeito do dia a dia (sem IA, sem rede, sem gastar cota).
  if (!o.semAcoes && !comImagem && !(o.documento && typeof o.documento.texto === 'string')) {
    const nav = tratarNavegacaoNatural(t);
    if (nav) return nav;
  }

  if (estado.iniciarBase) estado.iniciarBase();
  await estado.pronto;
  // O tipo do pedido (shared/pedido.mjs) decide a busca offline: cumprimento não busca norma; ajuste ("mais curto") e seguimento herdam o assunto anterior.
  const hist = Array.isArray(o.historico) ? o.historico : estado.historico;
  const modo = classificarPedido(t, hist);
  let achados = estado.indice && modo !== 'saudacao' ? buscarComInterpretacao(t, hist, modo) : [];
  // Cumprimento, ajuste e seguimento não dizem nada sobre o assunto: não entram nas "perguntas frequentes" nem nos temas aprendidos.
  const aprende = modo === 'normal' || modo === 'consulta';
  let docs = docsDosAchados(achados);

  // Boa Vista no aparelho (shared/boa-vista-saber.mjs): unidades com telefone e horário, bairros, territórios, avenidas, pontes, praças e a cidade em si, com o que o
  // Paulus traz e o que o app anfitrião passou. Responde ANTES da IA (sem rede, sem cota); na dúvida devolve null e a pergunta segue para a IA. { semBoaVista: true } desliga.
  if (!o.semBoaVista && cfg.boaVistaLocal !== false && !comImagem && !(o.documento && typeof o.documento.texto === 'string') && (modo === 'normal' || modo === 'consulta' || (modo === 'seguimento' && estado.ultimoBV))) {
    const bv = tratarBoaVista(t, o);
    if (bv) return bv;
  }

  let motivo = '';
  if (comImagem && !iaLigada()) return { tipo: 'erro', texto: 'Para ler a imagem preciso da IA, que não está ligada agora (sem internet ou sem login).' };
  if (comImagem && motivoSemIA()) return { tipo: 'erro', texto: 'Para ler a imagem preciso da IA. ' + quandoVoltaIA(), semIA: true };
  if (iaLigada() && !iaPausada()) {
    try {
      const r = await pedirIA(t, o);
      retomarIA();
      if (r.tipo === 'ia' && !Array.isArray(o.historico)) {
        estado.historico.push({ papel: 'usuario', texto: t }, { papel: 'paulus', texto: r.texto });
        estado.historico = estado.historico.slice(-cfg.maxHistorico * 4);
      }
      // pergunta e docs ficam no resultado para o app devolver em Paulus.avaliar(r, 'bom'|'ruim'|...)
      r.pergunta = t; r.docs = docs;
      // Guarda a resposta no aparelho (sem 👍 ainda) para a mesma pergunta ter resposta sem internet. Documento ou foto anexados: não (a resposta depende do arquivo).
      if (r.tipo === 'ia' && !o.documento && !comImagem) estado.mem.guardarResposta(r);
      if (o.documento) { const dp = docPreparar(o.documento, t); if (dp) r.avisos = (r.avisos || []).concat(['Documento "' + dp.nome + '": ' + dp.trechos.length + ' trecho(s) lido(s)' + (dp.parcial ? ' (os mais ligados à pergunta)' : '') + (dp.omitidosPessoais ? '; ' + dp.omitidosPessoais + ' com dados pessoais ficaram de fora' : '') + '.']); }
      if (aprende) estado.mem.aprenderPergunta(t, docs);
      return r;
    } catch (e) {
      // Quem apertou "Parar" não quer resposta nenhuma (nem a da base offline).
      if (o.sinal && o.sinal.aborted) return { tipo: 'erro', texto: 'Interrompido.' };
      // Limite de perguntas: a norma offline não resolve e o motivo importa (é só esperar).
      if (e && e.status === 429) return { tipo: 'erro', texto: e.motivo || 'Muitas perguntas seguidas. Aguarde um minuto.', limite: true };
      // Cota do dia esgotada: o app para de insistir na IA e responde pela base de normas (abaixo), dizendo quando a IA volta.
      if (e && e.cota) {
        pausarIA(e.aviso);
        if (comImagem) return { tipo: 'erro', texto: 'Não consegui ler a imagem: ' + quandoVoltaIA(), semIA: true };
      } else if (e && !e.status) {
        // Sem status = o pedido não chegou (rede caiu, sinal fraco, tempo esgotado): pausa curta e responde pelo que há no aparelho.
        pausarPorRede();
        if (comImagem) return { tipo: 'erro', texto: 'Não consegui ler a imagem: ' + quandoVoltaIA(), semIA: true };
      }
      // Foto que não foi lida: um trecho de norma no lugar dela não responderia o que a pessoa quis saber.
      if (comImagem) return { tipo: 'erro', texto: (e && e.motivo) || 'Não consegui ler a imagem agora. Tente de novo em instantes.' };
      motivo = (e && e.motivo) || '';
      /* senão, cai para a base offline */
    }
  }

  // Cota do dia esgotada: a resposta diz quando a IA volta e marca o resultado (semIA) para o app poder mostrar uma faixa.
  const semIAMotivo = motivoSemIA();
  const pausada = !!semIAMotivo;
  const extraCota = pausada ? { semIA: true, motivoSemIA: semIAMotivo, cotaEsgotada: semIAMotivo === 'cota', renova: semIAMotivo === 'cota' ? estado.pausaIA.renova : 0 } : {};

  // Sem IA, cumprimento e pedido de ajuste não têm o que responder da base de normas (um trecho de norma no lugar de "mais curto" confundiria).
  if (modo === 'saudacao') {
    // Cumprimento, agradecimento, confirmação e despedida têm resposta pronta no aparelho (shared/saudacao-local.mjs): não precisa de IA nem de rede.
    const sd = respostaDeSaudacao(t, idiomaDoPedido(t, hist).resposta);
    if (sd) return Object.assign({ tipo: 'saudacao', texto: sd.texto, fontes: [], avisos: [], local: true, motivo: motivo }, extraCota);
  }
  if (modo === 'saudacao' || modo === 'refinamento' || modo === 'continuar' || modo === 'porque' || modo === 'contestacao') {
    if (pausada) {
      const dica = 'A base de normas, os cálculos, as datas, as rotas, o PDF e a revisão de ortografia continuam funcionando sem a IA.';
      return Object.assign({ tipo: 'sem_resposta', motivo: motivo, texto: modo === 'saudacao' ? 'Oi! ' + quandoVoltaIA() + ' ' + dica + ' Pergunte pelo assunto.' : (modo === 'refinamento' ? 'Não consegui ajustar a resposta agora (preciso da IA). ' : 'Para isso preciso da IA. ') + quandoVoltaIA() + ' Enquanto isso, pergunte pelo assunto que eu mostro o que a base de normas diz.' }, extraCota);
    }
    return { tipo: 'sem_resposta', texto: modo === 'saudacao' ? 'Oi! Estou sem a IA agora, mas a base de normas continua disponível: pergunte pelo assunto.' : modo === 'refinamento' ? 'Não consegui ajustar a resposta agora. Tente de novo em instantes ou copie o texto e edite à mão.' : 'Não consegui retomar a resposta anterior agora (preciso da IA para isso). Tente de novo em instantes ou pergunte pelo assunto, que a base de normas continua disponível.', motivo: motivo };
  }

  // Sem IA: primeiro a resposta que a própria pessoa aprovou antes (se combina), depois o trecho da norma.
  const aprovada = estado.mem.aprovadaPara(t);
  if (aprovada) {
    estado.mem.aprenderPergunta(t, aprovada.d);
    const ra = respostaAprovada(aprovada, t);
    if (pausada) { Object.assign(ra, extraCota); ra.avisos = (ra.avisos || []).concat([quandoVoltaIA()]); }
    return ra;
  }
  // Resposta recente da IA para a mesma pergunta (sem 👍): melhor que um trecho solto, mas marcada como anterior e possivelmente desatualizada.
  const recente = estado.mem.recentePara(t);
  if (recente) {
    estado.mem.aprenderPergunta(t, recente.d);
    let quando = '';
    try { quando = ' de ' + new Date(recente.ts).toLocaleDateString('pt-BR'); } catch (e) { /* sem data */ }
    const rr = { tipo: 'ia', texto: recente.r, fontes: recente.f, sugestoes: [], acoes: [], geradoPorIA: true, deMemoria: true, pergunta: t, docs: recente.d,
      avisos: ['Resposta anterior da IA' + quando + ' para esta mesma pergunta, mostrada porque a IA não está disponível agora. Pode estar desatualizada: confira a norma antes de usar em atendimento.'] };
    if (pausada) { Object.assign(rr, extraCota); rr.avisos.push(quandoVoltaIA()); }
    return rr;
  }
  // Matemática sem IA (cota esgotada ou sem internet): resolve no aparelho o que está escrito em símbolos (equação, matriz, sistema, complexos,
  // derivada...) e, quando não dá, entrega o roteiro de fórmulas do assunto em vez de um trecho de norma que não tem nada a ver.
  if (pedidoDeMatematica(t)) {
    const mt = respostaDeMatematicaLocal(t);
    if (mt) {
      const rm = { tipo: 'matematica', texto: mt.texto, itens: mt.itens, resolvida: mt.resolvida, parcial: !!mt.parcial, topicos: mt.topicos, fontes: [], avisos: mt.avisos.slice(), pergunta: t, docs: [] };
      if (pausada) { Object.assign(rm, extraCota); rm.avisos.push(quandoVoltaIA()); }
      return rm;
    }
  }
  // Sem IA, com palavra errada ou busca fraca: lê as palavras pelo dicionário ("perdi" -> perder, "criansas" -> crianças) e procura de novo.
  // Só troca o resultado se o novo tiver aderência; a pergunta guardada continua sendo a que a pessoa escreveu.
  let lida = t, avisoLeitura = [];
  if ((modo === 'normal' || modo === 'consulta' || modo === 'seguimento') && estado.indice && idiomaDoPedido(t, []).resposta === 'pt') {
    const lex = await carregarLexico();
    const e = lex ? lex.entender(t) : null;
    // palavra escrita errada não ajuda a busca, mesmo quando ela "acha" algo; sem erro, só tenta de novo se o resultado foi fraco
    if (e && (e.correcoes.length || (e.termos.length && !temAderencia(achados)))) {
      const corrigida = e.correcoes.length ? e.frase : t;
      let coloquial = '';
      try { coloquial = consultaLocal(corrigida, hist, null); } catch (err) { coloquial = ''; }
      const consulta = [consultaDoPedido(corrigida, hist, modo), paraBusca(corrigida), e.termos.join(' '), coloquial].join(' ').replace(/\s+/g, ' ').trim();
      const novos = buscarFontes(estado.indice, consulta, { k: trechosParaOPedido(modo, corrigida, K_PADRAO), preferir: estado.mem.preferencias(), modo: modo });
      if (temAderencia(novos)) {
        achados = novos; docs = docsDosAchados(novos);
        if (e.correcoes.length) { lida = corrigida; avisoLeitura = ['Entendi ' + e.correcoes.map(function (c) { return '“' + c.de + '” como “' + c.para + '”'; }).join(', ') + '.']; }
      }
    }
  }
  // Respostas locais que o Worker também dá sem IA (shared/resposta-local.mjs): contagem por bairro, dado de Boa Vista, pergunta frequente de política
  // (Bolsa Família, CadÚnico) e definição de sigla. Sem IA, valem mais que o trecho solto da norma.
  const rl = respostaLocalDoAparelho(lida, achados, modo);
  if (rl) {
    const rr = { tipo: 'norma', local: true, texto: rl.texto, fontes: rl.fontes, avisos: avisoLeitura.concat(rl.avisos), pergunta: t, docs: docs };
    if (pausada) { Object.assign(rr, extraCota); rr.avisos = rr.avisos.concat([quandoVoltaIA()]); }
    estado.mem.aprenderPergunta(t, docs);
    return rr;
  }
  // Sem IA, só mostra trechos quando algum tem aderência real à pergunta: trecho de norma sem relação ("capital de Roraima", "o que você faz") enganaria mais do que ajuda.
  // "quais os prazos?" sem nada antes: pergunta de quê, em vez de mostrar um prazo qualquer.
  if (soAtributo(t) && !hist.some(function (h) { return h && h.papel === 'usuario' && !ehMarcaDeHistorico(h.texto) && !ehSaudacao(h.texto); })) {
    return Object.assign({ tipo: 'sem_resposta', motivo: motivo, texto: 'De qual assunto ou serviço? Diga o nome junto (por exemplo, "prazo do recurso do Bolsa Família" ou "endereço do CREAS").' }, extraCota);
  }
  let daBusca = achados, perguntaBusca = lida;
  const reescrita = modo === 'seguimento' && estado.indice ? consultaReescrita(t, hist) : '';
  if (reescrita) {
    const outros = buscarFontes(estado.indice, reescrita, { k: trechosParaOPedido('normal', reescrita, K_PADRAO), preferir: estado.mem.preferencias(), modo: 'normal' });
    if (outros.some(function (a) { return a.aderencia !== 'baixa'; })) { daBusca = outros; perguntaBusca = reescrita; }
  }
  daBusca = daBusca.filter(function (a) { return serveSemIA(a, perguntaBusca); });
  if (daBusca.length) {
    const rn = pausada ? respostaDasNormasSemIA(daBusca, perguntaBusca) : respostaDasNormas(daBusca, perguntaBusca);
    rn.pergunta = t; rn.docs = docs;
    if (avisoLeitura.length) rn.avisos = avisoLeitura.concat(rn.avisos || []);
    estado.mem.aprenderPergunta(t, docs);
    return rn;
  }
  if (aprende) lacunaRegistrar(t, 'sem_resposta', []);
  if (pausada) {
    return Object.assign({
      tipo: 'sem_resposta', motivo: motivo,
      texto: quandoVoltaIA() + ' Não achei isso na base de normas. Tente com outras palavras ou volte quando a IA estiver disponível; cálculos, datas, rotas, PDF e revisão de ortografia seguem funcionando.'
    }, extraCota);
  }
  return {
    tipo: 'sem_resposta',
    texto: iaLigada()
      ? 'Não consegui responder agora e não encontrei isso na base de normas. Tente de novo em instantes.' + (motivo ? ' (' + motivo + ')' : '')
      : 'Sem internet ou sem IA ligada, e não encontrei isso na base de normas.',
    motivo: motivo
  };
}

// Trecho mostrado sem IA precisa responder de verdade: palavra solta em comum não basta, e endereço só aparece para quem perguntou de lugar.
const DOCS_DE_LUGAR = /^(?:mapa-|argo-enderecos)/;
const RE_PEDE_LUGAR = /\b(?:onde|endereco|enderecos|telefone|contato|horario|bairro|rua|avenida|av|fica|ficam|perto|mapa|escola|escolas|unidade|unidades|cras|creas|ubs|caps|hospital|posto|abrigo|conselho|delegacia|quantos|quantas)\b/;
function serveSemIA(a, pergunta) {
  if (a.aderencia === 'baixa') return false;
  if (DOCS_DE_LUGAR.test(String(a.trecho.doc || '')) && !RE_PEDE_LUGAR.test(normalizar(pergunta))) return false;
  return a.exata || a.pista || a.aderencia === 'alta' || !(a.coberturaIdf < 0.7);
}

function temAderencia(achados) { return achados.some(function (a) { return a.aderencia !== 'baixa'; }); }
function docsDosAchados(achados) { return achados.map(function (a) { return a.trecho.doc; }).filter(function (d, i, l) { return d && l.indexOf(d) === i; }); }

// Boa Vista no aparelho. Devolve o resultado do chat (tipo 'norma', boaVista: true) ou null (a pergunta segue o fluxo normal, até a IA).
// O que o app anfitrião passou (pontos, lugares, bairros, ruas e as fichas públicas escolhidas para esta pergunta) entra junto com o que o Paulus já traz.
function tratarBoaVista(t, o) {
  if (idiomaDoPedido(t, []).resposta !== 'pt') return null;
  let b = null;
  const ctxBV = () => ({ base: estado.base, extras: { pontos: o.pontos || estado.pontos, lugares: o.lugares || estado.lugares, bairros: o.bairros || estado.bairros, ruas: o.ruas || estado.ruas, fichas: fichasPublicas(t, o.aba, o.fichas) } });
  let falado = expandirAbreviacoes(t);
  // "e o CREAS?" depois de perguntar por um bairro: continua no mesmo bairro.
  const outro = /^e\s+(?:o|a)\s+(cras|creas|ubs)\s*\??$/i.exec(falado.trim());
  if (outro && estado.ultimoBairro) falado = 'qual o ' + outro[1].toUpperCase() + ' do ' + estado.ultimoBairro + '?';
  try {
    const ubs = outro && estado.ultimoBairro && /ubs/i.test(outro[1]) ? respostaDeSaudeMentalTerritorio('UBS do ' + estado.ultimoBairro) : null;
    b = ubs ? { texto: ubs.texto, tipoBoaVista: 'bairro', bairro: estado.ultimoBairro, fontes: [] } : respostaDeBoaVista(falado, ctxBV());
  } catch (e) { b = null; }
  const pedaco = ehSeguimento(t);
  // "e o horário?" logo depois de uma resposta de Boa Vista: junta com a pergunta anterior (só pergunta curta, e só se a anterior foi daqui)
  if (!b && pedaco && estado.ultimoBV && t.split(' ').length <= 6 && /^(?:e|qual|quais|onde)\b/i.test(falado)) {
    try { b = respostaDeBoaVista(estado.ultimoBV.replace(/\b(?:qual|quais|o|a|os|as|e|endere[cç]o|telefone|hor[aá]rio|contato|onde fica|servi[cç]os?|de|do|da)\b/gi, ' ').replace(/\s+/g, ' ').trim() + ' ' + falado, ctxBV()); } catch (e) { b = null; }
  }
  if (!b) return null;
  if (b.bairro) estado.ultimoBairro = b.bairro;
  estado.ultimaLocal = { pergunta: falado, texto: b.texto };
  if (!pedaco || !estado.ultimoBV) estado.ultimoBV = falado;
  if (!Array.isArray(o.historico)) {
    estado.historico.push({ papel: 'usuario', texto: t }, { papel: 'paulus', texto: b.texto });
    estado.historico = estado.historico.slice(-cfg.maxHistorico * 4);
  }
  estado.mem.aprenderPergunta(t, []);
  return { tipo: 'norma', local: true, boaVista: true, tipoBoaVista: b.tipoBoaVista, texto: b.texto, fontes: b.fontes || [], avisos: b.avisos || [], extrativa: !!b.extrativa, frases: b.frases, pergunta: t, docs: [] };
}

// Resposta local da base, sem IA: só português, só pergunta simples (sem caso concreto, conta ou assunto sensível). Devolve { texto, fontes, avisos } ou null.
function respostaLocalDoAparelho(t, achados, modo) {
  if (modo !== 'normal' && modo !== 'consulta') return null;
  if (idiomaDoPedido(t, []).resposta !== 'pt') return null;
  if (/\b(?:posso|devo|meu|minha|meus|minhas|nosso|nossa|dele|dela|caso|situacao)\b/.test(normalizar(t))) return null;
  try {
    const mr = respostaDeMapaRR(t);
    if (mr) return { texto: mr.texto, fontes: mr.fontes || [], avisos: ['Calculado pelo Paulus a partir do contorno simplificado dos municípios (IBGE): aproximado.'] };
    const c = respostaDeContagem(t);
    if (c) return { texto: c.texto, fontes: c.fontes || [], avisos: ['Dado do diretório de Boa Vista do Paulus, que pode estar desatualizado ou incompleto: confirme antes de usar em atendimento.'] };
    const un = respostaDeUnidade(t);
    if (un) return { texto: un.texto, fontes: un.fontes || [], avisos: ['Dado do diretório de Boa Vista do Paulus, que pode estar desatualizado ou incompleto: confirme antes de encaminhar alguém.'] };
    const base = estado.base;
    const d = respostaDeFatoBoaVista(t, base) || respostaDePolitica(t, base) || respostaDaBase(t, achados, { analise: false, partes: 0, sobreSi: false, rota: false });
    if (!d) return null;
    return { texto: d.texto, fontes: d.escolhidos.map(function (a) { return fonteDe(a.trecho, a); }),
      avisos: ['Trecho da base de normas do Paulus, mostrado sem IA. Confira o texto oficial vigente.'] };
  } catch (e) { return null; }
}

// Consulta SÓ a base de normas, no aparelho: sem IA, sem rede, sem ação/busca do app.
// Para apps que têm o próprio fluxo e só querem a norma quando não há IA (ex.: Argo, offline).
// Devolve o mesmo formato de perguntar() com tipo 'norma', ou null se nada na base sustenta a pergunta.
// Consulta da base de normas: a de sempre; se ela ficar fraca, tenta de novo com a fala do dia a dia traduzida em termos da norma
// (shared/interpretacao-local.mjs). Só acrescenta palavras, nunca troca o que a pessoa escreveu; sem IA e sem rede.
function buscarComInterpretacao(t, hist, modo) {
  const dito = semRodeios(expandirAbreviacoes(t));
  const base = (consultaDoPedido(dito, hist, modo) + ' ' + paraBusca(dito)).trim();
  const opcoes = { k: trechosParaOPedido(modo, t, K_PADRAO), preferir: estado.mem.preferencias(), modo: modo };
  const achados = buscarFontes(estado.indice, base, opcoes);
  if (achados.length && achados.some(function (a) { return a.aderencia !== 'baixa'; })) return achados;
  if (modo !== 'normal' && modo !== 'seguimento') return achados;
  let extra = '';
  try { extra = consultaLocal(t, hist, null); } catch (e) { extra = ''; }
  if (!extra) return achados;
  const novos = buscarFontes(estado.indice, (base + ' ' + extra).trim(), opcoes);
  return novos.some(function (a) { return a.aderencia !== 'baixa'; }) || !achados.length ? novos : achados;
}

// Dado pessoal na pergunta → null (a norma não depende de identificar ninguém).
// opcoes.historico: conversa do app ({papel:'usuario'|..., texto}); sem ela usa a do Paulus.
async function consultarNormas(texto, opcoes) {
  const o = opcoes || {};
  const t = String(texto == null ? '' : texto).replace(/\s+/g, ' ').trim().slice(0, cfg.maxPergunta);
  if (!t || temDadoPessoal(t)) return null;
  if (estado.iniciarBase) estado.iniciarBase();
  await estado.pronto;
  if (!estado.indice) return null;
  const hist = Array.isArray(o.historico) ? o.historico : estado.historico;
  const modo = classificarPedido(t, hist);
  if (modo === 'saudacao') return null;
  const achados = buscarComInterpretacao(t, hist, modo);
  return achados.length ? respostaDasNormas(achados, t) : null;
}

// IA do mapa 3D (worker/mapa-ia.mjs): devolve { acoes, resposta, sugestoes } ou null. Nada é executado aqui: o mapa valida as ações antes de rodar.
// Texto com dado pessoal ou sinal de crise nunca sai por este caminho.
async function consultarMapa(pergunta, mapa, historico, sinal) {
  const t = String(pergunta || '').trim().slice(0, 600);
  if (!t || !cfg.endpoint || !iaLigada() || iaPausada() || temDadoPessoal(t) || detectarCrise(t)) return null;
  const hist = (Array.isArray(historico) ? historico : []).slice(-8).filter(function (h) { return h && h.texto && !temDadoPessoal(String(h.texto)); })
    .map(function (h) { return { papel: h.papel, texto: String(h.texto).slice(0, 300) }; });
  const r = await pedidoAuxiliar('', { modo: 'mapa', app: cfg.app || 'paulus', pergunta: t, historico: hist, mapa: mapa }, { signal: sinal });
  const j = await r.json();
  return j && j.mapa && Array.isArray(j.mapa.acoes) ? j.mapa : null;
}

// instrucoes.definir('geral' ou o app, texto): como a pessoa quer as respostas.
const instrucoes = {
  definir: function (onde, texto) { return !!estado.instrucoes && estado.instrucoes.definir(onde, texto); },
  ler: function (onde) { return estado.instrucoes ? estado.instrucoes.ler(onde) : ''; }
};
// Comandos "/" e botões rápidos do app atual (client/comandos.mjs).
const comandos = {
  listar: function (texto) { return cmdListar(cfg.app, texto); },
  montar: function (o) { return cmdMontar(Object.assign({ app: cfg.app }, o)); }
};
// Leitor: pergunta sobre o arquivo aberto, respondida pela IA só com os trechos dele. Sem os atalhos locais do chat e sem entrar no histórico da conversa;
// o socorro e o filtro de dado pessoal continuam valendo sobre a pergunta, e os trechos passam pela mesma limpeza de documento anexado.
async function perguntarSobreTexto(pergunta, documento, opcoes) {
  const o = opcoes || {};
  const t = String(pergunta == null ? '' : pergunta).replace(/\s+/g, ' ').trim().slice(0, 1000);
  if (!t) return { tipo: 'erro', texto: 'Escreva uma pergunta.' };
  const crise = detectarCrise(t);
  if (crise) return crise;
  if (temDadoPessoal(t)) return { tipo: 'bloqueio', texto: AVISO_PESSOAL };
  if (!iaLigada() || iaPausada()) return { tipo: 'erro', texto: 'A IA não está disponível agora (sem internet, sem login ou com a cota do dia esgotada).' };
  try {
    const r = await pedirIA(t + ' (Responda pelo documento anexado, explique o porquê e cite a página. Se o texto não disser, avise.)',
      { documento: documento, fichas: [], historico: Array.isArray(o.historico) ? o.historico : [] });
    retomarIA();
    return r;
  } catch (e) {
    if (e && e.cota) pausarIA(e.aviso);
    return { tipo: 'erro', texto: (e && e.motivo) || 'A IA não respondeu agora. Tente de novo em instantes.' };
  }
}

// Frases da base que DEFINEM o termo ("X é …", "entende-se por X") e, quando é sigla, o nome por extenso. Aceita o termo digitado sem acento.
function definicoesNaBase(termo) {
  const acentos = { a: '[aáàâã]', e: '[eéê]', i: '[ií]', o: '[oóôõ]', u: '[uúü]', c: '[cç]' };
  const alvo = normalizar(termo).split(' ').filter(Boolean).map(function (p) {
    return (p.length > 4 ? p.replace(/s$/, '') : p).replace(/[^a-z0-9]/g, '').replace(/[aeiouc]/g, function (l) { return acentos[l]; }) + 's?';
  }).join('[\\s-]+');
  if (alvo.length < 3) return [];
  const define = new RegExp('(?:^|[.!?;:\\n]\\s*)(?:(?:o|a|os|as|um|uma)\\s+)?' + alvo + '(?:\\s*\\([^)\\n]{1,60}\\))?\\s+(?:é|são|significa[m]?|consiste[m]?|refere[m]?-se|diz respeito|corresponde[m]?|designa[m]?)(?![\\p{L}])|(?:entende-se por|define-se(?: como)?|chama(?:m)?-se(?: de)?)\\s+(?:(?:o|a|um|uma)\\s+)?' + alvo + '(?![\\p{L}])', 'iu');
  const sigla = /^\p{L}{2,8}$/u.test(termo) ? new RegExp('((?:\\p{Lu}[\\p{L}-]*(?:\\s+(?:de|da|do|das|dos|e|em|à|ao|a|para|com))*\\s+){2,9})\\(\\s*' + alvo + '\\s*\\)', 'u') : null;
  const siglaQualquer = sigla ? new RegExp(sigla.source, 'iu') : null;
  const saida = [];
  let extenso = '';
  for (const x of estado.base) {
    const texto = String(x.texto || '');
    if (siglaQualquer && !extenso && siglaQualquer.test(texto)) {
      // o nome por extenso começa em maiúscula: a regra sem distinção de caixa só serve para achar o parêntese
      const m = new RegExp(sigla.source.replace(alvo, termo.toUpperCase()), 'u').exec(texto) || new RegExp(sigla.source.replace(alvo, termo.charAt(0).toUpperCase() + termo.slice(1).toLowerCase()), 'u').exec(texto);
      if (m) extenso = m[1].trim().replace(/^(?:[OA]s?|Um|Uma|No|Na|Do|Da) /, '');
    }
    if (saida.length < 2) {
      const m = define.exec(texto);
      if (m) {
        const inicio = m.index + (/^[.!?;:\n]/.test(m[0]) ? 1 : 0);
        let corte = texto.slice(inicio, inicio + 420).replace(/\*\*|^#+ /gm, '').trim();
        const fim = corte.search(/[.!?](?:\s|$)/);
        corte = fim > 30 ? corte.slice(0, fim + 1) : corte.replace(/\s\S*$/, '') + '…';
        if (corte.length >= 30) saida.push({ titulo: String(x.titulo || ''), referencia: String(x.referencia || x.norma || ''), texto: corte });
      }
    }
    if (saida.length >= 2 && (!sigla || extenso)) break;
  }
  if (extenso) saida.unshift({ titulo: 'nome por extenso encontrado na base', referencia: '', texto: termo.toUpperCase() + ': ' + extenso });
  return saida;
}

// Significado de um termo na base do aparelho (mascote do leitor): roteiro de psicologia e trechos da base que citam o termo. Sem IA; nada sai do aparelho.
async function consultarBase(termo) {
  const t = String(termo || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!t) return { psicologia: '', trechos: [] };
  if (estado.iniciarBase) estado.iniciarBase();
  if (estado.pronto) await estado.pronto;
  const psi = pslResponder('o que é ' + t);
  // só vale o trecho que traz todas as palavras do termo: a busca por aproximação não serve para explicar uma palavra
  const palavras = normalizar(t).split(' ').filter(function (p) { return p.length > 2 && !/^(das|dos|uma|com|por|para)$/.test(p); });
  if (!palavras.length) palavras.push(normalizar(t));
  const cita = function (s) { const n = ' ' + normalizar(s) + ' '; return palavras.every(function (p) { return n.indexOf(' ' + (p.length > 4 ? p.replace(/s$/, '') : p + ' ')) >= 0; }); };
  const trechos = definicoesNaBase(t);
  buscarFontes(estado.indice, t, { k: 8 }).forEach(function (r) {
    const x = r.trecho;
    if (trechos.length >= 3 || /^Diretório de endereços/i.test(x.titulo) || !cita(x.titulo + ' ' + x.texto)) return;
    const frases = String(x.texto).replace(/\*\*|^#+ /gm, '').split(/(?<=[.!?])\s+|\n+/);
    const i = Math.max(0, frases.findIndex(cita));
    let corte = frases.slice(i, i + 2).join(' ').trim();
    if (corte.length > 360) corte = corte.slice(0, 357).replace(/\s\S*$/, '') + '…';
    if (trechos.some(function (y) { return y.texto.indexOf(corte.slice(0, 60)) >= 0; })) return;
    trechos.push({ titulo: String(x.titulo || ''), referencia: String(x.referencia || x.norma || ''), texto: corte });
  });
  return { glossario: glossarioAchar(t), psicologia: psi && psi.tipo === 'psicologia' && psi.texto ? String(psi.texto) : '', trechos: trechos };
}

const Paulus = { consultarBase: consultarBase, comandos: comandos, instrucoes: instrucoes, init, perguntar, perguntarSobreTexto, vigenciaTexto,
  // Boa Vista no aparelho (v0.101.0): responder(texto, { extras }) -> { texto, fontes, avisos, tipoBoaVista } ou null; resumo() -> o que o Paulus sabe da cidade (contagens).
  boaVista: { responder: function (texto, opcoes) { const o = opcoes || {}; return respostaDeBoaVista(String(texto || ''), { base: estado.base, extras: o.extras || {} }); }, resumo: function (opcoes) { return bvResumoDoQueSei({ base: estado.base, extras: (opcoes || {}).extras || {} }); } },
  mapa: { consultar: consultarMapa },
  // Cota da IA (v0.25.0): estado() -> { pausada, renova, renovaEm } para o app mostrar "IA em pausa até 20:00"; retomar() força testar a IA de novo (ex.: botão "tentar agora").
  ia: { estado: estadoDaIA, retomar: retomarIA, aoMudar: aoMudarIA, pendentes: pendentesIA, refazerPendentes: refazerPendentes },
  rota: { ler: lerPedidoDeRota, responder: respostaDeRota },
  // Matemática no aparelho, sem IA (v0.28.0): resolver(texto) -> { texto, itens, resolvida, parcial, topicos, avisos } ou null
  matematica: { responder: respostaDeMatematicaLocal },
  // Psicometria/estatística no aparelho, sem IA: ler(csv) -> tabela ou null; responder(texto, tabela) -> { texto, analise, avisos } ou null
  psicometria: { ler: psiLerTabela, responder: function (t, tb) { return relRespostaDoPedido(t, tb) || cinRespostaDoPedido(t, tb) || afcRespostaDoPedido(t, tb) || spss2RespostaDoPedido(t, tb) || spssRespostaDoPedido(t, tb) || estRespostaDoPedido(t, tb) || psiRespostaDoPedido(t, tb); } },
  // Gráficos no aparelho, sem IA ou rede; devolve SVG exportável.
  grafico: { chat: { ler: graficoChatLer, preparar: graficoChatPreparar, mesclar: graficoChatMesclar, responder: graficoChatResponder, comando: graficoChatComando, perfil: graficoChatPerfil, panorama: graficoChatPanorama, resumoTexto: graficoChatResumoTexto }, compreensao: graficoCompreensaoResponder, comoLer: graficoComoLer, responder: graficoResponder, svg: graficoSVG, mais: graficoMaisResponder, maisSvg: graficoMaisSVG, extra: graficoExtraResponder, extraSvg: graficoExtraSVG, novos: graficoNovosResponder, novosSvg: graficoNovosSVG, titulo: graficoTituloPersonalizado, menu: graficoMenuResponder, limpar: tabelaLimpar, desenhar: graficoDesenhar, abas: tabelaEscolherAba, cadastro: function (d) { return rmaExpandir(cadastroExpandir(d)); }, rma: rmaExpandir, rmaAba: rmaAbaPorTema, cadastroAba: cadastroAbaPorTema, cadastroResumo: function (d) { return d && d.rma ? rmaResumoTexto(d) : cadastroResumoTexto(d); } },
  consulta: { responder: consultaResponder },
  // Busca por pessoa e por curso nas planilhas do CAS e da Repercussão (aba Buscar dos Gráficos), sem IA e sem rede: indexar(fontes) -> índice; comando(ind, texto); ficha(ind, chave); curso(ind, chave)
  cadastroBusca: { chat: buscaChatResponderIndice, baixarPedido: buscaChatBaixarPedido, indexar: ccIndexar, pessoas: ccBuscarPessoas, cursos: ccBuscarCursos, campo: ccBuscarCampo, comando: ccComando, ficha: ccFicha, fichaAoa: ccFichaAoa, fichaTexto: ccFichaTexto, curso: ccCurso, cursoAbas: ccCursoAbas, cursoTexto: ccCursoTexto, resumoTexto: ccResumoTexto, fichaPdf: ccFichaPdf, cursoPdf: ccCursoPdf, listaPdf: ccListaPdf, listaAbas: ccListaAbas },
  // Tabela agrupada no aparelho: agrupar(texto, csv) -> { tipo:'tabela', texto, csv, csvNome, tabela } ou null
  tabela: { agrupar: agruparResponder, criar: tabelaCriarResponder, ehPedidoCriar: tabelaCriarEhPedido },
  // Modelos 3D didáticos (v0.20.0; mapa de Roraima v0.21.0): ler(texto) -> pedido ou null; responder(texto) -> resultado ou null; catalogo; url(modelo); baixar(modelo)
  modelos: { ler: lerPedidoDeModelo, responder: respostaDeModelo, catalogo: MODELOS_3D, url: function (m) { return urlDoModelo(m, cfg.modelosUrl); }, baixar: modeloBaixar },
  // Desenho no aparelho: responder(texto) -> { tipo:'desenho', svg, spec, texto } ou null; svg(spec) e doBloco(textoJson) -> { svg, w, h, titulo, descricao } ou null; ler(texto) -> spec ou null
  desenho: { responder: desenhoResponder, svg: desenhoSVG, doBloco: desenhoDeBloco, ler: desenhoLerPedido, tipos: DESENHO_TIPOS, temas: DESENHO_TEMAS },
  qr: { ler: lerPedidoDeQr, responder: respostaDeQr, links: qrExtrairLinks, gerar: qrGerar, arquivo: qrArquivo, capacidade: function (n, v) { return qrCapacidadeBytes(n || 'M', v); } },
  // Geografia no aparelho (v0.16.0): responder(texto, { pontos, lugares, bairros, ruas, aparelho }) -> resultado ou null; coordenadas/formatar/endereco/perto/distancia/gpx/kml para o app usar direto.
  territorioCT: { responder: respostaDeTerritorioCT, lista: territoriosCT },
  distritosPoliciais: { responder: respostaDeDistritoPolicial, lista: distritosPoliciais },
  saudeMentalTerritorio: { responder: respostaDeSaudeMentalTerritorio, dados: territoriosSaudeMental },
  equipeCras: { responder: respostaDeEquipeCras, dados: equipeCrasCristiana },
  geo: { responder: respostaDeGeo, tipo: geoTipoDePedido, coordenadas: geoLerCoordenadas, formatar: geoFormatarCoordenadas, endereco: geoNormalizarEndereco, montarEndereco: geoMontarEndereco, perto: function (centro, opcoes, o) { return geoPerto(centro, geoFontes(opcoes || {}), o); }, distanciaKm: geoDistanciaKm, links: geoLinksDeRota, gpx: geoParaGpx, kml: geoParaKml },
  // PDF no aparelho (v0.14.0): ler(texto, { temArquivo }) -> pedido ou null; responder(texto, arquivos) -> resultado; editar(operacoes, arquivos); baixar(arquivo)
  pdf: { mais: { ler: lerPedidoPdfMais, executar: function (pedido, arquivos) { return pdfLerArquivos(arquivos).then(async function (l) { const PDFLib = await pdfCarregarLib(); let pdfjs = null; try { pdfjs = await pdfCarregarJs(); } catch (e) { pdfjs = null; } const deps = { PDFLib: PDFLib, pdfjs: pdfjs }; if (pdfjs && l[0] && typeof document !== 'undefined') deps.renderizar = pdfRenderizador(pdfjs, l[0].bytes); if (deps.renderizar) await pdfLigarOcr(deps, l[0].bytes, pedido); return executarPdfMais(pedido, l, deps); }); } }, removerSenha: pdfRemoverSenha, pedeRemoverSenha: function (texto, o) { try { const c = lerPedidoDeCentral(String(texto || ''), { temArquivo: !!(o && o.temArquivo) }); return !!(c && (c.etapas || []).some(function (e) { return e.ferramenta === 'Unlock'; })); } catch (e) { return false; } }, central: lerPedidoDeCentral, centralInstrucao: instrucaoDeCentral, centralTexto: textoDeCentral, ler: lerPedidoDePdf, responder: function (t, arquivos, opc) { return pdfLerArquivos(arquivos).then(function (l) { const pedido = lerPedidoDePdf(t, { temArquivo: l.length > 0 }); if (pedido && pedido.operacoes.some(function (op) { return op.op === 'proteger'; })) return respostaDePdf(t, l, Object.assign({ protegerLocal: cfg.pdfProtegerLocal }, opc || {})); return (l.length ? pdfCarregarLib() : Promise.resolve(null)).then(function (PDFLib) { return respostaDePdf(t, l, Object.assign({ PDFLib: PDFLib, converterImagem: pdfImagemParaPng }, opc || {})); }); }); }, editar: pdfEditarNoAparelho, proteger: pdfProteger, baixar: pdfBaixar, blob: pdfBlob, paginas: resolverPaginasPdf, lista: listaPaginasPdf,
    // Central de PDF do console (v0.50.0): ehComando(texto), grupos, ferramentas, ferramenta(id), sugestoes(info), info(arquivos), campos(arquivos) (campos do formulário do 1º PDF), miniaturas(arquivos) (v0.50.0), executar(id, valores, arquivos, info)
    centralLocal: { buscar: buscarNaCentral, tarjaTecla: tarjaPorTecla, ehComando: ehComandoCentralPdf, paginas: lerPaginasDaCentral, grupos: CENTRAL_PDF_GRUPOS, ferramentas: CENTRAL_PDF_FERRAMENTAS, ferramenta: ferramentaDaCentral, sugestoes: sugestoesDaCentral, campos: pdfCentralCampos, info: pdfCentralInfo, miniaturas: pdfCentralMiniaturas, executar: pdfCentralExecutar } }, visitas: { ordenar: ordenarVisitas, analisar: analisarEnderecoVisita, explicacao: EXPLICACAO_VISITAS, comSugestao: ordenarComSugestao, ruas: ruasDasVisitas, aprender: aprenderVizinhanca, vizinhancaVazia: vizinhancaVazia, resumoVizinhanca: resumoVizinhanca, explicar: explicacaoDaOrdem }, consultarNormas, registrarAcao, registrarSiteLivre, registrarBusca, avaliar, sugestoesPessoais, memoria, sobreMim: function (t) { return estado.sobreMim.responder(t); }, limpar, skin, iaLigada, voz: vozDoServidor,
  // Texto para a voz (v0.23.0): texto(bruto) limpa Markdown, fontes, links e símbolos; dividir(texto) -> trechos curtos; resumir(bruto) -> primeiras frases + "O restante está na tela."
  fala: { texto: falaTexto, dividir: falaDividir, resumir: falaResumir, trechos: falaTrechos, aprender: falaAprender, dicionario: falaDicionario },
  web: { pesquisar: pesquisarWeb, lerPagina: lerPaginaWeb, baixarPdf: baixarPdfPublico },
  investigacao: { iniciar: iniciarInvestigacao, estado: estadoInvestigacao },
  anotarTroca,
  vozIA: { transcrever: transcreverAudio },
  rotinas: { criarGestor: createRoutineManager, armazenamentoLocal: createLocalStorageAdapter },
  temDadoPessoal, detectarCrise, revisao: { revisar: revisarTexto, responder: respostaDeRevisao },
  ortografia: { extra: ORT_EXTRA, palavras: ortPalavras, agrupar: ortAgrupar, aplicar: ortAplicar, escolhasSeguras: ortEscolhasSeguras, resumo: ortResumo }, versao: '0.171.0',
  // Memória da conversa inteira (estado, resumo do que já foi perguntado e regra do esclarecimento), para os apps usarem do mesmo jeito.
  conversa: { sanearEstado, mesclarEstado, estadoComoTexto, deveEsclarecer, compactarHistorico, soPerguntou },
  // Para apps com cérebro próprio (Argo): reconhece "continue", "tem certeza?" e "de onde tirou isso?" ANTES de reescrever a pergunta,
  // porque esses pedidos só funcionam com as palavras da pessoa. Devolve 'continuar' | 'contestacao' | 'porque' | '' (sem resposta anterior no histórico, sempre '').
  pedido: { sobreResposta: pedidoSobreResposta } };

export default Paulus;
