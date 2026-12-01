const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const topojson = require("../vendor/topojson-client.min.js");
const R = require("../js/regioni-visibili");
const { caricaMotore } = require("../server/motore");

const ctx = { window: {} };
for (const f of ["js/data.js", "web/js/en.js"]) vm.runInNewContext(fs.readFileSync(f, "utf8"), ctx);
const { meta, topology } = ctx.window.GEO_DATA;
const sigla = (nome) => Object.keys(meta).find((id) => meta[id].n === nome);
const pad = sigla("Padania"), sar = sigla("Sardegna");
const sco = sigla("Scozia"), cat = sigla("Catalogna");
const regioni = [pad, sar, sco, cat];
const G = caricaMotore();
G.newGame("storia");
const owner = G.state.owner;
for (const id of regioni) {
  const { parent } = meta[id];
  assert.equal(owner[id], owner[parent]);
  assert.equal(R.id(meta, owner, id), parent);
  assert(!R.territori(meta, owner).includes(id));
}
assert.equal(R.conteggi(meta, owner).ITA, G.ownedBy("ITA").length - 2);
assert.equal(R.testo(meta, owner, "Sfondamento: Francia prende Padania"), "Sfondamento: Francia prende Italia");
assert(!R.testo(meta, owner, "Guerra in Padania e in Sardegna").match(/Padania|Sardegna/));

const geometrie = new Map(topology.objects.countries.geometries.map((g) => [g.id, g]));
const archi = (g) => new Set(g.arcs.flat(Infinity).map((i) => i < 0 ? ~i : i));
for (const id of [pad, sco, cat]) {
  const { parent } = meta[id];
  const confine = [...archi(geometrie.get(id))].filter((i) => archi(geometrie.get(parent)).has(i));
  assert(confine.length, "Confine condiviso di " + id);
  const membri = R.gruppi(meta, owner, [...geometrie.keys()]).get(parent);
  const unione = topojson.mergeArcs(topology, membri.map((t) => geometrie.get(t)));
  assert(confine.every((i) => !archi(unione).has(i)), "Confine interno eliminato per " + id);
}

G.chron("ITA", "Rivolta in Padania", "war");
owner[pad] = "FRA";
assert.equal(R.id(meta, owner, pad), pad);
assert(R.territori(meta, owner).includes(pad));
assert.equal(R.testo(meta, owner, "Francia prende Padania"), "Francia prende Padania");
owner.ITA = "FRA";
assert.equal(R.id(meta, owner, pad), "ITA");
owner.ITA = "ITA";
owner[pad] = pad;
const notizia = "Padania dichiara l'indipendenza dall'Italia";
G.chron(pad, notizia, "secession");
assert.equal(G.state.chron.at(-2).pubblico, "Rivolta in Italia");
assert.equal(G.state.chron.at(-1).pubblico, notizia);
assert.match(ctx.window.GD_EN.t(notizia), /Padania.*independence/i);
owner[pad] = "ITA";
assert.equal(R.id(meta, owner, pad), "ITA");
assert.equal(G.state.chron.at(-1).pubblico, notizia);
console.log("Accorpamento, confini, secessione, conquista, riunificazione, conteggi e cronaca verificati.");
