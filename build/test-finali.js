function verificaLive() {
  const assert = require("node:assert/strict");
  const { caricaMotore } = require("../server/motore");
  const genera = require("../server/genera");

  const G = caricaMotore();
  G.newGame("storia");
  genera.regoleLive(G);
  const round = () => { const ev = []; G.checkEnd(ev); G.state.round++; return ev; };

  // Su un salvataggio precedente la pressione assente equivale a zero.
  assert.equal(G.pressioneFronte("ITA", "FRA"), 0);
  G.state.pressione = { "ITA|FRA": 1, "FRA|ITA": 0.25 };
  assert.equal(G.pressioneFronte("ITA", "FRA"), 1);
  assert.equal(G.pressioneFronte("FRA", "ITA"), 0.25);
  const scontro = { a: "ITA", d: "FRA", ao: "ITA", do: "FRA" };
  const tiro = { winner: "a", apts: 18, dpts: 17 };
  const originalRandom = Math.random;
  try {
    Math.random = () => 0.1;
    const prima = JSON.parse(JSON.stringify(G.state));
    delete G.state.pressione;
    assert.equal(G.apply(scontro, tiro).hold, true);
    G.state = prima;
    assert.equal(Boolean(G.apply(scontro, tiro).hold), false);
  } finally {
    Math.random = originalRandom;
  }

  // Portiamo una coalizione alla maggioranza in tre aree, poi rompiamo l'alleanza.
  G.newGame("storia");
  genera.regoleLive(G);
  const europe = ["ITA", "FRA", "DEU", "AUT", "CHE", "POL", "PRT", "ESP", "BEL", "NLD", "DNK", "SWE", "NOR", "UKR", "GRC", "ROU", "IRL", "GBR", "ISL", "SVK", "CZE", "SVN", "HRV", "BGR", "FIN", "EST", "LVA", "LTU", "ALB", "BIH", "SRB", "MKD", "MNE", "MDA", "AND", "LUX"];
  const america = ["BRA", "ARG", "CHL", "PER", "COL", "BOL", "URY", "PRY", "ECU", "VEN", "GUY", "SUR"];
  for (const id of europe) if (id in G.state.owner) G.state.owner[id] = "ITA";
  for (const id of america) if (id in G.state.owner) G.state.owner[id] = "BRA";
  for (const id of ["DZA", "EGY", "LBY", "MAR", "SDN", "TUN", "ESH"]) if (id in G.state.owner) G.state.owner[id] = "ITA";
  G.setRel("ITA", "BRA", { t: "ally" });
  round();
  const posizione = G.POT.corsaVittoria().find((c) => c.servono === 0);
  assert.ok(posizione);
  assert.deepEqual(Object.keys(posizione), ["o", "nome", "regioni", "servono", "turniTenuti", "turniServono", "dove"]);
  assert.equal(posizione.turniTenuti, 1);
  assert.ok(posizione.dove.length > 0);
  G.setRel("ITA", "BRA", { t: "peace" });
  round();
  assert.equal(G.POT.corsaVittoria().some((c) => c.servono === 0), false);
  G.setRel("ITA", "BRA", { t: "ally" });
  for (let i = 1; i < G.POT.REG_T; i++) {
    round();
    assert.ok(!G.state.over);
    assert.equal(G.POT.corsaVittoria()[0].turniTenuti, i);
  }
  const finale = round();
  assert.equal(G.state.over.kind, "regionale");
  assert.deepEqual(Array.from(G.state.over.podio).sort(), ["BRA", "ITA"]);
  assert.ok(finale.some((e) => e.type === "end"));
  console.log("Stagione conclusa per controllo regionale:", G.state.over.podio.map((o) => G.name(o)).join(" + "));
  console.log("Pressione direzionale, stallo, continuità, scioglimento e nuovo conteggio verificati.");
}
verificaLive();
if (process.argv.includes("--regionale")) process.exit(0);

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
