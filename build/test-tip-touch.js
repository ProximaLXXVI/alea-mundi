// Scheda del paese con il tocco (telefono emulato) sul sito: mappa e durante l'episodio.
// Uso: node build/test-tip-touch.js [indirizzo=http://localhost:8378]
const path = require("path"), puppeteer = require("puppeteer-core");
const BASE = process.argv[2] || "http://localhost:8378", wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new" });
  const p = await b.newPage();
  await p.emulate(puppeteer.KnownDevices["iPhone 13"]);
  await p.goto(BASE + "/", { waitUntil: "load" });
  await p.waitForFunction(() => !document.querySelector("#bWatch").disabled, { timeout: 30000 });
  const prova = async (fase) => {
    for (const [x, y] of [[200, 300], [120, 420], [260, 500]]) {
      await p.touchscreen.tap(x, y); await wait(500);
      const t = await p.evaluate(() => { const t = document.querySelector("#tip"); return t && !t.classList.contains("hidden") ? t.textContent : null; });
      console.log(fase, x, y, "→", t);
    }
  };
  await p.tap("#bWatch"); await wait(5000);
  await prova("episodio");
  await p.screenshot({ path: path.join(__dirname, "shots", "tip-touch.png") });
  await b.close();
})();
