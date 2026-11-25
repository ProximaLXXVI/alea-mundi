// Alea Mundi — esperienza (XP) dei profili (Andrea 25/11). Le regole (punti per azione, soglie, sblocchi) sono in
// web/js/livelli.js, condiviso con il sito. Qui solo il registro nel database.
//
// Registro xp_eventi: una riga per evento con una chiave unica (es. "p:<mercato>:<id>" = puntata fatta), quindi ogni
// evento conta una volta sola anche con richieste ripetute o in parallelo. Le righe le scrivono trigger SQL sulle tabelle
// di gioco (puntate, sostegni, pronostici, ordini e fine partita del Risiko), così l'XP arriva nello stesso momento delle
// monete e senza codice in più nelle richieste. Il trigger del registro applica il tetto giornaliero (giorno italiano
// circa: UTC+1) e aggiorna giocatori.xp. Le righe con giorno "storico" (recupero una tantum dello storico) non hanno tetto.
const LIV = require("../web/js/livelli.js");

const X = LIV.XP;
const GIORNO = "date('now', '+1 hour')";
const evento = (chiave, id, xp, giorno = GIORNO) =>
  `INSERT OR IGNORE INTO xp_eventi (chiave, id, giorno, xp) VALUES (${chiave}, ${id}, ${giorno}, ${xp});`;

// registro e tetto (si crea con lo schema principale, dopo la colonna giocatori.xp)
const BASE = [
  "CREATE TABLE IF NOT EXISTS xp_eventi (chiave TEXT PRIMARY KEY, id TEXT NOT NULL, giorno TEXT NOT NULL, xp INTEGER NOT NULL, dato INTEGER)",
  "CREATE INDEX IF NOT EXISTS xp_eventi_giorno ON xp_eventi (id, giorno)",
  `CREATE TRIGGER IF NOT EXISTS xp_eventi_tetto AFTER INSERT ON xp_eventi BEGIN
    UPDATE xp_eventi SET dato = CASE WHEN NEW.giorno = 'storico' THEN NEW.xp ELSE MAX(0, MIN(NEW.xp, ${LIV.TETTO_GIORNO} -
      (SELECT COALESCE(SUM(dato), 0) FROM xp_eventi WHERE id = NEW.id AND giorno = NEW.giorno AND chiave <> NEW.chiave))) END
      WHERE chiave = NEW.chiave;
    UPDATE giocatori SET xp = xp + (SELECT dato FROM xp_eventi WHERE chiave = NEW.chiave) WHERE id = NEW.id;
  END`,
  // pronostico valutato (esito = monete date: 100 o più se giusto, 25 se l'impero è solo cresciuto)
  `CREATE TRIGGER IF NOT EXISTS xp_pronostico AFTER UPDATE OF esito ON pronostici
    WHEN OLD.esito IS NULL AND NEW.esito > 0 BEGIN
    ${evento("'pr:' || NEW.id || ':' || NEW.ep", "NEW.id", `CASE WHEN NEW.esito >= 100 THEN ${X.pronostico} ELSE ${X.pronosticoCresciuto} END`)}
  END`,
];

// puntate del Live (server/mercato-live.js)
const PUNTATE = [
  `CREATE TRIGGER IF NOT EXISTS xp_puntata AFTER INSERT ON live_puntate BEGIN
    ${evento("'p:' || NEW.mercato || ':' || NEW.id", "NEW.id", X.puntata)}
  END`,
  `CREATE TRIGGER IF NOT EXISTS xp_puntata_vinta AFTER UPDATE OF stato ON live_puntate
    WHEN OLD.stato = 'attesa' AND NEW.stato = 'vinta' BEGIN
    ${evento("'pv:' || NEW.mercato || ':' || NEW.id", "NEW.id", X.puntataVinta)}
  END`,
];

// sostegni del Live (diretta_aiuti): fatto, e dal lato che vince lo scontro
const SOSTEGNI = [
  `CREATE TRIGGER IF NOT EXISTS xp_sostegno AFTER INSERT ON diretta_aiuti BEGIN
    ${evento("'s:' || NEW.n", "NEW.id", X.sostegno)}
  END`,
  `CREATE TRIGGER IF NOT EXISTS xp_sostegno_vinto AFTER INSERT ON diretta BEGIN
    INSERT OR IGNORE INTO xp_eventi (chiave, id, giorno, xp)
      SELECT 'sv:' || n, id, ${GIORNO}, ${X.sostegnoVinto} FROM diretta_aiuti
      WHERE k = NEW.k AND lato = json_extract(NEW.riga, '$.tiro.vince')
        AND n IN (SELECT value FROM json_each(NEW.riga, '$.aiuti'));
  END`,
];

// Risiko (server/partite.js): turno confermato, partita finita, vittoria (contro persone: Multiplayer)
const RISIKO = [
  "CREATE INDEX IF NOT EXISTS pot_ordini_profilo ON pot_ordini (id)",
  `CREATE TRIGGER IF NOT EXISTS xp_turno AFTER INSERT ON pot_ordini BEGIN
    ${evento("'t:' || NEW.codice || ':' || NEW.turno || ':' || NEW.id", "NEW.id", X.turno)}
  END`,
  `CREATE TRIGGER IF NOT EXISTS xp_partita AFTER UPDATE OF fase ON pot_stanze
    WHEN OLD.fase = 'partita' AND NEW.fase = 'fine' BEGIN
    INSERT OR IGNORE INTO xp_eventi (chiave, id, giorno, xp)
      SELECT 'f:' || NEW.codice || ':' || id, id, ${GIORNO}, ${X.partita} FROM pot_membri WHERE codice = NEW.codice;
    INSERT OR IGNORE INTO xp_eventi (chiave, id, giorno, xp)
      SELECT 'v:' || NEW.codice || ':' || id, id, ${GIORNO}, CASE WHEN NEW.tipo = 'multi' THEN ${X.vittoriaMulti} ELSE ${X.vittoria} END
      FROM pot_membri WHERE codice = NEW.codice AND posto = json_extract(NEW.partita, '$.fine.p');
  END`,
];

// recupero dello storico, una volta per archivio (tabella regali, come i regali di monete): chi era già iscritto parte dal
// livello che ha meritato, e chi ha già giocato al Risiko almeno dal livello 5 (tiene le carte che usava già).
async function storico(DB) {
  const K = "xp_storico";
  if (await DB.prepare("SELECT 1 FROM regali WHERE k = ?").bind(K).first()) return;
  const { results } = await DB.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all();
  const c = new Set((results || []).map((x) => x.name));
  const no = `NOT EXISTS (SELECT 1 FROM regali WHERE k = '${K}')`;
  const q = [];
  const da = (sel) => q.push(`INSERT OR IGNORE INTO xp_eventi (chiave, id, giorno, xp) ${sel} AND ${no}`);
  da(`SELECT 'pr:' || id || ':' || ep, id, 'storico', CASE WHEN esito >= 100 THEN ${X.pronostico} ELSE ${X.pronosticoCresciuto} END FROM pronostici WHERE esito > 0`);
  if (c.has("live_puntate")) {
    da(`SELECT 'p:' || mercato || ':' || id, id, 'storico', ${X.puntata} FROM live_puntate WHERE 1`);
    da(`SELECT 'pv:' || mercato || ':' || id, id, 'storico', ${X.puntataVinta} FROM live_puntate WHERE stato = 'vinta'`);
  }
  if (c.has("diretta_aiuti")) da(`SELECT 's:' || n, id, 'storico', ${X.sostegno} FROM diretta_aiuti WHERE stato <> 'rimborsato'`);
  if (c.has("pot_ordini")) da(`SELECT 't:' || codice || ':' || turno || ':' || id, id, 'storico', ${X.turno} FROM pot_ordini WHERE 1`);
  if (c.has("pot_stanze") && c.has("pot_membri")) {
    da(`SELECT 'f:' || s.codice || ':' || m.id, m.id, 'storico', ${X.partita} FROM pot_stanze s JOIN pot_membri m ON m.codice = s.codice WHERE s.fase = 'fine'`);
    da(`SELECT 'v:' || s.codice || ':' || m.id, m.id, 'storico', CASE WHEN s.tipo = 'multi' THEN ${X.vittoriaMulti} ELSE ${X.vittoria} END
      FROM pot_stanze s JOIN pot_membri m ON m.codice = s.codice WHERE s.fase = 'fine' AND m.posto = json_extract(s.partita, '$.fine.p')`);
  }
  if (c.has("pot_ordini")) {
    const l5 = LIV.SOGLIE[4];
    da(`SELECT 'min5:' || id, id, 'storico', ${l5} - xp FROM giocatori WHERE xp < ${l5} AND id IN (SELECT id FROM pot_ordini)`);
  }
  q.push(`INSERT OR IGNORE INTO regali (k, creato) VALUES ('${K}', '${new Date().toISOString()}')`);
  await DB.batch(q.map((x) => DB.prepare(x)));
}

// ritorno giornaliero (dalla richiesta del profilo, /api/io)
const giorno = (DB, id) => DB.prepare(`INSERT OR IGNORE INTO xp_eventi (chiave, id, giorno, xp)
  VALUES ('g:' || ? || ':' || ${GIORNO}, ?, ${GIORNO}, ?)`).bind(id, id, X.giorno).run();

const oggi = async (DB, id) => (await DB.prepare(`SELECT COALESCE(SUM(dato), 0) AS n FROM xp_eventi WHERE id = ? AND giorno = ${GIORNO}`).bind(id).first()).n;

// stato per il profilo: livello, soglie, carte; con l'XP di oggi e il tetto
async function vista(DB, g) {
  return { ...LIV.stato(g.xp || 0), oggi: await oggi(DB, g.id), tetto: LIV.TETTO_GIORNO };
}

module.exports = { LIV, BASE, PUNTATE, SOSTEGNI, RISIKO, storico, giorno, vista };
