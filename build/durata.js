// durata delle partite e fasi finali (quanti imperi restano e quanti round dura il finale)
const fs = require("fs"), path = require("path"), vm = require("vm");
const ctx = { console, Math, Date, JSON, Object, Array, Set, Map, Number, String, encodeURIComponent, performance };
ctx.window = ctx; ctx.localStorage = { getItem: () => null, setItem: () => {} };
vm.createContext(ctx);
for (const f of ["../vendor/topojson-client.min.js", "data.js", "flaggen.js", "names.js", "storici.js", "politica.js", "lore.js", "game.js", "flags.js"]) vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", f), "utf8"), ctx);
const G = ctx.GD.game, n = +(process.argv[2] || 4);
if (process.argv[3] === "nodip") G.settings.events.diplomacy = false;
for (let g = 0; g < n; g++) {
  G.newGame(); let r10 = null, fed = 0;
  while (!G.state.over && G.state.round < 15000) { const e = G.simulate(10); fed += e.news.filter((x) => x.type === "fed").length; if (!r10 && G.owners().length <= 10) r10 = G.state.round; }
  console.log(`round ${G.state.round} · 10 imperi rimasti al round ${r10} · fusioni ${fed} · vince ${G.name(G.state.over && G.state.over.winner)}`);
}
