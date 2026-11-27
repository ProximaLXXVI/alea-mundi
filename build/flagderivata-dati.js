// Rigenera il pacchetto canonico usato anche dall’app aperta come file locale.
// Uso: node build/flagderivata-dati.js [--check]
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.join(__dirname, "..");
const target = path.join(root, "js", "flagderivata-dati.js");
const readSvg = (file) => fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n").trim();
const meta = vm.runInNewContext(
  fs.readFileSync(path.join(root, "js", "data.js"), "utf8") + "\nwindow.GEO_DATA.meta",
  { window: {} },
);
const files = { ...require("./flags-storiche/fonti.json"), ...require("./flags-navali/fonti.json") };
const used = [...Object.keys(files).filter((key) => !key.endsWith("-stato")), "out-flags/h-AUT", "out-flags/h-RUS"].sort();
const fonti = Object.fromEntries(used.map((key) => [
  key, readSvg(path.join(__dirname, key + ".svg")),
]));
const byFlag = new Map();
const bandiere = {};
for (const id of Object.keys(meta).sort()) {
  const key = meta[id].f;
  if (!key) continue;
  if (!byFlag.has(key)) {
    const name = path.join(__dirname, "out-flags", key);
    if (fs.existsSync(name + ".svg")) byFlag.set(key, readSvg(name + ".svg"));
    else if (fs.existsSync(name + ".png")) byFlag.set(key, "data:image/png;base64," + fs.readFileSync(name + ".png").toString("base64"));
    else byFlag.set(key, null);
  }
  // I metadati puntano alla stessa insegna quando più regioni hanno un solo vessillo.
  if (byFlag.get(key)) bandiere[id] = key;
}
const dump = (entries) => "{\n" + Object.entries(entries).map(
  ([key, value]) => "  " + JSON.stringify(key) + ": " + JSON.stringify(value),
).join(",\n") + "\n}";
const pack = "// Generato da build/flagderivata-dati.js.\nwindow.GD_FLAGDERIVATA_DATI = {\n"
  + "bandiere: " + dump(bandiere) + ",\n"
  + "originali: " + dump(Object.fromEntries([...byFlag].filter(([, v]) => v))) + ",\n"
  + "fonti: " + dump(fonti) + "\n};\n";
if (process.argv.includes("--check")) {
  if (!fs.existsSync(target) || fs.readFileSync(target, "utf8").replace(/\r\n/g, "\n") !== pack) {
    throw new Error("Pacchetto bandiere da rigenerare con node build/flagderivata-dati.js");
  }
} else fs.writeFileSync(target, pack, "utf8");
console.log(`${Object.keys(bandiere).length} fondatori · ${used.length} fonti SVG · ${Math.round(Buffer.byteLength(pack) / 1024)} KB`);
