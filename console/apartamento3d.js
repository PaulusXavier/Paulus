/* Paulus — aba "3D" do painel "Meu apartamento" (#ap2): maquete 3D do apartamento A301 (Tipo 01).
 *
 * Sem biblioteca e sem internet: motor 3D próprio em canvas 2D (projeção ortográfica, faces ordenadas do fundo para a frente),
 * então funciona offline no PWA. Arraste para girar, role/pince para aproximar, toque num cômodo para ver medidas e acabamentos.
 *
 * DE ONDE VÊM OS DADOS
 *  - Contrato: área privativa 64,25 m², 1 suíte, 1 quarto, banheiro social, sala de estar/jantar, cozinha com lavanderia integrada,
 *    área técnica, varanda gourmet, posição nascente.
 *  - Memorial: paredes de 13 cm, guarda-corpo de 1,20 m (alumínio preto + vidro laminado fumê), porta da varanda de correr em vidro fumê,
 *    janelas de correr de duas folhas em vidro fumê, balancins nos banheiros, porta de entrada branca, forro de gesso, granito Verde Pérola/Preto.
 *  - Site parquedoriobranco.com.br (consultado em 03/12/2026): só diz "apartamentos de 2 e 3 quartos" e lista diferenciais; NÃO traz plantas,
 *    m² nem medidas de cômodos. Por isso as DIVISÕES e MEDIDAS dos cômodos abaixo são uma interpretação: respeitam o total de 64,25 m²
 *    e a composição do contrato, mas não são a planta oficial. Para ficar exato, edite PLANTA (ou envie a planta do contrato).
 * ES5 de propósito (Safari/Android antigos). Sem innerHTML: todo texto entra por textContent. */
(function () {
  'use strict';

  // ---------------------------------------------------------------- dimensões (metros)
  var AREA_PRIV = 64.25;                 // contrato (inclui paredes e varanda)
  var W = 9.2;                           // largura (eixo x), paralela à fachada
  var D = Math.round(AREA_PRIV / W * 10000) / 10000;   // profundidade (eixo y): W × D = 64,25 m²
  var T = 0.13;                          // espessura das paredes (memorial: tijolo vazado de 13 cm)
  var PE = 2.6;                          // pé-direito assumido (forro de gesso; o memorial não informa a altura)
  var PORTA = 2.1, GUARDA = 1.2;         // altura de porta/janela alta; guarda-corpo (memorial: 1,20 m)

  // Cômodos: retângulos de eixo a eixo de parede. piso: 'pol' = porcelanato polido; 'anti' = porcelanato antiderrapante PEI 5 (memorial).
  var PLANTA = {
    largura: W, profundidade: D, areaPrivativa: AREA_PRIV, parede: T, peDireito: PE,
    comodos: [
      { id: 'varanda', nome: 'Varanda gourmet', curto: 'Varanda', x0: 0, y0: 0, x1: 4.8, y1: 1.7, piso: 'anti',
        info: 'Porcelanato antiderrapante (PEI 5). Guarda-corpo de alumínio preto com vidro laminado fumê de 1,20 m e porta de correr em vidro fumê de 8 mm. Granito nos guarda-corpos e peitoris.' },
      { id: 'sala', nome: 'Sala de estar/jantar', curto: 'Sala', x0: 0, y0: 1.7, x1: 4.8, y1: 4.6, piso: 'pol',
        info: 'Porcelanato polido liso, rodapé de 10 cm, forro de gesso, paredes em PVA fosca branco gelo. Infraestrutura de antena/TV, telefonia, internet e ar-condicionado (aparelho não incluso).' },
      { id: 'cozinha', nome: 'Cozinha', curto: 'Cozinha', x0: 0, y0: 4.6, x1: 3.0, y1: D, piso: 'pol',
        info: 'Porcelanato polido, paredes revestidas até o forro com cerâmica, bancada de granito (Verde Pérola ou Preto). Fogão, exaustor e armários por conta do comprador; a construtora entrega louças, metais e luminárias.' },
      { id: 'lav', nome: 'Lavanderia integrada / área técnica', curto: 'Lav./área téc.', x0: 3.0, y0: 4.6, x1: 4.8, y1: D, piso: 'anti',
        info: 'Porcelanato antiderrapante, paredes de cerâmica até o forro. Lavanderia integrada à cozinha e área técnica (o contrato não separa as duas medidas).' },
      { id: 'suite', nome: 'Suíte', curto: 'Suíte', x0: 4.8, y0: 0, x1: 9.2, y1: 3.1, piso: 'pol',
        info: 'Porcelanato polido, janela de correr de duas folhas em vidro fumê de 6 mm, infraestrutura de ar-condicionado, TV e telefonia. Armários embutidos por conta do comprador.' },
      { id: 'bsuite', nome: 'Banheiro da suíte', curto: 'WC suíte', x0: 7.7, y0: 3.1, x1: 9.2, y1: 4.6, piso: 'anti',
        info: 'Porcelanato antiderrapante, cerâmica até o forro, manta asfáltica, bancada de granito, balancim basculante em vidro fumê. Box e espelho por conta do comprador.' },
      { id: 'bsocial', nome: 'Banheiro social', curto: 'WC social', x0: 5.9, y0: 3.1, x1: 7.7, y1: 4.6, piso: 'anti',
        info: 'Porcelanato antiderrapante, cerâmica até o forro, manta asfáltica, bancada de granito. Box e espelho por conta do comprador.' },
      { id: 'corredor', nome: 'Hall e circulação', curto: 'Circulação', x0: 4.8, y0: 3.1, x1: 5.9, y1: D, piso: 'pol',
        info: 'Entrada pela porta de MDF com esmalte branco. O site cita fechadura digital e reconhecimento facial nas portas do condomínio; confira no contrato o que vale para a sua unidade.' },
      { id: 'quarto', nome: 'Quarto', curto: 'Quarto', x0: 5.9, y0: 4.6, x1: 9.2, y1: D, piso: 'pol',
        info: 'Porcelanato polido, janela de correr em vidro fumê, infraestrutura de ar-condicionado, TV e telefonia.' }
    ]
  };
  var ROOMS = PLANTA.comodos;

  // Paredes (eixo). ext = normal que aponta para fora (paredes de fachada). Aberturas em coordenadas do eixo da parede.
  // tipo: janela | balancim | correr (vidro) · passagem | porta (vão aberto com verga) · entrada (porta fechada).
  function ab(de, ate, z0, z1, tipo) { return { de: de, ate: ate, z0: z0, z1: z1, tipo: tipo }; }
  var WALLS = [
    { id: 'norte', ext: [0, -1], x0: 4.8, y0: 0, x1: W, y1: 0, ab: [ab(5.9, 8.1, 1.0, PORTA, 'janela')] },
    { id: 'sul', ext: [0, 1], x0: 0, y0: D, x1: W, y1: D, ab: [ab(0.8, 2.2, 1.1, PORTA, 'janela'), ab(3.4, 4.4, 1.1, PORTA, 'janela'), ab(4.95, 5.75, 0, PORTA, 'entrada'), ab(6.6, 8.6, 1.0, PORTA, 'janela')] },
    { id: 'oeste', ext: [-1, 0], x0: 0, y0: 0, x1: 0, y1: D, ab: [ab(2.4, 3.9, 1.0, PORTA, 'janela')] },
    { id: 'leste', ext: [1, 0], x0: W, y0: 0, x1: W, y1: D, ab: [ab(3.5, 4.2, 1.6, PORTA, 'balancim'), ab(5.3, 6.4, 1.0, PORTA, 'janela')] },
    { id: 'i-x48', ext: null, x0: 4.8, y0: 0, x1: 4.8, y1: D, ab: [ab(3.3, 4.3, 0, PORTA, 'passagem')] },
    { id: 'i-y17', ext: null, x0: 0, y0: 1.7, x1: 4.8, y1: 1.7, ab: [ab(0.7, 3.1, 0, PORTA, 'correr')] },
    { id: 'i-y46a', ext: null, x0: 0, y0: 4.6, x1: 4.8, y1: 4.6, ab: [ab(0.6, 2.4, 0, PORTA, 'passagem')] },
    { id: 'i-x30', ext: null, x0: 3.0, y0: 4.6, x1: 3.0, y1: D, ab: [ab(5.3, 6.1, 0, PORTA, 'porta')] },
    { id: 'i-y31', ext: null, x0: 4.8, y0: 3.1, x1: W, y1: 3.1, ab: [ab(5.0, 5.8, 0, PORTA, 'porta'), ab(8.0, 8.7, 0, PORTA, 'porta')] },
    { id: 'i-x59', ext: null, x0: 5.9, y0: 3.1, x1: 5.9, y1: D, ab: [ab(3.4, 4.2, 0, PORTA, 'porta'), ab(5.5, 6.3, 0, PORTA, 'porta')] },
    { id: 'i-x77', ext: null, x0: 7.7, y0: 3.1, x1: 7.7, y1: 4.6, ab: [] },
    { id: 'i-y46b', ext: null, x0: 5.9, y0: 4.6, x1: W, y1: 4.6, ab: [] }
  ];

  // ---------------------------------------------------------------- cores
  var COR = {
    parede: [238, 241, 240], paredeExt: [226, 230, 229], verga: [232, 235, 234], porta: [233, 231, 225], batente: [70, 74, 78],
    pisoPol: [216, 211, 200], pisoAnti: [180, 177, 166], laje: [58, 64, 70], granito: [38, 48, 42], aluminio: [34, 36, 38],
    madeira: [168, 124, 84], tecido: [96, 118, 140], tecido2: [150, 110, 96], branco: [236, 236, 232], inox: [190, 194, 198],
    cinza: [120, 126, 132], tapete: [186, 168, 138], louca: [244, 244, 242], verde: [96, 140, 104]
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
    function m(x0, y0, x1, y1, z0, z1, rgb) { caixa(L, x0, y0, z0, x1, y1, z1, rgb, 'movel'); }
    var i;
    // varanda gourmet: bancada com tampo de granito e banquetas
    m(0.2, 0.2, 2.7, 0.8, 0, 0.84, COR.cinza); m(0.15, 0.15, 2.75, 0.85, 0.84, 0.9, COR.granito);
    for (i = 0; i < 3; i++) m(0.45 + i * 0.7, 1.0, 0.78 + i * 0.7, 1.33, 0, 0.62, COR.madeira);
    // sala: tapete, rack com TV, sofá de 3 lugares, mesa de jantar com 4 cadeiras
    m(0.85, 2.1, 2.7, 3.9, 0, 0.012, COR.tapete);
    m(0.12, 2.35, 0.5, 3.55, 0, 0.45, COR.madeira); m(0.14, 2.6, 0.2, 3.3, 0.5, 1.0, [20, 22, 26]);
    m(2.3, 2.0, 3.15, 3.95, 0, 0.42, COR.tecido); m(2.95, 2.0, 3.25, 3.95, 0, 0.85, COR.tecido);
    m(3.45, 1.95, 4.55, 2.9, 0.72, 0.76, COR.madeira); m(3.7, 2.15, 4.3, 2.7, 0, 0.72, COR.madeira);
    [[3.45, 1.78], [4.05, 1.78], [3.45, 2.95], [4.05, 2.95]].forEach(function (c) { m(c[0], c[1], c[0] + 0.4, c[1] + 0.4, 0, 0.46, COR.madeira); });
    // cozinha: bancada em L com granito, pia, fogão (por conta do comprador), geladeira
    m(0.12, 4.75, 0.72, 6.85, 0, 0.84, COR.branco); m(0.1, 4.73, 0.74, 6.87, 0.84, 0.9, COR.granito);
    m(0.72, 6.25, 2.85, 6.85, 0, 0.84, COR.branco); m(0.72, 6.23, 2.87, 6.87, 0.84, 0.9, COR.granito);
    m(1.25, 6.35, 1.95, 6.75, 0.9, 0.93, COR.inox);
    m(0.14, 5.45, 0.7, 6.05, 0.9, 0.94, [28, 28, 30]);
    m(2.25, 4.78, 2.9, 5.38, 0, 1.78, COR.inox);
    // lavanderia: máquina de lavar e tanque
    m(3.2, 6.2, 3.85, 6.85, 0, 0.86, COR.louca); m(4.05, 6.2, 4.7, 6.85, 0, 0.85, COR.louca); m(4.12, 6.27, 4.63, 6.78, 0.85, 0.9, COR.cinza);
    // suíte: cama de casal com cabeceira, criados-mudos, armário (por conta do comprador)
    m(7.05, 0.85, 9.05, 2.45, 0, 0.42, COR.branco); m(7.05, 0.85, 9.05, 2.45, 0.42, 0.55, COR.tecido2); m(9.04, 0.8, 9.14, 2.5, 0, 1.0, COR.madeira);
    m(8.62, 0.4, 9.05, 0.82, 0, 0.45, COR.madeira); m(8.62, 2.48, 9.05, 2.9, 0, 0.45, COR.madeira);
    m(4.93, 0.3, 5.55, 2.5, 0, 2.35, COR.madeira);
    // quarto: cama de solteiro, escrivaninha e cadeira
    m(7.1, 5.0, 9.05, 5.95, 0, 0.4, COR.branco); m(7.1, 5.0, 9.05, 5.95, 0.4, 0.5, COR.tecido); m(9.04, 4.95, 9.14, 6.0, 0, 0.85, COR.madeira);
    m(6.0, 4.72, 7.2, 5.22, 0.72, 0.76, COR.madeira); m(6.05, 4.75, 6.12, 5.2, 0, 0.72, COR.cinza); m(7.1, 4.75, 7.17, 5.2, 0, 0.72, COR.cinza); m(6.45, 5.3, 6.85, 5.7, 0, 0.45, COR.aluminio);
    // banheiro social e da suíte: vaso, bancada de granito com cuba, área do box
    m(7.1, 3.9, 7.6, 4.42, 0, 0.4, COR.louca); m(7.35, 4.4, 7.6, 4.5, 0.4, 0.8, COR.louca);
    m(7.0, 3.18, 7.62, 3.7, 0, 0.8, COR.branco); m(6.98, 3.16, 7.64, 3.72, 0.8, 0.85, COR.granito);
    m(7.85, 4.0, 8.25, 4.5, 0, 0.4, COR.louca); m(8.1, 4.4, 8.3, 4.5, 0.4, 0.8, COR.louca);
    m(8.6, 3.9, 9.12, 4.5, 0, 0.8, COR.branco); m(8.58, 3.88, 9.14, 4.52, 0.8, 0.85, COR.granito);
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
    vidros.push({ parede: 'guarda', ext: [0, -1], horiz: true, eixo: 0, de: 0, ate: 4.8, z0: 0.1, z1: GUARDA - 0.04, tipo: 'guarda' });
    caixa(caixas, -T / 2, -0.04, GUARDA - 0.05, 4.8, 0.04, GUARDA, COR.aluminio, 'guarda', { ext: [0, -1], baixo: true });
    caixa(caixas, -T / 2, -0.04, 0, 4.8, 0.04, 0.1, COR.aluminio, 'guarda', { ext: [0, -1], baixo: true });
    [0, 1.6, 3.2, 4.8].forEach(function (x) { caixa(caixas, x - 0.03, -0.04, 0, x + 0.03, 0.04, GUARDA, COR.aluminio, 'guarda', { ext: [0, -1], baixo: true }); });
    moveis(mob);
    return { caixas: caixas, vidros: vidros, moveis: mob };
  }
  function areaDe(c) { return Math.round((c.x1 - c.x0) * (c.y1 - c.y0) * 100) / 100; }
  function areas() {
    var total = 0, lista = ROOMS.map(function (c) { var a = areaDe(c); total += a; return { id: c.id, nome: c.nome, area: a, largura: Math.round((c.x1 - c.x0) * 100) / 100, profundidade: Math.round((c.y1 - c.y0) * 100) / 100 }; });
    return { lista: lista, total: Math.round(total * 100) / 100 };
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
    for (var i = 0; i < ROOMS.length; i++) { var c = ROOMS[i]; if (x >= c.x0 && x < c.x1 && y >= c.y0 && y < c.y1) return c; }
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
      var lajeFaces = [], laje = { x0: -0.35, y0: -0.35, z0: -0.16, x1: W + 0.35, y1: D + 0.35, rgb: COR.laje };
      facesDe(laje, 0, cam, lajeFaces);
      lajeFaces.sort(function (a, c) { return a.prof - c.prof; }).forEach(function (f) { poly(f.pts, f.cor, f.cor); });
      // pisos
      ROOMS.forEach(function (c) {
        var p = [projetar(cam, c.x0, c.y0, 0), projetar(cam, c.x1, c.y0, 0), projetar(cam, c.x1, c.y1, 0), projetar(cam, c.x0, c.y1, 0)];
        var rgb = c.piso === 'pol' ? COR.pisoPol : COR.pisoAnti, k = 0.92 + 0.08 * Math.min(1, bs.c[2] * 1.2);
        var base1 = 'rgb(' + Math.round(rgb[0] * k) + ',' + Math.round(rgb[1] * k) + ',' + Math.round(rgb[2] * k) + ')';
        poly(p, E.sel === c.id ? '#8fdcef' : base1, base1);
        // juntas do porcelanato (60 cm)
        ctx.strokeStyle = 'rgba(60,60,55,.14)'; ctx.lineWidth = 0.6; ctx.beginPath();
        var t, a, b2;
        for (t = Math.ceil(c.x0 / 0.6) * 0.6; t < c.x1 - 0.01; t += 0.6) { a = projetar(cam, t, c.y0, 0); b2 = projetar(cam, t, c.y1, 0); ctx.moveTo(a[0], a[1]); ctx.lineTo(b2[0], b2[1]); }
        for (t = Math.ceil(c.y0 / 0.6) * 0.6; t < c.y1 - 0.01; t += 0.6) { a = projetar(cam, c.x0, t, 0); b2 = projetar(cam, c.x1, t, 0); ctx.moveTo(a[0], a[1]); ctx.lineTo(b2[0], b2[1]); }
        ctx.stroke();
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
        if (c) {
          var q = [projetar(cam, c.x0, c.y0, 0.02), projetar(cam, c.x1, c.y0, 0.02), projetar(cam, c.x1, c.y1, 0.02), projetar(cam, c.x0, c.y1, 0.02)];
          ctx.beginPath(); ctx.moveTo(q[0][0], q[0][1]); for (i = 1; i < 4; i++) ctx.lineTo(q[i][0], q[i][1]); ctx.closePath();
          ctx.setLineDash([6, 4]); ctx.strokeStyle = '#37e6ff'; ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);
        }
      }
      // rótulos
      if (E.rot) {
        var fs = Math.max(10, Math.min(14, cam.s * 0.24));
        ctx.font = '600 ' + fs + 'px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
        ROOMS.forEach(function (c) {
          var p = projetar(cam, (c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2, 0.02), tx = (E.zoom > 0.85 ? c.curto : c.curto);
          ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(2,12,18,.85)'; ctx.strokeText(tx, p[0], p[1]);
          ctx.fillStyle = E.sel === c.id ? '#8fefff' : '#f4fbff'; ctx.fillText(tx, p[0], p[1]);
          ctx.font = '500 ' + (fs - 1.5) + 'px system-ui,sans-serif'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(2,12,18,.85)';
          var ar = fmt(areaDe(c)) + ' m²'; ctx.strokeText(ar, p[0], p[1] + fs); ctx.fillStyle = '#b6dfe9'; ctx.fillText(ar, p[0], p[1] + fs);
          ctx.font = '600 ' + fs + 'px system-ui,sans-serif';
        });
      }
      // bússola: a fachada (varanda e suíte) foi suposta voltada ao nascente
      var ang = projetar({ yaw: cam.yaw, pitch: cam.pitch, s: 1, cx: 0, cy: 0, b: bs }, ALVO[0], ALVO[1] - 1, ALVO[2]), ctr = projetar({ yaw: cam.yaw, pitch: cam.pitch, s: 1, cx: 0, cy: 0, b: bs }, ALVO[0], ALVO[1], ALVO[2]);
      var vx = ang[0] - ctr[0], vy = ang[1] - ctr[1], vl = Math.sqrt(vx * vx + vy * vy) || 1, bx0 = w - 46, by0 = 46;
      ctx.beginPath(); ctx.arc(bx0, by0, 26, 0, 6.2832); ctx.fillStyle = 'rgba(2,12,18,.6)'; ctx.fill(); ctx.strokeStyle = 'rgba(55,230,255,.5)'; ctx.lineWidth = 1; ctx.stroke();
      var ex = bx0 + vx / vl * 17, ey = by0 + vy / vl * 17;
      ctx.beginPath(); ctx.moveTo(bx0 - vx / vl * 8, by0 - vy / vl * 8); ctx.lineTo(ex, ey); ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 2.4; ctx.stroke();
      ctx.beginPath(); ctx.arc(ex, ey, 4, 0, 6.2832); ctx.fillStyle = '#ffb347'; ctx.fill();
      ctx.font = '600 10px system-ui,sans-serif'; ctx.fillStyle = '#ffd699'; ctx.textAlign = 'center'; ctx.fillText('NASCENTE', bx0, by0 + 38);
    }
    function comodoPorId(id) { for (var i = 0; i < ROOMS.length; i++) if (ROOMS[i].id === id) return ROOMS[i]; return null; }
    function selecionarEm(px, py) {
      if (!ULT) return null; var p = planoDe(ULT, px, py); if (!p) return null; var c = comodoEm(p[0], p[1]); return c ? c.id : null;
    }
    return { E: E, desenhar: desenhar, selecionarEm: selecionarEm, camera: camera };
  }

  function fmt(n) { return (Math.round(n * 100) / 100).toFixed(2).replace('.', ','); }

  // ---------------------------------------------------------------- tela
  var VISTAS = [['iso', 'Isométrica', 0.52, 0.84], ['topo', 'Topo', 0, 1.5], ['frente', 'Frente', 0, 0.2], ['lado', 'Lateral', 1.5708, 0.2]];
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
    var cv = h('canvas', { class: 'a3-cv', tabindex: '0', role: 'img', 'aria-label': 'Maquete 3D do apartamento A301. Arraste para girar, role ou pince para aproximar, toque num cômodo para ver as medidas. Setas giram, mais e menos aproximam.' });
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
        info.appendChild(h('p', {}, [h('b', { text: '64,25 m² privativos' }), ' · 1 suíte, 1 quarto, banheiro social, sala de estar/jantar, cozinha com lavanderia integrada, área técnica e varanda gourmet · posição nascente · 1 vaga coberta.']));
        info.appendChild(h('p', { text: 'Toque num cômodo (na maquete ou na lista) para ver medidas e acabamentos do memorial.' }));
        return;
      }
      info.appendChild(h('h3', { text: c.nome }));
      info.appendChild(h('p', {}, [h('b', { text: fmt(areaDe(c)) + ' m²' }), ' · ' + fmt(c.x1 - c.x0) + ' m × ' + fmt(c.y1 - c.y0) + ' m (de eixo a eixo de parede, medida estimada)']));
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
    var lista = h('div', { class: 'a3-lista' }, ROOMS.map(function (c) {
      var b = h('button', { type: 'button', class: 'a3-c', 'aria-pressed': 'false', on: { click: function () { selecionar(E.sel === c.id ? null : c.id); } } }, [h('span', { text: c.nome }), h('b', { text: fmt(areaDe(c)) + ' m²' })]);
      botoes.comodo[c.id] = b; return b;
    }));
    var A = areas();
    var raiz = h('div', { class: 'a3' }, [
      cv, barVistas, barModo, barTog, info,
      h('div', { class: 'a3-lista-t' }, [lista]),
      h('p', { class: 'a3-nota', text: 'Soma dos cômodos: ' + fmt(A.total) + ' m², igual à área privativa do contrato (64,25 m², que inclui paredes e varanda).' }),
      h('p', { class: 'a3-nota', text: 'Atenção: o site do empreendimento não publica plantas, m² nem medidas de cômodos, só diz que há apartamentos de 2 e 3 quartos e lista os diferenciais. As divisões e medidas desta maquete são uma interpretação, feitas para fechar 64,25 m² com a composição do contrato (1 suíte, 1 quarto, banheiro social, sala, cozinha com lavanderia, área técnica e varanda). Altura de 2,60 m, a posição das portas e janelas e a fachada voltada ao nascente também são suposições. Já vêm do memorial: paredes de 13 cm, guarda-corpo de 1,20 m, vidro fumê, porta de entrada branca e piso porcelanato (antiderrapante nas áreas molhadas). Móveis são só ilustração de escala. Vale a planta do contrato e do memorial.' })
    ]);
    mostrarInfo(); marcar();
    // dimensionar depois de entrar na página
    setTimeout(ajustar, 0); pedir();
    return raiz;
  }

  window.PaulusApto3D = {
    montar: montar, parar: parar, planta: PLANTA, paredes: WALLS, geometria: geometria, areas: areas, areaDe: areaDe,
    base: base, projetar: projetar, planoDe: planoDe, comodoEm: comodoEm
  };
})();
