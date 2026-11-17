// Scarica le bandiere storiche e delle unioni reali e le aggiunge a js/flags.js.
// h-XXX = titoli storici (js/storici.js) · u-ID = unioni (js/politica.js) · b-ID = grandi blocchi (js/politica.js)
// Uso: node storici-build.js   (da rilanciare dopo build.js, che riscrive flags.js)
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const JS = path.join(__dirname, "..", "js");
const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(JS, "storici.js"), "utf8"), ctx);
vm.runInContext(fs.readFileSync(path.join(JS, "politica.js"), "utf8"), ctx);
const S = ctx.window.GD_STORICI, P = ctx.window.GD_POLITICA;
const fsrc = fs.readFileSync(path.join(JS, "flags.js"), "utf8");
const FLAGS = JSON.parse(fsrc.slice(fsrc.indexOf("=") + 1, fsrc.lastIndexOf(";")));
const CACHE = path.join(__dirname, "flagcache");
fs.mkdirSync(CACHE, { recursive: true });
const UA = { "User-Agent": "AleaMundi-build/1.0 (local hobby game)" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(name) {
  // "local:file.svg" = bandiera disegnata da noi in build/flags-custom (per le unioni senza una bandiera libera su Wikimedia)
  if (name.startsWith("local:")) { const p = path.join(__dirname, "flags-custom", path.basename(name.slice(6))); return fs.existsSync(p) ? { buf: fs.readFileSync(p), png: false, cached: true } : null; }
  const png = /\.png$/i.test(name);
  const cf = path.join(CACHE, ("wiki:" + name).replace(/[^a-z0-9_.-]/gi, "_") + (png ? "" : ".svg"));
  if (fs.existsSync(cf)) return { buf: fs.readFileSync(cf), png, cached: true };
  for (let t = 0; t < 6; t++) {
    const url = "https://commons.wikimedia.org/wiki/Special:FilePath/" + encodeURIComponent(name) + (png ? "?width=900" : "");
    const res = await fetch(url, { headers: UA });
    if (res.ok) {
      const buf = Buffer.from(await res.arrayBuffer());
      if (!png && !buf.toString("utf8").includes("<svg")) return null;
      fs.writeFileSync(cf, buf);
      return { buf, png };
    }
    if (res.status === 404) return null;
    await sleep(4000 * (t + 1));
  }
  return null;
}
const jobs = [];
for (const [id, v] of Object.entries(S)) if (v.wiki) jobs.push(["h-" + id, v.wiki]);
for (const u of P.UNIONS) if (u.wiki) jobs.push(["u-" + u.id, u.wiki]);
for (const [id, b] of Object.entries(P.BLOCS)) if (b.wiki) jobs.push(["b-" + id, b.wiki]);
(async () => {
  const ok = [], ko = [];
  for (const [key, list] of jobs) {
    let r = null;
    for (const w of list) { r = await get(w); if (r) break; await sleep(1500); }
    if (r) { FLAGS[key] = (r.png ? "data:image/png;base64," : "data:image/svg+xml;base64,") + r.buf.toString("base64"); ok.push(key); if (!r.cached) fs.writeFileSync(path.join(JS, "flags.js"), "window.FLAG_DATA=" + JSON.stringify(FLAGS) + ";\n"); } else ko.push(key);
    if (!r || !r.cached) await sleep(1500);
  }
  fs.writeFileSync(path.join(JS, "flags.js"), "window.FLAG_DATA=" + JSON.stringify(FLAGS) + ";\n");
  console.log("ok:", ok.length, "| mancanti (terranno la bandiera del fondatore):", ko.join(",") || "nessuna");
})();
