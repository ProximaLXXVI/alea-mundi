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
  await sleep(1500);
  await page.evaluate(() => { document.querySelector("#start").classList.add("hidden"); GD.map.focus(["PRY"], 0, { top: 90, bottom: 90, maxZoom: 14 }); });
  await sleep(1500);
  console.log(await page.evaluate(() => { const id = GD.map.pick(890, 170); return id + " → " + GD.game.state.owner[id] + " " + GD.game.name(GD.game.state.owner[id]) + " flag " + GD.game.flagSrc(GD.game.state.owner[id]).slice(0, 80); }));
  await page.screenshot({ path: path.join(__dirname, "shots", "46-ellisse.png") });
  console.log("ERRORI:", errors.join(" | ") || "nessuno");
  await browser.close();
})();
