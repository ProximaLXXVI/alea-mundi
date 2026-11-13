// Screenshot di uno scontro con i dadi degli alleati (se l'episodio ne ha uno). Serve web-serve acceso.
// Uso: node build/shot-alleati.js [porta=8378] [larghezza=1600]
const path = require("path"), puppeteer = require("puppeteer-core");
const PORT = process.argv[2] || 8378, Wd = +(process.argv[3] || 1600), wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new" });
  const p = await b.newPage(); await p.setViewport({ width: Wd, height: Wd < 700 ? 844 : 900, isMobile: Wd < 700, hasTouch: Wd < 700 });
  const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(`http://localhost:${PORT}/`, { waitUntil: "load" });
  await p.waitForFunction(() => !document.querySelector("#bWatch").disabled, { timeout: 30000 });
  await p.click("#bWatch");
  for (let i = 0; i < 3; i++) await p.evaluate(() => document.querySelector("#bSpeed").click());
  let ok = false;
  for (let t = 0; t < 1500 && !ok; t++) {
    await wait(100);
    for (const s of ["#roundCard", "#news"]) if (await p.evaluate((x) => !document.querySelector(x).classList.contains("hidden"), s)) await p.evaluate((x) => document.querySelector(x).click(), s);
    ok = await p.evaluate(() => document.querySelector("#tally").children.length > 0 && !!document.querySelector("#duels .die.ally"));
  }
  if (ok) { await p.evaluate(() => document.querySelector("#bPlay").click()); await wait(400); await p.screenshot({ path: path.join(__dirname, "shots", `alleati-${Wd}.png`) }); }
  console.log("scontro con alleati:", ok, "· errori:", errs.length ? errs : "nessuno"); await b.close();
})();
