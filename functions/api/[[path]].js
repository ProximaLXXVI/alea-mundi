// Alea Mundi — API degli spettatori (Cloudflare Pages Functions, stesso indirizzo del sito: /api/...).
// Punti, pronostici, interventi sulla partita e classifica. Database: Cloudflare D1 collegato al progetto Pages con il nome DB
// (Andrea lo crea dal pannello: Workers & Pages → D1 → Create "alea-mundi"; poi Pages → aleamundi → Settings → Bindings →
// D1 database, nome variabile DB). Le tabelle si creano da sole alla prima richiesta.
// Niente account né dati personali: ogni spettatore ha un codice casuale salvato nel suo browser. Solo punti, niente soldi.
//
//   GET  /api/io?id=…            punti, pronostico in attesa, esito dell'ultimo pronostico (calcolato qui, una volta)
//   POST /api/pronostico         { id, o, n }        pronostico per il prossimo episodio (si può cambiare fino all'episodio)
//   POST /api/intervento         { id, tipo, a, b }  intervento per il prossimo episodio (costa punti)
//   GET  /api/coda               interventi in attesa (li legge il server che gioca l'episodio)
//   GET  /api/classifica         primi 20 per punti
//   POST /api/scommessa          { id, o, posta }    scommessa sul vincitore della stagione (una a stagione, punti bloccati fino alla fine)
//   GET  /api/attacchi           azioni a tempo in volo (missili…) con l'orario d'impatto e gli ultimi esiti
//   GET  /api/attacchi?impatto=R quelle che colpiscono entro il round R (le legge il server che gioca il turno)
//   POST /api/attacco            { id, tipo, a }            lancia un'azione a tempo su un territorio (costa punti)
//   POST /api/rinforzo           { id, n, lato, punti }     punti alla difesa ("dif") o all'attacco ("att") di un'azione in volo
import INT from "../../server/interventi.js";

const BENVENUTO = 20; // punti di partenza: basta per un primo sabotaggio
const NUOVI_PER_IP = 5; // codici nuovi al giorno dallo stesso indirizzo (contro chi ne crea a migliaia)
const ID_RE = /^[0-9a-f]{32}$/;
const POSTA_MIN = 10, POSTA_MAX = 500; // punti per scommessa

const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const sha = async (s) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");
// soprannome anonimo dal codice (niente nomi scritti dagli utenti: niente da moderare)
const NOMI = ["Stratega", "Cartografo", "Ammiraglio", "Console", "Ambasciatore", "Granduca", "Tribuno", "Viceré", "Pretore", "Navigatore"];
const nick = (id) => `${NOMI[parseInt(id.slice(0, 4), 16) % NOMI.length]} ${parseInt(id.slice(4, 8), 16) % 9000 + 1000}`;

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
  ]);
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
    if (!x || !Number.isInteger(x.n) || !["colpito", "intercettato", "scartato"].includes(x.esito)) continue;
    await DB.prepare("UPDATE attacchi SET stato = ? WHERE n = ? AND stato = 'attivo'").bind(x.esito, x.n).run();
  }
  const vecchi = await DB.prepare("SELECT n, id, tipo FROM attacchi WHERE stato = 'attivo' AND stagione < ?").bind(u.stagione).all();
  for (const v of vecchi.results || []) {
    const ch = await DB.prepare("UPDATE attacchi SET stato = 'annullato' WHERE n = ? AND stato = 'attivo'").bind(v.n).run();
    if (ch.meta && ch.meta.changes && INT.ATTACCHI[v.tipo]) await DB.prepare("UPDATE giocatori SET punti = punti + ? WHERE id = ?").bind(INT.ATTACCHI[v.tipo].costo, v.id).run();
  }
  const ns = (Array.isArray(u.interventi) ? u.interventi : []).filter((x) => Number.isInteger(x)).slice(0, 20);
  if (ns.length) await DB.prepare(`UPDATE interventi SET stato = 'eseguito' WHERE stato = 'coda' AND ep <> ? AND n IN (${ns.map(() => "?").join(",")})`).bind(u.id, ...ns).run();
  // scartati (bersaglio non più valido): i punti tornano a chi li aveva spesi, una volta sola
  for (const n of (Array.isArray(u.scartati) ? u.scartati : []).filter((x) => Number.isInteger(x)).slice(0, 20)) {
    const iv = await DB.prepare("SELECT id, tipo FROM interventi WHERE n = ? AND stato = 'coda' AND ep <> ?").bind(n, u.id).first();
    if (!iv) continue;
    const ch = await DB.prepare("UPDATE interventi SET stato = 'scartato' WHERE n = ? AND stato = 'coda'").bind(n).run();
    if (ch.meta && ch.meta.changes && INT.TIPI[iv.tipo]) await DB.prepare("UPDATE giocatori SET punti = punti + ? WHERE id = ?").bind(INT.TIPI[iv.tipo].costo, iv.id).run();
  }
}

async function giocatore(ctx, id, crea) {
  const { DB } = ctx.env;
  let g = await DB.prepare("SELECT * FROM giocatori WHERE id = ?").bind(id).first();
  if (g || !crea) return g;
  const ip = await sha((ctx.request.headers.get("CF-Connecting-IP") || "?") + new Date().toISOString().slice(0, 10));
  const n = await DB.prepare("SELECT COUNT(*) AS c FROM giocatori WHERE ip = ?").bind(ip).first();
  if (n && n.c >= NUOVI_PER_IP) return null;
  await DB.prepare("INSERT OR IGNORE INTO giocatori (id, punti, creato, ip) VALUES (?, ?, ?, ?)").bind(id, BENVENUTO, new Date().toISOString(), ip).run();
  return DB.prepare("SELECT * FROM giocatori WHERE id = ?").bind(id).first();
}

// esito del pronostico fatto alla fine dell'episodio precedente: 10 punti se l'impero scelto è cresciuto più di tutti, 3 se è cresciuto
async function valuta(ctx, g, u) {
  const { DB } = ctx.env;
  const p = await DB.prepare("SELECT * FROM pronostici WHERE id = ? AND esito IS NULL ORDER BY ep DESC LIMIT 1").bind(g.id).first();
  if (!p || !dopo(p.ep, u) || !u.crescita) return null;
  const cr = u.crescita, best = Math.max(0, ...Object.values(cr)), gn = cr[p.o] || 0;
  const giusto = gn > 0 && gn === best, pt = giusto ? 10 : gn > 0 ? 3 : 0;
  const ok = await DB.prepare("UPDATE pronostici SET esito = ? WHERE id = ? AND ep = ? AND esito IS NULL").bind(pt, g.id, p.ep).run();
  if (!ok.meta || !ok.meta.changes) return null; // già valutato da un'altra richiesta
  await DB.prepare("UPDATE giocatori SET punti = punti + ?, giuste = giuste + ?, serie = CASE WHEN ? THEN serie + 1 ELSE 0 END WHERE id = ?").bind(pt, giusto ? 1 : 0, giusto ? 1 : 0, g.id).run();
  return { ep: p.ep, o: p.o, n: p.n, crescita: gn, punti: pt, giusto };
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

async function corpo(req) { try { const t = await req.text(); return t.length < 2000 ? JSON.parse(t) : null; } catch (e) { return null; } }

export async function onRequest(ctx) {
  const { request, env, params } = ctx;
  if (!env.DB) return json({ errore: "archivio non ancora collegato" }, 503);
  const via = (params.path || []).join("/"), url = new URL(request.url), DB = env.DB;
  try {
    await schema(DB);
    if (request.method === "GET" && via === "coda") {
      await segnaEseguiti(DB, await ultimo(ctx));
      const { results } = await DB.prepare("SELECT n, tipo, a, b FROM interventi WHERE stato = 'coda' ORDER BY n LIMIT 30").all();
      return json({ coda: results });
    }
    if (request.method === "GET" && via === "classifica") {
      const { results } = await DB.prepare("SELECT id, punti, giuste FROM giocatori ORDER BY punti DESC, giuste DESC LIMIT 20").all();
      return json({ classifica: results.map((r) => ({ nome: nick(r.id), punti: r.punti, giuste: r.giuste })) });
    }
    if (request.method === "GET" && via === "io") {
      const id = url.searchParams.get("id") || "";
      if (!ID_RE.test(id)) return json({ errore: "codice non valido" }, 400);
      const g = await giocatore(ctx, id, true);
      if (!g) return json({ errore: "troppi codici nuovi da questa rete oggi" }, 429);
      const u = await ultimo(ctx);
      await segnaEseguiti(DB, u);
      const esito = await valuta(ctx, g, u);
      // esito della scommessa: appena chiusa (con il vincitore) oppure l'ultima chiusa, finché non riparte la stagione dopo
      let scEsito = await chiudiScommessa(ctx, g, u);
      if (!scEsito && u) {
        const v = await DB.prepare("SELECT stagione, n, posta, quota, esito FROM scommesse WHERE id = ? AND esito IS NOT NULL AND stagione >= ? ORDER BY stagione DESC LIMIT 1").bind(id, u.stagioneFinita ? u.stagione : u.stagione - 1).first();
        if (v) scEsito = { stagione: v.stagione, n: v.n, posta: v.posta, quota: v.quota, vinta: v.esito > 0, punti: v.esito };
      }
      const me = await giocatore(ctx, id, false);
      const att = u ? await DB.prepare("SELECT o, n FROM pronostici WHERE id = ? AND ep = ?").bind(id, u.id).first() : null;
      const { results: miei } = await DB.prepare("SELECT tipo, a, b, stato FROM interventi WHERE id = ? ORDER BY n DESC LIMIT 5").bind(id).all();
      const coda = await DB.prepare("SELECT COUNT(*) AS c FROM interventi WHERE stato = 'coda'").first();
      const sc = u ? await DB.prepare("SELECT o, n, posta, quota, stagione FROM scommesse WHERE id = ? AND stagione = ? AND esito IS NULL").bind(id, u.stagione).first() : null;
      return json({ nome: nick(id), punti: me.punti, giuste: me.giuste, serie: me.serie, ep: u && u.id, attesa: att, esito, interventi: miei, coda: coda.c, max: INT.MAX_EPISODIO, tipi: INT.TIPI, scommessa: sc, scommessaEsito: scEsito, posta: [POSTA_MIN, POSTA_MAX] });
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
        if (!/^[A-Za-z0-9_-]{1,12}$/.test(String(b.o || ""))) return json({ errore: "impero non valido" }, 400);
        await DB.prepare("INSERT INTO pronostici (id, ep, o, n) VALUES (?, ?, ?, ?) ON CONFLICT (id, ep) DO UPDATE SET o = excluded.o, n = excluded.n WHERE esito IS NULL").bind(b.id, u.id, b.o, String(b.n || "").slice(0, 120)).run();
        return json({ ok: true });
      }
      const T = INT.TIPI[b.tipo], terr = /^[A-Za-z0-9_-]{1,12}$/;
      if (!T || !terr.test(String(b.a || "")) || (T.due && !terr.test(String(b.b || "")))) return json({ errore: "intervento non valido" }, 400);
      if (g.punti < T.costo) return json({ errore: "punti insufficienti" }, 400);
      const mio = await DB.prepare("SELECT COUNT(*) AS c FROM interventi WHERE id = ? AND stato = 'coda'").bind(b.id).first();
      if (mio.c >= 1) return json({ errore: "hai già un intervento in attesa per il prossimo episodio" }, 400);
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
        const { results } = await DB.prepare("SELECT n, id, tipo, a, impatto, att, dif FROM attacchi WHERE stato = 'attivo' AND stagione = ? AND impatto <= ? ORDER BY n LIMIT 30").bind(u.stagione, R).all();
        return json({ attacchi: results.map((x) => ({ n: x.n, tipo: x.tipo, a: x.a, impatto: x.impatto, att: x.att, dif: x.dif, nome: nick(x.id) })) });
      }
      // orario d'impatto: il turno con quel round parte al "prossimo" orario + 30 minuti per ogni turno in più
      const quando = (R) => (u.prossimo && Number.isInteger(u.round) ? new Date(new Date(u.prossimo).getTime() + Math.max(0, R - u.round) * 30 * 60e3).toISOString() : null);
      const { results: volo } = await DB.prepare("SELECT n, id, tipo, a, impatto, att, dif, na, nd FROM attacchi WHERE stato = 'attivo' AND stagione = ? ORDER BY impatto, n LIMIT 30").bind(u.stagione).all();
      const { results: fatti } = await DB.prepare("SELECT n, id, tipo, a, stato FROM attacchi WHERE stato IN ('colpito', 'intercettato') ORDER BY n DESC LIMIT 5").all();
      return json({
        volo: volo.map((x) => ({ n: x.n, tipo: x.tipo, a: x.a, nome: nick(x.id), quando: quando(x.impatto), att: x.att, dif: x.dif + (INT.ATTACCHI[x.tipo] ? INT.ATTACCHI[x.tipo].base : 0), na: x.na, nd: x.nd })),
        esiti: fatti.map((x) => ({ n: x.n, tipo: x.tipo, a: x.a, nome: nick(x.id), esito: x.stato })),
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
        const T = Object.prototype.hasOwnProperty.call(INT.ATTACCHI, b.tipo) ? INT.ATTACCHI[b.tipo] : null;
        if (!T || !/^[A-Za-z0-9_-]{1,12}$/.test(String(b.a || ""))) return json({ errore: "azione non valida" }, 400);
        const mio = await DB.prepare("SELECT COUNT(*) AS c FROM attacchi WHERE id = ? AND stato = 'attivo'").bind(b.id).first();
        if (mio.c >= 1) return json({ errore: "hai già un'azione in volo: aspetta l'impatto" }, 400);
        const tot = await DB.prepare("SELECT COUNT(*) AS c FROM attacchi WHERE stato = 'attivo'").first();
        if (tot.c >= INT.MAX_ATTACCHI) return json({ errore: "troppe azioni in volo: riprova più tardi" }, 400);
        const su = await DB.prepare("SELECT COUNT(*) AS c FROM attacchi WHERE stato = 'attivo' AND a = ?").bind(b.a).first();
        if (su.c >= INT.MAX_SU_BERSAGLIO) return json({ errore: "su questo territorio ci sono già troppe azioni in volo" }, 400);
        const pay = await DB.prepare("UPDATE giocatori SET punti = punti - ? WHERE id = ? AND punti >= ?").bind(T.costo, b.id, T.costo).run();
        if (!pay.meta || !pay.meta.changes) return json({ errore: "punti insufficienti" }, 400);
        const imp = u.round + T.turni - 1;
        await DB.prepare("INSERT INTO attacchi (id, tipo, a, stagione, impatto, att, stato, creato) VALUES (?, ?, ?, ?, ?, ?, 'attivo', ?)").bind(b.id, b.tipo, String(b.a), u.stagione, imp, T.costo, new Date().toISOString()).run();
        return json({ ok: true, punti: g.punti - T.costo });
      }
      const n = Number(b.n), pt = Number(b.punti), lato = b.lato === "att" ? "att" : b.lato === "dif" ? "dif" : null;
      if (!Number.isInteger(n) || !lato || !Number.isInteger(pt) || pt < INT.RINFORZO[0] || pt > INT.RINFORZO[1]) return json({ errore: `da ${INT.RINFORZO[0]} a ${INT.RINFORZO[1]} punti, difesa o attacco` }, 400);
      const x = await DB.prepare("SELECT n FROM attacchi WHERE n = ? AND stato = 'attivo' AND stagione = ?").bind(n, u.stagione).first();
      if (!x) return json({ errore: "azione già arrivata o sconosciuta" }, 400);
      const pay = await DB.prepare("UPDATE giocatori SET punti = punti - ? WHERE id = ? AND punti >= ?").bind(pt, b.id, pt).run();
      if (!pay.meta || !pay.meta.changes) return json({ errore: "punti insufficienti" }, 400);
      await DB.prepare(lato === "att" ? "UPDATE attacchi SET att = att + ?, na = na + 1 WHERE n = ?" : "UPDATE attacchi SET dif = dif + ?, nd = nd + 1 WHERE n = ?").bind(pt, n).run();
      return json({ ok: true, punti: g.punti - pt });
    }
    return json({ errore: "non trovato" }, 404);
  } catch (e) {
    return json({ errore: "errore del server" }, 500);
  }
}
