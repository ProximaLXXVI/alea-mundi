// Lanci brevi nel mondo live. La decisione e l'esito dipendono dal numero del lancio,
// dai dati del mondo e dalle azioni registrate entro la sua scadenza.
(function (root) {
  "use strict";
  const PATCH = typeof module !== "undefined" && module.exports ? require("./patch.js") : root.GD_PATCH;
  const DIR = typeof module !== "undefined" && module.exports ? require("./diretta.js") : root.GD_DIRETTA;
  const MINUTO = 60000, GIORNO = 24 * 60 * MINUTO;
  const NUCLEARE = { volo: 5 * MINUTO, contaminazione: 40, danno: 10, forza: 0.7, ostilita: 100 };
  const PAESI = /^[A-Za-z0-9_-]{1,12}$/, ID = /^[0-9a-f]{32}$/;
  const LANCIA = { conq: 0.95, para: 0.85, opp: 0.65, prud: 0.35, paci: 0.08 };
  const LANCIA_M = { conq: 0.97, para: 0.9, opp: 0.8, prud: 0.55, paci: 0.2 };
  const BASE_URANIO = new Set("KAZ NAM CAN AUS UZB RUS NER CHN UKR ZAF USA MNG".split(" "));
  const schemaPerDb = new WeakMap();

  function dado(n, canale) {
    let x = (n + Math.imul(canale, 0x9e3779b9)) >>> 0;
    x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
    x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
    return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
  }

  function partenza(lancio) {
    if (lancio.fonte) return { stato: "attivo", arriva: lancio.parte + NUCLEARE.volo };
    const tipo = lancio.tipo, t = tipo === "nucleare" ? LANCIA : LANCIA_M;
    const consente = dado(lancio.n, 1) < (t[lancio.capo] ?? t.opp);
    const minuti = tipo === "nucleare" ? 6 + Math.floor(dado(lancio.n, 2) * 3) : 3;
    return { stato: consente ? "attivo" : "rifiutato", arriva: consente ? lancio.parte + minuti * MINUTO : lancio.parte };
  }

  function esitoAllaScadenza(lancio, rinforzi, scudi) {
    if (lancio.fonte) return { att: lancio.att, dif: lancio.dif, esito: "colpito" };
    // Andrea 23/11 ("il missile che ho pagato è stato intercettato da solo"): senza difensori né scudo la difesa del paese
    // conta poco (un quarto della base: missile ~89% a segno, testata ~95%); a intercettare sono gli spettatori e gli scudi
    const forze = { att: lancio.costo, dif: Math.round(lancio.base * 0.25) };
    for (const r of rinforzi) if (r.creato < lancio.arriva && r.creato >= lancio.parte) forze[r.lato] += r.punti;
    const protetto = lancio.scudoFino > lancio.arriva ||
      scudi.some((s) => s.o === lancio.bersaglio && s.creato <= lancio.arriva && s.fino > lancio.arriva);
    if (protetto) forze.dif += lancio.tipo === "nucleare" ? 6000 : 400;
    return { ...forze, esito: dado(lancio.n, 3) < forze.att / (forze.att + forze.dif) ? "colpito" : "intercettato" };
  }

  function schema(DB) {
    if (!schemaPerDb.has(DB)) {
      const definizioni = [
        "CREATE TABLE IF NOT EXISTS lanci_live (n INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL, tipo TEXT NOT NULL, da TEXT NOT NULL, a TEXT NOT NULL, bersaglio TEXT NOT NULL, stagione INTEGER NOT NULL, capo TEXT NOT NULL, parte INTEGER NOT NULL, arriva INTEGER NOT NULL DEFAULT 0, stato TEXT NOT NULL, costo INTEGER NOT NULL, base INTEGER NOT NULL, scudoFino INTEGER NOT NULL, att INTEGER NOT NULL, dif INTEGER NOT NULL, versione INTEGER NOT NULL DEFAULT 0, premio INTEGER NOT NULL, inflR INTEGER NOT NULL, inflC INTEGER NOT NULL)",
        "CREATE INDEX IF NOT EXISTS lanci_live_stato ON lanci_live (stato, arriva)",
        "CREATE INDEX IF NOT EXISTS lanci_live_stagione ON lanci_live (stagione,n)",
        "CREATE TABLE IF NOT EXISTS lanci_live_rinforzi (x INTEGER NOT NULL, id TEXT NOT NULL, lato TEXT NOT NULL, punti INTEGER NOT NULL, creato INTEGER NOT NULL, PRIMARY KEY (x,id,lato))",
        "CREATE TABLE IF NOT EXISTS lanci_live_scudi (n INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL, o TEXT NOT NULL, stagione INTEGER NOT NULL, costo INTEGER NOT NULL, creato INTEGER NOT NULL, fino INTEGER NOT NULL)",
        "CREATE INDEX IF NOT EXISTS lanci_live_scudi_mercato ON lanci_live_scudi (stagione,o,fino)",
        "CREATE TABLE IF NOT EXISTS lanci_live_contraerea (x INTEGER PRIMARY KEY, id TEXT NOT NULL, costo INTEGER NOT NULL, creato INTEGER NOT NULL)",
        `CREATE TRIGGER IF NOT EXISTS lanci_live_abbatti AFTER INSERT ON lanci_live_contraerea BEGIN
          UPDATE giocatori SET punti = punti - NEW.costo WHERE id = NEW.id;
          UPDATE lanci_live SET stato = 'intercettato' WHERE n = NEW.x AND stato = 'attivo';
        END`,
        "CREATE TABLE IF NOT EXISTS lanci_live_rimborsi (n INTEGER PRIMARY KEY, punti INTEGER NOT NULL)",
        `CREATE TRIGGER IF NOT EXISTS lanci_live_rimborso AFTER UPDATE OF stato ON lanci_live
        WHEN OLD.stato = 'attivo' AND NEW.stato = 'intercettato' BEGIN
          INSERT INTO lanci_live_rimborsi (n, punti) VALUES (NEW.n, NEW.costo / 2);
          UPDATE giocatori SET punti = punti + NEW.costo / 2 WHERE id = NEW.id;
        END`,
        `CREATE TRIGGER IF NOT EXISTS lanci_live_spesa AFTER INSERT ON lanci_live BEGIN
          UPDATE giocatori SET punti = punti - NEW.costo WHERE id = NEW.id;
        END`,
        `CREATE TRIGGER IF NOT EXISTS lanci_live_spesa_rinforzo AFTER INSERT ON lanci_live_rinforzi BEGIN
          UPDATE giocatori SET punti = punti - NEW.punti WHERE id = NEW.id;
          UPDATE lanci_live SET versione = versione + 1, att = att + CASE NEW.lato WHEN 'att' THEN NEW.punti ELSE 0 END,
            dif = dif + CASE NEW.lato WHEN 'dif' THEN NEW.punti ELSE 0 END WHERE n = NEW.x;
        END`,
        `CREATE TRIGGER IF NOT EXISTS lanci_live_spesa_scudo AFTER INSERT ON lanci_live_scudi BEGIN
          UPDATE giocatori SET punti = punti - NEW.costo WHERE id = NEW.id;
        END`,
        // Come segnaEseguiti: rimborso se il leader rifiuta e premio doppio per chi ha rinforzato la parte vincente.
        // La transizione e il conto punti sono nella stessa transazione SQLite.
        `CREATE TRIGGER IF NOT EXISTS lanci_live_premi AFTER UPDATE OF stato ON lanci_live
        WHEN NEW.stato IN ('rifiutato','colpito','intercettato') AND OLD.stato IN ('preparazione','attivo') BEGIN
          UPDATE giocatori SET punti = punti + CASE NEW.stato WHEN 'rifiutato' THEN NEW.costo ELSE 0 END,
            influenza = influenza + CASE NEW.stato WHEN 'colpito' THEN NEW.inflC ELSE 0 END WHERE id = NEW.id;
          UPDATE giocatori SET punti = punti + NEW.premio * (
            SELECT punti FROM lanci_live_rinforzi WHERE x = NEW.n AND id = giocatori.id
            AND lato = CASE NEW.stato WHEN 'colpito' THEN 'att' ELSE 'dif' END AND creato < NEW.arriva
          ), influenza = influenza + NEW.inflR WHERE NEW.stato IN ('colpito','intercettato') AND id IN (
            SELECT id FROM lanci_live_rinforzi WHERE x = NEW.n AND lato = CASE NEW.stato WHEN 'colpito' THEN 'att' ELSE 'dif' END AND creato < NEW.arriva
          );
        END`,
      ];
      const prepara = async () => {
        await DB.batch(definizioni.map((q) => DB.prepare(q)));
        const { results } = await DB.prepare("PRAGMA table_info(lanci_live)").all();
        if (!results.some((x) => x.name === "fonte")) {
          try { await DB.prepare("ALTER TABLE lanci_live ADD COLUMN fonte TEXT").run(); }
          catch (e) { if (!String(e.message).includes("duplicate column name")) throw e; }
        }
      };
      schemaPerDb.set(DB, prepara().catch((e) => { schemaPerDb.delete(DB); throw e; }));
    }
    return schemaPerDb.get(DB);
  }

  async function avanza(DB, ora) {
    const { results: prepara } = await DB.prepare("SELECT * FROM lanci_live WHERE stato = 'preparazione'").all();
    for (const l of prepara) {
      const x = partenza(l);
      await DB.prepare("UPDATE lanci_live SET stato = ?, arriva = ? WHERE n = ? AND stato = 'preparazione'").bind(x.stato, x.arriva, l.n).run();
    }
    for (let i = 0; i < 3; i++) {
      const { results: scaduti } = await DB.prepare("SELECT * FROM lanci_live WHERE stato = 'attivo' AND arriva <= ? ORDER BY arriva, n LIMIT 30").bind(ora).all();
      if (!scaduti.length) break;
      for (const l of scaduti) {
        if (l.fonte) {
          await DB.prepare("UPDATE lanci_live SET stato = 'colpito' WHERE n = ? AND stato = 'attivo'")
            .bind(l.n).run();
          continue;
        }
        const [r, sc] = await Promise.all([
          DB.prepare("SELECT lato, punti, creato FROM lanci_live_rinforzi WHERE x = ?").bind(l.n).all(),
          DB.prepare("SELECT n, o, creato, fino FROM lanci_live_scudi WHERE stagione = ? AND o = ? AND creato <= ? AND fino > ? ORDER BY n DESC LIMIT 1")
            .bind(l.stagione, l.bersaglio, l.arriva, l.arriva).first(),
        ]);
        const x = esitoAllaScadenza(l, r.results, sc ? [sc] : []);
        await DB.prepare(`UPDATE lanci_live SET stato = ?, att = ?, dif = ?
          WHERE n = ? AND stato = 'attivo' AND versione = ? AND ? = COALESCE((
            SELECT MAX(n) FROM lanci_live_scudi WHERE stagione = ? AND o = ? AND creato <= ? AND fino > ?
          ),0)`).bind(x.esito, x.att, x.dif, l.n, l.versione, sc?.n || 0, l.stagione, l.bersaglio, l.arriva, l.arriva).run();
      }
    }
  }

  const vista = (l, id, applicati) => {
    const esito = l.stato === "attivo" ? undefined : l.stato;
    return { n: l.n, tipo: l.tipo, da: l.da, a: l.a, parte: l.parte, arriva: l.arriva, stato: esito || "in volo",
      att: l.att, dif: l.dif,
      ...(l.fonte ? { aereo: true, fonte: l.fonte, bersaglio: l.bersaglio,
        ...(l.abbattuto ? { abbattuto: l.abbattuto } : {}),
        ...(applicati?.has(l.n) ? { applicato: true } : {}) } : {}), ...(esito ? { esito } : {}), ...(id && l.id === id ? { mio: true } : {}) };
  };

  async function statoMondo(ctx, u) {
    if (!PATCH || typeof u.file !== "string" || !/^episodi\/S\d+E\d+\.json$/.test(u.file)) return {};
    const r = await ctx.env.ASSETS.fetch(new Request(new URL("/dati/" + u.file, ctx.request.url)));
    if (!r.ok) return {};
    const e = await r.json(), campi = ["lead", "dip", "scudo", "ispez", "ris"], st = {};
    for (const k of campi) if (Object.hasOwn(e.inizio || {}, k)) st[k] = e.inizio[k];
    for (const p of e.passi || []) {
      const aggiornamento = {};
      for (const k of campi) if (Object.hasOwn(p.patch || {}, k)) aggiornamento[k] = p.patch[k];
      PATCH.apply(st, aggiornamento);
    }
    return st;
  }

  function puoNucleare(o, st, u) {
    if (st.ispez?.[o] >= u.round) return false;
    const alleati = new Set([o]);
    for (const [k, r] of Object.entries(st.dip || {})) {
      if (r.t !== "ally" || r.until < u.round) continue;
      const [a, b] = k.split("|");
      if (a === o) alleati.add(b);
      if (b === o) alleati.add(a);
    }
    return Object.entries(u.mappa).some(([id, chi]) => alleati.has(chi) && (BASE_URANIO.has(id) || st.ris?.[id]?.includes("uranio")));
  }

  async function http(ctx, via, { ultimo, corpo, json, giocatore, INT, PREMIO_RINFORZO, INFL, inAttesa }) {
    const { request, env: { DB } } = ctx, ora = Date.now(), url = new URL(request.url);
    const [u] = await Promise.all([ultimo(ctx), schema(DB)]);
    await avanza(DB, ora);
    if (request.method === "GET" && via === "lanci") {
      const id = url.searchParams.get("id");
      const dal = Number(url.searchParams.get("dal")) || ora - GIORNO;
      const { results } = await DB.prepare(`SELECT l.*, c.creato AS abbattuto FROM lanci_live l
        LEFT JOIN lanci_live_contraerea c ON c.x = l.n WHERE l.stagione = ? AND
        (l.stato = 'attivo' OR (l.stato <> 'preparazione' AND l.arriva >= ?)) ORDER BY l.n DESC LIMIT 120`)
        .bind(u?.stagione || 0, dal).all();
      const applicati = new Set(u?.diretta?.classica?.lanciApplicati || []);
      const { results: scudi } = await DB.prepare("SELECT o, MAX(fino) AS fino FROM lanci_live_scudi WHERE stagione = ? AND fino > ? GROUP BY o")
        .bind(u?.stagione || 0, ora).all();
      return json({ ora, lanci: results.map((x) => vista(x, id, applicati)), scudi, costoContraerea: INT.CONTRAEREA });
    }
    if (request.method !== "POST" || !["lanci", "lanci/contraerea", "lanci/difendi", "lanci/rinforza"].includes(via)) return json({ errore: "non trovato" }, 404);

    const b = await corpo(request);
    if (!b || !ID.test(String(b.id || "")) || !await giocatore(ctx, b.id, false)) return json({ errore: "profilo non valido" }, 400);
    if (!u?.live || u.stagioneFinita || !u.mappa || !Number.isInteger(u.round)) return json({ errore: "turno live non disponibile" }, 409);

    if (via === "lanci/contraerea") {
      const n = b.n, costo = INT.CONTRAEREA;
      if (!Number.isSafeInteger(n) || n <= 0) return json({ errore: "volo non valido" }, 400);
      const mia = await DB.prepare("SELECT id FROM lanci_live_contraerea WHERE x = ?").bind(n).first();
      if (mia?.id === b.id) return json({ ok: true, n, ripetuto: true });
      const fermo = inAttesa && await inAttesa(DB, b.id, u, "contraerea");
      if (fermo) return fermo;
      const r = await DB.prepare(`INSERT OR IGNORE INTO lanci_live_contraerea (x,id,costo,creato)
        SELECT n, ?, ?, ? FROM lanci_live WHERE n = ? AND stagione = ? AND fonte IS NOT NULL AND stato = 'attivo'
        AND parte <= ? AND arriva > ? AND (SELECT punti FROM giocatori WHERE id = ?) >= ?`)
        .bind(b.id, costo, ora, n, u.stagione, ora, ora, b.id, costo).run();
      if (!r.meta.changes) {
        const gia = await DB.prepare("SELECT id FROM lanci_live_contraerea WHERE x = ?").bind(n).first();
        if (gia?.id === b.id) return json({ ok: true, n, ripetuto: true });
        return json({ errore: "volo non disponibile o saldo insufficiente" }, 409);
      }
      return json({ ok: true, n });
    }

    if (via === "lanci/difendi" || via === "lanci/rinforza") {
      const n = Number(b.n), pt = Number(b.punti), lato = via === "lanci/difendi" ? "dif" : "att";
      if (!Number.isSafeInteger(n) || n <= 0 || !Number.isInteger(pt) || pt < INT.RINFORZO[0] || pt > INT.RINFORZO[1]) return json({ errore: "rinforzo non valido" }, 400);
      const r = await DB.prepare(`INSERT OR IGNORE INTO lanci_live_rinforzi (x,id,lato,punti,creato) SELECT ?,?,?,?,?
        WHERE EXISTS (SELECT 1 FROM lanci_live WHERE n = ? AND stagione = ? AND stato = 'attivo' AND fonte IS NULL AND parte <= ? AND arriva > ?)
        AND (SELECT punti FROM giocatori WHERE id = ?) >= ?`).bind(n,b.id,lato,pt,ora,n,u.stagione,ora,ora,b.id,pt).run();
      if (!r.meta.changes) {
        const gia = await DB.prepare("SELECT punti FROM lanci_live_rinforzi WHERE x = ? AND id = ? AND lato = ?").bind(n,b.id,lato).first();
        if (gia?.punti === pt) return json({ ok: true, n, stato: "accettato", ripetuto: true });
        return json({ errore: "volo scaduto, rinforzo presente o punti insufficienti" }, 409);
      }
      return json({ ok: true, n, stato: "accettato" });
    }

    const { tipo, da, a } = b;
    if (tipo !== "nucleare" || typeof da !== "string" || typeof a !== "string" ||
        !PAESI.test(da) || !PAESI.test(a) || !Object.hasOwn(u.mappa, da) || !Object.hasOwn(u.mappa, a) ||
        !u.mappa[da] || !u.mappa[a]) return json({ errore: "lanciatore o bersaglio non valido" }, 400);
    const ultima = await DB.prepare("SELECT riga FROM diretta ORDER BY k DESC LIMIT 1").first();
    const riga = ultima ? JSON.parse(ultima.riga) : null;
    const proprietari = { ...u.mappa, ...(riga?.turno === u.id ? riga.presi : {}) };
    const fonte = proprietari[da], bersaglio = proprietari[a], T = INT.ATTACCHI[tipo];
    if (fonte === bersaglio) return json({ errore: "lanciatore o bersaglio non valido" }, 400);
    const precedente = await DB.prepare("SELECT * FROM lanci_live WHERE id = ? AND stagione = ? AND stato = 'attivo' LIMIT 1")
      .bind(b.id, u.stagione).first();
    if (precedente && precedente.tipo === tipo && precedente.da === da && precedente.a === a) return json({ ok: true, ...vista(precedente, b.id) });
    const zone = u.diretta?.classica?.zoneNucleari || {};
    const { results: impatti } = await DB.prepare(`SELECT a, arriva FROM lanci_live
      WHERE stagione = ? AND fonte IS NOT NULL AND stato = 'colpito' AND a IN (?,?) AND arriva > ?`)
      .bind(u.stagione, da, a, ora - (NUCLEARE.contaminazione + 1) * DIR.CADENZA_LIVE).all();
    if ([da, a].some((t) => zone[t]?.fino > ora) ||
        impatti.some((x) => finoNucleare(x.arriva, NUCLEARE.contaminazione) > ora))
      return json({ errore: "regione contaminata", codice: "contaminata" }, 409);
    const st = await statoMondo(ctx, u);
    if (tipo === "nucleare" && !puoNucleare(fonte, st, { ...u, mappa: proprietari })) return json({ errore: "servono uranio disponibile e via libera dagli ispettori" }, 409);
    const fermo = inAttesa && await inAttesa(DB, b.id, u, "nucleare");
    if (fermo) return fermo;
    const s = st.scudo?.[bersaglio];
    const inizioProssimo = Date.parse(u.prossimo) || ora + 30 * MINUTO;
    const scudoFino = s >= u.round ? inizioProssimo + (s - u.round) * 30 * MINUTO : 0;
    const r = await DB.prepare(`INSERT INTO lanci_live (id,tipo,da,a,bersaglio,stagione,capo,parte,stato,costo,base,scudoFino,att,dif,premio,inflR,inflC,fonte)
      SELECT ?,?,?,?,?,?,?,?,'preparazione',?,?,?,?,?,?,?,?,?
      WHERE (SELECT punti FROM giocatori WHERE id = ?) >= ?
      AND NOT EXISTS (SELECT 1 FROM lanci_live WHERE id = ? AND stagione = ? AND stato IN ('attivo','preparazione'))
      AND (SELECT COUNT(*) FROM lanci_live WHERE stagione = ? AND stato IN ('attivo','preparazione')) < ?
      AND (SELECT COUNT(*) FROM lanci_live WHERE stagione = ? AND a = ? AND stato IN ('attivo','preparazione')) < ?`)
      .bind(b.id,tipo,da,a,bersaglio,u.stagione,st.lead?.[fonte]?.c || "opp",ora,T.costo,T.base,scudoFino,T.costo,T.base,
        PREMIO_RINFORZO,INFL.RINFORZO,INFL.COLPITO,fonte,b.id,T.costo,b.id,u.stagione,u.stagione,INT.MAX_ATTACCHI,u.stagione,a,INT.MAX_SU_BERSAGLIO).run();
    if (!r.meta.changes) return json({ errore: "limite di lanci o punti insufficienti" }, 409);
    await avanza(DB, ora);
    const l = await DB.prepare("SELECT * FROM lanci_live WHERE n = ?").bind(r.meta.last_row_id).first();
    return json({ ok: true, ...vista(l, b.id) });
  }

  // La durata si misura dalla prima battaglia utile, una ogni tre minuti anche fra due episodi.
  function finoNucleare(arriva, round) {
    return (Math.ceil(arriva / DIR.CADENZA_LIVE) + round) * DIR.CADENZA_LIVE;
  }

  function impattoNucleare(G, x, a, da, eventi) {
    const st = G.state, cap = G.home?.(a) || G.capital(a);
    const vicini = new Set(Array.from(G.adj[x.a] || [], (t) => st.owner[t]));
    st.owner[x.a] = da;
    if (cap === x.a) G.trasferisciSede(a, cap);
    for (const q of vicini) if (q != null && q !== da) G.cambiaOstilita(da, q, NUCLEARE.ostilita);
    const zone = (st.zoneNucleari ||= {});
    zone[x.a] = { o: a, fino: finoNucleare(x.arriva, NUCLEARE.contaminazione),
      dannoFino: finoNucleare(x.arriva, NUCLEARE.danno) };
    for (const [t, z] of Object.entries(zone)) if (z.fino <= x.arriva) delete zone[t];
    const text = `Impatto nucleare: ${G.name(da)} conquista ${G.origName(x.a)}`;
    eventi.push({ type: "nucleare", o: da, ids: [x.a], text, aereo: true });
  }

  // Aggancio per server/episodio.js sul ramo di Claude: prima delle battaglie, leggi GET /api/lanci?dal=<inizio finestra>.
  // Passa gli esiti già registrati a questa funzione. I lanci brevi restano fuori da risolviAttacchi e dal suo secondo tiro.
  function applicaAlTurno(G, lista, INT) {
    const st = G.state, eventi = [];
    for (const x of lista || []) {
      if (!Number.isSafeInteger(x.n) || !["colpito", "intercettato"].includes(x.esito) ||
          !["missile", "nucleare"].includes(x.tipo)) continue;
      const fatti = (st.lanciBreviApplicati ||= {});
      if (fatti[x.n]) continue;
      fatti[x.n] = st.round;
      const a = st.owner[x.a], da = x.fonte ?? st.owner[x.da], T = INT.ATTACCHI[x.tipo];
      if (x.aereo) {
        if (x.esito === "intercettato") {
          eventi.push({ type: "difesa", o: a, ids: [x.a], text: `Contraerea nucleare: aereo abbattuto su ${G.origName(x.a)}`, aereo: true });
        } else if (a != null && da != null && a !== da && G.ownedBy(da).length) {
          impattoNucleare(G, x, a, da, eventi);
        }
        continue;
      }
      if (a == null || da == null || a === da) continue;
      if (!G.atWar(da, a)) G.setRel(da, a, { t: "war", n: 0, s: {} });
      G.cambiaOstilita(da, a, T.ostilita[x.esito]);
      const colpito = x.esito === "colpito", nuke = x.tipo === "nucleare";
      const text = colpito ? `${nuke ? "Testata" : "Missile"} di ${G.name(da)} su ${G.name(a)}: impatto` :
        `Lancio di ${G.name(da)} verso ${G.name(a)} intercettato`;
      eventi.push({ type: colpito ? nuke ? "nucleare" : "attacco" : "difesa", o: a, ids: [x.a], text, lancio: { da: x.da, k: x.tipo, ok: Number(colpito) } });
      if (!colpito) continue;
      const mods = (st.mods ||= {}), label = nuke ? "Attacco nucleare" : "Colpito da un missile";
      (mods[a] ||= []).push({ m: T.m, until: st.round + T.durata - 1, label });
      if (G.pol) { const p = G.pol(a); p.stab = Math.max(0, p.stab - T.stab); }
      if (nuke) {
        G.chron?.(da, text, "nucleare");
        INT.reazioneNucleare(G, da, a, eventi);
      } else ((st.press ||= {})[a] ||= []).push({ r: st.round, s: -1 });
    }
    return eventi;
  }

  async function storico(DB, id) {
    await schema(DB);
    const { results } = await DB.prepare(`SELECT l.n, l.tipo, l.a, l.da, l.stato, l.parte, l.arriva, l.att, l.dif, r.punti AS rimborso
      FROM lanci_live l LEFT JOIN lanci_live_rimborsi r ON r.n = l.n
      WHERE l.id = ? AND l.stato <> 'preparazione' ORDER BY l.n DESC LIMIT 5`).bind(id).all();
    return results.map((x) => ({
      n: x.n, tipo: x.tipo, a: x.a, da: x.da, stato: x.stato, creato: new Date(x.parte).toISOString(),
      quando: x.stato === "attivo" ? new Date(x.arriva).toISOString() : null,
      att: x.att, dif: x.dif, rimborso: x.rimborso || 0, rapido: true,
    }));
  }

  const api = { NUCLEARE, finoNucleare, partenza, esitoAllaScadenza, schema, avanza, http, applicaAlTurno, storico };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.GD_LANCI = api;
})(typeof window !== "undefined" ? window : this);
