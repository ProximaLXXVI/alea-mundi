// Taratura delle regole delle potenze (js/potenze.js): gioca stagioni simulate con valori diversi di G.POT, in parallelo.
// Uso: node build/tara.js [stagioni=16] '{"COAL_W":2}' '{"COAL_W":3}' …   (senza configurazioni: i valori attuali)
// Stampa per ogni configurazione: tipi di finale, round medi/mediani/massimi, stagioni oltre 210 round (2 settimane).
const { fork } = require("child_process");
if (process.argv[2] === "--figlio") {
  const { caricaMotore } = require("../server/motore"), genera = require("../server/genera");
  const pot = JSON.parse(process.argv[3]);
  const G = caricaMotore(); G.newGame("storia"); genera.regole(G); Object.assign(G.POT, pot); G._dbg = {};
  for (let r = 0; r < 500 && !G.state.over; r++) {
    while (G.state.fight < G.settings.fightsPerRound && !G.state.over) {
      const f = G.pickFight(); if (!f && G.calmRound()) break; if (!f) { G.state.over = { winner: G.owners()[0], round: G.state.round }; break; }
      let res; do { res = G.roll(f); } while (res.winner === "tie"); G.apply(f, res);
    }
    if (!G.state.over) for (const e of G.endRound()) if ((!e.minor || e.type === "nero") && ["coal", "leader", "plan", "eq", "war", "peace", "nero", "coup"].includes(e.type) || e.type === "nero") { const k = "n_" + e.type + (/^Scoperta|^Contrabbando smascherato/.test(e.text) ? "S" : /^(Grande|Nasce)/.test(e.text) ? "+" : /^Guerra totale/.test(e.text) ? "T" : /^Congresso/.test(e.text) ? "C" : ""); G._dbg[k] = (G._dbg[k] || 0) + 1; }
    const c = {}; for (const id in G.state.owner) c[G.state.owner[id]] = (c[G.state.owner[id]] || 0) + 1;
    const top = Math.max(...Object.values(c)) / Object.keys(G.state.owner).length;
    for (const t of [25, 50, 75, 90]) if (top * 100 >= t && G._dbg["p" + t] == null) G._dbg["p" + t] = G.state.round;
  }
  process.send({ kind: (G.state.over && G.state.over.kind) || "impero", round: G.state.round, cap: G.state.round >= G.POT.FINE_MAX, dbg: G._dbg });
  process.exit(0);
}
const N = +(process.argv[2] || 16), confs = process.argv.slice(3).length ? process.argv.slice(3) : ["{}"];
const CPU = Math.max(1, require("os").cpus().length - 1);
(async () => {
  for (const c of confs) {
    const res = [];
    let next = 0;
    await new Promise((done) => {
      let run = 0;
      const go = () => {
        if (next >= N && !run) return done();
        while (run < CPU && next < N) {
          next++; run++;
          const ch = fork(__filename, ["--figlio", c], { silent: true });
          ch.on("message", (m) => res.push(m));
          ch.on("exit", () => { run--; go(); });
        }
      };
      go();
    });
    const k = {}, dbg = {}; for (const r of res) { k[r.kind] = (k[r.kind] || 0) + 1; for (const x in r.dbg) if (x[0] !== "p" || x === "piani") dbg[x] = (dbg[x] || 0) + r.dbg[x]; }
    if (process.env.FASI) for (const r of res.sort((a, b) => a.round - b.round)) console.log(`  ${r.kind} ${r.round}: 25%@${r.dbg.p25} 50%@${r.dbg.p50} 75%@${r.dbg.p75} 90%@${r.dbg.p90}`);
    const rs = res.map((r) => r.round).sort((a, b) => a - b);
    console.log(`${c} → ${JSON.stringify(k)} · round medi ${Math.round(rs.reduce((a, b) => a + b, 0) / rs.length)}, mediana ${rs[rs.length >> 1]}, max ${rs[rs.length - 1]} · oltre 210: ${rs.filter((x) => x > 210).length}/${rs.length} · scadenza: ${res.filter((r) => r.cap).length} · per stagione ${JSON.stringify(Object.fromEntries(Object.entries(dbg).map(([k, v]) => [k, Math.round((v / res.length) * 10) / 10])))}`);
  }
})();
