// Screenshot della vista globo (web/js/globo.js). Serve node build/web-serve.js acceso.
// Uso: node build/shot-globo.js [porta=8377] [larg=1600] [alt=900] → build/shots/globo-*.png
const path = require("path"), puppeteer = require("puppeteer-core");
const PORT = process.argv[2] || 8377, W = +(process.argv[3] || 1600), H = +(process.argv[4] || 900);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new" });
  const p = await b.newPage();
  await p.setViewport({ width: W, height: H, deviceScaleFactor: 1, isMobile: W < 700, hasTouch: W < 700 });
  const errs = [];
  p.on("pageerror", (e) => errs.push("pageerror: " + e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/404/.test(m.text())) errs.push(m.text()); });
  await p.goto(`http://localhost:${PORT}/`, { waitUntil: "networkidle0" });
  await p.waitForFunction(() => !document.querySelector("#bWatch").disabled, { timeout: 20000 });
  await p.click("#bWatch"); await wait(800);
  await p.click("#bSkip");
  await p.waitForSelector("#summary:not(.hidden)", { timeout: 60000 });
  await p.click("#bExplore"); await wait(800);
  await p.evaluate(() => { const G = GD.game, own = G.state.owner; if (own.IRN !== own.OMN) G.setRel(own.IRN, own.OMN, { t: "war" }); window.GD_GLOBO.set(true); });
  await wait(2500); await p.mouse.move(2, 2);
  await p.screenshot({ path: path.join(__dirname, "shots", `globo-${W}-mondo.png`) });
  for (const [nome, ids, z] of [["europa", ["ITA", "FRA", "DEU"], 2.5], ["italia", ["ITA"], 7], ["golfo", ["OMN", "ARE", "IRN"], 5]]) {
    await p.evaluate((ids, z) => window.GD_GLOBO.verso(ids, 1, z), ids, z);
    await wait(2200);
    await p.screenshot({ path: path.join(__dirname, "shots", `globo-${W}-${nome}.png`) });
  }
  // fluidità: tempo medio di un disegno mentre gira
  const ms = await p.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { if (++n < 60) requestAnimationFrame(f); else res((performance.now() - t0) / 60); }; window.GD_GLOBO.verso(["BRA"], 1000, 1); requestAnimationFrame(f); }));
  console.log(`ms per fotogramma durante la rotazione: ${ms.toFixed(1)}`);
  console.log(errs.length ? errs.join("\n") : "nessun errore in console");
  await b.close();
})().catch((e) => { console.error("TEST FALLITO:", e.message); process.exit(1); });
