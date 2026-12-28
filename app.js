/* ============================================================
   bloom.py — «для тебя:»
   Цветущая ASCII-роза + синхронная панель кода
   ============================================================ */
(() => {
  'use strict';

  // ------------------------------------------------------------
  //  Константы сцены
  // ------------------------------------------------------------
  const W = 478, H = 854;
  const CYCLE = 13.75;          // период анимации, с
  const DISSOLVE_AT = 10.42;    // с этого момента роза рассыпается
  const K = 2;                  // внутренний масштаб canvas (×2 для чёткости)

  // Редактор
  const LH = 20.532;            // высота строки кода
  const T1 = 0.5667;            // первая смена подсветки (3 → 4)
  const DT = 0.27376;           // период смены строки (= LH / 75)
  const SCROLL_START = 0.62;    // начало автоскролла
  const SCROLL_SPEED = 75;      // px/с
  const SCROLL_MAX = 872.9;     // до низа кода
  const HL_PAD_TOP = 3.67;      // padding-top области кода (от низа хедера)

  // Заголовок
  const TITLE_FULL = 'для тебя:';
  const TYPE_START = 0.15;
  const TYPE_STEP = 0.10;
  const TITLE_FADE_START = 13.33;
  const TITLE_FADE_END = 13.68;
  const BLINK_PERIOD = 0.36;

  const params = new URLSearchParams(location.search);
  const fixedT = params.has('t') ? Math.max(0, parseFloat(params.get('t')) || 0) : null;
  const freeze = params.get('freeze') === '1';

  // ------------------------------------------------------------
  //  Утилиты
  // ------------------------------------------------------------
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ------------------------------------------------------------
  //  DOM
  // ------------------------------------------------------------
  const stage = document.getElementById('stage');
  const canvas = document.getElementById('scene');
  const ctx = canvas.getContext('2d', { alpha: false });
  const titleEl = document.getElementById('title');
  const titleTextEl = document.getElementById('title-text');
  const titleCursorEl = document.getElementById('title-cursor');
  const edInner = document.getElementById('ed-inner');
  const edHl = document.getElementById('ed-hl');
  const edBody = document.getElementById('ed-body');
  const SHOW_EDITOR = false;

  // Telegram WebApp SDK (если страница открыта как Mini App внутри Telegram)
  const tg = (window.Telegram && window.Telegram.WebApp) || null;
  let lastStageY = 0, lastStageScale = 1;

  function applySafeArea() {
    if (!tg || !titleEl) return;
    try {
      const sa = tg.safeAreaInset || {};
      const csa = tg.contentSafeAreaInset || {};
      const topInset = (Number(sa.top) || 0) + (Number(csa.top) || 0);
      if (topInset > 0 && lastStageScale > 0) {
        const designTop = Math.max(24, (topInset - lastStageY) / lastStageScale + 12);
        titleEl.style.top = `${designTop.toFixed(1)}px`;
      } else {
        titleEl.style.top = '24px';
      }
    } catch (e) {}
  }

  // Масштабирование сцены под окно (9:16 целиком, по центру)
  function fitStage() {
    const vv = window.visualViewport;
    const vw = (vv && vv.width) || window.innerWidth;
    const vh = (vv && vv.height) || window.innerHeight;
    const s = Math.min(vw / W, vh / H);
    const x = (vw - W * s) / 2;
    const y = (vh - H * s) / 2;
    lastStageY = y;
    lastStageScale = s;
    stage.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${s.toFixed(5)})`;
    applySafeArea();
  }
  window.addEventListener('resize', fitStage);
  window.addEventListener('orientationchange', () => setTimeout(fitStage, 60));
  if (window.visualViewport) window.visualViewport.addEventListener('resize', fitStage);
  fitStage();

  try {
    if (tg) {
      tg.ready();
      tg.expand();
      const ver = (v) => tg.isVersionAtLeast && tg.isVersionAtLeast(v);
      try { if (tg.setHeaderColor) tg.setHeaderColor('#150710'); } catch (e) {}
      try { if (tg.setBackgroundColor) tg.setBackgroundColor('#150710'); } catch (e) {}
      try { if (tg.setBottomBarColor && ver('7.10')) tg.setBottomBarColor('#150710'); } catch (e) {}
      try { if (tg.disableVerticalSwipes && ver('7.7')) tg.disableVerticalSwipes(); } catch (e) {}
      // На мобильных в Telegram Bot API 8.0+ открываем приложение во весь экран без шапки
      const plat = String(tg.platform || '').toLowerCase();
      const isMobile = plat === 'ios' || plat === 'android' || plat === 'android_x';
      if (isMobile && tg.requestFullscreen && ver('8.0')) {
        try { tg.requestFullscreen(); } catch (e) {}
      }
      if (tg.onEvent) {
        try {
          tg.onEvent('viewportChanged', () => setTimeout(fitStage, 30));
          tg.onEvent('safeAreaChanged', applySafeArea);
          tg.onEvent('contentSafeAreaChanged', applySafeArea);
          tg.onEvent('fullscreenChanged', () => setTimeout(fitStage, 60));
        } catch (e) {}
      }
      fitStage();
    }
  } catch (e) {}

  // ------------------------------------------------------------
  //  Код редактора (50 строк)
  // ------------------------------------------------------------
  const CODE_LINES = [
    'import math',
    'from rose import Screen, grid, point, project',
    '',
    'WORD = "для тебя:"',
    'LAYERS = [(3, .15), (3, .27), (4, .41),',
    '          (5, .59), (5, .80), (6, 1.0)]',
    '',
    'def petal(layer, i, u, v, bloom):',
    '    k, length = LAYERS[layer]',
    '    phi = 2 * math.pi * i / k + layer * .07',
    '    tilt = .06 + bloom * (.24 + layer * .21)',
    '    curl = .8 * (1 - u) ** 2',
    '    width = length * math.sin(math.pi * u)',
    '    return point(phi, tilt + curl, width, v)',
    '',
    'def shade(normal, light=(-.45, -.70, .55)):',
    '    diffuse = max(0, normal.dot(light))',
    '    rim = (1 - abs(normal.z)) ** 2 * .35',
    '    return .10 + .78 * diffuse + rim',
    '',
    'def render(screen, t):',
    '    bloom = screen.ease(t / 3.5)',
    '    for layer, (k, _) in enumerate(LAYERS):',
    '        for i in range(k):',
    '            for u, v in grid(22, 32):',
    '                p = petal(layer, i, u, v, bloom)',
    '                x, y, z = project(p, t * .42)',
    '                if screen.visible(x, y, z):',
    '                    n = (x + y * 3) % len(WORD)',
    '                    red = shade(p.normal)',
    '                    screen.put(x, y, WORD[n], red)',
    '    screen.glow(radius=5, strength=.55)',
    '',
    'def dissolve(screen, t):',
    '    for p in screen.particles():',
    '        p.vx += 60 * screen.dt',
    '        p.x += p.vx * screen.dt',
    '        p.y += math.sin(t * 3 + p.phase)',
    '        p.fade(1.7)',
    '',
    'def main():',
    '    screen = Screen(title="для тебя:")',
    '    while screen.open:',
    '        t = screen.time % 13.75',
    '        draw = render if t < 10.42 else dissolve',
    '        draw(screen, t)',
    '        screen.flip(fps=60)',
    '',
    'if __name__ == "__main__":',
    '    main()',
  ];

  const KEYWORDS = new Set(['import', 'from', 'def', 'return', 'for', 'in', 'if', 'else', 'elif', 'while', 'and', 'or', 'not', 'None', 'True', 'False', 'is', 'lambda', 'pass', 'break', 'continue', 'with', 'as', 'class']);
  const TOKEN_RE = /("(?:[^"\\]|\\.)*")|(\b\d+(?:\.\d+)?|\.\d+)|([A-Za-z_][A-Za-z0-9_]*)|(\s+)|(.)/g;

  // Подсветка: ключевые слова — розово-малиновые, вызовы/встроенные — бледно-голубые,
  // строки — бледно-зелёные, числа — слабо-тёплые, пунктуация — чуть приглушённая, прочее — светлый нейтральный.
  function tokenize(line) {
    const out = [];
    let m;
    TOKEN_RE.lastIndex = 0;
    let prevWord = '';
    while ((m = TOKEN_RE.exec(line)) !== null) {
      const raw = m[0];
      let cls = 'punct';
      if (m[1] !== undefined) {
        cls = 'str';
      } else if (m[2] !== undefined) {
        cls = 'num';
      } else if (m[3] !== undefined) {
        const w = m[3];
        const rest = line.slice(TOKEN_RE.lastIndex);
        const isCall = /^\s*\(/.test(rest);
        if (KEYWORDS.has(w)) cls = 'kw';
        else if (prevWord === 'def') cls = 'fn';
        else if (isCall) cls = 'fn';
        else cls = 'plain';
      } else if (m[4] !== undefined) {
        cls = 'plain';
      } else {
        cls = 'punct';
      }
      out.push({ text: raw, cls });
      if (m[3] !== undefined) prevWord = m[3];
      else if (m[4] === undefined) prevWord = '';
    }
    return out;
  }

  function buildEditor() {
    const frag = document.createDocumentFragment();
    CODE_LINES.forEach((line, i) => {
      const row = document.createElement('div');
      row.className = 'line';
      row.dataset.n = String(i + 1);
      const ln = document.createElement('span');
      ln.className = 'ln';
      ln.textContent = String(i + 1);
      const tx = document.createElement('span');
      tx.className = 'tx';
      const toks = tokenize(line);
      for (const t of toks) {
        if (t.cls === 'plain' || t.cls === 'punct') {
          tx.appendChild(document.createTextNode(t.text));
        } else {
          const sp = document.createElement('span');
          sp.className = t.cls;
          sp.textContent = t.text;
          tx.appendChild(sp);
        }
      }
      row.appendChild(ln);
      row.appendChild(tx);
      frag.appendChild(row);
    });
    edInner.appendChild(frag);
    edHl.style.transform = `translateY(${(HL_PAD_TOP + 2 * LH).toFixed(2)}px)`;
  }
  buildEditor();

  const lineEls = Array.from(edInner.querySelectorAll('.line'));
  let curH = -1;
  function updateEditor(t) {
    // Подсветка текущей строки
    let h;
    if (t < T1) h = 3;
    else h = Math.min(50, 4 + Math.floor((t - T1) / DT + 1e-6));
    if (h !== curH) {
      if (curH >= 1 && curH <= 50) lineEls[curH - 1].classList.remove('active');
      if (h >= 1 && h <= 50) lineEls[h - 1].classList.add('active');
      edHl.style.transform = `translateY(${(HL_PAD_TOP + (h - 1) * LH).toFixed(3)}px)`;
      curH = h;
    }
    // Автоскролл
    const scroll = clamp((t - SCROLL_START) * SCROLL_SPEED, 0, SCROLL_MAX);
    edInner.style.transform = `translate3d(0, ${(-scroll).toFixed(2)}px, 0)`;
  }

  // ------------------------------------------------------------
  //  Заголовок
  // ------------------------------------------------------------
  let lastTitleText = '';
  function updateTitle(t) {
    let n;
    if (t < TYPE_START) n = 0;
    else n = clamp(Math.floor((t - TYPE_START) / TYPE_STEP + 1e-6) + 1, 0, TITLE_FULL.length);
    const txt = TITLE_FULL.slice(0, n);
    if (txt !== lastTitleText) { titleTextEl.textContent = txt; lastTitleText = txt; }
    // курсор: видим при печати, затем мигает; исчезает в начале затухания
    let curVisible = true;
    const typedAt = TYPE_START + TYPE_STEP * (TITLE_FULL.length - 1);
    if (t >= 13.30) curVisible = false;
    else if (t >= typedAt + 0.02) curVisible = (((t - typedAt) % BLINK_PERIOD) < BLINK_PERIOD * 0.5) || t < typedAt + 0.14;
    titleCursorEl.classList.toggle('off', !curVisible);
    let alpha = 1;
    if (t > TITLE_FADE_START) alpha = clamp((TITLE_FADE_END - t) / (TITLE_FADE_END - TITLE_FADE_START), 0, 1);
    titleEl.style.opacity = alpha.toFixed(3);
  }

  // ------------------------------------------------------------
  //  Палитра и атлас глифов
  // ------------------------------------------------------------
  // Палитра: глубокий бархатный бордо → насыщенный рубиново-красный → мягкий пудрово-розовый блик
  const RAMP = [
    [0.00, 38, 6, 18],
    [0.10, 62, 7, 22],
    [0.22, 92, 9, 28],
    [0.34, 124, 12, 36],
    [0.46, 154, 16, 44],
    [0.56, 178, 30, 56],
    [0.66, 200, 52, 78],
    [0.75, 216, 80, 102],
    [0.83, 228, 114, 132],
    [0.90, 239, 146, 160],
    [0.97, 247, 178, 188],
    [1.04, 252, 206, 214],
    [1.14, 255, 230, 235],
  ];
  const SHADE_MAX = 1.14;
  const NB = 40;
  const BUCKET_COLORS = [];
  const BUCKET_R = new Uint8Array(NB);
  const BUCKET_G = new Uint8Array(NB);
  const BUCKET_B = new Uint8Array(NB);
  function rampColor(t) {
    if (t <= RAMP[0][0]) return RAMP[0].slice(1);
    for (let i = 1; i < RAMP.length; i++) {
      if (t <= RAMP[i][0]) {
        const a = RAMP[i - 1], b = RAMP[i];
        const f = (t - a[0]) / (b[0] - a[0]);
        return [lerp(a[1], b[1], f), lerp(a[2], b[2], f), lerp(a[3], b[3], f)];
      }
    }
    return RAMP[RAMP.length - 1].slice(1);
  }
  for (let b = 0; b < NB; b++) {
    const col = rampColor((b / (NB - 1)) * SHADE_MAX);
    BUCKET_COLORS.push(col);
    BUCKET_R[b] = Math.round(col[0]);
    BUCKET_G[b] = Math.round(col[1]);
    BUCKET_B[b] = Math.round(col[2]);
  }

  const WORD = 'для тебя:';
  const ATLAS = { fs: 10.2 };

  // LUT: значение shade → индекс корзины
  const LUT_N = 4096;
  const LUT_MAX = 1.6;
  const bucketLut = new Uint8Array(LUT_N);
  for (let i = 0; i < LUT_N; i++) {
    const sh = (i / (LUT_N - 1)) * LUT_MAX;
    const b = Math.round(clamp(sh / SHADE_MAX, 0, 1) * (NB - 1));
    bucketLut[i] = b;
  }
  function bucketOf(sh) {
    let i = (sh / LUT_MAX) * (LUT_N - 1);
    if (i < 0) return 0;
    if (i > LUT_N - 1) return NB - 1;
    return bucketLut[i | 0];
  }

  // ------------------------------------------------------------
  //  Фон, свечение, лепестки, пыль
  // ------------------------------------------------------------
  const bgCanvas = document.createElement('canvas');
  bgCanvas.width = W * K; bgCanvas.height = H * K;

  function buildBackground() {
    const g = bgCanvas.getContext('2d');
    g.setTransform(K, 0, 0, K, 0, 0);
    // базовый радиальный градиент по центру розы
    const rg = g.createRadialGradient(ROSE.cx, ROSE.cy, 0, ROSE.cx, ROSE.cy, 470);
    rg.addColorStop(0.00, 'rgb(46,15,27)');
    rg.addColorStop(0.20, 'rgb(42,14,26)');
    rg.addColorStop(0.42, 'rgb(37,12,23)');
    rg.addColorStop(0.58, 'rgb(33,11,21)');
    rg.addColorStop(0.80, 'rgb(26,10,19)');
    rg.addColorStop(1.00, 'rgb(20,8,16)');
    g.fillStyle = rg;
    g.fillRect(0, 0, W, H);

    // мягкая симметричная вертикальная вуаль
    const vg = g.createLinearGradient(0, 0, 0, H);
    vg.addColorStop(0, 'rgba(10,3,8,0.18)');
    vg.addColorStop(0.22, 'rgba(10,3,8,0)');
    vg.addColorStop(0.78, 'rgba(10,3,8,0)');
    vg.addColorStop(1, 'rgba(8,3,8,0.20)');
    g.fillStyle = vg;
    g.fillRect(0, 0, W, H);
  }

  function makeGlowSprite(size, stops) {
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    for (const [p, col] of stops) gr.addColorStop(p, col);
    g.fillStyle = gr;
    g.fillRect(0, 0, size, size);
    return c;
  }
  // широкое тёплое свечение вокруг розы: +~17 red в центре, +~12 на краях экрана
  const glowSpriteBig = makeGlowSprite(256, [
    [0.00, 'rgba(255,88,114,0.072)'],
    [0.40, 'rgba(252,80,106,0.062)'],
    [0.62, 'rgba(240,66,96,0.052)'],
    [0.80, 'rgba(215,48,78,0.040)'],
    [0.92, 'rgba(170,34,60,0.018)'],
    [1.00, 'rgba(140,26,50,0)'],
  ]);
  const glowSpriteCore = makeGlowSprite(128, [
    [0.00, 'rgba(255,110,136,0.100)'],
    [0.45, 'rgba(236,72,106,0.050)'],
    [1.00, 'rgba(140,26,50,0)'],
  ]);
  const goldGlowSprite = makeGlowSprite(96, [
    [0.00, 'rgba(255,190,110,0.60)'],
    [0.30, 'rgba(250,150,80,0.30)'],
    [0.65, 'rgba(230,100,60,0.08)'],
    [1.00, 'rgba(200,70,40,0)'],
  ]);

  // Мягкий размытый лепесток для боке
  function makePetalSprite(r, g, b) {
    const size = 128;
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    const x = c.getContext('2d');
    x.translate(size / 2, size / 2);
    x.scale(1, 0.62);
    const gr = x.createRadialGradient(0, 0, 4, 0, 0, 60);
    gr.addColorStop(0.00, `rgba(${Math.min(255, r + 20)},${Math.min(255, g + 12)},${Math.min(255, b + 14)}, 0.92)`);
    gr.addColorStop(0.38, `rgba(${r},${g},${b}, 0.74)`);
    gr.addColorStop(0.66, `rgba(${Math.round(r * 0.86)},${Math.round(g * 0.8)},${Math.round(b * 0.84)}, 0.36)`);
    gr.addColorStop(0.86, `rgba(${Math.round(r * 0.72)},${Math.round(g * 0.66)},${Math.round(b * 0.7)}, 0.11)`);
    gr.addColorStop(1.00, `rgba(${Math.round(r * 0.6)},${Math.round(g * 0.55)},${Math.round(b * 0.6)}, 0)`);
    x.fillStyle = gr;
    x.beginPath();
    x.arc(0, 0, 58, 0, Math.PI * 2);
    x.fill();
    return c;
  }
  const petalSprites = [
    makePetalSprite(196, 66, 94),
    makePetalSprite(164, 46, 74),
    makePetalSprite(214, 88, 114),
    makePetalSprite(136, 36, 60),
  ];

  // Фоновые лепестки (немного, крупные и размытые) и редкая пыль
  const bgRnd = mulberry32(20261228);
  const bokehPetals = [];
  for (let i = 0; i < 9; i++) {
    const big = i < 4;
    bokehPetals.push({
      x: 20 + bgRnd() * (W - 40),
      y: bgRnd() * (H + 160),
      size: big ? 22 + bgRnd() * 16 : 10 + bgRnd() * 9,
      aspect: 0.52 + bgRnd() * 0.26,
      vy: -(5 + bgRnd() * 13),
      vx: -4 + bgRnd() * 8,
      swayAmp: 5 + bgRnd() * 12,
      swayW: 0.10 + bgRnd() * 0.16,
      swayPh: bgRnd() * Math.PI * 2,
      rot: bgRnd() * Math.PI * 2,
      rotSpd: -0.10 + bgRnd() * 0.20,
      alpha: big ? 0.40 + bgRnd() * 0.22 : 0.36 + bgRnd() * 0.26,
      sprite: Math.floor(bgRnd() * petalSprites.length),
      front: i === 2 || i === 6,
    });
  }
  const dust = [];
  for (let i = 0; i < 12; i++) {
    dust.push({
      x: bgRnd() * W,
      y: bgRnd() * H,
      r: 0.6 + bgRnd() * 0.9,
      vy: -(2 + bgRnd() * 6),
      vx: -2 + bgRnd() * 4,
      ph: bgRnd() * Math.PI * 2,
      tw: 0.5 + bgRnd() * 1.1,
      a: 0.14 + bgRnd() * 0.22,
    });
  }

  function drawBokeh(t, front) {
    for (const p of bokehPetals) {
      if (p.front !== front) continue;
      const span = H + 160;
      let y = (p.y + p.vy * t) % span;
      if (y < 0) y += span;
      y -= 80;
      const x = p.x + p.vx * t + Math.sin(t * p.swayW * Math.PI * 2 + p.swayPh) * p.swayAmp;
      const rot = p.rot + p.rotSpd * t + Math.sin(t * 0.35 + p.swayPh) * 0.25;
      const dw = p.size * (front ? 1.15 : 1);
      const dh = dw * p.aspect;
      ctx.save();
      ctx.globalAlpha = p.alpha * (front ? 0.55 : 1) * (front ? 1 : 0.92);
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.drawImage(petalSprites[p.sprite], -dw / 2, -dh / 2, dw, dh * 1.25);
      ctx.restore();
    }
  }

  function drawDust(t) {
    for (const d of dust) {
      let y = (d.y + d.vy * t) % (H + 20);
      if (y < 0) y += H + 20;
      y -= 10;
      const x = d.x + d.vx * t + Math.sin(t * 0.5 + d.ph) * 3;
      const a = d.a * (0.5 + 0.5 * Math.sin(t * d.tw + d.ph));
      if (a <= 0.02) continue;
      ctx.globalAlpha = a;
      ctx.fillStyle = '#f09ab0';
      ctx.beginPath();
      ctx.arc(x, y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------------------
  //  Роза: параметры (спираль Фибоначчи + S-образные загнутые губы)
  // ------------------------------------------------------------
  function norm3(v) {
    const l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  }
  const GOLDEN_ANGLE = 2.399963229728653; // 137.508°
  const ROSE = {
    scale: 162, cx: 237, cy: 438,
    pitch: 1.15, dist: 7.5,
    // Свет в view-space: сверху-слева-спереди (живой градиент от светлой левой стороны к рубиновой правой)
    light: norm3([-0.42, 0.36, 0.83]),
    goldY: 0.36,
    petalCount: 32,
    // Параметрический S-профиль и подсвеченный край лепестка
    lipStart: 0.52, lipPow: 1.48,
  };

  // Сетка ячеек
  const CW = 3.03, CH = 3.89;
  const COLS = Math.ceil(W / CW) + 1;
  const ROWS = Math.ceil(H / CH) + 1;
  const NC = COLS * ROWS;
  const invCW = 1 / CW, invCH = 1 / CH;

  const zbuf = new Float32Array(NC);
  const sbuf = new Float32Array(NC);
  const occBuf = new Float32Array(NC);
  const ztmp = new Float32Array(NC);
  const stmp = new Float32Array(NC);
  let poseBud = [], poseOpen = [];

  // Оффскрин-буферы для бархатного подслоя и мягкого свечения (screen.glow)
  const fillCanvas = document.createElement('canvas');
  fillCanvas.width = COLS; fillCanvas.height = ROWS;
  const fillCtx = fillCanvas.getContext('2d');
  const fillImg = fillCtx.createImageData(COLS, ROWS);
  const fillData = fillImg.data;
  const fillU32 = new Uint32Array(fillData.buffer);

  const fadeMaskCanvas = document.createElement('canvas');
  fadeMaskCanvas.width = COLS; fadeMaskCanvas.height = ROWS;

  const GW = Math.ceil(COLS / 2), GH = Math.ceil(ROWS / 2);
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = GW; glowCanvas.height = GH;
  const glowCtx = glowCanvas.getContext('2d');
  const glowImg = glowCtx.createImageData(GW, GH);
  const glowData = glowImg.data;
  const glowU32 = new Uint32Array(glowData.buffer);

  // Быстрый буфер глифов (1 putImageData по dirty-bbox + 1 drawImage вместо ~7000 вызовов drawImage)
  const GCW = 6, GCH = 8, GDH = 12, GDY = -2;
  const GLW = COLS * GCW, GLH = ROWS * GCH;
  const glyphCanvas = document.createElement('canvas');
  glyphCanvas.width = GLW; glyphCanvas.height = GLH;
  const glyphCtx = glyphCanvas.getContext('2d');
  const glyphImg = glyphCtx.createImageData(GLW, GLH);
  const glyphU32 = new Uint32Array(glyphImg.data.buffer);
  let glyphMasks = null; // массив { dx, dy, a } на каждый символ WORD
  let prevPx0 = 0, prevPy0 = 0, prevPx1 = -1, prevPy1 = -1;
  const SX_G = GCW / CW, SY_G = GCH / CH;

  function clearGlyphBuffer() {
    if (prevPx1 >= prevPx0 && prevPy1 >= prevPy0) {
      const x0 = Math.max(0, prevPx0), x1 = Math.min(GLW, prevPx1 + 1);
      const y0 = Math.max(0, prevPy0), y1 = Math.min(GLH, prevPy1 + 1);
      for (let py = y0; py < y1; py++) {
        glyphU32.fill(0, py * GLW + x0, py * GLW + x1);
      }
      prevPx1 = -1; prevPy1 = -1;
    }
  }

  function buildGlyphMasks() {
    const c = document.createElement('canvas');
    c.width = GCW; c.height = GDH;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.font = `500 ${ATLAS.fs}px "JetBrains Mono", "Cascadia Mono", Consolas, monospace`;
    const masks = [];
    for (let ci = 0; ci < WORD.length; ci++) {
      const ch = WORD[ci];
      if (ch === ' ') { masks.push(null); continue; }
      g.clearRect(0, 0, GCW, GDH);
      g.fillStyle = '#fff';
      g.fillText(ch, GCW * 0.5, 9.2);
      const d = g.getImageData(0, 0, GCW, GDH).data;
      const dx = [], dy = [], a = [];
      for (let y = 0; y < GDH; y++) {
        for (let x = 0; x < GCW; x++) {
          const al = d[(y * GCW + x) * 4 + 3];
          if (al > 14) { dx.push(x); dy.push(y); a.push(al); }
        }
      }
      masks.push({
        dx: new Int8Array(dx),
        dy: new Int8Array(dy),
        a: new Uint8Array(a),
        n: dx.length,
      });
    }
    return masks;
  }

  // Построение одной «позы» розы (b: 0 — бутон, 1 — раскрытая)
  // Непрерывная спираль Фибоначчи вместо концентрических колец даёт живую «улитку» в центре
  // и крупные скруглённые лепестки-лопасти с выемками по краю.
  function buildPose(b) {
    const R = ROSE;
    const N = R.petalCount;
    const pose = [];

    for (let p = 0; p < N; p++) {
      const t = p / (N - 1);                  // 0 (центр) .. 1 (внешний край)
      const isOuter = smoothstep((t - 0.58) / 0.42);
      const isInner = 1 - smoothstep(t / 0.35);

      // Лёгкая детерминированная органическая вариация по лепесткам
      const h1 = Math.sin(p * 12.9898 + 4.1414) * 43758.5453;
      const r1 = h1 - Math.floor(h1);         // 0..1
      const h2 = Math.sin(p * 78.233 + 1.37) * 43758.5453;
      const r2 = h2 - Math.floor(h2);

      // Мягкая детерминированная вариация (сбалансированный венок лепестков)
      const lenVar = 1 + (r1 - 0.5) * (0.025 + 0.055 * isOuter);
      const tiltVar = (r2 - 0.5) * (0.03 + 0.05 * isOuter);
      const widVar = 1 + (r2 - 0.5) * (0.04 + 0.06 * isOuter);

      // Размеры и расположение по спирали (сбалансированный венок пышных внешних лопастей)
      const L_open = (0.20 + 0.80 * Math.pow(t, 0.86)) * lenVar;
      const budScale = lerp(0.88, 0.44, t);
      const L = L_open * lerp(budScale, 1.0, b);

      // Радиус основания растёт по спирали; внутренние оставляют ямку под золотую сердцевину
      const xb = 0.082 + 0.215 * Math.pow(t, 1.02);
      // Высота основания плавно опускается к внешним слоям → ступеньки без z-борьбы
      const yb = lerp(0.32, -0.15, Math.pow(t, 0.90)) - lerp(0.0, 0.05 * (1 - t), 1 - b);

      // Полуширина: широкие плюшевые округлые лопасти
      const w = (0.140 + 0.360 * Math.pow(t, 0.85)) * widVar;

      // Угол раскрытия от вертикали: внутренние образуют бутон-спираль, внешние пышно раскрыты
      const tiltOpen = lerp(0.24, 1.10, Math.pow(t, 0.86)) + tiltVar;
      const tiltBud = lerp(0.10, 0.52, t);
      const tiltP = lerp(tiltBud, tiltOpen, b);

      // S-образный позвоночник: сначала чашей к центру, затем мягкий широкий отворот губы наружу
      const cupBack = lerp(0.60, 0.35, t);
      const lipFlare = lerp(0.28, 0.54, t) * lerp(0.50, 1.0, b);

      // Поперечная чаша: внутренние свёрнуты в трубочку-спираль, внешние — широкая открытая ложка
      const cupOpen = lerp(1.52, 0.46, Math.pow(t, 0.78));
      const cupP = lerp(Math.min(1.65, cupOpen * 1.12), cupOpen, b);

      // Закрутка лепестка вдоль роста — создаёт спиральный завиток вокруг золотого центра
      const swirl = lerp(1.06, 0.14, Math.pow(t, 0.70));

      // Скругление углов и мягкая волна на внешнем крае
      const round = lerp(0.18, 0.38, t);
      const ruf = lerp(0.006, 0.030, Math.pow(t, 1.1));
      const rufN = lerp(1.1, 1.6, t);

      // Затемнение у основания и яркость слоя (внутренние губы тоже ловят свет!)
      const aoB = lerp(0.44, 0.64, Math.pow(t, 0.65));
      const gain = lerp(0.95, 1.03, Math.pow(t, 0.65));

      // Азимут по золотому углу + лёгкая неравномерность
      const phiJit = (r1 - 0.5) * 0.08 + 0.04 * Math.sin(p * 1.7);
      const phi0 = p * GOLDEN_ANGLE + 0.35 + phiJit;
      const ph = p * 2.13 + r2 * 3.1;

      // Разрешение сетки: плотно без пропусков, с защитой от просветов в zbuf
      const Nu = Math.round(14 + 28 * L_open);
      const Nv = Math.round(22 + 56 * L_open);
      const invNu = 1 / (Nu - 1);
      const invNv = 1 / (Nv - 1);

      // Интеграция S-образного позвоночника лепестка
      const sx = new Float64Array(Nu), sy = new Float64Array(Nu);
      sx[0] = xb; sy[0] = yb;
      for (let iu = 1; iu < Nu; iu++) {
        const s = (iu - 1) * invNu;
        const beta = (tiltP - cupBack * (1 - s) * (1 - s)) + lipFlare * s * s * s;
        sx[iu] = sx[iu - 1] + Math.sin(beta) * invNu * L;
        sy[iu] = sy[iu - 1] + Math.cos(beta) * invNu * L;
      }

      const n = Nu * Nv;
      const xs = new Float32Array(n), ys = new Float32Array(n), zs = new Float32Array(n);
      const nxs = new Float32Array(n), nys = new Float32Array(n), nzs = new Float32Array(n);
      const aos = new Float32Array(n);
      const lips = new Float32Array(n);

      const thMax = cupP * 1.28;
      const sinTh = Math.sin(thMax < 0.25 ? 0.25 : thMax);
      const pinchAmt = lerp(0.01, 0.035, isOuter);

      for (let iu = 0; iu < Nu; iu++) {
        const u = iu * invNu;
        const u2 = u * u;
        const lipU = smoothstep((u - R.lipStart) / (1 - R.lipStart));
        const lipBaseU = Math.pow(lipU, R.lipPow) * gain;
        for (let iv = 0; iv < Nv; iv++) {
          const v = -1 + 2 * iv * invNv;
          const vc = v < 0 ? -v : v;
          const v2 = vc * vc;

          // Скругление в широкую сердцевидную лопасть + мягкое гофре по краю
          const wave = Math.sin(rufN * Math.PI * v + ph);
          const svRaw = u * (1 - round * Math.pow(vc, 2.2)) + ruf * wave * u2 * (0.3 + 0.7 * vc);
          const sv = svRaw < 0 ? 0 : svRaw > 1 ? 1 : svRaw;
          const su = sv * (Nu - 1);
          const i0 = su | 0;
          const i1 = i0 < Nu - 1 ? i0 + 1 : Nu - 1;
          const f = su - i0;
          const xS = sx[i0] + (sx[i1] - sx[i0]) * f;
          const yS = sy[i0] + (sy[i1] - sy[i0]) * f;

          const beta = (tiltP - cupBack * (1 - sv) * (1 - sv)) + lipFlare * sv * sv * sv;
          const tx = Math.sin(beta), ty = Math.cos(beta);
          const nR = -ty, nY = tx;

          // Широкая плюшевая форма «ложка/сердце»
          const uw = sv / 0.66;
          const rise = Math.pow(Math.sin(Math.PI * 0.5 * (uw > 1 ? 1 : uw)), 0.70);
          const tipTaper = 1 - 0.08 * smoothstep((sv - 0.80) / 0.20);
          const hw = w * (0.14 + 0.86 * rise) * tipTaper;

          const Rc = hw / sinTh;
          const th = v * thMax;
          const lat = Rc * Math.sin(th);
          let off = Rc * (1 - Math.cos(th));
          // Лёгкий классический отгиб центра губы наружу (уголок розы) и мягкая волна
          const centerPeak = Math.exp(-v2 * 7.5) * u2 * u * pinchAmt * L;
          off += -centerPeak + ruf * L * 1.1 * Math.sin(rufN * Math.PI * v + ph + 1.1) * u2;

          // Более крутой отворот наружу на краю губы (делает широкую светящуюся подушку)
          const rollOut = lipU * lipU * (0.045 + 0.055 * (1 - isInner)) * L * (0.7 + 0.3 * (1 - v2));
          const lx = xS + (off - rollOut) * nR;
          const lyy = yS + (off - rollOut) * nY;
          const lz = lat;

          const phi = phi0 + swirl * Math.pow(sv, 1.22);
          const c = Math.cos(phi), s = Math.sin(phi);
          const idx = iu * Nv + iv;
          xs[idx] = lx * c - lz * s;
          ys[idx] = lyy;
          zs[idx] = lx * s + lz * c;

          // AO: глубокая бархатная тень у основания и в кармане чаши
          const baseF = 1 - (sv * 1.12 > 1 ? 1 : sv * 1.12);
          const cupShadow = 1 - 0.22 * (1 - v2) * (1 - lipU);
          aos[idx] = (1 - aoB * Math.pow(baseF, 1.45)) * cupShadow * gain;

          // Губа оборачивает верхний край и слегка заходит на скруглённые плечи;
          // у внутренних лепестков блик чуть выраженнее, чтобы спираль читалась от самого центра
          const shoulder = smoothstep((vc - 0.78) / 0.22) * smoothstep((u - 0.45) / 0.42) * 0.28 * gain;
          const innerBoost = 1 + 0.22 * isInner;
          lips[idx] = Math.min(1.06, (lipBaseU * (0.88 + 0.14 * (1 - v2 * 0.5)) + shoulder * (1 - lipBaseU * 0.7)) * innerBoost);
        }
      }

      // Нормали: dv × du (внутренняя сторона лепестка)
      for (let iu = 0; iu < Nu; iu++) {
        const iu0 = iu > 0 ? iu - 1 : 0, iu1 = iu < Nu - 1 ? iu + 1 : Nu - 1;
        for (let iv = 0; iv < Nv; iv++) {
          const iv0 = iv > 0 ? iv - 1 : 0, iv1 = iv < Nv - 1 ? iv + 1 : Nv - 1;
          const a = iu0 * Nv + iv, bI = iu1 * Nv + iv;
          const c0 = iu * Nv + iv0, d = iu * Nv + iv1;
          const dux = xs[bI] - xs[a], duy = ys[bI] - ys[a], duz = zs[bI] - zs[a];
          const dvx = xs[d] - xs[c0], dvy = ys[d] - ys[c0], dvz = zs[d] - zs[c0];
          const nx = dvy * duz - dvz * duy;
          const ny = dvz * dux - dvx * duz;
          const nz = dvx * duy - dvy * dux;
          const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
          const invL = 1 / len;
          const idx = iu * Nv + iv;
          nxs[idx] = nx * invL; nys[idx] = ny * invL; nzs[idx] = nz * invL;
        }
      }
      pose.push({ layer: p, L: L_open, xs, ys, zs, nxs, nys, nzs, aos, lips });
    }
    return pose;
  }

  function buildRoseGeometry() {
    poseBud = buildPose(0);
    poseOpen = buildPose(1);
  }

  // SSAO-выборка: 18 смещений (2 кольца + внешние опорные точки) для быстрых мягких креазов
  const SSAO_DX = [], SSAO_DY = [], SSAO_THR = [], SSAO_NRM = [];
  {
    function add(dx, dy) {
      const r = Math.sqrt(dx * dx + dy * dy);
      SSAO_DX.push(Math.round(dx)); SSAO_DY.push(Math.round(dy));
      SSAO_THR.push(0.010 + 0.015 * r);
      SSAO_NRM.push(1 / (0.055 + 0.013 * r));
    }
    const d8 = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
    for (const [dx, dy] of d8) add(dx, dy);
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + 0.25; add(2.6 * Math.cos(a), 2.1 * Math.sin(a)); }
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + 0.72; add(4.2 * Math.cos(a), 3.4 * Math.sin(a)); }
  }
  const SSAO_N = SSAO_DX.length;
  let bbR0 = 0, bbR1 = 0, bbC0 = 0, bbC1 = 0;

  // Убираем одиночные щели и просветы заднего тёмного лепестка сквозь передний
  function fillPinholes() {
    const r0 = Math.max(1, bbR0), r1 = Math.min(ROWS - 2, bbR1);
    const c0 = Math.max(1, bbC0), c1 = Math.min(COLS - 2, bbC1);
    const copy0 = (r0 - 1) * COLS, copy1 = (r1 + 2) * COLS;
    ztmp.set(zbuf.subarray(copy0, copy1), copy0);
    stmp.set(sbuf.subarray(copy0, copy1), copy0);
    for (let row = r0; row <= r1; row++) {
      const rb = row * COLS;
      for (let col = c0; col <= c1; col++) {
        const idx = rb + col;
        const zc = ztmp[idx];
        const l = ztmp[idx - 1], ri = ztmp[idx + 1];
        const u = ztmp[idx - COLS], d = ztmp[idx + COLS];
        if (zc < -1e8) {
          const lf = l > -1e8, rif = ri > -1e8, uf = u > -1e8, df = d > -1e8;
          const cnt = (lf ? 1 : 0) + (rif ? 1 : 0) + (uf ? 1 : 0) + (df ? 1 : 0);
          if (cnt >= 3 || (lf && rif) || (uf && df)) {
            let zSum = 0, sSum = 0;
            if (lf) { zSum += l; sSum += stmp[idx - 1]; }
            if (rif) { zSum += ri; sSum += stmp[idx + 1]; }
            if (uf) { zSum += u; sSum += stmp[idx - COLS]; }
            if (df) { zSum += d; sSum += stmp[idx + COLS]; }
            zbuf[idx] = zSum / cnt;
            sbuf[idx] = sSum / cnt;
          }
        } else {
          // Если >=3 соседа сильно ближе к камере (просвет заднего лепестка сквозь 1-пиксельный зазор), залечиваем!
          const thr = zc + 0.08;
          let cnt = 0, zSum = 0, sSum = 0;
          if (l > thr) { cnt++; zSum += l; sSum += stmp[idx - 1]; }
          if (ri > thr) { cnt++; zSum += ri; sSum += stmp[idx + 1]; }
          if (u > thr) { cnt++; zSum += u; sSum += stmp[idx - COLS]; }
          if (d > thr) { cnt++; zSum += d; sSum += stmp[idx + COLS]; }
          if (cnt >= 3) {
            zbuf[idx] = zSum / cnt;
            sbuf[idx] = sSum / cnt;
          }
        }
      }
    }
  }

  function applySSAO() {
    const n = SSAO_N;
    const r0 = Math.max(0, bbR0), r1 = Math.min(ROWS - 1, bbR1);
    const c0 = Math.max(0, bbC0), c1 = Math.min(COLS - 1, bbC1);
    for (let row = r0; row <= r1; row++) {
      const rb = row * COLS;
      for (let col = c0; col <= c1; col++) {
        const idx = rb + col;
        const z = zbuf[idx];
        if (z < -1e8) { occBuf[idx] = 0; continue; }
        let o = 0;
        for (let s = 0; s < n; s++) {
          const nx = col + SSAO_DX[s], ny = row + SSAO_DY[s];
          if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) continue;
          const zn = zbuf[ny * COLS + nx];
          if (zn < -1e8) continue;
          const dz = zn - z - SSAO_THR[s];
          if (dz > 0) o += dz * SSAO_NRM[s];
        }
        occBuf[idx] = o;
      }
    }
    for (let row = r0; row <= r1; row++) {
      const rb = row * COLS;
      for (let col = c0; col <= c1; col++) {
        const idx = rb + col;
        const o = occBuf[idx];
        if (o > 0) {
          const k = 1 - o * 0.068;
          sbuf[idx] *= k > 0.31 ? k : 0.31;
        }
      }
    }
  }

  // Отрисовка розы в z-буфер
  let roseFrameValid = false;
  let lastPerf = { proj: 0, hole: 0, ssao: 0, fill: 0, glyph: 0, cells: 0 };
  const SHADE = { base: 0.064, diff: 0.53, lip: 0.39, lipBase: 0.38, rim: 0.13 };
  function computeRose(yaw, S, bloom) {
    const _t0 = performance.now();
    zbuf.fill(-1e9);
    const R = ROSE;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cp = Math.cos(R.pitch), sp = Math.sin(R.pitch);
    const Lx = R.light[0], Ly = R.light[1], Lz = R.light[2];
    const scale = R.scale * S;
    const cx = R.cx, cyS = R.cy, dist = R.dist;
    const bb = clamp(bloom, 0, 1);
    const fullOpen = bb >= 0.999;
    const np = poseOpen.length;
    const sBase = SHADE.base, sDiff = SHADE.diff, sLip = SHADE.lip, sLipBase = SHADE.lipBase, sLipDiff = 1 - sLipBase, sRim = SHADE.rim;
    let minR = ROWS, maxR = 0, minC = COLS, maxC = 0;

    for (let pi = 0; pi < np; pi++) {
      const B = poseOpen[pi];
      const Bxs = B.xs, Bys = B.ys, Bzs = B.zs, Bnx = B.nxs, Bny = B.nys, Bnz = B.nzs, Bao = B.aos, Blip = B.lips;
      const n = Bxs.length;

      if (fullOpen) {
        for (let k = 0; k < n; k++) {
          const x0 = Bxs[k], y0 = Bys[k], z0 = Bzs[k];
          const x = x0 * cy + z0 * sy;
          const z = -x0 * sy + z0 * cy;
          const Yv = y0 * cp - z * sp;
          const Zv = y0 * sp + z * cp;
          const persp = dist / (dist - Zv);
          const col = ((cx + scale * x * persp) * invCW) | 0;
          const row = ((cyS - scale * Yv * persp) * invCH) | 0;
          if (col < 0 || col >= COLS || row < 0 || row >= ROWS) continue;
          const idx = row * COLS + col;
          if (Zv <= zbuf[idx]) continue;
          const nx0 = Bnx[k], ny0 = Bny[k], nz0 = Bnz[k];
          let nx = nx0 * cy + nz0 * sy;
          const nrz = -nx0 * sy + nz0 * cy;
          let nyv = ny0 * cp - nrz * sp;
          let nzv = ny0 * sp + nrz * cp;
          if (nzv < 0) { nx = -nx; nyv = -nyv; nzv = -nzv; }
          let diff = nx * Lx + nyv * Ly + nzv * Lz;
          if (diff < 0) diff = 0;
          const rimD = 1 - nzv;
          const ao = Bao[k], lip = Blip[k];
          zbuf[idx] = Zv;
          sbuf[idx] = (sBase + sDiff * diff + rimD * rimD * sRim) * ao + sLip * lip * (sLipBase + sLipDiff * diff) * (0.48 + 0.52 * ao);
          if (row < minR) minR = row;
          if (row > maxR) maxR = row;
          if (col < minC) minC = col;
          if (col > maxC) maxC = col;
        }
      } else {
        const A = poseBud[pi];
        const Axs = A.xs, Ays = A.ys, Azs = A.zs, Anx = A.nxs, Any = A.nys, Anz = A.nzs, Aao = A.aos, Alip = A.lips;
        for (let k = 0; k < n; k++) {
          const x0 = Axs[k] + (Bxs[k] - Axs[k]) * bb;
          const y0 = Ays[k] + (Bys[k] - Ays[k]) * bb;
          const z0 = Azs[k] + (Bzs[k] - Azs[k]) * bb;
          const x = x0 * cy + z0 * sy;
          const z = -x0 * sy + z0 * cy;
          const Yv = y0 * cp - z * sp;
          const Zv = y0 * sp + z * cp;
          const persp = dist / (dist - Zv);
          const col = ((cx + scale * x * persp) * invCW) | 0;
          const row = ((cyS - scale * Yv * persp) * invCH) | 0;
          if (col < 0 || col >= COLS || row < 0 || row >= ROWS) continue;
          const idx = row * COLS + col;
          if (Zv <= zbuf[idx]) continue;
          const nx0 = Anx[k] + (Bnx[k] - Anx[k]) * bb;
          const ny0 = Any[k] + (Bny[k] - Any[k]) * bb;
          const nz0 = Anz[k] + (Bnz[k] - Anz[k]) * bb;
          let nx = nx0 * cy + nz0 * sy;
          const nrz = -nx0 * sy + nz0 * cy;
          let nyv = ny0 * cp - nrz * sp;
          let nzv = ny0 * sp + nrz * cp;
          const invL = 1 / (Math.sqrt(nx * nx + nyv * nyv + nzv * nzv) || 1);
          nx *= invL; nyv *= invL; nzv *= invL;
          if (nzv < 0) { nx = -nx; nyv = -nyv; nzv = -nzv; }
          let diff = nx * Lx + nyv * Ly + nzv * Lz;
          if (diff < 0) diff = 0;
          const rimD = 1 - nzv;
          const ao = Aao[k] + (Bao[k] - Aao[k]) * bb;
          const lip = Alip[k] + (Blip[k] - Alip[k]) * bb;
          zbuf[idx] = Zv;
          sbuf[idx] = (sBase + sDiff * diff + rimD * rimD * sRim) * ao + sLip * lip * (sLipBase + sLipDiff * diff) * (0.48 + 0.52 * ao);
          if (row < minR) minR = row;
          if (row > maxR) maxR = row;
          if (col < minC) minC = col;
          if (col > maxC) maxC = col;
        }
      }
    }
    bbR0 = minR; bbR1 = maxR; bbC0 = minC; bbC1 = maxC;
    const _t1 = performance.now();
    if (minR <= maxR) {
      fillPinholes();
      const _t2 = performance.now();
      applySSAO();
      const _t3 = performance.now();
      lastPerf.proj = _t1 - _t0;
      lastPerf.hole = _t2 - _t1;
      lastPerf.ssao = _t3 - _t2;
    }
    roseFrameValid = true;
  }

  // Позиция золотой сердцевины на экране
  function goldPos(S) {
    const R = ROSE;
    const cp = Math.cos(R.pitch), sp = Math.sin(R.pitch);
    const Yv = R.goldY * cp, Zv = R.goldY * sp;
    const persp = R.dist / (R.dist - Zv);
    return { x: R.cx, y: R.cy - R.scale * S * Yv * persp - 1, s: S * persp };
  }

  function drawRoseGlyphs(t, S, intensity, B) {
    const _tf0 = performance.now();
    if (!glyphMasks) {
      drawGoldenCentre(t, S, intensity, B);
      return;
    }
    if (bbR0 > bbR1) {
      drawGoldenCentre(t, S, intensity, B);
      return;
    }
    const r0 = Math.max(0, bbR0), r1 = Math.min(ROWS - 1, bbR1);
    const c0 = Math.max(0, bbC0), c1 = Math.min(COLS - 1, bbC1);

    // 1) Бархатный подслой (насыщенный тёмно-красный/малиновый фон лепестков под символами)
    // и буфер мягкого свечения светлых кромок (screen.glow)
    fillU32.fill(0);
    glowU32.fill(0);
    for (let row = r0; row <= r1; row++) {
      const rb = row * COLS;
      const grb = (row >> 1) * GW;
      for (let col = c0; col <= c1; col++) {
        const idx = rb + col;
        if (zbuf[idx] < -1e8) continue;
        const sh = sbuf[idx] * intensity;
        const b = bucketOf(sh);
        // Глубокий рубиново-бордовый подслой: буквы читаются чётко, а тело лепестка — бархатное
        const r = Math.min(132, (BUCKET_R[b] * 0.49) | 0);
        const g = Math.min(42, (BUCKET_G[b] * 0.21) | 0);
        const bl = Math.min(60, (BUCKET_B[b] * 0.33) | 0);
        const a = sh < 0.2 ? (168 + sh * 330) | 0 : 238;
        fillU32[idx] = (a << 24) | (bl << 16) | (g << 8) | r;

        // В буфер свечения идут светлые розовые кромки (мягкий бархатный ореол)
        if (b >= 19) {
          const gi = grb + (col >> 1);
          const f = (b - 18) / (NB - 18);
          const ga = (f * 215) | 0;
          const curA = (glowU32[gi] >>> 24);
          if (ga > curA) {
            const gr = BUCKET_R[b], gg = BUCKET_G[b], gb = BUCKET_B[b];
            glowU32[gi] = (ga << 24) | (gb << 16) | (gg << 8) | gr;
          }
        }
      }
    }
    fillCtx.putImageData(fillImg, 0, 0);
    glowCtx.putImageData(glowImg, 0, 0);

    ctx.imageSmoothingEnabled = true;
    // Мягкий бархатный лепесток под буквами
    ctx.drawImage(fillCanvas, 0, 0, COLS * CW, ROWS * CH);
    const _tf1 = performance.now();

    // 2) Сверхбыстрый блит ASCII-глифов «для тебя:» в один ImageData-буфер (в ~8× быстрее drawImage)
    clearGlyphBuffer();

    let cells = 0;
    const rG0 = Math.max(3, r0);
    for (let row = rG0; row <= r1; row++) {
      const baseY = row * GCH + GDY;
      const rowBase = row * COLS;
      for (let col = c0; col <= c1; col++) {
        const idx = rowBase + col;
        if (zbuf[idx] < -1e8) continue;
        const ci = (col + row * 3) % WORD.length;
        const m = glyphMasks[ci];
        if (!m) continue;
        const b = bucketOf(sbuf[idx] * intensity);
        const cr = BUCKET_R[b], cg = BUCKET_G[b], cb = BUCKET_B[b];
        const baseX = col * GCW;
        const mdx = m.dx, mdy = m.dy, ma = m.a, mn = m.n;
        for (let k = 0; k < mn; k++) {
          const py = baseY + mdy[k];
          if (py < 0 || py >= GLH) continue;
          const pIdx = py * GLW + baseX + mdx[k];
          const na = ma[k];
          if (na >= (glyphU32[pIdx] >>> 24)) {
            glyphU32[pIdx] = (na << 24) | (cb << 16) | (cg << 8) | cr;
          }
        }
        cells++;
      }
    }

    const dx0 = Math.max(0, c0 * GCW);
    const dy0 = Math.max(0, rG0 * GCH + GDY);
    const dx1 = Math.min(GLW, (c1 + 1) * GCW);
    const dy1 = Math.min(GLH, r1 * GCH + GDY + GDH + 1);
    const dw = dx1 - dx0, dh = dy1 - dy0;
    if (dw > 0 && dh > 0) {
      glyphCtx.putImageData(glyphImg, 0, 0, dx0, dy0, dw, dh);
      ctx.drawImage(glyphCanvas, dx0, dy0, dw, dh, dx0 * (CW / GCW), dy0 * (CH / GCH), dw * (CW / GCW), dh * (CH / GCH));
      prevPx0 = dx0; prevPy0 = dy0; prevPx1 = dx1 - 1; prevPy1 = dy1 - 1;
    }

    // 3) Лёгкий световой ореол поверх светлых губ лепестков (screen.glow)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.27 * intensity;
    ctx.drawImage(glowCanvas, 0, 0, GW * 2 * CW, GH * 2 * CH);
    ctx.restore();
    const _tf2 = performance.now();
    lastPerf.fill = _tf1 - _tf0;
    lastPerf.glyph = _tf2 - _tf1;
    lastPerf.cells = cells;

    // 4) Золотая сердцевина
    drawGoldenCentre(t, S, intensity, B);
  }

  function drawGoldenCentre(t, S, intensity, B) {
    const gp = goldPos(S);
    const k = smoothstep(clamp(B * 1.15, 0, 1)) * clamp(S * 1.25, 0, 1) * intensity;
    if (k <= 0.02) return;
    const pulse = 0.88 + 0.12 * Math.sin(t * 4.6);
    const size = lerp(12, 30, clamp(gp.s * 1.25, 0, 1)) * (0.9 + 0.1 * pulse);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = clamp(0.72 * k * pulse, 0, 1);
    ctx.drawImage(goldGlowSprite, gp.x - size * 0.5, gp.y - size * 0.5, size, size);
    ctx.restore();
    // золотые «искры» в сердцевине
    ctx.save();
    ctx.globalAlpha = clamp(k, 0, 1);
    const sc = 0.55 + 0.45 * clamp(gp.s, 0, 1);
    const pts = [
      [0.0, 0.0, 1.55, 'rgb(255,208,132)'],
      [-2.7, 0.5, 1.15, 'rgb(250,178,100)'],
      [2.5, -0.6, 1.15, 'rgb(250,178,100)'],
      [0.3, -2.9, 1.05, 'rgb(246,162,92)'],
      [-0.5, 3.0, 1.05, 'rgb(246,162,92)'],
      [-4.6, -2.2, 0.85, 'rgba(236,140,80,0.85)'],
      [4.8, 2.3, 0.85, 'rgba(236,140,80,0.85)'],
    ];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const tw = 0.82 + 0.18 * Math.sin(t * 3.1 + i * 1.9);
      ctx.fillStyle = p[3];
      ctx.beginPath();
      ctx.arc(gp.x + p[0] * sc, gp.y + p[1] * sc, p[2] * sc * tw, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // ------------------------------------------------------------
  //  Растворение (dissolve)
  // ------------------------------------------------------------
  const FADE_RATE = 2.15;      // экспоненциальное затухание частиц (чисто исчезают к ~12.4 с)
  const DELAY_MAX = 1.22;      // волна «с права на лево»
  const ACC_X = 60;            // p.vx += 60 * dt
  let particles = [];
  let dissolveReady = false;
  let dissolveSnapshot = null;
  let dissolveXMin = 0, dissolveXMax = W;

  function snapshotRose() {
    if (!roseFrameValid) return null;
    const cells = [];
    let xmin = 1e9, xmax = -1e9;
    for (let row = 0; row < ROWS; row++) {
      const rowBase = row * COLS;
      for (let col = 0; col < COLS; col++) {
        const idx = rowBase + col;
        if (zbuf[idx] < -1e8) continue;
        const x = col * CW, y = row * CH;
        if (x < xmin) xmin = x;
        if (x > xmax) xmax = x;
        cells.push({ col, row, x, y, sh: sbuf[idx], ci: (col + row * 3) % WORD.length });
      }
    }
    return { cells, xmin, xmax };
  }

  const dvRnd = mulberry32(777);
  function buildParticles(snap) {
    particles = [];
    const { cells, xmin, xmax } = snap;
    dissolveXMin = xmin;
    dissolveXMax = xmax;
    const spanX = Math.max(1, xmax - xmin);
    for (const c of cells) {
      const nx = (c.x - xmin) / spanX;          // 0 слева .. 1 справа
      const ny = (c.y - (ROSE.cy - 174)) / 340;
      const organic = (dvRnd() - 0.5) * 0.24 + 0.06 * Math.sin(ny * 7.5 + nx * 3.0);
      const delay = DELAY_MAX * Math.pow(1 - nx, 0.85) + organic;
      const vx = 12 + 52 * (1 - nx) + (dvRnd() - 0.5) * 34;
      const vy = (dvRnd() - 0.5) * 46 - 4;
      particles.push({
        x: c.x, y: c.y, ci: c.ci, b: bucketOf(c.sh),
        delay: Math.max(0, delay), vx, vy,
        phase: dvRnd() * Math.PI * 2,
        wob: 1.2 + dvRnd() * 2.0,
      });
    }
    dissolveReady = true;
  }

  function drawDissolve(tp, t) {
    if (!glyphMasks) return 0;

    // Мягкий бархатный подслой плавно тает с растушёванной кромкой по волне растворения (без вертикального шва)
    if (tp < DELAY_MAX + 0.25 && bbR0 <= bbR1) {
      const spanX = Math.max(1, dissolveXMax - dissolveXMin);
      const frontFrac = clamp(tp / DELAY_MAX, 0, 1);
      const waveX = dissolveXMax - spanX * Math.pow(frontFrac, 1.17);
      const fadeA = clamp(1 - smoothstep((tp - 0.1) / (DELAY_MAX + 0.15)), 0, 1);
      if (fadeA > 0.01) {
        const fw = fillCanvas.width, fh = fillCanvas.height;
        const fm = fadeMaskCanvas.getContext('2d');
        fm.globalCompositeOperation = 'source-over';
        fm.clearRect(0, 0, fw, fh);
        fm.drawImage(fillCanvas, 0, 0);
        const wx = waveX / CW;
        const grad = fm.createLinearGradient(wx - 16, 0, wx + 12, 0);
        grad.addColorStop(0, 'rgba(0,0,0,1)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        fm.globalCompositeOperation = 'destination-in';
        fm.fillStyle = grad;
        fm.fillRect(0, 0, fw, fh);
        fm.globalCompositeOperation = 'source-over';
        ctx.save();
        ctx.globalAlpha = fadeA * 0.92;
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(fadeMaskCanvas, 0, 0, COLS * CW, ROWS * CH);
        ctx.restore();
      }
    }

    // Быстрый блит частиц через тот же ImageData-буфер (в ~10× быстрее drawImage)
    clearGlyphBuffer();
    let dMinX = GLW, dMinY = GLH, dMaxX = -1, dMaxY = -1;
    let energy = 0;
    const pn = particles.length;
    for (let i = 0; i < pn; i++) {
      const p = particles[i];
      const m = glyphMasks[p.ci];
      if (!m) continue; // пробел
      let px, py, a;
      if (tp < p.delay) {
        px = (p.x * SX_G + 0.5) | 0;
        py = ((p.y * SY_G + 0.5) | 0) + GDY;
        a = 1;
        energy += 1;
      } else {
        const age = tp - p.delay;
        a = Math.exp(-FADE_RATE * age);
        if (a < 0.025) continue;
        const x = p.x + p.vx * age + 0.5 * ACC_X * age * age;
        const y = p.y + p.vy * age + Math.sin(age * 8.5 + p.phase) * p.wob * (age / (age + 0.22));
        px = (x * SX_G + 0.5) | 0;
        py = ((y * SY_G + 0.5) | 0) + GDY;
        energy += a;
      }
      if (px < 0 || px >= GLW - GCW || py < 0 || py >= GLH - GDH) continue;
      if (px < dMinX) dMinX = px;
      if (py < dMinY) dMinY = py;
      if (px + GCW - 1 > dMaxX) dMaxX = px + GCW - 1;
      if (py + GDH - 1 > dMaxY) dMaxY = py + GDH - 1;
      const cr = BUCKET_R[p.b], cg = BUCKET_G[p.b], cb = BUCKET_B[p.b];
      const mdx = m.dx, mdy = m.dy, ma = m.a, mn = m.n;
      const colorBits = (cb << 16) | (cg << 8) | cr;
      if (a === 1) {
        for (let k = 0; k < mn; k++) {
          const pIdx = (py + mdy[k]) * GLW + px + mdx[k];
          const na = ma[k];
          if (na >= (glyphU32[pIdx] >>> 24)) glyphU32[pIdx] = (na << 24) | colorBits;
        }
      } else {
        for (let k = 0; k < mn; k++) {
          const pIdx = (py + mdy[k]) * GLW + px + mdx[k];
          const na = (ma[k] * a) | 0;
          if (na > (glyphU32[pIdx] >>> 24)) glyphU32[pIdx] = (na << 24) | colorBits;
        }
      }
    }
    if (dMaxX >= dMinX && dMaxY >= dMinY) {
      const dw = dMaxX - dMinX + 1, dh = dMaxY - dMinY + 1;
      glyphCtx.putImageData(glyphImg, 0, 0, dMinX, dMinY, dw, dh);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(glyphCanvas, dMinX, dMinY, dw, dh, dMinX * (CW / GCW), dMinY * (CH / GCH), dw * (CW / GCW), dh * (CH / GCH));
      prevPx0 = dMinX; prevPy0 = dMinY; prevPx1 = dMaxX; prevPy1 = dMaxY;
    }

    // Золотая сердцевина мягко тает в начале растворения
    if (tp < 0.65) {
      drawGoldenCentre(t, bloomScale(DISSOLVE_AT - 0.02), clamp(1 - smoothstep(tp / 0.62), 0, 1), 1.0);
    }
    return energy / Math.max(1, pn);
  }

  // ------------------------------------------------------------
  //  Кривые времени
  // ------------------------------------------------------------
  function bloomScale(t) {
    // Рост: 0.10→1.95 с (синхронизировано с ref_grow_sheet), затем лёгкое «дыхание»
    const x = clamp((t - 0.10) / 1.88, 0, 1);
    const s = Math.pow(smoothstep(x), 0.88);
    const breath = t > 2.0 ? 1 + 0.014 * Math.sin((t - 2.0) * 1.15) * smoothstep((t - 2.0) / 1.2) : 1;
    return (0.055 + 0.945 * s) * breath;
  }
  function bloomOpen(t) {
    return smoothstep(clamp((t - 0.05) / 1.38, 0, 1));
  }
  function bloomIntensity(t) {
    return 0.80 + 0.20 * smoothstep(clamp(t / 1.5, 0, 1));
  }
  function glowPresence(t) {
    if (t < DISSOLVE_AT) {
      const rise = 0.58 + 0.42 * smoothstep(clamp(t / 0.8, 0, 1));
      return rise * (0.95 + 0.05 * Math.sin(t * 0.8));
    }
    const tp = t - DISSOLVE_AT;
    return 1 - smoothstep(clamp(tp / 2.15, 0, 1));
  }

  // ------------------------------------------------------------
  //  Главный кадр
  // ------------------------------------------------------------
  let elapsed = fixedT !== null ? fixedT : 0;
  let lastNow = performance.now();
  let paused = false;
  let lastCycle = -1;
  let sceneReady = false;

  function onCycleChange() {
    dissolveReady = false;
    particles = [];
    dissolveSnapshot = null;
    roseFrameValid = false;
    clearGlyphBuffer();
  }

  function renderFrame() {
    const tRaw = elapsed % CYCLE;
    const t = tRaw < 0 ? tRaw + CYCLE : tRaw;
    const cycleIdx = Math.floor(elapsed / CYCLE);
    if (cycleIdx !== lastCycle) { lastCycle = cycleIdx; onCycleChange(); }

    ctx.setTransform(K, 0, 0, K, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    // фон
    ctx.drawImage(bgCanvas, 0, 0, W, H);

    // фоновые лепестки и пыль (позади розы)
    drawBokeh(t, false);
    drawDust(t);

    // --- роза / растворение ---
    const presence = glowPresence(t);
    if (t < DISSOLVE_AT) {
      const S = bloomScale(t);
      const B = bloomOpen(t);
      const I = bloomIntensity(t);
      const yaw = 0.55 + t * 0.42;
      computeRose(yaw, S, B);

      // мягкое свечение позади розы
      const gA = presence * (0.72 + 0.28 * clamp(S, 0, 1));
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = clamp(gA, 0, 1);
      ctx.drawImage(glowSpriteBig, ROSE.cx - 410, ROSE.cy - 30 - 410, 820, 820);
      ctx.globalAlpha = clamp(gA * 0.75, 0, 1);
      ctx.drawImage(glowSpriteCore, ROSE.cx - 150, ROSE.cy - 40 - 150, 300, 300);
      ctx.restore();

      if (t > DISSOLVE_AT - 0.25) dissolveSnapshot = snapshotRose();
      else { dissolveSnapshot = null; dissolveReady = false; }
      drawRoseGlyphs(t, S, I, B);
    } else {
      const tp = t - DISSOLVE_AT;
      if (!dissolveReady) {
        if (!dissolveSnapshot) {
          const ts = DISSOLVE_AT - 0.02;
          computeRose(0.55 + ts * 0.42, bloomScale(ts), 1.0);
          fillU32.fill(0);
          const r0 = Math.max(0, bbR0), r1 = Math.min(ROWS - 1, bbR1);
          const c0 = Math.max(0, bbC0), c1 = Math.min(COLS - 1, bbC1);
          for (let row = r0; row <= r1; row++) {
            const rb = row * COLS;
            for (let col = c0; col <= c1; col++) {
              const idx = rb + col;
              if (zbuf[idx] < -1e8) continue;
              const sh = sbuf[idx];
              const b = bucketOf(sh);
              const r = Math.min(132, (BUCKET_R[b] * 0.49) | 0);
              const g = Math.min(42, (BUCKET_G[b] * 0.21) | 0);
              const bl = Math.min(60, (BUCKET_B[b] * 0.33) | 0);
              const a = sh < 0.2 ? (168 + sh * 330) | 0 : 238;
              fillU32[idx] = (a << 24) | (bl << 16) | (g << 8) | r;
            }
          }
          fillCtx.putImageData(fillImg, 0, 0);
          dissolveSnapshot = snapshotRose();
        }
        if (dissolveSnapshot) buildParticles(dissolveSnapshot);
      }
      // свечение тает вместе с розой
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = clamp(presence, 0, 1);
      ctx.drawImage(glowSpriteBig, ROSE.cx - 410, ROSE.cy - 30 - 410, 820, 820);
      ctx.globalAlpha = clamp(presence * 0.75, 0, 1);
      ctx.drawImage(glowSpriteCore, ROSE.cx - 150, ROSE.cy - 40 - 150, 300, 300);
      ctx.restore();
      if (dissolveReady) drawDissolve(tp, t);
    }

    // передние лепестки (лёгкое боке поверх)
    drawBokeh(t, true);

    // HTML-слои
    updateTitle(t);
    if (SHOW_EDITOR) updateEditor(t);
  }

  function mainLoop(now) {
    const dt = Math.min(0.05, Math.max(0, (now - lastNow) / 1000));
    lastNow = now;
    if (!paused && !freeze) elapsed += dt;
    if (sceneReady) renderFrame();
    requestAnimationFrame(mainLoop);
  }

  // Пауза по клику/тапу (удобно рассматривать кадр), пробел — тоже пауза
  stage.addEventListener('click', () => {
    if (freeze) return;
    paused = !paused;
    try {
      if (tg && tg.HapticFeedback && tg.HapticFeedback.impactOccurred) {
        tg.HapticFeedback.impactOccurred('light');
      }
    } catch (e) {}
  });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !freeze) { paused = !paused; e.preventDefault(); }
    if (e.key === 'r' || e.key === 'R' || e.key === 'к' || e.key === 'К') { elapsed = 0; lastNow = performance.now(); }
    if (e.key === 'ArrowRight') { elapsed += 1 / 30; }
    if (e.key === 'ArrowLeft') { elapsed -= 1 / 30; }
  });

  // ------------------------------------------------------------
  //  Инициализация (ждём шрифты, чтобы атлас глифов был корректным)
  // ------------------------------------------------------------
  async function init() {
    buildBackground();
    buildRoseGeometry();
    try {
      if (document.fonts && document.fonts.load) {
        await Promise.all([
          document.fonts.load('500 12px "JetBrains Mono"', 'для тебя: bloom.py'),
          document.fonts.load('400 12px "JetBrains Mono"', 'для тебя: bloom.py'),
        ]);
      }
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
    } catch (e) {}
    glyphMasks = buildGlyphMasks();
    sceneReady = true;
    renderFrame();
    lastNow = performance.now();
    requestAnimationFrame(mainLoop);
  }

  // Экспорт отладочного API (для тестов и покадровой проверки)
  window.__bloom = {
    seek(sec) { elapsed = sec; lastNow = performance.now(); if (sceneReady) renderFrame(); },
    pause() { paused = true; },
    play() { paused = false; lastNow = performance.now(); },
    get time() { return elapsed; },
    get paused() { return paused; },
    get particles() { return particles.length; },
    get perf() { return lastPerf; },
    ROSE,
  };

  init();
})();
