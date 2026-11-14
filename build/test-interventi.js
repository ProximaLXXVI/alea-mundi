// Prova degli interventi degli spettatori (server/interventi.js) sul motore con le regole pubbliche: gioca qualche round,
// poi prova ogni tipo su un bersaglio valido e controlla l'effetto; infine gioca altri round per vedere che non si rompa nulla.
// Uso: node build/test-interventi.js [round prima=60]
const { caricaMotore } = require("../server/motore");
const genera = require("../server/genera"), P = require("../server/patch"), INT = require("../server/interventi");
const R0 = +(process.argv[2] || 60);
const G = caricaMotore(); G.newGame("storia"); genera.regole(G);
const gioca = (n) => { const g = genera(G, P, n); return g; };
gioca(R0);
const st = G.state, own = st.owner;
const cnt = {}; for (const id in own) cnt[own[id]] = (cnt[own[id]] || 0) + 1;
const owners = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a]);
const guerra = () => { for (const k in st.dip || {}) { const i = k.indexOf("|"), a = k.slice(0, i), b = k.slice(i + 1); if (cnt[a] && cnt[b] && G.atWar(a, b)) return [G.capital(a), G.capital(b)]; } return null; };
// prepara i bersagli: una guerra, un conquistatore, una calamità
let w = guerra();
if (!w) { G.setRel(owners[0], owners[1], { t: "war", n: 0, s: {} }); w = [G.capital(owners[0]), G.capital(owners[1])]; }
const big = owners[0];
G.lead(big).c = "conq";
(st.mods[owners[2]] = st.mods[owners[2]] || []).push({ m: 0.8, until: st.round + 3, label: "Carestia" });
const stab0 = G.pol(owners[3]).stab;
const coda = [
  { n: 1, tipo: "contrabbando", a: w[0], b: w[1] },
  { n: 2, tipo: "fuga", a: G.capital(big) },
  { n: 3, tipo: "opposizione", a: G.capital(owners[3]) },
  { n: 4, tipo: "aiuti", a: G.capital(owners[2]) },
  { n: 5, tipo: "mercenari", a: G.capital(owners[4]) },
];
let out = INT.applica(G, coda);
console.log("eseguiti", out.eseguiti, "scartati", out.scartati);
for (const e of out.eventi) console.log(" ·", e.text);
console.log("stabilità opposizione:", Math.round(stab0), "→", Math.round(G.pol(owners[3]).stab));
console.log("carestia tolta:", !(st.mods[owners[2]] || []).some((m) => m.label === "Carestia"));
console.log("mercenari:", st.merc, "· forza", JSON.stringify(G.pairMod(owners[4], owners[5])));
console.log("coalizione contro il conquistatore:", !!(st.coal && st.coal[big]));
const nero = st.eco.r.find((t) => t.k === "nero");
console.log("rotta nera:", nero ? `${G.routeName(nero)} via ${G.name(nero.hn)} · ${nero.v} mld · viva ${G.routeLive(nero)}` : "nessuna (nessun neutrale in comune)");
// seconda coda: denuncia e mediazione
w = guerra();
out = INT.applica(G, [...(nero ? [{ n: 6, tipo: "denuncia", a: String(nero.id) }] : []), ...(w ? [{ n: 7, tipo: "mediazione", a: w[0], b: w[1] }] : [])]);
for (const e of out.eventi) console.log(" ·", e.text);
// il gioco continua senza errori
const g = gioca(10);
const sc = g.passi.filter((p) => p.k === "scontro").length;
console.log(`altri 10 round: ${sc} scontri · mercenari rimasti: ${JSON.stringify(st.merc || {})}`);
