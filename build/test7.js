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
  await sleep(2000);
  await page.evaluate(() => {
    document.querySelector("#sNew").click();
    const o = GD.game.state.owner;
    for (const id of ["JPN", "KOR", "PRK", "TWN", "PHL", "MNG", "VNM", "AUS", "NZL"]) if (o[id]) o[id] = "CHN"; o.ARG = "CHL"; o.BOL = "CHL";
    GD.game.state.fight = 99; // non far partire scontri
  });
  await sleep(300);
  await page.evaluate(() => { GD.map.rebuild(); GD.map.focus(["CHN", "JPN", "AUS", "CHL"], 0, { top: 60, bottom: 60 }); });
  await sleep(2500);
  await page.screenshot({ path: path.join(__dirname, "shots", "41-bandiera-unica.png") });
  console.log("ERRORI:", errors.join(" | ") || "nessuno");
  await browser.close();
})();
