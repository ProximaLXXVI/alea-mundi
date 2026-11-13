// Misura l'ingombro vero di ogni figura di Armoria (js/armoria-charges.js) → js/armoria-bbox.js, per centrarle e scalarle bene
const puppeteer = require("puppeteer-core"), path = require("path"), fs = require("fs"), { pathToFileURL } = require("url");
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--allow-file-access-from-files"] });
  const p = await b.newPage();
  await p.goto("about:blank");
  await p.addScriptTag({ path: path.join(__dirname, "..", "js", "armoria-charges.js") });
  const bb = await p.evaluate(() => {
    const out = {};
    document.body.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300"><g id="h"></g></svg>';
    const h = document.getElementById("h");
    for (const [k, g] of Object.entries(window.ARMORIA_CHARGES)) {
      h.innerHTML = g.replace(' id="@"', "");
      const r = h.getBBox();
      out[k] = [r.x, r.y, r.width, r.height].map((v) => Math.round(v * 10) / 10);
    }
    return out;
  });
  fs.writeFileSync(path.join(__dirname, "..", "js", "armoria-bbox.js"), "// generato da build/armoria-bbox.js: ingombro [x, y, larghezza, altezza] di ogni figura di Armoria\nwindow.ARMORIA_BBOX = " + JSON.stringify(bb) + ";\n");
  console.log("figure misurate:", Object.keys(bb).length, "| esempi:", JSON.stringify({ lionRampant: bb.lionRampant, eagle: bb.eagle, camel: bb.camel, elephant: bb.elephant }));
  await b.close();
})();
