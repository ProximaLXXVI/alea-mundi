// Rasterizza i territori (GeoJSON in lon/lat) su una griglia regolare: 1 = terra.
// Scansione per righe con regola pari/dispari per ogni territorio (i buchi, come il Lesotho dentro il Sudafrica,
// restano del territorio che li riempie). Veloce anche con le coste dettagliate di Natural Earth 10m.
function raster(features, res, latN, latS) {
  const W = Math.round(360 / res), H = Math.round((latN - latS) / res);
  const grid = new Uint8Array(W * H);
  for (const f of features) {
    const g = f.geometry;
    if (!g) continue;
    const polys = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
    const rows = new Map(); // riga → incroci in x (indice di colonna fratto)
    for (const poly of polys) for (const ring of poly) {
      for (let i = 0; i < ring.length - 1; i++) {
        let [x1, y1] = ring[i], [x2, y2] = ring[i + 1];
        if (Math.abs(x2 - x1) > 180) continue; // lato che attraversa l'antimeridiano: i dati sono già tagliati a ±180
        // riga j ha centro a lat = latN - (j + 0.5) * res
        const ja = Math.ceil((latN - Math.max(y1, y2)) / res - 0.5), jb = Math.floor((latN - Math.min(y1, y2)) / res - 0.5);
        for (let j = Math.max(0, ja); j <= Math.min(H - 1, jb); j++) {
          const yc = latN - (j + 0.5) * res;
          if ((y1 > yc) === (y2 > yc)) continue;
          const x = x1 + ((yc - y1) / (y2 - y1)) * (x2 - x1);
          let r = rows.get(j); if (!r) rows.set(j, (r = [])); r.push((x + 180) / res - 0.5);
        }
      }
    }
    for (const [j, xs] of rows) {
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const a = Math.ceil(xs[k]), b = Math.floor(xs[k + 1]);
        for (let i = Math.max(0, a); i <= Math.min(W - 1, b); i++) grid[j * W + i] = 1;
      }
    }
  }
  return grid;
}
module.exports = { raster };
