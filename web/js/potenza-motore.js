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
  const CARTE_V1 = {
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
  const CARTE = Object.fromEntries([
    ["rinforzi", 25, "mio", "Rinforzi", "Reinforcements", "+5 truppe su un tuo territorio", "+5 troops on one of your territories"],
    ["paracadutisti", 30, "salto", "Paracadutisti", "Paratroopers", "Sposta fino a 8 truppe su un territorio tuo lontano o attacca a due passi", "Move up to 8 troops to a distant friendly territory or attack two steps away"],
    ["sabotaggio", 15, "potenza", "Sabotaggio", "Sabotage", "Una potenza riceve il 35% di rinforzi in meno al prossimo turno", "A power gets 35% fewer reinforcements next turn"],
    ["tregua", 15, "potenza", "Tregua lampo", "Flash truce", "Per un turno niente attacchi con la potenza scelta", "No attacks with the chosen power for one turn"],
    ["blocco", 10, "mio", "Sbarramento", "Barricade", "Blocca gli attacchi terrestri su un tuo territorio per un turno", "Stop land attacks on one of your territories for one turn"],
    ["raid", 20, "nemicoVicino", "Raid aereo", "Air raid", "Toglie 3 truppe e distrugge le postazioni su un territorio nemico confinante", "Remove 3 troops and destroy enemy emplacements on a bordering territory"],
    ["milizia", 15, "mio", "Milizia popolare", "Local militia", "+4 truppe in difesa di un tuo territorio per un turno", "+4 defending troops on one of your territories for one turn"],
    ["ponte", 20, "ponte", "Ponte aereo", "Airlift", "Sposta fino a 10 truppe fra due tuoi territori anche lontani", "Move up to 10 troops between friendly territories, even far apart"],
    ["kamikaze", 20, "nemicoVicino", "Kamikaze", "Kamikaze", "Sacrifica una truppa: −5 truppe e distrugge le postazioni nemiche su un territorio confinante", "Spend one troop to remove 5 enemy troops and destroy emplacements on a bordering territory"],
    ["mine", 15, "mio", "Mine nascoste", "Hidden mines", "Il primo attacco su un tuo territorio perde 3 truppe", "The first attack on one of your territories loses 3 troops"],
    ["scudo", 10, "mio", "Fortino", "Bunker", "Assorbe 3 danni e protegge da raid, artiglieria e razzi", "Absorb 3 damage and protect against raids, artillery and rockets"],
    ["ospedale", 10, "mio", "Ospedale da campo", "Field hospital", "Recupera metà delle truppe perse qui in questo turno", "Recover half the troops lost here this turn"],
    ["tiratore", 15, "nemico", "Tiratore scelto", "Sharpshooter", "Blocca gli attacchi in partenza da un territorio nemico per un turno", "Stop attacks from an enemy territory for one turn"],
    ["riservisti", 15, "mio", "Riservisti", "Army reserve", "+2 truppe per ogni territorio perso in battaglia il turno precedente", "+2 troops per territory lost in battle last turn"],
    ["blitz", 5, "nessuno", "Guerra lampo", "Lightning offensive", "Dà precedenza ai tuoi attacchi negli scontri frontali di questo turno", "Give your attacks priority in head-on clashes this turn"],
    ["contraerea", 0, "mio", "Contraerea", "Anti-air tower", "Annulla il primo attacco aereo, poi sparisce", "Cancel the first air attack, then disappear", 0],
    ["gas", 20, "nemicoVicino", "Gas tossico", "Toxic cloud", "Rimuove il 40% delle truppe da un territorio nemico confinante", "Remove 40% of troops from a bordering enemy territory"],
    ["economia", 15, "nessuno", "Economia di guerra", "War economy", "+30% rinforzi per i prossimi 3 turni", "+30% reinforcements for the next 3 turns"],
    ["artiglieria", 30, "mio", "Batteria d’artiglieria", "Artillery battery", "Per 3 turni toglie 1 truppa a fino a 3 territori nemici confinanti", "For 3 turns remove 1 troop from up to 3 bordering enemy territories"],
    ["incursori", 10, "nemico", "Incursori", "Raiders", "Eliminano le truppe inviate a rinforzare il bersaglio in questo turno", "Eliminate troops sent to reinforce the target this turn"],
    ["diserzione", 25, "nemico", "Diserzione", "Defection", "Metà delle truppe si ribella. Se sono la maggioranza, il territorio diventa neutrale", "Half the troops rebel. If they outnumber the loyal troops, the territory goes neutral"],
    ["spia", 10, "potenza", "Spia", "Spy", "Blocca per due turni una carta della potenza scelta", "Block one card of the selected power for two turns", 4],
    ["bombardiere", 25, "nemico", "Bombardiere strategico", "Strategic bomber", "Toglie 4 truppe e distrugge le postazioni su un territorio nemico qualsiasi", "Remove 4 troops and destroy emplacements on any enemy territory"],
    ["centrale", 0, "nessuno", "Centrale elettrica", "Powerplant", "+15 energia subito", "+15 energy immediately", 10],
    ["lanciarazzi", 25, "mio", "Lanciarazzi", "Rocket battery", "Due colpi da −3 truppe entro tre passi, uno per turno. Il conquistatore lo eredita", "Two strikes removing 3 troops within three steps, one per turn. The conqueror inherits the battery"],
    ["ordinefalso", 30, "nemico", "Ordine falso", "False orders", "Devia un esercito nemico in partenza verso un altro confinante che non controlli", "Redirect a departing enemy army to another neighbor you do not control"],
    ["condottiero", 10, "mio", "Condottiero", "Commander", "Segue una conquista, sale di livello e aggiunge truppe pari al livello", "Follows a conquest, levels up, and adds troops equal to the new level"],
    ["diga", 0, "mio", "Diga", "Dam", "+5 energia a turno finché controlli la diga. Il conquistatore la eredita", "+5 energy per turn while you hold the dam. The conqueror inherits it", 5],
    ["predicatore", 25, "mio", "Predicatore", "Preacher", "Converte una truppa nemica confinante ogni turno", "Convert one bordering enemy troop each turn"],
    ["tempesta", 25, "ostile", "Tempesta elettrica", "Electric storm", "Toglie 2 truppe a tre territori nemici o neutrali collegati", "Remove 2 troops from three connected enemy or neutral territories"],
    ["testata", 45, "ostile", "Testata nucleare", "Nuclear strike", "Lascia 1 truppa sul bersaglio, toglie 2 ai vicini e impedisce di conquistare il bersaglio per un turno", "Leave 1 troop on the target, remove 2 from neighbors and prevent capture of the target for one turn"],
    ["reduci", 20, "nessuno", "Reduci", "Veterans", "Recupera metà delle perdite su tre tuoi territori a fine turno", "Recover half the losses on three friendly territories at the end of the turn"],
  ].map(([k, costo, bersaglio, it, en, dit, den, ricarica = 3]) => [k, { costo, bersaglio, it, en, dit, den, ricarica }]));
  const BONUS = { "Nord America": 5, "Sud America": 2, Europa: 5, Africa: 3, Asia: 7, Oceania: 2 };
  const catalogo = (s) => s?.v >= 2 ? CARTE : CARTE_V1;
  const MAZZI_BOT = [
    ["rinforzi", "diga", "mine", "centrale", "testata", "ospedale", "raid", "reduci"],
    ["scudo", "riservisti", "sabotaggio", "economia", "gas", "diserzione", "tiratore", "paracadutisti"],
    ["milizia", "blocco", "kamikaze", "predicatore", "spia", "lanciarazzi", "condottiero", "rinforzi"],
    ["ordinefalso", "contraerea", "tempesta", "tregua", "blitz", "incursori", "bombardiere", "ponte"],
    ["rinforzi", "ponte", "diga", "condottiero", "predicatore", "raid", "artiglieria", "ospedale"],
    ["paracadutisti", "blitz", "scudo", "economia", "mine", "reduci", "diserzione", "diga"],
  ];
  // mazzo di un bot fra le carte del livello di chi gioca (Andrea 01/12: i bot avevano carte dei livelli 8-12, come
  // Centrale e Diga, e quindi più energia). Tiene il tema di uno dei mazzi qui sopra e completa con le altre carte.
  function mazzoBot(disponibili, k) {
    const ok = disponibili.filter((c) => Object.hasOwn(CARTE, c));
    const tema = MAZZI_BOT[k % MAZZI_BOT.length].filter((c) => ok.includes(c));
    const resto = ok.filter((c) => !tema.includes(c));
    const giro = resto.map((_, j) => resto[(j + k * 3) % resto.length]);
    return [...tema, ...giro].slice(0, 8);
  }
  const OPZ = { turni: 10, energiaIniz: 10, energiaTurno: 10, energiaMax: 60, truppeIniz: 8, paraMax: 8, ponteMax: 10 };
  // collegamento via mare: i vicini che non sono "di terra" (mondo.terra, scritto da build/web-build.js). Senza l'elenco
  // (stanze create prima) non si sa e il blocco navale non ha effetto.
  const viaMare = (mondo, a, b) => !!mondo.terra && !(mondo.terra[a] || []).includes(b);
  const haMare = (mondo, t) => (mondo.adj[t] || []).some((x) => viaMare(mondo, t, x));
  const permessa = (s, i, c) => Object.hasOwn(catalogo(s), c) && (!Array.isArray(s.pl[i].carte) || s.pl[i].carte.includes(c));
  const ricarica = (s, i, c) => Math.max(0, Math.max(s.pl[i].ricariche?.[c] || 0, s.pl[i].spiate?.[c] || 0) - s.turno + 1);
  const disponibile = (s, i, c) => permessa(s, i, c) && !ricarica(s, i, c);

  // numeri casuali ripetibili (partite in rete: stesso seme, stesso risultato su tutti i dispositivi)
  function rng(seed) {
    let a = seed >>> 0 || 1;
    return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  // mondo: ids dei territori, adj = { id: [vicini] }, meta = { id: { pop, sub } } (sub = area geografica, per i bonus)
  function nuova(mondo, giocatori, opz = {}) {
    const { seed: seme, carteBot, ...opzioni } = opz;
    const o = { ...OPZ, ...opzioni };
    const seed = seme || Math.floor(Math.random() * 2 ** 31) || 1;
    const R = rng(seed);
    const own = {}, tr = {};
    for (const id of mondo.ids) {
      own[id] = null;
      const p = (mondo.meta[id] && mondo.meta[id].pop) || 0;
      tr[id] = p < 5e6 ? 1 : p < 40e6 ? 2 : p < 150e6 ? 3 : 4; // neutrali: più gente, più difesa (ma deboli: le potenze si incontrano presto)
    }
    const pl = giocatori.map((g, i) => ({ i, nome: g.nome, bandiera: g.bandiera || null, bot: !!g.bot, casa: null, energia: o.energiaIniz, fuori: false, sab: 0, ricariche: {},
      carte: (g.carte || (g.bot ? (carteBot ? mazzoBot(carteBot, i + seed) : MAZZI_BOT[(i + seed) % MAZZI_BOT.length]) : Object.keys(CARTE).slice(0, 8))).slice() }));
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
    const s = { v: 2, seed, turno: 1, turni: o.modo === "capitali" ? 18 : o.turni, modo: o.modo || "rapida", opz: o, own, tr, pl, tregue: [], fine: null, log: [], postazioni: {}, condottieri: {} };
    if (o.risiko && s.modo === "classica") assegnaObiettivi(s, mondo, R);
    return s;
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
  function continenti(s, mondo, i) {
    const aree = new Map();
    for (const id in s.own) {
      const area = mondo.meta[id].sub || "?";
      if (!aree.has(area)) aree.set(area, { area, n: 0, mie: 0 });
      const c = aree.get(area);
      c.n++;
      if (s.own[id] === i) c.mie++;
    }
    return [...aree.values()].map((c) => ({ ...c, bonus: (s.v >= 2 && BONUS[c.area]) || Math.max(2, Math.round(c.n / 2)) }));
  }
  function aree(s, mondo, i) {
    return continenti(s, mondo, i).filter((c) => c.mie === c.n && c.n >= 2).map(({ area, n, bonus }) => ({ area, n, bonus }));
  }

  function assegnaObiettivi(s, mondo, R) {
    const continentiMappa = continenti(s, mondo).filter((a) => Object.hasOwn(BONUS, a.area));
    const scegli = (v) => v[Math.floor(R() * v.length)];
    const soglieTerritori = [0, 0, 34, 24, 17, 12, 10];
    const x = Math.ceil(mondo.ids.length * (soglieTerritori[s.pl.length] || 14) / 42);
    for (const p of s.pl) {
      const obiettivi = [{ tipo: "territori", n: x }];
      const n = s.pl.length === 2 || s.pl.length <= 4 && R() < (s.pl.length === 3 ? 0.65 : 0.25) ? 3 : 2;
      if (continentiMappa.length >= n) obiettivi.push({ tipo: "continenti", n });
      if (continentiMappa.length >= 3) {
        const candidati = continentiMappa.filter((a) => s.pl.length === 2 ? a.n >= 8 : a.n <= (s.pl.length >= 5 ? 4 : 6));
        const controllate = new Map(continenti(s, mondo, p.i).map((c) => [c.area, c.mie]));
        const scegliArea = (aree) => {
          if (s.pl.length < 4) return scegli(aree);
          const ordinate = aree.map((c) => [c, c.n - controllate.get(c.area) + R() * 2]).sort((a, b) => a[1] - b[1]);
          return ordinate[0]?.[0];
        };
        const a = scegliArea(candidati.length ? candidati : continentiMappa);
        const b = scegliArea(continentiMappa.filter((c) => c.area !== a.area && (s.pl.length === 2 ? c.n >= 6 : c.n <= (s.pl.length >= 5 ? 6 : 8))));
        if (b) {
          const c = scegli(continentiMappa.filter((c) => c.area !== a.area && c.area !== b.area));
          const extra = s.pl.length === 2 ? 5 : s.pl.length >= 5 ? 1 : 3;
          obiettivi.push({ tipo: "aree", aree: [a.area, b.area], extra: c.area, n: Math.min(c.n, extra) });
        }
      }
      if (s.pl.length > 2) {
        const q = scegli(s.pl.filter((q) => q.i !== p.i)).i;
        obiettivi.push({ tipo: "elimina", p: q, n: x, iniziali: terrDi(s, q).length });
      }
      const possibili = obiettivi.filter((o) => !progressoObiettivo(s, mondo, p.i, o).completo);
      // Su tavoli più affollati le eliminazioni sono meno frequenti entro il decimo turno.
      const pesi = [null, null, null, { territori: 4, continenti: 3, aree: 2, elimina: 1 },
        { territori: 2, continenti: 6, aree: 1, elimina: 1 }, { territori: 4, continenti: 4, aree: 1, elimina: 1 },
        { territori: 6, continenti: 2, aree: 1, elimina: 1 }][s.pl.length];
      const candidati = possibili.length ? possibili : obiettivi;
      p.obiettivo = scegli(candidati.flatMap((o) => Array(pesi?.[o.tipo] || 1).fill(o)));
    }
  }

  function progressoObiettivo(s, mondo, i, o = s.pl[i]?.obiettivo) {
    if (!o) return null;
    const cs = continenti(s, mondo, i);
    let passi;
    if (o.tipo === "aree") {
      passi = cs.filter((c) => o.aree.includes(c.area) || c.area === o.extra)
        .map((c) => ({ area: c.area, fatto: c.mie, serve: c.area === o.extra ? o.n : c.n }));
    } else if (o.tipo === "continenti") {
      passi = [{ tipo: o.tipo, fatto: cs.filter((c) => c.mie === c.n).length, serve: o.n }];
    } else if (o.tipo === "elimina" && (!s.pl[o.p].fuori || s.pl[o.p].eliminatoDa === i)) {
      const serve = o.iniziali || Math.ceil(mondo.ids.length / s.pl.length);
      passi = [{ tipo: o.tipo, p: o.p, fatto: Math.max(0, serve - terrDi(s, o.p).length), serve }];
    } else {
      passi = [{ tipo: "territori", fatto: terrDi(s, i).length, serve: o.n }];
    }
    const quota = passi.reduce((n, p) => n + Math.min(1, p.fatto / p.serve), 0) / passi.length;
    return { passi, quota, completo: passi.every((p) => p.fatto >= p.serve) };
  }
  function rinforzi(s, mondo, i) {
    const t = terrDi(s, i).length;
    if (!t) return 0;
    const territori = s.opz.risiko ? Math.max(3, Math.floor(t / 3)) : 3 + Math.floor(t * 0.8);
    const normali = territori + aree(s, mondo, i).reduce((x, a) => x + a.bonus, 0);
    const base = s.pl[i].economiaFino >= s.turno ? Math.ceil(normali * 1.3) : normali;
    return s.pl[i].sab === s.turno ? Math.ceil(base * (s.v >= 2 ? 0.65 : 0.5)) : base;
  }
  const inTregua = (s, a, b) => s.tregue.some((t) => t.fino >= s.turno && ((t.a === a && t.b === b) || (t.a === b && t.b === a)));

  function bersaglioValido(s, mondo, i, tipo, t) {
    if (tipo === "nessuno") return t == null;
    if (tipo === "potenza") return Number.isInteger(t) && t !== i && !!s.pl[t] && !s.pl[t].fuori;
    if (typeof t !== "string" || !Object.hasOwn(s.own, t)) return false;
    const q = s.own[t], confina = () => (mondo.adj[t] || []).some((x) => s.own[x] === i);
    if (tipo === "mio") return q === i;
    if (tipo === "vicino") return q !== i && confina();
    if (tipo === "ostile") return q === null || (q !== undefined && q !== i && !inTregua(s, i, q));
    if (tipo === "nemico" || tipo === "nemicoVicino") return q != null && q !== i && !inTregua(s, i, q) && (tipo === "nemico" || confina());
    if (tipo === "costa") return haMare(mondo, t);
    if (tipo === "debole") return q != null && q !== i && !!s.pl[q] && !s.pl[q].fuori && s.tr[t] <= 2 && !inTregua(s, i, q);
    return false; // paracadutisti e ponte aereo passano dagli ordini
  }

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
    const carte = catalogo(s);
    const usate = new Set();
    const dist = distanze(mondo);
    const richieste = (piano && piano.carte) || [];
    const centrale = richieste.find((c) => c?.c === "centrale" && c.t === null);
    if (centrale && disponibile(s, i, "centrale")) {
      usate.add("centrale"); out.carte.push({ c: "centrale", t: null }); en = Math.min(s.opz.energiaMax, en + 15);
    }
    for (const c of richieste) {
      const C = Object.hasOwn(carte, c?.c) ? carte[c.c] : null;
      if (!C || usate.has(c.c) || en < C.costo || !disponibile(s, i, c.c)) continue;
      const t = c.t;
      if (!bersaglioValido(s, mondo, i, C.bersaglio, t)) continue;
      usate.add(c.c); en -= C.costo; out.carte.push({ c: c.c, t });
    }
    const usciti = {};
    const extra = {};
    for (const { c, t } of out.carte) {
      if (c === "rinforzi") extra[t] = (extra[t] || 0) + 5;
      if (c === "riservisti") extra[t] = (extra[t] || 0) + 2 * (s.pl[i].territoriPersi || 0);
    }
    for (const o of (piano && piano.ordini) || []) {
      if (!o || s.own[o.da] !== i || o.da === o.a || !Object.hasOwn(s.own, o.a)) continue;
      const vic = (mondo.adj[o.da] || []).includes(o.a);
      let para = false, ponte = false;
      if (o.ponte) {
        if (vic || s.own[o.a] !== i || usate.has("ponte") || en < carte.ponte.costo || !disponibile(s, i, "ponte")) continue;
        ponte = true;
      } else if (!vic) {
        const portata = s.v >= 2 && s.own[o.a] === i || dist(o.da, o.a) === 2;
        if (!o.para || usate.has("paracadutisti") || en < carte.paracadutisti.costo || !portata || !disponibile(s, i, "paracadutisti")) continue;
        para = true;
      }
      const disp = s.tr[o.da] + (out.metti[o.da] || 0) + (extra[o.da] || 0) - 1 - (usciti[o.da] || 0);
      const n = Math.min(Math.max(0, Math.floor(o.n) || 0), disp, para ? s.opz.paraMax : ponte ? (s.opz.ponteMax || OPZ.ponteMax) : 1e9);
      if (n < 1) continue;
      if (para) {
        usate.add("paracadutisti"); en -= carte.paracadutisti.costo; out.carte.push({ c: "paracadutisti", t: o.a });
      }
      if (ponte) {
        usate.add("ponte"); en -= carte.ponte.costo; out.carte.push({ c: "ponte", t: o.a });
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
  function battagliaSalvataggio(R, att, dif) {
    while (att > 0 && dif > 0) {
      const a = Array.from({ length: Math.min(3, att) }, () => 1 + Math.floor(R() * 6)).sort((x, y) => y - x);
      const d = Array.from({ length: Math.min(2, dif) }, () => 1 + Math.floor(R() * 6)).sort((x, y) => y - x);
      for (let k = 0; k < Math.min(a.length, d.length); k++) { if (a[k] > d[k]) dif--; else att--; }
    }
    return { att, dif };
  }

  function risolviSimultanei(s, mondo, P, condizioni, ev, capitali, R) {
    const { scudi, bloccati, fermi, falsi } = condizioni;
    const partenze = [], spostamenti = [], aria = [], terra = [];
    const proprietari = { ...s.own };
    // Tutte le partenze usano le guarnigioni prima degli spostamenti, per evitare di riusare le truppe appena arrivate.
    P.forEach((pp, p) => {
      for (const ordine of pp?.ordini || []) {
        const { da, ponte, para } = ordine;
        let a = ordine.a, q = proprietari[a];
        if (proprietari[da] !== p || (ponte && q !== p)) continue;
        const n = Math.min(ordine.n, s.tr[da] - 1);
        if (n < 1) continue;
        // Tiratore scelto: l'attacco non parte, ma ora si vede nel replay (Andrea 01/12: prima spariva senza messaggio)
        if (q !== p && fermi.has(da)) { terra.push({ k: "fermo", p, q, da, a, n }); continue; }
        for (const falso of falsi) {
          if (q === p || falso.usato || falso.t !== da) continue;
          const alternative = (mondo.adj[da] || []).filter((id) => id !== a && proprietari[id] !== falso.p).sort();
          if (!alternative.length) continue;
          a = alternative[Math.floor(R() * alternative.length)];
          q = proprietari[a]; falso.usato = true;
          terra.push({ k: "deviazione", p, da, prima: ordine.a, a, n });
          break;
        }
        if (q !== p) {
          const lancio = para && a === ordine.a;
          const k = q != null && inTregua(s, p, q) ? "tregua" : scudi.has(a) ? "scudo" :
            bloccati.has(a) && !lancio && !viaMare(mondo, da, a) ? "blocco" : null;
          if (k) { (lancio ? aria : terra).push({ k, p, q, da, a, n, para: !!lancio }); continue; }
          if (lancio && s.postazioni[a]?.contraerea) {
            delete s.postazioni[a].contraerea;
            aria.push({ k: "intercetta", p: q, da, t: a });
            continue;
          }
        }
        s.tr[da] -= n;
        const o = { p, da, a, n, ...(ponte ? { ponte } : {}), para: para && a === ordine.a };
        (q === p ? spostamenti : partenze).push(o);
      }
    });
    ev.push({ k: "partenze", ordini: [...spostamenti, ...partenze].map(({ da, n }) => ({ da, n })) });
    const aereo = o => !!(o.para || o.ponte);
    for (const [inAria, segnalazioni] of [[true, aria], [false, terra]]) {
      ev.push(...segnalazioni);
      risolviMosse(s, condizioni, ev, capitali, spostamenti.filter(o => aereo(o) === inAria),
        partenze.filter(o => aereo(o) === inAria));
    }
  }

  function risolviMosse(s, condizioni, ev, capitali, spostamenti, partenze) {
    const { mine, conquiste, incursori, milizia, blitz, perdite, presi, persi } = condizioni;
    for (const o of spostamenti) {
      if (s.own[o.a] !== o.p) {
        const rientri = s.own[o.da] === o.p ? [{ da: o.da, n: o.n }] : [];
        if (rientri.length) s.tr[o.da] += o.n;
        else registraPerdite(perdite, o.p, o.da, o.n);
        ev.push({ ...o, k: "blocco", q: s.own[o.a], rientri });
        continue;
      }
      const perdute = incursori.has(o.a) ? o.n : 0;
      s.tr[o.a] += o.n - perdute;
      registraPerdite(perdite, o.p, o.a, perdute);
      ev.push({ k: "sposta", ...o, perdute });
    }
    const perRotta = new Map();
    for (const o of partenze) {
      const chiave = `${o.da}:${o.a}`;
      if (!perRotta.has(chiave)) perRotta.set(chiave, []);
      perRotta.get(chiave).push(o);
    }
    for (const [, prima] of [...perRotta].sort(([a], [b]) => a.localeCompare(b))) {
      const { da, a, p } = prima[0];
      const seconda = perRotta.get(`${a}:${da}`);
      if (da >= a || !seconda) continue;
      const n = prima.reduce((somma, o) => somma + o.n, 0), m = seconda.reduce((somma, o) => somma + o.n, 0);
      const q = seconda[0].p, priorita = blitz.has(p) === blitz.has(q) ? null : blitz.has(p) ? p : q;
      const perseA = priorita === p ? Math.min(n, Math.max(0, m - n)) : Math.min(n, m);
      const perseB = priorita === q ? Math.min(m, Math.max(0, n - m)) : Math.min(n, m);
      for (const [rotta, perse] of [[prima, perseA], [seconda, perseB]]) {
        let resto = perse;
        for (const o of rotta) { const perseOra = Math.min(o.n, resto); o.n -= perseOra; resto -= perseOra; }
      }
      registraPerdite(perdite, p, da, perseA);
      registraPerdite(perdite, q, a, perseB);
      ev.push({ k: "frontale", p, q, da, a, n, m, perseA, perseB, ...(prima[0].para ? { para: true } : {}) });
    }
    const bersagli = new Map();
    for (const o of partenze) {
      if (!o.n) continue;
      if (!bersagli.has(o.a)) bersagli.set(o.a, new Map());
      const gruppi = bersagli.get(o.a);
      if (!gruppi.has(o.p)) gruppi.set(o.p, { p: o.p, n: 0, fonti: [] });
      const g = gruppi.get(o.p);
      g.n += o.n;
      g.fonti.push(o);
    }
    for (const [a, gruppi] of [...bersagli].sort(([x], [y]) => x.localeCompare(y))) {
      // Pari forze: l'ordine ruota con il seme e il turno, indipendentemente dall'ordine di invio.
      const primo = (s.seed + s.turno) % s.pl.length;
      const distanza = (p) => (p - primo + s.pl.length) % s.pl.length;
      for (const { p, n: forza, fonti } of [...gruppi.values()].sort((x, y) => y.n - x.n || distanza(x.p) - distanza(y.p))) {
        const q = s.own[a];
        const { da } = fonti[0];
        if (q != null && inTregua(s, p, q)) {
          const rientri = fonti.filter((o) => s.own[o.da] === p).map(({ da, n }) => ({ da, n }));
          for (const o of rientri) s.tr[o.da] += o.n;
          ev.push({ k: "tregua", p, q, da, a, n: forza, rientri, para: !!fonti[0].para });
          continue;
        }
        let n = forza;
        if (mine.has(a)) {
          mine.delete(a);
          n = Math.max(0, n - 3);
          ev.push({ k: "carta", c: "mine", p: q, t: a, n: forza - n });
        }
        const dif = s.tr[a], fortino = s.postazioni[a]?.scudo || 0, difesa = dif + fortino + (milizia.get(a) || 0);
        const preso = n > difesa, controTruppe = Math.max(0, n - fortino);
        const difesaPersistente = Math.max(1, dif - Math.max(0, controTruppe - (milizia.get(a) || 0)));
        if (fortino) s.postazioni[a].scudo = Math.max(0, fortino - n);
        if (milizia.has(a)) milizia.set(a, Math.max(0, milizia.get(a) - controTruppe));
        const evento = { k: "attacco", p, q, da, a, n, difesa, resta: preso ? n - difesa : 0,
          restaD: preso ? 0 : difesaPersistente, fonti: fonti.map(({ da, n }) => ({ da, n })), para: fonti.some((o) => o.para), preso,
          // da cosa è fatta la difesa, per spiegare l'esito (Andrea 01/12)
          ...(fortino ? { fortino } : {}), ...(milizia.get(a) ? { milizia: milizia.get(a) } : {}), ...(forza !== n ? { mine: forza - n } : {}) };
        ev.push(evento);
        registraPerdite(perdite, q, a, dif - evento.restaD);
        let perseAttacco = forza - evento.resta;
        for (const o of fonti) { const perseOra = Math.min(o.n, perseAttacco); registraPerdite(perdite, p, o.da, perseOra); perseAttacco -= perseOra; }
        if (!preso) { s.tr[a] = evento.restaD; continue; }
        const fonte = fonti.find((o) => s.own[o.da] === p && s.condottieri[o.da]?.arrivo !== s.turno && s.condottieri[o.da]);
        const eroe = fonte && s.condottieri[fonte.da];
        delete s.condottieri[a];
        if (s.postazioni[a]) {
          const { diga, lanciarazzi } = s.postazioni[a];
          s.postazioni[a] = { diga, lanciarazzi };
        }
        milizia.delete(a);
        if (eroe) {
          delete s.condottieri[fonte.da];
          s.condottieri[a] = { livello: eroe.livello + 1, arrivo: s.turno };
          evento.condottiero = fonte.da;
          evento.bonusCondottiero = eroe.livello + 1;
          evento.resta += evento.bonusCondottiero;
        }
        capitali?.delete(a);
        s.own[a] = p;
        s.tr[a] = evento.resta;
        presi[p].add(a);
        if (q != null) { conquiste.set(q, p); persi[q].add(a); }
      }
    }
  }

  function registraPerdite(perdite, p, t, n) {
    if (p != null && n > 0) perdite[p][t] = (perdite[p][t] || 0) + n;
  }

  function preparaCarte(s, mondo, P, stato, ev, R, energiaIniziale) {
    const primo = (s.turno - 1) % s.pl.length;
    const giocate = P.flatMap((pp, p) => (pp?.carte || []).map((c) => ({ k: "carta", ...c, p })))
      .sort((a, b) => (a.p - primo + s.pl.length) % s.pl.length - (b.p - primo + s.pl.length) % s.pl.length);
    const offensive = new Set(["raid", "kamikaze", "gas", "diserzione", "bombardiere", "tempesta", "testata"]);
    for (const e of giocate) {
      const { c, t, p } = e;
      if (c === "centrale") e.energia = Math.min(15, Math.max(0, s.opz.energiaMax - energiaIniziale[p]));
      if (c === "mine") { stato.mine.add(t); ev.push({ ...e, posata: true }); continue; }
      if (offensive.has(c)) continue;
      if (c === "sabotaggio") {
        if (s.pl[t].sab === s.turno + 1) { ev.push({ ...e, annullata: true }); continue; }
        s.pl[t].sab = s.turno + 1;
      }
      if (c === "tregua") s.tregue.push({ a: p, b: t, fino: s.turno });
      if (c === "incursori") stato.incursori.add(t);
      if (c === "blocco") stato.bloccati.add(t);
      if (c === "milizia") stato.milizia.set(t, 4);
      if (c === "tiratore") stato.fermi.add(t);
      if (c === "ordinefalso") stato.falsi.push({ t, p });
      if (c === "blitz") stato.blitz.add(p);
      if (c === "condottiero") s.condottieri[t] ||= { livello: 0 };
      if (c === "economia") s.pl[p].economiaFino = s.turno + 3;
      if (["scudo", "contraerea", "artiglieria", "lanciarazzi", "diga", "predicatore"].includes(c)) {
        const post = s.postazioni[t] ||= {};
        post[c] = { scudo: 3, artiglieria: s.turno + 2, lanciarazzi: 2 }[c] ?? true;
      }
      if (c === "spia") {
        const carte = s.pl[t].carte.filter((k) => ricarica(s, t, k) <= 1);
        const candidati = carte.length ? carte : s.pl[t].carte;
        const k = candidati[Math.floor(R() * candidati.length)];
        if (k) (s.pl[t].spiate ||= {})[k] = Math.max(s.turno + 2, s.pl[t].spiate?.[k] || 0);
      }
      if (c === "rinforzi" || c === "riservisti" || c === "ospedale" || c === "reduci") continue;
      ev.push(e);
    }
    for (const e of giocate) {
      const { c, t, p } = e;
      if (c !== "rinforzi" && c !== "riservisti") continue;
      const n = c === "rinforzi" ? 5 : 2 * (s.pl[p].territoriPersi || 0);
      if (!stato.incursori.has(t)) s.tr[t] += n;
      else registraPerdite(stato.perdite, p, t, n);
      ev.push({ ...e, aggiunte: stato.incursori.has(t) ? 0 : n });
    }
    return giocate;
  }

  function danneggia(s, stato, ev, t, n, tipo) {
    const post = s.postazioni[t];
    const aereo = tipo === "raid" || tipo === "bombardiere";
    if (aereo && post?.contraerea) {
      delete post.contraerea;
      ev.push({ k: "intercetta", p: s.own[t], t });
      return 0;
    }
    const protetta = post?.scudo && (aereo || tipo === "lanciarazzi" || tipo === "artiglieria");
    if (protetta) {
      const assorbito = Math.min(post.scudo, n);
      post.scudo -= assorbito;
      n -= assorbito;
    }
    if (post && !protetta && (aereo || tipo === "kamikaze")) {
      for (const k of ["artiglieria", "lanciarazzi", "predicatore", "diga"]) delete post[k];
      if (tipo === "kamikaze") { delete post.scudo; delete post.contraerea; }
    }
    const perse = Math.min(s.tr[t] - 1, n);
    s.tr[t] -= perse;
    registraPerdite(stato.perdite, s.own[t], t, perse);
    return perse;
  }

  function carteOffensive(s, mondo, giocate, stato, ev, capitali, R) {
    const danni = { raid: 3, kamikaze: 5, bombardiere: 4, gas: 0, diserzione: 0, testata: 0, tempesta: 2 };
    const ostile = (p, t) => s.own[t] !== p && (s.own[t] == null || !inTregua(s, p, s.own[t]));
    for (const e of giocate) {
      const { c, t, p } = e;
      if (!Object.hasOwn(danni, c)) continue;
      if (!ostile(p, t)) { ev.push({ ...e, annullata: true }); continue; }
      const colpi = [];
      const colpo = (id, n) => colpi.push({ t: id, n: danneggia(s, stato, ev, id, n, c) });
      if (c === "kamikaze") {
        const da = (mondo.adj[t] || []).filter((id) => s.own[id] === p && s.tr[id] > 1)
          .sort((a, b) => s.tr[b] - s.tr[a] || a.localeCompare(b))[0];
        if (!da) { ev.push({ ...e, annullata: true }); continue; }
        s.tr[da]--;
        registraPerdite(stato.perdite, p, da, 1);
        e.da = da;
      }
      if (c === "testata") {
        colpo(t, s.tr[t] - 1);
        for (const id of mondo.adj[t] || []) colpo(id, 2);
        stato.scudi.add(t);
      } else if (c === "tempesta") {
        const visitati = [t];
        for (let id = t; id && visitati.length <= 3;) {
          colpo(id, 2);
          if (visitati.length === 3) break;
          const prossimi = (mondo.adj[id] || []).filter((v) => !visitati.includes(v) && ostile(p, v)).sort();
          id = prossimi[Math.floor(R() * prossimi.length)];
          if (id) visitati.push(id);
        }
      } else if (c === "diserzione") {
        const q = s.own[t], ribelli = Math.ceil(s.tr[t] / 2);
        if (ribelli > s.tr[t] - ribelli && !stato.scudi.has(t)) {
          registraPerdite(stato.perdite, q, t, s.tr[t]);
          s.own[t] = null; s.tr[t] = ribelli;
          delete s.postazioni[t]; delete s.condottieri[t];
          stato.mine.delete(t); stato.milizia.delete(t); stato.bloccati.delete(t);
          capitali?.delete(t);
          if (q != null) stato.conquiste.set(q, p);
          ev.push({ ...e, ribelle: ribelli });
          continue;
        }
        colpo(t, ribelli);
      } else {
        colpo(t, c === "gas" ? Math.ceil(s.tr[t] * 0.4) : danni[c]);
      }
      ev.push({ ...e, colpi });
    }
  }

  function attivaPostazioni(s, mondo, stato, ev) {
    const dist = distanze(mondo);
    for (const [da, post] of Object.entries(s.postazioni).sort(([a], [b]) => a.localeCompare(b))) {
      const p = s.own[da];
      if (post.artiglieria < s.turno) delete post.artiglieria;
      const nemici = (ids) => ids.filter((t) => s.own[t] != null && s.own[t] !== p && s.tr[t] > 1 && !inTregua(s, p, s.own[t]))
        .sort((a, b) => s.tr[b] - s.tr[a] || a.localeCompare(b));
      const vicini = nemici(mondo.adj[da] || []);
      if (post.artiglieria) for (const t of vicini.slice(0, 3)) ev.push({ k: "postazione", c: "artiglieria", p, da, t, n: danneggia(s, stato, ev, t, 1, "artiglieria") });
      if (post.predicatore) {
        const t = vicini.find((id) => s.tr[id] > 1);
        if (t) { const n = danneggia(s, stato, ev, t, 1, "predicatore"); s.tr[da] += n; ev.push({ k: "postazione", c: "predicatore", p, da, t, n, convertita: true }); }
      }
      if (post.lanciarazzi) {
        const t = nemici(mondo.ids.filter((id) => id !== da && dist(da, id) <= 3))[0];
        if (t) { post.lanciarazzi--; ev.push({ k: "postazione", c: "lanciarazzi", p, da, t, n: danneggia(s, stato, ev, t, 3, "lanciarazzi") }); }
      }
    }
  }

  function recuperaTruppe(s, giocate, stato, ev) {
    for (const e of giocate) {
      const { c, p, t } = e;
      if (c !== "ospedale" && c !== "reduci") continue;
      const ids = c === "ospedale" ? [t] : Object.keys(stato.perdite[p]).filter((id) => s.own[id] === p)
        .sort((a, b) => stato.perdite[p][b] - stato.perdite[p][a] || a.localeCompare(b)).slice(0, 3);
      const recuperi = {};
      for (const id of ids) if (s.own[id] === p) {
        const n = Math.floor((stato.perdite[p][id] || 0) / 2);
        if (n) { recuperi[id] = n; s.tr[id] += n; stato.perdite[p][id] -= n; }
      }
      ev.push({ ...e, recuperi });
    }
  }

  function carteSalvataggio(s, P, scudi, prossimoSab, bloccati, ev, capitali) {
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
  }

  function ordiniSalvataggio(s, mondo, P, scudi, bloccati, ev, capitali, R) {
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
      if (q != null && inTregua(s, o.p, q)) { s.tr[o.da] += o.n; ev.push({ k: "tregua", p: o.p, da: o.da, a: o.a, q, n: o.n }); continue; }
      if (scudi.has(o.a)) { s.tr[o.da] += o.n; ev.push({ k: "scudo", p: o.p, da: o.da, a: o.a, q, n: o.n }); continue; }
      if ((bloccati.has(o.a) || bloccati.has(o.da)) && viaMare(mondo, o.da, o.a)) { s.tr[o.da] += o.n; ev.push({ k: "blocco", p: o.p, da: o.da, a: o.a, q, n: o.n }); continue; }
      const b = battagliaSalvataggio(R, o.n, s.tr[o.a]);
      const e = { k: "attacco", p: o.p, q, da: o.da, a: o.a, n: o.n, difesa: s.tr[o.a], resta: b.att, restaD: b.dif, para: o.para, preso: b.dif <= 0 };
      if (b.dif <= 0) {
        capitali?.delete(o.a);
        s.own[o.a] = o.p; s.tr[o.a] = b.att;
      } else s.tr[o.a] = b.dif;
      ev.push(e);
      if (q != null && !terrDi(s, q).length && !s.pl[q].fuori) { s.pl[q].fuori = s.turno; ev.push({ k: "eliminato", p: q, da: o.p }); }
    }
  }

  // risolve il turno con i piani di tutti (già validati o da validare): restituisce gli eventi in ordine, da mostrare
  function turno(s, mondo, piani) {
    const R = rng(s.seed + s.turno * 7919);
    const capitali = s.modo === "capitali" ? new Set(s.pl.map((p) => p.casa)) : null;
    const ev = [], P = s.pl.map((p, i) => (p.fuori ? null : valida(s, mondo, i, piani[i])));
    const scudi = new Set(), prossimoSab = [], bloccati = new Set();
    const nuovo = s.v >= 2;
    const conquiste = new Map();
    const condizioni = { scudi, bloccati, mine: new Set(), fermi: new Set(), falsi: [], conquiste, incursori: new Set(), milizia: new Map(), blitz: new Set(),
      perdite: s.pl.map(() => ({})), presi: s.pl.map(() => new Set()), persi: s.pl.map(() => new Set()) };
    // 1. energia spesa e carte
    const energiaIniziale = s.pl.map((p) => p.energia);
    P.forEach((pp, i) => {
      if (!pp) return;
      s.pl[i].energia = pp.energia;
      if (nuovo) for (const { c } of pp.carte) s.pl[i].ricariche[c] = s.turno + CARTE[c].ricarica;
    });
    if (!nuovo) carteSalvataggio(s, P, scudi, prossimoSab, bloccati, ev, capitali);
    const giocate = nuovo ? preparaCarte(s, mondo, P, condizioni, ev, R, energiaIniziale) : [];
    // 2. rinforzi
    P.forEach((pp, i) => {
      if (!pp) return;
      const metti = {};
      for (const id in pp.metti) {
        if (condizioni.incursori.has(id)) registraPerdite(condizioni.perdite, i, id, pp.metti[id]);
        else { s.tr[id] += pp.metti[id]; metti[id] = pp.metti[id]; }
      }
      ev.push({ k: "rinforzi", p: i, metti, energia: pp.energia });
    });
    if (nuovo) {
      carteOffensive(s, mondo, giocate, condizioni, ev, capitali, R);
      attivaPostazioni(s, mondo, condizioni, ev);
      risolviSimultanei(s, mondo, P, condizioni, ev, capitali, R);
      recuperaTruppe(s, giocate, condizioni, ev);
      for (const p of s.pl) {
        p.territoriPresi = condizioni.presi[p.i].size;
        p.territoriPersi = condizioni.persi[p.i].size;
      }
      for (const p of s.pl) if (!p.fuori && !terrDi(s, p.i).length) {
        p.fuori = s.turno; p.eliminatoDa = conquiste.get(p.i) ?? null;
        ev.push({ k: "eliminato", p: p.i, da: p.eliminatoDa });
      }
    } else {
      ordiniSalvataggio(s, mondo, P, scudi, bloccati, ev, capitali, R);
    }
    // 4. fine turno: energia, sabotaggi, vittoria
    const crediti = [];
    for (const p of s.pl) if (!p.fuori) {
      const dighe = nuovo ? terrDi(s, p.i).filter((id) => s.postazioni[id]?.diga).length : 0;
      const credito = creditoTurno(s, p.i);
      const prima = p.energia;
      p.energia = Math.min(s.opz.energiaMax, prima + credito + 5 * dighe);
      crediti.push({ p: p.i, energia: p.energia - prima, conquista: nuovo ? Math.max(0, Math.min(credito, p.energia - prima) - s.opz.energiaTurno) : 0,
        ...(dighe ? { dighe } : {}), continenti: aree(s, mondo, p.i).map(({ area, bonus }) => ({ area, bonus })) });
    }
    for (const t of prossimoSab) if (s.pl[t]) s.pl[t].sab = s.turno + 1;
    s.tregue = s.tregue.filter((t) => t.fino > s.turno);
    s.log.push({ turno: s.turno, ev: ev.filter((e) => !e.posata).length });
    s.turno++;
    s.fine = vincitore(s, mondo, capitali);
    ev.push({ k: "bilancio", crediti });
    if (s.fine) ev.push({ k: "fine", ...s.fine });
    return ev;
  }

  function classifica(s) {
    return s.pl.map((p) => { const t = terrDi(s, p.i); return { p: p.i, terr: t.length, truppe: t.reduce((x, id) => x + s.tr[id], 0), fuori: p.fuori }; })
      .sort((a, b) => b.terr - a.terr || b.truppe - a.truppe);
  }
  const creditoTurno = (s, i) => s.v >= 2 ? s.opz.energiaTurno + 5 * Math.min(3, s.pl[i].territoriPresi || 0)
    : s.opz.energiaTurno + Math.floor(terrDi(s, i).length / 15);
  const contaCapitali = (s, i) => s.pl.filter((p) => s.own[p.casa] === i).length;
  function vincitore(s, mondo, capitali) {
    const c = classifica(s), tot = Object.keys(s.own).length, vivi = c.filter((x) => !x.fuori);
    if (!vivi.length) return { p: null, perche: "nessuno" };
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
    if (s.modo === "classica" && s.opz.risiko && s.v >= 2) {
      const primo = vivi.find((x) => progressoObiettivo(s, mondo, x.p)?.completo);
      if (primo) return { p: primo.p, perche: "obiettivo" };
    }
    if (vivi.length === 1) return { p: vivi[0].p, perche: "eliminazione" };
    if (s.modo === "rapida" || (s.modo === "classica" && s.opz.risiko && s.v >= 2)) {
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
    const missione = s.pl[i].obiettivo;
    const minacce = new Map(s.pl.filter((p) => p.i !== i && !p.fuori).map((p) => [p.i,
      Math.max(progressoObiettivo(s, mondo, p.i)?.quota || 0, s.turno >= s.turni - 1 && lead.p === p.i ? 1 : 0)]));
    const rivale = [...minacce].sort((a, b) => b[1] - a[1] || Number(b[0] === lead.p) - Number(a[0] === lead.p))[0]?.[0];
    const obiettivi = s.modo === "capitali" ? s.pl.map((p) => p.casa).filter((id) => s.own[id] !== i) : [];
    const val = (t) => {
      const q = s.own[t], a = mondo.meta[t].sub;
      let v = 10 / (1 + s.tr[t]);
      v *= 1 + 2 * ((mieA[a] || 0) / tot[a]);
      if (q === rivale && minacce.get(q) >= 0.72) v *= 1 + minacce.get(q);
      if (missione?.tipo === "aree") {
        if (missione.aree.includes(a)) v *= 2;
        else if (missione.extra === a && (mieA[a] || 0) < missione.n) v *= 1.6;
      }
      if (missione?.tipo === "elimina" && q === missione.p) v *= 2;
      if (missione?.tipo === "continenti") v *= 1 + 5 / tot[a];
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
    const carte = catalogo(s);
    const gioco = (c, t) => {
      const C = carte[c];
      if (!C || en < C.costo || !disponibile(s, i, c) || !bersaglioValido(s, mondo, i, C.bersaglio, t)) return false;
      piano.carte.push({ c, t }); en -= C.costo;
      return true;
    };
    const confine = fronte(s, mondo, i);
    const minacciato = confine[0];
    const forte = opz.find((x) => s.own[x.a] != null && s.tr[x.a] >= 4 && x.v > 0);
    const bersaglio = forte?.a;
    const capitale = s.modo === "capitali" && contaCapitali(s, i) >= 2 && confine.find((id) => s.pl.some((p) => p.casa === id));
    if (capitale) gioco("scudo", capitale);
    if (s.v < 2) {
      if (bersaglio && R() < 0.75 * forza && gioco("kamikaze", bersaglio)) tr[bersaglio] = Math.max(1, Math.floor(tr[bersaglio] / 2));
      if (R() < 0.28) gioco("sabotaggio", rivale);
      if (R() < 0.45 * forza) gioco("insurrezione", Object.keys(s.own).find((t) => bersaglioValido(s, mondo, i, "debole", t)));
      if (opz[0] && gioco("rinforzi", opz[0].da)) tr[opz[0].da] += 5;
    } else {
      const partenza = opz[0]?.da;
      const post = s.postazioni[minacciato] || {};
      const fronteNemico = opz.find((x) => s.own[x.a] === rivale)?.a ?? bersaglio;
      const lontano = Object.keys(s.own).filter((t) => s.own[t] === rivale).sort((a, b) => s.tr[b] - s.tr[a])[0];
      const riserve = 2 * (s.pl[i].territoriPersi || 0);
      const danni = { raid: 3, bombardiere: 4, kamikaze: 5 };
      const pesata = [
        ["centrale", null, en <= s.opz.energiaMax - 15 ? 10 : 0], ["diga", mie.find((t) => !s.postazioni[t]?.diga), 8],
        ["contraerea", minacciato, post.contraerea ? 0 : 6], ["sabotaggio", rivale, s.turno < 10 ? 3 : 0],
        ["rinforzi", partenza, 6], ["riservisti", partenza, Math.min(riserve, 9)], ["economia", null, s.turno <= 7 ? 6 : 0],
        ["raid", bersaglio, 5], ["gas", bersaglio, 5], ["bombardiere", bersaglio || lontano, 5],
        ["kamikaze", bersaglio, forte && (tr[forte.da] > 1 || R0 > 1) ? 5 : 0], ["diserzione", bersaglio, 5],
        ["testata", lontano, s.tr[lontano] >= 10 ? 7 : 0], ["tempesta", fronteNemico, 5], ["incursori", fronteNemico, 4],
        ["ordinefalso", fronteNemico, 4], ["tiratore", fronteNemico, 5], ["spia", rivale, 4],
        ["blitz", null, bersaglio && tr[forte.da] > 2 ? 4 : 0], ["condottiero", partenza, s.condottieri[partenza] ? 0 : 4],
        ["artiglieria", minacciato, post.artiglieria ? 0 : 5], ["predicatore", minacciato, post.predicatore ? 0 : 5],
        ["lanciarazzi", minacciato, post.lanciarazzi ? 0 : 5], ["scudo", minacciato, post.scudo ? 0 : 4],
        ["mine", minacciato, 4], ["blocco", minacciato, 4], ["milizia", minacciato, 4],
        ["ospedale", minacciato, 3], ["reduci", null, bersaglio ? 3 : 0],
        ["tregua", rivale, !fronteNemico && (minacce.get(rivale) || 0) < 0.7 ? 3 : 0],
      ].filter(([c, , peso]) => peso > 0 && !piano.carte.some((e) => e.c === c));
      for (const scelta of pesata) scelta[2] *= 0.65 + 0.7 * R();
      for (const [c, t] of pesata.sort((a, b) => b[2] - a[2])) {
        if (piano.carte.length >= 3 || !gioco(c, t)) continue;
        if (c === "centrale") en = Math.min(s.opz.energiaMax, en + 15);
        if (c === "rinforzi" || c === "riservisti") tr[t] += c === "rinforzi" ? 5 : riserve;
        const danno = danni[c] || (c === "gas" ? Math.ceil(tr[t] * 0.4) : c === "diserzione" ? Math.ceil(tr[t] / 2) : 0);
        if (danno) tr[t] = Math.max(1, tr[t] - danno);
      }
    }
    // rinforzi sui punti di partenza dei bersagli migliori
    const usati = new Set(), scelti = [];
    for (const x of opz) {
      if (usati.has(x.a) || scelti.length >= 12) continue;
      usati.add(x.a); scelti.push(x);
    }
    for (const x of scelti) {
      if (R0 <= 0) break;
      const k0 = s.v >= 2 ? (s.own[x.a] === null ? 1 : 1.15) : (s.own[x.a] === null ? 1.2 : 1.6);
      const serve = Math.max(0, Math.ceil(tr[x.a] * k0) + 1 - (tr[x.da] - 1));
      const m = Math.min(R0, serve);
      if (m) { piano.metti[x.da] = (piano.metti[x.da] || 0) + m; tr[x.da] += m; R0 -= m; }
    }
    if (R0 > 0) { const id = fronte(s, mondo, i)[0] || mie[0]; piano.metti[id] = (piano.metti[id] || 0) + R0; tr[id] += R0; }
    // ordini: attacca dove c'è vantaggio
    const fuori = {}, presi = new Set();
    for (const x of opz) {
      if (presi.has(x.a)) continue;
      const disp = tr[x.da] - 1 - (fuori[x.da] || 0);
      const serve = Math.ceil(tr[x.a] * (s.v >= 2 ? 1 : s.own[x.a] === null ? 1.1 : 1.4)) + 1;
      if (disp >= serve) { const n = s.own[x.a] === null ? serve : Math.min(disp, Math.max(serve, Math.ceil(disp * 0.75))); piano.ordini.push({ da: x.da, a: x.a, n }); fuori[x.da] = (fuori[x.da] || 0) + n; presi.add(x.a); }
    }
    // retrovie: le truppe ferme lontano dai confini vanno verso il fronte più vicino
    const fd = {}, q = [];
    for (const id of mie) if ((mondo.adj[id] || []).some((t) => s.own[t] !== i)) { fd[id] = 0; q.push(id); }
    for (let k = 0; k < q.length; k++) for (const n of mondo.adj[q[k]] || []) if (s.own[n] === i && fd[n] == null) { fd[n] = fd[q[k]] + 1; q.push(n); }
    if (s.v >= 2 && minacciato) {
      const da = mie.find((id) => fd[id] > 1 && tr[id] - (fuori[id] || 0) >= 4);
      for (const [c, flag, limite] of [["ponte", "ponte", 10], ["paracadutisti", "para", 8]]) {
        if (!da || en < carte[c].costo || !disponibile(s, i, c)) continue;
        const n = Math.min(limite, tr[da] - 1 - (fuori[da] || 0));
        piano.ordini.push({ da, a: minacciato, n, [flag]: true });
        fuori[da] = (fuori[da] || 0) + n; en -= carte[c].costo;
        break;
      }
    }
    for (const id of mie) {
      if (!fd[id]) continue;
      const disp = tr[id] - 1 - (fuori[id] || 0);
      if (disp < 2) continue;
      const verso = (mondo.adj[id] || []).filter((t) => s.own[t] === i && fd[t] != null && fd[t] < fd[id])[0];
      if (verso) { piano.ordini.push({ da: id, a: verso, n: disp }); fuori[id] = (fuori[id] || 0) + disp; }
    }
    // paracadutisti: un territorio debole a due passi
    if (!piano.ordini.some((o) => o.para) && en >= carte.paracadutisti.costo && disponibile(s, i, "paracadutisti") && R() < 0.4 * forza) {
      for (const id of mie) {
        if (tr[id] - 1 - (fuori[id] || 0) < 4) continue;
        const t = Object.keys(s.own).find((t) => s.own[t] !== i && dist(id, t) === 2 && s.tr[t] <= 3);
        if (t) { piano.ordini.push({ da: id, a: t, n: Math.min(8, tr[id] - 1 - (fuori[id] || 0)), para: true }); en -= carte.paracadutisti.costo; break; }
      }
    }
    return piano;
  }

  return { CARTE, CARTE_V1, catalogo, BONUS, OPZ, mazzoBot, nuova, valida, turno, rinforzi, aree, continenti, progressoObiettivo, bot, classifica, creditoTurno, contaCapitali, terrDi, distanze, fronte, inTregua, rng, viaMare, haMare, permessa, ricarica, disponibile, bersaglioValido };
});
