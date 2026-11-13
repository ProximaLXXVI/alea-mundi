// Controllo delle rotte navali: per ogni coppia di territori con porti (js/porti.js) calcola la rotta come nel sito
// (js/mare-rotta.js) e misura i km sopra la terraferma su una griglia fine (0,05°, ~5 km) delle coste vere.
// Uso: node build/test-rotte.mjs [km tollerati, default 15] [numero di coppie, default tutte]
// Scrive anche build/shots/rotte-mare.png (griglia del mare + 400 rotte a caso) per controllarle a occhio.
import { createRequire } from "module";
import fs from "fs";
import zlib from "zlib";
const require = createRequire(import.meta.url);
const topojson = require("./node_modules/topojson-client");
const { raster } = require("./mare-raster.js");
global.window = {};
require("../js/data.js");
require("../js/porti.js");
require("../js/mare.js");
require("../js/mare-rotta.js");
const PORTI = window.GD_PORTI, R = window.GD_MARE_ROTTA, topo = window.GEO_DATA.topology;
const SOGLIA = Number(process.argv[2]) || 15, MAXC = Number(process.argv[3]) || Infinity;
const FR = 0.05, LN = 84, LS = -62, FW = 360 / FR, FH = Math.round((LN - LS) / FR);
const fine = raster(topojson.feature(topo, topo.objects.countries).features, FR, LN, LS);
// stessi canali della griglia (build/mare-canali.js)
for (const l of Object.values(require("./mare-canali.js"))) for (let i = 1; i < l.length; i++) {
  const [a, b] = [l[i - 1], l[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (FR / 3)) + 1;
  for (let j = 0; j <= n; j++) for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const lo = a[0] + ((b[0] - a[0]) * j) / n + dx * FR, la = a[1] + ((b[1] - a[1]) * j) / n + dy * FR;
    const xx = Math.floor((lo + 180) / FR), yy = Math.floor((LN - la) / FR);
    if (yy >= 0 && yy < FH) fine[yy * FW + xx] = 0;
  }
}
const isLand = (lon, lat) => {
  const x = Math.floor(((((lon + 180) % 360) + 360) % 360) / FR), y = Math.floor((LN - lat) / FR);
  return y >= 0 && y < FH && fine[y * FW + Math.min(FW - 1, x)] === 1;
};
const km = (a, b) => { const r = Math.PI / 180, s1 = Math.sin(((b[1] - a[1]) * r) / 2), s2 = Math.sin(((b[0] - a[0]) * r) / 2); return 12742 * Math.asin(Math.min(1, Math.sqrt(s1 * s1 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * s2 * s2))); };
// come la disegna il sito: tratti dritti in lon/lat (passando per ±180 dal lato corto)
function samples(pts) {
  const out = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    let dl = b[0] - a[0]; if (dl > 180) dl -= 360; if (dl < -180) dl += 360;
    const n = Math.max(1, Math.ceil(km(a, b) / 3));
    for (let j = i === 1 ? 0 : 1; j <= n; j++) out.push([a[0] + (dl * j) / n, a[1] + ((b[1] - a[1]) * j) / n]);
  }
  return out;
}
function landRun(pts) {
  const s = samples(pts), tot = s.length;
  let along = 0, run = 0, worst = 0, where = null;
  const dist = [0];
  for (let i = 1; i < tot; i++) dist.push(dist[i - 1] + km(s[i - 1], s[i]));
  const L = dist[tot - 1];
  for (let i = 0; i < tot; i++) {
    if (dist[i] < 25 || dist[i] > L - 25) { run = 0; continue; } // vicino ai porti (sulla costa o in un estuario)
    if (isLand(s[i][0], s[i][1])) { run += i ? dist[i] - dist[i - 1] : 0; if (run > worst) { worst = run; where = s[i]; } } else run = 0;
  }
  return { worst, where, L };
}
const ids = Object.keys(PORTI);
let pairs = [];
for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) pairs.push([ids[i], ids[j]]);
if (MAXC < pairs.length) { pairs.sort(() => Math.random() - 0.5); pairs = pairs.slice(0, MAXC); }
const bad = [], none = [], drawn = [];
const t0 = Date.now();
let maxMs = 0;
for (const [a, b] of pairs) {
  const t1 = Date.now();
  const r = R.route(a, b);
  maxMs = Math.max(maxMs, Date.now() - t1);
  if (!r) { none.push(`${a}–${b}`); continue; }
  const c = landRun(r.pts);
  if (c.worst > SOGLIA) bad.push(`${a}–${b}: ${Math.round(c.worst)} km sopra la terra vicino a ${c.where.map((v) => v.toFixed(1))}`);
  if (drawn.length < 400 && Math.random() < 400 / pairs.length + 0.01) drawn.push(r.pts);
}
console.log(bad.slice(0, 60).join("\n"));
if (none.length) console.log("senza rotta: " + none.slice(0, 40).join(", ") + (none.length > 40 ? " …" : ""));
console.log(`${pairs.length} coppie in ${((Date.now() - t0) / 1000).toFixed(1)} s (la più lenta ${maxMs} ms): ${bad.length} sopra la terra oltre ${SOGLIA} km, ${none.length} senza rotta`);

// immagine di controllo
const G = window.GD_MARE_GRID, PW = 1440, PH = Math.round((PW * (LN - LS)) / 360), img = Buffer.alloc(PW * PH * 3);
const gb = Buffer.from(G.d, "base64");
for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
  const lon = -180 + ((x + 0.5) * 360) / PW, lat = LN - ((y + 0.5) * (LN - LS)) / PH, o = (y * PW + x) * 3;
  const gx = Math.floor((lon + 180) / G.res), gy = Math.floor((G.latN - lat) / G.res), gi = gy * G.w + gx;
  const seaG = gy >= 0 && gy < G.h && gb[gi] !== 255;
  const l = isLand(lon, lat);
  const c = l ? (seaG ? [220, 60, 60] : [70, 80, 70]) : seaG ? [18, 40, 70] : [120, 120, 40];
  img[o] = c[0]; img[o + 1] = c[1]; img[o + 2] = c[2];
}
for (const pts of drawn) for (const p of samples(pts)) {
  const x = Math.floor(((p[0] + 180) * PW) / 360), y = Math.floor(((LN - p[1]) * PH) / (LN - LS));
  if (x >= 0 && x < PW && y >= 0 && y < PH) { const o = (y * PW + x) * 3; img[o] = 255; img[o + 1] = 235; img[o + 2] = 120; }
}
function png(w, h, rgb) {
  const crcT = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcT[n] = c >>> 0; }
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
fs.mkdirSync(new URL("./shots/", import.meta.url), { recursive: true });
fs.writeFileSync(new URL("./shots/rotte-mare.png", import.meta.url), png(PW, PH, img));
process.exitCode = bad.length || none.length ? 1 : 0;
