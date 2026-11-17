// Prepara Armoria (Azgaar, https://github.com/Azgaar/armoria-api, codice MIT; figure CC0 o CC BY-NC-SA 3.0 da WappenWiki)
// per il browser: js/armoria.js (motore: forme degli scudi, divisioni, pezze, disegno) e js/armoria-charges.js (le 338 figure).
// Uso: node armoria-bundle.js  (serve la cartella build/armoria-api, da `git clone https://github.com/Azgaar/armoria-api`)
const fs = require("fs"), path = require("path");
const SRC = path.join(__dirname, "armoria-api");
const rd = (f) => fs.readFileSync(path.join(SRC, f), "utf8").replace(/\r\n/g, "\n");

// --- motore ---
let renderer = rd("app/renderer.js")
  .replace('const HTMLParser = require("node-html-parser");', "")
  .replace('const fs = require("fs");', "")
  .replace("async function draw(", "function draw(")
  .replace("const loadedCharges = await getCharges(", "const loadedCharges = getCharges(")
  .replace(/logCOAdetails\(coa, shield, division, ordinaries, charges\);/, "");
// figure: dal pacchetto js/armoria-charges.js invece che dal disco
renderer = renderer.replace(/async function getCharges\([\s\S]*?\n}\n\nasync function fetchCharge\([\s\S]*?\n}\n/, `function getCharges(coa, id, shieldPath) {
  let charges = coa.charges ? coa.charges.map(charge => charge.charge) : [];
  if (semy(coa.t1)) charges.push(semy(coa.t1));
  if (semy(coa.division && coa.division.t)) charges.push(semy(coa.division.t));
  return [...new Set(charges)].map(charge => {
    if (charge.slice(0, 12) === "inescutcheon") {
      const p = charge.length > 12 ? shieldPaths[charge.slice(12, 13).toLowerCase() + charge.slice(13)] : shieldPath;
      return \`<g id="\${charge}_\${id}"><path transform="translate(66 66) scale(.34)" d="\${p}"/></g>\`;
    }
    const g = (window.ARMORIA_CHARGES || {})[charge];
    return g ? g.replace('id="@"', \`id="\${charge}_\${id}"\`) : "";
  }).join("");
}
`);
if (/fetchCharge|HTMLParser|await /.test(renderer)) throw new Error("conversione del motore non riuscita");
const mod = (name, code) => `  M[${JSON.stringify(name)}] = (function () { const module = { exports: {} }; const exports = module.exports;\n${code}\n  return module.exports; })();\n`;
const bundle = `// Armoria (c) 2021 Azgaar (Maxim Haniyeu) — codice MIT: https://github.com/Azgaar/armoria-api
// Adattato per Alea Mundi da build/armoria-bundle.js: disegno degli stemmi araldici in SVG, senza rete.
(function () {
  const M = {};
  const require = (n) => M[n.replace(/^\\.\\/(app\\/)?/, "./")];
${mod("./dataModel", rd("app/dataModel.js"))}${mod("./templates", rd("app/templates.js"))}${mod("./renderer", renderer)}
  window.ARMORIA = { draw: M["./renderer"], data: M["./dataModel"], templates: M["./templates"] };
})();
`;
fs.writeFileSync(path.join(__dirname, "..", "js", "armoria.js"), bundle);

// --- figure ---
const dir = path.join(SRC, "public", "charges");
const out = {};
let lic = { cc0: 0, nc: 0 };
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".svg"))) {
  const name = f.slice(0, -4), t = fs.readFileSync(path.join(dir, f), "utf8");
  const i = t.indexOf("<g"), j = t.lastIndexOf("</g>");
  if (i < 0 || j < 0) continue;
  let g = t.slice(i, j + 4).replace(/\s*\n\s*/g, " ");
  g = g.replace(/^<g( [^>]*)?>/, (m) => (/ id="[^"]*"/.test(m) ? m.replace(/ id="[^"]*"/, ' id="@"') : m.replace("<g", '<g id="@"')));
  out[name] = g;
  if (/by-nc/.test(t)) lic.nc++; else lic.cc0++;
}
fs.writeFileSync(path.join(__dirname, "..", "js", "armoria-charges.js"), "// Figure araldiche di Armoria (Azgaar): CC0 le semplici, CC BY-NC-SA 3.0 (WappenWiki) le complesse. Solo uso non commerciale.\nwindow.ARMORIA_CHARGES = " + JSON.stringify(out) + ";\n");
console.log("motore KB:", Math.round(bundle.length / 1024), "| figure:", Object.keys(out).length, JSON.stringify(lic), "| KB:", Math.round(JSON.stringify(out).length / 1024));
