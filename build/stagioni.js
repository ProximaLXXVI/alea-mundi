// Statistiche su stagioni simulate come quelle pubbliche (modalità Storia, economia accesa, 3 scontri a round).
// Uso: node build/stagioni.js [stagioni=6] [--testi 40]   → vincitori, durata, titoli mondiali, notizie a caso
const { caricaMotore } = require("../server/motore");
const N = +(process.argv[2] || 6), NT = process.argv.includes("--testi") ? +process.argv[process.argv.indexOf("--testi") + 1] : 0;
const out = [], testi = [];
let swings = 0, peace = 0, truce = 0, war = 0, ally = 0, dupWorld = 0, rounds = 0;
for (let s = 0; s < N; s++) {
  const G = caricaMotore(); G.newGame("storia"); G.settings.events.economy = true;
  if (process.argv.includes("--pubblica")) require("../server/genera").regole(G); // regole della partita pubblica
  const META = G.state && require("vm") && null;
  for (let r = 0; r < 600 && !G.state.over; r++) {
    while (G.state.fight < G.settings.fightsPerRound && !G.state.over) {
      const f = G.pickFight(); if (!f && G.calmRound && G.calmRound()) break; if (!f) { G.state.over = { winner: G.owners()[0], round: G.state.round }; break; }
      let res; do { res = G.roll(f); } while (res.winner === "tie");
      const o = G.apply(f, res);
      if (o.taken.length >= 100) swings++;
    }
    if (G.state.over) break;
    const ev = G.endRound(); rounds++;
    for (const e of ev) { if (e.type === "peace") peace++; if (e.type === "truce") truce++; if (e.type === "war") war++; if (e.type === "ally") ally++; }
    const w3 = G.owners().filter((o) => G.state.nations[o] && G.state.nations[o].tier === 3).length;
    if (w3 > 1) dupWorld++;
  }
  const w = G.state.over && G.state.over.winner;
  out.push(`stagione ${s + 1}: ${G.state.round} round, vince ${G.name(w)} (fondatore ${G.founder(w)}, capitale ${G.capital(w)})`);
  for (const n of G.state.news) testi.push(n.text);
}
console.log(out.join("\n"));
console.log(`round con >1 titolo mondiale: ${dupWorld} · scontri da 100+ territori: ${swings} · paci ${peace}, armistizi/tregue ${truce}, guerre annunciate ${war}, notizie di alleanze ${ally} (su ${rounds} round)`);
if (NT) { testi.sort(() => Math.random() - 0.5); console.log("\n" + testi.slice(0, NT).join("\n")); }
