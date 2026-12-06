// Alea Mundi — API degli spettatori (Cloudflare Pages Functions, stesso indirizzo del sito: /api/...).
// Punti, pronostici, interventi sulla partita e classifica. Database: Cloudflare D1 collegato al progetto Pages con il nome DB
// (Andrea lo crea dal pannello: Workers & Pages → D1 → Create "alea-mundi"; poi Pages → aleamundi → Settings → Bindings →
// D1 database, nome variabile DB). Le tabelle si creano da sole alla prima richiesta.
// Niente account né dati personali: ogni spettatore ha un codice casuale salvato nel suo browser (profilo ospite). Solo punti,
// niente soldi. Il codice si può copiare su un altro dispositivo per ritrovare il profilo (Andrea 17/11).
//
//   GET  /api/io?id=…[&crea=0]   profilo: nome, punti (con il bonus del giorno), posto in classifica, pronostico in attesa,
//                                esito dell'ultimo pronostico, le mie azioni; crea=0: non crea un profilo nuovo (404 se manca)
//   POST /api/nome               { id, nome }        nome scelto dallo spettatore (filtrato, unico)
//   POST /api/pronostico         { id, o, n }        pronostico per il prossimo episodio (si può cambiare fino all'episodio)
//   POST /api/intervento         { id, tipo, a, b }  intervento per il prossimo episodio (costa punti)
//   GET  /api/coda               interventi in attesa (li legge il server che gioca l'episodio)
//   GET  /api/classifica         primi 20 per influenza (quanto hanno cambiato il mondo), poi per punti
//   POST /api/scommessa          { id, o, posta }    scommessa sul vincitore della stagione (una a stagione, punti bloccati fino alla fine)
//   GET  /api/attacchi           azioni a tempo in volo (missili…) con l'orario d'impatto e gli ultimi esiti
//   GET  /api/attacchi?impatto=R quelle che colpiscono entro il round R (le legge il server che gioca il turno)
//   POST /api/attacco            { id, tipo, a }            lancia un'azione a tempo su un territorio (costa punti)
//   POST /api/rinforzo           { id, n, lato, punti }     punti alla difesa ("dif") o all'attacco ("att") di un'azione in volo
//   POST /api/piano              { id, a, tipi, quota }     piano coordinato: 2-4 azioni sullo stesso impero, quota pagata da chi lo crea
//   POST /api/quota              { id, n, punti }           punti messi in un piano aperto
//   GET  /api/piani              piani aperti (da finanziare) e appena partiti
//   POST /api/paese              { id, paese }              adotta un paese (territorio) o null; al massimo un cambio ogni 6 ore
//   GET  /api/sostenitori        paesi più seguiti
//   GET  /api/accelera           salvadanaio per far partire subito il prossimo turno (si avvia da qui quando è pieno)
//   POST /api/accelera           { id, punti }              punti nel salvadanaio
//   GET  /api/diretta[?id=]      diretta veloce (server/diretta.js): ultimi scontri, i due fronti proposti, voti, i miei sostegni
//   POST /api/diretta/voto       { id, k, f }               voto per il fronte dello scontro k (fino al suo inizio)
//   POST /api/diretta/sostegno   { id, f, lato }            sostegno all'attacco ("a") o alla difesa ("d") di un fronte (punti gratuiti)
//   GET  /api/diretta/turno      sfondamenti e pressione per il server che gioca il turno
//   POST /api/proposta           { id, chiave, tipo, da, invitati:[territori] }  coalizione/patto/unione con più invitati, una conferma
//   GET  /api/proposte[?id=]     proposte e risposte di ogni invitato (attesa / si / no) · GET /api/proposte/coda per il turno
// Accelerare (Andrea 23/11: "tramite monete velocizzo il tempo") avvia il workflow di GitHub: serve il segreto GH_TOKEN
// nelle impostazioni di Pages (token fine-grained SOLO per alea-mundi, permesso Actions: read and write). Senza, è spento.
import INT from "../../server/interventi.js";
import DIR from "../../server/diretta.js";
import PROP from "../../server/proposte.js";
import LANCI from "../../server/lanci.js";
import PARTITE from "../../server/partite.js";
import MERCATO from "../../server/mercato-live.js";
import QUOTE from "../../server/quote-live.js";
import XP from "../../server/esperienza.js";

const BENVENUTO = 500; // punti di partenza (Andrea 06/12: 500 col reset degli account; 04/12: 250; il 23/11: 1000; il 22/11 erano 5000, prima 20). I saldi già fatti restano
const REGALO = { k: "benvenuto5000", punti: 5000 }; // regalo una tantum ai giocatori già iscritti (Andrea 22/11)
const NUOVI_PER_IP = 5; // codici nuovi al giorno dallo stesso indirizzo (contro chi ne crea a migliaia)
const ID_RE = /^[0-9a-f]{32}$/;
const POSTA_MIN = 10, POSTA_MAX = 10000; // Andrea 05/12: 10000 (prima 2000) // punti per scommessa sulla stagione (Andrea 03/12, prima 500)
const GIORNALIERO = 50; // punti per ogni giorno in cui si torna sul sito (giorno italiano; Andrea 23/11: da 5 a 50, "più semplice guadagnare")
// pronostici live (Andrea 23/11): chi guadagna più territori nel prossimo turno (mezz'ora). Giusto = 100 + 25 per ogni
// pronostico giusto di fila prima di questo (massimo +100); cresciuto ma non primo = 25
const PRON = { GIUSTO: 100, CRESCIUTO: 25, SERIE: 25, SERIE_MAX: 4 };
// azioni a tempo (missili, testate, attentati): chi ha rinforzato o difeso dalla parte giusta riceve il doppio dei punti messi
const PREMIO_RINFORZO = 2;
const PRESENZA = { BLOCCO: 30000, SCATTO: 10, PREMIO: 20, MAX_BLOCCHI: 120 };
// influenza (Andrea 23/11, analisi: "la classifica premia chi spende meno"): la classifica non conta i punti messi da
// parte ma quanto si è cambiato il mondo. Non si spende mai.
//   intervento andato in onda +5 · missile o testata a segno +8 · rinforzo dalla parte giusta +2 · quota di un piano
//   partito +4 · quota di un turno accelerato +3 · pronostico giusto +10 (cresciuto +2) · missione del paese adottato +3
const INFL = { ESEGUITO: 5, COLPITO: 8, RINFORZO: 2, PIANO: 4, ACCELERA: 3, GIUSTO: 10, CRESCIUTO: 2, MISSIONE: 3 };
const influenza = (DB, id, n) => (n > 0 && id ? DB.prepare("UPDATE giocatori SET influenza = influenza + ? WHERE id = ?").bind(n, id).run() : null);
// acceleratore del tempo: 300 punti (anche da più spettatori) fanno partire subito il turno dopo; non prima di 8 minuti
// dall'ultimo turno e al massimo uno ogni 10 minuti; se il turno normale arriva prima, i punti tornano a chi li ha messi
// paese adottato (Andrea 23/11, feedback di Manuel: "ogni paese selezionato deve dare un senso al live del giocatore"):
// dividendo per ogni territorio conquistato dal suo impero, 3 missioni al giorno, sostenitori
const ADOZ = { DIVIDENDO: 15, CAMBIO: 6 * 3600e3, MISSIONI: [
  { k: "conquiste", premio: 150, it: "Il tuo impero conquista 3 territori nelle ultime 24 ore", en: "Your empire conquers 3 territories in the last 24 hours" },
  { k: "resisti", premio: 100, it: "Nessun territorio perso negli ultimi 12 turni (6 ore)", en: "No territory lost in the last 12 turns (6 hours)" },
] };
const numEp = (id) => { const m = /E(\d+)$/.exec(id || ""); return m ? +m[1] : 0; };
// dividendo e missioni del paese adottato: si incassano quando lo spettatore torna (una missione una volta al giorno)
async function adozione(DB, g, u) {
  if (!g || !g.paese || !u || !u.mappa) return null;
  const o = u.mappa[g.paese];
  if (o == null) return { paese: g.paese, sparito: true, confine: await missioneConfine(DB, g, u, o) };
  const cr = u.crescite || {}, eps = Object.keys(cr).sort((a, b) => numEp(a) - numEp(b));
  let div = 0;
  for (const e of eps) if (numEp(e) > numEp(g.incassato)) div += Math.max(0, cr[e][o] || 0) * ADOZ.DIVIDENDO;
  // missioni: stato calcolato dagli ultimi turni
  const ult = eps.slice(-48), ult12 = eps.slice(-12);
  const conq = ult.reduce((a, e) => a + Math.max(0, cr[e][o] || 0), 0);
  const perse = ult12.some((e) => (cr[e][o] || 0) < 0);
  const stato = { conquiste: [Math.min(3, conq), 3], resisti: [ult12.length >= 12 && !perse ? 1 : 0, 1] };
  let m = {}; try { m = JSON.parse(g.missioni || "{}"); } catch (e) { m = {}; }
  if (m.g !== oggi()) m = { g: oggi(), f: [] };
  let premio = 0; const nuove = [];
  for (const x of ADOZ.MISSIONI) if (!m.f.includes(x.k) && stato[x.k][0] >= stato[x.k][1]) { m.f.push(x.k); premio += x.premio; nuove.push(x.k); }
  const tot = div + premio;
  const ok = await DB.prepare("UPDATE giocatori SET punti = punti + ?, incassato = ?, missioni = ? WHERE id = ? AND (incassato IS ? OR incassato = ?)").bind(tot, u.id, JSON.stringify(m), g.id, g.incassato, g.incassato).run();
  const fatto = ok.meta && ok.meta.changes;
  if (fatto && nuove.length) await influenza(DB, g.id, nuove.length * INFL.MISSIONE);
  const sost = await DB.prepare("SELECT COUNT(*) AS c FROM giocatori WHERE paese = ?").bind(g.paese).first();
  return { paese: g.paese, o, dividendo: fatto ? div : 0, premio: fatto ? premio : 0, nuove: fatto ? nuove : [], sostenitori: sost.c,
    confine: await missioneConfine(DB, g, u, o),
    missioni: ADOZ.MISSIONI.map((x) => ({ k: x.k, it: x.it, en: x.en, premio: x.premio, fatta: m.f.includes(x.k), prog: stato[x.k] })) };
}
const ACC = { COSTO: 300, MIN_TURNO: 8 * 60e3, PAUSA: 10 * 60e3 };
const oggi = (ora = Date.now()) => new Date(ora).toLocaleDateString("sv", { timeZone: "Europe/Rome" });

const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const sha = async (s) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");
// soprannome anonimo dal codice (niente nomi scritti dagli utenti: niente da moderare)
const NOMI = ["Stratega", "Cartografo", "Ammiraglio", "Console", "Ambasciatore", "Granduca", "Tribuno", "Viceré", "Pretore", "Navigatore"];
// Andrea 23/11: la missione richiede un sostegno effettivo e paga una sola volta.
async function registraDifese(DB, esiti) {
  const operazioni = [];
  for (const [n, esito] of esiti) {
    if (!Number.isInteger(n) || !["riuscita", "fallita"].includes(esito)) continue;
    operazioni.push(
      DB.prepare("UPDATE interventi SET missione_esito = ? WHERE n = ? AND missione IS NOT NULL AND missione_esito IS NULL AND stato = 'eseguito'").bind(esito, n),
      DB.prepare("UPDATE giocatori SET punti = punti + ?, influenza = influenza + ? WHERE id = (SELECT id FROM interventi WHERE n = ?) AND changes() = 1")
        .bind(esito === "riuscita" ? INT.PREMIO_CONFINE : 0, esito === "riuscita" ? INFL.MISSIONE : 0, n)
    );
  }
  if (operazioni.length) await DB.batch(operazioni);
}
async function missioneConfine(DB, g, u, o) {
  const m = await DB.prepare("SELECT n, a, stato, missione, missione_esito FROM interventi WHERE id = ? AND missione IS NOT NULL ORDER BY n DESC LIMIT 1").bind(g.id).first();
  if (m && m.stato !== "scartato" && !m.missione_esito) {
    const esito = u.esitiDifese?.[m.n];
    if (esito === "riuscita" || esito === "fallita") {
      await registraDifese(DB, [[m.n, esito]]);
      if (m.stato === "eseguito") m.missione_esito = esito;
    }
  }
  if (m && (m.missione === oggi() || (!m.missione_esito && m.stato !== "scartato"))) {
    return { a: m.a, stato: m.missione_esito || m.stato };
  }
  const a = o == null ? null : u.confini?.[o];
  return a && u.mappa?.[a] === o ? { a, stato: "da_fare", premio: INT.PREMIO_CONFINE } : null;
}

const nick = (id) => `${NOMI[parseInt(id.slice(0, 4), 16) % NOMI.length]} ${parseInt(id.slice(4, 8), 16) % 9000 + 1000}`;
// nome mostrato: quello scelto dallo spettatore, altrimenti il soprannome dal codice
const nomeDi = (id, nome) => nome || nick(id);

// ---------- nomi scelti dagli spettatori: lunghezza, caratteri, parole vietate, nomi che si spacciano per il sito ----------
const NOME_MIN = 3, NOME_MAX = 24;
// radici vietate ovunque nel nome (scelte lunghe abbastanza da non colpire parole innocue)
const VIETATE = ["cazz", "minchi", "puttan", "vaffanc", "fanculo", "stronz", "coglion", "merd", "froci", "ricchion", "negr", "nigg", "fagg",
  "hitler", "mussolin", "fuhrer", "fuehrer", "pedofil", "porcodio", "diocan", "dioporc", "porcamadonn", "zoccol", "bastard",
  "fuck", "shit", "cunt", "bitch", "whore", "rapist", "stupr", "terron", "zingar", "mongoloid", "ritardat", "handicappat", "kkk", "isis",
  "aleamundi", "admin", "moderator", "ufficial", "official", "staff"];
// parole vietate solo se intere (dentro altre parole sono innocue: "nazionale", "magnifica", "classe")
const VIETATE_INTERE = ["nazi", "nazista", "nazisti", "duce", "heil", "sieg", "ss", "fica", "figa", "culo", "ass", "dick", "cock", "pene", "porno",
  "sex", "sesso", "pedo", "troia", "finocchio", "anal", "tette", "suca"];
const LEET = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t", 8: "b", "@": "a", $: "s", "€": "e" };
function controllaNome(raw) {
  const nome = String(raw || "").normalize("NFC").replace(/\s+/g, " ").trim();
  if (nome.length < NOME_MIN || nome.length > NOME_MAX) return { errore: `il nome va da ${NOME_MIN} a ${NOME_MAX} caratteri` };
  if (!/^[\p{L}\p{N} .'’-]+$/u.test(nome) || (nome.match(/\p{L}/gu) || []).length < 2) return { errore: "solo lettere, numeri, spazi e . ' -" };
  const piano = (t) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[0-9@$€]/g, (c) => LEET[c] || c);
  const tutto = piano(nome).replace(/[^a-z]/g, ""), parole = piano(nome).split(/[^a-z]+/).filter(Boolean);
  // anche con le lettere ripetute ("cazzzo") e senza spazi
  const stretto = tutto.replace(/(.)\1+/g, "$1");
  if (VIETATE.some((v) => tutto.includes(v) || stretto.includes(v.replace(/(.)\1+/g, "$1"))) || parole.some((w) => VIETATE_INTERE.includes(w))) return { errore: "questo nome non è ammesso" };
  return { nome };
}

// ---------- nome + PIN (Andrea 18/11): per ritrovare il profilo su un altro dispositivo ----------
// Il PIN (4-6 cifre) si salva solo come PBKDF2 con sale casuale ("sale:hash"), mai in chiaro. Dopo 5 errori il profilo si
// blocca per 15 minuti; in più al massimo 30 tentativi sbagliati al giorno dalla stessa rete (contro chi prova tanti nomi).
const PIN_RE = /^[0-9]{4,6}$/, PIN_ERRORI = 5, PIN_BLOCCO_MIN = 15, ACCESSI_IP = 30;
const esa = (buf) => [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, "0")).join("");
async function hashPin(pin, sale) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  return esa(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(sale), iterations: 100000 }, k, 256));
}
async function nuovoPin(pin) { const sale = esa(crypto.getRandomValues(new Uint8Array(16))); return sale + ":" + (await hashPin(pin, sale)); }
async function pinGiusto(salvato, pin) {
  const [sale, h] = String(salvato || "").split(":");
  if (!sale || !h || !PIN_RE.test(String(pin || ""))) return false;
  const x = await hashPin(String(pin), sale);
  let d = x.length ^ h.length; for (let i = 0; i < Math.min(x.length, h.length); i++) d |= x.charCodeAt(i) ^ h.charCodeAt(i); // confronto a tempo costante
  return d === 0;
}
// errore di PIN su un profilo: conta, e al quinto blocca per 15 minuti
async function erroriPin(DB, g) {
  const n = (g.errori || 0) + 1;
  if (n >= PIN_ERRORI) await DB.prepare("UPDATE giocatori SET errori = 0, blocco = ? WHERE id = ?").bind(new Date(Date.now() + PIN_BLOCCO_MIN * 60000).toISOString(), g.id).run();
  else await DB.prepare("UPDATE giocatori SET errori = ? WHERE id = ?").bind(n, g.id).run();
}
const bloccato = (g) => (g.blocco && new Date(g.blocco).getTime() > Date.now() ? Math.ceil((new Date(g.blocco).getTime() - Date.now()) / 60000) : 0);

// ---------- Entra con Google (Andrea 18/11: "senza costi") ----------
// Passaggio diretto a Google (OAuth, nessuno script esterno nel sito). Si chiede solo "openid": niente mail né nome.
// Nel profilo resta l'impronta SHA-256 dell'identificativo Google ("sub"), non l'identificativo stesso.
// Configurazione (segreti del progetto Pages): GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET. Senza, il pulsante non compare.
const GOOGLE_AUTH = "https://accounts.google.com/o/oauth2/v2/auth", GOOGLE_TOKEN = "https://oauth2.googleapis.com/token";
const googleAttivo = (env) => !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
const torna = (url, q) => Response.redirect(new URL("/?" + new URLSearchParams(q).toString(), url).toString(), 302);

// segno di "Mentre eri via" salvato nel profilo: { s: stagione, r: anno del mondo }
function leggiVisto(t) { try { const v = JSON.parse(t || "null"); return v && Number.isInteger(v.s) && Number.isInteger(v.r) ? { s: v.s, r: v.r } : null; } catch (e) { return null; } }

let pronto = false;
async function schema(DB) {
  if (pronto) return;
  await DB.batch([
    DB.prepare("CREATE TABLE IF NOT EXISTS giocatori (id TEXT PRIMARY KEY, punti INTEGER NOT NULL, giuste INTEGER NOT NULL DEFAULT 0, serie INTEGER NOT NULL DEFAULT 0, creato TEXT NOT NULL, ip TEXT)"),
    DB.prepare("CREATE TABLE IF NOT EXISTS pronostici (id TEXT NOT NULL, ep TEXT NOT NULL, o TEXT NOT NULL, n TEXT NOT NULL, esito INTEGER, PRIMARY KEY (id, ep))"),
    DB.prepare("CREATE TABLE IF NOT EXISTS interventi (n INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL, ep TEXT NOT NULL, tipo TEXT NOT NULL, a TEXT NOT NULL, b TEXT, stato TEXT NOT NULL, creato TEXT NOT NULL)"),
    DB.prepare("CREATE INDEX IF NOT EXISTS interventi_stato ON interventi (stato)"),
    DB.prepare("CREATE TABLE IF NOT EXISTS scommesse (id TEXT NOT NULL, stagione INTEGER NOT NULL, o TEXT NOT NULL, f TEXT, n TEXT NOT NULL, posta INTEGER NOT NULL, quota REAL NOT NULL, ep TEXT NOT NULL, esito INTEGER, PRIMARY KEY (id, stagione))"),
    DB.prepare("CREATE INDEX IF NOT EXISTS giocatori_punti ON giocatori (punti DESC)"),
    DB.prepare("CREATE TABLE IF NOT EXISTS attacchi (n INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL, tipo TEXT NOT NULL, a TEXT NOT NULL, stagione INTEGER NOT NULL, impatto INTEGER NOT NULL, att INTEGER NOT NULL, dif INTEGER NOT NULL DEFAULT 0, nd INTEGER NOT NULL DEFAULT 0, na INTEGER NOT NULL DEFAULT 0, stato TEXT NOT NULL, creato TEXT NOT NULL)"),
    DB.prepare("CREATE INDEX IF NOT EXISTS attacchi_stato ON attacchi (stato)"),
    DB.prepare("CREATE TABLE IF NOT EXISTS rimborsi_attacchi (n INTEGER PRIMARY KEY, punti INTEGER NOT NULL)"),
    DB.prepare(`CREATE TRIGGER IF NOT EXISTS rimborso_attacco AFTER UPDATE OF stato ON attacchi
      WHEN OLD.stato = 'attivo' AND NEW.stato = 'intercettato' BEGIN
        INSERT INTO rimborsi_attacchi (n, punti) VALUES (NEW.n, CASE NEW.tipo
          ${Object.entries(INT.ATTACCHI).map(([tipo, t]) => `WHEN '${tipo}' THEN ${Math.floor(t.costo / 2)}`).join(" ")}
          ELSE 0 END);
        UPDATE giocatori SET punti = punti + (SELECT punti FROM rimborsi_attacchi WHERE n = NEW.n) WHERE id = NEW.id;
      END`),
    DB.prepare("CREATE TABLE IF NOT EXISTS presenza (id TEXT PRIMARY KEY, giorno TEXT NOT NULL, finestra INTEGER NOT NULL, blocchi INTEGER NOT NULL)"),
    DB.prepare(`CREATE TRIGGER IF NOT EXISTS presenza_premio AFTER UPDATE OF blocchi ON presenza
      WHEN NEW.blocchi > 0 AND NEW.blocchi % ${PRESENZA.SCATTO} = 0 AND NEW.blocchi > OLD.blocchi
      BEGIN UPDATE giocatori SET punti = punti + ${PRESENZA.PREMIO} WHERE id = NEW.id; END`),
    // 23/11: chi ha rinforzato o difeso un'azione in volo (per il premio quando arriva)
    DB.prepare("CREATE TABLE IF NOT EXISTS rinforzi (x INTEGER NOT NULL, id TEXT NOT NULL, lato TEXT NOT NULL, punti INTEGER NOT NULL, pagato INTEGER NOT NULL DEFAULT 0)"),
    DB.prepare("CREATE INDEX IF NOT EXISTS rinforzi_x ON rinforzi (x)"),
    // 23/11: piani coordinati finanziati a quote
    DB.prepare("CREATE TABLE IF NOT EXISTS piani (n INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL, a TEXT NOT NULL, tipi TEXT NOT NULL, costo INTEGER NOT NULL, raccolti INTEGER NOT NULL, stato TEXT NOT NULL, scade INTEGER NOT NULL, stagione INTEGER NOT NULL, creato TEXT NOT NULL)"),
    DB.prepare("CREATE TABLE IF NOT EXISTS quote_piani (piano INTEGER NOT NULL, id TEXT NOT NULL, punti INTEGER NOT NULL)"),
    // 23/11: acceleratore del tempo (giro = turno a cui si riferisce il salvadanaio)
    DB.prepare("CREATE TABLE IF NOT EXISTS acceleratore (giro TEXT PRIMARY KEY, raccolti INTEGER NOT NULL, stato TEXT NOT NULL, avviato INTEGER)"),
    DB.prepare("CREATE TABLE IF NOT EXISTS quote_acc (giro TEXT NOT NULL, id TEXT NOT NULL, punti INTEGER NOT NULL)"),
  ]);
  // colonne aggiunte il 17/11 (profilo): nome scelto e ultimo giorno del bonus; su un archivio già creato si aggiungono qui
  const { results: col } = await DB.prepare("PRAGMA table_info(giocatori)").all();
  const ha = (c) => (col || []).some((x) => x.name === c);
  if (!ha("nome")) await DB.prepare("ALTER TABLE giocatori ADD COLUMN nome TEXT").run();
  if (!ha("giorno")) await DB.prepare("ALTER TABLE giocatori ADD COLUMN giorno TEXT").run();
  if (!ha("visto")) await DB.prepare("ALTER TABLE giocatori ADD COLUMN visto TEXT").run(); // 18/11: "Mentre eri via" legato al profilo
  if (!ha("pin")) await DB.prepare("ALTER TABLE giocatori ADD COLUMN pin TEXT").run(); // 18/11: nome + PIN
  if (!ha("errori")) await DB.prepare("ALTER TABLE giocatori ADD COLUMN errori INTEGER NOT NULL DEFAULT 0").run();
  if (!ha("blocco")) await DB.prepare("ALTER TABLE giocatori ADD COLUMN blocco TEXT").run();
  // 23/11: paese adottato, ultimo turno incassato, missioni del giorno, ultimo cambio di paese
  if (!ha("paese")) await DB.prepare("ALTER TABLE giocatori ADD COLUMN paese TEXT").run();
  if (!ha("incassato")) await DB.prepare("ALTER TABLE giocatori ADD COLUMN incassato TEXT").run();
  if (!ha("missioni")) await DB.prepare("ALTER TABLE giocatori ADD COLUMN missioni TEXT").run();
  if (!ha("paeseDa")) await DB.prepare("ALTER TABLE giocatori ADD COLUMN paeseDa INTEGER").run();
  if (!ha("influenza")) await DB.prepare("ALTER TABLE giocatori ADD COLUMN influenza INTEGER NOT NULL DEFAULT 0").run(); // 23/11
  if (!ha("xp")) { // 25/11: esperienza e livelli (server/esperienza.js)
    try { await DB.prepare("ALTER TABLE giocatori ADD COLUMN xp INTEGER NOT NULL DEFAULT 0").run(); }
    catch (err) { const { results } = await DB.prepare("PRAGMA table_info(giocatori)").all(); if (!results.some((x) => x.name === "xp")) throw err; }
  }
  await DB.prepare("CREATE TABLE IF NOT EXISTS accessi (ip TEXT NOT NULL, giorno TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (ip, giorno))").run();
  if (!ha("google")) await DB.prepare("ALTER TABLE giocatori ADD COLUMN google TEXT").run(); // 18/11: impronta dell'account Google
  await DB.prepare("CREATE UNIQUE INDEX IF NOT EXISTS giocatori_google ON giocatori (google)").run();
  // passaggi a Google in corso (state, 10 minuti) e biglietti di ritorno (una sola volta)
  await DB.prepare("CREATE TABLE IF NOT EXISTS oauth (k TEXT PRIMARY KEY, id TEXT NOT NULL, tipo TEXT NOT NULL, creato INTEGER NOT NULL)").run();
  // 18/11: chi lancia (territorio scelto dallo spettatore) per missili e testate
  const { results: colP } = await DB.prepare("PRAGMA table_info(pronostici)").all();
  if (!colP.some((x) => x.name === "candidati")) {
    try { await DB.prepare("ALTER TABLE pronostici ADD COLUMN candidati TEXT").run(); }
    catch (err) {
      const { results } = await DB.prepare("PRAGMA table_info(pronostici)").all();
      if (!results.some((x) => x.name === "candidati")) throw err;
    }
  }
  const { results: colI } = await DB.prepare("PRAGMA table_info(interventi)").all();
  if (!(colI || []).some((x) => x.name === "piano")) await DB.prepare("ALTER TABLE interventi ADD COLUMN piano INTEGER").run(); // 23/11: azioni di un piano
  // Andrea 23/11: esito e scheda delle mosse del volo anche sui database già in uso.
  for (const colonna of ["esito", "volo", "c", "missione", "missione_esito"]) {
    if ((colI || []).some((x) => x.name === colonna)) continue;
    try { await DB.prepare(`ALTER TABLE interventi ADD COLUMN ${colonna} TEXT`).run(); }
    catch (err) {
      const { results } = await DB.prepare("PRAGMA table_info(interventi)").all();
      if (!results.some((x) => x.name === colonna)) throw err;
    }
  }
  // Andrea 01/12: sostegno a monete (importo) e guerra forzata (potenze, round e scontro del sorteggio)
  for (const [colonna, tipo] of [["monete", "INTEGER"], ["round", "INTEGER"], ["k", "INTEGER"], ["oa", "TEXT"], ["ob", "TEXT"]]) {
    if ((colI || []).some((x) => x.name === colonna)) continue;
    try { await DB.prepare(`ALTER TABLE interventi ADD COLUMN ${colonna} ${tipo}`).run(); }
    catch (err) {
      const { results } = await DB.prepare("PRAGMA table_info(interventi)").all();
      if (!results.some((x) => x.name === colonna)) throw err;
    }
  }
  await DB.prepare("CREATE INDEX IF NOT EXISTS interventi_tipo_k ON interventi (tipo,k) WHERE k IS NOT NULL").run();
  const { results: colA } = await DB.prepare("PRAGMA table_info(attacchi)").all();
  if (!(colA || []).some((x) => x.name === "da")) await DB.prepare("ALTER TABLE attacchi ADD COLUMN da TEXT").run();
  await DB.prepare("CREATE UNIQUE INDEX IF NOT EXISTS giocatori_nome ON giocatori (lower(nome))").run();
  // regali una tantum: in un'unica transazione si danno i punti a chi era già iscritto e si segna il regalo come fatto,
  // così non si ripete (né su un'altra istanza) e chi si iscrive dopo (già con BENVENUTO) non lo riceve
  await DB.prepare("CREATE TABLE IF NOT EXISTS regali (k TEXT PRIMARY KEY, creato TEXT NOT NULL)").run();
  const ora = new Date().toISOString();
  await DB.batch([
    DB.prepare("UPDATE giocatori SET punti = punti + ? WHERE creato < ? AND NOT EXISTS (SELECT 1 FROM regali WHERE k = ?)").bind(REGALO.punti, ora, REGALO.k),
    DB.prepare("INSERT OR IGNORE INTO regali (k, creato) VALUES (?, ?)").bind(REGALO.k, ora),
  ]);
  await DB.batch(XP.BASE.map((q) => DB.prepare(q)));
  await XP.storico(DB);
  pronto = true;
}

// ultimo episodio pubblicato (dai file statici del sito): id, crescita degli imperi, interventi eseguiti
async function ultimo(ctx) {
  const r = await ctx.env.ASSETS.fetch(new Request(new URL("/dati/ultimo.json", ctx.request.url)));
  if (!r.ok) return null;
  return r.json();
}
// numero dell'episodio successivo a "S01E004" (per sapere a quale episodio si riferisce un pronostico)
const dopo = (ep, u) => { const m = /^S(\d+)E(\d+)$/.exec(ep || ""); return !!(m && u && u.stagione === +m[1] && u.episodio === +m[2] + 1); };

// interventi eseguiti dall'ultimo episodio (solo quelli messi in coda prima: ep diverso dall'ultimo episodio): segnati come fatti (quelli non eseguiti tornano in coda per il prossimo)
async function segnaEseguiti(DB, u) {
  if (!u) return;
  // azioni a tempo risolte nell'ultimo turno; quelle di una stagione finita si annullano (il lancio torna a chi l'aveva pagato)
  for (const x of (Array.isArray(u.attacchi) ? u.attacchi : []).slice(0, 30)) {
    if (!x || !Number.isInteger(x.n) || !["colpito", "intercettato", "scartato", "rifiutato", "fermo"].includes(x.esito)) continue;
    const fatto = await DB.prepare("UPDATE attacchi SET stato = ? WHERE n = ? AND stato = 'attivo'").bind(x.esito, x.n).run();
    // premio ai rinforzi (Andrea 23/11: "più semplice guadagnare"): colpito → chi ha rinforzato l'attacco, intercettato →
    // chi ha difeso, il doppio dei punti messi; lancio mai partito → punti resi a tutti. Una volta sola (pagato)
    if (fatto.meta && fatto.meta.changes) {
      const vince = x.esito === "colpito" ? "att" : x.esito === "intercettato" ? "dif" : null;
      const { results: rf } = await DB.prepare("SELECT rowid AS r, id, lato, punti FROM rinforzi WHERE x = ? AND pagato = 0").bind(x.n).all();
      for (const q of rf || []) {
        const pt = vince ? (q.lato === vince ? q.punti * PREMIO_RINFORZO : 0) : q.punti;
        const ok = await DB.prepare("UPDATE rinforzi SET pagato = 1 WHERE rowid = ? AND pagato = 0").bind(q.r).run();
        if (pt && ok.meta && ok.meta.changes) await DB.prepare("UPDATE giocatori SET punti = punti + ? WHERE id = ?").bind(pt, q.id).run();
        if (vince && q.lato === vince && ok.meta && ok.meta.changes) await influenza(DB, q.id, INFL.RINFORZO);
      }
      if (x.esito === "colpito") { const v = await DB.prepare("SELECT id FROM attacchi WHERE n = ?").bind(x.n).first(); if (v) await influenza(DB, v.id, INFL.COLPITO); }
    }
    // lancio che non è partito (nessuno poteva lanciare, o il leader scelto ha rifiutato): i punti tornano a chi l'aveva pagato
    if ((x.esito === "fermo" || x.esito === "rifiutato") && fatto.meta && fatto.meta.changes) {
      const v = await DB.prepare("SELECT id, tipo FROM attacchi WHERE n = ?").bind(x.n).first();
      if (v && INT.ATTACCHI[v.tipo]) await DB.prepare("UPDATE giocatori SET punti = punti + ? WHERE id = ?").bind(INT.ATTACCHI[v.tipo].costo, v.id).run();
    }
  }
  const vecchi = await DB.prepare("SELECT n, id, tipo FROM attacchi WHERE stato = 'attivo' AND stagione < ?").bind(u.stagione).all();
  for (const v of vecchi.results || []) {
    const ch = await DB.prepare("UPDATE attacchi SET stato = 'annullato' WHERE n = ? AND stato = 'attivo'").bind(v.n).run();
    if (ch.meta && ch.meta.changes && INT.ATTACCHI[v.tipo]) await DB.prepare("UPDATE giocatori SET punti = punti + ? WHERE id = ?").bind(INT.ATTACCHI[v.tipo].costo, v.id).run();
  }
  // piani non finanziati in tempo (o di una stagione finita): punti resi a tutti quelli che li avevano messi
  if (Number.isInteger(u.round)) {
    const { results: sc } = await DB.prepare("SELECT n FROM piani WHERE stato = 'aperto' AND (scade < ? OR stagione < ?)").bind(u.round, u.stagione).all();
    for (const p of sc || []) {
      const ch = await DB.prepare("UPDATE piani SET stato = 'scaduto' WHERE n = ? AND stato = 'aperto'").bind(p.n).run();
      if (!(ch.meta && ch.meta.changes)) continue;
      const { results: qs } = await DB.prepare("SELECT id, SUM(punti) AS p FROM quote_piani WHERE piano = ? GROUP BY id").bind(p.n).all();
      for (const q of qs || []) await DB.prepare("UPDATE giocatori SET punti = punti + ? WHERE id = ?").bind(q.p, q.id).run();
    }
  }
  const ns = (Array.isArray(u.interventi) ? u.interventi : []).filter((x) => Number.isInteger(x)).slice(0, 40);
  // eseguiti uno per uno (una volta sola): influenza a chi l'ha messo in coda (non ai pezzi dei piani, contano alla
  // partenza del piano); spedizione andata a segno: premio (u.premi) e influenza in più
  const esiti = new Map((Array.isArray(u.esiti) ? u.esiti : []).filter((e) => e && Number.isInteger(e.n) && typeof e.it === "string").map((e) => [e.n, e.it.slice(0, 300)]));
  const premi = new Map((Array.isArray(u.premi) ? u.premi : []).filter((p) => p && Number.isInteger(p.n) && Number.isInteger(p.punti) && p.punti > 0 && p.punti <= 1000).map((p) => [p.n, p.punti]));
  for (const n of ns) {
    const iv = await DB.prepare("SELECT id, piano FROM interventi WHERE n = ? AND stato = 'coda' AND ep <> ?").bind(n, u.id).first();
    if (!iv) continue;
    const ch = await DB.prepare("UPDATE interventi SET stato = 'eseguito', esito = ? WHERE n = ? AND stato = 'coda'").bind(esiti.get(n) || null, n).run();
    if (!(ch.meta && ch.meta.changes)) continue;
    if (!iv.piano) await influenza(DB, iv.id, INFL.ESEGUITO);
    if (premi.has(n)) { await DB.prepare("UPDATE giocatori SET punti = punti + ? WHERE id = ?").bind(premi.get(n), iv.id).run(); await influenza(DB, iv.id, INFL.COLPITO); }
  }
  // scartati (bersaglio non più valido): i punti tornano a chi li aveva spesi, una volta sola
  for (const n of (Array.isArray(u.scartati) ? u.scartati : []).filter((x) => Number.isInteger(x)).slice(0, 20)) {
    const iv = await DB.prepare("SELECT id, tipo, piano, monete FROM interventi WHERE n = ? AND stato = 'coda' AND ep <> ?").bind(n, u.id).first();
    if (!iv) continue;
    const ch = await DB.prepare("UPDATE interventi SET stato = 'scartato' WHERE n = ? AND stato = 'coda'").bind(n).run();
    if (!(ch.meta && ch.meta.changes) || !INT.TIPI[iv.tipo]) continue;
    if (iv.piano == null) { await DB.prepare("UPDATE giocatori SET punti = punti + ? WHERE id = ?").bind(iv.monete || INT.TIPI[iv.tipo].costo, iv.id).run(); continue; }
    // azione di un piano: si rende il suo costo scontato, diviso tra chi ha messo i punti in proporzione
    const pn = await DB.prepare("SELECT tipi FROM piani WHERE n = ?").bind(iv.piano).first();
    const cp = pn ? INT.costoPiano(JSON.parse(pn.tipi)) : null;
    if (!cp) continue;
    const resa = Math.round(INT.TIPI[iv.tipo].costo * (1 - cp.sconto));
    const { results: qs } = await DB.prepare("SELECT id, SUM(punti) AS p FROM quote_piani WHERE piano = ? GROUP BY id").bind(iv.piano).all();
    const tot = (qs || []).reduce((a, q) => a + q.p, 0) || 1;
    for (const q of qs || []) { const pt = Math.round((resa * q.p) / tot); if (pt) await DB.prepare("UPDATE giocatori SET punti = punti + ? WHERE id = ?").bind(pt, q.id).run(); }
  }
}

// ---------- acceleratore del tempo ----------
async function avviaTurno(env) {
  const r = await fetch("https://api.github.com/repos/ProximaLXXVI/alea-mundi/actions/workflows/episodio.yml/dispatches", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.GH_TOKEN}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "alea-mundi-acceleratore" },
    body: JSON.stringify({ ref: "main", inputs: { forza: "true", solo_sito: "false" } }),
  });
  return r.status === 204;
}
// stato del salvadanaio del turno in corso; chiude quelli vecchi (punti resi) e, se è pieno e i tempi lo permettono, avvia
async function acceleratore(env, DB, u) {
  if (!u || !u.id) return null;
  const { results: vecchi } = await DB.prepare("SELECT giro FROM acceleratore WHERE stato = 'aperto' AND giro <> ?").bind(u.id).all();
  for (const v of vecchi || []) {
    const ch = await DB.prepare("UPDATE acceleratore SET stato = 'reso' WHERE giro = ? AND stato = 'aperto'").bind(v.giro).run();
    if (!(ch.meta && ch.meta.changes)) continue;
    const { results: qs } = await DB.prepare("SELECT id, SUM(punti) AS p FROM quote_acc WHERE giro = ? GROUP BY id").bind(v.giro).all();
    for (const q of qs || []) await DB.prepare("UPDATE giocatori SET punti = punti + ? WHERE id = ?").bind(q.p, q.id).run();
  }
  let a = await DB.prepare("SELECT * FROM acceleratore WHERE giro = ?").bind(u.id).first();
  const ult = await DB.prepare("SELECT MAX(avviato) AS t FROM acceleratore WHERE avviato IS NOT NULL").first();
  const eta = Date.now() - new Date(u.at).getTime(), dopoPausa = !ult || !ult.t || Date.now() - ult.t >= ACC.PAUSA;
  const pronto = eta >= ACC.MIN_TURNO && dopoPausa;
  if (a && a.stato === "aperto" && a.raccolti >= ACC.COSTO && pronto && env.GH_TOKEN) {
    const ch = await DB.prepare("UPDATE acceleratore SET stato = 'avviato', avviato = ? WHERE giro = ? AND stato = 'aperto'").bind(Date.now(), u.id).run();
    if (ch.meta && ch.meta.changes) {
      if (!(await avviaTurno(env))) await DB.prepare("UPDATE acceleratore SET stato = 'aperto', avviato = NULL WHERE giro = ?").bind(u.id).run();
      else { const { results: qs } = await DB.prepare("SELECT DISTINCT id FROM quote_acc WHERE giro = ?").bind(u.id).all(); for (const q of qs || []) await influenza(DB, q.id, INFL.ACCELERA); }
    }
    a = await DB.prepare("SELECT * FROM acceleratore WHERE giro = ?").bind(u.id).first();
  }
  const daQuando = Math.max(new Date(u.at).getTime() + ACC.MIN_TURNO, ult && ult.t ? ult.t + ACC.PAUSA : 0);
  return { attivo: !!env.GH_TOKEN && !!u.live && !u.stagioneFinita, costo: ACC.COSTO, raccolti: a ? a.raccolti : 0, stato: a ? a.stato : "aperto", prossimo: u.prossimo, daQuando: new Date(daQuando).toISOString() };
}

// piano finanziato del tutto: le sue azioni vanno in coda insieme (una volta sola)
async function parti(DB, n, u) {
  const ch = await DB.prepare("UPDATE piani SET stato = 'pronto' WHERE n = ? AND stato = 'aperto' AND raccolti >= costo").bind(n).run();
  if (!(ch.meta && ch.meta.changes)) return false;
  const p = await DB.prepare("SELECT id, a, tipi FROM piani WHERE n = ?").bind(n).first();
  for (const t of JSON.parse(p.tipi)) await DB.prepare("INSERT INTO interventi (id, ep, tipo, a, b, stato, creato, piano) VALUES (?, ?, ?, ?, NULL, 'coda', ?, ?)").bind(p.id, u.id, t, p.a, new Date().toISOString(), n).run();
  const { results: qs } = await DB.prepare("SELECT DISTINCT id FROM quote_piani WHERE piano = ?").bind(n).all();
  for (const q of qs || []) await influenza(DB, q.id, INFL.PIANO);
  return true;
}

async function giocatore(ctx, id, crea) {
  const { DB } = ctx.env;
  let g = await DB.prepare("SELECT * FROM giocatori WHERE id = ?").bind(id).first();
  if (g || !crea) return g;
  const ip = await sha((ctx.request.headers.get("CF-Connecting-IP") || "?") + new Date().toISOString().slice(0, 10));
  const n = await DB.prepare("SELECT COUNT(*) AS c FROM giocatori WHERE ip = ?").bind(ip).first();
  if (n && n.c >= NUOVI_PER_IP) return null;
  await DB.prepare("INSERT OR IGNORE INTO giocatori (id, punti, creato, ip, giorno) VALUES (?, ?, ?, ?, ?)").bind(id, BENVENUTO, new Date().toISOString(), ip, oggi()).run();
  return DB.prepare("SELECT * FROM giocatori WHERE id = ?").bind(id).first();
}

// esito del pronostico fatto alla fine dell'episodio precedente: 10 punti se l'impero scelto è cresciuto più di tutti, 3 se è cresciuto
async function valuta(ctx, g, u) {
  const { DB } = ctx.env;
  const p = await DB.prepare("SELECT * FROM pronostici WHERE id = ? AND esito IS NULL ORDER BY ep DESC LIMIT 1").bind(g.id).first();
  if (!p || !u) return null;
  // il turno dopo quello del pronostico: dall'elenco degli ultimi turni (si può tornare anche ore dopo), altrimenti l'ultimo
  const m = /^S(\d+)E(\d+)$/.exec(p.ep || ""), dopoId = m ? `S${m[1]}E${String(+m[2] + 1).padStart(3, "0")}` : null;
  const cr = u.crescite && dopoId && u.crescite[dopoId] ? u.crescite[dopoId] : dopo(p.ep, u) ? u.crescita : null;
  if (!cr) return null;
  const scelte = p.candidati ? JSON.parse(p.candidati) : null;
  const best = Math.max(0, ...(scelte ? scelte.map((o) => cr[o] || 0) : Object.values(cr))), gn = cr[p.o] || 0;
  const giusto = gn > 0 && gn === best, pt = giusto ? PRON.GIUSTO + PRON.SERIE * Math.min(PRON.SERIE_MAX, g.serie || 0) : gn > 0 ? PRON.CRESCIUTO : 0;
  const ok = await DB.prepare("UPDATE pronostici SET esito = ? WHERE id = ? AND ep = ? AND esito IS NULL").bind(pt, g.id, p.ep).run();
  if (!ok.meta || !ok.meta.changes) return null; // già valutato da un'altra richiesta
  await DB.prepare("UPDATE giocatori SET punti = punti + ?, giuste = giuste + ?, serie = CASE WHEN ? THEN serie + 1 ELSE 0 END, influenza = influenza + ? WHERE id = ?").bind(pt, giusto ? 1 : 0, giusto ? 1 : 0, giusto ? INFL.GIUSTO : gn > 0 ? INFL.CRESCIUTO : 0, g.id).run();
  return { ep: p.ep, o: p.o, n: p.n, crescita: gn, punti: pt, giusto };
}

async function totaliScommesse(DB, u) {
  if (!Number.isInteger(u?.stagione) || u.stagioneFinita) return [];
  const { results } = await DB.prepare("SELECT o, SUM(posta) AS p FROM scommesse WHERE stagione = ? AND esito IS NULL GROUP BY o").bind(u.stagione).all();
  return results || [];
}

// scommessa sulla stagione finita: vince se ha vinto l'impero scelto o un impero nato dallo stesso paese (es. la Francia
// diventata "Federazione Mondiale"); paga posta × quota. Il vincitore è in ultimo.json (stagione appena finita) o nell'albo.
async function chiudiScommessa(ctx, g, u) {
  const { DB } = ctx.env;
  if (!u) return null;
  const s = await DB.prepare("SELECT * FROM scommesse WHERE id = ? AND esito IS NULL AND (stagione < ? OR (stagione = ? AND ?)) ORDER BY stagione LIMIT 1").bind(g.id, u.stagione, u.stagione, u.stagioneFinita ? 1 : 0).first();
  if (!s) return null;
  let w = s.stagione === u.stagione && u.vincitore ? u.vincitore : null;
  if (!w) {
    const r = await ctx.env.ASSETS.fetch(new Request(new URL("/dati/albo.json", ctx.request.url)));
    const albo = r.ok ? await r.json() : [];
    const a = (Array.isArray(albo) ? albo : []).find((x) => x.stagione === s.stagione);
    if (a) w = { o: a.o, f: a.f, nome: a.vincitore };
  }
  if (!w) return null;
  const vinta = w.o === s.o || (!!w.f && w.f === s.f), pt = vinta ? Math.round(s.posta * s.quota) : 0;
  const ok = await DB.prepare("UPDATE scommesse SET esito = ? WHERE id = ? AND stagione = ? AND esito IS NULL").bind(pt, g.id, s.stagione).run();
  if (!ok.meta || !ok.meta.changes) return null;
  if (pt) await DB.prepare("UPDATE giocatori SET punti = punti + ? WHERE id = ?").bind(pt, g.id).run();
  return { stagione: s.stagione, n: s.n, posta: s.posta, quota: s.quota, vinta, punti: pt, vincitore: w.nome };
}

// orario d'impatto: il turno con quel round parte al "prossimo" orario + 30 minuti per ogni turno in più
const quandoDi = (u) => (R) => (u && u.prossimo && Number.isInteger(u.round) ? new Date(new Date(u.prossimo).getTime() + Math.max(0, R - u.round) * 30 * 60e3).toISOString() : null);

async function corpo(req) { try { const t = await req.text(); return t.length < 2000 ? JSON.parse(t) : null; } catch (e) { return null; } }


// ---------- diretta veloce (Andrea 23/11: quattro battaglie al minuto, voto sul fronte, intervento che cambia lo scontro) ----------
// Gli scontri si risolvono qui, in ordine, al primo che chiede (spettatore o server del turno): stesso risultato per tutti
// (INSERT OR IGNORE: se due risolvono insieme vale la prima riga). Il risultato dipende solo da (turno, k), dai voti e dai
// sostegni arrivati prima dell'inizio dello scontro: chi recupera dopo, anche a sito chiuso, ottiene lo stesso esito.
let direttaPronta = false;
async function schemaDiretta(DB) {
  if (direttaPronta) return;
  await DB.batch([
    DB.prepare("CREATE TABLE IF NOT EXISTS diretta (k INTEGER PRIMARY KEY, turno TEXT NOT NULL, riga TEXT NOT NULL, creato INTEGER NOT NULL)"),
    DB.prepare("CREATE TABLE IF NOT EXISTS diretta_voti (k INTEGER NOT NULL, id TEXT NOT NULL, f TEXT NOT NULL, creato INTEGER NOT NULL, PRIMARY KEY (k, id))"),
    DB.prepare("CREATE TABLE IF NOT EXISTS diretta_sostegni (n INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL, f TEXT NOT NULL, lato TEXT NOT NULL, punti INTEGER NOT NULL, creato INTEGER NOT NULL, k INTEGER)"),
    DB.prepare("CREATE INDEX IF NOT EXISTS diretta_sostegni_k ON diretta_sostegni (k)"),
    DB.prepare(`CREATE TABLE IF NOT EXISTS diretta_aiuti (n INTEGER PRIMARY KEY AUTOINCREMENT, k INTEGER NOT NULL,
      id TEXT NOT NULL, turno TEXT NOT NULL, fronte TEXT NOT NULL, lato TEXT NOT NULL, costo INTEGER NOT NULL,
      stato TEXT NOT NULL DEFAULT 'attesa', UNIQUE(k, id))`),
    DB.prepare("CREATE INDEX IF NOT EXISTS diretta_aiuti_id ON diretta_aiuti (id, k DESC)"),
    DB.prepare(`CREATE TABLE IF NOT EXISTS diretta_fronti_live (n INTEGER PRIMARY KEY AUTOINCREMENT,
      k INTEGER NOT NULL, id TEXT NOT NULL, stagione TEXT NOT NULL, fronte TEXT NOT NULL, passo INTEGER NOT NULL,
      costo INTEGER NOT NULL, stato TEXT NOT NULL DEFAULT 'attesa', UNIQUE(k, id))`),
    DB.prepare("CREATE INDEX IF NOT EXISTS diretta_fronti_live_attesa ON diretta_fronti_live (k, stagione) WHERE stato = 'attesa'"),
    DB.prepare("CREATE INDEX IF NOT EXISTS diretta_fronti_live_profilo ON diretta_fronti_live (id, k DESC)"),
    DB.prepare(`CREATE TRIGGER IF NOT EXISTS diretta_fronti_live_spesa AFTER INSERT ON diretta_fronti_live BEGIN
      UPDATE giocatori SET punti = punti - NEW.costo WHERE id = NEW.id;
    END`),
    DB.prepare(`CREATE TRIGGER IF NOT EXISTS diretta_fronti_live_rimborso AFTER UPDATE OF stato ON diretta_fronti_live
      WHEN OLD.stato = 'attesa' AND NEW.stato = 'rimborsato' BEGIN
        UPDATE giocatori SET punti = punti + NEW.costo WHERE id = NEW.id;
    END`),
    DB.prepare(`CREATE TRIGGER IF NOT EXISTS diretta_fronti_live_esito AFTER INSERT ON diretta BEGIN
      UPDATE diretta_fronti_live SET stato = CASE WHEN k = NEW.k AND n IN (SELECT value FROM json_each(NEW.riga, '$.pressioni'))
        THEN 'applicato' ELSE 'rimborsato' END WHERE k <= NEW.k AND stato = 'attesa';
    END`),
    DB.prepare("CREATE INDEX IF NOT EXISTS diretta_aiuti_attesa ON diretta_aiuti (k) WHERE stato = 'attesa'"),
    ...XP.SOSTEGNI.map((q) => DB.prepare(q)),
    DB.prepare(`CREATE TRIGGER IF NOT EXISTS diretta_aiuti_addebito AFTER INSERT ON diretta_aiuti BEGIN
      UPDATE giocatori SET punti = punti - NEW.costo WHERE id = NEW.id;
    END`),
    DB.prepare(`CREATE TRIGGER IF NOT EXISTS diretta_aiuti_rimborso AFTER UPDATE OF stato ON diretta_aiuti
      WHEN OLD.stato = 'attesa' AND NEW.stato = 'rimborsato' BEGIN
        UPDATE giocatori SET punti = punti + NEW.costo WHERE id = NEW.id;
    END`),
    DB.prepare(`CREATE TRIGGER IF NOT EXISTS diretta_aiuti_esito AFTER INSERT ON diretta BEGIN
      UPDATE diretta_aiuti SET stato = CASE WHEN k = NEW.k AND n IN (SELECT value FROM json_each(NEW.riga, '$.aiuti'))
        THEN 'applicato' ELSE 'rimborsato' END WHERE k <= NEW.k AND stato = 'attesa';
    END`),
  ]);
  direttaPronta = true;
}
function mondoDiretta(u) {
  const { adj, cap, classica } = u.diretta;
  if (!adj) return null;
  const mondo = { mappa: u.mappa, adj, cap, classica };
  // Anche le istantanee pubblicate prima della correzione possono contenere ex membri.
  if (classica?.coalizioni && u.dip?.o) {
    const coalizioni = {};
    for (const [o, membri] of Object.entries(classica.coalizioni)) {
      const guerre = new Set(u.dip.o[o]?.w);
      const attivi = membri.filter(m => classica.potenze[m] && guerre.has(m));
      if (attivi.length >= 2) coalizioni[o] = attivi;
    }
    mondo.classica = { ...classica, coalizioni };
  }
  return mondo;
}
// Live a battaglie fisse (prima ogni 15 minuti, dal 01/12 ogni 3): qualsiasi passo più lungo del sorteggio al minuto
const liveQuindici = (u) => (u?.diretta?.classica?.passo || 0) > DIR.PASSO_CLASSICO || DIR.CADENZE_LIVE.includes(u?.diretta?.cadenza);

async function negoziatiConclusi(DB, u, fino) {
  if (!liveQuindici(u) || !Number.isInteger(fino)) return [];
  const da = u.diretta?.fino ?? DIR.slotDi(Date.parse(u.at));
  const { results } = await DB.prepare(`SELECT n, k, fronte FROM diretta_fronti_live
    WHERE stagione = ? AND stato = 'applicato' AND passo = -1 AND k > ? AND k <= ? ORDER BY k, n`)
    .bind(stagioneLive(u), da, fino).all();
  return results || [];
}

async function effettiDiretta(DB, u, conDanni = true) {
  const da0 = Date.parse(u.at) || 0, mult = { missile: 0.8, nucleare: 0.5 };
  const applicati = new Set(u.diretta?.classica?.lanciApplicati || []);
  const dal = u.diretta?.classica?.lanciApplicati ? da0 - 3600e3 : da0;
  let colpi = [], nuovi = [];
  const negoziati = await negoziatiConclusi(DB, u, DIR.slotDi(Date.now()));
  if (conDanni) {
    try {
      await LANCI.schema(DB);
      await LANCI.avanza(DB, Date.now());
      colpi = (await DB.prepare(`SELECT n, tipo, da, a, arriva, stato, fonte, bersaglio FROM lanci_live
        WHERE stagione = ? AND stato IN ('colpito', 'intercettato') AND arriva >= ? ORDER BY arriva, n`)
        .bind(u.stagione, dal).all()).results || [];
    } catch (e) { colpi = []; }
  }
  try {
    await rispondiProposte(DB, u);
    nuovi = (await DB.prepare("SELECT tipo, da, invitati, creato, applicata FROM proposte WHERE stato = 'partita' AND tipo IN ('coalizione', 'patto', 'alleanza', 'interrompi') AND substr(ep,1,3) = ? AND creato >= ? ORDER BY n").bind(stagioneLive(u), new Date(da0 - 30 * 60e3).toISOString()).all()).results || []; } catch (e) { nuovi = []; }
  // guerre forzate della stagione ancora attive (Andrea 01/12): dal loro scontro in poi ostilità piena e niente patti
  let forzate = [];
  if (liveQuindici(u) && Number.isInteger(u.round)) {
    try {
      forzate = (await DB.prepare(`SELECT oa, ob, a, b, k FROM interventi WHERE tipo = 'guerra' AND stato <> 'scartato' AND k IS NOT NULL
        AND substr(ep, 1, 3) = ? AND round > ? ORDER BY n`).bind(stagioneLive(u), u.round - INT.TIPI.guerra.attesa).all()).results || [];
    } catch (e) { forzate = []; }
  }
  const passo = DIR.passoDi(mondoDiretta(u));
  const spinte = liveQuindici(u) ? (await DB.prepare(`SELECT tipo, oa, monete, k FROM interventi
    WHERE tipo IN ('potenziamento','crisi') AND k > ? AND stato <> 'scartato'
    AND substr(ep,1,3) = ? ORDER BY n`).bind(DIR.slotDi(dal) - INT.TIPI.potenziamento.round * passo, stagioneLive(u)).all()).results : [];
  return (t0, prev) => {
    const m = {}, alleati = [], ostilita = {}, cambiNucleari = {};
    const zoneNucleari = Object.fromEntries(Object.entries(u.diretta?.classica?.zoneNucleari || {})
      .filter(([, z]) => z.fino > t0));
    const guerre = [], scontriForzati = [];
    for (const g of forzate) {
      if (DIR.inizio(g.k) > t0) continue;
      guerre.push(DIR.coppiaClassica(g.oa, g.ob));
      if (DIR.inizio(g.k) === t0) scontriForzati.push({ a: g.oa, d: g.ob, ta: g.a, td: g.b });
    }
    const eventi = negoziati.map(n => ({ at: DIR.inizio(n.k), fronte: n.fronte, scarto: -DIR.CALO_NEGOZIATI }));
    const proprietario = id => cambiNucleari[id] ?? prev?.presi?.[id] ?? u.mappa?.[id];
    for (const c of colpi) {
      if (c.arriva > t0 || applicati.has(c.n)) continue;
      const a = c.fonte ?? proprietario(c.da), d = proprietario(c.a);
      if (c.fonte) {
        if (c.stato !== "colpito") continue;
        const colpito = a === d ? c.bersaglio : d;
        const regole = LANCI.NUCLEARE, fino = LANCI.finoNucleare(c.arriva, regole.contaminazione);
        cambiNucleari[c.a] = a;
        if (fino > t0) zoneNucleari[c.a] = { o: colpito, fino, dannoFino: LANCI.finoNucleare(c.arriva, regole.danno) };
        for (const id of u.diretta?.adj?.[c.a] || []) {
          const vicino = proprietario(id);
          if (vicino != null && vicino !== a)
            eventi.push({ at: c.arriva, fronte: DIR.coppiaClassica(a, vicino), scarto: regole.ostilita });
        }
        continue;
      }
      if (c.stato === "colpito" && d != null) m[d] = Math.min(m[d] || 1, mult[c.tipo] || 0.8);
      const scarto = INT.ATTACCHI[c.tipo]?.ostilita?.[c.stato];
      if (liveQuindici(u) && a != null && d != null && a !== d && scarto)
        eventi.push({ at: c.arriva, fronte: DIR.coppiaClassica(a, d), scarto });
    }
    for (const z of Object.values(zoneNucleari)) if (z.o != null && z.dannoFino > t0)
      m[z.o] = Math.min(m[z.o] || 1, LANCI.NUCLEARE.forza);
    const modifiche = {};
    for (const s of spinte || []) {
      if (DIR.inizio(s.k) > t0 || t0 >= DIR.inizio(s.k + INT.TIPI[s.tipo].round * passo)) continue;
      const bonus = s.tipo === "potenziamento" ? 1 + INT.bonusSostegno(s.monete) : 1 - INT.bonusSostegno(s.monete);
      m[s.oa] = (m[s.oa] || 1) * bonus;
      (modifiche[s.oa] ||= []).push({ tipo: s.tipo, m: bonus });
    }
    for (const { at, fronte, scarto } of eventi.sort((a, b) => a.at - b.at)) {
      if (at > t0) break;
      const attuale = ostilita[fronte] ?? u.diretta?.classica?.ostilita?.[fronte] ?? 0;
      ostilita[fronte] = Math.min(100, Math.max(0, attuale + scarto));
    }
    const rotture = new Set(), accordi = new Map();
    for (const x of nuovi) {
      if (x.applicata && ["alleanza", "interrompi"].includes(x.tipo)) continue;
      const creato = Date.parse(x.creato);
      if (x.tipo === "interrompi" ? creato >= t0 : creato + DIR.SLOT >= t0) continue;
      const si = JSON.parse(x.invitati).filter((y) => y.stato === "si").map((y) => y.o);
      if (x.tipo === "coalizione" || x.tipo === "patto") alleati.push([x.da, ...si]);
      else for (const o of si) {
        const k = DIR.coppiaClassica(x.da, o);
        if (x.tipo === "interrompi") { accordi.delete(k); rotture.add(k); }
        else { rotture.delete(k); accordi.set(k, [x.da, o]); }
      }
    }
    alleati.push(...accordi.values());
    for (const fronte of guerre) ostilita[fronte] = 100;
    return { m, modifiche, alleati, cambiNucleari, zoneNucleari, rotture: [...rotture], ostilita: eventi.length || guerre.length ? ostilita : undefined,
      ...(guerre.length ? { guerre } : {}), ...(scontriForzati.length ? { forzati: scontriForzati } : {}) };
  };
}

// sostegni nella prima metà dell'attesa tra due scontri, poi le puntate (Andrea 03/12: 3 minuti = 1:30 + 1:30)
const COSTO_FRONTE = INT.COSTO_FRONTE_LIVE, MAX_FRONTE = 3, DURATA_PUNTATE = 90000;
// sostegno cumulativo (Andrea 25/11): importo a scelta tra min e max, nessun tetto di spettatori per lato
const regoleSostegno = () => ({ costo: DIR.P.SOSTEGNO_COSTO, min: DIR.P.SOSTEGNO_MIN, max: DIR.P.SOSTEGNO_MAX_MONETE,
  bonus: DIR.P.SOSTEGNO_CLASSICO, tetto: DIR.P.SOSTEGNO_TETTO, perMoneta: DIR.P.SOSTEGNO_PER_MONETA });
const stagioneLive = (u) => u.id.slice(0, 3);
// Andrea 06/12: le puntate sono gli ultimi 1:30 prima dei dadi; prima vengono la battaglia precedente sullo schermo
// (dadi e risultato, ~30 s) e i sostegni, che partono quando il risultato sparisce
const aprePuntate = (p) => p.at - Math.min(DURATA_PUNTATE, Math.round(p.cadenza / 2));
async function pressioniLive(DB, stagione, da, a = da) {
  const { results } = await DB.prepare(`SELECT n, k, fronte, passo FROM diretta_fronti_live
    WHERE k BETWEEN ? AND ? AND stagione = ? AND stato = 'attesa' ORDER BY n`).bind(da, a, stagione).all();
  return results || [];
}
async function prossimoScontro(DB, u, ultima, ora) {
  const mondo = u?.diretta && mondoDiretta(u), corrente = DIR.slotDi(ora);
  if (!mondo?.classica || !u.live || u.stagioneFinita || ultima?.k !== corrente) return null;
  const k = DIR.prossimoK(corrente, mondo);
  const effetti = await effettiDiretta(DB, u, liveQuindici(u));
  const live = liveQuindici(u);
  const pressioni = live ? await pressioniLive(DB, stagioneLive(u), k) : [];
  const quadro = DIR.anteprimaClassica({ turno: u.id, prev: ultima, k, mondo, effetti: effetti(DIR.inizio(k), ultima), pressioni });
  if (!live || !quadro) return quadro;
  const { results } = await DB.prepare(`SELECT lato, COUNT(*) AS n, SUM(costo) AS m FROM diretta_aiuti
    WHERE k = ? AND substr(turno, 1, 3) = ? AND fronte = ? AND stato = 'attesa' GROUP BY lato`)
    .bind(k, stagioneLive(u), quadro.chiave).all();
  const conta = Object.fromEntries((results || []).map((x) => [x.lato, x]));
  // sa/sd = monete di sostegno raccolte da ciascun lato (sostegno cumulativo, Andrea 25/11); na/nd = quanti spettatori
  return { ...quadro, sa: conta.a?.m || 0, sd: conta.d?.m || 0, na: conta.a?.n || 0, nd: conta.d?.n || 0 };
}

async function frontiFuturi(DB, u, ultima, ora, o) {
  const mondo = mondoDiretta(u);
  if (!mondo || ultima?.k !== DIR.slotDi(ora)) return null;
  const chiude = DIR.prossimoK(ultima.k, mondo), k = DIR.prossimoK(chiude, mondo);
  const effetti = await effettiDiretta(DB, u);
  const pressioni = await pressioniLive(DB, stagioneLive(u), k);
  const fronti = DIR.probabilitaFronti({ mondo, effetti: effetti(DIR.inizio(k), ultima), presi: ultima.presi, pressioni });
  return { k, at: DIR.inizio(k), scade: DIR.inizio(chiude), turno: u.id, versione: pressioni.at(-1)?.n || 0,
    costo: COSTO_FRONTE, max: MAX_FRONTE, fronti: o ? fronti.filter((f) => f.a === o || f.d === o) : fronti };
}

async function azioneFronte(DB, u, ultima, ora, request, url) {
  if (request.method === "GET") {
    const vista = await frontiFuturi(DB, u, ultima, ora, url.searchParams.get("o"));
    return vista ? json(vista) : json({ errore: "chiuso" }, 409);
  }
  const b = await corpo(request);
  const passo = b?.tipo === "incidente" ? 1 : b?.tipo === "negoziati" ? -1 : 0;
  if (!passo || !ID_RE.test(String(b.id || "")) || !Number.isSafeInteger(b.k) || typeof b.fronte !== "string") {
    return json({ errore: "richiesta" }, 400);
  }
  const stagione = stagioneLive(u);
  const ricevuta = () => DB.prepare("SELECT fronte, passo, stato FROM diretta_fronti_live WHERE k = ? AND id = ? AND stagione = ?")
    .bind(b.k, b.id, stagione).first();
  const risposta = (x) => x.fronte === b.fronte && x.passo === passo
    ? json({ ok: true, stato: x.stato }) : json({ errore: "duplicato" }, 409);
  const gia = await ricevuta();
  if (gia) return risposta(gia);
  const vista = await frontiFuturi(DB, u, ultima, ora);
  const f = vista?.fronti.find((x) => x.chiave === b.fronte);
  if (!f || b.k !== vista.k || b.turno !== vista.turno || Date.now() >= vista.scade) return json({ errore: "scaduto" }, 409);
  if (vista.versione !== b.versione || b.prima !== f.attuale || b.dopo !== f[b.tipo]) return json({ errore: "aggiornato" }, 409);
  if (f.n >= MAX_FRONTE) return json({ errore: "limite" }, 409);
  await DB.prepare(`INSERT OR IGNORE INTO diretta_fronti_live (k, id, stagione, fronte, passo, costo)
    SELECT ?, id, ?, ?, ?, ? FROM giocatori WHERE id = ? AND punti >= ?
    AND NOT EXISTS (SELECT 1 FROM diretta WHERE k = ?)
    AND (SELECT coalesce(max(n), 0) FROM diretta_fronti_live WHERE k = ? AND stagione = ? AND stato = 'attesa') = ?`)
    .bind(b.k, stagione, b.fronte, passo, COSTO_FRONTE, b.id, COSTO_FRONTE,
      DIR.slotDi(vista.scade), b.k, stagione, vista.versione).run();
  const dopo = await ricevuta();
  return dopo ? risposta(dopo) : json({ errore: "aggiornato_o_saldo" }, 409);
}

// ---------- timeout per giocatore (Andrea 03/12) ----------
// 1 round = 1 battaglia del Live (3 minuti). Ogni azione, dopo l'acquisto, torna disponibile per lo stesso giocatore dopo N
// round. Il nucleare: uno al giorno (giorno italiano), al massimo 7 a stagione. Si legge dalle tabelle delle azioni della
// stagione in corso, così a inizio stagione tutto riparte da zero senza azzeramenti.
const TIMEOUT = { sostegno: 10, disordini: 10, guerra: 5, contraerea: 20, alleanza: 5, interrompi: 5 };
const TIMEOUT_ATTIVI = false; // Andrea 05/12: "non mettermi timeout per adesso" (resta il limite di nucleari al giorno e a stagione)
const NUCLEARI = { giorno: 1, stagione: 7 };
const roundLive = (ms) => Math.floor(ms / DIR.CADENZA_LIVE);
const righe = async (q) => { try { return (await q.all()).results || []; } catch (e) { return []; } };
// ms che mancano alla mezzanotte italiana
function finoAMezzanotte(ora) {
  const [d, h] = new Date(ora).toLocaleString("sv", { timeZone: "Europe/Rome" }).split(" ");
  const [y, m, g] = d.split("-").map(Number), [hh, mm, ss] = h.split(":").map(Number);
  return Date.UTC(y, m - 1, g + 1) - Date.UTC(y, m - 1, g, hh, mm, ss) - (ora % 1000);
}
async function timeoutGiocatore(DB, id, u, ora = Date.now()) {
  if (!u || !ID_RE.test(String(id || ""))) return null;
  const S = stagioneLive(u), adesso = roundLive(ora), out = {};
  const [interventi, prop, contraerea, nucleari] = await Promise.all([
    righe(DB.prepare(`SELECT tipo, MAX(creato) AS t FROM interventi WHERE id = ? AND substr(ep, 1, 3) = ?
      AND tipo IN ('potenziamento', 'crisi', 'guerra') AND stato <> 'scartato' GROUP BY tipo`).bind(id, S)),
    righe(DB.prepare("SELECT tipo, MAX(creato) AS t FROM proposte WHERE id = ? AND substr(ep, 1, 3) = ? GROUP BY tipo").bind(id, S)),
    righe(DB.prepare(`SELECT MAX(c.creato) AS t FROM lanci_live_contraerea c JOIN lanci_live l ON l.n = c.x
      WHERE c.id = ? AND l.stagione = ?`).bind(id, u.stagione)),
    righe(DB.prepare(`SELECT parte FROM lanci_live WHERE id = ? AND stagione = ? AND tipo = 'nucleare'
      AND fonte IS NOT NULL AND stato <> 'preparazione'`).bind(id, u.stagione)),
  ]);
  const ultimi = { contraerea: contraerea[0]?.t || 0 };
  const nomi = { potenziamento: "sostegno", crisi: "disordini", guerra: "guerra", alleanza: "alleanza", interrompi: "interrompi" };
  for (const x of [...interventi, ...prop]) if (nomi[x.tipo] && x.t) ultimi[nomi[x.tipo]] = Math.max(ultimi[nomi[x.tipo]] || 0, Date.parse(x.t) || 0);
  for (const [k, n] of Object.entries(TIMEOUT)) {
    const tra = ultimi[k] ? roundLive(ultimi[k]) + n - adesso : 0;
    out[k] = tra > 0 && TIMEOUT_ATTIVI ? { pronta: false, prontaTra: tra } : { pronta: true, prontaTra: 0 };
  }
  const giorno = oggi(ora), oggiN = nucleari.filter((x) => oggi(x.parte) === giorno).length, usati = nucleari.length;
  out.nucleare = usati >= NUCLEARI.stagione ? { pronta: false, prontaTra: 0, motivo: "stagione", usati, max: NUCLEARI.stagione }
    : oggiN >= NUCLEARI.giorno ? { pronta: false, prontaTra: Math.max(1, Math.ceil(finoAMezzanotte(ora) / DIR.CADENZA_LIVE)), motivo: "giorno", usati, max: NUCLEARI.stagione }
    : { pronta: true, prontaTra: 0, usati, max: NUCLEARI.stagione };
  return out;
}
// risposta 409 se l'azione è ancora in attesa per questo giocatore, altrimenti null
async function inAttesa(DB, id, u, azione) {
  if (!TIMEOUT_ATTIVI && azione !== "nucleare") return null;
  const t = (await timeoutGiocatore(DB, id, u))?.[azione];
  if (!t || t.pronta) return null;
  const errore = azione === "nucleare" && t.motivo === "stagione" ? `hai già lanciato ${NUCLEARI.stagione} nucleari in questa stagione`
    : azione === "nucleare" ? "un nucleare al giorno: riprova domani" : `azione disponibile tra ${t.prontaTra} round`;
  return json({ errore, codice: "attesa", azione, round: t.prontaTra }, 409);
}

// ---------- guerra forzata (Andrea 01/12) ----------
// Dalla scheda di un paese si sceglie un confinante: la guerra è immediata e non si ferma. Il loro scontro è il primo
// sorteggio libero (dopo quello già annunciato, che ha puntate e sostegni aperti); al turno del mondo il motore dichiara
// la guerra (INT.applica, tipo "guerra"). Poi i due paesi non si possono forzare di nuovo per 5 round.
const GUERRA = INT.TIPI.guerra;
function viciniGuerra(u, ultima, o, partenza, effetti) {
  const mondo = mondoDiretta(u);
  if (!mondo?.classica?.potenze?.[o]) return null;
  const own = { ...u.mappa, ...(ultima?.presi || {}), ...effetti.cambiNucleari }, out = new Map();
  for (const [ta, vicini] of Object.entries(mondo.adj)) {
    if (effetti.zoneNucleari[ta] || own[ta] !== o) continue;
    for (const td of vicini) {
      const q = own[td];
      if (effetti.zoneNucleari[td] || q == null || q === o || !mondo.classica.potenze[q] || (out.has(q) && (ta !== partenza || out.get(q).ta === partenza))) continue;
      out.set(q, { o: q, n: mondo.classica.potenze[q].n, ta, td });
    }
  }
  return [...out.values()].sort((a, b) => a.n.localeCompare(b.n));
}
async function attesaGuerra(DB, u, potenze) {
  if (!Number.isInteger(u.round)) return new Map();
  const segnaposto = potenze.map(() => "?").join(",");
  const { results } = await DB.prepare(`SELECT oa, ob, round FROM interventi WHERE tipo = 'guerra' AND stato <> 'scartato'
    AND substr(ep, 1, 3) = ? AND round > ? AND (oa IN (${segnaposto}) OR ob IN (${segnaposto}))`)
    .bind(stagioneLive(u), u.round - GUERRA.attesa, ...potenze, ...potenze).all();
  const attese = new Map();
  for (const x of results || []) for (const o of [x.oa, x.ob]) attese.set(o, Math.max(attese.get(o) || 0, x.round + GUERRA.attesa - u.round));
  return attese;
}
async function guerraForzata(DB, u, ultima, request, url) {
  const b = request.method === "POST" ? await corpo(request) : null;
  const o = b ? b.o : url.searchParams.get("o");
  if (typeof o !== "string" || !/^[A-Za-z0-9_-]{1,12}$/.test(o)) return json({ errore: "richiesta" }, 400);
  const partenza = b?.ta ?? url.searchParams.get("ta");
  const nucleare = (await effettiDiretta(DB, u))(Date.now(), ultima);
  const vicini = viciniGuerra(u, ultima, o, partenza, nucleare);
  if (!vicini || !ultima) return json({ errore: "chiuso" }, 409);
  const attese = await attesaGuerra(DB, u, [o, ...vicini.map((v) => v.o)]);
  if (!b) return json({ costo: GUERRA.costo, attesa: GUERRA.attesa, bloccato: attese.get(o) || 0,
    vicini: vicini.map((v) => ({ ...v, bloccato: attese.get(v.o) || 0 })) });
  if (!ID_RE.test(String(b.id || ""))) return json({ errore: "richiesta" }, 400);
  const v = vicini.find((x) => x.o === b.q);
  if (!v || (partenza != null && v.ta !== partenza)) return json({ errore: "confine" }, 409);
  if (attese.get(o) || attese.get(v.o)) return json({ errore: "attesa", round: Math.max(attese.get(o) || 0, attese.get(v.o) || 0) }, 409);
  const fermo = await inAttesa(DB, b.id, u, "guerra");
  if (fermo) return fermo;
  // primo sorteggio libero: dopo lo scontro già annunciato e dopo le altre guerre forzate in attesa
  const mondo = mondoDiretta(u);
  let k = DIR.prossimoK(DIR.prossimoK(ultima.k, mondo), mondo);
  const { results: occupati } = await DB.prepare("SELECT k FROM interventi WHERE tipo = 'guerra' AND stato <> 'scartato' AND k >= ?").bind(k).all();
  const presi = new Set((occupati || []).map((x) => x.k));
  while (presi.has(k)) k = DIR.prossimoK(k, mondo);
  const fuori = `NOT EXISTS (SELECT 1 FROM interventi WHERE tipo = 'guerra' AND stato <> 'scartato' AND substr(ep, 1, 3) = ?
    AND ((round > ? AND (oa IN (?, ?) OR ob IN (?, ?) OR a = ?)) OR k = ?))`;
  const [esito] = await DB.batch([
    DB.prepare(`INSERT INTO interventi (id, ep, tipo, a, b, stato, creato, oa, ob, round, k)
      SELECT ?, ?, 'guerra', ?, ?, 'coda', ?, ?, ?, ?, ? FROM giocatori WHERE id = ? AND punti >= ? AND ${fuori}`)
      .bind(b.id, u.id, v.ta, v.td, new Date().toISOString(), o, v.o, u.round, k, b.id, GUERRA.costo,
        stagioneLive(u), u.round - GUERRA.attesa, o, v.o, o, v.o, v.ta, k),
    DB.prepare("UPDATE giocatori SET punti = punti - ? WHERE id = ? AND changes() = 1").bind(GUERRA.costo, b.id),
  ]);
  if (!esito.meta?.changes) return json({ errore: "saldo_o_attesa" }, 409);
  return json({ ok: true, k, at: DIR.inizio(k) });
}

async function direttaAvanza(DB, u, ora) {
  const F = (u && u.diretta && Array.isArray(u.diretta.fronti)) ? u.diretta.fronti : [];
  const classica = u?.diretta?.classica;
  const quindici = liveQuindici(u);
  if (!u || (!F.length && !classica) || u.stagioneFinita) return null;
  const stagione = stagioneLive(u);
  const kOra = DIR.slotDi(ora);
  const ult = await DB.prepare("SELECT k, riga FROM diretta ORDER BY k DESC LIMIT 1").first();
  let prev = ult ? JSON.parse(ult.riga) : null;
  if (prev && prev.k > kOra + 2) { await DB.prepare("DELETE FROM diretta WHERE k > ?").bind(kOra).run(); prev = null; } // righe dal futuro (durata dello scontro cambiata)
  if (prev && prev.k >= kOra && prev.turno === u.id) return prev;
  let k0 = prev ? prev.k + 1 : classica ? Math.min(kOra, DIR.slotDi(Date.parse(u.at) || ora)) : kOra;
  if (kOra - k0 > DIR.P.RECUPERO) k0 = kOra - DIR.P.RECUPERO; // troppo indietro: si recupera solo l'ultima ora
  // turno nuovo: gli sfondamenti arrivati dopo la lettura del server (k > fino) non sono nel motore, restano sulla mappa
  if (prev && prev.turno !== u.id) {
    const fino = u.diretta.fino;
    const { results } = Number.isInteger(fino) ? await DB.prepare("SELECT riga FROM diretta WHERE k > ? ORDER BY k").bind(fino).all() : { results: [] };
    const presi = {};
    let nSf = 0;
    for (const x of results || []) { const r = JSON.parse(x.riga); if (r.sfondamento) { for (const t of r.sfondamento.ids || [r.sfondamento.t]) presi[t] = r.sfondamento.o; nSf++; } }
    prev = { ...prev, turno: u.id, presi, nSf };
    if (prev.k >= kOra) return prev;
  }
  // effetti immediati dall'ultimo turno: missili e testate a segno (lanci brevi), coalizioni e patti appena nati
  const effettiA = await effettiDiretta(DB, u), mondo = mondoDiretta(u);
  // a pezzi: al massimo 20 scontri per richiesta (piano gratuito di Cloudflare: poca CPU per richiesta); il resto alla prossima
  const kFine = Math.min(kOra, k0 + 19);
  const { results: aiuti } = classica && (!quindici || DIR.prossimoK(k0 - 1, mondo) <= kFine)
    ? await DB.prepare("SELECT n, k, turno, fronte, lato, costo FROM diretta_aiuti WHERE k BETWEEN ? AND ? AND stato = 'attesa' ORDER BY n").bind(k0, kFine).all()
    : {};
  const pressioni = quindici && DIR.prossimoK(k0 - 1, mondo) <= kFine
    ? await pressioniLive(DB, stagione, k0, kFine) : [];
  for (let k = k0; k <= kFine; k++) {
    const t0 = DIR.inizio(k);
    const { results: vv } = classica ? {} : await DB.prepare("SELECT f, COUNT(*) AS n FROM diretta_voti WHERE k = ? AND creato < ? GROUP BY f").bind(k, t0).all();
    const voti = {};
    for (const v of vv || []) voti[v.f] = v.n;
    const { results: ss } = classica ? {} : await DB.prepare("SELECT n, f AS k, lato FROM diretta_sostegni WHERE k IS NULL AND creato < ? ORDER BY n").bind(t0).all();
    const segreto = quindici && k % DIR.passoDi(mondo) === 0 ? await MERCATO.segreto(DB, DIR.idScontro(mondo, u.id, k)) : undefined;
    let riga = DIR.risolvi({ turno: u.id, F, prev, k, voti, sostegni: ss || [],
      aiuti: aiuti?.filter((x) => x.k === k && (!quindici || x.turno.startsWith(stagione))),
      pressioni: pressioni.filter((x) => x.k === k), effetti: effettiA(t0, prev), mondo, segreto });
    if (quindici) await MERCATO.convalidaEsito(DB, riga);
    const ins = await DB.prepare("INSERT OR IGNORE INTO diretta (k, turno, riga, creato) VALUES (?, ?, ?, ?)").bind(k, u.id, JSON.stringify(riga), ora).run();
    if (ins.meta && ins.meta.changes) {
      for (const n of riga.usati || []) await DB.prepare("UPDATE diretta_sostegni SET k = ? WHERE n = ? AND k IS NULL").bind(k, n).run();
    } else {
      const x = await DB.prepare("SELECT riga FROM diretta WHERE k = ?").bind(k).first();
      if (x) riga = JSON.parse(x.riga);
    }
    prev = riga;
  }
  // sostegni rimasti in attesa da più di 35 minuti (fronte sparito): punti resi, una volta sola
  const { results: vecchi } = await DB.prepare("SELECT n, id, punti FROM diretta_sostegni WHERE k IS NULL AND creato < ?").bind(ora - 35 * 60e3).all();
  for (const v of vecchi || []) {
    const ok = await DB.prepare("UPDATE diretta_sostegni SET k = -1 WHERE n = ? AND k IS NULL").bind(v.n).run();
    if (ok.meta && ok.meta.changes) await DB.prepare("UPDATE giocatori SET punti = punti + ? WHERE id = ?").bind(v.punti, v.id).run();
  }
  // righe vecchie: bastano le ultime 2 ore (un turno di margine per gli sfondamenti non ancora letti)
  await DB.prepare("DELETE FROM diretta WHERE k < ?").bind(kOra - 480).run();
  return prev;
}
async function diretta(ctx, via, DB, url) {
  const { request } = ctx;
  await schemaDiretta(DB);
  const ora = Date.now(), u = await ultimo(ctx);
  const quindici = liveQuindici(u);
  if (quindici || u?.stagioneFinita) await MERCATO.schema(DB);
  if (u?.stagioneFinita) await DB.prepare("UPDATE diretta_aiuti SET stato = 'rimborsato' WHERE stato = 'attesa'").run();
  if (u?.stagioneFinita && u?.id) {
    await DB.prepare("UPDATE diretta_fronti_live SET stato = 'rimborsato' WHERE stato = 'attesa'").run();
    await MERCATO.annulla(DB, stagioneLive(u));
  }
  if ((request.method === "GET" || request.method === "POST") && via === "diretta/guerra") {
    if (!quindici || u.stagioneFinita) return json({ errore: "chiuso" }, 409);
    return await guerraForzata(DB, u, await direttaAvanza(DB, u, ora), request, url);
  }
  if (request.method === "GET" && via === "diretta/fronti") {
    if (!quindici || u.stagioneFinita) return json({ errore: "chiuso" }, 409);
    return await azioneFronte(DB, u, await direttaAvanza(DB, u, ora), ora, request, url);
  }
  if (request.method === "GET" && via === "diretta/assenza") {
    const da = url.searchParams.get("da");
    if (!da || !/^\d{1,15}$/.test(da)) return json({ errore: "Ora di partenza non valida" }, 400);
    const kOra = DIR.slotDi(ora), primo = Math.max(kOra - 480, Math.ceil(Number(da) / DIR.SLOT));
    const ultimo = DIR.slotDi(ora - 12000), stagione = u?.id?.slice(0, 3);
    const { results } = await DB.prepare("SELECT riga FROM diretta WHERE k BETWEEN ? AND ? ORDER BY k DESC LIMIT 128").bind(primo, ultimo).all();
    const scontri = [];
    for (const { riga } of results || []) {
      const r = JSON.parse(riga);
      if (!r.scontro || !r.tiro || r.turno?.slice(0, 3) !== stagione) continue;
      const { k, at, f, tiro, sfondamento } = DIR.pubblica(r, []);
      scontri.push({ k, at, f, tiro, sfondamento });
      if (scontri.length === 48) break;
    }
    return json({ scontri });
  }
  if (request.method === "GET" && via === "diretta/turno") {
    const ultima = await direttaAvanza(DB, u, ora);
    const fino = u && u.diretta && Number.isInteger(u.diretta.fino) ? u.diretta.fino : -1;
    const { results } = await DB.prepare("SELECT k, riga FROM diretta WHERE k > ? ORDER BY k").bind(fino).all();
    const presi = [];
    let scontri = 0, finestre = 0;
    for (const x of results || []) {
      const r = JSON.parse(x.riga);
      if (r.sfondamento) presi.push({ k: x.k, ...r.sfondamento });
      finestre++;
      if (r.scontro || r.f) scontri++;
    }
    const negoziati = await negoziatiConclusi(DB, u, ultima?.k);
    return json({ fino: ultima ? ultima.k : fino, completo: !ultima || ultima.k >= DIR.slotDi(ora), presi, press: ultima ? ultima.press : {}, scontri, finestre, negoziati });
  }
  if (request.method === "GET" && via === "diretta") {
    const ultima = await direttaAvanza(DB, u, ora);
    const candidato = url.searchParams.get("id") || "", id = ID_RE.test(candidato) ? candidato : null;
    const F = (u && u.diretta && u.diretta.fronti) || [];
    const intervallo = u?.diretta?.classica ? DIR.passoDi(mondoDiretta(u)) : 1;
    const out = { ora, slot: DIR.SLOT, turno: u ? u.id : null, classica: !!u?.diretta?.classica, quindici,
      ritmo: DIR.SLOT * intervallo, scontri: [], fronti: F.map((f) => ({ k: f.k, a: f.a, d: f.d, na: f.na, nd: f.nd, fa: f.fa, fd: f.fd, c: f.c, coppie: f.coppie, p: ultima && ultima.press ? ultima.press[f.k] || 0 : 0 })) };
    if (quindici) {
      out.ultimaPuntata = await MERCATO.recente(DB, id);
      if (id) {
        const { results } = await DB.prepare("SELECT n, k, fronte, passo, stato, costo FROM diretta_fronti_live WHERE id = ? ORDER BY k DESC LIMIT 5").bind(id).all();
        out.miePressioni = results || [];
      }
    }
    if (!ultima) return json(out);
    const { results } = await DB.prepare("SELECT riga FROM diretta WHERE k >= ? AND k % ? = 0 ORDER BY k")
      .bind(ultima.k - (quindici ? 2 : 4 * intervallo - 1), intervallo).all();
    const righe = (results || []).map((x) => JSON.parse(x.riga));
    const stessaStagione = (r) => r.id && r.id.startsWith(u.id.slice(0, 3) + "-");
    out.scontri = (out.classica ? righe.filter((r) => r.scontro && (quindici ? stessaStagione(r) : r.turno === u.id)) : righe)
      .map((r) => DIR.pubblica(r, F));
    out.presi = ultima.presi || {};
    if (quindici) {
      const fx = (await effettiDiretta(DB, u))(ora, ultima);
      Object.assign(out.presi, fx.cambiNucleari);
      out.zoneNucleari = fx.zoneNucleari;
      out.modifiche = fx.modifiche;
      out.alleanzeLive = { nuove: fx.alleati.filter((g) => g.length === 2), rotture: fx.rotture };
    }
    if (out.classica) {
      const prossimo = await prossimoScontro(DB, u, ultima, ora);
      if (quindici) {
        if (prossimo) {
          const apre = aprePuntate(prossimo);
          const mercato = ora >= apre ? await MERCATO.apri(DB, prossimo, QUOTE.quote, ora) : await MERCATO.leggi(DB, prossimo.id);
          out.mercato = await MERCATO.vista(DB, mercato, id, prossimo, ora);
          out.prossimo = { ...prossimo, apre, sostegniAperti: !mercato && ora < apre, ...regoleSostegno(),
            conta: { a: prossimo.na, d: prossimo.nd }, monete: { a: prossimo.sa, d: prossimo.sd },
            bonusLati: { a: DIR.bonusSostegno(prossimo.sa), d: DIR.bonusSostegno(prossimo.sd) } };
        }
        if (id) {
          const { results } = await DB.prepare("SELECT n, k, turno, fronte, lato, stato, costo FROM diretta_aiuti WHERE id = ? ORDER BY k DESC LIMIT 5").bind(id).all();
          out.mieiAiuti = results || [];
        }
        return json(out);
      }
      if (prossimo) {
        const { results: conta } = await DB.prepare(`SELECT lato, COUNT(*) AS n, SUM(costo) AS m FROM diretta_aiuti
          WHERE k = ? AND turno = ? AND fronte = ? AND stato = 'attesa' GROUP BY lato`).bind(prossimo.k, u.id, prossimo.chiave).all();
        const per = Object.fromEntries((conta || []).map((x) => [x.lato, x]));
        out.prossimo = { ...prossimo, ...regoleSostegno(),
          conta: { a: per.a?.n || 0, d: per.d?.n || 0 }, monete: { a: per.a?.m || 0, d: per.d?.m || 0 },
          bonusLati: { a: DIR.bonusSostegno(per.a?.m || 0), d: DIR.bonusSostegno(per.d?.m || 0) } };
      }
      if (id) {
        const { results } = await DB.prepare("SELECT k, turno, fronte, lato, stato, costo FROM diretta_aiuti WHERE id = ? ORDER BY k DESC LIMIT 5").bind(id).all();
        out.mieiAiuti = results || [];
      }
      return json(out);
    }
    const kv = ultima.k + 1; // si vota il fronte dello scontro dopo
    out.prossimi = DIR.pubblica(ultima, F).prossimi;
    const { results: vv } = await DB.prepare("SELECT f, COUNT(*) AS n FROM diretta_voti WHERE k = ? GROUP BY f").bind(kv).all();
    out.voti = { k: kv, conta: Object.fromEntries((vv || []).map((v) => [v.f, v.n])) };
    const { results: att } = await DB.prepare("SELECT f, lato, COUNT(*) AS n FROM diretta_sostegni WHERE k IS NULL GROUP BY f, lato").all();
    out.sostegni = att || [];
    if (id) {
      const mv = await DB.prepare("SELECT f FROM diretta_voti WHERE k = ? AND id = ?").bind(kv, id).first();
      out.mioVoto = mv ? mv.f : null;
      const { results: ms } = await DB.prepare("SELECT n, f, lato, k FROM diretta_sostegni WHERE id = ? ORDER BY n DESC LIMIT 5").bind(id).all();
      out.miei = ms || [];
    }
    return json(out);
  }
  if (request.method === "POST" && via === "diretta/punta") {
    if (!quindici) return json({ errore: "chiuso" }, 409);
    const b = await corpo(request);
    if (!b || !ID_RE.test(String(b.id || ""))) return json({ errore: "richiesta" }, 400);
    const ultima = await direttaAvanza(DB, u, ora);
    const prossimo = await prossimoScontro(DB, u, ultima, ora);
    const esito = await MERCATO.punta(DB, b, prossimo, ora);
    return json(esito, esito.ok ? 200 : 409);
  }
  if (request.method === "POST" && via === "diretta/sostegno-classico") {
    const b = await corpo(request);
    if (!b || !ID_RE.test(String(b.id || "")) || !Number.isSafeInteger(b.k) ||
        !["a", "d"].includes(b.lato) || typeof b.fronte !== "string" || typeof b.turno !== "string") {
      return json({ errore: "Richiesta non valida", codice: "richiesta" }, 400);
    }
    // importo a scelta (Andrea 25/11); chi non lo manda (versione vecchia del sito) mette il sostegno classico da 20
    const monete = b.monete == null ? DIR.P.SOSTEGNO_COSTO : b.monete;
    if (!Number.isSafeInteger(monete) || monete < DIR.P.SOSTEGNO_MIN || monete > DIR.P.SOSTEGNO_MAX_MONETE) {
      return json({ errore: `Puoi mettere da ${DIR.P.SOSTEGNO_MIN} a ${DIR.P.SOSTEGNO_MAX_MONETE} monete`, codice: "importo" }, 400);
    }
    const ricevuta = () => DB.prepare("SELECT turno, fronte, lato, stato FROM diretta_aiuti WHERE k = ? AND id = ?").bind(b.k, b.id).first();
    const risposta = (x) => (quindici ? x.turno.slice(0, 3) === b.turno.slice(0, 3) : x.turno === b.turno)
      && x.fronte === b.fronte && x.lato === b.lato
      ? json({ ok: true, k: b.k, stato: x.stato })
      : json({ errore: "Hai già sostenuto questa battaglia", codice: "duplicato" }, 409);
    const gia = await ricevuta();
    if (gia) return risposta(gia);
    const cambiato = () => json({ errore: "La battaglia è iniziata o il fronte è cambiato", codice: "scaduto" }, 409);
    if (!u?.diretta?.classica || (quindici ? stagioneLive(u) !== b.turno.slice(0, 3) : u.id !== b.turno) ||
        ora >= DIR.inizio(b.k)) return cambiato();
    const ultima = await direttaAvanza(DB, u, ora);
    const prossimo = await prossimoScontro(DB, u, ultima, ora);
    if (!prossimo || prossimo.k !== b.k || prossimo.chiave !== b.fronte ||
        Date.now() >= (quindici ? aprePuntate(prossimo) : prossimo.at)) return cambiato();
    const r = await DB.prepare(`INSERT OR IGNORE INTO diretta_aiuti (k, id, turno, fronte, lato, costo)
      SELECT ?, id, ?, ?, ?, ? FROM giocatori WHERE id = ? AND punti >= ?
      AND NOT EXISTS (SELECT 1 FROM diretta WHERE k = ?)
      ${quindici ? "AND NOT EXISTS (SELECT 1 FROM live_mercati WHERE id = ?)" : ""}`)
      .bind(b.k, u.id, b.fronte, b.lato, monete, b.id, monete, b.k, ...(quindici ? [prossimo.id] : [])).run();
    if (r.meta?.changes) return json({ ok: true, k: b.k, stato: "attesa" });
    const concorrente = await ricevuta();
    if (concorrente) return risposta(concorrente);
    return json({ errore: "Monete insufficienti o battaglia iniziata", codice: "non_disponibile" }, 409);
  }
  if (request.method === "POST" && u?.diretta?.classica && (via === "diretta/voto" || via === "diretta/sostegno")) {
    return json({ errore: "Gli scontri ora sono sorteggiati", codice: "sorteggio" }, 410);
  }
  if (request.method === "POST" && via === "diretta/voto") {
    const b = await corpo(request);
    if (!b || !ID_RE.test(String(b.id || "")) || !Number.isInteger(b.k) || typeof b.f !== "string") return json({ errore: "richiesta non valida" }, 400);
    if (ora >= DIR.inizio(b.k)) return json({ errore: "lo scontro è già partito" }, 400);
    const ultima = await direttaAvanza(DB, u, ora);
    if (!ultima || ultima.k + 1 !== b.k || !(ultima.prossimi || []).includes(b.f)) return json({ errore: "fronte non tra quelli proposti" }, 400);
    await DB.prepare("INSERT INTO diretta_voti (k, id, f, creato) VALUES (?, ?, ?, ?) ON CONFLICT (k, id) DO UPDATE SET f = excluded.f, creato = excluded.creato").bind(b.k, b.id, b.f, ora).run();
    const { results: vv } = await DB.prepare("SELECT f, COUNT(*) AS n FROM diretta_voti WHERE k = ? GROUP BY f").bind(b.k).all();
    return json({ ok: true, conta: Object.fromEntries((vv || []).map((v) => [v.f, v.n])) });
  }
  if (request.method === "POST" && via === "diretta/sostegno") {
    const b = await corpo(request);
    const lato = b && (b.lato === "a" || b.lato === "d") ? b.lato : null;
    if (!b || !ID_RE.test(String(b.id || "")) || !lato || typeof b.f !== "string") return json({ errore: "richiesta non valida" }, 400);
    const F = (u && u.diretta && u.diretta.fronti) || [];
    if (!F.some((f) => f.k === b.f) || u.stagioneFinita) return json({ errore: "fronte non attivo" }, 400);
    const g = await giocatore(ctx, b.id, false);
    if (!g) return json({ errore: "profilo sconosciuto" }, 400);
    const c = await DB.prepare("SELECT COUNT(*) AS c FROM diretta_sostegni WHERE f = ? AND lato = ? AND k IS NULL").bind(b.f, lato).first();
    if (c.c >= DIR.P.SOSTEGNO_MAX) return json({ errore: "su questo lato del fronte ci sono già " + DIR.P.SOSTEGNO_MAX + " sostegni in attesa" }, 400);
    const mio = await DB.prepare("SELECT COUNT(*) AS c FROM diretta_sostegni WHERE id = ? AND k IS NULL").bind(b.id).first();
    if (mio.c >= 2) return json({ errore: "hai già 2 sostegni in attesa: aspetta lo scontro" }, 400);
    const costo = DIR.P.SOSTEGNO_COSTO;
    const pay = await DB.prepare("UPDATE giocatori SET punti = punti - ? WHERE id = ? AND punti >= ?").bind(costo, b.id, costo).run();
    if (!pay.meta || !pay.meta.changes) return json({ errore: "punti insufficienti" }, 400);
    const r = await DB.prepare("INSERT INTO diretta_sostegni (id, f, lato, punti, creato) VALUES (?, ?, ?, ?, ?)").bind(b.id, b.f, lato, costo, ora).run();
    return json({ ok: true, n: r.meta.last_row_id, punti: g.punti - costo, dal: DIR.slotDi(ora) + 1 });
  }
  return json({ errore: "non trovato" }, 404);
}


// ---------- proposte con più invitati (coalizione, patto difensivo, unione; Andrea 23/11) ----------
// Una conferma, un addebito, inviti tutti insieme. "chiave" scelta dal browser: ripetere la richiesta dopo un errore di rete
// non crea una seconda proposta né un secondo addebito. Le risposte arrivano col turno (ultimo.json → proposte).
let propostePronte = false;
async function schemaProposte(DB) {
  if (propostePronte) return;
  await DB.batch([
    DB.prepare("CREATE TABLE IF NOT EXISTS proposte (n INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL, chiave TEXT NOT NULL UNIQUE, tipo TEXT NOT NULL, da TEXT NOT NULL, invitati TEXT NOT NULL, costo INTEGER NOT NULL, stato TEXT NOT NULL, ep TEXT NOT NULL, creato TEXT NOT NULL, applicata INTEGER NOT NULL DEFAULT 0)"),
    DB.prepare("CREATE INDEX IF NOT EXISTS proposte_stato ON proposte (stato)"),
  ]);
  propostePronte = true;
}
// risposte del turno appena pubblicato: una volta sola (stato 'attesa' → 'partita'/'fallita'); se nessuno accetta, metà punti resi
async function segnaProposte(DB, u) {
  for (const x of (u && Array.isArray(u.proposte) ? u.proposte : []).slice(0, 40)) {
    if (!x || !Number.isInteger(x.n) || !["partita", "fallita"].includes(x.stato)) continue;
    // proposta con risposte rapide gia' date: il turno l'ha solo applicata (eventuali membri scartati dal motore)
    const giaR = await DB.prepare("UPDATE proposte SET applicata = 1, invitati = ? WHERE n = ? AND stato <> 'attesa' AND applicata = 0").bind(JSON.stringify(x.invitati || []), x.n).run();
    if (giaR.meta && giaR.meta.changes) continue;
    const r = await DB.prepare("UPDATE proposte SET stato = ?, invitati = ?, applicata = 1 WHERE n = ? AND stato = 'attesa'").bind(x.stato, JSON.stringify(x.invitati || []), x.n).run();
    if (r.meta && r.meta.changes && x.stato === "fallita") {
      const p = await DB.prepare("SELECT id, costo FROM proposte WHERE n = ?").bind(x.n).first();
      if (p) await DB.prepare("UPDATE giocatori SET punti = punti + ? WHERE id = ?").bind(Math.floor(p.costo / 2), p.id).run();
    }
    if (r.meta && r.meta.changes && x.stato === "partita") {
      const p = await DB.prepare("SELECT id FROM proposte WHERE n = ?").bind(x.n).first();
      if (p) await influenza(DB, p.id, INFL.ESEGUITO);
    }
  }
}
// risposte rapide: allo scontro della diretta dopo la conferma (~15 s), una volta sola; nessun si' = meta' punti resi
async function rispondiProposte(DB, u) {
  if (!u || !u.dip) return;
  const ora = Date.now();
  const { results } = await DB.prepare("SELECT n, id, tipo, da, invitati, costo, creato FROM proposte WHERE stato = 'attesa' AND substr(ep,1,3) = ? ORDER BY n LIMIT 10").bind(stagioneLive(u)).all();
  let mappa;
  for (const x of results || []) {
    const partenza = DIR.slotDi(Date.parse(x.creato));
    const risposta = x.tipo === "alleanza" ? DIR.prossimoK(partenza, mondoDiretta(u)) : partenza + 1;
    if (!PROP.RAPIDE.includes(x.tipo) || risposta > DIR.slotDi(ora)) continue;
    await rispondiUna(DB, u, x, x.tipo === "alleanza" ? (mappa ||= await mappaAlleanze(DB, u)) : null);
  }
}
// una proposta: risposte dei governi con la regola del motore (server/proposte.js, risposteRapide)
async function rispondiUna(DB, u, x, mappa) {
  const vicini = x.tipo === "alleanza" ? confinantiAlleanza(u, mappa, x.da) : null;
  const risposte = PROP.risposteRapide(u.dip, { n: x.n, tipo: x.tipo, da: x.da, vicini, invitati: JSON.parse(x.invitati).map((y) => y.o) });
  const stato = risposte.some((y) => y.stato === "si") ? "partita" : "fallita";
  const r = await DB.prepare("UPDATE proposte SET stato = ?, invitati = ? WHERE n = ? AND stato = 'attesa'").bind(stato, JSON.stringify(risposte), x.n).run();
  if (r.meta && r.meta.changes && stato === "fallita") await DB.prepare("UPDATE giocatori SET punti = punti + ? WHERE id = ?").bind(Math.floor(x.costo / 2), x.id).run();
  if (r.meta && r.meta.changes && stato === "partita") await influenza(DB, x.id, INFL.ESEGUITO);
}
const vistaProposta = (x) => ({ n: x.n, tipo: x.tipo, da: x.da, invitati: JSON.parse(x.invitati), stato: x.stato, creato: x.creato });
async function mappaAlleanze(DB, u) {
  if (!u?.diretta?.adj) return u?.mappa;
  const ultima = await DB.prepare("SELECT riga FROM diretta ORDER BY k DESC LIMIT 1").first();
  const riga = ultima ? JSON.parse(ultima.riga) : null;
  return riga?.turno === u.id ? { ...u.mappa, ...riga.presi } : u.mappa;
}

function confinantiAlleanza(u, mappa, da) {
  if (!u.diretta?.adj) return u.dip.o[da]?.v || [];
  const confinanti = new Set();
  for (const [t, o] of Object.entries(mappa)) {
    if (o !== da) continue;
    for (const q of u.diretta.adj[t] || []) if (mappa[q] != null && mappa[q] !== da) confinanti.add(mappa[q]);
  }
  return [...confinanti];
}

async function opzioniAlleanza(DB, u, da, mappa) {
  const d = u.dip?.o?.[da], alleati = new Set(d?.a || []);
  const { results } = await DB.prepare(`SELECT tipo, da, invitati FROM proposte
    WHERE tipo IN ('alleanza','interrompi') AND stato = 'partita' AND applicata = 0 AND substr(ep,1,3) = ?
    ORDER BY n`).bind(stagioneLive(u)).all();
  for (const r of results || []) {
    for (const { o, stato } of JSON.parse(r.invitati)) {
      if (stato !== "si" || (r.da !== da && o !== da)) continue;
      const altro = r.da === da ? o : r.da;
      if (r.tipo === "interrompi") alleati.delete(altro);
      else alleati.add(altro);
    }
  }
  return { alleati: [...alleati], vicini: confinantiAlleanza(u, mappa, da).filter((o) => !alleati.has(o)) };
}
async function proposte(ctx, via, DB, url) {
  const { request } = ctx;
  await schemaProposte(DB);
  const u = await ultimo(ctx);
  if (u?.diretta?.adj) await schemaDiretta(DB);
  await segnaProposte(DB, u);
  await rispondiProposte(DB, u);
  if (request.method === "GET" && via === "proposte/coda") {
    // in attesa (unioni: rispondono i governi nel motore) e gia' risposte ma non ancora applicate (risposte rapide)
    const { results } = await DB.prepare("SELECT n, tipo, da, invitati, stato FROM proposte WHERE substr(ep,1,3) = ? AND (stato = 'attesa' OR (stato = 'partita' AND applicata = 0)) ORDER BY n LIMIT 20").bind(stagioneLive(u)).all();
    return json({ coda: (results || []).map((x) => { const inv = JSON.parse(x.invitati); return { n: x.n, tipo: x.tipo, da: x.da, invitati: inv.map((y) => y.o), ...(x.stato === "partita" ? { risposte: inv } : {}) }; }) });
  }
  if (request.method === "GET" && via === "proposte/vicini") {
    const da = url.searchParams.get("o"), paese = u?.dip?.o?.[da];
    if (!paese || u.stagioneFinita) return json({ errore: "paese non disponibile" }, 400);
    return json(await opzioniAlleanza(DB, u, da, await mappaAlleanze(DB, u)));
  }
  if (request.method === "GET" && via === "proposte") {
    const id = url.searchParams.get("id") || "";
    const q = ID_RE.test(id) ? DB.prepare("SELECT * FROM proposte WHERE id = ? ORDER BY n DESC LIMIT 10").bind(id) : DB.prepare("SELECT * FROM proposte ORDER BY n DESC LIMIT 10");
    const { results } = await q.all();
    return json({ proposte: (results || []).map(vistaProposta) });
  }
  if (request.method === "POST" && via === "proposta") {
    const b = await corpo(request);
    const T = b?.tipo === "alleanza" || b?.tipo === "interrompi" ? PROP.TIPI[b.tipo] : null;
    if (!b || !ID_RE.test(String(b.id || "")) || !T || !/^[A-Za-z0-9_-]{8,40}$/.test(String(b.chiave || ""))) return json({ errore: "richiesta non valida" }, 400);
    const gia = await DB.prepare("SELECT * FROM proposte WHERE chiave = ?").bind(String(b.chiave)).first();
    if (gia) return gia.id === b.id ? json({ ok: true, proposta: vistaProposta(gia), ripetuta: true }) : json({ errore: "richiesta non valida" }, 400);
    if (!u || !u.mappa || u.stagioneFinita) return json({ errore: "turno non disponibile" }, 400);
    // si toccano territori: valgono gli imperi che li possiedono adesso
    const TERR = /^[A-Za-z0-9_-]{1,12}$/;
    if (!TERR.test(String(b.da || "")) || !Array.isArray(b.invitati)) return json({ errore: "richiesta non valida" }, 400);
    const mappa = await mappaAlleanze(DB, u), da = mappa[b.da];
    const inv = [...new Set(b.invitati.filter((t) => TERR.test(String(t))).map((t) => mappa[t]).filter((o) => o != null && o !== da))];
    if (da == null || inv.length < T.min || inv.length > T.max) return json({ errore: `da ${T.min} a ${T.max} paesi invitati, diversi da chi propone` }, 400);
    const g = await giocatore(ctx, b.id, false);
    if (!g) return json({ errore: "profilo sconosciuto" }, 400);
    const opzioni = await opzioniAlleanza(DB, u, da, mappa);
    const rompe = b.tipo === "interrompi";
    if (!inv.every((o) => (rompe ? opzioni.alleati : opzioni.vicini).includes(o)))
      return json({ errore: "alleanza o confine non disponibile" }, 409);
    const fermo = await inAttesa(DB, b.id, u, b.tipo);
    if (fermo) return fermo;
    const c = PROP.costo(b.tipo, inv.length), data = new Date(Date.now()).toISOString();
    const invitati = JSON.stringify(inv.map((o) => ({ o, stato: rompe ? "si" : "attesa" })));
    const [r] = await DB.batch([
      DB.prepare(`INSERT OR IGNORE INTO proposte (id, chiave, tipo, da, invitati, costo, stato, ep, creato)
        SELECT ?,?,?,?,?,?,?,?,? FROM giocatori WHERE id = ? AND punti >= ?
        AND (SELECT COUNT(*) FROM proposte WHERE id = ? AND stato = 'attesa' AND substr(ep,1,3) = ?) < 2
        AND (? = 0 OR NOT EXISTS (SELECT 1 FROM proposte WHERE tipo = 'interrompi' AND substr(ep,1,3) = ?
          AND applicata = 0 AND ((da = ? AND json_extract(invitati,'$[0].o') = ?) OR
          (da = ? AND json_extract(invitati,'$[0].o') = ?))))`)
        .bind(b.id, b.chiave, b.tipo, da, invitati, c, rompe ? "partita" : "attesa", u.id, data,
          b.id, c, b.id, stagioneLive(u), Number(rompe), stagioneLive(u), da, inv[0], inv[0], da),
      DB.prepare("UPDATE giocatori SET punti = punti - ? WHERE id = ? AND changes() = 1").bind(c, b.id),
    ]);
    if (!r.meta?.changes) {
      const x = await DB.prepare("SELECT * FROM proposte WHERE chiave = ?").bind(b.chiave).first();
      return x?.id === b.id ? json({ ok: true, proposta: vistaProposta(x), ripetuta: true }) :
        json({ errore: "saldo, alleanza o coda non disponibile" }, 409);
    }
    let x = await DB.prepare("SELECT * FROM proposte WHERE n = ?").bind(r.meta.last_row_id).first();
    // Andrea 05/12: la risposta all'alleanza subito, non alla battaglia dopo (stessa regola, stesso esito ripetibile)
    if (b.tipo === "alleanza" && u.dip && x?.stato === "attesa") {
      await rispondiUna(DB, u, x, mappa);
      x = await DB.prepare("SELECT * FROM proposte WHERE n = ?").bind(x.n).first();
    }
    const saldo = await DB.prepare("SELECT punti FROM giocatori WHERE id = ?").bind(b.id).first();
    return json({ ok: true, punti: saldo ? saldo.punti : g.punti - c, proposta: vistaProposta(x) });
  }
  return json({ errore: "non trovato" }, 404);
}

export async function onRequest(ctx) {
  const { request, env, params } = ctx;
  if (!env.DB) return json({ errore: "archivio non ancora collegato" }, 503);
  const via = (params.path || []).join("/"), url = new URL(request.url), DB = env.DB;
  try {
    await schema(DB);
    if (via.startsWith("potenza/")) return await PARTITE.http(ctx, via.slice("potenza/".length), { json, giocatore });
    if (via === "diretta" || via.startsWith("diretta/")) return await diretta(ctx, via, DB, url);
    if (via === "proposta" || via === "proposte" || via.startsWith("proposte/")) return await proposte(ctx, via, DB, url);
    if (via === "lanci" || via.startsWith("lanci/")) {
      if (request.method === "POST" && via === "lanci") await schemaDiretta(DB);
      return await LANCI.http(ctx, via, { ultimo, corpo, json, giocatore, INT, PREMIO_RINFORZO, INFL, inAttesa });
    }
    if (request.method === "POST" && via === "presenza") {
      const b = await corpo(request), ora = Date.now();
      if (!b || !ID_RE.test(String(b.id || ""))) return json({ errore: "codice non valido" }, 400);
      const totale = await DB.prepare(`INSERT INTO presenza (id, giorno, finestra, blocchi)
        SELECT id, ?, ?, 1 FROM giocatori WHERE id = ?
        ON CONFLICT (id) DO UPDATE SET giorno = excluded.giorno, finestra = excluded.finestra,
          blocchi = CASE WHEN presenza.giorno = excluded.giorno THEN presenza.blocchi + 1 ELSE 1 END
        WHERE excluded.finestra > presenza.finestra
        AND (presenza.giorno <> excluded.giorno OR presenza.blocchi < ?)
        RETURNING blocchi`).bind(oggi(ora - 1), Math.floor((ora - 1) / PRESENZA.BLOCCO), b.id, PRESENZA.MAX_BLOCCHI).first();
      return json({ ok: true, premio: totale?.blocchi % PRESENZA.SCATTO === 0 ? PRESENZA.PREMIO : 0 });
    }
    if (request.method === "GET" && via === "scommesse") {
      const u = await ultimo(ctx);
      const totali = (await totaliScommesse(DB, u)).filter(({ o }) => Object.hasOwn(u?.quote || {}, o));
      totali.sort((a, b) => b.p - a.p || a.o.localeCompare(b.o));
      return json({ stagione: u?.stagione ?? null, paesi: totali.slice(0, 6) });
    }
    if (request.method === "GET" && via === "coda") {
      const u = await ultimo(ctx);
      await segnaEseguiti(DB, u);
      await registraDifese(DB, u?.esitiDifeseTurno || []);
      // con il nome di chi agisce: le reazioni dei paesi lo citano (Andrea 23/11)
      const { results } = await DB.prepare("SELECT i.n, i.tipo, i.a, i.b, i.c, i.piano, i.volo, i.missione, i.monete, i.k, i.oa, i.id, g.nome FROM interventi i LEFT JOIN giocatori g ON g.id = i.id WHERE i.stato = 'coda' ORDER BY (i.volo IS NULL), (i.piano IS NULL), i.n LIMIT 40").all();
      // totali puntati per paese nella stagione in corso: rafforzano il paese (Andrea 01/12)
      const tot = await totaliScommesse(DB, u);
      return json({ coda: results.map((x) => (x.piano == null ? { n: x.n, tipo: x.tipo, a: x.a, b: x.b, ...(x.c ? { c: x.c } : {}), ...(x.missione ? { missione: true } : {}), ...(x.monete ? { monete: x.monete } : {}), ...(x.k != null ? { k: x.k, oa: x.oa } : {}), nome: nomeDi(x.id, x.nome), ...(x.volo ? { volo: JSON.parse(x.volo) } : {}) } : { n: x.n, tipo: x.tipo, a: x.a, b: x.b, piano: x.piano })),
        scommesse: Object.fromEntries(tot.map((x) => [x.o, x.p])) });
    }
    if (request.method === "GET" && via === "classifica") {
      const { results } = await DB.prepare("SELECT id, nome, punti, giuste, influenza, xp FROM giocatori ORDER BY influenza DESC, punti DESC LIMIT 20").all();
      return json({ classifica: results.map((r) => { const l = XP.LIV.livello(r.xp); return { nome: nomeDi(r.id, r.nome), punti: r.punti, giuste: r.giuste, influenza: r.influenza || 0, livello: l, cornice: l >= 9 }; }) });
    }
    if (request.method === "GET" && via === "io") {
      const id = url.searchParams.get("id") || "";
      if (!ID_RE.test(id)) return json({ errore: "codice non valido" }, 400);
      const crea = url.searchParams.get("crea") !== "0";
      const g = await giocatore(ctx, id, crea);
      if (!g) return crea ? json({ errore: "troppi codici nuovi da questa rete oggi" }, 429) : json({ errore: "codice sconosciuto" }, 404);
      // bonus del giorno: una volta per giorno italiano (il primo giorno vale il benvenuto)
      const bonus = await DB.prepare("UPDATE giocatori SET punti = punti + ?, giorno = ? WHERE id = ? AND (giorno IS NULL OR giorno <> ?)").bind(GIORNALIERO, oggi(), id, oggi()).run();
      const presi = bonus.meta && bonus.meta.changes ? GIORNALIERO : 0;
      await XP.giorno(DB, id);
      const u = await ultimo(ctx);
      await segnaEseguiti(DB, u);
      const esito = await valuta(ctx, g, u);
      // esito della scommessa: appena chiusa (con il vincitore) oppure l'ultima chiusa, finché non riparte la stagione dopo
      let scEsito = await chiudiScommessa(ctx, g, u);
      if (!scEsito && u) {
        const v = await DB.prepare("SELECT stagione, n, posta, quota, esito FROM scommesse WHERE id = ? AND esito IS NOT NULL AND stagione >= ? ORDER BY stagione DESC LIMIT 1").bind(id, u.stagioneFinita ? u.stagione : u.stagione - 1).first();
        if (v) scEsito = { stagione: v.stagione, n: v.n, posta: v.posta, quota: v.quota, vinta: v.esito > 0, punti: v.esito };
      }
      const adoz = await adozione(DB, await giocatore(ctx, id, false), u);
      const me = await giocatore(ctx, id, false);
      const att = u ? await DB.prepare("SELECT o, n FROM pronostici WHERE id = ? AND ep = ?").bind(id, u.id).first() : null;
      const { results: miei } = await DB.prepare("SELECT n, tipo, a, b, c, stato, esito, creato, json_extract(volo, '$.id') AS volo FROM interventi WHERE id = ? ORDER BY n DESC LIMIT 5").bind(id).all();
      const coda = await DB.prepare("SELECT COUNT(*) AS c FROM interventi WHERE stato = 'coda'").first();
      const sc = u ? await DB.prepare("SELECT o, f, n, posta, quota, stagione FROM scommesse WHERE id = ? AND stagione = ? AND esito IS NULL").bind(id, u.stagione).first() : null;
      const sopra = await DB.prepare("SELECT COUNT(*) AS c FROM giocatori WHERE influenza > ? OR (influenza = ? AND punti > ?)").bind(me.influenza || 0, me.influenza || 0, me.punti).first();
      const tutti = await DB.prepare("SELECT COUNT(*) AS c FROM giocatori").first();
      const quando = quandoDi(u);
      const giornoPresenza = oggi();
      const [{ results: attacchi }, lanci, presenza] = await Promise.all([
        DB.prepare(`SELECT x.n, x.tipo, x.a, x.da, x.impatto, x.att, x.dif, x.stato, x.creato, r.punti AS rimborso
          FROM attacchi x LEFT JOIN rimborsi_attacchi r ON r.n = x.n WHERE x.id = ? ORDER BY x.n DESC LIMIT 5`).bind(id).all(),
        LANCI.storico(DB, id),
        DB.prepare("SELECT blocchi FROM presenza WHERE id = ? AND giorno = ?").bind(id, giornoPresenza).first(),
      ]);
      const azioni = [...attacchi.map((x) => ({ n: x.n, tipo: x.tipo, a: x.a, da: x.da, stato: x.stato, creato: x.creato,
        quando: x.stato === "attivo" ? quando(x.impatto) : null, att: x.att, dif: x.dif + (INT.ATTACCHI[x.tipo]?.base || 0),
        rimborso: x.rimborso || 0 })), ...lanci].sort((a, b) => b.creato.localeCompare(a.creato)).slice(0, 5);
      const esperienza = await XP.vista(DB, me);
      return json({ nome: nomeDi(id, me.nome), scelto: !!me.nome, punti: me.punti, influenza: me.influenza || 0, esperienza, bonus: presi, giornaliero: GIORNALIERO, posto: sopra.c + 1, giocatori: tutti.c,
        giuste: me.giuste, serie: me.serie, ep: u && u.id, attesa: att, esito, interventi: miei, coda: coda.c, max: INT.MAX_EPISODIO, tipi: INT.TIPI,
        azioni, timeout: u?.live && !u.stagioneFinita ? await timeoutGiocatore(DB, id, u) : null,
        presenza: { punti: PRESENZA.PREMIO, minuti: PRESENZA.BLOCCO * PRESENZA.SCATTO / 60000,
          max: PRESENZA.MAX_BLOCCHI / PRESENZA.SCATTO * PRESENZA.PREMIO, giorno: giornoPresenza,
          guadagnati: Math.floor((presenza?.blocchi || 0) / PRESENZA.SCATTO) * PRESENZA.PREMIO },
        adozione: adoz, scommessa: sc, scommessaEsito: scEsito, posta: [POSTA_MIN, POSTA_MAX], visto: leggiVisto(me.visto), pin: !!me.pin, google: !!me.google, googleAttivo: googleAttivo(env) });
    }
    if (request.method === "POST" && via === "nome") {
      const b = await corpo(request);
      if (!b || !ID_RE.test(String(b.id || ""))) return json({ errore: "richiesta non valida" }, 400);
      const g = await giocatore(ctx, b.id, false);
      if (!g) return json({ errore: "codice sconosciuto" }, 400);
      const c = controllaNome(b.nome);
      if (c.errore) return json({ errore: c.errore }, 400);
      const preso = await DB.prepare("SELECT id FROM giocatori WHERE lower(nome) = lower(?) AND id <> ?").bind(c.nome, b.id).first();
      if (preso) return json({ errore: "nome già preso da un altro spettatore" }, 409);
      try { await DB.prepare("UPDATE giocatori SET nome = ? WHERE id = ?").bind(c.nome, b.id).run(); }
      catch (e) { return json({ errore: "nome già preso da un altro spettatore" }, 409); }
      return json({ ok: true, nome: c.nome });
    }
    // Entra con Google, andata: dal sito (id del profilo di questo browser) a Google
    if (request.method === "GET" && via === "google") {
      if (!googleAttivo(env)) return torna(request.url, { google: "spento" });
      const id = url.searchParams.get("id") || "";
      if (!ID_RE.test(id)) return torna(request.url, { google: "errore" });
      await DB.prepare("DELETE FROM oauth WHERE creato < ?").bind(Date.now() - 10 * 60000).run();
      const state = esa(crypto.getRandomValues(new Uint8Array(24)));
      await DB.prepare("INSERT INTO oauth (k, id, tipo, creato) VALUES (?, ?, 'state', ?)").bind(state, id, Date.now()).run();
      const q = new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, redirect_uri: new URL("/api/google/back", request.url).toString(), response_type: "code", scope: "openid", state, prompt: "select_account" });
      return Response.redirect(GOOGLE_AUTH + "?" + q.toString(), 302);
    }
    // ritorno da Google: se l'account è già legato a un profilo si passa a quello (biglietto da ritirare), altrimenti si lega
    // al profilo di questo browser
    if (request.method === "GET" && via === "google/back") {
      if (!googleAttivo(env)) return torna(request.url, { google: "spento" });
      const state = url.searchParams.get("state") || "", code = url.searchParams.get("code") || "";
      const st = await DB.prepare("SELECT id, creato FROM oauth WHERE k = ? AND tipo = 'state'").bind(state).first();
      if (st) await DB.prepare("DELETE FROM oauth WHERE k = ?").bind(state).run();
      if (!st || Date.now() - st.creato > 10 * 60000 || !code) return torna(request.url, { google: "annullato" });
      const r = await fetch(GOOGLE_TOKEN, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: new URL("/api/google/back", request.url).toString(), grant_type: "authorization_code" }) });
      const t = await r.json().catch(() => null);
      if (!r.ok || !t || !t.id_token) return torna(request.url, { google: "errore" });
      // token ricevuto direttamente da Google (TLS + segreto): basta controllare destinatario, emittente e scadenza
      let pl = null;
      try { pl = JSON.parse(atob(t.id_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); } catch (e) { pl = null; }
      if (!pl || pl.aud !== env.GOOGLE_CLIENT_ID || !["accounts.google.com", "https://accounts.google.com"].includes(pl.iss) || !(pl.exp * 1000 > Date.now()) || !pl.sub) return torna(request.url, { google: "errore" });
      const imp = await sha("google:" + pl.sub);
      const gia = await DB.prepare("SELECT id FROM giocatori WHERE google = ?").bind(imp).first();
      if (gia && gia.id !== st.id) {
        const k = esa(crypto.getRandomValues(new Uint8Array(24)));
        await DB.prepare("INSERT INTO oauth (k, id, tipo, creato) VALUES (?, ?, 'ritiro', ?)").bind(k, gia.id, Date.now()).run();
        return torna(request.url, { google: "entra", t: k });
      }
      if (!gia) {
        const g = await giocatore(ctx, st.id, false);
        if (!g) return torna(request.url, { google: "errore" });
        if (g.google && g.google !== imp) return torna(request.url, { google: "altro" }); // profilo già legato a un altro account
        await DB.prepare("UPDATE giocatori SET google = ? WHERE id = ?").bind(imp, st.id).run();
      }
      return torna(request.url, { google: "ok" });
    }
    // biglietto di ritorno: dà il codice del profilo legato all'account Google (una volta, entro 10 minuti)
    if (request.method === "POST" && via === "google/ritira") {
      const b = await corpo(request), k = String((b && b.t) || "");
      if (!/^[0-9a-f]{48}$/.test(k)) return json({ errore: "biglietto non valido" }, 400);
      const x = await DB.prepare("SELECT id, creato FROM oauth WHERE k = ? AND tipo = 'ritiro'").bind(k).first();
      if (x) await DB.prepare("DELETE FROM oauth WHERE k = ?").bind(k).run();
      if (!x || Date.now() - x.creato > 10 * 60000) return json({ errore: "biglietto scaduto: riprova" }, 400);
      return json({ ok: true, id: x.id });
    }
    // nome + PIN del profilo di questo dispositivo (prima volta, o cambio: serve il PIN attuale)
    if (request.method === "POST" && via === "profilo") {
      const b = await corpo(request);
      if (!b || !ID_RE.test(String(b.id || ""))) return json({ errore: "richiesta non valida" }, 400);
      const g = await giocatore(ctx, b.id, false);
      if (!g) return json({ errore: "codice sconosciuto" }, 404);
      const c = controllaNome(b.nome);
      if (c.errore) return json({ errore: c.errore }, 400);
      if (!PIN_RE.test(String(b.pin || ""))) return json({ errore: "il PIN va da 4 a 6 cifre" }, 400);
      if (g.pin) {
        const m = bloccato(g);
        if (m) return json({ errore: `troppi tentativi: riprova tra ${m} minuti` }, 429);
        if (!(await pinGiusto(g.pin, b.vecchio))) { await erroriPin(DB, g); return json({ errore: "PIN attuale sbagliato" }, 403); }
      }
      const preso = await DB.prepare("SELECT id FROM giocatori WHERE lower(nome) = lower(?) AND id <> ?").bind(c.nome, b.id).first();
      if (preso) return json({ errore: "nome già preso da un altro spettatore" }, 409);
      try { await DB.prepare("UPDATE giocatori SET nome = ?, pin = ?, errori = 0, blocco = NULL WHERE id = ?").bind(c.nome, await nuovoPin(String(b.pin)), b.id).run(); }
      catch (e) { return json({ errore: "nome già preso da un altro spettatore" }, 409); }
      return json({ ok: true, nome: c.nome });
    }
    // entra da un altro dispositivo con nome e PIN: restituisce il codice del profilo (il browser lo salva)
    if (request.method === "POST" && via === "accedi") {
      const b = await corpo(request);
      const nome = String((b && b.nome) || "").normalize("NFC").trim().replace(/\s+/g, " "), pin = String((b && b.pin) || "");
      if (!nome || nome.length > 40 || !PIN_RE.test(pin)) return json({ errore: "nome o PIN sbagliati" }, 400);
      const ip = await sha((request.headers.get("CF-Connecting-IP") || "?") + "accedi");
      const acc = await DB.prepare("SELECT n FROM accessi WHERE ip = ? AND giorno = ?").bind(ip, oggi()).first();
      if (acc && acc.n >= ACCESSI_IP) return json({ errore: "troppi tentativi da questa rete: riprova domani" }, 429);
      const sbagliato = async () => { await DB.prepare("INSERT INTO accessi (ip, giorno, n) VALUES (?, ?, 1) ON CONFLICT (ip, giorno) DO UPDATE SET n = n + 1").bind(ip, oggi()).run(); return json({ errore: "nome o PIN sbagliati" }, 403); };
      const g = await DB.prepare("SELECT * FROM giocatori WHERE lower(nome) = lower(?) AND pin IS NOT NULL").bind(nome).first();
      if (!g) return sbagliato();
      const m = bloccato(g);
      if (m) return json({ errore: `troppi tentativi su questo profilo: riprova tra ${m} minuti` }, 429);
      if (!(await pinGiusto(g.pin, pin))) { await erroriPin(DB, g); return sbagliato(); }
      if (g.errori) await DB.prepare("UPDATE giocatori SET errori = 0 WHERE id = ?").bind(g.id).run();
      return json({ ok: true, id: g.id, nome: g.nome });
    }
    // segno di "Mentre eri via" (Andrea 18/11: legato al profilo, non al browser): stagione e anno del mondo visti per ultimi.
    // Va solo in avanti, così un dispositivo rimasto indietro non lo riporta indietro.
    if (request.method === "POST" && via === "visto") {
      const b = await corpo(request);
      if (!b || !ID_RE.test(String(b.id || ""))) return json({ errore: "richiesta non valida" }, 400);
      const sg = Number(b.s), r = Number(b.r);
      if (!Number.isInteger(sg) || !Number.isInteger(r) || sg < 1 || sg > 9999 || r < 0 || r > 100000) return json({ errore: "valori non validi" }, 400);
      const g = await giocatore(ctx, b.id, false);
      if (!g) return json({ errore: "codice sconosciuto" }, 404);
      const v = leggiVisto(g.visto), u = await ultimo(ctx);
      const vale = (x) => !!(x && u && x.s === u.stagione); // segno della stagione in corso
      if (u && sg !== u.stagione) return json({ ok: true, visto: v }); // stagione vecchia: non conta
      if (vale(v) && v.r >= r) return json({ ok: true, visto: v });
      await DB.prepare("UPDATE giocatori SET visto = ? WHERE id = ?").bind(JSON.stringify({ s: sg, r }), b.id).run();
      return json({ ok: true, visto: { s: sg, r } });
    }
    if (request.method === "POST" && via === "scommessa") {
      const b = await corpo(request);
      if (!b || !ID_RE.test(String(b.id || ""))) return json({ errore: "richiesta non valida" }, 400);
      const g = await giocatore(ctx, b.id, false), u = await ultimo(ctx);
      if (!g || !u) return json({ errore: "giocatore o episodio sconosciuto" }, 400);
      if (u.stagioneFinita || !u.quote) return json({ errore: "stagione finita: le scommesse riaprono con la prossima" }, 400);
      const o = String(b.o || ""), Q = Object.prototype.hasOwnProperty.call(u.quote, o) ? u.quote[o] : null;
      if (!/^[A-Za-z0-9_-]{1,12}$/.test(o) || !Q) return json({ errore: "impero non valido" }, 400);
      const posta = Number(b.posta);
      if (!Number.isInteger(posta) || posta < POSTA_MIN || posta > POSTA_MAX) return json({ errore: `la posta va da ${POSTA_MIN} a ${POSTA_MAX} punti` }, 400);
      const gia = await DB.prepare("SELECT 1 FROM scommesse WHERE id = ? AND stagione = ?").bind(b.id, u.stagione).first();
      if (gia) return json({ errore: "hai già scommesso su questa stagione" }, 400);
      const pay = await DB.prepare("UPDATE giocatori SET punti = punti - ? WHERE id = ? AND punti >= ?").bind(posta, b.id, posta).run();
      if (!pay.meta || !pay.meta.changes) return json({ errore: "punti insufficienti" }, 400);
      const ins = await DB.prepare("INSERT OR IGNORE INTO scommesse (id, stagione, o, f, n, posta, quota, ep) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(b.id, u.stagione, o, String(Q.f || "").slice(0, 12), String(Q.n || "").slice(0, 120), posta, Number(Q.q) || 1.1, u.id).run();
      if (!ins.meta || !ins.meta.changes) { await DB.prepare("UPDATE giocatori SET punti = punti + ? WHERE id = ?").bind(posta, b.id).run(); return json({ errore: "hai già scommesso su questa stagione" }, 400); }
      return json({ ok: true, punti: g.punti - posta, quota: Q.q });
    }
    if (request.method === "POST" && (via === "pronostico" || via === "intervento")) {
      const b = await corpo(request);
      if (!b || !ID_RE.test(String(b.id || ""))) return json({ errore: "richiesta non valida" }, 400);
      const g = await giocatore(ctx, b.id, false), u = await ultimo(ctx);
      if (!g || !u) return json({ errore: "giocatore o episodio sconosciuto" }, 400);
      if (via === "pronostico") {
        if (b.ep && b.ep !== u.id) return json({ errore: "è iniziato un nuovo turno, aggiorna i candidati" }, 409);
        if (!/^[A-Za-z0-9_-]{1,12}$/.test(String(b.o || ""))) return json({ errore: "impero non valido" }, 400);
        const candidati = INT.candidatiPronostico(u), scelto = candidati.find((x) => x.o === b.o);
        if (!scelto) return json({ errore: "scegli uno dei candidati del turno" }, 400);
        await DB.prepare("INSERT INTO pronostici (id, ep, o, n, candidati) VALUES (?, ?, ?, ?, ?) ON CONFLICT (id, ep) DO UPDATE SET o = excluded.o, n = excluded.n, candidati = excluded.candidati WHERE esito IS NULL")
          .bind(b.id, u.id, scelto.o, scelto.n, JSON.stringify(candidati.map((x) => x.o))).run();
        return json({ ok: true });
      }
      if (["incidente", "negoziati", "mediazione", "alleanza", "opposizione", "ricostruzione", "missile", "scudo"].includes(b.tipo))
        return json({ errore: "azione non disponibile" }, 400);
      const T = Object.hasOwn(INT.TIPI, b.tipo) ? INT.TIPI[b.tipo] : null, terr = /^[A-Za-z0-9_-]{1,12}$/;
      if (b.missione === true) {
        const o = g.paese && u.mappa?.[g.paese], a = o && u.confini?.[o];
        if (b.tipo !== "sostegno" || !u.live || u.stagioneFinita || !a || b.a !== a || u.mappa[a] !== o)
          return json({ errore: "il confine non è più disponibile", codice: "confine" }, 400);
        const giorno = oggi();
        const [esito] = await DB.batch([
          DB.prepare(`INSERT INTO interventi (id, ep, tipo, a, b, stato, creato, missione)
            SELECT ?, ?, 'sostegno', ?, ?, 'coda', ?, ? FROM giocatori WHERE id = ? AND punti >= ?
            AND NOT EXISTS (SELECT 1 FROM interventi WHERE id = ? AND missione IS NOT NULL
              AND (missione = ? OR (missione_esito IS NULL AND stato <> 'scartato')))
            AND (SELECT COUNT(*) FROM interventi WHERE id = ? AND stato = 'coda' AND piano IS NULL) < ?
            AND (SELECT COUNT(*) FROM interventi WHERE stato = 'coda') < ?`)
            .bind(b.id, u.id, a, o, new Date().toISOString(), giorno, b.id, T.costo,
              b.id, giorno, b.id, INT.MAX_GIOCATORE, INT.MAX_EPISODIO * 2),
          DB.prepare("UPDATE giocatori SET punti = punti - ? WHERE id = ? AND changes() = 1").bind(T.costo, b.id),
        ]);
        if (!esito.meta?.changes) return json({ errore: "missione già avviata, punti insufficienti o coda piena", codice: "coda" }, 409);
        return json({ ok: true });
      }
      if (T?.volo) {
        const v = (Array.isArray(u.viaggi) ? u.viaggi : []).find((x) => x && INT.idVolo(x) === b.volo && Array.isArray(x.alternative));
        if (!u.live || u.stagioneFinita || !v || !(Date.now() < Math.min(Date.parse(v.arriva), Date.parse(u.prossimo) || Infinity))) return json({ errore: "volo chiuso", codice: "volo_chiuso" }, 400);
        if (!INT.mosseVolo(b.mosse) || (b.tipo === "deviazione" && !v.alternative.includes(b.b))) return json({ errore: "mosse o destinazione non valide", codice: "mosse" }, 400);
        if (g.punti < T.costo) return json({ errore: "punti insufficienti", codice: "punti" }, 400);
        // D1: inserimento e addebito nella stessa transazione. changes() vale 1 solo se la coda ha accettato l'azione.
        const azione = JSON.stringify({ id: b.volo, mosse: b.mosse });
        const [esito] = await DB.batch([
          DB.prepare(`INSERT INTO interventi (id, ep, tipo, a, b, stato, creato, volo)
            SELECT ?, ?, ?, ?, ?, 'coda', ?, ? FROM giocatori WHERE id = ? AND punti >= ?
            AND NOT EXISTS (SELECT 1 FROM interventi WHERE id = ? AND ep = ? AND volo IS NOT NULL)
            AND (SELECT COUNT(*) FROM interventi WHERE ep = ? AND volo IS NOT NULL AND stato = 'coda') < ?
            AND (SELECT COUNT(*) FROM interventi WHERE id = ? AND stato = 'coda' AND piano IS NULL) < ?`)
            .bind(b.id, u.id, b.tipo, v.a, b.tipo === "deviazione" ? b.b : null, new Date().toISOString(), azione, b.id, T.costo,
              b.id, u.id, u.id, INT.MAX_EPISODIO, b.id, INT.MAX_GIOCATORE),
          DB.prepare("UPDATE giocatori SET punti = punti - ? WHERE id = ? AND changes() = 1").bind(T.costo, b.id),
        ]);
        if (!esito.meta?.changes) return json({ errore: "azione già inviata o coda piena", codice: "coda" }, 409);
        return json({ ok: true });
      }
      if (T?.tre) {
        // Andrea 23/11: accetta solo gli schieramenti pubblicati per questo turno e un'escalation per volta.
        const valida = (Array.isArray(u.escalation) ? u.escalation : []).some((x) => x.a === b.a && x.b === b.b && x.c === b.c);
        if (!u.live || u.stagioneFinita || !valida || !(Date.now() < (Date.parse(u.prossimo) || Infinity))) return json({ errore: "schieramento non disponibile", codice: "schieramento" }, 400);
        if (g.punti < T.costo) return json({ errore: "punti insufficienti", codice: "punti" }, 400);
        const [esito] = await DB.batch([
          DB.prepare(`INSERT INTO interventi (id, ep, tipo, a, b, c, stato, creato)
            SELECT ?, ?, ?, ?, ?, ?, 'coda', ? FROM giocatori WHERE id = ? AND punti >= ?
            AND NOT EXISTS (SELECT 1 FROM interventi WHERE ep = ? AND tipo = ?)
            AND (SELECT COUNT(*) FROM interventi WHERE id = ? AND stato = 'coda' AND piano IS NULL) < ?
            AND (SELECT COUNT(*) FROM interventi WHERE stato = 'coda') < ?`)
            .bind(b.id, u.id, b.tipo, b.a, b.b, b.c, new Date().toISOString(), b.id, T.costo,
              u.id, b.tipo, b.id, INT.MAX_GIOCATORE, INT.MAX_EPISODIO * 2),
          DB.prepare("UPDATE giocatori SET punti = punti - ? WHERE id = ? AND changes() = 1").bind(T.costo, b.id),
        ]);
        if (!esito.meta?.changes) return json({ errore: "escalation già in coda o coda piena", codice: "coda" }, 409);
        return json({ ok: true });
      }
      if (b.tipo === "potenziamento" || (b.tipo === "crisi" && liveQuindici(u))) {
        if (!u.live || u.stagioneFinita || !terr.test(String(b.a || "")) || u.mappa?.[b.a] == null) return json({ errore: "paese non disponibile", codice: "paese" }, 400);
        // Andrea 06/12: anche i disordini a importo libero, con la stessa scala del sostegno (forza giù invece che su)
        const monete = b.tipo === "potenziamento" || b.monete != null ? b.monete : T.costo;
        if (!INT.monetePotenziamento(monete)) return json({ errore: "importo non valido", codice: "importo" }, 400);
        const fermo = await inAttesa(DB, b.id, u, b.tipo === "potenziamento" ? "sostegno" : "disordini");
        if (fermo) return fermo;
        const ora = Date.now(), mondo = mondoDiretta(u);
        let o = u.mappa[b.a], k = null;
        if (liveQuindici(u)) {
          await schemaDiretta(DB);
          const ultima = await direttaAvanza(DB, u, ora);
          const fx = (await effettiDiretta(DB, u))(ora, ultima);
          o = fx.cambiNucleari[b.a] ?? ultima?.presi?.[b.a] ?? o;
          k = DIR.prossimoK(DIR.slotDi(ora), mondo);
        }
        const [esito] = await DB.batch([
          DB.prepare(`INSERT INTO interventi (id, ep, tipo, a, b, stato, creato, monete, oa, k)
            SELECT ?, ?, ?, ?, NULL, 'coda', ?, ?, ?, ? FROM giocatori WHERE id = ? AND punti >= ?
            AND (SELECT COUNT(*) FROM interventi WHERE stato = 'coda') < ?`)
            .bind(b.id, u.id, b.tipo, b.a, new Date(ora).toISOString(), monete, o, k, b.id, monete, INT.MAX_EPISODIO * 4),
          DB.prepare("UPDATE giocatori SET punti = punti - ? WHERE id = ? AND changes() = 1").bind(monete, b.id),
        ]);
        if (!esito.meta?.changes) return json({ errore: "monete insufficienti o coda piena", codice: "coda" }, 409);
        return json({ ok: true, punti: g.punti - monete });
      }
      if (T?.live) return json({ errore: "intervento non valido" }, 400);
      if (!T || !terr.test(String(b.a || "")) || (T.due && !terr.test(String(b.b || "")))) return json({ errore: "intervento non valido" }, 400);
      if (g.punti < T.costo) return json({ errore: "punti insufficienti" }, 400);
      const mio = await DB.prepare("SELECT COUNT(*) AS c FROM interventi WHERE id = ? AND stato = 'coda' AND piano IS NULL").bind(b.id).first();
      if (mio.c >= INT.MAX_GIOCATORE) return json({ errore: `hai già ${INT.MAX_GIOCATORE} interventi in attesa per il prossimo episodio` }, 400);
      const tot = await DB.prepare("SELECT COUNT(*) AS c FROM interventi WHERE stato = 'coda'").first();
      if (tot.c >= INT.MAX_EPISODIO * 2) return json({ errore: "coda piena: riprova dopo il prossimo episodio" }, 400);
      // punti scalati solo se bastano (anche con due richieste insieme)
      const pay = await DB.prepare("UPDATE giocatori SET punti = punti - ? WHERE id = ? AND punti >= ?").bind(T.costo, b.id, T.costo).run();
      if (!pay.meta || !pay.meta.changes) return json({ errore: "punti insufficienti" }, 400);
      await DB.prepare("INSERT INTO interventi (id, ep, tipo, a, b, stato, creato) VALUES (?, ?, ?, ?, ?, 'coda', ?)").bind(b.id, u.id, b.tipo, String(b.a), b.b ? String(b.b) : null, new Date().toISOString()).run();
      return json({ ok: true, punti: g.punti - T.costo });
    }
    if (request.method === "GET" && via === "attacchi") {
      const u = await ultimo(ctx);
      if (!u) return json({ volo: [], esiti: [] });
      await segnaEseguiti(DB, u);
      const imp = url.searchParams.get("impatto");
      if (imp != null) {
        const R = parseInt(imp, 10);
        if (!Number.isInteger(R)) return json({ errore: "round non valido" }, 400);
        const { results } = await DB.prepare("SELECT x.n, x.id, x.tipo, x.a, x.da, x.impatto, x.att, x.dif, g.nome FROM attacchi x LEFT JOIN giocatori g ON g.id = x.id WHERE x.stato = 'attivo' AND x.stagione = ? AND x.impatto <= ? ORDER BY x.n LIMIT 30").bind(u.stagione, R).all();
        return json({ attacchi: results.map((x) => ({ n: x.n, tipo: x.tipo, a: x.a, da: x.da || undefined, impatto: x.impatto, att: x.att, dif: x.dif, nome: nomeDi(x.id, x.nome) })) });
      }
      const quando = quandoDi(u);
      const { results: volo } = await DB.prepare("SELECT x.n, x.id, x.tipo, x.a, x.da, x.impatto, x.att, x.dif, x.na, x.nd, g.nome FROM attacchi x LEFT JOIN giocatori g ON g.id = x.id WHERE x.stato = 'attivo' AND x.stagione = ? ORDER BY x.impatto, x.n LIMIT 30").bind(u.stagione).all();
      const { results: fatti } = await DB.prepare("SELECT x.n, x.id, x.tipo, x.a, x.stato, g.nome FROM attacchi x LEFT JOIN giocatori g ON g.id = x.id WHERE x.stato IN ('colpito', 'intercettato') ORDER BY x.n DESC LIMIT 5").all();
      return json({
        volo: volo.map((x) => ({ n: x.n, tipo: x.tipo, a: x.a, da: x.da || undefined, nome: nomeDi(x.id, x.nome), quando: quando(x.impatto), att: x.att, dif: x.dif + (INT.ATTACCHI[x.tipo] ? INT.ATTACCHI[x.tipo].base : 0), na: x.na, nd: x.nd })),
        esiti: fatti.map((x) => ({ n: x.n, tipo: x.tipo, a: x.a, nome: nomeDi(x.id, x.nome), esito: x.stato })),
        tipi: INT.ATTACCHI, rinforzo: INT.RINFORZO,
      });
    }
    if (request.method === "POST" && (via === "attacco" || via === "rinforzo")) {
      const b = await corpo(request);
      if (!b || !ID_RE.test(String(b.id || ""))) return json({ errore: "richiesta non valida" }, 400);
      const g = await giocatore(ctx, b.id, false), u = await ultimo(ctx);
      if (!g || !u) return json({ errore: "giocatore o turno sconosciuto" }, 400);
      if (!u.live || !Number.isInteger(u.round) || u.stagioneFinita) return json({ errore: "le azioni a tempo funzionano solo nel mondo live, a stagione in corso" }, 400);
      if (via === "attacco") {
        const T = b.tipo === "attentato" ? INT.ATTACCHI.attentato : null;
        if (!T || !/^[A-Za-z0-9_-]{1,12}$/.test(String(b.a || "")) || (b.da != null && (!/^[A-Za-z0-9_-]{1,12}$/.test(String(b.da)) || String(b.da) === String(b.a)))) return json({ errore: "azione non valida" }, 400);
        // attentato: solo su un volo presidenziale trapelato e non ancora atterrato (ultimo.json, server/interventi.js)
        if (T.viaggio) { const v = (Array.isArray(u.viaggi) ? u.viaggi : []).find((y) => y && String(y.a) === String(b.a) && String(y.da) === String(b.da)); if (!v || v.scopo === "deviazione" || Date.now() > new Date(v.arriva).getTime()) return json({ errore: "nessun volo presidenziale in corso su questa rotta" }, 400); }
        const mio = await DB.prepare("SELECT COUNT(*) AS c FROM attacchi WHERE id = ? AND stato = 'attivo'").bind(b.id).first();
        if (mio.c >= 1) return json({ errore: "hai già un'azione in volo: aspetta l'impatto" }, 400);
        const tot = await DB.prepare("SELECT COUNT(*) AS c FROM attacchi WHERE stato = 'attivo'").first();
        if (tot.c >= INT.MAX_ATTACCHI) return json({ errore: "troppe azioni in volo: riprova più tardi" }, 400);
        const su = await DB.prepare("SELECT COUNT(*) AS c FROM attacchi WHERE stato = 'attivo' AND a = ?").bind(b.a).first();
        if (su.c >= INT.MAX_SU_BERSAGLIO) return json({ errore: "su questo territorio ci sono già troppe azioni in volo" }, 400);
        const pay = await DB.prepare("UPDATE giocatori SET punti = punti - ? WHERE id = ? AND punti >= ?").bind(T.costo, b.id, T.costo).run();
        if (!pay.meta || !pay.meta.changes) return json({ errore: "punti insufficienti" }, 400);
        const imp = u.round + T.turni - 1;
        await DB.prepare("INSERT INTO attacchi (id, tipo, a, da, stagione, impatto, att, stato, creato) VALUES (?, ?, ?, ?, ?, ?, ?, 'attivo', ?)").bind(b.id, b.tipo, String(b.a), b.da != null ? String(b.da) : null, u.stagione, imp, T.costo, new Date().toISOString()).run();
        return json({ ok: true, punti: g.punti - T.costo });
      }
      const n = Number(b.n), pt = Number(b.punti), lato = b.lato === "att" ? "att" : b.lato === "dif" ? "dif" : null;
      if (!Number.isInteger(n) || !lato || !Number.isInteger(pt) || pt < INT.RINFORZO[0] || pt > INT.RINFORZO[1]) return json({ errore: `da ${INT.RINFORZO[0]} a ${INT.RINFORZO[1]} punti, difesa o attacco` }, 400);
      const x = await DB.prepare("SELECT n FROM attacchi WHERE n = ? AND stato = 'attivo' AND stagione = ?").bind(n, u.stagione).first();
      if (!x) return json({ errore: "azione già arrivata o sconosciuta" }, 400);
      const pay = await DB.prepare("UPDATE giocatori SET punti = punti - ? WHERE id = ? AND punti >= ?").bind(pt, b.id, pt).run();
      if (!pay.meta || !pay.meta.changes) return json({ errore: "punti insufficienti" }, 400);
      await DB.prepare(lato === "att" ? "UPDATE attacchi SET att = att + ?, na = na + 1 WHERE n = ?" : "UPDATE attacchi SET dif = dif + ?, nd = nd + 1 WHERE n = ?").bind(pt, n).run();
      await DB.prepare("INSERT INTO rinforzi (x, id, lato, punti) VALUES (?, ?, ?, ?)").bind(n, b.id, lato, pt).run();
      return json({ ok: true, punti: g.punti - pt });
    }
    // ---------- paese adottato (23/11) ----------
    if (request.method === "GET" && via === "sostenitori") {
      const { results } = await DB.prepare("SELECT paese, COUNT(*) AS n FROM giocatori WHERE paese IS NOT NULL GROUP BY paese ORDER BY n DESC LIMIT 15").all();
      return json({ sostenitori: results });
    }
    if (request.method === "POST" && via === "paese") {
      const b = await corpo(request);
      if (!b || !ID_RE.test(String(b.id || ""))) return json({ errore: "richiesta non valida" }, 400);
      const g = await giocatore(ctx, b.id, false), u = await ultimo(ctx);
      if (!g) return json({ errore: "giocatore sconosciuto" }, 400);
      const paese = b.paese == null || b.paese === "" ? null : String(b.paese);
      if (paese != null && !/^[A-Za-z0-9_-]{1,12}$/.test(paese)) return json({ errore: "paese non valido" }, 400);
      if (paese === g.paese) return json({ ok: true });
      if (g.paese && g.paeseDa && Date.now() - g.paeseDa < ADOZ.CAMBIO) return json({ errore: `puoi cambiare paese tra ${Math.ceil((ADOZ.CAMBIO - (Date.now() - g.paeseDa)) / 60e3)} minuti`, attesa: true }, 400);
      await DB.prepare("UPDATE giocatori SET paese = ?, paeseDa = ?, incassato = ? WHERE id = ?").bind(paese, Date.now(), u ? u.id : null, b.id).run();
      return json({ ok: true });
    }
    // ---------- acceleratore del tempo (23/11) ----------
    if (via === "accelera") {
      const u = await ultimo(ctx);
      if (request.method === "GET") return json((await acceleratore(env, DB, u)) || { attivo: false });
      if (request.method !== "POST") return json({ errore: "non trovato" }, 404);
      const b = await corpo(request);
      if (!b || !ID_RE.test(String(b.id || ""))) return json({ errore: "richiesta non valida" }, 400);
      const g = await giocatore(ctx, b.id, false);
      if (!g || !u || !u.live || u.stagioneFinita || !env.GH_TOKEN) return json({ errore: "acceleratore non disponibile" }, 400);
      await acceleratore(env, DB, u); // chiude i salvadanai vecchi
      await DB.prepare("INSERT OR IGNORE INTO acceleratore (giro, raccolti, stato) VALUES (?, 0, 'aperto')").bind(u.id).run();
      const a = await DB.prepare("SELECT raccolti, stato FROM acceleratore WHERE giro = ?").bind(u.id).first();
      if (a.stato !== "aperto") return json({ errore: "il turno sta già partendo" }, 400);
      const pt = Number(b.punti), metti = Math.min(Number.isInteger(pt) ? pt : 0, ACC.COSTO - a.raccolti);
      if (metti < 10 && metti !== ACC.COSTO - a.raccolti) return json({ errore: "almeno 10 punti" }, 400);
      if (metti <= 0) return json({ errore: "salvadanaio già pieno: il turno parte appena possibile" }, 400);
      const pay = await DB.prepare("UPDATE giocatori SET punti = punti - ? WHERE id = ? AND punti >= ?").bind(metti, b.id, metti).run();
      if (!pay.meta || !pay.meta.changes) return json({ errore: "punti insufficienti" }, 400);
      const up = await DB.prepare("UPDATE acceleratore SET raccolti = raccolti + ? WHERE giro = ? AND stato = 'aperto' AND raccolti + ? <= ?").bind(metti, u.id, metti, ACC.COSTO).run();
      if (!up.meta || !up.meta.changes) { await DB.prepare("UPDATE giocatori SET punti = punti + ? WHERE id = ?").bind(metti, b.id).run(); return json({ errore: "salvadanaio appena cambiato: riprova" }, 409); }
      await DB.prepare("INSERT INTO quote_acc (giro, id, punti) VALUES (?, ?, ?)").bind(u.id, b.id, metti).run();
      const x = await acceleratore(env, DB, u);
      return json({ ok: true, messi: metti, punti: g.punti - metti, acc: x });
    }
    // ---------- piani coordinati (23/11) ----------
    if (request.method === "GET" && via === "piani") {
      const u = await ultimo(ctx);
      if (u) await segnaEseguiti(DB, u);
      const quando = quandoDi(u);
      const { results } = await DB.prepare("SELECT p.n, p.id, p.a, p.tipi, p.costo, p.raccolti, p.stato, p.scade, g.nome, (SELECT COUNT(DISTINCT q.id) FROM quote_piani q WHERE q.piano = p.n) AS chi FROM piani p LEFT JOIN giocatori g ON g.id = p.id WHERE p.stato = 'aperto' OR (p.stato = 'pronto' AND p.n IN (SELECT piano FROM interventi WHERE stato = 'coda')) ORDER BY p.n DESC LIMIT 12").all();
      return json({ piani: results.map((p) => ({ n: p.n, a: p.a, tipi: JSON.parse(p.tipi), costo: p.costo, raccolti: p.raccolti, stato: p.stato, chi: p.chi, nome: nomeDi(p.id, p.nome), scade: p.stato === "aperto" ? quando(p.scade + 1) : null })), regole: INT.PIANO });
    }
    if (request.method === "POST" && (via === "piano" || via === "quota")) {
      const b = await corpo(request);
      if (!b || !ID_RE.test(String(b.id || ""))) return json({ errore: "richiesta non valida" }, 400);
      const g = await giocatore(ctx, b.id, false), u = await ultimo(ctx);
      if (!g || !u || !Number.isInteger(u.round) || u.stagioneFinita) return json({ errore: "piani solo a stagione in corso" }, 400);
      if (via === "piano") {
        const tipi = Array.isArray(b.tipi) ? b.tipi.map(String) : null, cp = tipi ? INT.costoPiano(tipi) : null;
        if (!cp || tipi.some((t) => ["incidente", "mediazione", "alleanza", "opposizione", "ricostruzione", "missile", "scudo"].includes(t)) || !/^[A-Za-z0-9_-]{1,12}$/.test(String(b.a || ""))) return json({ errore: "piano non valido: da 2 a 4 azioni diverse, tutte a favore o tutte contro" }, 400);
        const quota = Number(b.quota), min = Math.ceil(cp.costo * INT.PIANO.MIN_QUOTA);
        if (!Number.isInteger(quota) || quota < min || quota > cp.costo) return json({ errore: `la tua quota va da ${min} a ${cp.costo} punti` }, 400);
        const aperti = await DB.prepare("SELECT COUNT(*) AS c FROM piani WHERE id = ? AND stato = 'aperto'").bind(b.id).first();
        if (aperti.c >= 2) return json({ errore: "hai già 2 piani da finanziare: aspetta che partano o scadano" }, 400);
        const pay = await DB.prepare("UPDATE giocatori SET punti = punti - ? WHERE id = ? AND punti >= ?").bind(quota, b.id, quota).run();
        if (!pay.meta || !pay.meta.changes) return json({ errore: "punti insufficienti" }, 400);
        const ins = await DB.prepare("INSERT INTO piani (id, a, tipi, costo, raccolti, stato, scade, stagione, creato) VALUES (?, ?, ?, ?, ?, 'aperto', ?, ?, ?)").bind(b.id, String(b.a), JSON.stringify(tipi), cp.costo, quota, u.round + INT.PIANO.TURNI, u.stagione, new Date().toISOString()).run();
        const n = ins.meta && ins.meta.last_row_id;
        await DB.prepare("INSERT INTO quote_piani (piano, id, punti) VALUES (?, ?, ?)").bind(n, b.id, quota).run();
        const partito = await parti(DB, n, u);
        return json({ ok: true, n, partito, punti: g.punti - quota });
      }
      const n = Number(b.n), pt = Number(b.punti);
      if (!Number.isInteger(n) || !Number.isInteger(pt) || pt < 10 || pt > 2000) return json({ errore: "da 10 a 2000 punti" }, 400);
      const p = await DB.prepare("SELECT costo, raccolti FROM piani WHERE n = ? AND stato = 'aperto'").bind(n).first();
      if (!p) return json({ errore: "piano già partito o scaduto" }, 400);
      const metti = Math.min(pt, p.costo - p.raccolti);
      if (metti <= 0) return json({ errore: "piano già finanziato" }, 400);
      const pay = await DB.prepare("UPDATE giocatori SET punti = punti - ? WHERE id = ? AND punti >= ?").bind(metti, b.id, metti).run();
      if (!pay.meta || !pay.meta.changes) return json({ errore: "punti insufficienti" }, 400);
      const up = await DB.prepare("UPDATE piani SET raccolti = raccolti + ? WHERE n = ? AND stato = 'aperto' AND raccolti + ? <= costo").bind(metti, n, metti).run();
      if (!up.meta || !up.meta.changes) { await DB.prepare("UPDATE giocatori SET punti = punti + ? WHERE id = ?").bind(metti, b.id).run(); return json({ errore: "piano appena cambiato: riprova" }, 409); }
      await DB.prepare("INSERT INTO quote_piani (piano, id, punti) VALUES (?, ?, ?)").bind(n, b.id, metti).run();
      const partito = await parti(DB, n, u);
      return json({ ok: true, messi: metti, partito, punti: g.punti - metti });
    }
    return json({ errore: "non trovato" }, 404);
  } catch (e) {
    return json({ errore: "errore del server" }, 500);
  }
}
