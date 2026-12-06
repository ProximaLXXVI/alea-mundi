const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { contesto } = require("./galleria-bandiere");
const scenari = require("./scenari-bandiere");

const dir = path.join(__dirname, "..", "bandiere-storiche");
const C = contesto();
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", "flagcomp.js"), "utf8"), C);
const F = C.GD.flagComp;
const S = C.GD_BANDIERE_MATCH;
const record = [...C.GD_BANDIERE_STORICHE, ...JSON.parse(fs.readFileSync(path.join(dir, "stati-attuali.json"), "utf8"))];
const ids = new Set();
for (const v of record) {
  assert(!ids.has(v.id), "ID duplicato: " + v.id);
  ids.add(v.id);
  for (const k of ["it", "en", "anni", "membri", "governo", "fonte", "licenza", "autore", "svg"]) assert(v[k]?.length, v.id + " " + k);
  assert.notEqual(v.anni, "Da verificare", v.id);
  assert.match(v.licenza, /^(?:Public domain|CC0(?: 1\.0)?|CC BY(?:-SA)? [1-4]\.[05]|MIT)$/);
  const disegno = fs.readFileSync(path.join(dir, v.svg), "utf8");
  assert.match(disegno, /<svg[\s>]/i);
  assert.doesNotMatch(disegno, /<(?:script|foreignObject)\b|\bonload\s*=/i);
}
const generated = new Map(), layouts = new Set();
for (const { nome, info, attesa } of scenari) {
  const match = S.corrispondenza(nome, info);
  assert.equal(match?.voce.id ?? null, attesa ?? null, nome);
  const rec = F.recipe(nome, info);
  assert.deepEqual(F.recipe(nome, { ...info, members: [info.members[0], ...info.members.slice(1).reverse()] }), rec, nome);
  const svg = F.render(rec);
  if (attesa) {
    assert.equal(rec.v, 7, nome);
    assert.equal(svg, "bandiere-storiche/" + match.voce.svg, nome);
    continue;
  }
  assert.equal(rec.v, 6, nome);
  assert(!["diagonale", "cerchio di stelle", "costellazione"].includes(rec.schema), nome);
  assert.notEqual(rec.emblema, "stelle dei membri", nome);
  assert(rec.colori.length <= 4 && rec.colori.length >= 2, nome);
  const mini = decodeURIComponent(F.render(rec, { width: 36, height: 24 }));
  assert.match(mini, /width="36" height="24"/, nome);
  assert.doesNotMatch(mini, /<text\b/, nome);
  assert(!generated.has(svg), nome + " = " + generated.get(svg));
  generated.set(svg, nome);
  layouts.add(rec.schema);
}
assert(layouts.size >= 8, "Schemi distinti: " + [...layouts].join(", "));
const ande = "ARG BOL BRA CHL COL ECU GUY PRY PER SUR URY VEN CRI PAN NIC FLK GUF".split(" ");
assert.equal(S.corrispondenza("Confederazione delle Ande", { gov: "F", capitale: "COL", territori: ande })?.voce.id, "unasur");
assert.equal(S.corrispondenza("Confederazione delle Ande", { gov: "D", capitale: "COL", territori: ande }), null);
assert.equal(S.corrispondenza("Confederazione delle Ande", {
  gov: "F", capitale: "COL", territori: ande.filter((id) => id !== "ECU"),
}), null);
assert.equal(S.corrispondenza("Unione della Valle del Nilo", { gov: "D", capitale: "EGY", territori: ["EGY", "SDN"] })?.voce.id,
  "egitto-1952");
const { caricaMotore } = require("../server/motore");
const G = caricaMotore();
const keys = [
  G.compKey("Stato di prova", { members: ["ITA", "BIH"], gov: "F", bandieraUnione: true }),
  G.compKey("Stato di prova", { members: ["ITA", "BIH"], gov: "D", origin: "coup", faith: "unspecified" }),
];
assert.deepEqual(keys, ["stato di prova|unione-2|F|ITA,BIH", "stato di prova|ITA,BIH|D|coup|unspecified|5:::"]);
// Per ciascun governo: un paese singolo e un'unione in otto aree.
const areeGovernative = [
  ["ITA", "BIH"], ["USA", "MEX"], ["CHL", "PER"], ["GHA", "BEN"],
  ["TUN", "DZA"], ["JPN", "KOR"], ["VNM", "KHM"], ["AUS", "NZL"],
];
const matrice = [];
for (const [gov, scheda] of Object.entries(C.GD_POLITICA.GOVS)) {
  for (const [capitale, vicino] of areeGovernative) {
    for (const members of [[capitale], [capitale, vicino]]) {
      const nome = scheda.n + " di prova " + members.join("-");
      const info = { gov, capitale, members, territori: members, union: members.length > 1,
        protector: gov === "P" ? "GBR" : undefined };
      const rec = F.recipe(nome, info, { storiche: false });
      assert.equal(rec.v, 6, nome);
      assert(rec.colori.length >= 2 && rec.colori.length <= 4, nome);
      const src = F.render(rec, { width: 36, height: 24 });
      const svg = decodeURIComponent(src);
      assert.match(svg, /width="36" height="24"/, nome);
      assert.doesNotMatch(svg, /<(?:image|text|foreignObject)\b/, nome);
      assert.equal(src, F.render(F.recipe(nome, info, { storiche: false }), { width: 36, height: 24 }), nome);
      matrice.push({ nome, src });
    }
  }
}

G.newGame("storia");
const insegna = { tipo: "giunta", id: "USA", base: "=USA" };
G.state.nations.USA = { n: "Giunta degli Stati Uniti", gov: "G", home: "USA", insegna };
const civileUSA = G.fonteInsegna("=USA");
assert(civileUSA);
assert.equal(G.flagSrc("USA"), civileUSA, "continuità del drappo USA");
const notiziePrima = G.state.news.length;
G.adottaInsegna("USA", "R", "G", { tipo: "base", id: "USA", base: "=USA" });
assert.equal(G.state.news.length, notiziePrima, "nessun annuncio di una bandiera rimasta in uso");
G.state.owner.MEX = "USA";
G.state.nations.USA.n = "Giunta degli Stati Uniti e del Messico";
G.buildAdj();
const nuovaUSA = decodeURIComponent(G.flagSrc("USA"));
assert.match(nuovaUSA, /#0a3161/);
assert.match(nuovaUSA, /#006847/);
assert.doesNotMatch(nuovaUSA, /<image\b/, "nessun distintivo sovrapposto neppure nei salvataggi");
const civile = C.FLAG_DATA[C.GD.META.ITA.f];
const attivi = { G: "giunta", D: "nazionale", N: "naz", Y: "rivoluzione", C: "rivoluzione",
  I: "religioso", E: "religioso", L: "religioso", T: "teocrazia" };
for (const [gov, tipo] of Object.entries(attivi)) {
  const scelte = { gov, members: ["ITA", "CHE"], territori: ["ITA", "CHE"], capitale: "ITA" };
  const insegna = C.GD.flagMovimento.disegna("ITA", tipo, civile, scelte);
  assert.match(insegna, /^data:image\/svg\+xml/);
  assert.doesNotMatch(decodeURIComponent(insegna), /<(?:image|text)\b/, gov);
}
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(matrice));
console.log(`${record.length} SVG verificati, ${scenari.length} scenari, ${layouts.size} schemi distinti, ${matrice.length} casi sui governi. Chiavi compatibili e salvataggi verificati.`);
