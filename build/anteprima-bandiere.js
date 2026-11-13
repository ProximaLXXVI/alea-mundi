// Anteprima del generatore di bandiere composte: rende una griglia di esempi in build/shots/bandiere-composte.png
const puppeteer = require("puppeteer-core"); const path = require("path"); const { pathToFileURL } = require("url");
const CASI = JSON.parse(process.argv[2] || "null") || [
  ["Regno Unito di Spagna e Marocco", ["ESP", "MAR"], "M"], ["Federazione degli Stati Uniti e Messico", ["USA", "MEX", "CAN"], "F", true],
  ["Repubblica Popolare di Polonia", ["POL", "LTU"], "C"], ["Repubblica Islamica d'Iran e Iraq", ["IRN", "IRQ"], "I"],
  ["Stato Federale di Cile e Perù", ["CHL", "PER"], "G"], ["Grande Serbia", ["SRB", "BIH", "MNE"], "D", false, "naz"],
  ["Impero di Gran Bretagna", ["GBR", "IRL", "NLD"], "M"], ["Repubblica Unita di Cechia e Austria", ["CZE", "AUT"], "R", true],
  ["Unione del Golfo", ["SAU", "KWT", "BHR", "QAT"], "A", true], ["Stati Uniti d'Africa", ["NGA", "GHA", "CMR", "ETH"], "F", true],
  ["Repubblica Federale d'Europa", ["DEU", "FRA", "ITA", "POL"], "F", true], ["Gran Colombia", ["COL", "VEN", "ECU"], "R"],
];
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--allow-file-access-from-files"], defaultViewport: { width: 1500, height: 1100 } });
  const p = await b.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(pathToFileURL(path.join(__dirname, "..", "index.html")).href); await new Promise((r) => setTimeout(r, 1500));
  await p.evaluate((casi) => {
    document.body.innerHTML = '<div id="g" style="display:grid;grid-template-columns:repeat(4,360px);gap:14px;padding:14px;background:#0b1d26;color:#cfe;font:12px sans-serif"></div>';
    for (const [n, m, gov, union, ideo] of casi) {
      const r = GD.flagComp.recipe(n, { members: m, gov, ideo, union });
      const d = document.createElement("div"); d.innerHTML = `<img src="${GD.flagComp.render(r)}" style="width:360px;height:240px;display:block"><div>${n} · comp ${r.comp} · ${r.t}</div>`; document.querySelector("#g").appendChild(d);
    }
  }, CASI);
  await new Promise((r) => setTimeout(r, 2500));
  await p.screenshot({ path: path.join(__dirname, "shots", "bandiere-composte.png"), fullPage: true });
  console.log("errori:", errs.length ? errs : "nessuno"); await b.close();
})();
