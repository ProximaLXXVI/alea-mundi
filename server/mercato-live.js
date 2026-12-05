const XP = require("./esperienza.js");
const POSTA_MIN = 10, POSTA_MAX = 10000; // Andrea 05/12: 10000 (prima 2000) // Andrea 03/12: puntate alte possibili, per pochi (prima 500)
const schemaPerDb = new WeakMap();

function schema(DB) {
  if (!schemaPerDb.has(DB)) {
    const ddl = [
      "CREATE TABLE IF NOT EXISTS live_semi (id TEXT PRIMARY KEY, seme TEXT NOT NULL)",
      `CREATE TABLE IF NOT EXISTS live_mercati (id TEXT PRIMARY KEY, k INTEGER NOT NULL, chiude INTEGER NOT NULL,
        quadro TEXT NOT NULL, quota_a INTEGER, quota_d INTEGER, stato TEXT NOT NULL DEFAULT 'aperto', vince TEXT)`,
      "CREATE INDEX IF NOT EXISTS live_mercati_aperti ON live_mercati (k) WHERE stato = 'aperto'",
      `CREATE TABLE IF NOT EXISTS live_puntate (mercato TEXT NOT NULL, id TEXT NOT NULL, lato TEXT NOT NULL,
        posta INTEGER NOT NULL, quota INTEGER NOT NULL, stato TEXT NOT NULL DEFAULT 'attesa',
        incasso INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (mercato, id))`,
      "CREATE INDEX IF NOT EXISTS live_puntate_profilo ON live_puntate (id, mercato)",
      `CREATE TRIGGER IF NOT EXISTS live_puntata_spesa AFTER INSERT ON live_puntate BEGIN
        UPDATE giocatori SET punti = punti - NEW.posta WHERE id = NEW.id;
      END`,
      `CREATE TRIGGER IF NOT EXISTS live_puntata_incasso AFTER UPDATE OF stato ON live_puntate
        WHEN OLD.stato = 'attesa' AND NEW.incasso > 0 BEGIN
        UPDATE giocatori SET punti = punti + NEW.incasso WHERE id = NEW.id;
      END`,
      `CREATE TRIGGER IF NOT EXISTS live_mercato_incassi AFTER UPDATE OF stato ON live_mercati
        WHEN OLD.stato = 'aperto' AND NEW.stato <> 'aperto' BEGIN
        UPDATE live_puntate
          SET stato = CASE WHEN NEW.stato = 'annullato' OR NEW.vince IS NULL THEN 'rimborsata'
            WHEN NEW.vince = lato THEN 'vinta' ELSE 'persa' END,
          incasso = CASE WHEN NEW.stato = 'annullato' OR NEW.vince IS NULL THEN posta
            WHEN NEW.vince = lato THEN posta * quota / 100 ELSE 0 END
          WHERE mercato = NEW.id AND stato = 'attesa';
      END`,
      `CREATE TRIGGER IF NOT EXISTS live_mercato_verdetto AFTER INSERT ON diretta BEGIN
        UPDATE live_mercati
          SET stato = CASE WHEN k = NEW.k AND id = json_extract(NEW.riga, '$.mercato') THEN 'risolto' ELSE 'annullato' END,
            vince = json_extract(NEW.riga, '$.tiro.vince')
          WHERE k <= NEW.k AND stato = 'aperto';
      END`,
      ...XP.PUNTATE, // 25/11: esperienza per puntata fatta e vinta
    ];
    const pronto = DB.batch(ddl.map((q) => DB.prepare(q))).catch((err) => { schemaPerDb.delete(DB); throw err; });
    schemaPerDb.set(DB, pronto);
  }
  return schemaPerDb.get(DB);
}

async function segreto(DB, id) {
  const leggi = () => DB.prepare("SELECT seme FROM live_semi WHERE id = ?").bind(id).first();
  const vecchio = await leggi();
  if (vecchio) return vecchio.seme;
  const nuovo = Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, "0")).join("");
  const scritto = await DB.prepare("INSERT OR IGNORE INTO live_semi (id, seme) VALUES (?, ?)").bind(id, nuovo).run();
  return scritto.meta?.changes ? nuovo : (await leggi()).seme;
}

const rigaMercato = (DB, id) => DB.prepare("SELECT * FROM live_mercati WHERE id = ?").bind(id).first();
const ricevuta = (DB, mercato, id) => DB.prepare("SELECT mercato, lato, posta, quota, stato, incasso FROM live_puntate WHERE mercato = ? AND id = ?")
  .bind(mercato, id).first();

function stessoQuadro(fissato, attuale) {
  return fissato && attuale && fissato.id === attuale.id && fissato.ma === attuale.ma && fissato.md === attuale.md &&
    (fissato.sa || 0) === (attuale.sa || 0) && (fissato.sd || 0) === (attuale.sd || 0) &&
    fissato.fronte.a === attuale.fronte.a && fissato.fronte.d === attuale.fronte.d &&
    fissato.fronte.ta === attuale.fronte.ta && fissato.fronte.td === attuale.fronte.td;
}

async function apri(DB, quadro, calcola, ora) {
  const mercato = await rigaMercato(DB, quadro.id);
  if (mercato || quadro.at <= ora) return mercato;
  await segreto(DB, quadro.id);
  const stime = calcola(quadro);
  // Quotare un risultato certo a 1,01 renderebbe la puntata un accredito garantito.
  const quota = (lato) => stime.casi[lato] === 0 ? null : Math.floor((stime.casi.a + stime.casi.d) * 100 / stime.casi[lato]);
  const qa = quota("a"), qd = quota("d");
  stime.quote = { a: qa == null ? null : qa / 100, d: qd == null ? null : qd / 100 };
  if (quadro.at <= Date.now()) return null;
  await DB.prepare(`INSERT OR IGNORE INTO live_mercati (id, k, chiude, quadro, quota_a, quota_d)
    SELECT ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM diretta WHERE k = ?)`)
    .bind(quadro.id, quadro.k, quadro.at, JSON.stringify({ quadro, stime }), qa, qd, quadro.k).run();
  return rigaMercato(DB, quadro.id);
}

async function vista(DB, mercato, id, attuale, ora) {
  if (!mercato) return null;
  const { quadro, stime } = JSON.parse(mercato.quadro);
  const aperto = mercato.stato === "aperto" && ora < mercato.chiude && stessoQuadro(quadro, attuale);
  const mia = id ? await ricevuta(DB, mercato.id, id) : null;
  return { id: mercato.id, quadro, stime, aperto, stato: mercato.stato, vince: mercato.vince,
    mia: mia ? { ...mia, quota: mia.quota / 100 } : null, min: POSTA_MIN, max: POSTA_MAX };
}

async function convalidaEsito(DB, riga) {
  if (!riga.id || !riga.scontro || !riga.tiro) return;
  const mercato = await rigaMercato(DB, riga.id);
  if (!mercato || mercato.stato !== "aperto") return;
  const { quadro } = JSON.parse(mercato.quadro);
  const { ma, md } = riga.scontro;
  if (stessoQuadro(quadro, { id: riga.id, fronte: riga.scontro, ma, md, sa: riga.tiro.sostegno?.a.monete, sd: riga.tiro.sostegno?.d.monete })) riga.mercato = riga.id;
}

async function punta(DB, { mercato, id, lato, posta }, attuale, ora) {
  if (!["a", "d"].includes(lato) || !Number.isInteger(posta) || posta < POSTA_MIN || posta > POSTA_MAX ||
      typeof mercato !== "string") return { errore: "richiesta" };
  const conferma = (x) => x.lato === lato && x.posta === posta ? { ok: true, ...x, quota: x.quota / 100 } : { errore: "duplicato" };
  const prima = await ricevuta(DB, mercato, id);
  if (prima) return conferma(prima);
  const m = attuale && attuale.id === mercato ? await rigaMercato(DB, mercato) : null;
  if (!m || m.stato !== "aperto" || m.chiude <= ora || !stessoQuadro(JSON.parse(m.quadro).quadro, attuale)) return { errore: "chiuso" };
  await DB.prepare(`INSERT OR IGNORE INTO live_puntate (mercato, id, lato, posta, quota)
    SELECT m.id, g.id, ?, ?, CASE WHEN ? = 'a' THEN m.quota_a ELSE m.quota_d END FROM live_mercati m JOIN giocatori g ON g.id = ?
    WHERE m.id = ? AND m.stato = 'aperto' AND m.chiude > ? AND g.punti >= ?
    AND CASE WHEN ? = 'a' THEN m.quota_a ELSE m.quota_d END IS NOT NULL`).bind(lato, posta, lato, id, mercato, Date.now(), posta, lato).run();
  const dopo = await ricevuta(DB, mercato, id);
  return dopo ? conferma(dopo) : { errore: "saldo_quota" };
}

const annulla = (DB, stagione) => DB.prepare("UPDATE live_mercati SET stato = 'annullato' WHERE stato = 'aperto' AND id LIKE ?")
  .bind(stagione + "-%").run();
async function recente(DB, id) {
  if (!id) return null;
  const m = await DB.prepare(`SELECT p.mercato, p.lato, p.posta, p.quota, p.stato, p.incasso, m.quadro
    FROM live_puntate p JOIN live_mercati m ON m.id = p.mercato WHERE p.id = ? AND p.stato <> 'attesa' ORDER BY m.k DESC LIMIT 1`).bind(id).first();
  if (!m) return null;
  const { quadro } = JSON.parse(m.quadro);
  return { mercato: m.mercato, lato: m.lato, posta: m.posta, quota: m.quota / 100, stato: m.stato, incasso: m.incasso, fronte: quadro.fronte, at: quadro.at };
}

module.exports = { schema, segreto, apri, vista, punta, convalidaEsito, recente, annulla, leggi: rigaMercato };
