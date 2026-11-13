// Impero unico: scontro tra imperi interi (evidenziazione e banner "annette")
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
  await sleep(1500);
  await page.evaluate(() => { document.querySelector("#start").classList.add("hidden"); const G = GD.game; G.simulate(40); G.settings.speed = 4; G.state.fight = 0; GD.map.rebuild(); GD.debug.startRound(); });
  let shot1 = false, shot2 = false;
  for (let i = 0; i < 300 && !shot2; i++) {
    await sleep(150);
    const s = await page.evaluate(() => ({ dice: !document.querySelector("#dice").classList.contains("hidden"), ban: !document.querySelector("#banner").classList.contains("hidden") && document.querySelector("#banner").innerText }));
    if (s.dice && !shot1) { await sleep(400); await page.screenshot({ path: path.join(__dirname, "shots", "50-scontro-imperi.png") }); shot1 = true; }
    if (s.ban && /annette|respinge/.test(s.ban)) { console.log("BANNER:", s.ban); await sleep(500); await page.screenshot({ path: path.join(__dirname, "shots", "51-annessione.png") }); shot2 = true; }
  }
  console.log("ERRORI:", errors.join(" | ") || "nessuno");
  await browser.close();
})();
