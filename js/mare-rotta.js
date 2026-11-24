// Rotte delle navi di Alea Mundi: la via più breve sul mare tra i porti di due territori.
// Ricerca A* sulla griglia del mare (js/mare.js, celle di 0,5°): ogni cella ha un punto in acqua e i passi verso le celle
// vicine sono già stati controllati sulle coste vere (build/mare-build.js), quindi le navi non passano mai sopra la terra:
// girano attorno ai continenti (Capo Horn, Buona Speranza) o passano da stretti e canali (Gibilterra, Suez, Panama).
// Le celle con terra vicina costano di più: le navi stanno al largo quando possono, come le rotte vere.
// In mare aperto la linea si raddrizza (tratti dritti solo su celle senza nessuna terra).
// Funziona nel sito e in Node (build/test-rotte.mjs).
(function (root) {
  "use strict";
  let S = null;
  const DIRS = [[1, 0], [1, 1], [0, 1], [-1, 1]];
  function init() {
    if (S) return S;
    const M = root.GD_MARE_GRID;
    if (!M) return null;
    const W = M.w, H = M.h, N = W * H, res = M.res, sub = M.sub, latN = M.latN;
    let buf;
    if (typeof atob === "function") { const s = atob(M.d); buf = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) buf[i] = s.charCodeAt(i); }
    else buf = Uint8Array.from(Buffer.from(M.d, "base64"));
    const rep = buf.subarray(0, N), mv = buf.subarray(N, 2 * N);
    // costo maggiorato vicino alla costa: cella con terra ×2, a una cella ×1,4
    const pen = new Float32Array(N).fill(1);
    for (let c = 0; c < N; c++) {
      if (rep[c] === 255) continue;
      if (!(mv[c] & 16)) { pen[c] = 2; continue; }
      const x = c % W, y = (c - x) / W;
      for (let dy = -1; dy <= 1 && pen[c] === 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const yy = y + dy;
        if (yy >= 0 && yy < H && !(mv[yy * W + ((x + dx + W) % W)] & 16)) { pen[c] = 1.4; break; }
      }
    }
    const cosY = new Float32Array(H);
    for (let y = 0; y < H; y++) cosY[y] = Math.cos(((latN - (y + 0.5) * res) * Math.PI) / 180);
    // oltre i 50° (mari del Sud, nord Pacifico) costo crescente: le navi non tagliano verso i ghiacci per accorciare
    for (let c = 0; c < N; c++) { const la = Math.abs(latN - (Math.floor(c / W) + 0.5) * res); if (la > 50) pen[c] *= 1 + (la - 50) * 0.12; }
    S = { M, W, H, N, res, sub, latN, rep, mv, pen, cosY, g: new Float64Array(N), from: new Int32Array(N), stamp: new Uint32Array(N), closed: new Uint32Array(N), gen: 0 };
    return S;
  }
  // punto in acqua della cella
  function repLL(c) {
    const x = c % S.W, y = (c - x) / S.W, s = S.rep[c], fr = S.res / S.sub;
    return [-180 + (x * S.sub + (s % S.sub) + 0.5) * fr, S.latN - (y * S.sub + Math.floor(s / S.sub) + 0.5) * fr];
  }
  const cellAt = (lon, lat) => {
    const x = Math.floor(((((lon + 180) % 360) + 360) % 360) / S.res), y = Math.floor((S.latN - lat) / S.res);
    return y < 0 || y >= S.H ? -1 : y * S.W + Math.min(S.W - 1, x);
  };
  // gradi d'arco tra due punti
  function arc(lo1, la1, lo2, la2) {
    const r = Math.PI / 180, a = Math.sin(((la2 - la1) * r) / 2), b = Math.sin(((lo2 - lo1) * r) / 2);
    return (2 * Math.asin(Math.min(1, Math.sqrt(a * a + Math.cos(la1 * r) * Math.cos(la2 * r) * b * b)))) / r;
  }
  // heap binario minimo
  function Heap() { this.k = []; this.v = []; }
  Heap.prototype.push = function (key, val) {
    const k = this.k, v = this.v; let i = k.length; k.push(key); v.push(val);
    while (i > 0) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; }
    k[i] = key; v[i] = val;
  };
  Heap.prototype.pop = function () {
    const k = this.k, v = this.v, top = v[0], lk = k.pop(), lv = v.pop(), n = k.length;
    if (n) {
      let i = 0;
      for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && k[c + 1] < k[c]) c++; if (k[c] >= lk) break; k[i] = k[c]; v[i] = v[c]; i = c; }
      k[i] = lk; v[i] = lv;
    }
    return top;
  };
  // linea dritta (lon srotolata) solo su celle senza terra, a parte le celle dei due estremi
  function clear(a, b, ca, cb) {
    const n = Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) / (S.res / 6));
    for (let j = 1; j < n; j++) {
      const c = cellAt(a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n);
      if (c === ca || c === cb) { if (!(S.mv[c] & 16)) return false; continue; }
      if (c < 0 || S.rep[c] === 255 || !(S.mv[c] & 16) || vietata(c)) return false;
    }
    return true;
  }
  // zone da evitare (fronti di guerra, cicloni: Andrea 24/11, le deviazioni passavano sulla terraferma): [{ c: [lon, lat], r: gradi }]
  let EVITA = null;
  const vietata = (c) => {
    if (!EVITA) return false;
    const p = repLL(c);
    return EVITA.some((z) => arc(p[0], p[1], z.c[0], z.c[1]) < z.r);
  };
  // celle d'aggancio dei porti di un territorio: [[cella, porto]]
  function anchors(id) {
    const P = root.GD_PORTI && root.GD_PORTI[id], C = S.M.porti[id];
    if (!P || !C) return [];
    return P.map((p, i) => [C[i], p]).filter(([c]) => c >= 0 && S.rep[c] !== 255);
  }
  // territorio A → territorio B (id di js/porti.js). Restituisce { d: gradi d'arco, pts: [[lon,lat]...] } oppure null
  // ia, ib: porto scelto per quella tratta (indice in js/porti.js); se manca o non è agganciato, tutti i porti
  // evita (facoltativo): zone che la nave aggira restando sempre in mare; se non c'è un passaggio, null
  function route(idA, idB, ia, ib, evita) {
    if (!init()) return null;
    EVITA = evita && evita.length ? evita : null;
    try { return cerca(idA, idB, ia, ib); } finally { EVITA = null; }
  }
  function cerca(idA, idB, ia, ib) {
    const pickA = (id, i) => { const all = anchors(id); if (i == null) return all; const one = all.filter(([, p]) => p === root.GD_PORTI[id][i]); return one.length ? one : all; };
    const A = pickA(idA, ia), B = pickA(idB, ib);
    if (!A.length || !B.length) return null;
    const { W, H, mv, pen, cosY, g, from, stamp, closed } = S;
    const gen = ++S.gen;
    const goal = new Map();
    for (const [c, p] of B) { const r = repLL(c), d = arc(p[0], p[1], r[0], r[1]); if (!goal.has(c) || goal.get(c)[1] > d) goal.set(c, [p, d]); }
    const gl = [...goal.keys()].map(repLL);
    const h = (c) => { const r = repLL(c); let m = Infinity; for (const q of gl) m = Math.min(m, arc(r[0], r[1], q[0], q[1])); return m * 1.1; };
    const heap = new Heap(), startPort = new Map();
    for (const [c, p] of A) {
      const r = repLL(c), d = arc(p[0], p[1], r[0], r[1]);
      if (stamp[c] === gen && g[c] <= d) continue;
      stamp[c] = gen; g[c] = d; from[c] = -1; startPort.set(c, p); heap.push(d + h(c), c);
    }
    let end = -1;
    const relax = (u, v, dx, dy, y, yy) => {
      if (closed[v] === gen) return;
      if (EVITA && !goal.has(v) && vietata(v)) return;
      const step = S.res * Math.hypot(dx * (cosY[y] + cosY[yy]) * 0.5, dy);
      const nv = g[u] + (step * (pen[u] + pen[v])) / 2;
      if (stamp[v] === gen && g[v] <= nv) return;
      stamp[v] = gen; g[v] = nv; from[v] = u; heap.push(nv + h(v), v);
    };
    while (heap.k.length) {
      const u = heap.pop();
      if (closed[u] === gen) continue;
      closed[u] = gen;
      if (goal.has(u)) { end = u; break; }
      const x = u % W, y = (u - x) / W;
      for (let k = 0; k < 4; k++) {
        const [dx, dy] = DIRS[k];
        if (mv[u] & (1 << k)) relax(u, (y + dy) * W + ((x + dx + W) % W), dx, dy, y, y + dy);
        const yy = y - dy;
        if (yy < 0) continue;
        const v = yy * W + ((x - dx + W) % W);
        if (mv[v] & (1 << k)) relax(u, v, dx, dy, y, yy);
      }
    }
    if (end < 0) return null;
    const cells = [];
    for (let c = end; c >= 0; c = from[c]) cells.push(c);
    cells.reverse();
    // punti d'acqua con la longitudine srotolata (niente salti a ±180 durante il raddrizzamento)
    const pts = [];
    let off = 0;
    for (let k = 0; k < cells.length; k++) {
      const r = repLL(cells[k]);
      if (k) { const prev = pts[k - 1][0]; while (r[0] + off - prev > 180) off -= 360; while (r[0] + off - prev < -180) off += 360; }
      pts.push([r[0] + off, r[1]]);
    }
    // raddrizzamento in mare aperto: dal punto fermo si va avanti finché la linea dritta resta su celle senza terra
    const out = [pts[0]];
    for (let i = 0; i < pts.length - 1; ) {
      let j = i + 1;
      while (j + 1 < pts.length && Math.abs(pts[j + 1][0] - pts[i][0]) + Math.abs(pts[j + 1][1] - pts[i][1]) < 30 && clear(pts[i], pts[j + 1], cells[i], cells[j + 1])) j++;
      out.push(pts[j]);
      i = j;
    }
    const pa = startPort.get(cells[0]), [pb, dEnd] = goal.get(end);
    const norm = (p) => [((((p[0] + 180) % 360) + 360) % 360) - 180, p[1]];
    return { d: g[end] + dEnd, pts: [pa, ...out.map(norm), pb] };
  }
  root.GD_MARE_ROTTA = { route, ready: () => !!init() };
})(typeof window !== "undefined" ? window : globalThis);
