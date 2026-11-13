// Anteprima di TUTTE le composizioni del generatore (1–24) con membri e governi diversi → build/shots/composizioni.png
// Uso: node build/anteprima-comp.js [comp]   (con un numero: quella composizione per tutti gli esempi)
const SOLO = +process.argv[2] || 0;
const puppeteer = require("puppeteer-core"); const path = require("path"); const { pathToFileURL } = require("url");
const CASI = [
  ["Regno Unito di Spagna e Marocco", ["ESP", "MAR"], "M"], ["Federazione d'Asia", ["IND", "THA", "MMR", "LAO"], "F", true],
  ["Repubblica Popolare di Polonia", ["POL", "LTU"], "C"], ["Repubblica Islamica d'Iran e Iraq", ["IRN", "IRQ"], "I"],
  ["Stato Federale di Cile e Perù", ["CHL", "PER"], "G"], ["Grande Serbia", ["SRB", "BIH", "MNE"], "D", false, "naz"],
  ["Impero di Gran Bretagna", ["GBR", "IRL", "NLD"], "M"], ["Repubblica Unita di Cechia e Austria", ["CZE", "AUT"], "R", true],
  ["Unione del Golfo", ["SAU", "KWT", "BHR", "QAT"], "A", true], ["Stati Uniti d'Africa", ["NGA", "GHA", "CMR", "ETH"], "F", true],
  ["Repubblica Federale d'Europa", ["DEU", "FRA", "ITA", "POL"], "F", true], ["Gran Colombia", ["COL", "VEN", "ECU"], "R"],
];
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--allow-file-access-from-files"], defaultViewport: { width: 1520, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(pathToFileURL(path.join(__dirname, "..", "index.html")).href); await new Promise((r) => setTimeout(r, 1500));
  await p.evaluate((casi, solo) => {
    document.documentElement.style.cssText = 'height:auto;overflow:visible'; document.body.style.cssText = 'height:auto;overflow:visible;position:static'; document.body.innerHTML = '<div id="g" style="display:grid;grid-template-columns:repeat(4,360px);gap:14px;padding:14px;background:#0b1d26;color:#cfe;font:12px sans-serif"></div>';
    for (let i = 1; i <= (solo ? casi.length : 24); i++) {
      const comp = solo || i;
      const [n, m, gov, union, ideo] = casi[(solo ? i - 1 : comp) % casi.length];
      const r = GD.flagComp.recipe(n, { members: m, gov, ideo, union }); r.comp = comp;
      const d = document.createElement("div"); d.innerHTML = `<img src="${GD.flagComp.render(r)}" style="width:360px;height:240px;display:block"><div>comp ${comp} · ${r.t} · ${n}</div>`; document.getElementById("g").append(d);
    }
  }, CASI, SOLO);
  await new Promise((r) => setTimeout(r, 3000));
  const g = await p.$("#g"); await g.screenshot({ path: path.join(__dirname, "shots", "composizioni.png") });
  console.log("errori:", errs.length ? errs : "nessuno"); await b.close();
})();
