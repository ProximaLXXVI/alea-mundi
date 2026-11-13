// Viste della mappa (ideologie, alleanze) e storia della partita
const puppeteer = require("puppeteer-core");
const path = require("path");
const { pathToFileURL } = require("url");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--allow-file-access-from-files"], defaultViewport: { width: 1600, height: 900 } });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console " + m.text()); });
  await page.goto(pathToFileURL(path.join(__dirname, "..", "index.html")).href);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await sleep(1500);
  await page.evaluate(() => { document.querySelector("#start").classList.add("hidden"); GD.game.simulate(400); GD.map.rebuild(); GD.map.home(0); });
  await sleep(800);
  for (const v of ["ideo", "dip"]) {
    await page.evaluate((v) => GD.debug.setView(v), v);
    await sleep(1800);
    await page.screenshot({ path: path.join(__dirname, "shots", `48-vista-${v}.png`) });
  }
  await page.evaluate(() => GD.debug.setView("flags"));
  await page.evaluate(() => GD.debug.openHistory());
  await sleep(600);
  await page.mouse.move(700, 300); await sleep(300);
  await page.screenshot({ path: path.join(__dirname, "shots", "49-storia.png") });
  console.log("legenda:", await page.evaluate(() => document.querySelector("#legend").className));
  console.log("ERRORI:", errors.join(" | ") || "nessuno");
  await browser.close();
})();
