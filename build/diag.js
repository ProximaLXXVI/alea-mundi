// partita lunga: cosa succede nel finale (eventi per tipo dopo la guerra finale)
const fs = require("fs"), path = require("path"), vm = require("vm");
const ctx = { console, Math, Date, JSON, Object, Array, Set, Map, Number, String, encodeURIComponent, performance };
ctx.window = ctx; ctx.localStorage = { getItem: () => null, setItem: () => {} };
vm.createContext(ctx);
for (const f of ["../vendor/topojson-client.min.js", "data.js", "flaggen.js", "names.js", "storici.js", "politica.js", "lore.js", "game.js", "flags.js"]) vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", f), "utf8"), ctx);
const G = ctx.GD.game;
for (let g = 0; g < 6; g++) {
  G.newGame(); const by = {}; let owners = [];
  while (!G.state.over && G.state.round < 15000) {
    const e = G.simulate(50);
    if (G.state.finale) for (const n of e.news) by[n.type] = (by[n.type] || 0) + 1;
    if (G.state.finale && G.state.round % 500 < 50) owners.push(G.owners().length + "@" + G.state.round);
  }
  console.log(`round ${G.state.round} finale da ${G.state.finale} ·`, JSON.stringify(by), "· imperi:", owners.slice(0, 12).join(" "));
}
