// Prova del sito pubblico (serve node build/web-serve.js acceso): errori in console + screenshot.
// Uso: node test-web.js [larghezza=1600] [altezza=900] [prefisso=web]
const path = require("path"), puppeteer = require("puppeteer-core");
const Wd = +(process.argv[2] || 1600), Hd = +(process.argv[3] || 900), PFX = process.argv[4] || "web";
const shot = (p, n) => p.screenshot({ path: path.join(__dirname, "shots", `${PFX}-${n}.png`) });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--allow-file-access-from-files"] });
  const p = await b.newPage();
  await p.setViewport({ width: Wd, height: Hd, isMobile: Wd < 700, hasTouch: Wd < 700, deviceScaleFactor: 1 });
  const errs = [];
  p.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") errs.push(m.type() + ": " + m.text()); });
  p.on("pageerror", (e) => errs.push("pageerror: " + e.message));
  p.on("requestfailed", (r) => errs.push("requestfailed: " + r.url()));
  // LINGUA=en|it forza la lingua del sito (altrimenti decide il browser)
  if (process.env.LINGUA) await p.evaluateOnNewDocument((l) => { try { localStorage.setItem("alea.lang", l); } catch (e) {} }, process.env.LINGUA);
  const t0 = Date.now();
  await p.goto(process.env.URL || "http://localhost:8377/", { waitUntil: "networkidle0" });
  await p.waitForFunction(() => !document.querySelector("#bWatch").disabled, { timeout: 20000 });
  console.log("pronto in", Date.now() - t0, "ms");
  await shot(p, "1-intro");
  await p.click("#bWatch");
  await wait(2600); await shot(p, "2-motivo");
  await wait(2600); await shot(p, "3-dadi");
  await wait(1500); await shot(p, "4-esito");
  // velocità massima e vai alla fine
  await p.click("#bSpeed"); await p.click("#bSpeed");
  await wait(6000); await shot(p, "5-corsa");
  await p.click("#bSkip");
  await p.waitForSelector("#summary:not(.hidden)", { timeout: 30000 });
  await wait(900); await shot(p, "6-riepilogo");
  await p.click("#bExplore"); await wait(900);
  if (Wd >= 700) { await p.mouse.move(Wd * 0.62, Hd * 0.32); await wait(400); }
  await shot(p, "7-mappa");
  if (await p.$("#tabTrade")) { await p.mouse.move(5, 5); await p.click("#tabTrade"); await wait(1200); await shot(p, "8-tratte"); }
  if (await p.$("#tabHist")) { await p.click("#tabHist"); await wait(800); const b = await p.$("#histChart svg"); if (b) { const r = await b.boundingBox(); await p.mouse.move(r.x + r.width * 0.6, r.y + r.height / 2); } await wait(400); await shot(p, "9-storia"); }
  console.log(errs.length ? errs.join("\n") : "nessun errore in console");
  await b.close();
})().catch((e) => { console.error("TEST FALLITO:", e.message); process.exit(1); });
