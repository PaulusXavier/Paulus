/* Paulus — mobília do apartamento (aba "3D" do painel "Meu apartamento", #ap2).
 *
 * Parte PURA (sem DOM, sem three.js): catálogo de móveis, regras de encaixe e de colisão, layout de exemplo, inventário e (de)serialização.
 * A tela (apartamento3d.js) e os dois motores (WebGL e canvas 2D) só desenham o que sai daqui.
 *
 * COORDENADAS: as mesmas da maquete (metros; x para a direita, y para o fundo/varanda; o desenho do folder espelhado em y).
 * Cada peça tem centro (x, y), giro r (0 a 3, de 90° em 90°, anti-horário visto de cima) e, opcionalmente, w/d/h próprios (m), cor principal, preço.
 * Em r = 0 a FRENTE da peça olha para -y (para baixo no desenho do folder) e as COSTAS ficam em +y.
 * Medidas dos móveis são típicas de mercado (sem marca); servem para ver se cabe, não substituem a medição no local.
 * ES5 de propósito (Safari/Android antigos). */
(function () {
  'use strict';

  // ---------------------------------------------------------------- cores
  var NOMES = {
    madeira: [168, 124, 84], madeiraEsc: [110, 78, 52], branco: [236, 236, 232], preto: [30, 31, 34], inox: [190, 194, 198], cinza: [120, 126, 132],
    louca: [244, 244, 242], granito: [38, 48, 42], tela: [20, 22, 26], verde: [84, 130, 92], vidro: [130, 160, 176], terracota: [176, 100, 80]
  };
  var PALETA = [
    ['Branco', [236, 236, 232]], ['Bege', [214, 196, 168]], ['Cinza claro', [170, 174, 178]], ['Cinza escuro', [88, 92, 98]], ['Preto', [34, 35, 38]],
    ['Madeira clara', [190, 148, 102]], ['Madeira média', [150, 104, 66]], ['Madeira escura', [96, 66, 44]],
    ['Azul', [80, 112, 150]], ['Verde', [90, 130, 98]], ['Terracota', [176, 100, 80]], ['Mostarda', [206, 164, 70]]
  ];
  function clamp8(v) { return Math.max(0, Math.min(255, Math.round(v))); }
  function mult(c, k) { return [clamp8(c[0] * k), clamp8(c[1] * k), clamp8(c[2] * k)]; }
  function cor(k, main) {
    if (k === 'c') return main; if (k === 'c-') return mult(main, 0.72); if (k === 'c+') return mult(main, 1.14);
    if (typeof k === 'string') return NOMES[k] || main; return k;
  }

  // ---------------------------------------------------------------- catálogo
  // partes(w, d, h) devolve caixas no sistema local da peça: [u0, v0, u1, v1, z0, z1, cor], u de 0 a w (esquerda->direita) e v de 0 a d (frente->costas).
  // 'c' = cor principal (a que o usuário troca), 'c-' mais escura, 'c+' mais clara; ou nome em NOMES; ou [r,g,b].
  function B(u0, v0, u1, v1, z0, z1, c) { return [u0, v0, u1, v1, z0, z1, c]; }
  function pernas(w, d, z1, e, c, ins) {
    ins = ins == null ? 0.03 : ins;
    return [B(ins, ins, ins + e, ins + e, 0, z1, c), B(w - ins - e, ins, w - ins, ins + e, 0, z1, c), B(ins, d - ins - e, ins + e, d - ins, 0, z1, c), B(w - ins - e, d - ins - e, w - ins, d - ins, 0, z1, c)];
  }
  function sofa(w, d, h) {
    var a = Math.min(0.2, w * 0.16), enc = d * 0.72;
    return [B(0.05, 0.05, w - 0.05, d - 0.05, 0, 0.12, 'preto'), B(0, 0, w, d, 0.12, 0.42, 'c'), B(0, enc, w, d, 0.42, h, 'c'),
      B(0, 0, a, enc, 0.42, 0.66, 'c-'), B(w - a, 0, w, enc, 0.42, 0.66, 'c-'), B(a, 0.02, w - a, enc, 0.42, 0.5, 'c+')];
  }
  function mesa(w, d, h) { return [B(0, 0, w, d, h - 0.04, h, 'c')].concat(pernas(w, d, h - 0.04, 0.06, 'c-', 0.05)); }
  function cadeira(w, d, h) { return [B(0, 0, w, d, h * 0.48, h * 0.52, 'c'), B(0, d - 0.04, w, d, h * 0.52, h, 'c')].concat(pernas(w, d, h * 0.48, 0.035, 'c-', 0.01)); }
  function banqueta(w, d, h) { return [B(0, 0, w, d, h - 0.05, h, 'c')].concat(pernas(w, d, h - 0.05, 0.03, 'preto', 0.04)); }
  // armário/balcão com tampo (topo = cor do tampo) e rodapé recuado
  function corpo(w, d, h, topo, sem) {
    var z0 = sem ? 0 : 0.08, l = [];
    if (!sem) l.push(B(0.03, 0.03, w - 0.03, d - 0.03, 0, 0.08, 'preto'));
    l.push(B(0, 0, w, d, z0, h - 0.04, 'c'), B(-0.01, -0.01, w + 0.01, d + 0.01, h - 0.04, h, topo || 'c+'));
    var n = Math.max(1, Math.round(w / 0.45)), i;
    for (i = 1; i < n; i++) l.push(B(w * i / n - 0.004, -0.004, w * i / n + 0.004, 0.004, z0 + 0.04, h - 0.08, 'c-'));
    l.push(B(w * 0.5 - 0.1, -0.012, w * 0.5 + 0.1, 0, h - 0.2, h - 0.185, 'inox'));
    return l;
  }
  function pia(w, d, h) {
    var l = corpo(w, d, h, 'granito');
    l.push(B(w * 0.12, d * 0.2, w * 0.5, d * 0.8, h - 0.005, h + 0.005, 'inox'), B(w * 0.76, d * 0.78, w * 0.8, d * 0.9, h, h + 0.22, 'inox'));
    return l;
  }
  function fogao(w, d, h) {
    var l = [B(0, 0, w, d, 0.03, h - 0.02, 'c'), B(0.03, 0.2, w - 0.03, d - 0.03, h - 0.02, h, 'preto'), B(0.04, 0.04, w - 0.04, 0.12, h - 0.2, h - 0.17, 'preto'), B(0.04, 0.1, w - 0.04, 0.14, 0.12, h - 0.26, 'tela')];
    var q = [[0.25, 0.4], [0.75, 0.4], [0.25, 0.75], [0.75, 0.75]], i;
    for (i = 0; i < 4; i++) l.push(B(w * q[i][0] - 0.05, d * q[i][1] - 0.05, w * q[i][0] + 0.05, d * q[i][1] + 0.05, h, h + 0.015, 'cinza'));
    return l;
  }
  function geladeira(w, d, h) {
    var cut = h * 0.34;
    return [B(0, 0, w, d, 0.03, h, 'c'), B(0.02, -0.006, w - 0.02, 0.004, cut - 0.008, cut + 0.008, 'preto'), B(w - 0.09, -0.03, w - 0.07, 0, h * 0.5, h * 0.9, 'cinza'), B(w - 0.09, -0.03, w - 0.07, 0, cut + 0.1, h * 0.46, 'cinza')];
  }
  function maquina(w, d, h) { return [B(0, 0, w, d, 0, h, 'c'), B(w * 0.5 - 0.17, -0.012, w * 0.5 + 0.17, 0, h * 0.28, h * 0.62, 'tela'), B(0.03, -0.012, w - 0.03, 0, h - 0.1, h - 0.04, 'cinza')]; }
  function tanque(w, d, h) { return [B(0, 0, w, d, 0, h - 0.18, 'c'), B(0, 0, w, d, h - 0.18, h, 'c'), B(0.06, 0.06, w - 0.06, d - 0.06, h - 0.012, h + 0.002, 'cinza')]; }
  function vaso(w, d, h) { return [B(0.04, 0, w - 0.04, d - 0.2, 0, 0.4, 'c'), B(0.02, 0.08, w - 0.02, d - 0.22, 0.4, 0.43, 'cinza'), B(0.03, d - 0.2, w - 0.03, d, 0.3, h, 'c')]; }
  function cama(w, d, h) {
    return [B(0, 0, w, d, 0.1, 0.3, 'madeiraEsc'), B(0.02, 0.02, w - 0.02, d - 0.08, 0.3, 0.5, 'branco'), B(0.01, 0.02, w - 0.01, d * 0.7, 0.5, 0.54, 'c'),
      B(0, d - 0.08, w, d, 0.1, h, 'c-'), B(0.08, d * 0.7 + 0.04, w / 2 - 0.04, d - 0.1, 0.5, 0.6, 'branco'), B(w / 2 + 0.04, d * 0.7 + 0.04, w - 0.08, d - 0.1, 0.5, 0.6, 'branco')];
  }
  function camaSolt(w, d, h) { return [B(0, 0, w, d, 0.1, 0.3, 'madeiraEsc'), B(0.02, 0.02, w - 0.02, d - 0.06, 0.3, 0.48, 'branco'), B(0.01, 0.02, w - 0.01, d * 0.7, 0.48, 0.52, 'c'), B(0, d - 0.06, w, d, 0.1, h, 'c-'), B(0.1, d * 0.7 + 0.04, w - 0.1, d - 0.1, 0.48, 0.57, 'branco')]; }
  function armarioAlto(w, d, h) {
    var l = [B(0, 0, w, d, 0.04, h, 'c'), B(0.03, 0.03, w - 0.03, d - 0.03, 0, 0.04, 'preto')], n = Math.max(2, Math.round(w / 0.5)), i;
    for (i = 1; i < n; i++) l.push(B(w * i / n - 0.004, -0.006, w * i / n + 0.004, 0.002, 0.1, h - 0.06, 'c-'));
    for (i = 0; i < n; i += 2) l.push(B(w * (i + 1) / n - 0.05, -0.02, w * (i + 1) / n - 0.035, 0, h * 0.45, h * 0.58, 'inox'));
    return l;
  }
  function comoda(w, d, h) { return corpo(w, d, h, 'c+').concat([B(0.02, -0.006, w - 0.02, 0.004, h * 0.5, h * 0.5 + 0.012, 'c-')]); }
  function estante(w, d, h) {
    var l = [B(0, 0, 0.03, d, 0, h, 'c'), B(w - 0.03, 0, w, d, 0, h, 'c'), B(0.03, d - 0.02, w - 0.03, d, 0, h, 'c-')], n = Math.max(3, Math.round(h / 0.4)), i;
    for (i = 0; i <= n; i++) l.push(B(0.03, 0, w - 0.03, d - 0.02, i * (h - 0.03) / n, i * (h - 0.03) / n + 0.03, 'c'));
    return l;
  }
  function tvParede(w, d, h) { return [B(0, 0, w, d, 0, h, 'preto'), B(0.02, -0.004, w - 0.02, 0.004, 0.02, h - 0.02, 'tela')]; }
  function tvRack(w, d, h) { return [B(w * 0.35, 0.04, w * 0.65, d, 0, 0.03, 'preto'), B(w * 0.46, d * 0.5, w * 0.54, d * 0.8, 0.03, 0.1, 'preto'), B(0, d * 0.5 - 0.02, w, d * 0.5 + 0.03, 0.08, h, 'preto'), B(0.02, d * 0.5 - 0.024, w - 0.02, d * 0.5 - 0.018, 0.1, h - 0.02, 'tela')]; }
  function tapete(w, d) { return [B(0, 0, w, d, 0, 0.012, 'c'), B(0.06, 0.06, w - 0.06, d - 0.06, 0.012, 0.014, 'c+')]; }
  function luminaria(w, d, h) { return [B(w * 0.2, d * 0.2, w * 0.8, d * 0.8, 0, 0.03, 'preto'), B(w * 0.45, d * 0.45, w * 0.55, d * 0.55, 0.03, h - 0.3, 'preto'), B(0, 0, w, d, h - 0.3, h, 'c+')]; }
  function planta(w, d, h) { return [B(0.05, 0.05, w - 0.05, d - 0.05, 0, h * 0.4, 'terracota'), B(0.02, 0.02, w - 0.02, d - 0.02, h * 0.4, h, 'verde')]; }
  function condensadora(w, d, h) { return [B(0, 0, w, d, 0, h, 'c'), B(0.08, -0.012, w - 0.08, 0, 0.08, h - 0.08, 'preto'), B(0.04, 0, 0.1, d, 0, 0.05, 'preto'), B(w - 0.1, 0, w - 0.04, d, 0, 0.05, 'preto')]; }
  function boxBanho(w, d) { return [B(0, 0, w, d, 0, 0.04, 'c'), B(0.08, 0.08, w - 0.08, d - 0.08, 0.04, 0.045, 'cinza')]; }
  function mesaTrab(w, d, h) { return [B(0, 0, w, d, h - 0.04, h, 'c'), B(0, 0, 0.04, d, 0, h - 0.04, 'c-'), B(w - 0.04, 0, w, d, 0, h - 0.04, 'c-'), B(0.04, d - 0.03, w - 0.04, d, 0.3, h - 0.04, 'c-')]; }
  function cadEscr(w, d, h) { return [B(w * 0.45, d * 0.45, w * 0.55, d * 0.55, 0, 0.45, 'preto'), B(0.04, 0.04, w - 0.04, d * 0.5, 0.01, 0.06, 'preto'), B(0.04, 0.04, w - 0.04, d - 0.06, 0.45, 0.5, 'c'), B(0.06, d - 0.08, w - 0.06, d - 0.03, 0.5, h, 'c')]; }
  function poltrona(w, d, h) { return sofa(w, d, h); }

  // cat: sala | jantar | cozinha | quarto | escritorio | servico | banheiro | varanda
  var CATS = [['sala', 'Sala'], ['jantar', 'Jantar'], ['cozinha', 'Cozinha'], ['quarto', 'Quarto'], ['escritorio', 'Escritório'], ['servico', 'Serviço'], ['banheiro', 'Banheiro'], ['varanda', 'Varanda']];
  var SALA_PADRAO = { sala: 'sala', jantar: 'jantar', cozinha: 'cozinha', quarto: 'quarto', escritorio: 'office', servico: 'servico', banheiro: 'bsocial', varanda: 'varanda' };
  // z = altura em que a peça fica do chão (TV sobre rack, armário aéreo); chao = peça rasa que não conta como obstáculo (tapete, base de box).
  var ITENS = [
    { t: 'sofa3', nome: 'Sofá 3 lugares', cat: 'sala', w: 2.1, d: 0.92, h: 0.88, c: [96, 118, 140], partes: sofa },
    { t: 'sofa2', nome: 'Sofá 2 lugares', cat: 'sala', w: 1.6, d: 0.9, h: 0.86, c: [150, 110, 96], partes: sofa },
    { t: 'poltrona', nome: 'Poltrona', cat: 'sala', w: 0.82, d: 0.84, h: 0.86, c: [206, 164, 70], partes: poltrona },
    { t: 'mesaCentro', nome: 'Mesa de centro', cat: 'sala', w: 1.0, d: 0.6, h: 0.4, c: [168, 124, 84], partes: mesa },
    { t: 'mesaLateral', nome: 'Mesa lateral', cat: 'sala', w: 0.45, d: 0.45, h: 0.5, c: [168, 124, 84], partes: mesa },
    { t: 'rack', nome: 'Rack de TV', cat: 'sala', w: 1.8, d: 0.4, h: 0.5, c: [168, 124, 84], partes: function (w, d, h) { return corpo(w, d, h, 'c+', true); } },
    { t: 'tvRack', nome: 'TV 50" (sobre o rack)', cat: 'sala', w: 1.12, d: 0.2, h: 0.66, z: 0.5, c: [30, 31, 34], partes: tvRack },
    { t: 'tvParede', nome: 'TV de parede', cat: 'sala', w: 1.12, d: 0.06, h: 0.66, z: 1.0, c: [30, 31, 34], partes: tvParede },
    { t: 'estante', nome: 'Estante', cat: 'sala', w: 0.9, d: 0.32, h: 1.8, c: [168, 124, 84], partes: estante },
    { t: 'aparador', nome: 'Aparador', cat: 'sala', w: 1.2, d: 0.4, h: 0.8, c: [190, 148, 102], partes: comoda },
    { t: 'tapete', nome: 'Tapete', cat: 'sala', w: 2.0, d: 1.4, h: 0.014, c: [186, 168, 138], chao: true, partes: tapete },
    { t: 'luminaria', nome: 'Luminária de piso', cat: 'sala', w: 0.35, d: 0.35, h: 1.5, c: [236, 236, 232], partes: luminaria },
    { t: 'vasoPlanta', nome: 'Vaso de planta', cat: 'sala', w: 0.4, d: 0.4, h: 1.0, c: [90, 130, 98], partes: planta },

    { t: 'mesaJantar6', nome: 'Mesa de jantar 6 lugares', cat: 'jantar', w: 1.6, d: 0.9, h: 0.76, c: [168, 124, 84], partes: mesa },
    { t: 'mesaJantar4', nome: 'Mesa de jantar 4 lugares', cat: 'jantar', w: 1.2, d: 0.8, h: 0.76, c: [190, 148, 102], partes: mesa },
    { t: 'cadeira', nome: 'Cadeira', cat: 'jantar', w: 0.42, d: 0.45, h: 0.9, c: [168, 124, 84], partes: cadeira },
    { t: 'buffet', nome: 'Buffet / aparador', cat: 'jantar', w: 1.4, d: 0.45, h: 0.85, c: [96, 66, 44], partes: comoda },

    { t: 'geladeira', nome: 'Geladeira', cat: 'cozinha', w: 0.7, d: 0.75, h: 1.8, c: [190, 194, 198], partes: geladeira },
    { t: 'fogao', nome: 'Fogão 4 bocas', cat: 'cozinha', w: 0.58, d: 0.62, h: 0.9, c: [190, 194, 198], partes: fogao },
    { t: 'pia', nome: 'Gabinete com pia', cat: 'cozinha', w: 1.4, d: 0.6, h: 0.9, c: [236, 236, 232], partes: pia },
    { t: 'gabinete', nome: 'Gabinete de cozinha', cat: 'cozinha', w: 1.0, d: 0.6, h: 0.9, c: [236, 236, 232], partes: function (w, d, h) { return corpo(w, d, h, 'granito'); } },
    { t: 'aereo', nome: 'Armário aéreo', cat: 'cozinha', w: 1.0, d: 0.35, h: 0.7, z: 1.4, c: [236, 236, 232], partes: function (w, d, h) { return corpo(w, d, h, 'c', true); } },
    { t: 'ilha', nome: 'Balcão / ilha', cat: 'cozinha', w: 1.3, d: 0.55, h: 0.95, c: [236, 236, 232], partes: function (w, d, h) { return corpo(w, d, h, 'granito'); } },
    { t: 'banqueta', nome: 'Banqueta', cat: 'cozinha', w: 0.38, d: 0.38, h: 0.66, c: [168, 124, 84], partes: banqueta },

    { t: 'cama', nome: 'Cama de casal', cat: 'quarto', w: 1.6, d: 2.05, h: 0.95, c: [150, 110, 96], partes: cama },
    { t: 'camaSolt', nome: 'Cama de solteiro', cat: 'quarto', w: 0.9, d: 1.95, h: 0.8, c: [80, 112, 150], partes: camaSolt },
    { t: 'criado', nome: 'Criado-mudo', cat: 'quarto', w: 0.45, d: 0.4, h: 0.45, c: [168, 124, 84], partes: function (w, d, h) { return corpo(w, d, h, 'c+'); } },
    { t: 'guardaRoupa', nome: 'Guarda-roupa', cat: 'quarto', w: 1.5, d: 0.6, h: 2.1, c: [190, 148, 102], partes: armarioAlto },
    { t: 'comoda', nome: 'Cômoda', cat: 'quarto', w: 0.9, d: 0.45, h: 0.8, c: [190, 148, 102], partes: comoda },
    { t: 'poltronaQ', nome: 'Poltrona de leitura', cat: 'quarto', w: 0.8, d: 0.8, h: 0.85, c: [90, 130, 98], partes: poltrona },

    { t: 'mesaTrab', nome: 'Mesa de trabalho', cat: 'escritorio', w: 1.2, d: 0.6, h: 0.75, c: [168, 124, 84], partes: mesaTrab },
    { t: 'cadEscr', nome: 'Cadeira de escritório', cat: 'escritorio', w: 0.55, d: 0.55, h: 0.95, c: [34, 35, 38], partes: cadEscr },
    { t: 'estanteEsc', nome: 'Estante de livros', cat: 'escritorio', w: 0.8, d: 0.3, h: 1.8, c: [190, 148, 102], partes: estante },
    { t: 'gaveteiro', nome: 'Gaveteiro', cat: 'escritorio', w: 0.4, d: 0.5, h: 0.6, c: [236, 236, 232], partes: function (w, d, h) { return corpo(w, d, h, 'c+', true); } },

    { t: 'maquina', nome: 'Máquina de lavar', cat: 'servico', w: 0.6, d: 0.65, h: 0.85, c: [236, 236, 232], partes: maquina },
    { t: 'tanque', nome: 'Tanque', cat: 'servico', w: 0.55, d: 0.55, h: 0.85, c: [244, 244, 242], partes: tanque },
    { t: 'condensadora', nome: 'Condensadora de ar-condicionado', cat: 'servico', w: 0.8, d: 0.3, h: 0.6, c: [236, 236, 232], partes: condensadora },
    { t: 'armarioServ', nome: 'Armário de serviço', cat: 'servico', w: 0.8, d: 0.4, h: 1.8, c: [236, 236, 232], partes: armarioAlto },

    { t: 'vasoSan', nome: 'Vaso sanitário', cat: 'banheiro', w: 0.4, d: 0.68, h: 0.78, c: [244, 244, 242], partes: vaso },
    { t: 'gabBanho', nome: 'Gabinete com cuba', cat: 'banheiro', w: 0.6, d: 0.45, h: 0.85, c: [236, 236, 232], partes: pia },
    { t: 'boxBanho', nome: 'Base do box', cat: 'banheiro', w: 0.9, d: 0.9, h: 0.045, c: [244, 244, 242], chao: true, partes: boxBanho },
    { t: 'armarioBanho', nome: 'Armário de banheiro', cat: 'banheiro', w: 0.5, d: 0.3, h: 0.9, z: 1.2, c: [236, 236, 232], partes: function (w, d, h) { return corpo(w, d, h, 'c', true); } },

    { t: 'mesaVaranda', nome: 'Mesa da varanda', cat: 'varanda', w: 0.8, d: 0.7, h: 0.74, c: [168, 124, 84], partes: mesa },
    { t: 'cadeiraVaranda', nome: 'Cadeira da varanda', cat: 'varanda', w: 0.42, d: 0.45, h: 0.85, c: [168, 124, 84], partes: cadeira },
    { t: 'bancadaApoio', nome: 'Bancada de apoio', cat: 'varanda', w: 1.2, d: 0.55, h: 0.9, c: [120, 126, 132], partes: function (w, d, h) { return corpo(w, d, h, 'granito'); } },
    { t: 'vasoVaranda', nome: 'Vaso grande de planta', cat: 'varanda', w: 0.5, d: 0.5, h: 1.2, c: [90, 130, 98], partes: planta }
  ];
  var POR_T = {}; ITENS.forEach(function (it) { POR_T[it.t] = it; });
  function def(t) { return POR_T[t] || null; }

  // ---------------------------------------------------------------- planta ligada (paredes, vãos, cômodos)
  var LIG = null;   // { rooms, paredes: caixas, portas: retângulos de uso livre, W, D, comodoEm }
  var FOLGA = { porta: 0.8, entrada: 0.9, passagem: 0.25, correr: 0.25 };
  var EPS = 0.006;
  function ligar(api) {
    var P = api.planta, G = api.geometria(), paredes = [], portas = [];
    G.caixas.forEach(function (b) { if (b.tipo === 'parede' || b.tipo === 'porta' || b.tipo === 'guarda') paredes.push({ x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1, z0: b.z0, z1: b.z1 }); });
    (api.paredes || []).forEach(function (w) {
      var horiz = w.y0 === w.y1;
      w.ab.forEach(function (o) {
        var f = FOLGA[o.tipo]; if (!f) return;
        portas.push(horiz ? { x0: o.de, x1: o.ate, y0: w.y0 - f, y1: w.y0 + f, tipo: o.tipo } : { x0: w.x0 - f, x1: w.x0 + f, y0: o.de, y1: o.ate, tipo: o.tipo });
      });
    });
    LIG = { P: P, rooms: P.comodos, paredes: paredes, portas: portas, W: P.largura, D: P.profundidade, comodoEm: api.comodoEm };
    return true;
  }

  // ---------------------------------------------------------------- peças
  function r3(v) { return Math.round(v * 1000) / 1000; }
  function dims(p) { var d = def(p.t) || { w: 1, d: 1, h: 1 }; return { w: p.w || d.w, d: p.d || d.d, h: p.h || d.h }; }
  function elev(p) { var d = def(p.t); return p.z != null ? p.z : (d && d.z) || 0; }
  function pegada(p) {
    var m = dims(p), fw = (p.r & 1) ? m.d : m.w, fd = (p.r & 1) ? m.w : m.d;
    return [p.x - fw / 2, p.y - fd / 2, p.x + fw / 2, p.y + fd / 2];
  }
  function rotacionar(lu, lv, r) { return r === 0 ? [lu, lv] : r === 1 ? [-lv, lu] : r === 2 ? [-lu, -lv] : [lv, -lu]; }
  function caixas(p) {
    var d = def(p.t); if (!d) return [];
    var m = dims(p), z = elev(p), main = p.c || d.c, partes = d.partes(m.w, m.d, m.h), out = [], i, q, a, b, rgb, e = (d.chao ? 'chao' : 'movel');
    // as partes foram desenhadas para as medidas do catálogo: medidas próprias esticam as caixas em u, v e z de forma proporcional
    for (i = 0; i < partes.length; i++) {
      q = partes[i]; a = rotacionar(q[0] - m.w / 2, q[1] - m.d / 2, p.r); b = rotacionar(q[2] - m.w / 2, q[3] - m.d / 2, p.r);
      rgb = cor(q[6], main);
      out.push({ x0: p.x + Math.min(a[0], b[0]), y0: p.y + Math.min(a[1], b[1]), z0: z + q[4], x1: p.x + Math.max(a[0], b[0]), y1: p.y + Math.max(a[1], b[1]), z1: z + q[5], rgb: rgb, tipo: 'movel', peca: p.id, chao: e === 'chao' });
    }
    return out;
  }

  // ---------------------------------------------------------------- conferência (cabe? atrapalha uma porta?)
  function inter(a, b, f) { return a[0] < b[2] - f && a[2] > b[0] + f && a[1] < b[3] - f && a[3] > b[1] + f; }
  function dentroDosComodos(q) {
    if (!LIG) return true;
    var x, y, k, c, ok, rs = LIG.rooms, nx = Math.max(2, Math.ceil((q[2] - q[0]) / 0.1)), ny = Math.max(2, Math.ceil((q[3] - q[1]) / 0.1)), ix, iy;
    for (ix = 0; ix <= nx; ix++) for (iy = 0; iy <= ny; iy++) {
      x = q[0] + (q[2] - q[0]) * ix / nx; y = q[1] + (q[3] - q[1]) * iy / ny; ok = false;
      for (k = 0; k < rs.length && !ok; k++) for (c = 0; c < rs[k].rects.length; c++) { var r = rs[k].rects[c]; if (x >= r[0] - 0.02 && x <= r[2] + 0.02 && y >= r[1] - 0.02 && y <= r[3] + 0.02) { ok = true; break; } }
      if (!ok) return false;
    }
    return true;
  }
  // devolve { est: 'ok' | 'porta' | 'fora', msg, com }
  function validar(p, lay) {
    var d = def(p.t); if (!d) return { est: 'fora', msg: 'Peça desconhecida.' };
    var q = pegada(p), m = dims(p), z0 = elev(p), z1 = z0 + m.h, i, o, ob, estado = 'ok', msg = 'Cabe.';
    if (!LIG) return { est: 'ok', msg: msg };
    if (!dentroDosComodos(q)) return { est: 'fora', msg: 'Fica fora do apartamento.' };
    if (!d.chao) {
      for (i = 0; i < LIG.paredes.length; i++) { ob = LIG.paredes[i]; if (ob.z0 < z1 - 0.001 && ob.z1 > z0 + 0.001 && inter(q, [ob.x0, ob.y0, ob.x1, ob.y1], EPS)) return { est: 'fora', msg: ob.z1 <= 1.25 && ob.z0 === 0 && ob.x1 - ob.x0 < 0.2 && ob.y1 - ob.y0 < 0.2 ? 'Bate no guarda-corpo.' : 'Bate na parede.' }; }
      for (i = 0; i < lay.length; i++) {
        o = lay[i]; if (o.id === p.id) continue; var od = def(o.t); if (!od || od.chao) continue;
        var oz0 = elev(o), oz1 = oz0 + dims(o).h;
        if (oz0 < z1 - 0.001 && oz1 > z0 + 0.001 && inter(q, pegada(o), EPS)) return { est: 'fora', msg: 'Bate em ' + od.nome.toLowerCase() + '.', com: o.id };
      }
      if (z0 < 2.1) for (i = 0; i < LIG.portas.length; i++) { o = LIG.portas[i]; if (inter(q, [o.x0, o.y0, o.x1, o.y1], EPS)) { estado = 'porta'; msg = o.tipo === 'porta' || o.tipo === 'entrada' ? 'Cabe, mas atrapalha a abertura de uma porta.' : 'Cabe, mas atrapalha a passagem.'; break; } }
    }
    return { est: estado, msg: msg };
  }

  // Encaixe: aproxima a peça (até 12 cm) das faces de paredes e de outras peças, eixo a eixo.
  var IMA = 0.12;
  function encaixar(p, lay) {
    var q = pegada(p), hw = (q[2] - q[0]) / 2, hd = (q[3] - q[1]) / 2, xs = [], ys = [], i, ob, z0 = elev(p), z1 = z0 + dims(p).h;
    function cand(o) {
      if (o[1] < q[3] + IMA && o[3] > q[1] - IMA) { xs.push(o[0]); xs.push(o[2]); }
      if (o[0] < q[2] + IMA && o[2] > q[0] - IMA) { ys.push(o[1]); ys.push(o[3]); }
    }
    if (LIG) for (i = 0; i < LIG.paredes.length; i++) { ob = LIG.paredes[i]; if (ob.z0 < z1 && ob.z1 > z0) cand([ob.x0, ob.y0, ob.x1, ob.y1]); }
    for (i = 0; i < lay.length; i++) { if (lay[i].id === p.id) continue; var od = def(lay[i].t); if (od && !od.chao) cand(pegada(lay[i])); }
    function melhor(lista, c, h) {
      var best = null, bd = IMA + 1e-9, k, dd;
      for (k = 0; k < lista.length; k++) {
        dd = Math.abs(c - h - lista[k]); if (dd < bd) { bd = dd; best = lista[k] + h; }
        dd = Math.abs(c + h - lista[k]); if (dd < bd) { bd = dd; best = lista[k] - h; }
      }
      return best;
    }
    var nx = melhor(xs, p.x, hw), ny = melhor(ys, p.y, hd);
    return { x: nx == null ? p.x : r3(nx), y: ny == null ? p.y : r3(ny), colou: nx != null || ny != null };
  }

  // Procura o ponto válido mais perto do pedido (usado ao girar, mudar medidas ou colocar uma peça nova).
  function acharLugar(p, lay, raio, passo) {
    raio = raio || 0.5; passo = passo || 0.05;
    var v = validar(p, lay), t, n, k, dx, dy, best = null, bd = 1e9, c;
    if (v.est === 'ok') return { x: p.x, y: p.y, est: 'ok' };
    var amb = v.est === 'porta' ? { x: p.x, y: p.y, est: 'porta' } : null;
    for (n = 1; n <= Math.round(raio / passo); n++) for (dx = -n; dx <= n; dx++) for (dy = -n; dy <= n; dy++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== n) continue;
      c = { id: p.id, t: p.t, x: p.x + dx * passo, y: p.y + dy * passo, r: p.r, w: p.w, d: p.d, h: p.h, z: p.z };
      t = validar(c, lay);
      if (t.est === 'ok') { k = dx * dx + dy * dy; if (k < bd) { bd = k; best = { x: r3(c.x), y: r3(c.y), est: 'ok' }; } }
      else if (t.est === 'porta' && !amb) amb = { x: r3(c.x), y: r3(c.y), est: 'porta' };
    }
    return best || amb;
  }

  var contador = 0;
  function novoId() { contador++; return 'm' + Date.now().toString(36).slice(-4) + contador.toString(36) + Math.floor(Math.random() * 1296).toString(36); }
  function nova(t, x, y, r, extra) {
    var p = { id: novoId(), t: t, x: r3(x), y: r3(y), r: (r | 0) & 3 };
    if (extra) Object.keys(extra).forEach(function (k) { p[k] = extra[k]; });
    return p;
  }

  // Coloca uma peça nova num cômodo (o escolhido na maquete ou o usual do tipo de móvel): primeiro lugar livre, do centro para as bordas.
  function posicionarNoComodo(t, salaId, lay) {
    var d = def(t), sala = null, i, k;
    if (!d || !LIG) return null;
    for (i = 0; i < LIG.rooms.length; i++) if (LIG.rooms[i].id === salaId) sala = LIG.rooms[i];
    if (!sala) for (i = 0; i < LIG.rooms.length; i++) if (LIG.rooms[i].id === SALA_PADRAO[d.cat]) sala = LIG.rooms[i];
    if (!sala) return null;
    var pontos = [], x, y, q, c, melhorOk = null, melhorPorta = null, r, cx = sala.lab[0], cy = sala.lab[1];
    for (k = 0; k < sala.rects.length; k++) {
      q = sala.rects[k];
      for (x = q[0] + 0.1; x <= q[2] - 0.09; x += 0.1) for (y = q[1] + 0.1; y <= q[3] - 0.09; y += 0.1) pontos.push([x, y, (x - cx) * (x - cx) + (y - cy) * (y - cy)]);
    }
    pontos.sort(function (a, b) { return a[2] - b[2]; });
    for (r = 0; r < 4; r++) {
      for (i = 0; i < pontos.length; i++) {
        c = { id: '_', t: t, x: pontos[i][0], y: pontos[i][1], r: r };
        var v = validar(c, lay);
        if (v.est === 'ok') { melhorOk = { x: r3(c.x), y: r3(c.y), r: r }; break; }
        if (v.est === 'porta' && !melhorPorta) melhorPorta = { x: r3(c.x), y: r3(c.y), r: r };
      }
      if (melhorOk) break;
    }
    return { sala: sala.id, lugar: melhorOk || melhorPorta, cabe: !!(melhorOk || melhorPorta) };
  }

  // ---------------------------------------------------------------- layout de exemplo (o que a maquete mostrava antes, agora em peças editáveis)
  // face: onde a frente da peça olha no desenho do folder: 'b' (para baixo), 'd' (direita), 'c' (para cima), 'e' (esquerda)
  var FACE = { b: 0, d: 1, c: 2, e: 3 };
  function exemplo() {
    var L = [];
    function e(t, x, y, face, extra) { L.push(nova(t, x, y, FACE[face], extra)); }
    // varanda gourmet
    e('bancadaApoio', 1.5, 6.25, 'd', { w: 0.9 }); e('mesaVaranda', 2.95, 6.07, 'b'); e('cadeiraVaranda', 2.25, 6.02, 'd'); e('cadeiraVaranda', 3.65, 6.02, 'e');
    // área técnica e de serviço
    e('condensadora', 0.5, 6.6, 'b', { w: 0.8 });
    e('maquina', 0.46, 4.78, 'b'); e('tanque', 1.2, 4.78, 'b');
    // cozinha americana: bancada na parede oeste (geladeira, gabinete, fogão e pia), balcão com duas banquetas
    e('geladeira', 0.45, 0.46, 'd'); e('gabinete', 0.38, 1.32, 'd'); e('fogao', 0.38, 2.115, 'd'); e('pia', 0.38, 3.13, 'd');
    e('ilha', 1.8, 1.77, 'd'); e('banqueta', 2.3, 1.45, 'e'); e('banqueta', 2.3, 2.1, 'e');
    // sala de estar
    e('tapete', 3.3, 4.15, 'b'); e('sofa3', 2.13, 4.15, 'd', { w: 1.9 }); e('mesaCentro', 3.0, 4.15, 'd'); e('rack', 4.27, 4.15, 'e'); e('tvRack', 4.3, 4.15, 'e');
    // sala de jantar
    e('mesaJantar6', 3.45, 1.1, 'd');
    e('cadeira', 2.75, 0.75, 'd'); e('cadeira', 2.75, 1.45, 'd'); e('cadeira', 4.2, 0.75, 'e'); e('cadeira', 4.2, 1.45, 'e');
    // WC social
    e('vasoSan', 4.95, 0.42, 'c'); e('gabBanho', 5.49, 0.75, 'e');
    // home office
    e('mesaTrab', 6.5, 1.74, 'c'); e('cadEscr', 6.4, 2.45, 'b');
    // quarto
    e('cama', 6.55, 5.16, 'b', { d: 2.0 }); e('criado', 5.45, 5.95, 'b'); e('guardaRoupa', 6.55, 3.585, 'c', { w: 1.7 });
    // suíte
    e('tapete', 9.7, 1.4, 'b', { w: 2.2, d: 1.5, c: [150, 92, 80] }); e('cama', 10.245, 1.4, 'e', { d: 2.0 }); e('criado', 11.0, 2.5, 'e'); e('criado', 11.0, 0.3, 'e');
    e('rack', 9.7, 2.935, 'b', { w: 1.7 }); e('tvRack', 9.7, 2.95, 'b');
    // WC da suíte
    e('gabBanho', 6.97, 0.65, 'd'); e('vasoSan', 7.45, 0.42, 'c'); e('boxBanho', 8.05, 0.55, 'b');
    return L;
  }

  // ---------------------------------------------------------------- (de)serialização
  function num(v, a, b, pad) { v = +v; if (!isFinite(v)) return pad; return v < a ? a : v > b ? b : v; }
  function normalizar(lista) {
    var out = [], vistos = {};
    (Array.isArray(lista) ? lista : []).slice(0, 150).forEach(function (o) {
      if (!o || typeof o !== 'object' || !def(o.t) || !isFinite(parseFloat(o.x)) || !isFinite(parseFloat(o.y))) return;
      var id = typeof o.id === 'string' && /^[\w-]{1,24}$/.test(o.id) && !vistos[o.id] ? o.id : novoId();
      var p = { id: id, t: o.t, x: r3(num(o.x, -2, 20, 0)), y: r3(num(o.y, -2, 20, 0)), r: Math.round(num(o.r, 0, 3, 0)) & 3 };
      if (+o.w > 0) p.w = r3(num(o.w, 0.05, 6, def(o.t).w)); if (+o.d > 0) p.d = r3(num(o.d, 0.05, 6, def(o.t).d)); if (+o.h > 0) p.h = r3(num(o.h, 0.01, 3.2, def(o.t).h));
      if (o.z != null && isFinite(+o.z)) p.z = r3(num(o.z, 0, 2.6, 0));
      if (Array.isArray(o.c) && o.c.length === 3) p.c = [clamp8(+o.c[0] || 0), clamp8(+o.c[1] || 0), clamp8(+o.c[2] || 0)];
      if (+o.p > 0) p.p = Math.round(num(o.p, 0, 1e7, 0) * 100) / 100;
      vistos[id] = 1; out.push(p);
    });
    return out;
  }
  function serializar(lay) { return { v: 1, p: normalizar(lay) }; }

  // ---------------------------------------------------------------- inventário
  function inventario(lay) {
    var map = {}, ordem = [], total = 0, comPreco = 0;
    lay.forEach(function (p) {
      var d = def(p.t); if (!d) return; var m = dims(p), chave = p.t + '|' + Math.round(m.w * 100) + 'x' + Math.round(m.d * 100) + 'x' + Math.round(m.h * 100);
      if (!map[chave]) { map[chave] = { t: p.t, nome: d.nome, n: 0, w: m.w, d: m.d, h: m.h, preco: 0 }; ordem.push(chave); }
      map[chave].n++; if (p.p > 0) { map[chave].preco += p.p; total += p.p; comPreco++; }
    });
    return { linhas: ordem.map(function (k) { return map[k]; }), pecas: lay.length, total: Math.round(total * 100) / 100, comPreco: comPreco };
  }

  window.PaulusAptoMob = {
    catalogo: ITENS, cats: CATS, salaPadrao: SALA_PADRAO, paleta: PALETA, def: def, ligar: ligar, ligado: function () { return !!LIG; },
    dims: dims, pegada: pegada, caixas: caixas, validar: validar, encaixar: encaixar, acharLugar: acharLugar, posicionarNoComodo: posicionarNoComodo,
    nova: nova, exemplo: exemplo, normalizar: normalizar, serializar: serializar, inventario: inventario, cor: cor, elevacao: elev
  };
})();
