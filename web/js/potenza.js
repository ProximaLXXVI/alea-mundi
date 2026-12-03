// Alea Mundi — "La tua potenza" (pagina potenza.html): la tua potenza contro i bot sul mondo intero, a turni simultanei.
// Regole e bot in js/potenza-motore.js (GD_POT); mappa e bandiere quelle del sito (js/map.js, js/game.js).
(function () {
  "use strict";
  const ICO = (n) => (window.GD_ICO ? window.GD_ICO.el(n) : document.createTextNode(""));
  const GD = window.GD, G = GD.game, M = GD.map, META = GD.META, POT = window.GD_POT, STILE = window.GD_POT_STILE, TRUPPE = window.GD_POT_TRUPPE;
  const $ = (s) => document.querySelector(s);
  let LANG = "";
  try { LANG = localStorage.getItem("alea.lang") || ""; } catch (e) { /* niente */ }
  const EN = LANG === "en" && window.GD_EN ? window.GD_EN : null;
  const L = (it, en) => (EN ? en : it);
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const NT = (id) => { const m = META[M.idVisibile(id)]; return EN ? m.en || m.n : m.n; };
  const terrVisibili = (ids) => ids.filter((id) => M.idVisibile(id) === id);
  const numTerr = (p) => terrVisibili(Object.keys(mostra?.own || s.own)).filter((id) => (mostra?.own || s.own)[id] === p).length;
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
  const chiaveBandiera = "alea.potenza.bandiera";
  const bandieraRaster = (src) => src?.length <= 390000 && /^data:image\/(?:png|webp);base64,[A-Za-z0-9+/]+=*$/.test(src);
  let bandieraCaricata = null;
  try {
    const salvata = localStorage.getItem(chiaveBandiera);
    if (bandieraRaster(salvata)) bandieraCaricata = salvata;
  } catch { /* la bandiera resta disponibile nella pagina */ }
  let bandiera = bandieraCaricata || PRESET[0].s, presetSel = bandieraCaricata ? -1 : 0, caricamentoBandiera = 0;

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
  let ordineAttivo = null;
  let ME = 0;
  let versioneTerritori = 0;
  const oid = (i) => "P" + i;
  // stato visibile sulla mappa: proprietari e truppe (durante l'animazione cambiano un passo alla volta)
  function sync(own, tr) {
    const palette = s.pl.map((p) => p.colore).join("|");
    if (!mostra || palette !== mostra.palette || Object.keys(own).length !== Object.keys(mostra.own).length ||
      Object.entries(own).some(([id, p]) => mostra.own[id] !== p)) versioneTerritori++;
    const o = {};
    for (const id in own) o[id] = own[id] === null ? id : oid(own[id]);
    G.state.owner = o;
    mostra = { own: { ...own }, tr: { ...tr }, palette };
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
    // bot al livello del giocatore (Andrea 01/12)
    return caricaPartita(POT.nuova(mondo, giocatori, { modo: cfg.modo, seed: cfg.seed, risiko: cfg.modo !== "capitali", truppeIniz: cfg.modo === "capitali" ? 8 : 1,
      carteBot: LV.carteMazzo(mioLivello ?? 0) }));
  }
  // Nomi in partita (Andrea 01/12): i bot e chi lascia il nome predefinito o ne ha uno già preso prendono un titolo
  // dal paese di partenza ("Regno del Brasile"). Stesso calcolo su ogni dispositivo, quindi stessi nomi per tutti.
  const BOTN = [["Impero", "Empire"], ["Regno", "Kingdom"], ["Repubblica", "Republic"], ["Confederazione", "Confederation"], ["Dominio", "Dominion"], ["Unione", "Union"]];
  const NOMI_PREDEFINITI = new Set(["", "impero di atlantide", "empire of atlantis", "alea mundi"]);
  function nomiPartita(stato) {
    const presi = new Set();
    stato.pl.forEach((p, i) => {
      const nome = (p.nome || "").trim();
      const generico = p.bot && (!nome || /^Bot \d+$/.test(nome));
      if (!generico && !NOMI_PREDEFINITI.has(nome.toLowerCase()) && !presi.has(nome.toLowerCase())) { presi.add(nome.toLowerCase()); return; }
      const m = META[M.idVisibile(p.casa)] || META[p.casa];
      for (let k = 0; k < BOTN.length; k++) {
        const t = BOTN[(i * 7 + (stato.seed ?? i) + k) % BOTN.length];
        const proposto = !m ? `${EN ? t[1] : t[0]} ${i + 1}` : EN ? `${t[1]} of ${m.en || m.n}` : `${t[0]} ${G.pa("di", m.n)}`;
        if (!presi.has(proposto.toLowerCase())) { p.nome = proposto; break; }
      }
      presi.add(p.nome.toLowerCase());
    });
  }
  // Bandiere doppie (Andrea 01/12): chi sceglie la stessa bandiera di un altro giocatore la tiene uguale ma con i
  // colori ruotati sul cerchio cromatico. I grigi, il bianco e il nero restano com'erano.
  const ROTAZIONI = [150, 210, 90, 270, 45];
  function ruotaColore(hex, gradi) {
    const [r, g, b] = [1, 3, 5].map((n) => parseInt(hex.slice(n, n + 2), 16));
    const [r2, g2, b2] = ruotaRGB(r, g, b, gradi);
    return "#" + [r2, g2, b2].map((n) => n.toString(16).padStart(2, "0")).join("");
  }
  function ruotaRGB(r, g, b, gradi) {
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    if (d < 24) return [r, g, b];
    let h = max === r ? (g - b) / d : max === g ? 2 + (b - r) / d : 4 + (r - g) / d;
    h = ((h * 60 + gradi) % 360 + 360) % 360;
    const v = max / 255, sat = d / max;
    const f = (n) => { const k = (n + h / 60) % 6; return Math.round(255 * (v - v * sat * Math.max(0, Math.min(k, 4 - k, 1)))); };
    return [f(5), f(3), f(1)];
  }
  async function ricolora(src, gradi) {
    const svgTesto = "data:image/svg+xml;utf8,";
    if (src.startsWith(svgTesto)) {
      const corpo = decodeURIComponent(src.slice(svgTesto.length)).replace(/#[0-9a-f]{6}\b/gi, (c) => ruotaColore(c, gradi));
      return svgTesto + encodeURIComponent(corpo);
    }
    try {
      const img = new Image();
      img.src = src;
      await img.decode();
      const cv = document.createElement("canvas");
      cv.width = img.naturalWidth || 300; cv.height = img.naturalHeight || 200;
      const x = cv.getContext("2d", { willReadFrequently: true });
      x.drawImage(img, 0, 0, cv.width, cv.height);
      const dati = x.getImageData(0, 0, cv.width, cv.height), px = dati.data;
      for (let i = 0; i < px.length; i += 4) [px[i], px[i + 1], px[i + 2]] = ruotaRGB(px[i], px[i + 1], px[i + 2], gradi);
      x.putImageData(dati, 0, 0);
      return cv.toDataURL("image/png");
    } catch { return src; }
  }
  async function bandiereDistinte(stato) {
    const viste = new Map();
    for (const p of stato.pl) {
      if (p.bot) continue;
      const src = sorgenteBandiera(p);
      const k = viste.get(src) || 0;
      viste.set(src, k + 1);
      if (k) p.bandiera = await ricolora(src, ROTAZIONI[(k - 1) % ROTAZIONI.length]);
    }
  }
  async function caricaPartita(stato) {
    rapporto = [];
    nomiPartita(stato);
    await bandiereDistinte(stato);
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
    for (const x of ["#hud", "#bPronto", "#potList", "#carte", "#bCarte", "#bOrdini"]) $(x).hidden = false;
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
    sel = null; carta = null; ordineAttivo = null;
    apriOrdini(false);
    const spareggio = s.modo !== "capitali" && haLimite() && s.turno > s.turni;
    $("#hTurnoLabel").textContent = spareggio ? L("Supplementare", "Overtime") : L("Turno", "Turn");
    $("#hTurno").textContent = spareggio ? String(s.turno - s.turni) : haLimite() ? `${s.turno}/${s.turni}` : String(s.turno);
    clearInterval(timer);
    tEnd = cfgTempo ? Date.now() + cfgTempo * 1000 : null;
    const scadenza = () => sala ? sala.chiude : tEnd;
    $("#bPronto").disabled = manoInviata || !!(sala && s.pl[ME].fuori);
    $("#hTempo").hidden = scadenza() == null;
    if (scadenza() != null) {
      const aggiorna = () => {
        const r = Math.max(0, Math.ceil((scadenza() - Date.now() - (sala ? serverOff : 0)) / 1000));
        $("#hTimer").textContent = `${Math.floor(r / 60)}:${String(r % 60).padStart(2, "0")}`;
        $("#hTimer").classList.toggle("poco", r <= 10);
        if (!r) {
          if (sala) {
            clearInterval(timer);
            $("#bPronto").disabled = true; renderOrdini(); renderSel(); renderCarte();
          }
          else pronto();
        }
      };
      timer = setInterval(aggiorna, 250);
      aggiorna();
    }
    if (s.pl[ME].fuori) {
      hint(L("La tua potenza è stata eliminata: guardi la fine della partita.", "Your power has been eliminated: watching the rest of the game."));
      if (!sala) setTimeout(pronto, 600);
    }
    else if (manoInviata) messaggioAttesa();
    else hint(riassuntoRapporto() || primoAiuto());
    render();
  }
  function riassuntoRapporto() {
    if (!rapporto.length) return "";
    const ok = rapporto.filter((r) => r.ok).length, ko = rapporto.length - ok;
    return L(`Ultimo turno: ${ok} ${ok === 1 ? "scontro andato bene" : "scontri andati bene"}, ${ko} male. Dettagli in Ordini.`,
      `Last turn: ${ok} went well, ${ko} went badly. Details in Orders.`);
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
    // "Energia" e "Truppe" (da piazzare) con l'icona (Andrea 01/12)
    const testoEn = sala && s.v < 2 ? L("Carte", "Cards") : L("Energia", "Energy");
    if ($("#hEnLabel").textContent !== testoEn) $("#hEnLabel").replaceChildren(ICO("fulmine"), testoEn);
    if ($("#hRinfLabel").textContent !== L("Truppe", "Troops")) $("#hRinfLabel").replaceChildren(ICO("elmo"), L("Truppe", "Troops"));
    if (sala) $("#hSaldo").textContent = String(sala.punti);
    renderLista(); renderCarte(); renderSel(); renderOrdini();
    M.refresh();
  }
  function renderLista() {
    const box = $("#potList"); box.replaceChildren();
    const c = classificaPartita(), tot = terrVisibili(mondo.ids).length;
    const primi = c.filter((r) => !r.fuori && r.terr === c[0].terr && s.modo !== "capitali");
    for (const r of c) {
      const p = s.pl[r.p], primo = primi.includes(r);
      const row = el("div", "prow" + (r.p === ME ? " p-mio" : "") + (p.fuori ? " out" : "") + (primo ? " primo" : ""));
      row.style.setProperty("--pc", colore(r.p));
      const f = el("img", "pflag"); f.src = p.bandiera; f.alt = p.nome;
      const sw = el("i", "psw"); sw.style.background = colore(r.p);
      row.append(sw, f, el("span", "pn", p.nome), (() => { const t = el("span", "pt mono"); if (p.fuori) t.append(ICO("teschio")); else t.textContent = s.modo === "capitali" ? contiCapitali(r.p) : String(numTerr(r.p)); return t; })());
      if (primo && primi.length > 1) row.append(el("small", "parita", L("Parità", "Tied")));
      row.title = `${p.nome}${p.abbandono ? " (bot)" : ""} · ` + L(`${numTerr(r.p)} territori su ${tot}, ${r.truppe} truppe`, `${numTerr(r.p)} of ${tot} territories, ${r.truppe} troops`);
      box.append(row);
    }
  }
  // partecipanti: solo la bandiera, in colonna in basso a destra fuori dalla mappa (Andrea 01/12, come Wartime Glory).
  // Il nome resta nel suggerimento al passaggio e, con un tocco, nel messaggio in basso.
  $("#potList").setAttribute("aria-label", L("Potenze in gioco", "Powers in play"));
  $("#potList").onclick = (e) => {
    const r = e.target.closest(".prow");
    if (r?.title) hint(r.title);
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
      b.disabled = !puoPianificare() || bloccata || !!ricarica || (!usata && enLibera() < C.costo);
      b.setAttribute("aria-pressed", String(carta === k || usata));
      b.title = cartaTesto(C);
      const prezzo = el("b", "cc mono");
      if (bloccata) {
        // carta non ancora sbloccata: si vede il livello che serve
        b.classList.add("bloccata");
        prezzo.append(ICO("lucchetto"));
      } else if (sala && s.v < 2) prezzo.textContent = L(`${C.costo} monete`, `${C.costo} coins`);
      else if (!C.costo) prezzo.textContent = L("Gratis", "Free");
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
  // Andrea 01/12: su tutti gli schermi le carte stanno in un cassetto che esce da sinistra con la linguetta "Carte";
  // si chiude dopo la scelta o toccando fuori, così la mappa resta libera
  $("#bCarte").onclick = () => cassettoCarte(!document.body.classList.contains("carte-aperte"));
  $("#carte").addEventListener("click", (e) => {
    if (e.target.closest(".carta:not(:disabled)")) setTimeout(() => cassettoCarte(false), 180);
  });
  document.addEventListener("pointerdown", (e) => {
    if (document.body.classList.contains("carte-aperte") && !e.target.closest("#carte, #bCarte")) cassettoCarte(false);
  }, true);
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

  // effetti attivi su un territorio (Andrea 01/12: dighe, fortini e simili non si capivano). Simbolo, nome e cosa fa.
  const SIMBOLI = { diga: "💧", scudo: "🛡️", contraerea: "🎯", artiglieria: "💥", lanciarazzi: "🚀", predicatore: "📣", condottiero: "⭐" };
  function effetti(id, stato = s) {
    const out = [], post = stato?.postazioni?.[id] || {};
    for (const k of Object.keys(SIMBOLI)) {
      if (k === "condottiero") continue;
      const v = post[k];
      if (!v) continue;
      const C = catalogo()[k];
      let dettaglio = "";
      if (k === "scudo") dettaglio = L(`assorbe ancora ${v}`, `${v} left`);
      if (k === "lanciarazzi") dettaglio = L(`${v} colpi`, `${v} strikes`);
      if (k === "artiglieria" && typeof v === "number") dettaglio = L(`fino al turno ${v}`, `until turn ${v}`);
      out.push({ k, simbolo: SIMBOLI[k], nome: C ? cartaNome(C) : k, dettaglio, testo: C ? cartaTesto(C) : "" });
    }
    const eroe = stato?.condottieri?.[id];
    if (eroe) {
      const C = catalogo().condottiero;
      out.push({ k: "condottiero", simbolo: SIMBOLI.condottiero, nome: C ? cartaNome(C) : "Condottiero", dettaglio: L(`livello ${eroe.livello}`, `level ${eroe.livello}`), testo: C ? cartaTesto(C) : "" });
    }
    return out;
  }
  const testoEffetti = (id) => effetti(id).map((e) => `${e.simbolo} ${e.nome}${e.dettaglio ? ` (${e.dettaglio})` : ""}`).join(" · ");
  function schedaTerritorio(id) {
    const o = s.own[id], fx = testoEffetti(id);
    return `${NT(id)} · ${o == null ? L("neutrale", "neutral") : nomePotenza(o)} · ${s.tr[id]} ${L("truppe", "troops")}${fx ? ` · ${fx}` : ""}`;
  }
  const nomePotenza = (i) => s.pl[i]?.nome || L("Neutrale", "Neutral");
  const bersaglioCarta = (t) => typeof t === "string" ? NT(t) : t == null ? "" : nomePotenza(t);
  const puoPianificare = () => !anim && !manoInviata && !s.fine && !s.pl[ME].fuori &&
    !(sala?.chiude != null && sala.chiude <= Date.now() + serverOff);
  const bottone = (t, azione) => {
    const b = el("button", null, t);
    b.type = "button"; b.onclick = azione;
    return b;
  };
  function apriOrdini(aperto) {
    $("#pOrdini").hidden = !aperto;
    $("#bOrdini").setAttribute("aria-expanded", String(aperto));
    if (aperto) renderOrdini();
  }
  function togliOrdine(o) {
    piano.ordini = piano.ordini.filter((x) => x !== o);
    if (ordineAttivo === o) ordineAttivo = null;
    render();
  }
  function renderOrdini() {
    const box = $("#pOrdini");
    const voci = Object.entries(piano.metti).map(([id, n]) => ({
      testo: L(`+${n} truppe → ${NT(id)}`, `+${n} troops → ${NT(id)}`),
      togli: () => { delete piano.metti[id]; render(); },
    }));
    for (const o of piano.ordini) {
      const nome = o.para ? cartaNome(catalogo().paracadutisti) : o.ponte ? cartaNome(catalogo().ponte) :
        s.own[o.a] === ME ? L("Spostamento", "Move") : L("Attacco", "Attack");
      voci.push({ testo: `${nome} · ${L(`${o.n} truppe`, `${o.n} troops`)} · ${NT(o.da)} → ${NT(o.a)}`, togli: () => togliOrdine(o) });
    }
    for (const c of piano.carte) {
      const dove = bersaglioCarta(c.t);
      voci.push({ testo: cartaNome(catalogo()[c.c]) + (dove ? ` → ${dove}` : ""),
        togli: () => { piano.carte = piano.carte.filter((x) => x !== c); render(); } });
    }
    $("#bOrdini").textContent = L("Ordini", "Orders") + (voci.length ? ` ${voci.length}` : "");
    if (box.hidden) return;
    const head = el("div", "sh"), titolo = el("h2", "", L("Ordini", "Orders"));
    titolo.id = "titOrdini";
    const chiudi = bottone("×", () => { apriOrdini(false); $("#bOrdini").focus(); });
    chiudi.className = "sx"; chiudi.setAttribute("aria-label", L("Chiudi ordini", "Close orders"));
    head.append(titolo, chiudi);
    box.replaceChildren(head);
    if (!voci.length) box.append(el("p", "smsg", L("Nessun ordine per questo turno.", "No orders this turn.")));
    for (const { testo, togli } of voci) {
      const r = el("div", "srow");
      const b = bottone("×", () => { togli(); box.querySelector(".srow button:not(:disabled)")?.focus(); });
      b.setAttribute("aria-label", `${L("Togli", "Remove")} ${testo}`);
      b.disabled = !puoPianificare();
      r.append(el("span", "", testo), b);
      box.append(r);
    }
    if (rapporto.length) {
      box.append(el("h3", "rapporto-t", L("Ultimo turno", "Last turn")));
      for (const r of rapporto) box.append(el("p", "smsg rapporto " + (r.ok ? "ok" : "ko"), (r.ok ? "✓ " : "✗ ") + r.testo));
    }
    // abbandono (Andrea 01/12): un bot prende il comando della tua potenza, gli altri continuano
    if (sala && !s.fine && !s.pl[ME].fuori) {
      const esci = bottone(L("Abbandona la partita", "Leave the game"), abbandona);
      esci.className = "abbandona";
      box.append(esci);
    }
  }
  async function abbandona() {
    if (!sala || !confirm(L("Vuoi abbandonare la partita? Un bot prenderà il comando della tua potenza.", "Leave the game? A bot will take command of your power."))) return;
    const r = await apiStanza("esci", { codice: sala.codice });
    if (r.errore) { hint(erroreStanza(r.errore)); return; }
    try { localStorage.removeItem(chiaveSala); } catch { /* memoria non disponibile */ }
    lasciaSala();
  }
  $("#bOrdini").onclick = () => apriOrdini($("#pOrdini").hidden);

  function selettoreTruppe(o) {
    const max = Math.min(o.n + disp(o.da), o.para ? POT.OPZ.paraMax : o.ponte ? POT.OPZ.ponteMax : Infinity);
    const barra = el("div", "quantita-ordine");
    const titolo = L(`Truppe verso ${NT(o.a)}`, `Troops to ${NT(o.a)}`);
    barra.setAttribute("role", "group"); barra.setAttribute("aria-label", titolo);
    function scegli(n, chiave) {
      o.n = Math.min(max, Math.max(1, Math.floor(n) || o.n));
      render();
      $("#selBox").querySelector(`[data-quantita="${chiave}"]`)?.focus({ preventScroll: true });
    }
    const opzione = (n, testo, chiave) => {
      const b = bottone(testo, () => scegli(n, chiave));
      b.dataset.quantita = chiave;
      b.setAttribute("aria-pressed", String(o.n === n && (chiave === "tutte" || n !== max)));
      barra.append(b);
    };
    for (let n = 1; n <= Math.min(6, max); n++) opzione(n, String(n), n);
    if (max > 6) {
      const input = el("input");
      input.type = "number"; input.min = 1; input.max = max; input.value = o.n;
      input.dataset.quantita = "numero"; input.setAttribute("aria-label", titolo);
      input.onchange = () => scegli(input.valueAsNumber, "numero");
      barra.append(input);
    }
    if (max > 0) opzione(max, L("Tutte", "All"), "tutte");
    return barra;
  }

  // ---------- comandi alla Wartime Glory (Andrea 01/12) ----------
  // Trascina da un tuo territorio a uno confinante = ordine (attacco o spostamento). Tieni premuto su un tuo territorio
  // = rotella per scegliere quanti rinforzi. Il tocco semplice resta: +1 truppa finché ci sono rinforzi, poi seleziona.
  let gesto = null, sopprimiClic = 0;
  const SOGLIA_TRASCINA = () => (TOUCH ? 12 : 6), PRESSIONE_LUNGA = 450;
  function gestoGiu(id, e) {
    if (!s || anim || !puoPianificare() || carta || !id || s.own[id] !== ME) return false;
    const conRinforzi = rinfTot() - rinfUsati() + (piano.metti[id] || 0) > 0;
    if (!conRinforzi && disp(id) < 1) return false; // niente da fare qui: il globo gira come sempre
    gesto = { da: id, x: e.clientX, y: e.clientY, mosso: false, a: null, timer: null };
    if (conRinforzi) gesto.timer = setTimeout(() => {
      if (!gesto || gesto.mosso) return;
      const g = gesto; gesto = null; sopprimiClic = performance.now();
      if (navigator.vibrate) try { navigator.vibrate(15); } catch { /* facoltativo */ }
      apriRotella(g.da, g.x, g.y);
    }, PRESSIONE_LUNGA);
    return true;
  }
  function gestoMuovi(id, e) {
    if (!gesto) return false;
    if (!gesto.mosso) {
      if (Math.hypot(e.clientX - gesto.x, e.clientY - gesto.y) < SOGLIA_TRASCINA()) return true;
      if (disp(gesto.da) < 1) { clearTimeout(gesto.timer); gesto = null; return false; } // nessuna truppa da muovere
      gesto.mosso = true; clearTimeout(gesto.timer);
      sel = gesto.da; hint(L("Lascia su un territorio confinante.", "Release on a bordering territory."));
    }
    const a = id && id !== gesto.da && (mondo.adj[gesto.da] || []).includes(id) ? id : null;
    if (a !== gesto.a) { gesto.a = a; M.refresh(); }
    return true;
  }
  function gestoSu(id, e) {
    if (!gesto) return false;
    clearTimeout(gesto.timer);
    const g = gesto; gesto = null;
    if (!g.mosso) return false; // tocco semplice: lo gestisce il clic
    sopprimiClic = performance.now();
    if (!g.a) { hint(primoAiuto()); render(); return true; }
    creaOrdine(g.da, g.a);
    return true;
  }
  function gestoAnnulla() { if (gesto) { clearTimeout(gesto.timer); gesto = null; M.refresh(); } }
  M.gestoImperium = { giu: gestoGiu, muovi: gestoMuovi, su: gestoSu, annulla: gestoAnnulla };
  function creaOrdine(da, a) {
    sel = da;
    let o = piano.ordini.find((x) => x.da === da && x.a === a && !x.para && !x.ponte);
    if (!o) {
      if (disp(da) < 1) { hint(L("Non ci sono truppe libere qui.", "No free troops here.")); render(); return; }
      o = { da, a, n: disp(da) };
      piano.ordini.push(o);
    }
    ordineAttivo = o;
    const p = previsione(o);
    hint(p ? p.testo : L(`${o.n} truppe verso ${NT(a)}.`, `${o.n} troops to ${NT(a)}.`));
    render();
  }
  // esito previsto di un ordine (scontri senza dadi: passa chi ha più truppe della difesa visibile). Le carte nascoste
  // degli altri (mine, milizia, scudi) possono cambiarlo.
  function previsione(o) {
    const q = s.own[o.a];
    if (q === ME) return { classe: "ok", testo: L(`Spostamento: ${o.n} truppe arrivano a ${NT(o.a)}.`, `Move: ${o.n} troops reach ${NT(o.a)}.`) };
    const att = piano.ordini.filter((x) => x.a === o.a && s.own[x.da] === ME).reduce((t, x) => t + x.n, 0);
    if (s.v < 2) return { classe: "", testo: L(`Attacco con ${att} truppe contro ${s.tr[o.a]}: decidono i dadi.`, `Attack with ${att} troops against ${s.tr[o.a]}: the dice decide.`) };
    const dif = (s.tr[o.a] || 0) + (s.postazioni?.[o.a]?.scudo || 0);
    const somma = att > o.n ? L(" (sommando gli attacchi)", " (combined attacks)") : "";
    // i rinforzi del difensore arrivano prima degli attacchi (Andrea 01/12: attacchi "vinti" sulla carta e poi respinti)
    if (q != null && att > dif) {
      const rq = POT.rinforzi(s, mondo, q);
      if (rq > 0 && att <= dif + rq) return { classe: "rischio", testo: L(`Previsto: ${att} contro ${dif}${somma}, ma ${nomePotenza(q)} ha ${rq} rinforzi da piazzare prima degli attacchi. Al sicuro con ${dif + rq + 1}.`,
        `Expected: ${att} against ${dif}${somma}, but ${nomePotenza(q)} has ${rq} reinforcements to place before attacks. Safe with ${dif + rq + 1}.`) };
    }
    return att > dif
      ? { classe: "ok", testo: L(`Previsto: conquisti ${NT(o.a)}, ${att} contro ${dif}${somma}. Restano ${att - dif} truppe.`, `Expected: you take ${NT(o.a)}, ${att} against ${dif}${somma}. ${att - dif} troops remain.`) }
      : { classe: "ko", testo: L(`Previsto: respinto, ${att} contro ${dif}${somma}. Ne servono almeno ${dif + 1}.`, `Expected: repelled, ${att} against ${dif}${somma}. You need at least ${dif + 1}.`) };
  }
  // rotella dei rinforzi: pressione lunga su un tuo territorio o "Quanti…" nel pannello
  function apriRotella(id, x, y) {
    if (!s || !puoPianificare() || s.own[id] !== ME) return;
    chiudiRotella();
    sel = id;
    const gia = piano.metti[id] || 0, max = rinfTot() - rinfUsati() + gia;
    if (max < 1) return;
    const box = el("div", "rotella");
    box.id = "rotella";
    box.setAttribute("role", "dialog"); box.setAttribute("aria-label", L(`Rinforzi su ${NT(id)}`, `Reinforcements on ${NT(id)}`));
    const num = el("b", "rotella-n mono", String(gia));
    const range = el("input");
    range.type = "range"; range.min = 0; range.max = max; range.value = gia; range.step = 1;
    range.setAttribute("aria-label", L("Quante truppe", "How many troops"));
    range.oninput = () => { num.textContent = range.value; };
    const ok = bottone(L("Conferma", "Confirm"), () => {
      const v = Number(range.value);
      if (v) piano.metti[id] = v; else delete piano.metti[id];
      chiudiRotella(); hint(L(`${v} rinforzi su ${NT(id)}. Restano ${rinfTot() - rinfUsati()}.`, `${v} reinforcements on ${NT(id)}. ${rinfTot() - rinfUsati()} left.`)); render();
    });
    ok.classList.add("primario");
    const tutti = bottone(L("Tutti", "All"), () => { range.value = max; num.textContent = String(max); });
    const nessuno = bottone("0", () => { range.value = 0; num.textContent = "0"; });
    const riga = el("div", "rotella-b"); riga.append(nessuno, tutti, ok);
    box.append(el("span", "rotella-t", NT(id)), num, range, riga);
    document.body.append(box);
    const w = box.offsetWidth, h = box.offsetHeight;
    const px = x ?? innerWidth / 2, py = y ?? innerHeight / 2;
    box.style.left = Math.max(8, Math.min(innerWidth - w - 8, px - w / 2)) + "px";
    box.style.top = Math.max(8, Math.min(innerHeight - h - 8, py - h - 24)) + "px";
    range.focus({ preventScroll: true });
    render();
  }
  function chiudiRotella() { $("#rotella")?.remove(); }
  document.addEventListener("pointerdown", (e) => { const r = $("#rotella"); if (r && !r.contains(e.target)) chiudiRotella(); }, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") chiudiRotella(); });

  // pannello del territorio selezionato (Andrea 01/12: "dev'essere molto più semplice, visivo e chiaro").
  // In alto il nome e un grande numero di truppe (con i rinforzi messi qui in verde), poi − / + / Tutte,
  // gli effetti come etichette, gli ordini in partenza con l'esito previsto a colori e una riga d'aiuto corta.
  function renderSel() {
    const box = $("#selBox");
    if (!sel || s.own[sel] !== ME || !puoPianificare()) { box.hidden = true; return; }
    box.replaceChildren();
    const head = el("div", "sh");
    const titolo = el("h2", null, NT(sel));
    titolo.id = "selTitolo";
    const x = el("button", "sx"); x.append(ICO("chiudi")); x.setAttribute("aria-label", L("Chiudi", "Close")); x.type = "button"; x.onclick = () => { sel = null; render(); }; head.append(titolo, x);
    box.append(head);
    const libere = rinfTot() - rinfUsati(), messi = piano.metti[sel] || 0;
    const truppe = el("div", "sel-truppe");
    const numero = el("span", "sel-n");
    numero.append(ICO("elmo"), el("b", "mono", String(s.tr[sel])));
    if (extra(sel)) numero.append(el("span", "sel-piu mono", `+${extra(sel)}`));
    if (usciti(sel)) numero.append(el("span", "sel-meno mono", `−${usciti(sel)}`));
    truppe.append(numero);
    if (libere > 0 || messi > 0) {
      const meno = bottone("−", () => { piano.metti[sel] = messi - 1; if (!piano.metti[sel]) delete piano.metti[sel]; render(); });
      meno.disabled = !messi; meno.setAttribute("aria-label", L("Togli una truppa", "Remove one troop"));
      const piu = bottone("+", () => { piano.metti[sel] = messi + 1; render(); });
      piu.disabled = !libere; piu.setAttribute("aria-label", L("Aggiungi una truppa", "Add one troop"));
      const tutte = bottone(L(`Tutte (${libere})`, `All (${libere})`), () => { piano.metti[sel] = messi + libere; render(); });
      tutte.disabled = !libere;
      truppe.append(meno, piu, tutte);
    }
    box.append(truppe);
    const etichette = el("div", "sel-chip");
    const area = mondo.meta[sel].sub;
    const bonus = POT.continenti(s, mondo, ME).find((c) => c.area === area)?.bonus;
    if (bonus) { const c = el("span", "chip", `${nomeArea(area)} +${bonus}`); c.title = L("Rinforzi in più per il continente completo", "Extra reinforcements for holding the continent"); etichette.append(c); }
    for (const e of effetti(sel)) { const c = el("span", "chip", `${e.simbolo} ${e.nome}${e.dettaglio ? ` · ${e.dettaglio}` : ""}`); c.title = e.testo; etichette.append(c); }
    if (etichette.children.length) box.append(etichette);
    const ord = piano.ordini.filter((o) => o.da === sel);
    for (const o of ord) {
      const q = s.own[o.a], prev = previsione(o);
      const r = el("div", "srow ord " + (prev?.classe || ""));
      r.append((() => { const t = el("span"); t.append(ICO(o.para ? "paracadute" : q === ME ? "freccia" : "spade"), " " + (o.ponte ? L("Ponte aereo → ", "Airlift → ") : "") + NT(o.a)); return t; })());
      const n = bottone(String(o.n), () => { ordineAttivo = ordineAttivo === o ? null : o; renderSel(); });
      n.classList.add("mono");
      n.setAttribute("aria-label", L(`Truppe verso ${NT(o.a)}: ${o.n}`, `Troops to ${NT(o.a)}: ${o.n}`));
      n.setAttribute("aria-expanded", String(ordineAttivo === o));
      const del = bottone("×", () => togliOrdine(o));
      del.setAttribute("aria-label", L("Togli", "Remove"));
      r.append(n, del);
      box.append(r);
      if (prev) box.append(el("p", "smsg previsione " + prev.classe, ({ ok: "✓ ", ko: "✗ ", rischio: "⚠ " }[prev.classe] || "") + prev.testo));
      if (ordineAttivo === o) box.append(selettoreTruppe(o));
    }
    if (!ord.length) box.append(el("p", "smsg sel-aiuto", libere > 0
      ? L(`Tocca per aggiungere truppe (${libere} da piazzare). Poi trascina verso un vicino per attaccare.`, `Tap to add troops (${libere} to place). Then drag to a neighbour to attack.`)
      : L("Trascina verso un vicino per attaccarlo o spostarci truppe.", "Drag to a neighbour to attack it or move troops there.")));
    box.hidden = false;
  }

  // clic sulla mappa
  function clic(id) {
    if (performance.now() - sopprimiClic < 700) return; // il clic che segue un trascinamento o la rotella
    if (!s || !puoPianificare() || !id || s.own[id] === undefined) return;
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
        ordineAttivo = { da: sel, a: id, n, para: true };
        piano.ordini.push(ordineAttivo); carta = null; hint(primoAiuto()); render(); return;
      }
      if (B === "ponte") {
        if (!mio) { hint(cartaAiuto(carta)); return; }
        if (!sel || sel === id) { sel = id; hint(cartaAiuto(carta)); render(); return; }
        if (mondo.adj[sel].includes(id)) { hint(L("Per un territorio confinante basta un normale spostamento. Il ponte aereo serve per quelli lontani.", "A bordering territory only needs a normal move. The airlift is for distant ones.")); return; }
        const n = Math.min(POT.OPZ.ponteMax, disp(sel));
        if (n < 1) { hint(L("Non ci sono truppe libere qui.", "No free troops here.")); return; }
        ordineAttivo = { da: sel, a: id, n, ponte: true };
        piano.ordini.push(ordineAttivo); carta = null; hint(primoAiuto()); render(); return;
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
        ordineAttivo = { da: sel, a: id, n: disp(sel) };
        piano.ordini.push(ordineAttivo); render(); return;
      }
      sel = id; render(); return;
    }
    if (mio) { sel = null; render(); return; }
    if (!sel) { hint(`${schedaTerritorio(id)}. ${L("Per attaccarlo parti da un tuo territorio confinante.", "To attack it, start from one of your bordering territories.")}`); return; }
    if (!mondo.adj[sel].includes(id)) { hint(`${schedaTerritorio(id)}. ${L(`Non confina con ${NT(sel)}: per saltare un territorio usa i Paracadutisti.`, `It does not border ${NT(sel)}: use Paratroopers to skip one.`)}`); return; }
    const gia = piano.ordini.find((o) => o.da === sel && o.a === id);
    if (gia) { ordineAttivo = gia; render(); return; }
    const n = disp(sel);
    if (n < 1) { hint(L("Non ci sono truppe libere: aggiungi rinforzi o togli un altro ordine.", "No free troops: add reinforcements or remove another order.")); return; }
    ordineAttivo = { da: sel, a: id, n };
    piano.ordini.push(ordineAttivo); hint(""); render();
  }

  // ---------- turno: piani dei bot, risoluzione, animazione ----------
  async function pronto() {
    if (anim || manoInviata || !s || s.fine) return;
    if (sala) return inviaOrdini();
    const prima = statoPrima();
    const piani = s.pl.map((p) => (p.fuori ? null : p.i === ME ? piano : POT.bot(s, mondo, p.i)));
    await anima(prima, POT.turno(s, mondo, piani));
    if (s.fine) return fine();
    nuovoTurno();
  }

  const motoRidotto = matchMedia("(prefers-reduced-motion: reduce)");
  const quadro = $("#turnoMappa"), penna = quadro.getContext("2d");
  const replay = $("#riproduzioneTurno"), banner = $("#turnoBanner"), figura = $("#turnoCarta"), graduatoria = $("#turnoClassifica");
  const carteEconomiche = new Set(["centrale", "diga", "economia", "sabotaggio", "riservisti", "rinforzi"]);
  const postazioniTurno = new Set(["scudo", "mine", "contraerea", "artiglieria", "lanciarazzi", "diga", "predicatore", "condottiero"]);
  const impattiCarta = {
    raid: "scoppio", bombardiere: "raffica", kamikaze: "fiammata", testata: "onda", gas: "nube", tempesta: "scarica",
    insurrezione: "conquista", rinforzi: "rinforzi", riservisti: "rinforzi", scudo: "difesa", blocco: "difesa",
  };
  const mosseTurno = new Set(["attacco", "sposta", "frontale", "tregua", "scudo", "blocco", "deviazione"]);
  let puntiGlobo, coordinateGlobo, formaGlobo, scartato = false, veloce = false, passo = null;
  let segnalini, evidenza, territorioConteso;

  const statoPrima = () => ({
    turno: s.turno, own: { ...s.own }, tr: { ...s.tr }, energia: s.pl.map((p) => p.energia),
    postazioni: structuredClone(s.postazioni || {}), condottieri: { ...s.condottieri },
    supplementare: s.modo !== "capitali" && haLimite() && s.turno > s.turni,
    conLimite: haLimite(),
  });
  const puntoTurno = (id) => {
    if (!id) return null;
    if (window.GD_GLOBO.on) return puntiGlobo?.(id);
    const ll = M.labelOf(id), T = cameraPiatta;
    return ll && T ? [(ll[0] - T.x) * T.k, (ll[1] - T.y) * T.k] : null;
  };
  // Sul globo l'azione si porta al centro ruotando, senza zoom; la vista piatta resta ferma (Andrea 30/11).
  async function inquadraTurno(...ids) {
    const globo = window.GD_GLOBO;
    if (scartato || motoRidotto.matches || !globo.on) return;
    const luoghi = ids.filter((id) => window.GD_CENTRI[id]);
    if (!luoghi.length) return;
    const centrato = globo.gira(luoghi, veloce ? 400 : 800);
    await attendiTurno(800, undefined, centrato);
  }
  // anello che pulsa su un territorio: indica dove sta succedendo l'azione, su globo e piatta
  function anello(id, col, t, forte) {
    const c = puntoTurno(id);
    if (!c) return;
    const r = (forte ? 22 : 17) + 5 * Math.sin(t * Math.PI * 4);
    penna.save();
    penna.lineWidth = 5; penna.strokeStyle = "rgba(10,6,20,0.75)";
    penna.beginPath(); penna.arc(c[0], c[1], r, 0, Math.PI * 2); penna.stroke();
    penna.lineWidth = 3; penna.strokeStyle = col;
    penna.beginPath(); penna.arc(c[0], c[1], r, 0, Math.PI * 2); penna.stroke();
    penna.restore();
  }

  function disegnaTurno(progresso, disegna) {
    const dpr = Math.min(1.5, devicePixelRatio || 1);
    const w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr);
    if (quadro.width !== w || quadro.height !== h) { quadro.width = w; quadro.height = h; }
    penna.setTransform(dpr, 0, 0, dpr, 0, 0);
    penna.clearRect(0, 0, innerWidth, innerHeight);
    if (!motoRidotto.matches) {
      for (const [id, carte] of segnalini) {
        const p = puntoTurno(id);
        const simboli = [...carte].map((c) => SIMBOLI[c]).filter(Boolean);
        if (p && simboli.length) gettoneTurno([p[0] + 15, p[1] + 12], simboli.length > 1 ? `${simboli[0]}+` : simboli[0], "#3c3155", 9);
      }
    }
    disegna?.(progresso);
  }
  function gettoneTurno([x, y], valore, col, r = 13) {
    penna.beginPath(); penna.arc(x, y, r, 0, Math.PI * 2);
    penna.fillStyle = col; penna.fill();
    penna.strokeStyle = "#fff0cb"; penna.lineWidth = 1.5; penna.stroke();
    penna.fillStyle = "#fffaf2"; penna.font = "700 12px system-ui";
    penna.textAlign = "center"; penna.textBaseline = "middle";
    penna.fillText(valore, x, y);
  }
  function cifreTurno(delta, t) {
    penna.font = "800 16px system-ui"; penna.textAlign = "center"; penna.textBaseline = "middle";
    for (const [id, n] of Object.entries(delta)) {
      const p = puntoTurno(id);
      if (!p || !n) continue;
      const y = p[1] - 19 - 17 * t, testo = n > 0 ? "+" + n : "−" + -n;
      penna.strokeStyle = "#161020"; penna.lineWidth = 4; penna.strokeText(testo, p[0], y);
      penna.fillStyle = n > 0 ? "#acebb9" : "#ffd1bd"; penna.fillText(testo, p[0], y);
    }
  }
  function impatto(p, tipo, t) {
    if (!p || !tipo) return;
    const [x, y] = p;
    penna.save();
    penna.globalAlpha = 1 - t * 0.8;
    if (tipo === "difesa" || tipo === "postazione" || tipo === "conquista" || tipo === "rinforzi" || tipo === "energia") {
      const tinta = { difesa: "#a8deff", postazione: "#e9bc79", conquista: "#ffdf85", rinforzi: "#a6ebb9", energia: "#e4b3ff" }[tipo];
      const simbolo = { difesa: "⛨", postazione: "◆", conquista: "⚑", rinforzi: "+", energia: "ϟ" }[tipo];
      const r = 17 + 16 * t;
      penna.lineWidth = 3; penna.strokeStyle = tinta;
      penna.beginPath(); penna.arc(x, y, r, 0, Math.PI * 2); penna.stroke();
      gettoneTurno([x, y - r], simbolo, "#28203d", 11);
    } else if (tipo === "scarica") {
      penna.lineWidth = 2; penna.strokeStyle = "#c5e7ff";
      for (const dx of [-11, 0, 11]) {
        penna.beginPath(); penna.moveTo(x + dx / 2, y - 27);
        penna.lineTo(x + dx - 5, y - 12); penna.lineTo(x + dx + 6, y - 15); penna.lineTo(x + dx, y + 5); penna.stroke();
      }
    } else if (tipo === "onda" || tipo === "scoppio" || tipo === "fiammata" || tipo === "raffica") {
      const n = tipo === "raffica" ? 3 : tipo === "onda" ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const fase = Math.max(0, t - i * 0.14);
        const r = 5 + fase * (tipo === "onda" ? 62 : 34);
        const dx = tipo === "raffica" ? (i - 1) * 16 : 0;
        penna.beginPath(); penna.arc(x + dx, y, r, 0, Math.PI * 2);
        penna.fillStyle = tipo === "onda" ? "#ffc36625" : "#f8834550"; penna.fill();
        penna.lineWidth = tipo === "fiammata" ? 5 : 2.5;
        penna.strokeStyle = tipo === "fiammata" ? "#ff8556" : "#ffd48a"; penna.stroke();
      }
    } else {
      const r = 6 + 24 * t;
      penna.beginPath(); penna.arc(x, y, r, 0, Math.PI * 2);
      penna.strokeStyle = tipo === "nube" ? "#aee286" : "#bbc8e0";
      penna.lineWidth = 2.5; penna.stroke();
      penna.fillStyle = tipo === "nube" ? "#93be6c88" : "#a4a2b488";
      for (let i = 0; i < 5; i++) {
        const a = i * (2 * Math.PI / 5);
        penna.beginPath(); penna.arc(x + Math.cos(a) * r * 0.65, y + Math.sin(a) * r * 0.55, r * 0.46, 0, Math.PI * 2); penna.fill();
      }
    }
    penna.restore();
  }

  function attendiTurno(ms, disegna, pronto) {
    if (scartato) return;
    return new Promise((risolvi) => {
      const durata = ms;
      let trascorso = 0, inizio = performance.now(), frame, timerPasso;
      const tempoPassato = () => trascorso + (performance.now() - inizio) * (veloce ? 2 : 1);
      const dipingi = () => {
        disegnaTurno(motoRidotto.matches ? 0 : Math.min(1, tempoPassato() / durata), disegna);
        if (!motoRidotto.matches && disegna) frame = requestAnimationFrame(dipingi);
      };
      const fine = () => {
        clearTimeout(timerPasso); cancelAnimationFrame(frame);
        passo = null; risolvi();
      };
      const programma = () => {
        clearTimeout(timerPasso);
        const termina = () => {
          if (pronto && !pronto()) { timerPasso = setTimeout(termina, 24); return; }
          fine();
        };
        timerPasso = setTimeout(termina, Math.max(0, durata - trascorso) / (veloce ? 2 : 1));
      };
      passo = { fine, cambia: () => {
        trascorso = tempoPassato(); inizio = performance.now();
        veloce = !veloce;
        programma();
      } };
      programma(); dipingi();
    });
  }
  function saltaTurno() { scartato = true; passo?.fine(); }
  $("#bSalta").onclick = saltaTurno;
  $("#bVeloce").onclick = () => {
    if (passo) passo.cambia(); else veloce = !veloce;
    $("#bVeloce").setAttribute("aria-pressed", String(veloce));
  };
  function mostraBanner(testo, p) {
    banner.textContent = testo;
    banner.style.setProperty("--pot-colore", p == null ? "" : colore(p));
    banner.hidden = !testo;
  }
  function faseTurno(fase) { replay.dataset.fase = fase; }
  function aggiungiSegnalino(id, c) {
    if (!segnalini.has(id)) segnalini.set(id, new Set());
    segnalini.get(id).add(c);
  }
  function cambiaPadrone(id, p) {
    versioneTerritori++;
    mostra.own[id] = p;
    G.state.owner[id] = p == null ? id : oid(p);
    segnalini.delete(id);
    evidenza = { id, p };
  }

  function effettoCarta(e, C, delta) {
    if (e.annullata || e.c === "insurrezione" && !e.preso) return L("Annullata", "Cancelled");
    if (e.c === "centrale" && e.energia != null) return L(`+${e.energia} energia`, `+${e.energia} energy`);
    if (e.c === "sabotaggio" && s.v >= 2) return L("−35% rinforzi al prossimo turno", "−35% reinforcements next turn");
    const n = Object.values(delta).filter((x) => x > 0).reduce((tot, x) => tot + x, 0);
    if (n) return L(`+${n} truppe`, `+${n} troops`);
    return cartaTesto(C);
  }
  async function animaCarta(e, economica) {
    const C = catalogo()[e.c];
    if (!C) return;
    const bersaglio = typeof e.t === "string" ? e.t : null;
    const delta = {};
    if (e.aggiunte != null) delta[e.t] = e.aggiunte;
    else if (s.v < 2 && e.c === "rinforzi") delta[e.t] = 5;
    if (s.v < 2 && e.c === "kamikaze") delta[e.t] = Math.max(1, mostra.tr[e.t] - e.n) - mostra.tr[e.t];
    if (e.c === "kamikaze" && e.da) delta[e.da] = -1;
    for (const { t, n } of e.colpi || []) delta[t] = -n;
    Object.assign(delta, e.recuperi);
    const minaScattata = e.c === "mine" && e.n != null;
    if (minaScattata) delta[e.t] = -e.n;
    const img = cartaImg(e.c);
    figura.replaceChildren(img, el("strong", "", cartaNome(C)));
    const dove = bersaglioCarta(e.t);
    const annuncio = [`${nomePotenza(e.p)} · ${cartaNome(C)}`, dove].filter(Boolean).join(" · ");
    faseTurno("annuncio");
    // carta descritta in breve sotto il nome (Andrea 01/12: almeno 5 secondi, semplice da seguire)
    mostraBanner(annuncio, e.p);
    banner.append(el("small", "banner-desc", cartaTesto(C)));
    await inquadraTurno(bersaglio);
    await attendiTurno(1500, (t) => { if (!motoRidotto.matches && bersaglio) anello(bersaglio, colore(e.p), t, true); });
    if (scartato) return;
    faseTurno("azione");
    if (!motoRidotto.matches) {
      figura.hidden = false;
      const base = figura.getBoundingClientRect();
      await attendiTurno(1500, (t) => {
        const entrata = Math.max(0, 1 - t * 3);
        const destinazione = !economica && bersaglio && puntoTurno(bersaglio);
        const volo = destinazione ? Math.max(0, (t - 0.35) / 0.65) : 0;
        const dx = destinazione ? destinazione[0] - (base.left + base.width / 2) : 0;
        const dy = destinazione ? destinazione[1] - (base.top + base.height / 2) : 0;
        figura.style.transform = `translate(${dx * volo + 90 * entrata}px,${dy * volo + 40 * entrata}px) scale(${1 - 0.86 * volo})`;
      });
    } else await attendiTurno(1500);
    figura.style.transform = "";
    if (!economica) figura.hidden = true;
    if (scartato) return;
    if (!minaScattata) for (const [id, n] of Object.entries(delta)) mostra.tr[id] += n;
    if (e.ribelle) { cambiaPadrone(e.t, null); mostra.tr[e.t] = e.ribelle; }
    if (e.c === "insurrezione" && e.preso) cambiaPadrone(e.t, e.p);
    if (minaScattata) segnalini.get(e.t)?.delete("mine");
    else if (bersaglio && !e.annullata && postazioniTurno.has(e.c)) aggiungiSegnalino(bersaglio, e.c);
    M.refresh();
    faseTurno("esito");
    mostraBanner(`${annuncio} · ${effettoCarta(e, C, delta)}`, e.p);
    if (effettoCarta(e, C, delta) !== cartaTesto(C)) banner.append(el("small", "banner-desc", cartaTesto(C)));
    const effetto = minaScattata ? "scoppio" : impattiCarta[e.c] || (postazioniTurno.has(e.c) ? "postazione" : economica ? "energia" : null);
    await attendiTurno(2400, (t) => {
      if (!motoRidotto.matches && !e.annullata) impatto(puntoTurno(bersaglio), effetto, t);
      cifreTurno(delta, t);
    });
    figura.hidden = true;
    evidenza = null;
    M.refresh();
  }
  function classificaTurno(prima, rinforzi, titolo) {
    const energia = new Map(rinforzi.map((e) => [e.p, e.energia]));
    const h = el("h2", "", titolo); h.id = "turnoTitoloClassifica";
    const chiudi = bottone("×", () => { $("#bSalta").focus(); passo?.fine(); });
    chiudi.setAttribute("aria-label", L("Chiudi classifica", "Close standings"));
    const tavola = el("table"), head = el("tr");
    for (const testo of [L("Potenza", "Power"), L("Territori", "Territories"), L("Truppe", "Troops"), L("Energia", "Energy")]) {
      const th = el("th", "", testo); th.scope = "col"; head.append(th);
    }
    const thead = el("thead"), tbody = el("tbody"); thead.append(head);
    for (const r of POT.classifica({ ...s, ...mostra })) {
      const row = el("tr"), nome = el("th", "", nomePotenza(r.p)); nome.scope = "row";
      nome.style.setProperty("--pot-colore", colore(r.p)); row.append(nome);
      for (const n of [numTerr(r.p), r.truppe, energia.get(r.p) ?? prima.energia[r.p] ?? "—"]) row.append(el("td", "mono", String(n)));
      tbody.append(row);
    }
    tavola.append(thead, tbody);
    graduatoria.replaceChildren(h, chiudi, tavola);
  }
  function viaTurno(da, a) {
    const centri = window.GD_CENTRI;
    const arco = centri[da] && centri[a] && d3.geoInterpolate(centri[da], centri[a]);
    return (t) => {
      if (window.GD_GLOBO.on && arco) return coordinateGlobo?.(arco(t));
      const A = puntoTurno(da), B = puntoTurno(a);
      return A && B ? [fra(A[0], B[0], t), fra(A[1], B[1], t)] : null;
    };
  }

  function formaTurno(id) {
    if (window.GD_GLOBO.on) return formaGlobo?.(id);
    const T = cameraPiatta, p = M.contornoVisibile(id);
    if (!T || !p) return null;
    const area = new Path2D();
    area.addPath(p, new DOMMatrix([T.k, 0, 0, T.k, -T.x * T.k, -T.y * T.k]));
    return area;
  }

  function confineTurno(via, a) {
    const area = formaTurno(a), arrivo = via(1);
    if (!area || !arrivo) return 0.55;
    penna.save();
    penna.setTransform(1, 0, 0, 1, 0, 0);
    const dentro = (p) => p && penna.isPointInPath(area, p[0], p[1]);
    let fuori = 0, interno = 1;
    if (dentro(arrivo) && !dentro(via(0))) {
      for (let i = 0; i < 10; i++) {
        const centro = (fuori + interno) / 2;
        if (dentro(via(centro))) interno = centro; else fuori = centro;
      }
    } else interno = 0.55;
    penna.restore();
    return interno;
  }

  function frecciaTurno(via, da, a, tinta, tratteggio) {
    let prima = null, ultima = null, direzione = null;
    penna.save();
    penna.strokeStyle = tinta;
    penna.lineWidth = 2.4;
    penna.lineCap = "round";
    if (tratteggio) penna.setLineDash([6, 5]);
    penna.beginPath();
    for (let i = 0; i <= 12; i++) {
      const p = via(fra(da, a, i / 12));
      if (p) {
        if (prima && Math.hypot(p[0] - prima[0], p[1] - prima[1]) < innerWidth * 0.5) {
          penna.lineTo(...p);
          direzione = Math.atan2(p[1] - prima[1], p[0] - prima[0]);
          ultima = p;
        } else penna.moveTo(...p);
      }
      prima = p;
    }
    penna.stroke();
    if (ultima && direzione != null) {
      penna.translate(...ultima);
      penna.rotate(direzione);
      penna.fillStyle = tinta;
      penna.beginPath(); penna.moveTo(2, 0); penna.lineTo(-8, -4.5); penna.lineTo(-8, 4.5); penna.closePath(); penna.fill();
    }
    penna.restore();
  }

  const fra = (a, b, t) => a + (b - a) * t;
  function truppeTurno(p, n, tinta) {
    if (p && n > 0) TRUPPE.disegna(penna, p[0], p[1], n, tinta, 0.88, innerWidth <= 480, true);
  }
  function sulFronte(via, confine, avanzata, difensore = false) {
    const arrivo = via(confine), partenza = via(difensore ? 1 : 0);
    if (!arrivo) return via(difensore ? 1 - avanzata : avanzata);
    const vicino = partenza && Math.hypot(partenza[0] - arrivo[0], partenza[1] - arrivo[1]) > 1 ? partenza : via(0);
    const punto = via(fra(difensore ? 1 : 0, confine, avanzata));
    if (!punto || !vicino) return punto;
    const x = vicino[0] - arrivo[0], y = vicino[1] - arrivo[1], d = Math.hypot(x, y);
    if (d < 1) return punto;
    const lato = difensore && vicino !== partenza ? -1 : 1;
    const spazio = 16 * lato * Math.max(0, (avanzata - 0.55) / 0.45);
    return [punto[0] + x / d * spazio, punto[1] + y / d * spazio];
  }
  function ripartisci(n, fonti) {
    const restanti = [];
    for (let i = fonti.length - 1; i >= 0; i--) {
      restanti[i] = Math.min(fonti[i].n, n);
      n -= restanti[i];
    }
    return restanti;
  }
  function coloreConquista(id, p, contatto, t) {
    const area = formaTurno(id);
    if (!area || !contatto) return;
    const [x, y] = contatto;
    const centro = puntoTurno(id);
    const estensione = centro ? Math.hypot(centro[0] - x, centro[1] - y) * 2.8 : 0;
    const r = 8 + Math.max(22, estensione) * t + Math.hypot(innerWidth, innerHeight) * t ** 7;
    const fronte = penna.createRadialGradient(x, y, r * 0.72, x, y, r);
    fronte.addColorStop(0, colore(p));
    fronte.addColorStop(1, "transparent");
    penna.save();
    penna.globalAlpha = 0.68;
    penna.fillStyle = fronte;
    penna.fill(area);
    penna.restore();
  }

  // " (5 truppe + fortino 3 + milizia 4) · mine −3": da cosa è fatta la difesa di un attacco
  function dettaglioDifesa(e) {
    const extra = [];
    if (e.fortino) extra.push(`${cartaNome(catalogo().scudo)} ${e.fortino}`);
    if (e.milizia) extra.push(`${cartaNome(catalogo().milizia)} ${e.milizia}`);
    let t = extra.length ? ` (${e.difesa - (e.fortino || 0) - (e.milizia || 0)} ${L("truppe", "troops")} + ${extra.join(" + ")})` : "";
    if (e.mine) t += ` · ${cartaNome(catalogo().mine)} −${e.mine}`;
    return t;
  }
  // rapporto dei tuoi scontri nell'ultimo turno (Andrea 01/12: non si capiva perché un attacco non riusciva)
  let rapporto = [];
  function rapportoTurno(ev) {
    const righe = [];
    for (const e of ev) {
      if (e.k === "attacco" && e.p === ME) {
        righe.push(e.preso
          ? { ok: true, testo: L(`Conquistato ${NT(e.a)}: ${e.n} contro ${e.difesa}${dettaglioDifesa(e)}`, `Captured ${NT(e.a)}: ${e.n} against ${e.difesa}${dettaglioDifesa(e)}`) }
          : { ok: false, testo: L(`Respinto a ${NT(e.a)}: ${e.n} contro ${e.difesa}${dettaglioDifesa(e)}`, `Repelled at ${NT(e.a)}: ${e.n} against ${e.difesa}${dettaglioDifesa(e)}`) });
      } else if (e.k === "attacco" && e.q === ME) {
        righe.push(e.preso
          ? { ok: false, testo: L(`${nomePotenza(e.p)} ti ha preso ${NT(e.a)}: ${e.n} contro ${e.difesa}`, `${nomePotenza(e.p)} took ${NT(e.a)}: ${e.n} against ${e.difesa}`) }
          : { ok: true, testo: L(`Hai difeso ${NT(e.a)} da ${nomePotenza(e.p)}: ${e.difesa} contro ${e.n}`, `You held ${NT(e.a)} against ${nomePotenza(e.p)}: ${e.difesa} against ${e.n}`) });
      } else if (e.k === "frontale" && (e.p === ME || e.q === ME)) {
        const [mie, sue, nemico] = e.p === ME ? [e.perseA, e.perseB, e.q] : [e.perseB, e.perseA, e.p];
        righe.push({ ok: false, testo: L(`Scontro frontale con ${nomePotenza(nemico)} fra ${NT(e.da)} e ${NT(e.a)}: vi siete attaccati a vicenda, tu −${mie}, loro −${sue}. Chi resta prosegue l'attacco.`,
          `Head-on clash with ${nomePotenza(nemico)} between ${NT(e.da)} and ${NT(e.a)}: you attacked each other, you −${mie}, them −${sue}. Survivors keep attacking.`) });
      } else if (["blocco", "scudo", "tregua", "fermo", "deviazione"].includes(e.k) && e.p === ME) {
        const perche = { blocco: L("bloccato da uno Sbarramento", "blocked by a Barricade"), scudo: L("respinto da uno scudo", "repelled by a shield"),
          tregua: L("fermato dalla tregua", "stopped by the truce"), fermo: L("fermato da un Tiratore scelto: le truppe sono rimaste a casa", "stopped by a Sharpshooter: the troops stayed home"),
          deviazione: L(`deviato su ${NT(e.a)} da un Ordine falso`, `redirected to ${NT(e.a)} by False orders`) }[e.k];
        righe.push({ ok: false, testo: L(`Ordine da ${NT(e.da)} verso ${NT(e.prima || e.a)} ${perche}`, `Order from ${NT(e.da)} to ${NT(e.prima || e.a)} ${perche}`) });
      } else if (e.k === "intercetta" && s.own[e.t] !== ME && e.da && s.own[e.da] === ME) {
        righe.push({ ok: false, testo: L(`Lancio su ${NT(e.t)} abbattuto dalla Contraerea`, `Drop on ${NT(e.t)} shot down by Anti-air`) });
      }
    }
    return righe;
  }
  async function animaMossa(e) {
    const { da, a, p, q, n } = e;
    const frontale = e.k === "frontale", attacco = e.k === "attacco";
    const ritirata = ["tregua", "scudo", "blocco", "fermo"].includes(e.k);
    const sposta = e.k === "sposta", volo = !!(e.para || e.ponte);
    const fonti = e.fonti?.length ? e.fonti : [{ da, n: n || 0 }];
    const nome = ({
      frontale: L("Scontro frontale", "Head-on clash"),
      attacco: fonti.length > 1 ? L("Attacco sommato", "Combined attack") : volo ? L("Attacco aereo", "Air attack") : L("Attacco", "Attack"),
      sposta: volo ? L("Spostamento aereo", "Air movement") : L("Spostamento", "Move"),
      tregua: L("Tregua", "Truce"), scudo: L("Attacco respinto dallo scudo", "Shield repels attack"),
      blocco: L("Ordine bloccato", "Order blocked"), deviazione: L("Ordine deviato", "Order redirected"),
      fermo: L("Attacco fermato dal Tiratore scelto", "Attack stopped by the Sharpshooter"),
    })[e.k];
    const origine = fonti.map(f => NT(f.da)).join(" + ");
    const testo = [nomePotenza(p), nome, origine + " → " + NT(a), n && (frontale ? n + " / " + e.m : n)].filter(Boolean).join(" · ");
    const tinta = colore(p), contro = colore(q);
    faseTurno("annuncio");
    mostraBanner(testo, p);
    await inquadraTurno(...fonti.map(f => f.da), a);
    if (scartato) return;
    await attendiTurno(1100, (t) => {
      if (motoRidotto.matches) return;
      for (const f of fonti) anello(f.da, tinta, t);
      anello(a, contro, t, true);
    });
    if (scartato) return;
    faseTurno("azione");
    if (s.v < 2 && !ritirata && e.k !== "deviazione") mostra.tr[da] -= n || 0;
    const rotte = fonti.map(f => {
      const via = viaTurno(f.da, a), confine = sposta || volo && !frontale ? 1 : confineTurno(via, a);
      return { via, confine };
    });
    const prima = rotte[0];
    const difesa = frontale ? e.m : mostra.tr[a];
    const restantiA = attacco ? ripartisci(Math.max(0, e.resta - (e.bonusCondottiero || 0)), fonti) : [n - (e.perseA || 0)];
    const restantiD = frontale ? difesa - e.perseB : e.restaD;
    if (attacco && !motoRidotto.matches) territorioConteso = a;
    M.refresh();
    await attendiTurno(2600, (t) => {
      if (motoRidotto.matches) return;
      if (e.k === "deviazione") {
        anello(e.prima, "#df9a9e", t); anello(a, tinta, t, true);
        return;
      }
      const avanzata = Math.min(1, t / 0.54), scontro = Math.max(0, (t - 0.54) / 0.46);
      const momento = scontro ? "contatto" : "avanzata";
      if (replay.dataset.momento !== momento) replay.dataset.momento = momento;
      for (const { via, confine } of rotte) frecciaTurno(via, 0, confine, tinta, volo || sposta);
      if (frontale) frecciaTurno(prima.via, 1, prima.confine, contro, volo);
      if (scontro) {
        for (const { via, confine } of rotte) {
          const contatto = via(confine);
          if (ritirata) impatto(contatto, "difesa", scontro);
          else if (attacco || frontale) {
            impatto(contatto, "fumo", scontro);
            const lampo = scontro * 3 % 1;
            if (lampo < 0.82) impatto(contatto, "scoppio", lampo * 0.85);
            if (contatto && lampo < 0.55) {
              penna.save(); penna.globalAlpha = 1 - lampo / 0.55;
              penna.fillStyle = "#fff2bc"; penna.beginPath();
              penna.arc(contatto[0], contatto[1], 4 + lampo * 7, 0, Math.PI * 2); penna.fill(); penna.restore();
            }
          }
        }
      }
      for (const [i, { via, confine }] of rotte.entries()) {
        const count = attacco || frontale ? Math.round(fra(fonti[i].n, restantiA[i], scontro)) : fonti[i].n;
        truppeTurno(attacco || frontale ? sulFronte(via, confine, avanzata) : via(confine * avanzata), count, tinta);
      }
      if (frontale || attacco) {
        const pos = frontale ? avanzata : Math.min(1, avanzata * 0.85 + scontro * 0.15);
        truppeTurno(sulFronte(prima.via, prima.confine, pos, true), Math.round(fra(difesa, restantiD, scontro)), contro);
      }
    });
    if (scartato) return;
    faseTurno("esito");
    replay.dataset.momento = e.preso ? "conquista" : ritirata || attacco ? "rientro" : "esito";
    const delta = {};
    for (const o of e.rientri || []) mostra.tr[o.da] += o.n;
    if (frontale) {
      delta[da] = -e.perseA; delta[a] = -e.perseB;
      mostraBanner(testo + " · −" + e.perseA + " / −" + e.perseB, p);
    }
    if (sposta) {
      mostra.tr[a] += n - (e.perdute || 0);
      delta[a] = n - (e.perdute || 0);
      mostraBanner(testo + " · " + delta[a] + L(" truppe arrivate", " troops arrived"), p);
    }
    if (attacco) {
      delta[da] = -Math.max(0, n - e.resta + (e.bonusCondottiero || 0));
      delta[a] = e.restaD - difesa;
      // esito spiegato (Andrea 01/12): attaccanti contro difesa, e da cosa è fatta la difesa
      const conto = ` · ${e.n} ${L("contro", "against")} ${e.difesa}${dettaglioDifesa(e)}`;
      if (e.preso) mostraBanner(nomePotenza(p) + L(" conquista ", " captures ") + NT(a) + conto, p);
      else mostraBanner(NT(a) + L(" resiste", " holds") + conto + (e.resta ? "" : L(" · gli attaccanti sono persi", " · the attackers are lost")), q);
    }
    const rientri = ritirata ? (e.rientri || fonti) : attacco && !e.preso && e.resta > 0 ? [{ da, n: e.resta }] : [];
    const ritorni = rientri.map(f => rotte[fonti.findIndex(o => o.da === f.da)] || { via: viaTurno(f.da, a), confine: prima.confine });
    M.refresh();
    await attendiTurno(1800, (t) => {
      if (!motoRidotto.matches) {
        const centro = prima.via(prima.confine);
        if (e.preso) {
          coloreConquista(a, p, centro, t);
          truppeTurno(prima.via(fra(prima.confine, 1, t)), e.resta, tinta);
        } else if (attacco) {
          truppeTurno(sulFronte(prima.via, prima.confine, 1 - t, true), e.restaD, contro);
        } else if (sposta) impatto(puntoTurno(a), "rinforzi", t);
        for (const [i, { via, confine }] of ritorni.entries()) truppeTurno(via(confine * (1 - t)), rientri[i].n, tinta);
      }
      cifreTurno(delta, t);
    });
    if (scartato) return;
    if (attacco) {
      mostra.tr[a] = e.preso ? e.resta : e.restaD;
      if (e.preso) {
        const ereditate = [...segnalini.get(a) || []].filter(c => c === "diga" || c === "lanciarazzi");
        cambiaPadrone(a, p);
        for (const c of ereditate) aggiungiSegnalino(a, c);
        if (e.condottiero) { segnalini.get(e.condottiero)?.delete("condottiero"); aggiungiSegnalino(a, "condottiero"); }
      }
    }
    territorioConteso = null;
    evidenza = null;
    delete replay.dataset.momento;
    M.refresh();
  }

  async function anima(prima, ev) {
    rapporto = rapportoTurno(ev);
    anim = true; scartato = false; veloce = false;
    const rinforzi = ev.filter((e) => e.k === "rinforzi");
    const primoRinforzo = ev.findIndex((e) => e.k === "rinforzi");
    const primaDeiRinforzi = primoRinforzo < 0 ? [] : ev.slice(0, primoRinforzo);
    // Il motore prepara alcune carte tattiche prima dei rinforzi. Il replay le mostra dopo la classifica.
    const anticipate = new Set(primaDeiRinforzi.filter((e) => e.k === "carta" && carteEconomiche.has(e.c)));
    segnalini = new Map();
    for (const [id, post] of Object.entries(prima.postazioni)) for (const [c, attiva] of Object.entries(post)) {
      if (attiva && postazioniTurno.has(c)) aggiungiSegnalino(id, c);
    }
    for (const id of Object.keys(prima.condottieri)) aggiungiSegnalino(id, "condottiero");
    clearInterval(timer);
    sel = null; carta = null; ordineAttivo = null; apriOrdini(false); cassettoCarte(false); hint("");
    document.querySelectorAll("dialog[open]").forEach((d) => d.close());
    document.body.classList.add("turno-in-corso");
    $("#bVeloce").setAttribute("aria-pressed", "false");
    replay.hidden = false; quadro.hidden = false;
    // cartina fisica: il turno si guarda sul mondo intero, anche se prima si era avvicinata (Andrea 01/12)
    if (!window.GD_GLOBO.on && !motoRidotto.matches) await M.home(500); else if (!window.GD_GLOBO.on) M.home(0);
    const titolo = prima.supplementare ? L(`Supplementare ${prima.turno - s.turni}`, `Overtime ${prima.turno - s.turni}`) :
      L(`Turno ${prima.turno}`, `Turn ${prima.turno}`) + (prima.conLimite ? `/${s.turni}` : "");
    sync(prima.own, prima.tr);
    M.refresh();
    try {
      replay.dataset.tappa = "turno";
      mostraBanner(titolo);
      await attendiTurno(2000);
      replay.dataset.tappa = "produzione";
      for (const e of anticipate) { if (scartato) break; await animaCarta(e, true); }
      if (scartato) return;
      replay.dataset.tappa = "rinforzi";
      const delta = Object.assign({}, ...rinforzi.map((e) => e.metti));
      faseTurno("annuncio");
      mostraBanner(L("Arrivano i rinforzi", "Reinforcements incoming"));
      await attendiTurno(1200);
      if (scartato) return;
      for (const [id, n] of Object.entries(delta)) mostra.tr[id] += n;
      M.refresh();
      faseTurno("esito");
      const totale = Object.values(delta).reduce((somma, n) => somma + n, 0);
      mostraBanner(L(`Rinforzi · +${totale} truppe`, `Reinforcements · +${totale} troops`));
      await attendiTurno(2400, (t) => cifreTurno(delta, t));
      if (scartato) return;
      replay.dataset.tappa = "classifica";
      mostraBanner("");
      classificaTurno(prima, rinforzi, titolo);
      graduatoria.hidden = false;
      await attendiTurno(3500);
      graduatoria.hidden = true;
      if (scartato) return;
      for (const e of ev) {
        if (scartato) return;
        if (anticipate.has(e)) continue;
        if (e.k === "carta") { replay.dataset.tappa = "tattica"; await animaCarta(e, false); }
        else if (e.k === "partenze") {
          for (const o of e.ordini) mostra.tr[o.da] -= o.n;
        } else if (mosseTurno.has(e.k)) { replay.dataset.tappa = "movimenti"; await animaMossa(e); }
        else if (e.k === "postazione" || e.k === "intercetta") {
          replay.dataset.tappa = "tattica";
          const azione = e.c ? cartaNome(catalogo()[e.c]) : L("Intercettazione", "Interception");
          const testo = `${nomePotenza(e.p)} · ${azione} · ${NT(e.t)}`;
          faseTurno("annuncio");
          mostraBanner(testo, e.p);
          await inquadraTurno(e.da, e.t);
          await attendiTurno(1300, (t) => { if (!motoRidotto.matches) anello(e.t, colore(e.p), t, true); });
          if (scartato) return;
          faseTurno("azione");
          const effetto = e.k === "intercetta" ? "difesa" : e.convertita ? "rinforzi" : e.c === "lanciarazzi" ? "raffica" : "scoppio";
          await attendiTurno(1300, (t) => { if (!motoRidotto.matches) impatto(puntoTurno(e.t), effetto, t); });
          if (scartato) return;
          const delta = {};
          if (e.n) { mostra.tr[e.t] -= e.n; delta[e.t] = -e.n; }
          if (e.convertita) { mostra.tr[e.da] += e.n; delta[e.da] = e.n; }
          if (e.k === "intercetta") segnalini.get(e.t)?.delete("contraerea");
          faseTurno("esito");
          const esito = e.k === "intercetta" ? L("Attacco intercettato", "Attack intercepted") : L(`−${e.n} truppe`, `−${e.n} troops`);
          mostraBanner(`${testo} · ${esito}`, e.p);
          M.refresh();
          await attendiTurno(1800, (t) => cifreTurno(delta, t));
        } else if (e.k === "eliminato") {
          mostraBanner(L(`${nomePotenza(e.p)} è eliminata`, `${nomePotenza(e.p)} is eliminated`), e.p);
          await attendiTurno(2000);
        }
      }
      if (scartato) return;
      replay.dataset.tappa = "bilancio";
      faseTurno("esito");
      const crediti = ev.find((e) => e.k === "bilancio")?.crediti || [];
      sync(s.own, s.tr);
      M.refresh();
      const righe = crediti.map(({ p, energia, conquista, continenti, dighe }) => {
        const voci = [L(`+${energia} energia`, `+${energia} energy`)];
        if (conquista) voci.push(L(`+${conquista} per conquiste`, `+${conquista} from captures`));
        if (dighe) voci.push(`${SIMBOLI.diga} ${L(dighe > 1 ? `${dighe} dighe` : "1 diga", dighe > 1 ? `${dighe} dams` : "1 dam")} +${5 * dighe}`);
        for (const { area, bonus } of continenti) voci.push(`${nomeArea(area)} +${bonus} ${L("rinforzi", "reinforcements")}`);
        const riga = el("div", "turno-credito", `${nomePotenza(p)} · ${voci.join(" · ")}`);
        riga.style.setProperty("--pot-colore", colore(p));
        return riga;
      });
      mostraBanner(L("Bilancio del turno", "Turn summary"));
      banner.append(...righe);
      await attendiTurno(4500);
    } finally {
      evidenza = null; territorioConteso = null; figura.hidden = true; figura.style.transform = ""; graduatoria.hidden = true;
      replay.hidden = true; quadro.hidden = true; delete replay.dataset.tappa; delete replay.dataset.fase; delete replay.dataset.momento;
      document.body.classList.remove("turno-in-corso");
      anim = false;
      sync(s.own, s.tr);
      M.rebuild();
    }
  }

  function fine() {
    clearInterval(timer);
    const c = classificaPartita(), w = s.pl[s.fine.p], tot = terrVisibili(mondo.ids).length;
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
      const n = numTerr(r.p);
      li.append(f, nome, el("span", "mono", s.modo === "capitali" ? `${contiCapitali(r.p)} · ${n}` : `${n}/${tot} · ${r.truppe}`));
      ol.append(li);
    }
    if ($("#obiettivo").open) $("#obiettivo").close();
    $("#fine").classList.remove("hidden");
    $("#bPronto").hidden = true; $("#bOrdini").hidden = true; apriOrdini(false); hint("");
  }

  // ---------- viste, gettoni e bersagli ----------
  const VISTA = "alea.risiko.vista";
  M.mappaAlternativa = {
    get globo() { try { return localStorage.getItem(VISTA) !== "piatta"; } catch { return true; } },
    salva(globo) {
      if (!globo) M.home(0); // la vista piatta parte sempre intera, poi si può avvicinare (Andrea 01/12)
      document.body.classList.toggle("vista-piatta", !globo);
      try { localStorage.setItem(VISTA, globo ? "globo" : "piatta"); } catch { /* preferenza facoltativa */ }
      orientamento(globo);
    },
  };
  // la vista piatta si inquadra sotto la barra in alto, così non copre la Russia (Andrea 29/11)
  // zoom anche sulla cartina fisica (Andrea 01/12, prima era fissa): si ferma solo mentre si trascina un ordine
  M.zoomBloccato = () => !window.GD_GLOBO?.on && !!gesto;
  M.zoomMassimo = () => 10;
  M.spazioAlto = () => { const t = $(".top"); return t ? Math.ceil(t.getBoundingClientRect().bottom) : 0; };
  // colonna delle potenze in basso a destra, fuori dalla cartina (Andrea 01/12)
  M.spazioDestro = () => { const p = $("#potList"); return p && !p.hidden && p.offsetWidth ? Math.ceil(innerWidth - p.getBoundingClientRect().left) + 4 : 0; };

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
  const spostamentiTruppe = [[0, 0], [0, -10], [-12, 0], [12, 0], [0, 13], [-14, -11], [14, -11], [-14, 14], [14, 14],
    [0, -23], [-23, 0], [23, 0], [0, 25]];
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
  function disegnaForme(X, forma, ids, contorno) {
    if (!ids.length) return;
    const insieme = new Path2D();
    for (const id of ids) {
      const p = forma(id);
      if (p) insieme.addPath(p);
    }
    if (contorno) X.stroke(insieme); else X.fill(insieme);
  }
  M.overlayGlobo = (X, punto, forma, proietta, conGL) => {
    puntiGlobo = punto; coordinateGlobo = proietta; formaGlobo = forma;
    gettoniGlobo = []; bandierineGlobo = [];
    disegnaMappa(X, 1, punto, (ids, contorno) => disegnaForme(X, forma, ids, contorno), gettoniGlobo, false, conGL);
  };
  M.territoriGlobo = {
    get versione() { return versioneTerritori; },
    disegna(X, forme) {
      const forma = (id) => forme.get(id);
      const disegna = (ids, contorno) => disegnaForme(X, forma, ids, contorno);
      if (mostra) disegnaTerritori(X, 1.8, disegna);
      else {
        X.lineWidth = 0.8; X.strokeStyle = "rgba(245,236,207,0.6)";
        disegna(terrVisibili(mondo.ids), true);
      }
    },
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
      const p = M.contornoVisibile(id);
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
      // larga quanto l'immagine sorgente, così da vicino la cartina resta nitida (Andrea 01/12: zoom sulla piatta)
      const OW = 2048, sc = OW / (x1 - x0), OH = Math.round((y1 - y0) * sc);
      const out = document.createElement("canvas"); out.width = OW; out.height = OH;
      const ox = out.getContext("2d"), px = ox.createImageData(OW, OH), d = px.data;
      let riga = 0;
      (function pezzo() {
        if (texPiatta !== t) return;
        const fino = Math.min(OH, riga + 180), centro = proiezione.translate()[0];
        for (; riga < fino; riga++) {
          // Nelle proiezioni della mappa la latitudine è costante sulla riga e x è lineare in longitudine.
          const ll = proiezione.invert([centro, y0 + (riga + 0.5) / sc]);
          if (!ll || !Number.isFinite(ll[1]) || Math.abs(ll[1]) > 90) continue;
          const sinistra = (proiezione([-180, ll[1]])[0] - x0) * sc;
          const destra = (proiezione([180, ll[1]])[0] - x0) * sc;
          const da = Math.max(0, Math.ceil(sinistra - 0.5)), a = Math.min(OW, Math.ceil(destra - 0.5));
          const passo = SW / (destra - sinistra);
          const v = Math.min(SH - 1, Math.max(0, Math.floor((90 - ll[1]) / 180 * SH)));
          for (let c = da; c < a; c++) {
            const u = Math.min(SW - 1, Math.floor((c + 0.5 - sinistra) * passo));
            const i = (riga * OW + c) * 4, j = (v * SW + u) * 4;
            d[i] = dati[j]; d[i + 1] = dati[j + 1]; d[i + 2] = dati[j + 2]; d[i + 3] = 255;
          }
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

  function disegnaTerritori(X, k, disegna) {
    const territori = s.pl.map(() => []), neutrali = [];
    for (const [id, o] of Object.entries(mostra.own)) if (M.idVisibile(id) === id) (o == null ? neutrali : territori[o]).push(id);
    X.save();
    X.lineJoin = "round";
    // Cartina fisica sotto, ogni territorio velato nel colore del padrone e confini marcati (Andrea 29/11):
    // si capisce a colpo d'occhio di chi è ogni territorio, su globo e piatta.
    X.fillStyle = "rgba(4,8,14,0.5)";
    disegna(neutrali, false);
    X.globalAlpha = 0.46;
    for (const [o, ids] of territori.entries()) if (ids.length) { X.fillStyle = colore(o); disegna(ids, false); }
    X.globalAlpha = 1;
    X.lineWidth = 3.6 / k; X.strokeStyle = "rgba(8,5,16,0.85)"; disegna(terrVisibili(mondo.ids), true);
    for (const [o, ids] of territori.entries()) {
      if (!ids.length) continue;
      X.lineWidth = 1.7 / k; X.strokeStyle = colore(o); disegna(ids, true);
    }
    X.restore();
  }

  function disegnaMappa(X, k, punto, disegna, gettoni, piatto, conTexture = false) {
    if (!mostra) return;
    const items = [];
    for (const [id, o] of Object.entries(mostra.own)) {
      if (M.idVisibile(id) !== id || id === territorioConteso) continue;
      const p = punto(id);
      if (!p || (!piatto && (p[0] < 0 || p[0] > innerWidth || p[1] < 0 || p[1] > innerHeight))) continue;
      const n = mostra.tr[id] + (!anim && o === ME && piano ? extra(id) : 0);
      items.push({ id, x: p[0], y: p[1], o, n, pri: o === ME ? 3 : o != null ? 2 : 1 });
    }
    items.sort((a, b) => Number(b.id === sel) - Number(a.id === sel) || b.pri - a.pri || b.n - a.n);
    X.save();
    X.lineJoin = "round";
    if (!conTexture) disegnaTerritori(X, k, disegna);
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
    if (evidenza) {
      X.globalAlpha = 0.65; X.fillStyle = colore(evidenza.p); disegna([evidenza.id], false);
      X.globalAlpha = 1; X.lineWidth = 3 / k; X.strokeStyle = "#fff1bd"; disegna([evidenza.id], true);
    }
    if (sel && !anim) { X.lineWidth = 2.2 / k; X.strokeStyle = "#ffefb7"; disegna([sel], true); }
    const ord = !anim && piano ? piano.ordini.map((o) => ({ ...o, p: ME })) : [];
    for (const o of ord) {
      const a = punto(o.da), b = punto(o.a);
      if (a && b) { freccia(X, a, b, colore(o.p), k, o.para); etichettaFreccia(X, a, b, o.n, k); }
    }
    // trascinamento in corso (Andrea 01/12): freccia tratteggiata verso il territorio sotto il dito
    if (!anim && gesto?.mosso && gesto.a) {
      const a = punto(gesto.da), b = punto(gesto.a);
      if (a && b) { X.save(); X.setLineDash([7 / k, 5 / k]); freccia(X, a, b, "#fff1ba", k); X.restore(); etichettaFreccia(X, a, b, Math.max(0, disp(gesto.da)), k); }
    }
    const piccolo = innerWidth <= 480;
    for (const it of items) {
      const misure = TRUPPE.misure(it.n, piccolo);
      const posizione = (dx, dy) => {
        const x = it.x + dx / k, y = it.y + dy / k;
        return { x, y, box: [x - misure.meta / k, y - misure.sopra / k, x + misure.meta / k, y + misure.sotto / k] };
      };
      let libera;
      for (const [dx, dy] of spostamentiTruppe) {
        const tentativo = posizione(dx, dy);
        if (!gettoni.some(g => sovrapposti(tentativo.box, g.box))) { libera = tentativo; break; }
      }
      if (!libera && !piatto) continue;
      gettoni.push({ ...it, ...(libera || posizione(0, 0)), origine: [it.x, it.y], fascia: TRUPPE.fascia(it.n) });
    }
    for (let i = gettoni.length - 1; i >= 0; i--) {
      const g = gettoni[i], origin = g.origine;
      if (Math.hypot(g.x - origin[0], g.y - origin[1]) * k > 8) {
        X.beginPath(); X.moveTo(origin[0], origin[1]); X.lineTo(g.x, g.y);
        X.strokeStyle = "#e7e4d8b0"; X.lineWidth = 0.9 / k; X.stroke();
      }
    }
    for (let i = gettoni.length - 1; i >= 0; i--) {
      const g = gettoni[i];
      TRUPPE.disegna(X, g.x, g.y, g.n, colore(g.o), k, piccolo, g.id === sel);
      if (!anim) disegnaEffetti(X, g, k);
    }
    X.restore();
  }
  // simboli degli effetti sotto il gettone (diga, fortino, artiglieria…): fino a 3, poi "+n"
  function disegnaEffetti(X, g, k) {
    const fx = effetti(g.id);
    if (!fx.length) return;
    const r = 8 / k, passo = 17 / k, mostrati = fx.slice(0, fx.length > 3 ? 2 : 3);
    const etichette = mostrati.map((e) => e.simbolo);
    if (fx.length > mostrati.length) etichette.push(`+${fx.length - mostrati.length}`);
    const x0 = g.x - (etichette.length - 1) * passo / 2, y = g.box[3] + r + 2 / k;
    X.save();
    X.textAlign = "center"; X.textBaseline = "middle";
    etichette.forEach((t, i) => {
      const x = x0 + i * passo;
      X.beginPath(); X.arc(x, y, r, 0, Math.PI * 2);
      X.fillStyle = "rgba(20,14,34,0.92)"; X.fill();
      X.lineWidth = 1.2 / k; X.strokeStyle = "#f4ce88"; X.stroke();
      X.font = `${t.startsWith("+") ? "800 " : ""}${10 / k}px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",system-ui,sans-serif`;
      X.fillStyle = "#fff1ba";
      X.fillText(t, x, y + 0.5 / k);
    });
    X.restore();
  }
  // numero di truppe a metà freccia
  function etichettaFreccia(X, a, b, n, k) {
    const x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2, t = String(n), r = Math.max(8, t.length * 3.4 + 4) / k;
    X.save();
    X.beginPath(); X.arc(x, y, r, 0, Math.PI * 2); X.fillStyle = "#1a1326"; X.fill();
    X.lineWidth = 1.4 / k; X.strokeStyle = "#fff1ba"; X.stroke();
    X.font = `800 ${11 / k}px ui-monospace, Consolas, monospace`; X.textAlign = "center"; X.textBaseline = "middle";
    X.fillStyle = "#fff1ba"; X.fillText(t, x, y + 0.5 / k);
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
  let firmaTip = "";
  function tip(id, e) {
    const t = $("#tip");
    if (!id || !s || !e || anim) { t.hidden = true; return; }
    const o = (mostra || s).own[id], n = (mostra || s).tr[id];
    const firma = `${versioneTerritori}|${id}|${n}|${s.turno}`;
    if (firmaTip !== firma) {
      firmaTip = firma;
      const a = mondo.meta[id].sub, bonus = POT.continenti(s, mondo, ME).find((c) => c.area === a)?.bonus;
      const fx = testoEffetti(id);
      t.textContent = `${NT(id)} · ${o == null ? L("neutrale", "neutral") : s.pl[o].nome} · ${n} ${L("truppe", "troops")}${bonus ? ` · ${nomeArea(a)} +${bonus}` : ""}${fx ? ` · ${fx}` : ""}`;
    }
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
      else if (!C.costo) prezzo.textContent = L("Gratis", "Free");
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
    const attivi = sala.membri.filter((m) => !s.pl[m.posto].fuori && !s.pl[m.posto].abbandono);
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
        renderOrdini();
      }
      return;
    }
    const prima = statoPrima(), potenze = s.pl;
    s = dati.partita;
    for (const p of s.pl) {
      // nomi e bandiere li sistema questo browser (nomiPartita, bandiereDistinte): restano quelli già calcolati
      p.bandiera = potenze[p.i].bandiera || p.bandiera;
      p.nome = potenze[p.i].nome || p.nome;
      p.colore ||= potenze[p.i].colore;
    }
    clearInterval(timer);
    if (dati.ultimo) await anima(prima, dati.ultimo.eventi);
    else { sync(s.own, s.tr); M.rebuild(); }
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
    if (richiestaSala || !puoPianificare()) return;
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
    // dalla stanza in attesa si esce davvero: gli altri non ti vedono più nell'elenco (Andrea 01/12)
    if (sala?.fase === "attesa") apiStanza("esci", { codice: sala.codice });
    clearInterval(timer);
    sala = null;
    s = null;
    mostra = null;
    versioneTerritori++;
    preparaMondo();
    M.rebuild();
    ME = 0;
    manoInviata = false;
    memorizzaSala(null);
    $("#pStanza").classList.add("hidden");
    $("#fine").classList.add("hidden");
    $("#setup").classList.remove("hidden");
    apriOrdini(false);
    for (const x of ["#hud", "#bPronto", "#potList", "#listaCapitali", "#carte", "#selBox", "#hPotenze", "#hObiettivo", "#bCarte", "#bOrdini"]) $(x).hidden = true;
    document.body.classList.remove("in-partita"); cassettoCarte(false);
    $("#bRiprendi").hidden = !codiceValido.test(ultimoCodice());
    hint("");
  }
  function scegliBandiera(i) {
    caricamentoBandiera = 0;
    $("#fFile").value = "";
    $("#fFlagStatus").textContent = "";
    presetSel = i;
    bandiera = i < 0 ? bandieraCaricata : PRESET[i].s;
    setup();
    $("#fPreset [aria-pressed=true]").focus();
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
      b.onclick = () => scegliBandiera(i);
      pr.append(b);
    });
    if (bandieraCaricata) {
      const b = el("button", "pf");
      b.id = "bBandieraCaricata";
      b.type = "button";
      b.setAttribute("aria-pressed", String(presetSel < 0));
      const im = el("img"); im.src = bandieraCaricata; im.alt = L("La tua bandiera", "Your flag");
      b.append(im); pr.append(b);
      b.onclick = () => scegliBandiera(-1);
    }
    $("#bRimuoviBandiera").hidden = !bandieraCaricata;
    const sc = $("#fCasa");
    if (!sc.options.length) {
      sc.append(new Option(L("A caso", "Random"), ""));
      [...mappa.mondo.ids].sort((a, b) => NT(a).localeCompare(NT(b), EN ? "en" : "it")).forEach((id) => sc.append(new Option(NT(id), id)));
    }
  }
  $("#bRimuoviBandiera").onclick = () => {
    bandieraCaricata = null;
    scegliBandiera(Math.max(0, presetSel));
    try { localStorage.removeItem(chiaveBandiera); } catch {
      $("#fFlagStatus").textContent = L("Il browser non può cancellare la copia salvata.", "The browser could not clear the saved copy.");
    }
  };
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
      if (!bandieraRaster(immagine)) throw new Error("formato bandiera");
      bandiera = bandieraCaricata = immagine;
      presetSel = -1;
      setup();
      try {
        localStorage.setItem(chiaveBandiera, immagine);
        status.textContent = L("Bandiera caricata.", "Flag uploaded.");
      } catch {
        status.textContent = L("Bandiera caricata. Il browser non può salvarla tra le partite.", "Flag uploaded. The browser could not save it for future games.");
      }
    } catch {
      if (caricamentoBandiera === richiesta) status.textContent = L("L’immagine non si apre. Prova un altro file.", "The image could not be opened. Try another file.");
    } finally {
      if (caricamentoBandiera === richiesta) {
        caricamentoBandiera = 0;
        target.value = "";
      }
    }
  });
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
    // nomi dei bot dal paese di partenza ("Impero del Brasile"): li dà nomiPartita
    await inizia({ ...cfg, giocatori: cfg.giocatori.map((x) => ({ ...x })) });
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
  $("#bPronto").onclick = pronto;
  document.addEventListener("keydown", (e) => {
    if (anim) {
      if (e.key === "Enter") { e.preventDefault(); saltaTurno(); }
      return;
    }
    if (e.key === "Escape" && s && piano) { carta = null; sel = null; apriOrdini(false); hint(primoAiuto()); render(); }
    if (e.key === "Enter" && !document.querySelector("dialog[open]") && !e.target.closest("button, input, select, textarea, a") &&
      s && !s.fine && $("#setup").classList.contains("hidden")) pronto();
  });

  // testi in inglese
  if (EN) {
    const set = (q, t) => { const e = $(q); if (!e) return; if (e.dataset.ico && window.GD_ICO) window.GD_ICO.label(e, e.dataset.ico, t); else e.textContent = t; };
    document.documentElement.lang = "en";
    set("#hTempoLabel", "Time");
    set("#bVeloce", "Fast 2×"); set("#bSalta", "Skip");
    replay.setAttribute("aria-label", "Turn resolution");
    set("#hSaldoLabel", "Balance");
    set("#subT", "YOUR POWER"); set("#sK", "YOUR POWER"); set("#sH", "Found your power and conquer the world");
    set("#sP", "Place reinforcements, issue orders and play cards. All powers plan together.");
    set("#lNome", "Name of your power"); set("#lBand", "Flag"); set("#lUpl", "Upload your flag"); set("#bRimuoviBandiera", "Remove flag"); set("#lCasa", "Starting country"); set("#lBot", "Opponents (bots)");
    set("#lModo", "Game"); set("#lTempo", "Time per turn"); set("#bInizia", "Start the game"); set("#bIndietro", "Back to Live"); $("#bModi").setAttribute("aria-label", "Modes"); set("#bCarte", "Cards");
    set("#stLive", "Back to Live"); set("#fineLive", "Back to Live");
    set("#sNote", "For now against bots, on your device. Coming soon: rooms with friends."); set("#bRivincita", "Rematch"); set("#bNuova", "New power"); set("#bPronto", "Ready ▶");
    $("#fModo").options[2].text = "Capitals: capture two and hold them for a turn";
    $("#fModo").options[0].text = "Quick: most territories after 10 turns, tiebreak if tied"; $("#fModo").options[1].text = "Classic: secret objective or most territories after 10 turns";
    $("#fTempo").options[0].text = "2 minutes"; $("#fTempo").options[1].text = "60 seconds"; $("#fTempo").options[2].text = "90 seconds"; $("#fTempo").options[3].text = "No limit";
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
  {
    const cvPiatta = $("#map");
    cvPiatta.addEventListener("pointerdown", (e) => { if (window.GD_GLOBO?.on || e.button) return; if (gestoGiu(M.pick(e.clientX, e.clientY), e)) cvPiatta.setPointerCapture?.(e.pointerId); });
    cvPiatta.addEventListener("pointermove", (e) => { if (gesto && !window.GD_GLOBO?.on) gestoMuovi(M.pick(e.clientX, e.clientY), e); });
    cvPiatta.addEventListener("pointerup", (e) => { if (gesto && !window.GD_GLOBO?.on) gestoSu(M.pick(e.clientX, e.clientY), e); });
    cvPiatta.addEventListener("pointercancel", gestoAnnulla);
  }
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
    $("#fTempo").value = "120"; // 2 minuti per preparare il turno (Andrea 01/12)
    if (multi) {
      $("#lBot").textContent = L("Posti in stanza", "Seats in room");
      for (const o of $("#fBot").options) { const n = Number(o.value); o.value = n; o.text = String(n + 1); }
      $("#fTempo").options[3].remove();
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
