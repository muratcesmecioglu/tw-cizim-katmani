// Çizim Katmanı - TradingView'in çizim motorunu kullanmaz; grafiğin üstündeki
// ayrı bir canvas'a çizer. Grafikten yalnızca ölçek (zaman/fiyat) bilgisi okunur.
(() => {
  if (window.__cizimKatmani) return;
  window.__cizimKatmani = true;

  const VER = '1.0.2';

  /* ---------- Araçlar ---------- */
  const TOOLS = {
    trend:   { ad: 'Trend çizgisi (Alt+T)', n: 2, svg: 'M4 18L18 4M4 18m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M18 4m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0' },
    ray:     { ad: 'Işın', n: 2, svg: 'M4 17L20 5M4 17m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M11 12m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0' },
    ext:     { ad: 'Uzatılmış çizgi', n: 2, svg: 'M2 19L20 3M8 14m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M14 8m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0' },
    arrow:   { ad: 'Ok', n: 2, svg: 'M4 18L18 4M10 4H18V12' },
    hline:   { ad: 'Yatay çizgi (Alt+H)', n: 1, svg: 'M2 11H20M11 11m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0' },
    hray:    { ad: 'Yatay ışın (Alt+J)', n: 1, svg: 'M6 11H20M4 11m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0' },
    vline:   { ad: 'Dikey çizgi (Alt+V)', n: 1, svg: 'M11 2V20M11 11m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0' },
    channel: { ad: 'Paralel kanal', n: 3, svg: 'M3 13L17 3M5 20L19 10' },
    rect:    { ad: 'Dikdörtgen', n: 2, svg: 'M3 5H19V17H3Z' },
    fib:     { ad: 'Fibonacci düzeltme (Alt+F)', n: 2, svg: 'M3 4H19M3 9H19M3 13H19M3 18H19' },
    measure: { ad: 'Fiyat/zaman ölçümü', n: 2, svg: 'M4 3H18M4 19H18M11 4V18M8 7L11 4L14 7M8 15L11 18L14 15' },
    brush:   { ad: 'Serbest çizim', n: 0, svg: 'M3 17C6 8 9 8 10 12S14 17 19 5' },
    text:    { ad: 'Metin', n: 1, svg: 'M4 6V4H18V6M11 4V19M8 19H14' }
  };
  const LINES = ['trend', 'ray', 'ext', 'arrow'];
  const HAS_TEXT = ['trend', 'ray', 'ext', 'arrow', 'hline', 'hray', 'vline', 'rect', 'text'];
  const HAS_EXT = ['fib', 'rect'];
  const COLORS = ['#2962ff', '#f23645', '#089981', '#ff9800', '#9c27b0', '#00bcd4', '#e91e63', '#fbc02d', '#787b86', '#000000', '#ffffff'];
  const FIB = [[0, '#787b86'], [.236, '#f23645'], [.382, '#ff9800'], [.5, '#4caf50'], [.618, '#089981'], [.786, '#00bcd4'], [1, '#787b86'], [1.272, '#9c27b0'], [1.618, '#2962ff']];
  const DASH = [[], [8, 5], [2, 4]];
  const KEYS = { KeyT: 'trend', KeyH: 'hline', KeyJ: 'hray', KeyV: 'vline', KeyF: 'fib' };
  const FONT = '-apple-system, "Trebuchet MS", Roboto, Ubuntu, sans-serif';

  /* ---------- Durum ---------- */
  const ME = Math.random().toString(36).slice(2);
  const store = new Map();            // sembol -> {items, undo, redo, loaded}
  const views = new Map();            // .chart-gui-wrapper -> view
  let settings = { pos: null, magnet: false, stay: false, collapsed: false, styles: {} };
  let tool = null, draft = null, sel = null, hover = null, drag = null, mouse = null;
  let hidden = false, ours = false, ver = 0, lastView = null, ui = null;
  const bump = () => { ver++; };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  /* ---------- Kayıt köprüsü ---------- */
  const waiting = new Map(); let rid = 0;
  const call = (op, key, val) => new Promise((res, rej) => {
    const id = ME + (++rid);
    const to = setTimeout(() => { waiting.delete(id); rej(new Error('zaman aşımı')); }, 5000);
    waiting.set(id, m => { clearTimeout(to); m.err ? rej(new Error(m.err)) : res(m.val); });
    window.postMessage({ __cizim: 'req', id, op, key, val }, location.origin);
  });
  window.addEventListener('message', e => {
    const m = e.data;
    if (e.source !== window || !m || m.__cizim !== 'res') return;
    if (m.id && waiting.has(m.id)) { const f = waiting.get(m.id); waiting.delete(m.id); f(m); }
    else if (m.change && m.change.startsWith('d:')) {
      const s = store.get(m.change.slice(2));
      if (!s || (m.val && m.val.src === ME) || (!m.val && !s.items.length)) return;
      s.items = clean(m.val && m.val.items); s.undo = []; s.redo = []; drag = null;
      if (sel && !s.items.includes(sel)) sel = null;
      bump(); syncUI();
    }
  });
  function clean(a) {
    return (Array.isArray(a) ? a : []).filter(d => d && TOOLS[d.type] && Array.isArray(d.pts) && d.pts.length &&
      d.pts.length >= TOOLS[d.type].n && d.pts.every(p => p && Number.isFinite(p.t) && Number.isFinite(p.p)));
  }
  const normSym = s => String(s || '').toUpperCase().replace(/^([A-Z0-9]+)_(DLY|EOD):/, '$1:');
  function getStore(sym) {
    let s = store.get(sym);
    if (!s) {
      s = { items: [], undo: [], redo: [], loaded: false }; store.set(sym, s);
      const load = () => call('get', 'd:' + sym).then(v => { s.items = clean(v && v.items); s.loaded = true; bump(); syncUI(); })
        .catch(() => { toast('Kayıtlı çizimler okunamadı. Sayfayı yenileyin.'); });
      load();
    }
    return s;
  }
  function persist(sym) {
    const s = store.get(sym);
    const items = JSON.parse(JSON.stringify(s.items));
    call('set', 'd:' + sym, items.length ? { v: 1, src: ME, items } : null)
      .catch(() => toast('Çizim kaydedilemedi. Sayfayı yenileyip tekrar deneyin.'));
  }
  // Değişiklikten ÖNCE çağrılır
  function snap(sym) { const s = store.get(sym); s.undo.push(JSON.stringify(s.items)); if (s.undo.length > 60) s.undo.shift(); s.redo = []; }
  function changed(sym) { persist(sym); bump(); syncUI(); }
  function history(from, to) {
    const v = curView(); if (!v) return false;
    const s = getStore(v.sym); if (!s[from].length) return false;
    s[to].push(JSON.stringify(s.items)); s.items = JSON.parse(s[from].pop());
    sel = null; hover = null; draft = null; changed(v.sym); return true;
  }
  let setTimer;
  function saveSettings() { clearTimeout(setTimer); setTimer = setTimeout(() => call('set', 'settings', JSON.parse(JSON.stringify(settings))).catch(() => {}), 300); }

  /* ---------- Grafik bağdaştırıcısı (TradingView'e dokunan tek bölüm) ---------- */
  function scan() {
    const api = window.TradingViewApi, seen = new Set();
    for (let i = 0; i < api.chartsCount(); i++) {
      try {
        const c = api.chart(i), W = c.chartWidget();
        if (W.hasModel && !W.hasModel()) continue;
        const m0 = W.model(), m = m0.model ? m0.model() : m0, series = m.mainSeries(), pane = m.paneForSource(series);
        const pw = W.paneWidgets().find(p => p.state() === pane);
        const cv = pw && pw.canvasElement(), wrap = cv && cv.closest('.chart-gui-wrapper');
        if (!wrap) continue;
        seen.add(wrap);
        let v = views.get(wrap);
        if (!v) {
          const canvas = document.createElement('canvas');
          canvas.className = 'cizim-katmani';
          canvas.style.cssText = 'position:absolute;left:0;top:0;z-index:5;pointer-events:none;touch-action:none';
          v = { wrap, canvas, ctx: canvas.getContext('2d'), sig: '', bk: '' };
          bindCanvas(v); views.set(wrap, v);
        }
        if (v.canvas.parentNode !== wrap) wrap.appendChild(v.canvas);
        v.c = c; v.series = series; v.ts = m.timeScale();
      } catch (e) { /* grafik henüz hazır değil */ }
    }
    for (const [w, v] of views) if (!seen.has(w)) { v.canvas.remove(); views.delete(w); if (lastView === v) lastView = null; }
  }
  // Ölçeği oku; hazır değilse false
  function measure(v) {
    const bars = v.series.bars(), n = bars.size();
    v.sym = normSym(v.c.symbol());
    v.first = v.series.firstValue(); v.ps = v.series.priceScale();
    if (!n || v.first == null || !v.ps || v.ts.isEmpty()) return false;
    const fi = bars.firstIndex(), li = bars.lastIndex(), lv = bars.valueAt(li), fv = bars.valueAt(fi);
    const bk = [v.sym, n, fi, li, lv && lv[0], fv && fv[0]].join();
    if (bk !== v.bk) {
      v.bk = bk; v.T = []; v.I = [];
      for (let i = fi; i <= li; i++) { const b = bars.valueAt(i); if (b) { v.T.push(b[0]); v.I.push(i); } }
      const L = v.T.length - 1, k = Math.min(200, L);
      v.step = k > 0 ? (v.T[L] - v.T[L - k]) / (v.I[L] - v.I[L - k]) || 86400 : 86400;
      v.step0 = k > 0 ? (v.T[k] - v.T[0]) / (v.I[k] - v.I[0]) || v.step : v.step;
    }
    if (!v.T.length) return false;
    v.bars = bars; v.bs = v.ts.barSpacing(); v.li = li; v.x0 = v.ts.indexToCoordinate(li);
    v.w = v.wrap.clientWidth; v.h = v.wrap.clientHeight;
    return true;
  }
  const xOfIdx = (v, i) => v.x0 + (i - v.li) * v.bs;
  const idxOfX = (v, x) => v.li + (x - v.x0) / v.bs;
  const yOf = (v, p) => v.ps.priceToCoordinate(p, v.first);
  const pOf = (v, y) => v.ps.coordinateToPrice(y, v.first);
  function lower(a, x) { let l = 0, h = a.length - 1; while (l < h) { const m = (l + h + 1) >> 1; a[m] <= x ? l = m : h = m - 1; } return l; }
  function idxOfT(v, t, free) {
    const L = v.T.length - 1; let i;
    if (t >= v.T[L]) i = v.I[L] + (t - v.T[L]) / v.step;
    else if (t < v.T[0]) i = v.I[0] + (t - v.T[0]) / v.step0;
    else { const k = lower(v.T, t); return free ? v.I[k] + (t - v.T[k]) / (v.T[k + 1] - v.T[k]) * (v.I[k + 1] - v.I[k]) : v.I[k]; }
    return free ? i : Math.round(i);
  }
  function tOfIdx(v, i, free) {
    if (!free) i = Math.round(i);
    const L = v.T.length - 1;
    if (i >= v.I[L]) return v.T[L] + (i - v.I[L]) * v.step;
    if (i < v.I[0]) return v.T[0] + (i - v.I[0]) * v.step0;
    const k = lower(v.I, i);
    if (!free) return (k < L && v.I[k + 1] - i < i - v.I[k]) ? v.T[k + 1] : v.T[k];
    return v.T[k] + (i - v.I[k]) / (v.I[k + 1] - v.I[k]) * (v.T[k + 1] - v.T[k]);
  }
  const isFree = d => d.type === 'brush';
  const scr = (v, d) => d.pts.map(p => ({ x: xOfIdx(v, idxOfT(v, p.t, isFree(d))), y: yOf(v, p.p) }));
  function toPoint(v, x, y, free, magnet) {
    const i = idxOfX(v, x); let p = pOf(v, y);
    if (magnet && !free) {
      const b = v.bars.valueAt(Math.round(i));
      if (b) { let best = 16; for (let k = 1; k < 5; k++) { const dd = Math.abs(yOf(v, b[k]) - y); if (dd < best) { best = dd; p = b[k]; } } }
    }
    return { t: tOfIdx(v, i, free), p };
  }
  const fmt = (v, p) => { try { return v.c.priceFormatter().format(p); } catch (e) { return p.toFixed(2); } };

  /* ---------- Geometri ---------- */
  // a + s*(b-a), s in [s0,s1] doğrusunu görünür alana kırpar
  function clip(v, a, b, s0, s1) {
    const dx = b.x - a.x, dy = b.y - a.y, M = 20;
    if (!dx && !dy) return null;
    for (const [p, q] of [[-dx, a.x + M], [dx, v.w + M - a.x], [-dy, a.y + M], [dy, v.h + M - a.y]]) {
      if (p === 0) { if (q < 0) return null; } else { const r = q / p; if (p < 0) { if (r > s0) s0 = r; } else if (r < s1) s1 = r; }
    }
    return s0 > s1 ? null : [{ x: a.x + dx * s0, y: a.y + dy * s0 }, { x: a.x + dx * s1, y: a.y + dy * s1 }];
  }
  const segDist = (p, a, b) => {
    const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy;
    const s = l ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l)) : 0;
    return Math.hypot(p.x - a.x - s * dx, p.y - a.y - s * dy);
  };
  const box = q => ({ x1: Math.min(q[0].x, q[1].x), x2: Math.max(q[0].x, q[1].x), y1: Math.min(q[0].y, q[1].y), y2: Math.max(q[0].y, q[1].y) });
  const chanDy = q => { const [a, b, c] = q, dx = b.x - a.x; return c.y - (dx ? a.y + (c.x - a.x) / dx * (b.y - a.y) : a.y); };
  function segs(v, d, q) {
    const out = [], add = (a, b, s0 = 0, s1 = 1) => { const s = clip(v, a, b, s0, s1); if (s) out.push(s); };
    const [a, b] = q;
    switch (d.type) {
      case 'trend': case 'arrow': add(a, b); break;
      case 'ray': add(a, b, 0, Infinity); break;
      case 'ext': add(a, b, -Infinity, Infinity); break;
      case 'hline': add({ x: 0, y: a.y }, { x: v.w, y: a.y }); break;
      case 'hray': add(a, { x: a.x + 1, y: a.y }, 0, Infinity); break;
      case 'vline': add({ x: a.x, y: 0 }, { x: a.x, y: v.h }); break;
      case 'channel': add(a, b); if (q[2]) { const dy = chanDy(q); add({ x: a.x, y: a.y + dy }, { x: b.x, y: b.y + dy }); } break;
      case 'rect': case 'measure': {
        const r = box(q); if (d.ext) r.x2 = Math.max(r.x2, v.w + 30);
        add({ x: r.x1, y: r.y1 }, { x: r.x2, y: r.y1 }); add({ x: r.x1, y: r.y2 }, { x: r.x2, y: r.y2 });
        add({ x: r.x1, y: r.y1 }, { x: r.x1, y: r.y2 }); add({ x: r.x2, y: r.y1 }, { x: r.x2, y: r.y2 }); break;
      }
      case 'fib': {
        const r = box(q); if (d.ext) r.x2 = Math.max(r.x2, v.w + 30);
        for (const [l] of FIB) { const y = yOf(v, d.pts[1].p + (d.pts[0].p - d.pts[1].p) * l); add({ x: r.x1, y }, { x: r.x2, y }); }
        add(a, b); break;
      }
      case 'brush': for (let i = 1; i < q.length; i++) add(q[i - 1], q[i]); break;
    }
    return out;
  }
  function textBox(v, d, q) {
    const L = String(d.text || 'Metin').split('\n'), fs = 11 + d.w * 2; v.ctx.font = `${fs}px ${FONT}`;
    return { x: q[0].x, y: q[0].y, w: Math.max(...L.map(s => v.ctx.measureText(s).width)), h: L.length * fs * 1.25, L, fs };
  }
  // Çizginin yazısı: (x,y) etrafında an kadar dönük eksende dx,dy,w,h kutusu
  function label(v, d, q) {
    if (!d.text || d.type === 'text' || !HAS_TEXT.includes(d.type)) return null;
    v.ctx.font = `12px ${FONT}`; const w = v.ctx.measureText(d.text).width, h = 14, o = { an: 0, dx: 0, dy: 0, w, h }, [a, b] = q;
    if (d.type === 'rect') { const r = box(q); return { ...o, x: Math.max(6, r.x1 + 6), y: r.y1 + 6 }; }
    if (d.type === 'hline') { v.ctx.font = `11px ${FONT}`; return { ...o, x: v.w - w - v.ctx.measureText(fmt(v, d.pts[0].p)).width - 24, y: a.y - 18 }; } // fiyat etiketinin solunda
    if (d.type === 'hray') return { ...o, x: Math.max(10, a.x + 8), y: a.y - 18 };
    if (d.type === 'vline') return { ...o, x: a.x + 5, y: v.h - 40 };
    let an = Math.atan2(b.y - a.y, b.x - a.x); if (Math.abs(an) > Math.PI / 2) an += Math.PI;
    return { ...o, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, an, dx: -w / 2, dy: -19 };
  }
  function onLabel(v, d, q, m) {
    const l = label(v, d, q); if (!l) return false;
    const X = m.x - l.x, Y = m.y - l.y, c = Math.cos(l.an), s = Math.sin(l.an), x = X * c + Y * s - l.dx, y = Y * c - X * s - l.dy;
    return x > -4 && x < l.w + 4 && y > -4 && y < l.h + 5;
  }
  const nearHandle = (q, m) => q.findIndex(p => Math.hypot(p.x - m.x, p.y - m.y) < 8);
  function hitTest(v, m) {
    if (hidden) return null;
    const it = getStore(v.sym).items;
    if (sel && it.includes(sel) && !sel.hide && !sel.lock && !isFree(sel)) {
      const h = nearHandle(scr(v, sel), m); if (h >= 0) return { d: sel, h };
    }
    for (let k = it.length - 1; k >= 0; k--) {
      const d = it[k]; if (d.hide) continue; const q = scr(v, d);
      if (d.type === 'text') { const b = textBox(v, d, q); if (m.x > b.x - 4 && m.x < b.x + b.w + 4 && m.y > b.y - 4 && m.y < b.y + b.h + 4) return { d, h: -1 }; continue; }
      if (d.type === 'measure') { const r = box(q); if (m.x >= r.x1 && m.x <= r.x2 && m.y >= r.y1 && m.y <= r.y2) return { d, h: -1 }; }
      const tol = 5 + d.w / 2;
      if (segs(v, d, q).some(s => segDist(m, s[0], s[1]) < tol) || onLabel(v, d, q, m)) return { d, h: d.lock || isFree(d) ? -1 : nearHandle(q, m) };
    }
    return null;
  }

  /* ---------- Çizim ---------- */
  const rgba = (h, a) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };
  const dark = () => document.documentElement.classList.contains('theme-dark');
  function tag(g, s, x, y, col, alignR) {
    g.font = `11px ${FONT}`; const w = g.measureText(s).width + 10; if (alignR) x -= w;
    g.fillStyle = col; g.fillRect(x, y - 9, w, 18);
    const n = parseInt(col.slice(1), 16), lum = (n >> 16 & 255) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11;
    g.fillStyle = lum > 170 ? '#000' : '#fff'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(s, x + 5, y + .5);
  }
  const dur = s => { s = Math.abs(s); const D = Math.floor(s / 86400), H = Math.floor(s % 86400 / 3600), M = Math.round(s % 3600 / 60); return [D && D + 'g', H && H + 's', !D && M && M + 'dk'].filter(Boolean).join(' ') || '0'; };
  function paint(v, d, active) {
    const g = v.ctx, q = scr(v, d); if (q.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) return;
    const S = segs(v, d, q); g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = d.color; g.lineWidth = d.w; g.setLineDash(DASH[d.dash] || []);
    const line = s => { g.beginPath(); g.moveTo(s[0].x, s[0].y); g.lineTo(s[1].x, s[1].y); g.stroke(); };
    if (d.type === 'fib') {
      const r = box(q), X2 = d.ext ? v.w + 30 : r.x2, [p0, p1] = d.pts; let prev = null;
      for (const [l, col] of FIB) {
        const p = p1.p + (p0.p - p1.p) * l, y = yOf(v, p);
        if (prev !== null) { g.fillStyle = rgba(col, .08); g.fillRect(r.x1, Math.min(prev, y), X2 - r.x1, Math.abs(y - prev)); }
        prev = y; g.strokeStyle = col; line([{ x: Math.max(-20, r.x1), y }, { x: Math.min(v.w + 20, X2), y }]);
        g.fillStyle = col; g.font = `11px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'bottom'; g.fillText(`${l} (${fmt(v, p)})`, Math.max(4, r.x1 + 4), y - 2);
      }
      g.strokeStyle = d.color; g.lineWidth = 1; g.setLineDash([4, 4]); line(q);
    } else if (d.type === 'measure') {
      const r = box(q), dp = d.pts[1].p - d.pts[0].p, col = dp >= 0 ? '#2962ff' : '#f23645', mx = (r.x1 + r.x2) / 2;
      g.fillStyle = rgba(col, .15); g.fillRect(r.x1, r.y1, r.x2 - r.x1, r.y2 - r.y1);
      g.strokeStyle = col; g.lineWidth = 1; g.setLineDash([]); line([{ x: mx, y: r.y1 }, { x: mx, y: r.y2 }]); line([{ x: r.x1, y: (r.y1 + r.y2) / 2 }, { x: r.x2, y: (r.y1 + r.y2) / 2 }]);
      const up = q[1].y < q[0].y, e = q[1].y, k = up ? 6 : -6; line([{ x: mx, y: e }, { x: mx - 5, y: e + k }]); line([{ x: mx, y: e }, { x: mx + 5, y: e + k }]);
      const n = idxOfT(v, d.pts[1].t) - idxOfT(v, d.pts[0].t), pct = d.pts[0].p ? dp / Math.abs(d.pts[0].p) * 100 : 0;
      const s = `${dp > 0 ? '+' : ''}${fmt(v, dp)} (${pct > 0 ? '+' : ''}${pct.toFixed(2)}%)  •  ${n} bar, ${dur(d.pts[1].t - d.pts[0].t)}`;
      g.font = `11px ${FONT}`; const w = g.measureText(s).width + 10; tag(g, s, mx - w / 2, up ? r.y1 - 14 : r.y2 + 14, col);
    } else if (d.type === 'text') {
      const b = textBox(v, d, q); g.font = `${b.fs}px ${FONT}`; g.fillStyle = d.color; g.globalAlpha = d.text ? 1 : .5; g.textAlign = 'left'; g.textBaseline = 'top';
      b.L.forEach((s, i) => g.fillText(s, b.x, b.y + i * b.fs * 1.25)); g.globalAlpha = 1;
      if (active) { g.strokeStyle = '#2962ff'; g.lineWidth = 1; g.setLineDash([3, 3]); g.strokeRect(b.x - 4, b.y - 4, b.w + 8, b.h + 8); }
    } else if (d.type === 'brush') {
      g.beginPath(); g.moveTo(q[0].x, q[0].y);
      for (let i = 1; i < q.length - 1; i++) g.quadraticCurveTo(q[i].x, q[i].y, (q[i].x + q[i + 1].x) / 2, (q[i].y + q[i + 1].y) / 2);
      g.lineTo(q[q.length - 1].x, q[q.length - 1].y); g.stroke();
    } else {
      if (d.type === 'rect') { const r = box(q), X2 = d.ext ? v.w + 30 : r.x2; g.fillStyle = rgba(d.color, .15); g.fillRect(r.x1, r.y1, X2 - r.x1, r.y2 - r.y1); }
      if (d.type === 'channel' && q[2]) {
        const dy = chanDy(q); g.fillStyle = rgba(d.color, .1); g.beginPath(); g.moveTo(q[0].x, q[0].y); g.lineTo(q[1].x, q[1].y); g.lineTo(q[1].x, q[1].y + dy); g.lineTo(q[0].x, q[0].y + dy); g.fill();
        g.lineWidth = 1; g.setLineDash([4, 5]); const m = clip(v, { x: q[0].x, y: q[0].y + dy / 2 }, { x: q[1].x, y: q[1].y + dy / 2 }, 0, 1); if (m) line(m);
        g.lineWidth = d.w; g.setLineDash(DASH[d.dash] || []);
      }
      S.forEach(line);
      if (d.type === 'arrow') {
        const an = Math.atan2(q[1].y - q[0].y, q[1].x - q[0].x), L = 9 + d.w * 2; g.setLineDash([]);
        for (const k of [-.45, .45]) line([q[1], { x: q[1].x - L * Math.cos(an + k), y: q[1].y - L * Math.sin(an + k) }]);
      }
      if (d.type === 'hline' || d.type === 'hray') tag(g, fmt(v, d.pts[0].p), v.w - 2, q[0].y, d.color, true);
      const l = label(v, d, q);
      if (l) { g.save(); g.translate(l.x, l.y); g.rotate(l.an); g.font = `12px ${FONT}`; g.fillStyle = d.color; g.textAlign = 'left'; g.textBaseline = 'top'; g.fillText(d.text, l.dx, l.dy); g.restore(); }
    }
    if (active && !isFree(d) && d.type !== 'text') {
      g.setLineDash([]); g.lineWidth = 1.5; g.strokeStyle = d.lock ? '#787b86' : '#2962ff'; g.fillStyle = dark() ? '#131722' : '#fff';
      for (const p of q) { g.beginPath(); g.arc(p.x, p.y, 5, 0, 7); g.fill(); g.stroke(); }
    }
    g.restore();
  }
  function render(v) {
    const ok = measure(v), dpr = window.devicePixelRatio || 1;
    const sig = ok ? [v.w, v.h, dpr, v.bk, v.bs, v.x0, yOf(v, v.first), yOf(v, v.first * 1.05), yOf(v, v.first * .9), ver, dark()].join() : 'x' + ver;
    if (sig === v.sig) return; v.sig = sig;
    const w = Math.round((v.w || 0) * dpr), h = Math.round((v.h || 0) * dpr);
    if (v.canvas.width !== w || v.canvas.height !== h) { v.canvas.width = w; v.canvas.height = h; v.canvas.style.width = v.w + 'px'; v.canvas.style.height = v.h + 'px'; }
    v.ctx.setTransform(1, 0, 0, 1, 0, 0); v.ctx.clearRect(0, 0, v.canvas.width, v.canvas.height);
    if (!ok) return;
    v.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const s = getStore(v.sym);
    if (!hidden) for (const d of s.items) if (!d.hide) paint(v, d, d === sel || (hover && hover.d === d));
    if (draft && draft.v === v) paint(v, draft.d, true);
    if (tool && mouse && mouse.v === v) {
      const g = v.ctx; g.strokeStyle = '#787b86'; g.lineWidth = 1; g.setLineDash([4, 4]); const x = xOfIdx(v, Math.round(idxOfX(v, mouse.x)));
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, v.h); g.moveTo(0, mouse.y); g.lineTo(v.w, mouse.y); g.stroke(); g.setLineDash([]);
      tag(g, fmt(v, pOf(v, mouse.y)), v.w - 2, mouse.y, '#4a4e59', true);
    }
  }
  let frame = 0, warned = false;
  function loop() {
    requestAnimationFrame(loop);
    if (frame++ % 20 === 0) { try { scan(); } catch (e) {} const cv = curView(); if (cv && cv.sym !== shownSym) { shownSym = cv.sym; if (sel && !getStore(cv.sym).items.includes(sel)) sel = null; syncUI(); } }
    for (const v of views.values()) { try { render(v); v.err = 0; } catch (e) { if (++v.err > 120 && !warned) { warned = true; console.error('[Çizim Katmanı]', e); toast('Grafik ölçeği okunamıyor. TradingView güncellenmiş olabilir.'); } } }
  }
  let shownSym = null;
  // Etkin grafik; yoksa son dokunulan
  function curView() {
    try { const a = window.TradingViewApi.activeChart(); for (const v of views.values()) if (v.c.chartWidget() === a.chartWidget()) return v; } catch (e) {}
    return lastView || views.values().next().value;
  }

  /* ---------- Fare ---------- */
  const local = (v, e) => { const r = v.canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, v }; };
  const magnetOn = e => settings.magnet !== (e.ctrlKey || e.metaKey);
  function capture() { for (const v of views.values()) { const on = !!(tool || drag || (hover && hover.v === v)); v.canvas.style.pointerEvents = on ? 'auto' : 'none'; v.canvas.style.cursor = tool ? 'crosshair' : hover && hover.h >= 0 ? 'move' : 'pointer'; } }
  function constrain(v, m, prev) {
    const dx = m.x - prev.x, dy = m.y - prev.y, a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI / 4;
    if (Math.abs(Math.sin(a)) < .01) return { x: m.x, y: prev.y }; if (Math.abs(Math.cos(a)) < .01) return { x: prev.x, y: m.y };
    return { x: m.x, y: prev.y + Math.abs(dx) * Math.sign(dy) };
  }
  function point(v, m, e, d, prev) {
    if (e.shiftKey && prev && LINES.concat('channel').includes(d.type)) { const c = constrain(v, m, prev); return toPoint(v, c.x, c.y, false, false); }
    return toPoint(v, m.x, m.y, isFree(d), magnetOn(e));
  }
  function setTool(t) { if (t && !curView()) return; tool = t; draft = null; hover = null; if (t) { sel = null; hidden = false; } ours = true; capture(); bump(); syncUI(); }
  function commit() {
    const { d, v } = draft; draft = null; const s = getStore(v.sym);
    snap(v.sym); s.items.push(d); if (!settings.stay || d.type === 'text') tool = null; sel = d; hover = null; capture();
    if (d.type === 'text') { bump(); syncUI(); ui.text.focus(); } else changed(v.sym);
  }
  function deselect() {
    if (!sel) return; const d = sel; sel = null;
    if (d.type === 'text' && !d.text) for (const [sym, s] of store) if (s.items.includes(d)) { s.items = s.items.filter(x => x !== d); s.undo.pop(); changed(sym); return; }
    bump(); syncUI();
  }
  function bindCanvas(v) {
    const c = v.canvas;
    const place = (m, e) => { const { d } = draft, i = draft.i, n = TOOLS[d.type].n; d.pts[i] = point(v, m, e, d, scr(v, d)[i - 1]); draft.i++; if (draft.i >= n) commit(); else d.pts[draft.i] = { ...d.pts[i] }; bump(); };
    c.addEventListener('pointerdown', e => {
      if (e.button !== 0) return; const m = local(v, e); lastView = v; ours = true;
      const foc = ui.host.shadowRoot.activeElement; if (foc) foc.blur();
      if (tool) {
        const s = getStore(v.sym); if (!s.loaded) return toast('Kayıtlar yükleniyor, bir saniye…');
        c.setPointerCapture(e.pointerId);
        if (draft && draft.v !== v) draft = null;
        if (draft) return place(m, e);
        const st = settings.styles[tool] || {};
        const d = { id: uid(), type: tool, pts: [], color: st.color || (tool === 'text' && dark() ? '#ffffff' : '#2962ff'), w: st.w || 2, dash: st.dash || 0 }; if (st.ext) d.ext = true;
        const p = point(v, m, e, d); d.pts = [p]; draft = { d, v, i: 1, down: m };
        if (TOOLS[tool].n === 1) commit(); else if (tool !== 'brush') d.pts[1] = { ...p };
        return bump();
      }
      const h = hitTest(v, m); if (!h) { hover = null; capture(); return deselect(); }
      if (sel !== h.d) { deselect(); sel = h.d; syncUI(); }
      if (!h.d.lock) { c.setPointerCapture(e.pointerId); drag = { ...h, v, m, q: scr(v, h.d), before: JSON.stringify(getStore(v.sym).items), moved: false }; }
      bump();
    });
    c.addEventListener('mousedown', e => e.preventDefault()); // metin kutusunun odağı kaybolmasın
    c.addEventListener('pointermove', e => {
      const m = local(v, e);
      if (draft && draft.v === v) {
        const d = draft.d;
        if (d.type === 'brush') { const l = draft.last || draft.down; if (Math.hypot(m.x - l.x, m.y - l.y) > 3) { d.pts.push(point(v, m, e, d)); draft.last = m; } }
        else d.pts[draft.i] = point(v, m, e, d, scr(v, d)[draft.i - 1]);
        bump();
      } else if (drag && drag.v === v) {
        const dx = m.x - drag.m.x, dy = m.y - drag.m.y; if (!drag.moved && Math.hypot(dx, dy) < 3) return; drag.moved = true;
        const d = drag.d;
        if (drag.h >= 0) d.pts[drag.h] = point(v, m, e, d, drag.h < 2 && drag.q[1 - drag.h]);
        else d.pts = drag.q.map(p => toPoint(v, p.x + dx, p.y + dy, isFree(d), false));
        bump();
      }
    });
    const up = e => {
      const m = local(v, e);
      if (draft && draft.v === v) {
        if (draft.d.type === 'brush') { if (draft.d.pts.length > 2) commit(); else { draft = null; bump(); } }
        else if (draft.i === 1 && Math.hypot(m.x - draft.down.x, m.y - draft.down.y) > 6) place(m, e);
      } else if (drag) {
        const g = drag; drag = null;
        if (g.moved) { const s = getStore(v.sym); s.undo.push(g.before); s.redo = []; changed(v.sym); }
        capture();
      }
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', () => { if (drag && drag.moved) { getStore(v.sym).items = JSON.parse(drag.before); sel = null; } drag = null; draft = null; capture(); bump(); syncUI(); });
    c.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); if (tool) setTool(null); });
    c.addEventListener('dblclick', e => { e.stopPropagation(); if (sel && HAS_TEXT.includes(sel.type)) ui.text.focus(); });
  }
  window.addEventListener('pointermove', e => {
    if (!ui || drag || draft && !tool) return; let v = null; const path = e.composedPath();
    for (const x of views.values()) if (path.includes(x.wrap)) v = x;
    const had = mouse; mouse = v && local(v, e);
    if (tool) { if (mouse || had) bump(); return; }
    if (e.buttons) return;
    let h = null; try { h = v && v.T && hitTest(v, mouse); } catch (x) {}
    if ((h && h.d) !== (hover && hover.d) || (h && h.h) !== (hover && hover.h)) { hover = h ? { ...h, v } : null; capture(); bump(); }
  }, true);
  window.addEventListener('pointerdown', e => {
    if (!ui) return; const p = e.composedPath();
    if (p.includes(ui.host) || p.some(x => x.className === 'cizim-katmani')) { ours = true; return; }
    ours = false; if (sel) deselect(); if (ui.list) ui.list.hidden = true;
  }, true);

  /* ---------- Klavye ---------- */
  const inUI = e => ui && e.composedPath().includes(ui.host);
  window.addEventListener('keydown', e => {
    if (!ui) return;
    const eat = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    const typing = e.composedPath()[0], isIn = typing && (/^(INPUT|TEXTAREA|SELECT)$/.test(typing.tagName) || typing.isContentEditable);
    if (inUI(e) && isIn) { if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey)) { e.preventDefault(); typing.blur(); if (sel && sel.type === 'text' && !sel.text) deselect(); } e.stopImmediatePropagation(); return; }
    if (isIn) return;
    if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && KEYS[e.code]) { eat(); setTool(KEYS[e.code]); return; }
    if (e.key === 'Escape' && (tool || sel)) { eat(); tool ? setTool(null) : deselect(); return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && sel) { eat(); removeSel(); return; }
    if (ours && (e.ctrlKey || e.metaKey) && !e.altKey) {
      if (e.code === 'KeyZ' && history(e.shiftKey ? 'redo' : 'undo', e.shiftKey ? 'undo' : 'redo')) eat();
      else if (e.code === 'KeyY' && history('redo', 'undo')) eat();
    }
  }, true);
  for (const t of ['keypress', 'keyup']) window.addEventListener(t, e => { if (inUI(e)) e.stopImmediatePropagation(); }, true);

  /* ---------- Seçili çizim işlemleri ---------- */
  const symOf = d => { for (const [sym, s] of store) if (s.items.includes(d)) return sym; };
  function edit(fn, style) { const sym = sel && symOf(sel); if (!sym) return; snap(sym); fn(sel); if (style) { settings.styles[sel.type] = { color: sel.color, w: sel.w, dash: sel.dash, ext: !!sel.ext }; saveSettings(); } changed(sym); }
  function remove(d) { const sym = symOf(d); if (!sym) return; snap(sym); const s = store.get(sym); s.items = s.items.filter(x => x !== d); if (sel === d) sel = null; if (hover && hover.d === d) hover = null; capture(); changed(sym); }
  function removeSel() { if (sel.lock) return toast('Çizim kilitli. Önce kilidi açın.'); remove(sel); }
  function duplicate() {
    const d = sel, sym = d && symOf(d), v = [...views.values()].find(x => x.sym === sym); if (!v) return;
    const n = JSON.parse(JSON.stringify(d)); n.id = uid(); n.lock = false; n.pts = scr(v, d).map(p => toPoint(v, p.x + 20, p.y + 20, isFree(d), false));
    snap(sym); store.get(sym).items.push(n); sel = n; changed(sym);
  }

  /* ---------- Arayüz (shadow DOM) ---------- */
  const CSS = `
  :host{all:initial} *{box-sizing:border-box;font-family:${FONT}} [hidden]{display:none!important}
  .p{position:fixed;z-index:2;background:var(--b);color:var(--f);border:1px solid var(--l);border-radius:8px;box-shadow:0 2px 10px rgba(0,0,0,.22);font-size:13px}
  .r{--b:#fff;--f:#131722;--l:#e0e3eb;--h:#f0f3fa} .r.d{--b:#1e222d;--f:#d1d4dc;--l:#434651;--h:#2a2e39}
  button{all:unset;box-sizing:border-box;cursor:pointer;height:30px;min-width:30px;border-radius:5px;display:inline-flex;align-items:center;justify-content:center;color:var(--f)}
  button:hover{background:var(--h)} button:focus-visible{outline:2px solid #2962ff} button.on{background:#2962ff;color:#fff} button:disabled{opacity:.3;cursor:default}
  svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}
  .g{display:grid;grid-template-columns:30px 30px;gap:2px;padding:4px} .hd{display:flex;align-items:center;justify-content:space-between;cursor:move;padding:2px 4px 0 8px;font-size:11px;user-select:none;touch-action:none}
  .hd button{height:20px;min-width:20px} hr{grid-column:1/3;border:0;border-top:1px solid var(--l);width:100%;margin:2px 0}
  .bar{display:flex;align-items:center;gap:3px;padding:4px} .sw{width:18px;height:18px;min-width:18px;border-radius:4px;border:1px solid var(--l)} .sw:hover{background:var(--c)} .sw.on{outline:2px solid #2962ff;outline-offset:1px}
  input[type=color]{width:26px;height:24px;padding:0;border:1px solid var(--l);border-radius:4px;background:none;cursor:pointer}
  textarea,select{background:var(--b);color:var(--f);border:1px solid var(--l);border-radius:4px;font-size:13px;height:28px;padding:4px 6px;resize:none} textarea{width:150px}
  .li{width:260px;max-height:340px;overflow:auto;padding:8px} .li div{display:flex;align-items:center;gap:4px} .li .n{flex:1;justify-content:flex-start;padding:0 6px;overflow:hidden;white-space:nowrap}
  .li b{flex:1;padding-left:6px} .t{left:50%;bottom:70px;transform:translateX(-50%);padding:10px 14px;background:#131722;color:#fff}`;
  const IC = {
    magnet: 'M5 4V11A6 6 0 0 0 17 11V4H13V11A2 2 0 0 1 9 11V4ZM5 7H9M13 7H17', stay: 'M4 18L6 13L15 4L18 7L9 16ZM14 19H19', eye: 'M2 11C6 4 16 4 20 11C16 18 6 18 2 11M11 11m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
    list: 'M7 5H19M7 11H19M7 17H19M3 5H3.1M3 11H3.1M3 17H3.1', undo: 'M8 4L4 8L8 12M4 8H13A5 5 0 0 1 13 18H8', redo: 'M14 4L18 8L14 12M18 8H9A5 5 0 0 0 9 18H14',
    del: 'M4 6H18M8 6V4H14V6M6 6L7 19H15L16 6', lock: 'M5 10H17V19H5ZM8 10V7A3 3 0 0 1 14 7V10', copy: 'M8 8H18V18H8ZM5 14H4V4H14V5', ext: 'M3 11H18M14 7L18 11L14 15M3 5V17', min: 'M6 11H16'
  };
  const el = (t, p = {}, ...k) => { const e = document.createElement(t); Object.assign(e, p); k.forEach(c => e.append(c)); return e; };
  const icon = d => { const N = 'http://www.w3.org/2000/svg', s = document.createElementNS(N, 'svg'), p = document.createElementNS(N, 'path'); s.setAttribute('viewBox', '0 0 22 22'); p.setAttribute('d', d); s.append(p); return s; };
  const btn = (ic, title, onclick) => { const b = el('button', { type: 'button', title, onclick }, icon(ic)); b.setAttribute('aria-label', title); return b; };
  function buildUI() {
    const host = el('div'); host.id = 'cizim-katmani-arayuz'; host.style.cssText = 'position:fixed;z-index:200;left:0;top:0;width:0;height:0';
    const sh = host.attachShadow({ mode: 'open' }), css = new CSSStyleSheet(); css.replaceSync(CSS); sh.adoptedStyleSheets = [css];
    const root = el('div', { className: 'r' }), B = {};
    const grid = el('div', { className: 'g' });
    for (const k in TOOLS) grid.append(B[k] = btn(TOOLS[k].svg, TOOLS[k].ad, () => setTool(tool === k ? null : k)));
    grid.append(el('hr'));
    const tog = k => () => { settings[k] = !settings[k]; saveSettings(); syncUI(); };
    grid.append(B.magnet = btn(IC.magnet, 'Mıknatıs: açılış/yüksek/düşük/kapanışa yapış (Ctrl geçici tersine çevirir)', tog('magnet')), B.stay = btn(IC.stay, 'Aynı araçla çizmeye devam et', tog('stay')),
      B.undo = btn(IC.undo, 'Geri al (Ctrl+Z)', () => history('undo', 'redo')), B.redo = btn(IC.redo, 'Yinele (Ctrl+Y)', () => history('redo', 'undo')),
      B.eye = btn(IC.eye, 'Tüm çizimleri gizle/göster', () => { hidden = !hidden; if (hidden) sel = null; bump(); syncUI(); }), B.list = btn(IC.list, 'Bu sembolün çizimleri', () => { list.hidden = !list.hidden; syncUI(); }));
    const min = btn(IC.min, 'Küçült/aç', () => { settings.collapsed = !settings.collapsed; saveSettings(); syncUI(); });
    const hd = el('div', { className: 'hd', title: 'Taşımak için sürükleyin • sürüm ' + VER }, 'Çizim', min), panel = el('div', { className: 'p' }, hd, grid);
    hd.addEventListener('pointerdown', e => {
      if (e.composedPath().includes(min)) return; const r = panel.getBoundingClientRect(), ox = e.clientX - r.left, oy = e.clientY - r.top; hd.setPointerCapture(e.pointerId);
      const mv = x => { settings.pos = [x.clientX - ox, x.clientY - oy]; place(); }; hd.addEventListener('pointermove', mv);
      hd.addEventListener('pointerup', () => { hd.removeEventListener('pointermove', mv); saveSettings(); }, { once: true });
    });
    const place = () => {
      let p = settings.pos; if (!p) { const v = views.values().next().value, r = v ? v.wrap.getBoundingClientRect() : { left: 60, top: 40 }; p = [r.left + 10, r.top + 140]; }
      const x = Math.max(0, Math.min(innerWidth - 74, p[0])), y = Math.max(0, Math.min(innerHeight - 40, p[1])); panel.style.left = x + 'px'; panel.style.top = y + 'px';
      list.style.left = (x + 344 > innerWidth ? Math.max(0, x - 266) : x + 78) + 'px'; list.style.top = Math.min(y, Math.max(0, innerHeight - 350)) + 'px';
    };
    // Seçili çizimin özellik çubuğu
    const sws = COLORS.map(c => { const b = el('button', { className: 'sw', title: c, onclick: () => edit(d => d.color = c, true) }); b.style.background = c; b.style.setProperty('--c', c); return b; });
    const pick = el('input', { type: 'color', title: 'Özel renk', onchange: () => edit(d => d.color = pick.value, true) });
    const wid = el('select', { title: 'Kalınlık', onchange: () => edit(d => d.w = +wid.value, true) }, ...[1, 2, 3, 4].map(n => el('option', { value: n, textContent: n + ' px' })));
    const das = el('select', { title: 'Çizgi stili', onchange: () => edit(d => d.dash = +das.value, true) }, ...['Düz', 'Kesik', 'Noktalı'].map((n, i) => el('option', { value: i, textContent: n })));
    const text = el('textarea', { placeholder: 'Metin (Shift+Enter: alt satır)', rows: 1, maxLength: 500 });
    let tsnap = null;
    text.addEventListener('focus', () => { tsnap = sel; if (sel && !(sel.type === 'text' && !sel.text)) snap(symOf(sel)); });
    text.addEventListener('input', () => { if (sel) { sel.text = text.value; bump(); } });
    text.addEventListener('blur', () => { const s = tsnap && symOf(tsnap); tsnap = null; if (s) changed(s); });
    const X = { ext: btn(IC.ext, 'Sağa uzat', () => edit(d => d.ext = !d.ext, true)), lock: btn(IC.lock, 'Kilitle / kilidi aç', () => edit(d => d.lock = !d.lock)), copy: btn(IC.copy, 'Çoğalt', duplicate), del: btn(IC.del, 'Sil (Delete)', removeSel) };
    const bar = el('div', { className: 'p bar' }, ...sws, pick, wid, das, text, X.ext, X.lock, X.copy, X.del);
    const list = el('div', { className: 'p li', hidden: true }), tst = el('div', { className: 'p t', hidden: true }); tst.setAttribute('role', 'status');
    root.append(panel, bar, list, tst); sh.append(root); document.body.append(host);
    ui = { host, root, B, grid, bar, sws, pick, wid, das, text, X, list, tst, place }; window.addEventListener('resize', () => { place(); syncUI(); });
  }
  function syncUI() {
    if (!ui) return; const v = curView(), s = v && v.sym ? getStore(v.sym) : { items: [], undo: [], redo: [] };
    ui.root.classList.toggle('d', dark());
    for (const k in TOOLS) ui.B[k].classList.toggle('on', tool === k);
    ui.B.magnet.classList.toggle('on', settings.magnet); ui.B.stay.classList.toggle('on', settings.stay); ui.B.eye.classList.toggle('on', hidden);
    ui.B.undo.disabled = !s.undo.length; ui.B.redo.disabled = !s.redo.length; ui.grid.hidden = settings.collapsed; ui.place();
    ui.bar.hidden = !sel;
    if (sel) {
      ui.sws.forEach((b, i) => b.classList.toggle('on', COLORS[i] === sel.color)); ui.pick.value = sel.color; ui.wid.value = sel.w; ui.das.value = sel.dash;
      const noLine = ['text', 'measure'].includes(sel.type); ui.das.hidden = noLine; ui.wid.hidden = sel.type === 'measure'; ui.text.hidden = !HAS_TEXT.includes(sel.type);
      if (ui.host.shadowRoot.activeElement !== ui.text) ui.text.value = sel.text || '';
      ui.X.ext.hidden = !HAS_EXT.includes(sel.type); ui.X.ext.classList.toggle('on', !!sel.ext); ui.X.lock.classList.toggle('on', !!sel.lock);
      const r = (v || { wrap: document.body }).wrap.getBoundingClientRect(), w = ui.bar.offsetWidth; ui.bar.style.left = Math.max(4, Math.min(innerWidth - w - 4, r.left + (r.width - w) / 2)) + 'px'; ui.bar.style.top = r.top + 8 + 'px';
    }
    if (!ui.list.hidden && v) {
      const clear = btn(IC.del, 'Bu semboldeki tüm çizimleri sil', () => { if (s.items.length && confirm(`${v.sym} üzerindeki ${s.items.length} çizim silinsin mi?`)) { snap(v.sym); s.items = []; sel = null; changed(v.sym); } });
      ui.list.replaceChildren(el('div', {}, el('b', { textContent: `${v.sym} (${s.items.length})` }), clear), ...s.items.map(d => {
        const n = el('button', { className: 'n', textContent: TOOLS[d.type].ad.replace(/ \(Alt.*/, '') + (d.text ? ': ' + d.text : ''), onclick: () => { sel = d; ours = true; bump(); syncUI(); } }); n.style.borderLeft = '4px solid ' + d.color; if (d === sel) n.classList.add('on');
        const h = btn(IC.eye, d.hide ? 'Göster' : 'Gizle', () => { snap(v.sym); d.hide = !d.hide; changed(v.sym); }); if (d.hide) h.style.opacity = .35;
        return el('div', {}, n, h, btn(IC.del, 'Sil', () => d.lock ? toast('Çizim kilitli.') : remove(d)));
      }));
    }
  }
  let tt; function toast(s) { if (!ui) return; ui.tst.textContent = s; ui.tst.hidden = false; clearTimeout(tt); tt = setTimeout(() => ui.tst.hidden = true, 4000); }

  /* ---------- Başlat ---------- */
  let tries = 0;
  const start = setInterval(async () => {
    try { if (!document.body || !window.TradingViewApi) throw 0; scan(); } catch (e) {}
    if (!views.size) { if (++tries === 240) { clearInterval(start); if (document.body) { buildUI(); syncUI(); toast('Grafik bulunamadı. TradingView güncellenmiş olabilir.'); } } return; }
    clearInterval(start);
    try { const s = await call('get', 'settings'); if (s) settings = { ...settings, ...s, styles: s.styles || {} }; } catch (e) {}
    buildUI(); syncUI(); loop();
    new MutationObserver(() => { bump(); syncUI(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  }, 250);
})();
