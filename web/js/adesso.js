// Notifiche del mondo live e azioni in corso. I mirini sul globo restano visibili anche a pannello chiuso.
(function () {
  "use strict";
  const ICO = (n) => (window.GD_ICO ? window.GD_ICO.el(n) : document.createTextNode(""));
  const GD = window.GD, G = GD.game;
  let LANG = "it";
  try { LANG = localStorage.getItem("alea.lang") || ""; } catch (e) { /* niente */ }
  if (LANG !== "it" && LANG !== "en") LANG = /^it\b/i.test(navigator.language || "") ? "it" : "en";
  const EN = LANG === "en";
  const L = (it, en) => (EN ? en : it);
  const nomeT = (id) => {
    const visibile = window.GD.map.idVisibile(id), n = G.origName ? G.origName(visibile) : visibile;
    return EN && window.GD_EN ? window.GD_EN.nome(n) || n : n;
  };
  const nomeO = (o) => { const n = G.name(o); return EN && window.GD_EN ? window.GD_EN.t(n) || n : n; };
  let myId = null;
  try { myId = localStorage.getItem("alea.id"); } catch (e) { /* niente */ }

  let ultimo = null, sospeso = false, dati = null, box = null, lista = null, msg = null, attivo = false, viaggi = [], prossimo = null, epId = null, piani = [], acc = null, escalation = [];
  const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; };

  async function api(path, body) {
    try {
      const r = await fetch("api/" + path, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), credentials: "omit" } : { cache: "no-store", credentials: "omit" });
      const j = await r.json().catch(() => null);
      return r.ok ? j : { errore: (j && j.errore) || "errore " + r.status, codice: j?.codice, stato: r.status };
    } catch (e) { return null; }
  }

  let linguetta, badge, vuoto;
  const notizieRecenti = new Map();
  const CHIAVE_AVVISI = "alea.adesso.nascoste";
  let profiloAvvisi, nascosti = new Set(), gesto;
  function caricaNascosti() {
    const profilo = window.AM_UTENTE?.id || myId || "ospite";
    if (profilo === profiloAvvisi) return;
    profiloAvvisi = profilo;
    nascosti = new Set();
    try {
      const salvati = JSON.parse(localStorage.getItem(CHIAVE_AVVISI + "." + profilo));
      if (Array.isArray(salvati)) nascosti = new Set(salvati.filter((x) => typeof x === "string"));
    } catch (e) { /* memoria del browser non disponibile */ }
  }

  function chiudiAvviso(li) {
    caricaNascosti();
    const id = li.dataset.avviso;
    nascosti.add(id);
    if (nascosti.size > 240) nascosti.delete(nascosti.values().next().value);
    try { localStorage.setItem(CHIAVE_AVVISI + "." + profiloAvvisi, JSON.stringify([...nascosti])); } catch (e) { /* memoria del browser non disponibile */ }
    const focus = li.contains(document.activeElement);
    const prossimo = li.nextElementSibling || li.previousElementSibling;
    li.remove();
    aggiornaConteggio();
    if (!lista.children.length) {
      msg.textContent = "";
      chiudiPannello();
    } else if (focus) {
      prossimo.querySelector(".adesso-x").focus({ preventScroll: true });
    }
  }

  function aggiornaConteggio() {
    const n = lista.children.length;
    badge.textContent = n > 99 ? "99+" : String(n);
    badge.hidden = n === 0;
    vuoto.hidden = n !== 0;
    linguetta.setAttribute("aria-label", n ? L(`Notifiche (${n})`, `Notifications (${n})`) : L("Notifiche", "Notifications"));
  }

  function chiudiPannello() {
    if (!box?.open) return;
    box.close();
    linguetta.setAttribute("aria-expanded", "false");
  }

  function aggiungiAvviso(li, id) {
    if (nascosti.has(id)) return;
    li.dataset.avviso = id;
    const x = el("button", "adesso-x", "×");
    x.type = "button";
    x.setAttribute("aria-label", L("Chiudi notifica", "Dismiss notification"));
    x.onclick = () => chiudiAvviso(li);
    li.append(x);
    lista.append(li);
  }

  function crea() {
    const titolo = L("Notifiche", "Notifications");
    linguetta = el("button"); linguetta.id = "bAdesso"; linguetta.type = "button"; linguetta.hidden = true;
    linguetta.setAttribute("aria-controls", "adesso");
    linguetta.setAttribute("aria-haspopup", "dialog");
    linguetta.setAttribute("aria-expanded", "false");
    badge = el("span", "adesso-numero");
    badge.setAttribute("aria-hidden", "true");
    linguetta.append(ICO("elenco"), el("span", "adesso-etichetta", titolo), badge);
    linguetta.onclick = () => {
      disegna();
      if (linguetta.hidden || box.open) return;
      box.showModal();
      linguetta.setAttribute("aria-expanded", "true");
      tic();
    };

    box = el("dialog"); box.id = "adesso"; box.setAttribute("aria-labelledby", "titoloAdesso");
    const contenuto = el("div", "adesso-contenuto");
    const testata = el("header"), h = el("h2", null, titolo); h.id = "titoloAdesso";
    const chiudi = tastoVolo("×", chiudiPannello, "adesso-chiudi");
    chiudi.setAttribute("aria-label", L("Chiudi pannello", "Close panel"));
    chiudi.autofocus = true;
    testata.append(h, chiudi);
    const notizie = tastoVolo(L("Apri notizie", "Open news"), () => {
      chiudiPannello();
      document.getElementById("bCu")?.click();
    }, "adesso-notizie");
    notizie.prepend(ICO("giornale"));
    vuoto = el("p", "adesso-vuoto", L("Nessuna notifica.", "No notifications."));
    lista = el("ul"); msg = el("div", "msg");
    msg.setAttribute("role", "status");
    contenuto.append(testata, notizie, vuoto, lista, msg);
    box.append(contenuto);
    box.addEventListener("close", () => {
      if (!box.open) linguetta.setAttribute("aria-expanded", "false");
    });
    box.addEventListener("click", (e) => { if (e.target === box) chiudiPannello(); });
    document.body.append(linguetta, box);

    lista.addEventListener("pointerdown", (e) => {
      if (gesto || e.button !== 0 || e.target.closest("button, a, select, input")) return;
      const li = e.target.closest("li[data-avviso]");
      if (!li) return;
      gesto = { li, x: e.clientX, y: e.clientY, id: e.pointerId, trascina: false };
    });
    lista.addEventListener("pointermove", (e) => {
      if (!gesto || gesto.id !== e.pointerId) return;
      const dx = e.clientX - gesto.x, dy = Math.abs(e.clientY - gesto.y);
      if (!gesto.trascina && (dx > 12 || (dy > 12 && dy >= Math.abs(dx)))) { gesto = null; return; }
      if (!gesto.trascina && dx < -10 && Math.abs(dx) > dy) {
        gesto.trascina = true;
        gesto.li.classList.add("trascina");
        lista.setPointerCapture(e.pointerId);
      }
      if (gesto.trascina) gesto.li.style.translate = Math.min(0, dx) + "px";
    });
    const termina = (e) => {
      if (!gesto || gesto.id !== e.pointerId) return;
      const { li, x, trascina } = gesto;
      gesto = null;
      if (trascina && e.type === "pointerup" && x - e.clientX >= 55) chiudiAvviso(li);
      else { li.classList.remove("trascina"); li.style.translate = ""; }
    };
    lista.addEventListener("pointerup", termina);
    lista.addEventListener("pointercancel", termina);
    lista.addEventListener("lostpointercapture", (e) => { if (e.target === lista) termina(e); });
    lista.addEventListener("pointerleave", () => { if (gesto && !gesto.trascina) gesto = null; });
  }

  const due = (n) => String(n).padStart(2, "0");
  function conta(q) {
    const s = Math.max(0, Math.round((new Date(q) - Date.now()) / 1000));
    if (s <= 0) return L("in arrivo", "any moment"); // scaduto ma il turno non è ancora arrivato (Andrea 23/11: "tutto a zero")
    return s >= 3600 ? `${Math.floor(s / 3600)}:${due(Math.floor((s % 3600) / 60))}:${due(s % 60)}` : `${due(Math.floor(s / 60))}:${due(s % 60)}`;
  }
  function prossimoAggiornamento() {
    const previsto = Date.parse(prossimo);
    if (!Number.isFinite(previsto) || previsto <= Date.now()) return L("al prossimo aggiornamento del mondo", "at the next world update");
    const ora = new Date(previsto).toLocaleTimeString(EN ? "en" : "it", { hour: "numeric", minute: "2-digit" });
    return L(`all’aggiornamento del mondo previsto alle ${ora}`, `at the world update scheduled for ${ora}`);
  }

  function disegna() {
    if (!box || gesto) return;
    caricaNascosti();
    const volo = voliAdesso(), emergenza = voliNucleari().length > 0;
    linguetta.classList.toggle("contraerea-live", emergenza);
    linguetta.querySelector(".adesso-etichetta").textContent = emergenza ?
      L("Contraerea nucleare", "Nuclear air defence") : L("Notifiche", "Notifications");
    linguetta.hidden = (!attivo && !sospeso) || !!window.GD_SITO?.libera();
    if (linguetta.hidden) { chiudiPannello(); return; }
    const corrente = document.activeElement?.closest("#adesso li");
    const indice = corrente ? [...corrente.querySelectorAll("button, select")].indexOf(document.activeElement) : -1;
    lista.replaceChildren();
    if (sospeso || window.AM_UTENTE?.stato === "disservizio") {
      const li = el("li", "esito", L("Le azioni live sono momentaneamente sospese. ", "Live actions are temporarily unavailable. "));
      li.append(tastoVolo(L("Riprova", "Retry"), async () => { await window.AM_UTENTE.load(); aggiorna(); }, "dif"));
      aggiungiAvviso(li, "disservizio:" + (epId || "rete"));
      aggiornaConteggio();
      return;
    }
    esitoPersonale();
    for (const [id, n] of [...notizieRecenti].reverse()) {
      const li = el("li", "adesso-notizia");
      li.append(el("b", null, n.titolo), el("div", null, n.testo));
      if (n.ids.length) {
        const azioni = el("div", "bt");
        azioni.append(tastoVolo(L("Mostra sul globo", "Show on the globe"), () => {
          chiudiPannello();
          window.GD_SITO?.inquadra(n.ids);
        }, "dif"));
        li.append(azioni);
      }
      aggiungiAvviso(li, id);
    }
    crisiAperte();
    mostraProposte();
    if (!ultimo?.diretta?.classica) { missioneDifesa(); pronostico(); }
    // Andrea 23/11 ("a cosa mi serve la questione dei turni?"): il turno resta dietro le quinte, l'acceleratore non si mostra
    pianiDaFinanziare();
    // voli presidenziali trapelati (Andrea 23/11): si seguono sul globo e si può organizzare un attentato
    const ora = Date.now();
    for (const v of viaggi) {
      if (ora > new Date(v.arriva).getTime()) continue;
      const li = el("li", "leak"), r = el("div", "riga"), parte = new Date(v.parte).getTime() > ora;
      r.append((() => { const t = el("b"); t.append(ICO("occhio"), (v.scopo === "deviazione" ? L("Volo deviato", "Diverted flight") : L("Fuga di notizie", "Leak"))); return t; })(), document.createTextNode(` · ${v.capo || L("il presidente", "the president")} (${nomeO(v.o)}): ${nomeT(v.da)} → ${nomeT(v.a)}`));
      const cd = el("span", "cd", conta(parte ? v.parte : v.arriva)); cd.dataset.q = parte ? v.parte : v.arriva; cd.title = parte ? L("al decollo", "to take-off") : L("all'atterraggio", "to landing");
      r.append(cd);
      const bt = el("div", "bt");
      const seg = tastoVolo(L("Apri volo", "Open flight"), () => apriVolo(v), "dif");
      seg.prepend(ICO("occhio"));
      bt.append(seg);
      li.append(r, bt);
      aggiungiAvviso(li, "volo:" + window.GD_INTERVENTI.idVolo(v));
    }
    for (const x of volo) {
      const li = el("li", "male"), r = el("div", "riga"), o = G.state?.owner[x.a];
      r.append((() => { const t = el("b"); t.append(ICO(x.tipo === "nucleare" ? "nucleare" : x.tipo === "attentato" ? "teschio" : "missile"), x.nome); return t; })(), document.createTextNode((x.da && G.state?.owner[x.da] != null ? ` · ${nomeO(G.state.owner[x.da])}` : "") + ` → ${nomeT(x.a)}` + (o != null ? ` (${nomeO(o)})` : "")));
      const cd = el("span", "cd", x.quando ? conta(x.quando) : "—"); cd.dataset.q = x.quando || "";
      r.append(cd);
      if (x.aereo) {
        const bt = el("div", "bt");
        const segui = tastoVolo(L("Segui l’aereo", "Follow aircraft"), () => seguiLancio(x), "att");
        const difendi = tastoVolo(L("Contraerea nucleare", "Nuclear air defence") + " · " + window.GD_INTERVENTI.CONTRAEREA,
          () => compraContraerea(x), "dif");
        difendi.prepend(ICO("scudo"));
        window.AM_AZIONI?.applicaAttesa(difendi, "contraerea");
        bt.append(segui, difendi);
        li.append(r, bt);
        aggiungiAvviso(li, "in-corso:" + idLancio(x));
        continue;
      }
      const tot = x.att + x.dif, bar = el("div", "bar"), i = el("i");
      i.style.width = `${Math.round((x.att / Math.max(1, tot)) * 100)}%`; bar.append(i);
      bar.title = L(`Attacco ${x.att} · Difesa ${x.dif}: probabilità di colpire ${Math.round((x.att / Math.max(1, tot)) * 100)}%`, `Attack ${x.att} · Defence ${x.dif}: chance to hit ${Math.round((x.att / Math.max(1, tot)) * 100)}%`);
      const bt = el("div", "bt");
      const d = el("button", "dif"); d.append(ICO("scudo"), L(`Difendi +10 (${x.dif})`, `Defend +10 (${x.dif})`)); d.type = "button"; d.onclick = () => rinforza(x.n, "dif", !!x.rapido);
      const a = el("button", "att"); a.append(ICO("spade"), L(`Rinforza +10 (${x.att})`, `Reinforce +10 (${x.att})`)); a.type = "button"; a.onclick = () => rinforza(x.n, "att", !!x.rapido);
      bt.append(d, a);
      li.append(r, bar, bt);
      aggiungiAvviso(li, "in-corso:" + idLancio(x));
    }
    const es = (dati && dati.esiti) || [];
    for (const x of (lanciRapidi?.lanci || []).filter((x) => x.aereo && esitoLancio(x)).slice(0, 3)) {
      const colpito = x.esito === "colpito";
      const li = el("li", "esito", colpito ?
        L(`Impatto nucleare su ${nomeT(x.a)}`, `Nuclear impact on ${nomeT(x.a)}`) :
        L(`Aereo abbattuto prima di raggiungere ${nomeT(x.a)}`, `Aircraft shot down before reaching ${nomeT(x.a)}`));
      aggiungiAvviso(li, "esito:" + idLancio(x));
    }
    if (!volo.length && es.length) {
      const x = es[0], li = el("li", "esito");
      if (x.tipo === "attentato") li.textContent = x.esito === "colpito" ? L(`Ultimo attentato (${x.nome}) sul volo verso ${nomeT(x.a)}: riuscito`, `Last assassination attempt (${x.nome}) on the flight to ${nomeT(x.a)}: succeeded`) : L(`Ultimo attentato (${x.nome}) sul volo verso ${nomeT(x.a)}: sventato dalla scorta`, `Last assassination attempt (${x.nome}) on the flight to ${nomeT(x.a)}: foiled by the escort`);
      else if (x.tipo === "nucleare") li.textContent = L(`Ultima testata (${x.nome}) su ${nomeT(x.a)}: ${{ colpito: "colpito", intercettato: "intercettata", rifiutato: "il leader si è rifiutato di lanciare", fermo: "nessuno poteva lanciarla" }[x.esito] || x.esito}`, `Last warhead (${x.nome}) on ${nomeT(x.a)}: ${{ colpito: "hit", intercettato: "intercepted", rifiutato: "the leader refused to launch", fermo: "nobody could launch it" }[x.esito] || x.esito}`);
      else li.textContent = x.esito === "colpito" ? L(`Ultimo impatto: il missile di ${x.nome} ha colpito ${nomeT(x.a)}`, `Last impact: ${x.nome}'s missile hit ${nomeT(x.a)}`) : L(`Ultimo missile: ${x.nome} su ${nomeT(x.a)}, intercettato`, `Last missile: ${x.nome} on ${nomeT(x.a)}, intercepted`);
      aggiungiAvviso(li, "cronaca:" + idLancio(x) + ":" + x.esito);
    }
    aggiornaConteggio();
    if (corrente && indice >= 0) {
      const ricreata = [...lista.children].find((li) => li.dataset.avviso === corrente.dataset.avviso);
      (ricreata?.querySelectorAll("button, select")[indice] || box.querySelector(".adesso-chiudi")).focus({ preventScroll: true });
    }
    if (window.GD_SIMBOLI && window.GD_SIMBOLI.setMirini) window.GD_SIMBOLI.setMirini(volo.map((x) => ({ a: x.a, quando: x.quando })));
  }
  // ---------- pronostico live (Andrea 23/11): chi guadagna più territori nel prossimo turno ----------
  // Una riga compatta: 5 bandiere (i più grandi); scelto, resta solo la scelta col conto alla rovescia. Esito dal server
  // (functions/api: 100 punti se giusto + bonus serie, 25 se cresciuto) appena esce il turno.
  async function confermaSpesa(titolo, costo, azione) {
    const U = window.AM_UTENTE;
    if (!U.pronto()) { U.richiedi(() => confermaSpesa(titolo, costo, azione)); return; }
    const testo = L(`Costo: ${costo} punti.`, `Cost: ${costo} points.`);
    if (await U.conferma(titolo, testo, L("Conferma", "Confirm"))) await azione();
  }

  const NOMI_IMPATTI = { missile: L("Missile", "Missile"), attentato: L("Attentato", "Attempt"), nucleare: L("Testata", "Warhead") };
  const ESITI_PERSONALI = {
    eseguito: L("applicata", "resolved"), scartato: L("rimborsata", "refunded"),
    colpito: L("bersaglio colpito", "target hit"), intercettato: L("intercettato", "intercepted"),
    fermo: L("lancio annullato", "launch cancelled"), rifiutato: L("intervento rifiutato", "action refused"),
  };

  const STATI_INVITO = {
    attesa: L("In attesa del prossimo scontro", "Pending until the next battle"), si: L("Ha accettato", "Accepted"), no: L("Ha rifiutato", "Declined"),
  };
  let proposte = [], proponenti = new Set(), sequenzaReplay = 0;
  const orarioAzione = (v) => typeof v === "number" ? v : Date.parse(v);
  const esitoLancio = (x) => [x.esito, x.stato].find((e) => ["colpito", "intercettato"].includes(e));
  const idLancio = (x) => (x.rapido ? "lancio-breve:" : "lancio:") + x.n;
  const TERRITORIO = (id) => G.state?.owner[id] != null;
  const TITOLI_DIP = {
    alleanza: L("Proposta di alleanza", "Alliance proposal"), interrompi: L("Alleanza interrotta", "Alliance ended"),
    coalizione: L("Coalizione", "Coalition"), patto: L("Patto difensivo", "Defence pact"), unione: L("Unione", "Union"),
  };

  function aggiornaInviti() {
    const da = new Map();
    for (const p of proposte) {
      if (p.da == null || ["unione", "interrompi"].includes(p.tipo) || p.stato === "fallita") continue;
      if (!da.has(p.da)) da.set(p.da, new Map());
      for (const x of p.invitati) if (!da.get(p.da).has(x.o)) da.get(p.da).set(x.o, x);
    }
    for (const o of proponenti) if (!da.has(o)) window.GD_FX?.inviti(o, []);
    for (const [o, inv] of da) window.GD_FX?.inviti(o, [...inv.values()]);
    proponenti = new Set(da.keys());
  }

  function rivediProposta(p) {
    const fx = window.GD_FX;
    if (!fx || p.da == null) return;
    chiudiPannello();
    if (p.tipo === "unione" && p.stato === "partita") {
      const membri = [p.da, ...p.invitati.filter((i) => i.stato === "si").map((i) => i.o)];
      const nuovo = Object.entries(G.state?.nations || {}).find(([o, n]) => G.ownedBy(o).length &&
        membri.every((m) => (n.parts || []).some(({ o: a }) => a === m)));
      if (nuovo) {
        const [o] = nuovo;
        fx.vista(o);
        fx.unione({ membri, nome: G.name(o), bandiera: G.flagSrc(o) });
        return;
      }
    }
    fx.vista(p.da);
    fx.inviti(p.da, p.invitati);
    setTimeout(aggiornaInviti, 4500);
  }

  const MOTIVI_INVITO = {
    "Paese indisponibile": "Country unavailable",
    "Guerra con il proponente": "At war with the proposer",
    "Governi incompatibili": "Incompatible governments",
    "Il confine è cambiato": "The border has changed",
    "Nemici in comune": "Common enemies",
    "Interessi compatibili": "Shared interests",
    "Il governo preferisce restare fuori": "The government prefers to stay out",
  };
  function testoInvito(i) {
    const motivo = i.motivo && (EN ? MOTIVI_INVITO[i.motivo] || window.GD_EN?.t(i.motivo) || i.motivo : i.motivo);
    return [nomeO(i.o), STATI_INVITO[i.stato] || STATI_INVITO.attesa, motivo].filter(Boolean).join(" · ");
  }

  function righeInviti(p) {
    const blocco = el("div", "aginviti");
    for (const i of p.invitati) blocco.append(el("div", "esito", testoInvito(i)));
    return blocco;
  }

  function avvisaAlleanze(lista, id) {
    if (!id) return;
    const chiave = "alea.alleanze.avvisi." + id;
    const precedenti = new Set();
    try { for (const n of JSON.parse(localStorage.getItem(chiave) || "[]")) precedenti.add(n); } catch (e) { /* memoria indisponibile */ }
    for (const p of lista) {
      if (p.tipo === "interrompi" && !precedenti.has(p.n)) {
        window.AM_UTENTE?.toast(TITOLI_DIP.interrompi + " · " + nomeO(p.da) + " / " + nomeO(p.invitati[0].o), "stretta");
      } else if (p.tipo === "alleanza" && p.stato !== "attesa" && !precedenti.has(p.n)) {
        for (const i of p.invitati) window.AM_UTENTE?.toast(testoInvito(i), "stretta");
      }
      if (p.stato !== "attesa") precedenti.add(p.n);
    }
    try { localStorage.setItem(chiave, JSON.stringify([...precedenti].slice(-50))); } catch (e) { /* memoria indisponibile */ }
  }

  function mostraProposte() {
    for (const p of proposte.slice(0, 4)) {
      const li = el("li", "piano dipl"), riga = el("div", "riga");
      const stato = p.stato === "partita" ? L("Partita", "Formed") : p.stato === "fallita" ? L("Rifiutata", "Declined") : L("Inviti in attesa", "Invites pending");
      riga.append(el("b", null, TITOLI_DIP[p.tipo]), document.createTextNode(` · ${nomeO(p.da)} · ${stato}`));
      li.append(riga);
      if (p.tipo === "interrompi") {
        li.append(el("div", "esito", nomeO(p.invitati[0].o)));
        aggiungiAvviso(li, `proposta:${p.n}:${p.stato}`);
        continue;
      }
      li.append(righeInviti(p));
      const b = tastoVolo(L("Rivedi sul globo", "Replay on the globe"), () => rivediProposta(p), "dif");
      li.append(b); aggiungiAvviso(li, `proposta:${p.n}:${p.stato}`);
    }
  }

  function rivediAzione(x) {
    const fx = window.GD_FX, esito = esitoLancio(x);
    if (!fx) return;
    chiudiPannello();
    const destinazione = x.a && (G.state?.owner[x.a] ?? x.a);
    if (esito && ["missile", "nucleare"].includes(x.tipo)) {
      fx.vista(destinazione);
      if (!x.da) { fx.lancio(null, x.a, x.tipo, esito === "colpito"); return; }
      const id = "replay:" + (++sequenzaReplay), parte = Date.now(), durata = esito === "intercettato" ? 1600 : 2200;
      fx.lancio({ id, da: x.da, a: x.a, parte, arriva: parte + 2200, tipo: x.tipo, aereo: x.aereo });
      setTimeout(() => fx.esitoLancio(id, esito), durata);
      return;
    }
    if (x.tipo === "deviazione" && x.volo && x.b && x.stato === "eseguito") {
      fx.vista(G.state.owner[x.b] ?? x.b);
      fx.deviaVolo(x.volo, x.b);
      return;
    }
    if (x.tipo === "scudo" && destinazione != null && x.stato === "eseguito" && G.state.scudo?.[destinazione] >= G.state.round) {
      fx.scudo(destinazione, true);
    }
    if (x.tipo === "sostegno" && TERRITORIO(x.a) && TERRITORIO(x.b)) fx.sostegno(x.a, x.b, "a");
    if (TERRITORIO(x.a)) window.GD_SITO?.inquadra([x.da, x.a, x.b, x.c].filter(TERRITORIO));
    else if (destinazione != null) fx.vista(destinazione);
  }

  function seguiLancio(x) {
    const fx = window.GD_FX, centri = window.GD_CENTRI || {};
    if (!fx) return;
    if (x.aereo) {
      const id = idLancio({ ...x, rapido: true });
      fx.lancio({ ...x, id });
      fx.seguiAereo?.(id);
      return;
    }
    const parte = orarioAzione(x.parte), arriva = orarioAzione(x.arriva ?? x.quando);
    if (centri[x.da] && centri[x.a] && arriva > parte && window.d3) {
      const f = Math.max(0, Math.min(1, (Date.now() - parte) / (arriva - parte)));
      const [lon, lat] = window.d3.geoInterpolate(centri[x.da], centri[x.a])(f);
      fx.vista({ lat, lon });
    } else fx.vista(G.state?.owner[x.a] ?? x.a);
  }


  let lanciRapidi = null, richiestaLanci = null, scadenzaLancio, scudiRapidi = new Set(), ultimiEsitiRapidi = new Set();
  const voliAdesso = () => [...(dati?.volo || []), ...(lanciRapidi?.lanci || []).filter((x) => x.stato === "in volo")];

  const voliNucleari = (o) => voliAdesso().filter((x) => x.aereo && x.arriva > Date.now() &&
    (o == null || G.state?.owner[x.a] === o));
  function apriContraerea(o) {
    const voli = voliNucleari(o);
    if (voli.length === 1) { compraContraerea(voli[0]); return; }
    if (voli.length) linguetta?.click();
  }
  async function compraContraerea(x) {
    const u = window.AM_UTENTE;
    if (!u?.pronto()) { u?.richiedi(() => compraContraerea(x)); return; }
    const costo = window.GD_INTERVENTI.CONTRAEREA;
    const titolo = L("Contraerea nucleare", "Nuclear air defence");
    const testo = L(`Abbatti l’aereo diretto su ${nomeT(x.a)}. Costo ${costo} monete.`,
      `Shoot down the aircraft heading to ${nomeT(x.a)}. Costs ${costo} coins.`);
    if (!await u.conferma(titolo, testo, L("Abbatti l’aereo", "Shoot down aircraft"))) return;
    const r = await u.api("lanci/contraerea", { id: u.id, n: x.n });
    if (r?.ok) {
      chiudiPannello();
      window.GD_SITO?.closeScheda?.();
      seguiLancio(x);
      u.toast(L("Contraerea attivata.", "Air defence deployed."), "scudo");
      u.load();
    } else u.toast(L("Volo concluso o monete insufficienti.", "Flight ended or insufficient coins."), "scudo");
    aggiornaLanciRapidi();
  }

  function aggiornaLanciRapidi() {
    if (richiestaLanci) return richiestaLanci;
    const id = window.AM_UTENTE?.id || myId;
    richiestaLanci = api("lanci" + (id ? "?id=" + encodeURIComponent(id) : "")).then((r) => {
      if (!Array.isArray(r?.lanci)) return;
      const delta = Date.now() - r.ora, compensato = Number.isFinite(delta) ? delta : 0;
      lanciRapidi = { lanci: r.lanci.map((x) => ({
        ...x, rapido: true, quando: new Date(x.arriva + compensato).toISOString(), parte: x.parte + compensato,
        arriva: x.arriva + compensato, abbattuto: x.abbattuto && x.abbattuto + compensato,
        nome: x.aereo ? L("Aereo nucleare", "Nuclear aircraft") : NOMI_IMPATTI[x.tipo],
      })) };
      clearTimeout(scadenzaLancio);
      const prossimo = Math.min(...voliNucleari().map((x) => x.arriva));
      if (Number.isFinite(prossimo) && !document.hidden)
        scadenzaLancio = setTimeout(aggiornaLanciRapidi, Math.max(100, prossimo - Date.now() + 100));
      const attivi = new Set((r.scudi || []).map((s) => s.o));
      for (const o of scudiRapidi) if (!attivi.has(o)) window.GD_FX?.scudo(o, G.state?.scudo?.[o] >= G.state?.round);
      for (const o of attivi) window.GD_FX?.scudo(o, true);
      scudiRapidi = attivi;
      for (const x of lanciRapidi.lanci) {
        if (x.stato === "in volo" || x.aereo && Date.now() - (x.abbattuto || x.arriva) < 8000)
          window.GD_FX?.lancio({ id: idLancio(x), da: x.da, a: x.a, tipo: x.tipo, aereo: x.aereo,
            parte: x.parte, arriva: x.arriva });
        if (esitoLancio(x)) window.GD_FX?.esitoLancio(idLancio(x), esitoLancio(x), x.abbattuto);
        if (x.aereo && x.esito === "colpito" && !x.applicato) window.GD_SITO?.aggiornaImpatto?.(x);
      }
      const miei = new Set(lanciRapidi.lanci.filter((x) => x.mio && x.stato !== "in volo").map((x) => x.n));
      if ([...miei].some((n) => !ultimiEsitiRapidi.has(n))) window.AM_UTENTE?.load();
      ultimiEsitiRapidi = miei;
      aggiornaPulsanteLancio();
      disegna();
    }).finally(() => { richiestaLanci = null; });
    return richiestaLanci;
  }

  function aggiornaPulsanteLancio() {
    const scontro = document.getElementById("fight");
    if (!scontro) return;
    const v = voliAdesso().find((x) => ["missile", "nucleare"].includes(x.tipo) &&
      orarioAzione(x.parte) <= Date.now() && orarioAzione(x.arriva ?? x.quando) > Date.now());
    let b = scontro.querySelector("#seguiLancioLive");
    if (!v || scontro.classList.contains("hidden")) { b?.remove(); return; }
    if (!b) {
      b = tastoVolo(L("Segui il lancio", "Follow the launch"), () => {}, "agmb");
      b.id = "seguiLancioLive";
      const r = scontro.querySelector("#frontiLive");
      if (r) r.after(b); else scontro.prepend(b);
    }
    b.onclick = () => seguiLancio(v);
  }

  function esitoPersonale() {
    const io = window.AM_UTENTE?.io;
    const risolti = [...(io?.interventi || []).filter((x) => x.stato !== "coda"),
      ...(io?.attacchi || io?.azioni || []).filter((x) => !["attivo", "in volo"].includes(x.stato) &&
        (!x.rapido || !lanciRapidi?.lanci.some((lancio) => lancio.mio && lancio.n === x.n))),
      ...(lanciRapidi?.lanci || []).filter((x) => x.mio && x.stato !== "in volo"),
      ...proposte.filter((x) => x.stato !== "attesa").map((x) => ({ ...x, a: x.da, proposta: true }))];
    const [x] = risolti.sort((a, b) => (orarioAzione(b.creato ?? b.parte) || 0) - (orarioAzione(a.creato ?? a.parte) || 0));
    if (!x) return;
    const chiave = ["personale", x.tipo, x.n, x.stato, x.creato ?? x.parte].join(":");
    const r = el("li", "esito"), bt = el("div", "bt");
    const azione = TITOLI_DIP[x.tipo] || NOMI_AZ[x.tipo] || NOMI_IMPATTI[x.tipo] || window.GD_INTERVENTI?.TIPI[x.tipo]?.[EN ? "en" : "it"] || x.tipo;
    const esito = x.proposta ? (x.stato === "partita" ? L("accordo avviato", "agreement formed") : L("proposta rifiutata", "proposal declined")) :
      x.esito ? (ESITI_PERSONALI[x.esito] || window.GD_SITO?.T(x.esito) || x.esito) : ESITI_PERSONALI[x.stato] || x.stato;
    r.append(el("b", null, L("La tua ultima azione", "Your last action")), document.createTextNode(` · ${azione} · ${nomeT(x.a)} · ${esito}`));
    bt.append(tastoVolo(L("Rivedi sul globo", "Replay on the globe"), () => x.proposta ? rivediProposta(x) : rivediAzione(x), "dif"),
      tastoVolo(L("Apri il diario", "Open log"), () => { chiudiPannello(); window.GD_SITO?.openPane("feedBox"); }, "dif"));
    r.append(bt); aggiungiAvviso(r, chiave);
  }

  function missioneDifesa() {
    const m = window.AM_UTENTE?.io?.adozione?.confine;
    if (!m) return;
    const r = el("li", "piano bene"), bt = el("div", "bt"), luogo = nomeT(m.a);
    r.append(el("b", null, L("Difendi il confine", "Defend the border")));
    if (m.stato === "da_fare") {
      const costo = window.GD_INTERVENTI.TIPI.sostegno.costo, premio = window.GD_INTERVENTI.PREMIO_CONFINE;
      r.append(document.createTextNode(L(` · Mantieni ${luogo} per due aggiornamenti del mondo. Premio ${premio} punti.`, ` · Hold ${luogo} for two world updates. Reward ${premio} points.`)));
      bt.append(tastoVolo(L(`Sostieni (${costo} punti)`, `Support (${costo} points)`), () => confermaSpesa(L(`Sostieni ${luogo}`, `Support ${luogo}`), costo, async () => {
        const x = await api("intervento", { id: myId, tipo: "sostegno", a: m.a, missione: true });
        avviso(x?.ok ? L("Missione in coda.", "Mission queued.") : x?.errore || L("Riprova tra poco.", "Try again shortly."));
        await window.AM_UTENTE.load();
      }), "att"));
    } else {
      const esiti = { coda: L("in coda", "queued"), eseguito: L("in corso", "in progress"), riuscita: L("riuscita", "succeeded"), fallita: L("fallita", "failed"), scartato: L("annullata", "cancelled") };
      r.append(document.createTextNode(` · ${luogo} · ${esiti[m.stato] || m.stato}`));
    }
    bt.append(tastoVolo(L("Vai sulla mappa", "Show on map"), () => { chiudiPannello(); window.GD_SITO?.inquadra([m.a]); }, "dif"));
    r.append(bt); aggiungiAvviso(r, `missione:${epId}:${m.a}:${m.stato}`);
  }

  let esitoVisto = null;
  function pronostico() {
    const U = window.AM_UTENTE, io = U && U.io;
    const candidati = window.GD_INTERVENTI?.candidatiPronostico(ultimo) || [];
    if (!candidati.length || !G.state) return;
    const li = el("li", "pron"), r = el("div", "riga");
    const x = io?.esito;
    if (x && esitoVisto !== x.ep + x.o) {
      const nm = EN && window.GD_EN ? window.GD_EN.nome(x.n) || x.n : x.n, gs = (x.crescita > 0 ? "+" : "") + x.crescita;
      const es = el("div", "pesito" + (x.giusto ? " ok" : ""));
      es.textContent = x.giusto ? L(`Indovinato! ${nm} è cresciuto di più tra i candidati (${gs}): +${x.punti} punti`, `Spot on! ${nm} grew the most among the candidates (${gs}): +${x.punti} points`)
        : x.punti ? L(`${nm} è cresciuto (${gs}) ma non è il primo: +${x.punti} punti`, `${nm} grew (${gs}) but not the most: +${x.punti} points`)
        : L(`${nm}: ${gs} territori, niente punti stavolta`, `${nm}: ${gs} territories, no points this time`);
      li.append(es);
      setTimeout(() => { esitoVisto = x.ep + x.o; }, 20000);
    }
    const scelta = io?.attesa && io.ep === epId ? io.attesa.o : null;
    const t = el("b"); t.append(ICO("coppa"), L("Pronostico", "Prediction")); r.append(t);
    if (scelta != null) {
      r.append(document.createTextNode(" · " + nomeO(scelta)));
      if (Number.isFinite(Date.parse(prossimo))) {
        const cd = el("span", "cd", conta(prossimo));
        cd.dataset.q = prossimo;
        r.append(document.createTextNode(L(" · Esito previsto ", " · Expected result ")), cd);
      } else r.append(document.createTextNode(L(" · Esito al prossimo aggiornamento", " · Result at the next update")));
      const cambia = el("button", "pcambia", L("cambia", "change")); cambia.type = "button"; cambia.onclick = () => { io.attesa = null; disegna(); };
      r.append(cambia);
      li.append(r); aggiungiAvviso(li, "pronostico:" + epId); return;
    }
    r.append(document.createTextNode(L(" · chi guadagna più territori prima del prossimo aggiornamento? +100", " · who gains the most territory before the next update? +100")));
    const bt = el("div", "pscelta");
    for (const q of candidati) {
      const label = EN && window.GD_EN ? window.GD_EN.nome(q.n) || q.n : q.n;
      const b = el("button"); b.type = "button"; b.title = label;
      const src = G.flagSrc ? G.flagSrc(q.o) : null;
      if (src) b.append(window.GD.flagView(src));
      b.append(el("span", null, label));
      const atteso = epId;
      b.onclick = () => U.richiedi(async () => {
        const res = await api("pronostico", { id: myId, o: q.o, n: G.name(q.o), ep: atteso });
        if (res && res.ok) { U.io.attesa = { o: q.o, n: G.name(q.o) }; U.io.ep = atteso; avviso(L(`Pronostico su ${nomeO(q.o)}: esito ${prossimoAggiornamento()}`, `Prediction on ${nomeO(q.o)}: result ${prossimoAggiornamento()}`)); }
        else avviso(L("Non riuscito: ", "Failed: ") + ((res && res.errore) || "rete"));
        disegna();
      });
      bt.append(b);
    }
    li.append(r, bt); aggiungiAvviso(li, "pronostico:" + epId);
  }
  // ---------- acceleratore del tempo (Andrea 23/11: "tramite monete velocizzo il tempo") ----------
  // Salvadanaio comune: 300 punti (anche da più spettatori) fanno partire subito il prossimo turno per tutti: missili,
  // piani, interventi e pronostici arrivano prima. Si riempie da qui; il server lo avvia appena può (functions/api).
  function accelera() {
    if (!acc || !acc.attivo) return;
    const li = el("li", "acc"), r = el("div", "riga");
    const t = el("b"); t.append(ICO("fulmine"), L("Accelera il tempo", "Speed up time")); r.append(t);
    const ora = Date.now(), daQ = acc.daQuando ? new Date(acc.daQuando).getTime() : 0;
    if (acc.stato === "avviato") { r.append(document.createTextNode(L(" · il prossimo turno sta partendo: un paio di minuti", " · the next turn is starting: a couple of minutes"))); li.append(r); lista.append(li); return; }
    r.append(document.createTextNode(acc.raccolti >= acc.costo ? L(" · pieno! parte appena possibile", " · full! starting as soon as possible") : L(` · ${acc.raccolti}/${acc.costo}: il prossimo turno parte subito, per tutti. Turno normale tra`, ` · ${acc.raccolti}/${acc.costo}: the next turn starts right away, for everyone. Normal turn in`)));
    if (acc.prossimo && acc.raccolti < acc.costo) { const cd = el("span", "cd", conta(acc.prossimo)); cd.dataset.q = acc.prossimo; r.append(cd); }
    const bar = el("div", "bar pbar"), i = el("i"); i.style.width = `${Math.round((acc.raccolti / Math.max(1, acc.costo)) * 100)}%`; bar.append(i);
    li.append(r, bar);
    if (acc.raccolti < acc.costo) {
      const bt = el("div", "bt"), manca = acc.costo - acc.raccolti;
      for (const v of [50, manca]) {
        if (v <= 0 || (v === 50 && manca <= 50)) continue;
        const b = el("button", v === manca ? "att" : "dif"); b.type = "button"; b.append(ICO("fulmine"), v === manca ? L(`Riempi (${manca})`, `Fill (${manca})`) : "+50");
        b.onclick = () => confermaSpesa(L("Accelera il tempo", "Speed up time"), v, async () => {
          const res = await api("accelera", { id: myId, punti: v });
          if (res && res.ok && window.AM_UTENTE) window.AM_UTENTE.load();
          avviso(res && res.ok ? (res.acc && res.acc.stato === "avviato" ? L("Il tempo accelera: il prossimo turno parte ora!", "Time speeds up: the next turn starts now!") : res.acc && res.acc.raccolti >= res.acc.costo ? L("Salvadanaio pieno: il turno parte appena possibile.", "Pot full: the turn starts as soon as possible.") : L(`Messi ${res.messi} punti.`, `${res.messi} points added.`)) : L("Non riuscito: ", "Failed: ") + ((res && res.errore) || "rete"));
          aggiorna();
        });
        bt.append(b);
      }
      li.append(bt);
    }
    if (daQ > ora && acc.raccolti >= acc.costo) li.append(el("div", "esito", L("Si può accelerare tra poco: un turno alla volta", "It can speed up shortly: one turn at a time")));
    lista.append(li);
  }
  // piani coordinati da finanziare (23/11): barra dei punti raccolti e pulsanti per metterne
  const NOMI_AZ = { sostegno: L("sostegno", "support"), ricostruzione: L("ricostruzione", "reconstruction"), scudo: L("scudo", "shield"), ispettori: L("ispettori", "inspectors"), crisi: L("disordini", "unrest"), epidemia: L("epidemia", "epidemic"), golpe: L("golpe", "coup"), guerracivile: L("guerra civile", "civil war"), blocco: L("blocco", "blockade") };
  function pianiDaFinanziare() {
    for (const p of piani) {
      const o = G.state && G.state.owner[p.a];
      if (o == null) continue;
      const fav = ["sostegno", "ricostruzione", "scudo", "ispettori"].includes(p.tipi[0]);
      const li = el("li", "piano affari"), r = el("div", "riga");
      const t = el("b"); t.append(ICO("stretta"), p.nome); r.append(t);
      r.append(document.createTextNode(L(` · piano ${fav ? "a favore" : "contro"} ${nomeO(o)}: ${p.tipi.map((k) => NOMI_AZ[k] || k).join(", ")}`, ` · plan ${fav ? "for" : "against"} ${nomeO(o)}: ${p.tipi.map((k) => NOMI_AZ[k] || k).join(", ")}`)));
      if (p.stato === "aperto" && p.scade) { const cd = el("span", "cd", conta(p.scade)); cd.dataset.q = p.scade; cd.title = L("scade", "expires"); r.append(cd); }
      const bar = el("div", "bar pbar"), i = el("i"); i.style.width = `${Math.round((p.raccolti / Math.max(1, p.costo)) * 100)}%`; bar.append(i);
      bar.title = L(`${p.raccolti} di ${p.costo} punti · ${p.chi} spettatori`, `${p.raccolti} of ${p.costo} points · ${p.chi} viewers`);
      li.append(r, bar);
      if (p.stato === "aperto") {
        const bt = el("div", "bt"), manca = p.costo - p.raccolti;
        for (const v of [50, 200, manca]) {
          if (v <= 0 || (v === manca && manca <= 200)) continue;
          const b = el("button", "dif"); b.type = "button"; b.append(ICO("stretta"), v === manca ? L(`Completa (${manca})`, `Complete (${manca})`) : `+${v}`);
          b.onclick = () => confermaSpesa(p.nome, v, async () => {
            const res = await api("quota", { id: myId, n: p.n, punti: v });
            if (res && res.ok && window.AM_UTENTE) window.AM_UTENTE.load();
            avviso(res && res.ok ? (res.partito ? L(`Piano completato. Parte ${prossimoAggiornamento()}.`, `Plan complete. It starts ${prossimoAggiornamento()}.`) : L(`Messi ${res.messi} punti nel piano.`, `${res.messi} points added to the plan.`)) : L("Non riuscito: ", "Failed: ") + ((res && res.errore) || "rete"));
            aggiorna();
          });
          bt.append(b);
        }
        if (manca > 0 && manca <= 200) { const b = el("button", "att"); b.type = "button"; b.append(ICO("stretta"), L(`Completa (${manca})`, `Complete (${manca})`)); b.onclick = () => confermaSpesa(p.nome, manca, async () => { const res = await api("quota", { id: myId, n: p.n, punti: manca }); if (res && res.ok && window.AM_UTENTE) window.AM_UTENTE.load(); avviso(res && res.ok ? L(`Piano completato. Parte ${prossimoAggiornamento()}.`, `Plan complete. It starts ${prossimoAggiornamento()}.`) : L("Non riuscito: ", "Failed: ") + ((res && res.errore) || "rete")); aggiorna(); }); bt.append(b); }
        li.append(bt);
      } else li.append(el("div", "esito", L(`Finanziato. Parte ${prossimoAggiornamento()}.`, `Funded. It starts ${prossimoAggiornamento()}.`)));
      aggiungiAvviso(li, `piano:${p.n}:${p.stato}`);
    }
  }
  // Andrea 23/11: i due interventi usano le capitali delle potenze in crisi.
  function crisiAperte() {
    const stato = G.state;
    if (!stato || (window.GD_SITO && window.GD_SITO.libera())) return;
    const mio = stato.owner[window.GD_SITO?.paeseSeguito()];
    const riguarda = (c) => mio != null && [c.a, c.b].includes(mio);
    const crisi = [...(stato.crisi || [])].sort((a, b) => Number(riguarda(b)) - Number(riguarda(a)) || a.until - b.until);
    for (const c of crisi) {
      const turni = c.until - stato.round, a = G.capital(c.a), b = G.capital(c.b);
      if (turni <= 0 || !a || !b || stato.owner[a] !== c.a || stato.owner[b] !== c.b || G.rel(c.a, c.b)) continue;
      const li = el("li", "piano"), r = el("div", "riga"), titolo = el("b");
      const x = nomeO(c.a), y = nomeO(c.b);
      titolo.append(ICO("fuoco"), L(`Tensione tra ${x} e ${y}`, `Tension between ${x} and ${y}`));
      if (riguarda(c)) r.append(el("span", "esito", L("Riguarda il tuo paese", "Involves your country")));
      r.append(titolo, document.createTextNode(L(` · ${turni} ${turni === 1 ? "aggiornamento" : "aggiornamenti"} alla chiusura`, ` · ${turni} ${turni === 1 ? "update" : "updates"} until it closes`)));
      const bt = el("div", "bt");
      const azioni = [
        ["incidente", "att", "spade", L("Spingi alla guerra (45)", "Push for war (45)")],
        ["mediazione", "dif", "stretta", L("Calma le acque (35)", "Ease tensions (35)")],
      ];
      for (const [tipo, classe, icona, testo] of azioni) {
        const tasto = el("button", classe);
        tasto.type = "button";
        tasto.append(ICO(icona), testo);
        tasto.onclick = () => confermaSpesa(testo, window.GD_INTERVENTI.TIPI[tipo].costo, async () => {
          for (const t of bt.children) t.disabled = true;
          const id = window.AM_UTENTE ? window.AM_UTENTE.id : myId;
          const res = await api("intervento", { id, tipo, a, b });
          if (res && res.ok && window.AM_UTENTE) await window.AM_UTENTE.load();
          if (!res || !res.ok) for (const t of bt.children) t.disabled = false;
          avviso(res && res.ok ? L("Intervento in coda.", "Intervention queued.") : L("Intervento non riuscito. ", "Intervention failed. ") + ((res && res.errore) || L("Rete non raggiungibile.", "Network unreachable.")));
        });
        bt.append(tasto);
      }
      const opzioni = escalation.filter((z) => (z.a === a && z.b === b) || (z.a === b && z.b === a));
      if (opzioni.length) {
        const allarga = tastoVolo(L("Allarga il conflitto", "Escalate the conflict"), () => scegliEscalation(opzioni), "att");
        allarga.prepend(ICO("spade")); bt.append(allarga);
      }
      li.append(r, bt);
      aggiungiAvviso(li, ["crisi", a, b, c.until].join(":"));
    }
  }
  // Andrea 23/11: mostra entrambe le dichiarazioni prima di spendere i punti.
  function scegliEscalation(opzioni) {
    const U = window.AM_UTENTE;
    if (!U.pronto()) { U.richiedi(() => scegliEscalation(opzioni)); return; }
    const T = window.GD_INTERVENTI.TIPI.escalation;
    const d = el("dialog", "scheda-azione"); d.id = "schedaEscalation";
    d.setAttribute("aria-labelledby", "titoloEscalation");
    const header = el("header"), titolo = el("h2", null, L("Allarga il conflitto", "Escalate the conflict"));
    titolo.id = "titoloEscalation";
    const chiudi = tastoVolo("×", () => d.close()); chiudi.setAttribute("aria-label", L("Chiudi", "Close"));
    header.append(titolo, chiudi);
    const scegli = el("select"), guerre = el("ul", "guerre-previste"), stato = el("p", "messaggio");
    stato.setAttribute("role", "status"); scegli.setAttribute("aria-label", L("Scegli lo schieramento", "Choose the sides"));
    const nome = (t) => nomeO(G.state.owner[t]);
    for (const [i, { a, b, c }] of opzioni.entries()) {
      const o = el("option", null, L(`${nome(a)} e ${nome(c)} contro ${nome(b)}`, `${nome(a)} and ${nome(c)} vs ${nome(b)}`));
      o.value = String(i); scegli.append(o);
    }
    const selezione = () => opzioni[Number(scegli.value)];
    const anteprima = () => {
      const { a, b, c } = selezione();
      guerre.replaceChildren(el("li", null, `${nome(a)} ↔ ${nome(b)}`), el("li", null, `${nome(c)} ↔ ${nome(b)}`));
      window.GD_GLOBO?.anteprimaFronti([[a, b], [c, b]]);
    };
    scegli.onchange = anteprima;
    const inquadra = tastoVolo(L("Inquadra sul globo", "Show on the globe"), () => {
      const { a, b, c } = selezione();
      window.GD_GLOBO?.verso([a, b, c], 650);
    });
    const conferma = tastoVolo(L(`Conferma (${T.costo} punti)`, `Confirm (${T.costo} points)`), async () => {
      conferma.disabled = true; scegli.disabled = true;
      const res = await api("intervento", { id: myId, tipo: "escalation", ...selezione() });
      if (res?.ok) {
        d.close();
        avviso(L(`Guerra a tre in coda. Esito ${prossimoAggiornamento()}.`, `Joint offensive queued. Outcome ${prossimoAggiornamento()}.`));
        window.AM_UTENTE?.load();
        return;
      }
      stato.textContent = {
        punti: L("Punti insufficienti.", "Not enough points."),
        coda: L("La coda è piena o contiene già un’escalation.", "The queue is full or already contains an escalation."),
        schieramento: L("Questo schieramento non è più disponibile.", "These sides are no longer available."),
      }[res?.codice] || L("Intervento non riuscito. Riprova.", "Intervention failed. Try again.");
      conferma.disabled = false; scegli.disabled = false;
    }, "principale");
    d.addEventListener("close", () => { window.GD_GLOBO?.anteprimaFronti([]); d.remove(); }, { once: true });
    const bottoni = el("div", "corpo"); bottoni.append(inquadra, conferma);
    d.append(header, scegli, el("p", "info", L("Se la crisi è ancora aperta al prossimo aggiornamento del mondo, scoppiano queste due guerre.", "If the crisis is still open at the next world update, these two wars begin.")), guerre, bottoni, stato);
    document.body.append(d); d.showModal(); anteprima();
  }

  // Andrea 23/11: stessa scheda dal globo e da Adesso, tre scelte ai dadi per volo.
  let schedaVolo = null;
  const tastoVolo = (testo, azione, stile) => {
    const b = el("button", stile, testo); b.type = "button"; b.onclick = azione; return b;
  };
  function apriVolo(v) {
    if (!attivo || window.GD_SITO?.libera() || !(Date.now() < Date.parse(v.arriva))) return false;
    chiudiPannello();
    schedaVolo?.close();
    const d = schedaVolo = el("dialog");
    d.id = "schedaVolo"; d.setAttribute("aria-labelledby", "titoloVolo");
    d.addEventListener("close", () => { d.remove(); if (schedaVolo === d) schedaVolo = null; }, { once: true });
    // Andrea 26/11: scheda più ordinata. Chi vola (bandiera, presidente, scopo), la rotta disegnata con la barra di
    // avanzamento, e le azioni come schede con costo ed effetto; l'attentato a parte, in rosso.
    const testata = el("header"), titolo = el("h2", null, L("Volo presidenziale", "Presidential flight"));
    titolo.id = "titoloVolo";
    const chiudi = tastoVolo("×", () => d.close()); chiudi.setAttribute("aria-label", L("Chiudi", "Close"));
    testata.append(titolo, chiudi);
    const scopi = { alleato: L("Vertice con un alleato", "Summit with an ally"), fronte: L("Visita al fronte", "Front visit"), deviazione: L("Tratta deviata", "Diverted route") };
    const chi = el("div", "vchi");
    const band = window.GD.flagView(G.flagSrc?.(v.o), "vflag");
    const chiTxt = el("div"); chiTxt.append(el("div", "vcapo", v.capo || nomeO(v.o)), el("div", "vpaese", `${nomeO(v.o)} · ${scopi[v.scopo] || L("Visita ufficiale", "Official visit")}`));
    chi.append(band, chiTxt);
    const rotta = el("div", "vrotta"), linea = el("div", "vlinea"), avanz = el("i"), aereo = el("span", "vaereo");
    aereo.append(ICO("rotta")); linea.append(avanz, aereo);
    rotta.append(el("span", "vda", nomeT(v.da)), linea, el("span", "va", nomeT(v.a)));
    const info = el("span", "vinfo");
    const cd = el("p", "tempo"), corpo = el("div", "corpo"), msgVolo = el("p", "messaggio");
    msgVolo.setAttribute("role", "status");
    const fineVolo = Date.parse(v.arriva), idVolo = window.GD_INTERVENTI.idVolo(v);
    const agibile = () => Date.now() < Math.min(fineVolo, Date.parse(prossimo) || Infinity) && v.scopo !== "deviazione" && viaggi.some((x) => window.GD_INTERVENTI.idVolo(x) === idVolo);
    d.aggiornaTempo = () => {
      const partenza = Date.now() < Date.parse(v.parte), t0 = Date.parse(v.parte), t1 = Date.parse(v.arriva);
      const frac = Math.max(0, Math.min(1, (Date.now() - t0) / Math.max(1, t1 - t0)));
      avanz.style.width = (frac * 100).toFixed(1) + "%"; aereo.style.left = (frac * 100).toFixed(1) + "%";
      cd.textContent = agibile() ? (partenza ? L("Al decollo", "To take-off") : L("All’atterraggio", "To landing")) + " · " + conta(partenza ? v.parte : v.arriva)
        : Date.now() < fineVolo && v.scopo === "deviazione" ? L("All’atterraggio", "To landing") + " · " + conta(v.arriva) : L("Interventi chiusi", "Interventions closed");
      for (const b of corpo.querySelectorAll("[data-azione-volo]")) if (!agibile()) b.disabled = true;
    };
    const segui = tastoVolo(L("Segui sul globo", "Follow on the globe"), () => { window.GD_GLOBO?.seguiVolo(v); d.close(); }, "vsegui");
    const scheda = (cls, icona, nome, costo, descr, azione) => {
      const b = tastoVolo("", azione, "vazione " + cls), ic = el("span", "vic"); ic.append(ICO(icona));
      const t = el("span", "vt"); t.append(el("b", null, nome), el("small", null, descr));
      b.append(ic, t, el("span", "vcosto", L(`${costo} punti`, `${costo} pts`)));
      return b;
    };
    const influenza = (el) => { el.dataset.azioneVolo = "1"; return el; };
    const presenti = () => (window.AM_UTENTE?.io?.interventi || []).some((x) => x.volo === idVolo);
    const messaggi = {
      punti: L("Punti insufficienti.", "Not enough points."),
      coda: L("Hai già partecipato al volo o la coda è piena.", "You already joined the flight or the queue is full."),
      volo_chiuso: L("Le iscrizioni a questo volo sono chiuse.", "This flight is closed to interventions."),
      mosse: L("Controlla le mosse e la destinazione.", "Check your moves and destination."),
    };
    function mostraAzioni() {
      corpo.replaceChildren(segui);
      if (v.scopo === "deviazione") return;
      const { deviazione, protezione } = window.GD_INTERVENTI.TIPI;
      if (Array.isArray(v.alternative) && !presenti()) {
        const d2 = influenza(scheda("dif", "scudo", L("Proteggi", "Protect"), protezione.costo, L("Rinforza la scorta: deviazioni e attentati riescono meno.", "Reinforce the escort: diversions and attacks succeed less."), () => gioca("protezione")));
        const d1 = influenza(scheda("att", "freccia", L("Devia", "Divert"), deviazione.costo, L("Prova a dirottare l'aereo su un'altra meta. Tre mosse ai dadi.", "Try to divert the plane to another destination. Three dice moves."), () => gioca("deviazione")));
        corpo.append(d2, d1);
      } else if (presenti()) msgVolo.textContent = L(`Intervento in coda. Esito ${prossimoAggiornamento()}.`, `Intervention queued. Outcome ${prossimoAggiornamento()}.`);
      const attivo = (dati?.volo || []).some((x) => x.tipo === "attentato" && x.a === v.a && x.da === v.da);
      if (!attivo) {
        const costo = window.GD_INTERVENTI.ATTACCHI.attentato.costo;
        const a = influenza(scheda("letale", "bomba", L("Attentato", "Assassination"), costo, L("Se riesce il presidente muore: nuovo regime e forza −25%. La scorta può sventarlo.", "If it succeeds the president dies: new regime and −25% strength. The escort may stop it."), async () => {
          const U = window.AM_UTENTE;
          if (!U.pronto()) { d.close(); U.richiedi(() => apriVolo(v)); return; }
          if (a.dataset.conferma !== "1") { a.dataset.conferma = "1"; a.querySelector(".vt b").textContent = L("Tocca di nuovo per confermare", "Tap again to confirm"); a.classList.add("conferma"); return; }
          a.disabled = true;
          const res = await api("attacco", { id: myId, tipo: "attentato", a: v.a, da: v.da });
          if (res?.ok) {
            msgVolo.textContent = L(`Attentato in coda. Esito ${prossimoAggiornamento()}.`, `Assassination queued. Outcome ${prossimoAggiornamento()}.`);
            a.remove(); window.AM_UTENTE?.load(); aggiorna();
          } else {
            msgVolo.textContent = L("Attentato non riuscito. Controlla punti e disponibilità del volo.", "Could not queue the attempt. Check your points and flight availability.");
            a.disabled = !agibile();
          }
        }));
        const sep = el("div", "vsep", L("Azione ostile", "Hostile action"));
        corpo.append(sep, a);
      }
      d.aggiornaTempo();
    }
    function gioca(tipo) {
      const U = window.AM_UTENTE;
      if (!U.pronto()) { d.close(); U.richiedi(() => apriVolo(v)); return; }
      const T = window.GD_INTERVENTI.TIPI[tipo], mosse = [];
      const passo = el("p", "passo"), scelte = el("div", "scelte"), scelta = tipo === "deviazione" ? el("select") : null;
      const retro = tastoVolo(L("Indietro", "Back"), mostraAzioni);
      const invia = influenza(tastoVolo(L(`Conferma (${T.costo} punti)`, `Confirm (${T.costo} points)`), async () => {
        invia.disabled = true;
        const res = await api("intervento", { id: myId, tipo, volo: idVolo, b: scelta?.value, mosse });
        if (res?.ok) {
          corpo.replaceChildren(segui);
          msgVolo.textContent = L(`Intervento in coda. Esito ${prossimoAggiornamento()}.`, `Intervention queued. Outcome ${prossimoAggiornamento()}.`);
          window.AM_UTENTE?.load();
        } else {
          msgVolo.textContent = messaggi[res?.codice] || L("Intervento non riuscito. Riprova.", "Intervention failed. Try again.");
          invia.disabled = !agibile();
        }
      }, "principale"));
      msgVolo.textContent = "";
      corpo.replaceChildren();
      if (scelta) {
        scelta.setAttribute("aria-label", L("Nuova destinazione", "New destination"));
        for (const id of v.alternative) {
          const o = el("option", null, id === v.da ? L(`Rientro · ${nomeT(id)}`, `Return · ${nomeT(id)}`) : nomeT(id));
          o.value = id; scelta.append(o);
        }
        corpo.append(scelta);
      }
      corpo.append(passo, scelte, retro);
      const opzioni = [
        ["prudente", L("Prudente", "Cautious"), L("+1 con qualsiasi dado", "+1 on any roll")],
        ["bilanciata", L("Bilanciata", "Balanced"), L("+3 con 4–6 · altrimenti 0", "+3 on 4–6 · otherwise 0")],
        ["audace", L("Audace", "Bold"), L("+5 con 5–6 · altrimenti −1", "+5 on 5–6 · otherwise −1")],
      ];
      const aggiornaMosse = () => {
        const n = mosse.length;
        passo.textContent = n === 3 ? L("Tre mosse pronte. I dadi si tirano al prossimo aggiornamento del mondo.", "Three moves ready. Dice roll at the next world update.") : L(`Mossa ${n + 1} di 3`, `Move ${n + 1} of 3`);
        scelte.replaceChildren();
        if (n === 3) scelte.append(invia);
        else for (const [k, nome, descrizione] of opzioni) {
          const b = influenza(tastoVolo(nome, () => { mosse.push(k); aggiornaMosse(); scelte.querySelector("button")?.focus(); }));
          b.append(el("small", null, descrizione)); scelte.append(b);
        }
        d.aggiornaTempo();
      };
      aggiornaMosse();
      (scelta || scelte.querySelector("button"))?.focus();
    }
    const viaggio = el("div", "vviaggio"); viaggio.append(rotta, cd);
    void info;
    d.append(testata, chi, viaggio, corpo, msgVolo);
    document.body.append(d); mostraAzioni(); d.showModal();
    window.GD_MILITARI?.seleziona(v);
    return true;
  }
  function tic() {
    schedaVolo?.aggiornaTempo();
    aggiornaPulsanteLancio();
    if (!box?.open) return;
    for (const c of box.querySelectorAll(".cd")) {
      if (!c.dataset.q) continue;
      c.textContent = conta(c.dataset.q);
      c.classList.toggle("ultimi", new Date(c.dataset.q) - Date.now() < 5 * 60e3);
    }
  }
  async function aggiorna() {
    const id = window.AM_UTENTE?.id || myId;
    const [j, pj, aj, dip] = await Promise.all([api("attacchi"), api("piani"), api("accelera"),
      id ? api("proposte?id=" + encodeURIComponent(id)) : Promise.resolve(null)]);
    if (Array.isArray(dip?.proposte)) proposte = dip.proposte.filter((p) => p && Array.isArray(p.invitati) && Object.hasOwn(TITOLI_DIP, p.tipo));
    avvisaAlleanze(proposte, id);
    aggiornaInviti();
    acc = aj && !aj.errore ? aj : null;
    piani = pj && Array.isArray(pj.piani) ? pj.piani : [];
    let live = !!(ultimo?.live && !ultimo.stagioneFinita);
    try { const u = await (await fetch("dati/ultimo.json", { cache: "no-store" })).json(); ultimo = u; live = !!(u && u.live && !u.stagioneFinita); prossimo = u && u.prossimo; if (epId && u && u.id !== epId && window.AM_UTENTE) window.AM_UTENTE.load(); epId = u && u.id; escalation = Array.isArray(u?.escalation) ? u.escalation : []; /* turno nuovo: esito del pronostico */ viaggi = Array.isArray(u && u.viaggi) ? u.viaggi.filter((v) => v && v.da && v.a && v.parte && v.arriva) : []; } catch (e) { /* niente */ }
    sospeso = live && (!j || !!j.errore);
    attivo = !!(live && !sospeso);
    if (live) aggiornaLanciRapidi();
    dati = attivo ? j : null;
    for (const v of dati?.volo || []) {
      if (["missile", "nucleare"].includes(v.tipo) && v.parte != null) {
        window.GD_FX?.lancio({ id: idLancio(v), da: v.da, a: v.a, tipo: v.tipo, parte: v.parte, arriva: v.arriva ?? v.quando });
      }
    }
    for (const x of dati?.esiti || []) if (esitoLancio(x)) window.GD_FX?.esitoLancio(idLancio(x), esitoLancio(x));
    aggiornaPulsanteLancio();
    disegna();
  }
  function registraNotizia(id, titolo, testo, ids) {
    if (!testo || notizieRecenti.has(id)) return;
    notizieRecenti.set(id, { titolo, testo, ids });
    if (notizieRecenti.size > 12) notizieRecenti.delete(notizieRecenti.keys().next().value);
    disegna();
  }
  function avviso(t) { if (msg) { msg.textContent = t; clearTimeout(avviso.t); avviso.t = setTimeout(() => (msg.textContent = ""), 5000); } }
  function rinforza(n, lato, rapido) {
    const volo = voliAdesso().find((x) => x.n === n && !!x.rapido === rapido), stato = G.state;
    const o = volo && stato?.owner[volo.a], d = volo && stato?.owner[volo.da];
    if (o != null && window.AM_AZIONI) {
      chiudiPannello();
      if (window.AM_AZIONI.apri({ o, d, volo, stato }, "rinforzo-" + lato)) return;
    }
    return confermaSpesa(L("Modifica forze in volo", "Change forces in flight"), 10, async () => {
    const r = await api("rinforzo", { id: myId, n, lato, punti: 10 });
    if (r && r.ok && window.AM_UTENTE) window.AM_UTENTE.load(); // punti nel badge
    avviso(r && r.ok ? (lato === "dif" ? L(`Difesa rinforzata. Ti restano ${r.punti} punti.`, `Defence reinforced. ${r.punti} points left.`) : L(`Attacco rinforzato. Ti restano ${r.punti} punti.`, `Attack reinforced. ${r.punti} points left.`)) : L("Non riuscito: ", "Failed: ") + ((r && r.errore) || "rete"));
    aggiorna();
    });
  }
  function avvia() {
    crea();
    aggiorna();
    setInterval(tic, 1000);
    let battitiLanci = 0;
    setInterval(() => {
      if (document.hidden || !attivo) return;
      if (lanciRapidi?.lanci.some((x) => x.stato === "in volo") || ++battitiLanci >= 3) {
        battitiLanci = 0;
        aggiornaLanciRapidi();
      }
    }, 5000);
    if (window.AM_UTENTE) window.AM_UTENTE.on(() => disegna()); // profilo caricato: pronostico ed esito
    setInterval(() => { if (!document.hidden) aggiorna(); }, 30000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) aggiorna(); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", avvia); else avvia();
  window.GD_ADESSO = { aggiorna, righeInviti, voliNucleari, apriContraerea, seguiLancio, ridisegna: disegna, registraNotizia, apriVolo, aggiornaLanciRapidi, prossimoAggiornamento,
    lanciRapidi: () => !!lanciRapidi, scudoRapido: (o) => scudiRapidi.has(o) };
})();
