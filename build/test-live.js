// Prova del mondo live (Andrea 16/11): regole live (5 scontri a turno, stallo al fronte, fine di sicurezza) e reazione del mondo.
// Uso: node build/test-live.js [stagioni=12]
// 1) stagioni intere con genera() e genera.regoleLive: durata in giorni (48 turni al giorno), tipi di finale, stalli, errori
// 2) reazione del mondo: tanti interventi contro lo stesso impero → solidarietà; tanti a favore → coalizione o diffidenza
const { fork } = require("child_process");
const path = require("path");
const R = path.join(__dirname, "..");

if (process.argv[2] === "--figlio") {
  const { caricaMotore } = require(R + "/server/motore"), genera = require(R + "/server/genera"), P = require(R + "/server/patch");
  if (process.env.STALLO) genera.LIVE.STALLO = +process.env.STALLO; // prove di taratura: STALLO=0.45 node build/test-live.js
  const G = caricaMotore(); G.newGame("storia"); genera.regoleLive(G);
  let scontri = 0, stalli = 0, coppie = 0, err = null;
  try {
    while (!G.state.over && G.state.round < 2000) {
      const ep = genera(G, P, 1);
      for (const p of ep.passi) if (p.k === "scontro") {
        if (p.altroFronte) coppie++;
        for (const f of p.altroFronte ? [p, p.altroFronte] : [p]) {
          scontri++;
          if (f.out.hold) stalli++;
        }
      }
    }
  } catch (e) { err = String(e && e.stack || e); }
  process.send({ kind: (G.state.over && G.state.over.kind) || "impero", round: G.state.round, scontri, stalli, coppie, err });
  process.exit(0);
}

function provaReazione() {
  const { caricaMotore } = require(R + "/server/motore"), genera = require(R + "/server/genera"), INT = require(R + "/server/interventi");
  const esito = { solidarieta: 0, coalizione: 0, diffidenza: 0, nessuna: 0, prove: 0 };
  const testi = new Set();
  for (let k = 0; k < 40; k++) {
    const G = caricaMotore(); G.newGame("storia"); genera.regoleLive(G);
    const big = G.ranking("pop")[0].o, contro = k % 2 === 0;
    let n = 0, reaz = null;
    // 3 turni, 2 interventi a turno sullo stesso impero (il massimo per turno): alla quinta spinta scatta la prova
    for (let t = 0; t < 3 && !reaz; t++) {
      const coda = [{ n: ++n, tipo: contro ? "crisi" : "sostegno", a: big }, { n: ++n, tipo: contro ? "opposizione" : "mercenari", a: big }];
      const out = INT.applica(G, coda);
      reaz = out.eventi.find((e) => e.type === "reazione") || null;
      G.state.round++;
    }
    esito.prove++;
    if (!reaz) esito.nessuna++;
    else { testi.add(reaz.text.replace(/: .*?(forza|i vicini)/, ": … $1")); if (/solidariet/.test(reaz.text)) esito.solidarieta++; else if (/coalizz/.test(reaz.text)) esito.coalizione++; else esito.diffidenza++; }
  }
  const pr = [1, 49, 97, 145, 193, 241, 289, 337, 400].map((r) => `turno ${r} (giorno ${Math.floor((r - 1) / 48) + 1}): ${Math.round(INT.probReazione(r) * 100)}%`);
  console.log("Reazione del mondo, probabilità per giorno:\n  " + pr.join("\n  "));
  console.log("Reazione del mondo su 40 prove (metà contro, metà a favore, primo giorno → attesa ~90%):", JSON.stringify(esito));
  for (const t of testi) console.log("  es.", t);
  return esito.prove - esito.nessuna > 0;
}

if (require.main === module) {
  const N = +(process.argv[2] || 12), CPU = Math.max(1, require("os").cpus().length - 1), res = [];
  let next = 0, run = 0;
  const fine = () => {
    const rs = res.map((r) => r.round).sort((a, b) => a - b), g = (x) => (x / 48).toFixed(1);
    const k = {}; res.forEach((r) => (k[r.kind] = (k[r.kind] || 0) + 1));
    const errori = res.filter((r) => r.err);
    const sc = res.reduce((s, r) => s + r.scontri, 0), st = res.reduce((s, r) => s + r.stalli, 0);
    console.log(`Stagioni live: ${res.length} · finali ${JSON.stringify(k)} · giorni mediana ${g(rs[rs.length >> 1])} (min ${g(rs[0])}, max ${g(rs[rs.length - 1])}) · scontri a stagione ~${Math.round(sc / res.length)} · stalli ${Math.round((st / sc) * 100)}% degli scontri · ${res.reduce((s, r) => s + r.coppie, 0)} coppie simultanee · errori ${errori.length}`);
    for (const e of errori.slice(0, 3)) console.log(e.err);
    const okR = provaReazione();
    process.exit(errori.length || !okR ? 1 : 0);
  };
  const go = () => {
    if (next >= N && !run) return fine();
    while (run < CPU && next < N) {
      next++; run++;
      const ch = fork(__filename, ["--figlio"], { silent: true });
      ch.on("message", (m) => res.push(m));
      ch.on("exit", () => { run--; go(); });
    }
  };
  go();
}
