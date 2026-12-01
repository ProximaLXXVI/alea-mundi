const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { caricaMotore } = require("../server/motore");

const root = path.join(__dirname, "..");
const ctx = vm.createContext({ window: {} });
for (const file of ["js/data.js", "js/politica.js", "js/lore.js", "web/js/en.js"]) {
  vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), ctx, { filename: file });
}
const { GD_POLITICA: P, GD_EN: EN, GEO_DATA: { meta }, GD_LORE: L } = ctx.window;
const G = caricaMotore();
G.newGame("storia");

const senzaArticolo = new Set((
  "AND ABW AIA ATG ART BLZ BLM BOU BRB BRN CPV CUW CUB CYP CYN DJI DMA GIB GRD GGY GUM HTI HKG ISR JEY KIR " +
  "KNA LCA LIE MAC MAF MCO MLT MSR MYT NIU NRU PLW PRI SGP SHN SLV SMR SPM STP SXM TLS TON TTO TUV TWN VCT VUT WLF WSM"
).split(" "));
const esempi = {
  PSX: "della Palestina", GBR: "della Gran Bretagna", FRA: "della Francia",
  CHN: "della Cina", BRA: "del Brasile", USA: "degli Stati Uniti",
  PHL: "delle Filippine", IRQ: "dell'Iraq", ITA: "dell'Italia",
  BFA: "del Burkina Faso", CAN: "del Canada", NLD: "dei Paesi Bassi", ZWE: "dello Zimbabwe",
  MLT: "di Malta", CUB: "di Cuba", CYP: "di Cipro", SGP: "di Singapore",
  MCO: "di Monaco", SMR: "di San Marino", ISR: "di Israele",
};

const governi = Object.keys(P.GOVS);
const forme = ["state", "breakaway", "pact"];
const righe = [];
let tot = 0;
for (const id of Object.keys(meta)) {
  const posto = G.identityPlace(id), prima = G.legacyPlace(id);
  assert.equal(posto.startsWith("di "), senzaArticolo.has(id), id + " " + posto);
  if (esempi[id]) assert.equal(posto, esempi[id]);
  const cambiati = [];
  for (const gov of governi) {
    for (const forma of forme) {
      const seme = id + "|articoli";
      const vecchio = P.title(gov, forma, prima, seme);
      const nuovo = P.title(gov, forma, posto, seme);
      assert(nuovo.endsWith(" " + posto), nuovo);
      assert.equal(EN.nome(nuovo), EN.nome(vecchio), nuovo);
      if (forma === "state" && vecchio !== nuovo) cambiati.push(vecchio + " → " + nuovo);
      tot++;
    }
  }
  if (cambiati.length) righe.push(G.stateName(id) + "\n" + cambiati.join("\n"));
}

const correzioni = {
  PSX: ["Repubblica dei lavoratori di Palestina", "Repubblica dei lavoratori della Palestina", "C"],
  GBR: ["Tecnocrazia di Gran Bretagna", "Tecnocrazia della Gran Bretagna", "H"],
};
for (const [id, [prima, dopo, gov]] of Object.entries(correzioni)) {
  G.state.nations[id] = { n: prima, home: id, born: 1, gov, kind: "coup" };
  const key = G.compKey(prima, G.compInfo(id));
  assert.equal(G.name(id), dopo);
  assert.equal(G.flagName(id), prima);
  assert.equal(G.compKey(G.flagName(id), G.compInfo(id)), key);
  G.state.nations[id].n = dopo;
  assert.equal(G.compKey(G.flagName(id), G.compInfo(id)), key);
  assert.equal(EN.nome(dopo), EN.nome(prima));
}
const coppiaPrima = "Repubblica di Svezia e di Norvegia";
G.state.nations.SWE = { n: "Repubblica di Svezia e Norvegia", home: "SWE", gov: "R", rule: "p:NOR" };
assert.equal(G.name("SWE"), "Repubblica della Svezia e della Norvegia");
assert.equal(EN.nome(G.name("SWE")), EN.nome(coppiaPrima));
assert.equal(G.flagName("SWE"), "Repubblica di Svezia e Norvegia");
assert.equal(G.prep("di", "Palestina"), "della Palestina");
assert.equal(G.prep("a", "Cuba"), "a Cuba");
assert.equal(G.prep("in", "Filippine"), "nelle Filippine");
assert.equal(G.prep("in", "Italia"), "in Italia");
assert.equal(G.sog("Gran Bretagna"), "la Gran Bretagna");
assert.equal(G.sog("Regime nazionale della Cina"), "il Regime nazionale della Cina");
assert.equal(G.prep("di", "Éire"), "dell'Éire");
for (const [id, name] of [["GBR", "Regno di Gran Bretagna"], ["CHN", "Repubblica di Cina"], ["POL", L.COMNAME.POL]]) {
  G.state.nations[id] = { n: name, home: id, gov: "M" };
  assert.equal(G.name(id), name);
  assert.equal(G.flagName(id), name);
}
if (process.argv[2]) {
  const note = [
    "Alea Mundi · Articoli nei nomi",
    "Ogni paese è provato con tutti i governi. Seguono i titoli di Stato cambiati.",
    ...Object.values(correzioni).map(([prima, dopo]) => prima + " → " + dopo),
    ...righe.sort((a, b) => a.localeCompare(b, "it")),
  ];
  fs.writeFileSync(process.argv[2], note.join("\n\n") + "\n", "utf8");
}
console.log(tot + " nomi verificati per " + Object.keys(meta).length + " paesi e " + governi.length + " governi, incluse traduzioni, nomi storici e chiavi delle bandiere.");
