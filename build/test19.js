// Rinascite e terre perdute: simula 4 partite e conta gli eventi "Rinascita"
const puppeteer = require("puppeteer-core"), path = require("path"), { pathToFileURL } = require("url");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--allow-file-access-from-files"] });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(pathToFileURL(path.join(__dirname, "..", "index.html")).href);
  await page.evaluate(() => localStorage.clear()); await page.reload(); await sleep(2500);
  const out = await page.evaluate(() => {
    const g = GD.game, res = [];
    g.settings.takes = "empire"; g.settings.events.on = true; g.settings.events.politics = true;
    for (let k = 0; k < 8; k++) {
      g.newGame(); g.simulate(400);
      const rb = g.state.news.filter((n) => n.type === "reborn").map((n) => "r" + n.r + " " + n.text);
      res.push({ round: g.state.round, over: !!g.state.over, reborn: rb.length, esempi: rb.slice(0, 6) });
    }
    return res;
  });
  console.log(JSON.stringify(out, null, 1));
  console.log("errori:", errors.length ? errors : "nessuno");
  await browser.close();
})();
