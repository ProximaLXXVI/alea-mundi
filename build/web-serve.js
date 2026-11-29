// Server locale per provare dist/ con le stesse intestazioni di sicurezza previste online.
// Uso: node build/web-serve.js [porta=8377]  → http://localhost:8377 (solo da questo PC)
const http = require("http"), fs = require("fs"), path = require("path");
const DIST = path.join(__dirname, "..", "dist");
const PORT = +(process.argv[2] || 8377);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg" };
// stesse regole che andranno su Cloudflare (file _headers)
const SEC = {
  "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; manifest-src 'self'; img-src 'self' data:; media-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "Cross-Origin-Opener-Policy": "same-origin",
  "X-Frame-Options": "DENY",
};
http.createServer((req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405); return res.end(); }
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p.endsWith("/")) p += "index.html";
  const f = path.normalize(path.join(DIST, p));
  if (!f.startsWith(DIST + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(f, (err, buf) => {
    if (err) { res.writeHead(404, SEC); return res.end("404"); }
    const ext = path.extname(f);
    // le bandiere SVG non possono eseguire script nemmeno se aperte da sole
    const extra = ext === ".svg" ? { "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:" } : {};
    res.writeHead(200, { ...SEC, "Content-Type": TYPES[ext] || "application/octet-stream", "Cache-Control": f.includes(path.sep + "dati" + path.sep) ? "no-store" : "no-cache", ...extra });
    res.end(req.method === "HEAD" ? undefined : buf);
  });
}).listen(PORT, "127.0.0.1", () => console.log(`Alea Mundi pubblico su http://localhost:${PORT}`));
