// Cinemática de membro superior a partir de logs de realidade virtual (Meta Quest, jogos Box and Block e Handball), no aparelho (sem IA, sem rede).
// Ideia e métricas do RehabImmersive-Kinematic-Analysis (SIMPAC-2026-64, MIT): caminho percorrido, velocidade média, picos de velocidade (NVP),
// tortuosidade local, volume funcional (ROM), deslocamento da cabeça e razão de compensação cabeça/mão, mono e bimanual.
// Diferença em relação ao painel original: quadros com a mão perdida (posição x = y = 0 exatos ou HandDetected falso) não entram, e nenhum trecho
// liga dois quadros que não sejam vizinhos válidos (senão o salto até a origem entraria como "movimento").
// Todos os nomes começam com "cin" porque o navegador junta os módulos num arquivo só.
import { psiNorm, psiTabela, psiSemZero, psiF, psiNumericasUteis } from './psicometria.mjs';

const CINCAB = 'Calculado neste aparelho, sem IA e sem rede: não gastou cota e o registro não saiu daqui.';
const CINJANELA_TORT = 5;       // janela da tortuosidade local (quadros)
const CINSUAVIZA = 2;           // vizinhos de cada lado na média móvel da velocidade
const CINLIM_PICO = 0.05;       // pico só conta acima de 5% da velocidade máxima suavizada
const CINCORDA_MIN = 0.001;     // corda mínima (m) para entrar na tortuosidade
const CINCONCEITO = /\b(o que (e|significa|sao)|para que serve|explique|explica|como (se )?interpret\w*|qual (e )?a diferenca|defina|conceito)\b/;

// ------------------------------------------------------------------ geometria
function cinDist(a, b) { const dx = a[0] - b[0], dy = a[1] - b[1], dz = a[2] - b[2]; return Math.sqrt(dx * dx + dy * dy + dz * dz); }
function cinMedia(a) { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return a.length ? s / a.length : NaN; }

// Alvo: { pos: [[x,y,z]|null por quadro], t: [segundos], ok: [bool por quadro] }. Um passo existe quando os quadros i-1 e i são válidos.
function cinCorridas(ok) {                                                                                  // trechos contínuos de quadros válidos: [[ini, fim], ...] (fim inclusive)
  const r = []; let ini = -1;
  for (let i = 0; i < ok.length; i++) { if (ok[i]) { if (ini < 0) ini = i; } else if (ini >= 0) { r.push([ini, i - 1]); ini = -1; } }
  if (ini >= 0) r.push([ini, ok.length - 1]);
  return r;
}

export function cinMetricas(pos, t, ok, cabeca) {                                                           // cabeca: pos da cabeça (mesmo tamanho) ou null
  const corr = cinCorridas(ok), validos = ok.reduce(function (s, v) { return s + (v ? 1 : 0); }, 0);
  if (validos < 5) return null;
  let caminho = 0, tempoPassos = 0, caminhoCab = 0, passos = 0;
  const vel = [];                                                                                            // velocidades por corrida, para suavizar sem emendar trechos
  const minimo = [Infinity, Infinity, Infinity], maximo = [-Infinity, -Infinity, -Infinity];
  let picos = 0, vmax = 0, tortSoma = 0, tortN = 0;
  const velSuav = [];
  corr.forEach(function (c) {
    const v = [];
    for (let i = c[0]; i <= c[1]; i++) {
      for (let k = 0; k < 3; k++) { if (pos[i][k] < minimo[k]) minimo[k] = pos[i][k]; if (pos[i][k] > maximo[k]) maximo[k] = pos[i][k]; }
      if (i > c[0]) {
        const d = cinDist(pos[i - 1], pos[i]), dt = t[i] - t[i - 1];
        caminho += d; passos++; if (dt > 0) tempoPassos += dt; v.push(dt > 0 ? d / dt : 0);
        if (cabeca && cabeca[i] && cabeca[i - 1]) caminhoCab += cinDist(cabeca[i - 1], cabeca[i]);
      }
    }
    vel.push(v);
    const sv = v.map(function (_, i) { let s = 0, n = 0; for (let j = Math.max(0, i - CINSUAVIZA); j <= Math.min(v.length - 1, i + CINSUAVIZA); j++) { s += v[j]; n++; } return s / n; });
    velSuav.push(sv);
    for (let i = c[0]; i <= c[1] - CINJANELA_TORT + 1; i++) {
      let arco = 0; for (let j = 0; j < CINJANELA_TORT - 1; j++) arco += cinDist(pos[i + j], pos[i + j + 1]);
      const corda = cinDist(pos[i], pos[i + CINJANELA_TORT - 1]);
      if (corda > CINCORDA_MIN) { tortSoma += arco / corda; tortN++; }
    }
  });
  velSuav.forEach(function (sv) { sv.forEach(function (x) { if (x > vmax) vmax = x; }); });
  const lim = vmax * CINLIM_PICO;
  velSuav.forEach(function (sv) { for (let i = 1; i < sv.length - 1; i++) if (sv[i] > sv[i - 1] && sv[i] > sv[i + 1] && sv[i] > lim) picos++; });
  const faixa = [maximo[0] - minimo[0], maximo[1] - minimo[1], maximo[2] - minimo[2]];
  return {
    quadros: ok.length, validos: validos, caminho: caminho, vMedia: tempoPassos > 0 ? caminho / tempoPassos : 0, vMax: vmax,
    picos: picos, tortuosidade: tortN ? tortSoma / tortN : 1, faixa: faixa, volume: faixa[0] * faixa[1] * faixa[2],
    caminhoCabeca: caminhoCab, compensacao: caminho > 0 ? caminhoCab / caminho * 100 : 0, passos: passos
  };
}

// ------------------------------------------------------------------ leitura da tabela do Meta Quest
function cinCol(tab, nome) { for (let i = 0; i < tab.colunas.length; i++) if (tab.colunas[i].nome === nome) return tab.colunas[i]; return null; }
function cinTemTrio(tab, pre) { return !!(cinCol(tab, pre + 'Position_x') && cinCol(tab, pre + 'Position_y') && cinCol(tab, pre + 'Position_z')); }

// Devolve { modo: 'mono'|'bi', maos: [{ pre, rotulo }], cabeca: bool } ou null se a tabela não parece um log de cinemática.
export function cinDetectar(tab) {
  if (!tab || !tab.colunas || !cinCol(tab, 'Time')) return null;
  const maos = [];
  if (cinTemTrio(tab, 'Hand')) maos.push({ pre: 'Hand', rotulo: 'Mão' });
  else { if (cinTemTrio(tab, 'LHand')) maos.push({ pre: 'LHand', rotulo: 'Mão esquerda' }); if (cinTemTrio(tab, 'RHand')) maos.push({ pre: 'RHand', rotulo: 'Mão direita' }); }
  if (!maos.length) return null;
  return { modo: maos.length === 2 ? 'bi' : 'mono', maos: maos, cabeca: cinTemTrio(tab, 'Head') };
}

function cinSinalDetectado(tab, pre) {                                                                       // coluna de "mão detectada": HandDetected (mono) ou HandDetectedR/L (bi)
  const nome = pre === 'Hand' ? 'HandDetected' : 'HandDetected' + pre.charAt(0);
  const c = cinCol(tab, nome); return c && c.tipo === 'cat' ? c : null;
}

function cinAlvo(tab, pre, ini, fim, perdidos) {
  const cx = cinCol(tab, pre + 'Position_x').valores, cy = cinCol(tab, pre + 'Position_y').valores, cz = cinCol(tab, pre + 'Position_z').valores;
  const tm = cinCol(tab, 'Time').valores, det = pre === 'Head' ? null : cinSinalDetectado(tab, pre);
  const pos = [], t = [], ok = [];
  for (let i = ini; i <= fim; i++) {
    const x = cx[i], y = cy[i], z = cz[i];
    let v = isFinite(x) && isFinite(y) && isFinite(z) && isFinite(tm[i]);
    if (v && pre !== 'Head' && x === 0 && y === 0) v = false;                                                // origem exata = rastreio perdido
    if (v && det && String(det.valores[i]).toLowerCase() === 'false') v = false;
    if (!v && perdidos && pre !== 'Head') perdidos.n++;
    pos.push(v ? [x, y, z] : null); t.push(tm[i]); ok.push(v);
  }
  return { pos: pos, t: t, ok: ok };
}

// "do segundo 10 ao 40", "entre 5 e 30 s", "de 10 a 40 segundos"
function cinJanela(n) {
  const num = '(\\d+(?:[.,]\\d+)?)', m = new RegExp('\\bsegundos? ' + num + ' (?:ao?|ate|e) (?:o )?(?:segundo )?' + num).exec(n) || new RegExp('\\b(?:do|de|entre|dos) ' + num + ' ?(?:s|seg\\w*)? (?:ao?|ate|e) (?:o )?' + num + ' ?(?:s\\b|seg\\w*)').exec(n);
  if (!m) return null;
  const a = parseFloat(m[1].replace(',', '.')), b = parseFloat(m[2].replace(',', '.'));
  return b > a ? [a, b] : null;
}

// ------------------------------------------------------------------ relatório
function cinLeitura(nome, m) {
  const o = [];
  if (m.compensacao > 100) o.push('a cabeça percorreu mais que a mão (possível compensação do tronco/cabeça)'); else if (m.compensacao > 30) o.push('movimento de cabeça considerável em relação à mão');
  if (m.tortuosidade > 1.5) o.push('trajetória pouco direta (tortuosidade alta)');
  return o.length ? '**' + nome + ':** ' + o.join('; ') + '.' : null;
}

export function cinRelatorio(tab, opc) {
  opc = opc || {};
  const det = cinDetectar(tab); if (!det) return { texto: 'Não achei neste arquivo as colunas de um log de cinemática (Time e HandPosition_x/y/z, ou RHandPosition e LHandPosition no bimanual).' };
  const tm = cinCol(tab, 'Time').valores, N = tm.length;
  let ini = 0, fim = N - 1, avisosJ = '';
  if (opc.janela) {
    let a = -1, b = -1; for (let i = 0; i < N; i++) { if (isFinite(tm[i]) && tm[i] >= opc.janela[0]) { if (a < 0) a = i; if (tm[i] <= opc.janela[1]) b = i; } }
    if (a < 0 || b <= a + 4) return { texto: 'A janela de ' + psiF(opc.janela[0], 1) + ' a ' + psiF(opc.janela[1], 1) + ' s tem menos de 5 quadros. O registro vai de ' + psiF(Math.min.apply(null, tm.filter(isFinite)), 1) + ' a ' + psiF(Math.max.apply(null, tm.filter(isFinite)), 1) + ' s.' };
    ini = a; fim = b; avisosJ = ' Recorte: ' + psiF(tm[ini], 1) + ' a ' + psiF(tm[fim], 1) + ' s.';
  }
  const perdidos = { n: 0 }, cabeca = det.cabeca ? cinAlvo(tab, 'Head', ini, fim, null) : null;
  const dur = tm[fim] - tm[ini], quadros = fim - ini + 1;
  const res = det.maos.map(function (h) {
    const a = cinAlvo(tab, h.pre, ini, fim, perdidos);
    const cab = cabeca ? cabeca.pos.map(function (p, i) { return a.ok[i] ? p : null; }) : null;               // cabeça só nos quadros em que a mão é válida
    return { h: h, m: cinMetricas(a.pos, a.t, a.ok, cab) };
  });
  if (!res.some(function (r) { return r.m; })) return { texto: 'Há menos de 5 quadros válidos da mão (rastreio perdido ou janela curta). Confira o arquivo.' };
  const fmt = function (v, d) { return psiF(v, d); };
  let ref = det.maos[0];
  if (det.modo === 'bi') ref = (opc.ref === 'esquerda' ? det.maos[0] : det.maos[1]);
  let t = '### Cinemática do membro superior (realidade virtual)\n\n';
  t += (det.modo === 'bi' ? 'Sessão **bimanual**' : 'Sessão **unimanual**') + ': ' + quadros + ' quadros em ' + fmt(dur, 1) + ' s (≈ ' + fmt(quadros / dur, 0) + ' quadros/s).' + avisosJ;
  if (perdidos.n) t += ' Quadros com a mão perdida (fora do rastreio) descartados: ' + perdidos.n + '.';
  t += '\n\n';
  const cab = res.map(function (r) { return r.h.rotulo; });
  const linha = function (rot, f) { return [rot].concat(res.map(function (r) { return r.m ? f(r.m) : '–'; })); };
  t += '**Indicadores por mão**\n\n' + psiTabela(['Indicador'].concat(cab), [
    linha('Quadros válidos', function (m) { return m.validos + ' de ' + m.quadros; }),
    linha('Caminho percorrido (m)', function (m) { return fmt(m.caminho, 3); }),
    linha('Velocidade média (m/s)', function (m) { return fmt(m.vMedia, 3); }),
    linha('Velocidade máxima suavizada (m/s)', function (m) { return fmt(m.vMax, 3); }),
    linha('Picos de velocidade (NVP)', function (m) { return String(m.picos); }),
    linha('Tortuosidade local (≥ 1)', function (m) { return fmt(m.tortuosidade, 2); }),
    linha('Amplitude X / Y / Z (m)', function (m) { return fmt(m.faixa[0], 3) + ' / ' + fmt(m.faixa[1], 3) + ' / ' + fmt(m.faixa[2], 3); }),
    linha('Volume funcional, ROM (m³)', function (m) { return fmt(m.volume, 5); })
  ]);
  const rr = res.filter(function (r) { return r.h.pre === ref.pre; })[0];
  if (cabeca && rr && rr.m) {
    t += '\n\n**Cabeça e compensação** (mão de referência: ' + ref.rotulo.toLowerCase() + ')\n\n' + psiTabela(['Indicador', 'Valor'], [
      ['Deslocamento da cabeça (m)', fmt(rr.m.caminhoCabeca, 3)],
      ['Compensação = cabeça ÷ mão × 100 (%)', fmt(rr.m.compensacao, 1)]
    ]);
  }
  if (det.modo === 'bi' && res[0].m && res[1].m) {
    const E = res[0].m, D = res[1].m, rz = function (a, b) { return b > 0 ? fmt(a / b, 2) : '–'; };
    t += '\n\n**Esquerda × direita**\n\n' + psiTabela(['Comparação (E ÷ D)', 'Razão'], [
      ['Caminho percorrido', rz(E.caminho, D.caminho)], ['Velocidade média', rz(E.vMedia, D.vMedia)], ['Volume funcional', rz(E.volume, D.volume)], ['Picos de velocidade', rz(E.picos, D.picos)]
    ]) + '\n\nRazão 1,00 = lados iguais; abaixo de 1 o lado esquerdo faz menos que o direito. Dizer qual lado é o afetado depende do caso clínico.';
  }
  // eventos de preensão (quando as colunas existem): identificadores de agarre distintos e movimentos marcados como corretos
  const evs = det.maos.map(function (h) {
    const pre = h.pre === 'Hand' ? '' : h.pre.charAt(0), g = cinCol(tab, pre + 'GrabIdentifier'), mc = cinCol(tab, pre + 'MovedCorrectly');
    if (!g && !mc) return null;
    const ids = {}; if (g) for (let i = ini; i <= fim; i++) { const v = g.valores[i]; if (v != null && v !== '') ids[v] = 1; }
    let sobe = 0; if (mc) for (let i = ini + 1; i <= fim; i++) if (String(mc.valores[i]).toLowerCase() === 'true' && String(mc.valores[i - 1]).toLowerCase() !== 'true') sobe++;
    return { rotulo: h.rotulo, agarres: Object.keys(ids).length, corretos: sobe };
  }).filter(Boolean);
  if (evs.some(function (e) { return e.agarres || e.corretos; })) t += '\n\n**Preensão (colunas do log)**\n\n' + psiTabela(['Mão', 'Agarres distintos (GrabIdentifier)', 'Movimentos marcados corretos (MovedCorrectly)'], evs.map(function (e) { return [e.rotulo, String(e.agarres), String(e.corretos)]; }));
  const avisos = [];
  res.forEach(function (r) { if (r.m) { const l = cinLeitura(r.h.rotulo, r.m); if (l) avisos.push(l); if (r.m.validos < r.m.quadros * 0.9) avisos.push('**' + r.h.rotulo + ':** só ' + fmt(r.m.validos / r.m.quadros * 100, 0) + '% dos quadros têm rastreio válido; as métricas valem para esses trechos.'); } });
  if (dur < 10) avisos.push('Registro curto (' + fmt(dur, 1) + ' s): as métricas ficam instáveis.');
  if (avisos.length) t += '\n\n' + avisos.map(function (a) { return '- ' + a; }).join('\n');
  t += '\n\nMétodo: posições do log (metros) quadro a quadro; caminho = soma das distâncias entre quadros vizinhos válidos; velocidade média = caminho ÷ tempo dos mesmos passos; NVP = máximos locais da velocidade suavizada (média móvel de ±2 quadros) acima de 5% do máximo; tortuosidade = média de arco ÷ corda em janelas de 5 quadros; ROM = produto das amplitudes X, Y e Z (caixa envolvente, não o volume do casco); compensação = deslocamento da cabeça ÷ deslocamento da mão. São indicadores de apoio à observação clínica, não diagnóstico, e não há valores de referência universais: compare a mesma pessoa ao longo das sessões. Seguem as definições do RehabImmersive-Kinematic-Analysis (SIMPAC-2026-64); a ordem dos quadros e o tempo vêm do próprio log.';
  return { texto: t, res: res };
}

// ------------------------------------------------------------------ pedido
export function cinTipo(n) {
  return /\bcinematic\w*|\btortuosidade\b|picos? de velocidade|\bnvp\b|volume funcional|\brom funcional|compensacao (do )?(tronco|cabeca)|reabilitacao imersiva|box (and|e) block|\bbbt\b|\bhandball\b|membro superior.*(\bvr\b|realidade virtual|quest)|(\bvr\b|realidade virtual|quest).*(mao|maos|membro superior)|velocidade (da|das) maos?|trajetoria (da|das) maos?/.test(n);
}

export function cinRespostaDoPedido(texto, tabela) {
  const n = psiNorm(texto).replace(/\s+/g, ' '); if (!cinTipo(n)) return null;
  if (!tabela) return null;
  if (CINCONCEITO.test(n) && !/\b(meu|minha|esse|este|essa|esta|arquivo|base|dados|sessao|registro)\b/.test(n)) return null;
  const det = cinDetectar(tabela);
  const R = function (t, extra) { return { texto: t, analise: 'cinematica', avisos: [CINCAB].concat(extra || []).concat(tabela.avisos || []) }; };
  if (!det) {
    const nums = psiNumericasUteis(tabela).slice(0, 12).map(function (c) { return c.nome; }).join(', ');
    return R('Para a cinemática preciso de um log do Meta Quest com a coluna **Time** e as posições da mão (**HandPosition_x/y/z**, ou **RHandPosition** e **LHandPosition** no bimanual). Este arquivo não tem essas colunas. Colunas numéricas daqui: ' + nums + '.');
  }
  const r = cinRelatorio(tabela, { janela: cinJanela(n), ref: /\b(mao )?(de referencia|referencia)\b.*\besquerda|\besquerda\b.*\breferencia/.test(n) ? 'esquerda' : 'direita' });
  return R(r.texto);
}

export function cinSemBase(texto) {
  const n = psiNorm(texto).replace(/\s+/g, ' '); if (!cinTipo(n)) return null;
  if (CINCONCEITO.test(n)) return null;
  if (!/\b(meus?|minha|dos|das|nos|nas|esse|este|essa|esta|desses|dessa|o log|o registro|a sessao|o arquivo|os dados)\b/.test(n)) return null;
  return 'Consigo calcular a cinemática do membro superior aqui no aparelho, sem IA e sem gastar cota, mas preciso do registro. Anexe o **CSV** do jogo de realidade virtual (Meta Quest: Box and Block ou Handball; traga o arquivo do visor com o MQDH ou o `adb pull`) e peça, por exemplo: "cinemática da sessão" ou "cinemática do segundo 10 ao 40". Devolvo caminho percorrido, velocidade, picos de velocidade (NVP), tortuosidade, volume funcional (ROM), deslocamento da cabeça e compensação, por mão, e a comparação esquerda × direita nas sessões bimanuais.';
}
