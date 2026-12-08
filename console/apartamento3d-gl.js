/* Paulus — motor WebGL da aba "3D" do painel "Meu apartamento" (#ap2).
 *
 * Carregado sob demanda por apartamento3d.js (script type="module"); usa vendor/three.module.min.js (three.js r170, MIT), tudo no aparelho,
 * sem internet. Se o aparelho não tiver WebGL, ou este arquivo não carregar, a aba continua com a maquete em canvas 2D (apartamento3d.js).
 *
 * A GEOMETRIA É A MESMA da maquete 2D (window.PaulusApto3D.geometria()): paredes de 13 cm, aberturas, guarda-corpo, mobília e os cômodos
 * lidos da planta do folder do Tipo 1. Este arquivo só muda COMO se desenha:
 *  - luz de verdade: sol com sombras (a luz entra pelas janelas) e céu; hora do dia ajustável, com noite e luzes de teto;
 *  - o sol segue a posição real de dezembro em Boa Vista (latitude ≈ 2,8° N, declinação ≈ -23°); a varanda foi SUPOSTA voltada ao
 *    nascente (o contrato diz só "posição nascente"), então o leste é o lado da varanda;
 *  - pisos de porcelanato com juntas de 60 cm, forro de gesso, vidro fumê com esquadria de alumínio;
 *  - passeio em primeira pessoa (olhos a 1,60 m), com colisão nas paredes, no guarda-corpo e na mobília.
 * Coordenadas: o plano da maquete (x direita, y para o fundo, z para cima) vira three.js (x, z, -y). */
import * as THREE from './three.module.min.js';

var A = window.PaulusApto3D;

function cor(rgb) { return new THREE.Color().setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, THREE.SRGBColorSpace); }
function lim(v, a, b) { return v < a ? a : v > b ? b : v; }
function suave(a, b, x) { var t = lim((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
function mistura(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

// Direção do sol (do apartamento para o sol) no plano da maquete, para uma hora local (0-24), em dezembro, em Boa Vista.
// E = leste, N = norte, Up = altura. Leste = lado da varanda (+y da maquete); norte = -x.
export function solPlano(hora) {
  var lat = 2.82 * Math.PI / 180, dec = -22.8 * Math.PI / 180, H = (hora - 12) * 15 * Math.PI / 180;
  var up = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H);
  var e = -Math.cos(dec) * Math.sin(H), n = Math.cos(lat) * Math.sin(dec) - Math.sin(lat) * Math.cos(dec) * Math.cos(H);
  return { x: -n, y: e, z: up, elevacao: Math.asin(lim(up, -1, 1)) };
}

function criar(canvas, E) {
  var P = A.planta, W = P.largura, D = P.profundidade, PE = P.peDireito, T = P.parede, ROOMS = P.comodos;
  var G = A.geometria();
  var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  var ANISO = renderer.capabilities.getMaxAnisotropy ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 1;
  var scene = new THREE.Scene();
  var camO = new THREE.PerspectiveCamera(38, 1.6, 0.1, 1800), camA = new THREE.PerspectiveCamera(74, 1.6, 0.05, 120);
  var alvo = new THREE.Vector3(W / 2, 0.9, -D / 2), tam = { w: 600, h: 420 };
  var UNIT = new THREE.BoxGeometry(1, 1, 1);
  var mats = {};
  function mat(rgb, rough, metal) {
    var k = rgb.join(',') + '|' + rough + '|' + (metal || 0);
    return mats[k] || (mats[k] = new THREE.MeshStandardMaterial({ color: cor(rgb), roughness: rough, metalness: metal || 0 }));
  }

  // ------------------------------------------------------------ luz
  var hemi = new THREE.HemisphereLight(0xe6f0ff, 0xa4a49a, 1.0), ambiente = new THREE.AmbientLight(0xfff6ea, 0); scene.add(hemi, ambiente);
  var sol = new THREE.DirectionalLight(0xfff1dc, 3); sol.castShadow = true;
  var mapa = (window.devicePixelRatio > 1.5 && Math.min(screen.width, screen.height) < 700) ? 1024 : 2048;
  sol.shadow.mapSize.set(mapa, mapa); sol.shadow.camera.left = -9; sol.shadow.camera.right = 9; sol.shadow.camera.top = 9; sol.shadow.camera.bottom = -9;
  sol.shadow.camera.near = 1; sol.shadow.camera.far = 90; sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.03;
  sol.target.position.copy(alvo); scene.add(sol, sol.target);

  // ------------------------------------------------------------ chão e laje
  var chao = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: cor([70, 84, 76]), roughness: 1 }));
  chao.scale.set(4, 4, 1); chao.rotation.x = -Math.PI / 2; chao.position.set(W / 2, -0.17, -D / 2); chao.receiveShadow = true; scene.add(chao);
  var lajes = [];
  P.contorno.forEach(function (q) {
    var m = new THREE.Mesh(UNIT, mat([58, 64, 70], 0.9)); m.scale.set(q[2] - q[0] + 0.6, 0.16, q[3] - q[1] + 0.6);
    m.position.set((q[0] + q[2]) / 2, -0.08, -(q[1] + q[3]) / 2); m.receiveShadow = true; m.castShadow = true; scene.add(m); lajes.push(m);
  });

  // ------------------------------------------------------------ pisos (porcelanato 60 cm) e forro
  function texPiso(base, junta, ruido) {
    var c = document.createElement('canvas'); c.width = c.height = 256; var x = c.getContext('2d'), i;
    x.fillStyle = base; x.fillRect(0, 0, 256, 256);
    for (i = 0; i < 900; i++) { x.fillStyle = 'rgba(' + (Math.random() < 0.5 ? '255,255,255' : '40,36,30') + ',' + (ruido * Math.random()).toFixed(3) + ')'; x.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 3, 1 + Math.random() * 3); }
    x.strokeStyle = junta; x.lineWidth = 3; x.beginPath(); x.moveTo(0, 0); x.lineTo(256, 0); x.moveTo(0, 128); x.lineTo(256, 128); x.moveTo(0, 0); x.lineTo(0, 256); x.moveTo(128, 0); x.lineTo(128, 256); x.stroke();
    var t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO; return t;
  }
  var matPol = new THREE.MeshStandardMaterial({ map: texPiso('rgb(218,213,202)', 'rgba(110,104,92,.55)', 0.05), roughness: 0.28, metalness: 0.05 });
  var matAnti = new THREE.MeshStandardMaterial({ map: texPiso('rgb(176,173,163)', 'rgba(80,78,70,.6)', 0.12), roughness: 0.78 });
  var matForro = new THREE.MeshStandardMaterial({ color: cor([240, 241, 238]), roughness: 0.95, side: THREE.DoubleSide });
  function retGeo(x0, y0, x1, y1, z, uv, invertido) {
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([x0, z, -y0, x1, z, -y0, x1, z, -y1, x0, z, -y1], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv ? [x0 / 1.2, y0 / 1.2, x1 / 1.2, y0 / 1.2, x1 / 1.2, y1 / 1.2, x0 / 1.2, y1 / 1.2] : [0, 0, 1, 0, 1, 1, 0, 1], 2));
    g.setIndex(invertido ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); return g;
  }
  var pisos = new THREE.Group(), forros = new THREE.Group(), marcas = new THREE.Group(), rotulos = new THREE.Group(), luzes = [], spots = [];
  scene.add(pisos, forros, marcas, rotulos);
  var matMarca = new THREE.MeshBasicMaterial({ color: 0x37e6ff, transparent: true, opacity: 0.42, depthWrite: false });
  var matSpot = new THREE.MeshBasicMaterial({ color: 0xe8e6dc });
  function rotuloTex(c) {
    var cv = document.createElement('canvas'); cv.width = 320; cv.height = 96; var x = cv.getContext('2d');
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    var t1 = (c.n ? c.n + ' · ' : '') + c.curto, t2 = fmt(A.areaDe(c)) + ' m²';
    x.font = '700 34px system-ui,sans-serif'; x.lineWidth = 8; x.strokeStyle = 'rgba(2,12,18,.9)'; x.strokeText(t1, 160, 34); x.fillStyle = '#f4fbff'; x.fillText(t1, 160, 34);
    x.font = '600 26px system-ui,sans-serif'; x.lineWidth = 7; x.strokeText(t2, 160, 72); x.fillStyle = '#b6dfe9'; x.fillText(t2, 160, 72);
    var t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  function fmt(n) { return (Math.round(n * 100) / 100).toFixed(2).replace('.', ','); }
  ROOMS.forEach(function (c) {
    c.rects.forEach(function (q) {
      var p = new THREE.Mesh(retGeo(q[0], q[1], q[2], q[3], 0.002, true), c.piso === 'pol' ? matPol : matAnti); p.receiveShadow = true; pisos.add(p);
      var f = new THREE.Mesh(retGeo(q[0], q[1], q[2], q[3], PE, false, true), matForro); f.castShadow = true; f.receiveShadow = true; forros.add(f);
      var mk = new THREE.Mesh(retGeo(q[0], q[1], q[2], q[3], 0.012, false), matMarca); mk.userData.id = c.id; mk.visible = false; marcas.add(mk);
    });
    var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: rotuloTex(c), depthTest: false, transparent: true }));
    sp.scale.set(2.5, 0.75, 1); sp.position.set(c.lab[0], 0.35, -c.lab[1]); sp.renderOrder = 10; rotulos.add(sp);
    // luz de teto de cada cômodo: só acende quando é noite
    var maior = c.rects.reduce(function (m, q) { return Math.max(m, q[2] - q[0], q[3] - q[1]); }, 0);
    var l = new THREE.PointLight(0xffe6bd, 0, maior * 0.85 + 1.6, 1.5); l.position.set(c.lab[0], PE - 0.35, -c.lab[1]); scene.add(l); luzes.push(l);
    var d = new THREE.Mesh(new THREE.CircleGeometry(0.11, 20), matSpot); d.rotation.x = Math.PI / 2; d.position.set(c.lab[0], PE - 0.008, -c.lab[1]); forros.add(d);
  });

  // ------------------------------------------------------------ paredes, vidros, esquadrias, mobília
  var partes = [], moveis = [], vidros = [], esquadrias = [];
  function caixaMesh(b, rough, metal, grupo) {
    var m = new THREE.Mesh(UNIT, mat(b.rgb, rough, metal)); m.castShadow = true; m.receiveShadow = true;
    m.position.set((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, -(b.y0 + b.y1) / 2); m.scale.set(b.x1 - b.x0, b.z1 - b.z0, b.y1 - b.y0);
    (grupo || scene).add(m); return m;
  }
  function altura(m, b, zt) {
    var h = zt - b.z0; if (h <= 1e-3) { m.visible = false; return; }
    m.visible = true; m.scale.y = h; m.position.y = b.z0 + h / 2;
  }
  G.caixas.forEach(function (b) {
    var rough = b.tipo === 'guarda' ? 0.4 : b.tipo === 'porta' ? 0.55 : 0.93, metal = b.tipo === 'guarda' ? 0.7 : 0;
    partes.push({ b: b, m: caixaMesh(b, rough, metal) });
  });
  // Mobília: vem do editor (E.mobBoxes, apartamento3d-mob.js); sem o editor, a mobília fixa de geometria(). Refeita sempre que E.mobVer muda.
  var grMov = new THREE.Group(), verMob = -1, COLIS_MOV = []; scene.add(grMov);
  function montarMoveis() {
    verMob = E.mobVer || 0; var lista = E.mobBoxes || G.moveis;
    while (grMov.children.length) grMov.remove(grMov.children[0]);
    moveis = [];
    lista.forEach(function (b) {
      var madeira = b.rgb[0] > 150 && b.rgb[1] > 110 && b.rgb[2] < 100, m = caixaMesh(b, madeira ? 0.55 : 0.75, 0, grMov);
      m.userData.peca = b.peca || null; moveis.push({ b: b, m: m });
    });
    COLIS_MOV = lista.filter(function (b) { return !b.chao && b.z1 > 0.5 && b.z0 < 1.5; }).map(function (b) { return { x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y1 }; });
  }
  // pegada da peça em edição: azul (ok), âmbar (atrapalha porta), vermelha (não cabe)
  var matPec = new THREE.MeshBasicMaterial({ color: 0x37a0ff, transparent: true, opacity: 0.5, depthWrite: false }), marcaPec = new THREE.Mesh(UNIT, matPec), setaPec = new THREE.Mesh(UNIT, matPec);
  marcaPec.visible = setaPec.visible = false; marcaPec.renderOrder = setaPec.renderOrder = 6; scene.add(marcaPec, setaPec);
  var CORES_PEC = { ok: 0x37a0ff, porta: 0xffb038, fora: 0xff5c54 };
  function atualizarPec(ligado) {
    var ps = E.pecSel; marcaPec.visible = setaPec.visible = !!(ligado && ps); if (!marcaPec.visible) return;
    var r = ps.rect, fr = ps.r === 0 ? [0, -1] : ps.r === 1 ? [1, 0] : ps.r === 2 ? [0, 1] : [-1, 0], cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2, w = r[2] - r[0], d = r[3] - r[1];
    matPec.color.setHex(CORES_PEC[ps.est] || CORES_PEC.ok);
    marcaPec.scale.set(w, 0.014, d); marcaPec.position.set(cx, 0.012, -cy);
    var lx = Math.abs(fr[0]) * w * 0.5 + 0.04, ly = Math.abs(fr[1]) * d * 0.5 + 0.04;
    setaPec.scale.set(fr[0] ? lx : 0.06, 0.02, fr[1] ? ly : 0.06); setaPec.position.set(cx + fr[0] * lx / 2, 0.02, -(cy + fr[1] * ly / 2));
  }
  var matVidro = new THREE.MeshStandardMaterial({ color: cor([104, 138, 156]), roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false });
  var matVidroG = new THREE.MeshStandardMaterial({ color: cor([128, 160, 176]), roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.26, side: THREE.DoubleSide, depthWrite: false });
  var matAlu = mat([34, 36, 38], 0.45, 0.6);
  G.vidros.forEach(function (v) {
    var c0 = (v.de + v.ate) / 2, comp = v.ate - v.de;
    var m = new THREE.Mesh(UNIT, v.tipo === 'guarda' ? matVidroG : matVidro); m.renderOrder = 5;
    if (v.horiz) m.position.set(c0, 0, -v.eixo); else m.position.set(v.eixo, 0, -c0);
    var rec = { v: v, m: m, comp: comp, c0: c0, grupo: new THREE.Group() };
    scene.add(m, rec.grupo); vidros.push(rec);
    if (v.tipo !== 'guarda') {
      // esquadria de alumínio: quatro réguas e, nas janelas de correr, o encontro das duas folhas
      var fino = 0.045, esp = T * 0.7, z1 = v.z1, z0 = v.z0;
      var pecas = [[v.de, v.ate, z0, z0 + fino], [v.de, v.ate, z1 - fino, z1], [v.de, v.de + fino, z0, z1], [v.ate - fino, v.ate, z0, z1]];
      if (v.tipo === 'janela' || v.tipo === 'correr') pecas.push([c0 - 0.02, c0 + 0.02, z0, z1]);
      pecas.forEach(function (p) {
        var b = v.horiz ? { x0: p[0], x1: p[1], y0: v.eixo - esp / 2, y1: v.eixo + esp / 2, z0: p[2], z1: p[3] } : { x0: v.eixo - esp / 2, x1: v.eixo + esp / 2, y0: p[0], y1: p[1], z0: p[2], z1: p[3] };
        var mm = new THREE.Mesh(UNIT, matAlu); mm.castShadow = true; mm.position.set((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, -(b.y0 + b.y1) / 2); mm.scale.set(b.x1 - b.x0, b.z1 - b.z0, b.y1 - b.y0); rec.grupo.add(mm);
      });
    }
  });

  // ------------------------------------------------------------ colisão do passeio (retângulos no plano da maquete)
  var COLIS = [];
  G.caixas.forEach(function (b) { if ((b.tipo === 'parede' || b.tipo === 'porta' || b.tipo === 'guarda') && b.z0 < 1.5 && b.z1 > 0.3) COLIS.push({ x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y1 }); });
  G.vidros.forEach(function (v) {
    if (v.tipo !== 'guarda') return;
    COLIS.push(v.horiz ? { x0: v.de, x1: v.ate, y0: v.eixo - 0.05, y1: v.eixo + 0.05 } : { x0: v.eixo - 0.05, x1: v.eixo + 0.05, y0: v.de, y1: v.ate });
  });
  montarMoveis();
  var RAIO = 0.2;
  function livreParede(x, y) { for (var i = 0; i < COLIS.length; i++) { var c = COLIS[i]; if (x > c.x0 && x < c.x1 && y > c.y0 && y < c.y1) return false; } return true; }
  function livre(x, y) {
    var i, c, lista = [COLIS, E.mob ? COLIS_MOV : []], k;
    for (k = 0; k < 2; k++) for (i = 0; i < lista[k].length; i++) { c = lista[k][i]; if (x > c.x0 - RAIO && x < c.x1 + RAIO && y > c.y0 - RAIO && y < c.y1 + RAIO) return false; }
    return true;
  }


  // ------------------------------------------------------------ visão do condomínio (esquema sem escala)
  // Mesmo desenho do croqui da aba Condomínio (feito a partir da foto do Mapa de Disponibilidade da CNR): 5 torres (A a E) de 4 pavimentos;
  // A a D com 4 alas (finais 01 a 04) em cruz; a E é um bloco comprido. O A301 é a ala 01 da Torre A, 3º andar. A posição das torres no terreno é
  // aproximada e a escala é arbitrária (1 unidade do croqui = 1,5 m). Guarita, pórtico, lazer e vagas não têm posição conhecida e não são desenhados.
  var K = 1.5, PAV = 2.9, NPAV = 4, condo = new THREE.Group(), gramMat = new THREE.MeshStandardMaterial({ color: cor([60, 110, 70]), roughness: 1 });
  condo.visible = false; scene.add(condo);
  var CENTRO = new THREE.Vector3(50 * K, 6, -50 * K);
  var matTorre = mat([232, 232, 226], 0.9), matFaixa = mat([120, 126, 132], 0.8), matTopo = mat([150, 98, 84], 0.9), matNucleo = mat([170, 176, 180], 0.8);
  var matAlvo = new THREE.MeshStandardMaterial({ color: cor([55, 230, 255]), emissive: cor([20, 150, 190]), emissiveIntensity: 0.8, roughness: 0.5 });
  var gram = new THREE.Mesh(UNIT, gramMat); gram.scale.set(98 * K, 0.3, 98 * K); gram.position.set(50 * K, -0.15, -50 * K); gram.receiveShadow = true; condo.add(gram);
  function bx(g, u0, v0, u1, v1, y0, y1, m) {   // u,v do croqui (v para baixo) -> maquete; y0..y1 em metros
    var x = Math.min(u0, u1) * K, X = Math.max(u0, u1) * K, y = (100 - Math.max(v0, v1)) * K, Y = (100 - Math.min(v0, v1)) * K;
    var b = new THREE.Mesh(UNIT, m); b.castShadow = true; b.receiveShadow = true;
    b.position.set((x + X) / 2, (y0 + y1) / 2, -(y + Y) / 2); b.scale.set(X - x, y1 - y0, Y - y); g.add(b); return b;
  }
  function andares(g, u0, v0, u1, v1, alvoAndar) {
    for (var f = 0; f < NPAV; f++) bx(g, u0, v0, u1, v1, f * PAV, f * PAV + PAV - 0.28, f === alvoAndar ? matAlvo : matTorre);
    for (f = 1; f <= NPAV; f++) bx(g, u0 - 0.12, v0 - 0.12, u1 + 0.12, v1 + 0.12, f * PAV - 0.3, f * PAV, matFaixa);   // laje de cada pavimento
    bx(g, u0 - 0.15, v0 - 0.15, u1 + 0.15, v1 + 0.15, NPAV * PAV, NPAV * PAV + 0.35, matTopo);
  }
  function rotuloTxt(t, cor1, w) {
    var cv = document.createElement('canvas'); cv.width = 384; cv.height = 112; var x = cv.getContext('2d');
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '700 58px system-ui,sans-serif'; x.lineJoin = 'round'; x.lineWidth = 12; x.strokeStyle = 'rgba(2,12,18,.92)'; x.strokeText(t, 192, 58); x.fillStyle = cor1; x.fillText(t, 192, 58);
    var tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
    var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, depthTest: false, transparent: true })); sp.scale.set(w, w * 112 / 384, 1); sp.renderOrder = 10; return sp;
  }
  function torreCruz(letra, cu, cv, destaque) {
    var L = 7.2, Ah = 6.4, g = new THREE.Group();
    [['01', -1, -1], ['02', -1, 1], ['03', 1, 1], ['04', 1, -1]].forEach(function (a) {
      var u0 = cu + (a[1] < 0 ? -L - 0.8 : 0.8), v0 = cv + (a[2] < 0 ? -Ah - 0.8 : 0.8);
      andares(g, u0, v0, u0 + L, v0 + Ah, destaque && a[0] === '01' ? 2 : -1);
    });
    bx(g, cu - 0.8, cv - 0.8, cu + 0.8, cv + 0.8, 0, NPAV * PAV + 1.6, matNucleo);   // núcleo com o elevador
    var r = rotuloTxt('Torre ' + letra, destaque ? '#8fefff' : '#f4fbff', 16); r.position.set(cu * K, NPAV * PAV + 7, -(100 - cv) * K); g.add(r);
    if (destaque) { var r2 = rotuloTxt('A301', '#37e6ff', 15); r2.position.set((cu - 4.4) * K, 3 * PAV + 2.5, -(100 - (cv - 4)) * K); g.add(r2); }
    condo.add(g);
  }
  torreCruz('B', 21, 17); torreCruz('A', 48, 22, true); torreCruz('C', 12, 49); torreCruz('D', 21, 82);
  (function () { var g = new THREE.Group(); andares(g, 33, 49, 73, 63, -1); var r = rotuloTxt('Torre E', '#f4fbff', 16); r.position.set(53 * K, NPAV * PAV + 7, -(100 - 56) * K); g.add(r); condo.add(g); })();

  function aptoVis(v) {
    pisos.visible = v; lajes.forEach(function (m) { m.visible = v; }); luzes.forEach(function (l) { l.visible = v; });
    if (!v) {
      partes.forEach(function (p) { p.m.visible = false; }); moveis.forEach(function (p) { p.m.visible = false; });
      vidros.forEach(function (r) { r.m.visible = false; r.grupo.visible = false; });
      forros.visible = false; rotulos.visible = false; marcas.visible = false;
    } else marcas.visible = true;
  }
  var emCondo = false;

  // ------------------------------------------------------------ hora do dia
  var cNoite = [5, 11, 22], cCrep = [238, 146, 104], cDia = [136, 188, 236];
  function aplicarHora() {
    var s = solPlano(E.hora), el = s.z, dia = suave(-0.02, 0.22, el), pleno = suave(0.1, 0.5, el), cd = E.cam === 'condo', foco = cd ? CENTRO : alvo, esc = cd ? 260 : 40, rs = cd ? 115 : 9;
    sol.target.position.copy(foco); sol.shadow.camera.left = sol.shadow.camera.bottom = -rs; sol.shadow.camera.right = sol.shadow.camera.top = rs; sol.shadow.camera.far = cd ? 700 : 90; sol.shadow.camera.updateProjectionMatrix();
    sol.position.set(foco.x + s.x * esc, foco.y + Math.max(0.05, s.z) * esc, foco.z - s.y * esc);
    sol.intensity = 3.6 * dia; sol.visible = dia > 0.002;
    var quente = 1 - suave(0.05, 0.45, el);
    var cs = mistura([255, 244, 232], [255, 168, 104], quente); sol.color.setRGB(cs[0] / 255, cs[1] / 255, cs[2] / 255, THREE.SRGBColorSpace);
    var ceu = mistura(mistura(cNoite, cCrep, suave(-0.14, 0.04, el)), cDia, pleno);
    var bg = new THREE.Color().setRGB(ceu[0] / 255, ceu[1] / 255, ceu[2] / 255, THREE.SRGBColorSpace);
    scene.background = bg; scene.fog = new THREE.Fog(bg, cd ? 700 : 70, cd ? 1500 : 190); gramMat.color.setRGB((10 + 52 * dia) / 255, (22 + 92 * dia) / 255, (14 + 60 * dia) / 255, THREE.SRGBColorSpace);
    hemi.color.copy(bg).lerp(new THREE.Color(0xffffff), 0.7); hemi.intensity = 0.2 + 1.05 * dia; ambiente.intensity = (E.cam === 'passeio' ? 0.75 : 0.25) * dia + 0.05;
    chao.material.color.setRGB((24 + 110 * dia) / 255, (30 + 118 * dia) / 255, (28 + 106 * dia) / 255, THREE.SRGBColorSpace);
    var noite = 1 - suave(0.0, 0.22, el);
    luzes.forEach(function (l) { l.intensity = 14 * noite; });
    matSpot.color.setRGB(0.9 + 0.1 * noite, 0.88 + 0.1 * noite, 0.82 + 0.02 * noite);
    renderer.toneMappingExposure = 1.0 + 0.25 * noite;
  }

  // ------------------------------------------------------------ câmeras
  var DIST = 20, DISTC = 200;
  function enquadrar() {
    var R = Math.sqrt(W * W + D * D) / 2 + 0.9, vf = camO.fov * Math.PI / 360, hf = Math.atan(Math.tan(vf) * camO.aspect), a = Math.min(vf, hf);
    DIST = R / Math.sin(a) * 0.93; DISTC = (Math.sqrt(2) * 50 * K + 12) / Math.sin(a) * 0.5;
  }
  function posicionar() {
    var walk = E.cam === 'passeio';
    if (walk) {
      camA.position.set(E.hx, 1.6, -E.hy);
      var cl = Math.cos(E.look), dx = Math.sin(E.h) * cl, dz = -Math.cos(E.h) * cl;
      camA.lookAt(E.hx + dx, 1.6 + Math.sin(E.look), -E.hy + dz);
      return camA;
    }
    var cp = Math.cos(E.pitch), sp = Math.sin(E.pitch), sy = Math.sin(E.yaw), cy = Math.cos(E.yaw), cd = E.cam === 'condo', d = (cd ? DISTC : DIST) / E.zoom, f = cd ? CENTRO : alvo;
    camO.position.set(f.x + sy * cp * d, f.y + sp * d, f.z + cy * cp * d); camO.lookAt(f);
    return camO;
  }
  // Altura de corte de cada peça (mesma regra da maquete 2D): paredes inteiras, corte (fachada voltada à câmera baixa; divisórias a 1,35 m) ou planta.
  function alturaMax(b, modo, hc, movel) {
    if (movel) return modo === 'cheio' ? 99 : modo === 'corte' ? 1.15 : 0.5;
    if (modo === 'cheio') return 99;
    if (modo === 'planta') return b.tipo === 'guarda' ? 99 : 0.12;
    if (b.tipo === 'guarda') return 99;
    if (b.ext) return (b.ext[0] * hc[0] + b.ext[1] * hc[1] > 0.2) ? 0.12 : 99;
    return 1.35;
  }
  function atualizar(cam) {
    if (E.cam === 'condo') { if (!emCondo) { emCondo = true; aptoVis(false); } condo.visible = true; return; }
    if (emCondo) { emCondo = false; aptoVis(true); } condo.visible = false;
    var walk = E.cam === 'passeio', modo = walk ? 'cheio' : E.modo, hc = [0, 1], hl;
    if (!walk) { hc = [cam.position.x - alvo.x, -(cam.position.z - alvo.z)]; hl = Math.sqrt(hc[0] * hc[0] + hc[1] * hc[1]) || 1; hc = [hc[0] / hl, hc[1] / hl]; }
    if ((E.mobVer || 0) !== verMob) montarMoveis();
    partes.forEach(function (p) { altura(p.m, p.b, Math.min(p.b.z1, alturaMax(p.b, modo, hc, false))); });
    moveis.forEach(function (p) { if (!E.mob) { p.m.visible = false; return; } altura(p.m, p.b, Math.min(p.b.z1, alturaMax(p.b, modo, hc, true))); });
    vidros.forEach(function (r) {
      var v = r.v, zm = v.tipo === 'guarda' ? 99 : (modo === 'planta' ? 0.12 : (v.ext ? ((v.ext[0] * hc[0] + v.ext[1] * hc[1] > 0.2) ? 0.12 : 99) : 1.35));
      var z1 = Math.min(v.z1, zm), h = z1 - v.z0, ab = walk && v.tipo === 'correr';   // a porta de correr da varanda fica meio aberta no passeio
      r.grupo.visible = !ab && zm >= v.z1; r.m.visible = h > 0.05;
      if (!r.m.visible) return;
      var comp = ab ? r.comp * 0.5 : r.comp, centro = ab ? v.de + comp / 2 : r.c0, esp = 0.02;
      r.m.scale.set(v.horiz ? comp : esp, h, v.horiz ? esp : comp);
      if (v.horiz) r.m.position.set(centro, v.z0 + h / 2, -v.eixo); else r.m.position.set(v.eixo, v.z0 + h / 2, -centro);
      if (ab) r.grupo.visible = false;
    });
    atualizarPec(!walk && !!E.edit);
    forros.visible = walk;
    rotulos.visible = !walk && E.rot;
    marcas.children.forEach(function (mk) { mk.visible = !walk && E.sel === mk.userData.id; });
    chao.visible = true;
  }

  var camAnt = null;
  function desenhar() { var cam = posicionar(); if (E.cam !== camAnt) { camAnt = E.cam; aplicarHora(); } atualizar(cam); renderer.render(scene, cam); }
  function redimensionar(w, h, dpr) {
    tam.w = w; tam.h = h; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
    camO.aspect = camA.aspect = w / h; camO.updateProjectionMatrix(); camA.updateProjectionMatrix(); enquadrar();
  }
  var ray = new THREE.Raycaster(), plano = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), ponto = new THREE.Vector3();
  function selecionarEm(px, py) {
    if (E.cam === 'passeio') return null;
    ray.setFromCamera(new THREE.Vector2(px / tam.w * 2 - 1, -(py / tam.h * 2 - 1)), camO);
    if (!ray.ray.intersectPlane(plano, ponto)) return null;
    var c = A.comodoEm(ponto.x, -ponto.z); return c ? c.id : null;
  }

  // ponto do piso sob um ponto da tela (para arrastar peças) e peça sob um ponto da tela
  function planoEm(px, py) {
    if (E.cam === 'passeio' || E.cam === 'condo') return null;
    ray.setFromCamera(new THREE.Vector2(px / tam.w * 2 - 1, -(py / tam.h * 2 - 1)), camO);
    return ray.ray.intersectPlane(plano, ponto) ? [ponto.x, -ponto.z] : null;
  }
  function pecaEm(px, py) {
    if (E.cam === 'passeio' || E.cam === 'condo' || !E.mob) return null;
    ray.setFromCamera(new THREE.Vector2(px / tam.w * 2 - 1, -(py / tam.h * 2 - 1)), camO);
    var alvos = grMov.children.filter(function (m) { return m.visible && m.userData.peca; }), hits = ray.intersectObjects(alvos, false), i, id = null;
    for (i = 0; i < hits.length; i++) { id = hits[i].object.userData.peca; var b = null; if (id) break; }
    return id;
  }

  // ------------------------------------------------------------ passeio em primeira pessoa
  function comodoAtual() { var c = A.comodoEm(E.hx, E.hy); return c ? c.id : null; }
  function irPasseio(id) {
    var c = null, i; for (i = 0; i < ROOMS.length; i++) if (ROOMS[i].id === (id || 'entrada')) c = ROOMS[i];
    if (!c) c = ROOMS[0];
    // ponto livre mais perto do centro do cômodo (a mesa ou a cama podem estar no meio dele)
    var melhor = null, dm = 1e9;
    c.rects.forEach(function (q) {
      var x, y; for (x = q[0] + 0.3; x <= q[2] - 0.29; x += 0.2) for (y = q[1] + 0.3; y <= q[3] - 0.29; y += 0.2) {
        if (!livre(x, y)) continue; var d = (x - c.lab[0]) * (x - c.lab[0]) + (y - c.lab[1]) * (y - c.lab[1]); if (d < dm) { dm = d; melhor = [x, y]; }
      }
    });
    if (!melhor) melhor = [c.lab[0], c.lab[1]];
    E.hx = melhor[0]; E.hy = melhor[1];
    E.look = -0.04;
    if (c.id === 'entrada') { E.h = 0; return; }
    // como numa foto de imobiliária: fica num canto livre, o mais longe possível do centro do cômodo, e olha para o centro
    var margens = [0.55, 0.35, 0.2], mi, pos = null, dmax = -1;
    for (mi = 0; mi < margens.length && !pos; mi++) c.rects.forEach(function (q) {
      var x, y, m = margens[mi]; for (x = q[0] + m; x <= q[2] - m + 1e-9; x += 0.15) for (y = q[1] + m; y <= q[3] - m + 1e-9; y += 0.15) {
        if (!livre(x, y)) continue; var d = (x - c.lab[0]) * (x - c.lab[0]) + (y - c.lab[1]) * (y - c.lab[1]); if (d > dmax) { dmax = d; pos = [x, y]; }
      }
    });
    if (pos) { E.hx = pos[0]; E.hy = pos[1]; }
    E.h = Math.atan2(c.lab[0] - E.hx, c.lab[1] - E.hy);
    if (!pos || dmax < 0.04) E.h = Math.atan2(W / 2 - E.hx, D / 2 - E.hy);
  }
  // teclas: {f, b, l, r (andar), gl, gr (girar)}; devolve true se ainda há movimento (pede o próximo quadro)
  function anim(dt, k) {
    if (E.cam !== 'passeio' || !k) return false;
    var v = 1.5 * dt, fx = Math.sin(E.h), fy = Math.cos(E.h), rx = fy, ry = -fx, dx = 0, dy = 0, mexeu = false;
    if (k.gl) { E.h -= 1.6 * dt; mexeu = true; } if (k.gr) { E.h += 1.6 * dt; mexeu = true; }
    if (k.f) { dx += fx; dy += fy; } if (k.b) { dx -= fx; dy -= fy; } if (k.r) { dx += rx; dy += ry; } if (k.l) { dx -= rx; dy -= ry; }
    if (dx || dy) {
      var n = Math.sqrt(dx * dx + dy * dy); dx = dx / n * v; dy = dy / n * v; mexeu = true;
      var dentro = !livre(E.hx, E.hy);
      if (dentro || livre(E.hx + dx, E.hy)) E.hx += dx;
      if (dentro || livre(E.hx, E.hy + dy)) E.hy += dy;
    }
    return mexeu;
  }

  function destruir() {
    try { scene.traverse(function (o) { if (o.geometry && o.geometry !== UNIT) o.geometry.dispose(); if (o.material && o.material.map) o.material.map.dispose(); }); UNIT.dispose(); } catch (e) { /* ok */ }
    try { Object.keys(mats).forEach(function (k) { mats[k].dispose(); }); } catch (e) { /* ok */ }
    try { renderer.dispose(); if (renderer.forceContextLoss) renderer.forceContextLoss(); } catch (e) { /* ok */ }
  }

  enquadrar(); aplicarHora();
  return { renderer: renderer, desenhar: desenhar, redimensionar: redimensionar, selecionarEm: selecionarEm, planoEm: planoEm, pecaEm: pecaEm, anim: anim, irPasseio: irPasseio, comodoAtual: comodoAtual, aplicarHora: aplicarHora, destruir: destruir, aviso: ANISO };
}

window.PaulusApto3DGL = { criar: criar, solPlano: solPlano, three: THREE.REVISION };
