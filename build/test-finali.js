// Stagioni simulate con leader, coalizioni e finali (js/potenze.js): come finiscono, quanto durano, quante coalizioni,
// piani di conquista, round di pace. Uso: node build/test-finali.js [stagioni=10] [--testi 30]
const { caricaMotore } = require("../server/motore");
const genera = require("../server/genera");
const N = +(process.argv[2] || 10), NT = process.argv.includes("--testi") ? +process.argv[process.argv.indexOf("--testi") + 1] : 0;
const tipi = {}, testi = [];
let tot = { round: 0, coal: 0, coalWin: 0, plan: 0, calm: 0, leader: 0, eq: 0, totale: 0, congresso: 0, ms: 0 };
for (let s = 0; s < N; s++) {
  const G = caricaMotore(); G.newGame("storia"); genera.regole(G);
  const t0 = Date.now();
  let calm = 0, maxEq = 0, maxCalm = 0, snap = "";
  for (let r = 0; r < 700 && !G.state.over; r++) {
    while (G.state.fight < G.settings.fightsPerRound && !G.state.over) {
      const f = G.pickFight();
      if (!f && G.calmRound()) { calm++; break; }
      if (!f) { G.state.over = { winner: G.owners()[0], round: G.state.round }; break; }
      let res; do { res = G.roll(f); } while (res.winner === "tie");
      G.apply(f, res);
      if (f.why) testi.push("CB " + f.why);
    }
    if (G.state.over) break;
    const ev = G.endRound();
    if (G.state.eq) maxEq = Math.max(maxEq, G.state.round - G.state.eq.since);
    maxCalm = Math.max(maxCalm, G.state.calmN || 0);
    if (!snap && G.owners().length <= 8) { const c = {}; for (const id in G.state.owner) c[G.state.owner[id]] = (c[G.state.owner[id]] || 0) + 1; const T = Object.keys(G.state.owner).length; snap = `r${G.state.round}: ` + Object.values(c).sort((a, b) => b - a).map((x) => Math.round((100 * x) / T) + "%").join(" "); }
    for (const e of ev) {
      if (e.type === "coal" && /^(Grande|Nasce)/.test(e.text)) tot.coal++;
      if (e.type === "coal" && /^Vittoria/.test(e.text)) tot.coalWin++;
      if (e.type === "plan") tot.plan++;
      if (e.type === "leader") tot.leader++;
      if (e.type === "eq") tot.eq++;
      if (/^Guerra totale/.test(e.text)) tot.totale++;
      if (/^Congresso/.test(e.text)) tot.congresso++;
      if (["coal", "plan", "leader", "eq", "end"].includes(e.type) || /^(Guerra totale|Congresso|Fine della guerra|Il mondo in pace)/.test(e.text)) testi.push(e.text);
    }
  }
  const ms = Date.now() - t0;
  const o = G.state.over || {}, k = o.kind || "impero";
  tipi[k] = (tipi[k] || 0) + 1;
  tot.round += G.state.round; tot.calm += calm; tot.ms += ms;
  console.log(`stagione ${s + 1}: ${k}, ${G.state.round} round, ${o.podio ? "podio " + o.podio.map((x) => G.name(x)).join(" · ") : "vince " + G.name(o.winner)} · ${Math.round(ms / G.state.round)} ms/round · equilibrio max ${maxEq} · pace max ${maxCalm} · a 8 imperi ${snap} · imperi alla fine ${G.owners().length}`);
}
console.log(`\nfinali: ${JSON.stringify(tipi)} · round medi ${Math.round(tot.round / N)} · round di pace ${tot.calm} · coalizioni ${tot.coal} (vinte ${tot.coalWin}) · piani ${tot.plan} · notizie leader ${tot.leader} · guerre fredde ${tot.eq} · guerre totali ${tot.totale} · congressi ${tot.congresso}`);
if (NT) { testi.sort(() => Math.random() - 0.5); console.log("\n" + [...new Set(testi)].slice(0, NT).join("\n")); }
