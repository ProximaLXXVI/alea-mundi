// Audit: per ogni unione/rivendicazione prova fondatori e combinazioni casuali di membri e mostra i nomi che escono
const fs = require("fs"), path = require("path"), vm = require("vm");
const ctx = { console, Math, Date, JSON, Object, Array, Set, Map, Number, String, encodeURIComponent, performance };
ctx.window = ctx; ctx.localStorage = { getItem: () => null, setItem: () => {} };
vm.createContext(ctx);
for (const f of ["../vendor/topojson-client.min.js", "data.js", "flaggen.js", "names.js", "storici.js", "politica.js", "lore.js", "game.js", "flags.js"]) vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", f), "utf8"), ctx, { filename: f });
const G = ctx.GD.game, P = ctx.GD_POLITICA, L = ctx.GD_LORE, META = ctx.GD.META;
const seen = new Map();
const IDEOS = ["lib", "con", "soc", "naz", "com", "isl", "mil", "mon"];
const GOVS = { lib: "R", con: "R", soc: "R", naz: "D", com: "C", isl: "I", mil: "G", mon: "A" };
const pools = [...P.UNIONS.map((u) => u.m), ...L.CLAIMS.filter((c) => c.m !== "*").map((c) => [c.k, ...c.m])];
for (let i = 0; i < 40000; i++) {
  const pool = pools[i % pools.length].filter((x) => META[x]);
  const f = pool[Math.floor(Math.random() * pool.length)];
  const k = 1 + Math.floor(Math.random() * Math.min(4, pool.length - 1));
  const others = pool.filter((x) => x !== f).sort(() => Math.random() - 0.5).slice(0, k);
  G.newGame(); G.state.since = {}; for (const id in G.state.owner) if (G.state.owner[id] !== id && id === f) G.state.owner[id] = f;
  for (const x of others) G.state.owner[x] = f;
  const ide = IDEOS[i % IDEOS.length];
  G.state.nations[f] = { home: f, n0: META[f].n, gov: GOVS[ide], born: 1 };
  G.pol(f).ideo = ide;
  G.updateTitle(f, true);
  const n = G.name(f);
  if (n === META[f].n) continue;
  const key = META[f].n + " → " + n;
  if (!seen.has(key)) seen.set(key, `${ide} + ${others.map((x) => META[x].n).join(", ")}`);
}
for (const [k, v] of [...seen].sort()) console.log(k.padEnd(70), "|", v);
console.log("\ncombinazioni diverse:", seen.size);
