// Profilo dello spettatore (Andrea 17/11): sempre in vista in alto a destra con nome e punti; un tocco apre la scheda
// personale (nome da scegliere o da generare, punti, posto in classifica, azioni in corso e passate, codice per usare il
// profilo su un altro dispositivo). Profilo ospite: un codice casuale nel browser, nessun dato personale.
// Espone window.AM_UTENTE = { id, io, api(path, body), load(), on(fn) }: sito.js e adesso.js leggono e aggiornano da qui.
// Tutto il testo va in pagina con textContent. Stile in web/css/sala.css (la CSP non ammette stili scritti nella pagina).
(function () {
  "use strict";
  const ICO = (n) => (window.GD_ICO ? window.GD_ICO.el(n) : document.createTextNode(""));
  let LANG = "it";
  try { LANG = localStorage.getItem("alea.lang") || ""; } catch (e) { /* niente */ }
  if (LANG !== "it" && LANG !== "en") LANG = /^it\b/i.test(navigator.language || "") ? "it" : "en";
  const EN = LANG === "en";
  const L = (it, en) => (EN ? en : it);
  const LOC = EN ? "en-GB" : "it-IT";
  const ID_RE = /^[0-9a-f]{32}$/;
  const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; };

  // codice anonimo dello spettatore: creato al primo accesso, salvato solo nel browser
  let id = null;
  try {
    id = localStorage.getItem("alea.id");
    if (!ID_RE.test(id || "")) { id = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join(""); localStorage.setItem("alea.id", id); }
  } catch (e) { id = null; }

  async function api(path, body) {
    try {
      const r = await fetch("api/" + path, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), credentials: "omit" } : { cache: "no-store", credentials: "omit" });
      const j = await r.json().catch(() => null);
      return r.ok ? j : { errore: (j && j.errore) || "errore " + r.status, stato: r.status };
    } catch (e) { return { errore: L("rete non raggiungibile", "network unreachable"), stato: 0 }; }
  }

  const ascolta = [];
  const U = (window.AM_UTENTE = { id, io: null, stato: "attesa", api, load, on: (fn) => ascolta.push(fn), visto, segnaVisto, pronto, richiedi, conferma, toast });

  // ---------- segno di "Mentre eri via" (Andrea 18/11: legato al profilo, non al browser) ----------
  // Nel profilo (D1) e una copia nel browser; vale il più avanti dei due nella stagione in corso (sg).
  const vLS = () => { try { const v = JSON.parse(localStorage.getItem("alea.visto")); return v && Number.isInteger(v.r) ? v : null; } catch (e) { return null; } };
  function visto(sg) {
    const c = [vLS(), U.io && U.io.visto].filter((v) => v && (sg == null || v.s === sg));
    if (!c.length) return vLS() || (U.io && U.io.visto) || null; // nessuno della stagione in corso: chi legge lo scarta
    return c.sort((a, b) => b.r - a.r)[0];
  }
  let inviato = null;
  function segnaVisto(sg, r) {
    if (sg == null || !Number.isInteger(r)) return;
    const v = { s: sg, r };
    try { localStorage.setItem("alea.visto", JSON.stringify(v)); } catch (e) { /* niente */ }
    if (U.io && U.io.visto && U.io.visto.s === sg && U.io.visto.r >= r) return; // il profilo è già avanti
    // al profilo solo quando cambia l'anno del mondo (una volta ogni mezz'ora circa)
    if (!id || !pronto() || (inviato && inviato.s === sg && inviato.r === r)) return;
    inviato = v;
    api("visto", { id, s: sg, r }).then((j) => { if (j && j.ok && j.visto && U.io) U.io.visto = j.visto; });
  }

  // ---------- nomi generati (tasto 🎲): ruolo + carattere, niente divinità ----------
  const RUOLI_IT = ["Stratega", "Cartografo", "Ammiraglio", "Console", "Ambasciatore", "Granduca", "Tribuno", "Viceré", "Navigatore", "Barone", "Corsaro", "Alchimista", "Burattinaio", "Cospiratore", "Mercante", "Archivista", "Ministro", "Generale", "Esploratore", "Diplomatico"];
  const AGG_IT = ["Distratto", "Insonne", "Inquieto", "Annoiato", "Spietato", "Gentile", "Misterioso", "Furbo", "Ostinato", "Malinconico", "Generoso", "Ambizioso", "Pigro", "Scaltro", "Tenebroso", "Svogliato", "Silenzioso", "Nervoso", "Paziente", "Elegante"];
  const RUOLI_EN = ["Strategist", "Cartographer", "Admiral", "Consul", "Ambassador", "Grand Duke", "Tribune", "Viceroy", "Navigator", "Baron", "Corsair", "Alchemist", "Puppeteer", "Conspirator", "Merchant", "Archivist", "Minister", "General", "Explorer", "Diplomat"];
  const AGG_EN = ["Absent-minded", "Sleepless", "Restless", "Bored", "Ruthless", "Gentle", "Mysterious", "Cunning", "Stubborn", "Gloomy", "Generous", "Ambitious", "Lazy", "Shrewd", "Brooding", "Reluctant", "Silent", "Nervous", "Patient", "Elegant"];
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  function genera() {
    for (let i = 0; i < 20; i++) {
      const n = EN ? `${pick(AGG_EN)} ${pick(RUOLI_EN)}` : `${pick(RUOLI_IT)} ${pick(AGG_IT)}`;
      if (n.length <= 24) return n;
    }
    return EN ? "Silent Consul" : "Console Silenzioso";
  }

  // ---------- badge in alto ----------
  let badge = null, bNome = null, bPunti = null, bAv = null, bLiv = null;
  const tinta = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
  const iniziali = (n) => String(n || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  function avatar(e, nome) { e.textContent = iniziali(nome); e.style.background = `hsl(${tinta(id)} 55% 32%)`; e.style.borderColor = `hsl(${tinta(id)} 70% 60%)`; }
  function creaBadge() {
    const top = document.querySelector("header.top");
    if (!top || badge) return;
    badge = el("button", "me hidden"); badge.type = "button"; badge.id = "bMe"; badge.setAttribute("aria-haspopup", "dialog");
    bAv = el("span", "meav"); bAv.setAttribute("aria-hidden", "true");
    bNome = el("span", "menm");
    bPunti = el("b", "mept mono");
    bLiv = el("span", "meliv mono"); bLiv.hidden = true; // livello del profilo (Andrea 25/11)
    badge.append(bAv, bLiv, bNome, bPunti);
    badge.onclick = () => { if (pronto()) apri(); else richiedi(apri); };
    top.insertBefore(badge, document.getElementById("bMenu") || document.getElementById("bLang"));
  }
  function volo(testo, buono) {
    if (!badge || badge.classList.contains("hidden")) return;
    const f = el("span", "mefly mono" + (buono ? "" : " meno"), testo);
    badge.append(f);
    setTimeout(() => f.remove(), 1800);
  }
  function disegnaBadge(prima) {
    const io = U.io;
    if (!badge) return;
    badge.classList.toggle("hidden", U.stato === "attesa");
    if (!pronto()) {
      avatar(bAv, "?"); bNome.textContent = L("Ospite", "Guest"); bPunti.textContent = ""; bLiv.hidden = true;
      badge.setAttribute("aria-label", L("Accedi o crea il profilo", "Sign in or create a profile"));
      return;
    }
    bNome.textContent = io.nome;
    bPunti.textContent = String(io.punti);
    avatar(bAv, io.nome);
    const lv = io.esperienza?.livello;
    bLiv.hidden = !lv; bLiv.textContent = lv ? String(lv) : "";
    bLiv.title = lv ? L(`Livello ${lv}`, `Level ${lv}`) : "";
    bLiv.classList.toggle("cornice", !!io.esperienza?.cornice);
    badge.setAttribute("aria-label", L(`${io.nome}: livello ${lv || 1}, ${io.punti} punti. Apri il tuo profilo`, `${io.nome}: level ${lv || 1}, ${io.punti} points. Open your profile`));
    if (prima?.esperienza && lv > prima.esperienza.livello) {
      setTimeout(() => volo(L(`Livello ${lv}!`, `Level ${lv}!`), true), 900);
      if (window.AM_LIVELLI) toast(L(`Sei al livello ${lv}. Sbloccato: ${AM_LIVELLI.testo(lv, false)}`, `You reached level ${lv}. Unlocked: ${AM_LIVELLI.testo(lv, true)}`));
    }
    if (prima && prima.punti !== io.punti) volo((io.punti > prima.punti ? "+" : "−") + Math.abs(io.punti - prima.punti), io.punti > prima.punti);
    else if (!prima && io.bonus) volo("+" + io.bonus, true);
  }

  // una sola lettura alla volta: chi chiede mentre è in corso riceve la stessa risposta (niente bonus del giorno perso)
  let inVolo = null;
  function load(crea = false) {
    if (inVolo) return crea ? inVolo.then((io) => io || (U.stato === "ospite" ? load(true) : null)) : inVolo;
    inVolo = carica(crea).finally(() => { inVolo = null; });
    return inVolo;
  }
  function pronto() { return !!(U.stato === "profilo" && U.io?.scelto && (U.io.pin || U.io.google)); }
  let dopoAccesso = null, accesso = null;
  // Andrea 23/11: si può guardare come ospiti. Il profilo nasce quando si sceglie di partecipare.
  function richiedi(dopo) {
    if (pronto()) { dopo?.(); return; }
    dopoAccesso = dopo || null;
    if (accesso) return accesso;
    accesso = load(true).then((io) => {
      if (pronto()) { const fn = dopoAccesso; dopoAccesso = null; fn?.(); }
      else if (io) primoAccesso();
      else toast(L("Interventi temporaneamente sospesi. Riprova tra poco.", "Interventions are temporarily paused. Try again shortly."));
    }).finally(() => { accesso = null; });
    return accesso;
  }
  async function carica(crea) {
    const prima = U.io, j = id ? await api(`io?id=${id}${crea ? "" : "&crea=0"}`) : null;
    if (j && !j.errore) { U.io = j; U.stato = "profilo"; }
    else if (j?.stato === 404) { U.io = null; U.stato = "ospite"; }
    else { U.stato = "disservizio"; }
    disegnaBadge(prima);
    if (U.io && !prima && U.io.bonus) setTimeout(() => toast(L(`Bentornato! +${U.io.bonus} punti per oggi.`, `Welcome back! +${U.io.bonus} points for today.`)), 900);
    if (box && !box.classList.contains("hidden") && !modifica) scheda(); // mentre si scrive il nome la scheda non si ridisegna
    for (const fn of ascolta) { try { fn(U.io); } catch (e) { /* niente */ } }
    return U.stato === "profilo" ? U.io : null;
  }

  // ---------- ritorno da "Entra con Google": ?google=ok|entra|annullato|errore|altro|spento (&t=biglietto) ----------
  const ritorno = (() => {
    try {
      const q = new URLSearchParams(location.search), g = q.get("google");
      if (!g) return null;
      history.replaceState(null, "", location.pathname + location.hash); // via dall'indirizzo (anche il biglietto)
      return { g, t: q.get("t") };
    } catch (e) { return null; }
  })();
  const avvisoGoogle = { annullato: L("Accesso con Google annullato.", "Google sign-in cancelled."), errore: L("Accesso con Google non riuscito: riprova.", "Google sign-in failed: try again."),
    altro: L("Questo profilo è già collegato a un altro account Google.", "This profile is already linked to another Google account."), spento: L("L'accesso con Google non è ancora attivo.", "Google sign-in is not active yet.") };
  async function ritornoGoogle() {
    if (!ritorno) return;
    if (ritorno.g === "entra" && /^[0-9a-f]{48}$/.test(ritorno.t || "")) {
      const r = await api("google/ritira", { t: ritorno.t });
      if (r && r.ok && ID_RE.test(r.id || "")) { try { localStorage.setItem("alea.id", r.id); } catch (e) { /* niente */ } location.reload(); return; }
      setTimeout(() => toast((r && r.errore) || avvisoGoogle.errore), 600); return;
    }
    if (ritorno.g === "ok") setTimeout(() => toast(L("Profilo collegato a Google: lo ritrovi su ogni dispositivo.", "Profile linked to Google: you'll find it on every device.")), 600);
    else if (avvisoGoogle[ritorno.g]) setTimeout(() => toast(avvisoGoogle[ritorno.g]), 600);
  }
  const vaiGoogle = () => { if (id) location.assign("api/google?id=" + id); };
  function bottoneGoogle(testo) {
    const b = el("button", "agok gbtn"); b.type = "button";
    const g = el("span", "glogo", "G"); g.setAttribute("aria-hidden", "true");
    b.append(g, document.createTextNode(testo)); b.onclick = vaiGoogle;
    return b;
  }

  // ---------- prima volta su questo browser (Andrea 18/11): nome + PIN, oppure "Ho già un profilo" ----------
  // Obbligatoria: senza nome e PIN il profilo resterebbe chiuso in questo browser. Il nome è unico (controllo sul server).
  let pa = null, primaDelProfilo = null;
  const chiudiAccesso = () => { dopoAccesso = null; pa?.classList.add("hidden"); primaDelProfilo?.focus(); };
  const completaAccesso = async () => {
    pa?.classList.add("hidden");
    const fn = dopoAccesso; dopoAccesso = null;
    await load();
    if (pronto()) fn?.();
  };
  const campoPin = (ph) => { const i = el("input"); i.type = "password"; i.inputMode = "numeric"; i.autocomplete = "off"; i.maxLength = 6; i.pattern = "[0-9]*"; i.placeholder = ph; i.setAttribute("aria-label", ph); i.oninput = () => { i.value = i.value.replace(/[^0-9]/g, "").slice(0, 6); }; return i; };
  const campoNome = (v) => { const i = el("input"); i.type = "text"; i.maxLength = 24; i.value = v || ""; i.placeholder = L("Il tuo nome", "Your name"); i.setAttribute("aria-label", i.placeholder); i.autocomplete = "username"; i.spellcheck = false; return i; };
  function primoAccesso() {
    primaDelProfilo = document.activeElement;
    if (pa) { pa.mostra(); pa.classList.remove("hidden"); return; }
    pa = el("div", "overlay mebox mebenv"); pa.id = "paBox"; pa.setAttribute("role", "dialog"); pa.setAttribute("aria-modal", "true"); pa.setAttribute("aria-label", L("Il tuo profilo", "Your profile"));
    const b = el("div", "box"), c = el("div");
    const chiudi = el("button", "mex", "×"); chiudi.type = "button";
    chiudi.setAttribute("aria-label", L("Continua come ospite", "Continue as a guest")); chiudi.onclick = chiudiAccesso;
    b.append(chiudi, c); pa.append(b);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !pa.classList.contains("hidden")) { e.stopPropagation(); chiudiAccesso(); }
    }, true);
    document.body.append(pa);
    const nuovo = () => {
      const kids = [el("div", "k mono", L("BENVENUTO IN ALEA MUNDI", "WELCOME TO ALEA MUNDI")), el("h2", null, L("Scegli il tuo nome", "Choose your name")),
        el("p", "memuted", L("Con nome e PIN ritrovi i tuoi punti su qualsiasi dispositivo. Il nome lo vedono tutti, il PIN no.", "With your name and PIN you get your points back on any device. Everyone sees your name, nobody sees your PIN."))];
      const riga = el("div", "menome"), nm = campoNome(U.io && U.io.scelto ? U.io.nome : "");
      const dado = el("button", "medado"); dado.append(ICO("dado")); dado.type = "button"; dado.title = L("Genera un nome", "Generate a name"); dado.setAttribute("aria-label", dado.title);
      dado.onclick = () => { nm.value = genera(); nm.focus(); };
      riga.append(nm, dado);
      const p1 = campoPin(L("PIN (4-6 cifre)", "PIN (4-6 digits)")), p2 = campoPin(L("Ripeti il PIN", "Repeat the PIN"));
      const pins = el("div", "menome mepin"); pins.append(p1, p2);
      const msg = el("p", "spmsg"); msg.setAttribute("role", "status");
      const ok = el("button", "agok", L("Entra", "Enter")); ok.type = "button";
      const salva = async () => {
        if (!/^[0-9]{4,6}$/.test(p1.value)) { msg.textContent = L("Il PIN va da 4 a 6 cifre.", "The PIN is 4 to 6 digits."); p1.focus(); return; }
        if (p1.value !== p2.value) { msg.textContent = L("I due PIN non coincidono.", "The two PINs don't match."); p2.focus(); return; }
        ok.disabled = true; msg.textContent = "";
        const r = await api("profilo", { id, nome: nm.value, pin: p1.value });
        if (r && r.ok) { await completaAccesso(); toast(L(`Ciao ${r.nome}! Ricorda il tuo PIN.`, `Hi ${r.nome}! Remember your PIN.`)); return; }
        msg.textContent = (r && r.errore) || L("Non riuscito", "Failed"); ok.disabled = false;
      };
      ok.onclick = salva;
      for (const i of [nm, p1, p2]) i.onkeydown = (e) => { if (e.key === "Enter") salva(); };
      const gia = el("button", "lnk", L("Ho già un profilo", "I already have a profile")); gia.type = "button"; gia.onclick = esistente;
      const ospite = el("button", "lnk", L("Continua come ospite", "Continue as a guest")); ospite.type = "button"; ospite.onclick = chiudiAccesso;
      kids.push(riga, pins, msg, ok, gia, ospite);
      if (U.io && U.io.googleAttivo) { const gg = el("button", "lnk", L("‹ Entra con Google", "‹ Sign in with Google")); gg.type = "button"; gg.onclick = vaiGoogle; kids.push(gg); }
      c.replaceChildren(...kids);
      setTimeout(() => nm.focus(), 50);
    };
    const esistente = () => {
      const kids = [el("div", "k mono", L("HAI GIÀ UN PROFILO", "YOU ALREADY HAVE A PROFILE")), el("h2", null, L("Entra con nome e PIN", "Sign in with name and PIN")),
        el("p", "memuted", L("Quelli che hai scelto sull'altro dispositivo.", "The ones you chose on your other device."))];
      const nm = campoNome(""), p1 = campoPin("PIN");
      const riga = el("div", "menome mepin"); riga.append(nm, p1);
      const msg = el("p", "spmsg"); msg.setAttribute("role", "status");
      const ok = el("button", "agok", L("Entra", "Enter")); ok.type = "button";
      const entra = async () => {
        ok.disabled = true; msg.textContent = "";
        const r = await api("accedi", { nome: nm.value, pin: p1.value });
        if (r && r.ok && ID_RE.test(r.id || "")) { try { localStorage.setItem("alea.id", r.id); } catch (e) { /* niente */ } location.reload(); return; }
        msg.textContent = (r && r.errore) || L("Non riuscito", "Failed"); ok.disabled = false;
      };
      ok.onclick = entra;
      for (const i of [nm, p1]) i.onkeydown = (e) => { if (e.key === "Enter") entra(); };
      const torna = el("button", "lnk", L("‹ Sono nuovo", "‹ I'm new")); torna.type = "button"; torna.onclick = nuovo;
      // riserva: il vecchio codice lungo (profili senza PIN, creati prima del 18/11)
      const cod = el("details", "mealtro"), sm = el("summary", null, L("Ho solo il codice lungo", "I only have the long code"));
      const rc = el("div", "menome"), ci = el("input"); ci.type = "text"; ci.placeholder = "xxxx-xxxx-…"; ci.autocomplete = "off"; ci.spellcheck = false; ci.setAttribute("aria-label", L("Codice del profilo", "Profile code"));
      const usa = el("button", "spok", L("Usa", "Use")); usa.type = "button";
      usa.onclick = async () => {
        const v = ci.value.toLowerCase().replace(/[^0-9a-f]/g, "");
        if (!ID_RE.test(v)) { msg.textContent = L("Il codice ha 32 caratteri tra 0-9 e a-f.", "The code has 32 characters, 0-9 and a-f."); return; }
        usa.disabled = true;
        const r = await api("io?crea=0&id=" + v);
        if (!r || r.errore) { msg.textContent = r && r.stato === 404 ? L("Codice sconosciuto.", "Unknown code.") : (r && r.errore) || ""; usa.disabled = false; return; }
        try { localStorage.setItem("alea.id", v); } catch (e) { /* niente */ }
        location.reload();
      };
      rc.append(ci, usa); cod.append(sm, rc);
      kids.push(riga, msg, ok, torna, cod);
      c.replaceChildren(...kids);
      setTimeout(() => nm.focus(), 50);
    };
    // solo il nome (profilo già legato a Google)
    const soloNome = () => {
      const kids = [el("div", "k mono", L("ULTIMO PASSO", "LAST STEP")), el("h2", null, L("Scegli il tuo nome", "Choose your name")),
        el("p", "memuted", L("Lo vedono tutti, in classifica e nelle notizie. Deve essere unico.", "Everyone sees it, in the rankings and in the news. It must be unique."))];
      const riga = el("div", "menome"), nm = campoNome("");
      const dado = el("button", "medado"); dado.append(ICO("dado")); dado.type = "button"; dado.title = L("Genera un nome", "Generate a name"); dado.setAttribute("aria-label", dado.title);
      dado.onclick = () => { nm.value = genera(); nm.focus(); };
      riga.append(nm, dado);
      const msg = el("p", "spmsg"); msg.setAttribute("role", "status");
      const ok = el("button", "agok", L("Entra", "Enter")); ok.type = "button";
      const salva = async () => {
        ok.disabled = true; msg.textContent = "";
        const r = await api("nome", { id, nome: nm.value });
        if (r && r.ok) { await completaAccesso(); toast(L(`Ciao ${r.nome}!`, `Hi ${r.nome}!`)); return; }
        msg.textContent = (r && r.errore) || L("Non riuscito", "Failed"); ok.disabled = false;
      };
      ok.onclick = salva; nm.onkeydown = (e) => { if (e.key === "Enter") salva(); };
      kids.push(riga, msg, ok);
      c.replaceChildren(...kids);
      setTimeout(() => nm.focus(), 50);
    };
    // scelta iniziale con Google attivo
    const inizio = () => {
      const kids = [el("div", "k mono", L("BENVENUTO IN ALEA MUNDI", "WELCOME TO ALEA MUNDI")), el("h2", null, L("Entra nel mondo", "Enter the world")),
        el("p", "memuted", L("Con Google ritrovi i tuoi punti su ogni dispositivo, in un tocco. Non vediamo la tua mail né il tuo nome.", "With Google you get your points back on any device, in one tap. We don't see your email or your name."))];
      const pin = el("button", "lnk", L("Oppure usa nome e PIN", "Or use name and PIN")); pin.type = "button"; pin.onclick = nuovo;
      kids.push(bottoneGoogle(L("Entra con Google", "Sign in with Google")), pin);
      c.replaceChildren(...kids);
    };
    pa.mostra = () => { if (U.io && U.io.google && !U.io.scelto) soloNome(); else if (U.io && U.io.googleAttivo) inizio(); else nuovo(); };
    pa.mostra();
  }

  // Andrea 23/11: stessa conferma per le spese rapide e per i salvataggi.
  function conferma(titolo, testo, azione) {
    if (document.getElementById("confermaAlea")) return Promise.resolve(false);
    const d = el("dialog", "scheda-azione");
    d.id = "confermaAlea"; d.setAttribute("aria-labelledby", "confermaAleaTitolo");
    const h = el("h2", null, titolo); h.id = "confermaAleaTitolo";
    const p = el("p", "info", testo), r = el("div", "corpo");
    const annulla = el("button", null, L("Annulla", "Cancel")), ok = el("button", "principale", azione);
    annulla.type = ok.type = "button"; annulla.autofocus = true;
    annulla.onclick = () => d.close("no"); ok.onclick = () => d.close("si");
    r.append(annulla, ok); d.append(h, p, r);
    document.body.append(d);
    return new Promise((res) => {
      d.addEventListener("close", () => { d.remove(); res(d.returnValue === "si"); }, { once: true });
      d.showModal();
    });
  }

  const codaAvvisi = [];
  let spazioAvvisi, timerAvviso, avviso;
  const scenaOccupata = () => document.hidden || document.body.classList.contains("giro-notizie")
    || !!document.querySelector("#news:not(.hidden), #fight:not(.hidden), .gcard");

  function mostraAvvisi() {
    if (scenaOccupata()) {
      clearTimeout(timerAvviso);
      timerAvviso = null;
      avviso?.remove();
      return;
    }
    if (timerAvviso || (!avviso && !codaAvvisi.length)) return;
    avviso ||= codaAvvisi.shift();
    spazioAvvisi.append(avviso);
    timerAvviso = setTimeout(() => {
      timerAvviso = null;
      avviso.remove();
      avviso = null;
      mostraAvvisi();
    }, 5000);
  }

  function toast(t, icona) {
    if (!spazioAvvisi) {
      spazioAvvisi = el("div", "meavvisi");
      spazioAvvisi.setAttribute("role", "status");
      document.body.append(spazioAvvisi);
      const osserva = new MutationObserver(mostraAvvisi);
      osserva.observe(document.body, { childList: true, attributeFilter: ["class"] });
      for (const e of [document.getElementById("news"), document.getElementById("fight")]) {
        if (e) osserva.observe(e, { attributeFilter: ["class"] });
      }
      document.addEventListener("visibilitychange", mostraAvvisi);
    }
    const x = el("div", "metoast");
    if (icona) x.append(ICO(icona));
    x.append(t);
    codaAvvisi.push(x);
    mostraAvvisi();
  }

  // Alla prima apertura conserva gli esiti già presenti senza mostrare avvisi.
  const ESITI_VISTI = "alea.esiti.visti";
  const testoEsito = (s) => (EN && window.GD_EN ? window.GD_EN.frase(s) || s : s);
  const unisciEsiti = new Intl.ListFormat(LOC);
  const sostegnoEsito = /^Intervento degli spettatori: sostegno (?:a |al |allo |alla |all['’]|ai |agli |alle )(.+): forza (\+\d+%) per (\d+) round$/;
  let esitiVisti = null;
  function mostraEsiti(esiti) {
    const gruppi = new Map();
    for (const x of esiti) {
      const sostegno = x.esito.match(sostegnoEsito);
      const chiave = sostegno ? "sostegno:" + sostegno[3] : x.tipo;
      if (!gruppi.has(chiave)) gruppi.set(chiave, { durata: sostegno?.[3], testi: [] });
      const nome = sostegno?.[1];
      gruppi.get(chiave).testi.push(sostegno
        ? (EN && window.GD_EN ? window.GD_EN.nome(nome) || nome : nome) + " (" + sostegno[2] + ")"
        : testoEsito(x.esito).replace(/^(?:Intervento degli spettatori|Viewers' intervention): /, ""));
    }
    for (const { durata, testi } of gruppi.values()) {
      const t = unisciEsiti.format(testi);
      const titolo = testi.length > 1 ? L("Le tue azioni", "Your actions") : L("La tua azione", "Your action");
      toast(titolo + ": " + (durata ? L("sostegno a " + t + ", per " + durata + " round", "support for " + t + ", for " + durata + " rounds") : t));
    }
  }
  function leggiEsiti() {
    try { return JSON.parse(localStorage.getItem(ESITI_VISTI)) || {}; } catch (e) { return {}; }
  }
  function salvaEsiti() {
    try { localStorage.setItem(ESITI_VISTI, JSON.stringify({ ...leggiEsiti(), [id]: [...esitiVisti].slice(-100) })); } catch (e) { /* senza memoria */ }
  }
  U.on((io) => {
    if (!io) return;
    const esiti = (io.interventi || []).filter((x) => Number.isInteger(x.n) && x.esito).reverse();
    const salvati = leggiEsiti()[id];
    if (!esitiVisti && !Array.isArray(salvati)) {
      esitiVisti = new Set(esiti.map((x) => x.n));
      salvaEsiti();
      return;
    }
    esitiVisti = new Set([...(esitiVisti || []), ...(Array.isArray(salvati) ? salvati : [])].slice(-100));
    const nuovi = esiti.filter((x) => !esitiVisti.has(x.n));
    if (!nuovi.length) return;
    for (const x of nuovi) esitiVisti.add(x.n);
    salvaEsiti();
    mostraEsiti(nuovi);
  });

  // ---------- scheda personale ----------
  let box = null, corpo = null, timer = null;
  function creaBox() {
    box = el("div", "overlay hidden mebox"); box.id = "meBox"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", L("Il tuo profilo", "Your profile"));
    const b = el("div", "box");
    const x = el("button", "mex", "×"); x.type = "button"; x.setAttribute("aria-label", L("Chiudi", "Close")); x.onclick = chiudi;
    corpo = el("div");
    b.append(x, corpo); box.append(b);
    box.addEventListener("click", (e) => { if (e.target === box) chiudi(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && box && !box.classList.contains("hidden")) { e.stopPropagation(); chiudi(); } }, true);
    document.body.append(box);
  }
  function apri() { if (!box) creaBox(); modifica = !!(U.io && !U.io.scelto); scheda(); box.classList.remove("hidden"); load(); clearInterval(timer); timer = setInterval(contaRovescia, 1000); }
  function chiudi() { if (box) box.classList.add("hidden"); clearInterval(timer); if (badge) badge.focus(); }

  const NOMI_AZ = { missile: L("Missile", "Missile") };
  const STATI_AZ = { attivo: L("in volo", "in flight"), colpito: L("ha colpito", "hit"), intercettato: L("intercettato", "intercepted"), annullato: L("annullato, punti resi", "cancelled, refunded"), rifiutato: L("rifiutato, punti resi", "refused, refunded"), scartato: L("annullato", "cancelled") };
  const STATI_IV = { coda: L("in attesa", "queued"), eseguito: L("fatto", "done"), scartato: L("rimborsato", "refunded") };
  const nomeT = (a) => { const G = window.GD && window.GD.game; const n = G && G.origName ? G.origName(a) : a; return EN && window.GD_EN ? window.GD_EN.nome(n) || n : n; };
  const nomeIv = (x) => { const T = window.GD_INTERVENTI && window.GD_INTERVENTI.TIPI[x.tipo]; return T ? (EN ? T.en : T.it).split(":")[0] : x.tipo; };
  function mancano(iso) {
    const s = Math.max(0, Math.round((new Date(iso).getTime() - Date.now()) / 1000));
    if (!s) return L("a momenti", "any moment");
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
    return (h ? h + "h " : "") + String(m).padStart(h ? 2 : 1, "0") + "m " + String(ss).padStart(2, "0") + "s";
  }
  function contaRovescia() { if (!corpo) return; for (const e of corpo.querySelectorAll("[data-quando]")) e.textContent = mancano(e.dataset.quando); }

  let modifica = false;
  function schedaLivello(x) {
    const LV = window.AM_LIVELLI, out = [];
    out.push(el("h3", null, L(`Livello ${x.livello} di ${x.max}`, `Level ${x.livello} of ${x.max}`)));
    const barra = el("div", "mexp"), riemp = el("i");
    const quota = x.a == null ? 1 : (x.xp - x.da) / (x.a - x.da);
    riemp.style.width = Math.round(Math.max(0, Math.min(1, quota)) * 100) + "%";
    barra.append(riemp);
    barra.setAttribute("role", "progressbar"); barra.setAttribute("aria-valuemin", String(x.da)); barra.setAttribute("aria-valuemax", String(x.a ?? x.xp)); barra.setAttribute("aria-valuenow", String(x.xp));
    out.push(barra);
    out.push(el("p", "memuted", x.a == null
      ? L(`${x.xp} XP · livello massimo raggiunto`, `${x.xp} XP · top level reached`)
      : L(`${x.xp} XP · ne mancano ${x.manca} per il livello ${x.livello + 1}: ${LV.testo(x.livello + 1, false)}`, `${x.xp} XP · ${x.manca} to level ${x.livello + 1}: ${LV.testo(x.livello + 1, true)}`)));
    out.push(el("p", "memuted", L(`Oggi ${x.oggi}/${x.tetto} XP. L'esperienza non si spende e non si compra.`, `Today ${x.oggi}/${x.tetto} XP. Experience can't be spent or bought.`)));
    const ul = el("ul", "melivelli");
    for (let l = 0; l <= x.max; l++) {
      const li = el("li", l <= x.livello ? "ok" : "");
      li.append(el("b", "mono", String(l)), el("span", null, LV.testo(l, EN)), el("small", "mono", l <= x.livello ? "✓" : `${LV.SOGLIE[l]} XP`));
      ul.append(li);
    }
    const det = el("details", "mealtro"), sm = el("summary", null, L("Cosa sblocca ogni livello e come si guadagna XP", "What each level unlocks and how to earn XP"));
    const X = LV.XP, come = el("ul", "mecome");
    for (const t of [
      L(`+${X.giorno} ogni giorno in cui torni`, `+${X.giorno} every day you come back`),
      L(`Live: +${X.puntata} per puntata, +${X.puntataVinta} se vince; +${X.sostegno} per sostegno, +${X.sostegnoVinto} se il lato vince`, `Live: +${X.puntata} per bet, +${X.puntataVinta} if it wins; +${X.sostegno} per support, +${X.sostegnoVinto} if that side wins`),
      L(`Pronostico giusto +${X.pronostico}, impero cresciuto +${X.pronosticoCresciuto}`, `Correct pick +${X.pronostico}, empire grew +${X.pronosticoCresciuto}`),
      L(`Imperium Mundi: +${X.turno} per turno confermato, +${X.partita} a fine partita, vittoria +${X.vittoria} (+${X.vittoriaMulti} in Multiplayer)`, `Imperium Mundi: +${X.turno} per confirmed turn, +${X.partita} at the end, win +${X.vittoria} (+${X.vittoriaMulti} in Multiplayer)`),
    ]) come.append(el("li", null, t));
    det.append(sm, ul, come);
    out.push(det);
    return out;
  }
  function scheda() {
    const io = U.io, kids = [];
    if (!io) {
      kids.push(el("div", "k mono", L("IL TUO PROFILO", "YOUR PROFILE")), el("p", null, L("Il profilo non è raggiungibile in questo momento. Riprova tra poco.", "Your profile can't be reached right now. Try again shortly.")));
      corpo.replaceChildren(...kids); return;
    }
    // testa: avatar, nome, punti
    const testa = el("div", "mehead"), av = el("span", "meav big"); avatar(av, io.nome);
    const tn = el("div", "metn"), h = el("h2", null, io.nome);
    tn.append(el("div", "k mono", L("IL TUO PROFILO · OSPITE", "YOUR PROFILE · GUEST")), h);
    testa.append(av, tn);
    kids.push(testa);
    // nome: da scegliere (il primo è un soprannome) o da cambiare
    if (modifica) {
      const riga = el("div", "menome"), inp = el("input"); inp.type = "text"; inp.maxLength = 24; inp.value = io.scelto ? io.nome : ""; inp.placeholder = L("Il tuo nome", "Your name"); inp.setAttribute("aria-label", L("Il tuo nome", "Your name")); inp.autocomplete = "off"; inp.spellcheck = false;
      const dado = el("button", "medado"); dado.append(ICO("dado")); dado.type = "button"; dado.title = L("Genera un nome", "Generate a name"); dado.setAttribute("aria-label", dado.title);
      const ok = el("button", "spok", L("Salva", "Save")); ok.type = "button";
      const msg = el("p", "spmsg");
      dado.onclick = () => { inp.value = genera(); inp.focus(); };
      const salva = async () => {
        ok.disabled = true;
        const r = await api("nome", { id, nome: inp.value });
        if (r && r.ok) { modifica = false; await load(); return; }
        msg.textContent = (r && r.errore) || L("Non riuscito", "Failed"); ok.disabled = false;
      };
      ok.onclick = salva; inp.onkeydown = (e) => { if (e.key === "Enter") salva(); };
      riga.append(inp, dado, ok);
      kids.push(riga, msg);
      if (io.scelto) { const an = el("button", "lnk", L("Annulla", "Cancel")); an.type = "button"; an.onclick = () => { modifica = false; scheda(); }; kids.push(an); }
      setTimeout(() => inp.focus(), 50);
    } else {
      const cb = el("button", "lnk"); cb.append(ICO("matita"), (io.scelto ? L("Cambia nome", "Change name") : L("Scegli il tuo nome", "Choose your name"))); cb.type = "button";
      cb.onclick = () => { modifica = true; scheda(); };
      kids.push(cb);
    }
    // numeri
    const num = el("div", "menum");
    const cella = (v, k) => { const d = el("div"); d.append(el("b", "mono", v), el("span", null, k)); return d; };
    num.append(cella(String(io.punti), L("punti", "points")), cella(`${io.influenza || 0} ✦`, L("influenza", "influence")), cella(`${io.posto}°`, L(`su ${io.giocatori} spettatori`, `of ${io.giocatori} viewers`)), cella(String(io.giuste || 0), L("pronostici giusti", "correct picks")));
    kids.push(num);
    // esperienza e livello (Andrea 25/11): barra, prossimo sblocco e tutti gli sblocchi
    if (io.esperienza && window.AM_LIVELLI) kids.push(...schedaLivello(io.esperienza));
    // in corso
    const azioni = io.azioni || [], interventi = io.interventi || [];
    const inCorso = azioni.filter((x) => x.stato === "attivo"), attesa = interventi.filter((x) => x.stato === "coda");
    kids.push(el("h3", null, L("In corso", "In progress")));
    if (!inCorso.length && !attesa.length) kids.push(el("p", "memuted", L("Nessuna azione in corso.", "Nothing in progress.")));
    else {
      const ul = el("ul", "melist");
      for (const x of inCorso) {
        const li = el("li"), t = el("span", null, `${NOMI_AZ[x.tipo] || x.tipo} → ${nomeT(x.a)}`), q = el("b", "mono");
        if (x.quando) { q.dataset.quando = x.quando; q.textContent = mancano(x.quando); } else q.textContent = STATI_AZ.attivo;
        li.append(t, q); ul.append(li);
      }
      for (const x of attesa) { const li = el("li"); li.append(el("span", null, nomeIv(x)), el("b", "mono", STATI_IV.coda)); ul.append(li); }
      kids.push(ul);
    }
    // storico
    const passate = azioni.filter((x) => x.stato !== "attivo"), fatti = interventi.filter((x) => x.stato !== "coda");
    if (passate.length || fatti.length) {
      kids.push(el("h3", null, L("Ultime azioni", "Recent actions")));
      const ul = el("ul", "melist");
      for (const x of passate) {
        const li = el("li", x.stato === "colpito" ? "ok" : "");
        li.append(el("span", null, `${NOMI_AZ[x.tipo] || x.tipo} → ${nomeT(x.a)}`), el("b", "mono", STATI_AZ[x.stato] || x.stato));
        if (x.rimborso > 0) li.append(el("small", "esito-azione", L(`+${x.rimborso} punti rimborsati`, `+${x.rimborso} points refunded`)));
        ul.append(li);
      }
      for (const x of fatti) {
        const li = el("li");
        li.append(el("span", null, nomeIv(x)), el("b", "mono", STATI_IV[x.stato] || x.stato));
        if (x.esito) li.append(el("small", "esito-azione", testoEsito(x.esito)));
        ul.append(li);
      }
      kids.push(ul);
    }
    // come si fanno punti
    kids.push(el("h3", null, L("Come guadagni punti", "How to earn points")));
    const come = el("ul", "mecome");
    if (io.presenza) {
      const { punti, minuti, max, guadagnati } = io.presenza;
      come.append(el("li", null, L(`+${punti} punti ogni ${minuti} minuti con il sito visibile, fino a ${max} al giorno`,
        `+${punti} points every ${minuti} minutes while the site is visible, up to ${max} per day`)));
      come.append(el("li", null, L(`Presenza oggi · ${guadagnati}/${max} punti`, `Presence today · ${guadagnati}/${max} points`)));
    }
    for (const t of [L(`+${io.giornaliero || 50} ogni giorno in cui torni`, `+${io.giornaliero || 50} every day you come back`), L("+100 se indovini chi conquista più territori prima del prossimo aggiornamento del mondo (Adesso), +25 se cresce; +25 in più per ogni pronostico giusto di fila", "+100 if you pick who gains the most territory before the next world update (Now), +25 if it grows; +25 more for each correct pick in a row"), L("Il doppio dei punti messi se difendi o rinforzi dalla parte giusta un missile o una testata in volo", "Double the points you put in if you defend or reinforce the winning side of a missile or warhead in flight"), L("Le scommesse sul vincitore della stagione pagano la quota", "Bets on the season winner pay out at the odds"), L("Adotta un paese (Il tuo paese): 15 punti per ogni territorio che il suo impero conquista e 3 missioni al giorno fino a +350", "Adopt a country (Your country): 15 points for every territory its empire conquers and 3 daily missions worth up to +350"), L("La classifica è per influenza (✦): conta quanto cambi il mondo, non quanti punti tieni. Azione andata in onda +5, missile a segno +8, piano partito +4, pronostico giusto +10, missione +3", "The leaderboard ranks influence (✦): how much you change the world, not how many points you keep. Action aired +5, missile hit +8, plan launched +4, correct pick +10, mission +3")]) come.append(el("li", null, t));
    kids.push(come);
    // un altro dispositivo: si entra con nome e PIN (Andrea 18/11); il codice lungo resta come riserva
    kids.push(el("h3", null, L("Su un altro dispositivo", "On another device")));
    kids.push(el("p", "memuted", io.pin ? L(`Apri Alea Mundi, tocca "Ho già un profilo" ed entra con il nome ${io.nome} e il tuo PIN.`, `Open Alea Mundi, tap "I already have a profile" and sign in as ${io.nome} with your PIN.`) : L("Scegli nome e PIN per ritrovare il profilo altrove.", "Choose a name and PIN to find your profile elsewhere.")));
    if (io.pin) {
      const cp = el("details", "mealtro"), sm = el("summary", null, L("Cambia PIN", "Change PIN"));
      const r1 = el("div", "menome mepin"), vec = campoPin(L("PIN attuale", "Current PIN")), nu = campoPin(L("PIN nuovo", "New PIN"));
      const sv = el("button", "spok", L("Salva", "Save")); sv.type = "button";
      const pm = el("p", "spmsg");
      sv.onclick = async () => {
        if (!/^[0-9]{4,6}$/.test(nu.value)) { pm.textContent = L("Il PIN va da 4 a 6 cifre.", "The PIN is 4 to 6 digits."); return; }
        sv.disabled = true;
        const r = await api("profilo", { id, nome: io.nome, pin: nu.value, vecchio: vec.value });
        pm.textContent = r && r.ok ? L("PIN cambiato.", "PIN changed.") : (r && r.errore) || L("Non riuscito", "Failed");
        sv.disabled = false; vec.value = nu.value = "";
      };
      r1.append(vec, nu, sv); cp.append(sm, r1, pm);
      kids.push(cp);
    } else { const sc = el("button", "lnk", L("Scegli nome e PIN", "Choose name and PIN")); sc.type = "button"; sc.onclick = () => { chiudi(); primoAccesso(); }; kids.push(sc); }
    if (io.google) kids.push(el("p", "memuted", L("✓ Collegato a Google: su un altro dispositivo tocca \"Entra con Google\".", "✓ Linked to Google: on another device tap \"Sign in with Google\".")));
    else if (io.googleAttivo) kids.push(bottoneGoogle(L("Collega Google", "Link Google")));
    const ris = el("details", "mealtro"), sr = el("summary", null, L("Codice di riserva", "Backup code"));
    const cod = el("div", "mecod"), cv = el("code", "mono", id.match(/.{4}/g).join("-"));
    const cpb = el("button", null, L("Copia", "Copy")); cpb.type = "button";
    cpb.onclick = async () => { try { await navigator.clipboard.writeText(cv.textContent); cpb.replaceChildren(L("Copiato", "Copied"), " ", ICO("ok")); } catch (e) { const r = document.createRange(); r.selectNodeContents(cv); const s2 = getSelection(); s2.removeAllRanges(); s2.addRange(r); } };
    cod.append(cv, cpb);
    ris.append(sr, el("p", "memuted", L("Serve solo se dimentichi il PIN. Non darlo a nessuno: chi lo ha usa i tuoi punti.", "Only needed if you forget your PIN. Keep it private: whoever has it can spend your points.")), cod);
    kids.push(ris);
    corpo.replaceChildren(...kids);
  }

  const INTERVALLO_PRESENZA = 30000;
  const giornoRoma = new Intl.DateTimeFormat("sv", { timeZone: "Europe/Rome", dateStyle: "short" });
  let timerPresenza;
  function avviaPresenza() {
    clearInterval(timerPresenza);
    if (document.hidden || !navigator.onLine) return;
    let ultimo = Date.now();
    timerPresenza = setInterval(async () => {
      const ora = Date.now(), trascorso = ora - ultimo;
      ultimo = ora;
      const presenza = U.io?.presenza;
      if (document.hidden || !navigator.onLine || U.stato !== "profilo" || !presenza || trascorso > 45000) return;
      if (presenza.guadagnati >= presenza.max && presenza.giorno === giornoRoma.format(ora)) return;
      const profilo = id;
      const r = await api("presenza", { id: profilo });
      if (r?.premio) {
        if (inVolo) await inVolo;
        if (profilo === id) load();
      }
    }, INTERVALLO_PRESENZA);
  }

  function avvia() {
    creaBadge();
    ritornoGoogle();
    load();
    setInterval(() => { if (!document.hidden) load(); }, 5 * 60 * 1000);
    avviaPresenza();
    document.addEventListener("visibilitychange", () => { avviaPresenza(); if (!document.hidden) load(); });
    window.addEventListener("online", () => { avviaPresenza(); load(); });
    window.addEventListener("offline", avviaPresenza);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", avvia); else avvia();
})();
