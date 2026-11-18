// Alea Mundi — tratte commerciali sulla mappa (dati in GD.game.state.eco, vedi js/economia.js).
// Le tratte attive non hanno una linea fissa: si vede il mezzo (nave, aereo, convoglio) con una scia che si dissolve.
// Navi: dal porto vero (js/porti.js) sulla rotta più breve in mare (js/mare-rotta.js: griglia controllata sulle coste vere,
// stretti e canali), mai sopra la terra. La linea si disegna dritta in lon/lat, come è stata controllata.
// Aerei: rotta ortodromica (la più breve sul globo, la curva dei voli lunghi). Convogli: da centro a centro tra vicini.
// Più valore = scia più spessa e più mezzi (fino a 3). Bloccate: rosse tratteggiate con una croce; sospese per
// guerra: rosse puntinate. Disegnate da js/map.js (M.overlay) in coordinate mondo: seguono zoom e spostamenti.
// Animazione leggera: 25 disegni al secondo, ferma con "riduci movimento", con la scheda nascosta o con le tratte spente.
(function () {
  "use strict";
  const GD = window.GD, G = GD.game, M = GD.map, CEN = window.GD_CENTRI || {};
  const PORTI = window.GD_PORTI || {}, ROTTA = window.GD_MARE_ROTTA, AIR = window.GD_AEROPORTI || {};
  const hubLL = (id, i) => { const x = AIR[id]; if (!x) return CEN[id]; if (!Array.isArray(x[0])) return x; return x[i != null && x[i] ? i : 0]; }; // aeroporto scelto dalla tratta
  const COL = { mare: "95,180,255", terra: "240,180,76", aria: "236,236,246", nero: "190,120,255" }; // nero = contrabbando
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const d3 = window.d3;
  let on = true, hot = [], debug = /rotte-debug/.test(location.hash);

  // ---------- geometria ----------
  const gd = (p, q) => d3.geoDistance(p, q); // radianti
  // punti geografici → linea in coordinate mondo; spezzata dove passa l'antimeridiano.
  // lin = tratti dritti in lon/lat (navi: è la linea controllata sulle coste), altrimenti archi sul globo (aerei).
  function build(ll, lin) {
    const pts = [];
    for (let i = 0; i < ll.length; i++) {
      if (i === 0) { pts.push(ll[0]); continue; }
      const a = ll[i - 1], b = ll[i];
      if (lin) {
        let dl = b[0] - a[0]; if (dl > 180) dl -= 360; else if (dl < -180) dl += 360;
        const n = Math.max(1, Math.ceil(Math.max(Math.abs(dl), Math.abs(b[1] - a[1])) / 0.5));
        for (let j = 1; j <= n; j++) { const lo = a[0] + (dl * j) / n; pts.push([((((lo + 180) % 360) + 360) % 360) - 180, a[1] + ((b[1] - a[1]) * j) / n]); }
        continue;
      }
      const n = Math.max(1, Math.ceil((gd(a, b) * 6371) / 220)), f = d3.geoInterpolate(a, b);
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
  // punto a metà del confine comune tra due territori (lon, lat), dai dati della mappa
  const borders = new Map();
  // valico sul confine comune: a metà del tratto più lungo, oppure (tratte diverse) a un quarto o tre quarti,
  // così due corridoi tra gli stessi paesi o tratte diverse non passano dallo stesso punto
  function border(a, b, id) {
    const key = a < b ? a + "|" + b : b + "|" + a;
    let line = borders.get(key);
    if (line === undefined) {
      line = null;
      try {
        const topo = window.GEO_DATA && window.GEO_DATA.topology, tj = window.topojson;
        if (topo && tj) {
          const mesh = tj.mesh(topo, topo.objects.countries, (x, y) => x !== y && ((x.id === a && y.id === b) || (x.id === b && y.id === a)));
          for (const l of mesh.coordinates || []) if (!line || l.length > line.length) line = l;
        }
      } catch (e) { line = null; }
      borders.set(key, line);
    }
    if (!line || !line.length) return null;
    const f = [0.5, 0.25, 0.75][(id || 0) % 3];
    return line[Math.min(line.length - 1, Math.floor(line.length * f))];
  }
  // stazione ferroviaria di un territorio più vicina al punto di confine (js/porti.js GD_STAZIONI); senza, il centro
  function stazione(id, m) {
    const x = window.GD_STAZIONI && window.GD_STAZIONI[id];
    if (!x) return CEN[id] || null;
    const l = Array.isArray(x[0]) ? x : [x];
    if (!m) return l[0];
    let best = l[0], bd = Infinity;
    for (const p of l) { const d = (p[0] - m[0]) ** 2 + (p[1] - m[1]) ** 2; if (d < bd) { bd = d; best = p; } }
    return best;
  }
  const cache = new Map();
  let budget = 3;
  function geom(t) {
    const key = t.id + "|" + t.a + "|" + t.b + "|" + t.k;
    if (cache.has(key)) return cache.get(key);
    let g = null;
    if (!M.project || !d3) return null;
    if (t.k === "mare") {
      // calcolo della rotta: al massimo 3 nuove per disegno, così all'apertura il sito non si blocca
      if (budget <= 0) return null;
      budget--;
      const r = ROTTA && PORTI[t.a] && PORTI[t.b] ? ROTTA.route(t.a, t.b, t.pa, t.pb) : null;
      g = r ? build(r.pts, true) : null; // senza rotta in mare la nave non si disegna: mai una linea sopra la terra
    } else if (CEN[t.a] && CEN[t.b]) {
      // aerei: ortodromica; se passa vicino al polo (che su questa mappa è tutto il bordo alto) un arco disegnato
      // sulla mappa, che esce da un lato e rientra dall'altro quando serve. Convogli: da centro a centro.
      if (t.k === "aria") { const a = hubLL(t.a, t.ha), b = hubLL(t.b, t.hb); g = polar(a, b) ? arcWrap(a, b) : build([a, b]); }
      if (t.k === "nero" && CEN[t.h]) {
        // contrabbando: dal primo paese al porto franco neutrale e poi all'altro (linee spezzate, piccoli carichi)
        const pts = [GD.centroid(t.a), GD.centroid(t.h), GD.centroid(t.b)].filter(Boolean);
        if (pts.length === 3) {
          const c = [0];
          for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
          g = { p: pts.map((q) => [q[0], q[1], false]), c, L: c[c.length - 1] };
        }
      }
      if (t.k === "terra") {
        const m = border(t.a, t.b, t.id), sa = stazione(t.a, m), sb = stazione(t.b, m);
        const a = sa ? M.project(sa) : GD.centroid(t.a), b = sb ? M.project(sb) : GD.centroid(t.b);
        const pts = a && b ? (m ? [a, M.project(m), b] : [a, b]).filter(Boolean) : null;
        if (pts && pts.length >= 2) {
          const c = [0];
          for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
          g = { p: pts.map((q) => [q[0], q[1], false]), c, L: c[c.length - 1] };
        }
      }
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
  // Modelli "3D semplificati e colorati" (Andrea 17/11, come i monumenti): visti dall'alto con luce da sinistra, disegnati
  // una volta su una tela (unità 0–100 × 0–50, muso verso destra) e poi solo ruotati. L'aereo vola: ombra staccata a terra.
  const LIN = "rgba(10,16,30,0.75)";
  // f > 0 schiarisce verso il bianco, f < 0 scurisce verso il nero
  const tone = (h, f) => "rgb(" + [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).map((v) => Math.round(f >= 0 ? v + (255 - v) * f : v * (1 + f))).join(",") + ")";
  const SPR = {}, OMBRA = {};
  const LUNG = { aria: 28, mare: 25, terra: 30, nero: 16 }; // lunghezza sullo schermo in pixel
  function grad(X, y0, y1, c0, c1) { const g = X.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, c0); g.addColorStop(1, c1); return g; }
  function pathAereo(X) {
    X.beginPath();
    // fusoliera
    X.moveTo(97, 25); X.bezierCurveTo(96, 21.5, 90, 21, 84, 21); X.lineTo(14, 21.5); X.lineTo(5, 23.5); X.lineTo(5, 26.5); X.lineTo(14, 28.5); X.lineTo(84, 29); X.bezierCurveTo(90, 29, 96, 28.5, 97, 25); X.closePath();
    // ali a freccia
    X.moveTo(64, 21.5); X.lineTo(36, 2); X.lineTo(29, 2); X.lineTo(44, 21.5); X.closePath();
    X.moveTo(64, 28.5); X.lineTo(36, 48); X.lineTo(29, 48); X.lineTo(44, 28.5); X.closePath();
    // piani di coda
    X.moveTo(20, 21.8); X.lineTo(9, 12); X.lineTo(5, 12); X.lineTo(11, 22.5); X.closePath();
    X.moveTo(20, 28.2); X.lineTo(9, 38); X.lineTo(5, 38); X.lineTo(11, 27.5); X.closePath();
  }
  const DIS = {
    aria(X) {
      pathAereo(X);
      X.fillStyle = grad(X, 2, 48, "#ffffff", "#c9d2e0"); X.fill(); X.strokeStyle = LIN; X.lineWidth = 1.1; X.stroke();
      // luce sulla fusoliera e striscia della compagnia
      X.fillStyle = grad(X, 21, 29, "rgba(255,255,255,0.9)", "rgba(150,165,190,0.6)"); X.fillRect(16, 22.2, 68, 2.6);
      X.fillStyle = "#2f6fe0"; X.fillRect(14, 24.6, 72, 1.6);
      // motori sotto le ali
      for (const y of [12, 38]) { X.beginPath(); X.ellipse(52, y, 6, 2.6, 0, 0, Math.PI * 2); X.fillStyle = "#8a96a8"; X.fill(); X.strokeStyle = LIN; X.lineWidth = 0.8; X.stroke(); }
      // cabina
      X.beginPath(); X.ellipse(90, 25, 3.6, 2.4, 0, -1.3, 1.3); X.fillStyle = "#1d3557"; X.fill();
      // deriva
      X.fillStyle = "#2f6fe0"; X.beginPath(); X.moveTo(18, 25); X.lineTo(6, 25); X.lineTo(4, 24); X.lineTo(14, 24); X.closePath(); X.fill();
    },
    mare(X) {
      // scafo
      X.beginPath(); X.moveTo(98, 25); X.bezierCurveTo(94, 15, 84, 12, 74, 12); X.lineTo(6, 12); X.lineTo(3, 15); X.lineTo(3, 35); X.lineTo(6, 38); X.lineTo(74, 38); X.bezierCurveTo(84, 38, 94, 35, 98, 25); X.closePath();
      X.fillStyle = "#b8322e"; X.fill(); X.strokeStyle = LIN; X.lineWidth = 1.2; X.stroke();
      X.beginPath(); X.moveTo(94, 25); X.bezierCurveTo(90, 17, 82, 15, 74, 15); X.lineTo(8, 15); X.lineTo(6, 17); X.lineTo(6, 33); X.lineTo(8, 35); X.lineTo(74, 35); X.bezierCurveTo(82, 35, 90, 33, 94, 25); X.closePath();
      X.fillStyle = "#3d4a5c"; X.fill();
      // container a file, ognuno con luce in alto
      const C = ["#e2533c", "#2f7de0", "#f2b134", "#3aa76d", "#e07b2f", "#7b5cd6", "#d9dde4"];
      for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) {
        const x = 22 + i * 10, y = 16.5 + j * 6, c = C[(i * 3 + j * 5) % C.length];
        X.fillStyle = c; X.fillRect(x, y, 9, 5.4);
        X.fillStyle = "rgba(255,255,255,0.35)"; X.fillRect(x, y, 9, 1.3);
        X.fillStyle = "rgba(0,0,0,0.25)"; X.fillRect(x, y + 4.4, 9, 1);
      }
      // ponte di comando a poppa
      X.fillStyle = grad(X, 15, 35, "#ffffff", "#cfd6e0"); X.fillRect(9, 16, 10, 18); X.strokeStyle = LIN; X.lineWidth = 0.8; X.strokeRect(9, 16, 10, 18);
      X.fillStyle = "#1d3557"; X.fillRect(17, 17.5, 1.6, 15);
      X.fillStyle = "#222"; X.beginPath(); X.arc(12, 25, 2, 0, Math.PI * 2); X.fill();
    },
    terra(X) {
      // treno merci visto dall'alto: locomotiva diesel con tetto bombato, griglie e cabina, poi tre carri con container.
      // Luce da sinistra-alto: ogni pezzo ha il tetto più chiaro al centro e i bordi scuri (forma cilindrica)
      const tetto = (y0, y1, c) => { const g = X.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, tone(c, -0.35)); g.addColorStop(0.35, tone(c, 0.3)); g.addColorStop(0.65, c); g.addColorStop(1, tone(c, -0.45)); return g; };
      const rr = (x, y, w, h, r) => { X.beginPath(); X.moveTo(x + r, y); X.lineTo(x + w - r, y); X.quadraticCurveTo(x + w, y, x + w, y + r); X.lineTo(x + w, y + h - r); X.quadraticCurveTo(x + w, y + h, x + w - r, y + h); X.lineTo(x + r, y + h); X.quadraticCurveTo(x, y + h, x, y + h - r); X.lineTo(x, y + r); X.quadraticCurveTo(x, y, x + r, y); X.closePath(); };
      // ganci tra i carri
      X.fillStyle = "#2a2f38"; X.fillRect(2, 24, 94, 2);
      // carri pianale con container (come sulla nave)
      const C = ["#2f7de0", "#e2533c", "#3aa76d"];
      for (let i = 0; i < 3; i++) {
        const x = 2 + i * 21;
        rr(x, 18.5, 19, 13, 1); X.fillStyle = "#3d4450"; X.fill(); X.strokeStyle = LIN; X.lineWidth = 0.8; X.stroke();
        rr(x + 0.8, 19.3, 17.4, 11.4, 0.8); X.fillStyle = tetto(19.3, 30.7, C[i]); X.fill(); X.strokeStyle = "rgba(0,0,0,0.35)"; X.lineWidth = 0.5; X.stroke();
        X.strokeStyle = "rgba(0,0,0,0.22)"; X.lineWidth = 0.4; X.beginPath(); for (let k = 1; k < 8; k++) { X.moveTo(x + 0.8 + k * 2.2, 19.6); X.lineTo(x + 0.8 + k * 2.2, 30.4); } X.stroke();
      }
      // locomotiva
      X.beginPath(); X.moveTo(66, 18); X.lineTo(91, 18); X.bezierCurveTo(96.5, 18, 98, 21, 98, 25); X.bezierCurveTo(98, 29, 96.5, 32, 91, 32); X.lineTo(66, 32); X.closePath();
      X.fillStyle = tetto(18, 32, "#c9302c"); X.fill(); X.strokeStyle = LIN; X.lineWidth = 0.9; X.stroke();
      // cofano grigio con griglie di raffreddamento e due ventole
      rr(68, 20, 17, 10, 1.2); X.fillStyle = tetto(20, 30, "#9aa3ad"); X.fill(); X.strokeStyle = "rgba(0,0,0,0.4)"; X.lineWidth = 0.5; X.stroke();
      X.strokeStyle = "rgba(30,35,45,0.55)"; X.lineWidth = 0.45; X.beginPath(); for (let k = 0; k < 6; k++) { X.moveTo(69.5 + k * 1.3, 21); X.lineTo(69.5 + k * 1.3, 29); } X.stroke();
      for (const x of [80, 84]) { X.beginPath(); X.arc(x - 0.5, 25, 1.9, 0, Math.PI * 2); X.fillStyle = "#3a414c"; X.fill(); X.strokeStyle = "rgba(255,255,255,0.35)"; X.lineWidth = 0.4; X.stroke(); }
      // cabina con parabrezza e striscia gialla sul muso
      X.fillStyle = "#1d3557"; X.beginPath(); X.moveTo(89, 20.2); X.quadraticCurveTo(93.5, 25, 89, 29.8); X.lineTo(87.6, 29.8); X.quadraticCurveTo(91.5, 25, 87.6, 20.2); X.closePath(); X.fill();
      X.strokeStyle = "#ffd34d"; X.lineWidth = 1.1; X.beginPath(); X.moveTo(95.6, 20.5); X.quadraticCurveTo(98.6, 25, 95.6, 29.5); X.stroke();
      // fari
      X.fillStyle = "#fff6c8"; X.beginPath(); X.arc(97, 22.2, 0.7, 0, Math.PI * 2); X.arc(97, 27.8, 0.7, 0, Math.PI * 2); X.fill();
    },
    nero(X) {
      // motoscafo del contrabbando: scafo scuro, telo viola sul carico, scia di schiuma a poppa
      X.beginPath(); X.moveTo(98, 25); X.bezierCurveTo(88, 12, 60, 10, 10, 13); X.lineTo(6, 16); X.lineTo(6, 34); X.lineTo(10, 37); X.bezierCurveTo(60, 40, 88, 38, 98, 25); X.closePath();
      X.fillStyle = "#2b2438"; X.fill(); X.strokeStyle = "rgba(190,120,255,0.9)"; X.lineWidth = 1.6; X.stroke();
      X.fillStyle = grad(X, 16, 34, "#a66bff", "#5b2fa0"); X.beginPath(); X.ellipse(42, 25, 24, 9, 0, 0, Math.PI * 2); X.fill();
      X.strokeStyle = "rgba(255,255,255,0.35)"; X.lineWidth = 0.8; for (const x of [30, 42, 54]) { X.beginPath(); X.moveTo(x, 17); X.lineTo(x, 33); X.stroke(); }
      X.fillStyle = "#9fd8ff"; X.beginPath(); X.moveTo(76, 18); X.lineTo(82, 25); X.lineTo(76, 32); X.closePath(); X.fill();
    },
  };
  function sprite(kind, ombra) {
    const T = ombra ? OMBRA : SPR;
    if (T[kind]) return T[kind];
    const c = document.createElement("canvas"); c.width = 200; c.height = 100;
    const X = c.getContext("2d"); X.scale(2, 2); X.lineJoin = "round"; X.lineCap = "round";
    if (ombra) { pathAereo(X); X.fillStyle = "rgba(0,0,0,0.38)"; X.fill(); }
    else DIS[kind](X);
    return (T[kind] = c);
  }
  // k: scala del disegno (mappa piatta = zoom; globo = 1 / ingrandimento dei mezzi). nero = contrabbando
  function vehicle(X, kind, x, y, ang, k) {
    const L = LUNG[kind] || 24, H = L / 2;
    X.save(); X.translate(x, y); X.scale(1 / k, 1 / k);
    if (kind === "aria") {
      // ombra a terra, spostata in basso a destra: l'aereo sembra in volo
      X.save(); X.translate(5, 7); X.rotate(ang); X.globalAlpha *= 0.8; X.drawImage(sprite("aria", true), -L / 2, -H / 2, L * 0.92, H * 0.92); X.restore();
    } else if (kind === "mare" || kind === "nero") {
      // scia vera (Andrea 17/11: il cono bianco sembrava due fari a poppa): striscia di schiuma stretta
      // al centro e due onde sottili a V che si aprono e svaniscono; niente punto luminoso attaccato allo scafo
      X.save(); X.rotate(ang);
      const x0 = -L * 0.48, x1 = -L * 1.05, xv = -L * 0.9; // corta (Andrea 18/11: in curva la scia finiva sulla terraferma)
      const g = X.createLinearGradient(x1, 0, x0, 0); g.addColorStop(0, "rgba(235,245,255,0)"); g.addColorStop(0.75, "rgba(235,245,255,0.22)"); g.addColorStop(1, "rgba(235,245,255,0.12)");
      X.fillStyle = g; X.beginPath(); X.moveTo(x0, -H * 0.22); X.quadraticCurveTo(x1 * 0.6, -H * 0.3, x1, -H * 0.12); X.lineTo(x1, H * 0.12); X.quadraticCurveTo(x1 * 0.6, H * 0.3, x0, H * 0.22); X.closePath(); X.fill();
      const v = X.createLinearGradient(xv, 0, x0, 0); v.addColorStop(0, "rgba(235,245,255,0)"); v.addColorStop(1, "rgba(235,245,255,0.3)");
      X.strokeStyle = v; X.lineWidth = 0.9; X.lineCap = "round";
      X.beginPath(); X.moveTo(x0 + 1, -H * 0.36); X.quadraticCurveTo(xv * 0.75, -H * 0.55, xv, -H * 0.8); X.moveTo(x0 + 1, H * 0.36); X.quadraticCurveTo(xv * 0.75, H * 0.55, xv, H * 0.8); X.stroke();
      X.restore();
    }
    X.rotate(ang);
    X.drawImage(sprite(kind), -L / 2, -H / 2, L, H);
    X.restore();
  }

  // un mezzo sul suo percorso (Andrea 18/11: "sterzata più smooth, sembrano un blocco unico"): la direzione è la corda
  // tra un punto dietro e uno davanti al mezzo, così in curva gira poco alla volta; il treno si piega carro per carro.
  // pos(s) → [x, y] nel sistema di X (o null se non si vede); Ltot = lunghezza del percorso; u = unità del percorso per
  // pixel del disegno; k = scala di vehicle()
  function mezzo(X, kind, pos, s, dir, Ltot, u, k) {
    const Lp = LUNG[kind] || 24, lim = (x) => Math.max(0, Math.min(Ltot, x));
    const head = (sc, w) => {
      const a = pos(lim(sc - dir * w)), b = pos(lim(sc + dir * w));
      if (!a || !b) return null;
      const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy);
      return d > 1e-9 && d < (4 * w) / u / k + 1e-6 ? Math.atan2(dy, dx) : null; // salto da un bordo all'altro della mappa: niente
    };
    if (kind !== "terra") {
      const p = pos(lim(s));
      if (!p) return;
      const ang = head(s, Lp * 0.7 * u);
      if (ang != null) vehicle(X, kind, p[0], p[1], ang, k);
      return;
    }
    // treno: tre carri e la locomotiva, ognuno sul binario al suo posto e girato come il binario lì
    const H = Lp / 2, spr = sprite("terra");
    for (const [a, b] of [[0, 23.5], [23.5, 44.5], [44.5, 65.5], [65.5, 100]]) {
      const sc = s + dir * (((a + b) / 2 - 50) / 100) * Lp * u, p = pos(lim(sc));
      if (!p) continue;
      const ang = head(sc, Lp * 0.18 * u);
      if (ang == null) continue;
      const w = ((b - a) / 100) * Lp;
      X.save(); X.translate(p[0], p[1]); X.scale(1 / k, 1 / k); X.rotate(ang);
      X.drawImage(spr, a * 2, 0, (b - a) * 2, 100, -w / 2, -H / 2, w, H);
      X.restore();
    }
  }

  function draw(X, k, now, fight) {
    const st = G.state, e = st && st.eco;
    if (!on || !e || !e.r.length) return;
    budget = 3;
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
          mezzo(X, t.k, (x) => { const q = at(g, x); return q[3] ? null : q; }, v.s, v.dir, g.L, 1 / k, k);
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
    for (const h of hubs.values()) hub(X, h, k, ((M.state && M.state().baseK) ? k / M.state().baseK : 3) < 2.5);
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
  // porti, aeroporti e stazioni (Andrea 18/11: "occupano troppo posto"): icona al 60%, e da lontano solo un puntino
  function hub(X, h, k, punto) {
    const col = h.ok ? COL[h.k] : "255,95,80";
    if (punto) {
      X.save(); X.translate(h.x, h.y); X.scale(1 / k, 1 / k);
      X.fillStyle = `rgba(${col},${h.ok ? 0.75 : 0.65})`; X.beginPath(); X.arc(0, 0, 1.6 + 1.4 * h.glow, 0, Math.PI * 2); X.fill();
      X.restore(); return;
    }
    X.save(); X.translate(h.x, h.y); X.scale(0.6 / k, 0.6 / k);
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

  // ---------- sul globo (Andrea 17/11: "con il globo non si vedono le tratte") ----------
  // Stesse tratte, mezzi e tempi della mappa piatta, ma in lon/lat: ogni fotogramma si proietta solo quello che si vede
  // (scie, mezzi, scali, tratte ferme); quello che sta dietro la Terra non si disegna. Lunghezze in "unità mappa"
  // (1° ≈ W0/360) così velocità e soste restano quelle di prima.
  const UG = 2000 / 360;
  const cacheLL = new Map();
  let budgetLL = 3;
  function densa(ll, lin) {
    const pts = [];
    for (let i = 0; i < ll.length; i++) {
      if (i === 0) { pts.push(ll[0]); continue; }
      const a = ll[i - 1], b = ll[i];
      if (lin) {
        let dl = b[0] - a[0]; if (dl > 180) dl -= 360; else if (dl < -180) dl += 360;
        const n = Math.max(1, Math.ceil(Math.max(Math.abs(dl), Math.abs(b[1] - a[1])) / 0.5));
        for (let j = 1; j <= n; j++) { const lo = a[0] + (dl * j) / n; pts.push([((((lo + 180) % 360) + 360) % 360) - 180, a[1] + ((b[1] - a[1]) * j) / n]); }
      } else {
        const n = Math.max(1, Math.ceil((gd(a, b) * 6371) / 150)), f = d3.geoInterpolate(a, b);
        for (let j = 1; j <= n; j++) pts.push(f(j / n));
      }
    }
    const c = [0];
    for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + (gd(pts[i - 1], pts[i]) * 180 / Math.PI) * UG);
    return { ll: pts, c, L: c[c.length - 1] };
  }
  function geomLL(t) {
    const key = t.id + "|" + t.a + "|" + t.b + "|" + t.k + "|" + (t.h || "");
    if (cacheLL.has(key)) return cacheLL.get(key);
    let g = null;
    if (t.k === "mare") {
      if (budgetLL <= 0) return null;
      budgetLL--;
      const r = ROTTA && PORTI[t.a] && PORTI[t.b] ? ROTTA.route(t.a, t.b, t.pa, t.pb) : null;
      g = r ? densa(r.pts, true) : null;
    } else if (t.k === "aria" && CEN[t.a] && CEN[t.b]) g = densa([hubLL(t.a, t.ha), hubLL(t.b, t.hb)]);
    else if (t.k === "nero" && CEN[t.a] && CEN[t.h] && CEN[t.b]) g = densa([CEN[t.a], CEN[t.h], CEN[t.b]]);
    else if (t.k === "terra" && CEN[t.a] && CEN[t.b]) { const m = border(t.a, t.b, t.id), a = stazione(t.a, m), b = stazione(t.b, m); g = densa(m ? [a, m, b] : [a, b]); }
    if (g && (g.ll.length < 2 || !(g.L > 0))) g = null;
    cacheLL.set(key, g);
    if (cacheLL.size > 400) cacheLL.delete(cacheLL.keys().next().value);
    return g;
  }
  // punto lon/lat alla distanza s (ricerca binaria sulle distanze cumulate)
  function atLL(g, s) {
    s = Math.max(0, Math.min(g.L, s));
    let lo = 1, hi = g.c.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (g.c[m] < s) lo = m + 1; else hi = m; }
    const a = g.ll[lo - 1], b = g.ll[lo], seg = g.c[lo] - g.c[lo - 1], f = seg > 0 ? (s - g.c[lo - 1]) / seg : 0;
    let dl = b[0] - a[0]; if (dl > 180) dl -= 360; else if (dl < -180) dl += 360;
    return [a[0] + dl * f, a[1] + (b[1] - a[1]) * f];
  }
  // ctx: { proj, c: centro della vista [lon, lat], R: raggio in pixel, now, fight }
  function drawGlobe(X, ctx) {
    const st = G.state, e = st && st.eco;
    if (!on || !e || !e.r.length) return;
    budgetLL = 3;
    const { proj, now, fight } = ctx, rad = Math.PI / 180;
    const cl = ctx.c[0] * rad, cp = ctx.c[1] * rad, cx = Math.cos(cp) * Math.cos(cl), cy = Math.cos(cp) * Math.sin(cl), cz = Math.sin(cp);
    const vis = (ll) => { const l = ll[0] * rad, p = ll[1] * rad, cP = Math.cos(p); return cP * Math.cos(l) * cx + cP * Math.sin(l) * cy + Math.sin(p) * cz > 0.04; };
    const P = (ll) => (vis(ll) ? proj(ll) : null);
    const pxU = (ctx.R * rad) / UG; // pixel per unità mappa al centro
    const kz = Math.max(0.75, Math.min(1.6, 0.6 + ctx.R / 700)); // mezzi un po' più grandi da vicino
    X.save();
    X.lineCap = "round"; X.lineJoin = "round";
    const A0 = fight ? 0.25 : 1;
    X.globalAlpha = A0;
    hot = hot.filter((h) => now - h.t0 < h.dur);
    const scali = new Map();
    for (const t of e.r) {
      const g = geomLL(t);
      if (!g) continue;
      const s = G.routeState(t), ok = s === "ok", lw = 1 + Math.min(2.6, t.v / 35);
      const linea = () => { X.beginPath(); let su = false; for (const ll of g.ll) { const q = P(ll); if (!q) { su = false; continue; } if (su) X.lineTo(q[0], q[1]); else { X.moveTo(q[0], q[1]); su = true; } } X.stroke(); };
      if (!ok) {
        X.setLineDash(s === "guerra" ? [1, 4] : [4, 4]);
        X.strokeStyle = s === "calamita" ? "rgba(170,180,190,0.6)" : "rgba(255,95,80,0.75)"; X.lineWidth = Math.max(lw * 0.8, 1.2);
        linea();
        X.setLineDash([]);
        const m = P(atLL(g, g.L / 2));
        if (s !== "guerra" && m) {
          X.strokeStyle = s === "calamita" ? "rgba(200,210,220,0.9)" : "rgba(255,95,80,1)"; X.lineWidth = 2;
          X.beginPath(); X.moveTo(m[0] - 4, m[1] - 4); X.lineTo(m[0] + 4, m[1] + 4); X.moveTo(m[0] + 4, m[1] - 4); X.lineTo(m[0] - 4, m[1] + 4); X.stroke();
        }
      } else {
        // la rete si vede sempre (Andrea 17/11: "rete più fitta"): filo sottile e tenue sotto i mezzi
        X.strokeStyle = `rgba(${COL[t.k]},${debug ? 0.6 : 0.22})`; X.lineWidth = debug ? 1.2 : Math.max(0.8, lw * 0.45);
        if (t.k === "aria") X.setLineDash([2, 5]);
        linea(); X.setLineDash([]);
        const trail = (t.k === "aria" ? 110 : 85) / Math.max(0.05, pxU), N = 14;
        for (const v of fleet(t, g, now)) {
          const back = (x) => v.s - v.dir * x;
          let prev = P(atLL(g, back(trail)));
          for (let i = 1; i <= N; i++) {
            const sx = back(trail * (1 - i / N)), cur = P(atLL(g, sx));
            if (cur && prev && sx > 0 && sx < g.L && Math.hypot(cur[0] - prev[0], cur[1] - prev[1]) < 60) {
              const f = i / N;
              X.strokeStyle = `rgba(${COL[t.k]},${(0.75 * f * f).toFixed(3)})`;
              X.lineWidth = lw * (0.35 + 0.9 * f);
              X.beginPath(); X.moveTo(prev[0], prev[1]); X.lineTo(cur[0], cur[1]); X.stroke();
            }
            prev = cur;
          }
          mezzo(X, t.k, (x) => P(atLL(g, x)), v.s, v.dir, g.L, kz / Math.max(0.05, pxU), 1 / kz);
        }
      }
      for (const h of hot) if (h.id === t.id) {
        const f = (now - h.t0) / h.dur, m = P(atLL(g, g.L / 2));
        X.globalAlpha = A0 * (1 - f);
        X.strokeStyle = h.col; X.lineWidth = 2.2;
        if (m) { X.beginPath(); X.arc(m[0], m[1], 6 + 26 * f, 0, Math.PI * 2); X.stroke(); }
        X.lineWidth = lw * 1.6; linea();
        X.globalAlpha = A0;
      }
      for (const [ll, end] of [[g.ll[0], 0], [g.ll[g.ll.length - 1], 1]]) {
        const q = P(ll);
        if (!q) continue;
        const key = t.k + "|" + ll[0].toFixed(1) + "|" + ll[1].toFixed(1);
        const h = scali.get(key) || { x: q[0], y: q[1], k: t.k, ok: false, glow: 0 };
        h.ok = h.ok || ok;
        if (ok) h.glow = Math.max(h.glow, arrive(t, g, 1, now, end));
        scali.set(key, h);
      }
    }
    for (const h of scali.values()) hub(X, h, 1 / kz, ctx.R < 900);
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
    drawGlobe,
    get on() { return on; },
  };
})();
