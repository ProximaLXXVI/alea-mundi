// Alea Mundi — "La tua potenza": partita rapida a turni sul mondo intero (idea di Andrea 13/11, sul modello dei giochi
// tipo Wartime Glory ma con regole nostre). Turni simultanei: tutti dispongono i rinforzi, danno gli ordini e giocano
// le carte con l'energia; poi gli ordini si risolvono insieme. Motore puro (niente pagina, niente mappa): lo usano la
// pagina potenza.html e le simulazioni in Node (build/test-potenza.js). Funziona anche in rete: stato e ordini sono JSON.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.GD_POT = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // carte: costo in energia; bersaglio: "mio" (un tuo territorio), "vicino" (territorio altrui che confina con te),
  // "potenza" (un'altra potenza), "salto" (ordine verso un territorio a due passi), "ponte" (ordine tra due tuoi territori
  // lontani), "costa" (territorio con collegamenti via mare), "debole" (territorio di un'altra potenza con 1-2 truppe).
  // Le ultime tre arrivano con i livelli del profilo (web/js/livelli.js, Andrea 25/11): s.pl[i].carte = carte permesse.
  const CARTE = {
    rinforzi: { costo: 2, bersaglio: "mio", it: "Rinforzi", en: "Reinforcements", dit: "+5 truppe subito su un tuo territorio", den: "+5 troops now on one of your territories" },
    scudo: { costo: 3, bersaglio: "mio", it: "Scudo", en: "Shield", dit: "Un tuo territorio non può essere conquistato in questo turno", den: "One of your territories cannot be taken this turn" },
    kamikaze: { costo: 4, bersaglio: "vicino", it: "Kamikaze", en: "Kamikaze", dit: "Metà delle truppe di un territorio confinante saltano in aria", den: "Half the troops of a bordering territory are blown up" },
    paracadutisti: { costo: 4, bersaglio: "salto", it: "Paracadutisti", en: "Paratroopers", dit: "Attacca un territorio a due passi con fino a 8 truppe", den: "Attack a territory two steps away with up to 8 troops" },
    sabotaggio: { costo: 3, bersaglio: "potenza", it: "Sabotaggio", en: "Sabotage", dit: "Una potenza riceve metà rinforzi al prossimo turno", den: "A power gets half its reinforcements next turn" },
    tregua: { costo: 3, bersaglio: "potenza", it: "Tregua lampo", en: "Flash truce", dit: "Per 2 turni niente attacchi tra te e una potenza", den: "No attacks between you and a power for 2 turns" },
    ponte: { costo: 3, bersaglio: "ponte", it: "Ponte aereo", en: "Airlift", dit: "Sposta fino a 10 truppe tra due tuoi territori, anche lontani", den: "Move up to 10 troops between two of your territories, even far apart" },
    blocco: { costo: 3, bersaglio: "costa", it: "Blocco navale", en: "Naval blockade", dit: "Per questo turno niente attacchi via mare da o verso un territorio", den: "No attacks by sea to or from a territory this turn" },
    insurrezione: { costo: 6, bersaglio: "debole", it: "Insurrezione", en: "Uprising", dit: "Un territorio di un'altra potenza con 1 o 2 truppe passa a te", den: "A territory of another power with 1 or 2 troops switches to you" },
  };
  const OPZ = { turni: 10, energiaIniz: 2, energiaTurno: 2, energiaMax: 12, truppeIniz: 8, paraMax: 8, ponteMax: 10 };
  // collegamento via mare: i vicini che non sono "di terra" (mondo.terra, scritto da build/web-build.js). Senza l'elenco
  // (stanze create prima) non si sa e il blocco navale non ha effetto.
  const viaMare = (mondo, a, b) => !!mondo.terra && !(mondo.terra[a] || []).includes(b);
  const haMare = (mondo, t) => (mondo.adj[t] || []).some((x) => viaMare(mondo, t, x));
  const permessa = (s, i, c) => !Array.isArray(s.pl[i].carte) || s.pl[i].carte.includes(c);

  // numeri casuali ripetibili (partite in rete: stesso seme, stesso risultato su tutti i dispositivi)
  function rng(seed) {
    let a = seed >>> 0 || 1;
    return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  // mondo: ids dei territori, adj = { id: [vicini] }, meta = { id: { pop, sub } } (sub = area geografica, per i bonus)
  function nuova(mondo, giocatori, opz = {}) {
    const o = Object.assign({}, OPZ, opz);
    const seed = o.seed || Math.floor(Math.random() * 2 ** 31);
    const R = rng(seed);
    const own = {}, tr = {};
    for (const id of mondo.ids) {
      own[id] = null;
      const p = (mondo.meta[id] && mondo.meta[id].pop) || 0;
      tr[id] = p < 5e6 ? 1 : p < 40e6 ? 2 : p < 150e6 ? 3 : 4; // neutrali: più gente, più difesa (ma deboli: le potenze si incontrano presto)
    }
    const pl = giocatori.map((g, i) => ({ i, nome: g.nome, bandiera: g.bandiera || null, bot: !!g.bot, casa: null, energia: o.energiaIniz, fuori: false, sab: 0, ...(Array.isArray(g.carte) ? { carte: g.carte.slice() } : {}) }));
    // territori di partenza: quello scelto, oppure a caso tra i più popolosi, lontano dagli altri
    const big = mondo.ids.filter((id) => mondo.adj[id] && mondo.adj[id].length).sort((a, b) => mondo.meta[b].pop - mondo.meta[a].pop).slice(0, 70);
    const dist = distanze(mondo);
    for (const p of pl) {
      const want = giocatori[p.i].casa;
      let c = want && own[want] === null && mondo.adj[want] && mondo.adj[want].length ? want : null;
      if (!c) {
        const taken = pl.filter((x) => x.casa).map((x) => x.casa);
        const ok = big.filter((id) => own[id] === null && taken.every((t) => (dist(t, id) || 99) >= 4));
        const pool = ok.length ? ok : big.filter((id) => own[id] === null);
        c = pool[Math.floor(R() * pool.length)];
      }
      p.casa = c; own[c] = p.i; tr[c] = o.truppeIniz;
    }
    if (o.risiko) {
      const liberi = mondo.ids.filter((id) => own[id] === null);
      for (let k = liberi.length - 1; k > 0; k--) {
        const j = Math.floor(R() * (k + 1));
        [liberi[k], liberi[j]] = [liberi[j], liberi[k]];
      }
      const primo = Math.floor(R() * pl.length);
      liberi.forEach((id, i) => { own[id] = (i + primo) % pl.length; tr[id] = 1; });
    }
    return { v: 1, seed, turno: 1, turni: o.modo === "capitali" ? 18 : o.turni, modo: o.modo || "rapida", opz: o, own, tr, pl, tregue: [], fine: null, log: [] };
  }

  // distanze in passi (BFS con cache)
  function distanze(mondo) {
    const cache = {};
    return (a, b) => {
      if (!cache[a]) {
        const d = { [a]: 0 }, q = [a];
        for (let i = 0; i < q.length; i++) for (const n of mondo.adj[q[i]] || []) if (d[n] == null) { d[n] = d[q[i]] + 1; q.push(n); }
        cache[a] = d;
      }
      return cache[a][b];
    };
  }

  const terrDi = (s, i) => Object.keys(s.own).filter((id) => s.own[id] === i);
  // aree geografiche tutte in mano a i: bonus = metà dei territori dell'area (almeno 2)
  function aree(s, mondo, i) {
    const tot = {}, mie = {};
    for (const id in s.own) { const a = mondo.meta[id].sub || "?"; tot[a] = (tot[a] || 0) + 1; if (s.own[id] === i) mie[a] = (mie[a] || 0) + 1; }
    return Object.keys(mie).filter((a) => mie[a] === tot[a] && tot[a] >= 2).map((a) => ({ area: a, n: tot[a], bonus: Math.max(2, Math.round(tot[a] / 2)) }));
  }
  function rinforzi(s, mondo, i) {
    const t = terrDi(s, i).length;
    if (!t) return 0;
    const territori = s.opz.risiko ? Math.max(3, Math.floor(t / 3)) : 3 + Math.floor(t * 0.8);
    const base = territori + aree(s, mondo, i).reduce((x, a) => x + a.bonus, 0);
    return s.pl[i].sab === s.turno ? Math.ceil(base / 2) : base;
  }
  const inTregua = (s, a, b) => s.tregue.some((t) => t.fino >= s.turno && ((t.a === a && t.b === b) || (t.a === b && t.b === a)));

  // controlla e normalizza il piano di una potenza: { metti: {id: n}, ordini: [{da, a, n, para}], carte: [{c, t}] }
  function valida(s, mondo, i, piano) {
    const out = { metti: {}, ordini: [], carte: [] }, R0 = rinforzi(s, mondo, i);
    let resto = R0;
    for (const id in (piano && piano.metti) || {}) {
      const n = Math.max(0, Math.floor(piano.metti[id]) || 0);
      if (s.own[id] !== i || !n) continue;
      const m = Math.min(n, resto); if (m) { out.metti[id] = m; resto -= m; }
    }
    // rinforzi non piazzati: sul territorio di confine più debole
    if (resto) { const f = fronte(s, mondo, i); const id = f[0] || terrDi(s, i)[0]; if (id) out.metti[id] = (out.metti[id] || 0) + resto; }
    let en = s.pl[i].energia;
    const usate = new Set();
    const dist = distanze(mondo);
    for (const c of (piano && piano.carte) || []) {
      const C = Object.hasOwn(CARTE, c?.c) ? CARTE[c.c] : null;
      if (!C || usate.has(c.c) || en < C.costo || !permessa(s, i, c.c)) continue;
      const t = c.t;
      if (C.bersaglio === "mio" && s.own[t] !== i) continue;
      if (C.bersaglio === "vicino" && (s.own[t] === i || !(mondo.adj[t] || []).some((x) => s.own[x] === i))) continue;
      if (C.bersaglio === "potenza" && !(Number.isInteger(t) && t !== i && s.pl[t] && !s.pl[t].fuori)) continue;
      if (C.bersaglio === "costa" && !(typeof t === "string" && s.own[t] !== undefined && haMare(mondo, t))) continue;
      if (C.bersaglio === "debole") {
        const q = typeof t === "string" ? s.own[t] : null;
        if (q == null || q === i || !s.pl[q] || s.pl[q].fuori || s.tr[t] > 2 || inTregua(s, i, q)) continue;
      }
      if (C.bersaglio === "salto" || C.bersaglio === "ponte") continue; // paracadutisti e ponte aereo passano dagli ordini
      usate.add(c.c); en -= C.costo; out.carte.push({ c: c.c, t });
    }
    const usciti = {};
    const rinforzoCarta = out.carte.find((c) => c.c === "rinforzi")?.t;
    for (const o of (piano && piano.ordini) || []) {
      if (!o || s.own[o.da] !== i || o.da === o.a || s.own[o.a] === undefined) continue;
      const vic = (mondo.adj[o.da] || []).includes(o.a);
      let para = false, ponte = false;
      if (o.ponte) {
        if (vic || s.own[o.a] !== i || usate.has("ponte") || en < CARTE.ponte.costo || !permessa(s, i, "ponte")) continue;
        ponte = true;
      } else if (!vic) {
        if (!o.para || usate.has("paracadutisti") || en < CARTE.paracadutisti.costo || dist(o.da, o.a) !== 2 || !permessa(s, i, "paracadutisti")) continue;
        para = true;
      }
      const disp = s.tr[o.da] + (out.metti[o.da] || 0) + (rinforzoCarta === o.da ? 5 : 0) - 1 - (usciti[o.da] || 0);
      const n = Math.min(Math.max(0, Math.floor(o.n) || 0), disp, para ? s.opz.paraMax : ponte ? (s.opz.ponteMax || OPZ.ponteMax) : 1e9);
      if (n < 1) continue;
      if (para) {
        usate.add("paracadutisti"); en -= CARTE.paracadutisti.costo; out.carte.push({ c: "paracadutisti", t: o.a });
      }
      if (ponte) {
        usate.add("ponte"); en -= CARTE.ponte.costo; out.carte.push({ c: "ponte", t: o.a });
      }
      usciti[o.da] = (usciti[o.da] || 0) + n;
      out.ordini.push(ponte ? { da: o.da, a: o.a, n, para, ponte } : { da: o.da, a: o.a, n, para });
    }
    out.energia = en;
    return out;
  }

  // territori di confine di i, dal più minacciato
  function fronte(s, mondo, i) {
    const f = [];
    for (const id of terrDi(s, i)) {
      let peri = 0;
      for (const n of mondo.adj[id] || []) if (s.own[n] !== i) peri = Math.max(peri, s.tr[n] * (s.own[n] === null ? 0.5 : 1));
      if (peri) f.push([id, peri - s.tr[id]]);
    }
    return f.sort((a, b) => b[1] - a[1]).map((x) => x[0]);
  }

  // battaglia alla Risiko: fino a 3 dadi chi attacca, 2 chi difende, pari = difesa; si va avanti finché uno resta a zero
  function battaglia(R, att, dif) {
    const lanci = [];
    while (att > 0 && dif > 0) {
      const a = Array.from({ length: Math.min(3, att) }, () => 1 + Math.floor(R() * 6)).sort((x, y) => y - x);
      const d = Array.from({ length: Math.min(2, dif) }, () => 1 + Math.floor(R() * 6)).sort((x, y) => y - x);
      for (let k = 0; k < Math.min(a.length, d.length); k++) { if (a[k] > d[k]) dif--; else att--; }
      if (lanci.length < 6) lanci.push([a, d]);
    }
    return { att, dif, lanci };
  }

  // risolve il turno con i piani di tutti (già validati o da validare): restituisce gli eventi in ordine, da mostrare
  function turno(s, mondo, piani) {
    const R = rng(s.seed + s.turno * 7919);
    const capitali = s.modo === "capitali" ? new Set(s.pl.map((p) => p.casa)) : null;
    const ev = [], P = s.pl.map((p, i) => (p.fuori ? null : valida(s, mondo, i, piani[i])));
    const scudi = new Set(), prossimoSab = [], bloccati = new Set();
    // 1. energia spesa e carte
    P.forEach((pp, i) => { if (pp) s.pl[i].energia = pp.energia; });
    P.forEach((pp, i) => {
      if (!pp) return;
      for (const c of pp.carte) {
        if (c.c === "scudo") { scudi.add(c.t); ev.push({ k: "carta", c: c.c, p: i, t: c.t }); }
        else if (c.c === "rinforzi") { s.tr[c.t] += 5; ev.push({ k: "carta", c: c.c, p: i, t: c.t, n: 5 }); }
        else if (c.c === "sabotaggio") { prossimoSab.push(c.t); ev.push({ k: "carta", c: c.c, p: i, t: c.t }); }
        else if (c.c === "tregua") { s.tregue.push({ a: i, b: c.t, fino: s.turno + 1 }); ev.push({ k: "carta", c: c.c, p: i, t: c.t }); }
        else if (c.c === "blocco") { bloccati.add(c.t); ev.push({ k: "carta", c: c.c, p: i, t: c.t }); }
      }
    });
    // insurrezioni: dopo gli scudi, prima dei kamikaze; il territorio passa con le sue truppe se è ancora debole
    P.forEach((pp, i) => {
      if (!pp) return;
      for (const c of pp.carte) {
        if (c.c !== "insurrezione") continue;
        const q = s.own[c.t], ok = q != null && q !== i && s.tr[c.t] <= 2 && !scudi.has(c.t) && !inTregua(s, i, q);
        ev.push({ k: "carta", c: c.c, p: i, t: c.t, q, preso: ok });
        if (!ok) continue;
        capitali?.delete(c.t);
        s.own[c.t] = i;
        if (!terrDi(s, q).length && !s.pl[q].fuori) { s.pl[q].fuori = s.turno; ev.push({ k: "eliminato", p: q, da: i }); }
      }
    });
    P.forEach((pp, i) => {
      if (!pp) return;
      for (const c of pp.carte) if (c.c === "kamikaze") { const morti = Math.max(1, Math.ceil(s.tr[c.t] / 2)); s.tr[c.t] = Math.max(1, s.tr[c.t] - morti); ev.push({ k: "carta", c: c.c, p: i, t: c.t, n: morti }); }
    });
    // 2. rinforzi
    P.forEach((pp, i) => { if (!pp) return; for (const id in pp.metti) s.tr[id] += pp.metti[id]; ev.push({ k: "rinforzi", p: i, metti: pp.metti }); });
    // ponte aereo: le truppe arrivano prima degli altri ordini (partenza e arrivo devono essere ancora miei)
    P.forEach((pp, i) => {
      if (!pp) return;
      for (const o of pp.ordini) {
        if (!o.ponte || s.own[o.da] !== i || s.own[o.a] !== i) continue;
        const n = Math.min(o.n, s.tr[o.da] - 1); if (n < 1) continue;
        s.tr[o.da] -= n; s.tr[o.a] += n; ev.push({ k: "sposta", p: i, da: o.da, a: o.a, n, ponte: true });
      }
    });
    // 3. tutti gli ordini partono insieme, poi si risolvono in ordine casuale (a giro tra le potenze)
    const ordini = [];
    P.forEach((pp, i) => { if (!pp) return; for (const o of pp.ordini) { if (o.ponte || s.own[o.da] !== i) continue; const n = Math.min(o.n, s.tr[o.da] - 1); if (n < 1) continue; s.tr[o.da] -= n; ordini.push({ ...o, n, p: i }); } });
    for (let k = ordini.length - 1; k > 0; k--) { const j = Math.floor(R() * (k + 1)); [ordini[k], ordini[j]] = [ordini[j], ordini[k]]; }
    for (const o of ordini) {
      const q = s.own[o.a];
      if (q === o.p) { s.tr[o.a] += o.n; ev.push({ k: "sposta", p: o.p, da: o.da, a: o.a, n: o.n }); continue; }
      if (q != null && inTregua(s, o.p, q)) { s.tr[o.da] += o.n; ev.push({ k: "tregua", p: o.p, da: o.da, a: o.a, q }); continue; }
      if (scudi.has(o.a)) { s.tr[o.da] += o.n; ev.push({ k: "scudo", p: o.p, da: o.da, a: o.a, q }); continue; }
      if ((bloccati.has(o.a) || bloccati.has(o.da)) && viaMare(mondo, o.da, o.a)) { s.tr[o.da] += o.n; ev.push({ k: "blocco", p: o.p, da: o.da, a: o.a, q, n: o.n }); continue; }
      const b = battaglia(R, o.n, s.tr[o.a]);
      const e = { k: "attacco", p: o.p, q, da: o.da, a: o.a, n: o.n, difesa: s.tr[o.a], resta: b.att, restaD: b.dif, lanci: b.lanci, para: o.para, preso: b.dif <= 0 };
      if (b.dif <= 0) {
        capitali?.delete(o.a);
        s.own[o.a] = o.p; s.tr[o.a] = b.att;
      } else s.tr[o.a] = b.dif;
      ev.push(e);
      if (q != null && !terrDi(s, q).length && !s.pl[q].fuori) { s.pl[q].fuori = s.turno; ev.push({ k: "eliminato", p: q, da: o.p }); }
    }
    // 4. fine turno: energia, sabotaggi, vittoria
    for (const p of s.pl) if (!p.fuori) p.energia = Math.min(s.opz.energiaMax, p.energia + creditoTurno(s, p.i));
    for (const t of prossimoSab) if (s.pl[t]) s.pl[t].sab = s.turno + 1;
    s.tregue = s.tregue.filter((t) => t.fino > s.turno);
    s.log.push({ turno: s.turno, ev: ev.length });
    s.turno++;
    s.fine = vincitore(s, capitali);
    if (s.fine) ev.push({ k: "fine", ...s.fine });
    return ev;
  }

  function classifica(s) {
    return s.pl.map((p) => { const t = terrDi(s, p.i); return { p: p.i, terr: t.length, truppe: t.reduce((x, id) => x + s.tr[id], 0), fuori: p.fuori }; })
      .sort((a, b) => b.terr - a.terr || b.truppe - a.truppe);
  }
  const creditoTurno = (s, i) => s.opz.energiaTurno + Math.floor(terrDi(s, i).length / 15);
  const contaCapitali = (s, i) => s.pl.filter((p) => s.own[p.casa] === i).length;
  function vincitore(s, capitali) {
    const c = classifica(s), tot = Object.keys(s.own).length, vivi = c.filter((x) => !x.fuori);
    if (s.modo === "capitali") {
      const tenute = (i) => [...capitali].filter((id) => s.own[id] === i).length;
      const vincitori = vivi.filter((x) => tenute(x.p) >= 2).sort((a, b) => tenute(b.p) - tenute(a.p));
      if (vincitori.length) return { p: vincitori[0].p, perche: "capitali" };
      if (s.turno > s.turni) {
        vivi.sort((a, b) => contaCapitali(s, b.p) - contaCapitali(s, a.p));
        return { p: vivi[0].p, perche: "tempoCapitali" };
      }
      return null;
    }
    if (vivi.length === 1) return { p: vivi[0].p, perche: "eliminazione" };
    if (s.modo === "rapida") {
      if (s.turno <= s.turni || vivi.length < 2 || vivi[0].terr === vivi[1].terr) return null;
      return { p: vivi[0].p, perche: s.turno === s.turni + 1 ? "tempo" : "spareggio" };
    }
    if (s.opz.risiko) return null; // la Classica condivisa termina per eliminazione
    // Classica: due terzi del mondo, eliminazione o 40 turni.
    if (c[0].terr > (tot * 2) / 3) return { p: c[0].p, perche: "maggioranza" };
    if (s.turno > (s.opz.turniClassica || 40)) return { p: c[0].p, perche: "tempo" };
    return null;
  }

  // ---------- bot: un piano ragionevole, non perfetto ----------
  function bot(s, mondo, i, forza = 1) {
    const R = rng(s.seed + s.turno * 131 + i * 17);
    const mie = terrDi(s, i), dist = distanze(mondo);
    const tot = {}, mieA = {};
    for (const id in s.own) { const a = mondo.meta[id].sub; tot[a] = (tot[a] || 0) + 1; if (s.own[id] === i) mieA[a] = (mieA[a] || 0) + 1; }
    // valore di un bersaglio: debole, nell'area che sto completando, di un nemico che sta vincendo
    const lead = classifica(s)[0];
    const obiettivi = s.modo === "capitali" ? s.pl.map((p) => p.casa).filter((id) => s.own[id] !== i) : [];
    const val = (t) => {
      const q = s.own[t], a = mondo.meta[t].sub;
      let v = 10 / (1 + s.tr[t]);
      v *= 1 + 2 * ((mieA[a] || 0) / tot[a]);
      if (q != null && q === lead.p && q !== i) v *= 1.5;
      if (obiettivi.length && contaCapitali(s, i) < 2) {
        const vicino = Math.min(...obiettivi.map((id) => dist(id, t) ?? 99));
        v += vicino === 0 ? 22 : 6 / vicino;
      }
      if (q != null && inTregua(s, i, q)) v = 0;
      return v * (0.8 + 0.4 * R());
    };
    // bersagli confinanti, dal migliore
    const opz = [];
    for (const id of mie) for (const t of mondo.adj[id] || []) if (s.own[t] !== i) opz.push({ da: id, a: t, v: val(t) });
    opz.sort((x, y) => y.v - x.v);
    const piano = { metti: {}, ordini: [], carte: [] };
    let R0 = rinforzi(s, mondo, i);
    const tr = Object.assign({}, s.tr);
    let en = s.pl[i].energia;
    if (s.modo === "capitali" && contaCapitali(s, i) >= 2 && en >= CARTE.scudo.costo) {
      const t = s.pl.map((p) => p.casa).find((id) => s.own[id] === i && (mondo.adj[id] || []).some((q) => s.own[q] != null && s.own[q] !== i));
      if (t) { piano.carte.push({ c: "scudo", t }); en -= CARTE.scudo.costo; }
    }
    // carte: kamikaze sul bersaglio forte più appetibile, rinforzi se avanza energia, tregua con il più forte se è vicino
    const forte = opz.filter((x) => s.tr[x.a] >= 6).sort((x, y) => s.tr[y.a] - s.tr[x.a])[0];
    if (forte && en >= 4 && R() < 0.7 * forza) { piano.carte.push({ c: "kamikaze", t: forte.a }); en -= 4; tr[forte.a] = Math.max(1, tr[forte.a] - Math.ceil(tr[forte.a] / 2)); }
    if (lead.p !== i && en >= 3 && R() < 0.3 && s.pl[lead.p] && !s.pl[lead.p].fuori) { piano.carte.push({ c: "sabotaggio", t: lead.p }); en -= 3; }
    if (en >= CARTE.insurrezione.costo && permessa(s, i, "insurrezione") && R() < 0.5 * forza) {
      const t = Object.keys(s.own).find((t) => s.own[t] != null && s.own[t] !== i && s.tr[t] <= 2 && !inTregua(s, i, s.own[t]) && s.pl[s.own[t]] && !s.pl[s.own[t]].fuori);
      if (t) { piano.carte.push({ c: "insurrezione", t }); en -= CARTE.insurrezione.costo; }
    }
    if (en >= 2 && opz[0]) { piano.carte.push({ c: "rinforzi", t: opz[0].da }); en -= 2; tr[opz[0].da] += 5; }
    // rinforzi sui punti di partenza dei bersagli migliori
    const usati = new Set(), scelti = [];
    for (const x of opz) {
      if (usati.has(x.a) || scelti.length >= 12) continue;
      usati.add(x.a); scelti.push(x);
    }
    for (const x of scelti) {
      if (R0 <= 0) break;
      const k0 = s.own[x.a] === null ? 1.2 : 1.6, serve = Math.max(0, Math.ceil(tr[x.a] * k0) + 1 - (tr[x.da] - 1));
      const m = Math.min(R0, serve);
      if (m) { piano.metti[x.da] = (piano.metti[x.da] || 0) + m; tr[x.da] += m; R0 -= m; }
    }
    if (R0 > 0) { const id = fronte(s, mondo, i)[0] || mie[0]; piano.metti[id] = (piano.metti[id] || 0) + R0; tr[id] += R0; }
    // ordini: attacca dove c'è vantaggio
    const fuori = {}, presi = new Set();
    for (const x of opz) {
      if (presi.has(x.a)) continue;
      const disp = tr[x.da] - 1 - (fuori[x.da] || 0);
      const serve = Math.ceil(tr[x.a] * (s.own[x.a] === null ? 1.1 : 1.4)) + 1;
      if (disp >= serve) { const n = s.own[x.a] === null ? serve : Math.min(disp, Math.max(serve, Math.ceil(disp * 0.75))); piano.ordini.push({ da: x.da, a: x.a, n }); fuori[x.da] = (fuori[x.da] || 0) + n; presi.add(x.a); }
    }
    // retrovie: le truppe ferme lontano dai confini vanno verso il fronte più vicino
    const fd = {}, q = [];
    for (const id of mie) if ((mondo.adj[id] || []).some((t) => s.own[t] !== i)) { fd[id] = 0; q.push(id); }
    for (let k = 0; k < q.length; k++) for (const n of mondo.adj[q[k]] || []) if (s.own[n] === i && fd[n] == null) { fd[n] = fd[q[k]] + 1; q.push(n); }
    for (const id of mie) {
      if (!fd[id]) continue;
      const disp = tr[id] - 1 - (fuori[id] || 0);
      if (disp < 2) continue;
      const verso = (mondo.adj[id] || []).filter((t) => s.own[t] === i && fd[t] != null && fd[t] < fd[id])[0];
      if (verso) { piano.ordini.push({ da: id, a: verso, n: disp }); fuori[id] = (fuori[id] || 0) + disp; }
    }
    // paracadutisti: un territorio debole a due passi
    if (en >= 4 && R() < 0.4 * forza) {
      for (const id of mie) {
        if (tr[id] - 1 - (fuori[id] || 0) < 4) continue;
        const t = Object.keys(s.own).find((t) => s.own[t] !== i && dist(id, t) === 2 && s.tr[t] <= 3);
        if (t) { piano.ordini.push({ da: id, a: t, n: Math.min(8, tr[id] - 1 - (fuori[id] || 0)), para: true }); break; }
      }
    }
    return piano;
  }

  return { CARTE, OPZ, nuova, valida, turno, rinforzi, aree, bot, classifica, creditoTurno, contaCapitali, terrDi, distanze, fronte, inTregua, rng, viaMare, haMare, permessa };
});
