// Previsione prima della stagione e coda per gli stati che nascono durante il Live.
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const { performance } = require("perf_hooks");
const { caricaMotore } = require("./motore");
const genera = require("./genera");
const P = require("./patch");

const root = path.join(__dirname, "..");
const ARCHIVIO = "archivio-bandiere";
const percorsoArchivio = /^archivio-bandiere\/png\/[0-9a-f]{64}\.png$/;
const validoPercorso = (p) => typeof p === "string" && (/^bandiere\/[0-9a-f]{16}\.svg$/.test(p) || percorsoArchivio.test(p));
const normalizza = (n) => n.normalize("NFC").replace(/[’‘\x60´]/g, "'").replace(/\s+/g, " ").trim().toLowerCase();
const chiave = (nome, gov) => normalizza(nome) + "|" + gov;
function leggi(file, assente) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); }
  catch (e) { if (e.code === "ENOENT") return assente; throw e; }
}
function scrivi(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive:true });
  const tmp = file + "." + process.pid + ".tmp";
  try { fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + "\n"); fs.renameSync(tmp, file); }
  finally { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); }
}
function indice(dati) {
  const file = path.join(dati, ARCHIVIO, "indice.json");
  const val = leggi(file, { versione:1, bandiere:{} });
  if (val.versione !== 1 || !val.bandiere || typeof val.bandiere !== "object" || Array.isArray(val.bandiere)) throw Error("Indice delle bandiere non valido.");
  return val.bandiere;
}
function bandieraInArchivio(dati, marker, index) {
  const image = index[marker]?.png;
  if (!image || !/^png\/[0-9a-f]{64}\.png$/.test(image)) return null;
  const url = ARCHIVIO + "/" + image;
  return fs.existsSync(path.join(dati, url)) ? url : null;
}

const GOVERNI = { R:"Repubblica democratica",F:"Repubblica federale",M:"Monarchia costituzionale",A:"Monarchia assoluta",
  G:"Giunta militare",D:"Regime autoritario",I:"Repubblica islamica",E:"Emirato islamico",C:"Partito unico comunista" };
const FEDE = {islam:"Islam come riferimento costituzionale",plural:"Pluralismo religioso",secular:"Istituzioni laiche",
  lutheran:"Chiesa evangelico-luterana riconosciuta",buddhist:"Patrimonio spirituale buddhista"};
const ORIGINE = {pact:"Fusione o patto",claim:"Rivendicazione storica",world:"Unificazione mondiale",realm:"Ascesa dopo le conquiste",
  dual:"Unione di due potenze",coup:"Cambio di governo",civil:"Guerra civile",revolt:"Rivolta",secession:"Secessione"};

function scheda(G, id) {
  const nome = G.name(id), governo = G.gov(id), n = G.nation(id) || {};
  const { faith, origin, members } = G.compInfo(id);
  const sede = G.capital(id) || G.home(id) || G.founder(id), st = G.state;
  const territori = G.ownedBy(id);
  const anno = 2026 + (st.round - 1);
  const cron = (st.chron || []).filter((c) => c.o === id).slice(-12).map((c) => `Round ${c.r} · ${c.t}`);
  const battaglie = (st.log || []).filter((e) => e.t?.length && (e.ao === id || e.do === id)).slice(0,8);
  for (const e of battaglie) cron.push(`Round ${e.r} · ${e.w === id ? "Conquista" : "Perde"} ${e.t.map((t)=>G.origName(t)).join(", ")}`);
  return { nome, governo, anno, round:st.round, territori, religione:faith, storia:cron,
    scheda: [
      "STATO: " + nome,
      `NATO: ${ORIGINE[origin] || "Nazione nata in partita"} · ${anno}${n.born ? " · round "+n.born : ""}`,
      "GOVERNO: " + (GOVERNI[governo] || governo),
      "RELIGIONE DELLO STATO: " + (FEDE[faith] || "Nessuna indicazione istituzionale"),
      "TERRITORI: centro del potere " + G.origName(sede) + "; fondatori " + members.map((t)=>G.origName(t)).join(", ") +
        "; " + territori.map(t=>G.origName(t)).join(", "),
      "STORIA: " + (cron.join(" | ") || "Nessun evento precedente registrato"),
    ].join("\n"),
  };
}

// L'episodio può cambiare nome e governo più volte. Conta anche identità di un solo passo.
function visita(G, ep, cb) {
  const originale = G.state;
  try {
    G.state = P.clone(ep.inizio);
    cb(G);
    for (const passo of ep.passi) { P.apply(G.state, passo.patch); cb(G); }
  } finally {
    G.state = originale;
    // La visita cambia solo lo stato in memoria. Le adiacenze del chiamante restano valide.
  }
}
function raccogli(G, out, nuovi, visti) {
  for (const id of G.owners()) {
    if (nuovi && !visti.has(id)) { visti.add(id); nuovi.add(id); }
    const n = G.nation(id);
    const name = G.name(id);
    if (!n || n.ns || G.isOrigName(name)) continue;
    const k = chiave(name,G.gov(id));
    if (!out.has(k)) out.set(k, scheda(G,id));
  }
}

function previsione(stagione, { seed = 3812026, modo = "live" } = {}) {
  const start = performance.now(), oldRandom = Math.random;
  const G = caricaMotore(), out = new Map(), nuovi = new Set();
  let state = (seed ^ stagione) >>> 0;
  Math.random = () => { state = (Math.imul(state,1664525)+1013904223)>>>0; return state/4294967296; };
  try {
    G.newGame("storia");
    // Anteprima con il motore del Live, senza interventi degli spettatori.
    if (modo === "storia") genera.regole(G);
    else genera.regoleLive(G);
    const visti = new Set(G.owners());
    while (!G.state.over) {
      const ep = genera(G,P,1,{});
      visita(G,ep,(g)=>raccogli(g,out,nuovi,visti));
    }
    return { stagione, seed, modo, round:G.state.round, nati:nuovi.size,
      finale:G.state.over.kind, durataSimulazioneMs:Math.round(performance.now()-start), stati:[...out.values()] };
  } finally { Math.random = oldRandom; }
}

const codaFile = (dir) => path.join(dir,"bandiere-in-attesa.json");
function codaPerEpisodio(G,ep,dati) {
  const stati = new Map();
  visita(G,ep,(g) => raccogli(g,stati));
  return accoda(dati,[...stati.values()]);
}
function accoda(dati, stati) {
  const index = indice(dati), saved = leggi(codaFile(dati), { stati:[] }).stati || [];
  const all = new Map(saved.map(v => [chiave(v.nome,v.governo),v]));
  for (const v of stati) {
    const k = chiave(v.nome,v.governo);
    if (!all.has(k)) all.set(k,v);
  }
  for (const k of all.keys()) if (bandieraInArchivio(dati,k,index)) all.delete(k);
  if (all.size || saved.length) scrivi(codaFile(dati),{ stati:[...all.values()] });
  return [...all.values()];
}
function elabora(dati, stati, { worker = process.env.ALEA_BANDIERE_WORKER, esegui = spawnSync } = {}) {
  const start = performance.now(), index = indice(dati);
  const list = new Map(stati.map(v => [chiave(v.nome,v.governo),v]));
  const mancanti = [...list].filter(([k]) => !bandieraInArchivio(dati,k,index)).map(([,v])=>v);
  const riusate = list.size - mancanti.length;
  if (worker && mancanti.length) {
    const dest = path.join(dati,"bandiere-job.json");
    scrivi(dest,{stati:mancanti});
    const res = esegui(worker,[path.join(root,"build","bandiere-ai.py"),"--manifest",dest,"--archivio",path.join(dati,ARCHIVIO)],{
      cwd:root,stdio:"inherit",windowsHide:true,
    });
    if (res.error || res.status !== 0) console.log("Worker bandiere interrotto. Gli stati ancora mancanti restano in coda.");
  }
  const ultimo = indice(dati);
  const fallite = mancanti.filter(v => !bandieraInArchivio(dati,chiave(v.nome,v.governo),ultimo));
  const attesa = accoda(dati, fallite);
  if (worker && fallite.length) {
    const ritenta = new Set(fallite.map(v => chiave(v.nome,v.governo)));
    // Ruota chi non è riuscito. Un caso difficile non deve bloccare il resto della coda.
    scrivi(codaFile(dati),{stati:attesa.filter(v => !ritenta.has(chiave(v.nome,v.governo))).concat(fallite)});
  }
  return { richieste:list.size, riusate, generate:mancanti.length-fallite.length, riserva:fallite.length,
    durataArchivioMs:Math.round(performance.now()-start) };
}
function prepara(dati, stagione, opts = {}) {
  const file = path.join(dati,"previsioni-bandiere",`S${stagione}.json`);
  const piano = leggi(file,null) || previsione(stagione,opts);
  scrivi(file,piano); // Riprende lo stesso piano dopo un arresto del worker.
  const esito = elabora(dati,piano.stati,opts);
  const report = {...esito,round:piano.round,nati:piano.nati,finale:piano.finale,durataSimulazioneMs:piano.durataSimulazioneMs};
  scrivi(path.join(dati,"previsioni-bandiere",`S${stagione}-esito.json`),report);
  return report;
}

if (require.main === module) {
  const get = (name, fallback) => {
    const i = process.argv.indexOf(name);
    return i === -1 ? fallback : process.argv[i+1];
  };
  const dati = path.resolve(get("--dati", path.join(root,"dati")));
  if (process.argv.includes("--riprova")) {
    const voci = leggi(codaFile(dati), {stati:[]}).stati;
    console.log(JSON.stringify(elabora(dati,voci)));
  } else {
    const stagione = Number(get("--stagione",NaN));
    if (!Number.isSafeInteger(stagione) || stagione < 1) throw Error("Indica una stagione positiva con --stagione.");
    console.log(JSON.stringify(prepara(dati,stagione,{seed:Number(get("--seed","3812026"))})));
  }
}

module.exports = { ARCHIVIO, validoPercorso, indice, chiave, bandieraInArchivio, codaPerEpisodio, accoda, elabora, prepara, previsione, visita };
