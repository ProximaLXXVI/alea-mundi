// Estrae gli stemmi/emblemi dalle bandiere vere (SVG) togliendo fasce, croci e sfondi: restano gli elementi "piccoli"
// (scudi, aquile, leoni, piante…). Salva build/emblemi-raw.json { ISO: { svg, ar, n } } per la revisione.
const puppeteer = require("puppeteer-core");
const path = require("path"), fs = require("fs");
const { pathToFileURL } = require("url");
(async () => {
  const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--allow-file-access-from-files"] });
  const page = await browser.newPage();
  await page.goto(pathToFileURL(path.join(__dirname, "..", "index.html")).href);
  await new Promise((r) => setTimeout(r, 1500));
  const out = await page.evaluate(() => {
    const M = GD.META, res = {};
    const host = document.createElement("div");
    host.style.cssText = "position:fixed;left:0;top:0;width:640px;height:480px;opacity:0;pointer-events:none";
    document.body.appendChild(host);
    const SHAPES = "path,rect,circle,ellipse,polygon,polyline,line,use,text,image";
    const keys = [...Object.keys(M).filter((k) => !M[k].cat && M[k].f).map((k) => [k, M[k].f]), ...Object.keys(window.FLAG_DATA).filter((k) => /^[hrux]-/.test(k)).map((k) => [k, k])];
    for (const [iso, f] of keys) {
      const src = window.FLAG_DATA[f];
      if (!src) continue;
      let txt;
      try { txt = src.startsWith("data:image/svg+xml;base64,") ? decodeURIComponent(escape(atob(src.slice(26)))) : decodeURIComponent(src.slice(src.indexOf(",") + 1)); } catch (e) { continue; }
      host.innerHTML = txt;
      const svg = host.querySelector("svg");
      if (!svg) continue;
      svg.setAttribute("width", "640"); svg.setAttribute("height", "480");
      svg.setAttribute("preserveAspectRatio", "none");
      const box = svg.getBoundingClientRect();
      const W = box.width, H = box.height;
      const els = [...svg.querySelectorAll(SHAPES)].filter((e) => !e.closest("defs,clipPath,mask,pattern,symbol,marker"));
      const keep = [];
      for (const e of els) {
        const r = e.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        const area = (r.width * r.height) / (W * H);
        const spanW = r.width >= W * 0.93, spanH = r.height >= H * 0.93;
        if (area > 0.22 || spanW || spanH) e.setAttribute("data-bg", "1");
        else keep.push(r);
      }
      for (const e of svg.querySelectorAll("[data-bg]")) e.remove();
      if (!keep.length) continue;
      const x0 = Math.min(...keep.map((r) => r.left)), y0 = Math.min(...keep.map((r) => r.top)), x1 = Math.max(...keep.map((r) => r.right)), y1 = Math.max(...keep.map((r) => r.bottom));
      const bw = x1 - x0, bh = y1 - y0;
      if (bw * bh < W * H * 0.004) continue;
      // da coordinate dello schermo a coordinate dell'SVG
      const ctm = svg.getScreenCTM().inverse();
      const p0 = new DOMPoint(x0, y0).matrixTransform(ctm), p1 = new DOMPoint(x1, y1).matrixTransform(ctm);
      const pad = Math.max(p1.x - p0.x, p1.y - p0.y) * 0.02;
      svg.setAttribute("viewBox", `${p0.x - pad} ${p0.y - pad} ${p1.x - p0.x + 2 * pad} ${p1.y - p0.y + 2 * pad}`);
      svg.removeAttribute("width"); svg.removeAttribute("height"); svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
      const s = new XMLSerializer().serializeToString(svg);
      res[iso] = { svg: "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(s))), ar: +((p1.x - p0.x) / (p1.y - p0.y)).toFixed(3), n: keep.length, cover: +((bw * bh) / (W * H)).toFixed(3) };
    }
    return res;
  });
  fs.writeFileSync(path.join(__dirname, "emblemi-raw.json"), JSON.stringify(out));
  console.log("emblemi estratti:", Object.keys(out).length);
  await browser.close();
})();
