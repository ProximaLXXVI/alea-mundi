// node build/test-identita.js [galleria.html]
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const { createHash } = require("node:crypto");
const { caricaMotore } = require("../server/motore");
const { bandiereEpisodio } = require("../server/bandiere");
const patch = require("../server/patch");

const root = path.join(__dirname, "..");
const assets = path.join(__dirname, "out-flags");
const files = fs.readdirSync(assets).filter((f) => /\.(png|svg)$/.test(f));
const flags = Object.fromEntries(files.map((file) => {
  const ext = path.extname(file), buf = fs.readFileSync(path.join(assets, file));
  const uri = ext === ".svg" ? "data:image/svg+xml;utf8," + encodeURIComponent(buf.toString("utf8")) :
    "data:image/png;base64," + buf.toString("base64");
  return [path.basename(file, ext), uri];
}));
const ctx = { FLAG_DATA: flags };
ctx.window = ctx;
vm.createContext(ctx);
for (const f of ["js/data.js", "js/flagcolors.js", "js/emblems.js", "js/armoria-charges.js", "js/armoria-bbox.js", "js/flagcomp.js", "web/js/en.js"]) {
  vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), ctx, { filename: f });
  if (f === "js/data.js") ctx.GD = { META: ctx.GEO_DATA.meta };
}
const META = ctx.GD.META, FC = ctx.GD.flagComp, G = caricaMotore();
const original = {};
const examples = new Map(), samples = new Map(), layouts = new Map();
const record = (id, label, set = samples) => {
  assert.ok(G.composesFlag(id), label || G.name(id));
  const name = G.name(id), info = G.compInfo(id);
  const key = G.compKey(name, info), recipe = FC.recipe(name, info), uri = FC.render(recipe);
  assert.ok(info.members.length, name);
  assert.ok(!/(undefined|NaN)/.test(decodeURIComponent(uri)), name);
  assert.equal(FC.render(FC.recipe(name, info)), uri);
  if (!set.has(key)) {
    set.set(key, { name, label, uri, info, recipe });
    if (set === samples) layouts.set(recipe.comp, 1 + (layouts.get(recipe.comp) || 0));
  }
  return { name, key, uri, recipe };
};
const assign = (o, values = {}) => {
  G.newGame();
  G.state.nations[o] = { home: o, ...values };
  return G.state.nations[o];
};

const savedRandom = Math.random;
let seed = 0x537c6e87;
Math.random = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};
try {
  G.newGame();
  for (const id in META) {
    original[id] = G.flagSrc(id);
    assert.ok(original[id], id);
    if (flags[META[id].f]) assert.ok(original[id].endsWith("/" + META[id].f + (flags[META[id].f].startsWith("data:image/png") ? ".png" : ".svg")), id);
    assert.equal(G.composesFlag(id), false);
  }

  assert.equal(G.religion("DNK"), "lutheran");
  assert.equal(G.religion("BTN"), "buddhist");
  assert.equal(G.religion("ITA"), "unspecified");
  const united = assign("N1", { home: "GHA", n: "Stati Uniti d'Africa", gov: "F", fed: true, flag: "b-af" });
  united.parts = [{ o: "GHA", ids: ["GHA"] }, { o: "NGA", ids: ["NGA"] }, { o: "KEN", ids: ["KEN"] }];
  for (const id of ["GHA", "NGA", "KEN"]) G.state.owner[id] = "N1";
  const africa = record("N1", "Insegna panafricana", examples);
  assert.equal(africa.recipe.comp, 48);
  assert.equal(G.religion("N1"), "plural");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "alea-identita-"));
  try {
    const mapping = bandiereEpisodio(G, patch, { inizio: G.state, passi: [] }, dir);
    const asset = fs.readFileSync(path.join(dir, mapping[africa.key]), "utf8");
    assert.equal(asset, decodeURIComponent(africa.uri.split(",")[1]));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }

  assign("GBR", { n: "Impero Britannico", rule: "c:brit", gov: "M" });
  for (const id of ["IND", "CAN", "AUS", "NZL"]) G.state.owner[id] = "GBR";
  G.pol("GBR").ideo = "con";
  G.updateTitle("GBR", "init");
  const brit = record("GBR", "Cantone britannico e leone dinastico", examples);
  assert.equal(brit.recipe.comp, 47);
  assert.notEqual(brit.uri, africa.uri);
  G.state.owner.USA = "GBR";
  G.updateTitle("GBR", "init");
  assert.equal(record("GBR", "Identità stabile dopo una conquista", examples).uri, brit.uri);
  assert.equal(G.flagSrc("ITA"), original.ITA);
  G.custom.GBR = { flag: "data:image/png;base64,dGVzdA==" };
  assert.equal(G.flagSrc("GBR"), G.custom.GBR.flag);
  delete G.custom.GBR;

  const area = (ids, founder) => G.identityArea(ids, founder);
  assert.equal(area(["ETH", "ERI", "DJI", "SOM"], "ETH"), "del Corno d'Africa");
  assert.equal(area(["GHA", "BEN", "TGO", "CIV", "GIN"], "GHA"), null);
  const allAfrica = Object.keys(META).filter((t) => META[t].cont === "Africa" && !META[t].parent);
  assert.equal(area(allAfrica, "GHA"), "d'Africa");
  assert.equal(area(["SYR", "LBN", "JOR", "ISR"], "SYR"), "del Levante");

  G.newGame();
  G.state.owner.SVK = "CZE";
  G.updateTitle("CZE", "init");
  assert.equal(G.name("CZE"), "Cecoslovacchia");
  assert.equal(G.flagSrc("CZE"), original.CZE);

  assign("GBR", { n: "Regno Unito", gov: "M" });
  G.state.nations.GBR.flag = "h-GBR";
  assert.equal(G.composesFlag("GBR"), false);
  const govt = { R: "Repubblica", I: "Repubblica islamica", C: "Repubblica socialista", E: "Emirato" };
  for (const [gov, kind] of Object.entries(govt)) {
    assign("JOR", { n: kind + " di Giordania", gov, kind: "coup" });
    const row = record("JOR", "Cambio di governo", examples);
    assert.notEqual(ctx.GD_EN.nome(row.name), row.name);
    if (gov === "I" || gov === "E") assert.equal(G.religion("JOR"), "islam");
  }
  assert.match(G.pairTitle("R", "JPN", "RUS", false), /del Giappone e della Russia$/);
  assert.equal(ctx.GD_EN.nome("Confederazione del Corno d'Africa"), "Confederation of the Horn of Africa");
  assert.equal(ctx.GD_EN.nome("Stati Federati dell'Adriatico"), "Federated States of the Adriatic");

  for (let i = 0; i < 12; i++) {
    G.newGame();
    for (let turn = 0; turn < 96 && !G.state.over; turn++) {
      G.simulate(1);
      for (const id of G.owners()) {
        if (!G.composesFlag(id)) continue;
        const name = G.name(id), info = G.compInfo(id);
        if (!samples.has(G.compKey(name, info))) record(id);
      }
    }
  }
} finally {
  Math.random = savedRandom;
}
const byName = new Set([...samples.values()].map((v) => v.name));
const uniqueArt = new Map();
const collisions = [];
for (const { name, uri, recipe, info } of samples.values()) {
  const digest = createHash("sha256").update(uri).digest("hex");
  const label = [name, recipe.comp, info.gov, info.origin, info.members.join(",")].join(" · ");
  if (uniqueArt.has(digest)) collisions.push(uniqueArt.get(digest) + " / " + label);
  else uniqueArt.set(digest, label);
}
const summary = { catalogo: files.length, territori: Object.keys(original).length, stagioni: 12, nomi: byName.size,
  bandiere: samples.size, svgDistinti: uniqueArt.size, impianti: layouts.size };
console.log(JSON.stringify(summary));
console.log("Distribuzione", Object.fromEntries([...layouts.entries()].sort((a, b) => a[0] - b[0])));
assert.ok(summary.nomi >= 100, summary.nomi);
assert.ok(summary.impianti >= 18, summary.impianti);
assert.deepEqual(collisions, [], "Identità simulate con la stessa bandiera");

const gallery = process.argv[2];
if (gallery) {
  const esc = (value) => String(value).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
  const card = (name, uri, desc) => `<article><img loading="lazy" alt="" src="${uri}"><img class="mini" loading="lazy" alt="" src="${uri}"><div><strong>${esc(name)}</strong><small>${esc(desc)}</small></div></article>`;
  const desc = ({ info }) => info.members.map((t) => META[t].n).join(" · ");
  const ordered = [...samples.values()].sort((a, b) => a.recipe.comp - b.recipe.comp || a.name.localeCompare(b.name, "it"));
  const selected = [...new Map(ordered.map((x) => [x.recipe.comp, x])).values()];
  const labels = Object.fromEntries(Object.values(META).map((x) => [x.f, x.n]));
  const catalog = Object.entries(flags).sort(([a], [b]) => a.localeCompare(b)).map(([key, uri]) => {
    const family = ({ r: "Regione o territorio", h: "Archivio storico", u: "Unione di riferimento", b: "Organizzazione di riferimento", x: "Variante d'archivio" })[key.split("-")[0]] || "Bandiera di base";
    return card(labels[key] || key, uri, family + " · " + key);
  }).join("");
  fs.writeFileSync(gallery, `<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Alea Mundi · Bandiere e nuovi stati</title>
<style>
:root{color-scheme:dark;font:16px/1.5 system-ui;background:#0b1121;color:#f8f1e3}*{box-sizing:border-box}body{max-width:1240px;margin:0 auto;padding:28px}h1,h2{line-height:1.15}h1{font-family:Georgia,serif;font-size:clamp(32px,6vw,60px);margin:10px 0 18px}.lede{color:#aab8d1;margin-bottom:24px}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:14px;margin:18px 0 30px}article{min-width:0;display:grid;grid-template-columns:minmax(80px,1fr) auto;align-items:center;gap:10px;background:#151f35;padding:12px;border-radius:12px;border:1px solid #313e57}article>img{width:100%;aspect-ratio:3/2;object-fit:contain;background:#090f1d;border-radius:4px}article>.mini{width:36px;height:24px;border-radius:2px}article>div{grid-column:1/-1}strong{display:block}small{display:block;color:#b3c0d6;margin-top:3px}summary{cursor:pointer;padding:12px 0;color:#efc674}
</style></head><body><h1>Bandiere di Alea Mundi</h1><p class="lede">${summary.nomi} nomi e ${summary.bandiere} identità generate in ${summary.stagioni} stagioni simulate. Ogni scheda mostra l’insegna intera e la miniatura a 36 × 24 pixel.</p>
<h2>Disegni e modelli</h2><div class="grid">${[...examples.values(), ...selected].map((x) => card(x.name, x.uri, x.label || desc(x))).join("")}</div>
<details><summary>Tutte le identità simulate (${samples.size})</summary><div class="grid">${ordered.map((x) => card(x.name, x.uri, desc(x))).join("")}</div></details>
<details><summary>Catalogo delle bandiere esistenti (${files.length})</summary><div class="grid">${catalog}</div></details></body></html>`);
}
