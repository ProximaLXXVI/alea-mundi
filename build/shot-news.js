// Screenshot delle notizie (zoom sul paese, testo grande). Serve web-serve acceso.
// Uso: node build/shot-news.js [porta=8378] [larghezza=1600] [altezza=900]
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
  for (let i = 0; i < 3; i++) await p.evaluate(() => document.querySelector("#bSpeed") && document.querySelector("#bSpeed").click());
  let n = 0;
  for (let t = 0; t < 400 && n < 3; t++) {
    await wait(300);
    const vis = await p.evaluate(() => { const e = document.querySelector("#news"); return e && !e.classList.contains("hidden") ? document.querySelector("#newsT").textContent : null; });
    if (vis) { await wait(700); n++; await p.screenshot({ path: path.join(__dirname, "shots", `news-${Wd}-${n}.png`) }); console.log(n, vis); await wait(2500); }
  }
  console.log("errori:", errs.length ? errs : "nessuno");
  await b.close();
})();
