// Alea Mundi — tratte commerciali sulla mappa (dati in GD.game.state.eco, vedi js/economia.js).
// Navali: archi azzurri con una nave che scorre; terrestri: linee ambra con un convoglio; aeree: archi alti tratteggiati
// con un aereo. Spessore = valore. Bloccate: rosse tratteggiate con una croce; sospese per guerra: rosse puntinate.
// Disegnate da js/map.js (M.overlay) in coordinate mondo: seguono zoom e spostamenti.
// Animazione leggera: 15 disegni al secondo, ferma con "riduci movimento", con la scheda nascosta o con le tratte spente.
(function () {
  "use strict";
  const GD = window.GD, G = GD.game, M = GD.map, CEN = window.GD_CENTRI || {};
  const COL = { mare: "95,180,255", terra: "240,180,76", aria: "236,236,246" };
  const CURV = { mare: 0.2, terra: 0.07, aria: 0.32 };
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let on = true, hot = [];

  // arco quadratico tra i centri; le tratte che attraversano il Pacifico escono da un bordo e rientrano dall'altro
  function arcs(t, W) {
    const a = GD.centroid(t.a), b = GD.centroid(t.b);
    if (!a || !b) return [];
    const one = (p, q) => {
      const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, dx = q[0] - p[0], dy = q[1] - p[1], c = CURV[t.k] * (t.id % 2 ? 1 : -1);
      return { a: p, b: q, cx: mx - dy * c, cy: my + dx * c };
    };
    const la = CEN[t.a], lb = CEN[t.b];
    if (W && la && lb && Math.abs(la[0] - lb[0]) > 180) {
      const s = la[0] < lb[0] ? -1 : 1; // b va spostato di un mondo verso il lato di a
      return [one(a, [b[0] + s * W, b[1]]), one([a[0] - s * W, a[1]], b)];
    }
    return [one(a, b)];
  }
  const at = (g, u) => { const v = 1 - u; return [v * v * g.a[0] + 2 * v * u * g.cx + u * u * g.b[0], v * v * g.a[1] + 2 * v * u * g.cy + u * u * g.b[1]]; };
  const len = (g) => Math.hypot(g.cx - g.a[0], g.cy - g.a[1]) + Math.hypot(g.b[0] - g.cx, g.b[1] - g.cy);

  function draw(X, k, now, fight) {
    const st = G.state, e = st && st.eco;
    if (!on || !e || !e.r.length) return;
    const W = (M.state && M.state().W0) || 0;
    X.save();
    X.lineCap = "round";
    X.globalAlpha = fight ? 0.22 : 1;
    hot = hot.filter((h) => now - h.t0 < h.dur);
    for (const t of e.r) {
      const s = G.routeState(t), ok = s === "ok", lw = (0.9 + Math.min(3, t.v / 30)) / k;
      for (const g of arcs(t, W)) {
        X.beginPath(); X.moveTo(g.a[0], g.a[1]); X.quadraticCurveTo(g.cx, g.cy, g.b[0], g.b[1]);
        if (ok) {
          X.setLineDash(t.k === "aria" ? [5 / k, 4 / k] : []);
          X.strokeStyle = `rgba(${COL[t.k]},0.16)`; X.lineWidth = lw * 3.2; X.stroke(); // alone
          X.strokeStyle = `rgba(${COL[t.k]},0.78)`; X.lineWidth = lw; X.stroke();
        } else {
          X.setLineDash(s === "guerra" ? [1 / k, 4 / k] : [4 / k, 4 / k]);
          X.strokeStyle = s === "calamita" ? "rgba(170,180,190,0.7)" : "rgba(255,95,80,0.85)"; X.lineWidth = Math.max(lw, 1.4 / k); X.stroke();
        }
        X.setLineDash([]);
        const L = len(g);
        if (ok) {
          // il mezzo: velocità costante sullo schermo, partenza diversa per ogni tratta
          const per = Math.max(6000, (L * k * 40) / (t.k === "aria" ? 2.2 : 1));
          const u = reduce ? 0.5 : ((now / per + t.id * 0.37) % 1);
          const p = at(g, u), q = at(g, Math.min(1, u + 0.01)), ang = Math.atan2(q[1] - p[1], q[0] - p[0]);
          X.save(); X.translate(p[0], p[1]); X.rotate(ang); X.scale(1 / k, 1 / k);
          X.fillStyle = `rgb(${COL[t.k]})`; X.strokeStyle = "rgba(4,12,20,0.9)"; X.lineWidth = 1.2;
          X.beginPath();
          if (t.k === "aria") { X.moveTo(6, 0); X.lineTo(-4, -4); X.lineTo(-2, 0); X.lineTo(-4, 4); X.closePath(); }
          else if (t.k === "mare") { X.moveTo(5, 0); X.lineTo(2, -2.6); X.lineTo(-5, -2.6); X.lineTo(-5, 2.6); X.lineTo(2, 2.6); X.closePath(); }
          else X.rect(-3.5, -2.5, 7, 5);
          X.fill(); X.stroke(); X.restore();
        } else if (s !== "guerra") {
          // croce sul punto di blocco
          const m = at(g, 0.5), r = 4 / k;
          X.strokeStyle = s === "calamita" ? "rgba(200,210,220,0.9)" : "rgba(255,95,80,1)"; X.lineWidth = 2 / k;
          X.beginPath(); X.moveTo(m[0] - r, m[1] - r); X.lineTo(m[0] + r, m[1] + r); X.moveTo(m[0] + r, m[1] - r); X.lineTo(m[0] - r, m[1] + r); X.stroke();
        }
        // notizia sulla tratta: onda che si allarga dal centro
        for (const h of hot) if (h.id === t.id) {
          const f = (now - h.t0) / h.dur, m = at(g, 0.5);
          X.globalAlpha = (fight ? 0.22 : 1) * (1 - f);
          X.strokeStyle = h.col; X.lineWidth = 2.2 / k;
          X.beginPath(); X.arc(m[0], m[1], (6 + 26 * f) / k, 0, Math.PI * 2); X.stroke();
          X.beginPath(); X.moveTo(g.a[0], g.a[1]); X.quadraticCurveTo(g.cx, g.cy, g.b[0], g.b[1]); X.lineWidth = lw * 2.4; X.stroke();
          X.globalAlpha = fight ? 0.22 : 1;
        }
      }
      // porti e capitali agli estremi
      for (const id of [t.a, t.b]) { const c = GD.centroid(id); if (!c) continue; X.fillStyle = ok ? `rgba(${COL[t.k]},0.95)` : "rgba(255,95,80,0.9)"; X.beginPath(); X.arc(c[0], c[1], 1.9 / k, 0, Math.PI * 2); X.fill(); }
    }
    X.restore();
  }

  M.overlay = draw;
  // animazione: un disegno ogni ~66 ms solo se serve
  setInterval(() => {
    const e = G.state && G.state.eco;
    if (on && e && e.r.length && !document.hidden && (!reduce || hot.length)) M.render();
  }, 66);

  window.GD_ROTTE = {
    hot(id, col) { hot.push({ id, t0: performance.now(), dur: 2600, col: col || "rgba(255,95,80,1)" }); M.render(); },
    set(v) { on = !!v; M.render(); },
    get on() { return on; },
  };
})();
