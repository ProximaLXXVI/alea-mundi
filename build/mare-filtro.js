// Confini via mare "veri": un collegamento via mare vale solo se la linea più corta tra le due coste
// passa sull'acqua e non sopra la terra di un terzo paese (es. Gambia–Guinea-Bissau passa sopra la Casamance, Senegal).
// Riscrive js/data.js togliendo dalle liste "sea" le coppie non valide. Da rilanciare dopo build.js.
// Uso: node mare-filtro.js [--prova]   (--prova: stampa soltanto, non scrive)
const fs = require("fs"), path = require("path");
const d3 = require("d3-geo"), topojson = require("topojson-client");
const FILE = path.join(__dirname, "..", "js", "data.js");
const src = fs.readFileSync(FILE, "utf8");
const DATA = JSON.parse(src.slice(src.indexOf("=") + 1, src.lastIndexOf(";")));
// topologia dei vicini scritta da build.js (senza le isolette solo da disegno), se c'è
const VT = path.join(__dirname, "vicini-topo.json");
const META = DATA.meta, topo = fs.existsSync(VT) ? JSON.parse(fs.readFileSync(VT, "utf8")) : DATA.topology;
const MAX_KM = 150;      // stessi collegamenti che il gioco usa (settings.seaKm)
const SOGLIA = 0.3;      // oltre il 30% (Scozia–Galles sfiora l'Isola di Man al 18%: resta) della linea sopra un terzo paese = non è un passaggio via mare
const R = 6371;

const feat = {}, verts = {}, bbox = {};
for (const g of topo.objects.countries.geometries) {
  const f = topojson.feature(topo, g); feat[g.id] = f;
  const pts = [];
  (function walk(c) { if (typeof c[0] === "number") pts.push(c); else for (const x of c) walk(x); })(f.geometry.coordinates);
  verts[g.id] = pts;
  bbox[g.id] = d3.geoBounds(f);
}
const inBox = (b, p, m) => p[0] >= b[0][0] - m && p[0] <= b[1][0] + m && p[1] >= b[0][1] - m && p[1] <= b[1][1] + m;

function closest(a, b) {
  const A = verts[a].filter((p) => inBox(bbox[b], p, 2.5)), B = verts[b].filter((p) => inBox(bbox[a], p, 2.5));
  let best = null, bd = Infinity;
  const step = Math.max(1, Math.floor((A.length * B.length) / 4e6)); // limite di calcolo per i paesi enormi
  for (let i = 0; i < A.length; i += step) for (let j = 0; j < B.length; j++) {
    const d = d3.geoDistance(A[i], B[j]); if (d < bd) { bd = d; best = [A[i], B[j]]; }
  }
  return best ? { p: best, km: bd * R } : null;
}
function thirdLand(a, b, p) {
  const it = d3.geoInterpolate(p[0], p[1]), N = 40;
  let on = 0; const who = {};
  for (let k = 1; k < N; k++) {
    const q = it(k / N);
    for (const id in feat) {
      if (id === a || id === b || !inBox(bbox[id], q, 0)) continue;
      if (d3.geoContains(feat[id], q)) { on++; who[id] = (who[id] || 0) + 1; break; }
    }
  }
  return { frac: on / (N - 1), who: Object.keys(who) };
}

const seen = new Set(), bad = [];
let tested = 0;
for (const a in META) for (const [b, km] of META[a].sea) {
  if (km > MAX_KM || !feat[a] || !feat[b]) continue;
  const key = a < b ? a + "|" + b : b + "|" + a;
  if (seen.has(key)) continue; seen.add(key); tested++;
  const c = closest(a, b); if (!c) continue;
  const t = thirdLand(a, b, c.p);
  if (t.frac > SOGLIA) bad.push({ a, b, km, frac: t.frac, who: t.who });
}
bad.sort((x, y) => y.frac - x.frac);
console.log(`coppie via mare entro ${MAX_KM} km controllate: ${tested} · da togliere: ${bad.length}`);
for (const x of bad) console.log(`  ${META[x.a].n} – ${META[x.b].n} (${x.km} km): ${Math.round(x.frac * 100)}% sopra ${x.who.map((w) => (META[w] ? META[w].n : w)).join(", ")}`);
if (!process.argv.includes("--prova")) {
  const rm = new Set(bad.map((x) => x.a + "|" + x.b).concat(bad.map((x) => x.b + "|" + x.a)));
  for (const a in META) META[a].sea = META[a].sea.filter(([b]) => !rm.has(a + "|" + b));
  fs.writeFileSync(FILE, "window.GEO_DATA=" + JSON.stringify(DATA) + ";\n");
  console.log("js/data.js aggiornato");
}
