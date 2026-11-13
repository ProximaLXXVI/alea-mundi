// Animazione di conquista: bandiera che si stira (screenshot a metà)
const puppeteer = require("puppeteer-core");
const path = require("path");
const { pathToFileURL } = require("url");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--allow-file-access-from-files"], defaultViewport: { width: 1400, height: 850 } });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(pathToFileURL(path.join(__dirname, "..", "index.html")).href);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await sleep(1500);
  await page.evaluate(() => { document.querySelector("#sNew").click(); GD.game.state.fight = 99; });
  await sleep(300);
  await page.evaluate(() => { GD.map.focus(["DEU", "POL"], 0, { top: 60, bottom: 60 }); });
  await sleep(1500);
  await page.evaluate(() => {
    const M = GD.map, G = GD.game;
    M.setFight({ a: "DEU", d: "POL" });
    const rects = M.snapshot(["DEU", "POL"]);
    G.state.owner.POL = "DEU";
    M.rebuild();
    M.conquestFrom(["POL"], { POL: "POL" }, rects, 1000);
  });
  for (const [i, ms] of [[1, 350], [2, 500], [3, 1400]]) { await sleep(ms); await page.screenshot({ path: path.join(__dirname, "shots", `42-stretch-${i}.png`) }); }
  console.log("ERRORI:", errors.join(" | ") || "nessuno");
  await browser.close();
})();
