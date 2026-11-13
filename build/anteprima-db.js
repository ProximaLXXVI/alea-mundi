// Galleria delle bandiere degli stati nati in una partita simulata (build/shots/bandiere-db.png)
const puppeteer = require("puppeteer-core"); const path = require("path"); const { pathToFileURL } = require("url");
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--allow-file-access-from-files"], defaultViewport: { width: 1500, height: 1100 } });
  const p = await b.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(pathToFileURL(path.join(__dirname, "..", "index.html")).href); await new Promise((r) => setTimeout(r, 1500));
  await p.evaluate((n) => {
    // partita simulata: le bandiere degli stati nati in partita, con i loro membri veri
    const G = GD.game; G.newGame(); G.simulate(45);
    const os = G.owners().filter((o) => !G.isOrigName(G.name(o))).sort(() => Math.random() - 0.5).slice(0, n);
    document.body.innerHTML = '<div id="g" style="display:grid;grid-template-columns:repeat(4,360px);gap:12px;padding:12px;background:#0b1d26;color:#cfe;font:12px sans-serif"></div>';
    for (const o of os) { const inf = G.compInfo(o); const d = document.createElement("div"); d.innerHTML = `<img src="${G.flagSrc(o)}" style="width:360px;height:240px;display:block"><div>${G.name(o)} · ${inf.members.slice(0, 4).map((x) => GD.META[x].n).join(", ")}</div>`; document.querySelector("#g").appendChild(d); }
  }, +process.argv[2] || 16);
  await new Promise((r) => setTimeout(r, 2500));
  await p.screenshot({ path: path.join(__dirname, "shots", "bandiere-db.png"), fullPage: true });
  console.log("errori:", errs.length ? errs : "nessuno"); await b.close();
})();
