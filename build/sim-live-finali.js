// Stagioni live riproducibili. La pressione simulata cambia tra un turno e l'altro.
const { caricaMotore } = require("../server/motore");
const genera = require("../server/genera");
const DIR = require("../server/diretta");
const PATCH = require("../server/patch");

function simulaDiretta(G, limite, durata) {
  const limiteOriginale = DIR.P.MAX_TURNO;
  DIR.P.MAX_TURNO = limite;
  const totali = { scontri: 0, conquiste: 0, applicate: 0, cicliAlLimite: 0 };
  let precedente, giorno, cicli = 0;
  try {
    while (cicli < durata && !G.state.over) {
      cicli++;
      const fronti = DIR.fronti(G, 12);
      const mondo = { ...DIR.mondoDiretta(G), mappa: { ...G.state.owner } };
      const presi = [], slotPerCiclo = 30 * 60_000 / DIR.SLOT;
      for (let i = 0; i < slotPerCiclo; i++) {
        precedente = DIR.risolvi({ turno: "S01E" + cicli, F: fronti, prev: precedente, k: slotPerCiclo * cicli + i, mondo });
        if (!precedente.vuoto) totali.scontri++;
        if (precedente.sfondamento) presi.push(precedente.sfondamento);
      }
      totali.conquiste += presi.length;
      if (presi.length === limite) totali.cicliAlLimite++;
      G.settings.fightsPerRound = 3 + Math.floor(Math.random() * 5);
      genera(G, PATCH, 1, { pre: () => {
        const cambi = DIR.applicaSfondamenti(G, presi, precedente.press);
        totali.applicate += cambi.length;
        return cambi.map((x) => ({ text: x.testo, o: x.o, type: "war" }));
      } });
      if (cicli === 48 || G.state.over && !giorno) {
        const imperi = G.owners();
        giorno = { cicli, ...totali, imperi: imperi.length, imperoPiuGrande: Math.max(...imperi.map((o) => G.ownedBy(o).length)) };
      }
    }
    return { limite, cicli, giorno, finale: G.state.over?.kind || (G.state.over ? "impero" : "aperta") };
  } finally {
    DIR.P.MAX_TURNO = limiteOriginale;
  }
}

function simula(seme, modo, durata = 400) {
  const random = Math.random;
  let r = seme >>> 0;
  Math.random = () => ((r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 4294967296);
  try {
    const G = caricaMotore();
    G.newGame("storia");
    genera.regoleLive(G);
    if (modo.startsWith("diretta")) return { seme, ...simulaDiretta(G, Number(modo.slice(7)), durata) };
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
  const modo = process.argv[2] || "pressione", n = Number(process.argv[3] || 3), durata = Number(process.argv[4] || 400);
  const modalita = ["base", "regioni", "pressione", "pressione3", "diretta40", "diretta24", "diretta16"];
  if (!modalita.includes(modo) || !Number.isInteger(n) || n < 1 || !Number.isInteger(durata) || durata < 1) {
    throw new Error("Uso: sim-live-finali.js [base|regioni|pressione|pressione3|diretta40|diretta24|diretta16] [stagioni] [cicli diretta]");
  }
  const primoSeme = modo.startsWith("diretta") ? 20261124 : 20261123;
  for (let i = 0; i < n; i++) console.log(JSON.stringify(simula(primoSeme + i, modo, durata)));
}
module.exports = { simula };
