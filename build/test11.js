// Diplomazia: la Germania attacca la Polonia alleata della Lituania → la Lituania entra in guerra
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
  await page.evaluate(() => {
    document.querySelector("#start").classList.add("hidden");
    const G = GD.game; G.settings.speed = 8; G.settings.fav = "POL";
    G.setRel("POL", "LTU", { t: "ally", until: 999 });
    GD.debug.openEntity("DEU");
    const sel = document.querySelector("#cpTarget"); sel.value = "POL";
    document.querySelector("#cpAtk").click();
  });
  let shot = false;
  for (let i = 0; i < 150; i++) {
    await sleep(200);
    const t = await page.evaluate(() => !document.querySelector("#news").classList.contains("hidden") && document.querySelector("#news").innerText);
    if (t && !shot) { console.log("ULTIM'ORA:", t.replace(/\n/g, " | ")); await page.screenshot({ path: path.join(__dirname, "shots", "47-alleato.png") }); shot = true; }
    if (await page.evaluate(() => !document.body.classList.contains("fighting"))) break;
  }
  console.log(await page.evaluate(() => { const G = GD.game; return "guerre Germania: " + G.wars("DEU").map((x) => G.name(x)).join(", ") + " · ultima notizia: " + (G.state.news[0] || {}).text; }));
  console.log("ERRORI:", errors.join(" | ") || "nessuno");
  await browser.close();
})();
