// Screenshot del punteggio finale di uno scontro. Serve web-serve acceso.
// Uso: node build/shot-fight.js [porta=8378] [larghezza=1600] [altezza=900]
const path = require("path"), puppeteer = require("puppeteer-core");
const PORT = process.argv[2] || 8378, Wd = +(process.argv[3] || 1600), Hd = +(process.argv[4] || 900);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new" });
  const p = await b.newPage();
  await p.setViewport({ width: Wd, height: Hd, isMobile: Wd < 700, hasTouch: Wd < 700 });
  const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(`http://localhost:${PORT}/`, { waitUntil: "networkidle0" });
  await wait(1500);
  await p.evaluate(() => { const w = document.querySelector("#bWatch"); if (w) w.click(); });
  for (let t = 0; t < 300; t++) {
    await wait(200);
    if (await p.evaluate(() => document.querySelector("#tally").children.length > 0)) break;
  }
  await wait(400);
  await p.screenshot({ path: path.join(__dirname, "shots", `fight-${Wd}.png`) });
  console.log("errori:", errs.length ? errs : "nessuno");
  await b.close();
})();
