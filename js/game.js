// Alea Mundi — regole, stato della partita, salvataggi
(function () {
  const GD = (window.GD = window.GD || {});
  const META = window.GEO_DATA.meta;
  const IDS = Object.keys(META);
  // Articoli dei nomi geografici. Le eccezioni sono indicate per sigla, anche per dipendenze e regioni.
  const ARTICOLI = {
    '': 'AND ABW AIA ATG ART BLZ BLM BOU BRB BRN CPV CUW CUB CYP CYN DJI DMA GIB GRD GGY GUM HTI HKG ISR JEY KIR KNA LCA LIE MAC MAF MCO MLT MSR MYT NIU NRU PLW PRI SGP SHN SLV SMR SPM STP SXM TLS TON TTO TUV TWN VCT VUT WLF WSM',
    il: 'BFA BWA CAN CRI GHA GTM KEN MWI NIC NGA PAN RWA UGA',
    la: 'COD REU SLE',
    "l'": 'HND',
    lo: 'LKA',
    i: 'BES EUS NLD TCA',
    gli: 'USA ARE',
    le: 'ALD ASM AZR BHS CNR COK COM CYM FJI FLA FLK FRO HAW MDV MHL MNP PHL SLB SYC VGB VIR',
  };
  const perSigla = Object.fromEntries(Object.entries(ARTICOLI).flatMap(([art, ids]) => ids.split(' ').map(id => [id, art])));
  const aliases = { GBR: 'Gran Bretagna', MCO: 'Monaco' };
  const vocali = /^[AEIOUÀÈÉÌÒÙ]/i, articoloLo = /^(Z|S[^aeiou]|Gn|Ps|X|Y)/;
  const geoArt = new Map(IDS.flatMap(id => {
    const n = META[id].n, prima = n.split(/[\s-]/)[0];
    const a = (id === 'MCO' ? 'il' : perSigla[id]) ?? (vocali.test(n) ? "l'" :
      /^Isola\b|^(?:Terr|Rep)\./.test(n) || /a$/.test(prima) ? 'la' : articoloLo.test(n) ? 'lo' : 'il');
    return [[n, a], ...(aliases[id] ? [[aliases[id], id === 'GBR' ? 'la' : '']] : [])];
  }));
  const PREP = {
    in: ['nel', 'nello', 'nella', "nell'", 'nei', 'negli', 'nelle'],
    da: ['dal', 'dallo', 'dalla', "dall'", 'dai', 'dagli', 'dalle'],
    a:  ['al', 'allo', 'alla', "all'", 'ai', 'agli', 'alle'],
    di: ['del', 'dello', 'della', "dell'", 'dei', 'degli', 'delle'],
    su: ['sul', 'sullo', 'sulla', "sull'", 'sui', 'sugli', 'sulle'],
  };
  const articoli = ['il', 'lo', 'la', "l'", 'i', 'gli', 'le'];
  const unisci = (prefisso, nome) => prefisso ? prefisso + (prefisso.endsWith("'") ? '' : ' ') + nome : nome;
  // La grafia precedente serve solo a ritrovare le bandiere generate prima della correzione.
  const NOART_LEGACY = /^(Cuba|Malta|Cipro|Singapore|Monaco|San|Santa|Sant'|Saint|Sint|Taiwan|Gibuti|Hong|Macao|Gibilterra|Tonga|Samoa|Nauru|Tuvalu|Kiribati|Vanuatu|Palau|Timor|Barbados|Guernsey|Jersey|Aruba|Curaçao|Montserrat|Anguilla|Niue|Guam|Mayotte|Grenada|Dominica|Giamaica|Trinidad|Tokelau|Pitcairn|Bonaire|Israele|Haiti|Mauritius|Tahiti|Gran Bretagna|Rep\.|Terr\.)/;
  const MAPFLAGS = new Set(["u-maghreb", "b-af"]); // bandiere che disegnano una cartina dei territori (vedi mapOk)
  GD.META = META;
  GD.IDS = IDS;

  const DEFAULTS = {
    fightsPerRound: 3,
    autoNextRound: false,
    speed: 1,
    atkDice: 3,
    defDice: 3,
    sides: 6,
    diceMode: "diff", // diff (originale: differenza per coppia) | pairs (+1 a coppia) | sum
    pairTie: "none", // none | defender
    tieRule: "reroll", // reroll | defender | attacker
    multBasis: "pop", // pop | area | count | none
    tiers: {
      pop: [[0, 1.0], [10e6, 1.1], [50e6, 1.2], [100e6, 1.3], [250e6, 1.4], [500e6, 1.5], [1e9, 1.6]],
      area: [[0, 1.0], [100e3, 1.1], [500e3, 1.2], [1.5e6, 1.3], [5e6, 1.4], [12e6, 1.5]],
      count: [[1, 1.0], [3, 1.1], [6, 1.2], [12, 1.3], [25, 1.4], [50, 1.5]],
    },
    defenseBonus: 1.0,
    takes: "empire", // empire (scelta di Andrea: l'impero è un pezzo unico) | country (un paese alla volta, come l'originale)
    defenderTakes: true,
    capitalFall: "all", // all (chi prende la capitale prende tutto l'impero) | real (l'impero perde la capitale e si riorganizza)
    allyDice: false,
    rivals: false, // rivalità storiche: chi si scontra spesso diventa nemico giurato (partita pubblica e libera) // true: ogni alleato vicino al fronte tira un dado in più (max 2), contano i 3 migliori (solo con diceMode sum)
    defTake: "block", // block (il difensore che vince prende il blocco dell'attaccante) | one (solo il territorio da cui parte l'attacco)
    attackerPick: "empire", // empire | country | pop | area | underdog
    seaLinks: true,
    seaKm: 150,
    events: { on: true, freq: 1, secession: true, revolt: true, civil: true, merge: true, coup: true, fortune: true, politics: true, diplomacy: true, economy: false },
    include: { dep: true, df: true, nr: true, ind: false },
    projection: "naturalEarth",
    camera: true,
    dimOthers: true,
    showNames: "fight", // never | fight (solo i due contendenti) | always
    v2: true,
    v3: true,
    v5: true,
    quality: "media", // alta | media | bassa
    sound: true,
    fav: null,
    ascent: true,
    view: "flags",
  };

  // chiavi dei salvataggi (Andrea 18/11: il vecchio nome del gioco sparisce ovunque): quelle vecchie si copiano una volta
  const LS = { settings: "aleamundi.settings", custom: "aleamundi.custom", save: "aleamundi.save" };
  try { for (const k of Object.values(LS)) { const v = "geo" + "dadi" + k.slice(k.indexOf(".")); if (localStorage.getItem(k) == null && localStorage.getItem(v) != null) { localStorage.setItem(k, localStorage.getItem(v)); localStorage.removeItem(v); } } } catch (e) { /* niente */ }
  const lsGet = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const clone = (o) => JSON.parse(JSON.stringify(o));
  function merge(base, over) {
    const out = clone(base);
    if (!over) return out;
    for (const k of Object.keys(over)) {
      if (over[k] && typeof over[k] === "object" && !Array.isArray(over[k]) && out[k] && typeof out[k] === "object" && !Array.isArray(out[k])) out[k] = merge(out[k], over[k]);
      else if (k in out) out[k] = over[k];
    }
    return out;
  }
  const rnd = (n) => Math.floor(Math.random() * n);
  const any = (l) => l[rnd(l.length)]; // una variante a caso: lo spettatore non legge sempre la stessa frase
  // Chi parte come paese a sé: solo stati sovrani, stati de facto (Taiwan, Kosovo…) e non riconosciuti davvero indipendenti oggi (Transnistria, Abcasia, Ossezia del Sud).
  // Dipendenze, Artsakh (sciolto nel 2023), Doneck e Lugansk (annesse nel 2022) partono dentro il paese madre.
  const inside = (id) => { const c = META[id].cat; return c === "ind" || c === "dep" || ["ART", "DNR", "LNR"].includes(id); };
  // mai indipendenti, nemmeno con gli eventi (regioni, Hong Kong, Macao, Åland, basi e isole che vogliono restare col paese madre)
  const NEVER = new Set(["HKG", "MAC", "ALD", "IOT", "GIB", "FLK", "SHN", "NFK",
    // territori d'oltremare ed exclave ritagliati dal paese madre (Guyana francese, Canarie, Kaliningrad…)
    "GUF", "MTQ", "GLP", "REU", "MYT", "CNR", "CEU", "AZR", "MDR", "BES", "KGD", "NAX", "MUS"]);
  const never = (id) => META[id].cat === "ind" || NEVER.has(id);
  function pickWeighted(items, w) {
    let tot = 0;
    for (const x of items) tot += w(x);
    let r = Math.random() * tot;
    for (const x of items) { r -= w(x); if (r <= 0) return x; }
    return items[items.length - 1];
  }
  const pickObj = (w) => pickWeighted(Object.keys(w).filter((k) => w[k] > 0), (k) => w[k]);
  const RIV_N = 3, RIV_W = 2, RIV_GAP = 60; // rivalità: scontri per nascere, peso nella scelta, pausa (ts) che azzera il conto
  const listIt = (a) => (a.length > 1 ? a.slice(0, -1).join(", ") + " e " + a[a.length - 1] : a[0] || "");

  const G = (GD.game = {
    DEFAULTS,
    settings: merge(DEFAULTS, (function (s) {
      // aggiornamento impostazioni salvate alla v2: regole del video originale, nomi solo negli scontri
      if (s && !s.v2) { s.diceMode = "diff"; if (s.tiers) delete s.tiers.pop; s.showNames = "fight"; s.v2 = true; }
      if (s && !s.v3) { s.seaKm = 150; s.v3 = true; }
      if (s && !s.v5) { s.takes = "empire"; s.v5 = true; }
      return s;
    })(lsGet(LS.settings))),
    custom: lsGet(LS.custom) || {},
    state: null,
    adj: {},

    saveSettings() { lsSet(LS.settings, this.settings); },
    resetSettings() { this.settings = clone(DEFAULTS); this.saveSettings(); },
    saveCustom() { return lsSet(LS.custom, this.custom); },
    save() { return lsSet(LS.save, this.state); },

    // ---------- identità ----------
    nation(id) { return this.state && this.state.nations && this.state.nations[id]; },
    name(id) {
      const n = this.nation(id);
      return this.custom[id]?.name || (n?.n ? this.countryTitle(id, n.n) : (META[id]?.n || id));
    },
    countryTitle(id, title, legacy = false) {
      const n = this.nation(id);
      if (!n || this.custom[id]?.name || /^(u:|c:)/.test(n.rule || '') ||
          ['Regno di Gran Bretagna', 'Repubblica di Cina'].includes(title)) return title;
      const founder = this.founder(id);
      if (title === window.GD_LORE?.COMNAME[founder]) return title;
      if (n.rule?.startsWith('p:')) {
        const partner = n.rule.slice(2), now = this.pairPlace(founder, partner), old = this.pairPlace(founder, partner, true);
        const ending = [now, old].find(place => title.endsWith(' ' + place));
        return ending ? title.slice(0, -ending.length) + (legacy ? old : now) : title;
      }
      const name = this.stateName(founder), now = this.di(name), old = this.legacyPlace(founder);
      const endings = [now, old, this.legacyDi(name), 'di ' + name];
      const ending = endings.find(x => title.endsWith(' ' + x));
      return ending ? title.slice(0, -ending.length) + (legacy ? old : now) : title;
    },
    flagName(id) {
      const insegna = this.insegnaMovimento(id);
      if (insegna?.tipo === 'composta') return insegna.nome;
      const title = this.nation(id)?.n || META[id]?.n || id;
      return this.custom[id]?.name || (this.countryTitle(id, title) === title ? this.countryTitle(id, title, true) : title);
    },
    origName(id) { return META[id] ? META[id].n : id; },
    insegnaMovimento(id) {
      const n = this.nation(id), FM = GD.flagMovimento;
      if (!n || !FM) return null;
      if (n.insegna) return n.insegna;
      const paese = this.founder(id), governoFondatore = window.GD_POLITICA?.GOV[paese] || 'R';
      if (n.ns) return { tipo: 'ns', id: paese, prima: { gov: n.nsPrev?.gov || governoFondatore,
        insegna: { tipo: 'base', id: paese, base: n.nsPrev?.flag || n.nsPrev?.f0 || '=' + paese } } };
      if (n.gov === 'N' && n.kind === 'coup') return {
        tipo: paese === 'CHN' ? 'base' : 'naz', id: paese, base: FM.neutra(paese, 'N'),
        prima: { gov: governoFondatore, insegna: { tipo: 'base', id: paese, base: n.f0 || '=' + paese } },
      };
      return null;
    },
    rilevaInsegna(id) {
      const n = this.nation(id), i = this.insegnaMovimento(id);
      if (i) return i;
      const paese = this.founder(id), base = n?.flag || '=' + paese;
      const archivio = this.libFlag(id);
      if (archivio) return { tipo: 'base', id: paese, base: archivio };
      return this.composesFlag(id) ? { tipo: 'composta', id: paese, base, nome: this.flagName(id), info: this.compInfo(id) } :
        { tipo: 'base', id: paese, base };
    },
    fonteInsegna(base) {
      if (!base) return '';
      if (base[0] === '=') return window.FLAG_DATA?.[META[base.slice(1)]?.f] || '';
      return window.FLAG_DATA?.[base] || (/^data:image\//i.test(base) ? base : '');
    },
    adottaInsegna(o, da, a, precedente, tipoForzato) {
      const FM = GD.flagMovimento, n = this.nation(o);
      if (!FM || !n || this.custom[o]?.flag || (da === a && !tipoForzato && precedente?.tipo !== 'ns')) return;
      const paese = this.founder(o), tipo = tipoForzato || FM.tipo(a), base = FM.neutra(paese, a);
      const prima = precedente?.prima;
      const famiglia = FM.famiglia(a), vecchiaFamiglia = FM.famiglia(da);
      let ripristino = false;
      if (!tipoForzato && prima && (a === prima.gov ||
          (!tipo && famiglia === FM.famiglia(prima.gov)))) {
        n.insegna = prima.insegna;
        ripristino = true;
      } else if (['CHN', 'RUS', 'DEU'].includes(paese) && da === 'C' && famiglia === 'laica' && !tipoForzato && tipo !== 'rivoluzione') {
        n.insegna = { tipo: 'base', id: paese, base, prima: { gov: da, insegna: precedente } };
      } else if (tipo) {
        n.insegna = { tipo, id: paese, base, prima: { gov: da, insegna: precedente } };
      } else if (precedente && (vecchiaFamiglia !== famiglia || FM.tipo(da) || precedente.tipo === 'ns')) {
        const propria = precedente.tipo === 'base' && precedente.base === base;
        if (propria) return;
        n.insegna = { tipo: base ? 'base' : 'civile', id: paese, base };
      } else return;
      const conservata = !ripristino && base && ["giunta", "nazionale"].includes(tipo) &&
        ["base", "giunta", "nazionale"].includes(precedente?.tipo) && precedente.base === base &&
        this.membriBandieraUnione(o, this.ownedBy(o)).length === 1;
      if (conservata) return;
      const nota = this.name(o) + (ripristino ? ': ripristinata la bandiera precedente' : ': adottata una nuova bandiera');
      this.state.news?.unshift({ r: this.state.round, at: this.state.total, text: nota, o, type: 'bandiera' });
      this.chron(o, nota, 'bandiera');
    },
    flagSrc(id) {
      const c = this.custom[id];
      if (c && c.flag) return c.flag;
      const storica = this.bandieraStorica(id);
      if (storica) return storica;
      const insegna = this.insegnaMovimento(id);
      if (insegna) {
        const { tipo, base } = insegna, fonte = this.fonteInsegna(base);
        if (tipo === 'composta') return (GD.flagComp && this.bandieraComposta(id)) || fonte || GD.fallbackFlag(id);
        if (tipo === 'base') return fonte || GD.flagMovimento.disegna(insegna.id, 'civile');
        const info = this.identitaBandiera(id);
        const membri = this.membriBandieraUnione(id, info.territori);
        const members = membri.includes(insegna.id) ? [insegna.id, ...membri.filter((m) => m !== insegna.id)] : membri;
        return GD.flagMovimento.disegna(insegna.id, tipo, fonte, {
          ...info, members, nome: this.flagName(id), faith: this.religion(id),
        });
      }
      const lf = this.libFlag(id);
      if (lf) return lf;
      const n = this.nation(id);
      if (GD.flagComp && this.composesFlag(id)) { const cf = this.bandieraComposta(id); if (cf) return cf; }
      if (n && n.flag) {
        const f = n.flag;
        if (f[0] === "=") return (META[f.slice(1)] && window.FLAG_DATA[META[f.slice(1)].f]) || GD.fallbackFlag(id);
        if (/^[hub]-/.test(f)) {
          // bandiera con cartina e territori che non corrispondono (anche nelle partite già in corso, prima del controllo):
          // torna la bandiera del fondatore (Andrea 13/11/2026, Unione del Maghreb Arabo senza il Sahara Occidentale)
          if (MAPFLAGS.has(f) && !this.mapOk(f, this.ownedBy(id))) {
            const b = this.baseOf(id).flag;
            if (b && b !== f && !MAPFLAGS.has(b)) {
              if (b[0] === "=") return (META[b.slice(1)] && window.FLAG_DATA[META[b.slice(1)].f]) || GD.fallbackFlag(id);
              return /^[hub]-/.test(b) ? window.FLAG_DATA[b] || GD.fallbackFlag(id) : b;
            }
            return (META[id] && window.FLAG_DATA[META[id].f]) || GD.fallbackFlag(id);
          }
          return window.FLAG_DATA[f] || GD.fallbackFlag(id);
        }
        return f;
      }
      const f = META[id] && META[id].f;
      return (f && window.FLAG_DATA[f]) || GD.fallbackFlag(id);
    },
    // pezzo d'impero "raggiungibile a piedi" che contiene id: territori dello stesso padrone collegati via terra.
    // Le isole senza confini di terra con l'impero si uniscono al pezzo più vicino via mare (entro 400 km): Corsica con la Francia,
    // Giappone con la Corea; la Guyana francese invece resta un pezzo a sé, separato dalla Francia europea.
    block(id, o) {
      const own = this.state.owner;
      if (own[id] !== o) return [id];
      const mine = this.ownedBy(o);
      if (mine.length <= 1) return mine;
      const comp = {};
      let n = 0;
      for (const s0 of mine) {
        if (comp[s0] != null) continue;
        const q = [s0]; comp[s0] = n;
        while (q.length) { const x = q.pop(); for (const y of (META[x] && META[x].land) || []) if (own[y] === o && comp[y] == null) { comp[y] = n; q.push(y); } }
        n++;
      }
      if (n > 1) {
        for (const s0 of mine) {
          const md = META[s0];
          if (!md || (md.land || []).some((y) => own[y] === o)) continue;
          let best = null, bd = 401;
          for (const [y, d] of md.sea || []) if (own[y] === o && d < bd && comp[y] !== comp[s0]) { best = y; bd = d; }
          if (best) { const from = comp[s0], to = comp[best]; for (const z of mine) if (comp[z] === from) comp[z] = to; }
        }
      }
      return mine.filter((x) => comp[x] === comp[id]);
    },
    // capitale di un impero: il suo territorio più popoloso (il potere si sposta dove c'è più gente:
    // se Dominica conquista la Francia, la capitale diventa la Francia, non un'isola dei Caraibi)
    // capitale: il territorio più popoloso dell'impero; quella attuale resta finché ha almeno il 40% della popolazione
    // del più popoloso (niente cambi a ogni conquista). Prima restava sempre sull'isola del fondatore: gli imperi nati
    // da un microstato perdevano tutto solo se si prendeva quell'isola (vincitori di stagione quasi sempre isole).
    capital(o) {
      const h = this.home(o);
      if (this.settings.imperiLive || this.state.domini) return h;
      let best = h;
      for (const id of this.ownedBy(o)) if (!best || META[id].pop > META[best].pop) best = id;
      return h && best && META[h].pop >= 0.4 * META[best].pop ? h : best;
    },
    // cosa prende il difensore se respinge l'attacco
    repelTake(f) {
      const s = this.settings;
      return s.takes === "empire" && s.defTake !== "one" ? this.takeBlock(f.a, f.ao) : [f.a];
    },
    // Andrea 23/11: sui fronti simultanei è in gioco soltanto il territorio di confine, mai la capitale.
    postaFronte(f) {
      return {
        attacco: this.capital(f.do) === f.d ? [] : [f.d],
        difesa: this.settings.defenderTakes && this.capital(f.ao) !== f.a ? [f.a] : [],
      };
    },
    // cosa si prende vincendo in modalità impero: il pezzo raggiungibile a piedi; se in quel pezzo c'è la capitale crolla tutto l'impero
    takeBlock(id, o) {
      const b = this.block(id, o);
      return b.includes(this.capital(o)) && this.settings.capitalFall !== "real" ? this.ownedBy(o) : b;
    },
    // raccolta bandiere (flaglib.js): vale solo per i nomi nati in partita, non per i nomi originali dei paesi
    isOrigName(n) {
      if (!this._orig) this._orig = new Set(Object.values(META).map((m) => this.identityKey(m.n)));
      return this._orig.has(this.identityKey(n));
    },
    libFlag(id) {
      const L = GD.flagLib;
      if (!L || !L.size()) return null;
      const n = this.name(id);
      return this.isOrigName(n) ? null : L.get(n) || L.get(this.flagName(id));
    },
    identityKey(name) {
      return String(name || "").normalize("NFC").replace(/[’‘`´]/g, "'").replace(/\s+/g, " ").trim().toLowerCase();
    },
    bandieraStorica(id) {
      if (!window.GD_BANDIERE_MATCH || !this.nation(id)) return null;
      const info = this.identitaBandiera(id);
      const match = window.GD_BANDIERE_MATCH.corrispondenza(this.flagName(id), info);
      return match ? "bandiere-storiche/" + match.voce.svg : null;
    },
    identitaBandiera(id, territori = this.ownedBy(id)) {
      const n = this.nation(id) || {};
      return {
        territori, capitale: this.capital(id) || this.home(id), gov: this.gov(id),
        union: !!(n.fed || n.kind === "merge" || n.rule?.startsWith("u:")),
      };
    },
    composesFlag(id) {
      const insegna = this.insegnaMovimento(id);
      if (insegna) return insegna.tipo === 'composta';
      const n = this.nation(id);
      if (!n || n.ns || this.isOrigName((this.custom[id] && this.custom[id].name) || n.n || META[id]?.n)) return false;
      const f = n.flag || "";
      if (/^Nuov[oa] /i.test(n.n || "") && /^[hu]-/.test(f)) return true;
      if (f === "=CZE" && n.rule === "u:csk") return false;
      if (n.fed || n.kind === "merge") return !/^r-/.test(f);
      // Le insegne storiche documentate e compatibili restano disponibili.
      return !/^r-/.test(f) && (!/^[hu]-/.test(f) || /^u-(rau3|gulf|yugo)$/.test(f) ||
        (f === "u-maghreb" && !this.mapOk(f, this.ownedBy(id))));
    },
    compKey(name, info, legacy) {
      name = info.flagName || name;
      const k = this.identityKey(name) + "|" + info.members.slice(0, 4).join(",") + "|" + info.gov + (info.union ? "|u" : "");
      if (legacy === true) return k;
      const previous = k + "|" + info.origin + "|" + info.faith;
      if (legacy === 3) return previous;
      const p = info.profile;
      const profile = (p ? [p.area, p.culture, p.terrain, p.climate, p.shore].join(",") : "") + ":" +
        (info.gov === "D" && info.ideo === "naz" ? "naz" : "");
      if (legacy === 4) return previous + "|4:" + profile;
      if (info.bandieraUnione) return this.identityKey(name) + (legacy === "unione-1" ? "|unione-1|" : "|unione-2|") + info.gov + "|" + info.members.join(",");
      return previous + "|5:" + profile + ":" + (info.protector || "");
    },
    bandieraComposta(id) {
      // I vecchi episodi possono ancora puntare agli SVG del generatore precedente.
      // La riserva attuale è leggera e si usa anche durante il replay.
      const disegnatore = window.GD_BANDIERE_NUOVE;
      if (disegnatore) {
        const info = this.compInfo(id);
        if (info.territori?.length && info.members.length) {
          const nome = this.flagName(id), chiave = this.compKey(nome, info);
          this._bandiereRiserva ||= Object.create(null);
          return this._bandiereRiserva[chiave] ||= disegnatore.disegna(disegnatore.ricetta(nome, info));
        }
      }
      return GD.flagComp && this.compFlag(id);
    },
    compFlag(id) {
      const name = this.flagName(id), info = this.compInfo(id);
      if (!info.members.length) return null;
      const k = this.compKey(name, info);
      this._comp = this._comp || {};
      if (!this._comp[k]) this._comp[k] = GD.flagComp.render(GD.flagComp.recipe(name, info, { storiche: false }));
      return this._comp[k];
    },
    religion(id) {
      const n = this.nation(id) || {}, gov = this.gov(id);
      if (gov === "I" || gov === "E") return "islam";
      if (this.isDemGov(gov) && (n.fed || n.kind === "merge" || n.gov === "F")) return "plural";
      if (gov === "C" && n.gov === "C") return "secular";
      if (gov === "M" && !n.gov && !n.fed && n.kind !== "merge") {
        // Grundloven §4 e Costituzione del Bhutan art. 3, finché resta l'ordinamento fondatore.
        if (id === "DNK") return "lutheran";
        if (id === "BTN") return "buddhist";
      }
      return "unspecified";
    },
    foundingMembers(id) {
      const n = this.nation(id) || {}, P = window.GD_POLITICA, L = window.GD_LORE;
      const founder = this.founder(id), rule = n.rule || "";
      const list = [founder];
      for (const part of n.parts || []) {
        const seat = this.founder(part.o);
        list.push(META[seat] ? seat : (part.ids || []).slice().sort((a, b) => (META[b]?.pop || 0) - (META[a]?.pop || 0) || a.localeCompare(b))[0]);
      }
      if (rule.startsWith("p:")) list.push(rule.slice(2));
      const union = rule.startsWith("u:") && P && P.UNIONS.find((u) => "u:" + u.id === rule);
      const claim = rule.startsWith("c:") && L && L.CLAIMS.find((c) => "c:" + c.id === rule);
      for (const t of (union && union.m) || (claim && Array.isArray(claim.m) && claim.m) || []) if (this.state.owner[t] === id) list.push(t);
      return [...new Set(list)].filter((t) => META[t]).slice(0, 4);
    },
    membriBandieraUnione(id, territori) {
      const n = this.nation(id) || {}, occupati = new Set(territori), fondatore = this.founder(id);
      const maggiore = (ids) => ids.slice().sort((a, b) => META[b].pop - META[a].pop || a.localeCompare(b))[0];
      const madre = (t) => occupati.has(META[t].parent) ? META[t].parent : t;
      const coperti = new Set(), membri = new Set();
      for (const p of n.parts || []) {
        const rimasti = (p.ids || []).filter((t) => occupati.has(t));
        if (!rimasti.length) continue;
        const f = this.founder(p.o);
        const sede = rimasti.includes(f) ? f : maggiore(rimasti);
        membri.add(madre(sede));
        for (const t of rimasti) coperti.add(t);
      }
      for (const t of territori) if (!coperti.has(t) && madre(t) === t) {
        const m = META[t];
        // Le suddivisioni conquistate insieme a uno stato non equivalgono a membri costituzionali.
        if (!m.parent || fondatore === t || !["ind", "dep", "reg"].includes(m.cat)) membri.add(t);
      }
      if (!membri.size && territori.length) membri.add(madre(maggiore(territori)));
      const lista = [...membri].sort();
      const capofila = membri.has(fondatore) ? fondatore : maggiore(lista);
      return capofila ? [capofila, ...lista.filter((t) => t !== capofila)] : [];
    },
    compInfo(id, legacy = false) {
      const ripristinata = this.insegnaMovimento(id);
      if (ripristinata?.tipo === 'composta') return ripristinata.info;
      const n = this.nation(id) || {}, rule = n.rule || "";
      const union = !!(n.fed || n.kind === "merge" || rule.startsWith("u:"));
      const origin = rule.startsWith("t3") ? "world" : union ? "pact" : rule.startsWith("c:") ? "claim" : rule.startsWith("t2") ? "realm" : rule.startsWith("p:") ? "dual" : n.kind || "state";
      const gov = this.gov(id), territori = this.ownedBy(id);
      const bandieraUnione = !legacy && (union || origin === "dual" || ["F", "U", "W", "Z"].includes(gov) ||
        (this.isDemGov(gov) && (["realm", "world"].includes(origin) || rule.startsWith("estensione:"))));
      const members = bandieraUnione ? this.membriBandieraUnione(id, territori) : n.flagMembers || this.foundingMembers(id);
      const profile = window.GD_POLITICA?.flagProfile(META, members, territori);
      const flagName = n.n && this.flagName(id);
      return { members, profile, gov, ideo: this.state.pol?.[id]?.ideo, union, origin, bandieraUnione, flagName,
        faith: this.religion(id), protector: n.prot ? this.founder(n.prot) : undefined,
        ...(legacy ? {} : { territori, capitale: this.capital(id) || this.home(id) }) };
    },
    // Le prime edizioni degli episodi usavano una chiave con i territori correnti.
    legacyCompInfo(id) {
      const nat = this.nation(id) || {}, own = this.ownedBy(id), pop = {};
      const ctry = (t) => { const md = META[t]; return md && md.cat && md.parent && META[md.parent] ? md.parent : t; };
      for (const t of own) { const k = ctry(t); pop[k] = (pop[k] || 0) + ((META[t] && META[t].pop) || 0); }
      const big = (ids) => ids.slice().sort((a, b) => ((META[b] && META[b].pop) || 0) - ((META[a] && META[a].pop) || 0))[0];
      const home = nat.home && (own.includes(nat.home) || !own.length) ? nat.home : own.length ? this.home(id) : null;
      const list = [];
      if (home) list.push(ctry(home));
      for (const p of nat.parts || []) { const still = (p.ids || []).filter((x) => this.state.owner[x] === id); if (still.length) list.push(ctry(big(still))); }
      list.push(...Object.keys(pop).sort((a, b) => pop[b] - pop[a]));
      const members = [...new Set(list)].filter((x) => META[x]).slice(0, 6);
      const gov = this.gov(id), p = this.state && this.state.pol && this.state.pol[id];
      return { members, gov, ideo: p && p.ideo, union: !!((nat.parts && nat.parts.length > 1) || nat.fed || nat.kind === "merge") };
    },
    bonus(id) { const c = this.custom[id]; return c && c.bonus ? c.bonus : 1; },
    setCustom(id, patch) {
      const c = Object.assign({}, this.custom[id] || {}, patch);
      for (const k of Object.keys(c)) if (c[k] == null || c[k] === "") delete c[k];
      if (Object.keys(c).length) this.custom[id] = c; else delete this.custom[id];
      return this.saveCustom();
    },

    // ---------- partita ----------
    load() {
      const s = lsGet(LS.save);
      if (s && s.owner && s.version === 1) {
        s.nations = s.nations || {}; s.mods = s.mods || {}; s.nextNation = s.nextNation || 1; s.news = s.news || []; if (s.credits == null) s.credits = 2;
        this.state = s; this.buildAdj();
        // regioni indipendentiste tolte dal gioco: quelle rimaste paesi a sé tornano al paese madre
        if (!s.v6 || !s.v7) {
          for (const id in s.owner) {
            const md = META[id], par = md && md.parent;
            if (md && (md.cat === "ind" || (!s.v7 && (inside(id) || never(id)))) && s.owner[id] === id && par && s.owner[par] != null && this.ownedBy(id).length === 1) s.owner[id] = s.owner[par];
          }
          s.v6 = true; s.v7 = true; this.save();
        }
        if (this.nuoviTerritori()) { this.buildAdj(); this.save(); }
        if (!s.v4) { for (const n of Object.values(s.nations)) if (n.kind !== "ascesa" && !n.n0) { n.n0 = n.n; n.f0 = n.flag; } for (const o of this.owners()) this.updateTitle(o, "init"); s.v4 = true; this.save(); }
        return true;
      }
      return false;
    },
    // territori nuovi della mappa in una partita già iniziata: oltremare ed exclave vanno a chi possiede il paese madre;
    // un paese indipendente (Andrea 24/11: Mauritius, prima coperta per errore dalla regione Musandam) entra libero.
    // Lo usano il gioco locale (load) e il server della partita pubblica (server/episodio.js). Restituisce quanti ne aggiunge
    nuoviTerritori() {
      const s = this.state; let added = 0;
      for (const id in META) {
        if (id in s.owner) continue;
        const m = META[id];
        if (m.parent && m.parent in s.owner) { s.owner[id] = s.owner[m.parent]; added++; }
        else if (!m.cat && !m.parent) { s.owner[id] = id; added++; }
      }
      return added;
    },
    newGame(mode) {
      // partita nuova = tutto da capo: via nomi, bandiere e bonus personalizzati (le nazioni nuove riusano i codici N1, N2…)
      this.custom = {}; this.saveCustom();
      if (this.settings.fav && !META[this.settings.fav]) { this.settings.fav = null; this.saveSettings(); }
      const inc = this.settings.include;
      const owner = {};
      const active = {};
      for (const id of IDS) {
        const m = META[id];
        if (!m.cat || (inc[m.cat] && !inside(id))) { owner[id] = id; active[id] = 1; }
      }
      for (const id of IDS) {
        if (active[id]) continue;
        const p = META[id].parent;
        if (p && active[p] && owner[p] === p) { owner[id] = p; active[id] = 1; }
      }
      this.state = { version: 1, v6: true, v7: true, owner, round: 1, fight: 0, total: 0, stats: {}, log: [], eliminated: {}, over: null, started: Date.now(), nations: {}, mods: {}, nextNation: 1, news: [], credits: 2, v4: true, mode: mode === "storia" ? "storia" : "classica" };
      this.buildAdj();
      this.save();
    },
    isActive(id) { return this.state && this.state.owner[id] != null; },
    activeIds() { return Object.keys(this.state.owner); },

    // paesi con sbocco al mare: hanno almeno un tratto di confine non condiviso con nessun altro paese
    // costa = bordo esterno della terraferma unita (esclude fessure tra territori e rive dei laghi)
    coastal() {
      if (this._coast) return this._coast;
      const topo = window.GEO_DATA.topology;
      const geoms = topo.objects.countries.geometries;
      const merged = topojson.mergeArcs(topo, geoms);
      const ext = new Set();
      for (const poly of merged.arcs) for (const a of poly[0]) ext.add(a < 0 ? ~a : a);
      const walk = (a, fn) => (Array.isArray(a) ? a.forEach((x) => walk(x, fn)) : fn(a < 0 ? ~a : a));
      const out = new Set();
      for (const g of geoms) { let c = false; walk(g.arcs || [], (i) => { if (ext.has(i)) c = true; }); if (c) out.add(g.id); }
      return (this._coast = out);
    },
    buildAdj() {
      const s = this.settings;
      const own = this.state.owner;
      const coast = this.coastal();
      const seaOk = (a, b) => coast.has(a) && coast.has(b); // niente "mare" per San Marino, Svizzera, Austria…
      const adj = {};
      for (const id of Object.keys(own)) adj[id] = new Set();
      for (const id of Object.keys(own)) {
        const m = META[id];
        for (const n of m.land) if (n !== id && own[n] != null) { adj[id].add(n); adj[n].add(id); }
        if (s.seaLinks) for (const [n, km] of m.sea) if (km <= s.seaKm && own[n] != null && seaOk(id, n)) { adj[id].add(n); adj[n].add(id); }
      }
      for (const id of Object.keys(own)) {
        if (adj[id].size) continue;
        const near = META[id].sea.find(([n]) => own[n] != null && seaOk(id, n)) || META[id].sea.find(([n]) => own[n] != null);
        if (near) { adj[id].add(near[0]); adj[near[0]].add(id); }
      }
      // tutto deve essere raggiungibile: collega i gruppi isolati con la rotta più corta
      for (let guard = 0; guard < 300; guard++) {
        const comp = {};
        let nc = 0;
        for (const id of Object.keys(adj)) {
          if (comp[id] != null) continue;
          const q = [id]; comp[id] = nc;
          while (q.length) { const x = q.pop(); for (const n of adj[x]) if (comp[n] == null) { comp[n] = nc; q.push(n); } }
          nc++;
        }
        if (nc <= 1) break;
        const size = new Array(nc).fill(0);
        for (const id in comp) size[comp[id]]++;
        const small = size.indexOf(Math.min(...size));
        let best = null;
        for (const id in comp) {
          if (comp[id] !== small) continue;
          for (const [n, km] of META[id].sea) if (own[n] != null && comp[n] !== small && seaOk(id, n) && (!best || km < best[2])) { best = [id, n, km]; break; }
        }
        if (!best) break;
        adj[best[0]].add(best[1]); adj[best[1]].add(best[0]);
      }
      this.adj = {};
      for (const id of Object.keys(adj)) this.adj[id] = [...adj[id]];
    },
    isLand(a, b) { return META[a].land.includes(b); },

    ownedBy(o) { const out = []; const own = this.state.owner; for (const id in own) if (own[id] === o) out.push(id); return out; },
    owners() { return [...new Set(Object.values(this.state.owner))]; },
    totals(o) {
      let pop = 0, area = 0, count = 0;
      const own = this.state.owner;
      for (const id in own) if (own[id] === o) { pop += META[id].pop; area += META[id].area; count++; }
      return { pop, area, count };
    },
    multiplier(o, role) {
      const s = this.settings;
      let m = 1;
      if (s.multBasis !== "none") {
        const t = this.totals(o);
        const v = s.multBasis === "pop" ? t.pop : s.multBasis === "area" ? t.area : t.count;
        const tiers = (s.tiers[s.multBasis] || []).slice().sort((a, b) => a[0] - b[0]);
        for (const [th, mm] of tiers) if (v >= th) m = mm;
      }
      m *= this.bonus(o);
      for (const md of this.activeMods(o)) m *= md.m;
      if (this.ecoMod) m *= this.ecoMod(o); // commercio (js/economia.js, solo con l economia accesa)
      if (this.risMod && this.ecoOn && this.ecoOn()) m *= this.risMod(o); // risorse strategiche (js/risorse.js): +3% per tipo
      if (this.techMod && this.ecoOn && this.ecoOn()) m *= this.techMod(o); // tecnologie (js/tecnica.js): +1% ciascuna
      if (this.futMod && this.ecoOn && this.ecoOn()) m *= this.futMod(o); // ascensore spaziale (js/eventi.js)
      if (role === "d") m *= s.defenseBonus;
      return Math.round(m * 100) / 100;
    },
    frontier(o) {
      const pairs = [];
      const own = this.state.owner;
      for (const a in own) {
        if (own[a] !== o) continue;
        for (const d of this.adj[a] || []) if (own[d] !== o) pairs.push([a, d]);
      }
      return pairs;
    },

    pressioneFronte(a, d) {
      const p = this.state.pressione?.[a + "|" + d];
      return Number.isFinite(p) ? Math.max(0, Math.min(1, p)) : 0;
    },

    pickFight(forced) {
      const own = this.state.owner;
      if (forced && own[forced.a] != null && own[forced.d] != null && own[forced.a] !== own[forced.d])
        return { a: forced.a, d: forced.d, ao: own[forced.a], do: own[forced.d] };
      const s = this.settings;
      // un solo passaggio: territori, popolazione, superficie per impero
      const agg = {};
      for (const id in own) {
        const o = own[id];
        const t = agg[o] || (agg[o] = { ids: [], pop: 0, area: 0 });
        t.ids.push(id); t.pop += META[id].pop; t.area += META[id].area;
      }
      let owners = Object.keys(agg);
      const ST = this.storia() && window.GD_LORE;
      const W = (x) => {
        const t = agg[x];
        if (ST) return this.drive(x, t.ids.length);
        switch (s.attackerPick) {
          case "country": return t.ids.length;
          case "pop": return Math.max(1, t.pop);
          case "area": return Math.max(1, t.area);
          case "underdog": return 1 / t.ids.length;
          default: return 1;
        }
      };
      // diplomazia: niente attacchi contro alleati o durante paci e armistizi; i nemici in guerra si attaccano più spesso
      const EV = this.ev(), dipOn = EV.on && EV.diplomacy && this.state.dip;
      const blockedAll = [];
      if (ST) {
        const edges = {};
        for (const o of owners) for (const a of agg[o].ids) for (const d of this.adj[a] || []) {
          const q = own[d];
          if (q === o || (dipOn && this.blocks(o, q))) continue;
          const k = o + "|" + q;
          (edges[k] = edges[k] || []).push([a, d]);
        }
        const keys = Object.keys(edges), risOn = !!(this.risW && this.ecoOn && this.ecoOn()); // risorse (js/risorse.js)
        if (keys.length) {
          const dr = {}, wt = {};
          const W2 = (k) => {
            const i = k.indexOf("|"), o = k.slice(0, i), q = k.slice(i + 1);
            if (dr[o] == null) dr[o] = this.drive(o, agg[o].ids.length);
            if (!wt[o]) wt[o] = this.wants(o);
            const lost = edges[k].some(([, d]) => wt[o][d] === 4) ? 3 : edges[k].some(([, d]) => wt[o][d]) ? 1.8 : 1;
            return dr[o] * this.prey(o, q, agg[o].pop, agg[q].pop) * (dipOn && this.atWar(o, q) ? 6 : 1) * (this.rival(o, q) ? RIV_W : 1) * lost * Math.sqrt(edges[k].length) * (1 + 2 * this.pressioneFronte(o, q)) * (this.ecoGrudge ? this.ecoGrudge(o, q) : 1) * (this.ecoBond ? this.ecoBond(o, q) : 1) * (this.pairW ? this.pairW(o, q, edges[k]) : 1) * (risOn ? this.risW(o, edges[k]) : 1);
          };
          const k = pickWeighted(keys, W2), o = k.slice(0, k.indexOf("|")), want = wt[o] || this.wants(o);
          const ew = this.edgeW ? this.edgeW(o, own[edges[k][0][1]]) : null; // coalizioni sulla capitale, piani di conquista
          const [a, d] = pickWeighted(edges[k], ([x, y]) => (this.isLand(x, y) ? 3 : 1) * (want[y] || 1) * (ew ? ew(y) : 1) * (risOn ? this.risT(o, y) : 1));
          return { a, d, ao: o, do: own[d], why: this.why(o, own[d], [[a, d]], want, agg) };
        }
      }
      while (owners.length) {
        const o = pickWeighted(owners, W);
        const fr = [], bl = [];
        for (const a of agg[o].ids) for (const d of this.adj[a] || []) if (own[d] !== o) (dipOn && this.blocks(o, own[d]) ? bl : fr).push([a, d]);
        if (fr.length) {
          const want = this.wants(o), pw = {};
          const pr = (y) => { const q = own[y]; if (!ST) return 1; if (pw[q] == null) pw[q] = this.prey(o, q, agg[o].pop, agg[q].pop); return pw[q]; };
          const [a, d] = pickWeighted(fr, ([x, y]) => (this.isLand(x, y) ? 3 : 1) * (dipOn && this.atWar(o, own[y]) ? 6 : 1) * (this.rival(o, own[y]) ? RIV_W : 1) * (want[y] || 1) * pr(y) * (1 + 2 * this.pressioneFronte(o, own[y])));
          return { a, d, ao: o, do: own[d] };
        }
        for (const p of bl) blockedAll.push([o, p]);
        owners = owners.filter((x) => x !== o);
      }
      // nessuno può attaccare senza rompere un trattato: qualcuno lo rompe
      // con i leader (js/potenze.js) lo rompe solo chi lo vuole: altrimenti nessuna battaglia (round di pace)
      if (blockedAll.length && s.endings && this.breachPick) { const b = this.breachPick(blockedAll); if (!b) return null; const [o, [a, d]] = b; return { a, d, ao: o, do: own[d], breach: true }; }
      if (blockedAll.length) { const [o, [a, d]] = blockedAll[rnd(blockedAll.length)]; return { a, d, ao: o, do: own[d], breach: true }; }
      return null;
    },

    roll(f) {
      const s = this.settings;
      // ordineLancio (Andrea 06/12, nuova interfaccia): dadi confrontati nell'ordine in cui escono, senza riordinarli
      const dice = (n) => { const v = Array.from({ length: n }, () => 1 + rnd(s.sides)); return s.ordineLancio ? v : v.sort((x, y) => y - x); };
      const A = dice(s.atkDice), D = dice(s.defDice);
      const help = this.helpers(f);
      const dado = s.allyDice && s.diceMode === "sum";
      const ahelp = dado ? this.helpersA(f) : [];
      let ma = this.multiplier(f.ao, "a"), md = Math.round(this.multiplier(f.do, "d") * (dado ? 1 : 1 + 0.1 * help.length) * 100) / 100;
      const pm = this.pairMod ? this.pairMod(f.ao, f.do) : null; // fronte comune della coalizione, guerra su più fronti (js/potenze.js)
      if (pm) { ma = Math.round(ma * pm.a * 100) / 100; md = Math.round(md * pm.d * 100) / 100; }
      let ap = 0, dp = 0;
      const res = [], val = [];
      let ax, dx, ka, kd;
      if (s.diceMode === "sum") {
        // dadi degli alleati (uno a testa) e i 3 migliori di ogni parte; ka/kd = quali dadi contano (base poi alleati)
        ax = dado ? ahelp.map(() => 1 + rnd(s.sides)) : [];
        dx = dado ? help.map(() => 1 + rnd(s.sides)) : [];
        const best = (base, extra, n) => {
          const all = [...base, ...extra].map((v, i) => [v, i]).sort((p, q) => q[0] - p[0] || p[1] - q[1]);
          const keep = new Set(all.slice(0, n).map((p) => p[1]));
          return [all.slice(0, n).reduce((t, p) => t + p[0], 0), [...base, ...extra].map((_, i) => keep.has(i))];
        };
        [ap, ka] = best(A, ax, A.length);
        [dp, kd] = best(D, dx, D.length);
      } else {
        // diff (originale): chi vince la coppia prende la differenza tra i due dadi; pairs: +1 a coppia
        for (let i = 0; i < Math.min(A.length, D.length); i++) {
          const d = Math.abs(A[i] - D[i]), v = s.diceMode === "diff" ? d : 1;
          if (A[i] > D[i]) { ap += v; res.push("a"); val.push(v); }
          else if (D[i] > A[i]) { dp += v; res.push("d"); val.push(v); }
          else { res.push("="); val.push(0); if (s.pairTie === "defender" && s.diceMode === "pairs") { dp++; val[i] = 1; } }
        }
      }
      const apts = Math.round(ap * ma * 100) / 100, dpts = Math.round(dp * md * 100) / 100;
      const winner = apts > dpts ? "a" : dpts > apts ? "d" : "tie";
      const out = { A, D, res, val, ap, dp, ma, md, apts, dpts, winner, help };
      if (ax && (ax.length || dx.length)) Object.assign(out, { ax, dx, ka, kd, ahelp });
      return out;
    },

    apply(f, r) {
      const s = this.settings;
      const st = this.state;
      const own = st.owner;
      const win = r.winner === "a" ? f.ao : f.do;
      const lose = r.winner === "a" ? f.do : f.ao;
      let taken = [];
      const capL = !f.locale && s.capitalFall === "real" && win !== lose ? this.capital(lose) : null; // capitale di chi perde, prima dello scontro
      // stallo al fronte (live, Andrea 16/11): l'attaccante vince la battaglia ma non sfonda, nessun territorio cambia padrone
      // Andrea 23/11 ("lo attacca e perde ma rimane tutto uguale"): con una vittoria netta lo stallo è raro (26 a 4 non
      // si ferma al fronte), e nello stallo il difensore non prende niente (prima cadeva nella controffensiva e "prendeva"
      // un territorio dell'attaccante, che restava suo: il sito raccontava un'annessione che non c'era)
      const netto = r.apts && r.dpts ? Math.max(0.15, Math.min(1, (1.5 * r.dpts) / r.apts)) : 1;
      const hold = r.winner === "a" && s.stallo > 0 && Math.random() < s.stallo * netto * (1 - this.pressioneFronte(f.ao, f.do));
      if (!hold && f.locale) taken = f.posta[r.winner === "a" ? "attacco" : "difesa"];
      else if (r.winner === "a" && !hold) taken = s.takes === "empire" ? this.takeBlock(f.d, f.do) : [f.d];
      else if (!hold && s.defenderTakes) taken = this.repelTake(f);
      const cap = s.imperiLive && this.home(lose);
      const crollo = cap && taken.includes(cap) && (f.resa || this.pol(lose).stab < 30)
        ? this.dominiDi(lose, undefined, cap).map((d) => ({ ...d, ids: d.ids.filter((id) => id !== f.obiettivo) })) : [];
      const salvati = new Set(crollo.flatMap((d) => d.ids));
      if (salvati.size) taken = taken.filter((id) => !salvati.has(id));
      const prev = {};
      st.since = st.since || {};
      for (const t of taken) { prev[t] = own[t]; own[t] = win; st.since[t] = st.round; }
      // capitale ripresa: il governo torna a casa
      let fall = null;
      if (st.exile && st.exile[win] && taken.includes(st.exile[win])) {
        const c = st.exile[win];
        delete st.exile[win]; if (st.seat) delete st.seat[win];
        fall = { type: "reborn", o: win, ids: this.ownedBy(win), text: `Liberazione ${this.pa("di", this.origName(c))}: il governo ${this.pa("di", this.name(win))} torna a casa` };
      }
      // capitale perduta: riorganizzazione dell'impero (regola realistica)
      if (capL && taken.includes(capL) && this.ownedBy(lose).length) fall = this.capitalFall(lose, capL) || fall;
      if (fall) { st.news.unshift({ r: st.round, at: st.total + 1, text: fall.text, o: fall.o, type: fall.type }); this.chron(fall.o, fall.text, fall.type); }
      const S = (o) => (st.stats[o] = st.stats[o] || { w: 0, l: 0, c: 0 });
      S(win).w++; S(lose).l++; S(win).c += taken.length;
      const istituzioni = crollo.length ? this.crolloDomini(lose, crollo) : [];
      let elim = null;
      if (!this.ownedBy(lose).length) {
        elim = lose; st.eliminated[lose] = { round: st.round, by: win };
        st.credits = Math.min(6, (st.credits || 0) + Math.min(0.8, 0.35 * this.ev().freq));
      }
      const E = this.ev();
      if (E.on && E.politics && window.GD_LORE) {
        const pw = this.pol(win), pl = this.pol(lose);
        pw.won += taken.length; pl.lost += taken.length;
        if (taken.length) { const k = this.storia() ? 2 : 1; pw.stab = Math.min(100, pw.stab + 0.6 * k); pl.stab = Math.max(0, pl.stab - 2.5 * k); }
      }
      // conquista troppo grande per chi vince (es. Dominica che inghiotte mezzo mondo): disordini per qualche round
      // e a volte il potere passa ai militari o a un dittatore
      const nWin0 = this.name(win), nElim0 = elim ? this.name(elim) : null; // nomi prima di cambi di regime e titoli
      if (E.on && taken.length >= 4 && win !== lose && !(st.unrest && st.unrest[win] >= st.round)) {
        const popOf = (ids) => ids.reduce((s0, x) => s0 + ((META[x] && META[x].pop) || 0), 0);
        const tp = popOf(taken), wp = popOf(this.ownedBy(win).filter((x) => !taken.includes(x)));
        if (tp > 4 * Math.max(wp, 1) && tp > 30e6) {
          st.unrest = st.unrest || {};
          st.unrest[win] = st.round + this.ts(12);
          const winName = this.name(win);
          let txt = any([`Territori occupati in rivolta contro ${this.sog(winName)}`, `Occupazione insostenibile: insurrezioni contro ${this.sog(winName)}`, `Disordini nei territori annessi ${this.prep("da", winName)}`]);
          if ((E.coup || E.politics) && window.GD_POLITICA && !"GDCIEZNYL".includes(this.gov(win)) && Math.random() < 0.4) {
            const r0 = this.regimeChange(win, Math.random() < 0.55 ? "G" : "D", Math.random() < 0.5 ? "Sovraestensione e golpe militare" : "Sovraestensione e pieni poteri al governo");
            if (r0) txt = r0.text;
          }
          st.news.unshift({ r: st.round, at: st.total + 1, text: txt, o: win, type: "unrest" });
          if (/Sovraestensione/.test(txt)) this.chron(win, txt, "unrest");
        }
      }
      const dip = E.on && E.diplomacy && window.GD_LORE ? this.onAttack(f, win, taken) : [];
      for (const e of istituzioni) {
        st.news.unshift({ r: st.round, at: st.total + 1, ...e });
        this.chron(e.o, e.text, e.type);
      }
      const rv = this.rivalry(f, win, elim, nWin0, nElim0);
      if (rv) dip.push(rv);
      for (const e of dip) if (!e.minor) st.news.unshift({ r: st.round, at: st.total + 1, text: e.text, o: e.o, type: e.type });
      st.log.unshift({ r: st.round, at: st.total + 1, a: f.a, d: f.d, ao: f.ao, do: f.do, w: win, t: taken, A: r.A, D: r.D, ap: r.apts, dp: r.dpts, p: s.takes === "empire" && taken.length && !elim ? 1 : undefined });
      if (st.log.length > 400) st.log.length = 400;
      st.fight++;
      st.total++;
      if (this.afterFight && s.endings) this.afterFight(f); // mercenari consumati (js/potenze.js)
      if (this.owners().length <= 1) st.over = { winner: win, round: st.round, total: st.total };
      this.save();
      const rb = taken.length && E.on ? this.rebirth(win, taken) : null;
      if (rb) { st.news.unshift({ r: st.round, at: st.total, text: rb.text, o: win, type: "reborn" }); this.chron(win, rb.text, "reborn"); }
      const asc = taken.length ? this.updateTitle(win) : null;
      for (const e of dip) if (!e.minor && e.type === "breach") this.chron(e.o, e.text, e.type);
      if (elim && ((st.peak && st.peak[elim]) || 0) >= 5) this.chron(win, `Cade ${this.sog(nElim0)} (fino a ${st.peak[elim]} territori), eliminato ${this.prep("da", nWin0)}`, "elim");
      if (taken.length && !elim) this.updateTitle(lose);
      if (taken.length) this.save();
      return { win, lose, taken, prev, elim, asc, dip, fall, istituzioni, hold: hold || undefined };
    },

    // rivalità storiche: st.riv["a|b"] = { n: scontri recenti, first, last, on: round in cui è nata, w: vittorie }
    rival(a, b) { const r = this.state.riv && this.state.riv[this.rkey(a, b)]; return r && r.on ? r : null; },
    rivalsOf(o) {
      const out = [], riv = this.state.riv || {};
      for (const k in riv) { if (!riv[k].on) continue; const [a, b] = k.split("|"); if (a === o || b === o) out.push({ o: a === o ? b : a, ...riv[k] }); }
      return out;
    },
    rivalry(f, win, elim, nWin, nElim) {
      if (!this.settings.rivals || f.ao === f.do) return null;
      const st = this.state, N = (x) => this.name(x);
      st.riv = st.riv || {};
      const k = this.rkey(f.ao, f.do);
      if (elim) { // uno dei due sparisce: la rivalità si chiude
        const r = st.riv[k]; delete st.riv[k];
        for (const x in st.riv) if (x.split("|").includes(elim)) delete st.riv[x];
        if (r && r.on) { const ne = (r.nm && r.nm[elim]) || nElim; const text = `Fine di una rivalità storica: ${this.sog(ne)} ${this.plur(ne) ? "cadono" : "cade"} per mano ${this.prep("di", nWin)}`; this.chron(win, text, "rival"); return { type: "rival", o: win, ids: [f.a, f.d], text }; }
        return null;
      }
      const r = st.riv[k] || (st.riv[k] = { n: 0, first: st.round, w: {} });
      if (!r.on && r.last != null && st.round - r.last > this.ts(RIV_GAP)) { r.n = 0; r.first = st.round; r.w = {}; } // troppo tempo senza scontri: si riparte
      r.n++; r.last = st.round; r.w[win] = (r.w[win] || 0) + 1; r.nm = { [f.ao]: N(f.ao), [f.do]: N(f.do) }; // nomi dell'ultimo scontro (per la notizia finale)
      if (r.on || r.n < RIV_N || Object.keys(r.w).length < 2 || !this.isSig(f.ao) || !this.isSig(f.do)) return null; // serve un botta e risposta
      r.on = st.round;
      const text = any([`Nasce una rivalità storica: ${N(f.ao)} contro ${N(f.do)}`, `Nemici giurati: ${N(f.ao)} contro ${N(f.do)} (${r.n} scontri dal round ${r.first})`]);
      this.chron(f.ao, text, "rival");
      return { type: "rival", o: f.ao, ids: [...this.ownedBy(f.ao), ...this.ownedBy(f.do)], text };
    },

    // l'impero o ha perso la capitale cap: i territori conquistati da poco tornano indipendenti, il governo si sposta
    // nel più popoloso dei territori rimasti fedeli (stesso nome); la capitale resta da riprendere (st.exile)
    capitalFall(o, cap) {
      const FRESH = this.settings.capitalFresh || 12; // round (scalati) entro cui un territorio conta come conquistato da poco
      const st = this.state, own = st.owner, n = this.name(o);
      const fresh = (x) => st.since && st.since[x] != null && st.round - st.since[x] <= this.ts(FRESH);
      const freed = this.ownedBy(o).filter((x) => x !== o && fresh(x) && !never(x));
      for (const x of freed) { own[x] = x; this.revive(x); st.since[x] = st.round; }
      const loyal = this.ownedBy(o);
      let seat = null;
      if (loyal.length) {
        seat = loyal.reduce((b, x) => (!b || META[x].pop > META[b].pop ? x : b), null);
        st.seat = st.seat || {}; st.seat[o] = seat;
        st.exile = st.exile || {}; st.exile[o] = cap;
      }
      if (!freed.length && !seat) return null;
      const lib = freed.length ? `: ${freed.length > 1 ? "tornano indipendenti" : "torna indipendente"} ${listIt(freed.map((x) => this.sog(this.origName(x))))}` : "";
      const gov = seat ? `${lib ? ";" : ":"} il governo si rifugia ${this.prep("in", this.origName(seat))}` : "";
      return { type: "fall", o, ids: [...freed, ...loyal], freed, seat, text: `Cade ${this.origName(cap) === n ? "la capitale " + this.pa("di", n) : this.sog(this.origName(cap)) + ", capitale " + this.pa("di", n)}${lib}${gov}` };
    },
    // un paese torna in vita (secessione, insurrezione): se era stato eliminato riparte con il suo nome vero,
    // non con il titolo dell'impero di cui era a capo ("Insurrezione: Califfato Universale si libera…" era l'Afghanistan)
    revive(id) {
      const st = this.state;
      delete st.eliminated[id];
      if (META[id] && st.nations[id] && this.ownedBy(id).length === 1) delete st.nations[id];
    },
    activeMods(o) {
      const l = (this.state.mods && this.state.mods[o]) || [];
      return l.filter((x) => x.until >= this.state.round);
    },
    trasferisciSede(o, capitale) {
      const sede = this.capital(o);
      if (!sede) return null;
      (this.state.exile ||= {})[o] ||= capitale;
      (this.state.seat ||= {})[o] = sede;
      return sede;
    },
    home(o) {
      const n = this.nation(o);
      const own = this.state.owner, seat = this.state.seat && this.state.seat[o];
      if (seat && own[seat] === o) return seat; // sede del governo dopo la perdita della capitale
      if (n && own[n.home] === o) return n.home;
      if (own[o] === o) return o;
      let best = null;
      for (const id in own) if (own[id] === o && (!best || META[id].pop > META[best].pop)) best = id;
      return best;
    },
    newNation(kind, name, flag, home) {
      const st = this.state;
      const id = "N" + st.nextNation++;
      st.nations[id] = { n: name, flag, n0: name, f0: flag, home, kind, born: st.round };
      return id;
    },
    genFlag(nearId) { return GD.flagSVG(GD.randomFlag(GD.hintColor ? GD.hintColor(nearId) : null)); },

    endRound() {
      const st = this.state;
      const events = st.over ? [] : this.rollEvents();
      if (!st.over && this.settings.endings && this.checkEnd) this.checkEnd(events); // pace universale, equilibrio (js/potenze.js)
      st.round++;
      st.fight = 0;
      st.news.unshift(...events.map((e) => ({ r: st.round - 1, at: st.total, text: e.text, o: e.o, type: e.type, minor: e.minor || undefined })));
      if (st.news.length > 200) st.news.length = 200;
      if (this.owners().length <= 1 && !st.over) st.over = { winner: this.owners()[0], round: st.round - 1, total: st.total };
      this.record(events);
      this.save();
      return events;
    },

    // ---------- storia della partita ----------
    chron(o, text, type, rr, nome) {
      const st = this.state;
      st.chron = st.chron || [];
      const c = { r: rr == null ? st.round : rr, o, t: text, k: type };
      const pubblico = window.GD_REGIONI_VISIBILI?.testo(META, st.owner, text, true);
      if (pubblico !== undefined) c.pubblico = pubblico;
      if (nome) c.n = nome; // cambio di nome: il nome nuovo, per non ripeterlo se un evento lo racconta già
      st.chron.push(c);
      if (st.chron.length > 400) st.chron.splice(0, st.chron.length - 400);
    },
    record(events) {
      const st = this.state, r = st.round - 1;
      st.hist = st.hist || []; st.peak = st.peak || {};
      const cnt = {};
      for (const id in st.owner) cnt[st.owner[id]] = (cnt[st.owner[id]] || 0) + 1;
      for (const o in cnt) if (cnt[o] > (st.peak[o] || 0)) st.peak[o] = cnt[o];
      for (const e of events || []) if (!e.minor && ["rise", "civil", "coup", "merge", "breach", "fed", "exit", "autonomia", "associato", "indipendenza", "blocco"].includes(e.type)) {
        // l'evento racconta già il nome nuovo: via la riga "X diventa Y" scritta da updateTitle
        if (st.chron) for (let i = st.chron.length - 1; i >= 0 && i >= st.chron.length - 30; i--) { const c = st.chron[i]; if (c.k === "nome" && c.n && String(e.text).includes(c.n)) st.chron.splice(i, 1); }
        this.chron(e.o, e.text, e.type, r);
      }
      if (r % (this.settings.takes === "empire" ? 1 : 5) === 0 || st.over) {
        const snap = {};
        for (const o in cnt) if (cnt[o] >= 3) snap[o] = cnt[o];
        const conta = window.GD_REGIONI_VISIBILI?.conteggi(META, st.owner);
        const visibili = conta && Object.fromEntries(Object.entries(conta).filter(([, n]) => n >= 3));
        st.hist.push(visibili ? [r, snap, visibili] : [r, snap]);
        if (st.hist.length > 600) st.hist = st.hist.filter((_, i) => i % 2 === 0 || i === st.hist.length - 1); // si dimezza, resta tutta la partita
      }
    },

    // ---------- nomi realistici: governo, popoli e unioni storiche ----------
    // famiglia di un territorio: il paese madre con tutte le sue regioni e dipendenze (Francia = Francia, Corsica, Guyana…)
    fam(id) { return (META[id] && META[id].parent) || id; },
    // territori a cui un impero punta: la propria patria perduta (x4) e le rivendicazioni storiche del regime (x2.5)
    wants(o) {
      const K = this.founder(o), F = this.fam(K), w = {};
      const L = window.GD_LORE;
      if (L && this.ev().on && this.ev().politics) {
        const i = this.ideo(o), g = ["naz", "mon", "mil"].includes(i) ? "aut" : ["lib", "con", "soc"].includes(i) ? "dem" : null;
        for (const c of L.CLAIMS) if (c.k === K && c.m !== "*" && (c.n[i] || (g && c.n[g]))) for (const x of c.m) w[x] = 2.5;
      }
      for (const id in META) if (this.fam(id) === F) w[id] = 4;
      return w;
    },
    // rinascita: chi riconquista la madrepatria scomparsa la fa rinascere (Scozia che riprende il Regno Unito,
    // ribelli irlandesi che riprendono l'Irlanda). Le democrazie e i re le ridanno nome e bandiera; i regimi tengono il loro nome.
    rebirth(win, taken) {
      const st = this.state, K = this.founder(win), P = this.fam(K);
      if (META[win] || !META[P] || !taken.includes(P) || this.ownedBy(P).length) return null; // solo nazioni nate da ribellioni, guerre civili, uscite
      const nat = st.nations[win];
      if (nat && nat.reb === P) return null;
      if (nat && nat.tier >= 2) return null; // un grande impero ha già il suo titolo
      const before = this.name(win), X = META[P].n, gv = this.gov(win);
      const same = "RFMA".includes(gv);
      const keep = nat || { born: st.round };
      st.nations[win] = Object.assign({}, keep, { home: P, reb: P }, same ? { n: X, n0: X, flag: "=" + P, f0: "=" + P } : {});
      if (st.eliminated[P]) delete st.eliminated[P];
      const text = same ? (before === X ? `Restaurazione: rinasce ${X}` : `${before} riconquista ${X} e ne restaura lo Stato`)
        : `${before} riconquista ${X} sotto il proprio regime`;
      return { type: "reborn", o: win, text };
    },
    // modalita: "classica" (attaccante a caso) o "storia" (attacca chi ha un motivo: regime, guerre, terre perdute, prede deboli)
    storia() { return !!(this.state && this.state.mode === "storia"); },
    ev() {
      const E = this.settings.events;
      if (!this.storia()) return E;
      return Object.assign({}, E, { on: true, politics: true, diplomacy: true, coup: true, revolt: true, civil: true, secession: true });
    },
    // voglia di fare la guerra (modalita Storia): dittature e regimi piu aggressivi delle democrazie;
    // chi e gia in guerra continua; i dittatori instabili cercano una guerra per distrarre il popolo; chi ha disordini in casa si ferma
    drive(o, n) {
      const L = window.GD_LORE;
      if (!L) return 1;
      const i = this.ideo(o), gv = this.gov(o), p = this.pol(o), dem = this.isDemGov(gv);
      const A = { naz: 3, mil: 2.6, com: 2.2, isl: 2.2, mon: 1.5, teo: 1.2, con: 1.1, soc: 0.7, tec: 0.7, lib: 0.6 }[i] || 1;
      let w = A * Math.pow(n, 0.25) * (1 + 0.8 * Math.min(this.wars(o).length, 3));
      // carattere della forma di governo: fascisti e imperi aggressivi, IA e federazione mondiale prudenti, il protettorato non attacca da solo
      w *= { N: 1.5, K: 1.3, L: 1.3, B: 0.8, S: 0.9, H: 0.7, Z: 0.6, W: 0.7, U: 0.3, P: 0.02 }[gv] || 1;
      if (this.state.unrest && this.state.unrest[o] >= this.state.round) w *= 0.4;
      if (dem && p.stab < 35) w *= 0.7;
      if (!dem && p.stab < 35) w *= 1.4;
      if (this.activeMods(o).some((x) => x.m > 1)) w *= 1.3; // boom economico, riforma militare: ci si sente forti
      if (this.leadDrive) w *= this.leadDrive(o); // carattere del leader (js/potenze.js)
      return w;
    },
    // perche si attacca (modalita Storia): il motivo piu forte, scritto in breve
    // casus belli in stile dispaccio militare: brevi (si leggono in un colpo d'occhio), formali, più varianti
    // per motivo così lo spettatore non legge sempre la stessa frase. Formato "Motivo: Paese" per evitare articoli sbagliati.
    // Ogni tanto (6%) un incidente raro e sorprendente prende il posto del motivo normale.
    why(o, q, ed, want, agg) {
      const L = window.GD_LORE, N = this.name(q);
      if (!L) return "";
      const any = (l) => l[rnd(l.length)];
      const io0 = this.ideo(o), iq = this.ideo(q), demO = this.isDemGov(this.gov(o)), demQ = this.isDemGov(this.gov(q));
      const X = (i) => L.IDEO[i] || { n: i, s: i, a: "i" }, p = this.pol(o);
      const cb = this.ecoCasus && this.ecoCasus(o, q); // rappresaglia per dirottamenti, blocchi, embarghi
      if (cb) return cb;
      const pw = this.potWhy && this.potWhy(o, q, ed); // coalizione, piano di conquista, paura, guerra diversiva (js/potenze.js)
      if (pw) return pw;
      const rw = this.risWhy && this.ecoOn && this.ecoOn() && this.risWhy(o, q, ed); // corsa a una risorsa (js/risorse.js)
      if (rw) return rw;
      const rv = this.rival(o, q);
      if (rv && Math.random() < 0.6) return any([`Rivalità storica: ${N}`, `Nemico giurato: ${N}`, `Resa dei conti: ${N}`]);
      if (this.atWar(o, q)) return any([`Ostilità in corso: ${N}`, `Riapertura del fronte: ${N}`, `Nuova offensiva: ${N}`]);
      const lost = ed.find(([, d]) => want[d] === 4);
      if (lost) return any([`Recupero dei territori perduti: ${this.origName(lost[1])}`, `Revanscismo: ${this.origName(lost[1])}`]);
      if (Math.random() < 0.06) return any([
        `Ambasciatore assassinato: accuse a ${N}`, `Rete di spionaggio smascherata: ${N}`, `Gasdotto sabotato: accuse a ${N}`,
        `Mercantile affondato: accuse a ${N}`, `Giacimento conteso al confine: ${N}`, `Incidente diplomatico: ${N}`,
        `Ultimatum respinto: ${N}`, `Rapimento di un erede al trono: ${N}`, `Disordini dopo una finale di calcio: ${N}`,
        `Profanazione di un santuario nazionale: ${N}`, `Diga contesa: ${N}`,
      ]);
      const cl = ed.find(([, d]) => want[d]);
      if (cl) return any([`Rivendicazione storica: ${this.origName(cl[1])}`, `Pretese territoriali: ${this.origName(cl[1])}`, `Irredentismo: ${this.origName(cl[1])}`]);
      if (!demO && p.stab < 35) return any(["Regime in crisi: guerra per il consenso", "Crisi interna: si cerca un nemico esterno"]);
      if (demO && !demQ) return any([`Intervento contro il regime ${X(iq).s}: ${N}`, `Missione per la democrazia: ${N}`]);
      if (!demO && io0 !== iq && ["com", "naz", "isl"].includes(io0)) return `Scontro ideologico: ${X(io0).n} contro ${X(iq).n}`;
      const r = (agg[o] ? agg[o].pop : 1) / Math.max(1, agg[q] ? agg[q].pop : 1);
      if (r >= 3) return any([`Bersaglio vulnerabile: ${N}`, `Opportunità strategica: ${N}`, `Difese al collasso: ${N}`]);
      if (["naz", "mil", "mon"].includes(io0)) return any([`Politica espansionistica: governo ${X(io0).s}`, "Dottrina dello spazio vitale"]);
      if (demO && demQ) return any([`Contenzioso di frontiera: ${N}`, `Incidente di confine: ${N}`]);
      return any([`Mire espansionistiche: ${N}`, `Ambizioni egemoniche: ${N}`]);
    },
    // quanto conviene attaccare un certo impero (modalita Storia): nemici ideologici e prede piu deboli
    prey(o, d, popO, popD) {
      const L = window.GD_LORE;
      if (!L) return 1;
      const io0 = this.ideo(o), id0 = this.ideo(d), demO = this.isDemGov(this.gov(o)), demD = this.isDemGov(this.gov(d));
      let w = 1;
      if (demO && demD) w *= 0.15; // le democrazie non si fanno quasi mai la guerra
      else if (demO && !demD) w *= 1.6; // ma combattono le dittature
      else if (!demO && io0 === id0) w *= 0.5; // regimi dello stesso colore: piu spesso amici
      else if (!demO) w *= 1.4; // regimi contro chi la pensa diversamente
      if (io0 === "com" && ["mon", "con", "naz"].includes(id0)) w *= 1.3;
      if (io0 === "naz" && ["com", "lib", "soc"].includes(id0)) w *= 1.3;
      const P = window.GD_POLITICA, gO = this.gov(o), gD = this.gov(d);
      if (P && P.affine && !(demO && demD) && P.affine(gO, gD)) w *= 0.6; // governi della stessa famiglia: più spesso amici
      const nd = this.nation(d), no = this.nation(o);
      if ((gD === "P" && nd && nd.prot === o) || (gO === "P" && no && no.prot === d)) w *= 0.05; // protettore e protetto non si combattono
      const r = Math.max(1, popO) / Math.max(1, popD); // le prede deboli attirano (meno per le democrazie)
      w *= Math.max(0.35, Math.min(2.5, Math.pow(r, demO ? 0.15 : 0.35)));
      return w;
    },
    founder(o) { if (META[o]) return o; const n = this.nation(o); return (n && n.home) || this.home(o); },
    gov(o) { const n = this.nation(o); if (n && n.gov) return n.gov; const P = window.GD_POLITICA; return (P && P.GOV[this.founder(o)]) || "R"; },
    // governo con elezioni (anche ristrette): scheda in js/politica.js (GOVS)
    isDemGov(g) { const P = window.GD_POLITICA; return P && P.isDem ? P.isDem(g) : "RFM".includes(g); },
    govInfo(g) { const P = window.GD_POLITICA; return (P && P.govInfo) ? P.govInfo(g) : { dem: "RFM".includes(g) ? 1 : 0, ideo: null, stab: 0 }; },
    // paese di cultura cristiana (per la teocrazia): non musulmano e fuori dalle aree asiatiche non cristiane
    christian(o) { const P = window.GD_POLITICA, c = P && P.CULT[this.founder(o)]; return !this.muslim(o) && !!c && !["sin", "mon", "jp", "sea", "sa", "isr"].includes(c); },
    // paese ricco: molto commercio se l'economia è accesa, altrimenti grande popolazione
    rich(o) { return this.tradeOf && this.ecoOn && this.ecoOn() ? this.tradeOf(o) >= 25 : this.totals(o).pop >= 60e6; },
    // nome e bandiera "di base" (senza titoli): il paese reale, o la nazione nata da un evento
    baseOf(o) {
      const n = this.nation(o);
      if (n && n.n0) return { n: n.n0, flag: n.f0 || null };
      if (META[o]) return { n: META[o].n, flag: null };
      return { n: (n && n.n) || o, flag: (n && n.flag) || null };
    },
    // il nome è compatibile con chi governa? (Regno = monarchia; Impero, Zarato, Sultanato = monarchia o regime)
    fits(n, gv) {
      if (/^(Regno|Regni|Corona|Granducato)\b/i.test(n)) return "MAVK".includes(gv);
      if (/^(?:Nuovo )?(Impero|Zarato|Sultanato)\b/.test(n)) return "MADGVKNY".includes(gv);
      if (/^(Califfato|Emirat[oi]|Repubblica Islamica|Unione Islamica)\b/i.test(n)) return "IEL".includes(gv);
      return true;
    },
    titleFor(o) {
      const t = this._titleFor(o);
      if (!t || t.n === this.name(o)) return t; // controlla i doppioni anche per i nomi piccoli (due "Unione del Medio Oriente")
      const taken = new Set();
      for (const x of this.owners()) if (x !== o) taken.add(this.name(x));
      if (!taken.has(t.n)) return t;
      if (t.rule && t.rule.startsWith("r:")) return null; // il paese madre esiste ancora altrove: la regione tiene il suo nome
      return Object.assign({}, t, { n: this.uniqueTitle(t.n, o, taken, t.rule), flag: null });
    },
    stateName(id) {
      return aliases[id] || String(META[id]?.n || id).replace(/^Rep. Pop. di /, "");
    },
    identityPlace(id) { return this.di(this.stateName(id)); },
    legacyPlace(id) {
      const name = this.stateName(id);
      const definite = {
        CAN: "del", BRA: "del", JPN: "del", VNM: "del", SDN: "del",
        DEU: "della", ESP: "della", FRA: "della", RUS: "della", CHN: "della", THA: "della", KOR: "della", PRK: "della",
        IND: "dell'", IRN: "dell'", IRQ: "dell'", AFG: "dell'", IDN: "dell'", AUS: "dell'",
      }[id];
      return definite ? definite + (definite.endsWith("'") ? "" : " ") + name : this.legacyDi(name);
    },
    uniqueTitle(name, founder, taken, signature, gov = this.gov(founder)) {
      if (!taken.has(name)) return name;
      const P = window.GD_POLITICA, key = this.founder(founder);
      const place = this.identityPlace(key);
      const alternative = P.title(gov, "state", place, key + "|" + signature);
      if (!taken.has(alternative)) return alternative;
      const qualified = name + " (" + this.stateName(key) + ")";
      if (!taken.has(qualified)) return qualified;
      let i = 2;
      while (taken.has(qualified + " " + i)) i++;
      return qualified + " " + i;
    },
    pairPlace(a, b, legacy = false) {
      const A = legacy ? this.legacyPlace(a) : this.identityPlace(a);
      const B = legacy ? this.legacyPlace(b) : this.identityPlace(b);
      const tail = A.startsWith('di ') && B.startsWith('di ') ? this.stateName(b) : B;
      return A + (/^[EeÈè]/.test(tail) ? ' ed ' : ' e ') + tail;
    },
    pairTitle(gv, a, b, pact) {
      return window.GD_POLITICA.title(gv, pact ? 'pact' : 'state', this.pairPlace(a, b), a + '|' + b);
    },
    identityArea(ids, founder) {
      const P = window.GD_POLITICA, own = new Set(ids);
      const roots = ids.filter((t) => META[t] && !META[t].parent);
      if (!roots.length) return null;
      const places = P.AREAS.filter((area) => {
        const scope = area.ids.split(" ");
        const held = scope.filter((t) => own.has(t)).length;
        return scope.includes(founder) && held >= area.min && held >= roots.length * 0.45;
      });
      if (places.length) return places[0].label;
      const count = (area, value) => roots.filter((t) => META[t][area] === value);
      const above = (area, label, balance) => {
        const value = META[founder] && META[founder][area];
        if (!label[value]) return null;
        const held = count(area, value), size = IDS.filter((t) => !META[t].parent && META[t][area] === value).length;
        if (held.length < roots.length * 0.60 || held.length < Math.max(3, Math.ceil(size * balance))) return null;
        if (area === "cont" && size >= 15 && new Set(held.map((t) => META[t].sub)).size < 3) return null;
        return label[value];
      };
      return above("cont", P.CONT, 0.55) || above("sub", P.SUB, 0.50);
    },
    _titleFor(o) {
      const P = window.GD_POLITICA, FD = window.FLAG_DATA;
      const ids = this.ownedBy(o), own = new Set(ids), cnt = ids.length;
      const key = this.founder(o), gv = this.gov(o), nat = this.nation(o);
      const fl = (k) => (k && (k[0] === "=" || FD[k]) ? k : null); // bandiera vera solo se scaricata
      // livello con isteresi: si perde solo scendendo sotto il 75% della soglia
      // livello 3 (Federazione Mondiale, Impero Universale): almeno 40 territori e il 40% di quelli in gioco, e uno solo
      // alla volta (prima a 40 territori, il 14% del mondo, e ne convivevano due o tre)
      const T3 = Math.max(40, Math.ceil(0.4 * Object.keys(this.state.owner).length));
      const other3 = this.owners().some((x) => x !== o && this.state.nations[x] && this.state.nations[x].tier === 3);
      let tier = cnt >= T3 && !other3 ? 3 : cnt >= 15 ? 2 : 0;
      if (nat && nat.tier > tier && cnt >= Math.ceil((nat.tier === 3 ? T3 : 15) * 0.75)) tier = nat.tier;
      if (!P) return null;
      if (nat && (nat.fed || nat.kind === "merge") && tier < 2) return null;
      // rivendicazioni storiche secondo chi governa (Nuovo Impero Romano, Unione Sovietica, Grande Serbia…)
      const L = window.GD_LORE;
      const mine = L && (this.settings.imperiLive || (tier < 3 && !(nat && nat.tier === 3))) ? L.CLAIMS.filter((c) => c.k === key) : [];
      let rivendicazione = null;
      if (mine.length) {
        const id0 = this.ideo(o), MOD = ["lib", "con", "soc"];
        const grp = (i) => (["naz", "mon", "mil"].includes(i) ? "aut" : MOD.includes(i) ? "dem" : null);
        const keyFor = (c, i) => {
          const fam = this.govInfo(gv).fam;
          const keys = [i, grp(i)];
          if (this.settings.imperiLive) {
            if (fam === "dem" || this.isDemGov(gv)) keys.push("dem", "lib", "soc", "con");
            if (fam === "mon" || fam === "aut") keys.push("mon", "aut", "mil", "naz", "con");
            if (fam === "isl") keys.push("isl");
            if (fam === "com") keys.push("com");
            keys.push(...Object.keys(c.n).filter((k) => /^Grande |^Intermarium$|^India Indivisa$/.test(c.n[k])));
          }
          return keys.find((k) => c.n[k] && (k !== "com" || gv === "C") && this.fits(c.n[k], gv));
        };
        const nameFor = (c, i) => {
          if (this.settings.imperiLive && c.id === "brit" && "HZS".includes(gv)) return { H: "Direttorato Britannico", Z: "Rete Britannica", S: "Compagnia Britannica" }[gv];
          return c.n[keyFor(c, i)] || null;
        };
        const flagFor = (c, i) => fl(c.f?.[keyFor(c, i)] || null);
        const ext = ids.filter((x) => x !== key && META[x].parent !== key); // conquiste vere (senza le regioni interne)
        const have = (c) => (c.req && !c.req.every((x) => own.has(x)) ? -1 : c.m === "*" ? ext.length : c.m.filter((x) => own.has(x) && META[x].parent !== key).length);
        const cur = nat && nat.rule && nat.rule.startsWith("c:") ? mine.find((c) => "c:" + c.id === nat.rule) : null;
        // il nome proclamato resta finché non cambia il regime (i moderati non lo cambiano)
        if (cur && nat.rgov === gv && this.fits(nat.n, gv) && have(cur) >= Math.ceil(cur.need * 0.75) && (nameFor(cur, id0) === nat.n || (MOD.includes(id0) && !nameFor(cur, id0))))
          return { n: nat.n, flag: nat.flag || null, rule: nat.rule, tier: Math.max(tier, 1) };
        let best = null, bh = -1;
        for (const c of mine) {
          const h = have(c);
          if (h < c.need) continue;
          if (nameFor(c, id0) && h > bh) { best = c; bh = h; }
          if (this.settings.imperiLive && (!rivendicazione || h > rivendicazione.h)) rivendicazione = { c, h };
        }
        if (best) return { n: nameFor(best, id0), flag: flagFor(best, id0), rule: "c:" + best.id, tier: Math.max(tier, 1) };
      }
      if (tier >= 2) {
        const area = (tier === 2 || this.settings.imperiLive) && this.identityArea(ids, key);
        const intercontinentale = this.settings.imperiLive && cnt >= 15 && !area && this.titoloEsteso(ids, gv, this.home(o));
        if (intercontinentale) return { n: intercontinentale, flag: null, rule: "estensione:" + intercontinentale, tier };
        const pact = area && (gv === "F" || nat?.fed || nat?.kind === "merge");
        const form = tier === 3 ? "world" : pact ? "pact" : "state";
        const place = area || this.identityPlace(key);
        const firmaLuogo = area || this.legacyPlace(key);
        const rule = tier === 3 ? "t3v3" : "t2v3:" + form + ":" + firmaLuogo;
        const signature = key + "|" + firmaLuogo + "|" + (this.state.lead?.[o]?.c || "");
        if (nat?.rule === rule && nat.rgov === gv) return { n: nat.n, flag: null, rule, tier };
        return { n: P.title(gv, form, place, signature), flag: null, rule, tier };
      }
      if (rivendicazione) {
        const { c } = rivendicazione;
        const terre = ids.filter((id) => id !== key && (c.m === "*" || c.m.includes(id)));
        const zone = {};
        for (const id of terre) { const sub = META[id].sub; zone[sub] = (zone[sub] || 0) + 1; }
        const area = Object.keys(zone).sort((a, b) => zone[b] - zone[a] || a.localeCompare(b))[0];
        const place = P.SUB[area] || this.identityPlace(key);
        return { n: P.title(gv, "state", place, c.id), flag: null, rule: "c:" + c.id, tier: 1 };
      }
      // unioni realmente esistite (vince quella con più membri; a parità resta quella attuale)
      let best = null, bc = 0;
      for (const u of P.UNIONS) {
        if (!u.m.includes(key) || (u.founders && !u.founders.includes(key)) || (u.gov && u.gov !== gv) || !this.fits(u.n, gv) || (u.req && !u.req.every((x) => x === key || own.has(x)))) continue;
        const c = u.m.filter((x) => own.has(x) && (x === key || META[x].parent !== key)).length; // le regioni interne non contano
        if (c < u.need) continue;
        if (c > bc || (c === bc && nat && nat.rule === "u:" + u.id)) { best = u; bc = c; }
      }
      if (best) return { n: best.n, flag: ["rau3", "gulf", "yugo"].includes(best.id) ? null : best.wiki ? fl("u-" + best.id) : fl(best.flag), rule: "u:" + best.id, tier: 1 };
      // due popoli importanti sotto lo stesso governo: "Regno Unito di Svezia e Norvegia", "Repubblica Unita di Tanganica e Zanzibar"…
      const kp = META[key] ? META[key].pop : 0;
      const since = this.state.since || {};
      const okP = (x) => { const m = META[x]; return (since[x] || 0) <= this.state.round - this.ts(8) && x !== key && m.parent !== key && !(META[key] && x === META[key].parent) && m.cat !== "dep" && m.cat !== "ind" && m.pop >= Math.max(5e6, kp * 0.35); };
      let partner = null;
      // il partner resta lo stesso finché fa parte dell'impero (niente cambi di nome a ogni conquista)
      const cur = nat && nat.rule && nat.rule.startsWith("p:") ? nat.rule.slice(2) : null;
      if (cur && own.has(cur) && okP(cur)) partner = cur;
      else if (cnt >= 3 && kp >= 1e6) for (const x of ids) if (okP(x) && (!partner || META[x].pop > META[partner].pop)) partner = x;
      if (partner && kp) {
        return { n: this.pairTitle(gv, key, partner, false), flag: null, rule: "p:" + partner, tier: 1 };
      }
      return null; // resta il nome del paese
    },
    // Cambio di regime, nome costituzionale e insegna del movimento.
    regimeChange(o, forced, what0, issaBandiera = true) {
      const P = window.GD_POLITICA;
      if (!P) return null;
      const st = this.state, key = this.founder(o), cur = this.gov(o);
      const precedente = this.rilevaInsegna(o);
      if (this.nsEnd) this.nsEnd(o);
      const mus = this.muslim(o), chr = this.christian(o), rich = this.rich(o), cnt = this.totals(o).count;
      // transizioni: da quale governo si passa a quale (pesi). Le forme nuove nascono solo dove sono plausibili.
      const T = {
        R: { G: 55, D: 25, C: 10, I: mus ? 10 : 0, N: 6, O: rich ? 5 : 0, H: rich ? 5 : 0, T: chr ? 3 : 0, Y: 3 },
        F: { G: 50, D: 30, C: 10, I: mus ? 10 : 0, N: 6, O: rich ? 5 : 0, H: rich ? 5 : 0, B: 2 },
        M: { R: 40, G: 30, D: 15, I: mus ? 15 : 0, T: chr ? 4 : 0, K: cnt >= 12 ? 10 : 0 },
        A: { R: 35, G: 30, D: 15, I: mus ? 20 : 0, V: cnt >= 4 ? 15 : 0, K: cnt >= 12 ? 10 : 0, L: mus ? 5 : 0 },
        D: { G: 40, R: 35, C: 10, I: mus ? 15 : 0, N: 15, Y: 5, H: rich ? 5 : 0, B: 3 },
        G: { R: 45, D: 35, G: 20, Y: 10, B: 4 },
        C: { R: 50, D: 40, G: 10, Y: 10, H: rich ? 5 : 0 },
        I: { R: 35, G: 30, D: 35, L: 10 }, E: { R: 30, G: 35, D: 35, L: 15 },
        O: { R: 40, D: 30, G: 20, S: rich ? 10 : 0 }, V: { A: 40, R: 20, B: 20, D: 20 }, K: { A: 30, R: 30, V: 25, D: 15 },
        T: { R: 40, D: 30, G: 30 }, L: { I: 40, E: 30, G: 30 }, B: { D: 40, G: 30, R: 30 }, N: { R: 50, G: 30, D: 20 },
        Y: { R: 50, D: 30, C: 20 }, P: { R: 60, D: 40 }, H: { R: 40, Z: 20, S: 20, W: 20 }, Z: { H: 50, R: 50 },
        S: { R: 40, H: 30, D: 30 }, W: { R: 60, H: 20, D: 20 }, U: { F: 70, R: 30 },
      }[cur] || { G: 60, D: 40 };
      const opts = Object.entries(T).filter(([, w]) => w > 0);
      let x = Math.random() * opts.reduce((s, [, w]) => s + w, 0), ng = opts[0][0];
      for (const [k, w] of opts) { x -= w; if (x <= 0) { ng = k; break; } }
      if (typeof forced === "string") ng = forced; // "true" (golpe degli spettatori) = governo scelto dalla tabella
      if (ng === "I" && key === "AFG") ng = "E";
      const old = this.name(o);
      const X = this.origName(key);
      const nat = st.nations[o];
      const b0 = this.baseOf(o);
      const LR = window.GD_LORE;
      const place = this.identityPlace(key);
      const n0 = ng === ((P.GOV && P.GOV[key]) || "R") && META[o] ? X :
        ng === "C" && LR && LR.COMNAME[key] ? LR.COMNAME[key] : P.title(ng, "state", place, key + "|constitution");
      st.nations[o] = Object.assign({ home: this.home(o), born: st.round }, nat || {}, { n0, gov: ng, kind: "coup" });
      if (b0.flag) st.nations[o].f0 = b0.flag; else delete st.nations[o].f0;
      st.nations[o].n = n0; if (b0.flag) st.nations[o].flag = b0.flag; else delete st.nations[o].flag;
      delete st.nations[o].rule; delete st.nations[o].flagMembers; st.nations[o].tier = 0;
      if (LR) {
        const p = this.pol(o);
        p.ideo = this.govInfo(ng).ideo || { D: p.ideo === "con" ? "con" : "naz", M: "con" }[ng] || pickObj({ lib: 40, soc: 35, con: 25 });
        p.since = st.round; p.stab = 45 + rnd(15) + (this.govInfo(ng).stab || 0); p.won = p.lost = 0;
        if (ng === "P") { const pr = this.wars(o).sort((a, b) => this.totals(b).pop - this.totals(a).pop)[0]; if (pr) st.nations[o].prot = pr; }
        else delete st.nations[o].prot;
        p.next = this.isDemGov(ng) ? st.round + this.ts(4 + rnd(8)) : 0;
      }
      if (issaBandiera) this.adottaInsegna(o, cur, ng, precedente);
      this.updateTitle(o, true);
      const now = this.name(o);
      // nome nuovo deciso qui (non da updateTitle): in cronaca anche se il colpo di stato è "minore" (record() toglie il doppione)
      if (now !== old && !(st.chron || []).some((c) => c.k === "nome" && c.o === o && c.n === now && c.r === st.round)) this.chron(o, `${old} diventa ${now}`, "nome", null, now);
      if (what0) return { gov: ng, text: now !== old ? `${what0} ${this.prep("in", old)}: nasce ${now}` : `${what0} ${this.prep("in", old)}` };
      const what = { G: any(["Colpo di stato militare", "Golpe militare", "Pronunciamento militare"]), D: any(["Svolta autoritaria", "Pieni poteri al capo del governo", "Sospesa la costituzione"]), C: any(["Rivoluzione comunista", "Presa del potere comunista"]), R: cur === "M" || cur === "A" ? any(["Cade la monarchia", "Abdicazione del sovrano"]) : any(["Rivoluzione democratica", "Transizione democratica"]), I: any(["Rivoluzione islamica", "Presa del potere islamista"]), E: any(["Rivoluzione islamica", "Presa del potere islamista"]),
        O: any(["Le grandi famiglie prendono il potere", "Il voto ristretto ai notabili"]), V: any(["Il regno si spezza tra i grandi feudatari", "I baroni impongono i loro poteri al sovrano"]),
        K: any(["Il sovrano proclama l'impero dei popoli", "Nasce un impero multinazionale"]), T: any(["Il clero prende il potere", "Proclamata la teocrazia"]),
        L: any(["Proclamato il califfato", "Restaurato il califfato"]), B: any(["Lo stato crolla, governano i clan", "Il potere passa ai consigli tribali"]),
        N: any(["Marcia sulla capitale: i fascisti al potere", "Instaurato il regime fascista"]), Y: any(["La rivoluzione affida il potere a un direttorio", "Insediato il comitato rivoluzionario"]),
        P: any(["Il paese si arrende e accetta la tutela straniera", "Instaurato il protettorato"]), H: any(["Il governo passa agli esperti", "Nasce la tecnocrazia"]),
        Z: any(["Il governo affida il potere alle IA", "Le decisioni passano agli algoritmi"]), S: any(["Le grandi compagnie comprano lo Stato", "Il consiglio d'amministrazione prende il potere"]),
        W: any(["Referendum digitale: decide il popolo in rete", "Nasce la democrazia diretta digitale"]), U: any(["Nasce la Federazione mondiale", "Il mondo si unisce in una federazione"]) }[ng] || "Cambio di regime";
      return { gov: ng, text: now !== old ? `${what} ${this.prep("in", old)}: nasce ${now}` : `${what} ${this.prep("in", old)}` };
    },
    // durate della lore (in round): più corte quando chi vince prende tutto l impero (partite di ~90 round)
    ts(n) { return this.settings.takes === "empire" ? Math.max(1, Math.round(n * 0.35)) : n; },
    // ---------- politica interna: chi governa, elezioni, stabilità ----------
    legacyDi(x) {
      if (/^(Stati Uniti|Emirati)/.test(x)) return "degli " + x;
      if (/^(Paesi |Regni )/.test(x)) return "dei " + x;
      if (/^(Isole|Filippine|Maldive|Comore|Seychelles|Bahamas|Fær|Figi|Antille)/.test(x)) return "delle " + x;
      if (/^[AEIOUÀÈÉÌÒÙ]/i.test(x)) return "d'" + x;
      const w = x.split(/[\s-]/)[0];
      if (NOART_LEGACY.test(x) || /a$/.test(w)) return "di " + x;
      return (/^(Z|S[^aeiou]|Gn|Ps|X|Y)/.test(x) ? "dello " : "del ") + x;
    },
    di(x) { return this.pa('di', x); },
    art(x) {
      if (geoArt.has(x)) return geoArt.get(x);
      const w = x.split(/\s/)[0];
      if (/^(Paesi|Regni|Territori)$/.test(w)) return 'i';
      if (/^(Stati|Emirati)$/.test(w)) return 'gli';
      if (/^(Isole|Province)$/.test(w)) return 'le';
      if (/^Grande /.test(x)) return /a$/.test(x.split(/\s/)[1]) ? 'la' : 'il';
      if (vocali.test(x)) return "l'";
      if (w === 'Corona') return 'la';
      if (articoloLo.test(x)) return 'lo';
      return /(?:a|ione|tà|esi)$/.test(w) ? 'la' : 'il';
    },
    ar(x) { return unisci(this.art(x), x); },
    sog(x) { return this.ar(x); },
    plur(x) { return /^(i|gli|le)$/.test(this.art(x)); },
    pa(p, x) { return unisci(PREP[p]?.[articoli.indexOf(this.art(x))] || p, x); },
    prep(p, x) {
      // In Italia e in Brasile, ma negli Stati Uniti e nel Regno Unito.
      if (p === 'in' && geoArt.has(x) && !this.plur(x) && x !== 'Regno Unito') return 'in ' + x;
      return this.pa(p, x);
    },
    muslim(o) { const L = window.GD_LORE, P = window.GD_POLITICA, k = this.founder(o); return !!(L && (L.MUSLIM.has(k) || (P && ["ar", "mg", "ir", "tr"].includes(P.CULT[k])))); },
    pol(o) {
      const st = this.state;
      st.pol = st.pol || {};
      let p = st.pol[o];
      if (!p) {
        const gv = this.gov(o), r = st.round, dem = this.isDemGov(gv);
        const ideo = this.govInfo(gv).ideo || { D: "naz" }[gv] || pickObj({ lib: 30, con: 30, soc: 28, naz: 12 });
        p = st.pol[o] = { ideo, since: r, next: dem ? r + this.ts(3 + rnd(24)) : 0, stab: (dem ? 62 + rnd(12) : 50 + rnd(15)) + (this.govInfo(gv).stab || 0), won: 0, lost: 0 };
      }
      return p;
    },
    // ideologia di chi governa (per le forme non democratiche è fissata dal regime)
    ideo(o) {
      const gv = this.gov(o), fx = !this.isDemGov(gv) && this.govInfo(gv).ideo; // nei regimi l'ideologia la fissa il governo
      if (fx) return fx;
      const p = this.pol(o);
      return gv === "D" && !["naz", "con", "mil", "mon"].includes(p.ideo) ? "naz" : p.ideo;
    },
    isSig(o) { if (o === this.settings.fav) return true; const t = this.totals(o); return t.pop >= 40e6 || t.count >= 4; },
    election(o, early) {
      const L = window.GD_LORE, st = this.state, p = this.pol(o), cur = p.ideo, r = st.round;
      const W = { lib: 24, con: 24, soc: 24, naz: 9, com: 4, isl: this.muslim(o) ? 10 : 0 };
      W[cur] = (W[cur] || 5) * (p.stab >= 60 ? 2.2 : p.stab >= 40 ? 1.2 : 0.45);
      if (p.won >= 2) { W.naz *= 1.4; W.con *= 1.3; W[cur] *= 1.4; } // le vittorie premiano chi governa e i nazionalisti
      if (p.lost >= 2) { W.naz *= 1.8; W.com *= 1.6; W[cur] *= 0.6; } // le sconfitte premiano gli estremi
      if (this.activeMods(o).some((x) => x.m < 1)) { W.naz *= 1.4; W.com *= 1.4; W[cur] *= 0.6; }
      const ng = pickObj(W);
      p.won = p.lost = 0; p.next = r + this.ts(18 + rnd(10)); p.stab = Math.min(100, p.stab + 6); p.lastE = r;
      if (ng === cur) return { changed: false, ideo: ng };
      const before = this.name(o);
      p.ideo = ng; p.since = r;
      this.updateTitle(o, true);
      const after = this.name(o);
      const EX = ["naz", "com", "isl"];
      return { changed: true, ideo: ng, big: after !== before || EX.includes(ng) || EX.includes(cur) || this.totals(o).pop >= 100e6, text: `${early ? "Elezioni anticipate" : "Elezioni"} ${this.prep("in", before)}: vincono ${L.IDEO[ng].a} ${L.IDEO[ng].n}` + (after !== before ? `, che proclamano ${after}` + this.exileNote(o, after) : "") };
    },
    regimeEvent(o, ng, what) { const r = this.regimeChange(o, ng, what); return r ? { type: "coup", text: r.text } : null; },
    rollPolitics(ev, used, agg) {
      const st = this.state, r = st.round, E = this.ev(), L = window.GD_LORE, f = E.freq * (this.storia() ? 1.6 : 1);
      if (!L) return;
      const T = this.storia() ? 10 : 0; // nella modalita Storia le crisi scattano prima
      st.pol = st.pol || {};
      for (const o of Object.keys(st.pol)) if (!agg[o]) delete st.pol[o];
      let changes = 0;
      for (const o of Object.keys(agg)) {
        const p = this.pol(o), gv = this.gov(o), dem = this.isDemGov(gv), n = agg[o].length;
        const wars = this.wars(o).length, bad = this.activeMods(o).some((x) => x.m < 1);
        // stabilità: imperi grandi, guerre e sventure la fanno scendere
        let target = (dem ? 66 : 58) + (this.govInfo(gv).stab || 0) - Math.min(14, 2 * Math.sqrt(n - 1)) - 4 * Math.min(wars, 3) - (bad ? 12 : 0);
        if (this.settings.imperiLive) target -= this.sovraestensione(o, agg[o]);
        if (this.storia()) target += 2 * Math.min(p.won, 4) - 5 * Math.min(p.lost, 6) - (this.activeMods(o).some((x) => x.m > 1) ? -6 : 0); // vittorie e benessere tengono su il governo, le sconfitte lo affondano
        if (this.storia()) {
          p.won *= 0.9; p.lost *= 0.9; // conta la guerra recente, non quella di 50 round fa
          target -= 8 + 3 * Math.min(wars, 3); // mondo piu turbolento, stanchezza da guerra
          if (Math.random() < 0.025) p.stab -= 12 + rnd(18); // scandali, crisi economiche, proteste di piazza
        }
        p.stab = Math.max(0, Math.min(100, p.stab + (target - p.stab) * 0.06 + (Math.random() - 0.5) * 4));
        if (used.has(o) || changes >= 4) continue;
        let e = null;
        // forme nuove che nascono da situazioni precise (prima delle regole generali)
        const own = Object.keys(st.owner || {}), mine = own.filter((id) => st.owner[id] === o).length;
        const big = wars ? this.wars(o).map((q) => this.totals(q).pop).sort((a, b) => b - a)[0] || 0 : 0;
        if (dem && gv !== "U" && own.length && mine >= own.length / 2 && Math.random() < 0.2) e = this.regimeEvent(o, "U", null);
        else if (E.coup && gv !== "P" && n <= 2 && wars && big >= 5 * this.totals(o).pop && p.stab < 30 + T && p.lost >= 2 && Math.random() < 0.04 * f) e = this.regimeEvent(o, "P", null);
        else if (gv === "P" && (!this.nation(o) || !this.nation(o).prot || !this.ownedBy(this.nation(o).prot).length) && Math.random() < 0.3) e = this.regimeEvent(o, "R", "Il protettore è caduto: il paese torna libero");
        else if (gv === "Y" && r - p.since >= this.ts(8) && Math.random() < 0.15) e = this.regimeEvent(o, null, "Il direttorio lascia il potere");
        else if (E.coup && (gv === "A" || gv === "M") && n >= 12 && Math.random() < 0.01 * f) e = this.regimeEvent(o, "K", null);
        else if (E.coup && (gv === "I" || gv === "E") && n >= 4 && Math.random() < 0.01 * f) e = this.regimeEvent(o, "L", null);
        else if (E.coup && gv === "H" && r - p.since >= this.ts(20) && p.stab >= 60 && Math.random() < 0.006 * f) e = this.regimeEvent(o, "Z", null);
        if (e) { e.o = o; e.ids = agg[o]; used.add(o); ev.push(e); changes++; continue; }
        if (this.govInfo(gv).noCoup && !dem) continue; // le IA non subiscono colpi di stato
        if (dem) {
          if (p.next && r >= p.next) { const x = this.election(o); if (x.changed) e = { type: "election", text: x.text, minor: !x.big || !this.isSig(o) }; }
          else if (p.stab < 25 + T && r - (p.lastE || 0) >= this.ts(10) && Math.random() < 0.08 * f) { const nm = this.name(o), x = this.election(o, true); e = { type: "govcrisis", text: x.changed ? x.text : `Elezioni anticipate ${this.prep("in", nm)}: confermati ${L.IDEO[x.ideo].a} ${L.IDEO[x.ideo].n}` }; }
          else if (E.coup && p.ideo === "naz" && r - p.since >= this.ts(8) && Math.random() < 0.012 * f * (p.stab < 40 + T ? 3 : 1) * (wars ? 1.5 : 1)) e = Math.random() < 0.4 ? this.regimeEvent(o, "N", null) : this.regimeEvent(o, "D", "Svolta autoritaria: i Nazionalisti sospendono le elezioni");
          else if (E.coup && this.rich(o) && p.stab < 35 + T && r - p.since >= this.ts(10) && Math.random() < 0.01 * f) e = this.regimeEvent(o, any(["H", "O", "S"]), null);
          else if (E.coup && gv !== "W" && this.rich(o) && p.stab >= 65 && r - p.since >= this.ts(20) && Math.random() < 0.003 * f) e = this.regimeEvent(o, "W", null);
          else if (E.coup && this.christian(o) && p.ideo === "con" && p.stab < 40 + T && Math.random() < 0.004 * f) e = this.regimeEvent(o, "T", null);
          else if (E.coup && p.ideo === "com" && r - p.since >= this.ts(6) && Math.random() < 0.015 * f) e = this.regimeEvent(o, "C", "Il Partito Comunista prende tutto il potere");
          else if (E.coup && p.ideo === "isl" && r - p.since >= this.ts(6) && Math.random() < 0.015 * f) e = this.regimeEvent(o, this.founder(o) === "AFG" ? "E" : "I", "Rivoluzione islamica");
          else if (E.coup && p.stab < 15 + T && r - p.since >= this.ts(15) && Math.random() < 0.03 * f) e = this.regimeEvent(o, "G", "Colpo di stato militare");
        } else if (E.coup) {
          if (gv === "G" && r - p.since >= this.ts(12) && Math.random() < 0.025 * f) e = Math.random() < 0.6 ? this.regimeEvent(o, "R", "La giunta cede il potere, elezioni libere") : this.regimeEvent(o, "D", "Il generale si proclama presidente");
          else if (r - p.since >= this.ts(15) && p.stab < 25 + T && Math.random() < 0.03 * f) e = this.regimeEvent(o, null, null);
          else if (r - p.since >= this.ts(15) && Math.random() < 0.0015 * f) e = this.regimeEvent(o, null, null);
        }
        if (e) { e.o = o; e.ids = agg[o]; used.add(o); ev.push(e); changes++; }
      }
    },

    // ---------- diplomazia: guerre, alleanze, paci, armistizi ----------
    rkey(a, b) { return a < b ? a + "|" + b : b + "|" + a; },
    rel(a, b) {
      const d = this.state.dip;
      if (!d) return null;
      const k = this.rkey(a, b), r = d[k];
      if (r && r.until != null && r.until < this.state.round) return null; // scaduta: la toglie (e la annuncia) rollDiplomacy
      return r || null;
    },
    setRel(a, b, v) {
      const st = this.state, k = this.rkey(a, b);
      const prima = st.dip?.[k];
      // guerra forzata dagli spettatori (Live, Andrea 01/12): non si ferma finché dura
      if (prima?.t === "war" && prima.forzata >= st.round && v.t !== "war") return prima;
      st.dip = st.dip || {};
      if (this.settings.imperiLive && prima?.t === "ally" && v.t === "ally" && this.rel(a, b)) {
        v.since = prima.since;
        v.rinnovi = (prima.rinnovi || 0) + 1;
        if (prima.until == null) delete v.until;
      } else v.since = st.round;
      st.dip[k] = v;
      return v;
    },
    ostilitaTra(a, b) {
      const voce = this.state.ostilita?.[this.rkey(a, b)];
      return voce ? Math.max(0, voce.valore - 5 * Math.max(0, this.state.round - voce.round)) : 0;
    },
    cambiaOstilita(a, b, scarto) {
      if (a == null || b == null || a === b || !Number.isFinite(scarto)) return 0;
      const valore = Math.max(0, Math.min(100, this.ostilitaTra(a, b) + scarto));
      const chiave = this.rkey(a, b);
      if (valore) (this.state.ostilita ||= {})[chiave] = { valore, round: this.state.round };
      else if (this.state.ostilita) delete this.state.ostilita[chiave];
      return valore;
    },
    ostilitaAttiva() {
      const vivi = new Set(this.owners()), out = {};
      for (const chiave of Object.keys(this.state.ostilita || {})) {
        const [a, b] = chiave.split("|");
        const valore = this.ostilitaTra(a, b);
        if (valore && vivi.has(a) && vivi.has(b)) out[chiave] = valore;
      }
      return out;
    },
    relsOf(o, t) {
      const d = this.state.dip, out = [];
      if (!d) return out;
      for (const k in d) {
        const r = d[k];
        if (r.t !== t || (r.until != null && r.until < this.state.round)) continue;
        const i = k.indexOf("|"), a = k.slice(0, i), b = k.slice(i + 1);
        if (a === o) out.push(b); else if (b === o) out.push(a);
      }
      return out;
    },
    allies(o) { return this.relsOf(o, "ally"); },
    // alleati del difensore che confinano con il territorio attaccato (aiutano nello scontro)
    helpers(f) {
      const E = this.ev();
      if (!E.on || !E.diplomacy || !this.state.dip || !f || !f.d) return [];
      const own = this.state.owner, al = new Set([...this.allies(f.do), ...(this.alleatiDifesa?.(f.do) || [])]);
      if (!al.size) return [];
      const out = new Set();
      for (const n of this.adj[f.d] || []) if (al.has(own[n]) && own[n] !== f.ao) out.add(own[n]);
      return [...out].slice(0, 2);
    },
    // alleati di chi attacca che entrano nella guerra con lui: vicini al fronte e senza trattati (pace, alleanza) con il difensore
    helpersA(f) {
      const E = this.ev();
      if (!E.on || !E.diplomacy || !this.state.dip || !f || !f.d) return [];
      const own = this.state.owner, al = new Set(this.allies(f.ao));
      if (!al.size) return [];
      const out = new Set();
      for (const n of this.adj[f.d] || []) { const x = own[n]; if (al.has(x) && x !== f.do && !this.blocks(x, f.do)) out.add(x); }
      return [...out].slice(0, 2);
    },
    wars(o) { return this.relsOf(o, "war"); },
    blocks(a, b) {
      const r = this.rel(a, b);
      if (r) return r.t !== "war";
      return !!(this.settings.imperiLive && this.bloccoDi(a)?.membri.includes(b));
    },
    atWar(a, b) { const r = this.rel(a, b); return !!r && r.t === "war"; },
    compat(x, y) {
      if (x === y) return true;
      if (x === "isl" || y === "isl") return ["mon", "con"].includes(x === "isl" ? y : x);
      const P = window.GD_LORE.POS;
      return Math.abs(P[x] - P[y]) <= 1;
    },
    // un attacco: guerra tra i due, gli alleati del difensore entrano in guerra, i trattati rotti fanno notizia
    onAttack(f, win, taken) {
      const st = this.state, ao = f.ao, d0 = f.do, out = [], N = (x) => this.name(x);
      let r = this.rel(ao, d0);
      if (r && r.t !== "war") {
        const what = { ally: any(["tradisce l'alleanza", "rinnega l'alleanza"]), peace: "viola il trattato di pace", truce: "viola l'armistizio" }[r.t] || "rompe il patto";
        out.push({ type: "breach", o: ao, ids: [f.a, f.d], text: `${N(ao)} ${what} e attacca ${this.sog(N(d0))}` });
        r = null;
      }
      if (!r) {
        r = this.setRel(ao, d0, { t: "war", n: 0, s: {} });
        const big = (x) => { const t = this.totals(x); return t.pop >= 150e6 || t.count >= 10; };
        if (!out.length && big(ao) && big(d0)) out.push({ type: "war", o: ao, ids: [f.a, f.d], text: any([`${N(ao)} dichiara guerra ${this.prep("a", N(d0))}`, `Stato di guerra tra ${N(ao)} e ${N(d0)}`, `${N(ao)} muove guerra ${this.prep("a", N(d0))}`]) });
      }
      r.n = (r.n || 0) + 1; r.last = st.round; r.s = r.s || {}; r.s[win] = (r.s[win] || 0) + taken.length;
      const joined = [];
      const fallen = !this.ownedBy(ao).length || !this.ownedBy(d0).length; // guerra già decisa: nessun intervento
      const membri = this.settings.imperiLive ? this.bloccoDi(d0)?.membri || [] : [];
      const difesa = new Set([...this.allies(d0), ...(this.alleatiDifesa?.(d0) || []), ...membri.filter((x) => x !== d0)]);
      for (const al of fallen ? [] : difesa) {
        if (al === ao || st.eliminated[al]) continue;
        const x = this.rel(al, ao);
        if (x) continue; // già in guerra, oppure legato anche all'aggressore (alleanza, pace): resta neutrale
        this.setRel(al, ao, { t: "war", n: 0, s: {} });
        joined.push(al);
      }
      if (joined.length) out.push({ type: "ally", o: joined[0], ids: [f.a, f.d, ...joined.map((x) => this.home(x)).filter(Boolean)], text: `${listIt(joined.map(N))}: intervento militare a difesa ${this.prep("di", N(d0))}` });
      for (const e of out) e.minor = !this.isSig(ao) && !this.isSig(d0) && !joined.some((x) => this.isSig(x));
      return out;
    },
    neighbors(o, agg) {
      const own = this.state.owner, s = new Set();
      for (const id of agg[o] || []) for (const d of this.adj[id] || []) if (own[d] !== o) s.add(own[d]);
      return s;
    },
    rollDiplomacy(ev, used, agg) {
      const st = this.state, r = st.round, f = this.ev().freq, N = (x) => this.name(x);
      const d = (st.dip = st.dip || {});
      // guerra finale: con 10 imperi rimasti alleanze e trattati si sciolgono, nessuno ne firma più
      if (!st.finale && Object.keys(agg).length <= 10 && !this.settings.endings) { // con i finali nuovi decide js/potenze.js (guerra totale)
        st.finale = st.round;
        for (const k of Object.keys(d)) if (d[k].t !== "war") delete d[k];
        const all = Object.values(agg).flat(), lead = Object.keys(agg).sort((x, y) => agg[y].length - agg[x].length)[0];
        const tf = `Guerra finale: restano ${Object.keys(agg).length} imperi, decaduti tutti i trattati`;
        ev.push({ type: "war", o: lead, ids: all, minor: false, text: tf });
        this.chron(lead, tf, "war");
      }
      if (st.finale) {
        for (const k of Object.keys(d)) {
          const [a, b] = k.split("|");
          const associati = st.associati?.[a] === b || st.associati?.[b] === a;
          if (!agg[a] || !agg[b] || (!associati && !(d[k].indipendenza >= r) && !(d[k].forzata >= r) && r - (d[k].last || d[k].since) >= this.ts(10))) delete d[k];
        }
        return;
      }
      for (const k of Object.keys(d)) {
        const x = d[k], i = k.indexOf("|"), a = k.slice(0, i), b = k.slice(i + 1);
        if (!agg[a] || !agg[b]) { delete d[k]; continue; }
        const ids = [...agg[a], ...agg[b]];
        if (x.until != null && x.until < r) {
          delete d[k];
          if (x.t === "ally") {
            if (this.compat(this.ideo(a), this.ideo(b)) && Math.random() < 0.7) {
              x.until = r + this.ts(30 + rnd(30));
              if (this.settings.imperiLive) x.rinnovi = (x.rinnovi || 0) + 1;
              d[k] = x;
            }
            else ev.push({ type: "ally", o: a, ids, text: any([`Scade l'alleanza tra ${N(a)} e ${N(b)}`, `Alleanza non rinnovata tra ${N(a)} e ${N(b)}`]) });
          }
          continue;
        }
        if (x.t === "war") {
          if (x.indipendenza >= r || x.forzata >= r) continue;
          if (r - (x.last || x.since) >= this.ts(10)) { // la guerra si spegne da sola
            delete d[k];
            ev.push({ type: "truce", o: a, ids, text: any([`Cessano le ostilità tra ${N(a)} e ${N(b)}`, `Fronte silenzioso: tregua di fatto tra ${N(a)} e ${N(b)}`]) });
            continue;
          }
          if (x.n >= 2 && Math.random() < 0.15 * f) {
            const sa = (x.s && x.s[a]) || 0, sb = (x.s && x.s[b]) || 0;
            if (sa !== sb) {
              const w = sa > sb ? a : b, l = w === a ? b : a;
              d[k] = { t: "peace", since: r, until: r + this.ts(20 + rnd(16)) };
              const surr = agg[l].length * 2 <= agg[w].length; // capitola chi è molto più piccolo del vincitore
              ev.push({ type: "peace", o: w, ids, text: surr ? any([`${N(l)} capitola: pace con ${N(w)} dopo ${x.n} battaglie`, `Resa incondizionata: ${N(l)} firma la pace con ${N(w)}`]) : any([`Trattato di pace tra ${N(l)} e ${N(w)} dopo ${x.n} battaglie`, `Pace tra ${N(l)} e ${N(w)}: cessano le ostilità`]) });
            } else {
              d[k] = { t: "truce", since: r, until: r + this.ts(6 + rnd(7)) };
              ev.push({ type: "truce", o: a, ids, text: any([`Armistizio tra ${N(a)} e ${N(b)} dopo ${x.n} battaglie`, `Cessate il fuoco tra ${N(a)} e ${N(b)}`]) });
            }
          }
        } else if (x.t === "ally" && this.state.associati?.[a] !== b && this.state.associati?.[b] !== a && !this.compat(this.ideo(a), this.ideo(b)) && Math.random() < 0.25) {
          delete d[k];
          ev.push({ type: "ally", o: a, ids, text: any([`${N(a)} e ${N(b)} rompono l'alleanza: regimi incompatibili`, `Alleanza sciolta tra ${N(a)} e ${N(b)}: divergenze ideologiche`]) });
        }
      }
      if (this.federate(ev, used, agg)) return;
      if (this.settings.imperiLive && this.unioneRegionaleLive(ev, used, agg)) return;
      // nuove alleanze: vicini con governi compatibili e un nemico o una minaccia in comune
      if (Math.random() < 0.3 * f) {
        const cands = Object.keys(agg).filter((o) => !used.has(o));
        for (let t = 0; t < 8 && cands.length; t++) {
          const a = cands[rnd(cands.length)];
          if (this.allies(a).length >= 3) continue;
          const ia = this.ideo(a), nbs = this.neighbors(a, agg), wa = new Set(this.wars(a)), opts = [];
          for (const b of nbs) {
            if (this.blocks(a, b) || this.atWar(a, b) || !this.compat(ia, this.ideo(b)) || this.allies(b).length >= 3) continue;
            let c = this.wars(b).find((x) => wa.has(x)) || null;
            if (!c) { const nb2 = this.neighbors(b, agg); for (const y of nbs) if (y !== b && nb2.has(y) && agg[y].length >= 5 && agg[y].length >= 2 * Math.max(agg[a].length, agg[b].length)) c = y; }
            if (c && !this.blocks(a, c) && !this.blocks(b, c)) opts.push([b, c]);
            else if (this.settings.imperiLive && agg[a].length >= 4 && agg[b].length >= 4
              && this.govInfo(this.gov(a)).fam === this.govInfo(this.gov(b)).fam
              && (!this.bloccoDi(a) || !this.bloccoDi(b))) opts.push([b, null]);
          }
          if (!opts.length) continue;
          const [b, c] = opts[rnd(opts.length)];
          this.setRel(a, b, { t: "ally", until: r + (c ? this.ts(30 + rnd(30)) : 35 + rnd(12)) });
          const text = c ? any([`${N(a)} e ${N(b)} si alleano contro ${this.sog(N(c))}`, `Patto di difesa tra ${N(a)} e ${N(b)} contro ${this.sog(N(c))}`])
            : `${N(a)} e ${N(b)} firmano un patto di difesa`;
          ev.push({ type: "ally", o: a, ids: [...agg[a], ...agg[b]], text });
          break;
        }
      }
    },

    // blocco di alleati (alleanze da almeno 20 round, governi compatibili) che si fonde in un unico stato
    federate(ev, used, agg) {
      const st = this.state, r = st.round, f = this.ev().freq;
      const d = st.dip || {}, adj = {};
      for (const k in d) {
        const x = d[k];
        if (x.t !== "ally" || r - x.since < this.ts(20)) continue;
        const i = k.indexOf("|"), a = k.slice(0, i), b = k.slice(i + 1);
        if (!agg[a] || !agg[b] || used.has(a) || used.has(b)) continue;
        if (st.associati?.[a] === b || st.associati?.[b] === a) continue;
        (adj[a] = adj[a] || []).push(b); (adj[b] = adj[b] || []).push(a);
      }
      const seen = new Set();
      for (const s of Object.keys(adj)) {
        if (seen.has(s)) continue;
        const bloc = [s]; seen.add(s);
        for (let i = 0; i < bloc.length; i++) for (const n of adj[bloc[i]]) if (!seen.has(n)) { seen.add(n); bloc.push(n); }
        if (bloc.length < 3) continue; // come l'Unione Europea: almeno 3 paesi
        if (bloc.some((o) => agg[o].length > 12) || bloc.reduce((t, o) => t + agg[o].length, 0) > 30) continue; // gli imperi grandi non si federano
        const pop = (o) => agg[o].reduce((t, id) => t + META[id].pop, 0);
        bloc.sort((x, y) => pop(y) - pop(x));
        const lead = bloc[0], li = this.ideo(lead);
        if (!bloc.every((o) => this.compat(li, this.ideo(o)))) continue;
        const enemy = bloc.some((o) => this.wars(o).length);
        if (Math.random() >= 0.12 * f * (enemy ? 1.5 : 1)) continue;
        ev.push(this.applicaFederazione(this.descriviFederazione(bloc, agg, li), agg, used));
        return true;
      }
      return false;
    },

    descriviFederazione(bloc, agg, li) {
      const P = window.GD_POLITICA, lead = bloc[0], founder = this.founder(lead);
      const ids = bloc.flatMap((o) => agg[o]);
      const dem = ["lib", "con", "soc"].includes(li), gov = dem ? "F" : this.gov(lead);
      const area = this.identityArea(ids, founder);
      const founders = [...new Set(bloc.map((o) => this.founder(o)))];
      const signature = founders.slice().sort().join("|");
      const taken = new Set(Object.keys(agg).filter((o) => !bloc.includes(o)).map((o) => this.name(o)));
      const title = area ? P.title(gov, "pact", area, signature) :
        founders.length === 2 ? this.pairTitle(gov, founder, founders[1], true) :
        P.title(gov, "pact", this.identityPlace(founder), signature);
      return { membri: bloc, lead, li, dem, nome: this.uniqueTitle(title, lead, taken, signature, gov), flag: null, territori: ids };
    },

    applicaFederazione(piano, agg, used) {
      const { membri: bloc, lead, li, dem, nome: n, flag, territori: ids } = piano;
      const st = this.state, r = st.round, home = this.home(lead);
      const names = bloc.map((o) => this.name(o));
      const nid = this.newNation("fed", n, flag || "=" + home, home);
      const gv = this.gov(lead);
      st.nations[nid].gov = dem ? "F" : gv;
      st.nations[nid].fed = true;
      st.nations[nid].parts = bloc.map((o) => ({ o, ids: agg[o].slice() }));
      st.nations[nid].flagMembers = this.foundingMembers(nid);
      st.pol = st.pol || {};
      st.pol[nid] = { ideo: li, since: r, next: dem ? r + this.ts(10 + rnd(10)) : 0, stab: 65, won: 0, lost: 0 };
      // le guerre dei membri passano alla nuova unione
      for (const o of bloc) for (const w of this.wars(o)) if (!bloc.includes(w) && !this.rel(nid, w)) this.setRel(nid, w, { t: "war", n: 0, s: {} });
      for (const id of ids) st.owner[id] = nid;
      for (const o of bloc) { st.eliminated[o] = { round: r, by: nid }; used.add(o); }
      used.add(nid);
      return { type: "fed", ids, o: nid, text: any([`${listIt(names)} proclamano l'unione: nasce ${n}`, `Unificazione: ${listIt(names)} formano ${n}`]) };
    },

    // ---------- guerre civili e rivolte: fazioni con un'ideologia ----------
    rebelIdeo(o, big) {
      const cur = this.ideo(o), mus = this.muslim(big);
      const W = cur === "com" ? { lib: 45, naz: 40, isl: mus ? 25 : 0 }
        : ["naz", "mil", "mon", "con"].includes(cur) ? { com: 35, lib: 40, isl: mus ? 30 : 0, naz: 15 }
        : cur === "isl" ? { lib: 40, naz: 40, mil: 20 }
        : { naz: 45, com: 30, isl: mus ? 30 : 0, mil: 10 };
      return pickObj(W);
    },
    // nuova nazione ribelle: comunisti e islamisti cambiano nome, gli altri ripristinano il paese storico (con la sua bandiera vera)
    rebelNation(kind, big, ri) {
      const L = window.GD_LORE, P = window.GD_POLITICA, st = this.state, r = st.round, X = this.origName(big);
      let n = X, flag = "=" + big, gv;
      if (ri === "com") { n = (L && L.COMNAME[big]) || "Repubblica Popolare " + this.identityPlace(big); flag = this.genFlag(big); gv = "C"; }
      else if (ri === "isl") { n = (big === "AFG" ? "Emirato Islamico " : "Repubblica Islamica ") + this.identityPlace(big); flag = this.genFlag(big); gv = big === "AFG" ? "E" : "I"; }
      else if (ri === "mil" || ri === "naz" || kind === "civil") {
        gv = ri === "mil" ? "G" : ri === "naz" ? "D" : "R";
        n = P.title(gv, "breakaway", this.identityPlace(big), big + "|" + ri);
        flag = null;
      }
      else { const g0 = P && P.GOV[big]; gv = g0 && this.isDemGov(g0) ? g0 : "R"; }
      n = this.uniqueTitle(n, big, new Set(this.owners().map((o) => this.name(o))), kind + "|" + ri, gv);
      const nid = this.newNation(kind, n, flag, big);
      st.nations[nid].gov = gv;
      const precedente = { tipo: "base", id: big, base: "=" + big };
      const governoBase = P?.GOV[big] || "R";
      if (gv) this.adottaInsegna(nid, governoBase, gv, precedente, ri === "com" ? "rivoluzione" : undefined);
      st.pol = st.pol || {};
      st.pol[nid] = { ideo: ri, since: r, next: this.isDemGov(gv) ? r + this.ts(6 + rnd(10)) : 0, stab: 50, won: 0, lost: 0 };
      return nid;
    },
    civilWar(o, agg) {
      const st = this.state, own = st.owner, L = window.GD_LORE, n = agg[o].length;
      const group = this.faction(o, this.home(o), Math.min(15, Math.round(n * (0.2 + Math.random() * 0.12))));
      if (group.length < 2) return null;
      const real = group.filter((x) => !never(x)); // niente Texas, California, Padania… come paesi nuovi
      if (!real.length) return null;
      const big = real.sort((a, b) => META[b].pop - META[a].pop)[0];
      const ri = this.rebelIdeo(o, big);
      const before = this.name(o);
      const nid = this.rebelNation("civil", big, ri);
      for (const id of group) own[id] = nid;
      if (this.ev().diplomacy) this.setRel(o, nid, { t: "war", n: 0, s: {}, civil: true });
      this.updateTitle(nid, true);
      return { type: "civil", ids: group, o: nid, from: o, text: `Guerra civile ${this.prep("in", before)}: ${L.IDEO[ri].a} ${L.IDEO[ri].n} proclamano ${this.name(nid)}` };
    },
    mergeName(ia, ib, gv) {
      return this.pairTitle(gv || this.gov(ia), ia, ib, true);
    },

    // aggiorna nome e bandiera; restituisce l'evento se il nome è cambiato
    // bandiere che disegnano una cartina: si usano solo se l'impero possiede i territori disegnati, altrimenti
    // resta la bandiera del fondatore (Andrea 13/11/2026: Unione del Maghreb Arabo con il Sahara Occidentale ancora indipendente)
    mapOk(flag, ids) {
      if (!MAPFLAGS.has(flag)) return true;
      const set = new Set(ids);
      if (flag === "u-maghreb") return ["MAR", "DZA", "TUN", "LBY", "MRT", "SAH"].every((x) => set.has(x));
      if (flag === "b-af") { const af = IDS.filter((x) => META[x].cont === "Africa" && !META[x].parent); return af.filter((x) => set.has(x)).length >= 0.9 * af.length; }
      return true;
    },
    // chi tiene la capitale di un governo in esilio e ne usa il nome nel titolo: l'esilio non lo riconosce (Andrea 14/11)
    exileNote(o, after) {
      const st = this.state;
      if (!st.exile) return "";
      for (const E in st.exile) {
        const c = st.exile[E];
        if (st.owner[c] !== o || !this.ownedBy(E).length) continue;
        const base = this.origName(this.founder(E)); // il paese di chi è in esilio, non la capitale che aveva conquistato
        if (base && after.includes(base)) return `: il governo ${this.pa("di", this.name(E))} contesta il nuovo titolo`;
      }
      return "";
    },
    updateTitle(o, quiet) {
      if (this.settings.ascent === false) return null;
      if (this.custom[o] && this.custom[o].name) return null; // nome scelto da Andrea: non si tocca
      const st = this.state;
      if (!this.ownedBy(o).length) return null;
      const before = this.name(o), beforeFlag = this.flagSrc(o);
      const nat = st.nations[o];
      const prevTier = (nat && nat.tier) || 0;
      const t = this.titleFor(o);
      if (t && t.flag && !this.mapOk(t.flag, this.ownedBy(o))) t.flag = null; // bandiera con cartina che non corrisponde
      const base = this.baseOf(o);
      const keep = nat ? { home: nat.home, born: nat.born, n0: nat.n0, f0: nat.f0, gov: nat.gov, kind: nat.kind, fed: nat.fed, parts: nat.parts, reb: nat.reb, ns: nat.ns, nsPrev: nat.nsPrev, insegna: nat.insegna } : {};
      if (t) {
        st.nations[o] = Object.assign({ home: this.home(o), born: st.round }, keep, { n: t.n, flag: t.flag || base.flag, rule: t.rule, tier: t.tier, rgov: this.gov(o), kind: keep.kind === "ascesa" || !keep.kind ? "ascesa" : keep.kind });
      } else if (nat) {
        if (META[o] && !nat.n0 && !nat.gov) delete st.nations[o];
        else st.nations[o] = Object.assign({}, keep, { n: base.n, flag: base.flag, rule: null, tier: 0 });
      }
      for (const k of ["flag", "n0", "f0", "gov", "fed", "parts", "reb", "ns", "nsPrev", "insegna"]) if (st.nations[o] && st.nations[o][k] == null) delete st.nations[o][k];
      const after = this.name(o);
      if (st.nations[o] && this.composesFlag(o)) {
        const same = nat && after === before && nat.rule === st.nations[o].rule;
        st.nations[o].flagMembers = same && nat.flagMembers ? nat.flagMembers : this.foundingMembers(o);
      }
      if (after === before && this.flagSrc(o) === beforeFlag) return null;
      if (after === before) return null; // stesso nome, cambia solo la bandiera: niente notizia
      const up = !!t && t.tier >= prevTier;
      // cambio di nome dopo un evento (quiet): resta nella cronaca, così si ritrova in "Mentre eri via" (Andrea 18/11:
      // "Ucraina diventa Repubblica Unita d'Ucraina e Russia senza che fosse segnato da nessuna parte"); se l'evento
      // stesso lo racconta, record() tiene solo quello. "init" = sistemazione dei salvataggi vecchi, niente cronaca.
      if (quiet) { if (quiet !== "init") this.chron(o, `${before} ${up ? "diventa" : "torna"} ${after}`, "nome", null, after); return null; }
      const text = up ? any([`${before} si proclama ${after}`, `${before} diventa ${after}`]) + this.exileNote(o, after) : any([`${before} si sfalda: torna ${after}`, `${before} si disgrega: resta ${after}`]);
      st.news.unshift({ r: st.round, at: st.total, text, o, type: up ? "rise" : "fall" });
      this.chron(o, text, up ? "rise" : "nome", null, after); // anche per chi perde territori (prima solo chi vinceva)
      return up ? { type: "rise", o, ids: this.ownedBy(o), text, level: t.tier } : null;
    },

    // ---------- eventi casuali ----------
    rollEvents() {
      const E = this.ev();
      if (!E.on) return [];
      const st = this.state, own = st.owner, f = E.freq;
      const NG = GD.names;
      const ev = [];
      const used = new Set(); // imperi già toccati da un evento in questo round
      const ch = (p) => Math.random() < p * f;

      // Eventi che fanno nascere nazioni: limitati da un "credito" che cresce con le eliminazioni in battaglia,
      // così la partita converge sempre verso un vincitore.
      const mkAgg = () => { const g = {}; for (const id in own) (g[own[id]] = g[own[id]] || []).push(id); return g; };
      if (this.settings.imperiLive) {
        for (const o of this.owners()) if (!st.domini || this.ownedBy(o).length >= 15) this.updateTitle(o, "init");
        this.aggiornaDomini(ev, mkAgg());
        for (const e of ev) { used.add(e.o); if (e.from) used.add(e.from); }
      }
      // impero in disordine dopo una conquista troppo grande (vedi apply)
      if (st.unrest) for (const o in st.unrest) if (st.unrest[o] < st.round || !this.ownedBy(o).length) delete st.unrest[o];
      const unrest = (o) => !!(st.unrest && st.unrest[o]);
      const creators = {
        // Secessione: regioni e stati che tornano indipendenti con la loro identità reale
        secession: () => {
          const agg = mkAgg();
          const c = Object.keys(own).filter((id) => own[id] !== id && ["nr", "dep"].includes(META[id].cat) && !never(id) && !used.has(own[id]) && agg[own[id]].length > 1);
          if (!c.length) return null;
          const id = pickWeighted(c, (x) => (META[x].cat === "dep" ? 0.3 : 1));
          const from = own[id];
          own[id] = id;
          this.revive(id);
          used.add(from);
          return { type: "secession", ids: [id], o: id, from, text: any([`${this.name(id)} dichiara l'indipendenza ${this.prep("da", this.name(from))}`, `${this.name(id)} proclama l'indipendenza ${this.prep("da", this.name(from))}`, `${this.name(id)} si separa ${this.prep("da", this.name(from))}`]) };
        },
        // Rivolta: un territorio conquistato si libera
        revolt: () => {
          const agg = mkAgg();
          const c = Object.keys(agg).filter((o) => !used.has(o) && agg[o].length >= 3);
          if (!c.length) return null;
          const stb = (x) => (st.pol && st.pol[x] ? st.pol[x].stab : 50);
          const o = pickWeighted(c, (x) => agg[x].length * (unrest(x) ? 5 : 1) * (this.storia() ? 1 + Math.max(0, 50 - stb(x)) / 10 : 1));
          const home = this.home(o);
          const cands = agg[o].filter((id) => id !== home && !never(id));
          if (!cands.length) return null;
          const mainland = this.connected(o, home);
          const fresh = (x) => st.since && st.since[x] != null && st.round - st.since[x] <= this.ts(12);
          const id = pickWeighted(cands, (x) => (mainland.has(x) ? 1 : 3) * (fresh(x) ? 3 : 1));
          used.add(o);
          const ri = E.politics && window.GD_LORE ? this.rebelIdeo(o, id) : "lib";
          const war = (x) => { if (E.diplomacy) this.setRel(o, x, { t: "war", n: 0, s: {} }); };
          if (Math.random() < 0.5 || (ri !== "com" && ri !== "isl")) {
            own[id] = id;
            this.revive(id);
            war(id);
            return { type: "revolt", ids: [id], o: id, from: o, text: any([`Insurrezione: ${this.name(id)} si libera ${this.prep("da", this.name(o))}`, `${this.name(id)} insorge e si libera ${this.prep("da", this.name(o))}`]) };
          }
          const n = this.rebelNation("revolt", id, ri);
          own[id] = n;
          war(n);
          return { type: "revolt", ids: [id], o: n, from: o, text: `Insurrezione ${ri === "isl" ? "degli" : "dei"} ${window.GD_LORE.IDEO[ri].n} ${this.prep("in", this.origName(id))}: nasce ${this.name(n)}` };
        },
        // Uscita da un'unione: il membro torna com'era (nome e bandiera di prima), con chi resta si firma la pace
        exit: () => {
          const agg = mkAgg();
          const alive = (o) => ((st.nations[o] && st.nations[o].parts) || []).filter((p) => p.ids.some((id) => own[id] === o));
          const c = Object.keys(agg).filter((o) => !used.has(o) && alive(o).length >= 2);
          if (!c.length) return null;
          const stab = (x) => (st.pol && st.pol[x] ? st.pol[x].stab : 50);
          const o = pickWeighted(c, (x) => 1 + Math.max(0, 50 - stab(x)) / 8);
          const nat = st.nations[o], home = this.home(o);
          const parts = alive(o), core = parts.find((p) => p.ids.includes(home));
          const out = parts.filter((p) => p !== core);
          const p = out.length ? out[rnd(out.length)] : parts[rnd(parts.length)];
          const before = this.name(o);
          const back = p.ids.filter((id) => own[id] === o);
          for (const id of back) own[id] = p.o;
          delete st.eliminated[p.o];
          nat.parts = nat.parts.filter((x) => x !== p);
          used.add(o); used.add(p.o);
          if (E.diplomacy) this.setRel(o, p.o, { t: "peace", until: st.round + this.ts(15) });
          this.updateTitle(p.o, true);
          const text = any([`${this.name(p.o)} esce ${this.prep("da", before)}`, `${this.name(p.o)} si ritira ${this.prep("da", before)}`]);
          return { type: "exit", ids: back, o: p.o, from: o, text };
        },
        // Guerra civile: un impero grande si spacca
        civil: () => {
          const agg = mkAgg();
          const c = Object.keys(agg).filter((o) => !used.has(o) && agg[o].length >= (unrest(o) ? 4 : E.politics ? 6 : 8));
          if (!c.length) return null;
          const stab = (x) => (st.pol && st.pol[x] ? st.pol[x].stab : 50);
          const o = pickWeighted(c, (x) => agg[x].length * (1 + Math.max(0, 45 - stab(x)) / 8) * (unrest(x) ? 6 : 1));
          if (E.politics && window.GD_LORE) { const e = this.civilWar(o, agg); if (e) used.add(o); return e; }
          const n = agg[o].length;
          const group = this.faction(o, this.home(o), Math.min(15, Math.round(n * (0.2 + Math.random() * 0.12))));
          if (group.length < 2) return null;
          const nm = NG.civil(this, o, group);
          const big = group.slice().sort((a, b) => META[b].pop - META[a].pop)[0];
          const nid = this.newNation("civil", nm, this.genFlag(big), big);
          for (const id of group) own[id] = nid;
          used.add(o);
          return { type: "civil", ids: group, o: nid, from: o, text: any([`Guerra civile ${this.prep("in", this.name(o))}: nasce ${nm}`, `Paese spaccato ${this.prep("in", this.name(o))}: nasce ${nm}`]) };
        },
      };
      const agg0 = mkAgg();
      const shaky = E.politics && st.pol && Object.keys(agg0).some((o) => agg0[o].length >= 6 && st.pol[o] && st.pol[o].stab < 30);
      const anyUnrest = Object.keys(agg0).some((o) => unrest(o));
      const P = { secession: 0.3, revolt: 0.3 + (anyUnrest ? 0.3 : 0), civil: 0.15 + (shaky ? 0.25 : 0) + (anyUnrest ? 0.35 : 0), exit: 0.3 };
      const types = Object.keys(creators).filter((t) => (t === "exit" ? E.merge || E.diplomacy : E[t])).sort(() => Math.random() - 0.5);
      let made = 0;
      for (const t of types) {
        if (made >= (f > 1 ? 2 : 1) || (st.credits || 0) < 1) break;
        if (Math.random() >= Math.min(0.9, P[t] * f)) continue;
        const e = creators[t]();
        if (e) { ev.push(e); st.credits -= 1; made++; }
      }

      // 4. Unione pacifica tra due piccoli confinanti
      if (E.merge && ch(0.06)) {
        const small = new Set(this.owners().filter((o) => !used.has(o) && this.ownedBy(o).length <= 2));
        const pairs = [];
        for (const o of small) for (const id of this.ownedBy(o)) for (const nb of this.adj[id] || []) {
          const p = own[nb];
          if (p !== o && small.has(p) && this.isLand(id, nb)) pairs.push([o, p, id, nb]);
        }
        if (pairs.length) {
          const [a, b, ia, ib] = pairs[Math.floor(Math.random() * pairs.length)];
          const ia0 = this.ownedBy(a), ib0 = this.ownedBy(b), ids = [...ia0, ...ib0];
          const fa = META[this.founder(a)] ? this.founder(a) : ia, fb = META[this.founder(b)] ? this.founder(b) : ib;
          const [lead, big, partner] = META[fa].pop >= META[fb].pop ? [a, fa, fb] : [b, fb, fa];
          const gv = this.gov(lead);
          const taken = new Set(this.owners().filter((o) => o !== a && o !== b).map((o) => this.name(o)));
          const nm = this.uniqueTitle(this.mergeName(big, partner, gv), lead, taken, partner);
          const nid = this.newNation("merge", nm, null, big);
          st.nations[nid].gov = gv;
          st.nations[nid].parts = [{ o: a, ids: ia0 }, { o: b, ids: ib0 }];
          st.nations[nid].flagMembers = this.foundingMembers(nid);
          const na = this.name(a), nb2 = this.name(b);
          for (const id of ids) own[id] = nid;
          used.add(a); used.add(b);
          st.eliminated[a] = { round: st.round, by: nid }; st.eliminated[b] = { round: st.round, by: nid };
          ev.push({ type: "merge", ids, o: nid, text: any([`${na} e ${nb2} si uniscono: nasce ${nm}`, `Unione tra ${na} e ${nb2}: nasce ${nm}`]) });
        }
      }

      // 5. Colpo di stato / rivoluzione: cambia il governo; il nome segue la forma reale di quel governo
      if (E.coup && !E.politics && ch(0.05)) {
        const c = this.owners().filter((o) => !used.has(o) && !(this.custom[o] && (this.custom[o].name || this.custom[o].flag)) && this.ownedBy(o).length >= 2);
        if (c.length) {
          const o = c[Math.floor(Math.random() * c.length)];
          const r = this.regimeChange(o);
          if (r) { used.add(o); ev.push({ type: "coup", ids: this.ownedBy(o), o, text: r.text }); }
        }
      }

      // 6. Fortuna e sventura (moltiplicatore per 3 round)
      if (E.fortune) {
        const alive = this.owners();
        const addMod = (good) => {
          const o = alive[Math.floor(Math.random() * alive.length)];
          const lab = NG.pick(good ? ["Età dell'oro", "Boom economico", "Riforma militare", "Scoperta del petrolio", "Mobilitazione generale", "Svolta tecnologica", "Aiuti internazionali"] : ["Epidemia", "Carestia", "Crisi economica", "Scandalo di Stato", "Ammutinamento nell'esercito", "Crollo della valuta"]);
          const m = good ? 1.25 : 0.8;
          (st.mods[o] = st.mods[o] || []).push({ m, until: st.round + 3, label: lab });
          ev.push({ type: good ? "boom" : "crisis", ids: this.ownedBy(o), o, text: `${lab} ${this.prep("in", this.name(o))}: forza ${good ? "+25%" : "−20%"} per 3 round` });
        };
        if (alive.length && ch(0.12)) addMod(false);
        if (alive.length && ch(0.12)) addMod(true);
      }
      for (const o of Object.keys(st.mods)) { st.mods[o] = st.mods[o].filter((x) => x.until > st.round); if (!st.mods[o].length) delete st.mods[o]; }
      // 7. politica interna (elezioni, crisi, svolte, rivoluzioni) e diplomazia (alleanze, paci, armistizi)
      if (E.politics && window.GD_LORE) this.rollPolitics(ev, used, mkAgg());
      if (E.diplomacy && window.GD_LORE) this.rollDiplomacy(ev, used, mkAgg());
      if (this.settings.endings && this.rollLeaders && window.GD_LORE) { // leader, coalizioni, pace (js/potenze.js)
        this.rollNs(ev, used, mkAgg()); this.rollLeaders(ev, used, mkAgg()); this.rollCoalitions(ev, used, mkAgg()); this.rollPace(ev, used, mkAgg());
      }
      if (E.economy && this.rollTrade) this.rollTrade(ev); // tratte commerciali (js/economia.js)
      if (E.economy && this.rollRisorse) this.rollRisorse(ev); // scoperte di giacimenti (js/risorse.js)
      if (E.economy && this.rollTech) this.rollTech(ev); // ricerca e scoperte tecnologiche (js/tecnica.js)
      if (E.economy && this.rollEventi) this.rollEventi(ev); // terremoti, tsunami, alluvioni, scoperte del 2107 (js/eventi.js)
      if (this.settings.epidemie && this.rollEpidemie) this.rollEpidemie(ev); // epidemie lungo le tratte (js/economia.js)
      for (const e of ev) if (e.from && e.from !== e.o && !this.ownedBy(e.from).length) st.eliminated[e.from] = { round: st.round, by: e.o };
      for (const e of ev) { if (e.from) this.updateTitle(e.from, true); if (e.o && e.type !== "coup") this.updateTitle(e.o, true); }
      for (const o of this.owners()) {
        const nat = st.nations[o];
        if (!nat || !nat.parts || nat.parts.length < 1) continue;
        const left = nat.parts.filter((p) => p.ids.some((id) => own[id] === o));
        if (left.length > 1) continue;
        const before = this.name(o), rest = this.ownedBy(o);
        if (!left.length) { delete nat.parts; continue; } // nessun membro originario rimasto: resta com'è
        const last = left[0];
        for (const id of rest) own[id] = last.o;
        delete st.eliminated[last.o];
        st.eliminated[o] = { round: st.round, by: last.o };
        delete nat.parts;
        this.updateTitle(last.o, true);
        if (this.name(last.o) !== before) ev.push({ type: "exit", ids: rest, o: last.o, from: o, text: any([`${before} si scioglie: torna ${this.name(last.o)}`, `Dissolta l'unione ${before}: torna ${this.name(last.o)}`]) });
      }
      if (this.settings.imperiLive) this.aggiornaBlocchi(ev, mkAgg());
      // notizie minori (paesi piccoli): finiscono nel registro ma non nell'Ultim'ora
      for (const e of ev) if (e.minor == null) e.minor = ["boom", "crisis", "election", "govcrisis", "coup", "ally", "peace", "truce"].includes(e.type) && !(e.o && this.ownedBy(e.o).length && this.isSig(e.o));
      return ev;
    },
    // territori dell'impero collegati via terra alla capitale
    connected(o, home) {
      const own = this.state.owner, seen = new Set();
      if (!home) return seen;
      const q = [home]; seen.add(home);
      while (q.length) { const x = q.pop(); for (const n of META[x].land) if (own[n] === o && !seen.has(n)) { seen.add(n); q.push(n); } }
      return seen;
    },
    // gruppo di territori contigui, il più lontano possibile dalla capitale
    faction(o, home, size) {
      const own = this.state.owner;
      const dist = {}; const q = [home]; dist[home] = 0;
      while (q.length) { const x = q.shift(); for (const n of this.adj[x] || []) if (own[n] === o && dist[n] == null) { dist[n] = dist[x] + 1; q.push(n); } }
      const terr = this.ownedBy(o).filter((id) => id !== home);
      terr.sort((a, b) => (dist[b] ?? 99) - (dist[a] ?? 99) + (Math.random() - 0.5));
      const seed = terr[0];
      const out = [seed], seen = new Set([seed, home]), fq = [seed];
      while (fq.length && out.length < size) {
        const x = fq.shift();
        for (const n of this.adj[x] || []) if (own[n] === o && !seen.has(n)) { seen.add(n); out.push(n); fq.push(n); if (out.length >= size) break; }
      }
      return out;
    },

    ranking(metric) {
      const st = this.state;
      const rows = this.owners().map((o) => {
        const t = this.totals(o);
        const s = st.stats[o] || { w: 0, l: 0, c: 0 };
        return { o, pop: t.pop, area: t.area, count: t.count, w: s.w, l: s.l };
      });
      rows.sort((a, b) => b[metric] - a[metric] || b.area - a.area);
      return rows;
    },

    // simulazione istantanea (nessuna animazione)
    simulate(rounds) {
      const s = this.settings;
      const events = { fights: 0, elim: [], news: [] };
      for (let r = 0; r < rounds && !this.state.over; r++) {
        while (this.state.fight < s.fightsPerRound && !this.state.over) {
          const f = this.pickFight();
          if (!f && this.calmRound && this.calmRound()) break; // round di pace
          if (!f) { this.state.over = { winner: this.owners()[0], round: this.state.round, total: this.state.total }; break; }
          let res, tries = 0;
          do { res = this.roll(f); tries++; } while (res.winner === "tie" && s.tieRule === "reroll" && tries < 20);
          if (res.winner === "tie") res.winner = s.tieRule === "attacker" ? "a" : "d";
          const out = this.apply(f, res);
          events.fights++;
          if (out.elim) events.elim.push(out.elim);
        }
        if (!this.state.over) events.news.push(...this.endRound());
      }
      this.save();
      return events;
    },

    exportAll() { return { app: "Alea Mundi", v: 1, settings: this.settings, custom: this.custom, state: this.state }; },
    importAll(o) {
      if (!o || (o.app !== "Alea Mundi" && o.app !== "Geo" + "Dadi")) throw new Error("File non valido"); // accetta anche i file esportati prima del 17/11
      if (o.settings) this.settings = merge(DEFAULTS, o.settings);
      if (o.custom) this.custom = o.custom;
      if (o.state) this.state = o.state;
      this.saveSettings(); this.saveCustom(); this.save();
      this.buildAdj();
    },
  });

  // Bandiera di riserva (se manca) — colori dal codice paese
  GD.fallbackFlag = function (id) {
    let h = 0;
    for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const c = (k) => `hsl(${(h >> k) % 360},55%,${40 + ((h >> (k + 3)) % 25)}%)`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480"><rect width="640" height="160" fill="${c(0)}"/><rect y="160" width="640" height="160" fill="${c(5)}"/><rect y="320" width="640" height="160" fill="${c(11)}"/></svg>`;
    return "data:image/svg+xml;utf8," + encodeURIComponent(svg);
  };
})();
