// Screenshot affiancato originale | compressa. Uso: node flags-sidebyside.js chiave1 chiave2 ...
const fs = require("fs"), path = require("path"), puppeteer = require("puppeteer-core");
const src = fs.readFileSync(path.join(__dirname, "..", "js", "flags.js"), "utf8");
const F = JSON.parse(src.slice(src.indexOf("=") + 1, src.lastIndexOf(";")));
(async () => {
  const keys = process.argv.slice(2);
  const rows = keys.map((k) => `<div><b>${k}</b><br><img src="${F[k]}"><img src="data:image/svg+xml;base64,${fs.readFileSync(path.join(__dirname, "out-flags", k + ".svg")).toString("base64")}"></div>`).join("");
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--allow-file-access-from-files"] });
  const p = await b.newPage(); await p.setViewport({ width: 1000, height: 300 * keys.length });
  await p.setContent(`<style>body{background:#888;font:16px sans-serif}img{width:450px;height:300px;object-fit:contain;margin:4px}</style>${rows}`);
  await new Promise((r) => setTimeout(r, 1500));
  await p.screenshot({ path: path.join(__dirname, "shots", "flags-confronto.png"), fullPage: true }); await b.close();
})();
