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
for (const f of ["js/data.js", "js/politica.js", "js/flagcolors.js", "js/emblems.js", "js/armoria-charges.js", "js/armoria-bbox.js", "js/flagcomp.js", "web/js/en.js"]) {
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
  assert.equal(africa.recipe.comp, "adinkraField");
  assert.equal(africa.recipe.motif, "federalSun");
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
  assert.equal(brit.recipe.comp, "royalQuarter");
  assert.equal(brit.recipe.motif, "britishLions");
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
  const scenarios = [
    ["USA", "Repubblica Unita delle Americhe", "G", "compass", ["CAN","MEX","GTM"]],
    ["DEU", "Repubblica Unita d'Europa", "G", "ring", ["FRA","BEL","AUT"]],
    ["CHN", "Repubblica della Cina", "R", "riverSeal", []],
    ["COD", "Direttorio militare del RD del Congo", "G", "riverBend", []],
    ["FJI", "Repubblica delle Figi", "R", "outrigger", []],
  ];
  const layoutsInScreens = new Set([africa.recipe.comp, brit.recipe.comp]);
  for (const [founder, n, gov, motif, neighbours] of scenarios) {
    assign(founder, { n, gov, kind: "coup" });
    for (const id of neighbours) G.state.owner[id] = founder;
    const row = record(founder, ctx.GD_POLITICA.GOV[founder], examples);
    assert.equal(row.recipe.motif, motif, n);
    layoutsInScreens.add(row.recipe.comp);
  }
  assert.equal(layoutsInScreens.size, 7);
  const geo = (ids, leader = ids[0]) => ctx.GD_POLITICA.flagProfile(META, [leader], ids);
  assert.equal(geo(["FJI", "TON", "KIR"]).terrain, "archipelago");
  assert.equal(geo(["NPL", "BTN"]).terrain, "mountain");
  assert.equal(geo(["OMN", "SAU"]).climate, "desert");
  assert.equal(geo(["COD", "COG", "GAB"]).climate, "rainforest");
  assert.equal(geo(["SDN", "EGY", "SDS"]).terrain, "river");
  assert.equal(geo(["SWE", "FIN"]).climate, "boreal");
  assert.equal(geo(["FJI", "TON"]).climate, "tropical");
  assert.equal(geo(["FJI", "TON"]).shore, "coast");
  assert.equal(geo(["NPL", "BTN"]).shore, "inland");
  const flagsFor = (name, faith, base, origin = "coup", gov = "I") => FC.recipe(name, { members: [base], faith, origin, gov });
  const poly = (kind) => Array.from({length:48}, (_, i) => flagsFor("Scenario " + i, kind.faith, kind.id, kind.origin, kind.gov));
  const islamic = poly({faith:"islam", id:"JOR", gov:"I"});
  assert.ok(islamic.filter((r) => ["crescent","eightPoint","interlace"].includes(r.motif)).length >= 30);
  const secular = poly({faith:"secular", id:"JOR", gov:"C"});
  assert.ok(secular.every((r) => r.motif !== "crescent"));
  const buddhist = poly({faith:"buddhist", id:"BTN", gov:"M"});
  assert.ok(buddhist.some((r) => r.motif === "dharma"));
  assert.ok(buddhist.some((r) => r.motif === "lotus"));
  const nordic = poly({faith:"lutheran", id:"DNK", gov:"M"});
  assert.ok(nordic.some((r) => r.comp === "nordic"));
  assert.ok(poly({faith:"unspecified", id:"COD", gov:"R"}).every((r) => r.comp !== "nordic"));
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
assert.ok(summary.impianti >= 17, summary.impianti);
assert.deepEqual(collisions, [], "Identità simulate con la stessa bandiera");


const motifSpread = new Map(), forms = new Map(), groups = new Map();
let matches = 0;
function accumulate(map, key) {
  if (!map.has(key)) map.set(key, []);
  return map.get(key);
}
for (const item of samples.values()) {
  const { motif, comp, area, continent, culture } = item.recipe;
  const spread = motifSpread.get(motif) || { areas: new Set(), continents: new Set(), cultures: new Set(), count: 0 };
  spread.areas.add(area); spread.continents.add(continent); spread.cultures.add(culture || area); spread.count++;
  motifSpread.set(motif, spread);
  const same = accumulate(forms, comp + " / " + motif);
  matches += same.length;
  same.push(item);
  accumulate(groups, area).push(item);
}
const pairs = samples.size * (samples.size - 1) / 2;
const mostRepeated = [...forms.entries()].sort((a,b) => b[1].length - a[1].length);
const motifSummary = [...motifSpread.entries()].map(([name, spread]) => ({
  name, flags:spread.count, areas:spread.areas.size, continents:spread.continents.size, cultures:spread.cultures.size,
})).sort((a,b) => b.areas - a.areas || b.flags - a.flags);
console.log("Simboli", JSON.stringify(motifSummary));
console.log("Combinazioni più frequenti", mostRepeated.slice(0,6).map(([key,group]) => [key,group.length]));
console.log("Coppie con lo stesso impianto e simbolo", matches, "su", pairs);
assert.ok(motifSpread.size >= 50, "Meno di 50 simboli nel campione");
assert.ok(matches / pairs <= 0.0025, "Più dello 0,25% delle coppie ha lo stesso impianto e simbolo");
assert.ok(mostRepeated[0][1].length <= 0.01 * samples.size, "Una combinazione è troppo frequente");
for (const row of motifSummary) {
  const sacred = ["crescent", "eightPoint", "interlace"].includes(row.name);
  const civic = ["ring","rosette","federalSun","equipment","linkedDiamond","risingStar","diadem"].includes(row.name);
  const cap = sacred || civic ? [8, 3, 12] : [4, 2, 8];
  assert.ok(row.areas <= cap[0] && row.continents <= cap[1] && row.cultures <= cap[2],
    "Simbolo troppo trasversale: " + JSON.stringify(row));
  if (/lion/i.test(row.name)) assert.equal(row.name, "britishLions");
}
assert.ok((layouts.get("horizontal") || 0) / samples.size <= 0.10);
assert.ok((layouts.get("royalQuarter") || 0) / samples.size < 0.015);

const gallery = process.argv[2];
if (gallery) {
  const esc = (value) => String(value).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
  const areaName = {
    nordamerica:"Nord America", mesoamerica:"Mesoamerica", caraibi:"Caraibi", sudamerica:"Sud America",
    nordico:"Europa nordica", "europa-nord":"Europa settentrionale e isole britanniche", "europa-ovest":"Europa occidentale",
    "europa-sud":"Europa mediterranea", "europa-est":"Europa orientale", "maghreb-nilo":"Maghreb e Nilo",
    "africa-ovest":"Africa occidentale", congo:"Africa centrale e bacino del Congo", "africa-est":"Africa orientale e Corno",
    "africa-sud":"Africa australe", "asia-ovest":"Asia occidentale", "asia-centrale":"Asia centrale",
    "asia-sud":"Asia meridionale", "asia-est":"Asia orientale", "asia-sudest":"Sud-est asiatico",
    australasia:"Australasia", pacifico:"Isole del Pacifico", transregionale:"Transregionale",
  };
  const motifName = {
    bear:"Orso", maple:"Acero", prairie:"Prateria", divide:"Spartiacque", quetzal:"Quetzal", terrace:"Terrazze",
    maize:"Mais", volcano:"Vulcano", shell:"Conchiglia", hibiscus:"Ibisco", cays:"Isole", tradeWind:"Alisei",
    condor:"Condor", andean:"Ande", riverFork:"Confluenza", ceiba:"Ceiba", rhea:"Nandù", fjord:"Fiordo", polarStar:"Stella polare",
    spruce:"Abete", pineCone:"Pigna", harp:"Arpa", breakwater:"Frangiflutti", oak:"Quercia", tower:"Torre", fleur:"Giglio",
    chamois:"Camoscio", olive:"Ulivo", amphora:"Anfora", harbor:"Porto", rosette:"Rosetta", stork:"Cicogna", sheaf:"Spighe",
    nineLozenges:"Losanghe", dune:"Dune", palm:"Palma", atlasic:"Atlante", lotusNile:"Loto del Nilo", baobab:"Baobab",
    calabash:"Calebassa", millet:"Miglio", wovenKite:"Trama a losanghe", okapi:"Okapi", riverBend:"Ansa fluviale",
    canopy:"Volta della foresta", raffia:"Rafia", crane:"Gru", crestedCrane:"Gru coronata", rift:"Rift", acacia:"Acacia", coffee:"Caffè",
    protea:"Protea", oryx:"Orice", karoo:"Karoo", zambezi:"Zambesi", datePalm:"Palma da dattero", cedar:"Cedro",
    waterGate:"Portale delle acque", tulpar:"Cavallo", yurt:"Iurta", pamir:"Pamir", steppeWind:"Vento di steppa", lotus:"Loto",
    himalaya:"Himalaya", mango:"Mango", delta:"Delta fluviale", riverSeal:"Sigillo fluviale", ginkgo:"Ginkgo", hornbill:"Bucero",
    mekong:"Mekong", monsoon:"Monsone", fern:"Felce", emu:"Emù", southernSky:"Cielo australe", reef:"Barriera corallina",
    outrigger:"Canoa a bilanciere", tapa:"Motivo tapa", oceanBird:"Uccello oceanico", crescent:"Mezzaluna",
    eightPoint:"Geometria a otto punte", interlace:"Intreccio", linkedDiamond:"Losanghe congiunte", diadem:"Diadema",
    nordicCross:"Croce nordica", radiance:"Sole", compass:"Rosa dei venti", risingStar:"Stella civica", federalSun:"Sole federale",
    ring:"Anello federale", dharma:"Ruota del dharma", equipment:"Ruota dentata", beacon:"Faro", britishLions:"Leoni britannici",
  };
  const card = (item, before = false) => {
    const { recipe, uri, info, name } = item;
    const previous = before ? `<figure><img loading="lazy" alt="Prima" src="${FC.render(FC.legacyRecipe(name, info))}"><figcaption>Prima</figcaption></figure>` : "";
    const current = `<figure><img loading="lazy" alt="" src="${uri}">${before ? "<figcaption>Ora</figcaption>" : ""}</figure>`;
    return `<article class="${before ? "comparison" : ""}"><div class="flags">${previous}${current}<img class="mini" loading="lazy" alt="Miniatura" src="${uri}"></div><strong>${esc(name)}</strong><small>${esc(motifName[recipe.motif] || recipe.motif)} · ${esc(info.members.map((t) => META[t].n).join(" · "))}</small></article>`;
  };
  const ordered = [...groups.entries()].sort((a,b) => areaName[a[0]].localeCompare(areaName[b[0]],"it"));
  const front = [...examples.values()].slice(0, 7);
  const measure = ordered.map(([area, items]) => `<details><summary>${esc(areaName[area])} <span>${items.length} bandiere</span></summary><div class="grid">${items.sort((a,b) => a.recipe.motif.localeCompare(b.recipe.motif) || a.name.localeCompare(b.name,"it")).map((x) => card(x)).join("")}</div></details>`).join("");
  fs.writeFileSync(gallery, `<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Alea Mundi · Bandiere per area culturale</title>
<style>
:root{color-scheme:dark;font:16px/1.5 system-ui;background:#0b1121;color:#f8f1e3}*{box-sizing:border-box}body{max-width:1260px;margin:auto;padding:clamp(16px,4vw,46px)}h1,h2{line-height:1.15}h1{font:clamp(32px,6vw,60px)/1.1 Georgia,serif;margin:10px 0 18px}.lede,small,figcaption{color:#acb9d0}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,205px),1fr));gap:14px;margin:18px 0 30px}.front{grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr))}article{min-width:0;background:#151f35;padding:12px;border-radius:12px;border:1px solid #313e57}figure{margin:0;min-width:0}figure img{width:100%;display:block;aspect-ratio:3/2;object-fit:contain;background:#090f1d;border-radius:4px}.flags{display:grid;grid-template-columns:1fr auto;align-items:center;gap:8px;margin-bottom:8px}.comparison .flags{grid-template-columns:1fr 1fr auto}.mini{width:36px;height:24px;border-radius:2px}strong,small{display:block}summary{cursor:pointer;padding:12px 0;color:#efc674;border-top:1px solid #313e57}summary span{font-size:13px;color:#adb9ce;margin-left:8px}
</style></head><body><h1>Bandiere per area culturale</h1><p class="lede">${summary.bandiere} insegne, ${motifSpread.size} simboli e ${summary.impianti} impianti in ${summary.stagioni} partite simulate. Ogni scheda include la miniatura a 36 × 24 pixel.</p><h2>I casi segnalati</h2><div class="grid front">${front.map((x) => card(x,true)).join("")}</div><h2>Aree culturali</h2>${measure}</body></html>`);
}
