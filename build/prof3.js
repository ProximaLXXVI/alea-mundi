// Fluidità durante un round vero, schermo grande. Uso: node prof2.js [dpr] [qualità]
const puppeteer = require("puppeteer-core");
const path = require("path");
const { pathToFileURL } = require("url");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const dsf = +(process.argv[2] || 1), q = process.argv[3] || "media";
  const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: false, args: ["--allow-file-access-from-files"], defaultViewport: null, args: ["--allow-file-access-from-files", "--start-maximized", ...(process.env.HP ? ["--force_high_performance_gpu"] : [])] });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(pathToFileURL(path.join(__dirname, "..", "index.html")).href);
  await page.evaluate((q) => { localStorage.clear(); localStorage.setItem("aleamundi.settings", JSON.stringify({ v2: true, quality: q })); }, q);
  await page.reload();
  await sleep(3500);
  const res = await page.evaluate(async () => {
    const fr = [];
    let last = performance.now(), go = true;
    const tick = (t) => { fr.push(t - last); last = t; if (go) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    document.querySelector("#sNew").click();
    await new Promise((r) => { const iv = setInterval(() => { if (!document.querySelector("#modalWrap").classList.contains("hidden")) { clearInterval(iv); r(); } }, 200); });
    go = false;
    fr.sort((a, b) => a - b);
    const tot = fr.reduce((a, b) => a + b, 0);
    return { secondi: Math.round(tot / 1000), fpsMedi: Math.round(fr.length / (tot / 1000)), lenti50ms: fr.filter((x) => x > 50).length, lenti100ms: fr.filter((x) => x > 100).length, peggiore: Math.round(fr[fr.length - 1]), p95: Math.round(fr[Math.floor(fr.length * 0.95)]) };
  });
  console.log(`dpr ${dsf} qualità ${q}:`, JSON.stringify(res), errors.length ? "ERRORI " + errors.join(" | ") : "");
  await browser.close();
})();
