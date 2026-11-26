// Uso: node build/galleria-bandiere-derivate.js <galleria precedente.html> <uscita.html>
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { caricaMotore } = require("../server/motore");
const genera = require("../server/genera");
const patch = require("../server/patch");
const { createDeriver } = require("./deriva-bandiere");

const [previous, output] = process.argv.slice(2);
if (!previous || !output || path.resolve(previous) === path.resolve(output)) {
  throw new Error("Indicare il file della galleria precedente e un distinto percorso di uscita");
}
const outFlags = path.join(__dirname, "out-flags");
const src = (data, kind = "svg+xml") => `data:image/${kind};base64,${Buffer.from(data).toString("base64")}`;
const oldHtml = fs.readFileSync(previous, "utf8");
const oldCards = [...oldHtml.matchAll(/<figure>[\s\S]*?<img class="nuova" src="([^"]+)"[\s\S]*?<figcaption><b>([^<]+)<\/b>[\s\S]*?<\/figure>/g)];
assert.equal(oldCards.length, 10, "La galleria precedente deve contenere i 10 esempi");

const ctx = { console, FLAG_DATA: {} };
ctx.window = ctx;
vm.createContext(ctx);
for (const file of [
  "data.js", "politica.js", "flagcolors.js", "emblems.js", "armoria-charges.js",
  "armoria.js", "armoria-bbox.js", "flagcomp.js",
]) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", file), "utf8"), ctx, { filename: file });
  if (file === "data.js") ctx.GD = { META: ctx.GEO_DATA.meta };
}
const meta = ctx.GEO_DATA.meta;
const flagPath = (id) => {
  const name = meta[id]?.f;
  const candidates = [path.join(outFlags, name + ".svg"), path.join(outFlags, name + ".png")];
  return candidates.find((file) => name && fs.existsSync(file));
};
const flag = (id, mode) => {
  const file = flagPath(id);
  assert.ok(file, `Bandiera vera assente: ${id}`);
  const contents = fs.readFileSync(file);
  return mode === "svg" ? contents.toString("utf8") : src(contents, file.endsWith(".png") ? "png" : "svg+xml");
};
for (const file of fs.readdirSync(outFlags)) {
  if (/\.(png|svg)$/.test(file)) {
    ctx.FLAG_DATA[path.parse(file).name] = src(fs.readFileSync(path.join(outFlags, file)), file.endsWith(".png") ? "png" : "svg+xml");
  }
}

const palette = (id) => (ctx.GD_FLAGCOLORS[id] || []).filter((entry) => entry[1] >= 6).map(([color]) => color);
const fallbackArm = (id) => {
  const [tint = "#252e4b", contrast = "#ede5cd"] = palette(id);
  const charges = { SAH: "crescent", NZL: "mullet", ECU: "eagle", NOR: "lionRampant", AUT: "eagle", GRC: "cross" };
  const charge = charges[id] || "tower";
  const drawing = ctx.ARMORIA.draw("riserva", { shield: "heater", t1: tint, charges: [{ charge, t: contrast, p: "e", size: 1.15 }] }, 200, {});
  return src(drawing);
};
const derive = createDeriver({ flag, palette, fallbackArm });

const samples = [
  ["BOL", "M"], ["LTU", "C"], ["ESP PRT", "M", true], ["TUR", "L"],
  ["NOR SWE DNK", "F", true], ["JAM", "P"], ["COL VEN ECU", "F", true],
  ["SRB", "N"], ["UKR BLR", "R", true], ["ETH", "T"],
].map(([members, gov, union], i) => ({
  nome: oldCards[i][2], info: { members: members.split(" "), gov, union }, old: oldCards[i][1],
}));

const chosen = [
  [5, "Impero Russo"], [10, "Unione del Maghreb Arabo"], [11, "Regno di Norvegia e della Russia"],
  [15, "Repubblica parlamentare di Grecia e d'Italia"], [21, "Repubblica socialista dell'Indonesia"],
  [27, "Confederazione Danubiana"], [27, "Federazione d'Australasia"], [41, "Repubblica islamica federale di Malaysia"],
  [48, "Consiglio militare del Sud America"], [74, "Impero del Giappone"],
];
function simulate() {
  const random = Math.random;
  let seed = 313716;
  Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const found = new Map();
  try {
    const game = caricaMotore();
    game.newGame("storia");
    genera(game, patch, 74, { dopoTurno() {
      const round = game.state.round - 1;
      const expected = new Set(chosen.filter(([r]) => r === round).map(([, name]) => name));
      if (!expected.size) return;
      for (const id of game.owners()) {
        const nome = game.name(id);
        if (!expected.has(nome)) continue;
        const info = structuredClone(game.compInfo(id));
        const current = game.flagSrc(id);
        const old = game.composesFlag(id) ? ctx.GD.flagComp.render(ctx.GD.flagComp.recipe(nome, info)) :
          (/^flags\//.test(current) ? ctx.FLAG_DATA[path.parse(current).name] : current);
        found.set(nome, { nome, info, round, old: old || flag(info.members[0]) });
      }
    } });
  } finally {
    Math.random = random;
  }
  assert.equal(found.size, chosen.length, "Il motore non ha riprodotto i dieci casi attesi");
  return chosen.map(([, name]) => found.get(name));
}

const escape = (value) => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
const dataUrl = (value) => {
  assert.match(value, /^data:image\/(?:svg\+xml|png)(?:;base64|;utf8)?,/, "La galleria deve funzionare offline");
  return escape(value);
};
const references = JSON.parse(fs.readFileSync(path.join(__dirname, "flags-storiche", "fonti.json"), "utf8"));
const used = new Set();
function card(entry, i) {
  const next = derive(entry);
  for (const id of next.assets) used.add(id);
  const founders = entry.info.members.map((id) =>
    `<img src="${dataUrl(flag(id))}" alt="${escape(meta[id].n)}" title="${escape(meta[id].n)}">`).join("");
  const sources = next.assets.map((id) => {
    const source = references[id];
    assert.ok(source, `Fonte non registrata: ${id}`);
    return `<a href="${escape(source.url)}">${escape(source.label)}</a>`;
  }).concat(next.sources.map(escape)).join(" · ");
  return `<article class="case"><header><h3>${escape(entry.nome)}</h3>${entry.round ? `<span>Turno ${entry.round}</span>` : ""}</header>
  <div class="bases">${founders}</div><div class="comparison">
  <figure><img class="flag" src="${dataUrl(entry.old)}" alt="Versione precedente"><figcaption>${entry.round ? "Nel gioco" : "Prima prova"}</figcaption></figure>
  <figure><img class="flag next" id="flag-${i}" src="${dataUrl(next.uri)}" alt="Nuova proposta"><figcaption>Nuova proposta <img class="mini" data-copy="flag-${i}" alt="Anteprima a 36 × 24"></figcaption></figure>
  </div><p>${escape(next.note)}</p>${sources ? `<p class="sources">${sources}</p>` : ""}</article>`;
}
const group = (list, start) => list.map((entry, i) => card(entry, start + i)).join("\n");
const first = group(samples, 0), extra = group(simulate(), 10);
fs.writeFileSync(output, `<!doctype html>
<html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Alea Mundi · Bandiere derivate dalle vere</title>
<style>
:root{color-scheme:dark;--paper:#171e2b;--line:#3a4453;--subtle:#b7bec9;--gold:#e5bd78}
*{box-sizing:border-box}body{margin:0;background:#0e141e;color:#f1eee8;font:16px/1.45 system-ui,sans-serif}
main{max-width:1340px;padding:clamp(16px,4vw,52px);margin:auto}h1,h2,h3{margin:0;font-weight:600;line-height:1.12}
h1{font:normal clamp(34px,5vw,60px)/1 Georgia,serif}h2{margin:2.2rem 0 .9rem;font-size:22px}h3{font-size:17px}
.intro,p,figcaption{color:var(--subtle)}.intro{margin:.9rem 0 0}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px}
.case{border:1px solid var(--line);border-radius:12px;background:var(--paper);padding:clamp(11px,2vw,20px)}
header{display:flex;justify-content:space-between;gap:8px;align-items:start}header span{white-space:nowrap;color:var(--subtle);font-size:13px}
.bases{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}.bases img{width:44px;height:30px;object-fit:contain}
.comparison{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}figure{margin:0}
.flag{width:100%;aspect-ratio:3 / 2;object-fit:contain;background:#121822;border:1px solid var(--line);display:block}
figcaption{display:flex;justify-content:space-between;align-items:center;gap:3px;font-size:13px;margin-top:7px;min-height:25px}
.mini{width:36px;height:24px;object-fit:contain;outline:1px solid var(--line)}.next{border-color:#88704d}
p{margin:10px 0 0;font-size:14px}.sources{font-size:12px;line-height:1.5}a{color:var(--gold);text-underline-offset:2px}
@media(max-width:810px){.grid{grid-template-columns:1fr}}
</style></head><body><main>
<h1>Bandiere derivate dalle vere</h1>
<p class="intro">Per ogni stato, i vessilli dei fondatori, il confronto affiancato e la nuova bandiera a 36 × 24.</p>
<h2>I dieci esempi già visti</h2><div class="grid">${first}</div>
<h2>Dieci stati nati in una simulazione</h2><div class="grid">${extra}</div>
</main><script>
for (const preview of document.querySelectorAll("[data-copy]")) {
  preview.src = document.getElementById(preview.dataset.copy).src;
}
</script></body></html>`, "utf8");
console.log(`20 confronti, ${used.size} fonti SVG impiegate · ${output}`);
