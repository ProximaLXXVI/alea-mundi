const puppeteer = require("puppeteer-core");
const path = require("path");
const { pathToFileURL } = require("url");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--allow-file-access-from-files"], defaultViewport: { width: 2560, height: 1350, deviceScaleFactor: 1.5 } });
  const page = await browser.newPage();
  await page.goto(pathToFileURL(path.join(__dirname, "..", "index.html")).href);
  await page.evaluate(() => { localStorage.clear(); });
  await page.reload();
  await sleep(3500);
  const res = await page.evaluate(async () => {
    GD.map.trace = [];
    const long = [];
    const po = new PerformanceObserver((l) => { for (const e of l.getEntries()) long.push(Math.round(e.duration)); });
    try { po.observe({ type: "longtask", buffered: false }); } catch (e) {}
    document.querySelector("#sNew").click();
    await new Promise((r) => { const iv = setInterval(() => { if (!document.querySelector("#modalWrap").classList.contains("hidden")) { clearInterval(iv); r(); } }, 200); });
    const t = GD.map.trace;
    const agg = {};
    for (const e of t) for (let i = 0; i < e.length; i += 2) { const k = e[i], v = e[i + 1]; if (v < 5) continue; (agg[k] = agg[k] || []).push(Math.round(v)); }
    return { agg, long };
  });
  console.log(JSON.stringify(res));
  await browser.close();
})();
