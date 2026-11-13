// Screenshot della mappa del sito su alcune zone, a fine episodio (serve node build/web-serve.js acceso).
// Uso: node build/test-zone.js [porta=8377] [hash, es. rotte-debug]   → build/shots/zona-*.png
const path = require("path"), puppeteer = require("puppeteer-core");
const PORT = process.argv[2] || 8377, HASH = process.argv[3] ? "#" + process.argv[3] : "";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ZONE = {
  americhe: ["USA", "MEX", "CAN", "BRA", "ARG", "CHL"],
  nordamerica: ["USA", "MEX", "CAN"],
  sudamerica: ["BRA", "ARG", "CHL", "PER", "COL"],
  africa: ["MAR", "DZA", "EGY", "ZAF", "NGA", "ETH", "SAH", "MRT"],
  europa: ["FRA", "DEU", "ITA", "ESP", "POL", "GBR", "TUR"],
  asia: ["CHN", "IND", "JPN", "IDN", "SAU", "IRN"],
  oceania: ["AUS", "NZL", "PNG", "IDN"],
  mondo: null,
};
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new" });
  const p = await b.newPage();
  await p.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1 });
  const errs = [];
  p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  p.on("pageerror", (e) => errs.push("pageerror: " + e.message));
  await p.goto(`http://localhost:${PORT}/${HASH}`, { waitUntil: "networkidle0" });
  await p.waitForFunction(() => !document.querySelector("#bWatch").disabled, { timeout: 20000 });
  // vai alla fine dell'episodio e guarda la mappa
  await p.click("#bWatch"); await wait(800);
  await p.click("#bSkip");
  await p.waitForSelector("#summary:not(.hidden)", { timeout: 60000 });
  await p.click("#bExplore"); await wait(1200);
  for (const [nome, ids] of Object.entries(ZONE)) {
    await p.evaluate((ids) => (ids ? GD.map.focus(ids, 0, { top: 40, bottom: 40, maxZoom: 8 }) : GD.map.home(0)), ids);
    await wait(2500);
    await p.mouse.move(2, 2);
    await p.screenshot({ path: path.join(__dirname, "shots", `zona-${nome}.png`) });
  }
  console.log(errs.length ? errs.join("\n") : "nessun errore in console");
  await b.close();
})().catch((e) => { console.error("TEST FALLITO:", e.message); process.exit(1); });
