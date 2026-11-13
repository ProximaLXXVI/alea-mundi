// Griglia del mare per le rotte navali di Alea Mundi → js/mare.js
// Due livelli: una griglia fine di 0,05° (~5 km) delle coste vere (js/data.js) e la griglia delle rotte di 0,5°.
// Per ogni cella di 0,5° si sceglie un punto in acqua (il centro, o il punto d'acqua più vicino se il centro è a terra)
// e si controlla sulla griglia fine che il passo dritto verso ognuna delle celle vicine non tocchi mai la terra.
// Le navi nel sito (js/mare-rotta.js) si muovono solo con questi passi controllati: mai sopra la terra.
// Esclusi i ghiacci (oltre 72° N e sotto 62° S); aperti a mano stretti e canali troppo stretti anche per la griglia fine
// (Suez, Panama, Bosforo, Dardanelli, Øresund…). Ogni porto si aggancia alla cella più vicina raggiungibile in acqua.
// Prima c'era una rete di nodi fatta a mano con tratti sopra la terra (nave Marocco–Cile attraverso l'Argentina:
// Andrea 13/11/2026). Uso: node build/mare-build.js   Controllo: node build/test-rotte.mjs
const fs = require("fs"), path = require("path"), zlib = require("zlib");
const topojson = require("./node_modules/topojson-client");
global.window = {};
require("../js/data.js");
require("../js/porti.js");
const topo = window.GEO_DATA.topology, PORTI = window.GD_PORTI;
const { raster } = require("./mare-raster.js");

const RES = 0.5, LAT_N = 72, LAT_S = -62, SUB = 10, FR = RES / SUB;
const W = Math.round(360 / RES), H = Math.round((LAT_N - LAT_S) / RES), N = W * H;
const FW = W * SUB, FH = H * SUB;
const F = raster(topojson.feature(topo, topo.objects.countries).features, FR, LAT_N, LAT_S);
const fIdx = (lon, lat) => {
  const x = Math.floor(((((lon + 180) % 360) + 360) % 360) / FR), y = Math.floor((LAT_N - lat) / FR);
  return y < 0 || y >= FH ? -1 : y * FW + Math.min(FW - 1, x);
};
const fLand = (lon, lat) => { const i = fIdx(lon, lat); return i < 0 || F[i] === 1; };

// stretti e canali da aprire sulla griglia fine (larghezza ~3 celle fini)
const CANALI = require("./mare-canali.js");
for (const l of Object.values(CANALI)) for (let i = 1; i < l.length; i++) {
  const [a, b] = [l[i - 1], l[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (FR / 3)) + 1;
  for (let j = 0; j <= n; j++) {
    const lo = a[0] + ((b[0] - a[0]) * j) / n, la = a[1] + ((b[1] - a[1]) * j) / n;
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = fIdx(lo + dx * FR, la + dy * FR); if (k >= 0) F[k] = 0; }
  }
}

// distanza dalla terra sulla griglia fine (in celle fini, massimo 250): il punto d'acqua di ogni cella sta al largo
const DL = new Uint8Array(FW * FH);
for (let i = 0; i < FW * FH; i++) DL[i] = F[i] ? 0 : 250;
for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
  const i = y * FW + x; if (!DL[i]) continue;
  let m = DL[i];
  if (x > 0) m = Math.min(m, DL[i - 1] + 1);
  if (y > 0) { m = Math.min(m, DL[i - FW] + 1); if (x > 0) m = Math.min(m, DL[i - FW - 1] + 1); if (x < FW - 1) m = Math.min(m, DL[i - FW + 1] + 1); }
  DL[i] = m;
}
for (let y = FH - 1; y >= 0; y--) for (let x = FW - 1; x >= 0; x--) {
  const i = y * FW + x; if (!DL[i]) continue;
  let m = DL[i];
  if (x < FW - 1) m = Math.min(m, DL[i + 1] + 1);
  if (y < FH - 1) { m = Math.min(m, DL[i + FW] + 1); if (x < FW - 1) m = Math.min(m, DL[i + FW + 1] + 1); if (x > 0) m = Math.min(m, DL[i + FW - 1] + 1); }
  DL[i] = m;
}
// punto d'acqua di ogni cella: indice 0..99 della sottocella (riga*10+colonna), 255 = nessuna acqua.
// Il più lontano dalla terra (fino a ~25 km), a parità il più vicino al centro: nei mari stretti (Marmara, Mar Rosso)
// i punti stanno in mezzo all'acqua e i passi tra celle vicine non toccano le coste.
const rep = new Uint8Array(N).fill(255), anyLand = new Uint8Array(N);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const c = y * W + x;
  let best = -1, bs = -Infinity, land = 0;
  for (let sy = 0; sy < SUB; sy++) for (let sx = 0; sx < SUB; sx++) {
    const i = (y * SUB + sy) * FW + x * SUB + sx;
    if (F[i]) { land = 1; continue; }
    const sc = Math.min(DL[i], 5) * 10 - Math.hypot(sx - 4.5, sy - 4.5);
    if (sc > bs) { bs = sc; best = sy * SUB + sx; }
  }
  anyLand[c] = land;
  if (best >= 0) rep[c] = best;
}
// celle attraversate da un canale: il punto d'acqua sta sul canale e le celle in fila sono collegate tra loro
const canale = new Set(), file = [];
for (const l of Object.values(CANALI)) {
  const seq = [];
  for (let i = 1; i < l.length; i++) {
    const [a, b] = [l[i - 1], l[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (FR / 2)) + 1;
    for (let j = 0; j <= n; j++) {
      const lo = a[0] + ((b[0] - a[0]) * j) / n, la = a[1] + ((b[1] - a[1]) * j) / n;
      const x = Math.floor((lo + 180) / RES), y = Math.floor((LAT_N - la) / RES), c = y * W + x;
      const sx = Math.min(SUB - 1, Math.floor((lo + 180) / FR) - x * SUB), sy = Math.min(SUB - 1, Math.floor((LAT_N - la) / FR) - y * SUB);
      const d = (sx - 4.5) ** 2 + (sy - 4.5) ** 2, old = canale.has(c) ? (rep[c] % SUB - 4.5) ** 2 + (Math.floor(rep[c] / SUB) - 4.5) ** 2 : Infinity;
      if (d < old) rep[c] = sy * SUB + sx;
      canale.add(c);
      if (seq[seq.length - 1] !== c) seq.push(c);
    }
  }
  file.push(seq);
}
const repLL = (c) => { const x = c % W, y = (c - x) / W, s = rep[c]; return [-180 + (x * SUB + (s % SUB) + 0.5) * FR, LAT_N - (y * SUB + Math.floor(s / SUB) + 0.5) * FR]; };
// tratto dritto (lon srotolata) tutto in acqua sulla griglia fine? skip = km ignorati all'inizio (porti sulla costa)
function clearFine(a, b, skipKm = 0) {
  const n = Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) / (FR / 4)) + 1;
  const kmTot = Math.hypot((b[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180), b[1] - a[1]) * 111;
  for (let j = 1; j < n; j++) {
    if ((kmTot * j) / n < skipKm) continue;
    if (fLand(a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n)) return false;
  }
  return true;
}
// passi verso E, SE, S, SO (gli altri sono gli stessi visti dalla cella vicina)
const DIRS = [[1, 0], [1, 1], [0, 1], [-1, 1]];
const moves = new Uint8Array(N);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const c = y * W + x;
  if (rep[c] === 255) continue;
  const a = repLL(c);
  DIRS.forEach(([dx, dy], k) => {
    const yy = y + dy;
    if (yy >= H) return;
    const xx = (x + dx + W) % W, n = yy * W + xx;
    if (rep[n] === 255) return;
    const b = repLL(n);
    if (b[0] - a[0] > 180) b[0] -= 360; else if (b[0] - a[0] < -180) b[0] += 360;
    if (clearFine(a, b)) moves[c] |= 1 << k;
  });
}
for (const seq of file) for (let i = 1; i < seq.length; i++) {
  const a = seq[i - 1], b = seq[i], ax = a % W, ay = (a - ax) / W, bx = b % W, by = (b - bx) / W;
  let dx = bx - ax; if (dx > 1) dx -= W; if (dx < -1) dx += W;
  const dy = by - ay, k = DIRS.findIndex(([x, y]) => x === dx && y === dy), k2 = DIRS.findIndex(([x, y]) => x === -dx && y === -dy);
  if (k >= 0) moves[a] |= 1 << k; else if (k2 >= 0) moves[b] |= 1 << k2;
}
// vicini raggiungibili (tutte e 8 le direzioni)
function* nb(c) {
  const x = c % W, y = (c - x) / W;
  for (let k = 0; k < 4; k++) if (moves[c] & (1 << k)) { const [dx, dy] = DIRS[k]; yield (y + dy) * W + ((x + dx + W) % W); }
  for (let k = 0; k < 4; k++) {
    const [dx, dy] = DIRS[k], yy = y - dy;
    if (yy < 0) continue;
    const n = yy * W + ((x - dx + W) % W);
    if (moves[n] & (1 << k)) yield n;
  }
}
// solo il mare collegato all'oceano (niente laghi né Caspio)
const ocean = new Uint8Array(N), q = [];
const c0 = Math.floor((LAT_N - 0) / RES) * W + Math.floor((180 - 150) / RES);
ocean[c0] = 1; q.push(c0);
while (q.length) { const c = q.pop(); for (const n of nb(c)) if (!ocean[n]) { ocean[n] = 1; q.push(n); } }
let nOcean = 0;
const DIAG = process.argv.includes("--diagnosi"); // tiene anche il mare non collegato (per build/mare-debug.js)
for (let c = 0; c < N; c++) { if (!ocean[c] && !DIAG) { rep[c] = 255; moves[c] = 0; } else nOcean++; }

// porti → cella d'aggancio: la più vicina il cui punto d'acqua si raggiunge dritto dal porto (oltre i primi 12 km)
const cellOf = (lon, lat) => Math.floor((LAT_N - lat) / RES) * W + Math.floor(((((lon + 180) % 360) + 360) % 360) / RES);
const porti = {}, problemi = [];
for (const id in PORTI) {
  porti[id] = PORTI[id].map((p) => {
    const c = cellOf(p[0], p[1]), x0 = c % W, y0 = (c - x0) / W, cand = [];
    for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
      const y = y0 + dy; if (y < 0 || y >= H) continue;
      const n = y * W + ((x0 + dx + W) % W);
      if (rep[n] === 255) continue;
      const r = repLL(n); if (r[0] - p[0] > 180) r[0] -= 360; else if (r[0] - p[0] < -180) r[0] += 360;
      cand.push([n, Math.hypot((r[0] - p[0]) * Math.cos((p[1] * Math.PI) / 180), r[1] - p[1]), r]);
    }
    cand.sort((a, b) => a[1] - b[1]);
    for (const [n, , r] of cand) if (clearFine(p, r, 12)) return n;
    problemi.push(`${id} ${p}`);
    return cand.length ? cand[0][0] : -1;
  });
}
if (problemi.length) console.log("porti senza aggancio in acqua: " + problemi.join(", "));

// dati: per cella un byte del punto d'acqua (255 = non navigabile) e un byte con i passi (bit 0-3) e "senza terra" (bit 4)
const buf = Buffer.alloc(2 * N);
for (let c = 0; c < N; c++) { buf[c] = rep[c]; buf[N + c] = moves[c] | (anyLand[c] ? 0 : 16); }

const out = `// Generato da build/mare-build.js: griglia del mare per le rotte delle navi (celle di ${RES}°, da ${LAT_N}° N a ${LAT_S}° S).
// d: punto d'acqua di ogni cella e passi controllati sulle coste vere (base64; il server lo comprime nel trasferimento). porti: cella d'aggancio di ogni porto
// di js/porti.js, nello stesso ordine. Non modificare a mano: modificare build/mare-build.js e rilanciarlo.
(function (root) { root.GD_MARE_GRID = { res: ${RES}, sub: ${SUB}, w: ${W}, h: ${H}, latN: ${LAT_N}, porti: ${JSON.stringify(porti)}, d: "${buf.toString("base64")}" }; })(typeof window !== "undefined" ? window : globalThis);
`;
fs.writeFileSync(path.join(__dirname, "..", "js", "mare.js"), out);
console.log(`griglia ${W}×${H}, mare navigabile ${nOcean} celle, file ${(out.length / 1024).toFixed(1)} KB`);
