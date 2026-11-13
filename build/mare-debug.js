// Diagnosi della griglia del mare: node build/mare-debug.js lon lat [raggio]  → celle vicine con punto d'acqua e passi
global.window = {};
require("../js/mare.js");
const zlib = require("zlib"), G = window.GD_MARE_GRID, N = G.w * G.h;
const buf = Buffer.from(G.d, "base64");
const [lon, lat, r = 2] = process.argv.slice(2).map(Number);
const x0 = Math.floor((lon + 180) / G.res), y0 = Math.floor((G.latN - lat) / G.res);
for (let dy = -r; dy <= r; dy++) {
  let row = "";
  for (let dx = -r; dx <= r; dx++) {
    const c = (y0 + dy) * G.w + x0 + dx, rep = buf[c], m = buf[N + c];
    row += rep === 255 ? "  ####  " : ` ${((m & 15).toString(2)).padStart(4, "0")}${m & 16 ? "f" : " "}  `;
  }
  console.log((G.latN - (y0 + dy + 0.5) * G.res).toFixed(2).padStart(7) + row);
}
console.log("colonne da lon " + (-180 + (x0 - r + 0.5) * G.res) + "; bit passi = SO S SE E");
