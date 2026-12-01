// Alea Mundi — tratte commerciali sulla mappa (dati in GD.game.state.eco, vedi js/economia.js).
// Sul globo le tratte attive hanno una linea tenue. Navi e aerei mantengono la propria scia.
// Navi: dal porto vero (js/porti.js) sulla rotta più breve in mare (js/mare-rotta.js: griglia controllata sulle coste vere,
// stretti e canali), mai sopra la terra. La linea si disegna dritta in lon/lat, come è stata controllata.
// Aerei: rotta ortodromica (la più breve sul globo, la curva dei voli lunghi). Convogli: da centro a centro tra vicini.
// Più valore = scia più spessa e più mezzi (fino a 3). Bloccate: rosse tratteggiate con una croce; sospese per
// guerra: rosse puntinate. Aerei e navi aggirano fronti di guerra e cicloni con rotte improvvisate in ambra (23/11). Disegnate da js/map.js (M.overlay) in coordinate mondo: seguono zoom e spostamenti.
// Animazione leggera: 25 disegni al secondo, ferma con "riduci movimento", con la scheda nascosta o con le tratte spente.
(function () {
  "use strict";
  const GD = window.GD, G = GD.game, M = GD.map, CEN = window.GD_CENTRI || {};
  const PORTI = window.GD_PORTI || {}, ROTTA = window.GD_MARE_ROTTA, AIR = window.GD_AEROPORTI || {};
  const hubLL = (id, i) => { const x = AIR[id]; if (!x) return CEN[id]; if (!Array.isArray(x[0])) return x; return x[i != null && x[i] ? i : 0]; }; // aeroporto scelto dalla tratta
  const COL = { mare: "75,205,255", terra: "108,224,164", aria: "245,175,220", nero: "190,120,255" }; // nero = contrabbando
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
  // Modelli realistici visti dall'alto (Andrea 22/11: "ultra realistici ma leggeri, anche nel movimento"): luce da
  // sinistra-alto, disegnati UNA volta su una tela a 4x (unità 0–100 × 0–50, muso verso destra) e poi solo ruotati:
  // ogni fotogramma costa un drawImage per mezzo. Per fotogramma si aggiungono solo luci di navigazione e scie.
  // Aereo di linea bimotore, portacontainer, treno merci (locomotiva + 6 carri misti), motoscafo del contrabbando.
  const LIN = "rgba(10,16,30,0.7)";
  // f > 0 schiarisce verso il bianco, f < 0 scurisce verso il nero
  const tone = (h, f) => "rgb(" + [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).map((v) => Math.round(f >= 0 ? v + (255 - v) * f : v * (1 + f))).join(",") + ")";
  const SPR = {}, OMBRA = {}, SC = 4;
  const LUNG = { aria: 30, mare: 30, terra: 46, nero: 16 };
  const SCALA_MEZZI = 0.5;
  let tNow = 0; // tempo del fotogramma (luci che lampeggiano)
  function grad(X, y0, y1, c0, c1) { const g = X.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, c0); g.addColorStop(1, c1); return g; }
  // pezzo "cilindrico" visto dall'alto: bordi scuri, riflesso verso l'alto (luce da sinistra-alto)
  function cil(X, y0, y1, c) { const g = X.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, tone(c, -0.35)); g.addColorStop(0.3, tone(c, 0.35)); g.addColorStop(0.6, c); g.addColorStop(1, tone(c, -0.5)); return g; }
  function rr(X, x, y, w, h, r) { X.beginPath(); X.moveTo(x + r, y); X.lineTo(x + w - r, y); X.quadraticCurveTo(x + w, y, x + w, y + r); X.lineTo(x + w, y + h - r); X.quadraticCurveTo(x + w, y + h, x + w - r, y + h); X.lineTo(x + r, y + h); X.quadraticCurveTo(x, y + h, x, y + h - r); X.lineTo(x, y + r); X.quadraticCurveTo(x, y, x + r, y); X.closePath(); }
  // sagoma dell'aereo (serve anche per l'ombra): fusoliera, ali a freccia con piega, piani di coda
  function pathAereo(X) {
    X.beginPath();
    X.moveTo(99, 25); X.bezierCurveTo(98.6, 22.6, 95, 22, 90, 22); X.lineTo(20, 22); X.bezierCurveTo(12, 22, 6, 23.6, 3, 24.4); X.lineTo(3, 25.6); X.bezierCurveTo(6, 26.4, 12, 28, 20, 28); X.lineTo(90, 28); X.bezierCurveTo(95, 28, 98.6, 27.4, 99, 25); X.closePath();
    for (const s of [-1, 1]) {
      const y = (v) => 25 + s * v;
      X.moveTo(63, y(2.9)); X.lineTo(41, y(22.3)); X.lineTo(37.6, y(22.6)); X.lineTo(41.5, y(10.5)); X.lineTo(47, y(2.9)); X.closePath();
      X.moveTo(19, y(2.6)); X.lineTo(10, y(11.5)); X.lineTo(6.4, y(11.6)); X.lineTo(9, y(2.4)); X.closePath();
    }
  }
  const DIS = {
    aria(X) {
      // ali e piani di coda grigio chiaro con flap più scuri sul bordo d'uscita
      X.save(); pathAereo(X); X.clip();
      X.fillStyle = "#d7dde6"; X.fillRect(0, 0, 100, 50);
      X.fillStyle = "rgba(60,70,90,0.18)";
      for (const s of [-1, 1]) { X.beginPath(); X.moveTo(47, 25 + s * 2.9); X.lineTo(41.5, 25 + s * 10.5); X.lineTo(38.6, 25 + s * 20); X.lineTo(40.8, 25 + s * 20); X.lineTo(43.8, 25 + s * 10.5); X.lineTo(49.4, 25 + s * 2.9); X.closePath(); X.fill(); }
      X.restore();
      pathAereo(X); X.strokeStyle = LIN; X.lineWidth = 0.55; X.stroke();
      // winglet
      X.strokeStyle = "#1f4fa8"; X.lineWidth = 0.9; for (const s of [-1, 1]) { X.beginPath(); X.moveTo(41, 25 + s * 22.3); X.lineTo(37.6, 25 + s * 22.6); X.stroke(); }
      // motori sotto le ali: gondola cilindrica che sporge davanti al bordo d'attacco, presa d'aria scura
      for (const s of [-1, 1]) {
        const y = 25 + s * 10.6;
        rr(X, 49, y - 2, 13, 4, 1.8); X.fillStyle = cil(X, y - 2, y + 2, "#b9c1cc"); X.fill(); X.strokeStyle = LIN; X.lineWidth = 0.45; X.stroke();
        X.fillStyle = "#2a3140"; X.fillRect(61, y - 1.5, 1, 3);
        X.fillStyle = "rgba(0,0,0,0.25)"; X.fillRect(49, y - 1.4, 1.6, 2.8);
      }
      // fusoliera bianca cilindrica, finestrini, linea della compagnia
      X.beginPath(); X.moveTo(99, 25); X.bezierCurveTo(98.6, 22.6, 95, 22, 90, 22); X.lineTo(20, 22); X.bezierCurveTo(12, 22, 6, 23.6, 3, 24.4); X.lineTo(3, 25.6); X.bezierCurveTo(6, 26.4, 12, 28, 20, 28); X.lineTo(90, 28); X.bezierCurveTo(95, 28, 98.6, 27.4, 99, 25); X.closePath();
      X.fillStyle = cil(X, 22, 28, "#f4f6fa"); X.fill(); X.strokeStyle = LIN; X.lineWidth = 0.5; X.stroke();
      X.fillStyle = "#1f4fa8"; X.fillRect(22, 24.75, 64, 0.5);
      X.fillStyle = "rgba(40,50,70,0.55)"; for (let x = 24; x < 86; x += 2.2) { X.fillRect(x, 22.35, 0.9, 0.45); X.fillRect(x, 27.2, 0.9, 0.45); }
      // cabina di pilotaggio
      X.fillStyle = "#16233a"; X.beginPath(); X.moveTo(95.4, 23.2); X.quadraticCurveTo(97.6, 25, 95.4, 26.8); X.lineTo(94.4, 26.6); X.quadraticCurveTo(96, 25, 94.4, 23.4); X.closePath(); X.fill();
      // deriva vista dall'alto (lama sottile colorata) e cono di coda
      X.fillStyle = "#1f4fa8"; X.beginPath(); X.moveTo(19, 24.4); X.lineTo(4, 24.6); X.lineTo(3.4, 25); X.lineTo(4, 25.4); X.lineTo(19, 25.6); X.closePath(); X.fill();
      X.fillStyle = "#e8b130"; X.fillRect(5, 24.8, 8, 0.4);
      // pannelli e porte (appena accennati)
      X.strokeStyle = "rgba(60,70,90,0.22)"; X.lineWidth = 0.25; X.beginPath(); for (const x of [32, 56, 70, 88]) { X.moveTo(x, 22.4); X.lineTo(x, 27.6); } X.stroke();
    },
    mare(X) {
      // portacontainer: scafo affusolato a prua, poppa a specchio; ponte grigio, container a baie, castello e fumaiolo a poppa
      const scafo = () => { X.beginPath(); X.moveTo(99.5, 25); X.bezierCurveTo(98, 18.5, 90, 13.6, 78, 13.4); X.lineTo(5, 13.6); X.quadraticCurveTo(1.6, 13.8, 1.4, 17); X.lineTo(1.4, 33); X.quadraticCurveTo(1.6, 36.2, 5, 36.4); X.lineTo(78, 36.6); X.bezierCurveTo(90, 36.4, 98, 31.5, 99.5, 25); X.closePath(); };
      scafo(); X.fillStyle = "#26324a"; X.fill(); X.strokeStyle = LIN; X.lineWidth = 0.7; X.stroke();
      // falchetta (bordo superiore dello scafo) e ponte
      X.beginPath(); X.moveTo(97.6, 25); X.bezierCurveTo(96, 19.6, 89, 15, 78, 14.8); X.lineTo(5.6, 15); X.quadraticCurveTo(3, 15.2, 2.9, 17.6); X.lineTo(2.9, 32.4); X.quadraticCurveTo(3, 34.8, 5.6, 35); X.lineTo(78, 35.2); X.bezierCurveTo(89, 35, 96, 30.4, 97.6, 25); X.closePath();
      X.fillStyle = "#6b7480"; X.fill();
      // castello di prua: verricelli e albero
      X.fillStyle = "#8a2f2a"; X.beginPath(); X.moveTo(95.5, 25); X.bezierCurveTo(94, 21, 89, 18.2, 84, 18); X.lineTo(84, 32); X.bezierCurveTo(89, 31.8, 94, 29, 95.5, 25); X.closePath(); X.fill();
      X.fillStyle = "#c9ced6"; for (const [x, y] of [[88, 21.4], [88, 28.6], [92, 25]]) { X.beginPath(); X.arc(x, y, 0.9, 0, Math.PI * 2); X.fill(); }
      // container: baie da 40 piedi, 7 file sulla larghezza, colori delle grandi compagnie; qualche posto vuoto
      const C = ["#55728f", "#8f857a", "#2f4560", "#7a4a3c", "#6b7077", "#9a9890", "#3f5a52", "#8a6a4a", "#5d6670", "#a39c92", "#46536a", "#6e3a32"];
      let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let b = 0; b < 10; b++) {
        const x = 24.5 + b * 5.9;
        X.fillStyle = "#4a525d"; X.fillRect(x - 0.4, 15.6, 0.4, 18.8); // copertura della stiva tra le baie
        for (let r = 0; r < 7; r++) {
          if (rnd() < 0.07) continue;
          const y = 15.8 + r * 2.63, c = C[Math.floor(rnd() * C.length)];
          X.fillStyle = c; X.fillRect(x, y, 5.4, 2.45);
          X.fillStyle = "rgba(255,255,255,0.28)"; X.fillRect(x, y, 5.4, 0.45);
          X.fillStyle = "rgba(0,0,0,0.28)"; X.fillRect(x, y + 2.05, 5.4, 0.4); X.fillRect(x + 5.05, y, 0.35, 2.45);
          X.fillStyle = "rgba(0,0,0,0.12)"; for (let k = 1; k < 6; k++) X.fillRect(x + k * 0.9, y + 0.5, 0.15, 1.5); // nervature
        }
      }
      // sovrastruttura a poppa: blocco alloggi bianco con ali di plancia più larghe e finestre del ponte di comando
      X.fillStyle = cil(X, 14.2, 35.8, "#eef1f5"); X.fillRect(16.5, 14.2, 3.4, 21.6); X.strokeStyle = LIN; X.lineWidth = 0.4; X.strokeRect(16.5, 14.2, 3.4, 21.6);
      X.fillStyle = cil(X, 16.5, 33.5, "#f6f8fb"); X.fillRect(10.5, 16.5, 7, 17); X.strokeRect(10.5, 16.5, 7, 17);
      X.fillStyle = "#16233a"; X.fillRect(19.4, 15, 0.5, 20);
      // fumaiolo con la fascia della compagnia
      rr(X, 6.4, 21.6, 4, 6.8, 1.2); X.fillStyle = cil(X, 21.6, 28.4, "#2c4f86"); X.fill(); X.stroke();
      X.fillStyle = "#e8b130"; X.fillRect(7.4, 21.6, 0.7, 6.8);
      X.fillStyle = "#1a1d22"; X.beginPath(); X.ellipse(8, 25, 1, 1.9, 0, 0, Math.PI * 2); X.fill();
      // linea dello scafo in luce
      scafo(); X.strokeStyle = "rgba(255,255,255,0.18)"; X.lineWidth = 0.35; X.stroke();
    },
    // merci (23/11): petroliera (petrolio, gas) con il ponte rosso e le tubature, nave del grano con le stive a boccaporto
    mareP(X) {
      const scafo = () => { X.beginPath(); X.moveTo(99.5, 25); X.bezierCurveTo(98, 17.5, 90, 13, 76, 12.8); X.lineTo(5, 13); X.quadraticCurveTo(1.6, 13.2, 1.4, 17); X.lineTo(1.4, 33); X.quadraticCurveTo(1.6, 36.8, 5, 37); X.lineTo(76, 37.2); X.bezierCurveTo(90, 37, 98, 32.5, 99.5, 25); X.closePath(); };
      scafo(); X.fillStyle = "#1d1f24"; X.fill(); X.strokeStyle = LIN; X.lineWidth = 0.7; X.stroke();
      X.beginPath(); X.moveTo(97.4, 25); X.bezierCurveTo(96, 19, 89, 14.6, 76, 14.4); X.lineTo(5.6, 14.6); X.quadraticCurveTo(3, 14.8, 2.9, 17.4); X.lineTo(2.9, 32.6); X.quadraticCurveTo(3, 35.2, 5.6, 35.4); X.lineTo(76, 35.6); X.bezierCurveTo(89, 35.4, 96, 31, 97.4, 25); X.closePath();
      X.fillStyle = "#8c2f26"; X.fill();
      // passerella centrale e tubature, valvole del manifold a metà nave
      X.fillStyle = "#c9ced6"; X.fillRect(22, 24.2, 70, 1.6);
      X.strokeStyle = "rgba(220,225,230,0.75)"; X.lineWidth = 0.45; X.beginPath(); for (const y of [21.5, 28.5]) { X.moveTo(22, y); X.lineTo(90, y); } X.stroke();
      X.fillStyle = "#e6e9ee"; for (const x of [52, 56]) X.fillRect(x, 17.5, 1.2, 15);
      X.fillStyle = "rgba(0,0,0,0.25)"; for (const x of [34, 46, 62, 74, 86]) X.fillRect(x, 15.2, 0.4, 19.6);
      X.fillStyle = cil(X, 16, 34, "#f2f4f7"); X.fillRect(8.5, 16, 10, 18); X.strokeStyle = LIN; X.lineWidth = 0.4; X.strokeRect(8.5, 16, 10, 18);
      X.fillStyle = "#16233a"; X.fillRect(17.8, 16.6, 0.6, 16.8);
      rr(X, 4.4, 22, 3.6, 6, 1); X.fillStyle = "#1d1f24"; X.fill();
      scafo(); X.strokeStyle = "rgba(255,255,255,0.16)"; X.lineWidth = 0.35; X.stroke();
    },
    mareR(X) {
      const scafo = () => { X.beginPath(); X.moveTo(99.5, 25); X.bezierCurveTo(98, 18, 90, 13.4, 77, 13.2); X.lineTo(5, 13.4); X.quadraticCurveTo(1.6, 13.6, 1.4, 17); X.lineTo(1.4, 33); X.quadraticCurveTo(1.6, 36.4, 5, 36.6); X.lineTo(77, 36.8); X.bezierCurveTo(90, 36.6, 98, 32, 99.5, 25); X.closePath(); };
      scafo(); X.fillStyle = "#2f4a3a"; X.fill(); X.strokeStyle = LIN; X.lineWidth = 0.7; X.stroke();
      X.beginPath(); X.moveTo(97.4, 25); X.bezierCurveTo(96, 19.4, 89, 15, 77, 14.8); X.lineTo(5.6, 15); X.quadraticCurveTo(3, 15.2, 2.9, 17.6); X.lineTo(2.9, 32.4); X.quadraticCurveTo(3, 34.8, 5.6, 35); X.lineTo(77, 35.2); X.bezierCurveTo(89, 35, 96, 30.6, 97.4, 25); X.closePath();
      X.fillStyle = "#7a7f86"; X.fill();
      // cinque stive con i boccaporti, due gru tra una stiva e l'altra
      for (let b = 0; b < 5; b++) { const x = 24 + b * 13.2; rr(X, x, 17.6, 10.4, 14.8, 0.8); X.fillStyle = cil(X, 17.6, 32.4, "#9c5a32"); X.fill(); X.strokeStyle = "rgba(0,0,0,0.35)"; X.lineWidth = 0.35; X.stroke(); X.fillStyle = "rgba(0,0,0,0.18)"; X.fillRect(x + 5, 17.6, 0.3, 14.8); }
      X.fillStyle = "#e0c24a"; for (const x of [36.6, 62.9]) { X.beginPath(); X.arc(x, 25, 1.2, 0, Math.PI * 2); X.fill(); X.fillRect(x - 0.3, 17, 0.6, 8); }
      X.fillStyle = cil(X, 16, 34, "#f2f4f7"); X.fillRect(9, 16.5, 10, 17); X.strokeStyle = LIN; X.lineWidth = 0.4; X.strokeRect(9, 16.5, 10, 17);
      X.fillStyle = "#16233a"; X.fillRect(18.3, 17, 0.6, 16);
      rr(X, 4.6, 22, 3.6, 6, 1); X.fillStyle = "#2a2d33"; X.fill();
      scafo(); X.strokeStyle = "rgba(255,255,255,0.16)"; X.lineWidth = 0.35; X.stroke();
    },
    // treni merci veri (Andrea 22/11: "mai visto un treno di tutti i colori"): carri tutti dello stesso tipo e colore,
    // sporchi e consumati, locomotiva con livrea sobria. Tre convogli: cisterne nere, carri chiusi color ruggine,
    // container dai toni spenti; ogni tratta ne usa sempre uno
    terra0(X) { treno(X, 0); },
    terra1(X) { treno(X, 1); },
    terra2(X) { treno(X, 2); },
    nero(X) {
      // motoscafo del contrabbando: scafo scuro a V, telo viola sul carico, parabrezza, due fuoribordo a poppa
      X.beginPath(); X.moveTo(99, 25); X.bezierCurveTo(90, 13, 60, 11, 12, 13); X.lineTo(8, 15); X.lineTo(8, 35); X.lineTo(12, 37); X.bezierCurveTo(60, 39, 90, 37, 99, 25); X.closePath();
      X.fillStyle = cil(X, 12, 38, "#2b2438"); X.fill(); X.strokeStyle = "rgba(190,120,255,0.9)"; X.lineWidth = 1.4; X.stroke();
      X.fillStyle = cil(X, 17, 33, "#8a55d8"); rr(X, 22, 17, 40, 16, 4); X.fill();
      X.strokeStyle = "rgba(255,255,255,0.3)"; X.lineWidth = 0.6; X.beginPath(); for (const x of [32, 42, 52]) { X.moveTo(x, 17.5); X.lineTo(x, 32.5); } X.stroke();
      X.fillStyle = "rgba(160,215,255,0.85)"; X.beginPath(); X.moveTo(68, 17); X.quadraticCurveTo(76, 25, 68, 33); X.lineTo(66, 33); X.quadraticCurveTo(73, 25, 66, 17); X.closePath(); X.fill();
      for (const y of [20, 30]) { rr(X, 2, y - 2.2, 7, 4.4, 1); X.fillStyle = "#1a1a1f"; X.fill(); }
    },
  };
  function treno(X, v) {
    X.fillStyle = "#24282f"; X.fillRect(1, 24.4, 97, 1.2); // ganci
    const carro = (x, w) => { rr(X, x, 19.6, w, 10.8, 0.6); X.fillStyle = "#30343b"; X.fill(); X.strokeStyle = LIN; X.lineWidth = 0.35; X.stroke(); };
    const sporco = (x, y, w, h) => { const g = X.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, "rgba(60,45,30,0.25)"); g.addColorStop(0.5, "rgba(60,45,30,0)"); g.addColorStop(1, "rgba(60,45,30,0.3)"); X.fillStyle = g; X.fillRect(x, y, w, h); };
    const W = 12.4, X0 = 1, CONT = ["#55728f", "#6b7077", "#7a4a3c", "#5d6670", "#8f857a", "#55728f"];
    for (let i = 0; i < 6; i++) {
      const x = X0 + i * (W + 0.4);
      carro(x, W);
      if (v === 0) {
        // cisterna: cilindro nero opaco, passerella e boccaporto in cima
        rr(X, x + 0.6, 20.4, W - 1.2, 9.2, 4.4); X.fillStyle = cil(X, 20.4, 29.6, "#2a2c30"); X.fill();
        X.fillStyle = "rgba(200,200,190,0.18)"; X.fillRect(x + 1.2, 24.5, W - 2.4, 1);
        X.fillStyle = "#555a61"; X.beginPath(); X.arc(x + W / 2, 25, 1.1, 0, Math.PI * 2); X.fill();
        sporco(x + 0.6, 20.4, W - 1.2, 9.2);
      } else if (v === 1) {
        // carro chiuso: tetto in lamiera ondulata color ruggine
        X.fillStyle = cil(X, 20.2, 29.8, "#6e3a2c"); X.fillRect(x + 0.4, 20.2, W - 0.8, 9.6);
        X.strokeStyle = "rgba(0,0,0,0.22)"; X.lineWidth = 0.2; X.beginPath(); for (let k = 1; k < 12; k++) { X.moveTo(x + 0.4 + k * 1, 20.4); X.lineTo(x + 0.4 + k * 1, 29.6); } X.stroke();
        sporco(x + 0.4, 20.2, W - 0.8, 9.6);
      } else {
        // pianale con container da 40 piedi, toni spenti
        X.fillStyle = cil(X, 20.2, 29.8, CONT[i]); X.fillRect(x + 0.4, 20.2, W - 0.8, 9.6);
        X.fillStyle = "rgba(0,0,0,0.18)"; for (let k = 1; k < 12; k++) X.fillRect(x + 0.4 + k * 0.95, 20.6, 0.15, 8.8);
        X.strokeStyle = "rgba(0,0,0,0.4)"; X.lineWidth = 0.3; X.strokeRect(x + 0.4, 20.2, W - 0.8, 9.6);
        sporco(x + 0.4, 20.2, W - 0.8, 9.6);
      }
    }
    // locomotiva diesel: livrea sobria (blu scuro, grigio o rosso scuro), tetto grigio con griglie e ventole, muso giallo
    const LOCO = ["#2b3a55", "#5b6068", "#7c2622"][v];
    const lx = X0 + 6 * (W + 0.4) + 0.2, lw = 99 - lx;
    rr(X, lx, 19.2, lw, 11.6, 1.6); X.fillStyle = cil(X, 19.2, 30.8, LOCO); X.fill(); X.strokeStyle = LIN; X.lineWidth = 0.45; X.stroke();
    rr(X, lx + 1.4, 20.6, lw - 9, 8.8, 1); X.fillStyle = cil(X, 20.6, 29.4, "#7d838b"); X.fill();
    X.strokeStyle = "rgba(20,25,32,0.5)"; X.lineWidth = 0.22; X.beginPath(); for (let x = lx + 2; x < lx + lw - 8; x += 0.7) { X.moveTo(x, 21.2); X.lineTo(x, 23.4); X.moveTo(x, 26.6); X.lineTo(x, 28.8); } X.stroke();
    for (const x of [lx + 5, lx + 11]) { X.beginPath(); X.arc(x, 25, 1.8, 0, Math.PI * 2); X.fillStyle = "#2c323b"; X.fill(); X.strokeStyle = "rgba(255,255,255,0.25)"; X.lineWidth = 0.3; X.stroke(); }
    X.fillStyle = "#14223a"; X.beginPath(); X.moveTo(97.2, 20.8); X.quadraticCurveTo(98.6, 25, 97.2, 29.2); X.lineTo(95.8, 29.2); X.quadraticCurveTo(97, 25, 95.8, 20.8); X.closePath(); X.fill();
    X.fillStyle = "#d9b23a"; X.beginPath(); X.moveTo(98.2, 20.4); X.quadraticCurveTo(99.6, 25, 98.2, 29.6); X.lineTo(97.6, 29.6); X.quadraticCurveTo(99, 25, 97.6, 20.4); X.closePath(); X.fill();
    sporco(lx, 19.2, lw, 11.6);
  }
  function sprite(kind, ombra) {
    const T = ombra ? OMBRA : SPR;
    if (T[kind]) return T[kind];
    const c = document.createElement("canvas"); c.width = 100 * SC; c.height = 50 * SC;
    const X = c.getContext("2d"); X.scale(SC, SC); X.lineJoin = "round"; X.lineCap = "round";
    if (ombra) { pathAereo(X); X.fillStyle = "rgba(0,0,0,0.45)"; X.fill(); }
    else DIS[kind](X);
    return (T[kind] = c);
  }
  // k: scala del disegno (mappa piatta = zoom; globo = 1 / ingrandimento dei mezzi). nero = contrabbando
  // alt (solo aerei, 0–1): quota. A terra l'ombra è sotto l'aereo, in crociera si stacca e si allontana.
  function vehicle(X, kind, x, y, ang, k, alt, sk) {
    let L = (LUNG[kind] || 24) * SCALA_MEZZI;
    if (kind === "aria") L *= 0.86 + 0.14 * (alt == null ? 1 : alt);
    const H = L / 2;
    X.save(); X.translate(x, y); X.scale(1 / k, 1 / k);
    if (kind === "aria") {
      const a = alt == null ? 1 : alt;
      X.save(); X.translate((1.5 + 6 * a) * SCALA_MEZZI, (2 + 8 * a) * SCALA_MEZZI); X.rotate(ang); X.globalAlpha *= 0.75 - 0.3 * a;
      const so = 0.94 - 0.08 * a; X.drawImage(sprite("aria", true), (-L / 2) * so, (-H / 2) * so, L * so, H * so); X.restore();
    } else if (kind === "mare" || kind === "nero") {
      // scia di Kelvin: schiuma stretta dietro la poppa e due onde a V (≈ 20° per lato) che si aprono e svaniscono;
      // onda di prua bianca ai lati del dritto
      X.save(); X.rotate(ang);
      const x0 = -L * 0.5, x1 = -L * 1.15, xv = -L * 1.0;
      const g = X.createLinearGradient(x1, 0, x0, 0); g.addColorStop(0, "rgba(235,245,255,0)"); g.addColorStop(0.7, "rgba(235,245,255,0.28)"); g.addColorStop(1, "rgba(245,250,255,0.5)");
      X.fillStyle = g; X.beginPath(); X.moveTo(x0, -H * 0.26); X.quadraticCurveTo(x1 * 0.6, -H * 0.32, x1, -H * 0.1); X.lineTo(x1, H * 0.1); X.quadraticCurveTo(x1 * 0.6, H * 0.32, x0, H * 0.26); X.closePath(); X.fill();
      const v = X.createLinearGradient(xv, 0, x0, 0); v.addColorStop(0, "rgba(235,245,255,0)"); v.addColorStop(1, "rgba(235,245,255,0.35)");
      X.strokeStyle = v; X.lineWidth = 0.8; X.lineCap = "round";
      X.beginPath(); X.moveTo(x0 + 1, -H * 0.4); X.quadraticCurveTo(xv * 0.75, -H * 0.6, xv, -H * 0.85); X.moveTo(x0 + 1, H * 0.4); X.quadraticCurveTo(xv * 0.75, H * 0.6, xv, H * 0.85); X.stroke();
      X.strokeStyle = "rgba(245,250,255,0.45)"; X.lineWidth = 0.7;
      X.beginPath(); X.moveTo(L * 0.5, 0); X.quadraticCurveTo(L * 0.4, -H * 0.3, L * 0.3, -H * 0.42); X.moveTo(L * 0.5, 0); X.quadraticCurveTo(L * 0.4, H * 0.3, L * 0.3, H * 0.42); X.stroke();
      X.restore();
    }
    X.rotate(ang);
    X.drawImage(sprite(sk || kind), -L / 2, -H / 2, L, H);
    if (kind === "aria") {
      // luci di navigazione: rossa a sinistra, verde a destra; lampeggiatori bianchi (estremità e coda) ogni 1,2 s
      const u = L / 100, wy = 22.6 * u, wx = (38 - 50) * u, r = Math.max(0.55, 0.035 * L);
      X.fillStyle = "rgba(255,60,60,0.95)"; X.beginPath(); X.arc(wx, -wy, r, 0, Math.PI * 2); X.fill();
      X.fillStyle = "rgba(70,255,120,0.95)"; X.beginPath(); X.arc(wx, wy, r, 0, Math.PI * 2); X.fill();
      const ph = (tNow + (x * 7 + y * 13) * 3) % 1200;
      if (ph < 70 || (ph > 160 && ph < 220)) {
        X.fillStyle = "rgba(255,255,255,1)"; X.beginPath(); X.arc(wx, -wy, r * 1.3, 0, Math.PI * 2); X.arc(wx, wy, r * 1.3, 0, Math.PI * 2); X.arc(-L / 2 + 2 * u, 0, r * 1.1, 0, Math.PI * 2); X.fill();
      }
      if (ph > 600 && ph < 680) { X.fillStyle = "rgba(255,70,70,1)"; X.beginPath(); X.arc(10 * u, 0, r * 1.2, 0, Math.PI * 2); X.fill(); } // faro anticollisione sul dorso
    }
    X.restore();
  }

  // un mezzo sul suo percorso (Andrea 18/11: "sterzata più smooth, sembrano un blocco unico"): la direzione è la corda
  // tra un punto dietro e uno davanti al mezzo, così in curva gira poco alla volta; il treno si piega carro per carro.
  // pos(s) → [x, y] nel sistema di X (o null se non si vede); Ltot = lunghezza del percorso; u = unità del percorso per
  // pixel del disegno; k = scala di vehicle(); alt = quota dell'aereo
  const PEZZI = (() => { const W = 12.4, out = []; for (let i = 0; i < 6; i++) out.push([1 + i * (W + 0.4) - 0.2, 1 + i * (W + 0.4) + W + 0.2]); out.push([out[5][1], 100]); out[0][0] = 0; return out; })();
  function mezzo(X, kind, pos, s, dir, Ltot, u, k, alt, conv) {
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
      if (ang != null) vehicle(X, kind, p[0], p[1], ang, k, alt, kind === "mare" && typeof conv === "string" ? conv : null);
      return;
    }
    // treno: ogni carro e la locomotiva sul binario al suo posto e girati come il binario lì
    const L = Lp * SCALA_MEZZI, H = L / 2, spr = sprite("terra" + ((typeof conv === "number" ? conv : 0) % 3));
    for (const [a, b] of PEZZI) {
      const sc = s + dir * (((a + b) / 2 - 50) / 100) * L * u, p = pos(lim(sc));
      if (!p) continue;
      const ang = head(sc, Lp * 0.1 * u);
      if (ang == null) continue;
      const w = ((b - a) / 100) * L;
      X.save(); X.translate(p[0], p[1]); X.scale(1 / k, 1 / k); X.rotate(ang);
      X.drawImage(spr, a * SC, 0, (b - a) * SC, 50 * SC, -w / 2, -H / 2, w, H);
      X.restore();
    }
  }
  // scia dietro al mezzo: [colore, opacità, spessore]. Aerei: scia di condensazione bianca sottile solo in quota;
  // navi: schiuma chiara; treni: nessuna scia (un treno non lascia tracce)
  function scia(kind, alt) {
    if (kind === "aria") return alt > 0.55 ? ["255,255,255", 0.55 * (alt - 0.55) / 0.45, 0.45] : null;
    if (kind === "mare") return ["225,240,255", 0.4, 0.6];
    if (kind === "nero") return [COL.nero, 0.7, 0.7];
    return null;
  }
  function draw(X, k, now, fight) {
    const st = G.state, e = st && st.eco;
    if (!on || !e || !e.r.length) return;
    budget = 3; tNow = now;
    X.save();
    X.lineCap = "round";
    const A0 = fight ? 0.22 : 1;
    X.globalAlpha = A0;
    hot = hot.filter((h) => now - h.t0 < h.dur);
    for (const t of e.r) {
      if (window.GD_GLOBO?.livello(t.k === "nero" ? "terra" : t.k) === false) continue;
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
          const sc = scia(t.k, v.a);
          let prev = at(g, back(trail));
          for (let i = 1; i <= (sc ? N : 0); i++) {
            const sx = back(trail * (1 - i / N)), cur = at(g, sx);
            // un pezzo di scia molto più lungo del normale è il salto da un bordo all'altro della mappa (Pacifico): non si disegna
            const jump = Math.hypot(cur[0] - prev[0], cur[1] - prev[1]) > (3 * trail) / N + 2 / k;
            if (!cur[3] && !prev[3] && !jump && sx > 0 && sx < g.L) {
              const f = i / N;
              X.strokeStyle = `rgba(${sc[0]},${(sc[1] * f * f).toFixed(3)})`;
              X.lineWidth = lw * sc[2] * (0.35 + 0.9 * f);
              X.beginPath(); X.moveTo(prev[0], prev[1]); X.lineTo(cur[0], cur[1]); X.stroke();
            }
            prev = cur;
          }
          mezzo(X, t.k, (x) => { const q = at(g, x); return q[3] ? null : q; }, v.s, v.dir, g.L, 1 / k, k, v.a, convoglio(t));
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
  function convoglio(t) {
    const m = t.m;
    if (t.k === "mare") return m === "petrolio" || m === "gas" ? "mareP" : m === "cereali" || m === "minerali" || m === "uranio" ? "mareR" : null;
    if (t.k === "terra") return m === "petrolio" || m === "gas" ? 0 : m === "cereali" ? 1 : m ? 2 : Math.floor(hh(t.id, 0, 9) * 3);
    return Math.floor(hh(t.id, 0, 9) * 3);
  }
  const hh = (a, b, c) => { const x = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453; return x - Math.floor(x); };
  // mezzi in viaggio ora su una tratta: [{ s: distanza dal primo estremo, dir: +1 andata / -1 ritorno }]
  // Aerei: 1 (2 sulle tratte ricche); navi: fino a 3; convogli: fino a 2. Ogni mezzo ha verso, velocità (±20%),
  // partenza e sosta in porto sue (25-115% del viaggio): niente file ordinate, a volte la tratta resta vuota.
  // Tempi legati alla lunghezza vera della rotta, non allo zoom: ingrandendo i mezzi non saltano.
  // p (0-1, tempo del viaggio) → frazione di strada: accelerazione costante nella prima parte a, poi velocità di
  // crociera, frenata uguale nell'ultima parte a
  function moto(p, a) { const v = 1 / (1 - a); return p < a ? (v * p * p) / (2 * a) : p > 1 - a ? 1 - (v * (1 - p) * (1 - p)) / (2 * a) : v * (p - a / 2); }
  function quota(p) { const x = Math.min(1, p / 0.2, (1 - p) / 0.2); return x * x * (3 - 2 * x); }
  function fleet(t, g, now) {
    const nv = t.k === "aria" ? (t.v >= 60 ? 2 : 1) : t.k === "mare" ? Math.min(3, 1 + Math.floor(t.v / 35)) : Math.min(2, 1 + Math.floor(t.v / 45));
    const base = Math.max(8000, g.L * 55) / (t.k === "aria" ? 2.2 : 1);
    const out = [];
    for (let j = 0; j < nv; j++) {
      const dir = hh(t.id, j, 1) < 0.5 ? 1 : -1;
      if (reduce) { out.push({ s: g.L * (0.3 + 0.4 * hh(t.id, j, 4)), dir, a: 1, f: 1 }); continue; }
      const T = base / (0.8 + 0.4 * hh(t.id, j, 2)), dw = 0.25 + 0.9 * hh(t.id, j, 3);
      const p = ((now / (T * (1 + dw)) + hh(t.id, j, 4)) % 1) * (1 + dw);
      if (p > 1) continue; // in sosta: carico e scarico
      // partenza e arrivo dolci (Andrea 22/11: realistici anche nel movimento): accelera e frena agli estremi;
      // l'aereo decolla, sale in quota e scende verso l'aeroporto
      const q = moto(p, t.k === "aria" ? 0.14 : t.k === "mare" ? 0.07 : 0.1);
      // comparsa e scomparsa (Andrea 23/11): esce dal porto/aeroporto/stazione e ci rientra sfumando e crescendo
      const fin = t.k === "aria" ? 0.025 : t.k === "mare" ? 0.04 : 0.05, x = Math.min(1, p / fin, (1 - p) / fin);
      out.push({ s: dir > 0 ? q * g.L : (1 - q) * g.L, dir, a: t.k === "aria" ? quota(p) : 1, f: x * x * (3 - 2 * x) });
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
  let budgetLL = 3, budgetDev = 2;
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
  // ---------- pericoli e deviazioni (Andrea 23/11: "rotte evitanti guerre o tifoni o temporali, fai vedere le rotte
  // nuove improvvisate per deviazioni") ----------
  // Pericoli: i fronti delle guerre in corso (punti tra territori confinanti di imperi in guerra) e i cicloni delle zone
  // e dei mesi giusti (Pacifico ovest, Caraibi, golfo del Bengala, Pacifico est, oceano Indiano sud), più la tempesta di
  // ogni tratta interrotta per calamità. Aerei e navi che ci passerebbero dentro prendono una rotta improvvisata che gira
  // intorno al pericolo (ambra), con la rotta abituale tenue sotto; i convogli via terra non deviano.
  const rad = Math.PI / 180, TAU = Math.PI * 2;
  let perKey = "", perH = [];
  function pericoli() {
    const st = G.state, own = st.owner;
    let mese = null; try { mese = window.GD_SITO && GD_SITO.mese ? GD_SITO.mese() : null; } catch (e) { /* niente */ }
    if (mese == null) mese = new Date().getMonth();
    const key = (st.total || 0) + "|" + st.round + "|" + mese + "|" + Math.floor(Date.now() / 60000);
    if (key === perKey) return perH;
    const h = [], visti = new Set();
    for (const o of G.owners ? G.owners() : []) for (const q of G.wars ? G.wars(o) : []) {
      const k = String(o) < String(q) ? o + "|" + q : q + "|" + o;
      if (visti.has(k)) continue; visti.add(k);
      let n = 0;
      for (const a in own) {
        if (String(own[a]) !== String(o) || !CEN[a]) continue;
        for (const d of G.adj[a] || []) if (String(own[d]) === String(q) && CEN[d] && n < 8) { h.push({ k: "guerra", c: [(CEN[a][0] + CEN[d][0]) / 2, (CEN[a][1] + CEN[d][1]) / 2], r: 3 }); n++; }
      }
    }
    // cicloni (Andrea 23/11: "troppi e poco realistici"): solo nella stagione vera del bacino e non sempre (1 volta su 3),
    // al massimo 2 nel mondo; grandi circa 3 gradi; seguono la traiettoria tipica (verso ovest-nordovest, poi curvano
    // verso nordest; al contrario a sud) muovendosi piano minuto per minuto, senza salti
    // cicloni del motore (js/economia.js: G.cicloni, stessi numeri del server), visibili nei mesi della loro stagione;
    // si muovono piano minuto per minuto lungo il percorso dell'anno (il turno)
    const min = Math.floor(Date.now() / 60000), f = (min % 30) / 29;
    for (const c of G.cicloni ? G.cicloni(st.round || 0) : []) if (c.mesi.includes(mese)) h.push({ k: "tempesta", c: c.pos(f), r: c.r, sud: c.sud, seme: c.seme, nome: c.nome, tipo: c.tipo });
    perKey = key; perH = h;
    return h;
  }
  // rotta deviata intorno ai pericoli che attraversa (null se non ne attraversa); cache per tratta e stato dei pericoli
  const cacheDev = new Map();
  function deviata(t, g, hz, key) {
    const ck = t.id + "|" + key;
    if (cacheDev.has(ck)) return cacheDev.get(ck);
    const n = g.ll.length, pts = g.ll.map((q) => q.slice());
    // navi (Andrea 24/11: "passano sulla terraferma, non va bene"): niente cerchio geometrico intorno al pericolo, la
    // rotta si ricalcola sulla griglia del mare evitando i pericoli che attraversa, quindi resta sempre in acqua.
    // Se non c'è un passaggio per mare la nave tiene la rotta abituale
    if (t.k === "mare") {
      const evita = [];
      for (const h of hz) {
        const R = h.r * 1.15, cl = Math.cos(h.c[1] * rad);
        const dist = (q) => { let dx = q[0] - h.c[0]; if (dx > 180) dx -= 360; else if (dx < -180) dx += 360; return Math.hypot(dx * cl, q[1] - h.c[1]); };
        if (dist(pts[0]) < R || dist(pts[n - 1]) < R) continue; // porto dentro al pericolo
        if (pts.some((q) => dist(q) < R)) evita.push({ c: h.c, r: R });
      }
      // la ricerca sulla griglia costa: si rifà solo se i pericoli attraversati si spostano di un grado, al massimo 2 per fotogramma
      const ck2 = t.id + "|mare|" + evita.map((z) => Math.round(z.c[0]) + "," + Math.round(z.c[1]) + "," + Math.round(z.r)).join(";");
      if (cacheDev.has(ck2)) { cacheDev.set(ck, cacheDev.get(ck2)); return cacheDev.get(ck2); }
      if (evita.length && budgetDev <= 0) return null; // ci si riprova al fotogramma dopo
      let out = null;
      if (evita.length && ROTTA) {
        budgetDev--;
        const r = ROTTA.route(t.a, t.b, t.pa, t.pb, evita);
        if (r) { out = densa(r.pts, true); out.dev = true; }
      }
      cacheDev.set(ck2, out);
      cacheDev.set(ck, out);
      if (cacheDev.size > 500) cacheDev.delete(cacheDev.keys().next().value);
      return out;
    }
    let mosso = false;
    for (const h of hz) {
      const R = h.r * 1.15, cl = Math.cos(h.c[1] * rad);
      const loc = (q) => { let dx = q[0] - h.c[0]; if (dx > 180) dx -= 360; else if (dx < -180) dx += 360; return [dx * cl, q[1] - h.c[1]]; };
      const v0 = loc(pts[0]), v1 = loc(pts[n - 1]);
      if (Math.hypot(v0[0], v0[1]) < R || Math.hypot(v1[0], v1[1]) < R) continue; // porto dentro al pericolo: niente da fare
      let ic = -1, dm = 1e9;
      for (let i = 0; i < n; i++) { const v = loc(pts[i]), d = Math.hypot(v[0], v[1]); if (d < dm) { dm = d; ic = i; } }
      if (dm >= R) continue;
      // si gira dal lato dove la rotta già passa (normale alla rotta nel punto più vicino)
      const A = loc(pts[Math.max(0, ic - 2)]), B = loc(pts[Math.min(n - 1, ic + 2)]), L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
      const T = [(B[0] - A[0]) / L, (B[1] - A[1]) / L], N = [-T[1], T[0]], vc = loc(pts[ic]);
      const lato = vc[0] * N[0] + vc[1] * N[1] >= 0 ? 1 : -1;
      for (let i = 1; i < n - 1; i++) {
        const v = loc(pts[i]), lu = v[0] * T[0] + v[1] * T[1];
        if (Math.abs(lu) >= R) continue;
        const pe = v[0] * N[0] + v[1] * N[1], serve = Math.sqrt(R * R - lu * lu);
        if (lato * pe >= serve) continue;
        const nx = lu * T[0] + lato * serve * N[0], ny = lu * T[1] + lato * serve * N[1];
        pts[i] = [h.c[0] + nx / cl, h.c[1] + ny]; mosso = true;
      }
    }
    let out = null;
    if (mosso) {
      // lisciata: curva morbida come una rotta vera, estremi fermi
      let q = pts;
      for (let g2 = 0; g2 < 3; g2++) q = q.map((p0, i) => { if (i < 1 || i > q.length - 2) return p0; const a2 = q[i - 1], b2 = q[i + 1]; let x = (a2[0] + p0[0] * 2 + b2[0]) / 4; if (Math.abs(a2[0] - b2[0]) > 180) x = p0[0]; return [x, (a2[1] + p0[1] * 2 + b2[1]) / 4]; });
      out = densa(q, true);
      out.dev = true;
    }
    cacheDev.set(ck, out);
    if (cacheDev.size > 500) cacheDev.delete(cacheDev.keys().next().value);
    return out;
  }
  // ciclone visto dall'alto: bracci a spirale di nuvole che ruotano (antiorario a nord, orario a sud), occhio al centro
  let sbuffo = null;
  function ciclone(X, q, rpx, now, h) {
    if (!sbuffo) {
      sbuffo = document.createElement("canvas"); sbuffo.width = sbuffo.height = 64;
      const x = sbuffo.getContext("2d"), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, "rgba(255,255,255,0.9)"); g.addColorStop(0.5, "rgba(235,240,248,0.45)"); g.addColorStop(1, "rgba(220,228,240,0)");
      x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    }
    const verso = h.sud ? 1 : -1;
    X.save(); X.translate(q[0], q[1]); X.rotate((verso * now) / 2600 + (h.seme || 0));
    // alone di nubi largo e massa centrale, poi bracci irregolari (spessore e lunghezza diversi)
    X.globalAlpha = 0.22; X.drawImage(sbuffo, -rpx * 1.15, -rpx * 1.15, rpx * 2.3, rpx * 2.3);
    X.globalAlpha = 0.6; X.drawImage(sbuffo, -rpx * 0.5, -rpx * 0.5, rpx, rpx);
    const sm = (h.seme || 0) * 7.3;
    for (let b = 0; b < 5; b++) {
      X.rotate(TAU / 5 + Math.sin(sm + b) * 0.25);
      const lung = 0.7 + 0.35 * Math.abs(Math.sin(sm + b * 1.7)), sp = 0.75 + 0.4 * Math.abs(Math.cos(sm + b * 2.3));
      for (let i = 0; i < 16; i++) {
        const t = i / 15, r = rpx * (0.2 + 0.95 * t * lung), an = -verso * t * 2.8, s = rpx * (0.26 - 0.15 * t) * sp * (0.85 + 0.3 * Math.abs(Math.sin(sm + i * 1.3 + b)));
        X.globalAlpha = 0.42 * (1 - t * 0.75);
        X.drawImage(sbuffo, Math.cos(an) * r - s, Math.sin(an) * r - s, s * 2, s * 2);
      }
    }
    X.globalAlpha = 0.5; X.fillStyle = "rgba(20,40,70,0.7)"; X.beginPath(); X.arc(0, 0, Math.max(1.2, rpx * 0.06), 0, TAU); X.fill();
    X.restore();
  }
  // tratte nate da poco: la linea si disegna da un capo all'altro (Andrea 23/11: animazione della rotta)
  const nate = new Map(); let primoGiro = true;
  let rotteVisibili = [], puntoRotta = null;

  function rottaIn(x, y, soglia = 6) {
    let scelta = null, migliore = soglia * soglia;
    for (const [rotta, punti, n] of rotteVisibili) {
      let p = null;
      for (let i = 0; i < n; i++) {
        const q = puntoRotta(punti[i]);
        if (p && q) {
          const dx = q[0] - p[0], dy = q[1] - p[1];
          const t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy || 1)));
          const d = (x - p[0] - dx * t) ** 2 + (y - p[1] - dy * t) ** 2;
          if (d <= migliore) { migliore = d; scelta = rotta; }
        }
        p = q;
      }
    }
    return scelta;
  }

  // ctx: { proj, c: centro della vista [lon, lat], R: raggio in pixel, now, fight }
  function drawGlobe(X, ctx) {
    const st = G.state, e = st && st.eco;
    rotteVisibili = [];
    if (!on || !e || !e.r.length) return;
    budgetLL = 3; budgetDev = 2; tNow = ctx.now;
    const { proj, now, fight } = ctx;
    const cl = ctx.c[0] * rad, cp = ctx.c[1] * rad, cx = Math.cos(cp) * Math.cos(cl), cy = Math.cos(cp) * Math.sin(cl), cz = Math.sin(cp);
    const vis = (ll) => { const l = ll[0] * rad, p = ll[1] * rad, cP = Math.cos(p); return cP * Math.cos(l) * cx + cP * Math.sin(l) * cy + Math.sin(p) * cz > 0.04; };
    const P = (ll) => (vis(ll) ? proj(ll) : null);
    puntoRotta = P;
    const pxU = (ctx.R * rad) / UG; // pixel per unità mappa al centro
    const pxDeg = ctx.R * rad; // pixel per grado al centro
    const kz = Math.max(0.4, Math.min(1.5, 0.15 + ctx.R / 700)); // Andrea 23/11: mezzi piccoli da lontano (telefono), crescono con lo zoom
    X.save();
    X.lineCap = "round"; X.lineJoin = "round";
    const A0 = fight ? 0.25 : 1;
    X.globalAlpha = A0;
    hot = hot.filter((h) => now - h.t0 < h.dur);
    const scali = new Map(), PER = pericoli();
    // cicloni sotto le rotte
    for (const h of PER) if (h.k === "tempesta") { const q = P(h.c); if (q) { X.globalAlpha = A0; ciclone(X, q, h.r * pxDeg, now, h); } }
    X.globalAlpha = A0;
    for (const t of e.r) {
      if (ctx.livelli?.[t.k === "nero" ? "terra" : t.k] === false && (ctx.selezionato == null || (st.owner[t.a] !== ctx.selezionato && st.owner[t.b] !== ctx.selezionato))) continue;
      const g0 = geomLL(t);
      if (!g0) continue;
      const s = G.routeState(t); // tratta in calamità: solo ferma, niente ciclone inventato (23/11)
      let ok = s === "ok", g = g0;
      // nascita: la linea cresce in 1,8 s; i mezzi partono quando è completa
      if (!nate.has(t.id)) nate.set(t.id, primoGiro || reduce ? -1e9 : now);
      const cres = Math.min(1, (now - nate.get(t.id)) / 1800);
      // pericoli sulla strada: aerei e navi deviano
      const hk = perKey; let hz = null;
      if (ok && (t.k === "mare" || t.k === "aria")) {
        hz = PER.slice();
        const dv = hz.length ? deviata(t, g0, hz, hk) : null;
        if (dv) g = dv;
      }
      const lw = 1 + Math.min(2.6, t.v / 35);
      rotteVisibili.push([t, g.ll, Math.min(g.ll.length, Math.max(2, Math.ceil(g.ll.length * (ok ? cres : 1))))]);
      const linea = (gg, fino) => { X.beginPath(); let su = false; const nmax = Math.max(2, Math.ceil(gg.ll.length * (fino == null ? 1 : fino))); for (let i = 0; i < nmax; i++) { const q = P(gg.ll[i]); if (!q) { su = false; continue; } if (su) X.lineTo(q[0], q[1]); else { X.moveTo(q[0], q[1]); su = true; } } X.stroke(); };
      if (!ok) {
        X.setLineDash(s === "guerra" ? [1, 4] : [4, 4]);
        X.strokeStyle = s === "calamita" ? "rgba(170,180,190,0.6)" : "rgba(255,95,80,0.75)"; X.lineWidth = Math.max(lw * 0.8, 1.2);
        linea(g);
        X.setLineDash([]);
        const m = P(atLL(g, g.L / 2));
        if (s !== "guerra" && m) {
          X.strokeStyle = s === "calamita" ? "rgba(200,210,220,0.9)" : "rgba(255,95,80,1)"; X.lineWidth = 2;
          X.beginPath(); X.moveTo(m[0] - 4, m[1] - 4); X.lineTo(m[0] + 4, m[1] + 4); X.moveTo(m[0] + 4, m[1] - 4); X.lineTo(m[0] - 4, m[1] + 4); X.stroke();
        }
      } else {
        if (g.dev) {
          // rotta abituale tenue e puntinata, sopra la deviazione improvvisata in ambra
          X.strokeStyle = "rgba(200,205,215,0.18)"; X.lineWidth = 0.9; X.setLineDash([1, 4]); linea(g0); X.setLineDash([]);
          X.strokeStyle = "rgba(255,190,90,0.55)"; X.lineWidth = Math.max(1, lw * 0.6); linea(g, cres);
        } else {
          // la rete si vede sempre (Andrea 17/11: "rete più fitta"): filo sottile e tenue sotto i mezzi
          const opacita = debug ? 0.6 : (t.k === "mare" || t.k === "aria") ? 0.36 : 0.22;
          X.strokeStyle = `rgba(${COL[t.k]},${opacita})`; X.lineWidth = debug ? 1.2 : Math.max(0.8, lw * 0.45);
          if (t.k === "aria") X.setLineDash([2, 5]);
          linea(g, cres); X.setLineDash([]);
        }
        // flusso del traffico: trattini chiari che scorrono piano lungo la rotta
        if (!reduce && cres >= 1) {
          X.setLineDash([2, 16]); X.lineDashOffset = -(now / 55) % 18;
          X.strokeStyle = g.dev ? "rgba(255,205,120,0.5)" : `rgba(${COL[t.k]},0.32)`; X.lineWidth = Math.max(1, lw * 0.55);
          linea(g); X.setLineDash([]); X.lineDashOffset = 0;
        }
        if (cres < 1) {
          // testa della linea che avanza
          const q = P(atLL(g, g.L * cres));
          if (q) { X.fillStyle = `rgba(${g.dev ? "255,200,110" : COL[t.k]},0.9)`; X.beginPath(); X.arc(q[0], q[1], 2.4, 0, TAU); X.fill(); }
        } else {
          const trail = (t.k === "aria" ? 110 : 85) / Math.max(0.05, pxU), N = 14;
          for (const v of fleet(t, g, now)) {
            const back = (x) => v.s - v.dir * x;
            const sc = scia(t.k, v.a), fa = v.f == null ? 1 : v.f;
            if (fa <= 0.01) continue;
            X.globalAlpha = A0 * fa;
            let prev = P(atLL(g, back(trail)));
            for (let i = 1; i <= (sc ? N : 0); i++) {
              const sx = back(trail * (1 - i / N)), cur = P(atLL(g, sx));
              if (cur && prev && sx > 0 && sx < g.L && Math.hypot(cur[0] - prev[0], cur[1] - prev[1]) < 60) {
                const f = i / N;
                X.strokeStyle = `rgba(${sc[0]},${(sc[1] * f * f).toFixed(3)})`;
                X.lineWidth = lw * sc[2] * (0.35 + 0.9 * f);
                X.beginPath(); X.moveTo(prev[0], prev[1]); X.lineTo(cur[0], cur[1]); X.stroke();
              }
              prev = cur;
            }
            mezzo(X, t.k, (x) => P(atLL(g, x)), v.s, v.dir, g.L, (kz * (0.7 + 0.3 * fa)) / Math.max(0.05, pxU), 1 / kz, v.a, convoglio(t));
            X.globalAlpha = A0;
          }
        }
      }
      for (const h of hot) if (h.id === t.id) {
        const f = (now - h.t0) / h.dur, m = P(atLL(g, g.L / 2));
        X.globalAlpha = A0 * (1 - f);
        X.strokeStyle = h.col; X.lineWidth = 2.2;
        if (m) { X.beginPath(); X.arc(m[0], m[1], 6 + 26 * f, 0, Math.PI * 2); X.stroke(); }
        X.lineWidth = lw * 1.6; linea(g);
        X.globalAlpha = A0;
      }
      for (const [ll, end] of [[g.ll[0], 0], [g.ll[g.ll.length - 1], 1]]) {
        const q = P(ll);
        if (!q) continue;
        const key = t.k + "|" + ll[0].toFixed(1) + "|" + ll[1].toFixed(1);
        const h = scali.get(key) || { x: q[0], y: q[1], k: t.k, ok: false, glow: 0 };
        h.ok = h.ok || ok;
        if (ok && cres >= 1) h.glow = Math.max(h.glow, arrive(t, g, 1, now, end));
        scali.set(key, h);
      }
    }
    primoGiro = false;
    const piccoli = ctx.R < 900, visibili = [];
    const distanzaScali = piccoli ? 7 : 18;
    for (const h of scali.values()) {
      const vicino = visibili.find(p => p.k === h.k && Math.hypot(p.x - h.x, p.y - h.y) < distanzaScali);
      if (vicino) {
        vicino.ok ||= h.ok;
        vicino.glow = Math.max(vicino.glow, h.glow);
      } else visibili.push(h);
    }
    for (const h of visibili) hub(X, h, 1 / kz, piccoli);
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
    drawGlobe, rottaIn,
    sprite, // per le prove (build/shot-mezzi): i modelli dei mezzi
    pericoli: () => pericoli().slice(), // cicloni e fronti aggirati dalle rotte (anche per il TG: meteo)
    get on() { return on; },
  };
})();
