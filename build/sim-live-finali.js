// Stagioni live riproducibili. La pressione simulata cambia tra un turno e l'altro.
const { caricaMotore } = require("../server/motore");
const genera = require("../server/genera");

function simula(seme, modo) {
  const random = Math.random;
  let r = seme >>> 0;
  Math.random = () => ((r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 4294967296);
  try {
    const G = caricaMotore();
    G.newGame("storia");
    genera.regoleLive(G);
    if (modo === "base") G.POT.REG_T = Infinity;
    if (modo !== "pressione3") { G.POT.REG_N = 2; if (modo !== "base") G.POT.REG_T = 8; }
    const simulaPressione = modo.startsWith("pressione");
    let scontri = 0, stalli = 0, pressati = 0, stalliPressati = 0, finestra = 0, azzerate = 0;
    let corsePrima = [];
    while (!G.state.over && G.state.round <= G.POT.FINE_MAX) {
      const pressione = {};
      while (G.state.fight < G.settings.fightsPerRound && !G.state.over) {
        const f = G.pickFight();
        if (!f && G.calmRound()) break;
        if (!f) throw new Error("Round senza scontro né pace");
        let l;
        do { l = G.roll(f); } while (l.winner === "tie");
        const p = G.pressioneFronte(f.ao, f.do), esito = G.apply(f, l);
        scontri++;
        if (p > 0) pressati++;
        if (esito.hold) {
          stalli++;
          if (p > 0) stalliPressati++;
        }
        if (simulaPressione) {
          const chiave = f.ao + "|" + f.do;
          pressione[chiave] = Math.max(0, Math.min(1, (pressione[chiave] ?? p) + (l.winner === "a" ? 0.28 : -0.45)));
        }
      }
      if (G.state.over) break;
      if (simulaPressione) {
        G.state.pressione = Object.fromEntries(Object.entries(G.state.pressione || {}).map(([k, p]) => [k, p * 0.8]));
        Object.assign(G.state.pressione, pressione);
      }
      G.endRound();
      const corse = G.POT.corsaVittoria();
      const prec = corsePrima.filter((c) => c.turniTenuti > 0);
      if (prec.some((p) => !corse.some((c) => c.nome === p.nome && c.turniTenuti >= p.turniTenuti))) azzerate++;
      if (corse.some((c) => c.turniTenuti > 0)) finestra++;
      corsePrima = corse;
    }
    const fine = G.state.over;
    return { seme, modo, finale: fine?.kind || (fine ? "impero" : "aperta"), turno: fine?.round || G.state.round,
      scontri, stalli, pressati, stalliPressati, finestra, azzerate };
  } finally {
    Math.random = random;
  }
}

if (require.main === module) {
  const modo = process.argv[2] || "pressione", n = Number(process.argv[3] || 3);
  if (!["base", "regioni", "pressione", "pressione3"].includes(modo) || !Number.isInteger(n) || n < 1) throw new Error("Uso: sim-live-finali.js [base|regioni|pressione|pressione3] [stagioni]");
  for (let i = 0; i < n; i++) console.log(JSON.stringify(simula(20261123 + i, modo)));
}
module.exports = { simula };
