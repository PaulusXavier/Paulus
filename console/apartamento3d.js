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
 * MOTOR WEBGL (opcional): se o aparelho tiver WebGL, a tela troca sozinha para console/apartamento3d-gl.js (three.js em vendor/, sem internet): sol com sombras,
 *  hora do dia, noite com luzes de teto e passeio em primeira pessoa. Este arquivo continua sendo a reserva (canvas 2D) e a fonte da geometria.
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
  // direção da frente de uma peça com giro r (r = 0: para -y), no plano da maquete
  function rotFrente(r) { return r === 0 ? [0, -1] : r === 1 ? [1, 0] : r === 2 ? [0, 1] : [-1, 0]; }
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
      if (E.mob) (E.mobBoxes || G.moveis).forEach(function (b) { var z1 = Math.min(b.z1, alturaMax(b, E.modo, hc)); if (z1 > b.z0 + 1e-3) facesDe(b, z1, cam, faces); });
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
      // peça em edição: pegada no piso, vermelha (não cabe), âmbar (atrapalha porta) ou azul (ok)
      if (E.pecSel) {
        var ps = E.pecSel, rr = ps.rect, cc = ps.est === 'fora' ? '255,92,84' : ps.est === 'porta' ? '255,176,56' : '55,160,255';
        var qq = [projetar(cam, rr[0], rr[1], 0.03), projetar(cam, rr[2], rr[1], 0.03), projetar(cam, rr[2], rr[3], 0.03), projetar(cam, rr[0], rr[3], 0.03)];
        ctx.beginPath(); ctx.moveTo(qq[0][0], qq[0][1]); for (i = 1; i < 4; i++) ctx.lineTo(qq[i][0], qq[i][1]); ctx.closePath();
        ctx.globalAlpha = 0.32; ctx.fillStyle = 'rgb(' + cc + ')'; ctx.fill(); ctx.globalAlpha = 1; ctx.strokeStyle = 'rgb(' + cc + ')'; ctx.lineWidth = 2.2; ctx.stroke();
        var fr = rotFrente(ps.r), cx0 = (rr[0] + rr[2]) / 2, cy0 = (rr[1] + rr[3]) / 2, a1 = projetar(cam, cx0, cy0, 0.03), a2 = projetar(cam, cx0 + fr[0] * Math.abs(rr[2] - rr[0]) * 0.5, cy0 + fr[1] * Math.abs(rr[3] - rr[1]) * 0.5, 0.03);
        ctx.beginPath(); ctx.moveTo(a1[0], a1[1]); ctx.lineTo(a2[0], a2[1]); ctx.lineWidth = 2.5; ctx.stroke();
        ctx.beginPath(); ctx.arc(a2[0], a2[1], 3.5, 0, 6.2832); ctx.fillStyle = 'rgb(' + cc + ')'; ctx.fill();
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
    function planoEm(px, py) { return ULT ? planoDe(ULT, px, py) : null; }
    function comodoPorId(id) { for (var i = 0; i < ROOMS.length; i++) if (ROOMS[i].id === id) return ROOMS[i]; return null; }
    function selecionarEm(px, py) {
      if (!ULT) return null; var p = planoDe(ULT, px, py); if (!p) return null; var c = comodoEm(p[0], p[1]); return c ? c.id : null;
    }
    return { E: E, desenhar: desenhar, selecionarEm: selecionarEm, camera: camera, planoEm: planoEm };
  }

  function fmt(n) { return (Math.round(n * 100) / 100).toFixed(2).replace('.', ','); }

  // ---------------------------------------------------------------- tela
  var VISTAS = [['iso', 'Isométrica', 0.52, 0.84], ['topo', 'Topo', 0, 1.5], ['frente', 'Frente', 3.1416, 0.2], ['lado', 'Lateral', 1.5708, 0.2]];
  var MODOS = [['cheio', 'Paredes inteiras'], ['corte', 'Corte'], ['planta', 'Planta']];
  var estiloPronto = false, ativo = null;
  var CSS = '' +
    '.a3{display:flex;flex-direction:column;gap:12px}' +
    '.a3-cv{position:relative;overflow:hidden;display:block;width:100%;height:min(64vh,560px);min-height:320px;border-radius:14px;border:1px solid var(--bd,#37e6ff33);touch-action:none;cursor:grab;outline:none;background:#06121a;user-select:none;-webkit-user-select:none}' +
    '.a3-canvas{display:block;width:100%;height:100%}' +
    '.a3-bus{position:absolute;top:10px;right:10px;width:54px;height:54px;border-radius:50%;background:rgba(2,12,18,.62);border:1px solid rgba(55,230,255,.5);pointer-events:none;color:#ffd699;font:600 9px system-ui,sans-serif;text-align:center}' +
    '.a3-bus i{position:absolute;left:50%;top:50%;width:0;height:0;transform-origin:0 0}.a3-bus i::before{content:"";position:absolute;left:-2px;top:-22px;width:4px;height:22px;border-radius:2px;background:#ffb347}.a3-bus i::after{content:"";position:absolute;left:-5px;top:-27px;width:10px;height:10px;border-radius:50%;background:#ffb347}' +
    '.a3-bus span{position:absolute;left:0;right:0;bottom:-15px;white-space:nowrap}' +
    '.a3-sala{position:absolute;left:10px;top:10px;max-width:calc(100% - 90px);padding:6px 12px;border-radius:99px;background:rgba(2,12,18,.7);border:1px solid rgba(55,230,255,.4);color:#d6f7ff;font:600 12.5px system-ui,sans-serif;pointer-events:none;backdrop-filter:blur(4px)}.a3-sala[hidden]{display:none}' +
    '.a3-cv.full{position:fixed;inset:0;z-index:9500;width:100%;height:100vh;height:100dvh;min-height:0;max-height:none;border-radius:0;border:0}' +
    '.a3-fab{position:absolute;right:10px;top:74px;display:flex;flex-direction:column;gap:8px}.a3-fab[hidden]{display:none}' +
    '.a3-fab button{width:44px;height:44px;border-radius:50%;border:1px solid rgba(55,230,255,.5);background:rgba(2,12,18,.7);color:#d6f7ff;font-size:18px;cursor:pointer;backdrop-filter:blur(4px);touch-action:manipulation}.a3-fab button[hidden]{display:none}.a3-fab button[aria-pressed=true]{background:rgba(55,230,255,.32);border-color:#8fefff}.a3-fab button:hover{border-color:#8fefff}' +
    '.a3-mini{position:absolute;left:10px;top:46px;width:168px;height:106px;border-radius:12px;border:1px solid rgba(55,230,255,.45);background:rgba(2,12,18,.72);cursor:pointer;touch-action:none;backdrop-filter:blur(4px)}.a3-mini[hidden]{display:none}' +
    '.a3-joy{position:absolute;left:14px;bottom:14px;width:120px;height:120px;border-radius:50%;background:rgba(2,12,18,.5);border:1px solid rgba(55,230,255,.5);touch-action:none;backdrop-filter:blur(3px)}.a3-joy[hidden]{display:none}' +
    '.a3-joy span{position:absolute;color:rgba(214,247,255,.55);font-size:11px;line-height:1;pointer-events:none}.a3-joy .n{left:50%;top:7px;transform:translateX(-50%)}.a3-joy .s{left:50%;bottom:7px;transform:translateX(-50%)}.a3-joy .o{left:8px;top:50%;transform:translateY(-50%)}.a3-joy .l{right:8px;top:50%;transform:translateY(-50%)}' +
    '.a3-joy i{position:absolute;left:50%;top:50%;width:48px;height:48px;margin:-24px 0 0 -24px;border-radius:50%;background:rgba(55,230,255,.38);border:1px solid #8fefff;pointer-events:none}' +
    '.a3-tour{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);width:min(520px,calc(100% - 28px));padding:10px 14px 12px;border-radius:16px;background:rgba(2,12,18,.8);border:1px solid rgba(55,230,255,.5);color:#d6f7ff;backdrop-filter:blur(6px);box-sizing:border-box}.a3-tour[hidden]{display:none}' +
    '.a3-tour h4{margin:0;font:700 15px system-ui,sans-serif;color:#8fefff;display:flex;justify-content:space-between;gap:8px}.a3-tour h4 small{font-weight:500;color:#9fd3df;font-size:12px;white-space:nowrap}' +
    '.a3-tour p{margin:5px 0 8px;font:13px/1.45 system-ui,sans-serif;color:#cfe9ef;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}' +
    '.a3-tour-p{height:4px;border-radius:3px;background:rgba(255,255,255,.15);overflow:hidden;margin-bottom:8px}.a3-tour-p i{display:block;height:100%;width:0;background:#8fefff}' +
    '.a3-tour-b{display:flex;gap:8px;justify-content:center}.a3-tour-b button{min-width:46px;height:40px;border-radius:12px;border:1px solid rgba(55,230,255,.5);background:rgba(55,230,255,.1);color:#d6f7ff;font-size:15px;cursor:pointer;touch-action:manipulation}.a3-tour-b button:hover{border-color:#8fefff}' +
    '.a3-cv.full .a3-joy{bottom:calc(14px + env(safe-area-inset-bottom,0px))}.a3-cv.full .a3-sala{top:calc(10px + env(safe-area-inset-top,0px))}.a3-cv.full .a3-mini{top:calc(46px + env(safe-area-inset-top,0px))}.a3-cv.full .a3-fab{top:calc(74px + env(safe-area-inset-top,0px))}' +
    '.a3-chip.pri{border-color:var(--c,#37e6ff);color:var(--t,#d6f7ff)}.a3-chip[hidden]{display:none}' +
    '.a3-hora{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.a3-hora[hidden],.a3-bar[hidden]{display:none}.a3-hora input[type=range]{flex:1 1 180px;min-width:140px;min-height:42px;accent-color:var(--c,#37e6ff)}.a3-hora output{min-width:48px;font-variant-numeric:tabular-nums;color:var(--t,#d6f7ff);font-size:14px}' +
    '.a3-cv:focus-visible{border-color:var(--c,#37e6ff);box-shadow:0 0 0 2px var(--c,#37e6ff)}.a3-cv.g{cursor:grabbing}' +
    '.a3-bar{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.a3-bar small{color:var(--mut,#7fb7c4);font-size:12px;text-transform:uppercase;letter-spacing:.05em;margin-right:2px}' +
    '.a3-chip{display:inline-flex;align-items:center;min-height:42px;padding:0 13px;border-radius:99px;border:1px solid var(--bd2,#37e6ff55);background:transparent;color:var(--mut,#9cc3cd);font:inherit;font-size:14px;cursor:pointer;white-space:nowrap}' +
    '.a3-chip[aria-pressed=true]{color:var(--t,#d6f7ff);border-color:var(--c,#37e6ff);background:var(--panel2,#0e2938)}' +
    '.a3-info{border:1px solid var(--bd,#37e6ff33);background:var(--panel,#081c26);border-radius:12px;padding:12px 14px}.a3-info h3{margin:0 0 4px;font-size:15px;color:var(--c,#37e6ff)}.a3-info p{margin:4px 0;font-size:13.5px;line-height:1.5;color:var(--mut,#9cc3cd)}.a3-info b{color:var(--t,#d6f7ff)}' +
    '.a3-lista{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:6px}' +
    '.a3-c{display:flex;justify-content:space-between;align-items:center;gap:8px;min-height:44px;padding:0 12px;border-radius:10px;border:1px solid var(--bd,#37e6ff33);background:var(--panel,#081c26);color:inherit;font:inherit;font-size:13.5px;cursor:pointer;text-align:left}' +
    '.a3-c[aria-pressed=true]{border-color:var(--c,#37e6ff);background:var(--panel2,#0e2938)}.a3-c b{white-space:nowrap}' +
    '.a3-nota{font-size:12.5px;line-height:1.5;color:var(--mut,#9cc3cd);margin:0}' +
    '.a3-chip[href]{text-decoration:none}' +
    '.a3-ed{display:flex;flex-direction:column;gap:12px}.a3-ed[hidden]{display:none}.a3-ed h3{margin:0 0 6px;font-size:15px;color:var(--c,#37e6ff)}.a3-ed p{margin:4px 0;font-size:13.5px;line-height:1.5;color:var(--mut,#9cc3cd)}' +
    '.a3-cat{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:6px;margin-top:8px;max-height:260px;overflow:auto}' +
    '.a3-busca{width:100%;box-sizing:border-box;min-height:42px;padding:0 12px;margin-bottom:8px;border-radius:10px;border:1px solid var(--bd2,#37e6ff55);background:transparent;color:var(--t,#d6f7ff);font:inherit;font-size:14px}' +
    '.a3-cor{width:34px;height:34px;border-radius:50%;border:2px solid rgba(255,255,255,.25);cursor:pointer;padding:0}.a3-cor[aria-pressed=true]{border-color:var(--c,#37e6ff);box-shadow:0 0 0 2px var(--c,#37e6ff)}' +
    '.a3-num{display:flex;flex-direction:column;gap:2px;font-size:12px;color:var(--mut,#9cc3cd)}.a3-num input{width:118px;min-height:40px;padding:0 8px;border-radius:8px;border:1px solid var(--bd2,#37e6ff55);background:transparent;color:var(--t,#d6f7ff);font:inherit;font-size:14px}' +
    '.a3-perigo{border-color:#ff6b5e99;color:#ffb3ac}.a3-chip:disabled{opacity:.4;cursor:default}' +
    '.a3-inv-l{margin:4px 0;padding-left:18px;font-size:13.5px;line-height:1.55;color:var(--mut,#9cc3cd)}' +
    '@media (max-width:520px){.a3-cv{height:min(56vh,430px);min-height:300px}.a3-mini{width:128px;height:81px;top:44px}.a3-joy{width:104px;height:104px}.a3-joy i{width:42px;height:42px;margin:-21px 0 0 -21px}}';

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
    try { if (ativo.limpar) ativo.limpar(); } catch (e) { /* ok */ }
    try { if (ativo.gl) ativo.gl.destruir(); } catch (e) { /* ok */ }
    ativo = null;
  }

  // Motor WebGL (apartamento3d-gl.js, script type="module" ao lado deste): carregado uma vez, só quando a aba abre. Se falhar, fica a maquete 2D.
  var BASE_JS = (function () { try { return (document.currentScript && document.currentScript.src) || document.baseURI; } catch (e) { return ''; } })();
  var glEstado = 0, glAPI = null, glFila = [];   // 0 = ainda não pedido, 1 = carregando, 2 = indisponível
  function carregarGL(cb) {
    if (glAPI) { cb(glAPI); return; }
    if (glEstado === 2) { cb(null); return; }
    glFila.push(cb); if (glEstado === 1) return; glEstado = 1;
    var fim = function (api) {
      if (glEstado !== 1) return; glAPI = api; glEstado = api ? 0 : 2;
      var q = glFila; glFila = []; q.forEach(function (f) { try { f(api); } catch (e) { /* ok */ } });
    };
    try {
      var sc = document.createElement('script'); sc.type = 'module'; sc.src = new URL('apartamento3d-gl.js', BASE_JS || document.baseURI).href;
      sc.onload = function () { fim(window.PaulusApto3DGL || null); }; sc.onerror = function () { fim(null); };
      document.head.appendChild(sc);
      setTimeout(function () { fim(window.PaulusApto3DGL || null); }, 20000);
    } catch (e) { fim(null); }
  }
  function hora(v) { var m = Math.round(v * 60), hh = Math.floor(m / 60), mm = m % 60; return hh + ':' + (mm < 10 ? '0' : '') + mm; }
  var HORAS = [['Manhã', 8], ['Meio-dia', 12], ['Tarde', 16.5], ['Noite', 20.5]];
  var TECLAS = { ArrowUp: 'f', w: 'f', W: 'f', ArrowDown: 'b', s: 'b', S: 'b', a: 'l', A: 'l', d: 'r', D: 'r', ArrowLeft: 'gl', q: 'gl', Q: 'gl', ArrowRight: 'gr', e: 'gr', E: 'gr' };
  var DICA_ORBITA = 'Arraste para girar, role ou pince para aproximar, toque num cômodo para ver as medidas. Setas giram, + e − aproximam.';
  var DICA_CONDO = 'Condomínio: arraste para girar, role ou pince para aproximar. Esquema sem escala; a Torre A está em destaque e a ala do A301 (3º andar) em azul.';
  var DICA_PASSEIO = 'Passeio: arraste para olhar em volta e use o direcional (ou W A S D e as setas; Shift corre) para andar. Toque no mapa ou num cômodo do quadro para ir até lá andando, ou aperte ▶ Tour guiado para percorrer o apartamento sozinho.';
  // Roteiro do tour guiado: da porta de entrada pela área social, depois serviço e área íntima. O caminho entre as paradas desvia de paredes e móveis.
  var TOUR = ['entrada', 'office', 'hall', 'jantar', 'cozinha', 'servico', 'tecnica', 'sala', 'varanda', 'quarto', 'bsocial', 'suite', 'bsuite'];

  // Resumo do condomínio (memorial descritivo e site do empreendimento, consultados em 03/12/2026). Vale o contrato.
  var CONDO_RESUMO = [
    'Residencial Parque do Rio Branco (CNR Incorporadora), Boa Vista/RR: 5 torres de 4 pavimentos, 96 apartamentos tipo e 1 vaga de garagem coberta por apartamento (memorial). 1 elevador por torre, com 5 paradas.',
    'Nas torres A a D há 4 apartamentos por andar, um para cada final (01 a 04), em cruz ao redor do núcleo do elevador; a Torre E é um bloco comprido. O A301 é a Torre A, 3º andar, final 01.',
    'Áreas comuns do memorial: 5 halls sociais com elevador, área de lazer, pórtico de acesso, 2 vestiários, sala de administração, guarita, subestação e depósito de lixo. O site cita portaria 24 h, área verde, elevadores PNE, reconhecimento facial e fechaduras digitais.'
  ];
  var CONDO_NOTA = 'Esquema sem escala, desenhado a partir do croqui da aba Condomínio (foto do Mapa de Disponibilidade da CNR). A posição das torres no terreno é aproximada. Guarita, pórtico, lazer e vagas não têm posição conhecida e não foram desenhados. A orientação do sol aqui é só ilustração.';

  // Monta a aba: devolve o elemento (o chamador o coloca na página). Chame parar() antes de trocar de aba.
  // opcoes.tour = endereço do tour virtual 360° da construtora (opcional).
  function montar(opcoes) {
    parar(); opcoes = opcoes || {};
    if (!estiloPronto) { var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); estiloPronto = true; }
    var cv = h('canvas', { class: 'a3-canvas' });
    var wrap = h('div', { class: 'a3-cv', tabindex: '0', role: 'img', 'aria-label': 'Maquete 3D do apartamento A301, planta do Tipo 1. ' + DICA_ORBITA }, [cv]);
    var cena = criarCena(cv), E = cena.E, estado = { raf: 0, ro: null, aoRedimensionar: null, pend: false, ult: 0, gl: null, keys: {}, tour: null, limpar: null, fechar: null };
    E.cam = 'orbita'; E.hora = 10; E.hx = 0; E.hy = 0; E.h = 0; E.look = 0;
    ativo = estado;
    var info = h('div', { class: 'a3-info', 'aria-live': 'polite' });
    var botoes = { vista: {}, modo: {}, tog: {}, comodo: {}, cam: {}, hora: {} };
    var bus = h('div', { class: 'a3-bus', hidden: true, 'aria-hidden': 'true' }, [h('i'), h('span', { text: 'NASCENTE*' })]), busSeta = bus.firstChild;
    var salaTag = h('div', { class: 'a3-sala', hidden: true, 'aria-hidden': 'true' });
    var dica = h('p', { class: 'a3-nota', text: DICA_ORBITA });
    wrap.appendChild(bus); wrap.appendChild(salaTag);

    function pedir() { if (estado.pend || ativo !== estado) return; estado.pend = true; estado.raf = requestAnimationFrame(quadro); }
    function teclasAtivas() { var k = estado.keys; return !!(k.f || k.b || k.l || k.r || k.gl || k.gr || k.jf || k.js || k.jt); }
    function quadro(t) {
      estado.pend = false; if (ativo !== estado) return;
      if (!wrap.isConnected) { parar(); return; }
      var dt = estado.ult ? Math.min(0.06, (t - estado.ult) / 1000) : 0.016, cont = false;
      if (E.auto && E.cam !== 'passeio') { E.yaw += dt * 0.35; cont = true; }
      if (estado.gl && E.cam === 'passeio' && teclasAtivas()) { if (estado.gl.anim(dt, estado.keys)) { cont = true; vigiarSala(); } }
      if (estado.gl && E.cam === 'passeio') {
        var dtR = estado.ult ? Math.min(0.25, (t - estado.ult) / 1000) : 0.016;
        if (estado.gl.temRota() && !(estado.tour && estado.tour.pausado)) { estado.gl.seguir(dtR); cont = true; vigiarSala(); }
        if (estado.tour && tourPasso(dtR)) cont = true;
      }
      estado.ult = cont ? t : 0;
      cena.desenhar(); atualizarBussola(); desenharMini();
      if (cont) pedir();
    }
    function atualizarBussola() {
      if (!estado.gl) return;
      var ang = E.cam === 'passeio' ? -E.h : Math.atan2(Math.sin(E.yaw), Math.cos(E.yaw) * Math.sin(E.pitch));
      busSeta.style.transform = 'rotate(' + ang.toFixed(3) + 'rad)';
    }
    function vigiarSala() { var id = estado.gl.comodoAtual(); if (id !== E.sel) { E.sel = id; marcar(); mostrarInfo(); } }
    function ajustar() {
      var r = wrap.getBoundingClientRect(); if (!r.width || !r.height) return;
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      E.css = { w: r.width, h: r.height, dpr: dpr };
      if (estado.gl) estado.gl.redimensionar(r.width, r.height, dpr); else { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
      pedir();
    }
    estado.aoRedimensionar = ajustar;
    if (typeof ResizeObserver !== 'undefined') { estado.ro = new ResizeObserver(ajustar); estado.ro.observe(wrap); } else window.addEventListener('resize', ajustar);

    function marcar() {
      Object.keys(botoes.vista).forEach(function (k) { botoes.vista[k].setAttribute('aria-pressed', 'false'); });
      if (E.cam !== 'passeio') VISTAS.forEach(function (v) { if (Math.abs(E.yaw - v[2]) < 0.02 && Math.abs(E.pitch - v[3]) < 0.02) botoes.vista[v[0]].setAttribute('aria-pressed', 'true'); });
      Object.keys(botoes.modo).forEach(function (k) { botoes.modo[k].setAttribute('aria-pressed', String(E.modo === k)); });
      botoes.tog.mob.setAttribute('aria-pressed', String(E.mob)); if (botoes.tog.edit) botoes.tog.edit.setAttribute('aria-pressed', String(!!E.edit)); botoes.tog.rot.setAttribute('aria-pressed', String(E.rot)); botoes.tog.auto.setAttribute('aria-pressed', String(E.auto));
      Object.keys(botoes.comodo).forEach(function (k) { botoes.comodo[k].setAttribute('aria-pressed', String(E.sel === k)); });
      Object.keys(botoes.cam).forEach(function (k) { botoes.cam[k].setAttribute('aria-pressed', String(E.cam === k)); });
      HORAS.forEach(function (p) { if (botoes.hora[p[0]]) botoes.hora[p[0]].setAttribute('aria-pressed', String(Math.abs(E.hora - p[1]) < 0.26)); });
      var walk = E.cam === 'passeio', c = null, i; for (i = 0; i < ROOMS.length; i++) if (ROOMS[i].id === E.sel) c = ROOMS[i];
      salaTag.hidden = !(walk && c); if (walk && c) salaTag.textContent = (c.n ? c.n + ' · ' : '') + c.nome;
    }
    function mostrarInfo() {
      info.textContent = '';
      if (E.cam === 'condo') {
        info.appendChild(h('h3', { text: 'Condomínio · visão geral' }));
        CONDO_RESUMO.forEach(function (t) { info.appendChild(h('p', { text: t })); });
        info.appendChild(h('p', { text: CONDO_NOTA }));
        return;
      }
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
    function selecionar(id) {
      if (E.cam === 'passeio' && estado.gl && id) { pararTour(); if (!estado.gl.andarAte(id)) estado.gl.irPasseio(id); }
      E.sel = id; marcar(); mostrarInfo(); pedir();
    }
    function vista(v) { if (E.cam !== 'orbita') modoCam('orbita'); E.yaw = v[2]; E.pitch = v[3]; E.auto = false; marcar(); pedir(); }
    function chip(txt, grupo, chave, fn) { var b = h('button', { type: 'button', class: 'a3-chip', 'aria-pressed': 'false', text: txt, on: { click: fn } }); botoes[grupo][chave] = b; return b; }

    function modoCam(m) {
      if (m === 'passeio' && !estado.gl) return;
      if (m !== 'orbita' && E.edit) alternarEdicao(false);
      if (m !== 'passeio') { pararTour(); sairTelaCheia(); }
      E.cam = m; E.auto = false; estado.keys = {}; E.zoom = 1;
      if (m === 'condo') { E.yaw = 3.5; E.pitch = 0.72; }
      if (m === 'passeio') { estado.gl.irPasseio(E.sel || 'entrada'); E.sel = estado.gl.comodoAtual(); }
      var txt = m === 'passeio' ? DICA_PASSEIO : m === 'condo' ? DICA_CONDO : DICA_ORBITA;
      pad.hidden = m !== 'passeio'; mini.hidden = m !== 'passeio' || !miniLigado; fab.hidden = !estado.gl || m === 'condo'; btnTour.hidden = !estado.gl; bus.hidden = !estado.gl || m === 'condo'; dica.textContent = txt;
      wrap.setAttribute('aria-label', (m === 'condo' ? 'Visão 3D do condomínio. ' : 'Maquete 3D do apartamento A301, planta do Tipo 1. ') + txt);
      marcar(); mostrarInfo(); pedir();
    }
    function andar(chave, ligado) { if (ligado) interromper(); estado.keys[chave] = ligado; if (ligado) { estado.ult = 0; pedir(); } }
    function interromper() { if (estado.gl && estado.gl.temRota()) estado.gl.cancelarRota(); if (estado.tour) pararTour(); }

    // arrastar para girar (ou olhar, no passeio), pinça para aproximar, toque para escolher o cômodo
    var ptrs = {}, n = 0, dist0 = 0, zoom0 = 1, mov = 0, t0 = 0;
    function distancia() { var k = Object.keys(ptrs); if (k.length < 2) return 0; var a = ptrs[k[0]], b = ptrs[k[1]]; return Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y)); }
    function lim(v, a, b) { return v < a ? a : v > b ? b : v; }
    wrap.addEventListener('pointerdown', function (e) {
      try { wrap.setPointerCapture(e.pointerId); } catch (x) { /* ok */ }
      ptrs[e.pointerId] = { x: e.clientX, y: e.clientY }; n = Object.keys(ptrs).length; wrap.classList.add('g');
      if (n === 1) {
        mov = 0; t0 = Date.now();
        if (E.edit && E.cam === 'orbita') { var rc = wrap.getBoundingClientRect(), idp = pecaNoPonto(e.clientX - rc.left, e.clientY - rc.top); if (idp) iniciarArraste(idp, e.clientX - rc.left, e.clientY - rc.top); }
      } else { if (arraste) terminarArraste(true); dist0 = distancia(); zoom0 = E.zoom; }
      E.auto = false; marcar();
    });
    wrap.addEventListener('pointermove', function (e) {
      var p = ptrs[e.pointerId]; if (!p) return;
      var dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (arraste) { if (n === 1) { var rc2 = wrap.getBoundingClientRect(); arrastar(e.clientX - rc2.left, e.clientY - rc2.top); } return; }
      if (E.cam === 'passeio') { if (n === 1) { E.h += dx * 0.005; E.look = lim(E.look - dy * 0.004, -1.1, 1.1); pedir(); } return; }
      if (n >= 2) { var d = distancia(); if (dist0 > 0 && d > 0) { E.zoom = lim(zoom0 * d / dist0, 0.5, 3.2); pedir(); } return; }
      mov += Math.abs(dx) + Math.abs(dy);
      E.yaw -= dx * 0.008; E.pitch = lim(E.pitch + dy * 0.006, 0.14, 1.53); marcar(); pedir();
    });
    function soltar(e) {
      if (!ptrs[e.pointerId]) return;
      if (arraste && e.type === 'pointercancel') terminarArraste(true); else if (arraste) { terminarArraste(false); delete ptrs[e.pointerId]; n = Object.keys(ptrs).length; if (!n) wrap.classList.remove('g'); return; }
      delete ptrs[e.pointerId]; var antes = n; n = Object.keys(ptrs).length; if (!n) wrap.classList.remove('g');
      if (antes === 1 && n === 0 && E.cam === 'orbita' && mov < 6 && Date.now() - t0 < 500) { var r = wrap.getBoundingClientRect(); var id = cena.selecionarEm(e.clientX - r.left, e.clientY - r.top); if (E.edit && E.pec) { E.pec = null; sincronizar(); atualizarEd(); } selecionar(id === E.sel ? null : id); }
    }
    wrap.addEventListener('pointerup', soltar); wrap.addEventListener('pointercancel', soltar);
    wrap.addEventListener('wheel', function (e) {
      e.preventDefault();
      if (E.cam === 'passeio') { estado.gl.anim(0.18, { f: e.deltaY < 0, b: e.deltaY >= 0 }); vigiarSala(); pedir(); return; }
      E.zoom = lim(E.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1), 0.5, 3.2); pedir();
    }, { passive: false });
    wrap.addEventListener('keydown', function (e) {
      var k = e.key, ok = true;
      if (E.cam === 'passeio') { if (TECLAS[k]) { andar(TECLAS[k], true); e.preventDefault(); } return; }
      if (E.edit && MOB) {
        var pas = e.shiftKey ? 0.01 : 0.05, usou = true;
        if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'Z')) irHist(e.shiftKey ? 1 : -1); else if ((e.ctrlKey || e.metaKey) && (k === 'y' || k === 'Y')) irHist(1);
        else if (E.pec && (k === 'Delete' || k === 'Backspace')) excluir(); else if (E.pec && (k === 'r' || k === 'R')) girar(e.shiftKey ? -1 : 1);
        else if (E.pec && k === 'Escape') { E.pec = null; sincronizar(); atualizarEd(); }
        else if (E.pec && k === 'ArrowLeft') mover(-pas, 0); else if (E.pec && k === 'ArrowRight') mover(pas, 0); else if (E.pec && k === 'ArrowUp') mover(0, pas); else if (E.pec && k === 'ArrowDown') mover(0, -pas);
        else usou = false;
        if (usou) { e.preventDefault(); return; }
      }
      if (k === 'ArrowLeft') E.yaw += 0.1; else if (k === 'ArrowRight') E.yaw -= 0.1; else if (k === 'ArrowUp') E.pitch = lim(E.pitch + 0.08, 0.14, 1.53); else if (k === 'ArrowDown') E.pitch = lim(E.pitch - 0.08, 0.14, 1.53);
      else if (k === '+' || k === '=') E.zoom = lim(E.zoom * 1.12, 0.5, 3.2); else if (k === '-') E.zoom = lim(E.zoom / 1.12, 0.5, 3.2); else ok = false;
      if (ok) { e.preventDefault(); marcar(); pedir(); }
    });
    wrap.addEventListener('keyup', function (e) { if (TECLAS[e.key]) andar(TECLAS[e.key], false); });
    wrap.addEventListener('blur', function () { estado.keys = {}; });

    // direcional analógico (andar e correr) na tela do passeio
    var knob = h('i'), pad = h('div', { class: 'a3-joy', hidden: true, role: 'group', 'aria-label': 'Direcional para andar pelo apartamento' }, [h('span', { class: 'n', text: '▲' }), h('span', { class: 's', text: '▼' }), h('span', { class: 'o', text: '◀' }), h('span', { class: 'l', text: '▶' }), knob]);
    var joyId = null;
    function joyMover(e) {
      var r = pad.getBoundingClientRect(), R = r.width / 2 - 10, dx = (e.clientX - (r.left + r.width / 2)) / R, dy = (e.clientY - (r.top + r.height / 2)) / R, m = Math.sqrt(dx * dx + dy * dy);
      if (m > 1) { dx /= m; dy /= m; m = 1; }
      knob.style.transform = 'translate(' + (dx * R).toFixed(1) + 'px,' + (dy * R).toFixed(1) + 'px)';
      var k = estado.keys; k.js = Math.abs(dx) < 0.15 ? 0 : dx; k.jf = Math.abs(dy) < 0.15 ? 0 : -dy; k.run = m > 0.96; estado.ult = 0; pedir();
    }
    function joyFim() { joyId = null; knob.style.transform = ''; estado.keys.js = estado.keys.jf = 0; estado.keys.run = false; }
    pad.addEventListener('pointerdown', function (e) { e.stopPropagation(); e.preventDefault(); interromper(); joyId = e.pointerId; try { pad.setPointerCapture(e.pointerId); } catch (x) { /* ok */ } joyMover(e); });
    pad.addEventListener('pointermove', function (e) { if (e.pointerId === joyId) { e.stopPropagation(); joyMover(e); } });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (ev) { pad.addEventListener(ev, function (e) { if (e.pointerId === joyId) joyFim(); }); });
    wrap.appendChild(pad);

    // mapa da planta: mostra onde você está e leva até o cômodo tocado
    var miniLigado = true, mini = h('canvas', { class: 'a3-mini', hidden: true, width: 336, height: 212, role: 'img', 'aria-label': 'Mapa do apartamento: toque num cômodo para ir até lá' });
    var MM = { pad: 8, base: null }; MM.sc = Math.min((336 - 2 * MM.pad) / PLANTA.largura, (212 - 2 * MM.pad) / PLANTA.profundidade);
    MM.ox = (336 - PLANTA.largura * MM.sc) / 2; MM.oy = (212 - PLANTA.profundidade * MM.sc) / 2;
    function mx(x) { return MM.ox + x * MM.sc; } function my(y) { return MM.oy + (PLANTA.profundidade - y) * MM.sc; }
    function montarMiniBase() {
      var c = document.createElement('canvas'); c.width = 336; c.height = 212; var g = c.getContext('2d');
      ROOMS.forEach(function (r) { g.fillStyle = r.piso === 'anti' ? '#17323b' : '#1c3d49'; r.rects.forEach(function (q) { g.fillRect(mx(q[0]), my(q[3]), (q[2] - q[0]) * MM.sc, (q[3] - q[1]) * MM.sc); }); });
      g.lineCap = 'butt'; g.strokeStyle = '#9fd3df'; g.lineWidth = Math.max(3, T * MM.sc);
      WALLS.forEach(function (w) { g.beginPath(); g.moveTo(mx(w.x0), my(w.y0)); g.lineTo(mx(w.x1), my(w.y1)); g.stroke(); });
      g.globalCompositeOperation = 'destination-out';
      WALLS.forEach(function (w) { (w.ab || []).forEach(function (o) { if (o.z0 > 0.1) return; var h2 = w.y0 === w.y1; g.lineWidth = Math.max(4, T * MM.sc) + 2; g.beginPath(); if (h2) { g.moveTo(mx(o.de), my(w.y0)); g.lineTo(mx(o.ate), my(w.y0)); } else { g.moveTo(mx(w.x0), my(o.de)); g.lineTo(mx(w.x0), my(o.ate)); } g.stroke(); }); });
      g.globalCompositeOperation = 'source-over'; g.strokeStyle = '#ffb347'; g.lineWidth = 3;
      WALLS.forEach(function (w) { (w.ab || []).forEach(function (o) { if (o.z0 < 0.1 || (o.tipo !== 'janela' && o.tipo !== 'correr')) return; var h2 = w.y0 === w.y1; g.beginPath(); if (h2) { g.moveTo(mx(o.de), my(w.y0)); g.lineTo(mx(o.ate), my(w.y0)); } else { g.moveTo(mx(w.x0), my(o.de)); g.lineTo(mx(w.x0), my(o.ate)); } g.stroke(); }); });
      g.fillStyle = 'rgba(214,247,255,.7)'; g.font = '600 20px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      ROOMS.forEach(function (r) { if (r.n) g.fillText(String(r.n), mx(r.lab[0]), my(r.lab[1])); });
      MM.base = c;
    }
    function desenharMini() {
      if (mini.hidden || E.cam !== 'passeio') return;
      if (!MM.base) montarMiniBase();
      var g = mini.getContext('2d'); g.clearRect(0, 0, 336, 212); g.drawImage(MM.base, 0, 0);
      var atual = null, i; for (i = 0; i < ROOMS.length; i++) if (ROOMS[i].id === E.sel) atual = ROOMS[i];
      if (atual) { g.fillStyle = 'rgba(55,230,255,.28)'; atual.rects.forEach(function (q) { g.fillRect(mx(q[0]), my(q[3]), (q[2] - q[0]) * MM.sc, (q[3] - q[1]) * MM.sc); }); }
      var px = mx(E.hx), py = my(E.hy), a = E.h;
      g.fillStyle = 'rgba(255,179,71,.3)'; g.beginPath(); g.moveTo(px, py); g.arc(px, py, 30, -Math.PI / 2 + a - 0.6, -Math.PI / 2 + a + 0.6); g.closePath(); g.fill();
      g.fillStyle = '#ffb347'; g.strokeStyle = '#02070c'; g.lineWidth = 3; g.beginPath(); g.arc(px, py, 7, 0, 6.2832); g.stroke(); g.fill();
    }
    mini.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    mini.addEventListener('click', function (e) {
      e.stopPropagation(); if (!estado.gl) return;
      var r = mini.getBoundingClientRect(), cx = (e.clientX - r.left) / r.width * 336, cy = (e.clientY - r.top) / r.height * 212;
      var x = (cx - MM.ox) / MM.sc, y = PLANTA.profundidade - (cy - MM.oy) / MM.sc, c = comodoEm(x, y);
      if (!c) return; pararTour();
      if (!estado.gl.andarAtePonto(x, y, null) && !estado.gl.andarAte(c.id)) estado.gl.irPasseio(c.id);
      E.sel = c.id; marcar(); mostrarInfo(); pedir();
    });
    wrap.appendChild(mini);

    // tour guiado: anda sozinho de cômodo em cômodo e mostra a ficha de cada um
    var tTitulo = h('h4'), tTexto = h('p'), tBarra = h('i'), btnPlay;
    var tourCard = h('div', { class: 'a3-tour', hidden: true, role: 'group', 'aria-label': 'Tour guiado' }, [tTitulo, tTexto, h('div', { class: 'a3-tour-p' }, [tBarra]),
      h('div', { class: 'a3-tour-b' }, [
        h('button', { type: 'button', 'aria-label': 'Cômodo anterior', text: '⏮', on: { click: function () { irParada((estado.tour ? estado.tour.i : 0) - 1); } } }),
        (btnPlay = h('button', { type: 'button', 'aria-label': 'Pausar o tour', text: '❚❚', on: { click: pausarTour } })),
        h('button', { type: 'button', 'aria-label': 'Próximo cômodo', text: '⏭', on: { click: function () { irParada((estado.tour ? estado.tour.i : 0) + 1); } } }),
        h('button', { type: 'button', 'aria-label': 'Encerrar o tour', text: '✕', on: { click: function () { pararTour(); pedir(); } } })])]);
    tourCard.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    wrap.appendChild(tourCard);
    var btnTour = null;
    function salaPor(id) { for (var i = 0; i < ROOMS.length; i++) if (ROOMS[i].id === id) return ROOMS[i]; return null; }
    function mostrarTour() {
      var T = estado.tour; if (!T) { tourCard.hidden = true; return; }
      var c = salaPor(TOUR[T.i]); tourCard.hidden = false;
      tTitulo.textContent = ''; tTitulo.appendChild(document.createTextNode((c.n ? c.n + ' · ' : '') + c.nome)); tTitulo.appendChild(h('small', { text: (T.i + 1) + ' de ' + TOUR.length + ' · ' + fmt(areaDe(c)) + ' m²' }));
      tTexto.textContent = c.info; tBarra.style.width = '0%';
      if (btnPlay) { btnPlay.textContent = T.pausado ? '▶' : '❚❚'; btnPlay.setAttribute('aria-label', T.pausado ? 'Continuar o tour' : 'Pausar o tour'); }
      if (btnTour) { btnTour.setAttribute('aria-pressed', 'true'); btnTour.textContent = '■ Parar o tour'; }
    }
    function iniciarTour() {
      if (!estado.gl) return; if (E.cam !== 'passeio') modoCam('passeio'); if (E.edit) alternarEdicao(false);
      estado.gl.irPasseio(TOUR[0]); E.sel = TOUR[0];
      estado.tour = { i: 0, fase: 'olhando', t: 0, dur: 3, pausado: false }; mostrarTour(); marcar(); mostrarInfo(); estado.ult = 0; pedir();
    }
    function irParada(i) {
      var T = estado.tour; if (!T || !estado.gl) return; i = Math.max(0, Math.min(TOUR.length - 1, i));
      T.i = i; T.fase = 'andando'; T.t = 0; T.pausado = false; E.sel = TOUR[i];
      if (!estado.gl.andarAte(TOUR[i])) { estado.gl.irPasseio(TOUR[i]); T.fase = 'olhando'; T.dur = 4.5; }
      mostrarTour(); marcar(); mostrarInfo(); estado.ult = 0; pedir();
    }
    function pausarTour() { var T = estado.tour; if (!T) return; T.pausado = !T.pausado; mostrarTour(); estado.ult = 0; pedir(); }
    function pararTour() {
      if (!estado.tour) return; estado.tour = null; tourCard.hidden = true;
      if (estado.gl) estado.gl.cancelarRota();
      if (btnTour) { btnTour.setAttribute('aria-pressed', 'false'); btnTour.textContent = '▶ Tour guiado'; }
    }
    // chamado a cada quadro: chegou? espera um pouco olhando o cômodo e segue para o próximo
    function tourPasso(dt) {
      var T = estado.tour; if (!T || T.pausado) return false;
      if (T.fase === 'andando') {
        if (!estado.gl.temRota()) { T.fase = 'olhando'; T.t = 0; var c = salaPor(TOUR[T.i]); T.dur = 4.5 + c.info.length / 55; E.sel = TOUR[T.i]; marcar(); mostrarInfo(); }
        return true;
      }
      T.t += dt; tBarra.style.width = Math.min(100, T.t / T.dur * 100).toFixed(1) + '%';
      if (T.t >= T.dur) { if (T.i >= TOUR.length - 1) { pararTour(); return false; } irParada(T.i + 1); }
      return true;
    }

    // ampliar (tela cheia) e foto do ponto de vista
    var full = false;
    function telaCheia(v) { full = v; wrap.classList.toggle('full', v); document.documentElement.style.overflow = v ? 'hidden' : ''; if (btnFull) { btnFull.setAttribute('aria-pressed', String(v)); btnFull.textContent = v ? '✕' : '⛶'; btnFull.setAttribute('aria-label', v ? 'Sair da tela cheia' : 'Ampliar'); } ajustar(); }
    function sairTelaCheia() { if (full) telaCheia(false); }
    function foto() {
      if (!estado.gl) return; var url; try { url = estado.gl.foto(); } catch (e) { return; }
      var c = salaPor(E.sel), a = h('a', { href: url, download: 'apartamento-A301-' + (c ? c.id : E.cam) + '.jpg' }); a.style.display = 'none'; document.body.appendChild(a); a.click(); document.body.removeChild(a);
    }
    var btnFull = h('button', { type: 'button', 'aria-label': 'Ampliar', title: 'Ampliar a tela', 'aria-pressed': 'false', text: '⛶', on: { click: function () { telaCheia(!full); } } });
    var btnMapa = h('button', { type: 'button', 'aria-label': 'Mostrar ou esconder o mapa', title: 'Mapa da planta', 'aria-pressed': 'true', text: '🗺', on: { click: function () { miniLigado = !miniLigado; mini.hidden = !miniLigado || E.cam !== 'passeio'; btnMapa.setAttribute('aria-pressed', String(miniLigado)); pedir(); } } });
    var btnFoto = h('button', { type: 'button', 'aria-label': 'Salvar uma foto desta vista', title: 'Salvar foto', text: '📷', on: { click: foto } });
    var fab = h('div', { class: 'a3-fab', hidden: true }, [btnFull, btnFoto, btnMapa]);
    fab.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    wrap.appendChild(fab);
    function teclaGlobal(e) { if (e.key === 'Escape' && (full || estado.tour)) { e.preventDefault(); e.stopPropagation(); if (estado.tour) pararTour(); else telaCheia(false); pedir(); } }
    document.addEventListener('keydown', teclaGlobal, true);
    estado.limpar = function () { document.removeEventListener('keydown', teclaGlobal, true); document.documentElement.style.overflow = ''; };
    estado.fechar = function () { if (estado.tour) { pararTour(); pedir(); return true; } if (full) { telaCheia(false); return true; } return false; };

    var barVistas = h('div', { class: 'a3-bar', role: 'group', 'aria-label': 'Ponto de vista' }, [h('small', { text: 'Vista' })].concat(VISTAS.map(function (v) { return chip(v[1], 'vista', v[0], function () { vista(v); }); })));
    var barModo = h('div', { class: 'a3-bar', role: 'group', 'aria-label': 'Paredes' }, [h('small', { text: 'Paredes' })].concat(MODOS.map(function (m) { return chip(m[1], 'modo', m[0], function () { E.modo = m[0]; marcar(); pedir(); }); })));
    var barTog = h('div', { class: 'a3-bar', role: 'group', 'aria-label': 'Opções' }, [
      chip('Mobília', 'tog', 'mob', function () { E.mob = !E.mob; marcar(); pedir(); }),
      window.PaulusAptoMob ? chip('🛋 Mobiliar', 'tog', 'edit', function () { alternarEdicao(); }) : null,
      chip('Nomes', 'tog', 'rot', function () { E.rot = !E.rot; marcar(); pedir(); }),
      chip('Girar', 'tog', 'auto', function () { if (E.cam === 'passeio') modoCam('orbita'); E.auto = !E.auto; estado.ult = 0; marcar(); pedir(); }),
      h('button', { type: 'button', class: 'a3-chip', text: '↺ Redefinir', on: { click: function () { E.zoom = 1; E.sel = null; E.modo = 'corte'; E.mob = true; E.rot = true; pararTour(); E.hora = 10; if (E.cam !== 'orbita') modoCam('orbita'); if (estado.gl) estado.gl.aplicarHora(); sliderHora.value = String(E.hora); saidaHora.textContent = hora(E.hora); vista(VISTAS[0]); mostrarInfo(); } } })
    ]);
    // só aparecem quando o motor WebGL carrega (ver tentarGL): câmera, hora do dia
    var barCam = h('div', { class: 'a3-bar', role: 'group', 'aria-label': 'Câmera', hidden: true }, [h('small', { text: 'Câmera' }),
      chip('Órbita', 'cam', 'orbita', function () { modoCam('orbita'); }), chip('🚶 Passear', 'cam', 'passeio', function () { modoCam('passeio'); }), chip('🏢 Condomínio', 'cam', 'condo', function () { modoCam('condo'); }),
      (btnTour = h('button', { type: 'button', class: 'a3-chip pri', 'aria-pressed': 'false', hidden: true, text: '▶ Tour guiado', on: { click: function () { if (estado.tour) { pararTour(); pedir(); } else iniciarTour(); } } }))]);
    var sliderHora = h('input', { type: 'range', min: '5', max: '22', step: '0.25', value: String(E.hora), 'aria-label': 'Hora do dia, para a luz do sol' });
    var saidaHora = h('output', { text: hora(E.hora) });
    function mudarHora(v) { E.hora = v; sliderHora.value = String(v); saidaHora.textContent = hora(v); if (estado.gl) estado.gl.aplicarHora(); marcar(); pedir(); }
    sliderHora.addEventListener('input', function () { mudarHora(parseFloat(sliderHora.value)); });
    var barHora = h('div', { class: 'a3-hora', role: 'group', 'aria-label': 'Hora do dia', hidden: true }, [h('small', { class: 'a3-bar-t', text: 'Luz' })]
      .concat(HORAS.map(function (p) { return chip(p[0], 'hora', p[0], function () { mudarHora(p[1]); }); })).concat([sliderHora, saidaHora]));
    var tour = opcoes.tour ? h('a', { class: 'a3-chip', href: opcoes.tour, target: '_blank', rel: 'noopener noreferrer', text: 'Tour virtual 360° da construtora ↗' }) : null;

    // ---------------------------------------------------------------- mobiliar: editor de móveis (apartamento3d-mob.js)
    // Peças com centro (x, y), giro de 90° em 90° e medidas próprias. Arrastar encaixa na parede e em outros móveis (12 cm) e confere se cabe:
    // vermelho = não cabe (volta ao lugar), âmbar = cabe mas atrapalha uma porta, azul = ok. Tudo salvo no aparelho (e sincroniza com o resto do painel).
    var MOB = window.PaulusAptoMob || null, lay = [], hist = [], hi = -1, arraste = null, catAba = 'sala', busca = '';
    var CHAVE_MOB = 'paulus_apto3d_mob_v1';
    function lerMobLocal() { try { var s = localStorage.getItem(CHAVE_MOB); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
    if (MOB) {
      try { MOB.ligar(window.PaulusApto3D); } catch (e) { MOB = null; }
    }
    if (MOB) {
      var salvo = opcoes.mob && Array.isArray(opcoes.mob.p) ? opcoes.mob : (opcoes.salvarMob ? null : lerMobLocal());
      lay = salvo && Array.isArray(salvo.p) ? MOB.normalizar(salvo.p) : MOB.exemplo();
      hist = [JSON.stringify(MOB.serializar(lay).p)]; hi = 0;
    }
    var edMsg = h('p', { class: 'a3-nota a3-msg', role: 'status', 'aria-live': 'polite' });
    var selBox = h('div', { class: 'a3-sel' }), catGrid = h('div', { class: 'a3-cat' }), catAbas = h('div', { class: 'a3-bar', role: 'group', 'aria-label': 'Tipo de móvel' });
    var invBox = h('div', { class: 'a3-inv' });
    var campoBusca = h('input', { type: 'search', class: 'a3-busca', placeholder: 'Buscar móvel (sofá, cama, geladeira…)', 'aria-label': 'Buscar móvel no catálogo' });
    var edPanel = h('div', { class: 'a3-ed', hidden: true });
    var btnDes = null, btnRef = null;

    function cm(v) { return Math.round(v * 100); }
    function semAcento(t) { t = String(t).toLowerCase(); try { return t.normalize('NFD').replace(/[̀-ͯ]/g, ''); } catch (e) { return t; } }
    function achaPeca(id) { for (var i = 0; i < lay.length; i++) if (lay[i].id === id) return lay[i]; return null; }
    function nomeDaSala(id) { for (var i = 0; i < ROOMS.length; i++) if (ROOMS[i].id === id) return ROOMS[i].nome.toLowerCase(); return 'o apartamento'; }
    function dizerEd(t) { edMsg.textContent = t; }
    function sincronizar() {
      if (!MOB) return;
      var b = [], i, c; for (i = 0; i < lay.length; i++) { c = MOB.caixas(lay[i]); for (var k = 0; k < c.length; k++) b.push(c[k]); }
      E.mobBoxes = b; E.mobVer = (E.mobVer || 0) + 1;
      var p = E.pec ? achaPeca(E.pec) : null;
      if (p) { var v = MOB.validar(p, lay); E.pecSel = { rect: MOB.pegada(p), est: v.est, r: p.r }; } else { E.pecSel = null; if (E.pec) E.pec = null; }
      pedir();
    }
    function guardar() {
      if (!MOB) return; var m = MOB.serializar(lay);
      if (opcoes.salvarMob) { try { opcoes.salvarMob(m); } catch (e) { /* ok */ } } else { try { localStorage.setItem(CHAVE_MOB, JSON.stringify(m)); } catch (e) { /* ok */ } }
    }
    function marcarHist() {
      var s = JSON.stringify(MOB.serializar(lay).p); if (s === hist[hi]) return;
      hist = hist.slice(0, hi + 1); hist.push(s); if (hist.length > 80) hist.shift(); hi = hist.length - 1; guardar(); atualizarEd();
    }
    function irHist(d) {
      var n = hi + d; if (n < 0 || n >= hist.length) return;
      hi = n; lay = MOB.normalizar(JSON.parse(hist[hi])); if (E.pec && !achaPeca(E.pec)) E.pec = null;
      guardar(); sincronizar(); atualizarEd(); dizerEd(d < 0 ? 'Desfeito.' : 'Refeito.');
    }
    function estadoTxt(est) { return est === 'fora' ? 'não cabe' : est === 'porta' ? 'atrapalha porta' : 'cabe'; }

    function escolher(id) { E.pec = id; sincronizar(); atualizarEd(); if (id) { var p = achaPeca(id), v = MOB.validar(p, lay); dizerEd(MOB.def(p.t).nome + ': ' + v.msg); } }
    function adicionar(t) {
      var c = MOB.def(t), salaId = E.sel || MOB.salaPadrao[c.cat] || 'sala', r = MOB.posicionarNoComodo(t, salaId, lay);
      if (!r || !r.cabe) { dizerEd('Não achei lugar livre em ' + nomeDaSala(salaId) + ' para ' + c.nome.toLowerCase() + '. Escolha outro cômodo na maquete ou libere espaço.'); return; }
      var p = MOB.nova(t, r.lugar.x, r.lugar.y, r.lugar.r); lay.push(p); E.pec = p.id; marcarHist(); sincronizar(); atualizarEd();
      var v = MOB.validar(p, lay); dizerEd('Coloquei em ' + nomeDaSala(r.sala) + ': ' + c.nome + '. Arraste para ajustar. ' + (v.est === 'porta' ? v.msg : ''));
    }
    function girar(d) {
      var p = E.pec && achaPeca(E.pec); if (!p) return; var ant = { r: p.r, x: p.x, y: p.y };
      p.r = (p.r + d + 4) & 3; var l = MOB.acharLugar(p, lay, 0.4);
      if (!l) { p.r = ant.r; dizerEd('Não dá para girar aqui: bate em algo.'); return; }
      p.x = l.x; p.y = l.y; marcarHist(); sincronizar(); atualizarEd(); dizerEd('Girado. ' + MOB.validar(p, lay).msg);
    }
    function mover(dx, dy) {
      var p = E.pec && achaPeca(E.pec); if (!p) return; var ant = { x: p.x, y: p.y };
      p.x = Math.round((p.x + dx) * 1000) / 1000; p.y = Math.round((p.y + dy) * 1000) / 1000; var v = MOB.validar(p, lay);
      if (v.est === 'fora') { p.x = ant.x; p.y = ant.y; dizerEd('Não dá para mover: ' + v.msg.toLowerCase()); return; }
      marcarHist(); sincronizar(); atualizarEd(); dizerEd(v.msg);
    }
    function excluir() {
      var p = E.pec && achaPeca(E.pec); if (!p) return; var nome = MOB.def(p.t).nome;
      lay = lay.filter(function (q) { return q.id !== p.id; }); E.pec = null; marcarHist(); sincronizar(); atualizarEd(); dizerEd('Excluído: ' + nome + '. Dá para desfazer.');
    }
    function duplicar() {
      var p = E.pec && achaPeca(E.pec); if (!p) return;
      var c = MOB.nova(p.t, p.x + 0.2, p.y - 0.2, p.r, { w: p.w, d: p.d, h: p.h, c: p.c, z: p.z }); Object.keys(c).forEach(function (k) { if (c[k] == null) delete c[k]; });
      var l = MOB.acharLugar(c, lay, 1.2, 0.1);
      if (!l) { dizerEd('Não achei lugar livre perto para a cópia.'); return; }
      c.x = l.x; c.y = l.y; lay.push(c); E.pec = c.id; marcarHist(); sincronizar(); atualizarEd(); dizerEd('Cópia criada ao lado.');
    }
    function trocarCor(rgb) {
      var p = E.pec && achaPeca(E.pec); if (!p) return; if (rgb) p.c = rgb; else delete p.c; marcarHist(); sincronizar(); atualizarEd();
    }
    function mudarMedida(campo, valor) {
      var p = E.pec && achaPeca(E.pec); if (!p) return; var ant = { w: p.w, d: p.d, h: p.h, p: p.p, x: p.x, y: p.y };
      if (campo === 'p') { if (valor > 0) p.p = Math.round(valor * 100) / 100; else delete p.p; marcarHist(); atualizarEd(); return; }
      if (!(valor >= 5 && valor <= 600)) { dizerEd('Use uma medida entre 5 e 600 cm.'); atualizarEd(); return; }
      p[campo] = valor / 100; var l = MOB.acharLugar(p, lay, 0.4);
      if (!l) { p.w = ant.w; p.d = ant.d; p.h = ant.h; if (p.w == null) delete p.w; if (p.d == null) delete p.d; if (p.h == null) delete p.h; dizerEd('Com essa medida a peça não cabe aí.'); atualizarEd(); return; }
      p.x = l.x; p.y = l.y; marcarHist(); sincronizar(); atualizarEd(); dizerEd('Medida mudada. ' + MOB.validar(p, lay).msg);
    }
    function usarExemplo() { lay = MOB.exemplo(); E.pec = null; marcarHist(); sincronizar(); atualizarEd(); dizerEd('Layout de exemplo restaurado. Dá para desfazer.'); }
    function esvaziar() { lay = []; E.pec = null; marcarHist(); sincronizar(); atualizarEd(); dizerEd('Apartamento esvaziado. Dá para desfazer.'); }

    // ---- arrastar peças (só na órbita, com a edição ligada)
    function pontoPiso(px, py) { return cena.planoEm ? cena.planoEm(px, py) : null; }
    function pecaNoPonto(px, py) {
      if (!MOB) return null;
      if (cena.pecaEm) { var id = cena.pecaEm(px, py); if (id) return id; }
      var p = pontoPiso(px, py); if (!p) return null; var melhor = null, am = 1e9, i, q, a;
      for (i = 0; i < lay.length; i++) {
        if (MOB.def(lay[i].t).chao && E.pec !== lay[i].id) { /* tapete: só pega se nada mais estiver ali (abaixo) */ }
        q = MOB.pegada(lay[i]); if (p[0] >= q[0] - 0.04 && p[0] <= q[2] + 0.04 && p[1] >= q[1] - 0.04 && p[1] <= q[3] + 0.04) {
          a = (q[2] - q[0]) * (q[3] - q[1]) + (MOB.def(lay[i].t).chao ? 100 : 0); if (a < am) { am = a; melhor = lay[i].id; }
        }
      }
      return melhor;
    }
    function iniciarArraste(id, px, py) {
      var p = achaPeca(id), f = pontoPiso(px, py); if (!p || !f) return false;
      arraste = { id: id, dx: f[0] - p.x, dy: f[1] - p.y, x0: p.x, y0: p.y, moveu: false }; E.pec = id; sincronizar(); atualizarEd(); return true;
    }
    function arrastar(px, py) {
      var p = achaPeca(arraste.id), f = pontoPiso(px, py); if (!p || !f) return;
      var c = { id: p.id, t: p.t, x: f[0] - arraste.dx, y: f[1] - arraste.dy, r: p.r, w: p.w, d: p.d, h: p.h, z: p.z }, s = MOB.encaixar(c, lay);
      if (Math.abs(c.x - arraste.x0) + Math.abs(c.y - arraste.y0) > 0.03) arraste.moveu = true;
      p.x = s.x; p.y = s.y; var v = MOB.validar(p, lay); arraste.est = v.est; arraste.msg = v.msg;
      dizerEd(v.msg + (s.colou ? ' (encaixou)' : '')); sincronizar();
    }
    function terminarArraste(cancelar) {
      if (!arraste) return; var a = arraste, p = achaPeca(a.id); arraste = null; if (!p) return;
      if (!a.moveu) { sincronizar(); return; }
      var v = MOB.validar(p, lay);
      if (cancelar || v.est === 'fora') { p.x = a.x0; p.y = a.y0; sincronizar(); dizerEd((cancelar ? 'Movimento cancelado.' : 'Não cabe aí: ' + v.msg.replace(/\.$/, '').toLowerCase() + '. Voltou ao lugar.')); return; }
      marcarHist(); sincronizar(); atualizarEd(); dizerEd(MOB.def(p.t).nome + ': ' + v.msg);
    }

    // ---- painel
    function botaoEd(txt, rot, fn, extra) { return h('button', { type: 'button', class: 'a3-chip' + (extra ? ' ' + extra : ''), 'aria-label': rot, title: rot, text: txt, on: { click: fn } }); }
    function atualizarCatalogo() {
      catAbas.textContent = ''; catGrid.textContent = '';
      var q = semAcento(busca.trim());
      if (!q) MOB.cats.forEach(function (c) { var b = h('button', { type: 'button', class: 'a3-chip', 'aria-pressed': String(catAba === c[0]), text: c[1], on: { click: function () { catAba = c[0]; atualizarCatalogo(); } } }); catAbas.appendChild(b); });
      var lista = MOB.catalogo.filter(function (it) { return q ? semAcento(it.nome).indexOf(q) >= 0 : it.cat === catAba; });
      if (!lista.length) catGrid.appendChild(h('p', { class: 'a3-nota', text: 'Nenhum móvel com esse nome.' }));
      lista.forEach(function (it) {
        catGrid.appendChild(h('button', { type: 'button', class: 'a3-c', title: 'Colocar ' + it.nome, on: { click: function () { adicionar(it.t); } } },
          [h('span', { text: it.nome }), h('b', { text: cm(it.w) + '×' + cm(it.d) + ' cm' })]));
      });
    }
    function campoNum(rot, valor, fn, passo) {
      var inp = h('input', { type: 'number', inputmode: 'decimal', min: '0', step: passo || '1', value: String(valor), 'aria-label': rot });
      inp.addEventListener('change', function () { fn(parseFloat(String(inp.value).replace(',', '.'))); });
      return h('label', { class: 'a3-num' }, [h('span', { text: rot }), inp]);
    }
    function atualizarSel() {
      selBox.textContent = ''; var p = E.pec && achaPeca(E.pec);
      if (!p) { selBox.appendChild(h('p', { class: 'a3-nota', text: 'Toque numa peça na maquete para mexer nela: arraste para mover, ou use os botões. Para colocar um móvel, escolha no catálogo (ele vai para o cômodo marcado na maquete).' })); return; }
      var d = MOB.def(p.t), m = MOB.dims(p), v = MOB.validar(p, lay);
      selBox.appendChild(h('h3', { text: d.nome + ' · ' + cm(m.w) + '×' + cm(m.d) + '×' + cm(m.h) + ' cm · ' + estadoTxt(v.est) }));
      selBox.appendChild(h('div', { class: 'a3-bar' }, [
        botaoEd('⟲ Girar', 'Girar 90° para a esquerda', function () { girar(1); }), botaoEd('⟳ Girar', 'Girar 90° para a direita', function () { girar(-1); }),
        botaoEd('◀', 'Mover 5 cm para a esquerda', function () { mover(-0.05, 0); }), botaoEd('▶', 'Mover 5 cm para a direita', function () { mover(0.05, 0); }),
        botaoEd('▲', 'Mover 5 cm para o fundo da planta', function () { mover(0, 0.05); }), botaoEd('▼', 'Mover 5 cm para a frente da planta', function () { mover(0, -0.05); }),
        botaoEd('⧉ Copiar', 'Duplicar a peça', duplicar), botaoEd('🗑 Excluir', 'Excluir a peça', excluir, 'a3-perigo')
      ]));
      var cores = h('div', { class: 'a3-bar', role: 'group', 'aria-label': 'Cor da peça' }, [h('small', { text: 'Cor' })]);
      MOB.paleta.forEach(function (c) {
        var atual = p.c && p.c[0] === c[1][0] && p.c[1] === c[1][1] && p.c[2] === c[1][2];
        var b = h('button', { type: 'button', class: 'a3-cor', 'aria-label': c[0], title: c[0], 'aria-pressed': String(!!atual), on: { click: function () { trocarCor(c[1]); } } });
        b.style.background = 'rgb(' + c[1].join(',') + ')'; cores.appendChild(b);
      });
      cores.appendChild(botaoEd('Cor original', 'Voltar à cor original da peça', function () { trocarCor(null); }));
      selBox.appendChild(cores);
      selBox.appendChild(h('div', { class: 'a3-bar' }, [campoNum('Largura (cm)', cm(m.w), function (v) { mudarMedida('w', v); }), campoNum('Profundidade (cm)', cm(m.d), function (v) { mudarMedida('d', v); }),
        campoNum('Altura (cm)', cm(m.h), function (v) { mudarMedida('h', v); }), campoNum('Preço (R$, opcional)', p.p || '', function (v) { mudarMedida('p', v); }, '0.01')]));
    }
    function moeda(v) { return 'R$ ' + (Math.round(v * 100) / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
    function atualizarInv() {
      invBox.textContent = ''; var inv = MOB.inventario(lay);
      invBox.appendChild(h('h3', { text: 'Inventário · ' + inv.pecas + (inv.pecas === 1 ? ' peça' : ' peças') }));
      if (!inv.linhas.length) { invBox.appendChild(h('p', { class: 'a3-nota', text: 'Nada no apartamento. Escolha móveis no catálogo.' })); return; }
      var ul = h('ul', { class: 'a3-inv-l' });
      inv.linhas.forEach(function (l) { ul.appendChild(h('li', { text: l.n + '× ' + l.nome + ' · ' + cm(l.w) + '×' + cm(l.d) + '×' + cm(l.h) + ' cm' + (l.preco ? ' · ' + moeda(l.preco) : '') })); });
      invBox.appendChild(ul);
      if (inv.total) invBox.appendChild(h('p', { class: 'a3-nota', text: 'Soma dos preços que você informou (' + inv.comPreco + (inv.comPreco === 1 ? ' peça' : ' peças') + '): ' + moeda(inv.total) + '.' }));
    }
    function atualizarEd() {
      if (!MOB) return; atualizarSel(); atualizarInv();
      if (btnDes) btnDes.disabled = hi <= 0; if (btnRef) btnRef.disabled = hi >= hist.length - 1;
    }
    campoBusca.addEventListener('input', function () { busca = campoBusca.value; atualizarCatalogo(); });
    if (MOB) {
      btnDes = botaoEd('↶ Desfazer', 'Desfazer (Ctrl+Z)', function () { irHist(-1); }); btnRef = botaoEd('↷ Refazer', 'Refazer (Ctrl+Y)', function () { irHist(1); });
      edPanel.appendChild(h('div', { class: 'a3-info' }, [
        h('h3', { text: 'Mobiliar o apartamento' }),
        h('p', { text: 'Arraste as peças na maquete (a vista de topo ajuda). Elas encaixam na parede e nos outros móveis. Azul: cabe. Âmbar: cabe, mas atrapalha uma porta. Vermelho: não cabe, e a peça volta ao lugar.' }),
        h('div', { class: 'a3-bar' }, [btnDes, btnRef, botaoEd('Layout de exemplo', 'Voltar ao layout de exemplo', usarExemplo), botaoEd('Esvaziar', 'Tirar todos os móveis', esvaziar)]),
        edMsg
      ]));
      edPanel.appendChild(h('div', { class: 'a3-info' }, [h('h3', { text: 'Catálogo' }), campoBusca, catAbas, catGrid, h('p', { class: 'a3-nota', text: 'Medidas típicas de mercado, sem marca. Servem para ver se cabe; confira sempre no local e no projeto.' })]));
      edPanel.appendChild(h('div', { class: 'a3-info' }, [selBox])); edPanel.appendChild(h('div', { class: 'a3-info' }, [invBox]));
      atualizarCatalogo(); atualizarEd(); sincronizar();
    }
    function alternarEdicao(ligado) {
      if (!MOB) return; E.edit = ligado == null ? !E.edit : !!ligado;
      if (E.edit) { if (E.cam !== 'orbita') modoCam('orbita'); E.mob = true; }
      else { terminarArraste(true); E.pec = null; E.pecSel = null; }
      edPanel.hidden = !E.edit; sincronizar(); marcar(); pedir();
    }

    var ordem = ROOMS.slice().sort(function (p, q) { return (p.n || 99) - (q.n || 99); });
    var lista = h('div', { class: 'a3-lista', role: 'group', 'aria-label': 'Quadro de ambientes' }, ordem.map(function (c) {
      var b = h('button', { type: 'button', class: 'a3-c', 'aria-pressed': 'false', on: { click: function () { if (E.cam === 'condo') modoCam('orbita'); selecionar(E.cam === 'passeio' ? c.id : (E.sel === c.id ? null : c.id)); } } }, [h('span', { text: (c.n ? c.n + '  ' : '') + c.nome }), h('b', { text: fmt(areaDe(c)) + ' m²' })]);
      botoes.comodo[c.id] = b; return b;
    }));
    var A2 = areas();
    var notaLuz = h('p', { class: 'a3-nota', hidden: true, text: 'Luz: o sol segue a posição de dezembro em Boa Vista (latitude ≈ 2,8° N). A varanda foi suposta voltada ao nascente (o contrato diz só "posição nascente"), então o sol da manhã entra pelo lado da varanda; se a orientação real for outra, a sombra muda. À noite acendem as luzes de teto. É simulação de iluminação, sem os prédios do entorno.' });
    var raiz = h('div', { class: 'a3' }, [
      wrap, dica, barCam, barVistas, barModo, barTog, edPanel, barHora, notaLuz, tour ? h('div', { class: 'a3-bar' }, [tour]) : null, info,
      h('div', { class: 'a3-lista-t' }, [lista]),
      h('p', { class: 'a3-nota', text: 'Quadro de ambientes na numeração do folder (1 a 11); circulação e entrada não têm número lá. Soma dos cômodos, de eixo a eixo: ' + fmt(A2.total) + ' m². Com as paredes de 13 cm, a pegada do apartamento na maquete dá ' + fmt(pegada()) + ' m², para fechar os 64,25 m² do contrato.' }),
      h('p', { class: 'a3-nota', text: 'Como foi feita: a disposição dos cômodos (quem fica ao lado de quem, onde estão a varanda, o quarto, a suíte em L, o home office, a entrada e os dois WCs) foi lida da planta baixa do folder do Tipo 1. O folder não traz cotas, então as medidas em metros são estimadas pela proporção do desenho e pelos 64,25 m². São suposições: pé-direito de 2,60 m, tamanho e posição de portas e janelas, e a varanda voltada ao nascente (*). Já vêm do memorial: paredes de 13 cm, guarda-corpo de 1,20 m, vidro fumê, porta de entrada branca e piso porcelanato (antiderrapante nas áreas molhadas). Móveis são só ilustração de escala. Portas internas aparecem como vãos abertos. Vale a planta do contrato e do memorial.' })
    ]);
    mostrarInfo(); marcar();

    // troca para o motor WebGL quando ele estiver pronto e o aparelho aguentar; se algo falhar, continua a maquete 2D
    function tentarGL() {
      carregarGL(function (api) {
        if (!api || ativo !== estado || estado.gl) return;
        var cv3 = h('canvas', { class: 'a3-canvas' }), g = null;
        try {
          wrap.insertBefore(cv3, cv); g = api.criar(cv3, E);
          var antigo = cv; cv = cv3; wrap.removeChild(antigo);
          cena = { E: E, desenhar: g.desenhar, selecionarEm: g.selecionarEm, planoEm: g.planoEm, pecaEm: g.pecaEm };
          estado.gl = g;
        } catch (err) { try { if (cv3.parentNode) cv3.parentNode.removeChild(cv3); } catch (x) { /* ok */ } if (g) { try { g.destruir(); } catch (x) { /* ok */ } } estado.gl = null; return; }
        bus.hidden = false; barCam.hidden = false; barHora.hidden = false; notaLuz.hidden = false; fab.hidden = false; btnTour.hidden = false; marcar(); ajustar(); pedir();
      });
    }
    // dimensionar depois de entrar na página
    setTimeout(function () { ajustar(); tentarGL(); }, 0); pedir();
    return raiz;
  }

  window.PaulusApto3D = {
    montar: montar, parar: parar, fechar: function () { return !!(ativo && ativo.fechar && ativo.fechar()); }, planta: PLANTA, paredes: WALLS, geometria: geometria, areas: areas, areaDe: areaDe, pegada: pegada,
    base: base, projetar: projetar, planoDe: planoDe, comodoEm: comodoEm
  };
})();
