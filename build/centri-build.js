// Centri geografici (lon, lat) dei territori, dal poligono più grande: servono al motore per le distanze delle tratte
// commerciali (js/economia.js), anche sul server dove la mappa non c'è.
// Uso: node build/centri-build.js  -> js/centri.js (da rilanciare se cambia js/data.js)
const fs = require("fs"), path = require("path"), vm = require("vm");
const d3 = require("d3-geo"), topojson = require("topojson-client");
const JS = path.join(__dirname, "..", "js");
const ctx = { window: {} }; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(JS, "data.js"), "utf8"), ctx);
const topo = ctx.window.GEO_DATA.topology;
const out = {};
for (const f of topojson.feature(topo, topo.objects.countries).features) {
  const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
  let best = null, ba = -1;
  for (const pc of polys) { const g = { type: "Polygon", coordinates: pc }, a = d3.geoArea(g); if (a < 2 * Math.PI && a > ba) { ba = a; best = g; } }
  if (!best) continue;
  const c = d3.geoCentroid(best);
  out[f.id] = [Math.round(c[0] * 10) / 10, Math.round(c[1] * 10) / 10];
}
fs.writeFileSync(path.join(JS, "centri.js"), "// generato da build/centri-build.js: centro (lon, lat) del poligono più grande di ogni territorio\nwindow.GD_CENTRI=" + JSON.stringify(out) + ";\n");
console.log("centri:", Object.keys(out).length, "· ITA", out.ITA, "· BRA", out.BRA, "· USA", out.USA, "· RUS", out.RUS);
