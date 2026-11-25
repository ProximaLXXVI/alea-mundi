// Prepara i dati del gioco: confini, vicini (terra + mare), superfici, popolazioni, bandiere.
// Uso: node build.js   (da dentro la cartella build). Output: ../js/data.js e ../js/flags.js
const fs = require("fs");
const path = require("path");
const d3 = require("d3-geo");
const { topology } = require("topojson-server");
const topo = require("topojson-client");
const simp = require("topojson-simplify");
const pc = require("polygon-clipping");
const REGIONI = require("./regioni");

const OUT = path.join(__dirname, "..", "js");
fs.mkdirSync(OUT, { recursive: true });
const read = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, f), "utf8"));
const R = 6371.0088;
const km2 = (g) => d3.geoArea(g) * R * R;

const src = read("ne10.geojson");
const adm1 = read("adm1.geojson");
const disp = read("disp10.geojson");

const EXCLUDE = new Set(["ATA", "KAS", "ATC", "HMD", "IOA", "ESB", "WSB", "USG", "CNM", "KAB", "UMI", "CSI", "PGA", "CLP", "BJN", "SER", "SCR", "BRI", "SPI", "BRT"]);
const NAME_FIX = {
  JEY: "Jersey", USA: "Stati Uniti", GBR: "Regno Unito", CZE: "Cechia",
  COD: "RD del Congo", COG: "Congo", CAF: "Rep. Centrafricana", DOM: "Rep. Dominicana",
  BIH: "Bosnia ed Erzegovina", PRK: "Corea del Nord", KOR: "Corea del Sud",
  ATF: "Terre australi francesi", SGS: "Georgia del Sud", IOT: "Terr. britannico Oceano Indiano",
  VAT: "Città del Vaticano", MKD: "Macedonia del Nord", SWZ: "Eswatini", TLS: "Timor Est",
  CIV: "Costa d'Avorio", FSM: "Micronesia", PSX: "Palestina", GIB: "Gibilterra",
};
const DE_FACTO = new Set(["SOL", "CYN", "KOS", "TWN", "SAH", "PSX"]);
const FLAG_FIX = { SOL: "x-somaliland", CYN: "x-cipronord" };

// ---------- 1. Paesi ----------
const polysOf = (g) => (g.type === "Polygon" ? [g.coordinates] : g.coordinates);
const bboxOf = (polys) => {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const p of polys) for (const [x, y] of p[0]) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  return [x0, y0, x1, y1];
};
const overlap = (a, b, pad = 0.2) => !(a[2] + pad < b[0] || b[2] + pad < a[0] || a[3] + pad < b[1] || b[3] + pad < a[1]);

// codici di Natural Earth già usati da una regione di build/regioni.js (Andrea 24/11: Musandam "MUS" copriva Mauritius)
const ID_FIX = { MUS: "MRI" };
const countries = {};
const sovHome = {};
for (const f of src.features) {
  const p = f.properties;
  if (EXCLUDE.has(p.ADM0_A3) || p.POP_EST < 1000) continue;
  const iso2 = (p.ISO_A2_EH && p.ISO_A2_EH !== "-99" ? p.ISO_A2_EH : "").toLowerCase();
  const dep = p.HOMEPART !== 1 || p.TYPE === "Dependency";
  const id = ID_FIX[p.ADM0_A3] || p.ADM0_A3;
  countries[id] = {
    id, polys: polysOf(f.geometry),
    props: {
      n: NAME_FIX[p.ADM0_A3] || p.NAME_IT || p.NAME, en: p.NAME_EN || p.NAME,
      f: FLAG_FIX[p.ADM0_A3] || iso2, pop: p.POP_EST, cont: p.CONTINENT, sub: p.SUBREGION,
      cat: DE_FACTO.has(p.ADM0_A3) ? "df" : dep ? "dep" : "", sovA3: p.SOV_A3,
    },
  };
  if (!dep && (!sovHome[p.SOV_A3] || sovHome[p.SOV_A3].pop < p.POP_EST)) sovHome[p.SOV_A3] = { id, pop: p.POP_EST };
}
// Niente terra senza padrone (Andrea 24/11: "non possiamo omettere nulla"; Baikonur era un punto vuoto nel Kazakistan).
// Le unità escluse sopra non diventano territori nuovi (la stagione in corso resta valida): vanno al paese che le
// circonda o che le amministra. Resta fuori solo l'Antartide. Non contano per i vicini (la partita non cambia).
const DENTRO = {
  KAB: "KAZ", USG: "CUB", ESB: "CYP", WSB: "CYP", CNM: "CYP", KAS: "IND", BRI: "BRA", SPI: "CHL", BRT: "EGY", VAT: "ITA",
  PCN: "GBR", SGS: "GBR", ATF: "FRA", CLP: "FRA", UMI: "USA", HMD: "AUS", IOA: "AUS", CSI: "AUS", ATC: "AUS",
  PGA: "VNM", SCR: "PHL", BJN: "COL", SER: "COL",
};
for (const f of src.features) {
  const p = f.properties;
  if (!(EXCLUDE.has(p.ADM0_A3) || p.POP_EST < 1000) || p.ADM0_A3 === "ATA") continue;
  const ospite = countries[DENTRO[p.ADM0_A3]];
  if (!ospite) throw new Error("Terra esclusa senza paese a cui darla: " + p.ADM0_A3 + " " + p.NAME);
  (ospite.extra = ospite.extra || []).push(...polysOf(f.geometry)); // si uniscono dopo il ritaglio delle regioni, solo sulla mappa
}
for (const c of Object.values(countries)) {
  const home = sovHome[c.props.sovA3];
  c.props.parent = c.props.cat === "dep" && home && home.id !== c.id ? home.id : null;
  delete c.props.sovA3;
}

// ---------- 2. Ritaglio regioni ----------
function geomForRegion(reg) {
  if (reg.disp) {
    const fs_ = disp.features.filter((f) => f.properties.NAME_IT === reg.disp);
    if (!fs_.length) throw new Error("Area contesa non trovata: " + reg.disp);
    return fs_.flatMap((f) => polysOf(f.geometry));
  }
  const fs_ = adm1.features.filter((f) => f.properties.adm0_a3 === reg.parent && reg.adm1.valori.includes(f.properties[reg.adm1.campo]));
  if (!fs_.length) throw new Error("Regioni non trovate per " + reg.n);
  return pc.union(...fs_.map((f) => polysOf(f.geometry)));
}
const polyKm2 = (p) => km2({ type: "Polygon", coordinates: rewindPolygon(p) });
const dropSlivers = (polys, min = 3) => polys.filter((p) => polyKm2(p) >= min);

for (const reg of REGIONI) {
  const t0 = Date.now();
  let rg = geomForRegion(reg);
  const rb = bboxOf(rg);
  const parents = [reg.parent, ...Object.keys(countries).filter((k) => k !== reg.parent)];
  let done = false;
  for (const pid of parents) {
    const par = countries[pid];
    if (!par || !overlap(bboxOf(par.polys), rb)) continue;
    const near = par.polys.filter((p) => overlap(bboxOf([p]), rb));
    const far = par.polys.filter((p) => !overlap(bboxOf([p]), rb));
    if (!near.length) continue;
    const inter = dropSlivers(pc.intersection(near, rg));
    const a = inter.reduce((s, p) => s + polyKm2(p), 0);
    if (a < 50 && pid === reg.parent) continue; // prova con un altro paese madre
    if (a < 50) continue;
    const rest = dropSlivers(pc.difference(near, rg));
    par.polys = [...far, ...rest];
    par.props.pop = Math.max(1000, par.props.pop - reg.pop);
    countries[reg.id] = { id: reg.id, polys: inter, props: { n: reg.n, en: reg.n, f: "r-" + reg.id, pop: reg.pop, cont: par.props.cont, sub: par.props.sub, cat: reg.cat, parent: pid } };
    console.log(`Regione ${reg.n} ← ${par.props.n}: ${Math.round(a)} km² (${Date.now() - t0} ms)`);
    done = true;
    break;
  }
  if (!done) console.log("!! Regione NON ritagliata:", reg.n);
}

// ---------- 3. Pulizia isolette, rewind, superfici ----------
function rewindPolygon(rings) {
  const a = d3.geoArea({ type: "Polygon", coordinates: rings });
  return a > 2 * Math.PI ? rings.map((r) => r.slice().reverse()) : rings;
}
// Andrea 24/11 ("non possiamo omettere nulla"): sulla mappa restano TUTTE le isole (prima sparivano quelle sotto i
// 40 km², 1375 in tutto, che sul globo restavano terra senza padrone). I vicini di terra e di mare invece si calcolano
// sulle sole isole di prima: con migliaia di isolette in più il campionamento delle coste perdeva collegamenti veri
// (Inghilterra–Francia) e la partita in corso cambiava regole senza motivo.
const features = [], featuresVicini = [];
for (const c of Object.values(countries)) {
  const vicini = c.polys.map(rewindPolygon);
  const vAree = vicini.map((p) => km2({ type: "Polygon", coordinates: p })), vTot = vAree.reduce((s, a) => s + a, 0), vMax = Math.max(...vAree), vMin = vTot < 5000 ? 0.3 : 40;
  const polys = c.extra ? pc.union(c.polys, c.extra).map(rewindPolygon) : vicini;
  c.props.area = Math.round(vTot); // superficie di gioco invariata
  features.push({ type: "Feature", id: c.id, properties: {}, geometry: { type: "MultiPolygon", coordinates: polys } });
  featuresVicini.push({ type: "Feature", id: c.id, properties: {}, geometry: { type: "MultiPolygon", coordinates: vicini.filter((p, i) => vAree[i] >= vMin || vAree[i] === vMax) } });
}
console.log("Paesi totali:", features.length);

// ---------- 4. Topologia, vicini di terra, semplificazione ----------
function semplifica(fs_, etichetta, salvaIsole) {
  let t = topology({ countries: { type: "FeatureCollection", features: fs_ } }, 1e5);
  const geoms = t.objects.countries.geometries;
  const nb = topo.neighbors(geoms);
  const land = {};
  geoms.forEach((g, i) => (land[g.id] = nb[i].map((j) => geoms[j].id).filter((x) => x !== g.id)));
  t = simp.presimplify(t);
  // le isole piccole non devono ridursi a una linea senza area (Malta, Grenada, Mauritius sparivano dal disegno):
  // ogni anello chiuso (isola intera) tiene sempre i suoi 4 punti più importanti, ogni tratto di confine 2
  if (salvaIsole) for (const arc of t.arcs) {
    const anello = arc[0][0] === arc[arc.length - 1][0] && arc[0][1] === arc[arc.length - 1][1];
    const idx = arc.map((p, i) => i).filter((i) => i > 0 && i < arc.length - 1).sort((a, b) => arc[b][2] - arc[a][2]).slice(0, anello ? 4 : 2);
    for (const i of idx) arc[i][2] = Infinity;
  }
  let tMap, size;
  for (const q of [0.3, 0.25, 0.2, 0.17, 0.14, 0.12, 0.1, 0.08, 0.06, 0.05, 0.04]) {
    tMap = simp.simplify(t, simp.quantile(t, q));
    size = JSON.stringify(tMap).length;
    if (size < 1400000) break;
  }
  // un atollo ridotto a pochi punti può girarsi al contrario e "coprire" tutto il globo: l'anello si raddrizza
  if (salvaIsole) {
    let girati = 0;
    for (const g of tMap.objects.countries.geometries) {
      const polys = g.type === "Polygon" ? [g.arcs] : g.type === "MultiPolygon" ? g.arcs : [];
      for (const poly of polys) {
        const anello = topo.feature(tMap, { type: "Polygon", arcs: [poly[0]] }).geometry;
        if (d3.geoArea(anello) > 2 * Math.PI) { poly[0] = poly[0].slice().reverse().map((a) => ~a); girati++; }
      }
    }
    if (girati) console.log("Anelli raddrizzati:", girati);
  }
  console.log(`Semplificazione (${etichetta}):`, (size / 1024).toFixed(0), "KB");
  return { tMap, land };
}
const { land, tMap: tVicini } = semplifica(featuresVicini, "vicini");
const { tMap } = semplifica(features, "mappa", true);

// ---------- 5. Distanze via mare ----------
// Solo punti di COSTA: archi del bordo esterno della terraferma unita (niente confini di terra, fessure o laghi).
// Così la distanza "via mare" è davvero da costa a costa (Romania–Croazia non risultano più vicine).
const tq = tVicini.transform;
const decodeArc = (a) => {
  if (!tq) return a;
  let x = 0, y = 0;
  return a.map(([dx, dy]) => { x += dx; y += dy; return [x * tq.scale[0] + tq.translate[0], y * tq.scale[1] + tq.translate[1]]; });
};
const extArcs = new Set();
for (const poly of topo.mergeArcs(tVicini, tVicini.objects.countries.geometries).arcs) for (const a of poly[0]) extArcs.add(a < 0 ? ~a : a);
const walkArcs = (a, fn) => (Array.isArray(a) ? a.forEach((x) => walkArcs(x, fn)) : fn(a < 0 ? ~a : a));
const pts = {}, bb = {};
for (const g of tVicini.objects.countries.geometries) {
  const list = [], seen = new Set();
  walkArcs(g.arcs || [], (i) => { if (!extArcs.has(i) || seen.has(i)) return; seen.add(i); for (const p of decodeArc(tVicini.arcs[i])) list.push(p); });
  if (!list.length) continue; // paese senza sbocco al mare: nessun collegamento via mare
  const step = Math.max(1, Math.floor(list.length / 350));
  pts[g.id] = list.filter((_, i) => i % step === 0);
  bb[g.id] = bboxOf([[pts[g.id]]]);
}
console.log("Paesi con costa:", Object.keys(pts).length);
const ids = Object.keys(pts);
const MAX_KM = 1500, padDeg = MAX_KM / 111;
const sea = Object.fromEntries(ids.map((id) => [id, []]));
for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
  const a = ids[i], b = ids[j];
  if (land[a].includes(b)) continue;
  const A = bb[a], B = bb[b];
  if (A[1] - padDeg > B[3] || B[1] - padDeg > A[3]) continue;
  if (A[2] - A[0] < 180 && B[2] - B[0] < 180) {
    const dx = Math.min(...[0, 360, -360].map((s) => Math.max(0, A[0] + s - B[2], B[0] - (A[2] + s))));
    const lat = Math.min(85, Math.max(Math.abs(A[1]), Math.abs(A[3]), Math.abs(B[1]), Math.abs(B[3])));
    if (dx * Math.max(0.15, Math.cos((lat * Math.PI) / 180)) > padDeg) continue;
  }
  let best = Infinity;
  for (const p of pts[a]) for (const q of pts[b]) { const d = d3.geoDistance(p, q); if (d < best) best = d; }
  const k = Math.round(best * R);
  if (k <= MAX_KM) { sea[a].push([b, k]); sea[b].push([a, k]); }
}
for (const id of ids) {
  if (land[id].length || sea[id].length) continue;
  let best = null;
  for (const o of ids) {
    if (o === id) continue;
    let m = Infinity;
    for (const p of pts[id]) for (const q of pts[o]) m = Math.min(m, d3.geoDistance(p, q));
    if (!best || m < best[1]) best = [o, m];
  }
  const k = Math.round(best[1] * R);
  sea[id].push([best[0], k]); sea[best[0]].push([id, k]);
  console.log("Isola remota:", id, "->", best[0], k, "km");
}
for (const id of ids) sea[id].sort((x, y) => x[1] - y[1]);

const meta = {};
for (const c of Object.values(countries)) meta[c.id] = { ...c.props, land: land[c.id], sea: sea[c.id] || [] };
const json = JSON.stringify({ topology: tMap, meta });
// topologia dei vicini (senza le isolette aggiunte): mare-filtro.js la usa per non cambiare i collegamenti di gioco
fs.writeFileSync(path.join(__dirname, "vicini-topo.json"), JSON.stringify(tVicini));
fs.writeFileSync(path.join(OUT, "data.js"), "window.GEO_DATA=" + json + ";\n");
console.log("data.js:", (json.length / 1024).toFixed(0), "KB");

// ---------- 6. Bandiere ----------
(async () => {
  const UA = { "User-Agent": "AleaMundi-build/1.0 (local hobby game)" };
  const flags = {};
  const custom = {
    "x-somaliland": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480"><path fill="#008d3a" d="M0 0h640v160H0z"/><path fill="#fff" d="M0 160h640v160H0z"/><path fill="#da2128" d="M0 320h640v160H0z"/><path fill="#000" d="m320 186 17 52h55l-44 32 17 52-45-32-44 32 17-52-44-32h54z"/></svg>`,
    "x-cipronord": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480"><path fill="#fff" d="M0 0h640v480H0z"/><path fill="#e30a17" d="M0 48h640v48H0zM0 384h640v48H0z"/><circle cx="290" cy="240" r="80" fill="#e30a17"/><circle cx="310" cy="240" r="64" fill="#fff"/><path fill="#e30a17" d="m345 240 72-24-44 61V203l44 61z"/></svg>`,
  };
  const toUri = (svg) => "data:image/svg+xml;base64," + Buffer.from(svg).toString("base64");
  for (const [k, v] of Object.entries(custom)) flags[k] = toUri(v);
  const FI = "https://cdn.jsdelivr.net/gh/lipis/flag-icons@7.2.3/flags/4x3/";
  const CACHE = path.join(__dirname, "flagcache");
  fs.mkdirSync(CACHE, { recursive: true });
  async function get(code) {
    const cf = path.join(CACHE, code.replace(/[^a-z0-9_.-]/gi, "_") + ".svg");
    if (fs.existsSync(cf)) return fs.readFileSync(cf, "utf8");
    const s = await download(code);
    if (s) fs.writeFileSync(cf, s);
    return s;
  }
  async function download(code) {
    const url = code.startsWith("wiki:") ? "https://commons.wikimedia.org/wiki/Special:FilePath/" + encodeURIComponent(code.slice(5)) : FI + code + ".svg";
    for (let tries = 0; tries < 4; tries++) {
      const res = await fetch(url, { headers: UA, redirect: "follow" });
      if (res.ok) { const s = await res.text(); if (s.includes("<svg")) return s; console.log("  non SVG:", code); return null; }
      if (res.status === 404) { console.log("  404:", code); return null; }
      console.log("  HTTP", res.status, code, "riprovo");
      await new Promise((r) => setTimeout(r, 4000 * (tries + 1)));
    }
    return null;
  }
  const jobs = [...new Set(Object.values(countries).map((c) => c.props.f).filter((c) => c && !c.startsWith("x-") && !c.startsWith("r-")))].map((c) => ({ key: c, alts: [c] }));
  for (const reg of REGIONI) if (countries[reg.id]) jobs.push({ key: "r-" + reg.id, alts: reg.flag });
  const missing = [];
  const conc = (j) => (j.alts.some((a) => a.startsWith("wiki:")) ? 1 : 8);
  for (let i = 0; i < jobs.length; i += conc(jobs[i])) {
    await Promise.all(jobs.slice(i, i + conc(jobs[i])).map(async (j) => {
      for (const alt of j.alts) { const s = await get(alt); if (s) { flags[j.key] = toUri(s); return; } }
      missing.push(j.key);
    }));
  }
  const fj = JSON.stringify(flags);
  fs.writeFileSync(path.join(OUT, "flags.js"), "window.FLAG_DATA=" + fj + ";\n");
  console.log("flags.js:", (fj.length / 1024).toFixed(0), "KB · bandiere:", Object.keys(flags).length, "· mancanti:", missing.join(",") || "nessuna");
})();
