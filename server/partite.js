const POT = require("../web/js/potenza-motore.js");
const XP = require("./esperienza.js");
const STILE = require("../web/js/potenza-stile.js");
const LIV = XP.LIV;

const ID = /^[0-9a-f]{32}$/;
const CODICE = /^[A-HJ-NP-Z2-9]{8}$/;
const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const nuovoCodice = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (x) => ALFABETO[x & 31]).join("");
const nuovoSeme = () => crypto.getRandomValues(new Uint32Array(1))[0] || 1;
const schemaPerDb = new WeakMap();

function schema(DB) {
  if (!schemaPerDb.has(DB)) {
    const definizioni = [
      `CREATE TABLE IF NOT EXISTS pot_stanze (codice TEXT PRIMARY KEY, capo TEXT NOT NULL, tipo TEXT NOT NULL,
        modo TEXT NOT NULL, posti INTEGER NOT NULL, secondi INTEGER NOT NULL, mondo TEXT NOT NULL,
        fase TEXT NOT NULL DEFAULT 'attesa', turno INTEGER NOT NULL DEFAULT 0, versione INTEGER NOT NULL DEFAULT 0,
        chiude INTEGER, partita TEXT, eventi TEXT, premi TEXT)`,
      `CREATE TABLE IF NOT EXISTS pot_membri (codice TEXT NOT NULL, id TEXT NOT NULL, posto INTEGER NOT NULL,
        nome TEXT NOT NULL, casa TEXT, bandiera TEXT, preset INTEGER, PRIMARY KEY (codice, id), UNIQUE(codice, posto))`,
      `CREATE TABLE IF NOT EXISTS pot_ordini (codice TEXT NOT NULL, turno INTEGER NOT NULL, id TEXT NOT NULL,
        posto INTEGER NOT NULL, piano TEXT NOT NULL, budget INTEGER NOT NULL, spesa INTEGER NOT NULL,
        premio INTEGER, PRIMARY KEY (codice, turno, id))`,
      `CREATE TABLE IF NOT EXISTS pot_mazzi (id TEXT NOT NULL, contesto TEXT NOT NULL, carte TEXT NOT NULL, PRIMARY KEY (id, contesto))`,
      `CREATE TRIGGER IF NOT EXISTS pot_membro_versione AFTER INSERT ON pot_membri BEGIN
        UPDATE pot_stanze SET versione = versione + 1 WHERE codice = NEW.codice;
      END`,
      `CREATE TRIGGER IF NOT EXISTS pot_ordine_spesa AFTER INSERT ON pot_ordini BEGIN
        UPDATE giocatori SET punti = punti - NEW.spesa WHERE id = NEW.id;
        UPDATE pot_stanze SET versione = versione + 1 WHERE codice = NEW.codice;
      END`,
      `CREATE TRIGGER IF NOT EXISTS pot_turno_premi AFTER UPDATE OF turno ON pot_stanze
        WHEN OLD.fase = 'partita' AND NEW.turno = OLD.turno + 1 BEGIN
        UPDATE pot_ordini SET premio = COALESCE(json_extract(NEW.premi, '$[' || posto || ']'), 0)
          WHERE codice = OLD.codice AND turno = OLD.turno AND premio IS NULL;
      END`,
      `CREATE TRIGGER IF NOT EXISTS pot_ordine_premio AFTER UPDATE OF premio ON pot_ordini
        WHEN OLD.premio IS NULL AND NEW.premio > 0 BEGIN
        UPDATE giocatori SET punti = punti + NEW.premio WHERE id = NEW.id;
      END`,
      ...XP.RISIKO, // 25/11: esperienza per turno, partita finita e vittoria
    ];
    // 25/11: stanze in cui il creatore dà tutte le carte a tutti (altrimenti ognuno ha le carte del suo livello)
    const pronto = DB.batch(definizioni.map((q) => DB.prepare(q))).then(async () => {
      const { results } = await DB.prepare("PRAGMA table_info(pot_stanze)").all();
      if (!results.some((x) => x.name === "tutte")) {
        try { await DB.prepare("ALTER TABLE pot_stanze ADD COLUMN tutte INTEGER NOT NULL DEFAULT 0").run(); }
        catch (err) { const { results: r } = await DB.prepare("PRAGMA table_info(pot_stanze)").all(); if (!r.some((x) => x.name === "tutte")) throw err; }
      }
    }).catch((err) => { schemaPerDb.delete(DB); throw err; });
    schemaPerDb.set(DB, pronto);
  }
  return schemaPerDb.get(DB);
}

const stanza = (DB, codice) => DB.prepare("SELECT * FROM pot_stanze WHERE codice = ?").bind(codice).first();
const membri = async (DB, codice) => (await DB.prepare("SELECT * FROM pot_membri WHERE codice = ? ORDER BY posto").bind(codice).all()).results;
const ordini = async (DB, room) => (await DB.prepare("SELECT * FROM pot_ordini WHERE codice = ? AND turno = ?").bind(room.codice, room.turno).all()).results;
const chiusura = (room, ora) => room.secondi ? ora + room.secondi * 1000 : null;

function profilo(body, mondo, xp = 0) {
  const nome = typeof body.nome === "string" ? body.nome.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 32) : "";
  const casa = [body.casa, body.casaPaese].find((id) => typeof id === "string" && mondo.ids.includes(id)) || null;
  // bandiere preimpostate: le prime 5 libere, più quelle sbloccate dal livello (livello 7: la sesta)
  const sbloccate = XP.LIV.stato(xp).bandiere;
  const preset = Number.isInteger(body.preset) && body.preset >= 0 && (body.preset < 5 || sbloccate.includes(body.preset)) ? body.preset : null;
  const bandiera = typeof body.bandiera === "string" && body.bandiera.length <= 390000 &&
    /^data:image\/(?:png|webp);base64,[a-z0-9+/]+={0,2}$/i.test(body.bandiera) ? body.bandiera : null;
  return { nome: nome || "Alea Mundi", casa, preset, bandiera };
}

function pianoValido(piano) {
  if (!piano || typeof piano !== "object" || !piano.metti || typeof piano.metti !== "object" ||
      Array.isArray(piano.metti) || !Array.isArray(piano.ordini) || !Array.isArray(piano.carte)) return false;
  return Object.entries(piano.metti).every(([id, n]) => /^[A-Z0-9]+$/.test(id) && Number.isSafeInteger(n)) &&
    piano.ordini.every((o) => o && typeof o.da === "string" && typeof o.a === "string" && Number.isSafeInteger(o.n) &&
      (o.para === undefined || typeof o.para === "boolean") && (o.ponte === undefined || typeof o.ponte === "boolean")) &&
    piano.carte.every((c) => c && (Object.hasOwn(POT.CARTE, c.c) || Object.hasOwn(POT.CARTE_V1, c.c))
      && (typeof c.t === "string" || Number.isInteger(c.t) || c.t === null));
}

async function leggiMazzo(DB, id, livello, room) {
  const contesto = room?.tutte ? "tutte" : "profilo";
  const disponibili = LIV.carteMazzo(livello, !!room?.tutte);
  const stanzaMazzo = room?.codice || contesto;
  const salvato = await DB.prepare(`SELECT carte FROM pot_mazzi WHERE id = ? AND contesto IN (?, ?, 'profilo')
    ORDER BY contesto = ? DESC, contesto = ? DESC LIMIT 1`).bind(id, stanzaMazzo, contesto, stanzaMazzo, contesto).first();
  const carte = LIV.mazzoPredefinito(disponibili, salvato ? JSON.parse(salvato.carte) : []);
  return { carte, disponibili };
}

async function salvaMazzo(DB, id, carte, room) {
  const contesto = room?.tutte ? "tutte" : "profilo";
  const scelta = JSON.stringify(carte);
  const profilo = DB.prepare(`INSERT INTO pot_mazzi (id, contesto, carte) VALUES (?, ?, ?)
    ON CONFLICT (id, contesto) DO UPDATE SET carte = excluded.carte`).bind(id, contesto, scelta);
  if (!room) { await profilo.run(); return true; }
  const scrivi = (chiave) => DB.prepare(`INSERT INTO pot_mazzi (id, contesto, carte) SELECT ?, ?, ? FROM pot_stanze
      WHERE codice = ? AND fase = 'attesa' ON CONFLICT (id, contesto) DO UPDATE SET carte = excluded.carte`).bind(id, chiave, scelta, room.codice);
  const risultati = await DB.batch([
    scrivi(room.codice), scrivi(contesto),
    DB.prepare("UPDATE pot_stanze SET versione = versione + 1 WHERE codice = ? AND fase = 'attesa'").bind(room.codice),
  ]);
  return !!risultati[0].meta?.changes;
}

async function avvia(DB, room, ora) {
  const umani = await membri(DB, room.codice);
  if (room.tipo === "multi" && umani.length < 2) return null;
  const mondo = JSON.parse(room.mondo);
  const { results: livelli } = await DB.prepare("SELECT m.posto, g.xp FROM pot_membri m JOIN giocatori g ON g.id = m.id WHERE m.codice = ?").bind(room.codice).all();
  const xpDi = new Map(livelli.map((x) => [x.posto, x.xp || 0]));
  const giocatori = await Promise.all(umani.map(async ({ id, posto, nome, casa, bandiera }) => ({ nome, casa, bandiera,
    carte: (await leggiMazzo(DB, id, LIV.livello(xpDi.get(posto)), room)).carte })));
  while (giocatori.length < room.posti) giocatori.push({ nome: `Bot ${giocatori.length + 1}`, bot: true });
  // bot al livello di chi gioca (Andrea 01/12): in Singleplayer il livello del giocatore, in Multiplayer la media dei
  // livelli in stanza; con "tutte le carte per tutti" anche i bot le hanno tutte
  const lv = umani.map(({ posto }) => LIV.livello(xpDi.get(posto)));
  const livelloBot = Math.round(lv.reduce((a, b) => a + b, 0) / Math.max(1, lv.length));
  const partita = POT.nuova(mondo, giocatori, { modo: room.modo, seed: nuovoSeme(), risiko: true, truppeIniz: 1,
    carteBot: LIV.carteMazzo(livelloBot, !!room.tutte) });
  for (const [i, m] of umani.entries()) {
    partita.pl[i].preset = m.preset;
  }
  STILE.generaBandiere(partita);
  await DB.prepare(`UPDATE pot_stanze SET fase = 'partita', turno = ?, chiude = ?, partita = ?, versione = versione + 1
    WHERE codice = ? AND fase = 'attesa' AND versione = ?`)
    .bind(partita.turno, chiusura(room, ora), JSON.stringify(partita), room.codice, room.versione).run();
  return stanza(DB, room.codice);
}

async function avanza(DB, room, ora) {
  if (room.fase !== "partita") return room;
  const partita = JSON.parse(room.partita);
  const inviati = await ordini(DB, room);
  const perPosto = new Map(inviati.map((x) => [x.posto, x]));
  const inAttesa = partita.pl.some((p) => !p.fuori && !p.bot && !p.abbandono && !perPosto.has(p.i));
  if (inAttesa && (room.chiude == null || room.chiude > ora)) return room;
  const mondo = JSON.parse(room.mondo);
  const piani = partita.pl.map((p) => {
    if (p.fuori) return null;
    if (p.bot || p.abbandono) return POT.bot(partita, mondo, p.i); // abbandono: gioca un bot al suo posto (Andrea 01/12)
    const inviato = perPosto.get(p.i);
    if (partita.v < 2) p.energia = inviato?.budget || 0;
    return inviato ? JSON.parse(inviato.piano) : null;
  });
  const eventi = POT.turno(partita, mondo, piani);
  const premi = partita.pl.map((p) => partita.v < 2 && perPosto.has(p.i) ? POT.creditoTurno(partita, p.i) : 0);
  const fase = partita.fine ? "fine" : "partita";
  await DB.prepare(`UPDATE pot_stanze SET fase = ?, turno = ?, chiude = ?, partita = ?, eventi = ?, premi = ?, versione = versione + 1
    WHERE codice = ? AND fase = 'partita' AND versione = ?`).bind(fase, partita.turno, partita.fine ? null : chiusura(room, ora),
    JSON.stringify(partita), JSON.stringify(eventi), JSON.stringify(premi), room.codice, room.versione).run();
  return stanza(DB, room.codice);
}

async function vista(DB, room, id, da = 0) {
  const partecipanti = await membri(DB, room.codice);
  const mio = partecipanti.find((m) => m.id === id);
  if (!mio) return null;
  const { punti } = await DB.prepare("SELECT punti FROM giocatori WHERE id = ?").bind(id).first();
  const mondo = JSON.parse(room.mondo);
  const partita = room.partita ? JSON.parse(room.partita) : null;
  if (partita) {
    if (!STILE.conAspetto(partita)) STILE.generaBandiere(partita);
    delete partita.seed;
    delete partita.opz.seed;
    if (partita.v < 2) partita.pl[mio.posto].energia = Math.min(partita.opz.energiaMax, punti);
    for (const p of partita.pl) if (p.i !== mio.posto) {
      delete p.carte;
      delete p.energia;
      delete p.ricariche;
      delete p.spiate;
      if (!partita.fine) delete p.obiettivo;
    }
  }
  const corrente = room.fase === "partita" ? await ordini(DB, room) : [];
  const ultimo = room.eventi && room.turno === da + 1
    ? { turno: da, eventi: JSON.parse(room.eventi), premio: JSON.parse(room.premi)[mio.posto] || 0 } : null;
  return { codice: room.codice, tipo: room.tipo, fase: room.fase, capo: room.capo === id, posto: mio.posto, posti: room.posti, tutte: !!room.tutte,
    turno: room.turno, chiude: room.chiude, ora: Date.now(), punti, partita, ultimo,
    ...(partita && da === 0 && !mondo.mappa ? { mondo } : {}),
    membri: partecipanti.map(({ posto, nome }) => ({ posto, nome, pronto: corrente.some((x) => x.posto === posto) })) };
}

function salvaAspetto(DB, room, partita) {
  return DB.prepare("UPDATE pot_stanze SET partita = ?, versione = versione + 1 WHERE codice = ? AND versione = ?")
    .bind(JSON.stringify(partita), room.codice, room.versione).run();
}

async function http(ctx, via, { json, giocatore }) {
  const { request, env: { DB, ASSETS } } = ctx;
  const url = new URL(request.url), ora = Date.now();
  const errore = (codice, status = 400) => json({ errore: codice }, status);
  const get = request.method === "GET", post = request.method === "POST";
  let b;
  if (post) {
    try {
      const testo = await request.text();
      const limite = via === "ordini" ? 45000 : 400000;
      if (testo.length > limite) return errore("richiesta");
      b = JSON.parse(testo);
    } catch { return errore("richiesta"); }
  }
  const id = post ? b?.id : url.searchParams.get("id");
  if (typeof id !== "string" || !ID.test(id)) return errore("profilo");
  await schema(DB);
  if (via === "mazzo" && (get || post)) {
    const codiceMazzo = post ? b.codice : url.searchParams.get("codice");
    if (codiceMazzo != null && (typeof codiceMazzo !== "string" || !CODICE.test(codiceMazzo))) return errore("stanza", 404);
    const room = codiceMazzo ? await stanza(DB, codiceMazzo) : null;
    if (codiceMazzo && (!room || !(await membri(DB, codiceMazzo)).some((m) => m.id === id))) return errore("stanza", 404);
    if (room && room.fase !== "attesa") return errore("turno", 409);
    const g = await DB.prepare("SELECT xp FROM giocatori WHERE id = ?").bind(id).first();
    const livello = LIV.livello(g?.xp);
    const mazzo = await leggiMazzo(DB, id, livello, room);
    if (post) {
      if (!LIV.mazzoValido(b.carte, mazzo.disponibili)) return errore("mazzo");
      if (!(await salvaMazzo(DB, id, b.carte, room))) return errore("turno", 409);
      mazzo.carte = b.carte;
    }
    return json({ livello, ...mazzo });
  }
  if (post && via === "crea") {
    if (!["solo", "multi"].includes(b.tipo) || !["rapida", "classica"].includes(b.modo) ||
        !Number.isInteger(b.posti) || b.posti < 2 || b.posti > 6 || ![0, 60, 90, 120].includes(b.secondi)) return errore("configurazione");
    const asset = await ASSETS.fetch(new Request(new URL("/js/potenza-mondo.json", url)));
    if (!asset.ok) return errore("mappa", 503);
    const g = await giocatore(ctx, id, true);
    if (!g) return errore("profilo", 429);
    const mondo = await asset.text(), p = profilo(b, JSON.parse(mondo), g.xp);
    if ((b.preset === -1 || b.bandiera != null) && !p.bandiera) return errore("bandiera");
    const codice = nuovoCodice(), secondi = b.tipo === "multi" && b.secondi === 0 ? 60 : b.secondi;
    await DB.batch([
      DB.prepare("INSERT INTO pot_stanze (codice, capo, tipo, modo, posti, secondi, mondo, tutte) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(codice, id, b.tipo, b.modo, b.posti, secondi, mondo, b.tipo === "multi" && b.tutte === true ? 1 : 0),
      DB.prepare("INSERT INTO pot_membri (codice, id, posto, nome, casa, bandiera, preset) VALUES (?, ?, 0, ?, ?, ?, ?)")
        .bind(codice, id, p.nome, p.casa, p.bandiera, p.preset),
    ]);
    let room = await stanza(DB, codice);
    if (room.tipo === "solo") room = await avvia(DB, room, ora);
    return json(await vista(DB, room, id));
  }
  const codice = get ? via : b?.codice;
  if ((!get && !post) || typeof codice !== "string" || !CODICE.test(codice)) return errore("stanza", 404);
  let room = await stanza(DB, codice);
  if (!room) return errore("stanza", 404);
  if (post && via === "entra") {
    if (room.tipo !== "multi") return errore("stanza", 404);
    const g = await giocatore(ctx, id, true);
    if (!g) return errore("profilo", 429);
    const p = profilo(b, JSON.parse(room.mondo), g.xp);
    if ((b.preset === -1 || b.bandiera != null) && !p.bandiera) return errore("bandiera");
    await DB.prepare(`INSERT OR IGNORE INTO pot_membri (codice, id, posto, nome, casa, bandiera, preset)
      SELECT s.codice, ?, (SELECT COUNT(*) FROM pot_membri WHERE codice = s.codice), ?, ?, ?, ?
      FROM pot_stanze s WHERE s.codice = ? AND s.fase = 'attesa'
      AND (SELECT COUNT(*) FROM pot_membri WHERE codice = s.codice) < s.posti`)
      .bind(id, p.nome, p.casa, p.bandiera, p.preset, codice).run();
    // chi rientra in una stanza ancora in attesa aggiorna nome, paese e bandiera (Andrea 01/12: restava quello del primo ingresso)
    await DB.batch([
      DB.prepare(`UPDATE pot_membri SET nome = ?, casa = ?, bandiera = ?, preset = ? WHERE codice = ? AND id = ?
        AND EXISTS (SELECT 1 FROM pot_stanze WHERE codice = ? AND fase = 'attesa')`)
        .bind(p.nome, p.casa, p.bandiera, p.preset, codice, id, codice),
      DB.prepare("UPDATE pot_stanze SET versione = versione + 1 WHERE codice = ? AND fase = 'attesa'").bind(codice),
    ]);
    const v = await vista(DB, await stanza(DB, codice), id);
    return v ? json(v) : errore("posti", 409);
  }
  const membro = await DB.prepare("SELECT posto FROM pot_membri WHERE codice = ? AND id = ?").bind(codice, id).first();
  if (!membro) return errore("stanza", 404);
  // uscita dalla stanza in attesa (Andrea 01/12: prima restavi nell'elenco degli altri). I posti si ricompattano
  // (il posto è l'indice della potenza in partita), il ruolo di capo passa al primo rimasto, la stanza vuota sparisce.
  if (post && via === "esci") {
    // a partita iniziata: un bot prende il comando della potenza (Andrea 01/12). Nome e bandiera restano.
    if (room.fase === "partita") {
      const partita = JSON.parse(room.partita);
      if (!partita.pl[membro.posto] || partita.pl[membro.posto].fuori) return json({ ok: true });
      partita.pl[membro.posto].abbandono = partita.turno;
      const fatto = await salvaAspetto(DB, room, partita);
      if (!fatto.meta?.changes) return errore("turno", 409);
      await avanza(DB, await stanza(DB, codice), ora);
      return json({ ok: true });
    }
    if (room.fase !== "attesa") return json({ ok: false });
    const fuori = "NOT EXISTS (SELECT 1 FROM pot_membri WHERE codice = ? AND id = ?)";
    await DB.batch([
      DB.prepare(`DELETE FROM pot_membri WHERE codice = ? AND id = ? AND EXISTS (SELECT 1 FROM pot_stanze WHERE codice = ? AND fase = 'attesa')`)
        .bind(codice, id, codice),
      DB.prepare(`UPDATE pot_membri SET posto = posto + 100 WHERE codice = ? AND posto > ? AND ${fuori}`).bind(codice, membro.posto, codice, id),
      DB.prepare(`UPDATE pot_membri SET posto = posto - 101 WHERE codice = ? AND posto >= 100 AND ${fuori}`).bind(codice, codice, id),
      DB.prepare(`UPDATE pot_stanze SET capo = COALESCE((SELECT id FROM pot_membri WHERE codice = ? ORDER BY posto LIMIT 1), capo),
        versione = versione + 1 WHERE codice = ? AND fase = 'attesa' AND ${fuori}`).bind(codice, codice, codice, id),
      DB.prepare(`DELETE FROM pot_stanze WHERE codice = ? AND fase = 'attesa' AND NOT EXISTS (SELECT 1 FROM pot_membri WHERE codice = ?)`)
        .bind(codice, codice),
    ]);
    return json({ ok: true });
  }
  if (post && via === "aspetto") {
    if (!room.partita || !Array.isArray(b.tavolozze) || b.tavolozze.length !== room.posti) return errore("richiesta");
    const partita = JSON.parse(room.partita);
    if (!STILE.conAspetto(partita)) {
      const tavolozze = b.tavolozze.map(STILE.valida);
      if (tavolozze.includes(null)) return errore("richiesta");
      STILE.generaBandiere(partita);
      STILE.assegnaColori(partita.pl, tavolozze);
      const aggiornato = await salvaAspetto(DB, room, partita);
      if (!aggiornato.meta?.changes) return errore("turno", 409);
    }
    return json({ colori: partita.pl.map((p) => p.colore) });
  }
  if (get) {
    room = await avanza(DB, room, ora);
    return json(await vista(DB, room, id, Number(url.searchParams.get("da")) || 0));
  }
  if (via === "avvia") {
    if (room.capo !== id) return errore("capo", 403);
    if (room.fase === "attesa") room = await avvia(DB, room, ora);
    return room && room.fase !== "attesa" ? json(await vista(DB, room, id)) : errore("attesa", 409);
  }
  if (via !== "ordini" || !Number.isSafeInteger(b.turno) || !pianoValido(b.piano)) return errore("richiesta");
  const precedente = await DB.prepare("SELECT 1 FROM pot_ordini WHERE codice = ? AND turno = ? AND id = ?").bind(codice, b.turno, id).first();
  if (precedente) return json(await vista(DB, await avanza(DB, room, ora), id, b.turno));
  if (room.fase !== "partita" || room.turno !== b.turno || (room.chiude != null && room.chiude <= ora)) return errore("turno", 409);
  const partita = JSON.parse(room.partita), posto = membro.posto;
  if (partita.pl[posto].fuori) return errore("eliminato", 409);
  const { punti } = await DB.prepare("SELECT punti FROM giocatori WHERE id = ?").bind(id).first();
  const budget = partita.v >= 2 ? partita.pl[posto].energia : Math.min(partita.opz.energiaMax, punti);
  partita.pl[posto].energia = budget;
  const legali = POT.valida(partita, JSON.parse(room.mondo), posto, b.piano);
  const spesa = partita.v >= 2 ? 0 : budget - legali.energia;
  if (legali.carte.length !== b.piano.carte.length + b.piano.ordini.filter((o) => o.para || o.ponte).length) return errore("carte", 409);
  const esito = await DB.prepare(`INSERT OR IGNORE INTO pot_ordini (codice, turno, id, posto, piano, budget, spesa)
    SELECT s.codice, s.turno, g.id, ?, ?, ?, ? FROM pot_stanze s JOIN giocatori g ON g.id = ?
    WHERE s.codice = ? AND s.fase = 'partita' AND s.turno = ? AND (s.chiude IS NULL OR s.chiude > ?) AND g.punti >= ?`)
    .bind(posto, JSON.stringify(b.piano), budget, spesa, id, codice, b.turno, Date.now(), spesa).run();
  if (!esito.meta?.changes) {
    const gia = await DB.prepare("SELECT 1 FROM pot_ordini WHERE codice = ? AND turno = ? AND id = ?").bind(codice, b.turno, id).first();
    if (!gia) return errore("saldo_turno", 409);
  }
  room = await avanza(DB, await stanza(DB, codice), Date.now());
  return json(await vista(DB, room, id, b.turno));
}

module.exports = { http };
