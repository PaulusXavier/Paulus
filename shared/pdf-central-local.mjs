// Central de PDF do console do Paulus: catálogo das ferramentas que rodam NO APARELHO e a tradução de cada botão em operação de PDF.
//
// Lógica pura (sem DOM, sem rede, sem IA): o PDF nunca passa por aqui. Quem executa são as oficinas que já existem:
//   via 'mais'   -> shared/pdf-mais.mjs  (ler texto, OCR, tarja real, comprimir, buscar, conferir, páginas em branco...)
//   via 'editar' -> shared/pdf.mjs       (juntar, dividir, extrair, remover, girar, numerar, marca d'água, formulário...)
//   via 'senha'  -> proteção AES-256 (o painel pede a senha em campos locais; ela nunca entra em texto de pedido)
//   via 'senha-abrir' -> Remover senha (o painel pede a senha de abrir num campo local; cópia sem senha por removerSenhaPdfLocal, em shared/pdf.mjs)
//
// Diferença para shared/pdf-central.mjs: aquele arquivo lê pedidos em português e aponta para a Central de PDF do Argo SUAS.
// Este monta a Central DENTRO do Paulus ("central de pdf" + anexo = botões do que dá para fazer aqui).
//
//   ehComandoCentralPdf(texto)            -> true se a pessoa só pediu para abrir a Central ("central de pdf", "/central")
//   CENTRAL_PDF_GRUPOS, CENTRAL_PDF_FERRAMENTAS -> o catálogo (o painel desenha os botões a partir dele)
//   ferramentaDaCentral(id)               -> ferramenta do catálogo ou null
//   montarPedidoCentral(id, valores, ctx) -> { via:'mais', pedido } | { via:'editar', operacoes } | { via:'senha' } | { via:'senha-abrir' } | { via:'zip-senha' } | { erro }
//        ctx = { total (páginas do 1º PDF), nArquivos, nPdfs, nWords (arquivos Word .docx anexados; só Word → PDF usa) }
//   lerPaginasDaCentral(texto, total)     -> { spec, todas } | { erro }   ("2, 5, 7-9", "2 a 4", "última", "pares")
//   sugestoesDaCentral(info)              -> [{ id, motivo }]  o que vale a pena fazer neste arquivo
//        info = { paginas, comTexto, campos, nPdfs, nArquivos, temAutor, bytes }
//
// Sem lookbehind e sem BigInt de propósito (Safari/iOS antigos).

function cpNorm(s) {
  var t = String(s == null ? '' : s).toLowerCase();
  try { t = t.normalize('NFD').replace(/[̀-ͯ]/g, ''); } catch (e) { /* sem normalize */ }
  return t.replace(/[–—−]/g, '-').replace(/[^a-z0-9/\s-]/g, ' ').replace(/\s+/g, ' ').trim();
}

// ---------------------------------------------------------------- comando
var CP_ANTES = { paulus: 1, por: 1, favor: 1, abrir: 1, abra: 1, abre: 1, ir: 1, va: 1, vai: 1, ver: 1, mostrar: 1, mostre: 1, mostra: 1, entrar: 1, entre: 1, quero: 1, preciso: 1, usar: 1, use: 1, iniciar: 1, inicie: 1, ligar: 1, ligue: 1, a: 1, o: 1, na: 1, no: 1, minha: 1, nossa: 1, para: 1, pra: 1, em: 1, de: 1, da: 1, do: 1, uma: 1 };
var CP_DEPOIS = { aqui: 1, agora: 1, local: 1, do: 1, no: 1, paulus: 1, por: 1, favor: 1, pra: 1, mim: 1, para: 1, comigo: 1 };

export function ehComandoCentralPdf(texto) {
  var cru = String(texto == null ? '' : texto);
  if (!cru.trim() || cru.length > 80) return false;
  var n = cpNorm(cru);
  if (/^\/(?:central|centralpdf|central-pdf|cpdf)$/.test(n)) return true;
  if (/^(?:como|o que|oque|qual|quais|por que|porque|quando|onde|quem|existe|ha)\b/.test(n) || /\?\s*$/.test(cru.trim())) return false;
  var t = n.split(' ');
  var i = t.indexOf('central');
  if (i < 0 || t.length > 9) return false;
  var j = i + 1;
  if (t[j] === 'de') j++;
  if (t[j] !== 'pdf' && t[j] !== 'pdfs') return false;
  for (var a = 0; a < i; a++) if (!CP_ANTES[t[a]]) return false;
  for (var b = j + 1; b < t.length; b++) if (!CP_DEPOIS[t[b]]) return false;
  return true;
}

// ---------------------------------------------------------------- páginas escritas pela pessoa
function cpPonto(s) {
  var m;
  if (/^(?:ultima|fim)$/.test(s)) return 0;
  if (/^penultima$/.test(s)) return -1;
  if (/^(?:primeira|inicio)$/.test(s)) return 1;
  if ((m = /^(?:pagina |pag |p )?(\d{1,5})$/.exec(s))) return Number(m[1]);
  return null;
}

// "2, 5, 7-9" | "2 a 4" | "2 e 5" | "última" | "pares" | "ímpares" | "todas". Vazio = erro (quem chama decide se vazio vale como "todas").
// relativo = vale para vários PDFs: "última" fica em aberto (0 = última, -1 = penúltima) e cada arquivo resolve com o próprio total.
export function lerPaginasDaCentral(texto, total, relativo) {
  var n = cpNorm(String(texto == null ? '' : texto).replace(/[,;]/g, ' e '));   // cpNorm apaga pontuação: vírgula e ponto e vírgula viram "e" antes
  if (!n) return { erro: 'Diga quais páginas (por exemplo: 2, 5 e 7 a 9).' };
  if (/^(?:todas?|tudo|todo o arquivo)(?: as paginas)?$/.test(n)) return { spec: null, todas: true };
  if (/^(?:so )?(?:as )?(?:paginas )?pares?$/.test(n)) return { spec: { itens: [], filtro: 'par', todas: false }, todas: false };
  if (/^(?:so )?(?:as )?(?:paginas )?impares?$/.test(n)) return { spec: { itens: [], filtro: 'impar', todas: false }, todas: false };
  n = n.replace(/^(?:as |a )?(?:paginas?|pags?)\s+/, '');
  var partes = n.split(/\s+e\s+/).filter(Boolean), itens = [];
  for (var i = 0; i < partes.length; i++) {
    var p = partes[i].replace(/^(?:da|de|a|ate a)\s+/, ''), m = /^(.+?)\s*(?:-|\ba\b|\bate\b)\s*(.+)$/.exec(p), de, ate;
    if (m) { de = cpPonto(m[1].trim()); ate = cpPonto(m[2].trim().replace(/^(?:a |ate )/, '')); }
    else { de = cpPonto(p); ate = de; }
    if (de === null || ate === null) return { erro: 'Não entendi "' + partes[i] + '". Escreva assim: 2, 5 e 7 a 9 (ou "última", "pares").' };
    if (!relativo && (de <= 0 || ate <= 0)) {   // última (0) e penúltima (-1) dependem do total
      if (!total) return { erro: 'Para "última", anexe o PDF primeiro.' };
      if (de <= 0) de = total + de;
      if (ate <= 0) ate = total + ate;
      if (de < 1 || ate < 1) return { erro: 'Essa página não existe neste arquivo.' };
    }
    if (!relativo && total && ((de > total) || (ate > total))) return { erro: 'O arquivo tem ' + total + (total === 1 ? ' página.' : ' páginas.') + ' A página ' + Math.max(de, ate) + ' não existe.' };
    itens.push({ de: de, ate: ate });
  }
  if (!itens.length) return { erro: 'Diga quais páginas (por exemplo: 2, 5 e 7 a 9).' };
  return { spec: { itens: itens, filtro: '', todas: false }, todas: false };
}

// ---------------------------------------------------------------- catálogo
export const CENTRAL_PDF_GRUPOS = [
  { id: 'organizar', rotulo: 'Organizar páginas' },
  { id: 'marcar', rotulo: 'Numerar e marcar' },
  { id: 'tamanho', rotulo: 'Tamanho e formato' },
  { id: 'ler', rotulo: 'Ler e buscar' },
  { id: 'privacidade', rotulo: 'Privacidade' },
  { id: 'converter', rotulo: 'Converter e OCR' },
  { id: 'formulario', rotulo: 'Formulários' },
  { id: 'comparar', rotulo: 'Dois arquivos' }
];

var PAG = { nome: 'paginas', rotulo: 'Páginas', tipo: 'paginas', ajuda: 'Ex.: 2, 5 e 7 a 9 · última · pares', padrao: '' };
var PAG_TODAS = { nome: 'paginas', rotulo: 'Páginas (vazio = todas)', tipo: 'paginas', vazioTodas: true, ajuda: 'Ex.: 1 a 3 · última · pares', padrao: '' };
var POS_BATES = { nome: 'pos', rotulo: 'Posição', tipo: 'opcao', padrao: 'inf-dir', opcoes: [
  ['inf-dir', 'Rodapé, direita'], ['inf-centro', 'Rodapé, centro'], ['inf-esq', 'Rodapé, esquerda'], ['sup-dir', 'Topo, direita'], ['sup-centro', 'Topo, centro'], ['sup-esq', 'Topo, esquerda']] };
var POS = { nome: 'pos', rotulo: 'Posição', tipo: 'opcao', padrao: 'inf-centro', opcoes: [
  ['inf-centro', 'Rodapé, centro'], ['inf-dir', 'Rodapé, direita'], ['inf-esq', 'Rodapé, esquerda'],
  ['sup-centro', 'Topo, centro'], ['sup-dir', 'Topo, direita'], ['sup-esq', 'Topo, esquerda'], ['meio-centro', 'Meio da página']] };

var POS_IMG = { nome: 'pos', rotulo: 'Posição', tipo: 'opcao', padrao: 'inf-dir', opcoes: POS.opcoes.slice(0) };
var PAG_IMG = { nome: 'paginas', rotulo: 'Páginas (vazio = última)', tipo: 'paginas', vazioTodas: true, ajuda: 'Ex.: 1 · 1 a 3 · todas · pares', padrao: '' };

// precisa: 'um' (1 PDF; se vierem vários usa o 1º) | 'varios' (2 ou mais) | 'dois' (exatamente 2) | 'um-ou-mais' (cada PDF é editado) | 'nenhum' (não usa arquivo)
// dinamico: 'organizar' = miniaturas das páginas (reordenar, girar, remover; valores.organizar = { paginas: [{ orig, graus }] } na ordem final, sem as removidas)
//            'tarja' = desenhar retângulos sobre a página (valores.tarja = { areas: [{ pagina, x, y, w, h }] }, frações 0..1)
//            'formulario' = a tela lê os campos do PDF e monta o preenchimento (valores.formulario = { nomeDoCampo: texto | true | false })
export const CENTRAL_PDF_FERRAMENTAS = [
  // ---- Organizar
  { id: 'juntar', grupo: 'organizar', rotulo: 'Unir PDFs', via: 'editar', precisa: 'varios', descricao: 'Junta os arquivos anexados, na ordem em que foram anexados (PDF e foto).', campos: [] },
  { id: 'dividir', grupo: 'organizar', rotulo: 'Dividir', via: 'editar', precisa: 'um-ou-mais', descricao: 'Parte o arquivo em vários.', campos: [
    { nome: 'modo', rotulo: 'Como dividir', tipo: 'opcao', padrao: 'cada', opcoes: [['cada', 'A cada N páginas'], ['partes', 'Em N partes iguais'], ['apos', 'Depois da página N'], ['faixas', 'Por faixas (1-3, 4-6)']] },
    { nome: 'valor', rotulo: 'N (ou faixas)', tipo: 'texto', ajuda: 'Número, ou faixas como 1-3, 4-6', padrao: '' }] },
  { id: 'extrair', grupo: 'organizar', rotulo: 'Extrair páginas', via: 'editar', precisa: 'um-ou-mais', descricao: 'Cria um PDF só com as páginas escolhidas.', campos: [PAG] },
  { id: 'remover', grupo: 'organizar', rotulo: 'Remover páginas', via: 'editar', precisa: 'um-ou-mais', descricao: 'Tira as páginas escolhidas.', campos: [PAG] },
  { id: 'girar', grupo: 'organizar', rotulo: 'Girar páginas', via: 'editar', precisa: 'um-ou-mais', descricao: 'Gira as páginas escolhidas.', campos: [PAG_TODAS,
    { nome: 'graus', rotulo: 'Giro', tipo: 'opcao', padrao: '90', opcoes: [['90', '90° para a direita'], ['270', '90° para a esquerda'], ['180', '180°']] }] },
  { id: 'inverter', grupo: 'organizar', rotulo: 'Inverter a ordem', via: 'editar', precisa: 'um-ou-mais', descricao: 'A última página vira a primeira.', campos: [] },
  { id: 'mover', grupo: 'organizar', rotulo: 'Mover uma página', via: 'editar', precisa: 'um', descricao: 'Leva uma página para o início, o fim ou perto de outra.', campos: [
    { nome: 'pagina', rotulo: 'Qual página', tipo: 'numero', padrao: '' },
    { nome: 'destino', rotulo: 'Para onde', tipo: 'opcao', padrao: 'inicio', opcoes: [['inicio', 'Para o início'], ['fim', 'Para o fim'], ['antes', 'Antes da página…'], ['depois', 'Depois da página…']] },
    { nome: 'ref', rotulo: 'Página de referência (antes/depois)', tipo: 'numero', padrao: '' }] },
  { id: 'organizar', grupo: 'organizar', rotulo: 'Organizar com miniaturas', via: 'editar', precisa: 'um', dinamico: 'organizar', descricao: 'Veja as páginas em miniatura e mude a ordem, gire ou tire páginas clicando.', campos: [] },
  { id: 'inserirBranca', grupo: 'organizar', rotulo: 'Inserir páginas em branco', via: 'mais', precisa: 'um', descricao: 'Coloca folhas em branco no início, no fim ou perto de uma página.', campos: [
    { nome: 'quantas', rotulo: 'Quantas', tipo: 'numero', padrao: '1' },
    { nome: 'onde', rotulo: 'Onde', tipo: 'opcao', padrao: 'fim', opcoes: [['fim', 'No fim'], ['inicio', 'No início'], ['antes', 'Antes da página…'], ['depois', 'Depois da página…']] },
    { nome: 'pagina', rotulo: 'Página (antes/depois)', tipo: 'numero', padrao: '' }] },
  { id: 'duplicadas', grupo: 'organizar', rotulo: 'Remover páginas repetidas', via: 'mais', precisa: 'um', descricao: 'Tira páginas com o mesmo texto de outra.', campos: [] },
  { id: 'brancas', grupo: 'organizar', rotulo: 'Remover páginas em branco', via: 'mais', precisa: 'um', descricao: 'Detecta e tira folhas sem nada impresso.', campos: [] },
  { id: 'dividirBrancas', grupo: 'organizar', rotulo: 'Dividir nas folhas em branco', via: 'mais', precisa: 'um', descricao: 'Usa a folha em branco como separador de uma pilha digitalizada.', campos: [] },
  { id: 'meio', grupo: 'organizar', rotulo: 'Dividir cada página ao meio', via: 'mais', precisa: 'um', descricao: 'Para digitalização de duas páginas por folha (livro aberto): cada folha vira duas páginas, na ordem de leitura.', campos: [
    { nome: 'direcao', rotulo: 'Corte', tipo: 'opcao', padrao: 'auto', opcoes: [['auto', 'Automático (folha deitada: esquerda e direita)'], ['vertical', 'Esquerda e direita'], ['horizontal', 'Cima e baixo']] }] },
  { id: 'paginasTermo', grupo: 'organizar', rotulo: 'Páginas que contêm uma palavra', via: 'mais', precisa: 'um', descricao: 'Extrai ou remove as páginas em que a palavra aparece.', campos: [
    { nome: 'termos', rotulo: 'Palavra ou frase', tipo: 'termos', ajuda: 'Separe várias com vírgula', padrao: '' },
    { nome: 'modo', rotulo: 'O que fazer', tipo: 'opcao', padrao: 'extrair', opcoes: [['extrair', 'Extrair essas páginas'], ['remover', 'Remover essas páginas']] }] },

  { id: 'dividirMarcadores', grupo: 'organizar', rotulo: 'Dividir pelos marcadores', via: 'mais', precisa: 'um', descricao: 'Um arquivo para cada título principal do índice do PDF.', campos: [] },
  { id: 'unirIndice', grupo: 'organizar', rotulo: 'Unir com índice', via: 'mais', precisa: 'varios', descricao: 'Junta os PDFs com uma folha de índice clicável e marcadores, pelo nome de cada arquivo. Para anexos de processo e prestação de contas.', campos: [
    { nome: 'titulo', rotulo: 'Título da folha de índice', tipo: 'texto', padrao: 'Índice' },
    { nome: 'numerar', rotulo: 'Numerar as páginas', tipo: 'opcao', padrao: 'sim', opcoes: [['sim', 'Sim'], ['nao', 'Não']] }] },

  // ---- Numerar e marcar
  { id: 'carimbo', grupo: 'marcar', rotulo: 'Carimbo', via: 'mais', precisa: 'um', descricao: 'Cópia, confidencial, sigiloso, recebido, confere com o original… com nome, cargo, data e linha de assinatura.', campos: [
    { nome: 'modelo', rotulo: 'Carimbo', tipo: 'opcao', padrao: 'CONFIDENCIAL', opcoes: [['CÓPIA', 'Cópia'], ['CONFIDENCIAL', 'Confidencial'], ['SIGILOSO', 'Sigiloso'], ['URGENTE', 'Urgente'], ['RASCUNHO', 'Rascunho'], ['RECEBIDO', 'Recebido'], ['CONFERE COM O ORIGINAL', 'Confere com o original'], ['outro', 'Outro texto (abaixo)']] },
    { nome: 'outro', rotulo: 'Outro texto', tipo: 'texto', padrao: '' },
    { nome: 'nome', rotulo: 'Nome (opcional)', tipo: 'texto', padrao: '' },
    { nome: 'cargo', rotulo: 'Cargo ou registro (opcional)', tipo: 'texto', padrao: '' },
    { nome: 'extras', rotulo: 'Incluir', tipo: 'marcas', padrao: ['data'], opcoes: [['data', 'Data de hoje'], ['assinatura', 'Linha de assinatura']] },
    { nome: 'cor', rotulo: 'Cor', tipo: 'opcao', padrao: 'vermelho', opcoes: [['vermelho', 'Vermelho'], ['azul', 'Azul'], ['preto', 'Preto']] },
    { nome: 'pos', rotulo: 'Posição', tipo: 'opcao', padrao: 'sup-dir', opcoes: [['sup-dir', 'Topo, direita'], ['sup-esq', 'Topo, esquerda'], ['sup-centro', 'Topo, centro'], ['inf-dir', 'Rodapé, direita'], ['inf-esq', 'Rodapé, esquerda'], ['inf-centro', 'Rodapé, centro'], ['meio-centro', 'Meio da página']] },
    { nome: 'onde', rotulo: 'Em quais páginas', tipo: 'opcao', padrao: 'todas', opcoes: [['todas', 'Todas'], ['primeira', 'Só na primeira'], ['ultima', 'Só na última']] }] },
  { id: 'cabecalho', grupo: 'marcar', rotulo: 'Cabeçalho e rodapé', via: 'mais', precisa: 'um', descricao: 'Nome do órgão, setor, endereço ou numeração no alto e embaixo de cada página.', campos: [
    { nome: 'cabecalho', rotulo: 'Cabeçalho', tipo: 'texto', ajuda: 'Separe as linhas com ; (ponto e vírgula)', padrao: '' },
    { nome: 'rodape', rotulo: 'Rodapé', tipo: 'texto', ajuda: 'Vale {n}, {total} e {data}. Ex.: Página {n} de {total}', padrao: '' },
    { nome: 'alinhar', rotulo: 'Alinhamento', tipo: 'opcao', padrao: 'centro', opcoes: [['centro', 'Centro'], ['esq', 'Esquerda'], ['dir', 'Direita']] },
    { nome: 'extras', rotulo: 'Opções', tipo: 'marcas', padrao: ['espaco'], opcoes: [['espaco', 'Encolher a página para abrir espaço'], ['pular', 'Não colocar na primeira página']] }] },
  { id: 'margem', grupo: 'tamanho', rotulo: 'Margem para furar ou encadernar', via: 'mais', precisa: 'um', descricao: 'Abre espaço de um lado para pasta, espiral ou grampo, sem cortar o texto.', campos: [
    { nome: 'mm', rotulo: 'Margem extra (mm)', tipo: 'numero', padrao: '15' },
    { nome: 'lado', rotulo: 'Lado', tipo: 'opcao', padrao: 'esquerda', opcoes: [['esquerda', 'Esquerda'], ['topo', 'Alto']] },
    { nome: 'fv', rotulo: 'Impressão', tipo: 'opcao', padrao: 'simples', opcoes: [['simples', 'Só frente'], ['fv', 'Frente e verso (alterna o lado)']] }] },
  { id: 'livreto', grupo: 'tamanho', rotulo: 'Montar livreto', via: 'mais', precisa: 'um', descricao: 'Reordena as páginas, duas por folha A4, para imprimir frente e verso, dobrar e grampear (cartilhas e folders).', campos: [] },
  { id: 'numerar', grupo: 'marcar', rotulo: 'Numerar páginas', via: 'editar', precisa: 'um-ou-mais', descricao: 'Escreve o número da página.', campos: [PAG_TODAS, POS,
    { nome: 'formato', rotulo: 'Formato', tipo: 'opcao', padrao: 'Página {n} de {total}', opcoes: [['Página {n} de {total}', 'Página 1 de 10'], ['{n}', '1'], ['{n}/{total}', '1/10']] }] },
  { id: 'marca', grupo: 'marcar', rotulo: "Marca d'água", via: 'editar', precisa: 'um-ou-mais', descricao: 'Texto claro na diagonal (CÓPIA, RASCUNHO...).', campos: [PAG_TODAS,
    { nome: 'texto', rotulo: 'Texto', tipo: 'texto', padrao: 'CÓPIA' }] },
  { id: 'texto', grupo: 'marcar', rotulo: 'Escrever um texto na página', via: 'editar', precisa: 'um-ou-mais', descricao: 'Escreve uma frase (visto, data, aviso) na posição escolhida.', campos: [PAG_TODAS, POS,
    { nome: 'texto', rotulo: 'Texto', tipo: 'texto', padrao: '' }] },
  { id: 'imagem', grupo: 'marcar', rotulo: 'Colocar imagem ou assinatura', via: 'editar', precisa: 'um-ou-mais', descricao: 'Põe uma foto, logo, carimbo ou assinatura escaneada (JPG ou PNG) na página. Anexe o PDF e a imagem juntos. É só uma imagem: não tem a validade de assinatura digital.', campos: [PAG_IMG, POS_IMG,
    { nome: 'largura', rotulo: 'Tamanho', tipo: 'opcao', padrao: '130', opcoes: [['70', 'Pequeno'], ['130', 'Médio'], ['220', 'Grande']] }] },
  { id: 'metadados', grupo: 'marcar', rotulo: 'Título, autor e assunto', via: 'editar', precisa: 'um-ou-mais', descricao: 'Muda os dados do arquivo (preencha só o que quer mudar).', campos: [
    { nome: 'titulo', rotulo: 'Título', tipo: 'texto', padrao: '' }, { nome: 'autor', rotulo: 'Autor', tipo: 'texto', padrao: '' }, { nome: 'assunto', rotulo: 'Assunto', tipo: 'texto', padrao: '' }] },
  { id: 'bates', grupo: 'marcar', rotulo: 'Numeração Bates (protocolo)', via: 'mais', precisa: 'um', descricao: 'Põe um código com prefixo e zeros em toda página (PROC-000001, PROC-000002...). Bom para processos e prestação de contas.', campos: [
    { nome: 'prefixo', rotulo: 'Prefixo (opcional)', tipo: 'texto', ajuda: 'Ex.: PROC-2026-', padrao: '' },
    { nome: 'inicio', rotulo: 'Começa em', tipo: 'numero', padrao: '1' },
    { nome: 'digitos', rotulo: 'Dígitos (com zeros)', tipo: 'numero', padrao: '6' },
    POS_BATES] },
  { id: 'timbre', grupo: 'marcar', rotulo: 'Aplicar papel timbrado', via: 'mais', precisa: 'dois', descricao: 'Usa a 1ª página do primeiro PDF como timbre de todas as páginas do segundo. Anexe primeiro o papel timbrado e depois o documento.', campos: [
    { nome: 'lugar', rotulo: 'Timbre', tipo: 'opcao', padrao: 'baixo', opcoes: [['baixo', 'Por baixo do texto (fundo)'], ['cima', 'Por cima do texto']] },
    { nome: 'onde', rotulo: 'Em quais páginas', tipo: 'opcao', padrao: 'todas', opcoes: [['todas', 'Todas'], ['primeira', 'Só na primeira']] }] },
  { id: 'marcadoresCriar', grupo: 'marcar', rotulo: 'Criar marcadores (índice do PDF)', via: 'mais', precisa: 'um', descricao: 'Monta o painel de índice do leitor de PDF. Automático usa os títulos em letra maior; ou escreva você mesmo.', campos: [
    { nome: 'modo', rotulo: 'Como criar', tipo: 'opcao', padrao: 'auto', opcoes: [['auto', 'Automático (títulos em letra maior)'], ['manual', 'Eu escrevo os títulos']] },
    { nome: 'itens', rotulo: 'Títulos e páginas (só no modo manual)', tipo: 'texto', ajuda: 'Separe com ponto e vírgula: Introdução 1; Capítulo 1: 3; Anexos 10', padrao: '' }] },
  { id: 'destacar', grupo: 'marcar', rotulo: 'Destacar palavras', via: 'mais', precisa: 'um', descricao: 'Passa marca-texto amarelo nas palavras que você escolher.', campos: [
    { nome: 'termos', rotulo: 'Palavras', tipo: 'termos', ajuda: 'Separe várias com vírgula', padrao: '' }] },

  // ---- Tamanho e formato
  { id: 'comprimir', grupo: 'tamanho', rotulo: 'Reduzir tamanho', via: 'mais', precisa: 'um', descricao: 'Deixa o arquivo mais leve para enviar.', campos: [
    { nome: 'nivel', rotulo: 'Nível', tipo: 'opcao', padrao: 'texto', opcoes: [['texto', 'Mantém o texto copiável'], ['imagem', 'Bem menor (páginas viram imagem)']] },
    { nome: 'alvo', rotulo: 'Tamanho-alvo em MB (opcional)', tipo: 'numero', padrao: '', ajuda: 'Ex.: 2. Em "páginas viram imagem", testa qualidades em sequência e fica com a melhor que cabe. Em "mantém o texto", só limpa o arquivo e avisa se não coube.' }] },
  { id: 'dividirTamanho', grupo: 'tamanho', rotulo: 'Dividir por tamanho', via: 'mais', precisa: 'um', descricao: 'Parte em arquivos de até N MB (para limite de e-mail ou sistema).', campos: [
    { nome: 'mb', rotulo: 'Até quantos MB', tipo: 'numero', padrao: '5' }] },
  { id: 'recortar', grupo: 'tamanho', rotulo: 'Recortar margens', via: 'mais', precisa: 'um', descricao: 'Tira a borda em branco das páginas.', campos: [
    { nome: 'mm', rotulo: 'Margem a deixar (mm)', tipo: 'numero', padrao: '10' }] },
  { id: 'a4', grupo: 'tamanho', rotulo: 'Ajustar para A4', via: 'mais', precisa: 'um', descricao: 'Põe todas as páginas no tamanho A4.', campos: [] },
  { id: 'porfolha', grupo: 'tamanho', rotulo: 'Várias páginas por folha', via: 'mais', precisa: 'um', descricao: 'Economiza papel ao imprimir.', campos: [
    { nome: 'quantas', rotulo: 'Páginas por folha', tipo: 'opcao', padrao: '2', opcoes: [['2', '2'], ['4', '4'], ['6', '6'], ['9', '9']] }] },

  // ---- Ler e buscar
  { id: 'texto-extrair', grupo: 'ler', rotulo: 'Extrair o texto', via: 'mais', precisa: 'um', descricao: 'Copia o texto do PDF para um arquivo .txt.', campos: [] },
  { id: 'buscar', grupo: 'ler', rotulo: 'Buscar uma palavra', via: 'mais', precisa: 'um', descricao: 'Diz em quais páginas ela aparece.', campos: [
    { nome: 'termo', rotulo: 'Palavra ou frase', tipo: 'texto', padrao: '' }] },
  { id: 'trechos', grupo: 'ler', rotulo: 'Trechos sobre um assunto', via: 'mais', precisa: 'um', descricao: 'Mostra as frases que citam o termo.', campos: [
    { nome: 'termo', rotulo: 'Assunto', tipo: 'texto', padrao: '' }] },
  { id: 'resumo', grupo: 'ler', rotulo: 'Resumo do documento', via: 'mais', precisa: 'um', descricao: 'Pontos principais tirados do próprio texto (sem IA).', campos: [
    { nome: 'quantas', rotulo: 'Quantas frases', tipo: 'numero', padrao: '6' }] },
  { id: 'dados', grupo: 'ler', rotulo: 'Levantar dados (CPF, NIS, datas...)', via: 'mais', precisa: 'um', descricao: 'Lista os dados do tipo escolhido e as páginas onde estão.', campos: [
    { nome: 'quais', rotulo: 'Quais dados', tipo: 'marcas', padrao: ['cpf', 'nis', 'telefone', 'email'], opcoes: [['cpf', 'CPF'], ['cnpj', 'CNPJ'], ['nis', 'NIS/NIT'], ['email', 'E-mail'], ['telefone', 'Telefone'], ['data', 'Datas'], ['valor', 'Valores']] }] },
  { id: 'contar', grupo: 'ler', rotulo: 'Contar palavras', via: 'mais', precisa: 'um', descricao: 'Palavras, caracteres e páginas.', campos: [] },
  { id: 'links', grupo: 'ler', rotulo: 'Listar links', via: 'mais', precisa: 'um', descricao: 'Endereços de internet que estão no arquivo.', campos: [] },
  { id: 'tabela', grupo: 'ler', rotulo: 'Tabela para planilha (CSV)', via: 'mais', precisa: 'um', descricao: 'Tenta montar uma tabela com o texto alinhado em colunas.', campos: [] },
  { id: 'marcadores', grupo: 'ler', rotulo: 'Índice (marcadores)', via: 'mais', precisa: 'um', descricao: 'Mostra os marcadores do PDF, se houver.', campos: [] },
  { id: 'inspecionar', grupo: 'ler', rotulo: 'Informações do arquivo', via: 'mais', precisa: 'um', descricao: 'Páginas, texto selecionável, formulário, autor e tamanho.', campos: [] },
  { id: 'conferir', grupo: 'ler', rotulo: 'Conferir antes de enviar', via: 'mais', precisa: 'um', descricao: 'Procura dado sensível, dado oculto e problemas antes de você mandar o arquivo.', campos: [] },
  { id: 'acessibilidade', grupo: 'ler', rotulo: 'Verificar acessibilidade', via: 'mais', precisa: 'um', descricao: 'Diz se leitores de tela conseguem ler o arquivo.', campos: [] },
  { id: 'reparar', grupo: 'ler', rotulo: 'Reparar PDF danificado', via: 'mais', precisa: 'um', descricao: 'Tenta recuperar um PDF que não abre ou abre com erro: gera uma cópia nova com as páginas que der para salvar. O original não é alterado.', campos: [] },

  // ---- Privacidade
  { id: 'senha', grupo: 'privacidade', rotulo: 'Proteger com senha', via: 'senha', precisa: 'um-ou-mais', descricao: 'AES-256 neste aparelho. A senha é digitada em campo local e não pode ser recuperada.', campos: [] },
  { id: 'zipSenha', grupo: 'privacidade', rotulo: 'ZIP com senha', via: 'zip-senha', precisa: 'um-ou-mais', descricao: 'Junta os arquivos escolhidos (PDF, fotos ou Word) num ZIP com senha AES-256. Para abrir, use 7-Zip, WinRAR ou ZArchiver. Os nomes dos arquivos aparecem sem a senha.', campos: [] },
  { id: 'semsenha', grupo: 'privacidade', rotulo: 'Remover senha', via: 'senha-abrir', precisa: 'um-ou-mais', descricao: 'Gera uma cópia que abre sem senha. Você precisa saber a senha de abrir, digitada em campo local. Cada página vira imagem com texto invisível; perde formulários e links.', campos: [] },
  { id: 'tarjar', grupo: 'privacidade', rotulo: 'Tarjar dados', via: 'mais', precisa: 'um', descricao: 'Cobre de preto e apaga o texto de baixo (a página vira imagem). Confira o resultado.', campos: [
    { nome: 'padroes', rotulo: 'O que tarjar', tipo: 'marcas', padrao: ['cpf', 'telefone'], opcoes: [['cpf', 'CPF'], ['cnpj', 'CNPJ'], ['nis', 'NIS/NIT'], ['email', 'E-mail'], ['telefone', 'Telefone'], ['nascimento', 'Datas']] },
    { nome: 'termos', rotulo: 'Palavras (ex.: nomes)', tipo: 'termos', ajuda: 'Separe com vírgula', padrao: '' }] },
  { id: 'tarjarManual', grupo: 'privacidade', rotulo: 'Tarjar desenhando', via: 'mais', precisa: 'um', dinamico: 'tarja', descricao: 'Arraste sobre a página para cobrir de preto assinatura, foto, nome escrito à mão ou qualquer trecho. A página vira imagem.', campos: [] },
  { id: 'limparmeta', grupo: 'privacidade', rotulo: 'Limpar dados ocultos', via: 'editar', precisa: 'um-ou-mais', descricao: 'Apaga autor, título e programa que gerou o arquivo.', campos: [] },
  { id: 'anotacoes', grupo: 'privacidade', rotulo: 'Remover comentários e anotações', via: 'mais', precisa: 'um', descricao: 'Tira balões, destaques e notas deixados no arquivo.', campos: [] },
  { id: 'anexos', grupo: 'privacidade', rotulo: 'Arquivos embutidos', via: 'mais', precisa: 'um', descricao: 'Extrai arquivos que estão escondidos dentro do PDF.', campos: [] },

  // ---- Converter e OCR
  { id: 'ocr', grupo: 'converter', rotulo: 'OCR (tornar pesquisável)', via: 'mais', precisa: 'um', descricao: 'Reconhece o texto de páginas escaneadas no aparelho. Confira letras e números.', campos: [] },
  { id: 'limparScan', grupo: 'converter', rotulo: 'Limpar digitalização', via: 'mais', precisa: 'um', descricao: 'Tira o fundo acinzentado ou amarelado de páginas escaneadas ou fotografadas e reforça o texto.', campos: [
    { nome: 'modo', rotulo: 'Resultado', tipo: 'opcao', padrao: 'cinza', opcoes: [['cinza', 'Tons de cinza (indicado)'], ['pb', 'Preto e branco (mais leve)'], ['clarear', 'Manter as cores']] }] },
  { id: 'imagens', grupo: 'converter', rotulo: 'PDF → imagens', via: 'mais', precisa: 'um', descricao: 'Cada página vira uma imagem.', campos: [
    { nome: 'formato', rotulo: 'Formato', tipo: 'opcao', padrao: 'jpeg', opcoes: [['jpeg', 'JPG (menor)'], ['png', 'PNG (mais nítido)']] }] },
  { id: 'fotos', grupo: 'converter', rotulo: 'Fotos → PDF', via: 'editar', precisa: 'um-ou-mais', descricao: 'Transforma as fotos anexadas (JPG ou PNG) em um único PDF, uma foto por página, na ordem em que foram anexadas.', campos: [
    { nome: 'tamanho', rotulo: 'Tamanho da página', tipo: 'opcao', padrao: 'a4', opcoes: [['a4', 'A4 (com margem)'], ['foto', 'Do tamanho da foto']] }] },
  { id: 'imagensDentro', grupo: 'converter', rotulo: 'Extrair as fotos do PDF', via: 'mais', precisa: 'um', descricao: 'Tira as imagens que estão dentro do arquivo.', campos: [] },

  { id: 'pdfWord', grupo: 'converter', rotulo: 'PDF → Word', via: 'mais', precisa: 'um', descricao: 'Gera um .docx editável com o texto do PDF (títulos, recuos e colunas reconstruídos pela posição). As imagens JPEG vão no fim do texto de cada página; desenhos e linhas de tabela não vêm junto. Em PDF escaneado, usa OCR. Confira o resultado.', campos: [] },
  { id: 'wordPdf', grupo: 'converter', rotulo: 'Word → PDF', via: 'mais', precisa: 'um', descricao: 'Anexe um arquivo Word (.docx) e receba um PDF: texto, negrito, listas, tabelas e imagens PNG/JPG. A fonte vira Helvetica e a paginação pode mudar. Confira o resultado.', campos: [] },

  { id: 'textoPdf', grupo: 'converter', rotulo: 'Texto → PDF', via: 'mais', precisa: 'nenhum', descricao: 'Escreva ou cole um texto e receba um PDF em A4, com letra simples. Não precisa de arquivo.', campos: [
    { nome: 'titulo', rotulo: 'Nome do arquivo', tipo: 'texto', padrao: 'texto' },
    { nome: 'texto', rotulo: 'Texto', tipo: 'area', ajuda: 'Cole aqui. Letras com acento valem; símbolos fora do alfabeto latino viram "?".', padrao: '' }] },

  // ---- Formulários
  { id: 'preencher', grupo: 'formulario', rotulo: 'Preencher o formulário', via: 'editar', precisa: 'um', dinamico: 'formulario', descricao: 'Mostra os campos do PDF para você preencher aqui mesmo (texto, caixas de marcar e listas). Campo de texto em branco não muda o que já está no arquivo.', campos: [
    { nome: 'achatar', rotulo: 'Depois de preencher', tipo: 'opcao', padrao: 'nao', opcoes: [['nao', 'Deixar editável'], ['sim', 'Travar (não muda mais)']] }] },
  { id: 'campos', grupo: 'formulario', rotulo: 'Listar campos do formulário', via: 'editar', precisa: 'um', descricao: 'Mostra os campos preenchíveis e seus nomes.', campos: [] },
  { id: 'achatar', grupo: 'formulario', rotulo: 'Travar o formulário', via: 'editar', precisa: 'um-ou-mais', descricao: 'O que foi preenchido vira parte da página e não muda mais.', campos: [] },
  { id: 'camposCsv', grupo: 'formulario', rotulo: 'Campos preenchidos → planilha', via: 'mais', precisa: 'um-ou-mais', descricao: 'Junta os campos de vários formulários numa tabela CSV.', campos: [] },

  // ---- Dois arquivos
  { id: 'comparar', grupo: 'comparar', rotulo: 'Comparar dois PDFs', via: 'mais', precisa: 'dois', descricao: 'Mostra o que mudou do primeiro para o segundo.', campos: [] },
  { id: 'intercalar', grupo: 'comparar', rotulo: 'Intercalar frente e verso', via: 'mais', precisa: 'dois', descricao: 'Primeiro anexe a frente, depois o verso (digitalização em duas passadas).', campos: [
    { nome: 'versoInvertido', rotulo: 'Verso em ordem invertida', tipo: 'opcao', padrao: 'nao', opcoes: [['nao', 'Não'], ['sim', 'Sim (veio de trás para frente)']] }] }
];

var CP_POR_ID = {};
CENTRAL_PDF_FERRAMENTAS.forEach(function (f) { CP_POR_ID[f.id] = f; });
export function ferramentaDaCentral(id) { return CP_POR_ID[id] || null; }

// ---------------------------------------------------------------- montagem do pedido
function cpTexto(v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); }
function cpHoje() { var d = new Date(); return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear(); }
function cpInteiro(v, min, max) {
  var s = cpTexto(v).replace(',', '.');
  if (!/^\d+(?:\.\d+)?$/.test(s)) return null;
  var n = Math.floor(Number(s));
  return n >= min && n <= max ? n : null;
}
function cpPosicao(v) {
  var p = String(v || 'inf-centro').split('-');
  var vv = p[0] === 'sup' || p[0] === 'meio' ? p[0] : 'inf', hh = p[1] === 'dir' || p[1] === 'esq' ? p[1] : 'centro';
  return { v: vv, h: hh };
}
function cpTermos(v) {
  var lista = Array.isArray(v) ? v : String(v == null ? '' : v).split(/\s*[,;\n]\s*/);
  return lista.map(cpTexto).filter(function (s) { return s && s.length <= 80; }).filter(function (s, i, a) { return a.indexOf(s) === i; }).slice(0, 20);
}
function cpMarcas(v, validas) {
  var lista = Array.isArray(v) ? v : (v ? [v] : []);
  return lista.filter(function (k) { return validas.indexOf(k) !== -1; }).filter(function (k, i, a) { return a.indexOf(k) === i; });
}
function cpEscolhas(f, nome) {
  var c = f.campos.filter(function (x) { return x.nome === nome; })[0];
  return c && c.opcoes ? c.opcoes.map(function (o) { return o[0]; }) : [];
}
// páginas -> spec (null = todas as páginas); { erro } se o texto não fez sentido
function cpPaginas(valores, campo, ctx) {
  var txt = cpTexto(valores && valores.paginas);
  if (!txt) return campo.vazioTodas ? { spec: null } : { erro: 'Diga quais páginas (por exemplo: 2, 5 e 7 a 9).' };
  var r = lerPaginasDaCentral(txt, ctx.total, ctx.nPdfs > 1);
  if (r.erro) return { erro: r.erro };
  return { spec: r.spec };
}
// lista de páginas (1..n) -> spec { itens: [{ de, ate }] } com faixas seguidas agrupadas
function cpSpecDePaginas(lista) {
  var o = lista.slice().sort(function (a, b) { return a - b; }), itens = [];
  o.forEach(function (n) { var u = itens[itens.length - 1]; if (u && n === u.ate + 1) u.ate = n; else itens.push({ de: n, ate: n }); });
  return { itens: itens, filtro: '', todas: false };
}
function cpCampoPag(f) { return f.campos.filter(function (x) { return x.tipo === 'paginas'; })[0]; }

// um montador por ferramenta: devolve { via, pedido|operacoes } ou { erro }
var CP_MONTAR = {
  fotos: function (v, ctx, f) { return { via: 'editar', operacoes: [{ op: 'fotos', tamanho: cpEscolhas(f, 'tamanho').indexOf(v.tamanho) !== -1 ? v.tamanho : 'a4' }] }; },
  juntar: function () { return { via: 'editar', operacoes: [{ op: 'juntar' }] }; },
  dividir: function (v, ctx, f) {
    var modo = cpEscolhas(f, 'modo').indexOf(v.modo) !== -1 ? v.modo : 'cada', val = cpTexto(v.valor);
    if (modo === 'faixas') {
      var partes = val.split(/\s*[,;]\s*|\s+e\s+/).filter(Boolean), itens = [];
      for (var i = 0; i < partes.length; i++) {
        var m = /^(\d{1,5})(?:\s*(?:-|a|ate)\s*(\d{1,5}))?$/.exec(cpNorm(partes[i]));   // "5" sozinho é a faixa 5-5
        if (!m) return { erro: 'Escreva as faixas assim: 1-3, 4-6.' };
        itens.push({ de: Number(m[1]), ate: Number(m[2] || m[1]) });
      }
      if (itens.length < 2) return { erro: 'Use pelo menos duas faixas, por exemplo: 1-3, 4-6.' };
      return { via: 'editar', operacoes: [{ op: 'dividir', intervalos: itens }] };
    }
    var n = cpInteiro(val, 1, 3000);
    if (n === null) return { erro: modo === 'partes' ? 'Diga em quantas partes (um número).' : modo === 'apos' ? 'Diga depois de qual página (um número).' : 'Diga a cada quantas páginas (um número).' };
    if (modo === 'partes') { if (n < 2) return { erro: 'Para dividir, use pelo menos 2 partes.' }; return { via: 'editar', operacoes: [{ op: 'dividir', partes: n }] }; }
    if (modo === 'apos') return { via: 'editar', operacoes: [{ op: 'dividir', apos: n }] };
    return { via: 'editar', operacoes: [{ op: 'dividir', cada: n }] };
  },
  extrair: function (v, ctx, f) { var p = cpPaginas(v, cpCampoPag(f), ctx); return p.erro ? p : { via: 'editar', operacoes: [{ op: 'extrair', spec: p.spec }] }; },
  remover: function (v, ctx, f) {
    var p = cpPaginas(v, cpCampoPag(f), ctx); if (p.erro) return p;
    if (!p.spec) return { erro: 'Para remover, diga quais páginas.' };
    return { via: 'editar', operacoes: [{ op: 'remover', spec: p.spec }] };
  },
  girar: function (v, ctx, f) {
    var p = cpPaginas(v, cpCampoPag(f), ctx); if (p.erro) return p;
    var g = Number(v.graus); if ([90, 180, 270].indexOf(g) === -1) g = 90;
    return { via: 'editar', operacoes: [{ op: 'girar', graus: g, spec: p.spec }] };
  },
  inverter: function () { return { via: 'editar', operacoes: [{ op: 'inverter' }] }; },
  organizar: function (v, ctx) {
    var lista = v && v.organizar && Array.isArray(v.organizar.paginas) ? v.organizar.paginas : null, total = ctx && ctx.total || 0;
    if (!lista || !lista.length) return { erro: 'Deixe pelo menos uma página no arquivo.' };
    if (!total) return { erro: 'Não consegui ler o número de páginas deste PDF. Escolha o arquivo de novo.' };
    var vistos = {}, mantidas = [], giros = { 90: [], 180: [], 270: [] };
    for (var i = 0; i < lista.length; i++) {
      var o = Math.floor(Number(lista[i] && lista[i].orig));
      if (!(o >= 1 && o <= total) || vistos[o]) return { erro: 'A lista de páginas não confere com o arquivo. Abra a tela de novo.' };
      vistos[o] = true; mantidas.push(o);
      var g = ((Number(lista[i].graus) || 0) % 360 + 360) % 360;
      if (giros[g]) giros[g].push(o);
    }
    var ops = [];
    [90, 180, 270].forEach(function (g) { if (giros[g].length) ops.push({ op: 'girar', graus: g, spec: cpSpecDePaginas(giros[g]) }); });
    // Uma só operação "extrair" com as páginas na ordem final (tirar e reordenar numa vez só): encadear "remover" e "ordem" copiava páginas erradas.
    var identidade = mantidas.length === total && mantidas.every(function (o, k) { return o === k + 1; });
    if (!identidade) {
      var itens = [];
      mantidas.forEach(function (n) { var u = itens[itens.length - 1]; if (u && n === u.ate + 1) u.ate = n; else itens.push({ de: n, ate: n }); });
      ops.push({ op: 'extrair', spec: { itens: itens, filtro: '', todas: false } });
    }
    if (!ops.length) return { erro: 'Você não mudou nada: reordene, gire ou tire alguma página.' };
    return { via: 'editar', apenasPrimeiro: true, operacoes: ops };
  },
  tarjarManual: function (v, ctx) {
    var areas = v && v.tarja && Array.isArray(v.tarja.areas) ? v.tarja.areas : [], total = ctx && ctx.total || 0, out = [];
    for (var i = 0; i < areas.length && out.length < 500; i++) {
      var a = areas[i] || {}, pg = Math.floor(Number(a.pagina)), x = Number(a.x), y = Number(a.y), w = Number(a.w), h = Number(a.h);
      if (!(pg >= 1) || (total && pg > total)) return { erro: 'Uma área está numa página que o arquivo não tem. Abra a tela de novo.' };
      if (!(x >= 0 && y >= 0 && w > 0 && h > 0) || x > 1 || y > 1) continue;
      out.push({ pagina: pg, x: x, y: y, w: Math.min(w, 1 - x), h: Math.min(h, 1 - y) });
    }
    if (!out.length) return { erro: 'Arraste sobre a página para desenhar ao menos uma área a tarjar.' };
    return { via: 'mais', apenasPrimeiro: true, pedido: { op: 'tarjarAreas', areas: out } };
  },
  mover: function (v, ctx, f) {
    var pg = cpInteiro(v.pagina, 1, 3000); if (pg === null) return { erro: 'Diga qual página mover (um número).' };
    var d = cpEscolhas(f, 'destino').indexOf(v.destino) !== -1 ? v.destino : 'inicio';
    if (ctx.total && pg > ctx.total) return { erro: 'O arquivo tem ' + ctx.total + ' páginas; a página ' + pg + ' não existe.' };
    var op = { op: 'mover', pagina: pg, destino: d };
    if (d === 'antes' || d === 'depois') {
      var r = cpInteiro(v.ref, 1, 3000); if (r === null) return { erro: 'Diga a página de referência (um número).' };
      if (r === pg) return { erro: 'A página de referência precisa ser outra.' };
      if (ctx.total && r > ctx.total) return { erro: 'O arquivo tem ' + ctx.total + ' páginas; a página ' + r + ' não existe.' };
      op.ref = r;
    }
    return { via: 'editar', operacoes: [op] };
  },
  inserirBranca: function (v, ctx, f) {
    var q = cpInteiro(v.quantas, 1, 50); if (q === null) return { erro: 'Diga quantas páginas em branco (de 1 a 50).' };
    var onde = cpEscolhas(f, 'onde').indexOf(v.onde) !== -1 ? v.onde : 'fim', ped = { op: 'inserirBranca', quantas: q, onde: onde };
    if (onde === 'antes' || onde === 'depois') {
      var p = cpInteiro(v.pagina, 1, 3000); if (p === null) return { erro: 'Diga a página (um número).' };
      if (ctx.total && p > ctx.total) return { erro: 'O arquivo tem ' + ctx.total + ' páginas; a página ' + p + ' não existe.' };
      ped.pagina = p;
    }
    return { via: 'mais', pedido: ped };
  },
  dividirMarcadores: function () { return { via: 'mais', pedido: { op: 'dividirMarcadores' } }; },
  unirIndice: function (v) { return { via: 'mais', pedido: { op: 'unirIndice', titulo: cpTexto(v.titulo), numerar: v.numerar !== 'nao' } }; },
  carimbo: function (v, ctx, f) {
    var modelo = cpEscolhas(f, 'modelo').indexOf(v.modelo) !== -1 ? v.modelo : 'CONFIDENCIAL';
    var titulo = modelo === 'outro' ? cpTexto(v.outro).toUpperCase() : modelo;
    if (!titulo) return { erro: 'Escreva o texto do carimbo.' };
    if (titulo.length > 40) return { erro: 'O texto do carimbo pode ter até 40 letras.' };
    var extras = v.extras == null ? ['data'] : cpMarcas(v.extras, cpEscolhas(f, 'extras'));
    var pos = cpEscolhas(f, 'pos').indexOf(v.pos) !== -1 ? v.pos : 'sup-dir';
    return { via: 'mais', pedido: { op: 'carimbo', titulo: titulo, nome: cpTexto(v.nome), cargo: cpTexto(v.cargo), data: extras.indexOf('data') !== -1 ? cpHoje() : '', assinatura: extras.indexOf('assinatura') !== -1,
      cor: v.cor === 'azul' || v.cor === 'preto' ? v.cor : 'vermelho', pos: cpPosicao(pos), onde: v.onde === 'primeira' || v.onde === 'ultima' ? v.onde : 'todas' } };
  },
  cabecalho: function (v, ctx, f) {
    var cab = cpTexto(v.cabecalho), rod = cpTexto(v.rodape);
    if (!cab && !rod) return { erro: 'Escreva o cabeçalho, o rodapé ou os dois.' };
    if (cab.length > 400 || rod.length > 400) return { erro: 'Cabeçalho e rodapé podem ter até 400 letras cada.' };
    var extras = v.extras == null ? ['espaco'] : cpMarcas(v.extras, cpEscolhas(f, 'extras'));
    return { via: 'mais', pedido: { op: 'cabecalho', cabecalho: cab, rodape: rod, data: cpHoje(), alinhar: v.alinhar === 'esq' || v.alinhar === 'dir' ? v.alinhar : 'centro', abrirEspaco: extras.indexOf('espaco') !== -1, pularPrimeira: extras.indexOf('pular') !== -1 } };
  },
  margem: function (v) {
    var s = cpTexto(v.mm).replace(',', '.') || '15', n = Number(s);
    if (!/^\d+(?:\.\d+)?$/.test(s) || !(n >= 5 && n <= 40)) return { erro: 'Diga a margem em mm (de 5 a 40).' };
    return { via: 'mais', pedido: { op: 'margem', mm: n, lado: v.lado === 'topo' ? 'topo' : 'esquerda', frenteVerso: v.fv === 'fv' } };
  },
  livreto: function () { return { via: 'mais', pedido: { op: 'livreto' } }; },
  limparScan: function (v) { return { via: 'mais', pedido: { op: 'limparScan', modo: v.modo === 'pb' || v.modo === 'clarear' ? v.modo : 'cinza' } }; },
  duplicadas: function () { return { via: 'mais', pedido: { op: 'duplicadas' } }; },
  brancas: function () { return { via: 'mais', pedido: { op: 'brancas' } }; },
  dividirBrancas: function () { return { via: 'mais', pedido: { op: 'dividirBrancas' } }; },
  paginasTermo: function (v, ctx, f) {
    var t = cpTermos(v.termos); if (!t.length) return { erro: 'Digite a palavra ou frase.' };
    return { via: 'mais', pedido: { op: 'paginasTermo', termos: t, modo: v.modo === 'remover' ? 'remover' : 'extrair' } };
  },
  numerar: function (v, ctx, f) {
    var p = cpPaginas(v, cpCampoPag(f), ctx); if (p.erro) return p;
    var fm = cpEscolhas(f, 'formato').indexOf(v.formato) !== -1 ? v.formato : 'Página {n} de {total}';
    return { via: 'editar', operacoes: [{ op: 'numerar', formato: fm, pos: cpPosicao(v.pos), tamanho: 10, spec: p.spec, inicio: 0 }] };
  },
  marca: function (v, ctx, f) {
    var p = cpPaginas(v, cpCampoPag(f), ctx); if (p.erro) return p;
    var t = cpTexto(v.texto); if (!t) return { erro: "Digite o texto da marca d'água." };
    if (t.length > 40) return { erro: 'O texto da marca d\'água pode ter até 40 letras.' };
    return { via: 'editar', operacoes: [{ op: 'marca', texto: t, spec: p.spec, opacidade: 0.18, diagonal: true, cor: [0.5, 0.5, 0.5] }] };
  },
  texto: function (v, ctx, f) {
    var p = cpPaginas(v, cpCampoPag(f), ctx); if (p.erro) return p;
    var t = cpTexto(v.texto); if (!t) return { erro: 'Digite o texto que vai na página.' };
    if (t.length > 200) return { erro: 'O texto pode ter até 200 letras.' };
    return { via: 'editar', operacoes: [{ op: 'texto', texto: t, spec: p.spec, pos: cpPosicao(v.pos), tamanho: 12, cor: [0, 0, 0], negrito: false }] };
  },
  imagem: function (v, ctx, f) {
    var nImg = (ctx.nArquivos || 0) - (ctx.nPdfs != null ? ctx.nPdfs : (ctx.nArquivos || 0));
    if (nImg < 1) return { erro: 'Anexe também a imagem (JPG ou PNG) da assinatura, do carimbo ou do logo, junto com o PDF.' };
    var txt = cpTexto(v.paginas), spec = null;
    if (txt) {
      var r = lerPaginasDaCentral(txt, ctx.total, ctx.nPdfs > 1);
      if (r.erro) return { erro: r.erro };
      spec = r.todas ? { itens: [], filtro: '', todas: true } : r.spec;   // vazio = última página; "todas" = todas as páginas
    }
    var larg = Number(v.largura); if ([70, 130, 220].indexOf(larg) === -1) larg = 130;
    var pos = cpEscolhas(f, 'pos').indexOf(v.pos) !== -1 ? v.pos : 'inf-dir';
    return { via: 'editar', operacoes: [{ op: 'imagem', spec: spec, pos: cpPosicao(pos), largura: larg }] };
  },
  textoPdf: function (v) {
    var t = String(v.texto == null ? '' : v.texto).replace(/\r\n?/g, '\n');
    if (!t.trim()) return { erro: 'Escreva ou cole o texto que vai virar PDF.' };
    if (t.length > 200000) return { erro: 'O texto passa de 200 mil letras; divida em partes.' };
    return { via: 'mais', pedido: { op: 'textoPdf', texto: t, titulo: cpTexto(v.titulo) || 'texto' } };
  },
  preencher: function (v) {
    var obj = v && v.formulario && typeof v.formulario === 'object' ? v.formulario : {}, pares = [];
    Object.keys(obj).slice(0, 1000).forEach(function (nome) {
      var val = obj[nome];
      if (typeof val === 'boolean') pares.push({ campo: nome, valor: val ? 'sim' : 'não', exato: true });
      else {
        var s = String(val == null ? '' : val).slice(0, 5000);
        if (s.trim() !== '') pares.push({ campo: nome, valor: s, exato: true });
      }
    });
    if (!pares.length) return { erro: 'Preencha pelo menos um campo (ou mude uma caixa de marcar).' };
    return { via: 'editar', apenasPrimeiro: true, operacoes: [{ op: 'preencher', pares: pares, marcas: [], achatar: v.achatar === 'sim' }] };
  },
  metadados: function (v) {
    var meta = {};
    if (cpTexto(v.titulo)) meta.titulo = cpTexto(v.titulo);
    if (cpTexto(v.autor)) meta.autor = cpTexto(v.autor);
    if (cpTexto(v.assunto)) meta.assunto = cpTexto(v.assunto);
    if (!Object.keys(meta).length) return { erro: 'Preencha pelo menos um campo (título, autor ou assunto).' };
    return { via: 'editar', operacoes: [{ op: 'metadados', meta: meta }] };
  },
  bates: function (v, ctx, f) {
    var pre = cpTexto(v.prefixo); if (pre.length > 40) return { erro: 'O prefixo pode ter até 40 letras.' };
    var ini = cpTexto(v.inicio) === '' ? 1 : cpInteiro(v.inicio, 0, 99999999); if (ini === null) return { erro: 'Diga o número inicial (de 0 a 99999999).' };
    var dig = cpTexto(v.digitos) === '' ? 6 : cpInteiro(v.digitos, 1, 10); if (dig === null) return { erro: 'Diga quantos dígitos (de 1 a 10).' };
    var pos = cpEscolhas(f, 'pos').indexOf(v.pos) !== -1 ? v.pos : 'inf-dir';
    return { via: 'mais', pedido: { op: 'bates', prefixo: pre, inicio: ini, digitos: dig, pos: cpPosicao(pos) } };
  },
  timbre: function (v) { return { via: 'mais', pedido: { op: 'timbre', sobre: v.lugar === 'cima', soPrimeira: v.onde === 'primeira' } }; },
  meio: function (v) { return { via: 'mais', pedido: { op: 'meio', direcao: v.direcao === 'vertical' || v.direcao === 'horizontal' ? v.direcao : 'auto' } }; },
  marcadoresCriar: function (v, ctx) {
    if (v.modo !== 'manual') return { via: 'mais', pedido: { op: 'marcadoresCriar', auto: true } };
    var partes = cpTexto(v.itens).split(/\s*;\s*/).filter(Boolean), itens = [];
    if (!partes.length) return { erro: 'Escreva os marcadores, por exemplo: Introdução 1; Capítulo 1: 3.' };
    if (partes.length > 300) return { erro: 'No máximo 300 marcadores.' };
    for (var i = 0; i < partes.length; i++) {
      var m = /^(.*?)[\s:\-–—.]*(?:p[aá]g(?:ina)?\.?\s*)?(\d{1,5})$/i.exec(partes[i]);
      if (!m || !m[1].trim()) return { erro: 'Não entendi "' + partes[i] + '". Escreva o título e a página, como em: Capítulo 1: 3.' };
      var pg = Number(m[2]);
      if (pg < 1 || (ctx.total && pg > ctx.total)) return { erro: 'A página ' + pg + ' não existe' + (ctx.total ? ' (o arquivo tem ' + ctx.total + ')' : '') + '.' };
      itens.push({ titulo: m[1].trim(), pagina: pg });
    }
    return { via: 'mais', pedido: { op: 'marcadoresCriar', itens: itens } };
  },
  destacar: function (v) {
    var t = cpTermos(v.termos); if (!t.length) return { erro: 'Digite as palavras a destacar.' };
    return { via: 'mais', pedido: { op: 'destacar', termos: t } };
  },
  comprimir: function (v) {
    var s = cpTexto(v.alvo).replace(',', '.'), ped = { op: 'comprimir', imagem: v.nivel === 'imagem' };
    if (s) {
      var n = Number(s);
      if (!/^\d+(?:\.\d+)?$/.test(s) || !(n >= 0.05 && n <= 500)) return { erro: 'Diga o tamanho-alvo em MB (de 0,05 a 500), ou deixe em branco.' };
      ped.alvoMB = n;
    }
    return { via: 'mais', pedido: ped };
  },
  dividirTamanho: function (v) {
    var s = cpTexto(v.mb).replace(',', '.'), n = Number(s);
    if (!/^\d+(?:\.\d+)?$/.test(s) || !(n >= 0.2 && n <= 500)) return { erro: 'Diga o tamanho máximo de cada parte em MB (de 0,2 a 500).' };
    return { via: 'mais', pedido: { op: 'dividirTamanho', mb: n } };
  },
  recortar: function (v) {
    var s = cpTexto(v.mm).replace(',', '.'), n = Number(s);
    if (!/^\d+(?:\.\d+)?$/.test(s) || !(n >= 0 && n <= 50)) return { erro: 'Diga a margem a deixar em mm (de 0 a 50).' };
    return { via: 'mais', pedido: { op: 'recortar', mm: n } };
  },
  a4: function () { return { via: 'mais', pedido: { op: 'a4' } }; },
  porfolha: function (v) {
    var n = Number(v.quantas); if ([2, 4, 6, 9].indexOf(n) === -1) n = 2;
    return { via: 'mais', pedido: { op: 'porfolha', quantas: n } };
  },
  'texto-extrair': function () { return { via: 'mais', pedido: { op: 'texto' } }; },
  buscar: function (v) { var t = cpTexto(v.termo); return t ? { via: 'mais', pedido: { op: 'buscar', termo: t } } : { erro: 'Digite a palavra ou frase a buscar.' }; },
  trechos: function (v) { var t = cpTexto(v.termo); return t ? { via: 'mais', pedido: { op: 'trechos', termo: t } } : { erro: 'Digite o assunto.' }; },
  resumo: function (v) {
    var n = cpInteiro(v.quantas, 1, 30); if (n === null) return { erro: 'Diga quantas frases (de 1 a 30).' };
    return { via: 'mais', pedido: { op: 'resumo', quantas: n } };
  },
  dados: function (v, ctx, f) {
    var q = cpMarcas(v.quais, cpEscolhas(f, 'quais'));
    if (!q.length) return { erro: 'Marque pelo menos um tipo de dado.' };
    return { via: 'mais', pedido: { op: 'dados', quais: q } };
  },
  contar: function () { return { via: 'mais', pedido: { op: 'contar' } }; },
  links: function () { return { via: 'mais', pedido: { op: 'links' } }; },
  tabela: function () { return { via: 'mais', pedido: { op: 'tabela' } }; },
  marcadores: function () { return { via: 'mais', pedido: { op: 'marcadores' } }; },
  inspecionar: function () { return { via: 'mais', pedido: { op: 'inspecionar' } }; },
  conferir: function () { return { via: 'mais', pedido: { op: 'conferir' } }; },
  acessibilidade: function () { return { via: 'mais', pedido: { op: 'acessibilidade' } }; },
  senha: function () { return { via: 'senha' }; },
  zipSenha: function () { return { via: 'zip-senha' }; },
  semsenha: function () { return { via: 'senha-abrir' }; },
  tarjar: function (v, ctx, f) {
    var pad = cpMarcas(v.padroes, cpEscolhas(f, 'padroes')), t = cpTermos(v.termos);
    if (!pad.length && !t.length) return { erro: 'Marque o que tarjar (CPF, telefone...) ou digite palavras.' };
    return { via: 'mais', pedido: { op: 'tarjar', padroes: pad, termos: t } };
  },
  limparmeta: function () { return { via: 'editar', operacoes: [{ op: 'limparmeta' }] }; },
  anotacoes: function () { return { via: 'mais', pedido: { op: 'anotacoes' } }; },
  reparar: function () { return { via: 'mais', pedido: { op: 'reparar' } }; },
  anexos: function () { return { via: 'mais', pedido: { op: 'anexos' } }; },
  ocr: function () { return { via: 'mais', pedido: { op: 'ocr' } }; },
  imagens: function (v) { return { via: 'mais', pedido: { op: 'imagens', formato: v.formato === 'png' ? 'png' : 'jpeg' } }; },
  imagensDentro: function () { return { via: 'mais', pedido: { op: 'imagensDentro' } }; },
  campos: function () { return { via: 'editar', operacoes: [{ op: 'campos' }] }; },
  achatar: function () { return { via: 'editar', operacoes: [{ op: 'achatar' }] }; },
  pdfWord: function () { return { via: 'mais', apenasPrimeiro: true, pedido: { op: 'pdfParaWord' } }; },
  wordPdf: function () { return { via: 'mais', apenasPrimeiro: true, pedido: { op: 'wordParaPdf' } }; },
  camposCsv: function () { return { via: 'mais', pedido: { op: 'camposCsv' } }; },
  comparar: function () { return { via: 'mais', pedido: { op: 'comparar' } }; },
  intercalar: function (v) { return { via: 'mais', pedido: { op: 'intercalar', versoInvertido: v.versoInvertido === 'sim' } }; }
};

// Confere se a quantidade de arquivos serve para a ferramenta. Devolve texto de erro ou ''.
function cpArquivosServem(f, ctx) {
  var n = ctx && ctx.nArquivos || 0, pdfs = ctx && ctx.nPdfs != null ? ctx.nPdfs : n;
  if (f.precisa === 'nenhum') return '';
  if (f.id === 'wordPdf') { if (!n) return 'Anexe o arquivo Word (.docx) primeiro.'; return (ctx && ctx.nWords) ? '' : 'Anexe um arquivo Word (.docx). Para .doc antigo, abra no Word e use "Salvar como" .docx.'; }
  if (!n) return 'Anexe o PDF primeiro (botão 📎).';
  if (f.precisa === 'varios' && n < 2) return 'Para unir, anexe dois ou mais arquivos (PDF ou foto).';
  if (f.id === 'unirIndice' && pdfs < 2) return 'Para unir com índice, anexe dois ou mais PDFs.';
  if (f.precisa === 'dois' && pdfs !== 2) return 'Esta ferramenta usa exatamente dois PDFs (anexados na ordem certa). Anexados agora: ' + pdfs + '.';
  if (f.id === 'fotos') { if (n - pdfs < 1) return 'Anexe pelo menos uma foto (JPG ou PNG).'; return ''; }
  if (f.precisa !== 'varios' && f.id !== 'juntar' && f.id !== 'zipSenha' && pdfs < 1) return 'Esta ferramenta trabalha com PDF. Anexe um arquivo .pdf.';
  return '';
}

// Tarjar pelo teclado (sem arrastar). A tela guarda um retângulo em fração da página, { x, y, w, h } (0 a 1), e chama esta função a cada tecla.
//   setas = mover · Shift+setas = mudar o tamanho (→/← largura, ↓/↑ altura) · Ctrl ou ⌘ = passo maior · Enter ou espaço = criar o retângulo ou confirmar a tarja
//   Esc = cancelar o retângulo · Delete ou Backspace = cancelar o retângulo, ou desfazer a última área se não houver retângulo.
// Devolve null para tecla que não é dela (a tela não deve bloquear a tecla) ou { cx, acao }: acao = 'criar' | 'mover' | 'confirmar' | 'cancelar' | 'desfazer'.
export const TARJA_TECLADO_INICIAL = { x: 0.35, y: 0.45, w: 0.3, h: 0.04 };
export function tarjaPorTecla(cx, tecla, mods) {
  var m = mods || {}, passo = (m.ctrl || m.meta) ? 0.05 : 0.01, MINW = 0.01, MINH = 0.005;
  function dentro(c) {
    var w = Math.max(MINW, Math.min(1, c.w)), h = Math.max(MINH, Math.min(1, c.h));
    return { x: Math.max(0, Math.min(1 - w, c.x)), y: Math.max(0, Math.min(1 - h, c.y)), w: w, h: h };
  }
  var setas = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (setas[tecla]) {
    var c = cx ? { x: cx.x, y: cx.y, w: cx.w, h: cx.h } : { x: TARJA_TECLADO_INICIAL.x, y: TARJA_TECLADO_INICIAL.y, w: TARJA_TECLADO_INICIAL.w, h: TARJA_TECLADO_INICIAL.h };
    if (!cx) return { cx: dentro(c), acao: 'criar' };
    if (m.shift) { c.w += setas[tecla][0] * passo; c.h += setas[tecla][1] * passo; } else { c.x += setas[tecla][0] * passo; c.y += setas[tecla][1] * passo; }
    return { cx: dentro(c), acao: 'mover' };
  }
  if (tecla === 'Enter' || tecla === ' ') return cx ? { cx: dentro(cx), acao: 'confirmar' } : { cx: dentro(TARJA_TECLADO_INICIAL), acao: 'criar' };
  if (tecla === 'Escape') return cx ? { cx: null, acao: 'cancelar' } : null;
  if (tecla === 'Delete' || tecla === 'Backspace') return cx ? { cx: null, acao: 'cancelar' } : { cx: null, acao: 'desfazer' };
  return null;
}

export function montarPedidoCentral(id, valores, ctx) {
  var f = CP_POR_ID[id];
  if (!f) return { erro: 'Ferramenta desconhecida.' };
  ctx = ctx || {};
  var e = cpArquivosServem(f, ctx);
  if (e) return { erro: e };
  var m = CP_MONTAR[id];
  if (!m) return { erro: 'Ferramenta sem montagem.' };
  var r = m(valores || {}, ctx, f);
  if (r && r.erro) return { erro: r.erro };
  // ferramenta de um PDF só: com vários anexados, age no primeiro (e a resposta diz qual)
  if (f.precisa === 'um' && ctx.nPdfs > 1) { r.apenasPrimeiro = true; r.soUm = true; }
  r.id = id; r.rotulo = f.rotulo;
  return r;
}

// ---------------------------------------------------------------- sugestões para o arquivo anexado
// info = { paginas, comTexto, campos, nPdfs, nArquivos, temAutor, bytes }. Devolve no máximo 6, na ordem de importância.
export function sugestoesDaCentral(info) {
  var i = info || {}, s = [];
  function dar(id, motivo) { if (s.length < 6 && !s.some(function (x) { return x.id === id; })) s.push({ id: id, motivo: motivo }); }
  var pdfs = i.nPdfs != null ? i.nPdfs : (i.nArquivos || 0);
  if (i.nWords) dar('wordPdf', 'Arquivo Word anexado: dá para converter em PDF.');
  if (pdfs >= 1 && i.protegido) dar('semsenha', 'Este PDF pede senha para abrir: se você a sabe, dá para gerar uma cópia sem senha.');
  if (i.nArquivos >= 2 && pdfs === 2) { dar('comparar', 'Dois PDFs anexados: dá para ver o que mudou.'); }
  if (i.nArquivos >= 2) dar('juntar', i.nArquivos + ' arquivos anexados: dá para unir em um só.');
  if (pdfs >= 2) dar('unirIndice', 'Ou unir com uma folha de índice e marcadores.');
  if (i.nArquivos > pdfs) dar('fotos', 'Fotos anexadas: dá para transformá-las em um PDF.');
  if (pdfs >= 1 && i.nArquivos > pdfs) dar('imagem', 'Há uma foto anexada com o PDF: dá para colocá-la como assinatura, carimbo ou logo.');
  if (!pdfs) return s;
  if (i.danificado) dar('reparar', 'Este PDF não abriu direito no leitor: dá para tentar recuperar as páginas numa cópia nova.');
  if (i.paginas > 0 && i.comTexto === 0) { dar('ocr', 'Parece escaneado (sem texto selecionável): o OCR torna o texto pesquisável.'); dar('limparScan', 'Fundo escuro ou amarelado? Limpe a digitalização antes.'); }
  else if (i.paginas > 0 && i.comTexto < i.paginas) dar('ocr', 'Algumas páginas não têm texto selecionável: o OCR resolve.');
  if (i.campos > 0) { dar('preencher', 'Tem ' + i.campos + ' campo(s) de formulário: preencha direto aqui.'); dar('campos', 'Tem ' + i.campos + ' campo(s) de formulário.'); dar('achatar', 'Depois de preencher, travar o formulário evita mudanças.'); }
  if (i.bytes > 5 * 1048576) { dar('comprimir', 'Arquivo grande (' + (i.bytes / 1048576).toFixed(1).replace('.', ',') + ' MB): reduzir ajuda a enviar.'); dar('dividirTamanho', 'Ou dividir em partes menores.'); }
  if (i.temAutor) dar('limparmeta', 'O arquivo guarda nome de autor: limpar antes de compartilhar.');
  if (i.comTexto > 0) dar('pdfWord', 'Dá para converter em Word editável.');
  if (i.comTexto > 0) { dar('conferir', 'Confira dado sensível antes de enviar.'); dar('texto-extrair', 'Tem texto copiável.'); }
  if (i.paginas > 1) dar('numerar', 'Numerar as páginas.');
  return s;
}

// ---------------------------------------------------------------- busca de ferramenta
// Palavras do dia a dia que não estão no nome nem na descrição.
var CP_SINONIMOS = {
  juntar: 'juntar mesclar combinar agrupar anexar', unirIndice: 'juntar sumario capa processo anexos', dividir: 'separar quebrar cortar partir',
  extrair: 'separar tirar copiar pagina', remover: 'apagar excluir deletar', girar: 'rodar virar deitado ponta cabeca', organizar: 'reordenar ordem arrastar',
  comprimir: 'compactar diminuir menor leve pesado email', carimbo: 'sigilo confidencial copia autenticar recebido protocolo selo', cabecalho: 'rodape timbre orgao endereco',
  margem: 'furo pasta espiral encadernacao grampo', livreto: 'cartilha folder folheto dobrar imprimir', limparScan: 'escaneado foto escuro amarelado preto branco cinza nitidez melhorar scanner',
  ocr: 'reconhecer texto escaneado pesquisavel', pdfWord: 'docx editar', wordPdf: 'docx', imagens: 'jpg png foto', fotos: 'jpg png imagem', tarjar: 'censurar esconder ocultar cpf sigilo lgpd anonimizar',
  tarjarManual: 'censurar esconder riscar', senha: 'proteger criptografar trancar', semsenha: 'destravar desbloquear', numerar: 'paginacao folha', imagem: 'assinar assinatura logo',
  marca: 'rascunho copia', metadados: 'propriedades', limparmeta: 'autor anonimo', preencher: 'ficha formulario', contar: 'quantas palavras', buscar: 'procurar localizar achar', comparar: 'diferenca versao mudou'
};
// Ids das ferramentas que casam com TODAS as palavras digitadas (sem acento), as que casam pelo nome primeiro.
export function buscarNaCentral(texto) {
  var palavras = cpNorm(texto).split(' ').filter(function (p) { return p && !/^(?:de|do|da|o|a|um|uma|em|no|na|para|pra|pdf)$/.test(p); });
  if (!palavras.length) return CENTRAL_PDF_FERRAMENTAS.map(function (f) { return f.id; });
  var achadas = [];
  CENTRAL_PDF_FERRAMENTAS.forEach(function (f) {
    var nome = cpNorm(f.rotulo), tudo = nome + ' ' + cpNorm(f.descricao) + ' ' + (CP_SINONIMOS[f.id] || '');
    if (palavras.every(function (p) { return tudo.indexOf(p) !== -1; })) achadas.push({ id: f.id, peso: palavras.filter(function (p) { return nome.indexOf(p) !== -1; }).length });
  });
  return achadas.sort(function (a, b) { return b.peso - a.peso; }).map(function (a) { return a.id; });
}
