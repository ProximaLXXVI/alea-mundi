// Gioca un episodio della partita pubblica (modalità Storia) e lo registra per il sito.
// Uso: node server/episodio.js [--dati cartella] [--round 5] [--solo-ultimo] [--solo-se-orario]
//   --solo-ultimo     cancella gli episodi precedenti (online resta solo l'ultimo: sito leggero)
//   --solo-se-orario  esce senza fare nulla se in Italia non è uno degli ORARI (per il timer di GitHub, che lavora in UTC)
//
// Nella cartella dati:
//   stato.json             partita in corso (stagione, numero episodio, stato del motore)
//   episodi/S01E001.json   episodio registrato: stato iniziale + ogni scontro e fine round con le sole differenze
//   ultimo.json            ultimo episodio e orario del prossimo (per il contatore del sito)
//   albo.json              albo d'oro delle stagioni finite
const fs = require("fs");
const path = require("path");
const { caricaMotore } = require("./motore");
const P = require("./patch");
const genera = require("./genera");
const { bandiereEpisodio, pulisci } = require("./bandiere");
const INT = require("./interventi");
const DIR = require("./diretta");
const PROP = require("./proposte");
const LANCI = require("./lanci");

// interventi degli spettatori in attesa (API del sito, functions/api). Con --interventi li chiede al sito pubblicato,
// con --coda file.json li legge da un file (prove). Se il sito non risponde si gioca senza: la partita non si ferma mai.
let totaliScommesse = null; // dalla stessa lettura della coda (Andrea 01/12)
async function leggiCoda() {
  const f = arg("coda", null);
  if (f) { const j = JSON.parse(fs.readFileSync(f, "utf8")); totaliScommesse = j.scommesse || null; return j.coda || []; }
  if (!process.argv.includes("--interventi")) return [];
  const sito = process.env.ALEA_SITO || "https://aleamundi.pages.dev";
  try {
    const r = await fetch(sito + "/api/coda", { signal: AbortSignal.timeout(10000), headers: { "user-agent": "alea-mundi-episodio" } });
    if (!r.ok) { console.log("coda degli interventi non disponibile:", r.status); return []; }
    const j = await r.json();
    if (j.scommesse && typeof j.scommesse === "object") totaliScommesse = j.scommesse;
    return Array.isArray(j.coda) ? j.coda.filter((x) => x && Number.isInteger(x.n) && typeof x.tipo === "string" && typeof x.a === "string") : [];
  } catch (e) { console.log("coda degli interventi non raggiungibile:", e.message); return []; }
}

// diretta veloce (server/diretta.js): sfondamenti e pressione dei fronti dall'ultimo turno. Con --diretta-file da un file (prove).
// La richiesta fa anche recuperare all'API gli scontri della mezz'ora passata, se nessuno guardava.
async function leggiDiretta() {
  const f = arg("diretta-file", null);
  if (f) return JSON.parse(fs.readFileSync(f, "utf8"));
  if (!process.argv.includes("--interventi")) return null;
  const sito = process.env.ALEA_SITO || "https://aleamundi.pages.dev";
  try {
    // l'API recupera a pezzi (piano gratuito): si richiede finché la diretta è arrivata ad adesso
    let j = null;
    for (let i = 0; i < 10; i++) {
      const r = await fetch(sito + "/api/diretta/turno", { signal: AbortSignal.timeout(15000), headers: { "user-agent": "alea-mundi-episodio" } });
      if (!r.ok) { console.log("diretta non disponibile:", r.status); return j; }
      j = await r.json();
      if (j.completo !== false) break;
    }
    return j;
  } catch (e) { console.log("diretta non raggiungibile:", e.message); return null; }
}

// proposte con più invitati in attesa di risposta (server/proposte.js). Con --proposte-file da un file (prove).
async function leggiProposte() {
  const f = arg("proposte-file", null);
  if (f) return JSON.parse(fs.readFileSync(f, "utf8")).coda || [];
  if (!process.argv.includes("--interventi")) return [];
  const sito = process.env.ALEA_SITO || "https://aleamundi.pages.dev";
  try {
    const r = await fetch(sito + "/api/proposte/coda", { signal: AbortSignal.timeout(10000), headers: { "user-agent": "alea-mundi-episodio" } });
    if (!r.ok) return [];
    const j = await r.json();
    return Array.isArray(j.coda) ? j.coda.filter((x) => x && Number.isInteger(x.n) && Array.isArray(x.invitati)) : [];
  } catch (e) { console.log("proposte non raggiungibili:", e.message); return []; }
}

// lanci brevi (server/lanci.js, Codex): esiti già decisi dall'API alla scadenza (anche a browser chiusi). Con --lanci-file da un file.
async function leggiLanci(dal) {
  const f = arg("lanci-file", null);
  if (f) return JSON.parse(fs.readFileSync(f, "utf8")).lanci || [];
  if (!process.argv.includes("--interventi")) return [];
  const sito = process.env.ALEA_SITO || "https://aleamundi.pages.dev";
  try {
    const r = await fetch(sito + "/api/lanci?dal=" + dal, { signal: AbortSignal.timeout(10000), headers: { "user-agent": "alea-mundi-episodio" } });
    if (!r.ok) return [];
    const j = await r.json();
    return Array.isArray(j.lanci) ? j.lanci : [];
  } catch (e) { console.log("lanci non raggiungibili:", e.message); return []; }
}

// azioni a tempo arrivate all'impatto (missili…): GET /api/attacchi?impatto=round. Con --attacchi-file le legge da un file (prove).
async function leggiAttacchi(round) {
  const f = arg("attacchi-file", null);
  if (f) return (JSON.parse(fs.readFileSync(f, "utf8")).attacchi || []).filter((x) => x.impatto <= round);
  if (!process.argv.includes("--interventi")) return [];
  const sito = process.env.ALEA_SITO || "https://aleamundi.pages.dev";
  try {
    const r = await fetch(`${sito}/api/attacchi?impatto=${round}`, { signal: AbortSignal.timeout(10000), headers: { "user-agent": "alea-mundi-episodio" } });
    if (!r.ok) return [];
    const j = await r.json();
    return Array.isArray(j.attacchi) ? j.attacchi.filter((x) => x && Number.isInteger(x.n) && typeof x.tipo === "string" && typeof x.a === "string" && x.impatto <= round) : [];
  } catch (e) { console.log("attacchi non raggiungibili:", e.message); return []; }
}

const ORARI = [9, 14, 20]; // ora italiana degli episodi
const VERSIONE = 1;

const arg = (n, def) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : def; };
const DATI = path.resolve(arg("dati", path.join(__dirname, "dati")));
const ROUND = Math.max(1, Math.min(20, +arg("round", 5) || 5)); // 5 round a episodio (Andrea 13/11 sera: stagioni più corte con la regola della capitale)

const leggi = (f, def) => { try { return JSON.parse(fs.readFileSync(path.join(DATI, f), "utf8")); } catch (e) { return def; } };
function scrivi(f, v) {
  // scrittura sicura: prima un file temporaneo, poi rinomina (niente file a metà se qualcosa va storto)
  const p = path.join(DATI, f), tmp = p + ".tmp";
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(tmp, JSON.stringify(v));
  fs.renameSync(tmp, p);
}

// prossimo orario degli episodi in ora italiana, restituito in UTC (ISO)
function prossimoOrario(da) {
  const ora = (d) => +new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", hour: "numeric", hourCycle: "h23" }).format(d);
  const t = new Date(da.getTime());
  t.setUTCMinutes(0, 0, 0);
  for (let i = 0; i < 48; i++) {
    t.setUTCHours(t.getUTCHours() + 1);
    if (ORARI.includes(ora(t))) return t.toISOString();
  }
  return null;
}

// inizio dell'ultima fascia oraria italiana passata (ora piena delle 9, 14 o 20), come Date
function ultimoOrario(da) {
  const ora = (d) => +new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", hour: "numeric", hourCycle: "h23" }).format(d);
  const t = new Date(da.getTime());
  t.setUTCMinutes(0, 0, 0);
  for (let i = 0; i < 48; i++) {
    if (ORARI.includes(ora(t))) return t;
    t.setUTCHours(t.getUTCHours() - 1);
  }
  return null;
}

function classifica(G) {
  const riga = (r) => ({ o: r.o, nome: G.name(r.o), pop: r.pop, territori: r.count, vittorie: r.w });
  return {
    imperi: G.owners().length,
    popolazione: G.ranking("pop").slice(0, 5).map(riga),
    vittorie: G.ranking("w").slice(0, 5).map(riga),
  };
}

// mondo live: prossimo turno = prossima mezz'ora + qualche minuto (il timer Cloudflare parte alle :05 e alle :35)
function prossimoTurno(da) {
  const t = new Date(da.getTime());
  t.setUTCSeconds(0, 0);
  t.setUTCMinutes(t.getUTCMinutes() < 30 ? 30 : 60);
  // il timer parte 5 minuti dopo la mezz'ora e salta se l'ultimo turno è di meno di 20 minuti prima (--solo-se-turno):
  // dopo un turno accelerato (Andrea 23/11: "è tutto a zero ma non è successo nulla") il prossimo è la mezz'ora dopo
  if (t.getTime() + 5 * 60e3 - da.getTime() < 20 * 60e3) t.setTime(t.getTime() + 30 * 60e3);
  return new Date(t.getTime() + 7 * 60e3).toISOString();
}

async function main() {
  if (process.argv.includes("--solo-se-turno")) {
    // mondo live: un turno ogni 30 minuti; se l'ultimo è di meno di 20 minuti fa non si gioca (niente doppioni se il timer parte due volte)
    const ult = leggi("ultimo.json", null);
    if (ult && ult.at && Date.now() - new Date(ult.at) < 20 * 60e3) { console.log(`turno ${ult.id} di meno di 20 minuti fa: niente da fare`); return false; }
  }
  if (process.argv.includes("--solo-se-orario")) {
    // il timer di GitHub è "al meglio": a volte ritarda o salta. Si prova più volte per fascia e si gioca solo se
    // l'episodio dell'ultimo orario (9, 14 o 20 italiane, al massimo 3 ore fa) non è ancora stato fatto.
    const ora = new Date(), slot = ultimoOrario(ora), ult = leggi("ultimo.json", null);
    if (!slot || ora - slot > 3 * 3600e3) { console.log("fuori dalle fasce degli episodi (orari " + ORARI.join(", ") + "): niente da fare"); return false; }
    if (ult && ult.at && new Date(ult.at) >= slot) { console.log(`episodio delle ${slot.toISOString()} già fatto (${ult.id}): niente da fare`); return false; }
  }
  const G = caricaMotore();
  let partita = leggi("stato.json", null);
  // c'è già stato almeno un episodio ma lo stato manca o è illeggibile (rete, file rovinato): ci si ferma.
  // Senza questo controllo partirebbe una stagione nuova e il salvataggio cancellerebbe la partita in corso.
  if (!partita && fs.existsSync(path.join(DATI, "ultimo.json")) && !process.argv.includes("--nuova-stagione")) {
    throw new Error("stato.json mancante o illeggibile ma ultimo.json esiste: episodio annullato (per ripartire da zero: --nuova-stagione)");
  }
  const albo = leggi("albo.json", []);

  // stagione nuova: prima volta, oppure la stagione precedente è finita
  if (!partita || !partita.state || partita.state.over) {
    G.newGame("storia");
    partita = { stagione: partita ? partita.stagione + 1 : 1, episodio: 0, state: G.state };
  } else {
    G.state = partita.state;
    const nuovi = G.nuoviTerritori(); // territori comparsi sulla mappa a stagione in corso (es. Mauritius, 24/11)
    if (nuovi) console.log("territori nuovi nella partita:", nuovi);
    G.buildAdj();
  }
  if (!G.storia()) throw new Error("La partita pubblica deve essere in modalità Storia");
  // --live15: Live a battaglie fisse (uno scontro ogni 3 minuti, stagione di un'ora o fino al 75% dei territori). Implica --live.
  const LIVE15 = process.argv.includes("--live15");
  const LIVE = LIVE15 || process.argv.includes("--live");
  if (LIVE15) genera.regoleLive15(G);
  else if (LIVE) {
    genera.regoleLive(G);
    // Il ciclo registra le battaglie già avvenute in diretta e fa avanzare il mondo.
    genera.regoleDirettaClassica(G);
  } else genera.regole(G); // economia, somma dei dadi, difensore che respinge (server/genera.js)

  // i round si giocano con lo stesso codice della modalità libera del sito (server/genera.js)
  const coda = await leggiCoda();
  const diretta = LIVE ? await leggiDiretta() : null;
  const codaProposte = LIVE ? await leggiProposte() : [];
  // lanci arrivati dall'ultimo turno (con un'ora di margine: applicaAlTurno salta quelli già applicati)
  const ultPrima = leggi("ultimo.json", null);
  const lanciBrevi = LIVE ? await leggiLanci((ultPrima && ultPrima.at ? new Date(ultPrima.at).getTime() : Date.now()) - 3600e3) : [];
  const trattative = Array.isArray(diretta?.negoziati) ? diretta.negoziati : [];
  const eventiOstilita = [
    ...lanciBrevi.map(lancio => ({ at: lancio.arriva || 0, lancio })),
    ...trattative.filter(n => Number.isSafeInteger(n.n) && Number.isInteger(n.k) && typeof n.fronte === "string")
      .map(negoziato => ({ at: DIR.inizio(negoziato.k), negoziato })),
  ].sort((a, b) => a.at - b.at);
  let eventiLanci = [];
  let proposte = { esiti: [], eventi: [] };
  const attacchi = await leggiAttacchi(G.state.round);
  const esitiDifeseTurno = [];
  let fatti = { eseguiti: [], scartati: [], premi: [] }, impatti = { eventi: [], risolti: [] };
  let sfondamenti = [];
  const { inizio, passi, round, fine: fineG } = genera(G, P, ROUND, { pre: () => {
    // prima gli sfondamenti della diretta (sono già successi, in diretta), poi gli interventi
    if (diretta) {
      sfondamenti = DIR.applicaSfondamenti(G, diretta.presi, diretta.press);
      if (diretta.completo && diretta.finestre > 0 && diretta.scontri === 0) G.calmRound?.();
    }
    const unito = LIVE15 ? genera.chiudiLive15(G) : null;
    if (unito) return sfondamenti.flatMap((x) => [{ text: x.testo, o: x.o, type: "war", ids: x.ids || [x.t] }, ...(x.istituzioni || [])]).concat(unito);
    eventiLanci = [];
    for (const { lancio, negoziato } of eventiOstilita) {
      if (lancio) { eventiLanci.push(...LANCI.applicaAlTurno(G, [lancio], INT)); continue; }
      const fatti = (G.state.negoziatiOstilita ||= {});
      if (Object.hasOwn(fatti, negoziato.n)) continue;
      fatti[negoziato.n] = G.state.round;
      const [a, b] = negoziato.fronte.split("|");
      if (b && G.ownedBy(a).length && G.ownedBy(b).length) G.cambiaOstilita(a, b, -DIR.CALO_NEGOZIATI);
    }
    if (LIVE15) INT.applicaScommesse(G, totaliScommesse);
    fatti = INT.applica(G, coda);
    proposte = PROP.risolvi(G, codaProposte);
    impatti = INT.risolviAttacchi(G, attacchi);
    const eventiBattaglie = sfondamenti.flatMap((x) => {
      const conquista = { text: x.testo, o: x.o, type: "war", ids: x.ids || [x.t] };
      return [conquista, ...(x.trasferimento ? [x.trasferimento] : []), ...(x.istituzioni || [])];
    });
    return [...eventiBattaglie, ...eventiLanci, ...impatti.eventi, ...fatti.eventi, ...proposte.eventi];
  }, dopoTurno: () => esitiDifeseTurno.push(...INT.valutaDifese(G)) });
  if (attacchi.length) console.log(`azioni a tempo: ${impatti.risolti.map((x) => x.n + " " + x.esito).join(", ")}`);
  if (coda.length) console.log(`interventi degli spettatori: ${fatti.eseguiti.length} eseguiti, ${fatti.scartati.length} scartati, ${coda.length - fatti.eseguiti.length - fatti.scartati.length} rinviati`);
  // crescita di ogni impero nell'episodio (per i pronostici): solo chi è cambiato
  const conta = (own) => { const c = {}; for (const id in own) c[own[id]] = (c[own[id]] || 0) + 1; return c; };
  const c0 = conta(inizio.owner), c1 = conta(G.state.owner), crescita = {};
  for (const o of new Set([...Object.keys(c0), ...Object.keys(c1)])) { const d = (c1[o] || 0) - (c0[o] || 0); if (d) crescita[o] = d; }
  const r0 = round[0];
  // viaggi dei presidenti che trapelano (Andrea 23/11): solo nel mondo live, durante il turno appena giocato
  const viaggi = LIVE ? INT.pianificaViaggi(G, new Date()) : [];
  if (viaggi.length) console.log(`viaggio presidenziale: ${viaggi.map((v) => v.o + " " + v.da + "→" + v.a).join(", ")}`);

  partita.episodio++;
  partita.state = G.state;
  const ora = new Date();
  const id = `S${String(partita.stagione).padStart(2, "0")}E${String(partita.episodio).padStart(3, "0")}`;
  const fine = fineG;
  // Andrea 23/11: l'esito accompagna l'episodio e viene sincronizzato nel profilo.
  const esiti = (fatti.esiti || []).slice(0, 40);
  const episodio = {
    v: VERSIONE, id, stagione: partita.stagione, episodio: partita.episodio, at: ora.toISOString(), live: LIVE || undefined,
    round, inizio, passi, direttaClassica: LIVE || undefined, classifica: classifica(G), fine, interventi: fatti.eseguiti, scartati: fatti.scartati, premi: fatti.premi || [], esiti, attacchi: impatti.risolti,
    viaggi: viaggi.length ? viaggi : undefined,
  };
  if (LIVE) orari(passi);
  // fronti per la diretta veloce della prossima mezz'ora (dopo il turno: sono quelli del mondo di adesso)
  const mondoLive = LIVE && !fineG ? DIR.mondoClassico(G, LIVE15 ? { passo: DIR.PASSO_LIVE, stagione: id.slice(0, 3) } : {}) : undefined;
  if (sfondamenti.length) console.log(`sfondamenti della diretta: ${sfondamenti.map((x) => x.o + "→" + x.t).join(", ")}`);
  // bandiere composte degli stati nati in partita, disegnate qui (il sito non scarica le figure araldiche)
  try { episodio.bandiere = bandiereEpisodio(G, P, episodio, DATI); } catch (e) { console.log("bandiere composte non disegnate:", e.message); }

  scrivi(path.join("episodi", id + ".json"), episodio);
  if (process.argv.includes("--solo-ultimo")) {
    for (const f of fs.readdirSync(path.join(DATI, "episodi"))) if (f !== id + ".json") fs.unlinkSync(path.join(DATI, "episodi", f));
    pulisci(DATI, episodio.bandiere || {});
  }
  // scommesse sulla stagione (Andrea 13/11): quota di ogni impero tra i primi 30, da quanto è grande adesso.
  // Probabilità stimata ~ territori^1.5 (le simulazioni: vincono quasi sempre i grandi); quota = 0,9 / probabilità, tra 1,1 e 50.
  const quote = fine ? null : quoteStagione(G);
  const vincitore = fine ? { o: fine.vincitore, f: G.founder(fine.vincitore), nome: fine.nome } : null;
  if (fine) {
    albo.push({ stagione: partita.stagione, vincitore: fine.nome, blocco: fine.blocco, o: fine.vincitore, f: vincitore.f, round: fine.round, fine: ora.toISOString(), tipo: fine.tipo, podio: fine.podio ? fine.podio.map((p) => p.nome) : undefined });
    scrivi("albo.json", albo);
  }
  // crescita degli ultimi 48 turni (un giorno): i pronostici si valutano anche se lo spettatore torna ore dopo
  let crescite = {};
  try { crescite = JSON.parse(fs.readFileSync(path.join(DATI, "ultimo.json"), "utf8")).crescite || {}; } catch (e) { /* niente */ }
  crescite[id] = crescita;
  crescite = Object.fromEntries(Object.entries(crescite).filter(([k]) => k.startsWith(id.slice(0, 4))).slice(-48));
  const esitiDifese = Object.fromEntries([
    ...Object.entries(leggi("ultimo.json", {}).esitiDifese || {}),
    ...esitiDifeseTurno,
  ].slice(-480));
  scrivi("stato.json", partita);
  // Andrea 23/11: la sincronizzazione dei punti legge i premi da ultimo.json.
  scrivi("ultimo.json", { id, file: `episodi/${id}.json`, at: ora.toISOString(), prossimo: LIVE ? prossimoTurno(ora) : prossimoOrario(ora), stagione: partita.stagione, episodio: partita.episodio, live: LIVE || undefined, round: G.state.round, attacchi: impatti.risolti, viaggi, stagioneFinita: !!fine, vincitore, quote, crescita, crescite, mappa: G.state.owner, confini: LIVE && !fine ? INT.confiniDifesa(G) : undefined, esitiDifese, esitiDifeseTurno: esitiDifeseTurno.length ? esitiDifeseTurno : undefined, escalation: LIVE ? INT.opzioniEscalation(G) : undefined, diretta: LIVE ? { fino: diretta ? diretta.fino : undefined, cadenza: LIVE15 ? DIR.CADENZA_LIVE : undefined, ...mondoLive } : undefined, proposte: proposte.esiti.length ? proposte.esiti : undefined, dip: LIVE && !fine ? PROP.datiDiplomazia(G) : undefined, interventi: fatti.eseguiti, scartati: fatti.scartati, premi: fatti.premi || [], esiti });

  const scontri = passi.reduce((n, p) => n + (p.k === "scontro" ? (p.altroFronte ? 2 : 1) : 0), 0);
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, "fatto=1\n");
  console.log(`${id}: round ${r0}–${round[1]}, ${scontri} scontri, ${classifica(G).imperi} imperi` + (fine ? ` · STAGIONE FINITA, vince ${fine.nome}` : ""));
}

// mondo sempre acceso (Andrea 17/11: "non esisteranno più i round… ogni evento dev'essere randomico"): il server calcola
// la mezz'ora tutta insieme, ma ogni momento (scontro, notizia) riceve un orario a caso dentro la mezz'ora dopo la
// pubblicazione, e il sito lo mostra solo quando arriva. t = secondi dopo episodio.at.
//   passo.t            quando il passo cambia il mondo (scontri, interventi, fine round)
//   fineRound.tn       [[t, [indici delle notizie]], …]: ogni notizia importante ha il suo momento; i commerci in un solo dispaccio
const FINESTRA = [240, 1890]; // la pubblicazione arriva 2–3 minuti dopo il calcolo, il turno dopo circa 33 minuti dopo
function orari(passi) {
  const momenti = [];
  for (const p of passi) {
    if (p.k !== "fineRound") { momenti.push({ p }); continue; }
    const ev = p.eventi || [], tr = [], gruppi = [];
    ev.forEach((e, i) => { if (e.minor) return; if (e.type === "trade") tr.push(i); else if (gruppi.length < 6) gruppi.push([i]); });
    if (tr.length) gruppi.splice(Math.floor(Math.random() * (gruppi.length + 1)), 0, tr);
    if (!gruppi.length) momenti.push({ p, g: [] });
    for (const g of gruppi) momenti.push({ p, g });
  }
  // orari a caso, ordinati, con almeno 45 secondi tra un momento e l'altro (uno scontro sullo schermo dura circa 20 secondi)
  const [a, b] = FINESTRA, n = momenti.length, gap = Math.min(45, (b - a) / Math.max(1, n));
  const libero = b - a - gap * (n - 1);
  const x = Array.from({ length: n }, () => Math.random() * libero).sort((p, q) => p - q).map((v, i) => Math.round(a + v + gap * i));
  momenti.forEach((m, i) => {
    if (m.g) { if (m.p.t == null) { m.p.t = x[i]; m.p.tn = []; } if (m.g.length) m.p.tn.push([x[i], m.g]); }
    else m.p.t = x[i];
  });
}

function quoteStagione(G) {
  const c = {};
  for (const id in G.state.owner) { const o = G.state.owner[id]; c[o] = (c[o] || 0) + 1; }
  const top = Object.keys(c).sort((a, b) => c[b] - c[a]).slice(0, 30);
  // la forza conta (Andrea 01/12): sostegni e scommesse cambiano probabilità e quote per chi scommette dopo
  const forza = (o) => (G.multiplier ? Math.max(0.5, G.multiplier(o)) : 1);
  const W = (o) => Math.pow(c[o], 1.5) * Math.pow(forza(o), 2), tot = Object.keys(c).reduce((s, o) => s + W(o), 0);
  const out = {};
  for (const o of top) out[o] = { f: G.founder(o), n: G.name(o), t: c[o], q: Math.max(1.1, Math.min(50, Math.round((0.9 / (W(o) / tot)) * 10) / 10)) };
  return out;
}

main().catch((e) => { console.error(e); process.exit(1); });
