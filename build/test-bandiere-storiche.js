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
  assert(rec.colori.length <= 4 && rec.colori.length >= 2, nome);
  const mini = decodeURIComponent(F.render(rec, { width: 36, height: 24 }));
  assert.match(mini, /width="36" height="24"/, nome);
  assert.doesNotMatch(mini, /<text\b/, nome);
  assert(!generated.has(svg), nome + " = " + generated.get(svg));
  generated.set(svg, nome);
  layouts.add(rec.schema);
}
assert(layouts.size >= 8, "Schemi distinti: " + [...layouts].join(", "));
const { caricaMotore } = require("../server/motore");
const G = caricaMotore();
const keys = [
  G.compKey("Stato di prova", { members: ["ITA", "BIH"], gov: "F", bandieraUnione: true }),
  G.compKey("Stato di prova", { members: ["ITA", "BIH"], gov: "D", origin: "coup", faith: "unspecified" }),
];
assert.deepEqual(keys, ["stato di prova|unione-2|F|ITA,BIH", "stato di prova|ITA,BIH|D|coup|unspecified|5:::"]);
console.log(`${record.length} SVG verificati, ${scenari.length} scenari, ${layouts.size} schemi distinti, chiavi compatibili.`);
