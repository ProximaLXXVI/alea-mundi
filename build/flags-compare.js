// Confronta ogni bandiera originale (js/flags.js) con la versione in out-flags/ a 600px: differenza media dei pixel.
const fs = require("fs"), path = require("path"), puppeteer = require("puppeteer-core");
const src = fs.readFileSync(path.join(__dirname, "..", "js", "flags.js"), "utf8");
const F = JSON.parse(src.slice(src.indexOf("=") + 1, src.lastIndexOf(";")));
const OUT = path.join(__dirname, "out-flags");
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--allow-file-access-from-files"] });
  const p = await b.newPage();
  await p.setContent("<html><body></body></html>");
  const res = [];
  for (const [k, v] of Object.entries(F)) {
    const f = path.join(OUT, k + ".svg"); if (!fs.existsSync(f)) continue;
    const slim = "data:image/svg+xml;base64," + fs.readFileSync(f).toString("base64");
    const d = await p.evaluate(async (a, c) => {
      const load = (s) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = s; });
      const [i1, i2] = [await load(a), await load(c)]; if (!i1 || !i2) return -1;
      const px = (i) => { const cv = document.createElement("canvas"); cv.width = 600; cv.height = 400; const x = cv.getContext("2d"); x.drawImage(i, 0, 0, 600, 400); return x.getImageData(0, 0, 600, 400).data; };
      const A = px(i1), B = px(i2); let s = 0; for (let j = 0; j < A.length; j++) s += Math.abs(A[j] - B[j]); return s / A.length;
    }, v, slim);
    res.push([d, k]);
  }
  await b.close();
  res.sort((a, b) => b[0] - a[0]);
  console.log("peggiori (0 = identica, >2 = da guardare):");
  console.log(res.slice(0, 15).map((r) => r[1] + " " + r[0].toFixed(2)).join("\n"));
  console.log("sopra 2:", res.filter((r) => r[0] > 2 || r[0] < 0).length, "su", res.length);
})();
