// Dagli emblemi estratti (emblemi-raw.json) tiene quelli buoni (senza stelle né scritte) → js/emblems.js
const fs = require("fs"), path = require("path");
const E = JSON.parse(fs.readFileSync(path.join(__dirname, "emblemi-raw.json"), "utf8"));
// stemmi propri dei paesi, a colori
const OWN = ["AFG", "ALB", "AND", "BLZ", "BOL", "BRB", "BRN", "BTN", "DOM", "ECU", "EGY", "ESP", "FJI", "GTM", "HRV", "HTI", "IND", "KEN", "KHM", "LBN", "LIE", "LSO", "MDA", "MEX", "MLT", "MNE", "MNG", "NIC", "OMN", "PRT", "SMR", "SRB", "SVK", "SWZ", "UGA", "VUT", "KOR"];
// stemmi storici usati per paesi senza stemma nella bandiera di oggi
const HIST = { RUS: "r-DNR", IRN: "h-IRN", ETH: "h-ETH", CHN: "h-CHN" };
// figure araldiche (da ricolorare): chiave figura → emblema sorgente
const FIG = { lion: "h-ETH", eagle: "h-FRA", eagle2: "ALB", dragon: "BTN", crane: "UGA", tree: "LBN", trident: "BRB", crown: "LIE", temple: "KHM", swan: "r-WAU", hawk: "u-far", wheel: "IND", lionsun: "h-IRN" };
const out = { own: {}, fig: {} };
for (const k of OWN) if (E[k]) out.own[k] = { s: E[k].svg, ar: E[k].ar };
for (const [k, s] of Object.entries(HIST)) if (E[s]) out.own[k] = { s: E[s].svg, ar: E[s].ar };
for (const [k, s] of Object.entries(FIG)) if (E[s]) out.fig[k] = { s: E[s].svg, ar: E[s].ar };
const txt = "// generato da build/emblemi-scegli.js: stemmi estratti dalle bandiere vere (own) e figure araldiche da ricolorare (fig)\nwindow.GD_EMBLEMS = " + JSON.stringify(out) + ";\n";
fs.writeFileSync(path.join(__dirname, "..", "js", "emblems.js"), txt);
console.log("stemmi:", Object.keys(out.own).length, "| figure:", Object.keys(out.fig).length, "| KB:", Math.round(txt.length / 1024));
