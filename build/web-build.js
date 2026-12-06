// Prepara il sito pubblico in dist/: pagina, motore, mappa, bandiere leggere ed episodi.
// Uso: node build/web-build.js [--dati cartella]   (default server/dati)
// Prima: node build/flags-slim.js (bandiere) e almeno un node server/episodio.js (dati).
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..");
const DIST = path.join(ROOT, "dist");
const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };
const DATI = path.resolve(arg("dati", path.join(ROOT, "server", "dati")));

fs.rmSync(DIST, { recursive: true, force: true });
const cp = (from, to) => { fs.mkdirSync(path.dirname(path.join(DIST, to)), { recursive: true }); fs.copyFileSync(path.join(ROOT, from), path.join(DIST, to)); };
const cpDir = (from, to, filter) => {
  fs.mkdirSync(path.join(DIST, to), { recursive: true });
  for (const f of fs.readdirSync(from)) { const p = path.join(from, f); if (fs.statSync(p).isFile() && (!filter || filter(f))) fs.copyFileSync(p, path.join(DIST, to, f)); }
};

// pagina e stile
// nuova interfaccia sul sito (Andrea 05/12: "la voglio su aleamundi.pages.dev"); la precedente resta a /classico.html
cp("web/zero.html", "index.html");
cp("web/index.html", "classico.html");
cp("web/css/zero.css", "css/zero.css"); cp("web/js/zero.js", "js/zero.js"); cp("web/js/zero-live.js", "js/zero-live.js"); cp("web/js/notizie-foto.js", "js/notizie-foto.js"); cp("web/js/musica.js", "js/musica.js"); // musica di sottofondo (Andrea 06/12)
cp("web/privacy.html", "privacy.html"); cp("web/css/privacy.css", "css/privacy.css"); // informativa privacy, richiesta da Google per "Entra con Google" (Andrea 06/12)
cp("web/404.html", "404.html"); // senza questa Cloudflare risponde con la pagina principale anche agli indirizzi inesistenti
if (process.env.ALEA_LAB) { fs.mkdirSync(path.join(DIST, "__lab"), { recursive: true }); cp("web/lab/tempo.js", "__lab/tempo.js"); cp("web/lab/pannello.js", "__lab/pannello.js"); cp("web/css/lab.css", "css/lab.css"); cp("web/zero.html", "zero.html"); } // laboratorio solo locale (Andrea 04/12), mai pubblicato
cp("web/css/sala.css", "css/sala.css");
cp("web/css/tema.css", "css/tema.css"); // nuova interfaccia (Andrea 17/11, spunto GeoGuessr)
for (const f of fs.readdirSync(path.join(__dirname, "..", "web", "fonts"))) cp("web/fonts/" + f, "fonts/" + f); // Barlow (licenza OFL)
cp("js/map.js", "js/map.js"); // mappa dell'app, stessa grafica del gioco sul PC
cp("js/regioni-visibili.js", "js/regioni-visibili.js");
cp("web/js/sito.js", "js/sito.js");
cp("web/js/rotte.js", "js/rotte.js"); // tratte commerciali sulla mappa
cp("web/js/utente.js", "js/utente.js");
cp("web/js/livelli.js", "js/livelli.js"); // esperienza e livelli dei profili (Andrea 25/11), stesso file del server
cp("web/js/ui.js", "js/ui.js");
cp("web/js/modi.js", "js/modi.js"); // pop-up delle modalità dal menu ☰ (Andrea 29/11) // profilo dello spettatore: badge con nome e punti, scheda personale (Andrea 17/11)
cp("web/js/adesso.js", "js/adesso.js"); // striscia "Adesso": azioni a tempo in volo (Andrea 16/11)
cp("web/js/globo.js", "js/globo.js"); // vista globo (Andrea 17/11)
cp("web/js/tecnologie.js", "js/tecnologie.js"); // tecnologie dei paesi e satelliti (Andrea 22/11)
cp("web/js/capitali.js", "js/capitali.js"); // capitali e veduta della capitale nella scheda (Andrea 22/11)
cp("web/js/militari.js", "js/militari.js"); // rotte militari e voli presidenziali (Andrea 23/11)
cp("web/js/tg.js", "js/tg.js"); // TG di Alea Mundi (Andrea 23/11)
cp("web/js/guida.js", "js/guida.js"); // guida al primo ingresso (Andrea 23/11)
// immagini delle capitali (build/capitali-ai.py) e rilievo ad alta risoluzione per lo zoom (build/rilievo-tasselli.py)
if (fs.existsSync(path.join(ROOT, "web/js/capitali-foto.js"))) cp("web/js/capitali-foto.js", "js/capitali-foto.js");
if (fs.existsSync(path.join(ROOT, "web/img/capitali"))) cpDir(path.join(ROOT, "web/img/capitali"), "img/capitali", (f) => f.endsWith(".jpg"));
for (const L of ["3", "4", "5"]) if (fs.existsSync(path.join(ROOT, "web/img/rilievo", L))) cpDir(path.join(ROOT, "web/img/rilievo", L), "img/rilievo/" + L, (f) => f.endsWith(".jpg"));
cp("web/img/terra-r.jpg", "img/terra-r.jpg"); // base del globo con rilievo (da terra.jpg + Natural Earth, build/rilievo-tasselli.py); // cartina fisica del globo: Blue Marble NASA, pubblico dominio (Andrea 22/11)
cp("web/js/simboli.js", "js/simboli.js");
cp("web/js/monumenti.js", "js/monumenti.js");
cp("web/js/icone.js", "js/icone.js"); // icone disegnate al posto delle emoji (Andrea 17/11)
cp("web/js/battaglia.js", "js/battaglia.js"); // effetti delle battaglie sul globo (Andrea 17/11) // monumenti in 3D semplificato e colorato (Andrea 17/11) // monumenti, trincee, stretti chiusi, Mondiali (Andrea 17/11)
cp("web/js/en.js", "js/en.js"); // traduttore inglese dei testi del motore
cp("icon.png", "icon.png");
// "La tua potenza": la stessa mappa per le nuove partite nel browser e sul server.
cp("web/potenza.html", "potenza.html");
cp("web/potenza.webmanifest", "potenza.webmanifest"); cp("web/alea.webmanifest", "alea.webmanifest"); // nuova interfaccia dalla schermata Home (Andrea 05/12) // gioco aperto come app dalla schermata Home, senza barre del browser (Andrea 29/11)
cp("web/css/potenza.css", "css/potenza.css");
cp("web/js/potenza.js", "js/potenza.js");
cp("web/js/potenza-truppe.js", "js/potenza-truppe.js");
cp("web/js/potenza-motore.js", "js/potenza-motore.js");
cp("web/js/potenza-stile.js", "js/potenza-stile.js");
cpDir(path.join(ROOT, "web/img/carte"), "img/carte", (f) => f.endsWith(".webp")); // illustrazioni delle 32 carte (Andrea 29/11)
if (fs.existsSync(path.join(ROOT, "web/img/notizie"))) cpDir(path.join(ROOT, "web/img/notizie"), "img/notizie", (f) => /\.(jpg|webp|png)$/.test(f)); // foto del TG e delle notizie (Andrea 05/12)
if (fs.existsSync(path.join(ROOT, "web/video"))) cpDir(path.join(ROOT, "web/video"), "video", (f) => f.endsWith(".mp4")); // video di apertura e chiusura del TG (Andrea 06/12, generati con Veo)
if (fs.existsSync(path.join(ROOT, "web/audio"))) cpDir(path.join(ROOT, "web/audio"), "audio", (f) => f.endsWith(".mp3")); // musica del TG: intro, sottofondo, chiusura (Andrea 05/12)
const datiMappa = require("node:vm").runInNewContext(fs.readFileSync(path.join(ROOT, "js/data.js"), "utf8") + "\nwindow.GEO_DATA", { window: {} });
const mappaPotenza = require("./potenza-mappa").preparaMappa(datiMappa);
fs.writeFileSync(path.join(DIST, "js", "potenza-mondo.json"), JSON.stringify(mappaPotenza.mondo));
fs.writeFileSync(path.join(DIST, "js", "potenza-mappa.js"), "window.GD_POT_MAPPA=" + JSON.stringify(mappaPotenza) + ";\n");
// motore del gioco (stessi file dell'app) e librerie, servite dal sito stesso: niente CDN esterni
for (const f of ["data.js", "flagcolors.js", "flaggen.js", "flagmovimento.js", "names.js", "storici.js", "politica.js", "lore.js", "game.js", "centri.js", "porti.js", "mare.js", "mare-rotta.js", "economia.js", "risorse.js", "tecnica.js", "eventi.js", "potenze.js", "imperi.js"]) cp("js/" + f, "js/" + f);
// Il Live e il classico condividono game.js. Il catalogo è disponibile prima della prima mappa.
const logicaBandiere = ["bandiere-storiche-dati.js", "bandiere-storiche.js", "bandiere-nuove.js"];
const gioco = path.join(DIST, "js", "game.js");
fs.writeFileSync(gioco, [...logicaBandiere.map((f) => fs.readFileSync(path.join(ROOT, "js", f), "utf8")),
  fs.readFileSync(gioco, "utf8")].join("\n"));
cpDir(path.join(ROOT, "bandiere-storiche"), "bandiere-storiche", (f) => f.endsWith(".svg"));
cp("server/patch.js", "js/patch.js");
// generatore delle bandiere composte come nell'app (scaricato dal sito dopo l'avvio, ~1,5 MB compresso)
for (const f of ["emblems.js", "armoria-charges.js", "armoria.js", "armoria-bbox.js", "flagderivata-dati.js", "flagderivata.js", "flagderivata-v4.js", "flagcomp.js"]) cp("js/" + f, "js/" + f);
cp("server/genera.js", "js/genera.js");
cp("server/proposte.js", "js/proposte.js");
cp("server/interventi.js", "js/interventi.js"); // interventi degli spettatori (stesso codice del server) // stessi round del server, per la modalità libera
cp("vendor/d3.min.js", "js/vendor/d3.min.js");
cp("vendor/topojson-client.min.js", "js/vendor/topojson-client.min.js");

// bandiere: un file per bandiera + elenco chiavi → percorso (al posto dei 23 MB di flags.js)
const OUTF = path.join(__dirname, "out-flags");
if (!fs.existsSync(OUTF)) throw new Error("Manca build/out-flags: lancia prima node build/flags-slim.js");
cpDir(OUTF, "flags", (f) => /^[A-Za-z0-9_-]+\.(svg|png)$/.test(f));
const keys = {};
// bandiere dei paesi dentro un unico file (arrivano tutte insieme, ~0,4 MB compresso): prima comparivano una alla volta.
// Restano file separati, scaricati solo se servono, le storiche/unioni/blocchi (h-, u-, b-) più pesanti di 60 KB.
let inPack = 0;
for (const f of fs.readdirSync(path.join(DIST, "flags"))) {
  const k = f.replace(/\.(svg|png)$/, ""), buf = fs.readFileSync(path.join(DIST, "flags", f));
  if (/^[hub]-/.test(k) && buf.length > 60000) { keys[k] = "flags/" + f; continue; }
  keys[k] = f.endsWith(".png") ? "data:image/png;base64," + buf.toString("base64") : "data:image/svg+xml;utf8," + encodeURIComponent(buf.toString("utf8"));
  inPack++;
}
fs.writeFileSync(path.join(DIST, "js", "flagkeys.js"), "window.FLAG_DATA=" + JSON.stringify(keys) + ";\n");
console.log(`bandiere: ${inPack} nel pacchetto unico, ${Object.keys(keys).length - inPack} separate`);

// dati pubblici: solo episodi, ultimo e albo (lo stato completo della partita resta sul server)
if (fs.existsSync(path.join(DATI, "ultimo.json"))) {
  fs.mkdirSync(path.join(DIST, "dati"), { recursive: true });
  for (const f of ["ultimo.json", "albo.json"]) if (fs.existsSync(path.join(DATI, f))) fs.copyFileSync(path.join(DATI, f), path.join(DIST, "dati", f));
  // online solo l'ultimo episodio (scelta di Andrea: sito leggero)
  const ult = JSON.parse(fs.readFileSync(path.join(DATI, "ultimo.json"), "utf8"));
  if (!/^episodi\/S\d{2}E\d{3}\.json$/.test(ult.file)) throw new Error("ultimo.json: percorso episodio non valido");
  fs.mkdirSync(path.join(DIST, "dati", "episodi"), { recursive: true });
  fs.copyFileSync(path.join(DATI, ult.file), path.join(DIST, "dati", ult.file));
  // bandiere composte usate dall'episodio (disegnate dal server, server/bandiere.js)
  const ep = JSON.parse(fs.readFileSync(path.join(DATI, ult.file), "utf8"));
  let nb = 0;
  for (const rel of Object.values(ep.bandiere || {})) {
    if (!/^bandiere\/[0-9a-f]{16}\.svg$/.test(rel) || !fs.existsSync(path.join(DATI, rel))) continue;
    fs.mkdirSync(path.join(DIST, "dati", "bandiere"), { recursive: true });
    fs.copyFileSync(path.join(DATI, rel), path.join(DIST, "dati", rel)); nb++;
  }
  console.log(`bandiere composte dell'episodio: ${nb}`);
}
// TG con voci neurali (build/tg-audio.js): l'ultima edizione salvata nel ramo dati
if (fs.existsSync(path.join(DATI, "tg"))) {
  fs.mkdirSync(path.join(DIST, "tg"), { recursive: true });
  let n = 0;
  for (const f of fs.readdirSync(path.join(DATI, "tg"))) if (/^([0-9a-f]{16}\.mp3|edizione-(it|en)\.json)$/.test(f)) { fs.copyFileSync(path.join(DATI, "tg", f), path.join(DIST, "tg", f)); n++; }
  console.log(`TG: ${n} file`);
}

// regole di sicurezza per Cloudflare Pages (le stesse di build/web-serve.js)
fs.writeFileSync(path.join(DIST, "_headers"), `/*
  Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; manifest-src 'self'; font-src 'self'; img-src 'self' data:; media-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
  Cross-Origin-Opener-Policy: same-origin
  X-Frame-Options: DENY
  Strict-Transport-Security: max-age=31536000
  Cache-Control: no-cache
/flags/*
  ! Content-Security-Policy
  ! Cache-Control
  Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; img-src data:
  Cache-Control: public, max-age=86400
/img/*
  ! Cache-Control
  Cache-Control: public, max-age=604800
/dati/*
  ! Cache-Control
  Cache-Control: no-store
/dati/bandiere/*
  ! Content-Security-Policy
  ! Cache-Control
  Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; img-src data:
  Cache-Control: public, max-age=86400
`);

let n = 0, size = 0;
(function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else { n++; size += fs.statSync(p).size; } } })(DIST);
console.log(`dist/: ${n} file, ${(size / 1048576).toFixed(1)} MB`);
