// Alea Mundi — tratte commerciali sulla mappa (dati in GD.game.state.eco, vedi js/economia.js).
// Le tratte attive non hanno una linea fissa: si vede il mezzo (nave, aereo, convoglio) con una scia che si dissolve.
// Navi: dal porto vero (js/porti.js) lungo la rete delle rotte marittime (stretti, canali, capi), mai sopra la terra.
// Aerei: rotta ortodromica (la più breve sul globo, la curva dei voli lunghi). Convogli: da centro a centro tra vicini.
// Più valore = scia più spessa e più mezzi (fino a 3). Bloccate: rosse tratteggiate con una croce; sospese per
// guerra: rosse puntinate. Disegnate da js/map.js (M.overlay) in coordinate mondo: seguono zoom e spostamenti.
// Animazione leggera: 25 disegni al secondo, ferma con "riduci movimento", con la scheda nascosta o con le tratte spente.
(function () {
  "use strict";
  const GD = window.GD, G = GD.game, M = GD.map, CEN = window.GD_CENTRI || {};
  const PORTI = window.GD_PORTI || {}, MARE = window.GD_MARE || { n: {}, e: [] };
  const COL = { mare: "95,180,255", terra: "240,180,76", aria: "236,236,246" };
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const d3 = window.d3;
  let on = true, hot = [], debug = /rotte-debug/.test(location.hash);

  // ---------- geometria ----------
  const gd = (p, q) => d3.geoDistance(p, q); // radianti
  const NODES = MARE.n, ADJ = {};
  for (const s of MARE.e) { const [a, b] = s.split(" "), d = gd(NODES[a], NODES[b]); (ADJ[a] = ADJ[a] || []).push([b, d]); (ADJ[b] = ADJ[b] || []).push([a, d]); }
  const near = (p) => Object.keys(NODES).map((k) => [k, gd(p, NODES[k])]).sort((x, y) => x[1] - y[1]).slice(0, 2);
  // rotta marittima più corta tra due porti: Dijkstra sulla rete (ogni porto si aggancia ai due nodi più vicini)
  function seaRoute(pa, pb) {
    const direct = gd(pa, pb);
    if (direct < 0.05) return { d: direct, pts: [pa, pb] }; // porti vicini (~300 km): dritto
    const end = new Map(near(pb).map(([k, d]) => [k, d]));
    const dist = { S: 0 }, prev = {}, done = new Set();
    for (const [k, d] of near(pa)) { dist[k] = d; prev[k] = "S"; }
    for (;;) {
      let u = null;
      for (const k in dist) if (!done.has(k) && (u === null || dist[k] < dist[u])) u = k;
      if (u === null || u === "E") break;
      done.add(u);
      const nb = (ADJ[u] || []).slice();
      if (end.has(u)) nb.push(["E", end.get(u)]);
      for (const [v, w] of nb) if (!done.has(v) && (dist[v] == null || dist[u] + w < dist[v])) { dist[v] = dist[u] + w; prev[v] = u; }
    }
    if (dist.E == null) return { d: direct, pts: [pa, pb] };
    const path = [];
    for (let k = prev.E; k && k !== "S"; k = prev[k]) path.unshift(NODES[k]);
    return { d: dist.E, pts: [pa, ...path, pb] };
  }
  // punti geografici → linea in coordinate mondo, archi densificati sul globo; spezzata dove passa l'antimeridiano
  function build(ll) {
    const pts = [];
    for (let i = 0; i < ll.length; i++) {
      if (i === 0) { pts.push(ll[0]); continue; }
      const a = ll[i - 1], b = ll[i], n = Math.max(1, Math.ceil((gd(a, b) * 6371) / 220)), f = d3.geoInterpolate(a, b);
      for (let j = 1; j <= n; j++) pts.push(f(j / n));
    }
    const out = [], cum = [0];
    let tot = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = M.project(pts[i]);
      if (!p || !isFinite(p[0])) continue;
      const brk = out.length && Math.abs(pts[i][0] - pts[i - 1][0]) > 180; // salto da un bordo all'altro della mappa
      if (out.length) { tot += brk ? 0 : Math.hypot(p[0] - out[out.length - 1][0], p[1] - out[out.length - 1][1]); cum.push(tot); }
      out.push([p[0], p[1], brk]);
    }
    return { p: out, c: cum, L: tot };
  }
  // l'ortodromica tra due punti sale oltre i 68° di latitudine?
  function polar(a, b) {
    const f = d3.geoInterpolate(a, b);
    for (let i = 1; i < 20; i++) if (Math.abs(f(i / 20)[1]) > 68) return true;
    return false;
  }
  // arco sulla mappa (curva verso l'alto); se la via più corta passa dal bordo, esce da un lato e rientra dall'altro
  function arcWrap(la, lb) {
    const W = (M.state && M.state().W0) || 2000;
    const a = M.project(la), b0 = M.project(lb);
    if (!a || !b0) return null;
    const d = lb[0] - la[0], b = Math.abs(d) > 180 ? [b0[0] + (d > 0 ? -W : W), b0[1]] : b0;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - len * 0.18];
    const p = [], cum = [0];
    let tot = 0;
    for (let i = 0; i <= 40; i++) {
      const u = i / 40, v = 1 - u;
      const x0 = v * v * a[0] + 2 * v * u * c[0] + u * u * b[0], y = v * v * a[1] + 2 * v * u * c[1] + u * u * b[1];
      const x = ((x0 % W) + W) % W;
      const brk = p.length > 0 && Math.abs(x - p[p.length - 1][0]) > W / 2;
      if (p.length) { tot += brk ? 0 : Math.hypot(x - p[p.length - 1][0], y - p[p.length - 1][1]); cum.push(tot); }
      p.push([x, y, brk]);
    }
    return { p, c: cum, L: tot };
  }
  const cache = new Map();
  function geom(t) {
    const key = t.id + "|" + t.a + "|" + t.b + "|" + t.k;
    if (cache.has(key)) return cache.get(key);
    let g = null;
    if (!M.project || !d3) return null;
    if (t.k === "mare" && PORTI[t.a] && PORTI[t.b]) {
      let best = null;
      for (const pa of PORTI[t.a]) for (const pb of PORTI[t.b]) { const r = seaRoute(pa, pb); if (!best || r.d < best.d) best = r; }
      g = build(best.pts);
    } else if (CEN[t.a] && CEN[t.b]) {
      // aerei: ortodromica; se passa vicino al polo (che su questa mappa è tutto il bordo alto) un arco disegnato
      // sulla mappa, che esce da un lato e rientra dall'altro quando serve. Convogli: da centro a centro.
      g = t.k === "aria" && polar(CEN[t.a], CEN[t.b]) ? arcWrap(CEN[t.a], CEN[t.b]) : build([CEN[t.a], CEN[t.b]]);
      if (t.k === "terra") { const a = GD.centroid(t.a), b = GD.centroid(t.b); if (a && b) g = { p: [[a[0], a[1], false], [b[0], b[1], false]], c: [0, Math.hypot(b[0] - a[0], b[1] - a[1])], L: Math.hypot(b[0] - a[0], b[1] - a[1]) }; }
    }
    if (g && g.p.length < 2) g = null;
    cache.set(key, g);
    if (cache.size > 300) cache.delete(cache.keys().next().value);
    return g;
  }
  // punto e direzione alla distanza s lungo la linea
  function at(g, s) {
    s = Math.max(0, Math.min(g.L, s));
    let i = 1;
    while (i < g.c.length - 1 && g.c[i] < s) i++;
    const a = g.p[i - 1], b = g.p[i], seg = g.c[i] - g.c[i - 1];
    if (b[2] || seg <= 0) return [b[0], b[1], 0, true];
    const f = (s - g.c[i - 1]) / seg;
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, Math.atan2(b[1] - a[1], b[0] - a[0]), false];
  }
  function strokeLine(X, g) {
    X.beginPath();
    g.p.forEach((q, i) => (i === 0 || q[2] ? X.moveTo(q[0], q[1]) : X.lineTo(q[0], q[1])));
    X.stroke();
  }

  // ---------- mezzi ----------
  function vehicle(X, kind, x, y, ang, k) {
    X.save(); X.translate(x, y); X.rotate(ang); X.scale(1 / k, 1 / k);
    X.fillStyle = `rgb(${COL[kind]})`; X.strokeStyle = "rgba(4,12,20,0.95)"; X.lineWidth = 1.3; X.lineJoin = "round";
    X.beginPath();
    if (kind === "aria") {
      // aereo visto dall'alto: fusoliera, ali a freccia, impennaggi
      X.moveTo(9, 0); X.lineTo(6, -1.4); X.lineTo(1, -1.4); X.lineTo(-3, -7.5); X.lineTo(-5.5, -7.5); X.lineTo(-2.5, -1.4); X.lineTo(-6, -1.4);
      X.lineTo(-7.5, -4); X.lineTo(-9, -4); X.lineTo(-8, 0); X.lineTo(-9, 4); X.lineTo(-7.5, 4); X.lineTo(-6, 1.4); X.lineTo(-2.5, 1.4);
      X.lineTo(-5.5, 7.5); X.lineTo(-3, 7.5); X.lineTo(1, 1.4); X.lineTo(6, 1.4); X.closePath();
      X.fill(); X.stroke();
    } else if (kind === "mare") {
      // nave da carico: prua appuntita e ponte di comando a poppa
      X.moveTo(8, 0); X.lineTo(4, -3.4); X.lineTo(-7, -3.4); X.lineTo(-8, -2.4); X.lineTo(-8, 2.4); X.lineTo(-7, 3.4); X.lineTo(4, 3.4); X.closePath();
      X.fill(); X.stroke();
      X.fillStyle = "rgba(4,12,20,0.85)"; X.fillRect(-6.5, -2, 3, 4);
    } else {
      // convoglio: due vagoni
      X.rect(0.5, -2.8, 7, 5.6); X.rect(-8, -2.8, 7, 5.6);
      X.fill(); X.stroke();
    }
    X.restore();
  }

  function draw(X, k, now, fight) {
    const st = G.state, e = st && st.eco;
    if (!on || !e || !e.r.length) return;
    X.save();
    X.lineCap = "round";
    const A0 = fight ? 0.22 : 1;
    X.globalAlpha = A0;
    hot = hot.filter((h) => now - h.t0 < h.dur);
    for (const t of e.r) {
      const g = geom(t);
      if (!g || g.L <= 0) continue;
      const s = G.routeState(t), ok = s === "ok", lw = (1 + Math.min(2.6, t.v / 35)) / k;
      if (!ok) {
        // tratta ferma: resta visibile (è un'informazione), rossa tratteggiata con una croce a metà
        X.setLineDash(s === "guerra" ? [1 / k, 4 / k] : [4 / k, 4 / k]);
        X.strokeStyle = s === "calamita" ? "rgba(170,180,190,0.6)" : "rgba(255,95,80,0.75)"; X.lineWidth = Math.max(lw * 0.8, 1.2 / k);
        strokeLine(X, g);
        X.setLineDash([]);
        if (s !== "guerra") {
          const m = at(g, g.L / 2), r = 4 / k;
          X.strokeStyle = s === "calamita" ? "rgba(200,210,220,0.9)" : "rgba(255,95,80,1)"; X.lineWidth = 2 / k;
          X.beginPath(); X.moveTo(m[0] - r, m[1] - r); X.lineTo(m[0] + r, m[1] + r); X.moveTo(m[0] + r, m[1] - r); X.lineTo(m[0] - r, m[1] + r); X.stroke();
        }
      } else {
        if (debug) { X.strokeStyle = `rgba(${COL[t.k]},0.6)`; X.lineWidth = 1.2 / k; strokeLine(X, g); } // controllo dei percorsi
        // mezzi in viaggio: andata o ritorno, partenze e velocità diverse, sosta in porto tra un viaggio e l'altro
        const trail = (t.k === "aria" ? 110 : 85) / k, N = 14;
        for (const v of fleet(t, g, now)) {
          const back = (x) => v.s - v.dir * x; // la scia sta dietro al mezzo, nel verso da cui arriva
          let prev = at(g, back(trail));
          for (let i = 1; i <= N; i++) {
            const sx = back(trail * (1 - i / N)), cur = at(g, sx);
            // un pezzo di scia molto più lungo del normale è il salto da un bordo all'altro della mappa (Pacifico): non si disegna
            const jump = Math.hypot(cur[0] - prev[0], cur[1] - prev[1]) > (3 * trail) / N + 2 / k;
            if (!cur[3] && !prev[3] && !jump && sx > 0 && sx < g.L) {
              const f = i / N;
              X.strokeStyle = `rgba(${COL[t.k]},${(0.7 * f * f).toFixed(3)})`;
              X.lineWidth = lw * (0.35 + 0.9 * f);
              X.beginPath(); X.moveTo(prev[0], prev[1]); X.lineTo(cur[0], cur[1]); X.stroke();
            }
            prev = cur;
          }
          const p = at(g, v.s);
          vehicle(X, t.k, p[0], p[1], p[2] + (v.dir < 0 ? Math.PI : 0), k);
        }
      }
      // notizia sulla tratta: la rotta si illumina e un'onda si allarga dal centro
      for (const h of hot) if (h.id === t.id) {
        const f = (now - h.t0) / h.dur, m = at(g, g.L / 2);
        X.globalAlpha = A0 * (1 - f);
        X.strokeStyle = h.col; X.lineWidth = 2.2 / k;
        X.beginPath(); X.arc(m[0], m[1], (6 + 26 * f) / k, 0, Math.PI * 2); X.stroke();
        X.lineWidth = lw * 1.6; strokeLine(X, g);
        X.globalAlpha = A0;
      }
      // porti, aeroporti e scali agli estremi: un'icona per posto (anche se ci arrivano più tratte)
      for (const [q, end] of [[g.p[0], 0], [g.p[g.p.length - 1], 1]]) {
        const key = t.k + "|" + Math.round(q[0]) + "|" + Math.round(q[1]);
        const h = hubs.get(key) || { x: q[0], y: q[1], k: t.k, ok: false, glow: 0 };
        h.ok = h.ok || ok;
        if (ok) h.glow = Math.max(h.glow, arrive(t, g, k, now, end));
        hubs.set(key, h);
      }
    }
    for (const h of hubs.values()) hub(X, h, k);
    hubs.clear();
    X.restore();
  }
  const hubs = new Map();
  // numero pseudo-casuale fisso per (tratta, mezzo, proprietà): ogni mezzo ha il suo carattere, uguale a ogni disegno
  const hh = (a, b, c) => { const x = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453; return x - Math.floor(x); };
  // mezzi in viaggio ora su una tratta: [{ s: distanza dal primo estremo, dir: +1 andata / -1 ritorno }]
  // Aerei: 1 (2 sulle tratte ricche); navi: fino a 3; convogli: fino a 2. Ogni mezzo ha verso, velocità (±20%),
  // partenza e sosta in porto sue (25-115% del viaggio): niente file ordinate, a volte la tratta resta vuota.
  // Tempi legati alla lunghezza vera della rotta, non allo zoom: ingrandendo i mezzi non saltano.
  function fleet(t, g, now) {
    const nv = t.k === "aria" ? (t.v >= 60 ? 2 : 1) : t.k === "mare" ? Math.min(3, 1 + Math.floor(t.v / 35)) : Math.min(2, 1 + Math.floor(t.v / 45));
    const base = Math.max(8000, g.L * 55) / (t.k === "aria" ? 2.2 : 1);
    const out = [];
    for (let j = 0; j < nv; j++) {
      const dir = hh(t.id, j, 1) < 0.5 ? 1 : -1;
      if (reduce) { out.push({ s: g.L * (0.3 + 0.4 * hh(t.id, j, 4)), dir }); continue; }
      const T = base / (0.8 + 0.4 * hh(t.id, j, 2)), dw = 0.25 + 0.9 * hh(t.id, j, 3);
      const p = ((now / (T * (1 + dw)) + hh(t.id, j, 4)) % 1) * (1 + dw);
      if (p > 1) continue; // in sosta: carico e scarico
      out.push({ s: dir > 0 ? p * g.L : (1 - p) * g.L, dir });
    }
    return out;
  }
  // quanto un mezzo è vicino a un estremo (0-1): fa brillare il porto quando una nave arriva o parte
  function arrive(t, g, k, now, end) {
    if (reduce) return 0;
    const near = 22 / k;
    let best = 0;
    for (const v of fleet(t, g, now)) { const d = end ? g.L - v.s : v.s; if (d < near) best = Math.max(best, 1 - d / near); }
    return best;
  }
  function hub(X, h, k) {
    const col = h.ok ? COL[h.k] : "255,95,80";
    X.save(); X.translate(h.x, h.y); X.scale(1 / k, 1 / k);
    if (h.glow > 0) { X.fillStyle = `rgba(${col},${(0.35 * h.glow).toFixed(3)})`; X.beginPath(); X.arc(0, 0, 6 + 6 * h.glow, 0, Math.PI * 2); X.fill(); }
    X.fillStyle = "rgba(6,12,20,0.92)"; X.strokeStyle = `rgba(${col},${h.ok ? 0.95 : 0.85})`; X.lineWidth = 1.3;
    X.beginPath(); X.arc(0, 0, 5.5, 0, Math.PI * 2); X.fill(); X.stroke();
    X.strokeStyle = X.fillStyle = `rgb(${col})`; X.lineWidth = 1.1; X.lineCap = "round";
    X.beginPath();
    if (h.k === "mare") {
      // ancora: fusto, anello, traversa e marre
      X.moveTo(0, -2.2); X.lineTo(0, 3); X.moveTo(-1.8, -1); X.lineTo(1.8, -1); X.stroke();
      X.beginPath(); X.arc(0, -3, 0.9, 0, Math.PI * 2); X.stroke();
      X.beginPath(); X.arc(0, 0.6, 2.6, 0.2 * Math.PI, 0.8 * Math.PI); X.stroke();
    } else if (h.k === "aria") {
      // aeroporto: aereo che punta in alto
      X.moveTo(0, -3.6); X.lineTo(0.6, -1); X.lineTo(3.4, 0.6); X.lineTo(3.4, 1.3); X.lineTo(0.6, 0.4); X.lineTo(0.5, 2.2); X.lineTo(1.4, 3); X.lineTo(1.4, 3.5);
      X.lineTo(0, 3); X.lineTo(-1.4, 3.5); X.lineTo(-1.4, 3); X.lineTo(-0.5, 2.2); X.lineTo(-0.6, 0.4); X.lineTo(-3.4, 1.3); X.lineTo(-3.4, 0.6); X.lineTo(-0.6, -1); X.closePath();
      X.fill();
    } else {
      // scalo terrestre: vagone su rotaia
      X.rect(-2.4, -2.4, 4.8, 3.6); X.fill();
      X.beginPath(); X.moveTo(-3, 2.6); X.lineTo(3, 2.6); X.stroke();
    }
    X.restore();
  }

  M.overlay = draw;
  // animazione: un disegno ogni 40 ms (25 al secondo) solo se serve
  setInterval(() => {
    const e = G.state && G.state.eco;
    if (on && e && e.r.length && !document.hidden && (!reduce || hot.length)) M.render();
  }, 40);

  window.GD_ROTTE = {
    hot(id, col) { hot.push({ id, t0: performance.now(), dur: 2600, col: col || "rgba(255,95,80,1)" }); M.render(); },
    set(v) { on = !!v; M.render(); },
    get on() { return on; },
  };
})();
