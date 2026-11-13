// Scheda del paese al clic/passaggio sulla mappa del sito (dopo "Vai alla mappa" e durante l'episodio).
// Uso: node build/test-tip.js [indirizzo=http://localhost:8378]
const path = require("path"), puppeteer = require("puppeteer-core");
const BASE = process.argv[2] || "http://localhost:8378", wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new" });
  const p = await b.newPage(); await p.setViewport({ width: 1600, height: 900 });
  const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  await p.goto(BASE + "/", { waitUntil: "load" });
  await p.waitForFunction(() => !document.querySelector("#bMap").disabled, { timeout: 30000 });
  const prova = async (fase) => {
    for (const [x, y] of [[800, 300], [1100, 300], [500, 350], [850, 450]]) {
      await p.mouse.click(x, y); await wait(400);
      const t = await p.evaluate(() => { const t = document.querySelector("#tip"); return t && !t.classList.contains("hidden") ? t.textContent : null; });
      console.log(fase, x, y, "→", t);
    }
  };
  await p.click("#bMap"); await wait(2500);
  await prova("mappa");
  await p.screenshot({ path: path.join(__dirname, "shots", "tip-mappa.png") });
  // durante l'episodio: si ricarica e si guarda
  await p.goto(BASE + "/", { waitUntil: "load" });
  await p.waitForFunction(() => !document.querySelector("#bWatch").disabled, { timeout: 30000 });
  await p.click("#bWatch"); await wait(5000);
  await prova("episodio");
  await p.screenshot({ path: path.join(__dirname, "shots", "tip-episodio.png") });
  // modalità libera (Gioca tu): mondo nuovo
  await p.goto(BASE + "/", { waitUntil: "load" });
  await p.waitForFunction(() => !document.querySelector("#bFree").disabled, { timeout: 30000 });
  await p.click("#bFree"); await wait(800); await p.click("#fNew"); await wait(6000);
  await prova("libera");
  await p.screenshot({ path: path.join(__dirname, "shots", "tip-libera.png") });
  console.log("sopra la mappa:", await p.evaluate(() => { const e = document.elementFromPoint(800, 300); return e && (e.id || e.className || e.tagName); }));
  console.log("errori:", errs.length ? errs : "nessuno"); await b.close();
})();
