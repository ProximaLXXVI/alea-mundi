// Durata della stagione nel Live a 15 minuti: solo diretta (uno scontro ogni 15 minuti) dalla mappa pubblicata.
// Uso: node build/sim-live15.js --dati cartella [--prove 20] [--max 200000]
// Misura quanti scontri servono perché un impero prenda tutti i territori, senza gli eventi del motore (secessioni, rivolte):
// è il limite inferiore della durata. Gli eventi che creano nuove nazioni la allungano (vedi turni nel test).
const fs = require("fs"), path = require("path");
const DIR = require("../server/diretta");
const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };
const u = JSON.parse(fs.readFileSync(path.join(arg("dati"), "ultimo.json"), "utf8"));
const prove = +arg("prove", 20), MAX = +arg("max", 200000);
const mondo0 = { mappa: u.mappa, adj: u.diretta.adj, cap: u.diretta.cap, classica: { ...u.diretta.classica, passo: 30, stagione: "SIM" } };
const ris = [];
for (let p = 0; p < prove; p++) {
  const mondo = { ...mondo0, mappa: { ...u.mappa } };
  let n = 0, rotti = 0, k = 0;
  for (; n < MAX; n++) {
    k += 30;
    const r = DIR.risolvi({ turno: "SIM" + p, k, mondo, segreto: "simulazione-durata-" + p + "-" + n });
    if (r.vuoto) break;
    if (r.scontro.pattoRotto) rotti++;
    if (r.sfondamento) for (const t of r.sfondamento.ids) mondo.mappa[t] = r.sfondamento.o;
    if (r.mondoUnito) { n++; break; }
  }
  const imperi = new Set(Object.values(mondo.mappa)).size;
  ris.push({ n, imperi, rotti });
}
const fin = ris.filter((r) => r.imperi === 1).map((r) => r.n).sort((a, b) => a - b);
const giorni = (n) => (n / 96).toFixed(0);
console.log(`territori ${Object.keys(u.mappa).length}, imperi all'inizio ${new Set(Object.values(u.mappa)).size}`);
console.log(`prove ${prove}: finite ${fin.length}` + (fin.length ? `, scontri mediana ${fin[fin.length >> 1]} (${giorni(fin[fin.length >> 1])} giorni), min ${fin[0]} (${giorni(fin[0])} g), max ${fin.at(-1)} (${giorni(fin.at(-1))} g)` : ""));
console.log(`patti rotti per stallo (media): ${(ris.reduce((s, r) => s + r.rotti, 0) / prove).toFixed(1)}`);
const aperte = ris.filter((r) => r.imperi > 1);
if (aperte.length) console.log(`non finite entro ${MAX} scontri: ${aperte.length} (imperi rimasti ${aperte.map((r) => r.imperi).join(", ")})`);

// --motore N: anche il motore, un turno ogni 30 minuti (1 round, come il timer) con i suoi eventi, per N turni al massimo
if (process.argv.includes("--motore")) {
  const { caricaMotore } = require("../server/motore");
  const genera = require("../server/genera"), P = require("../server/patch");
  const st0 = JSON.parse(fs.readFileSync(path.join(arg("dati"), "stato.json"), "utf8"));
  const turni = +arg("motore", 2000), t0 = Date.now();
  for (let p = 0; p < +arg("prove-motore", 3); p++) {
    const G = caricaMotore();
    G.state = JSON.parse(JSON.stringify(st0.state));
    G.nuoviTerritori?.(); G.buildAdj();
    genera.regoleLive15(G);
    let k = 0, t = 0, picco = 0, nati = 0;
    const traccia = [];
    for (; t < turni && !G.state.over; t++) {
      const mondo = { ...DIR.mondoClassico(G, { passo: 30, stagione: "SIM" }), mappa: { ...G.state.owner } };
      let prev = null; const presi = [];
      for (let j = 0; j < 2; j++) {
        k += 30;
        const r = DIR.risolvi({ turno: "T" + t, prev, k, mondo, segreto: "simulazione-motore-" + p + "-" + k });
        if (r.sfondamento) presi.push(r.sfondamento);
        prev = r;
      }
      const prima = G.owners().length;
      genera(G, P, 1, { pre: () => { DIR.applicaSfondamenti(G, presi, {}); const e = genera.chiudiSeUnico(G); return e ? [e] : []; } });
      const dopo = G.owners().length;
      if (dopo > prima) nati += dopo - prima;
      picco = Math.max(picco, dopo);
      if (t % 96 === 0) traccia.push(dopo);
    }
    const c = {}; for (const id in G.state.owner) c[G.state.owner[id]] = (c[G.state.owner[id]] || 0) + 1;
    const max = Math.max(...Object.values(c));
    console.log(`motore prova ${p}: ${G.state.over ? "FINITA" : "aperta"} dopo ${t} turni (${(t / 48).toFixed(1)} giorni), imperi ${G.owners().length} (picco ${picco}), il più grande ${max}/${Object.keys(G.state.owner).length}, imperi ogni 2 giorni: ${traccia.join(" ")} · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
}
