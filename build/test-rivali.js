// Rivalità storiche su stagioni simulate con le regole pubbliche: quante nascono, tra chi, quanto durano le stagioni.
// Uso: node build/test-rivali.js [stagioni=6]
const { caricaMotore } = require("../server/motore");
const N = +(process.argv[2] || 6);
let nate = 0, chiuse = 0, rounds = 0, scontriRiv = 0, scontri = 0;
const esempi = [];
for (let s = 0; s < N; s++) {
  const G = caricaMotore(); G.newGame("storia"); G.settings.events.economy = true;
  require("../server/genera").regole(G);
  for (let r = 0; r < 600 && !G.state.over; r++) {
    while (G.state.fight < G.settings.fightsPerRound && !G.state.over) {
      const f = G.pickFight(); if (!f) { G.state.over = { winner: G.owners()[0], round: G.state.round }; break; }
      scontri++; if (G.rival(f.ao, f.do)) scontriRiv++;
      let res; do { res = G.roll(f); } while (res.winner === "tie");
      const o = G.apply(f, res);
      for (const e of o.dip || []) if (e.type === "rival") { if (/^Fine/.test(e.text)) chiuse++; else nate++; esempi.push(`S${s + 1} R${G.state.round}: ${e.text}`); }
    }
    if (G.state.over) break;
    G.endRound(); rounds++;
  }
  console.log(`stagione ${s + 1}: ${G.state.round} round, vince ${G.name(G.state.over && G.state.over.winner)}`);
}
console.log(`rivalità nate ${nate} (${(nate / N).toFixed(1)} a stagione), chiuse con un'eliminazione ${chiuse}; scontri tra rivali ${((100 * scontriRiv) / scontri).toFixed(1)}%; round medi ${(rounds / N).toFixed(0)}`);
console.log(esempi.slice(0, 25).join("\n"));
