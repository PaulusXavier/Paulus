/* Paulus — aba "3D" do painel "Meu apartamento" (#ap2): maquete 3D do apartamento A301 (Tipo 01).
 *
 * Sem biblioteca e sem internet: motor 3D próprio em canvas 2D (projeção ortográfica, faces ordenadas do fundo para a frente),
 * então funciona offline no PWA. Arraste para girar, role/pince para aproximar, toque num cômodo para ver medidas e acabamentos.
 *
 * DE ONDE VÊM OS DADOS
 *  - Planta do folder "Apartamento Tipo 1 · Planta baixa" (foto de 13/03/2026): 64,25 m² construídos, 2 quartos, 56 unidades,
 *    área real total 118,60 m² e o quadro de ambientes numerado de 1 a 11 (sala de jantar, sala de estar, cozinha americana,
 *    área técnica, área de serviço, varanda gourmet, WC social, home office, quarto, suíte master e WC suíte).
 *    O DESENHO dos cômodos (posição e proporção) foi lido dessa imagem; as medidas em metros são calibradas para que a
 *    pegada do apartamento (com as paredes) feche os 64,25 m² do contrato. O folder não traz cotas: medidas são estimativas.
 *  - Memorial: paredes de 13 cm, guarda-corpo de 1,20 m (alumínio preto + vidro laminado fumê), porta da varanda de correr em vidro fumê,
 *    janelas de correr de duas folhas em vidro fumê, balancins nos banheiros, porta de entrada branca, forro de gesso, granito Verde Pérola/Preto.
 *  - Suposições que continuam: pé-direito de 2,60 m, tamanho e posição de portas e janelas, mobília (só escala) e a varanda voltada ao nascente.
 * ES5 de propósito (Safari/Android antigos). Sem innerHTML: todo texto entra por textContent. */
(function () {
  'use strict';

  // ---------------------------------------------------------------- dimensões (metros)
  var AREA_PRIV = 64.25;                 // contrato e folder (inclui paredes e varanda)
  var AREA_REAL = 118.6;                 // folder: "área real total" (privativa + parte das áreas comuns)
  var T = 0.13;                          // espessura das paredes (memorial: tijolo vazado de 13 cm)
  var PE = 2.6;                          // pé-direito assumido (forro de gesso; o memorial não informa a altura)
  var PORTA = 2.1, GUARDA = 1.2;         // altura de porta/janela alta; guarda-corpo (memorial: 1,20 m)

  // Eixos da planta lidos do folder (metros "brutos"); a escala é calibrada abaixo para fechar 64,25 m².
  var RX = [0, 1.05, 1.6, 4.6, 5.85, 6.75, 7.6, 8.7, 11.45];
  var RY = [0, 0.55, 1.4, 2.7, 3.65, 4.7, 5.55, 6.9];
  // Contorno em degraus: bloco da esquerda (varanda, sala, cozinha), o quarto saindo para cima e a suíte à direita.
  var ESC = (function () {              // resolve ESC² · A + ESC · B = 64,25
    var A, B;
    var a0 = (RX[3] * RY[7] + (RX[6] - RX[3]) * (RY[7] - RY[1]) + (RX[8] - RX[6]) * (RY[7] - RY[4]));
    var p0 = (RX[3] + RY[1] + (RX[6] - RX[3]) + (RY[4] - RY[1]) + (RX[8] - RX[6]) + (RY[7] - RY[4]) + RX[8] + RY[7]) * T / 2;
    A = a0; B = p0;
    return (-B + Math.sqrt(B * B + 4 * A * AREA_PRIV)) / (2 * A);
  })();
  function r2(v) { return Math.round(v * ESC * 100) / 100; }
  var GX = RX.map(r2), GY = RY.map(r2);
  var xa = GX[1], xb = GX[2], xc = GX[3], xd = GX[4], xe = GX[5], xf = GX[6], xg = GX[7], W = GX[8];
  var ya = GY[1], yb = GY[2], yc = GY[3], yd = GY[4], ye = GY[5], yf = GY[6], D = GY[7];
  var CONTORNO = [[0, 0, xc, D], [xc, ya, xf, D], [xf, yd, W, D]];   // laje

  // Cômodos: retângulos de eixo a eixo de parede (rects = lista, para cômodos em L). n = número no quadro de ambientes do folder.
  // piso: 'pol' = porcelanato polido; 'anti' = porcelanato antiderrapante PEI 5 (memorial).
  var PLANTA = {
    largura: W, profundidade: D, areaPrivativa: AREA_PRIV, areaReal: AREA_REAL, parede: T, peDireito: PE, escala: ESC, contorno: CONTORNO,
    comodos: [
      { id: 'jantar', n: 1, nome: 'Sala de jantar', curto: 'Jantar', rects: [[xb, yd, xc, D]], piso: 'pol',
        info: 'Porcelanato polido liso, rodapé de 10 cm, forro de gesso, paredes em PVA fosca branco gelo. No folder a sala de jantar é aberta para a cozinha americana e para a sala de estar. Infraestrutura de ar-condicionado, TV, telefonia e internet.' },
      { id: 'sala', n: 2, nome: 'Sala de estar', curto: 'Estar', rects: [[xb, yb, xc, yd]], piso: 'pol',
        info: 'Porcelanato polido liso, rodapé de 10 cm, forro de gesso, paredes em PVA fosca branco gelo. Abre para a varanda gourmet por porta de correr em vidro fumê. Infraestrutura de antena/TV, telefonia, internet e ar-condicionado (aparelho não incluso).' },
      { id: 'cozinha', n: 3, nome: 'Cozinha americana', curto: 'Cozinha', rects: [[0, yc, xb, D]], piso: 'pol',
        info: 'Porcelanato polido, paredes revestidas até o forro com cerâmica, bancada de granito (Verde Pérola ou Preto). Integrada à sala de jantar (balcão com banquetas no folder). Fogão, exaustor e armários por conta do comprador; a construtora entrega louças, metais e luminárias.' },
      { id: 'tecnica', n: 4, nome: 'Área técnica', curto: 'Área téc.', rects: [[0, 0, xa, yb]], piso: 'anti',
        info: 'Porcelanato antiderrapante, paredes de cerâmica até o forro. Canto da fachada para equipamentos e ventilação; no desenho do folder fica ao lado da varanda e acima da área de serviço.' },
      { id: 'servico', n: 5, nome: 'Área de serviço', curto: 'Serviço', rects: [[0, yb, xb, yc]], piso: 'anti',
        info: 'Porcelanato antiderrapante, paredes de cerâmica até o forro. Espaço da máquina de lavar e do tanque, ligado à cozinha e à área técnica.' },
      { id: 'varanda', n: 6, nome: 'Varanda gourmet', curto: 'Varanda', rects: [[xa, 0, xc, yb]], piso: 'anti',
        info: 'Porcelanato antiderrapante (PEI 5). Guarda-corpo de alumínio preto com vidro laminado fumê de 1,20 m e porta de correr em vidro fumê de 8 mm. Granito nos guarda-corpos e peitoris. No folder tem mesa com cadeiras e bancada de apoio.' },
      { id: 'bsocial', n: 7, nome: 'WC social', curto: 'WC social', rects: [[xc, ye, xd, D]], piso: 'anti',
        info: 'Porcelanato antiderrapante, cerâmica até o forro, manta asfáltica, bancada de granito, balancim basculante em vidro fumê. Box e espelho por conta do comprador. Porta de frente para a circulação.' },
      { id: 'office', n: 8, nome: 'Home office', curto: 'Home office', rects: [[xd, yd, xf, yf]], piso: 'pol',
        info: 'Ambiente que o folder chama de home office: um canto de trabalho entre a circulação e a suíte, com bancada. Piso e paredes seguem o restante da área íntima (porcelanato polido; confira no memorial). Há infraestrutura de internet e telefonia no apartamento.' },
      { id: 'quarto', n: 9, nome: 'Quarto', curto: 'Quarto', rects: [[xc, ya, xf, yd]], piso: 'pol',
        info: 'Porcelanato polido, janela de correr em vidro fumê, infraestrutura de ar-condicionado, TV e telefonia. Armários embutidos por conta do comprador.' },
      { id: 'suite', n: 10, nome: 'Suíte master', curto: 'Suíte', rects: [[xf, yd, W, yf], [xg, yf, W, D]], lab: [(xf + W) / 2 + 0.2, (yd + yf) / 2 + 0.35], piso: 'pol',
        info: 'Porcelanato polido, janela de correr de duas folhas em vidro fumê de 6 mm, infraestrutura de ar-condicionado, TV e telefonia. Cômodo em L no folder (o WC fica no canto de baixo). Armários embutidos por conta do comprador.' },
      { id: 'bsuite', n: 11, nome: 'WC suíte', curto: 'WC suíte', rects: [[xe, yf, xg, D]], piso: 'anti',
        info: 'Porcelanato antiderrapante, cerâmica até o forro, manta asfáltica, bancada de granito, balancim basculante em vidro fumê. Box e espelho por conta do comprador. Porta de frente para a suíte.' },
      { id: 'hall', n: 0, nome: 'Circulação', curto: 'Circulação', rects: [[xc, yd, xd, ye]], piso: 'pol',
        info: 'Passagem entre a sala de jantar, o quarto, o WC social e o home office. Não tem número no quadro do folder.' },
      { id: 'entrada', n: 0, nome: 'Entrada', curto: 'Entrada', rects: [[xd, yf, xe, D]], piso: 'pol',
        info: 'Porta de entrada de MDF com esmalte branco (memorial), na fachada de baixo do desenho, entre o WC social e o WC suíte. O site cita fechadura digital e reconhecimento facial nas portas do condomínio; confira no contrato o que vale para a sua unidade.' }
    ]
  };
  var ROOMS = PLANTA.comodos;
  // O folder desenha a planta com y crescendo para baixo (varanda no topo). O mundo 3D é de mão direita (visto de cima, y cresce para cima),
  // então a planta é espelhada em y aqui, e a vista de topo sai com a mesma orientação do desenho do folder.
  function fy(v) { return Math.round((D - v) * 10000) / 10000; }
  CONTORNO.forEach(function (q) { var a = fy(q[3]), b = fy(q[1]); q[1] = a; q[3] = b; });
  ROOMS.forEach(function (c) {
    c.rects = c.rects.map(function (q) { return [q[0], fy(q[3]), q[2], fy(q[1])]; });
    if (c.lab) c.lab = [c.lab[0], fy(c.lab[1])];
    var r = c.rects; c.x0 = r[0][0]; c.y0 = r[0][1]; c.x1 = r[0][2]; c.y1 = r[0][3];
    r.forEach(function (q) { c.x0 = Math.min(c.x0, q[0]); c.y0 = Math.min(c.y0, q[1]); c.x1 = Math.max(c.x1, q[2]); c.y1 = Math.max(c.y1, q[3]); });
    if (!c.lab) { var m = r[0]; r.forEach(function (q) { if ((q[2] - q[0]) * (q[3] - q[1]) > (m[2] - m[0]) * (m[3] - m[1])) m = q; }); c.lab = [(m[0] + m[2]) / 2, (m[1] + m[3]) / 2]; }
  });

  // Paredes (eixo). ext = normal que aponta para fora (paredes de fachada). Aberturas em coordenadas do eixo da parede.
  // tipo: janela | balancim | correr (vidro) · passagem | porta (vão aberto com verga) · entrada (porta fechada).
  function ab(de, ate, z0, z1, tipo) { return { de: de, ate: ate, z0: z0, z1: z1, tipo: tipo }; }
  var WALLS = [
    // fachadas
    { id: 'n-tec', ext: [0, -1], x0: 0, y0: 0, x1: xa, y1: 0, ab: [ab(0.2, 0.8, 1.6, PORTA, 'balancim')] },
    { id: 'l-varanda', ext: [1, 0], x0: xc, y0: 0, x1: xc, y1: ya, ab: [] },
    { id: 'n-quarto', ext: [0, -1], x0: xc, y0: ya, x1: xf, y1: ya, ab: [ab(xc + 0.7, xc + 2.1, 1.0, PORTA, 'janela')] },
    { id: 'l-quarto', ext: [1, 0], x0: xf, y0: ya, x1: xf, y1: yd, ab: [ab(ya + 1.0, ya + 2.2, 1.0, PORTA, 'janela')] },
    { id: 'n-suite', ext: [0, -1], x0: xf, y0: yd, x1: W, y1: yd, ab: [ab(xf + 1.4, xf + 3.2, 1.0, PORTA, 'janela')] },
    { id: 'leste', ext: [1, 0], x0: W, y0: yd, x1: W, y1: D, ab: [ab(yd + 1.1, yd + 2.4, 1.0, PORTA, 'janela')] },
    { id: 'sul', ext: [0, 1], x0: 0, y0: D, x1: W, y1: D, ab: [ab(2.2, 3.8, 1.0, PORTA, 'janela'), ab(xc + 0.35, xc + 0.95, 1.6, PORTA, 'balancim'), ab(xd + 0.05, xe - 0.05, 0, PORTA, 'entrada'), ab(xe + 0.55, xe + 1.25, 1.6, PORTA, 'balancim'), ab(xg + 0.8, xg + 2.3, 1.0, PORTA, 'janela')] },
    { id: 'oeste', ext: [-1, 0], x0: 0, y0: 0, x1: 0, y1: D, ab: [ab(yb + 0.25, yb + 0.95, 1.1, PORTA, 'janela'), ab(3.4, 4.6, 1.1, PORTA, 'janela')] },
    // divisórias
    { id: 'i-xa', ext: null, x0: xa, y0: 0, x1: xa, y1: yb, ab: [] },
    { id: 'i-yb1', ext: null, x0: 0, y0: yb, x1: xa, y1: yb, ab: [ab(0.2, 0.9, 0, PORTA, 'passagem')] },
    { id: 'i-yb2', ext: null, x0: xa, y0: yb, x1: xc, y1: yb, ab: [ab(xa + 0.5, xa + 2.5, 0, PORTA, 'correr')] },
    { id: 'i-xb', ext: null, x0: xb, y0: yb, x1: xb, y1: yd, ab: [] },
    { id: 'i-yc', ext: null, x0: 0, y0: yc, x1: xb, y1: yc, ab: [ab(0.25, 1.3, 0, PORTA, 'passagem')] },
    { id: 'i-xc1', ext: null, x0: xc, y0: ya, x1: xc, y1: yd, ab: [] },
    { id: 'i-yd', ext: null, x0: xc, y0: yd, x1: xf, y1: yd, ab: [ab(xc + 0.2, xc + 1.0, 0, PORTA, 'porta')] },
    { id: 'i-ye', ext: null, x0: xc, y0: ye, x1: xd, y1: ye, ab: [ab(xc + 0.25, xc + 1.05, 0, PORTA, 'porta')] },
    { id: 'i-xc2', ext: null, x0: xc, y0: ye, x1: xc, y1: D, ab: [] },
    { id: 'i-xd', ext: null, x0: xd, y0: ye, x1: xd, y1: D, ab: [] },
    { id: 'i-xe', ext: null, x0: xe, y0: yf, x1: xe, y1: D, ab: [] },
    { id: 'i-xf', ext: null, x0: xf, y0: yd, x1: xf, y1: yf, ab: [ab(yd + 0.2, yd + 1.0, 0, PORTA, 'porta')] },
    { id: 'i-yf', ext: null, x0: xe, y0: yf, x1: xg, y1: yf, ab: [ab(xe + 1.0, xe + 1.8, 0, PORTA, 'porta')] },
    { id: 'i-xg', ext: null, x0: xg, y0: yf, x1: xg, y1: D, ab: [] }
  ];
  WALLS.forEach(function (w) {
    var vert = w.x0 === w.x1, y0 = fy(w.y1), y1 = fy(w.y0);
    if (vert) w.ab = w.ab.map(function (o) { return ab(fy(o.ate), fy(o.de), o.z0, o.z1, o.tipo); }).reverse();
    w.y0 = y0; w.y1 = y1;
    if (w.ext) w.ext = [w.ext[0], -w.ext[1]];
  });

  // ---------------------------------------------------------------- cores
  var COR = {
    parede: [238, 241, 240], paredeExt: [226, 230, 229], verga: [232, 235, 234], porta: [233, 231, 225], batente: [70, 74, 78],
    pisoPol: [216, 211, 200], pisoAnti: [180, 177, 166], laje: [58, 64, 70], granito: [38, 48, 42], aluminio: [34, 36, 38],
    madeira: [168, 124, 84], tecido: [96, 118, 140], tecido2: [150, 110, 96], branco: [236, 236, 232], inox: [190, 194, 198],
    cinza: [120, 126, 132], tapete: [186, 168, 138], louca: [244, 244, 242], verde: [96, 140, 104], tapete2: [150, 92, 80]
  };

  // ---------------------------------------------------------------- geometria (pura, testável)
  function caixa(lista, x0, y0, z0, x1, y1, z1, rgb, tipo, extra) {
    var b = { x0: Math.min(x0, x1), y0: Math.min(y0, y1), z0: z0, x1: Math.max(x0, x1), y1: Math.max(y0, y1), z1: z1, rgb: rgb, tipo: tipo };
    if (extra) Object.keys(extra).forEach(function (k) { b[k] = extra[k]; });
    lista.push(b); return b;
  }
  // Parede inteira em pedaços de até 0,9 m (ordenar pedaços curtos evita erro de sobreposição na vista em 3D).
  function paredeEmPedacos(lista, w, a0, a1, z0, z1, rgb, tipo) {
    var horiz = w.y0 === w.y1, n = Math.max(1, Math.ceil((a1 - a0) / 0.9 - 1e-9)), i, p, q;
    for (i = 0; i < n; i++) {
      p = a0 + (a1 - a0) * i / n; q = a0 + (a1 - a0) * (i + 1) / n;
      if (horiz) caixa(lista, p, w.y0 - T / 2, z0, q, w.y0 + T / 2, z1, rgb, tipo, { ext: w.ext, parede: w.id });
      else caixa(lista, w.x0 - T / 2, p, z0, w.x0 + T / 2, q, z1, rgb, tipo, { ext: w.ext, parede: w.id });
    }
  }
  function moveis(L) {
    function m(x0, y0, x1, y1, z0, z1, rgb) { caixa(L, x0, fy(y0), z0, x1, fy(y1), z1, rgb, 'movel'); }
    var i;
    // varanda gourmet: bancada de apoio com tampo de granito, mesa e duas cadeiras
    m(1.2, 0.15, 1.75, 1.25, 0, 0.84, COR.cinza); m(1.17, 0.12, 1.78, 1.28, 0.84, 0.9, COR.granito);
    m(2.55, 0.4, 3.35, 1.1, 0.72, 0.76, COR.madeira); m(2.8, 0.65, 3.1, 0.85, 0, 0.72, COR.cinza);
    m(2.05, 0.6, 2.45, 1.0, 0, 0.46, COR.madeira); m(3.45, 0.6, 3.85, 1.0, 0, 0.46, COR.madeira);
    // área técnica e de serviço: equipamento, máquina de lavar e tanque
    m(0.2, 0.25, 0.8, 0.75, 0, 0.55, COR.cinza);
    m(0.14, 1.6, 0.78, 2.2, 0, 0.86, COR.louca); m(0.9, 1.55, 1.45, 2.05, 0, 0.85, COR.louca); m(0.97, 1.62, 1.38, 1.98, 0.85, 0.9, COR.cinza);
    // cozinha americana: bancada na parede com cooktop e pia, geladeira, balcão com duas banquetas
    m(0.1, 2.9, 0.75, 5.3, 0, 0.84, COR.branco); m(0.08, 2.88, 0.77, 5.32, 0.84, 0.9, COR.granito);
    m(0.14, 3.25, 0.7, 3.85, 0.9, 0.94, [28, 28, 30]); m(0.2, 4.25, 0.7, 4.95, 0.9, 0.93, COR.inox);
    m(0.1, 5.55, 0.78, 6.3, 0, 1.8, COR.inox);
    m(1.45, 4.4, 2.0, 5.7, 0, 0.95, COR.branco); m(1.43, 4.38, 2.02, 5.72, 0.95, 1.0, COR.granito);
    m(2.1, 4.55, 2.45, 4.9, 0, 0.66, COR.madeira); m(2.1, 5.2, 2.45, 5.55, 0, 0.66, COR.madeira);
    // sala de estar: tapete, sofá encostado na divisória, mesa de centro, rack com TV
    m(2.05, 1.75, 4.0, 3.3, 0, 0.012, COR.tapete);
    m(1.72, 1.8, 2.5, 3.4, 0, 0.42, COR.tecido); m(1.72, 1.8, 2.02, 3.4, 0, 0.85, COR.tecido);
    m(2.95, 2.3, 3.6, 2.95, 0, 0.4, COR.madeira);
    m(4.1, 1.95, 4.5, 3.2, 0, 0.45, COR.madeira); m(4.46, 2.1, 4.5, 3.05, 0.5, 1.1, [20, 22, 26]);
    // sala de jantar: mesa de seis lugares
    m(3.0, 4.95, 4.1, 6.45, 0.72, 0.76, COR.madeira); m(3.1, 5.05, 3.2, 5.15, 0, 0.72, COR.madeira); m(3.9, 6.25, 4.0, 6.35, 0, 0.72, COR.madeira);
    [[2.55, 5.05], [2.55, 5.65], [4.2, 5.05], [4.2, 5.65]].forEach(function (c) { m(c[0], c[1], c[0] + 0.4, c[1] + 0.4, 0, 0.46, COR.madeira); });
    // home office: bancada de trabalho e cadeira
    m(6.1, 4.95, 7.4, 5.45, 0.72, 0.76, COR.madeira); m(6.12, 4.98, 6.2, 5.42, 0, 0.72, COR.cinza); m(7.3, 4.98, 7.38, 5.42, 0, 0.72, COR.cinza); m(6.55, 4.45, 6.95, 4.85, 0, 0.45, COR.aluminio);
    // quarto: cama de casal com cabeceira, criado-mudo, guarda-roupa (por conta do comprador)
    m(5.8, 0.78, 7.3, 2.6, 0, 0.4, COR.branco); m(5.8, 0.78, 7.3, 2.6, 0.4, 0.52, COR.tecido2); m(5.8, 0.66, 7.3, 0.78, 0, 0.95, COR.madeira);
    m(5.3, 0.7, 5.7, 1.1, 0, 0.45, COR.madeira);
    m(4.75, 3.0, 7.3, 3.5, 0, 2.2, COR.madeira);
    // WC social: bancada com cuba, vaso com caixa acoplada
    m(5.0, 4.85, 5.75, 5.45, 0, 0.8, COR.branco); m(4.98, 4.83, 5.77, 5.47, 0.8, 0.85, COR.granito);
    m(5.1, 6.15, 5.55, 6.6, 0, 0.4, COR.louca); m(5.1, 6.6, 5.55, 6.74, 0.4, 0.8, COR.louca);
    // suíte: cama de casal com cabeceira na parede leste, criados-mudos, tapete, rack com TV; WC: bancada, vaso e box
    m(9.0, 4.35, 10.95, 5.45, 0, 0.012, COR.tapete2);
    m(9.35, 4.75, 11.1, 6.35, 0, 0.42, COR.branco); m(9.35, 4.75, 11.1, 6.35, 0.42, 0.54, COR.tecido2); m(11.1, 4.7, 11.2, 6.4, 0, 1.0, COR.madeira);
    m(10.7, 4.3, 11.1, 4.7, 0, 0.45, COR.madeira); m(10.7, 6.38, 11.1, 6.75, 0, 0.45, COR.madeira);
    m(9.2, 3.75, 10.9, 4.05, 0, 0.5, COR.madeira); m(9.4, 3.74, 10.7, 3.8, 0.9, 1.5, [20, 22, 26]);
    m(6.85, 5.65, 7.55, 6.2, 0, 0.8, COR.branco); m(6.83, 5.63, 7.57, 6.22, 0.8, 0.85, COR.granito);
    m(7.5, 6.3, 7.95, 6.7, 0, 0.4, COR.louca); m(7.5, 6.7, 7.95, 6.78, 0.4, 0.8, COR.louca);
    m(8.05, 5.68, 8.5, 6.72, 0, 0.04, COR.louca);
  }
  // Tudo que é desenhado: caixas (paredes, móveis, guarda-corpo), vidros e o contorno da laje.
  function geometria() {
    var caixas = [], vidros = [], mob = [];
    WALLS.forEach(function (w) {
      var horiz = w.y0 === w.y1, a0 = (horiz ? w.x0 : w.y0) - T / 2, a1 = (horiz ? w.x1 : w.y1) + T / 2;
      var cursor = a0, rgbP = w.ext ? COR.paredeExt : COR.parede;
      var abs = w.ab.slice().sort(function (p, q) { return p.de - q.de; });
      abs.forEach(function (o) {
        if (o.de > cursor + 1e-9) paredeEmPedacos(caixas, w, cursor, o.de, 0, PE, rgbP, 'parede');
        if (o.z0 > 0) paredeEmPedacos(caixas, w, o.de, o.ate, 0, o.z0, rgbP, 'parede');
        if (o.z1 < PE) paredeEmPedacos(caixas, w, o.de, o.ate, o.z1, PE, COR.verga, 'parede');
        if (o.tipo === 'janela' || o.tipo === 'balancim' || o.tipo === 'correr') vidros.push({ parede: w.id, ext: w.ext, horiz: horiz, eixo: horiz ? w.y0 : w.x0, de: o.de, ate: o.ate, z0: o.z0, z1: o.z1, tipo: o.tipo });
        if (o.tipo === 'entrada') {
          caixa(caixas, o.de, w.y0 - 0.025, 0, o.ate, w.y0 + 0.025, o.z1, COR.porta, 'porta', { ext: w.ext, parede: w.id });
          caixa(caixas, o.ate - 0.22, w.y0 + T / 2, 1.0, o.ate - 0.1, w.y0 + T / 2 + 0.03, 1.2, COR.batente, 'porta', { ext: w.ext, parede: w.id });   // fechadura
        }
        cursor = o.ate;
      });
      if (a1 > cursor + 1e-9) paredeEmPedacos(caixas, w, cursor, a1, 0, PE, rgbP, 'parede');
    });
    // guarda-corpo da varanda (alumínio preto + vidro laminado fumê, 1,20 m)
    vidros.push({ parede: 'guarda', ext: [0, 1], horiz: true, eixo: D, de: xa, ate: xc, z0: 0.1, z1: GUARDA - 0.04, tipo: 'guarda' });
    caixa(caixas, xa, D - 0.04, GUARDA - 0.05, xc + T / 2, D + 0.04, GUARDA, COR.aluminio, 'guarda', { ext: [0, 1], baixo: true });
    caixa(caixas, xa, D - 0.04, 0, xc + T / 2, D + 0.04, 0.1, COR.aluminio, 'guarda', { ext: [0, 1], baixo: true });
    [xa + 0.03, xa + (xc - xa) / 3, xa + (xc - xa) * 2 / 3, xc].forEach(function (x) { caixa(caixas, x - 0.03, D - 0.04, 0, x + 0.03, D + 0.04, GUARDA, COR.aluminio, 'guarda', { ext: [0, 1], baixo: true }); });
    moveis(mob);
    return { caixas: caixas, vidros: vidros, moveis: mob };
  }
  function areaDe(c) { var t = 0; c.rects.forEach(function (q) { t += (q[2] - q[0]) * (q[3] - q[1]); }); return Math.round(t * 100) / 100; }
  function areas() {
    var total = 0, lista = ROOMS.map(function (c) { var a = areaDe(c); total += a; return { id: c.id, n: c.n, nome: c.nome, area: a }; });
    return { lista: lista, total: Math.round(total * 100) / 100 };
  }
  // Pegada do apartamento (com as paredes): é o que se compara com os 64,25 m² do contrato.
  function pegada() {
    var a = 0; CONTORNO.forEach(function (q) { a += (q[2] - q[0]) * (q[3] - q[1]); });
    var per = xc + ya + (xf - xc) + (yd - ya) + (W - xf) + (D - yd) + W + D;
    return Math.round((a + per * T / 2) * 100) / 100;
  }
  // ---------------------------------------------------------------- câmera (ortográfica, órbita)
  // c = do alvo para a câmera; r = direita da tela; u = para cima da tela. Yaw 0 olha a fachada (y = 0) de frente.
  function base(yaw, pitch) {
    var sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
    return { c: [sy * cp, -cy * cp, sp], r: [cy, sy, 0], u: [-sy * sp, cy * sp, cp] };
  }
  var ALVO = [W / 2, D / 2, 0.9];
  function projetar(cam, x, y, z) {
    var b = cam.b || (cam.b = base(cam.yaw, cam.pitch)), dx = x - ALVO[0], dy = y - ALVO[1], dz = z - ALVO[2];
    return [cam.cx + (dx * b.r[0] + dy * b.r[1]) * cam.s, cam.cy - (dx * b.u[0] + dy * b.u[1] + dz * b.u[2]) * cam.s, dx * b.c[0] + dy * b.c[1] + dz * b.c[2]];
  }
  // Ponto do piso (z = 0) que está sob um ponto da tela.
  function planoDe(cam, px, py) {
    var b = cam.b || (cam.b = base(cam.yaw, cam.pitch)), sx = (px - cam.cx) / cam.s;
    var det = b.r[0] * b.u[1] - b.r[1] * b.u[0]; if (Math.abs(det) < 1e-6) return null;
    var syz = (cam.cy - py) / cam.s + ALVO[2] * b.u[2];   // z = 0 está ALVO[2] abaixo do alvo: soma-se de volta a parte vertical
    var dx = (sx * b.u[1] - b.r[1] * syz) / det, dy = (b.r[0] * syz - b.u[0] * sx) / det;
    return [dx + ALVO[0], dy + ALVO[1]];
  }
  function comodoEm(x, y) {
    for (var i = 0; i < ROOMS.length; i++) { var c = ROOMS[i]; for (var k = 0; k < c.rects.length; k++) { var q = c.rects[k]; if (x >= q[0] && x < q[2] && y >= q[1] && y < q[3]) return c; } }
    return null;
  }

  // ---------------------------------------------------------------- desenho
  var LUZ = (function () { var v = [0.35, -0.55, 0.76], n = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]); return [v[0] / n, v[1] / n, v[2] / n]; })();   // sol da manhã pela fachada
  var FACES = [
    { n: [1, 0, 0], v: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] },
    { n: [-1, 0, 0], v: [[0, 0, 0], [0, 1, 0], [0, 1, 1], [0, 0, 1]] },
    { n: [0, 1, 0], v: [[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]] },
    { n: [0, -1, 0], v: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
    { n: [0, 0, 1], v: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] }
  ];
  function sombra(rgb, n) {
    var d = n[0] * LUZ[0] + n[1] * LUZ[1] + n[2] * LUZ[2], k = 0.55 + 0.45 * Math.max(0, d) + (n[2] === 1 ? 0.04 : 0);
    k = Math.min(1.08, k);
    return 'rgb(' + Math.min(255, Math.round(rgb[0] * k)) + ',' + Math.min(255, Math.round(rgb[1] * k)) + ',' + Math.min(255, Math.round(rgb[2] * k)) + ')';
  }
  // Altura de corte de cada caixa conforme o modo de parede: cheio (tudo), corte (fachada voltada à câmera baixa, divisórias a 1,35 m), planta.
  function alturaMax(b, modo, hc) {
    if (b.tipo === 'movel') return modo === 'cheio' ? 99 : modo === 'corte' ? 1.15 : 0.5;   // móveis altos baixam no corte para não esconder os cômodos
    if (modo === 'cheio') return 99;
    if (modo === 'planta') return b.tipo === 'guarda' ? 99 : 0.12;
    if (b.tipo === 'guarda') return 99;
    if (b.ext) return (b.ext[0] * hc[0] + b.ext[1] * hc[1] > 0.2) ? 0.12 : 99;
    return 1.35;
  }

  function criarCena(canvas) {
    var ctx = canvas.getContext('2d'), G = geometria(), E = { yaw: 0.52, pitch: 0.84, zoom: 1, modo: 'corte', mob: true, rot: true, sel: null, auto: false, css: { w: 600, h: 420, dpr: 1 } };
    var ULT = null;
    function camera() {
      // escala que enquadra a planta inteira na tela, qualquer que seja o giro e o tamanho do canvas
      var w = E.css.w, h = E.css.h, sy = Math.abs(Math.sin(E.yaw)), cy = Math.abs(Math.cos(E.yaw)), sp = Math.sin(E.pitch), cp = Math.cos(E.pitch);
      var ex = W * cy + D * sy + 1.0, ey = (W * sy + D * cy) * sp + PE * cp + 1.0;
      var s = Math.min(w / ex, h / ey) * 0.96 * E.zoom;
      return { yaw: E.yaw, pitch: E.pitch, s: s, cx: w / 2, cy: h / 2 + (PE * cp * 0.2) * s };
    }
    function poly(pts, preench, traco, alfa) {
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath();
      if (alfa != null) ctx.globalAlpha = alfa;
      ctx.fillStyle = preench; ctx.fill();
      if (traco) { ctx.strokeStyle = traco; ctx.lineWidth = 0.8; ctx.stroke(); }
      if (alfa != null) ctx.globalAlpha = 1;
    }
    function facesDe(b, z1, cam, saida, tintar) {
      var bx = [b.x0, b.x1], by = [b.y0, b.y1], bz = [b.z0, z1], bs = cam.b, i, j, f, v, pts, prof, cor;
      for (i = 0; i < FACES.length; i++) {
        f = FACES[i]; if (f.n[0] * bs.c[0] + f.n[1] * bs.c[1] + f.n[2] * bs.c[2] <= 1e-6) continue;
        pts = []; prof = 0;
        for (j = 0; j < 4; j++) { v = f.v[j]; var p = projetar(cam, bx[v[0]], by[v[1]], bz[v[2]]); pts.push(p); prof += p[2]; }
        cor = sombra(tintar || b.rgb, f.n);
        saida.push({ pts: pts, prof: prof / 4, cor: cor, topo: f.n[2] === 1 });
      }
    }
    function desenhar() {
      var w = E.css.w, h = E.css.h, cam = camera(), bs = (cam.b = base(cam.yaw, cam.pitch)), hc = [bs.c[0], bs.c[1]], i, g;
      var hl = Math.sqrt(hc[0] * hc[0] + hc[1] * hc[1]) || 1; hc = [hc[0] / hl, hc[1] / hl];
      ULT = cam;
      ctx.setTransform(E.css.dpr, 0, 0, E.css.dpr, 0, 0); ctx.clearRect(0, 0, w, h);
      g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0c2230'); g.addColorStop(1, '#06121a'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      // laje (base)
      var lajeFaces = [];
      CONTORNO.forEach(function (q) { facesDe({ x0: q[0] - 0.3, y0: q[1] - 0.3, z0: -0.16, x1: q[2] + 0.3, y1: q[3] + 0.3, rgb: COR.laje }, 0, cam, lajeFaces); });
      lajeFaces.sort(function (a, c) { return a.prof - c.prof; }).forEach(function (f) { poly(f.pts, f.cor, f.cor); });
      // pisos (um cômodo pode ter mais de um retângulo, como a suíte em L)
      ROOMS.forEach(function (c) {
        var rgb = c.piso === 'pol' ? COR.pisoPol : COR.pisoAnti, k = 0.92 + 0.08 * Math.min(1, bs.c[2] * 1.2);
        var base1 = 'rgb(' + Math.round(rgb[0] * k) + ',' + Math.round(rgb[1] * k) + ',' + Math.round(rgb[2] * k) + ')';
        c.rects.forEach(function (q) {
          var p = [projetar(cam, q[0], q[1], 0), projetar(cam, q[2], q[1], 0), projetar(cam, q[2], q[3], 0), projetar(cam, q[0], q[3], 0)];
          poly(p, E.sel === c.id ? '#8fdcef' : base1, base1);
          // juntas do porcelanato (60 cm)
          ctx.strokeStyle = 'rgba(60,60,55,.14)'; ctx.lineWidth = 0.6; ctx.beginPath();
          var t, a, b2;
          for (t = Math.ceil(q[0] / 0.6) * 0.6; t < q[2] - 0.01; t += 0.6) { a = projetar(cam, t, q[1], 0); b2 = projetar(cam, t, q[3], 0); ctx.moveTo(a[0], a[1]); ctx.lineTo(b2[0], b2[1]); }
          for (t = Math.ceil(q[1] / 0.6) * 0.6; t < q[3] - 0.01; t += 0.6) { a = projetar(cam, q[0], t, 0); b2 = projetar(cam, q[2], t, 0); ctx.moveTo(a[0], a[1]); ctx.lineTo(b2[0], b2[1]); }
          ctx.stroke();
        });
      });
      // faces das caixas e dos vidros, do fundo para a frente
      var faces = [];
      G.caixas.forEach(function (b) {
        var zm = alturaMax(b, E.modo, hc), z1 = Math.min(b.z1, zm); if (z1 <= b.z0 + 1e-3) return;
        facesDe(b, z1, cam, faces);
      });
      if (E.mob) G.moveis.forEach(function (b) { var z1 = Math.min(b.z1, alturaMax(b, E.modo, hc)); if (z1 > b.z0 + 1e-3) facesDe(b, z1, cam, faces); });
      G.vidros.forEach(function (v) {
        var zm = v.tipo === 'guarda' ? 99 : (E.modo === 'planta' ? 0.12 : (v.ext ? ((v.ext[0] * hc[0] + v.ext[1] * hc[1] > 0.2) ? 0.12 : 99) : 1.35));
        var z1 = Math.min(v.z1, zm); if (z1 <= v.z0 + 1e-3) return;
        var p = v.horiz ? [projetar(cam, v.de, v.eixo, v.z0), projetar(cam, v.ate, v.eixo, v.z0), projetar(cam, v.ate, v.eixo, z1), projetar(cam, v.de, v.eixo, z1)]
          : [projetar(cam, v.eixo, v.de, v.z0), projetar(cam, v.eixo, v.ate, v.z0), projetar(cam, v.eixo, v.ate, z1), projetar(cam, v.eixo, v.de, z1)];
        faces.push({ pts: p, prof: (p[0][2] + p[1][2] + p[2][2] + p[3][2]) / 4 + 0.02, cor: v.tipo === 'guarda' ? 'rgb(120,150,165)' : 'rgb(70,96,112)', vidro: true });
      });
      faces.sort(function (a, c) { return a.prof - c.prof; });
      for (i = 0; i < faces.length; i++) {
        var f = faces[i];
        if (f.vidro) { poly(f.pts, f.cor, 'rgba(180,220,235,.55)', 0.42); } else poly(f.pts, f.cor, f.cor);
      }
      // contorno do cômodo selecionado
      if (E.sel) {
        var c = comodoPorId(E.sel);
        if (c) c.rects.forEach(function (r) {
          var q = [projetar(cam, r[0], r[1], 0.02), projetar(cam, r[2], r[1], 0.02), projetar(cam, r[2], r[3], 0.02), projetar(cam, r[0], r[3], 0.02)];
          ctx.beginPath(); ctx.moveTo(q[0][0], q[0][1]); for (i = 1; i < 4; i++) ctx.lineTo(q[i][0], q[i][1]); ctx.closePath();
          ctx.setLineDash([6, 4]); ctx.strokeStyle = '#37e6ff'; ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);
        });
      }
      // rótulos
      if (E.rot) {
        var fs = Math.max(10, Math.min(14, cam.s * 0.24));
        ctx.font = '600 ' + fs + 'px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
        ROOMS.forEach(function (c) {
          var p = projetar(cam, c.lab[0], c.lab[1], 0.02), tx = (c.n ? c.n + ' · ' : '') + c.curto;
          ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(2,12,18,.85)'; ctx.strokeText(tx, p[0], p[1]);
          ctx.fillStyle = E.sel === c.id ? '#8fefff' : '#f4fbff'; ctx.fillText(tx, p[0], p[1]);
          ctx.font = '500 ' + (fs - 1.5) + 'px system-ui,sans-serif'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(2,12,18,.85)';
          if (areaDe(c) >= 2.4 || E.zoom > 1.4) { var ar = fmt(areaDe(c)) + ' m²'; ctx.strokeText(ar, p[0], p[1] + fs); ctx.fillStyle = '#b6dfe9'; ctx.fillText(ar, p[0], p[1] + fs); }
          ctx.font = '600 ' + fs + 'px system-ui,sans-serif';
        });
      }
      // bússola: a fachada da varanda foi suposta voltada ao nascente (o contrato diz só "posição nascente")
      var ang = projetar({ yaw: cam.yaw, pitch: cam.pitch, s: 1, cx: 0, cy: 0, b: bs }, ALVO[0], ALVO[1] + 1, ALVO[2]), ctr = projetar({ yaw: cam.yaw, pitch: cam.pitch, s: 1, cx: 0, cy: 0, b: bs }, ALVO[0], ALVO[1], ALVO[2]);
      var vx = ang[0] - ctr[0], vy = ang[1] - ctr[1], vl = Math.sqrt(vx * vx + vy * vy) || 1, bx0 = w - 46, by0 = 46;
      ctx.beginPath(); ctx.arc(bx0, by0, 26, 0, 6.2832); ctx.fillStyle = 'rgba(2,12,18,.6)'; ctx.fill(); ctx.strokeStyle = 'rgba(55,230,255,.5)'; ctx.lineWidth = 1; ctx.stroke();
      var ex = bx0 + vx / vl * 17, ey = by0 + vy / vl * 17;
      ctx.beginPath(); ctx.moveTo(bx0 - vx / vl * 8, by0 - vy / vl * 8); ctx.lineTo(ex, ey); ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 2.4; ctx.stroke();
      ctx.beginPath(); ctx.arc(ex, ey, 4, 0, 6.2832); ctx.fillStyle = '#ffb347'; ctx.fill();
      ctx.font = '600 10px system-ui,sans-serif'; ctx.fillStyle = '#ffd699'; ctx.textAlign = 'center'; ctx.fillText('NASCENTE*', bx0, by0 + 38);
    }
    function comodoPorId(id) { for (var i = 0; i < ROOMS.length; i++) if (ROOMS[i].id === id) return ROOMS[i]; return null; }
    function selecionarEm(px, py) {
      if (!ULT) return null; var p = planoDe(ULT, px, py); if (!p) return null; var c = comodoEm(p[0], p[1]); return c ? c.id : null;
    }
    return { E: E, desenhar: desenhar, selecionarEm: selecionarEm, camera: camera };
  }

  function fmt(n) { return (Math.round(n * 100) / 100).toFixed(2).replace('.', ','); }

  // ---------------------------------------------------------------- tela
  var VISTAS = [['iso', 'Isométrica', 0.52, 0.84], ['topo', 'Topo', 0, 1.5], ['frente', 'Frente', 3.1416, 0.2], ['lado', 'Lateral', 1.5708, 0.2]];
  var MODOS = [['cheio', 'Paredes inteiras'], ['corte', 'Corte'], ['planta', 'Planta']];
  var estiloPronto = false, ativo = null;
  var CSS = '' +
    '.a3{display:flex;flex-direction:column;gap:12px}' +
    '.a3-cv{display:block;width:100%;height:min(64vh,560px);min-height:320px;border-radius:14px;border:1px solid var(--bd,#37e6ff33);touch-action:none;cursor:grab;outline:none;background:#06121a}' +
    '.a3-cv:focus-visible{border-color:var(--c,#37e6ff);box-shadow:0 0 0 2px var(--c,#37e6ff)}.a3-cv.g{cursor:grabbing}' +
    '.a3-bar{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.a3-bar small{color:var(--mut,#7fb7c4);font-size:12px;text-transform:uppercase;letter-spacing:.05em;margin-right:2px}' +
    '.a3-chip{display:inline-flex;align-items:center;min-height:42px;padding:0 13px;border-radius:99px;border:1px solid var(--bd2,#37e6ff55);background:transparent;color:var(--mut,#9cc3cd);font:inherit;font-size:14px;cursor:pointer;white-space:nowrap}' +
    '.a3-chip[aria-pressed=true]{color:var(--t,#d6f7ff);border-color:var(--c,#37e6ff);background:var(--panel2,#0e2938)}' +
    '.a3-info{border:1px solid var(--bd,#37e6ff33);background:var(--panel,#081c26);border-radius:12px;padding:12px 14px}.a3-info h3{margin:0 0 4px;font-size:15px;color:var(--c,#37e6ff)}.a3-info p{margin:4px 0;font-size:13.5px;line-height:1.5;color:var(--mut,#9cc3cd)}.a3-info b{color:var(--t,#d6f7ff)}' +
    '.a3-lista{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:6px}' +
    '.a3-c{display:flex;justify-content:space-between;align-items:center;gap:8px;min-height:44px;padding:0 12px;border-radius:10px;border:1px solid var(--bd,#37e6ff33);background:var(--panel,#081c26);color:inherit;font:inherit;font-size:13.5px;cursor:pointer;text-align:left}' +
    '.a3-c[aria-pressed=true]{border-color:var(--c,#37e6ff);background:var(--panel2,#0e2938)}.a3-c b{white-space:nowrap}' +
    '.a3-nota{font-size:12.5px;line-height:1.5;color:var(--mut,#9cc3cd);margin:0}' +
    '@media (max-width:520px){.a3-cv{height:min(56vh,430px);min-height:300px}}';

  function h(tag, at, filhos) {
    var el = document.createElement(tag);
    Object.keys(at || {}).forEach(function (k) {
      if (k === 'text') el.textContent = at[k]; else if (k === 'class') el.className = at[k];
      else if (k === 'on') Object.keys(at.on).forEach(function (v) { el.addEventListener(v, at.on[v]); });
      else if (at[k] === false || at[k] == null) { /* desligado */ } else el.setAttribute(k, at[k] === true ? '' : at[k]);
    });
    (filhos || []).forEach(function (f) { if (f) el.appendChild(typeof f === 'string' ? document.createTextNode(f) : f); });
    return el;
  }

  function parar() {
    if (!ativo) return;
    try { if (ativo.raf) cancelAnimationFrame(ativo.raf); } catch (e) { /* ok */ }
    try { if (ativo.ro) ativo.ro.disconnect(); } catch (e) { /* ok */ }
    try { window.removeEventListener('resize', ativo.aoRedimensionar); } catch (e) { /* ok */ }
    ativo = null;
  }

  // Monta a aba: devolve o elemento (o chamador o coloca na página). Chame parar() antes de trocar de aba.
  function montar() {
    parar();
    if (!estiloPronto) { var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); estiloPronto = true; }
    var cv = h('canvas', { class: 'a3-cv', tabindex: '0', role: 'img', 'aria-label': 'Maquete 3D do apartamento A301, planta do Tipo 1. Arraste para girar, role ou pince para aproximar, toque num cômodo para ver as medidas. Setas giram, mais e menos aproximam.' });
    var cena = criarCena(cv), E = cena.E, estado = { raf: 0, ro: null, aoRedimensionar: null, pend: false, ult: 0 };
    ativo = estado;
    var info = h('div', { class: 'a3-info', 'aria-live': 'polite' });
    var botoes = { vista: {}, modo: {}, tog: {}, comodo: {} };

    function pedir() { if (estado.pend || ativo !== estado) return; estado.pend = true; estado.raf = requestAnimationFrame(quadro); }
    function quadro(t) {
      estado.pend = false; if (ativo !== estado) return;
      if (!cv.isConnected) { parar(); return; }
      if (E.auto) { var dt = estado.ult ? Math.min(0.06, (t - estado.ult) / 1000) : 0.016; E.yaw += dt * 0.35; }
      estado.ult = E.auto ? t : 0;
      cena.desenhar();
      if (E.auto) pedir();
    }
    function ajustar() {
      var r = cv.getBoundingClientRect(); if (!r.width || !r.height) return;
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      E.css = { w: r.width, h: r.height, dpr: dpr };
      cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); pedir();
    }
    estado.aoRedimensionar = ajustar;
    if (typeof ResizeObserver !== 'undefined') { estado.ro = new ResizeObserver(ajustar); estado.ro.observe(cv); } else window.addEventListener('resize', ajustar);

    function marcar() {
      Object.keys(botoes.vista).forEach(function (k) { botoes.vista[k].setAttribute('aria-pressed', 'false'); });
      VISTAS.forEach(function (v) { if (Math.abs(E.yaw - v[2]) < 0.02 && Math.abs(E.pitch - v[3]) < 0.02) botoes.vista[v[0]].setAttribute('aria-pressed', 'true'); });
      Object.keys(botoes.modo).forEach(function (k) { botoes.modo[k].setAttribute('aria-pressed', String(E.modo === k)); });
      botoes.tog.mob.setAttribute('aria-pressed', String(E.mob)); botoes.tog.rot.setAttribute('aria-pressed', String(E.rot)); botoes.tog.auto.setAttribute('aria-pressed', String(E.auto));
      Object.keys(botoes.comodo).forEach(function (k) { botoes.comodo[k].setAttribute('aria-pressed', String(E.sel === k)); });
    }
    function mostrarInfo() {
      info.textContent = '';
      var c = null, i; for (i = 0; i < ROOMS.length; i++) if (ROOMS[i].id === E.sel) c = ROOMS[i];
      if (!c) {
        info.appendChild(h('h3', { text: 'Apartamento A301 · Tipo 01' }));
        info.appendChild(h('p', {}, [h('b', { text: '64,25 m² privativos' }), ' · área real total ' + fmt(AREA_REAL) + ' m² (com a parte das áreas comuns) · 2 quartos, sendo 1 suíte master, mais home office · cozinha americana · varanda gourmet · posição nascente.']));
        info.appendChild(h('p', { text: 'Planta do folder do Tipo 1 (56 unidades no empreendimento). Toque num cômodo, na maquete ou no quadro de ambientes, para ver medidas e acabamentos do memorial.' }));
        return;
      }
      info.appendChild(h('h3', { text: (c.n ? c.n + ' · ' : '') + c.nome }));
      info.appendChild(h('p', {}, [h('b', { text: fmt(areaDe(c)) + ' m²' }), c.rects.length > 1 ? ' · cômodo em L (de eixo a eixo de parede, medida estimada)' : ' · ' + fmt(c.x1 - c.x0) + ' m × ' + fmt(c.y1 - c.y0) + ' m (de eixo a eixo de parede, medida estimada)']));
      info.appendChild(h('p', { text: c.info }));
    }
    function selecionar(id) { E.sel = id; marcar(); mostrarInfo(); pedir(); }
    function vista(v) { E.yaw = v[2]; E.pitch = v[3]; E.auto = false; marcar(); pedir(); }
    function chip(txt, grupo, chave, fn) { var b = h('button', { type: 'button', class: 'a3-chip', 'aria-pressed': 'false', text: txt, on: { click: fn } }); botoes[grupo][chave] = b; return b; }

    // arrastar para girar, pinça para aproximar, toque para escolher o cômodo
    var ptrs = {}, n = 0, dist0 = 0, zoom0 = 1, mov = 0, t0 = 0;
    function distancia() { var k = Object.keys(ptrs); if (k.length < 2) return 0; var a = ptrs[k[0]], b = ptrs[k[1]]; return Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y)); }
    function lim(v, a, b) { return v < a ? a : v > b ? b : v; }
    cv.addEventListener('pointerdown', function (e) {
      try { cv.setPointerCapture(e.pointerId); } catch (x) { /* ok */ }
      ptrs[e.pointerId] = { x: e.clientX, y: e.clientY }; n = Object.keys(ptrs).length; cv.classList.add('g');
      if (n === 1) { mov = 0; t0 = Date.now(); } else { dist0 = distancia(); zoom0 = E.zoom; }
      E.auto = false; marcar();
    });
    cv.addEventListener('pointermove', function (e) {
      var p = ptrs[e.pointerId]; if (!p) return;
      var dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (n >= 2) { var d = distancia(); if (dist0 > 0 && d > 0) { E.zoom = lim(zoom0 * d / dist0, 0.5, 3.2); pedir(); } return; }
      mov += Math.abs(dx) + Math.abs(dy);
      E.yaw -= dx * 0.008; E.pitch = lim(E.pitch + dy * 0.006, 0.14, 1.53); marcar(); pedir();
    });
    function soltar(e) {
      if (!ptrs[e.pointerId]) return;
      delete ptrs[e.pointerId]; var antes = n; n = Object.keys(ptrs).length; if (!n) cv.classList.remove('g');
      if (antes === 1 && n === 0 && mov < 6 && Date.now() - t0 < 500) { var r = cv.getBoundingClientRect(); var id = cena.selecionarEm(e.clientX - r.left, e.clientY - r.top); selecionar(id === E.sel ? null : id); }
    }
    cv.addEventListener('pointerup', soltar); cv.addEventListener('pointercancel', soltar);
    cv.addEventListener('wheel', function (e) { e.preventDefault(); E.zoom = lim(E.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1), 0.5, 3.2); pedir(); }, { passive: false });
    cv.addEventListener('keydown', function (e) {
      var k = e.key, ok = true;
      if (k === 'ArrowLeft') E.yaw += 0.1; else if (k === 'ArrowRight') E.yaw -= 0.1; else if (k === 'ArrowUp') E.pitch = lim(E.pitch + 0.08, 0.14, 1.53); else if (k === 'ArrowDown') E.pitch = lim(E.pitch - 0.08, 0.14, 1.53);
      else if (k === '+' || k === '=') E.zoom = lim(E.zoom * 1.12, 0.5, 3.2); else if (k === '-') E.zoom = lim(E.zoom / 1.12, 0.5, 3.2); else ok = false;
      if (ok) { e.preventDefault(); marcar(); pedir(); }
    });

    var barVistas = h('div', { class: 'a3-bar', role: 'group', 'aria-label': 'Ponto de vista' }, [h('small', { text: 'Vista' })].concat(VISTAS.map(function (v) { return chip(v[1], 'vista', v[0], function () { vista(v); }); })));
    var barModo = h('div', { class: 'a3-bar', role: 'group', 'aria-label': 'Paredes' }, [h('small', { text: 'Paredes' })].concat(MODOS.map(function (m) { return chip(m[1], 'modo', m[0], function () { E.modo = m[0]; marcar(); pedir(); }); })));
    var barTog = h('div', { class: 'a3-bar', role: 'group', 'aria-label': 'Opções' }, [
      chip('Mobília', 'tog', 'mob', function () { E.mob = !E.mob; marcar(); pedir(); }),
      chip('Nomes', 'tog', 'rot', function () { E.rot = !E.rot; marcar(); pedir(); }),
      chip('Girar', 'tog', 'auto', function () { E.auto = !E.auto; estado.ult = 0; marcar(); pedir(); }),
      h('button', { type: 'button', class: 'a3-chip', text: '↺ Redefinir', on: { click: function () { E.zoom = 1; E.sel = null; E.modo = 'corte'; E.mob = true; E.rot = true; vista(VISTAS[0]); mostrarInfo(); } } })
    ]);
    var ordem = ROOMS.slice().sort(function (p, q) { return (p.n || 99) - (q.n || 99); });
    var lista = h('div', { class: 'a3-lista', role: 'group', 'aria-label': 'Quadro de ambientes' }, ordem.map(function (c) {
      var b = h('button', { type: 'button', class: 'a3-c', 'aria-pressed': 'false', on: { click: function () { selecionar(E.sel === c.id ? null : c.id); } } }, [h('span', { text: (c.n ? c.n + '  ' : '') + c.nome }), h('b', { text: fmt(areaDe(c)) + ' m²' })]);
      botoes.comodo[c.id] = b; return b;
    }));
    var A = areas();
    var raiz = h('div', { class: 'a3' }, [
      cv, barVistas, barModo, barTog, info,
      h('div', { class: 'a3-lista-t' }, [lista]),
      h('p', { class: 'a3-nota', text: 'Quadro de ambientes na numeração do folder (1 a 11); circulação e entrada não têm número lá. Soma dos cômodos, de eixo a eixo: ' + fmt(A.total) + ' m². Com as paredes de 13 cm, a pegada do apartamento na maquete dá ' + fmt(pegada()) + ' m², para fechar os 64,25 m² do contrato.' }),
      h('p', { class: 'a3-nota', text: 'Como foi feita: a disposição dos cômodos (quem fica ao lado de quem, onde estão a varanda, o quarto, a suíte em L, o home office, a entrada e os dois WCs) foi lida da planta baixa do folder do Tipo 1. O folder não traz cotas, então as medidas em metros são estimadas pela proporção do desenho e pelos 64,25 m². São suposições: pé-direito de 2,60 m, tamanho e posição de portas e janelas, e a varanda voltada ao nascente (*). Já vêm do memorial: paredes de 13 cm, guarda-corpo de 1,20 m, vidro fumê, porta de entrada branca e piso porcelanato (antiderrapante nas áreas molhadas). Móveis são só ilustração de escala. Vale a planta do contrato e do memorial.' })
    ]);
    mostrarInfo(); marcar();
    // dimensionar depois de entrar na página
    setTimeout(ajustar, 0); pedir();
    return raiz;
  }

  window.PaulusApto3D = {
    montar: montar, parar: parar, planta: PLANTA, paredes: WALLS, geometria: geometria, areas: areas, areaDe: areaDe, pegada: pegada,
    base: base, projetar: projetar, planoDe: planoDe, comodoEm: comodoEm
  };
})();
