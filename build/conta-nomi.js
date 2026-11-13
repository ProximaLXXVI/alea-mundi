// Quanti nomi di stato (non originali) escono davvero? Simula N partite intere e conta quante volte compare ogni nome
const fs = require("fs"), path = require("path"), vm = require("vm");
const N = +process.argv[2] || 40;
const ctx = { console, Math, Date, JSON, Object, Array, Set, Map, Number, String, encodeURIComponent, performance };
ctx.window = ctx; ctx.localStorage = { getItem: () => null, setItem: () => {} };
vm.createContext(ctx);
for (const f of ["../vendor/topojson-client.min.js", "data.js", "flaggen.js", "names.js", "storici.js", "politica.js", "lore.js", "game.js", "flags.js"]) vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", f), "utf8"), ctx, { filename: f });
const G = ctx.GD.game, META = ctx.GD.META;
const orig = new Set(Object.values(META).map((m) => m.n));
const games = new Map(); // nome → in quante partite compare
const perGame = [];
for (let g = 0; g < N; g++) {
  G.newGame();
  const seen = new Set();
  for (let r = 0; r < 400 && !G.state.over; r++) {
    G.simulate(1);
    for (const o of G.owners()) { const n = G.name(o); if (!orig.has(n)) seen.add(n); }
  }
  perGame.push(seen.size);
  for (const n of seen) games.set(n, (games.get(n) || 0) + 1);
}
const list = [...games].sort((a, b) => b[1] - a[1]);
const tot = list.reduce((s, x) => s + x[1], 0);
console.log(`partite: ${N} · nomi nuovi per partita: media ${(perGame.reduce((a, b) => a + b, 0) / N).toFixed(0)} · nomi diversi in totale: ${list.length}`);
for (const k of [50, 100, 200, 300, 500]) { const c = list.slice(0, k).reduce((s, x) => s + x[1], 0); console.log(`i ${k} nomi più frequenti coprono il ${Math.round((100 * c) / tot)}% delle apparizioni`); }
const once = list.filter((x) => x[1] === 1).length;
console.log(`nomi usciti in una sola partita: ${once}`);
console.log("\nPiù frequenti:"); for (const [n, c] of list.slice(0, 25)) console.log(String(c).padStart(3), n);
fs.writeFileSync(path.join(__dirname, "conta-nomi.txt"), list.map(([n, c]) => `${c}\t${n}`).join("\n"));
