// Nuova interfaccia nel mondo vero (Andrea 05/12: "collegala al server del Live"). Va caricato PRIMA di zero.js.
// Il mondo viene da dati/ultimo.json + l'episodio del turno (come web/js/sito.js); le sfide, i dadi e le conquiste li decide
// il server (/api/diretta, server/diretta.js): qui si guardano e basta. Monete, sostegni, puntate, scommessa della stagione,
// alleanze e guerra forzata passano dall'API, con lo stesso profilo del sito (codice "alea.id" nel browser).
// zero.js usa window.ZERO_API solo se window.ZERO_LIVE (senza ?sim nell'indirizzo).
(function () {
  "use strict";
  if (/[?&]sim\b/.test(location.search)) return;
  const GD = window.GD, G = GD.game, M = GD.map, P = window.GD_PATCH;
  const ID_RE = /^[0-9a-f]{32}$/;
  let id = null;
  try {
    id = localStorage.getItem("alea.id");
    if (!ID_RE.test(id || "")) { id = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join(""); localStorage.setItem("alea.id", id); }
  } catch (e) { id = null; }
  // ritorno da "Entra con Google" (Andrea 06/12: account): ?google=ok|entra|annullato|errore|altro|spento (&t=biglietto).
  // "entra": l'account Google è già legato a un altro profilo → si ritira il suo codice e si ricarica con quello.
  let ritornoGoogle = null;
  try {
    const q = new URLSearchParams(location.search);
    if (q.get("google")) { ritornoGoogle = { g: q.get("google"), t: q.get("t") || "" }; history.replaceState(null, "", location.pathname); }
  } catch (e) { ritornoGoogle = null; }
  window.ZERO_GOOGLE = ritornoGoogle?.g || null;
  async function api(path, body) {
    try {
      const r = await fetch("api/" + path, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), credentials: "omit" } : { cache: "no-store", credentials: "omit" });
      const j = await r.json().catch(() => null);
      return r.ok ? (j || {}) : { errore: (j && j.errore) || "errore " + r.status, stato: r.status };
    } catch (e) { return { errore: "Rete non raggiungibile", stato: 0 }; }
  }
  const getJSON = async (u) => { const r = await fetch(u, { cache: "no-store" }); if (!r.ok) throw new Error(u + " " + r.status); return r.json(); };
  const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
  const el = (tag, cls, testo) => { const e = document.createElement(tag); if (cls) e.className = cls; if (testo != null) e.textContent = testo; return e; };
  const bottone = (cls, testo, fn) => { const b = el("button", cls, testo); b.type = "button"; if (fn) b.onclick = fn; return b; };
  const fmtN = (n) => String(Math.round(n * 100) / 100).replace(".", ",");
  const capOf = (o) => { const c = G.capital?.(o); return c && G.state.owner[c] === o ? c : G.ownedBy(o)[0]; };

  // ---------- bandiere disegnate dal server (stesso codice di sito.js) ----------
  const BAND = {};
  let legacy = false;
  function setBandiere(e) {
    for (const [k, p] of Object.entries(e?.bandiere || {})) {
      if (typeof p !== "string" || !/^bandiere\/[0-9a-f]{16}\.svg$/.test(p)) continue;
      BAND[k] = "dati/" + p;
      if (k.split("|").length <= 4) legacy = true;
    }
  }
  if (!GD.flagLib) GD.flagLib = { size: () => 0, get: () => null };
  if (!GD.flagComp) GD.flagComp = {};
  const compCache = {};
  G.compFlag = function (o) {
    const info = G.compInfo(o);
    if (!info.members.length) return null;
    const name = G.flagName(o), k = G.compKey(name, info);
    if (BAND[k]) return BAND[k];
    const base = info.bandieraUnione ? G.compInfo(o, true) : info;
    const prior = (info.bandieraUnione && (BAND[G.compKey(name, info, "unione-1")] || BAND[G.compKey(name, base)])) ||
      BAND[G.compKey(name, base, 4)] || BAND[G.compKey(name, base, 3)];
    if (prior) return prior;
    if (legacy) { const e = BAND[G.compKey(name, G.legacyCompInfo(o), true)]; if (e) return e; }
    if (GD.flagComp.render) {
      if (!(k in compCache)) { try { compCache[k] = GD.flagComp.render(GD.flagComp.recipe(name, info)); } catch (e) { compCache[k] = null; } }
      if (compCache[k]) return compCache[k];
    }
    return null;
  };
  let genP = null;
  function generatore() {
    if (!genP) genP = ["emblems.js", "armoria-charges.js", "armoria.js", "armoria-bbox.js", "flagderivata-dati.js", "flagderivata.js", "flagderivata-v4.js", "flagcomp.js"].reduce((pr, f) => pr.then(() => new Promise((res) => {
      const s = document.createElement("script"); s.src = "js/" + f; s.async = false; s.onload = res; s.onerror = res; document.head.append(s);
    })), Promise.resolve()).then(() => { M.refresh?.(); M.rebuild?.(); });
    return genP;
  }

  // ---------- stato ----------
  const S = { ultimo: null, ep: null, passi: [], fatti: 0, diretta: null, off: 0, giocato: -1, chiuso: -1, Z: null };
  const ora = () => Date.now() + S.off; // orologio del server
  const valido = (e) => e && e.v === 1 && e.inizio && e.inizio.owner && Array.isArray(e.passi);
  function applicaPatch(patch) {
    const n0 = Object.keys(G.state.owner).length;
    P.apply(G.state, patch);
    if (Object.keys(G.state.owner).length !== n0) G.buildAdj();
  }
  // momenti dell'episodio: nella diretta classica tutto quello che non è uno scontro vale subito
  function momenti(e) {
    const at0 = new Date(e.at).getTime();
    return e.passi.map((p, i) => ({ at: e.direttaClassica && p.k !== "scontro" ? at0 : p.t == null ? at0 : at0 + p.t * 1000, i }))
      .sort((a, b) => a.at - b.at);
  }
  // foto del TG inerente alla notizia (Andrea 05/12): tipo dell'evento del server → raccolta web/img/notizie (<tipo>-<area>)
  const FOTO_EV = { war: "guerra", attacco: "guerra", truce: "alleanza", peace: "alleanza", ally: "alleanza", coal: "alleanza", rival: "rottura",
    fall: "caduta", elim: "caduta", revolt: "proteste", civil: "proteste", coup: "proteste", trade: "economia", tradeclose: "economia", blockade: "economia",
    prezzo: "economia", stretto: "economia", economia: "economia", scienza: "internet", epidemia: "epidemia", salute: "salute", medicina: "medicina",
    meteo: "uragano", terremoto: "terremoto", nucleare: "nucleare", scoperta: "petrolio", rise: "unione", secession: "unione", cultura: "cultura",
    sport: "sport", archeo: "archeologia", ambiente: "ambiente" };
  const fotoEv = (e) => FOTO_EV[e.type] || FOTO_EV[e.k] || null;
  const testo = (t) => (t && typeof t === "object" ? t.it || t.en || "" : String(t || ""));
  // passi dell'episodio arrivati all'ora: cambiano il mondo; con notizie=true gli eventi vanno anche nell'Ultim'ora
  function passiDovuti(notizie) {
    let cambiato = false;
    while (S.fatti < S.passi.length && S.passi[S.fatti].at <= ora()) {
      const p = S.ep.passi[S.passi[S.fatti++].i];
      if (p.patch) { applicaPatch(p.patch); cambiato = true; }
      if (notizie && S.Z) for (const e of p.eventi || []) if (!e.minor && e.text) S.Z.cronaca(testo(e.text), e.o ?? null, "evento", e.ids?.[0] ?? null, e.type || "crisis", fotoEv(e));
    }
    return cambiato;
  }
  // proprietà decise dalla diretta (sfondamenti dopo il turno): come lampoProprieta in sito.js
  function proprieta(entrate) {
    const st = G.state, cambi = entrate.filter(([t, o]) => st.owner[t] != null && st.owner[t] !== o), capitali = new Map();
    for (const [t] of cambi) { const o = st.owner[t]; if (!capitali.has(o)) capitali.set(o, G.capital(o)); }
    for (const [t, o] of cambi) { st.owner[t] = o; if (st.exile?.[o] === t) { delete st.exile[o]; if (st.seat) delete st.seat[o]; } }
    for (const [o, c] of capitali) if (c && st.owner[c] !== o) G.trasferisciSede?.(o, c);
    if (cambi.length) G.buildAdj();
    return cambi;
  }
  const prese = (s) => (s?.sfondamento?.ids || (s?.sfondamento?.t ? [s.sfondamento.t] : []));
  function presiDiretta() {
    const r = S.diretta;
    if (!r?.presi || r.turno !== S.ep?.id) return false;
    // le terre delle sfide non ancora viste aspettano la loro animazione
    const attesa = new Set((r.scontri || []).filter((s) => s.k > S.giocato).flatMap(prese));
    return proprieta(Object.entries(r.presi).filter(([t]) => !attesa.has(t))).length > 0;
  }
  async function turno(u) {
    if (!/^episodi\/S\d{2}E\d{3}\.json$/.test(String(u.file))) throw new Error("percorso episodio non valido");
    const e = await getJSON("dati/" + u.file);
    if (!valido(e)) throw new Error("episodio non valido");
    S.ultimo = u; S.ep = e; setBandiere(e);
    if (window.GD_GENERA) {
      window.GD_GENERA.regole(G);
      if (u.live && window.GD_GENERA.regoleLive) { window.GD_GENERA.regoleLive(G); if (u.diretta?.classica) window.GD_GENERA.regoleDirettaClassica(G); }
    }
    G.state = P.clone(e.inizio);
    G.buildAdj();
    S.passi = momenti(e); S.fatti = 0;
    passiDovuti(false);
  }
  async function leggiDiretta() {
    const t0 = Date.now(), r = await api("diretta" + (id ? "?id=" + id : ""));
    if (!r || r.errore || !r.slot) return null;
    if (S.diretta && r.ora < S.diretta.ora) return null;
    S.off = r.ora - (t0 + Date.now()) / 2;
    S.diretta = r;
    // forza cambiata da sostegni e disordini (Andrea 06/12): per ogni nazione il prodotto dei moltiplicatori attivi, per colorarla
    window.ZERO_PROSSIMA = () => S.diretta?.prossimo?.at || null; // laboratorio: pulsante Battaglia ora
    window.ZERO_RILEGGI = () => leggiDiretta().then(dopoDiretta); // laboratorio: dopo un salto di tempo, subito i dati nuovi
    window.ZERO_MOD = (o) => { const l = S.diretta?.modifiche?.[o]; return l?.length ? l.reduce((t, x) => t * (x.m || 1), 1) : 1; };
    window.ZERO_MOD_TESTO = (o) => (S.diretta?.modifiche?.[o] || []).map((x) => `${x.tipo === "potenziamento" ? "Sostegno" : "Disordini"} ${x.m >= 1 ? "+" : "−"}${Math.round(Math.abs(x.m - 1) * 100)}%`).join(" · ");
    return r;
  }
  const API = {
    io: null,
    async carica(avanza) {
      if (await API.ritiraGoogle()) return new Promise(() => {}); // si ricarica col profilo legato a Google
      avanza?.(15, "Mi collego al mondo");
      const u = await getJSON("dati/ultimo.json");
      avanza?.(20, "Carico il turno del mondo");
      await turno(u);
      await Promise.all([leggiDiretta(), API.ricarica()]);
      // le sfide già giocate prima dell'arrivo non si rivedono
      S.giocato = Math.max(-1, ...(S.diretta?.scontri || []).map((s) => s.k));
      presiDiretta();
      generatore();
      avanza?.(25, "Carico le bandiere");
    },
    async ricarica() {
      if (!id) return null;
      const r = await api("io?id=" + id);
      if (r && !r.errore) API.io = r;
      return API.io;
    },
    monete: () => API.io?.punti ?? 0,
    xp: () => API.io?.esperienza?.xp ?? 0,
    // quote della stagione dal server (ultimo.json): chiave = impero
    quote() {
      const q = new Map();
      for (const [o, x] of Object.entries(S.ultimo?.quote || {})) if (G.ownedBy(o).length) q.set(o, x.q);
      return q;
    },
    puntata() {
      const s = API.io?.scommessa;
      return s && s.o != null ? { o: s.o, posta: s.posta, quota: s.quota } : null;
    },
    async azione(path, body) {
      const r = await api(path, { id, ...body });
      if (r.errore) return { ok: false, errore: ERRORI[r.errore] || ERRORI[r.codice] || maiuscola(r.errore) };
      await API.ricarica();
      return { ok: true, ...r };
    },
    sostieni: (o, monete) => API.azione("intervento", { tipo: "potenziamento", a: capOf(o), monete }),
    disordini: (o, monete) => API.azione("intervento", { tipo: "crisi", a: capOf(o), monete }),
    scommetti: (o, posta) => API.azione("scommessa", { o, posta }),
    async nome(n) { return API.azione("nome", { nome: n }); },
    // account (Andrea 06/12): nome + PIN per entrare da altri dispositivi, Google, cambio di profilo
    profiloPin: (nome, pin, vecchio) => API.azione("profilo", { nome, pin, vecchio }),
    async accedi(nome, pin) { const r = await api("accedi", { nome, pin }); return r.errore ? { ok: false, errore: maiuscola(r.errore) } : { ok: true, ...r }; },
    google() { if (id) location.assign("api/google?id=" + id); },
    usaProfilo(nuovo) { if (!ID_RE.test(nuovo || "")) return; try { localStorage.setItem("alea.id", nuovo); } catch (e) { /* niente */ } location.replace(location.pathname); },
    async ritiraGoogle() {
      if (ritornoGoogle?.g !== "entra" || !/^[0-9a-f]{48}$/.test(ritornoGoogle.t)) return false;
      const r = await api("google/ritira", { t: ritornoGoogle.t });
      if (r && ID_RE.test(r.id || "") && r.id !== id) { API.usaProfilo(r.id); return true; }
      window.ZERO_GOOGLE = "scaduto"; return false;
    },
    async guerra(o, b) {
      const v = await api("diretta/guerra?" + new URLSearchParams({ o }));
      const x = v?.vicini?.find((y) => y.o === b);
      if (!x) return { ok: false, errore: v?.errore === "chiuso" ? "Guerra forzata non disponibile adesso" : "Guerra non disponibile con questa nazione" };
      if (x.bloccato || v.bloccato) return { ok: false, errore: `Già in una guerra forzata: riprova tra ${x.bloccato || v.bloccato} turni` };
      const r = await API.azione("diretta/guerra", { o, q: b, ta: x.ta });
      if (!r.ok && /attesa/.test(r.errore || "")) r.errore = "Uno dei due paesi è già in una guerra forzata";
      return r;
    },
    async alleanza(o, sel) {
      return API.azione("proposta", { chiave: chiave(), tipo: "alleanza", da: capOf(o), invitati: sel.map(capOf) });
    },
    // Isola: per ogni alleato scelto si interrompe l'alleanza (una richiesta ciascuno)
    async isola(o, sel) {
      const fatti = [];
      let errore = null;
      for (const x of sel) {
        const r = await API.azione("proposta", { chiave: chiave(), tipo: "interrompi", da: capOf(o), invitati: [capOf(x)] });
        if (r.ok) fatti.push(x); else errore = r.errore;
      }
      return fatti.length ? { ok: true, fatti, errore } : { ok: false, errore };
    },
    avvia(Z) {
      S.Z = Z;
      setInterval(battito, 1000);
      setInterval(() => leggiDiretta().then(dopoDiretta), 5000);
      setInterval(nuovoTurno, 30000);
      setInterval(() => API.ricarica().then(() => { Z.profilo(); stagione(); }), 60000);
      Z.puntata(API.puntata());
      notizieIniziali();
      battito();
    },
  };
  // Ultim'ora piena da subito (Andrea 05/12: "non vedo ultima ora"): le notizie del turno in corso, poi chi guida la stagione
  function notizieIniziali() {
    const ev = S.ep.passi.flatMap((p) => p.eventi || []).filter((e) => !e.minor && e.text && (e.o == null || G.ownedBy(e.o).length)).slice(-8);
    for (const e of ev) S.Z.cronaca(testo(e.text), e.o ?? null, "evento", e.ids?.find((t) => G.state.owner[t] != null) ?? null, null, fotoEv(e));
    const testa = Object.entries(S.ultimo?.quote || {}).filter(([o]) => G.ownedBy(o).length).sort((a, b) => b[1].t - a[1].t)[0];
    if (testa) S.Z.cronaca(`Stagione ${S.ultimo.stagione}: in testa ${G.ar(G.name(testa[0]))} con ${G.ownedBy(testa[0]).length} territori`, testa[0], "evento", null, null, "unione");
  }
  const chiave = () => (crypto.randomUUID ? crypto.randomUUID() : [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join(""));
  // codici del server in parole (Andrea 05/12: compariva "Saldo_quota")
  const ERRORI = {
    saldo_quota: "Monete insufficienti o quota non disponibile", chiuso: "Puntate chiuse: la sfida sta per iniziare",
    duplicato: "Hai già fatto questa giocata", richiesta: "Richiesta non valida: riprova", scaduto: "La sfida è iniziata o il fronte è cambiato",
    non_disponibile: "Monete insufficienti o sfida già iniziata", importo: "Importo non valido", attesa: "Uno dei due paesi è già in una guerra forzata",
    confine: "I due paesi non confinano più", sorteggio: "Le sfide ora sono sorteggiate",
    "punti insufficienti": "Monete insufficienti", "hai già scommesso su questa stagione": "Hai già puntato su questa stagione",
  };
  const maiuscola = (t) => { t = String(t || ""); return t.charAt(0).toUpperCase() + t.slice(1); };
  window.ZERO_API = API;

  // ---------- turno nuovo del mondo (ogni 15-30 minuti) ----------
  let cercaTurno = false;
  async function nuovoTurno() {
    if (cercaTurno || document.hidden) return;
    cercaTurno = true;
    try {
      const u = await getJSON("dati/ultimo.json");
      if (u.id === S.ultimo?.id) return;
      while (S.Z.occupato()) await pausa(500);
      await turno(u);
      await leggiDiretta(); presiDiretta();
      M.rebuild(); S.Z.aggiorna();
      await API.ricarica(); S.Z.profilo(); S.Z.puntata(API.puntata());
      stagione();
    } catch (e) { console.error(e); } finally { cercaTurno = false; }
  }
  // fine stagione: l'esito della scommessa lo calcola il server; qui il box animato, una volta sola
  function stagione() {
    const u = S.ultimo, x = API.io?.scommessaEsito;
    if (!u?.stagioneFinita) return;
    const k = "zero.fine." + u.stagione;
    try { if (localStorage.getItem(k)) return; localStorage.setItem(k, "1"); } catch (e) { return; }
    const vinc = u.vincitore && typeof u.vincitore === "object" ? u.vincitore.o : u.vincitore;
    const mia = API.puntata();
    S.Z.finale({ vinto: !!x?.vinta, quota: x?.quota || 1, posta: x?.posta || 0, vincitore: vinc ?? null, mia: mia?.o ?? null, prova: true });
  }

  // ---------- la diretta: sfide del server ----------
  function dopoDiretta() {
    if (!S.diretta || S.Z.occupato()) return;
    if (presiDiretta()) { M.rebuild(); S.Z.aggiorna(); }
    annuncio();
  }
  async function battito() {
    if (!S.Z || document.hidden || S.Z.occupato()) return;
    if (passiDovuti(true)) { M.rebuild(); S.Z.aggiorna(); }
    const r = S.diretta;
    if (!r || r.turno !== S.ep?.id) return;
    const pronte = (r.scontri || []).filter((s) => s.k > S.giocato && s.at <= ora()).sort((a, b) => a.k - b.k);
    if (!pronte.length) { annuncio(); return; }
    const s = pronte[0];
    S.giocato = s.k;
    // troppo vecchia (pagina in un'altra scheda): niente animazione, il mondo si aggiorna e basta
    if (ora() - s.at > 120000 || pronte.length > 2) { presiDiretta(); M.rebuild(); S.Z.aggiorna(); return; }
    await gioca(s);
    await API.ricarica(); S.Z.profilo();
    presiDiretta(); M.rebuild(); S.Z.aggiorna();
  }
  async function gioca(s) {
    const t = s.tiro, sf = s.f || {};
    const f = (sf.ta && sf.td && G.state.owner[sf.ta] != null && G.state.owner[sf.td] != null && G.state.owner[sf.ta] !== G.state.owner[sf.td])
      ? G.pickFight({ a: sf.ta, d: sf.td }) : null;
    if (!f || !t) return;
    const r = { A: t.A, D: t.D, ax: t.extra?.A || [], dx: t.extra?.D || [], ka: null, kd: null, ahelp: [], help: [],
      coppie: !!t.diff, apts: t.ta, dpts: t.td, rilanci: t.rilanci, winner: t.vince === "a" ? "a" : t.vince === "d" ? "d" : "tie" };
    const applica = () => {
      const sf2 = s.sfondamento;
      if (!sf2?.o) return null;
      const ids = prese(s).filter((x) => G.state.owner[x] != null && G.state.owner[x] !== sf2.o);
      const prev = {}; for (const x of ids) prev[x] = G.state.owner[x];
      const vinti = new Set(Object.values(prev));
      proprieta(ids.map((x) => [x, sf2.o]));
      const elim = [...vinti].find((o) => !G.ownedBy(o).length);
      return { taken: ids, prev, elim, capitale: !!sf2.capitale };
    };
    chiudiAnnuncio();
    await S.Z.sfida(f, { r, applica, ma: sf.ma, md: sf.md });
  }

  // ---------- prossima sfida: riquadro con Sostieni (prima) e Punta (poi) ----------
  const box = document.getElementById("zSfida");
  let annK = null, annT = 0;
  // chiuso con la X resta una linguetta sopra l'Ultim'ora: un tocco lo riapre (Andrea 05/12)
  const riapri = bottone("zriapri", "", () => { S.chiuso = -1; annK = null; riapri.hidden = true; annuncio(); });
  riapri.hidden = true; document.body.append(riapri);
  function chiudiAnnuncio() { annK = null; clearInterval(annT); riapri.hidden = true; }
  // aprendo la scheda di una nazione il riquadro Sostieni/Punta si chiude come con la X e resta la linguetta (Andrea 05/12)
  const schedaEl = document.getElementById("zScheda");
  // Andrea 06/12 (si sovrapponevano): con la scheda aperta il riquadro e la linguetta restano nascosti (zero.css,
  // body:has(#zScheda.aperta)) e tornano quando la scheda si chiude; niente più chiusura come con la X
  if (schedaEl) new MutationObserver(() => { if (!schedaEl.classList.contains("aperta")) { annK = null; annuncio(); } })
    .observe(schedaEl, { attributes: true, attributeFilter: ["class"] });
  function annuncio() {
    const p = S.diretta?.prossimo;
    // Andrea 06/12: i due paesi della prossima sfida contornati sul globo, rosso chi attacca e blu chi difende
    // (durante la battaglia i contorni li gestisce zero.js)
    if (!S.Z.occupato()) M.setAnnuncio?.(p?.fronte && p.at > ora() && !document.body.classList.contains("in-scelta") ? { a: p.fronte.a, d: p.fronte.d } : null);
    if (!p || S.Z.occupato() || document.body.classList.contains("in-scelta")) { riapri.hidden = true; return; }
    // Andrea 06/12: la sfida dopo si mostra solo a battaglia finita (prima compariva un attimo prima dei dadi)
    if ((S.diretta.scontri || []).some((s) => s.k > S.giocato && s.at <= ora() && ora() - s.at < 120000)) { riapri.hidden = true; return; }
    if (p.k === S.chiuso) { // chiuso a mano: linguetta con il conto alla rovescia, torna da solo con la sfida dopo
      const s = Math.max(0, Math.round((p.at - ora()) / 1000));
      riapri.replaceChildren(el("b", null, "Prossima sfida"), el("span", null, `${G.name(p.fronte?.a)} – ${G.name(p.fronte?.d)}`), el("i", null, `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`));
      // a giocata fatta la linguetta la ricorda (Andrea 05/12)
      const mia = S.diretta.mercato?.mia, aiuto = (S.diretta.mieiAiuti || []).find((y) => y.k === p.k);
      const chi = (lt) => G.name(lt === "a" ? p.fronte?.a : p.fronte?.d);
      if (mia) { const g = el("em", "zrgioc"); g.append(`Hai puntato ${mia.posta} ${G.pa("su", chi(mia.lato))} · Se vince ricevi `, el("b", null, `${Math.floor(mia.posta * mia.quota)} monete`)); riapri.append(g); }
      else if (aiuto) riapri.append(el("em", "zrgioc", `Hai sostenuto ${G.ar(chi(aiuto.lato))} con ${aiuto.costo} monete`));
      // invito all'azione (Andrea 05/12: "come fa a capire che toccando qui può sostenere?")
      const fSost = p.sostegniAperti && ora() < p.apre && !aiuto, fPunta = !!S.diretta.mercato?.aperto && !mia;
      riapri.append(el("span", "zrcta" + (fSost || fPunta ? "" : " tenue"), fSost ? "Sostieni" : fPunta ? "Punta" : "Apri"));
      riapri.setAttribute("aria-label", fSost ? "Apri la prossima sfida per sostenere un paese" : fPunta ? "Apri la prossima sfida per puntare" : "Apri la prossima sfida");
      riapri.hidden = false;
      return;
    }
    riapri.hidden = true;
    const sostegni = p.sostegniAperti && ora() < p.apre, m = S.diretta.mercato, puntate = !!m?.aperto;
    const firma = `${p.k}|${sostegni}|${puntate}|${m?.mia ? 1 : 0}|${(S.diretta.mieiAiuti || []).filter((x) => x.k === p.k).length}`;
    if (annK === firma && !box.hidden) return;
    if (!box.hidden && box.contains(document.activeElement) && document.activeElement.tagName === "INPUT" && annK?.startsWith(p.k + "|")) return;
    annK = firma;
    const fa = p.fronte?.a, fd = p.fronte?.d;
    if (G.ownedBy(fa).length === 0 || G.ownedBy(fd).length === 0) return;
    const lato = (o, colore, forza) => {
      const d = el("div", "zblato " + colore), nome = el("div", "zbnaz"), src = G.flagSrc(o);
      nome.dataset.paese = o; // toccando bandiera o nome si va sul paese (zero.js)
      if (src) { const i = el("img"); i.src = src; i.alt = ""; nome.append(i); }
      nome.append(el("b", null, G.name(o)));
      const mod = window.ZERO_MOD?.(o) || 1, fz = el("div", "zbfz" + (mod > 1.001 ? " su" : mod < 0.999 ? " giu" : ""), "forza ×" + fmtN(forza));
      if (mod !== 1) fz.title = window.ZERO_MOD_TESTO(o);
      d.append(nome, fz);
      return d;
    };
    const testa = el("div", "zbtesta2");
    testa.append(lato(fa, "rosso", p.ma), el("div", "zbvs", "contro"), lato(fd, "blu", p.md));
    const conto = el("div", "zbconto");
    const scrivi = () => {
      // Andrea 06/12 ("più leggibili e intuitivi"): cosa si può fare adesso a sinistra, il tempo che resta grande a destra
      // Andrea 06/12 (opzione A): le due fasi in fila, quella in corso accesa, l'altra spenta; il tempo è quello della fase in corso
      const fin = sostegni ? p.apre : p.at, t = Math.max(0, Math.round((fin - ora()) / 1000));
      const mmss = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
      const fase = (nome, stato) => { const f = el("span", "zbfase " + stato, nome); if (stato === "on") { f.append(el("b", "zbfsec", mmss)); f.title = `${nome} aperti ancora per ${mmss}`; } return f; };
      const passi = el("span", "zbfasi");
      // tutte e due chiuse (Andrea 06/12: testo sovrapposto al tempo): una sola voce, la battaglia che arriva
      if (sostegni || puntate) passi.append(fase("Sostegni", sostegni ? "on" : "fatta"), fase("Puntate", puntate ? "on" : sostegni ? "dopo" : "fatta"));
      else { const b = el("span", "zbfase on battaglia", "Battaglia tra"); b.append(el("b", "zbfsec", mmss)); passi.append(b); }
      conto.replaceChildren(passi);
    };
    scrivi(); clearInterval(annT); annT = setInterval(scrivi, 1000);
    const x = bottone("zx", "×", () => { S.chiuso = p.k; box.hidden = true; chiudiAnnuncio(); }); x.setAttribute("aria-label", "Chiudi");
    const kids = [x, testa, conto];
    const PASSI = sostegni ? [10, 50, 100] : [10, 50, 100, 250];
    let quante = PASSI[1];
    const chips = el("div", "zbchips");
    let segnaDopo = null;
    const segna = () => { for (const y of chips.children) y.classList.toggle("on", y === libero ? !!libero.value : !libero.value && Number(y.textContent) === quante); };
    const segnaTutto = () => (segnaDopo ? segnaDopo() : segna());
    for (const v of PASSI) chips.append(bottone(null, String(v), () => { quante = v; libero.value = ""; segnaTutto(); }));
    // importo a scelta (Andrea 05/12): sempre la casella dove scrivere il numero
    const MAX = sostegni ? (p.max || 2000) : (m?.max || 10000), MIN = sostegni ? (p.min || 10) : (m?.min || 10);
    const libero = el("input", "zblibero"); libero.type = "number"; libero.min = MIN; libero.max = MAX; libero.step = 1; libero.inputMode = "numeric";
    libero.placeholder = "Altro"; libero.setAttribute("aria-label", `Altro importo, da ${MIN} a ${MAX}`);
    libero.oninput = () => { quante = libero.value ? Math.max(0, Math.floor(Number(libero.value) || 0)) : PASSI[1]; segnaTutto(); };
    chips.append(libero); segna();
    const fuori = () => (quante < MIN || quante > MAX ? `Da ${MIN} a ${MAX} monete` : quante > API.monete() ? `Monete insufficienti: ne hai ${API.monete()}` : null);
    const esito = el("div", "zbesito");
    if (sostegni) {
      const mio = (S.diretta.mieiAiuti || []).find((y) => y.k === p.k);
      if (mio) { const t = el("div", "zbgiocata " + (mio.lato === "a" ? "rosso" : "blu")); t.append(el("span", "zbget", "Il tuo sostegno"), el("span", "zbgcosa", `${mio.costo} monete ${G.pa("a", G.name(mio.lato === "a" ? fa : fd))}`)); esito.append(t); }
      else {
        const az = el("div", "zbazioni"), forze = [];
        // quanto sale la forza con le monete scelte (Andrea 05/12: "non vedo il moltiplicatore"): stessa formula del server
        // (server/diretta.js, bonusSostegno): ogni moneta +0,03%, al massimo +15% per lato, sommando quelle già messe dagli altri
        const PER = p.perMoneta ?? 0.03, TETTO = p.tetto ?? 30, gia = { a: p.monete?.a || p.sa || 0, d: p.monete?.d || p.sd || 0 }, base = { a: p.ma, d: p.md };
        const bonus = (m) => (m > 0 ? Math.min(TETTO, m * PER) : 0);
        const scriviForze = () => { for (const [lt, e] of forze) {
          const ora0 = base[lt] * (1 + bonus(gia[lt]) / 100), dopo = base[lt] * (1 + bonus(gia[lt] + quante) / 100), piu = bonus(gia[lt] + quante) - bonus(gia[lt]);
          e.replaceChildren(`forza ×${fmtN(ora0)} → `, el("b", null, `×${fmtN(dopo)}`), ` (+${String(Math.round(piu * 100) / 100).replace(".", ",")}%)`);
        } };
        const segna1 = segna; segnaDopo = () => { segna1(); scriviForze(); };
        for (const [lt, o, cls] of [["a", fa, "rosso"], ["d", fd, "blu"]]) {
          const col = el("div", "zbcol"), v = el("small", "zbvincita"); forze.push([lt, v]);
          col.append(bottone("zbok " + (cls === "rosso" ? "contro" : "blu"), "Sostieni " + G.ar(G.name(o)), async (ev) => {
          if (fuori()) { S.Z.avviso(fuori()); return; }
          ev.target.disabled = true;
          const r = await API.azione("diretta/sostegno-classico", { k: p.k, fronte: p.chiave, turno: S.diretta.turno, lato: lt, monete: quante });
          if (!r.ok) { ev.target.disabled = false; S.Z.avviso(r.errore || "Sostegno non disponibile"); return; }
          S.Z.profilo(); S.Z.avviso(`Hai sostenuto ${G.ar(G.name(o))} con ${quante} monete`, true);
          await leggiDiretta(); annK = null; annuncio();
        }), v);
          az.append(col);
        }
        scriviForze();
        kids.push(el("div", "zbsez", "Quante monete vuoi dare?"), chips, el("div", "zbsez zbsez2", "Chi sostieni? Più monete, più forza"));
        esito.append(az);
      }
    } else if (puntate) {
      if (m.mia) {
        // dopo la puntata (Andrea 05/12): quanto ricevi se vince
        // riquadro della giocata fatta: etichetta, cosa hai puntato, quanto ricevi in grande
        const t = el("div", "zbgiocata"), lato = m.mia.lato === "a" ? fa : fd;
        const riga = el("span", "zbgriga"); riga.append(el("span", "zbgvinci", "Se vince ricevi"), el("b", "zbgsoldi", `${Math.floor(m.mia.posta * m.mia.quota)} monete`));
        t.append(el("span", "zbget", "La tua puntata"), el("span", "zbgcosa", `${m.mia.posta} ${G.pa("su", G.name(lato))} · quota ×${fmtN(m.mia.quota)}`), riga);
        t.classList.add(m.mia.lato === "a" ? "rosso" : "blu");
        esito.append(t);
      }
      else {
        const az = el("div", "zbazioni"), q = m.stime?.quote || {}, vincite = [];
        // sotto ogni pulsante quanto si riceve se vince quel paese, con l'importo scelto (Andrea 05/12)
        const scriviVincite = () => { for (const [lt, e] of vincite) e.replaceChildren("se vince ricevi ", el("b", "zbvinci", `${Math.floor(quante * (q[lt] || 1))} monete`)); };
        const segna0 = segna; segnaDopo = () => { segna0(); scriviVincite(); };
        for (const [lt, o, cls] of [["a", fa, "rosso"], ["d", fd, "blu"]]) {
          const col = el("div", "zbcol"), v = el("small", "zbvincita"); vincite.push([lt, v]);
          // Andrea 06/12: con i nomi lunghi si taglia il nome, mai il moltiplicatore
          const bp = bottone("zbok zbpunta " + (cls === "rosso" ? "contro" : "blu"), null, async (ev) => {
          if (fuori()) { S.Z.avviso(fuori()); return; }
          const btn = ev.currentTarget; btn.disabled = true;
          const r = await API.azione("diretta/punta", { mercato: m.id, lato: lt, posta: quante });
          if (!r.ok) { btn.disabled = false; S.Z.avviso(r.errore === "Chiuso" ? "Puntate chiuse" : r.errore || "Puntata non disponibile"); return; }
          S.Z.profilo(); S.Z.avviso(`Hai puntato ${quante} monete ${G.pa("su", G.name(o))}`, true);
          await leggiDiretta(); annK = null; annuncio();
        });
          bp.append(el("span", "zbpnome", `Punta ${G.pa("su", G.name(o))}`), el("b", "zbpq", `×${fmtN(q[lt] || 1)}`));
          bp.title = `Punta ${G.pa("su", G.name(o))} ×${fmtN(q[lt] || 1)}`;
          col.append(bp, v);
          az.append(col);
        }
        scriviVincite();
        kids.push(el("div", "zbsez", "Quante monete punti?"), chips, el("div", "zbsez zbsez2", "Chi vince la sfida?"));
        esito.append(az);
      }
    } else esito.append(el("span", "zt zbattesa", "Chi vincerà?"));
    kids.push(esito);
    // dopo la giocata la forza in testa non serve più (Andrea 06/12)
    const giocato = (puntate && !!m?.mia) || (sostegni && (S.diretta.mieiAiuti || []).some((y) => y.k === p.k));
    box.className = "zsfida zbatt zannuncio" + (giocato ? " giocato" : "");
    box.replaceChildren(...kids);
    if (box.hidden) { box.hidden = false; box.classList.remove("entra"); void box.offsetWidth; box.classList.add("entra"); }
  }
})();
