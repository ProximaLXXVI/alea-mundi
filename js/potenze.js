// Potenze e leader (Alea Mundi, 14/11/2026, richiesta di Andrea: "al potere possono esserci persone maligne che vogliono
// conquistare il mondo, l'Europa, far cadere l'Africa…"). Chi governa conta:
// - Leader inventati per ogni impero (nomi della sua area culturale, mai persone reali) con un carattere che dipende
//   dall'ideologia: conquistatore, paranoico, opportunista, prudente, pacifista. I conquistatori delle potenze annunciano
//   un piano (dominare un continente, poi il mondo); il piano muore con il leader (morte, elezioni, golpe).
// - Paura: chi vede un vicino crescere troppo in fretta lo attacca prima che diventi imbattibile (guerra preventiva).
// - Guerra diversiva: un governo in crisi cerca un nemico esterno per ritrovare il consenso.
// - Coalizioni per affinità: contro una minaccia (piano di conquista, un quarto del mondo, crescita rapida) i vicini con
//   governi lontani si coalizzano e colpiscono la capitale; i vicini piccoli con governi affini si schierano con lei.
// - Finali (scelti da Andrea): impero universale (come prima), pace universale (10 round di fila senza battaglie),
//   equilibrio delle potenze (3-5 superpotenze stabili per 30 round). Paura e coalizioni frenano chi corre da solo.
// Si accende con settings.endings (regole della partita pubblica e di Gioca tu, server/genera.js): l'app sul PC non cambia.
// Lo stato vive in state.lead, state.coal, state.eq, state.calmN: gli episodi lo portano al sito senza altro lavoro.
(function () {
  const GD = window.GD, G = GD && GD.game;
  if (!G) return;
  const META = window.GEO_DATA.meta;
  const rnd = (n) => Math.floor(Math.random() * n), any = (l) => l[rnd(l.length)];
  const pickW = (w) => { let t = 0; for (const k in w) t += w[k]; let x = Math.random() * t; for (const k in w) { x -= w[k]; if (x <= 0) return k; } return Object.keys(w)[0]; };
  const listIt = (a) => (a.length > 1 ? a.slice(0, -1).join(", ") + " e " + a[a.length - 1] : a[0] || "");

  // ---------- nomi dei leader per area culturale (inventati: nome e cognome presi a caso) ----------
  const POOL = {
    lat: { m: ["Marco", "Luca", "Andrés", "Joaquim", "Étienne", "Matei", "Paolo", "Rafael", "Lorenzo", "Hugo"], f: ["Giulia", "Elena", "Inés", "Camille", "Ioana", "Lucía", "Chiara", "Margaux"], c: ["Ferraro", "Montalbán", "Duarte", "Lacroix", "Vasilescu", "Benedetti", "Carvalho", "Moreau", "Ruggeri", "Salvadori", "Delmas", "Arrieta"] },
    ger: { m: ["Henrik", "Lukas", "Matthias", "Anders", "Pieter", "Jonas", "Konrad", "Sven"], f: ["Ingrid", "Katrin", "Liesbeth", "Astrid", "Greta", "Annika"], c: ["Brandt", "Vogel", "Lindqvist", "Halvorsen", "de Vries", "Keller", "Albrecht", "Sørby", "Falk", "Engström"] },
    ang: { m: ["James", "Thomas", "Edward", "Connor", "William", "Ryan", "Arthur", "Callum"], f: ["Margaret", "Eleanor", "Claire", "Fiona", "Abigail", "Harriet"], c: ["Hartley", "Whitmore", "Calloway", "Brennan", "Ashford", "Mercer", "Langdon", "Pemberton", "Holloway"] },
    sla: { m: ["Viktor", "Dmitri", "Bogdan", "Milan", "Andrius", "Levan", "Radoslav", "Oleg", "Tomasz"], f: ["Irina", "Milena", "Kasia", "Daria", "Nino", "Vesna"], c: ["Volkov", "Sokolenko", "Petrović", "Kowalczyk", "Dragunov", "Jankauskas", "Beridze", "Orlovsky", "Zelinski", "Marković"] },
    ara: { m: ["Karim", "Tariq", "Youssef", "Hamid", "Faisal", "Omar", "Rashid", "Idris"], f: ["Leila", "Samira", "Nadia", "Yasmin", "Rania"], c: ["al-Mansouri", "Haddad", "Benali", "al-Rashidi", "Khatib", "Bouzid", "Darwish", "Saadi", "al-Fayed", "Mekki"] },
    tur: { m: ["Emre", "Kerem", "Arslan", "Dariush", "Kaveh", "Timur", "Bahadir", "Rustam"], f: ["Elif", "Shirin", "Aylin", "Leyla", "Parisa"], c: ["Yıldırım", "Aksoy", "Karimov", "Tehrani", "Rostami", "Demirci", "Nazarov", "Kaya", "Sadeghi"] },
    afr: { m: ["Kwame", "Amadou", "Jabari", "Thabo", "Kofi", "Tesfaye", "Moussa", "Tendai", "Babatunde"], f: ["Amina", "Zola", "Ayana", "Nia", "Fatou", "Wanjiru"], c: ["Mensah", "Diallo", "Okonkwo", "Ndlovu", "Kamara", "Abebe", "Traoré", "Odhiambo", "Banda", "Sesay", "Mwangi"] },
    lam: { m: ["Diego", "Mateo", "Joaquín", "Rodrigo", "Thiago", "Emiliano", "Gael"], f: ["Valentina", "Camila", "Lucía", "Beatriz", "Ximena", "Renata"], c: ["Restrepo", "Villalobos", "Cárdenas", "Albuquerque", "Ibarra", "Quiroga", "Fonseca", "Echeverría", "Bustamante"] },
    sas: { m: ["Arjun", "Vikram", "Rahul", "Imran", "Sanjay", "Faisal", "Rohan"], f: ["Priya", "Anjali", "Farah", "Meera", "Kavya"], c: ["Mehta", "Chaudhry", "Iyer", "Rana", "Kapadia", "Siddiqui", "Bhattacharya", "Malhotra"] },
    sin: { inv: 1, m: ["Wei", "Jian", "Hao", "Zhen", "Tao", "Yong"], f: ["Mei", "Lan", "Xiu", "Ying"], c: ["Zhao", "Lin", "Gao", "Tang", "Shen", "Luo", "Song"] },
    kor: { inv: 1, m: ["Min-jun", "Jae-won", "Sung-ho", "Dong-hyun"], f: ["Seo-yeon", "Ji-woo", "Hye-jin"], c: ["Park", "Kang", "Yoon", "Han", "Seo", "Jung"] },
    jpn: { inv: 1, m: ["Haruto", "Kenji", "Takeshi", "Daisuke", "Ren"], f: ["Yuki", "Aiko", "Sakura", "Emi"], c: ["Tanaka", "Mori", "Hayashi", "Kuroda", "Fujiwara", "Ishikawa"] },
    mon: { m: ["Batu", "Temür", "Ganbaatar", "Erdene"], f: ["Saran", "Oyuun"], c: ["Ganzorig", "Batbold", "Tsogtbaatar", "Dorjsuren"] },
    sea: { m: ["Anh", "Somchai", "Rizal", "Hendra", "Arun", "Bayani", "Thanh"], f: ["Linh", "Siti", "Mali", "Ratna", "Dewi"], c: ["Nguyen", "Santoso", "Wijaya", "Rattanakul", "Reyes", "Pham", "Hidayat", "Soriano"] },
    oce: { m: ["Tavita", "Ratu", "Sione", "Manase", "Kaleo"], f: ["Losa", "Mele", "Ana", "Litia"], c: ["Tuilagi", "Vaai", "Naupoto", "Fifita", "Kaufana", "Mahe"] },
    gre: { m: ["Nikos", "Stavros", "Avi", "Gábor", "Arben", "Yannis"], f: ["Eleni", "Noa", "Zsófia", "Drita"], c: ["Papadakis", "Stavrou", "Ben-Ami", "Levin", "Horváth", "Szalai", "Gashi", "Dushi"] },
  };
  const CPOOL = { lat: "lat", fr: "lat", ger: "ger", nor: "ger", ang: "ang", se: "sla", sw: "sla", ss: "sla", bal: "sla", ca: "sla", ar: "ara", mg: "ara", tr: "tur", ir: "tur", waf: "afr", caf: "afr", eaf: "afr", hrn: "afr", saf: "afr", lah: "lam", bra: "lam", car: "lam", sa: "sas", sin: "sin", kor: "kor", jp: "jpn", mon: "mon", sea: "sea", mal: "sea", oce: "oce", gr: "gre", alb: "gre", hu: "gre", isr: "gre" };
  const CONTP = { Europe: "lat", Asia: "sas", Africa: "afr", "North America": "ang", "South America": "lam", Oceania: "oce" };

  // ---------- caratteri ----------
  // probabilità per ideologia: i regimi estremi producono più conquistatori e paranoici, le democrazie più prudenti e pacifisti
  const CARP = {
    // conquistatori rari (Andrea 14/11: "bisogna rimanere realisti"): al massimo 1 su 5 nei regimi nazionalisti
    naz: { conq: 20, para: 30, opp: 30, prud: 15, paci: 5 }, mil: { conq: 15, para: 35, opp: 30, prud: 20, paci: 0 },
    com: { conq: 10, para: 40, opp: 20, prud: 25, paci: 5 }, isl: { conq: 12, para: 35, opp: 23, prud: 25, paci: 5 },
    mon: { conq: 6, para: 20, opp: 34, prud: 30, paci: 10 }, con: { conq: 2, para: 15, opp: 33, prud: 35, paci: 15 },
    lib: { conq: 0.5, para: 6, opp: 23, prud: 35, paci: 35.5 }, soc: { conq: 0.5, para: 6, opp: 18, prud: 35, paci: 40.5 },
    tec: { conq: 1, para: 8, opp: 19, prud: 52, paci: 20 }, teo: { conq: 5, para: 22, opp: 18, prud: 37, paci: 18 },
  };
  // regimi nazionalsocialisti (Andrea 14/11, "mondi paralleli, sperando che non succeda mai"): leader quasi sempre aggressivi
  CARP.ns = { conq: 45, para: 40, opp: 15, prud: 0, paci: 0 };
  // bandiera inventata con l'estetica dei regimi totalitari, senza riprodurre simboli reali vietati
  const NSFLAG = "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 600"><rect width="900" height="600" fill="#a8172a"/><rect y="58" width="900" height="24" fill="#141414"/><rect y="518" width="900" height="24" fill="#141414"/><circle cx="450" cy="300" r="170" fill="#f2efe8" stroke="#141414" stroke-width="12"/><g fill="#141414"><polygon points="436,180 468,180 476,204 455,218 440,204"/><polygon points="414,194 436,186 436,200"/><polygon points="440,218 470,218 480,330 455,382 430,330"/><polygon points="440,234 326,206 342,236 314,248 336,272 312,290 338,308 432,300"/><polygon points="470,234 584,206 568,236 596,248 574,272 598,290 572,308 478,300"/><polygon points="440,372 470,372 492,424 455,408 418,424"/></g></svg>');
  const CARN = { conq: ["conquistatore", "conquistatrice"], para: ["paranoico", "paranoica"], opp: ["opportunista", "opportunista"], prud: ["prudente", "prudente"], paci: ["pacifista", "pacifista"] };
  const SISTEMA = "Sistema di governo";
  const DRIVE = { conq: 1.6, para: 1.2, opp: 1.1, prud: 0.8, paci: 0.45 }; // voglia di guerra
  const BREACH = { conq: 0.5, para: 0.25, opp: 0.15, prud: 0.04, paci: 0.01 }; // voglia di rompere un trattato quando tutti i confini sono in pace

  // ---------- continenti dei piani ----------
  const CK = { Europe: "eu", Asia: "as", Africa: "af", "North America": "am", "South America": "am", Oceania: "oc", "Seven seas (open ocean)": "oc" };
  const REG = { eu: "l'Europa", as: "l'Asia", af: "l'Africa", am: "le Americhe", oc: "l'Oceania", mondo: "il mondo" };
  const REGD = { eu: "dell'Europa", as: "dell'Asia", af: "dell'Africa", am: "delle Americhe", oc: "dell'Oceania", mondo: "del mondo" };
  const contK = (id) => CK[META[id] && META[id].cont] || "oc";

  // finali: numeri in round veri (non scalati), come li ha scelti Andrea
  // numeri tarati con le simulazioni (build/test-finali.js); G.POT si può cambiare per le prove
  const K = (G.POT = { PACE_N: 10, EQ_N: 20, EQ_MIN: 0.07, EQ_SUM: 0.4, EQ_MAX: 0.45, FINE_MAX: 400, REG_N: 3, REG_T: 12, REG_QUOTA: 0.5, COAL_W: 2.5, COAL_B: 1.1, CAP_W: 2, FR_N: 4, FR_P: 0.03, THR: 0.25, DET: 0.2, COAL_P: 0.12, SFALDA: 0.5, NS_P: 0.008, PIANI: 1, PIANO_GAP: 20 });

  // Nove aree geografiche. I territori d'oltremare seguono la propria area fisica.
  function regioneVittoria(id) {
    const m = META[id];
    if (!m) return null;
    if (m.cont === "Africa" || / Africa$/.test(m.sub)) return m.sub === "Northern Africa" ? "africa-nord" : "africa-subsahariana";
    if (m.cont === "Asia" || / Asia$/.test(m.sub)) return ["Western Asia", "Central Asia"].includes(m.sub) ? "asia-occidentale" : "asia-orientale";
    if (m.cont === "North America") return m.sub === "Northern America" ? "america-settentrionale" : "america-centrale";
    return { Europe: "europa", "South America": "america-meridionale", Oceania: "oceania", "Seven seas (open ocean)": "oceania" }[m.cont] || null;
  }

  function gruppiVittoria(gioco, domini) {
    const gruppi = new Map();
    function aggiungi(capi) {
      const membri = [...new Set(capi)].filter((o) => domini.has(o)).sort();
      if (!membri.length) return;
      gruppi.set(membri.join("|"), membri);
    }
    const alleanze = new Map([...domini.keys()].map((o) => [o, new Set()]));
    for (const [chiave, patto] of Object.entries(gioco.state.dip || {})) {
      if (patto.t !== "ally" || patto.until < gioco.state.round) continue;
      const [a, b] = chiave.split("|");
      if (!alleanze.has(a) || !alleanze.has(b)) continue;
      alleanze.get(a).add(b);
      alleanze.get(b).add(a);
    }
    // Una catena di alleanze non crea controllo condiviso tra membri che non sono alleati.
    for (const [o, alleati] of alleanze) {
      aggiungi([o]);
      for (const a of alleati) {
        if (o >= a) continue;
        const blocco = [o, a];
        for (const b of [...alleati].sort()) {
          if (b !== a && blocco.every((m) => alleanze.get(m).has(b))) blocco.push(b);
        }
        aggiungi(blocco);
        aggiungi([o, a]);
      }
    }
    for (const coal of Object.values(gioco.state.coal || {})) {
      const membri = (coal.m || []).filter((o) => alleanze.has(o));
      if (membri.every((o) => membri.every((a) => a === o || alleanze.get(o).has(a)))) aggiungi(membri);
    }
    return gruppi;
  }

  function controlloRegionale(gioco, aggiorna = false) {
    if (!gioco.settings.frontiSimultanei || !gioco.state?.owner) return [];
    const st = gioco.state, regioni = new Map(), domini = new Map(), geografia = new Map();
    for (const [id, o] of Object.entries(st.owner)) {
      const regione = regioneVittoria(id);
      if (regione == null || o == null) continue;
      if (!regioni.has(regione)) regioni.set(regione, []);
      if (!domini.has(o)) domini.set(o, []);
      geografia.set(id, regione);
      regioni.get(regione).push(id);
      domini.get(o).push(id);
    }
    const corse = [], precedente = st.corsaRegionale, serie = {};
    for (const [chiave, membri] of gruppiVittoria(gioco, domini)) {
      const insieme = new Set(membri);
      const controllo = {};
      for (const o of membri) for (const t of domini.get(o)) {
        const area = geografia.get(t);
        controllo[area] = (controllo[area] || 0) + 1;
      }
      const quote = Object.entries(controllo).map(([id, n]) => ({
        id, quota: n / regioni.get(id).length,
      })).sort((a, b) => b.quota - a.quota || a.id.localeCompare(b.id));
      const controllate = quote.filter((r) => r.quota > K.REG_QUOTA);
      if (!controllate.length) continue;
      const prima = precedente?.serie?.[chiave];
      const durate = Object.fromEntries(controllate.map(({ id }) => {
        const tenuti = prima?.[id] || 0;
        return [id, aggiorna && precedente?.round !== st.round ? (precedente?.round === st.round - 1 ? tenuti + 1 : 1) : tenuti];
      }));
      serie[chiave] = durate;
      const turniTenuti = Object.values(durate).sort((a, b) => b - a)[K.REG_N - 1] || 0;
      const o = membri.slice().sort((a, b) => domini.get(b).length - domini.get(a).length || a.localeCompare(b))[0];
      const candidati = quote.slice(0, K.REG_N).flatMap(({ id }) => regioni.get(id).filter((t) => insieme.has(st.owner[t])));
      const esposti = candidati.filter((t) => (gioco.adj?.[t] || []).some((v) => st.owner[v] != null && !insieme.has(st.owner[v])));
      const dove = [...new Set([...esposti, ...candidati])].slice(0, 8);
      corse.push({
        o, nome: membri.map((m) => gioco.name(m)).join(" + "), regioni: quote.filter((r) => r.quota > 0),
        servono: Math.max(0, K.REG_N - controllate.length), turniTenuti, turniServono: K.REG_T, dove,
        membri,
      });
    }
    if (aggiorna) st.corsaRegionale = { round: st.round, serie };
    return corse.sort((a, b) => b.turniTenuti - a.turniTenuti || a.servono - b.servono ||
      (b.regioni[K.REG_N - 1]?.quota || 0) - (a.regioni[K.REG_N - 1]?.quota || 0) ||
      b.regioni[0].quota - a.regioni[0].quota || a.o.localeCompare(b.o));
  }

  K.corsaVittoria = () => controlloRegionale(G).map(({ membri, ...corsa }) => corsa);


  const potenzaAttiva = (o) => typeof o === "string" && G.ownedBy(o).length > 0;
  const ideologia = (o) => {
    const gov = G.gov(o), nota = G.state.pol?.[o]?.ideo;
    return ({ C: "com", I: "isl", E: "isl", G: "mil", A: "mon" }[gov]) ||
      (gov === "D" ? (["naz", "con", "mil", "mon"].includes(nota) ? nota : "naz") : (nota || "lib"));
  };
  const alleabili = (a, b) => !G.atWar(a, b) && G.compat(ideologia(a), ideologia(b));
  const inCoppia = (membri, fn) => membri.every((a, i) => membri.slice(i + 1).every((b) => fn(a, b)));
  const alleatiPresenti = (ids) => Array.isArray(ids) ? [...new Set(ids)].filter(potenzaAttiva) : [];
  const viciniAttivi = (o, d) => G.frontier(o).some(([, a]) => G.state.owner[a] === d);
  const eventoDiplomatico = (text, membri, tipo = "ally") => ({
    type: tipo, o: membri[0], ids: membri.flatMap((o) => G.ownedBy(o)), text, minor: false,
  });

  Object.assign(K, {
    rispostaInvito(da, invitato, altri = []) {
      if (da === invitato || !potenzaAttiva(da) || !potenzaAttiva(invitato)) return { si: false, motivo: "Paese indisponibile" };
      if (G.atWar(da, invitato)) return { si: false, motivo: "Guerra con il proponente" };
      if (!alleabili(da, invitato)) return { si: false, motivo: "Governi incompatibili" };
      const invitati = alleatiPresenti(altri).filter((o) => o !== da && o !== invitato);
      if (invitati.length && invitati.every((o) => G.atWar(invitato, o))) return { si: false, motivo: "In guerra con gli altri invitati" };
      const comuni = G.wars(da).filter((o) => G.atWar(invitato, o)).length;
      const rapporti = invitati.reduce((n, o) => n + (G.atWar(invitato, o) ? -2 : G.rel(invitato, o)?.t === "ally" ? 1 : 0), 0);
      const carattere = { conq: 0.08, para: -0.16, opp: 0.04, prud: -0.04, paci: -0.12 }[G.state.lead?.[invitato]?.c] || 0;
      const p = Math.max(0.12, Math.min(0.92, 0.5 + 0.12 * comuni + 0.06 * rapporti + carattere +
        (viciniAttivi(da, invitato) ? 0.1 : 0) + (G.rel(da, invitato)?.t === "ally" ? 0.16 : 0)));
      const si = Math.random() < p;
      return { si, motivo: si ? (comuni ? "Nemici in comune" : "Interessi compatibili") :
        rapporti < 0 ? "Tensioni con gli invitati" : "Il governo preferisce restare fuori" };
    },

    formaCoalizione(da, membri) {
      const scartati = [], scelti = potenzaAttiva(da) ? [da] : [];
      for (const o of Array.isArray(membri) ? new Set(membri) : []) {
        if (o === da) continue;
        if (!potenzaAttiva(o)) scartati.push({ o, motivo: "Paese indisponibile" });
        else if (!scelti.length || !scelti.every((m) => alleabili(m, o))) scartati.push({ o, motivo: "Accordi incompatibili" });
        else scelti.push(o);
      }
      if (scelti.length < 2) return { ok: false, membri: scelti, scartati, evento: null };
      const fino = G.state.round + G.ts(30);
      inCoppia(scelti, (a, b) => {
        const patto = G.rel(a, b);
        if (patto?.t === "ally") patto.until = Math.max(patto.until ?? fino, fino);
        else G.setRel(a, b, { t: "ally", until: fino });
        return true;
      });
      return { ok: true, membri: scelti, scartati, evento: eventoDiplomatico(`Coalizione tra ${listIt(scelti.map((o) => G.name(o)))}`, scelti, "coal") };
    },

    pattoDifensivo(membri, turni) {
      const scelti = alleatiPresenti(membri).sort();
      if (scelti.length < 2 || scelti.length !== new Set(membri).size || !inCoppia(scelti, alleabili) ||
          !Number.isSafeInteger(turni) || turni <= 0) return { ok: false, evento: null };
      const patti = (G.state.pattiDifesa ||= {}), chiave = scelti.join("|");
      patti[chiave] = { membri: scelti, fino: Math.max(patti[chiave]?.fino || 0, G.state.round + turni - 1) };
      return { ok: true, evento: eventoDiplomatico(`Patto difensivo tra ${listIt(scelti.map((o) => G.name(o)))}`, scelti) };
    },

    idoneaUnione(membri) {
      const piano = pianoUnione(membri);
      if (!piano.ok) return { ok: false, motivo: piano.motivo, nome: null, territori: [], bandiera: null };
      const { nome, territori, flag, lead } = piano;
      return { ok: true, motivo: "", nome, territori, bandiera: window.FLAG_DATA?.[flag || META[G.home(lead)]?.f] || window.GD.fallbackFlag(lead) };
    },

    proponiUnione(membri) {
      const piano = pianoUnione(membri);
      if (!piano.ok) return { ok: false, o: null, nome: null, evento: null, motivo: piano.motivo };
      const consensi = piano.membri.every((o) => {
        const c = G.state.lead?.[o]?.c;
        return Math.random() < ({ conq: 0.56, para: 0.58, opp: 0.78, prud: 0.83, paci: 0.9 }[c] || 0.8);
      });
      if (!consensi) return { ok: false, o: null, nome: piano.nome, evento: null, motivo: "Almeno un governo ha rifiutato la fusione" };
      const evento = G.applicaFederazione(piano, piano.aggregati, new Set());
      return { ok: true, o: evento.o, nome: piano.nome, evento };
    },

    rinforzaVicino(o, minacciato) {
      if (o === minacciato || !potenzaAttiva(o) || !potenzaAttiva(minacciato) ||
          !viciniAttivi(o, minacciato) || G.atWar(o, minacciato)) return { ok: false, evento: null };
      const st = G.state, r = st.round;
      if (!G.wars(minacciato).length && !(st.crisi || []).some((c) => c.until >= r && (c.a === minacciato || c.b === minacciato))) {
        return { ok: false, evento: null };
      }
      const mappa = (st.rinforziVicini ||= {}), precedente = mappa[minacciato];
      const forze = precedente?.fino >= r ? precedente : { fino: r + 1, da: [] };
      if (forze.usato === r || forze.da.includes(o) || forze.da.length >= 2) return { ok: false, evento: null };
      forze.da.push(o);
      mappa[minacciato] = forze;
      const evento = eventoDiplomatico(`${G.name(o)} invia rinforzi a ${G.name(minacciato)}`, [minacciato, o], "viewer");
      return { ok: true, evento };
    },
  });

  function pianoUnione(membri) {
    const scelti = alleatiPresenti(membri);
    if (scelti.length < 3 || scelti.length !== new Set(membri).size) return { ok: false, motivo: "Servono almeno tre paesi attivi" };
    if (!inCoppia(scelti, alleabili)) return { ok: false, motivo: "I governi non sono compatibili" };
    const maturi = new Set([scelti[0]]);
    for (const a of maturi) for (const b of scelti) {
      const patto = a !== b && G.rel(a, b);
      if (patto?.t === "ally" && G.state.round - patto.since >= G.ts(20)) maturi.add(b);
    }
    if (maturi.size !== scelti.length) return { ok: false, motivo: "Serve un’alleanza consolidata tra tutti i membri" };
    const aggregati = {};
    for (const id in G.state.owner) (aggregati[G.state.owner[id]] ||= []).push(id);
    if (scelti.some((o) => aggregati[o].length > 12) || scelti.reduce((n, o) => n + aggregati[o].length, 0) > 30) {
      return { ok: false, motivo: "Il blocco supera le dimensioni di una federazione" };
    }
    const popolazione = (o) => aggregati[o].reduce((t, id) => t + META[id].pop, 0);
    scelti.sort((a, b) => popolazione(b) - popolazione(a) || a.localeCompare(b));
    return { ...G.descriviFederazione(scelti, aggregati, ideologia(scelti[0])), aggregati, ok: true };
  }

  Object.assign(G, {
    membriCoalizione(contro) {
      const membri = this.state.coal?.[contro]?.m;
      if (!membri || !potenzaAttiva(contro)) return [];
      const attivi = alleatiPresenti(membri).filter(o => o !== contro && this.atWar(o, contro));
      return attivi.length >= 2 ? attivi : [];
    },

    alleatiDifesa(o) {
      const st = this.state, alleati = new Set();
      for (const patto of Object.values(st.pattiDifesa || {})) {
        if (patto.fino < st.round || !patto.membri.includes(o)) continue;
        for (const a of patto.membri) if (a !== o && potenzaAttiva(a) && !this.atWar(a, o)) alleati.add(a);
      }
      return [...alleati];
    },

    bonusVicini(o) {
      const r = this.state.rinforziVicini?.[o];
      return r && r.fino >= this.state.round && r.usato == null ? 1 + 0.1 * r.da.filter(potenzaAttiva).length : 1;
    },

    // ---------- leader ----------
    lead(o) {
      const st = this.state;
      st.lead = st.lead || {};
      const l = st.lead[o];
      if (l && l.gov !== "Z" && this.gov(o) === "Z") return this.newLeader(o);
      return l || (st.lead[o] = this.newLeader(o));
    },
    newLeader(o) {
      const st = this.state, gv = this.gov(o), i = this.ideo(o);
      if (gv === "Z") return { n: SISTEMA, g: 0, c: "prud", i, gov: gv, since: st.round, end: null };
      const P = window.GD_POLITICA, K = this.founder(o);
      const pk = (P && CPOOL[P.CULT[K]]) || CONTP[META[K] && META[K].cont] || "lat", pool = POOL[pk];
      const dem = this.isDemGov(gv);
      const g = Math.random() < (dem ? 0.35 : 0.08) ? 1 : 0;
      const first = any(g ? pool.f : pool.m), last = any(pool.c);
      const ns = st.nations && st.nations[o] && st.nations[o].ns;
      return { n: pool.inv ? `${last} ${first}` : `${first} ${last}`, g, c: pickW(CARP[ns ? "ns" : i] || CARP.con), i, gov: gv, since: st.round, end: dem ? null : st.round + 25 + rnd(40) };
    },
    // albo dei leader della stagione: chi ha guidato un impero di almeno 6 territori, quando lascia il potere
    leadRecord(l, o, x) {
      if (!l || l.gov === "Z" || (l.peak || 0) < 6) return;
      const st = this.state;
      st.leadAlbo = st.leadAlbo || [];
      st.leadAlbo.push({ n: l.n, g: l.g, c: l.c, e: this.name(o), da: l.since, a: st.round, pk: l.peak, pl: l.plan ? l.plan.k : undefined, x });
      if (st.leadAlbo.length > 40) { st.leadAlbo.sort((a, b) => b.pk - a.pk); st.leadAlbo.length = 40; }
    },
    // i leader più temuti: in carica e passati, per grandezza dell'impero guidato (i conquistatori pesano di più)
    leadTop(n) {
      const st = this.state, out = [];
      for (const o in st.lead || {}) { const l = st.lead[o]; if (this.gov(o) !== "Z" && l.gov !== "Z" && (l.peak || 0) >= 6) out.push({ n: l.n, g: l.g, c: l.c, e: this.name(o), da: l.since, pk: l.peak, pl: l.plan ? l.plan.k : undefined, o }); }
      for (const x of st.leadAlbo || []) out.push(x);
      const sc = (x) => x.pk * (x.c === "conq" ? 1.6 : x.c === "para" ? 1.2 : 1) * (x.pl ? 1.3 : 1);
      return out.sort((a, b) => sc(b) - sc(a)).slice(0, n);
    },
    carName(c, g) { return CARN[c] ? CARN[c][g ? 1 : 0] : c; },
    leadCar(o) { const l = this.lead(o); return CARN[l.c][l.g]; },
    // per il sito: nome, carattere e piano del leader
    leadInfo(o) {
      if (this.gov(o) === "Z") return { n: SISTEMA, sistema: true };
      const l = this.settings.endings && this.state.lead && this.state.lead[o]; // solo se c'è già (episodi vecchi: niente)
      if (!l || l.gov === "Z") return null;
      return { n: l.n, car: CARN[l.c][l.g], c: l.c, plan: l.plan ? l.plan.k : null };
    },
    planOwned(o, k) {
      const own = this.state.owner;
      let n = 0, t = 0;
      for (const id in own) { if (k !== "mondo" && contK(id) !== k) continue; t++; if (own[id] === o) n++; }
      return t ? n / t : 0;
    },

    // elezioni, golpe, morte: chi guida l'impero cambia; i conquistatori delle potenze annunciano un piano
    rollLeaders(ev, used, agg) {
      const st = this.state, r = st.round, N = (x) => this.name(x);
      st.lead = st.lead || {};
      for (const o of Object.keys(st.lead)) if (!agg[o]) { if (st.lead[o].plan) st.pianoFine = r; this.leadRecord(st.lead[o], o, "sconfitto"); delete st.lead[o]; }
      // in Ultim'ora solo i leader delle 5 potenze più grandi (gli altri nel registro)
      const top5 = new Set(Object.keys(agg).sort((a, b) => agg[b].length - agg[a].length).slice(0, 5));
      for (const o of Object.keys(agg)) {
        const l = st.lead[o] || this.lead(o), gv = this.gov(o), i = this.ideo(o), dem = this.isDemGov(gv), p = this.pol(o);
        l.peak = Math.max(l.peak || 0, agg[o].length);
        const sig = agg[o].length >= 4 || this.isSig(o);
        let why = null;
        if (l.gov !== gv || l.i !== i) why = "change"; // elezioni vinte da un altro partito, golpe, rivoluzione
        else if (l.end != null && r >= l.end) why = "end"; // i capi dei regimi muoiono o lasciano
        else if (dem && p.lastE === r && l.since < r && Math.random() < 0.5) why = "vote"; // stesso partito, nuovo leader
        if (!why) continue;
        const nl = (st.lead[o] = this.newLeader(o));
        if (l.plan) st.pianoFine = r;
        const lost = l.plan ? `: svanisce il piano di dominare ${REG[l.plan.k]}` : "";
        const dies = why === "end" && Math.random() < 0.5;
        this.leadRecord(l, o, why === "end" ? (dies ? "morto" : "ritirato") : why === "vote" ? "sostituito" : "deposto");
        if (why === "end" && sig) ev.push({ type: "leader", o, ids: agg[o], minor: !l.plan && !top5.has(o), text: (dies ? `${N(o)}: muore ${l.n}, al potere dal round ${l.since}` : `${N(o)}: ${l.n} lascia il potere dopo ${r - l.since} round`) + lost });
        else if (lost && sig) ev.push({ type: "leader", o, ids: agg[o], minor: false, text: `${N(o)}: cade ${l.n}${lost}` });
        if (sig && ["conq", "para", "paci"].includes(nl.c)) ev.push({ type: "leader", o, ids: agg[o], minor: !top5.has(o) || nl.c === "para", text: `Nuovo leader ${this.prep("in", N(o))}: ${nl.n} (${CARN[nl.c][nl.g]})` });
      }
      // piani di conquista: solo un conquistatore alla guida di una grande potenza, uno alla volta nel mondo,
      // e dopo la fine di un piano passano almeno 20 anni prima del prossimo
      let attivi = Object.keys(agg).filter((o) => st.lead[o] && st.lead[o].plan).length;
      for (const o of Object.keys(agg)) {
        const l = this.lead(o), n = agg[o].length;
        if (l.c !== "conq") continue;
        if (l.plan) {
          if (l.plan.k !== "mondo" && this.planOwned(o, l.plan.k) >= 0.8) {
            const k0 = l.plan.k;
            l.plan = { k: "mondo", since: r };
            ev.push({ type: "plan", o, ids: agg[o], minor: false, text: `${N(o)} domina ${REG[k0]}: ${l.n} ora punta al mondo intero` });
          }
          continue;
        }
        if (attivi >= K.PIANI || r - (st.pianoFine || -99) < K.PIANO_GAP) continue;
        if (n < 10 || this.totals(o).pop < 100e6 || r - l.since < 3) continue;
        if (Math.random() > 0.08) continue;
        attivi++;
        if (this._dbg) this._dbg.piani = (this._dbg.piani || 0) + 1;
        let k = contK(this.capital(o));
        if (this.planOwned(o, k) >= 0.7) k = "mondo";
        l.plan = { k, since: r };
        ev.push({ type: "plan", o, ids: agg[o], minor: false, text: Math.random() < 0.5 ? `${l.n}, alla guida ${this.pa("di", N(o))}, annuncia il suo piano: dominare ${REG[k]}` : `${N(o)}: ${l.n} proclama la conquista ${REGD[k]}` });
        this.chron(o, ev[ev.length - 1].text, "plan");
      }
    },

    // ---------- regimi nazionalsocialisti ----------
    // raro: un paese nazionalista in crisi (sconfitte, crisi economica, governo debole) cade nelle mani del Partito
    // Nazionalsocialista. Nuovo nome, bandiera, leader aggressivo. Se il regime cade (golpe, rivoluzione) torna il nome di prima.
    isNs(o) { const n = this.state.nations && this.state.nations[o]; return !!(n && n.ns); },
    rollNs(ev, used, agg) {
      const st = this.state, r = st.round, N = (x) => this.name(x);
      for (const o of Object.keys(agg)) {
        if (used.has(o) || this.isNs(o) || agg[o].length < 4 || this.ideo(o) !== "naz" || this.custom[o]) continue;
        const p = this.pol(o), crisi = p.stab < 30 || p.lost >= 2 || this.activeMods(o).some((x) => x.m < 1);
        if (!crisi || Math.random() > K.NS_P) continue;
        const before = N(o);
        if (this.isDemGov(this.gov(o))) this.regimeChange(o, "N", null);
        const nat = (st.nations[o] = st.nations[o] || { home: this.home(o), born: r });
        nat.nsPrev = { n0: nat.n0, f0: nat.f0, n: nat.n, flag: nat.flag };
        const X = this.origName(this.founder(o));
        nat.ns = 1; nat.gov = "N"; nat.n0 = nat.n = "Stato Nazionalsocialista " + this.di(X); nat.f0 = nat.flag = NSFLAG; nat.tier = 0; delete nat.rule;
        p.ideo = "naz"; p.since = r; p.next = 0;
        st.lead = st.lead || {};
        if (st.lead[o]) this.leadRecord(st.lead[o], o, "deposto");
        st.lead[o] = this.newLeader(o);
        this.updateTitle(o, true);
        const text = `Il Partito Nazionalsocialista prende il potere ${this.prep("in", before)}: nasce ${N(o)}`;
        ev.push({ type: "coup", o, ids: agg[o], minor: false, text });
        this.chron(o, text, "coup");
        used.add(o);
        if (this._dbg) this._dbg.ns = (this._dbg.ns || 0) + 1;
      }
    },
    // il regime cade: si torna al nome e alla bandiera di prima (chiamata da regimeChange)
    nsEnd(o) {
      const nat = this.state.nations && this.state.nations[o];
      if (!nat || !nat.ns) return;
      const pv = nat.nsPrev || {};
      for (const k of ["n0", "f0", "n", "flag"]) { if (pv[k] != null) nat[k] = pv[k]; else delete nat[k]; }
      delete nat.ns; delete nat.nsPrev;
    },

    // ---------- paura: chi cresce troppo in fretta ----------
    // territori adesso e circa 8 round fa (dalla storia della stagione), calcolati una volta per round
    growth() {
      const st = this.state;
      if (this._grR === st.round && this._gr) return this._gr;
      const cnt = {};
      for (const id in st.owner) cnt[st.owner[id]] = (cnt[st.owner[id]] || 0) + 1;
      let then = null;
      for (let i = (st.hist || []).length - 1; i >= 0; i--) if (st.hist[i][0] <= st.round - 8) { then = st.hist[i][1]; break; }
      const g = {};
      for (const o in cnt) g[o] = { now: cnt[o], then: then ? then[o] || 1 : null };
      g._T = Object.keys(st.owner).length;
      this._grR = st.round; this._gr = g;
      return g;
    },
    rising(q) { const x = this.growth()[q]; return x && x.then != null && x.now >= 8 && x.now >= 1.6 * Math.max(3, x.then) ? x : null; },

    // ---------- pesi nella scelta degli scontri (modalità Storia) ----------
    leadDrive(o) {
      if (!this.settings.endings) return 1;
      const l = this.lead(o), p = this.pol(o), dem = this.isDemGov(this.gov(o));
      let w = DRIVE[l.c] || 1;
      if (l.plan) w *= 1.3;
      if (this.state.nations && this.state.nations[o] && this.state.nations[o].ns) w *= 1.3;
      if (dem && p.stab < 30 && (l.c === "opp" || l.c === "conq")) w *= 1.3; // guerra diversiva anche nelle democrazie
      return w;
    },
    // coppia attaccante-bersaglio: coalizioni, piani di conquista, paura di chi cresce
    pairW(o, q, edges) {
      if (!this.settings.endings) return 1;
      const lo = this.lead(o);
      let w = 1;
      if (this.membriCoalizione(q).includes(o)) w *= K.COAL_W; // la coalizione colpisce la minaccia
      if (this.membriCoalizione(o).includes(q)) w *= 1.5; // e la minaccia risponde
      if (lo.plan && (lo.plan.k === "mondo" || edges.some(([, d]) => contK(d) === lo.plan.k))) w *= 2.5;
      if (this.rising(q)) {
        const no = this.growth()[o], nq = this.growth()[q];
        if (no && nq && nq.now >= 0.6 * no.now) w *= lo.c === "para" ? 3 : 1.6;
      }
      // deterrenza: due grandi potenze (almeno il 10% del mondo a testa) evitano lo scontro diretto, salvo chi punta al mondo
      const gr = this.growth(), T = gr._T, no0 = gr[o], nq0 = gr[q];
      if (no0 && nq0 && no0.now >= 0.1 * T && nq0.now >= 0.1 * T && !(lo.plan && lo.plan.k === "mondo") && !this.atWar(o, q)) w *= K.DET;
      if (lo.c === "opp") { const no = this.growth()[o], nq = this.growth()[q]; if (no && nq && no.now >= 2 * nq.now) w *= 1.4; }
      return w;
    },
    // territorio da attaccare: la coalizione mira alla capitale, il conquistatore alle terre del suo piano
    edgeW(o, q) {
      if (!this.settings.endings) return null;
      const lo = this.lead(o);
      const capQ = this.membriCoalizione(q).includes(o) ? this.capital(q) : null;
      const near = capQ ? new Set([capQ, ...(this.adj[capQ] || [])]) : null;
      const pk = lo.plan && lo.plan.k !== "mondo" ? lo.plan.k : null;
      if (!near && !pk) return null;
      return (d) => (d === capQ ? K.CAP_W : near && near.has(d) ? 1 + (K.CAP_W - 1) * 0.4 : 1) * (pk && contK(d) === pk ? 2 : 1);
    },
    // casus belli dei leader: coalizione, piano, paura, crisi interna
    potWhy(o, q, ed) {
      if (!this.settings.endings) return null;
      const N = this.name(q), lo = this.lead(o);
      if (this.membriCoalizione(q).includes(o) && Math.random() < 0.75) return ed.some(([, d]) => d === this.capital(q)) ? `Attacco alla capitale: ${N}` : any([`Attacco mirato della coalizione: ${N}`, `Fronte della coalizione: ${N}`]);
      if (lo.plan && Math.random() < 0.6) return `Piano di conquista ${REGD[lo.plan.k]}: ${N}`;
      if (this.rising(q) && Math.random() < 0.6) { const no = this.growth()[o], nq = this.growth()[q]; if (no && nq && nq.now >= 0.6 * no.now) return any([`Guerra preventiva: ${N}`, `Minaccia crescente: ${N}`, `Fermare l'ascesa: ${N}`]); }
      if (this.pol(o).stab < 30 && Math.random() < 0.4) return `Guerra diversiva: ${N}`;
      return null;
    },

    // forza in battaglia: chi combatte su troppi fronti si indebolisce (−5% per ogni nemico oltre il terzo, max −20%);
    // i membri della coalizione combattono uniti contro la minaccia (+20%)
    pairMod(ao, d0) {
      if (!this.settings.endings || !window.GD_LORE) return null;
      const f = this.fronts(ao), g = this.fronts(d0), st = this.state;
      const ca = this.membriCoalizione(d0).includes(ao), cd = this.membriCoalizione(ao).includes(d0);
      const mc = (o) => (st.merc && st.merc[o] >= st.round ? 1.25 : 1); // mercenari degli spettatori: un solo scontro
      const a = (1 - f) * (ca ? K.COAL_B : 1) * mc(ao), d = (1 - g) * (cd ? K.COAL_B : 1) * mc(d0) * this.bonusVicini(d0);
      return a === 1 && d === 1 ? null : { a, d };
    },
    // dopo ogni scontro: i mercenari hanno combattuto e se ne vanno
    afterFight(f) {
      const st = this.state, r = st.rinforziVicini?.[f.do];
      if (r && r.fino >= st.round && r.usato == null) {
        r.usato = st.round;
        r.fino = st.round;
      }
      for (const [o, x] of Object.entries(st.rinforziVicini || {})) if (x.fino < st.round) delete st.rinforziVicini[o];
      for (const [k, patto] of Object.entries(st.pattiDifesa || {})) if (patto.fino < st.round) delete st.pattiDifesa[k];
      if (st.merc) {
        delete st.merc[f.ao]; delete st.merc[f.do];
        for (const o in st.merc) if (st.merc[o] < st.round) delete st.merc[o];
        if (!Object.keys(st.merc).length) delete st.merc;
      }
    },
    fronts(o) { const n = this.wars(o).length; return n > K.FR_N ? K.FR_P * Math.min(4, n - K.FR_N) : 0; },
    // etichette per la scheda della battaglia nel sito
    pairModInfo(o, other) {
      if (!this.settings.endings) return [];
      const out = [], f = this.fronts(o), st = this.state;
      if (f) out.push(["Guerra su più fronti", 1 - f]);
      if (this.membriCoalizione(other).includes(o)) out.push(["Fronte comune", K.COAL_B]);
      if (st.merc && st.merc[o] >= st.round) out.push(["Mercenari", 1.25]);
      return out;
    },

    // ---------- coalizioni per affinità ----------
    threat(x, agg, T) {
      const n = agg[x].length;
      if (n < 6) return false;
      if (this.lead(x).plan && n >= 10) return true;
      if (n >= K.THR * T) return true;
      const g = this.growth()[x];
      return !!(g && g.then != null && n >= 20 && n >= 2 * Math.max(3, g.then)); // crescita davvero eccezionale
    },
    rollCoalitions(ev, used, agg) {
      const st = this.state, r = st.round, N = (x) => this.name(x), T = Object.keys(st.owner).length;
      st.coal = st.coal || {};
      for (const X of Object.keys(st.coal)) {
        const c = st.coal[X];
        const left = c.m.filter((m) => agg[m] && m !== X);
        if (!agg[X]) {
          delete st.coal[X];
          if (left.length) ev.push({ type: "coal", o: left[0], ids: left.flatMap((m) => agg[m]), minor: false, text: `Vittoria della coalizione: cade ${this.sog(c.nome)}` });
          continue;
        }
        c.m = this.membriCoalizione(X); c.w = (c.w || []).filter((m) => agg[m] && this.rel(m, X)?.t === "ally"); c.nome = N(X);
        if (this.threat(X, agg, T)) c.ok = r;
        // carro del vincitore: chi tiene più di metà del mondo non si ferma più, la coalizione si sfalda
        if (agg[X].length >= K.SFALDA * T) {
          delete st.coal[X];
          ev.push({ type: "coal", o: X, ids: agg[X], minor: false, text: `La coalizione contro ${this.sog(N(X))} si sfalda: troppi passano dalla sua parte` });
          continue;
        }
        if (c.m.length < 2 || r - c.ok > 12) {
          delete st.coal[X];
          ev.push({ type: "coal", o: X, ids: agg[X], minor: true, text: `Si scioglie la coalizione contro ${this.sog(N(X))}` });
        }
      }
      if (st.finale || Object.keys(st.coal).length >= 2 || Math.random() > K.COAL_P) return;
      const cands = Object.keys(agg).filter((x) => !st.coal[x] && agg[x].length < K.SFALDA * T && this.threat(x, agg, T)).sort((a, b) => agg[b].length - agg[a].length);
      if (!cands.length) return;
      this.makeCoalition(cands[0], agg, ev, used);
    },
    // fuga di notizie degli spettatori: i vicini scoprono i piani del conquistatore e si coalizzano subito
    forceCoalition(X, ev) {
      const st = this.state, agg = {};
      for (const id in st.owner) (agg[st.owner[id]] = agg[st.owner[id]] || []).push(id);
      st.coal = st.coal || {};
      if (!agg[X] || st.coal[X]) return false;
      return this.makeCoalition(X, agg, ev, new Set());
    },
    makeCoalition(X, agg, ev, used) {
      const st = this.state, r = st.round, N = (x) => this.name(x);
      const iX = this.ideo(X), join = [], side = [];
      for (const y of this.neighbors(X, agg)) {
        if (!agg[y] || st.coal[y] || (agg[y].length < 2 && this.totals(y).pop < 10e6)) continue; // isolette e microstati restano fuori
        const rel = this.rel(y, X), ly = this.lead(y);
        if (rel && rel.t === "ally") continue; // già alleato della minaccia: resta con lei
        // affinità: governo compatibile e niente paranoia → i piccoli si schierano con il più forte
        if (this.compat(this.ideo(y), iX) && ly.c !== "para" && agg[y].length * 3 < agg[X].length && Math.random() < 0.6) { if (!rel) side.push(y); continue; }
        if (rel && rel.t !== "war" && !["para", "conq"].includes(ly.c)) continue; // trattato con la minaccia: neutrale
        if (ly.c === "paci" && Math.random() < 0.5) continue;
        join.push(y);
      }
      if (join.length < 2) return false;
      join.sort((a, b) => agg[b].length - agg[a].length);
      const m = [];
      for (const y of join) {
        if (m.every(other => !this.atWar(y, other))) m.push(y);
        if (m.length === 6) break;
      }
      if (m.length < 2) return false;
      for (let i = 0; i < m.length; i++) for (let j = i + 1; j < m.length; j++) this.setRel(m[i], m[j], { t: "ally", until: r + this.ts(40) });
      for (const y of m) if (!this.atWar(y, X)) this.setRel(y, X, { t: "war", n: 0, s: {} });
      for (const y of side.slice(0, 3)) this.setRel(y, X, { t: "ally", until: r + this.ts(40) });
      st.coal[X] = { m, w: side.slice(0, 3), since: r, ok: r, nome: N(X) };
      for (const y of [X, ...m]) used.add(y);
      const txt = Math.random() < 0.5 ? `Grande coalizione contro ${this.sog(N(X))}: ${listIt(m.map(N))}` : `Nasce la coalizione contro ${this.sog(N(X))}: ${listIt(m.map(N))}`;
      ev.push({ type: "coal", o: m[0], ids: [...agg[X], ...m.flatMap((y) => agg[y])], minor: false, text: txt });
      this.chron(X, txt, "coal");
      const sd = st.coal[X].w;
      if (sd.length) ev.push({ type: "ally", o: X, ids: [...agg[X], ...sd.flatMap((y) => agg[y])], minor: !this.isSig(X), text: `${listIt(sd.map(N))} ${sd.length > 1 ? "si schierano" : "si schiera"} con ${this.sog(N(X))}` });
      return true;
    },

    // ---------- pace e guerra totale ----------
    rollPace(ev, used, agg) {
      const st = this.state, r = st.round, N = (x) => this.name(x), d = (st.dip = st.dip || {});
      const owners = Object.keys(agg), T = Object.keys(st.owner).length;
      // guerra totale: un conquistatore che punta al mondo e ne ha già metà fa saltare tutti i trattati
      if (!st.finale) {
        const big = owners.sort((a, b) => agg[b].length - agg[a].length)[0], l = big && this.lead(big);
        if (l && l.plan && l.plan.k === "mondo" && agg[big].length >= 0.5 * T) {
          st.finale = r; st.finaleBy = big;
          for (const k of Object.keys(d)) {
            const [a, b] = k.split("|");
            if (d[k].t !== "war" && st.associati?.[a] !== b && st.associati?.[b] !== a) delete d[k];
          }
          const t = `Guerra totale: ${N(big)} punta al mondo, decaduti tutti i trattati`;
          ev.push({ type: "war", o: big, ids: Object.values(agg).flat(), minor: false, text: t });
          this.chron(big, t, "war");
          return;
        }
      } else if (st.finaleBy && (!agg[st.finaleBy] || !this.lead(st.finaleBy).plan)) {
        if (agg[st.finaleBy]) ev.push({ type: "peace", o: st.finaleBy, ids: agg[st.finaleBy], minor: false, text: `Fine della guerra totale: ${N(st.finaleBy)} rinuncia al dominio del mondo` });
        delete st.finale; delete st.finaleBy;
      }
      if (st.finale) return;
      // congresso di pace: poche potenze rimaste, nessun conquistatore con un piano, nessuna coalizione in armi
      if (owners.length > 16 || Object.keys(st.coal || {}).length) return;
      if (owners.some((o) => this.lead(o).plan)) return;
      if (Math.random() > 0.08) return;
      let n = 0;
      for (const a of owners) for (const b of this.neighbors(a, agg)) {
        if (a >= b || !agg[b]) continue;
        const x = this.rel(a, b);
        if (x && (x.t === "ally" || x.indipendenza >= r)) continue;
        this.setRel(a, b, { t: "peace", until: r + (K.PACE_GEN || this.ts(100)) });
        n++;
      }
      if (!n) return;
      const t = `Congresso di pace: ${owners.length} potenze firmano la pace generale`;
      ev.push({ type: "peace", o: owners[0], ids: Object.values(agg).flat(), minor: false, text: t });
      this.chron(owners[0], t, "peace");
    },
    // tutti i confini sono coperti da trattati: li rompe qualcuno solo se il suo leader lo vuole (altrimenti round di pace)
    breachPick(blocked) {
      const by = {};
      for (const b of blocked) (by[b[0]] = by[b[0]] || []).push(b);
      const w = {};
      for (const o in by) {
        const l = this.lead(o), dem = this.isDemGov(this.gov(o));
        const p = Math.min(0.9, (BREACH[l.c] || 0.1) * (dem ? 0.5 : 1) * (l.plan ? 1.6 : 1));
        if (Math.random() < p) w[o] = p;
      }
      const ks = Object.keys(w);
      if (!ks.length) return null;
      const o = pickW(w);
      return any(by[o]);
    },
    // nessuno attacca: il round passa senza battaglie (non è la fine della partita)
    calmRound() {
      const st = this.state;
      if (!this.settings.endings || this.owners().length <= 1) return false;
      if (st.fight === 0) st.calm = true;
      st.fight = this.settings.fightsPerRound;
      return true;
    },

    coldPact(top, r) {
      for (let i = 0; i < top.length; i++) for (let j = i + 1; j < top.length; j++) {
        const x = this.rel(top[i], top[j]);
        if (!x || x.t === "war") this.setRel(top[i], top[j], { t: "peace", until: r + K.EQ_N + 10 });
      }
    },
    // ---------- finali ----------
    checkEnd(ev) {
      const st = this.state, r = st.round, N = (x) => this.name(x);
      const cnt = {};
      for (const id in st.owner) cnt[st.owner[id]] = (cnt[st.owner[id]] || 0) + 1;
      const T = Object.keys(st.owner).length, rank = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a]);
      if (rank.length <= 1) return;
      const end = (kind, podio, text) => {
        st.over = { winner: podio[0], round: r, total: st.total, kind, podio };
        ev.push({ type: "end", o: podio[0], ids: Object.keys(st.owner), minor: false, text });
        this.chron(podio[0], text, "end");
      };
      // pace universale: round di fila senza battaglie
      if (st.calm) { st.calmN = (st.calmN || 0) + 1; delete st.calm; } else st.calmN = 0;
      const dom = cnt[rank[0]] >= 0.6 * T; // un impero tiene già più di metà del mondo: le ultime terre si sottomettono
      if (st.calmN >= K.PACE_N) return dom ? end("impero", [rank[0]], `${N(rank[0])} domina il mondo: le ultime terre libere si sottomettono`) : end("pace", rank.slice(0, 3), `Pace universale: dopo ${st.calmN} round senza battaglie le potenze depongono le armi`);
      if (st.calmN >= 2) ev.push({ type: "peace", o: rank[0], ids: [], minor: st.calmN % 3 !== 2, text: `Il mondo in pace: ${st.calmN} round senza battaglie` });
      // equilibrio delle potenze: 3-5 superpotenze (almeno l'8% a testa, insieme il 40%, nessuna oltre il 45%) che reggono 25 round
      const top = rank.filter((o) => cnt[o] >= K.EQ_MIN * T).slice(0, 6);
      const sum = top.reduce((s, o) => s + cnt[o], 0);
      const ok = top.length >= 3 && top.length <= 5 && sum >= K.EQ_SUM * T && cnt[top[0]] < K.EQ_MAX * T;
      const eq = st.eq;
      if (eq) eq.m = eq.m.filter((o) => cnt[o] >= K.EQ_MIN * T); // chi crolla esce dal patto, gli altri restano
      if (ok && eq && eq.m.length >= 3) {
        if (r - eq.since >= K.EQ_N) return end("equilibrio", top, `Equilibrio delle potenze: ${listIt(top.map(N))} si spartiscono il mondo`);
        for (const o of top) if (!eq.m.includes(o)) { this.coldPact(top, r); eq.m.push(o); } // una nuova potenza entra nel patto
      } else if (ok) {
        // guerra fredda: le superpotenze firmano la non aggressione e si contendono solo i paesi minori
        st.eq = { m: top.slice(), since: r };
        if (this._dbg) this._dbg.nasce = (this._dbg.nasce || 0) + 1;
        this.coldPact(top, r);
        ev.push({ type: "eq", o: top[0], ids: top.flatMap((o) => this.ownedBy(o)), minor: false, text: `Guerra fredda: ${listIt(top.map(N))} si spartiscono le sfere d'influenza` });
        this.chron(top[0], ev[ev.length - 1].text, "eq");
      } else {
        if (eq && this._dbg) { const why = !ok ? (top.length < 3 ? "poche" : top.length > 5 ? "troppe" : sum < K.EQ_SUM * T ? "somma" : "dominante") : "membro"; this._dbg[why] = (this._dbg[why] || 0) + 1; }
        delete st.eq;
      }
      const regionale = this.settings.finaleRegionale !== false && controlloRegionale(this, true).find((c) => c.turniTenuti >= K.REG_T);
      if (regionale) {
        const podio = [regionale.o, ...regionale.membri.filter((o) => o !== regionale.o)];
        return end("regionale", podio, `${regionale.nome} vince la stagione per controllo regionale`);
      }
      // stagione troppo lunga: si chiude con il podio delle potenze
      if (r >= K.FINE_MAX && dom) end("impero", [rank[0]], `${N(rank[0])} domina il mondo: le ultime terre libere si sottomettono`);
      else if (r >= K.FINE_MAX) end("equilibrio", rank.slice(0, Math.min(3, rank.length)), `Equilibrio delle potenze: ${listIt(rank.slice(0, 3).map(N))} si spartiscono il mondo`);
    },
  });
})();
