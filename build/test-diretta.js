// Prova della diretta veloce: uno scontro ogni 30 secondi, dadi che si fermano insieme,
// due fronti proposti durante il lancio, voto, sostegno che entra nello scontro dopo, stesso esito per due spettatori.
// Serve il server locale con l'API: node build/web-build.js --dati dati && node build/live-serve.mjs 8380
// Uso: node build/test-diretta.js [porta=8380] [secondi=125] → build/shots/diretta-*.png
const path = require("path"), fs = require("fs"), puppeteer = require("puppeteer-core");
const PORT = process.argv[2] || 8380, SEC = +(process.argv[3] || 125);
const BASE = `http://127.0.0.1:${PORT}/`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const SHOTS = path.join(__dirname, "shots");
fs.mkdirSync(SHOTS, { recursive: true });
let errori = 0;
const ok = (c, msg) => { console.log((c ? "ok   " : "NO   ") + msg); if (!c) errori++; };

async function apri(b, W, H, id) {
  const p = await b.newPage();
  await p.setViewport({ width: W, height: H, deviceScaleFactor: 1, isMobile: W < 700, hasTouch: W < 700 });
  p.errs = [];
  p.on("pageerror", (e) => p.errs.push(e.message));
  await p.goto(BASE, { waitUntil: "domcontentloaded" });
  await p.evaluate((x) => { try { localStorage.setItem("alea.id", x); localStorage.setItem("alea.suono", "0"); } catch (e) {} }, id);
  await p.reload({ waitUntil: "domcontentloaded" });
  await p.waitForFunction(() => window.GD_SITO && window.GD_SITO.lampo, { timeout: 60000 });
  // dentro il mondo: via la schermata iniziale
  await p.evaluate(() => { document.querySelector("#intro").classList.add("hidden"); });
  return p;
}

(async () => {
  // due browser separati: una scheda in secondo piano risulta nascosta e la diretta la mette in silenzio
  const lancia = () => puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new" });
  const b = await lancia(), b2 = await lancia();
  const id1 = "a".repeat(32), id2 = "b".repeat(32);
  const pc = await apri(b, 1600, 900, id1);
  const tel = await apri(b2, 390, 844, id2);
  // profilo per il sostegno (nome + PIN finti direttamente nell'API locale)
  const api = (p, via, body) => p.evaluate(async (v, bd) => (await fetch("api/" + v, bd ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(bd) } : { cache: "no-store" })).json(), via, body);
  await api(pc, "io?id=" + id1);
  // osserva un minuto: ogni scontro veloce andato in onda sul PC
  const visti = new Map(), t0 = Date.now();
  let foto = 0, votato = false, sostegno = null, giocatoVotato;
  while (Date.now() - t0 < SEC * 1000) {
    const st = await pc.evaluate(() => {
      const f = document.querySelector("#fight"), L = window.GD_SITO.lampo();
      return { vis: f && !f.classList.contains("hidden") && f.classList.contains("lampo"), stage: f && f.dataset.stage, vh: document.querySelector("#vHead").textContent, giocato: L.giocato, dadi: [...document.querySelectorAll("#duels .die")].map((d) => d.textContent).join(""), voto: !document.querySelector("#frontiLive").hidden, prossimi: L.dati && L.dati.prossimi, vk: L.dati && L.dati.voti && L.dati.voti.k, scontri: L.dati && L.dati.scontri };
    });
    if (votato && !giocatoVotato) giocatoVotato = st.scontri?.find((s) => s.k === votato.k);
    if (st.vis && st.stage === "3" && st.giocato >= 0 && !visti.has(st.giocato)) {
      visti.set(st.giocato, { vh: st.vh, dadi: st.dadi, t: Date.now() - t0 });
      if (foto < 2) { await pc.screenshot({ path: path.join(SHOTS, `diretta-pc-${foto}.png`) }); await tel.screenshot({ path: path.join(SHOTS, `diretta-tel-${foto}.png`) }); foto++; }
    }
    // Sostegno e voto puntano allo stesso fronte. Usa una lettura fresca per avere margine prima dello scontro.
    if (!votato && st.voto && st.prossimi?.length > 1) {
      const corrente = await api(pc, "diretta");
      const k = corrente.voti?.k, f = corrente.prossimi?.[1]?.k;
      if (f && k * corrente.slot - corrente.ora >= 6000) {
        const voto = await api(pc, "diretta/voto", { id: id1, k, f });
        if (voto.ok) {
          votato = { k, f };
          const r = await api(pc, "diretta/sostegno", { id: id1, f, lato: "a" });
          sostegno = { ok: !!r.ok, n: r.n, err: r.errore };
        }
      }
    }
    await wait(200);
  }
  const L = await pc.evaluate(() => window.GD_SITO.lampo().dati);
  const L2 = await tel.evaluate(() => window.GD_SITO.lampo().dati);
  console.log("scontri visti sul PC:", [...visti.entries()].map(([k, v]) => `${k}@${Math.round(v.t / 1000)}s ${v.vh} [${v.dadi}]`).join(" | "));
  ok(visti.size >= Math.floor(SEC / 30) - 1, `almeno ${Math.floor(SEC / 30) - 1} battaglie in ${SEC} secondi, una ogni 30 (${visti.size})`);
  ok([...visti.values()].every((v) => /^\d+$/.test(v.dadi) && v.dadi.length === 6), "dadi fermi tutti insieme (6 dadi con valore) al momento dell'esito");
  ok(!!votato, "voto sul secondo fronte proposto accettato");
  giocatoVotato ||= (L.scontri || []).find((s) => s.k === votato?.k);
  ok(giocatoVotato?.f?.k === votato?.f && giocatoVotato?.voto, `lo scontro ${votato?.k} si è giocato sul fronte votato`);
  ok(sostegno && sostegno.ok, "sostegno accettato" + (sostegno && sostegno.err ? " (" + sostegno.err + ")" : ""));
  // il sostegno è entrato in uno scontro? (dadi in più per l'attacco)
  const tutti = await api(pc, "diretta?id=" + id1);
  const mio = (tutti.miei || []).find((x) => x.n === sostegno?.n);
  ok(!!mio && mio.k === votato?.k, `il sostegno è entrato nello scontro votato (${mio?.k})`);
  // stesso esito per tutti: PC e telefono vedono le stesse righe
  const per = (D) => Object.fromEntries((D.scontri || []).map((s) => [s.k, JSON.stringify(s.tiro)]));
  const a1 = per(L), a2 = per(L2), comuni = Object.keys(a1).filter((k) => a2[k]);
  ok(comuni.length > 0 && comuni.every((k) => a1[k] === a2[k]), `stesso esito su PC e telefono (${comuni.length} scontri in comune)`);
  ok(!pc.errs.length && !tel.errs.length, "nessun errore JavaScript" + (pc.errs.length || tel.errs.length ? ": " + [...pc.errs, ...tel.errs].slice(0, 3).join(" | ") : ""));
  await b.close(); await b2.close();
  console.log(errori ? `\n${errori} prove fallite` : "\ntutto ok");
  process.exit(errori ? 1 : 0);
})().catch((e) => { console.error("TEST FALLITO:", e); process.exit(1); });
