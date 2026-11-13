// Prova di compressione bandiere: SVG ripuliti con svgo (precisione ridotta). Non tocca js/flags.js.
// Uso: node flags-slim.js  -> scrive out-flags/<chiave>.svg e stampa i totali
const fs = require("fs"), path = require("path");
const { optimize } = require("svgo");
const src = fs.readFileSync(path.join(__dirname, "..", "js", "flags.js"), "utf8");
const F = JSON.parse(src.slice(src.indexOf("=") + 1, src.lastIndexOf(";")));
const OUT = path.join(__dirname, "out-flags");
const FINE = new Set(["r-CAB"]); // coordinate piccole: con precisione 1 si rovinano (verificato con flags-compare.js)
let before = 0, after = 0; const big = [];
for (const [k, v] of Object.entries(F)) {
  const [head, b64] = v.split(",");
  const buf = Buffer.from(b64, "base64"); before += buf.length;
  if (!head.includes("svg")) { fs.writeFileSync(path.join(OUT, k + ".png"), buf); after += buf.length; continue; }
  let out;
  try { out = optimize(buf.toString("utf8"), { multipass: true, floatPrecision: FINE.has(k) ? 3 : 1, plugins: [{ name: "preset-default", params: { overrides: { removeViewBox: false } } }] }).data; }
  catch (e) { out = buf.toString("utf8"); }
  fs.writeFileSync(path.join(OUT, k + ".svg"), out); after += out.length;
  big.push([out.length, k]);
}
big.sort((a, b) => b[0] - a[0]);
console.log("prima:", (before / 1048576).toFixed(1) + "MB (senza base64)", "dopo:", (after / 1048576).toFixed(1) + "MB");
console.log(big.slice(0, 10).map((b) => b[1] + " " + (b[0] / 1024 | 0) + "KB").join(" · "));
