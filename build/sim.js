// Simulazione senza browser: velocità e durata media delle partite
// Uso: node sim.js [partite] [frequenzaEventi]
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const ctx = { console, Math, Date, JSON, Object, Array, Set, Map, Number, String, encodeURIComponent, performance };
ctx.window = ctx;
ctx.localStorage = { getItem: () => null, setItem: () => {} };
vm.createContext(ctx);
for (const f of ["../vendor/topojson-client.min.js", "data.js", "flaggen.js", "names.js", "storici.js", "politica.js", "lore.js", "game.js"]) vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", f), "utf8"), ctx, { filename: f });
ctx.FLAG_DATA = {};
const G = ctx.GD.game;
const games = +(process.argv[2] || 5), freq = +(process.argv[3] || 1);
G.settings.events.freq = freq; if (freq === 0) G.settings.events.on = false; if (process.argv[4]) G.settings.attackerPick = process.argv[4]; G.settings.takes = process.argv[5] || "country";
for (let g = 0; g < games; g++) {
  G.newGame();
  const t0 = Date.now();
  let rounds = 0, news = 0, max = 0;
  while (!G.state.over && rounds < 20000) {
    const e = G.simulate(10);
    rounds += 10; news += e.news.length;
    max = Math.max(max, G.owners().length);
    if (rounds % 500 === 0) process.stdout.write(`  r${rounds}: ${G.owners().length} imperi, leader ${G.ranking("count")[0].count} territori\n`);
  }
  const o = G.state.over;
  console.log(`partita ${g + 1}: ${o ? "vince " + G.name(o.winner) + " al round " + o.round + " (" + o.total + " scontri)" : "NON FINITA"} · eventi ${news} · nazioni nate ${Object.keys(G.state.nations).length} · ${Date.now() - t0} ms`);
}
