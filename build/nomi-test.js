// Test veloce dei nomi: simula una partita e stampa i cambi di nome
const fs = require("fs"), path = require("path"), vm = require("vm");
const ctx = { console, Math, Date, JSON, Object, Array, Set, Map, Number, String, encodeURIComponent, performance };
ctx.window = ctx; ctx.localStorage = { getItem: () => null, setItem: () => {} };
vm.createContext(ctx);
for (const f of ["../vendor/topojson-client.min.js", "data.js", "flaggen.js", "names.js", "storici.js", "politica.js", "lore.js", "game.js"]) vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", f), "utf8"), ctx, { filename: f });
ctx.FLAG_DATA = {};
const G = ctx.GD.game;
G.newGame();
const seen = new Set();
let r = 0;
while (!G.state.over && r < 6000) { G.simulate(10); r += 10;
  for (const n of G.state.news.slice(0, 40)) { const k = n.at + n.text; if ((n.type === "rise" || n.type === "fall" || n.type === "coup") && !seen.has(k)) { seen.add(k); } } }
const all = [...seen].map(k => k.replace(/^\d+/, ""));
console.log("cambi di nome:", all.length);
const uniq = [...new Set(all)];
for (const t of uniq.filter((_, i) => i % Math.max(1, Math.floor(uniq.length / 70)) === 0)) console.log(" ", t);
console.log(G.state.over ? "vince " + G.name(G.state.over.winner) + " al round " + G.state.over.round : "non finita, round " + r);
