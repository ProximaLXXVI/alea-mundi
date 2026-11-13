// Griglia degli emblemi estratti (build/shots/emblemi-N.png), per scegliere quali usare
const puppeteer = require("puppeteer-core"); const path = require("path"), fs = require("fs"); const { pathToFileURL } = require("url");
const E = JSON.parse(fs.readFileSync(path.join(__dirname, "" + (process.argv[2] || "emblemi-raw.json") + ""), "utf8"));
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--allow-file-access-from-files"], defaultViewport: { width: 1500, height: 1000 } });
  const p = await b.newPage();
  const keys = Object.keys(E).sort();
  for (let pg = 0; pg * 60 < keys.length; pg++) {
    const ks = keys.slice(pg * 60, pg * 60 + 60);
    await p.setContent(`<body style="margin:0;background:#888"><div style="display:grid;grid-template-columns:repeat(10,146px);gap:4px;padding:4px;font:11px sans-serif">${ks.map((k) => `<div style="background:#ddd;height:110px;display:flex;flex-direction:column;align-items:center"><img src="${E[k].svg}" style="width:140px;height:92px;object-fit:contain"><span>${k} ${E[k].cover}</span></div>`).join("")}</div></body>`);
    await new Promise((r) => setTimeout(r, 1500));
    await p.screenshot({ path: path.join(__dirname, "shots", `emblemi-${process.argv[3] || ""}${pg + 1}.png`), fullPage: true });
  }
  await b.close(); console.log("pagine:", Math.ceil(keys.length / 60));
})();
