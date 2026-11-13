const puppeteer = require("puppeteer-core");
const path = require("path");
const { pathToFileURL } = require("url");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--allow-file-access-from-files"], defaultViewport: { width: 1600, height: 900 } });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(pathToFileURL(path.join(__dirname, "..", "index.html")).href);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await sleep(2500);
  const t0 = Date.now();
  await page.click("#sNew");
  const marks = {};
  for (let i = 0; i < 400; i++) {
    await sleep(100);
    const st = await page.evaluate(() => ({ a: document.querySelector("#cardA").className, d: document.querySelector("#cardD").className, dice: !document.querySelector("#dice").classList.contains("hidden"), modal: !document.querySelector("#modalWrap").classList.contains("hidden"), f: GD.game.state.total }));
    const t = ((Date.now() - t0) / 1000).toFixed(1);
    if (!marks.spinA && st.a.includes("spin")) { marks.spinA = t; await page.screenshot({ path: path.join(__dirname, "shots", "30-roulette-attaccante.png") }); }
    if (!marks.spinD && st.d.includes("spin")) { marks.spinD = t; await sleep(700); await page.screenshot({ path: path.join(__dirname, "shots", "31-roulette-difensore.png") }); }
    if (!marks.dice && st.dice) marks.dice = t;
    if (!marks.primo && st.f >= 1) marks.primo = t;
    if (st.modal) { marks.riepilogo = t; break; }
  }
  console.log("tempi (s):", JSON.stringify(marks));
  console.log("ERRORI:", errors.join(" | ") || "nessuno");
  await browser.close();
})();
