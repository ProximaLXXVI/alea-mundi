// Conquista per pezzi: la Guyana francese presa da sola, la Francia europea con la capitale fa crollare tutto
const fs = require("fs"), path = require("path"), vm = require("vm");
const ctx = { console, Math, Date, JSON, Object, Array, Set, Map, Number, String, Promise, encodeURIComponent, performance, setTimeout };
ctx.window = ctx; ctx.localStorage = { getItem: () => null, setItem: () => {} };
vm.createContext(ctx);
for (const f of ["../vendor/topojson-client.min.js", "data.js", "flags.js", "flaggen.js", "names.js", "storici.js", "politica.js", "lore.js", "game.js"]) vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", f), "utf8"), ctx, { filename: f });
const G = ctx.GD.game, M = ctx.GD.META;
G.newGame();
const fra = G.ownedBy("FRA");
console.log("Francia possiede:", fra.map((x) => M[x].n).join(", "));
const guf = fra.find((x) => /Guyana/.test(M[x].n));
console.log("pezzo Guyana:", guf ? G.block(guf, "FRA").map((x) => M[x].n).join(", ") : "-", "| prende:", guf ? G.takeBlock(guf, "FRA").length : 0);
console.log("pezzo Francia europea:", G.block("FRA", "FRA").map((x) => M[x].n).join(", "), "| capitale:", G.capital("FRA"), "| prende tutto:", G.takeBlock("FRA", "FRA").length === fra.length);
// scontro vero: il Brasile batte la Francia in Guyana
if (guf) {
  const f = { a: "BRA", d: guf, ao: G.state.owner.BRA, do: "FRA" };
  const out = G.apply(f, { winner: "a", A: [6], D: [1], apts: 5, dpts: 0 });
  console.log("Brasile vince in Guyana → presi:", out.taken.map((x) => M[x].n).join(", "), "| la Francia ha ancora:", G.ownedBy("FRA").length, "territori");
}
