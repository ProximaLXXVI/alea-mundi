// Alea Mundi — "La tua potenza" (pagina potenza.html): la tua potenza contro i bot sul mondo intero, a turni simultanei.
// Regole e bot in js/potenza-motore.js (GD_POT); mappa e bandiere quelle del sito (js/map.js, js/game.js).
(function () {
  "use strict";
  const ICO = (n) => (window.GD_ICO ? window.GD_ICO.el(n) : document.createTextNode(""));
  const GD = window.GD, G = GD.game, M = GD.map, META = GD.META, POT = window.GD_POT, STILE = window.GD_POT_STILE;
  const $ = (s) => document.querySelector(s);
  let LANG = "";
  try { LANG = localStorage.getItem("alea.lang") || ""; } catch (e) { /* niente */ }
  const EN = LANG === "en" && window.GD_EN ? window.GD_EN : null;
  const L = (it, en) => (EN ? en : it);
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const NT = (id) => (EN ? META[id].en || META[id].n : META[id].n); // nome del territorio
  const colore = (i) => s?.pl[i]?.colore || "#68738a";
  const TOUCH = matchMedia("(pointer: coarse)").matches;
  G.save = () => {}; // questa pagina non tocca la partita salvata dell'app
  const urlPartita = new URL(location.href);
  const tipoOnline = ["solo", "multi"].includes(urlPartita.searchParams.get("gioco")) ? urlPartita.searchParams.get("gioco") : null;
  // ☰: pop-up con le tre modalità, quella in corso in grigio (Andrea 29/11)
  $("#bModi").onclick = () => window.GD_MODI.apri({ attuale: tipoOnline === "multi" ? "multi" : "solo" });
  let sala = null, manoInviata = false, richiestaSala = false, serverOff = 0;
  // livello del profilo (Andrea 25/11): carte e bandiere sbloccate. null = non ancora noto
  const LV = window.AM_LIVELLI;
  let mioLivello = null;
  let mazzoLocale = [], modificaMazzo = null;
  const cartaNome = (C) => EN ? C.en : C.it;
  const cartaTesto = (C) => EN ? C.den : C.dit;
  const catalogo = () => POT.catalogo(s);
  const haLimite = () => s.modo !== "classica" || s.v >= 2 && !!s.pl[ME].obiettivo;

  // ---------- bandiere preimpostate (5 libere, 5 da sbloccare con una donazione: per ora bloccate) ----------
  const svg = (body) => "data:image/svg+xml;utf8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 200">${body}</svg>`);
  const star = (cx, cy, r, f) => { let d = ""; for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, rr = k % 2 ? r * 0.4 : r; d += (k ? "L" : "M") + (cx + rr * Math.cos(a)).toFixed(1) + " " + (cy + rr * Math.sin(a)).toFixed(1); } return `<path d="${d}Z" fill="${f}"/>`; };
  const PRESET = [
    { n: L("Bande d'oro", "Golden bands"), s: svg(`<rect width="300" height="200" fill="#123b2a"/><path d="M0 200 L300 0 L300 60 L90 200Z" fill="#e8b422"/><path d="M0 140 L210 0 L120 0 L0 80Z" fill="#111"/>`) },
    { n: L("Croce boreale", "Boreal cross"), s: svg(`<rect width="300" height="200" fill="#e9e6ef"/><rect x="80" width="44" height="200" fill="#5b2b8c"/><rect y="78" width="300" height="44" fill="#5b2b8c"/>`) },
    { n: L("Sole nascente", "Rising sun"), s: svg(`<rect width="300" height="200" fill="#0f2d5c"/><circle cx="150" cy="200" r="90" fill="#ff8a1e"/>${[...Array(9)].map((_, k) => { const a = Math.PI + ((k + 0.5) * Math.PI) / 9; return `<path d="M150 200 L${150 + 220 * Math.cos(a - 0.06)} ${200 + 220 * Math.sin(a - 0.06)} L${150 + 220 * Math.cos(a + 0.06)} ${200 + 220 * Math.sin(a + 0.06)}Z" fill="#ff8a1e" opacity="0.5"/>`; }).join("")}`) },
    { n: L("Stella del mare", "Sea star"), s: svg(`<rect width="300" height="200" fill="#0b7a75"/><rect y="66" width="300" height="68" fill="#f4f1e8"/>${star(150, 100, 30, "#0b7a75")}`) },
    { n: L("Quarti", "Quarters"), s: svg(`<rect width="300" height="200" fill="#f4f1e8"/><rect width="150" height="100" fill="#c1272d"/><rect x="150" y="100" width="150" height="100" fill="#c1272d"/>`) },
    { n: L("Corona imperiale", "Imperial crown"), locked: true, s: svg(`<rect width="300" height="200" fill="#4a0e3c"/><rect x="8" y="8" width="284" height="184" fill="none" stroke="#e8b422" stroke-width="6"/><path d="M95 130 L105 70 L130 100 L150 60 L170 100 L195 70 L205 130Z" fill="#e8b422"/><rect x="95" y="132" width="110" height="14" fill="#e8b422"/>`) },
    { n: L("Mezzaluna e stelle", "Crescent and stars"), locked: true, s: svg(`<rect width="300" height="200" fill="#0d4f3c"/><circle cx="130" cy="100" r="50" fill="#f4f1e8"/><circle cx="148" cy="100" r="42" fill="#0d4f3c"/>${star(200, 80, 14, "#f4f1e8")}${star(215, 118, 10, "#f4f1e8")}`) },
    { n: L("Tridente", "Trident"), locked: true, s: svg(`<rect width="300" height="200" fill="#08306b"/><rect y="150" width="300" height="50" fill="#1d5fa8"/><path d="M146 40 h8 v120 h-8Z M120 50 q0 40 30 40 q30 0 30 -40 h-8 q0 30 -22 30 q-22 0 -22 -30Z M146 30 l4 -14 l4 14Z" fill="#e8b422"/>`) },
    { n: L("Rosa dei venti", "Compass rose"), locked: true, s: svg(`<rect width="300" height="200" fill="#1a1a2e"/><path d="M150 25 L163 87 L225 100 L163 113 L150 175 L137 113 L75 100 L137 87Z" fill="#d9d9e6"/><path d="M150 60 L157 93 L190 100 L157 107 L150 140 L143 107 L110 100 L143 93Z" fill="#c1272d"/>`) },
    { n: L("Monte e sole", "Mountain and sun"), locked: true, s: svg(`<rect width="300" height="200" fill="#7fb7e6"/><circle cx="210" cy="70" r="28" fill="#ffd36b"/><path d="M0 200 L110 60 L170 140 L210 100 L300 200Z" fill="#2f4858"/><path d="M110 60 L132 88 L118 84 L102 92 L95 80Z" fill="#fff"/>`) },
  ];
  let bandiera = PRESET[0].s, presetSel = 0, caricamentoBandiera = 0;

  // ---------- mondo: territori, confini, aree ----------
  const mappa = window.GD_POT_MAPPA;
  const topoPaesi = window.GEO_DATA.topology;
  const topoRegioni = { ...topoPaesi, objects: { countries: { type: "GeometryCollection", geometries: mappa.geometrie } } };
  let mondo = null, statoBase;
  function preparaMondo(prossimo = mappa.mondo) {
    if (!statoBase) inizializzaMappa();
    const compatta = prossimo === mappa.mondo;
    G.state = structuredClone(statoBase);
    G.state.owner = Object.fromEntries(prossimo.ids.map((id) => [id, id]));
    G.adj = prossimo.adj;
    window.GEO_DATA.topology = compatta ? topoRegioni : topoPaesi;
    if (mondo && (mondo === mappa.mondo) !== compatta) M.build(G.settings.projection);
    mondo = prossimo;
  }
  function inizializzaMappa() {
    G.newGame("classica");
    statoBase = G.state;
    for (const id of mappa.mondo.ids) {
      META[id] = { ...mappa.mondo.meta[id], land: mappa.mondo.terra[id] };
      window.GD_CENTRI[id] = window.GD_CENTRI[mappa.centri[id]];
    }
  }

  // ---------- partita ----------
  let s = null, giocatori = null, piano = null, sel = null, carta = null, timer = 0, tEnd = 0, anim = false, mostra = null;
  let ME = 0;
  const oid = (i) => "P" + i;
  // stato visibile sulla mappa: proprietari e truppe (durante l'animazione cambiano un passo alla volta)
  function sync(own, tr) {
    const o = {};
    for (const id in own) o[id] = own[id] === null ? id : oid(own[id]);
    G.state.owner = o;
    mostra = { own: Object.assign({}, own), tr: Object.assign({}, tr) };
  }
  const paletteCache = new Map();
  function tavolozza(src) {
    if (!paletteCache.has(src)) {
      const img = new Image();
      img.src = src;
      paletteCache.set(src, img.decode().then(() => {
        const canvas = document.createElement("canvas");
        canvas.width = 48; canvas.height = 32;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        return STILE.tavolozza(ctx.getImageData(0, 0, canvas.width, canvas.height).data);
      }).catch(() => []));
    }
    return paletteCache.get(src);
  }
  function sorgenteBandiera(p) {
    return p.bandiera || PRESET[p.preset]?.s || window.FLAG_DATA?.[META[p.casa]?.f] || GD.fallbackFlag(p.casa);
  }
  async function preparaAspetto(stato) {
    if (STILE.conAspetto(stato)) return;
    if (!sala) {
      STILE.generaBandiere(stato);
      const liste = await Promise.all(stato.pl.map((p) => tavolozza(sorgenteBandiera(p))));
      STILE.assegnaColori(stato.pl, liste);
      return;
    }
    // Il primo browser campiona le bandiere. Il server fissa il risultato per tutti i dispositivi.
    const liste = await Promise.all(stato.pl.map((p) => tavolozza(sorgenteBandiera(p))));
    for (let i = 0; i < 2; i++) {
      const d = await apiStanza("aspetto", { codice: sala.codice, tavolozze: liste });
      if (d.colori) { stato.pl.forEach((p, i) => { p.colore = d.colori[i]; }); return; }
      if (d.errore !== "turno") break;
    }
    STILE.assegnaColori(stato.pl, liste);
  }
  function inizia(cfg) {
    preparaMondo();
    giocatori = cfg.giocatori;
    return caricaPartita(POT.nuova(mondo, giocatori, { modo: cfg.modo, seed: cfg.seed, risiko: cfg.modo !== "capitali", truppeIniz: cfg.modo === "capitali" ? 8 : 1 }));
  }
  async function caricaPartita(stato) {
    await preparaAspetto(stato);
    s = stato;
    G.state.nations = {};
    s.pl.forEach((p) => {
      p.bandiera = sorgenteBandiera(p);
      G.state.nations[oid(p.i)] = { n: p.nome, flag: p.bandiera, home: p.casa };
    });
    sync(s.own, s.tr);
    M.rebuild();
    preload().then(() => M.rebuild());
    $("#setup").classList.add("hidden"); $("#fine").classList.add("hidden");
    $("#pStanza").classList.add("hidden");
    for (const x of ["#hud", "#bPronto", "#potList", "#carte", "#hPotenze", "#bCarte"]) $(x).hidden = false;
    document.body.classList.add("in-partita");
    listaCapitali.hidden = true; hCapitali.setAttribute("aria-expanded", "false");
    if (s.fine) fine();
    else nuovoTurno();
    M.focus([s.pl[ME].casa, ...mondo.adj[s.pl[ME].casa]], 1200, { top: 90, bottom: 140, maxZoom: 6 });
    if (!window.GD_GLOBO.on) M.home(0);
  }
  function preload() {
    const srcs = s.pl.map((p) => p.bandiera);
    return Promise.race([Promise.all(srcs.map((src) => new Promise((res) => { const e = M.flagEntry(src), img = e.img; if (e.ready) return res(); if (img.decode) img.decode().then(res, res); else img.onload = img.onerror = res; }))), new Promise((r) => setTimeout(r, 4000))]);
  }

  function nuovoTurno() {
    piano = { metti: {}, ordini: [], carte: [] };
    sel = null; carta = null;
    const spareggio = s.modo !== "capitali" && haLimite() && s.turno > s.turni;
    $("#hTurnoLabel").textContent = spareggio ? L("Supplementare", "Overtime") : L("Turno", "Turn");
    $("#hTurno").textContent = spareggio ? String(s.turno - s.turni) : haLimite() ? `${s.turno}/${s.turni}` : String(s.turno);
    const sec = cfgTempo;
    clearInterval(timer);
    if (sala) {
      $("#hTempo").hidden = sala.chiude == null;
      if (sala.chiude != null) {
        const aggiorna = () => {
          const r = Math.max(0, Math.ceil((sala.chiude - (Date.now() + serverOff)) / 1000));
          $("#hTimer").textContent = r;
          $("#hTimer").classList.toggle("poco", r <= 10);
          if (!r) $("#bPronto").disabled = true;
        };
        aggiorna();
        timer = setInterval(aggiorna, 250);
      }
    } else if (sec) {
      tEnd = Date.now() + sec * 1000;
      timer = setInterval(() => { const r = Math.max(0, Math.ceil((tEnd - Date.now()) / 1000)); $("#hTimer").textContent = r; $("#hTimer").classList.toggle("poco", r <= 10); if (!r) pronto(); }, 250);
      $("#hTempo").hidden = false;
    } else $("#hTempo").hidden = true;
    $("#bPronto").disabled = manoInviata || !!(sala && s.pl[ME].fuori);
    if (s.pl[ME].fuori) {
      hint(L("La tua potenza è stata eliminata: guardi la fine della partita.", "Your power has been eliminated: watching the rest of the game."));
      if (!sala) setTimeout(pronto, 600);
    }
    else if (manoInviata) messaggioAttesa();
    else hint(primoAiuto());
    render();
  }
  const primoAiuto = () => {
    if (s.turno === 1) return L("Ogni tocco su un tuo territorio aggiunge 1 truppa. Finiti i rinforzi, tocca un territorio confinante per attaccarlo. Poi Pronto.", "Each tap on one of your territories adds 1 troop. Once reinforcements are placed, tap a bordering territory to attack it. Then Ready.");
    if (s.modo !== "capitali" && haLimite() && s.turno > s.turni) return L("Parità al primo posto. Vince chi chiude il turno con più territori di tutti.", "Tied for first. The player with the most territories at the end of the turn wins.");
    return L("Piazza i rinforzi, dai gli ordini, gioca le carte. Poi Pronto.", "Place reinforcements, give orders, play cards. Then Ready.");
  };

  // quanto resta da piazzare / energia ancora libera, contando il piano
  const rinfTot = () => POT.rinforzi(s, mondo, ME);
  const rinfUsati = () => Object.values(piano.metti).reduce((a, b) => a + b, 0);
  const enUsata = () => piano.carte.reduce((a, c) => a + catalogo()[c.c].costo, 0) + piano.ordini.filter((o) => o.para).length * catalogo().paracadutisti.costo
    + piano.ordini.filter((o) => o.ponte).length * catalogo().ponte.costo;
  const cartaOrdine = (k, o) => (k === "paracadutisti" && o.para) || (k === "ponte" && o.ponte);
  const enLibera = () => {
    const bonus = !manoInviata && piano.carte.some((c) => c.c === "centrale") ? 15 : 0;
    return Math.max(0, Math.min(s.opz.energiaMax, s.pl[ME].energia + bonus) - (manoInviata ? 0 : enUsata()));
  };
  const usciti = (id) => piano.ordini.filter((o) => o.da === id).reduce((a, o) => a + o.n, 0);
  const extra = (id) => (piano.metti[id] || 0) + piano.carte.filter((c) => c.t === id)
    .reduce((n, c) => n + (c.c === "rinforzi" ? 5 : c.c === "riservisti" ? 2 * (s.pl[ME].territoriPersi || 0) : 0), 0);
  const disp = (id) => s.tr[id] + extra(id) - 1 - usciti(id);

  function render() {
    renderCapitali();
    $("#hObiettivo").hidden = !s.pl[ME].obiettivo;
    if ($("#obiettivo").open) mostraObiettivo();
    $("#hRinf").textContent = `+${rinfTot() - rinfUsati()}`;
    $("#hRinf").classList.toggle("todo", rinfTot() - rinfUsati() > 0);
    $("#hEnN").textContent = String(enLibera());
    $("#hPortafoglio").hidden = !sala || s.v >= 2;
    $("#hEnLabel").textContent = sala && s.v < 2 ? L("Carte", "Cards") : L("Energia", "Energy");
    if (sala) $("#hSaldo").textContent = String(sala.punti);
    renderLista(); renderCarte(); renderSel();
    M.refresh();
  }
  function renderLista() {
    const box = $("#potList"); box.replaceChildren();
    const c = classificaPartita(), tot = Object.keys(s.own).length;
    const primi = c.filter((r) => !r.fuori && r.terr === c[0].terr && s.modo !== "capitali");
    for (const r of c) {
      const p = s.pl[r.p], primo = primi.includes(r);
      const row = el("div", "prow" + (r.p === ME ? " p-mio" : "") + (p.fuori ? " out" : "") + (primo ? " primo" : ""));
      const f = el("img", "pflag"); f.src = p.bandiera; f.alt = "";
      const sw = el("i", "psw"); sw.style.background = colore(r.p);
      row.append(sw, f, el("span", "pn", p.nome), (() => { const t = el("span", "pt mono"); if (p.fuori) t.append(ICO("teschio")); else t.textContent = s.modo === "capitali" ? contiCapitali(r.p) : String(r.terr); return t; })());
      if (primo && primi.length > 1) row.append(el("small", "parita", L("Parità", "Tied")));
      row.title = L(`${r.terr} territori su ${tot}, ${r.truppe} truppe`, `${r.terr} of ${tot} territories, ${r.truppe} troops`);
      box.append(row);
    }
  }
  $("#hPotenze").onclick = () => {
    const aperto = $("#potList").classList.toggle("aperto");
    $("#hPotenze").setAttribute("aria-expanded", String(aperto));
  };
  const areaEN = { "Nord America": "North America", "Sud America": "South America", Europa: "Europe", Asia: "Asia", Africa: "Africa", Oceania: "Oceania" };
  const nomeArea = (a) => L(a, areaEN[a] || a);
  function testoObiettivo(i) {
    const progress = POT.progressoObiettivo(s, mondo, i);
    return (progress?.passi || []).map(({ area, tipo, fatto, serve, p }) => {
      if (area) return `${nomeArea(area)} ${fatto}/${serve}`;
      if (tipo === "elimina") return L(`Elimina ${s.pl[p].nome} · ${fatto}/${serve}`, `Eliminate ${s.pl[p].nome} · ${fatto}/${serve}`);
      return `${tipo === "continenti" ? L("Continenti", "Continents") : L("Territori", "Territories")} ${fatto}/${serve}`;
    });
  }
  function mostraObiettivo() {
    $("#obiettivoPassi").replaceChildren(...testoObiettivo(ME).map((t) => el("p", null, t)));
  }
  $("#hObiettivo").onclick = () => { mostraObiettivo(); $("#obiettivo").showModal(); };
  $("#obiettivoChiudi").onclick = () => $("#obiettivo").close();
  function classificaPartita() {
    const classifica = POT.classifica(s);
    if (s.modo === "capitali") classifica.sort((a, b) => POT.contaCapitali(s, b.p) - POT.contaCapitali(s, a.p));
    return classifica;
  }
  const contiCapitali = (p) => {
    const n = POT.contaCapitali(s, p);
    return n === 1 ? L("1 capitale", "1 capital") : L(`${n} capitali`, `${n} capitals`);
  };

  const hCapitali = $("#hCapitali"), listaCapitali = $("#listaCapitali");
  hCapitali.onclick = () => {
    listaCapitali.hidden = !listaCapitali.hidden;
    hCapitali.setAttribute("aria-expanded", String(!listaCapitali.hidden));
  };
  function renderCapitali() {
    hCapitali.hidden = s.modo !== "capitali";
    if (hCapitali.hidden) { listaCapitali.hidden = true; return; }
    const n = POT.contaCapitali(s, ME);
    hCapitali.textContent = L(`Capitali ${n}/2`, `Capitals ${n}/2`);
    listaCapitali.replaceChildren(el("p", "prow", L("Mantieni due capitali per un turno intero. Al turno 18 contano prima le capitali, poi i territori e le truppe.", "Hold two capitals for a full turn. At turn 18, capitals count first, then territories and troops.")));
    for (const p of s.pl) {
      const b = el("button", "prow", `${NT(p.casa)} · ${s.pl[s.own[p.casa]]?.nome || L("Neutrale", "Neutral")}`);
      b.type = "button";
      b.onclick = () => { M.focus([p.casa], 650, { maxZoom: 4 }); };
      listaCapitali.append(b);
    }
  }
  // illustrazione della carta (web/img/carte, Andrea 29/11); senza immagine la carta resta solo testo
  function cartaImg(k) {
    const im = el("img", "carta-img");
    im.src = `img/carte/${k}.webp`; im.alt = ""; im.loading = "lazy"; im.decoding = "async";
    im.onerror = () => im.remove();
    return im;
  }
  function renderCarte() {
    const box = $("#carte"), scroll = box.scrollLeft;
    const attiva = box.contains(document.activeElement) ? document.activeElement.dataset.carta : null;
    box.replaceChildren();
    const ordine = s.v >= 2 ? s.pl[ME].carte : Object.keys(catalogo());
    for (const k of ordine) {
      const C = catalogo()[k], b = el("button", "carta");
      b.type = "button";
      b.dataset.carta = k;
      const usata = piano.carte.some((c) => c.c === k) || piano.ordini.some((o) => cartaOrdine(k, o));
      const bloccata = !POT.permessa(s, ME, k);
      const ricarica = POT.ricarica(s, ME, k);
      b.disabled = anim || manoInviata || s.pl[ME].fuori || bloccata || !!ricarica || (!usata && enLibera() < C.costo);
      b.setAttribute("aria-pressed", String(carta === k || usata));
      b.title = cartaTesto(C);
      const prezzo = el("b", "cc mono");
      if (bloccata) {
        // carta non ancora sbloccata: si vede il livello che serve
        b.classList.add("bloccata");
        prezzo.append(ICO("lucchetto"));
      } else if (sala && s.v < 2) prezzo.textContent = L(`${C.costo} monete`, `${C.costo} coins`);
      else prezzo.append(ICO("fulmine"), String(C.costo));
      prezzo.classList.add("costo");
      const descrizione = el("span", "carta-dati");
      descrizione.append(el("span", "carta-nome", cartaNome(C)));
      if (ricarica) descrizione.append(el("small", "ricarica", L(`Ricarica ${ricarica}`, `Cooldown ${ricarica}`)));
      b.append(cartaImg(k), prezzo, descrizione);
      b.onclick = () => {
        if (usata) { // annulla la carta già giocata
          piano.carte = piano.carte.filter((c) => c.c !== k);
          piano.ordini = piano.ordini.filter((o) => !cartaOrdine(k, o));
          carta = null; hint(L("Carta annullata.", "Card cancelled.")); render(); return;
        }
        if (C.bersaglio === "nessuno") {
          piano.carte.push({ c: k, t: null }); carta = null;
          hint(cartaTesto(C)); render(); return;
        }
        carta = carta === k ? null : k;
        hint(carta ? cartaAiuto(k) : primoAiuto()); render();
      };
      box.append(b);
    }
    if (attiva) box.querySelector(`[data-carta="${attiva}"]`)?.focus({ preventScroll: true });
    box.scrollLeft = scroll;
  }
  function cartaAiuto(k) {
    const B = catalogo()[k].bersaglio;
    if (B === "mio") return L("Scegli un tuo territorio.", "Choose one of your territories.");
    if (B === "vicino") return L("Scegli un territorio nemico o neutrale che confina con te.", "Choose an enemy or neutral territory bordering you.");
    if (B === "nemicoVicino") return L("Scegli un territorio nemico confinante.", "Choose a bordering enemy territory.");
    if (B === "nemico" || B === "ostile") return L("Scegli il territorio da colpire.", "Choose the target territory.");
    if (B === "potenza") return L("Scegli un territorio della potenza da colpire.", "Choose a territory of the power to target.");
    if (B === "costa") return L("Scegli un territorio sul mare: per questo turno niente attacchi via mare da lì o verso lì.", "Choose a coastal territory: no attacks by sea to or from it this turn.");
    if (B === "debole") return L("Scegli un territorio di un'altra potenza con 1 o 2 truppe.", "Choose another power's territory with 1 or 2 troops.");
    if (B === "ponte") return sel ? L(`Scegli un tuo territorio lontano da ${NT(sel)} dove far arrivare le truppe.`, `Choose one of your territories far from ${NT(sel)} to fly the troops to.`) : L("Prima scegli il tuo territorio da cui partono le truppe, poi quello di arrivo.", "First choose your territory the troops leave from, then the destination.");
    return sel ? L(`Scegli un territorio a due passi da ${NT(sel)}.`, `Choose a territory two steps from ${NT(sel)}.`) : L("Prima scegli un tuo territorio da cui partire, poi il bersaglio a due passi.", "First choose one of your territories to launch from, then the target two steps away.");
  }
  // Telefono in verticale (Andrea 29/11): carte in un cassetto che si apre col pulsante "Carte" e si chiude
  // dopo la scelta, suggerimento che sparisce da solo: la mappa resta libera.
  const verticale = matchMedia("(max-width: 760px) and (orientation: portrait)");
  function cassettoCarte(v) {
    document.body.classList.toggle("carte-aperte", v);
    $("#bCarte").setAttribute("aria-expanded", String(v));
  }
  $("#bCarte").onclick = () => cassettoCarte(!document.body.classList.contains("carte-aperte"));
  $("#carte").addEventListener("click", (e) => {
    if (verticale.matches && e.target.closest(".carta:not(:disabled)")) setTimeout(() => cassettoCarte(false), 180);
  });
  let hintTimer;
  function hint(t, ico, potenza) {
    const h = $("#hint"); h.replaceChildren();
    clearTimeout(hintTimer); h.classList.remove("sparito");
    if (t && potenza == null && verticale.matches) hintTimer = setTimeout(() => h.classList.add("sparito"), 5000);
    if (ico && t) h.append(ICO(ico));
    h.append(t || ""); h.hidden = !t;
    h.classList.toggle("risoluzione", potenza != null);
    if (potenza != null) h.style.setProperty("--pot-colore", colore(potenza));
    else h.style.removeProperty("--pot-colore");
  }

  // pannello del territorio selezionato: rinforzi e ordini che partono da lì
  function renderSel() {
    const box = $("#selBox");
    if (!sel || s.own[sel] !== ME || anim) { box.hidden = true; return; }
    box.replaceChildren();
    const head = el("div", "sh");
    const titolo = el("h2", null, NT(sel));
    titolo.id = "selTitolo";
    head.append(titolo, el("span", "mono", `${s.tr[sel] + extra(sel)} ${L("truppe", "troops")}${usciti(sel) ? ` (${usciti(sel)} ${L("in uscita", "leaving")})` : ""}`));
    const x = el("button", "sx"); x.append(ICO("chiudi")); x.setAttribute("aria-label", L("Chiudi", "Close")); x.type = "button"; x.onclick = () => { sel = null; render(); }; head.append(x);
    box.append(head);
    const area = mondo.meta[sel].sub;
    const bonus = POT.continenti(s, mondo, ME).find((c) => c.area === area)?.bonus;
    if (bonus) box.append(el("p", "smsg", `${nomeArea(area)} · +${bonus} ${L("rinforzi con il continente completo", "reinforcements for holding the continent")}`));
    const libere = rinfTot() - rinfUsati();
    const rb = el("div", "srow");
    rb.append(el("span", null, L("Rinforzi", "Reinforce")));
    const add = (n, t) => { const b = el("button", null, t); b.type = "button"; b.disabled = n > 0 ? !libere : !(piano.metti[sel] > 0); b.onclick = () => { const m = n > 0 ? Math.min(n, libere) : Math.max(n, -(piano.metti[sel] || 0)); piano.metti[sel] = (piano.metti[sel] || 0) + m; if (!piano.metti[sel]) delete piano.metti[sel]; render(); }; rb.append(b); };
    add(-1, "−"); add(1, "+1"); add(5, "+5"); add(999, L("tutti", "all"));
    box.append(rb);
    const ord = piano.ordini.filter((o) => o.da === sel);
    for (const o of ord) {
      const r = el("div", "srow ord");
      const q = s.own[o.a];
      r.append((() => { const t = el("span"); t.append(ICO(o.para ? "paracadute" : q === ME ? "freccia" : "spade"), (o.ponte ? L("Ponte aereo → ", "Airlift → ") : "") + NT(o.a)); return t; })());
      const n = el("b", "mono", String(o.n));
      const st = (d) => { const b = el("button", null, d > 0 ? "+" : "−"); b.type = "button"; b.onclick = () => { o.n = Math.max(1, Math.min(o.n + d, o.n + disp(sel), o.para ? POT.OPZ.paraMax : o.ponte ? POT.OPZ.ponteMax : 1e9)); render(); }; return b; };
      const del = el("button"); del.append(ICO("chiudi")); del.setAttribute("aria-label", L("Togli", "Remove")); del.type = "button"; del.onclick = () => { piano.ordini = piano.ordini.filter((y) => y !== o); render(); };
      r.append(st(-1), n, st(1), del);
      box.append(r);
    }
    if (!ord.length) box.append(el("p", "smsg", L("Tocca un territorio confinante per attaccarlo o spostarci truppe.", "Tap a bordering territory to attack it or move troops there.")));
    box.hidden = false;
  }

  // clic sulla mappa
  function clic(id) {
    if (!s || anim || manoInviata || s.fine || !id || s.own[id] === undefined) return;
    if (s.pl[ME].fuori) return;
    const mio = s.own[id] === ME;
    if (carta) {
      const C = catalogo()[carta], B = C.bersaglio;
      if (B === "salto") {
        const distante = sel && sel !== id && !mondo.adj[sel].includes(id);
        if (mio && (!distante || s.v < 2)) { sel = id; hint(cartaAiuto(carta)); render(); return; }
        if (!sel) { hint(cartaAiuto(carta)); return; }
        if (!mio && POT.distanze(mondo)(sel, id) !== 2) { hint(L("Serve un bersaglio a due passi esatti.", "The target must be exactly two steps away.")); return; }
        const n = Math.min(POT.OPZ.paraMax, disp(sel));
        if (n < 1) { hint(L("Non ci sono truppe libere qui.", "No free troops here.")); return; }
        piano.ordini.push({ da: sel, a: id, n, para: true }); carta = null; hint(primoAiuto()); render(); return;
      }
      if (B === "ponte") {
        if (!mio) { hint(cartaAiuto(carta)); return; }
        if (!sel || sel === id) { sel = id; hint(cartaAiuto(carta)); render(); return; }
        if (mondo.adj[sel].includes(id)) { hint(L("Per un territorio confinante basta un normale spostamento. Il ponte aereo serve per quelli lontani.", "A bordering territory only needs a normal move. The airlift is for distant ones.")); return; }
        const n = Math.min(POT.OPZ.ponteMax, disp(sel));
        if (n < 1) { hint(L("Non ci sono truppe libere qui.", "No free troops here.")); return; }
        piano.ordini.push({ da: sel, a: id, n, ponte: true }); carta = null; hint(primoAiuto()); render(); return;
      }
      const t = B === "potenza" ? s.own[id] : id;
      if (!POT.bersaglioValido(s, mondo, ME, B, t)) { hint(cartaAiuto(carta)); return; }
      piano.carte.push({ c: carta, t }); carta = null; hint(primoAiuto()); render(); return;
    }
    // finché restano rinforzi, ogni tocco su un tuo territorio aggiunge 1 truppa (Andrea 29/11, come Wartime Glory);
    // finiti i rinforzi i tocchi tornano a selezionare e spostare. Il pannello resta per togliere o metterne di più.
    const libere = rinfTot() - rinfUsati();
    if (mio && libere > 0) {
      piano.metti[id] = (piano.metti[id] || 0) + 1;
      sel = id;
      hint(libere > 1 ? L(`+1 truppa su ${NT(id)}. Restano ${libere - 1} rinforzi.`, `+1 troop on ${NT(id)}. ${libere - 1} reinforcements left.`)
        : L("Rinforzi piazzati. Ora tocca un territorio confinante per attaccarlo.", "Reinforcements placed. Now tap a bordering territory to attack it."));
      render(); return;
    }
    if (mio && sel !== id) {
      // territorio mio: se confina con quello selezionato e ho truppe, sposto; altrimenti lo seleziono
      if (sel && mondo.adj[sel].includes(id) && disp(sel) > 0 && !piano.ordini.some((o) => o.da === sel && o.a === id)) {
        piano.ordini.push({ da: sel, a: id, n: disp(sel) }); render(); return;
      }
      sel = id; render(); return;
    }
    if (mio) { sel = null; render(); return; }
    if (!sel) { hint(L("Prima tocca un tuo territorio che confina con questo.", "First tap one of your territories bordering this one.")); return; }
    if (!mondo.adj[sel].includes(id)) { hint(L(`${NT(id)} non confina con ${NT(sel)}. Per saltare un territorio usa i Paracadutisti.`, `${NT(id)} does not border ${NT(sel)}. Use Paratroopers to skip one.`)); return; }
    const gia = piano.ordini.find((o) => o.da === sel && o.a === id);
    if (gia) { gia.n += Math.max(0, disp(sel)); render(); return; }
    const n = disp(sel);
    if (n < 1) { hint(L("Non ci sono truppe libere: aggiungi rinforzi o togli un altro ordine.", "No free troops: add reinforcements or remove another order.")); return; }
    piano.ordini.push({ da: sel, a: id, n }); hint(""); render();
  }

  // ---------- turno: piani dei bot, risoluzione, animazione ----------
  async function pronto() {
    if (anim || manoInviata || !s || s.fine) return;
    if (sala) return inviaOrdini();
    anim = true; clearInterval(timer); $("#bPronto").disabled = true; sel = null; carta = null;
    hint(L("Gli ordini partono…", "Orders under way…"));
    renderSel(); renderCarte();
    const piani = s.pl.map((p) => (p.fuori ? null : p.i === ME ? piano : POT.bot(s, mondo, p.i)));
    const prima = { own: Object.assign({}, s.own), tr: Object.assign({}, s.tr) };
    const ev = POT.turno(s, mondo, piani);
    await anima(prima, ev);
    sync(s.own, s.tr); M.rebuild(); anim = false;
    if (s.fine) return fine();
    nuovoTurno();
  }
  let frecce = []; // ordini in corso, disegnati sulla mappa
  const wait = (ms) => new Promise((r) => setTimeout(r, skip ? 0 : ms));
  let skip = false;
  async function anima(prima, ev) {
    skip = false;
    const v = prima, nm = (i) => s.pl[i]?.nome || L("Neutrale", "Neutral");
    mostra = { own: Object.assign({}, v.own), tr: Object.assign({}, v.tr) };
    const mio = (e) => e.p === ME || e.q === ME;
    for (const e of ev) {
      if (e.k === "carta") {
        const C = catalogo()[e.c], cn = cartaNome(C);
        if (e.aggiunte != null) mostra.tr[e.t] += e.aggiunte;
        else if (s.v < 2 && e.c === "rinforzi") mostra.tr[e.t] += 5;
        if (s.v < 2 && e.c === "kamikaze") mostra.tr[e.t] = Math.max(1, mostra.tr[e.t] - e.n);
        if (s.v >= 2 && e.c === "kamikaze" && e.da) mostra.tr[e.da]--;
        for (const { t, n } of e.colpi || []) mostra.tr[t] -= n;
        for (const [t, n] of Object.entries(e.recuperi || {})) mostra.tr[t] += n;
        if (e.ribelle) { mostra.own[e.t] = null; mostra.tr[e.t] = e.ribelle; G.state.owner[e.t] = e.t; M.rebuild(); }
        if (e.c === "insurrezione" && e.preso) { mostra.own[e.t] = e.p; G.state.owner[e.t] = oid(e.p); M.rebuild(); }
        if (e.c === "insurrezione" && !e.preso && (e.p === ME || e.q === ME)) { hint(L(`Insurrezione fallita a ${NT(e.t)}.`, `Uprising failed in ${NT(e.t)}.`), "fulmine"); await wait(700); }
        const dove = typeof e.t === "string" ? NT(e.t) : e.t == null ? null : nm(e.t);
        if (typeof e.t === "string") { M.pulse(e.t, colore(e.p)); }
        hint(L(`${cn} di ${nm(e.p)}${dove ? ` · ${dove}` : ""}`, `${cn} by ${nm(e.p)}${dove ? ` · ${dove}` : ""}`), "fulmine", e.p);
        M.refresh(); await wait(440);
      } else if (e.k === "rinforzi") {
        for (const id in e.metti) mostra.tr[id] += e.metti[id];
      } else if (e.k === "partenze") {
        for (const o of e.ordini) mostra.tr[o.da] -= o.n;
      } else if (e.k === "postazione") {
        mostra.tr[e.t] -= e.n;
        if (e.convertita) mostra.tr[e.da] += e.n;
      } else if (e.k === "intercetta") {
        hint(L(`Contraerea a ${NT(e.t)}`, `Anti-air interception in ${NT(e.t)}`), "scudo"); await wait(400);
      } else if (e.k === "frontale") {
        frecce = [{ ...e }, { da: e.a, a: e.da, p: e.q, n: e.m }]; M.refresh();
        hint(L(`Scontro frontale · ${nm(e.p)} ${e.n} contro ${e.m} ${nm(e.q)}`, `Head-on clash · ${nm(e.p)} ${e.n} vs ${e.m} ${nm(e.q)}`), "spade", e.p); await wait(650);
      } else if (e.k === "attacco" || e.k === "sposta" || e.k === "scudo" || e.k === "tregua" || e.k === "blocco") {
        // partenza (le truppe escono tutte insieme: qui una alla volta, per farle vedere)
        if (s.v < 2) mostra.tr[e.da] = Math.max(1, mostra.tr[e.da] - (e.n || 0));
        for (const o of e.rientri || []) mostra.tr[o.da] += o.n;
        frecce = [{ da: e.da, a: e.a, p: e.p, n: e.n }];
        M.refresh();
        if (e.k === "sposta") { mostra.tr[e.a] += e.n - (e.perdute || 0); await wait(120); continue; }
        if (e.k === "blocco") {
          if (s.v < 2) mostra.tr[e.da] += e.n || 0;
          if (mio(e)) { hint(L(`Attacco bloccato a ${NT(e.a)}`, `Attack blocked at ${NT(e.a)}`), "scudo"); await wait(550); }
          continue;
        }
        if (e.k === "scudo" || e.k === "tregua") {
          if (s.v < 2) mostra.tr[e.da] += e.n || 0;
          if (mio(e)) { hint(e.k === "scudo" ? L(`Lo scudo protegge ${NT(e.a)}: l'attacco ${s.pl[e.p] ? "di " + nm(e.p) : ""} rimbalza.`, `The shield protects ${NT(e.a)}: the attack bounces off.`) : L(`Tregua: ${nm(e.p)} non può attaccare ${NT(e.a)}.`, `Truce: ${nm(e.p)} cannot attack ${NT(e.a)}.`)); await wait(900); }
          continue;
        }
        const chi = e.q == null ? L("neutrale", "neutral") : nm(e.q);
        const rilevante = mio(e) || e.preso && (e.n >= 6 || e.q != null);
        if (rilevante) M.flash([e.a], colore(e.p), 900);
        await wait(rilevante ? (mio(e) ? 650 : 260) : 40);
        if (e.preso) { mostra.own[e.a] = e.p; mostra.tr[e.a] = e.resta; G.state.owner[e.a] = oid(e.p); if (rilevante) M.rebuild(); }
        else mostra.tr[e.a] = e.restaD;
        if (mio(e)) {
          const txt = e.preso ? L(`${nm(e.p)} conquista ${NT(e.a)} (${chi}): ${e.n} contro ${e.difesa}, restano ${e.resta}`, `${nm(e.p)} takes ${NT(e.a)} (${chi}): ${e.n} vs ${e.difesa}, ${e.resta} left`)
            : L(`${nm(e.p)} respinto a ${NT(e.a)} (${chi}): ${e.n} contro ${e.difesa}, la difesa tiene con ${e.restaD}`, `${nm(e.p)} repelled at ${NT(e.a)} (${chi}): ${e.n} vs ${e.difesa}, defence holds with ${e.restaD}`);
          hint(txt, e.para ? "paracadute" : "spade", e.p); await wait(700);
        }
      } else if (e.k === "eliminato") {
        hint(L(`${nm(e.p)} è eliminata`, `${nm(e.p)} is eliminated`), "teschio"); await wait(650);
      }
    }
    frecce = [];
  }

  function fine() {
    clearInterval(timer);
    const c = classificaPartita(), w = s.pl[s.fine.p], tot = Object.keys(s.own).length;
    const perche = {
      capitali: L("ha difeso due capitali per un turno intero", "held two capitals for a full turn"),
      tempoCapitali: L("vince allo scadere per capitali e territori", "wins on capitals and territory at the turn limit"),
      maggioranza: L("ha conquistato la maggioranza del mondo", "has conquered most of the world"),
      tempo: L("ha più territori allo scadere", "holds the most territories at the end"),
      spareggio: L("chiude lo spareggio con più territori di tutti", "ends the tiebreak with the most territories"),
      eliminazione: L("ha eliminato tutte le altre potenze", "has eliminated every other power"),
      obiettivo: L("ha completato il suo obiettivo", "completed their objective"),
    }[s.fine.perche] || "";
    $("#fK").textContent = s.fine.p === ME ? L("VITTORIA", "VICTORY") : L("FINE DELLA PARTITA", "GAME OVER");
    $("#fH").textContent = w ? `${w.nome} ${perche}` : L("Nessuna potenza rimasta", "No power remains");
    const ol = $("#fRank"); ol.replaceChildren();
    for (const r of c) {
      const li = el("li", r.p === ME ? "p-mio" : ""), f = el("img"), nome = el("span", null, s.pl[r.p].nome);
      f.src = s.pl[r.p].bandiera; f.alt = "";
      const obiettivo = testoObiettivo(r.p).join(" · ");
      if (obiettivo) nome.append(el("small", "esito-obiettivo", obiettivo));
      li.append(f, nome, el("span", "mono", s.modo === "capitali" ? `${contiCapitali(r.p)} · ${r.terr}` : `${r.terr}/${tot} · ${r.truppe}`));
      ol.append(li);
    }
    if ($("#obiettivo").open) $("#obiettivo").close();
    $("#fine").classList.remove("hidden");
    $("#bPronto").hidden = true; hint("");
  }

  // ---------- viste, gettoni e bersagli ----------
  const VISTA = "alea.risiko.vista";
  M.mappaAlternativa = {
    get globo() { try { return localStorage.getItem(VISTA) !== "piatta"; } catch { return true; } },
    salva(globo) {
      if (!globo) M.home(0); // vista piatta sempre intera: lì non si zooma
      document.body.classList.toggle("vista-piatta", !globo);
      try { localStorage.setItem(VISTA, globo ? "globo" : "piatta"); } catch { /* preferenza facoltativa */ }
      orientamento(globo);
    },
  };
  // la vista piatta si inquadra sotto la barra in alto, così non copre la Russia (Andrea 29/11)
  M.zoomBloccato = () => !window.GD_GLOBO?.on;
  M.spazioAlto = () => { const t = $(".top"); return t ? Math.ceil(t.getBoundingClientRect().bottom) : 0; };

  // ---------- schermo intero (Andrea 29/11) ----------
  // Android e PC: Fullscreen API, e sul telefono orizzontale bloccato con la vista piatta.
  // iPhone: le pagine non vanno a schermo intero, quindi una breve guida per aprire il gioco dalla schermata Home.
  const D = document, docEl = D.documentElement;
  const inSchermo = () => !!(D.fullscreenElement || D.webkitFullscreenElement);
  const puoSchermo = !!(docEl.requestFullscreen || docEl.webkitRequestFullscreen) && (D.fullscreenEnabled ?? D.webkitFullscreenEnabled ?? true);
  const comeApp = matchMedia("(display-mode: fullscreen), (display-mode: standalone)").matches || navigator.standalone === true;
  const telefono = matchMedia("(pointer: coarse)").matches;
  function orientamento(globo = window.GD_GLOBO?.on) {
    const o = screen.orientation;
    if (!o || !telefono || !inSchermo()) return;
    try {
      if (globo) o.unlock?.();
      else o.lock?.("landscape")?.catch(() => { /* non tutti i browser lo permettono */ });
    } catch { /* idem */ }
  }
  function guidaHome() {
    let d = $("#guidaHome");
    if (!d) {
      d = el("dialog", "box"); d.id = "guidaHome"; d.setAttribute("aria-labelledby", "guidaHomeTitolo");
      const h = el("h2", "", L("Gioca a schermo intero", "Play full screen")); h.id = "guidaHomeTitolo";
      const p = el("p", "", L("Su iPhone Safari non può nascondere le sue barre. Apri il gioco come app:",
        "On iPhone, Safari can't hide its bars. Open the game as an app:"));
      const ol = el("ol");
      for (const t of [L("Tocca Condividi in basso (il quadrato con la freccia)", "Tap Share at the bottom (the square with the arrow)"),
        L("Scegli «Aggiungi alla schermata Home»", "Choose “Add to Home Screen”"),
        L("Apri Imperium Mundi dalla schermata Home: niente barre di Safari", "Open Imperium Mundi from the Home Screen: no Safari bars")]) ol.append(el("li", "", t));
      const x = el("button", "", L("Ho capito", "Got it")); x.type = "button"; x.onclick = () => d.close();
      const b = el("div", "btns"); b.append(x);
      d.append(h, p, ol, b); D.body.append(d);
    }
    d.showModal();
  }
  function aggiornaSchermo() {
    const b = $("#bSchermo"); if (!b) return;
    const on = inSchermo(), t = on ? L("Esci da schermo intero", "Exit full screen") : L("Schermo intero", "Full screen");
    b.title = t; b.setAttribute("aria-label", t); b.setAttribute("aria-pressed", String(on));
    b.replaceChildren(window.GD_ICO ? window.GD_ICO.el(on ? "finestra" : "schermo") : D.createTextNode(on ? "⤡" : "⤢"));
    orientamento();
  }
  M.pulsanteSchermo = () => {
    if (comeApp && !puoSchermo) return null; // già aperto come app su iPhone: niente da fare
    const b = el("button"); b.type = "button"; b.id = "bSchermo";
    b.onclick = async () => {
      if (!puoSchermo) return guidaHome();
      try {
        if (inSchermo()) await (D.exitFullscreen || D.webkitExitFullscreen).call(D);
        else await (docEl.requestFullscreen || docEl.webkitRequestFullscreen).call(docEl, { navigationUI: "hide" });
      } catch { /* rifiutato dal browser: si resta come prima */ }
    };
    setTimeout(aggiornaSchermo);
    return b;
  };
  D.addEventListener("fullscreenchange", aggiornaSchermo);
  D.addEventListener("webkitfullscreenchange", aggiornaSchermo);

  let gettoniGlobo = [], gettoniPiatti = [], bandierineGlobo = [], cameraPiatta;
  const dentro = (r, x, y) => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3];
  const sovrapposti = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  const gettoneIn = (gettoni, x, y) => gettoni.reduce((vicino, g) => {
    if (!dentro(g.box, x, y)) return vicino;
    const d = (g.x - x) ** 2 + (g.y - y) ** 2;
    return !vicino || d < vicino.d ? { id: g.id, d } : vicino;
  }, null)?.id;
  M.bersaglioGlobo = (x, y) => gettoneIn(gettoniGlobo, x, y) || bandierineGlobo.find((b) => dentro(b.box, x, y))?.id;
  M.bersaglioPiatto = (x, y, T) => gettoneIn(gettoniPiatti, (x - T.x) / T.k, (y - T.y) / T.k);
  M.bandieraGlobo = () => !mostra;
  M.overlayGlobo = (X, punto, traccia) => {
    gettoniGlobo = []; bandierineGlobo = [];
    disegnaMappa(X, 1, punto, (ids, contorno) => {
      X.beginPath();
      for (const id of ids) traccia(id);
      if (contorno) X.stroke(); else X.fill();
    }, gettoniGlobo, false);
  };
  const OCEANI = [
    [-150, 30, "Pacifico", "Pacific"], [-111, -28, "Pacifico", "Pacific"],
    [-42, 23, "Atlantico", "Atlantic"], [-24, -32, "Atlantico", "Atlantic"],
    [81, -32, "Indiano", "Indian"], [10, 76, "Artico", "Arctic"],
  ];
  let cartografia;
  function cartePiatte() {
    const proiezione = M.proiezionePiatta();
    if (cartografia?.proiezione !== proiezione || cartografia?.mondo !== mondo) {
      const geo = d3.geoPath(proiezione), rotte = [];
      for (const id of mondo.ids) for (const vicino of mondo.adj[id]) {
        if (id >= vicino || !POT.viaMare(mondo, id, vicino)) continue;
        const a = window.GD_CENTRI[id], b = window.GD_CENTRI[vicino];
        if (a && b) rotte.push({ id, vicino, path: new Path2D(geo({ type: "LineString", coordinates: [a, b] })) });
      }
      cartografia = { mondo, proiezione, rotte, griglia: new Path2D(geo(d3.geoGraticule().step([30, 20])())),
        oceani: OCEANI.map(([lon, lat, it, en]) => [proiezione([lon, lat]), L(it, en)]) };
    }
    return cartografia;
  }
  const disegnaPiatto = (X, ids, contorno) => {
    for (const id of ids) {
      const p = M.pathOf(id);
      if (p) { if (contorno) X.stroke(p); else X.fill(p); }
    }
  };
  M.disegnaPiatto = (X, k, { x, y, w, h }) => {
    cameraPiatta = { x, y, k };
    gettoniPiatti = [];
    const carta = cartePiatte();
    const mare = X.createLinearGradient(0, y, 0, y + h);
    mare.addColorStop(0, "#0b1426"); mare.addColorStop(0.5, "#10203a"); mare.addColorStop(1, "#0b1426");
    X.save();
    X.fillStyle = mare; X.fillRect(x - 1, y - 1, w + 2, h + 2);
    const tex = texturaPiatta(carta.proiezione);
    if (tex) X.drawImage(tex.canvas, tex.x, tex.y, tex.w, tex.h);
    X.strokeStyle = "rgba(177,216,240,0.12)"; X.lineWidth = 0.8 / k; X.stroke(carta.griglia);
    X.fillStyle = "rgba(205,232,250,0.5)";
    X.font = `600 ${(innerWidth <= 480 ? 10 : 17) / k}px Cinzel, Georgia, serif`;
    X.textAlign = "center"; X.textBaseline = "middle";
    for (const [[px, py], nome] of carta.oceani) X.fillText(nome.toUpperCase(), px, py);
    X.lineJoin = "round";
    X.lineWidth = 1.7 / k; X.lineCap = "round"; X.setLineDash([0.1 / k, 4.8 / k]);
    for (const r of carta.rotte) {
      X.strokeStyle = r.id === sel || r.vicino === sel ? "#ffebbe" : "rgba(226,242,255,0.84)";
      X.stroke(r.path);
    }
    X.restore();
    if (mostra) disegnaMappa(X, k, (id) => M.labelOf(id), (ids, contorno) => disegnaPiatto(X, ids, contorno), gettoniPiatti, true);
    else {
      X.fillStyle = "#3f6477"; disegnaPiatto(X, mondo.ids, false);
      X.lineWidth = 1 / k; X.strokeStyle = "#17263b"; disegnaPiatto(X, mondo.ids, true);
    }
  };

  // Cartina fisica del globo (img/terra-r.jpg, equirettangolare) riproiettata nella proiezione della vista piatta.
  // Si calcola una volta sola, a pezzi per non bloccare la pagina, poi si disegna come immagine (Andrea 29/11).
  let texPiatta = null;
  function texturaPiatta(proiezione) {
    if (texPiatta?.proiezione === proiezione) return texPiatta.pronta ? texPiatta : null;
    const t = texPiatta = { proiezione, pronta: false };
    const img = new Image();
    img.onload = () => {
      if (texPiatta !== t) return;
      const SW = 2048, SH = 1024, src = document.createElement("canvas"); src.width = SW; src.height = SH;
      const sx = src.getContext("2d", { willReadFrequently: true }); sx.drawImage(img, 0, 0, SW, SH);
      const dati = sx.getImageData(0, 0, SW, SH).data;
      const [[x0, y0], [x1, y1]] = d3.geoPath(proiezione).bounds({ type: "Sphere" });
      const OW = 1400, sc = OW / (x1 - x0), OH = Math.round((y1 - y0) * sc);
      const out = document.createElement("canvas"); out.width = OW; out.height = OH;
      const ox = out.getContext("2d"), px = ox.createImageData(OW, OH), d = px.data;
      let riga = 0;
      (function pezzo() {
        if (texPiatta !== t) return;
        const fino = Math.min(OH, riga + 60);
        for (; riga < fino; riga++) for (let c = 0; c < OW; c++) {
          const mx = x0 + (c + 0.5) / sc, my = y0 + (riga + 0.5) / sc, ll = proiezione.invert([mx, my]);
          if (!ll || !isFinite(ll[0]) || !isFinite(ll[1])) continue;
          const back = proiezione(ll);
          if (!back || Math.abs(back[0] - mx) > 1 || Math.abs(back[1] - my) > 1) continue; // fuori dalla sfera
          const u = Math.min(SW - 1, Math.max(0, Math.floor((ll[0] + 180) / 360 * SW)));
          const v = Math.min(SH - 1, Math.max(0, Math.floor((90 - ll[1]) / 180 * SH)));
          const i = (riga * OW + c) * 4, j = (v * SW + u) * 4;
          d[i] = dati[j]; d[i + 1] = dati[j + 1]; d[i + 2] = dati[j + 2]; d[i + 3] = 255;
        }
        if (riga < OH) return setTimeout(pezzo, 0);
        ox.putImageData(px, 0, 0);
        Object.assign(t, { canvas: out, x: x0, y: y0, w: x1 - x0, h: y1 - y0, pronta: true });
        M.render();
      })();
    };
    img.src = "img/terra-r.jpg";
    return null;
  }

  function disegnaBandierine(X, gettoni) {
    const occupati = gettoni.map((g) => g.box);
    for (const g of gettoni) {
      if (g.o == null) continue;
      const e = M.flagEntry(s.pl[g.o].bandiera);
      if (!e.ready || !e.img.width) continue;
      const fh = 11, fw = Math.min(22, fh * e.img.width / e.img.height);
      const x = g.box[2] + 4, y = g.y, top = y - 18;
      const box = [x - 2, top - 2, x + fw + 2, y + 2];
      if (box[2] > innerWidth || box[1] < 0 || occupati.some((r) => sovrapposti(box, r))) continue;
      occupati.push(box);
      bandierineGlobo.push({ id: g.id, box });
      X.fillStyle = "#ebdfc2"; X.fillRect(x - 0.8, top, 1.6, y - top);
      X.drawImage(e.img, x + 0.8, top, fw, fh);
      X.strokeStyle = colore(g.o); X.lineWidth = 1; X.strokeRect(x + 0.8, top, fw, fh);
    }
  }

  function disegnaMappa(X, k, punto, disegna, gettoni, piatto) {
    if (!mostra) return;
    const items = [], territori = s.pl.map(() => []), neutrali = [];
    for (const id in mostra.own) {
      const o = mostra.own[id];
      (o == null ? neutrali : territori[o]).push(id);
      const p = punto(id);
      if (!p || (!piatto && (p[0] < 0 || p[0] > innerWidth || p[1] < 0 || p[1] > innerHeight))) continue;
      const n = mostra.tr[id] + (!anim && o === ME && piano ? extra(id) : 0);
      items.push({ id, x: p[0], y: p[1], o, n, pri: o === ME ? 3 : o != null ? 2 : 1 });
    }
    items.sort((a, b) => Number(b.id === sel) - Number(a.id === sel) || b.pri - a.pri || b.n - a.n);
    X.save();
    X.lineJoin = "round";
    // Cartina fisica sotto, ogni territorio velato nel colore del padrone e confini marcati (Andrea 29/11):
    // si capisce a colpo d'occhio di chi è ogni territorio, su globo e piatta.
    X.fillStyle = "rgba(4,8,14,0.5)";
    disegna(neutrali, false);
    X.globalAlpha = 0.46;
    for (const [o, ids] of territori.entries()) if (ids.length) { X.fillStyle = colore(o); disegna(ids, false); }
    X.globalAlpha = 1;
    X.lineWidth = 3.6 / k; X.strokeStyle = "rgba(8,5,16,0.85)"; disegna(mondo.ids, true);
    for (const [o, ids] of territori.entries()) {
      if (!ids.length) continue;
      X.lineWidth = 1.7 / k; X.strokeStyle = colore(o); disegna(ids, true);
    }
    if (!piatto) {
      if (!anim && mondo === mappa.mondo) {
        X.lineWidth = 1.5; X.setLineDash([4, 5]);
        for (const id of mondo.ids) for (const vicino of mondo.adj[id]) {
          if (id >= vicino || !POT.viaMare(mondo, id, vicino)) continue;
          const a = punto(id), b = punto(vicino);
          if (!a || !b || Math.abs(a[0] - b[0]) > innerWidth * 0.55) continue;
          X.strokeStyle = id === sel || vicino === sel ? "#fff6e4" : "rgba(225,235,250,0.54)";
          X.beginPath(); X.moveTo(a[0], a[1]); X.lineTo(b[0], b[1]); X.stroke();
        }
        X.setLineDash([]);
      }
    }
    if (sel && !anim) { X.lineWidth = 2.2 / k; X.strokeStyle = "#ffefb7"; disegna([sel], true); }
    const ord = anim ? frecce : piano ? piano.ordini.map((o) => ({ ...o, p: ME })) : [];
    for (const o of ord) {
      const a = punto(o.da), b = punto(o.a);
      if (a && b) freccia(X, a, b, colore(o.p), k, o.para);
    }
    const fine = piatto && innerWidth <= 480;
    X.font = `800 ${(fine ? 10 : 12) / k}px ui-monospace, Consolas, monospace`;
    X.textAlign = "center"; X.textBaseline = "middle";
    // Il selezionato ha precedenza anche quando due gettoni della vista piatta si incrociano.
    const pila = piatto ? items.slice().reverse() : items;
    for (const it of pila) {
      const t = String(it.n);
      const r = Math.max(fine ? 8 : 11, t.length * (fine ? 3 : 3.7) + 3.5) / k;
      const hw = r, hh = r;
      const box = [it.x - hw, it.y - hh, it.x + hw, it.y + hh];
      if (!piatto && gettoni.some((g) => sovrapposti(box, g.box))) continue;
      gettoni.push({ ...it, box });
      X.beginPath(); X.arc(it.x, it.y, r, 0, Math.PI * 2);
      X.fillStyle = it.o == null ? "#3a4256" : colore(it.o); X.fill();
      X.lineWidth = (it.id === sel ? 2.6 : 1.6) / k;
      X.strokeStyle = it.id === sel ? "#fff1ba" : "#120d1c"; X.stroke();
      X.strokeStyle = "#1a1326"; X.lineWidth = 2.6 / k; X.strokeText(t, it.x, it.y + 0.5 / k);
      X.fillStyle = "#fffaf2"; X.fillText(t, it.x, it.y + 0.5 / k);
    }
    X.restore();
  }
  function freccia(X, a, b, col, k, para) {
    const dx = b[0] - a[0], dy = b[1] - a[1], L0 = Math.hypot(dx, dy) || 1, ux = dx / L0, uy = dy / L0;
    const s0 = 12 / k, e0 = 14 / k, ax = a[0] + ux * s0, ay = a[1] + uy * s0, bx = b[0] - ux * e0, by = b[1] - uy * e0;
    X.strokeStyle = col; X.fillStyle = col; X.lineWidth = 3 / k; X.globalAlpha = 0.95;
    if (para) X.setLineDash([6 / k, 5 / k]);
    X.beginPath(); X.moveTo(ax, ay); X.lineTo(bx, by); X.stroke(); X.setLineDash([]);
    const h = 9 / k; X.beginPath(); X.moveTo(bx + ux * h, by + uy * h); X.lineTo(bx - uy * h * 0.6, by + ux * h * 0.6); X.lineTo(bx + uy * h * 0.6, by - ux * h * 0.6); X.closePath(); X.fill();
    X.globalAlpha = 1;
  }

  // suggerimento al passaggio
  function tip(id, e) {
    const t = $("#tip");
    if (!id || !s || !e) { t.hidden = true; return; }
    const o = (mostra || s).own[id], n = (mostra || s).tr[id];
    const a = mondo.meta[id].sub, bonus = POT.continenti(s, mondo, ME).find((c) => c.area === a)?.bonus;
    t.textContent = `${NT(id)} · ${o == null ? L("neutrale", "neutral") : s.pl[o].nome} · ${n} ${L("truppe", "troops")}${bonus ? ` · ${nomeArea(a)} +${bonus}` : ""}`;
    t.style.left = Math.min(innerWidth - 220, e.clientX + 14) + "px"; t.style.top = e.clientY + 14 + "px"; t.hidden = false;
  }

  // ---------- creazione della potenza ----------
  let cfgTempo = 60, ultimaCfg = null;
  const chiaveSala = `alea.stanza.${tipoOnline}`;
  const codiceValido = /^[A-HJ-NP-Z2-9]{8}$/;
  function ultimoCodice() {
    try { return localStorage.getItem(chiaveSala) || ""; } catch { return ""; }
  }
  function memorizzaSala(codice) {
    if (codice) urlPartita.searchParams.set("stanza", codice);
    else urlPartita.searchParams.delete("stanza");
    history.replaceState(null, "", urlPartita);
    if (codice) { try { localStorage.setItem(chiaveSala, codice); } catch { /* memoria non disponibile */ } }
  }
  function idOnline() {
    try {
      let id = localStorage.getItem("alea.id");
      if (!/^[0-9a-f]{32}$/.test(id || "")) {
        id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, "0")).join("");
        localStorage.setItem("alea.id", id);
      }
      return id;
    } catch { return ""; }
  }
  async function apiStanza(via, corpo, query = {}) {
    const id = idOnline();
    if (!id) return { errore: "profilo" };
    const endpoint = "api/potenza/" + via;
    try {
      const parametri = new URLSearchParams({ id, da: s?.turno || 0, ...query });
      const r = await fetch(corpo ? endpoint : `${endpoint}?${parametri}`, corpo ? {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...corpo, id }),
      } : { cache: "no-store" });
      return await r.json();
    } catch { return { errore: "rete" }; }
  }
  function mazzoOffline() {
    let salvato = [];
    try { const dati = JSON.parse(localStorage.getItem(`alea.mazzo.${idOnline()}`) || "[]"); if (Array.isArray(dati)) salvato = dati; } catch { /* preferenza locale assente */ }
    const disponibili = LV.carteMazzo(mioLivello ?? 0);
    return { disponibili, livello: mioLivello ?? 0, carte: LV.mazzoPredefinito(disponibili, salvato) };
  }
  const caricaMazzo = () => apiStanza("mazzo");
  async function apriMazzo() {
    const codice = sala?.fase === "attesa" ? sala.codice : null;
    const d = $("#mazzo");
    const errore = $("#mazzoErrore");
    modificaMazzo = null;
    $("#mazzoSalva").disabled = true;
    $("#mazzoCarte").replaceChildren();
    $("#mazzoConto").textContent = L("Caricamento…", "Loading…");
    errore.textContent = "";
    d.showModal();
    let dati = await (codice ? apiStanza("mazzo", null, { codice }) : caricaMazzo());
    if (!d.open) return;
    if (dati.errore && (codice || tipoOnline)) { errore.textContent = erroreStanza(dati.errore); return; }
    if (dati.errore) dati = { ...mazzoOffline(), offline: true };
    modificaMazzo = { ...dati, codice };
    renderMazzo();
  }
  function renderMazzo() {
    const { carte, disponibili } = modificaMazzo, grid = $("#mazzoCarte");
    $("#mazzoConto").textContent = L(`${carte.length}/${LV.POSTI_MAZZO} carte selezionate`, `${carte.length}/${LV.POSTI_MAZZO} cards selected`);
    $("#mazzoSalva").disabled = !LV.mazzoValido(carte, disponibili);
    grid.replaceChildren(...Object.entries(POT.CARTE).map(([k, C]) => {
      const b = el("button", "carta"), scelta = carte.includes(k), blocco = !disponibili.includes(k), livello = LV.livelloCarta(k);
      b.type = "button";
      b.setAttribute("aria-pressed", String(scelta));
      b.disabled = blocco;
      b.classList.toggle("bloccata", blocco);
      b.title = cartaTesto(C);
      const prezzo = el("b", "cc mono costo");
      if (blocco) prezzo.append(ICO("lucchetto"), L(`Liv. ${livello}`, `Lv. ${livello}`));
      else prezzo.append(ICO("fulmine"), String(C.costo));
      b.append(cartaImg(k), prezzo, el("span", "carta-nome", cartaNome(C)));
      b.onclick = () => {
        if (!scelta && carte.length >= LV.POSTI_MAZZO) { $("#mazzoErrore").textContent = L("Togli una carta prima di aggiungerne un’altra.", "Remove a card before adding another."); return; }
        modificaMazzo.carte = scelta ? carte.filter((c) => c !== k) : [...carte, k];
        $("#mazzoErrore").textContent = "";
        renderMazzo();
        grid.children[Object.keys(POT.CARTE).indexOf(k)]?.focus({ preventScroll: true });
      };
      return b;
    }));
  }
  $("#bMazzo").onclick = apriMazzo;
  $("#stMazzo").onclick = apriMazzo;
  $("#mazzoChiudi").onclick = () => $("#mazzo").close();
  $("#mazzoSalva").onclick = async () => {
    const { carte, offline, codice } = modificaMazzo;
    $("#mazzoSalva").disabled = true;
    const risposta = offline ? { carte } : await apiStanza("mazzo", { carte, ...(codice ? { codice } : {}) });
    if (risposta.errore) { $("#mazzoErrore").textContent = erroreStanza(risposta.errore); $("#mazzoSalva").disabled = false; return; }
    if (!codice) {
      mazzoLocale = risposta.carte;
      try { localStorage.setItem(`alea.mazzo.${idOnline()}`, JSON.stringify(mazzoLocale)); } catch { /* cache facoltativa */ }
    }
    $("#mazzo").close();
  };
  function erroreStanza(codice) {
    return {
      stanza: L("Stanza non disponibile per questo profilo.", "Room unavailable for this profile."),
      posti: L("La stanza è piena o la partita è già iniziata.", "The room is full or the game has started."),
      attesa: L("Servono almeno due giocatori per iniziare.", "At least two players are needed to start."),
      turno: L("Il turno è già chiuso.", "This turn is already closed."),
      carte: L("Una carta non è valida o il saldo disponibile è cambiato.", "A card is invalid or your available balance changed."),
      mazzo: L("Scegli otto carte sbloccate.", "Choose eight unlocked cards."),
      saldo_turno: L("Saldo o turno cambiato. Controlla gli ordini.", "Your balance or the turn changed. Check your orders."),
      profilo: L("Profilo monete non disponibile in questo browser.", "Your coin profile is unavailable in this browser."),
      bandiera: L("La bandiera non è stata salvata. Carica di nuovo l’immagine.", "Your flag could not be saved. Upload the image again."),
    }[codice] || L("Servizio temporaneamente non disponibile. Riprova.", "Service temporarily unavailable. Try again.");
  }
  function messaggioAttesa() {
    const attivi = sala.membri.filter((m) => !s.pl[m.posto].fuori);
    const pronti = attivi.filter((m) => m.pronto).length;
    hint(L(`Ordini confermati · ${pronti}/${attivi.length} pronti`, `Orders submitted · ${pronti}/${attivi.length} ready`));
  }
  async function applicaSala(dati) {
    const nuova = sala?.codice !== dati.codice || !s;
    sala = dati;
    serverOff = dati.ora - Date.now();
    ME = dati.posto;
    manoInviata = !!dati.membri.find((m) => m.posto === ME)?.pronto;
    memorizzaSala(dati.codice);
    if (dati.fase === "attesa") {
      $("#setup").classList.add("hidden");
      $("#pStanza").classList.remove("hidden");
      $("#stCodice").textContent = dati.codice;
      $("#stSpiega").textContent = L("Condividi il codice con chi vuoi invitare. I posti liberi saranno occupati dai bot.",
        "Share the code with the people you want to invite. Bots will fill any empty seats.");
      $("#stMembri").replaceChildren(...dati.membri.map((m) => el("li", null, m.nome)));
      $("#stAvvia").hidden = !dati.capo;
      $("#stAvvia").disabled = dati.membri.length < 2;
      return;
    }
    if (nuova) {
      if ($("#mazzo").open) $("#mazzo").close();
      preparaMondo(dati.mondo);
      await caricaPartita(dati.partita);
      return;
    }
    if (dati.turno === s.turno) {
      if (dati.partita.pl[ME].energia !== s.pl[ME].energia || $("#hSaldo").textContent !== String(dati.punti)) {
        s.pl[ME].energia = dati.partita.pl[ME].energia;
        render();
      }
      if (manoInviata && !s.fine) {
        $("#bPronto").disabled = true;
        messaggioAttesa();
        renderCarte();
      }
      return;
    }
    const prima = { own: s.own, tr: s.tr }, potenze = s.pl;
    s = dati.partita;
    for (const p of s.pl) {
      p.bandiera ||= potenze[p.i].bandiera;
      p.colore ||= potenze[p.i].colore;
    }
    clearInterval(timer);
    if (dati.ultimo) {
      anim = true;
      try { await anima(prima, dati.ultimo.eventi); } finally { anim = false; }
    }
    sync(s.own, s.tr);
    M.rebuild();
    if (s.fine) fine();
    else {
      nuovoTurno();
      if (dati.ultimo?.premio) hint(L(`+${dati.ultimo.premio} monete per il turno concluso.`, `+${dati.ultimo.premio} coins for the completed turn.`));
    }
  }
  async function aggiornaSala(via, corpo) {
    if (richiestaSala || anim) return;
    richiestaSala = true;
    const errore = $(sala?.fase === "attesa" ? "#stStato" : "#pStato");
    errore.textContent = "";
    try {
      const dati = await apiStanza(via, corpo);
      if (dati.errore) {
        if (s && sala) hint(erroreStanza(dati.errore));
        else errore.textContent = erroreStanza(dati.errore);
        return false;
      }
      await applicaSala(dati);
      return true;
    } finally { richiestaSala = false; }
  }
  async function inviaOrdini() {
    if (richiestaSala || s.pl[ME].fuori) return;
    sel = null;
    carta = null;
    $("#bPronto").disabled = true;
    renderSel();
    const ok = await aggiornaSala("ordini", { codice: sala.codice, turno: s.turno, piano });
    if (!ok && !s.fine) $("#bPronto").disabled = false;
  }
  function impostazioniOnline() {
    const casa = $("#fCasa").value || null;
    return { nome: $("#fNome").value.trim().slice(0, 32) || L("Impero di Atlantide", "Empire of Atlantis"),
      casa, casaPaese: mappa.centri[casa] || null, preset: presetSel, bandiera: presetSel < 0 ? bandiera : null };
  }
  function lasciaSala() {
    clearInterval(timer);
    sala = null;
    s = null;
    mostra = null;
    preparaMondo();
    M.rebuild();
    ME = 0;
    manoInviata = false;
    memorizzaSala(null);
    $("#pStanza").classList.add("hidden");
    $("#fine").classList.add("hidden");
    $("#setup").classList.remove("hidden");
    for (const x of ["#hud", "#bPronto", "#potList", "#listaCapitali", "#carte", "#selBox", "#hPotenze", "#hObiettivo", "#bCarte"]) $(x).hidden = true;
    document.body.classList.remove("in-partita"); cassettoCarte(false);
    $("#bRiprendi").hidden = !codiceValido.test(ultimoCodice());
    hint("");
  }
  function setup() {
    const pr = $("#fPreset"); pr.replaceChildren();
    const sbloccate = LV.stato(LV.SOGLIE[mioLivello ?? 0]).bandiere;
    PRESET.forEach((p, i) => {
      const daLivello = LV && i === LV.SBLOCCHI[7].bandiera, chiusa = !!p.locked && !sbloccate.includes(i);
      const b = el("button", "pf" + (chiusa ? " lock" : "")); b.type = "button";
      const im = el("img"); im.src = p.s; im.alt = p.n; b.append(im);
      if (chiusa) { const t = el("span", "lk"); t.append(ICO("lucchetto")); b.append(t); }
      b.title = !chiusa ? p.n : daLivello ? L(`${p.n}: si sblocca al livello 7 del profilo`, `${p.n}: unlocks at profile level 7`)
        : L(`${p.n}: si sblocca con una donazione libera (presto)`, `${p.n}: unlocked with a free donation (soon)`);
      b.setAttribute("aria-pressed", String(i === presetSel));
      b.disabled = chiusa;
      b.onclick = () => {
        caricamentoBandiera = 0;
        $("#fFile").value = "";
        $("#fFlagStatus").textContent = "";
        presetSel = i; bandiera = p.s;
        setup();
      };
      pr.append(b);
    });
    if (presetSel < 0) { const b = el("button", "pf"); b.type = "button"; b.setAttribute("aria-pressed", "true"); const im = el("img"); im.src = bandiera; im.alt = L("La tua bandiera", "Your flag"); b.append(im); pr.append(b); }
    const sc = $("#fCasa");
    if (!sc.options.length) {
      sc.append(new Option(L("A caso", "Random"), ""));
      [...mappa.mondo.ids].sort((a, b) => NT(a).localeCompare(NT(b), EN ? "en" : "it")).forEach((id) => sc.append(new Option(NT(id), id)));
    }
  }
  // Il file resta un'immagine anche nel caso di SVG e viene ricodificato prima dell'invio.
  $("#fFile").addEventListener("change", async ({ target }) => {
    const file = target.files?.[0], status = $("#fFlagStatus");
    if (!file) return;
    const richiesta = Symbol();
    caricamentoBandiera = richiesta;
    status.textContent = L("Caricamento della bandiera…", "Loading your flag…");
    try {
      if (file.size > 4e6) {
        status.textContent = L("Scegli un’immagine fino a 4 MB.", "Choose an image up to 4 MB.");
        return;
      }
      const src = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const img = new Image();
      img.src = src;
      await img.decode();
      if (caricamentoBandiera !== richiesta) return;
      const cv = document.createElement("canvas");
      const disegna = (larghezza) => {
        cv.width = larghezza; cv.height = larghezza * 2 / 3;
        const x = cv.getContext("2d"), sc = Math.min(cv.width / img.width, cv.height / img.height);
        const w = img.width * sc, h = img.height * sc;
        x.drawImage(img, 0, 0, 1, 1, 0, 0, cv.width, cv.height);
        x.drawImage(img, (cv.width - w) / 2, (cv.height - h) / 2, w, h);
      };
      disegna(360);
      let immagine = cv.toDataURL("image/webp", 0.9);
      // Alcuni browser esportano PNG quando manca il codificatore WebP.
      if (immagine.length > 390000) { disegna(270); immagine = cv.toDataURL("image/png"); }
      if (!["data:image/png;base64,", "data:image/webp;base64,"].some((tipo) => immagine.startsWith(tipo))) throw new Error("formato bandiera");
      bandiera = immagine;
      presetSel = -1;
      setup();
      status.textContent = L("Bandiera caricata.", "Flag uploaded.");
    } catch {
      if (caricamentoBandiera === richiesta) status.textContent = L("L’immagine non si apre. Prova un altro file.", "The image could not be opened. Try another file.");
    } finally {
      if (caricamentoBandiera === richiesta) {
        caricamentoBandiera = 0;
        target.value = "";
      }
    }
  });
  const BOTN = [["Impero", "Empire"], ["Regno", "Kingdom"], ["Repubblica", "Republic"], ["Confederazione", "Confederation"], ["Dominio", "Dominion"], ["Unione", "Union"]];
  $("#bInizia").onclick = () => {
    if (caricamentoBandiera) return;
    if (tipoOnline) return aggiornaSala("crea", { ...impostazioniOnline(), tipo: tipoOnline,
      posti: +$("#fBot").value + 1, modo: $("#fModo").value, secondi: +$("#fTempo").value, tutte: !!$("#fTutte")?.checked });
    const nome = ($("#fNome").value || "").trim().slice(0, 32) || L("Impero di Atlantide", "Empire of Atlantis");
    const nb = +$("#fBot").value, casa = $("#fCasa").value || null;
    cfgTempo = +$("#fTempo").value;
    const g = [{ nome, bandiera, casa }];
    g[0].carte = mazzoLocale.length ? mazzoLocale : mazzoOffline().carte;
    for (let i = 0; i < nb; i++) g.push({ bot: true, nome: null });
    ultimaCfg = { giocatori: g, modo: $("#fModo").value, seed: Math.floor(Math.random() * 2 ** 31) };
    avvia(ultimaCfg);
  };
  async function avvia(cfg) {
    await inizia({ ...cfg, giocatori: cfg.giocatori.map((x) => ({ ...x })) });
    // nomi dei bot: dal paese di partenza ("Impero del Brasile")
    s.pl.forEach((p, i) => {
      if (!p.bot) return;
      const t = BOTN[(i * 7 + s.seed) % BOTN.length];
      p.nome = EN ? `${t[1]} of ${NT(p.casa)}` : `${t[0]} ${G.pa("di", META[p.casa].n)}`;
      G.state.nations[oid(i)].n = p.nome;
    });
    render();
  }
  $("#bRivincita").onclick = () => { if (tipoOnline) { lasciaSala(); $("#bInizia").click(); } else if (ultimaCfg) avvia({ ...ultimaCfg, seed: Math.floor(Math.random() * 2 ** 31) }); };
  $("#bNuova").onclick = lasciaSala;
  $("#bRiprendi").onclick = () => aggiornaSala(ultimoCodice());
  $("#bEntra").onclick = () => {
    if (caricamentoBandiera) return;
    const codice = $("#fCodice").value.trim().toUpperCase();
    if (!codiceValido.test(codice)) { $("#pStato").textContent = L("Inserisci un codice stanza di 8 caratteri.", "Enter an 8-character room code."); return; }
    aggiornaSala("entra", { ...impostazioniOnline(), codice });
  };
  $("#stAvvia").onclick = () => aggiornaSala("avvia", { codice: sala.codice });
  $("#stEsci").onclick = lasciaSala;
  $("#bPronto").onclick = () => { if (anim) { skip = true; return; } pronto(); };
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { carta = null; sel = null; if (s) { hint(primoAiuto()); render(); } }
    if (e.key === "Enter" && !document.querySelector("dialog[open]") && e.target.tagName !== "BUTTON" && s && !s.fine && $("#setup").classList.contains("hidden")) { if (anim) skip = true; else pronto(); }
  });

  // testi in inglese
  if (EN) {
    const set = (q, t) => { const e = $(q); if (!e) return; if (e.dataset.ico && window.GD_ICO) window.GD_ICO.label(e, e.dataset.ico, t); else e.textContent = t; };
    document.documentElement.lang = "en";
    set("#hTempoLabel", "Time"); set("#hRinfLabel", "Reinforcements");
    set("#hEnLabel", "Energy"); set("#hSaldoLabel", "Balance");
    set("#subT", "YOUR POWER"); set("#sK", "YOUR POWER"); set("#sH", "Found your power and conquer the world");
    set("#sP", "Place reinforcements, issue orders and play cards. All powers plan together.");
    set("#lNome", "Name of your power"); set("#lBand", "Flag"); set("#lUpl", "Upload your flag"); set("#lCasa", "Starting country"); set("#lBot", "Opponents (bots)");
    set("#lModo", "Game"); set("#lTempo", "Time per turn"); set("#bInizia", "Start the game"); set("#bIndietro", "Back to Live"); $("#bModi").setAttribute("aria-label", "Modes"); set("#bCarte", "Cards");
    set("#stLive", "Back to Live"); set("#fineLive", "Back to Live");
    set("#sNote", "For now against bots, on your device. Coming soon: rooms with friends."); set("#bRivincita", "Rematch"); set("#bNuova", "New power"); set("#bPronto", "Ready ▶");
    $("#fModo").options[2].text = "Capitals: capture two and hold them for a turn";
    $("#fModo").options[0].text = "Quick: most territories after 10 turns, tiebreak if tied"; $("#fModo").options[1].text = "Classic: secret objective or most territories after 10 turns";
    $("#fTempo").options[0].text = "60 seconds"; $("#fTempo").options[1].text = "90 seconds"; $("#fTempo").options[2].text = "No limit";
    $("#fNome").placeholder = "Empire of Atlantis";
    for (const q of ["#bMazzo", "#stMazzo", "#mazzoTitolo"]) set(q, "Your deck");
    set("#mazzoSalva", "Save deck"); set("#mazzoChiudi", "Close");
    set("#hPotenze", "Powers"); set("#hObiettivo span", "Objective"); set("#obiettivoTitolo", "Your objective"); set("#obiettivoChiudi", "Close");
  }

  window.GD_POTUI = {
    clic, stato: () => s, piano: () => piano,
    vista: () => ({ globo: window.GD_GLOBO.on, gettoniGlobo, gettoniPiatti, bandierineGlobo, cameraPiatta }),
  };
  // ---------- avvio ----------
  G.settings.showNames = "never";
  preparaMondo();
  M.init($("#map"), (id) => clic(id), (id, e) => tip(id, e));
  const testata = $(".top"), messaggio = $("#hint");
  const misuraPannelli = new ResizeObserver(() => {
    document.body.style.setProperty("--pot-top", (Math.ceil(testata.getBoundingClientRect().bottom) + 8) + "px");
    document.body.style.setProperty("--pot-avviso", Math.ceil(messaggio.getBoundingClientRect().height) + "px");
  });
  misuraPannelli.observe(testata);
  misuraPannelli.observe(messaggio);
  M.rebuild();
  setup();
  (async () => {
    const dati = await caricaMazzo();
    mioLivello = dati.livello ?? mioLivello ?? 0;
    mazzoLocale = dati.carte ?? mazzoOffline().carte;
    setup();
  })();
  if (tipoOnline) {
    const multi = tipoOnline === "multi", titolo = multi ? "Multiplayer" : "Singleplayer"; // nome del gioco: Imperium Mundi (Andrea 29/11, niente "Risiko")
    $("#sK").textContent = "Imperium Mundi · " + titolo;
    document.body.classList.add(multi ? "modo-multi" : "modo-solo"); // colore di "Imperium" nel logo
    $("#subT").textContent = titolo;
    $("#fModo").options[2].remove();
    $("#sNote").textContent = L("Le carte usano l’energia della partita. Le conquiste aumentano l’energia del turno successivo.",
      "Cards use match energy. Captures increase the energy you get next turn.");
    $("#bRiprendi").hidden = !codiceValido.test(ultimoCodice());
    $("#bRiprendi").textContent = L("Riprendi ultima partita", "Resume last game");
    $("#bRivincita").hidden = multi;
    if (!multi) $("#fTempo").value = "0";
    if (multi) {
      $("#lBot").textContent = L("Posti in stanza", "Seats in room");
      for (const o of $("#fBot").options) { const n = Number(o.value); o.value = n; o.text = String(n + 1); }
      $("#fTempo").options[2].remove();
      $("#bInizia").textContent = L("Crea stanza", "Create room");
      $("#pCodice").hidden = false;
      $("#lCodice").textContent = L("Codice stanza", "Room code");
      $("#bEntra").textContent = L("Entra", "Join");
      $("#stTitolo").textContent = L("Stanza Multiplayer", "Multiplayer room");
      $("#stAvvia").textContent = L("Avvia partita", "Start game");
      $("#stEsci").textContent = L("Torna alla scelta", "Back to setup");
      // il creatore della stanza può dare tutte le carte a tutti (altrimenti ognuno ha quelle del suo livello)
      const tutte = el("label", "fld tutte"), cb = el("input");
      cb.type = "checkbox"; cb.id = "fTutte";
      tutte.append(cb, el("span", null, L("Tutte le carte per tutti (senza i livelli dei profili)", "All cards for everyone (ignore profile levels)")));
      $("#bInizia").parentElement.before(tutte);
    }
    const codice = urlPartita.searchParams.get("stanza");
    if (codiceValido.test(codice || "")) aggiornaSala(codice);
    setInterval(() => {
      if (!sala || sala.fase === "fine" || document.hidden) return;
      if (multi || manoInviata || s?.pl[ME].fuori || (sala.chiude != null && sala.chiude <= Date.now() + serverOff)) aggiornaSala(sala.codice);
    }, 2500);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && sala && sala.fase !== "fine") aggiornaSala(sala.codice);
    });
  }
})();
