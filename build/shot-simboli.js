// Screenshot dei simboli sulla mappa (web/js/simboli.js): monumenti da vicino, trincee sui fronti, stretto chiuso, Mondiali.
// Serve node build/web-serve.js acceso. Uso: node build/shot-simboli.js [porta=8377] → build/shots/simboli-*.png
// Per la prova forza una guerra Iran–Oman (Hormuz chiuso), una guerra Francia–Germania (trincee) e i Mondiali in Brasile.
const path = require("path"), puppeteer = require("puppeteer-core");
const PORT = process.argv[2] || 8377;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new" });
  const p = await b.newPage();
  await p.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1 });
  const errs = [];
  p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  p.on("pageerror", (e) => errs.push("pageerror: " + e.message));
  p.on("response", (r) => { if (r.status() >= 400) errs.push(r.status() + " " + r.url()); });
  await p.goto(`http://localhost:${PORT}/`, { waitUntil: "networkidle0" });
  await p.waitForFunction(() => !document.querySelector("#bWatch").disabled, { timeout: 20000 });
  await p.click("#bWatch"); await wait(800);
  await p.click("#bSkip");
  await p.waitForSelector("#summary:not(.hidden)", { timeout: 60000 });
  await p.click("#bExplore"); await wait(1200);
  const info = await p.evaluate(() => {
    const G = GD.game, own = G.state.owner;
    const guerra = (a, b) => { if (own[a] !== own[b]) G.setRel(own[a], own[b], { t: "war" }); };
    guerra("IRN", "OMN"); guerra("FRA", "DEU");
    G.state.round = 56; // turno dei Mondiali con il Brasile di turno
    GD.map.refresh();
    const c = window.GD_SIMBOLI.stato();
    return { fronti: c.fronti.length, chiusi: c.chiusi.map((s) => s.it), mondiali: c.mondiali && c.mondiali[2] };
  });
  console.log("stato:", JSON.stringify(info));
  const viste = { mondo: null, europa: ["FRA", "DEU", "ITA", "ESP"], italia: ["ITA"], brasile: ["BRA"], rio: ["BRA"], hormuz: ["OMN", "ARE"] };
  for (const [nome, ids] of Object.entries(viste)) {
    await p.evaluate((ids, nome) => {
      if (!ids) return GD.map.home(0);
      if (nome === "rio") { const pp = GD.map.project([-43.23, -22.912]); return GD.map.focusPoint ? GD.map.focusPoint(pp, 30) : GD.map.focus(["BRA"], 0, { maxZoom: 40 }); }
      return GD.map.focus(ids, 0, { top: 40, bottom: 40, maxZoom: 40 });
    }, ids, nome);
    await wait(1500);
    await p.mouse.move(2, 2);
    await p.screenshot({ path: path.join(__dirname, "shots", `simboli-${nome}.png`) });
  }
  console.log(errs.length ? errs.join("\n") : "nessun errore in console");
  await b.close();
})().catch((e) => { console.error("TEST FALLITO:", e.message); process.exit(1); });
