const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { caricaMotore } = require("../server/motore");

const base = path.join(__dirname, "..");
const ctx = vm.createContext({});
ctx.window = ctx;
for (const file of ["js/data.js", "js/flagcolors.js", "js/flagmovimento.js", "web/js/en.js"]) {
  vm.runInContext(fs.readFileSync(path.join(base, file), "utf8"), ctx, { filename: file });
}
const G = caricaMotore(), FM = ctx.GD.flagMovimento, EN = ctx.GD_EN;
const { meta } = ctx.GEO_DATA;
const casi = [
  ["CHN", "C", "N", "Passaggio al governo nazionalista"],
  ["ITA", "R", "N", "Movimento nazionalista radicale"],
  ["JPN", "M", "N", "Movimento nazionalista radicale"],
  ["BRA", "R", "G", "Giunta militare"],
  ["GBR", "M", "G", "Giunta militare"],
  ["IDN", "R", "G", "Comitato militare"],
  ["BGD", "R", "D", "Movimento nazionalista"],
  ["BOL", "R", "D", "Movimento nazionalista"],
  ["PER", "R", "Y", "Direttorio rivoluzionario"],
  ["MEX", "R", "Y", "Direttorio rivoluzionario"],
  ["FRA", "R", "C", "Rivoluzione popolare"],
  ["IDN", "R", "I", "Movimento religioso"],
  ["EGY", "R", "L", "Movimento del califfato"],
  ["JOR", "A", "E", "Movimento dell’emirato"],
  ["ESP", "R", "T", "Movimento teocratico"],
  ["BRA", "D", "N", "Movimento radicale", true],
  ["ARG", "D", "N", "Movimento radicale", true],
];

function ricarica() {
  G.state = JSON.parse(JSON.stringify(G.state));
  G.buildAdj();
}
function dati(src) {
  if (src.startsWith("data:")) return src;
  const file = path.join(__dirname, "out-flags", path.basename(src));
  return "data:image/" + (file.endsWith(".svg") ? "svg+xml" : "png") + ";base64," + fs.readFileSync(file).toString("base64");
}

const prove = casi.map(([id, primaGov, faseGov, movimento, speciale]) => {
  G.newGame("storia");
  if (G.gov(id) !== primaGov) G.regimeChange(id, primaGov);
  const prima = G.flagSrc(id);
  if (speciale) {
    const p = G.pol(id);
    p.ideo = "naz"; p.stab = 0;
    const prob = G.POT.NS_P;
    G.POT.NS_P = 1;
    const territori = [id, ...Object.keys(meta).filter(x => x !== id).slice(0, 3)];
    for (const t of territori) G.state.owner[t] = id;
    G.buildAdj();
    const eventi = [];
    try { G.rollNs(eventi, new Set(), { [id]: territori }); } finally { G.POT.NS_P = prob; }
    assert.equal(eventi.length, 1, movimento);
    assert.ok(G.isNs(id));
    assert.equal(G.insegnaMovimento(id).tipo, "ns");
    assert.notEqual(EN.t(eventi[0].text), eventi[0].text);
  } else {
    G.regimeChange(id, faseGov);
    assert.equal(G.insegnaMovimento(id).tipo, id === "CHN" ? "base" : FM.tipo(faseGov));
  }
  assert.equal(G.gov(id), faseGov);
  const durante = G.flagSrc(id);
  assert.notEqual(durante, prima, id + " " + movimento);
  const svg = durante.startsWith("data:") ? decodeURIComponent(durante.split(",").slice(1).join(",")) : "";
  assert.doesNotMatch(svg, /<(text|script|foreignObject)\b/i);
  if (["C", "Y"].includes(faseGov)) assert.match(svg, /#b62238.*#171719|#171719.*#b62238/);
  if (faseGov === "G") assert.match(svg, /<image\b/, id + " conserva la bandiera nazionale");
  if (["E", "I", "L", "T"].includes(faseGov)) assert.match(svg, /#17684c.*#fff4df|#fff4df.*#17684c/);
  const inserita = G.state.chron.findLast(c => c.k === "bandiera" && c.o === id);
  assert.ok(inserita, id + " dispaccio di adozione");
  assert.notEqual(EN.t(inserita.t), inserita.t);
  ricarica();
  assert.equal(G.flagSrc(id), durante, id + " ricetta serializzata");

  G.regimeChange(id, primaGov);
  ricarica();
  const dopo = G.flagSrc(id);
  assert.equal(dopo, prima, id + " ripristino esatto");
  assert.equal(G.gov(id), primaGov);
  assert.ok(!G.isNs(id));
  assert.ok(G.state.chron.some(c => c.k === "bandiera" && c.o === id && c.t.includes("ripristinata")));
  return { id, movimento, primaGov, faseGov, prima: dati(prima), durante: dati(durante), dopo: dati(dopo) };
});
assert.notEqual(prove[1].durante, prove[2].durante);
assert.notEqual(prove.at(-1).durante, prove.at(-2).durante);
assert.match(prove[0].durante, /^data:image\/svg\+xml/);
assert.equal(prove[0].durante, dati(G.fonteInsegna("=TWN")));
assert.equal(new Set(Object.keys(meta).map(id => FM.disegna(id, "ns"))).size, Object.keys(meta).length);

G.newGame("storia");
G.regimeChange("ESP", "R");
assert.equal(G.insegnaMovimento("ESP").tipo, "civile");
assert.doesNotMatch(decodeURIComponent(G.flagSrc("ESP")), /<image\b|<text\b/);
G.regimeChange("AFG", "R");
assert.equal(G.insegnaMovimento("AFG").tipo, "civile");
assert.doesNotMatch(decodeURIComponent(G.flagSrc("AFG")), /<image\b|<text\b/);
const ribelle = G.rebelNation("civil", "MAR", "isl");
assert.equal(G.insegnaMovimento(ribelle).tipo, "religioso");
assert.doesNotMatch(decodeURIComponent(G.flagSrc(ribelle)), /<text\b/);
G.state.nations.BRN = { n: "Stato corporativo del Brunei", home: "BRN", gov: "N", kind: "coup", flag: "=BRN" };
assert.equal(G.insegnaMovimento("BRN").tipo, "naz");
assert.notEqual(G.flagSrc("BRN"), G.fonteInsegna("=BRN"));

function scriviGalleria(file) {
  const esc = s => String(s).replace(/[&"<>]/g, c => ({ "&": "&amp;", '"': "&quot;", "<": "&lt;", ">": "&gt;" })[c]);
  const figura = (etichetta, src) => '<figure><img src="' + esc(src) + '" alt="' + esc(etichetta) + '"><figcaption>' + esc(etichetta) +
    '<img class="mini" src="' + esc(src) + '" alt="Miniatura 36 × 24"></figcaption></figure>';
  const schede = prove.map(p => '<article><h2>' + esc(meta[p.id].n) + '</h2><p>' + esc(p.movimento) + '</p><div class="sequenza">' +
    figura("Prima", p.prima) + figura("Durante", p.durante) + figura("Dopo", p.dopo) + '</div></article>').join("");
  const html = '<!doctype html><html lang="it"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>Bandiere dei movimenti · Alea Mundi</title><style>' +
    'body{background:#121721;color:#f4ead7;font:16px/1.5 system-ui;margin:auto;max-width:1180px;padding:24px}h1,h2{font-family:Georgia,serif;margin:0}p{color:#c8c0b3;margin:.35rem 0 1rem}article{padding:16px;margin:12px 0;background:#1f2633;border:1px solid #444d5e;border-radius:10px}.sequenza{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}figure{margin:0}img{width:100%;aspect-ratio:3/2;object-fit:contain;display:block;background:#10141d}figcaption{margin-top:5px;font-size:.81rem}.mini{width:36px;height:24px;margin-top:3px}</style>' +
    '<h1>Bandiere dei movimenti</h1><p>Alea Mundi · Governo precedente, movimento al potere e ripristino.</p>' + schede;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
}
if (process.argv[2]) scriviGalleria(path.resolve(process.argv[2]));
console.log(prove.length + " transizioni e ripristini dopo ricarica, " + Object.keys(meta).length + " insegne radicali distinte.");
