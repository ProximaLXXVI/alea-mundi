// Alea Mundi — sorteggio della diretta. I salvataggi senza la sezione classica usano le regole precedenti.
// Il motore gioca il turno ogni 30 minuti (server/episodio.js): lì stanno le battaglie decisive. Tra un turno e l'altro la
// diretta fa uno scontro di fronte ogni 15 secondi, uguale per tutti gli spettatori:
//   - i fronti del turno li sceglie il motore (fronti(G): le coppie di imperi che il mondo attaccherebbe davvero) e li
//     pubblica in ultimo.json;
//   - lo scontro k si gioca su uno dei due fronti proposti durante lo scontro k-1 (voto degli spettatori; senza voti vale
//     l'ordine del mondo, cioè il primo);
//   - i dadi dipendono solo da (turno, k): chiunque risolva lo scontro ottiene lo stesso risultato; il sostegno degli
//     spettatori aggiunge un dado e conta solo se arrivato prima dell'inizio dello scontro;
//   - le vittorie dell'attaccante alzano la pressione sul fronte, quelle della difesa la abbassano; a 1 c'è lo sfondamento:
//     un territorio di confine passa di mano. Gli sfondamenti entrano nel motore al turno dopo (episodio.js).
// Stesso file per l'API (functions/api), il server che gioca il turno e i test: niente dipendenze, niente Math.random.
(function (root) {
  const SLOT = 30000; // uno scontro ogni 30 secondi (Andrea 23/11: "ogni 15 è una mitragliatrice", prima 15 s)
  const PASSO_CLASSICO = 2; // un sorteggio ogni minuto, mantenendo le chiavi del registro esistente
  // Live a 15 minuti (Andrea 24/11): stesse chiavi k da 30 secondi, uno scontro ogni 30 slot. I salvataggi con
  // classica.passo usano queste regole; quelli senza restano al minuto e si leggono come prima.
  // Andrea 01/12: 5 battaglie ogni 15 minuti, cioè una ogni 3 minuti (prima una ogni 15). Le cadenze vecchie restano
  // riconosciute: l'ultimo.json pubblicato prima del cambio continua a valere fino al turno successivo del mondo.
  // Andrea 06/12: una battaglia ogni 3 minuti e mezzo (prima 3), così dopo il risultato restano 1:30 pieni di sostegni e
  // 1:30 di puntate. 6 * SLOT resta tra le cadenze riconosciute per il passaggio.
  const PASSO_LIVE = 7, CADENZA_LIVE = PASSO_LIVE * SLOT, CADENZE_LIVE = [CADENZA_LIVE, 6 * SLOT, 30 * SLOT];
  const P = {
    VINCE_A: 0.25,      // pressione in più per ogni vittoria dell'attaccante
    NETTA: 0.1,         // in più se vince con il doppio dei punti
    VINCE_D: 0.25,      // la linea torna indietro per ogni vittoria della difesa (Andrea 23/11: anche il difensore prende terreno)
    CALO: 0.004,        // a ogni scontro i fronti fermi perdono un po' di pressione
    MAX_TURNO: 40,      // conquiste al massimo per turno (mezz'ora) su tutto il mondo: freno di sicurezza
    SOSTEGNO_COSTO: 20, // punti gratuiti per un sostegno
    SOSTEGNO_MAX: 3,    // sostegni in attesa per lato di un fronte
    SOSTEGNO_CLASSICO: 0.6, // percentuale di un sostegno da 20 monete (riferimento mostrato nel sito)
    // Andrea 25/11: sostegno cumulativo, tutti gli spettatori possono sostenere e ciascuno sceglie quante monete mettere.
    // Andrea 03/12: tetto +15% raggiungibile solo in tanti. Ogni moneta vale +0,03%, al massimo 100 monete a testa (+3%):
    // servono almeno 5 sostenitori pieni sullo stesso lato, nessuno ci arriva da solo.
    SOSTEGNO_MIN: 10, SOSTEGNO_MAX_MONETE: 2000, // Andrea 05/12: 2000 (prima 100)
    SOSTEGNO_TETTO: 30, SOSTEGNO_PER_MONETA: 0.03, // Andrea 06/12: tetto +30% (prima +15%), si raggiunge con 1000 monete
    RECUPERO: 120,      // scontri recuperati al massimo in una volta (un.ora); prima si riparte puliti
    LONTANO_KM: 3000,   // il secondo fronte proposto, se c'è, sta lontano dal primo
  };
  // percentuale aggiunta al punteggio di un lato dalle monete di sostegno raccolte (stessa formula in server/quote-live.js)
  const bonusSostegno = (m) => (m > 0 ? +Math.min(P.SOSTEGNO_TETTO, m * P.SOSTEGNO_PER_MONETA).toFixed(1) : 0);
  // Andrea 26/11: sorpresa. Il più debole vince sempre almeno il 12% delle volte; chi vince per sorpresa resiste e non
  // conquista (la stagione non rallenta). Stessi conti di server/quote-live.js (probabilita): tre dadi a testa, punti
  // arrotondati a due decimali → q = probabilità del colpo di fortuna, tirato dopo i dadi dello scontro.
  const SORPRESA = 0.12;
  // Andrea 06/12: punti a coppie. Dado 1 contro dado 1, 2 contro 2, 3 contro 3 (nell'ordine del lancio): chi ha il dado più
  // alto prende la differenza. COPPIE = tutti i [punti A, punti D, casi] sui 46.656 lanci possibili (stessa tabella in quote-live.js)
  const COPPIE = (() => {
    const c = {};
    for (let i = 0; i < 46656; i++) {
      let x = i, pa = 0, pd = 0;
      for (let j = 0; j < 3; j++) { const a = x % 6; x = Math.floor(x / 6); const d = x % 6; x = Math.floor(x / 6); if (a > d) pa += a - d; else pd += d - a; }
      c[pa + "," + pd] = (c[pa + "," + pd] || 0) + 1;
    }
    return Object.entries(c).map(([k, n]) => [...k.split(",").map(Number), n]);
  })();
  const puntiCoppie = (A, D) => { let pa = 0, pd = 0; for (let i = 0; i < 3; i++) { if (A[i] > D[i]) pa += A[i] - D[i]; else pd += D[i] - A[i]; } return { pa, pd }; };
  function sorpresaDi(ma, md, ba, bd) {
    const pt = (n, m, b) => +(n * m * (1 + b / 100)).toFixed(2);
    let a = 0, d = 0;
    for (const [s1, s2, n] of COPPIE) { const ta = pt(s1, ma, ba), td = pt(s2, md, bd); if (ta > td) a += n; else if (td > ta) d += n; }
    const pa = a / (a + d || 1), pd = d / (a + d || 1), lato = pa < pd ? "a" : pd < pa ? "d" : null, pw = lato === "a" ? pa : pd;
    return lato && pw < SORPRESA ? { lato, q: (SORPRESA - pw) / (1 - pw) } : null;
  }
  const slotDi = (ms) => Math.floor(ms / SLOT);
  const inizio = (k) => k * SLOT;

  // numeri casuali ripetibili: stesso (turno, k) → stessi dadi su ogni server e in ogni test
  function seme(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(s) { let a = seme(s); return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const dado = (R) => 1 + Math.floor(R() * 6);
  const km = (p, q) => {
    if (!p || !q) return 0;
    const r = Math.PI / 180, dl = (q[1] - p[1]) * r, dg = (q[0] - p[0]) * r;
    const h = Math.sin(dl / 2) ** 2 + Math.cos(p[1] * r) * Math.cos(q[1] * r) * Math.sin(dg / 2) ** 2;
    return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
  };

  // ---- lato motore: i fronti del turno ----
  // Si campiona pickFight (l'ordine del mondo) e si tengono le coppie di imperi più probabili. Per ognuna: territori di
  // confine (mai la capitale del difensore), moltiplicatori, motivo, centro per il globo.
  function fronti(G, n = 12, centri) {
    const st = G.state, own = st.owner, conta = {}, info = {};
    const salva = Math.random;
    for (let i = 0; i < 400; i++) {
      let f = null;
      try { f = G.pickFight(); } catch (e) { f = null; }
      if (!f || f.ao === f.do) continue;
      const key = f.ao + "|" + f.do;
      conta[key] = (conta[key] || 0) + 1;
      if (!info[key]) info[key] = { why: f.why };
    }
    Math.random = salva;
    const C = centri || G.CENTRI || (typeof window !== "undefined" && window.GD_CENTRI) || {};
    const out = [];
    for (const key of Object.keys(conta).sort((x, y) => conta[y] - conta[x])) {
      if (out.length >= n) break;
      const [ao, dd] = key.split("|");
      const capD = G.capital(dd);
      const coppie = [];
      for (const a of G.ownedBy(ao)) for (const d of G.adj[a] || []) if (own[d] === dd && d !== capD) coppie.push([a, d]);
      if (!coppie.length) continue;
      coppie.sort((p, q) => (G.isLand(q[0], q[1]) ? 1 : 0) - (G.isLand(p[0], p[1]) ? 1 : 0));
      const w = info[key].why;
      out.push({
        k: key, a: ao, d: dd, na: G.name(ao), nd: G.name(dd), fa: G.founder(ao), fd: G.founder(dd), capA: G.capital(ao),
        ma: +G.multiplier(ao, "a").toFixed(2), md: +G.multiplier(dd, "d").toFixed(2),
        guerra: !!(G.atWar && G.atWar(ao, dd)) || undefined,
        coppie: coppie.slice(0, 6), c: C[coppie[0][1]] || C[coppie[0][0]] || null,
        peso: conta[key], why: typeof w === "string" ? w : w && w.text ? w.text : undefined,
      });
    }
    return out;
  }

  // ---- risoluzione di uno scontro ----
  // fronteValido: ritorna la coppia di territori su cui si combatte, tenendo conto degli sfondamenti già fatti (presi)
  // con le conquiste immediate il confine si sposta: se ci sono la mappa e i confinanti (ultimo.json) si ricalcola qui
  let MONDO = null; // { mappa: { territorio: impero }, adj: { territorio: [territori] }, cap: { impero: capitale } }
  function coppiaViva(f, presi, k) {
    if (MONDO && MONDO.adj && MONDO.mappa) {
      const di = (t) => (presi[t] != null ? presi[t] : MONDO.mappa[t]);
      const capD = MONDO.cap && MONDO.cap[f.d];
      const ok = [];
      for (const a in MONDO.adj) {
        if (di(a) !== f.a) continue;
        for (const d of MONDO.adj[a]) if (di(d) === f.d && d !== capD) ok.push([a, d]);
      }
      if (!ok.length) return null;
      ok.sort((x, y) => (x[0] + x[1] < y[0] + y[1] ? -1 : 1));
      return ok[k % ok.length];
    }
    const ok = f.coppie.filter(([a, d]) => (presi[a] || f.a) === f.a && (presi[d] || f.d) === f.d);
    return ok.length ? ok[k % ok.length] : null;
  }
  // scelta dei due fronti proposti per lo scontro dopo k: pesati dall'ordine del mondo, dalla pressione e dai sostegni in
  // attesa (chi interviene su un fronte lo fa entrare tra le proposte); il secondo, se possibile, lontano dal primo
  function proponi(F, k, turno, press, presi, attesa, escludi) {
    const R = rng(turno + "/p/" + k);
    const vivi = F.filter((f) => f.k !== escludi && coppiaViva(f, presi, k));
    if (!vivi.length) return [];
    const peso = (f) => f.peso * (1 + 2 * Math.abs(press[f.k] || 0)) * (attesa[f.k] ? 6 : 1);
    const pesca = (L) => { const tot = L.reduce((s, f) => s + peso(f), 0); let x = R() * tot; for (const f of L) { x -= peso(f); if (x <= 0) return f; } return L[L.length - 1]; };
    // chi ha sostenuto un fronte lo vede proposto subito, come prima scelta (il voto può ancora preferire l'altro)
    const sostenuti = vivi.filter((f) => attesa[f.k]).sort((x, y) => attesa[y.k] - attesa[x.k] || y.peso - x.peso);
    const p1 = sostenuti.length ? sostenuti[0] : pesca(vivi);
    const resto = vivi.filter((f) => f.k !== p1.k);
    if (!resto.length) return [p1.k];
    const lontani = resto.filter((f) => km(f.c, p1.c) >= P.LONTANO_KM);
    return [p1.k, pesca(lontani.length ? lontani : resto).k];
  }
  // tiro: 3 dadi a testa, a coppie dal più alto; ogni sostegno aggiunge un dado (si tengono i 3 migliori).
  // I dadi del sostegno si tirano dopo quelli base: lo stesso scontro senza sostegni ha gli stessi dadi base.
  function tira(R, f, sa, sd, ma, md) {
    ma = ma == null ? f.ma : ma; md = md == null ? f.md : md;
    const A = [dado(R), dado(R), dado(R)], D = [dado(R), dado(R), dado(R)];
    const xa = [], xd = [];
    for (let i = 0; i < 2; i++) { xa.push(dado(R)); xd.push(dado(R)); }
    const conta = (base, extra, n) => [...base, ...extra.slice(0, n)].sort((p, q) => q - p).slice(0, 3);
    const esito = (na, nd) => {
      const a = conta(A, xa, na), d = conta(D, xd, nd);
      let pa = 0, pd = 0;
      for (let i = 0; i < 3; i++) { if (a[i] > d[i]) pa++; else if (d[i] > a[i]) pd++; }
      const ta = +(pa * ma).toFixed(2), td = +(pd * md).toFixed(2);
      return { A: a, D: d, pa, pd, ta, td, vince: ta > td ? "a" : td > ta ? "d" : null };
    };
    const con = esito(Math.min(2, sa), Math.min(2, sd));
    const senza = sa || sd ? esito(0, 0) : con;
    return { ...con, base: { A, D }, extra: { A: xa.slice(0, Math.min(2, sa)), D: xd.slice(0, Math.min(2, sd)) }, inciso: !!(sa || sd) && senza.vince !== con.vince, senza: sa || sd ? senza.vince : undefined };
  }
  // Un sorteggio per potenza sovrana, poi uno fra i suoi vicini e infine uno fra i confini disponibili.
  // I patti valgono anche nel sorteggio. La mappa corrente include le conquiste ancora da registrare.
  // Live a 15 minuti: il fronte dipende solo da (stagione, k) e dalla mappa, non dal turno, così l'anteprima resta valida
  // anche se il motore pubblica un turno prima dello scontro senza cambiare i confini. Se tutti i confini sono protetti,
  // lo slot passa senza scontro.
  const passoDi = (mondo) => (mondo?.classica?.passo > 0 ? mondo.classica.passo : PASSO_CLASSICO);
  const nuovoLive = (mondo) => !!mondo?.classica?.passo;
  const stagioneDi = (mondo, turno) => mondo?.classica?.stagione || String(turno || "").slice(0, 3);
  const coppiaClassica = (a, d) => a < d ? a + "|" + d : d + "|" + a;
  const CALO_NEGOZIATI = 20;
  function confiniClassici(mondo, effetti, presi) {
    const own = { ...mondo.mappa, ...presi, ...effetti?.cambiNucleari }, potenze = mondo.classica.potenze;
    const vietati = new Set(mondo.classica.patti || []);
    for (const g of effetti?.alleati || []) for (const a of g) for (const d of g) vietati.add(coppiaClassica(a, d));
    for (const k of effetti?.rotture || []) vietati.delete(k);
    for (const k of effetti?.guerre || []) vietati.delete(k); // guerra forzata dagli spettatori: i patti non contano più
    const scelta = new Map();
    const aggiungi = (M, a, d, ta, td) => {
      if (effetti?.zoneNucleari?.[ta] || effetti?.zoneNucleari?.[td]) return;
      let vic = M.get(a);
      if (!vic) { vic = new Map(); M.set(a, vic); }
      let fronti = vic.get(d);
      if (!fronti) { fronti = []; vic.set(d, fronti); }
      fronti.push([ta, td]);
    };
    for (const [ta, vicini] of Object.entries(mondo.adj)) {
      const a = own[ta];
      if (a == null || !potenze[a]) continue;
      for (const td of vicini) {
        const d = own[td];
        if (d == null || a === d || !potenze[d]) continue;
        if (vietati.has(coppiaClassica(a, d))) continue;
        aggiungi(scelta, a, d, ta, td);
      }
    }
    for (const { a, d, ta, td } of mondo.classica.indipendenza || []) {
      if (own[ta] === a && own[td] === d && !vietati.has(coppiaClassica(a, d))) aggiungi(scelta, a, d, ta, td);
    }
    return { own, scelta };
  }

  function pesoCoppia(coppia, prossimoPasso = 0) {
    const ostilita = Math.max(0, coppia.ostilita - (coppia.negoziati + Number(prossimoPasso < 0)) * CALO_NEGOZIATI);
    return coppia.base * (1 + ostilita / 25) * 2 ** (coppia.passi + prossimoPasso);
  }

  function pesaFronti(scelta, pressioni, mondo, effetti) {
    const coppie = new Map(), direzioni = [];
    for (const a of [...scelta.keys()].sort()) {
      const vicini = scelta.get(a);
      for (const d of [...vicini.keys()].sort()) {
        const chiave = coppiaClassica(a, d), base = 1 / vicini.size;
        if (!coppie.has(chiave)) {
          const ostilita = effetti?.ostilita?.[chiave] ?? mondo.classica.ostilita?.[chiave] ?? 0;
          coppie.set(chiave, { base: 0, passi: 0, n: 0, ostilita, negoziati: 0 });
        }
        const coppia = coppie.get(chiave);
        coppia.base += base;
        direzioni.push({ a, d, base, coppia });
      }
    }
    const utili = coppie.size > 1 ? pressioni.filter((p) => coppie.has(p.fronte)) : [];
    for (const p of utili) {
      const c = coppie.get(p.fronte);
      c.passi += p.passo;
      c.n++;
      if (p.passo < 0) c.negoziati++;
    }
    let totale = 0;
    for (const c of coppie.values()) { c.peso = pesoCoppia(c); totale += c.peso; }
    return { coppie, direzioni, totale, utili };
  }

  function probabilitaFronti({ mondo, effetti, presi, pressioni = [] }) {
    const { scelta } = confiniClassici(mondo, effetti, presi);
    const { coppie, totale } = pesaFronti(scelta, pressioni, mondo, effetti);
    if (coppie.size < 2) return [];
    return [...coppie].map(([chiave, c]) => {
      const [a, d] = chiave.split("|");
      const ostilita = Math.max(0, c.ostilita - c.negoziati * CALO_NEGOZIATI);
      const incidente = pesoCoppia(c, 1), negoziati = pesoCoppia(c, -1), resto = totale - c.peso;
      return { chiave, a, d, na: mondo.classica.potenze[a].n, nd: mondo.classica.potenze[d].n,
        n: c.n, ostilita, ostilitaDopoNegoziati: Math.max(0, ostilita - CALO_NEGOZIATI),
        attuale: c.peso / totale, incidente: incidente / (resto + incidente), negoziati: negoziati / (resto + negoziati) };
    });
  }

  function sorteggiaClassica({ turno, k, mondo, effetti, pressioni = [] }, presi) {
    const { own, scelta } = confiniClassici(mondo, effetti, presi);
    if (!scelta.size) return null;
    const potenze = mondo.classica.potenze, live = nuovoLive(mondo);
    const R = rng(live ? stagioneDi(mondo, turno) + "/live/" + k : turno + "/sorteggio/" + k);
    const scegli = (xs) => xs[Math.floor(R() * xs.length)];
    const pesi = live && (pressioni.length || mondo.classica.ostilita || effetti?.ostilita)
      ? pesaFronti(scelta, pressioni, mondo, effetti) : null;
    let a, d;
    // guerra forzata (Andrea 01/12): in questo sorteggio si affrontano i due paesi scelti dallo spettatore
    const forzato = (effetti?.forzati || []).map(({ a, d, ta, td }) => scelta.get(a)?.has(d) ? { a, d, ta, td }
      : scelta.get(d)?.has(a) ? { a: d, d: a, ta: td, td: ta } : null).find(Boolean);
    if (forzato) ({ a, d } = forzato);
    else if (pesi?.coppie.size > 1 && (pesi.utili.length || [...pesi.coppie.values()].some(c => c.ostilita > 0))) {
      let residuo = R() * pesi.totale;
      const x = pesi.direzioni.find((f) => (residuo -= f.base * f.coppia.peso / f.coppia.base) < 0) || pesi.direzioni.at(-1);
      ({ a, d } = x);
    } else {
      a = scegli([...scelta.keys()].sort());
      d = scegli([...scelta.get(a).keys()].sort());
    }
    const confini = scelta.get(a).get(d);
    const estratto = scegli(confini);
    const bloccato = forzato && confini.find(([ta, td]) => ta === forzato.ta && td === forzato.td);
    const [ta, td] = bloccato || estratto;
    const fa = potenze[a], fd = potenze[d];
    const fronte = { k: a + "|" + d, a, d, ta, td, na: fa.n, nd: fd.n, fa: fa.f, fd: fd.f,
      spedizione: mondo.adj[ta]?.includes(td) ? undefined : true };
    return { fronte, own, R, pressioni: pesi?.utili };
  }

  // forze effettive dei due lati prima dei sostegni: moltiplicatore dell'impero × coalizione (+8%) × colpi subiti
  function forze(mondo, a, d, effetti, ta, td) {
    const potenze = mondo.classica.potenze, coalizioni = mondo.classica.coalizioni || {};
    const aiuto = (o, contro) => coalizioni[contro]?.includes(o) ? 1.08 : 1;
    const remoto = (o, id) => mondo.classica.lontani?.[id]?.o === o ? mondo.classica.lontani[id].m : 1;
    const blocco = (o, contro) => (mondo.classica.difesaBlocchi?.[o] || []).some((x) => x !== contro && potenze[x]) ? 1.06 : 1;
    const fattori = (o, contro, base, id, comune) => ({ base: +base.toFixed(2), coalizione: aiuto(o, contro) !== 1 || undefined, colpi: effetti?.m?.[o] && effetti.m[o] !== 1 ? effetti.m[o] : undefined,
      lontano: remoto(o, id) !== 1 ? remoto(o, id) : undefined, blocco: comune !== 1 || undefined });
    const difesa = blocco(d, a);
    const ma = +(potenze[a].ma * aiuto(a, d) * (effetti?.m?.[a] || 1) * remoto(a, ta)).toFixed(2);
    const md = +(potenze[d].md * aiuto(d, a) * (effetti?.m?.[d] || 1) * remoto(d, td) * difesa).toFixed(2);
    return { ma, md, fattori: { a: fattori(a, d, potenze[a].ma, ta, 1), d: fattori(d, a, potenze[d].md, td, difesa) } };
  }
  // impronta del quadro (fronte + forze): se cambia tra l'anteprima e lo scontro, le puntate vanno annullate
  const firma = (q) => seme([q.a, q.d, q.ta, q.td, q.ma, q.md].join("|")).toString(36);

  const chiaveClassica = (f) => [f.a, f.d, f.ta, f.td].join("|");
  const idScontro = (mondo, turno, k) => stagioneDi(mondo, turno) + "-" + k;
  // anteprima pubblica dello scontro k: fronte, forze e impronta. Niente dadi: col Live a 15 minuti i dadi dipendono da un
  // seme privato che il chiamante conserva fino alla chiusura delle puntate.
  function anteprimaClassica({ turno, prev, k, mondo, effetti, pressioni }) {
    const presi = prev?.turno === turno ? prev.presi : {};
    const sorteggio = sorteggiaClassica({ turno, k, mondo, effetti, pressioni }, presi);
    if (!sorteggio) return null;
    const out = { k, at: inizio(k), fronte: sorteggio.fronte, chiave: chiaveClassica(sorteggio.fronte) };
    if (!nuovoLive(mondo)) return out;
    const { a, d, ta, td } = sorteggio.fronte, fz = forze(mondo, a, d, effetti, ta, td);
    return { ...out, id: idScontro(mondo, turno, k), cadenza: passoDi(mondo) * SLOT, ma: fz.ma, md: fz.md, fattori: fz.fattori, firma: firma({ a, d, ta, td, ma: fz.ma, md: fz.md }) };
  }

  function risolviClassica({ turno, prev, k, mondo, effetti, aiuti = [], segreto, pressioni }) {
    const presi = prev?.turno === turno ? { ...prev.presi } : {};
    const riga = { k, turno, presi, press: {}, prossimi: [], usati: [] };
    const live = nuovoLive(mondo);
    if (live) riga.passo = passoDi(mondo);
    if (k % passoDi(mondo) !== 0) return { ...riga, vuoto: true };
    if (live && (typeof segreto !== "string" || segreto.length < 16)) throw new Error("Live a 15 minuti: seme privato mancante per lo scontro " + k);
    const sorteggio = sorteggiaClassica({ turno, k, mondo, effetti, pressioni }, presi);
    if (!sorteggio) return { ...riga, vuoto: true };
    const { fronte, own } = sorteggio, { a, d, ta, td } = fronte;
    if (sorteggio.pressioni?.length) riga.pressioni = sorteggio.pressioni.map((x) => x.n);
    // vecchie regole: i dadi seguono il sorteggio pubblico (righe già registrate identiche); Live: seme privato
    const R = live ? rng(segreto + "/" + idScontro(mondo, turno, k)) : sorteggio.R;
    const potenze = mondo.classica.potenze;
    // Live (Andrea 06/12): dadi nell'ordine del lancio e punti a coppie; vecchie regole: dadi ordinati e somma
    const { ma, md } = forze(mondo, a, d, effetti, ta, td);
    // Live: il sostegno vale per lo scontro k (id stabile), anche se nel frattempo il motore ha pubblicato un turno
    const validi = aiuti.filter((x) => x.fronte === chiaveClassica(fronte) && (live ? x.k === k : x.turno === turno));
    const sa = validi.filter((x) => x.lato === "a"), sd = validi.filter((x) => x.lato === "d");
    const monete = (xs) => xs.reduce((n, x) => n + (x.costo || P.SOSTEGNO_COSTO), 0);
    const mA = monete(sa), mD = monete(sd);
    const punti = (n, m, bonus = 0) => +(n * m * (1 + bonus / 100)).toFixed(2);
    // Andrea 06/12: nel Live il pareggio non esiste, a punti uguali si rilanciano i dadi (i lanci pari restano in "rilanci")
    let A, D, pa, pd, taP, tdP;
    const rilanci = [];
    for (;;) {
      A = Array.from({ length: 3 }, () => dado(R)); D = Array.from({ length: 3 }, () => dado(R));
      if (!live) { A.sort((x, y) => y - x); D.sort((x, y) => y - x); }
      ({ pa, pd } = live ? puntiCoppie(A, D) : { pa: A.reduce((n, x) => n + x, 0), pd: D.reduce((n, x) => n + x, 0) });
      taP = punti(pa, ma, bonusSostegno(mA)); tdP = punti(pd, md, bonusSostegno(mD));
      if (!live || taP !== tdP || rilanci.length >= 20) break;
      rilanci.push({ A, D, pa, pd, ta: taP, td: tdP });
    }
    const vincitore = (a, d) => a > d ? "a" : d > a ? "d" : null;
    const naturale = vincitore(taP, tdP);
    // Live: colpo di fortuna del più debole (regola della sorpresa, sopra); le vecchie regole restano identiche
    const sp = live ? sorpresaDi(ma, md, bonusSostegno(mA), bonusSostegno(mD)) : null;
    const colpo = !!(sp && R() < sp.q);
    const fortuna = colpo && naturale !== sp.lato;
    const vince = colpo ? sp.lato : naturale;
    riga.scontro = { ...fronte, ma, md };
    if (live) { riga.id = idScontro(mondo, turno, k); riga.firma = firma({ a, d, ta, td, ma, md }); }
    riga.tiro = { A, D, pa, pd, ta: taP, td: tdP, vince, extra: { A: [], D: [] }, ...(live ? { diff: true } : { somma: true }) };
    if (fortuna) riga.tiro.sorpresa = true;
    if (rilanci.length) riga.tiro.rilanci = rilanci;
    if (sa.length || sd.length) {
      const baseA = punti(pa, ma), baseD = punti(pd, md);
      const delta = (x, y) => +(x - y).toFixed(2);
      riga.aiuti = [...sa, ...sd].map((x) => x.n);
      riga.tiro.sostegno = {
        a: { n: sa.length, monete: mA, bonus: bonusSostegno(mA), punti: delta(taP, baseA) },
        d: { n: sd.length, monete: mD, bonus: bonusSostegno(mD), punti: delta(tdP, baseD) },
        inciso: vincitore(baseA, baseD) !== vince,
      };
    }
    if (!vince || fortuna || (fronte.spedizione && vince === "d")) return riga;
    const contro = vince === "d", da = contro ? a : d, o = contro ? d : a, t = contro ? ta : td;
    const terre = Object.keys(own).filter((id) => own[id] === da);
    const resa = terre.length > 1 && potenze[da].stab <= 35 && Math.abs(pa - pd) >= 10 && R() < 0.02;
    // Andrea 06/12: chi vince sulla capitale di chi perde prende tutto il paese (Live; le vecchie regole restano uguali)
    const capitale = live && terre.length > 1 && mondo.cap?.[da] === t;
    const ids = resa || capitale ? terre.filter((id) => !effetti?.zoneNucleari?.[id] &&
      (id === t || mondo.classica.lontani?.[id]?.o !== da)) : [t];
    for (const id of ids) presi[id] = o;
    riga.sfondamento = { t, o, da, contro, ids, resa: resa || undefined, capitale: capitale || undefined, a: ta, d: td, tiro: riga.tiro, classica: true };
    // Live: chi prende l'ultimo territorio giocabile unisce il mondo; il motore chiude la stagione al turno (genera.chiudiSeUnico)
    if (live && Object.values({ ...own, ...presi }).every((x) => x === o)) riga.mondoUnito = o;
    return riga;
  }

  // prev = riga dello scontro k-1 (o null), voti = { chiaveFronte: n } arrivati prima dell'inizio di k,
  // sostegni = [{ n, k: chiaveFronte, lato: "a"|"d" }] in attesa (creati prima dell'inizio di k)
  // → riga { k, turno, f (chiave), t: [ta, td], tiro, esito, press (dopo), presi (del turno), sfondamento?, prossimi, usati }
  // effetti = { m: { impero: moltiplicatore } (missili/testate a segno dall'ultimo turno), alleati: [[imperi]] (coalizioni e
  //   patti appena nati) } — entrano subito negli scontri della diretta; il motore li registra al turno (Andrea 23/11, punto 5)
  // segreto = seme privato dei dadi (obbligatorio col Live a 15 minuti: lo conserva l'API fino alla chiusura delle puntate)
  function risolvi({ turno, F, prev, k, voti, sostegni, effetti, mondo, aiuti, segreto, pressioni }) {
    if (mondo?.classica) return risolviClassica({ turno, prev, k, mondo, effetti, aiuti, segreto, pressioni });
    MONDO = mondo || null;
    const stesso = prev && prev.turno === turno;
    const press = {}, presi = stesso ? { ...(prev.presi || {}) } : {};
    const nSf = stesso ? prev.nSf || 0 : 0;
    // linea del fronte da -1 (controffensiva del difensore) a +1 (sfondamento dell'attaccante); a riposo torna verso 0
    for (const f of F) { const v = (prev && prev.press && prev.press[f.k]) || 0; press[f.k] = Math.abs(v) <= P.CALO ? 0 : v - Math.sign(v) * P.CALO; }
    const attesa = {};
    for (const s of sostegni || []) attesa[s.k] = (attesa[s.k] || 0) + 1;
    // fronte dello scontro: il più votato tra i due proposti (pari: il primo, cioè l'ordine del mondo)
    let prop = stesso ? (prev.prossimi || []).filter((x) => F.some((f) => f.k === x)) : [];
    let scelto = null, perVoto = false;
    if (prop.length) {
      const v = prop.map((x) => (voti && voti[x]) || 0);
      scelto = v.length > 1 && v[1] > v[0] ? prop[1] : prop[0];
      perVoto = v.some((x) => x > 0);
    }
    let f = scelto && F.find((x) => x.k === scelto);
    if (!f || !coppiaViva(f, presi, k)) { const p = proponi(F, k - 1, turno, press, presi, attesa, null); f = p.length ? F.find((x) => x.k === p[0]) : null; perVoto = false; }
    const riga = { k, turno, nSf, presi, press };
    if (!f) { riga.vuoto = true; riga.prossimi = []; return riga; }
    const [ta, td] = coppiaViva(f, presi, k);
    const usati = (sostegni || []).filter((s) => s.k === f.k);
    const E = effetti || {}, mA = (E.m && E.m[f.a]) || 1, mD = (E.m && E.m[f.d]) || 1;
    // alleato appena entrato al fianco di uno dei due (e non dell'altro): un dado in più
    const alleato = (x, y) => (E.alleati || []).some((g) => g.includes(x) && !g.includes(y));
    const aA = alleato(f.a, f.d) ? 1 : 0, aD = alleato(f.d, f.a) ? 1 : 0;
    const sa = Math.min(P.SOSTEGNO_MAX, usati.filter((s) => s.lato === "a").length + aA);
    const sd = Math.min(P.SOSTEGNO_MAX, usati.filter((s) => s.lato === "d").length + aD);
    const tiro = tira(rng(turno + "/d/" + k), f, sa, sd, +(f.ma * mA).toFixed(2), +(f.md * mD).toFixed(2));
    const eff = (mA !== 1 || mD !== 1 || aA || aD) ? { mA: mA !== 1 ? mA : undefined, mD: mD !== 1 ? mD : undefined, aA: aA || undefined, aD: aD || undefined } : undefined;
    // Andrea 23/11: "il territorio vorrei che venga conquistato subito". Chi vince prende subito un territorio di confine:
    // l'attaccante quello del difensore, il difensore quello da cui partiva l'attacco (mai una capitale). Parità: niente.
    let p = 0, sfondamento = null;
    if (riga.nSf < P.MAX_TURNO) {
      if (tiro.vince === "a") { sfondamento = { t: td, o: f.a, da: f.d }; presi[td] = f.a; riga.nSf++; }
      else if (tiro.vince === "d" && ta !== f.capA) { sfondamento = { t: ta, o: f.d, da: f.a, contro: true }; presi[ta] = f.d; riga.nSf++; }
    }
    press[f.k] = +p.toFixed(3);
    Object.assign(riga, { f: f.k, a: ta, d: td, voto: perVoto || undefined, tiro, eff, press, sfondamento: sfondamento || undefined, usati: usati.map((s) => s.n) });
    const restano = {};
    for (const s of sostegni || []) if (s.k !== f.k) restano[s.k] = (restano[s.k] || 0) + 1;
    riga.prossimi = proponi(F, k, turno, press, presi, restano, f.k);
    return riga;
  }


  // ---- lato motore: gli sfondamenti della diretta entrano nella partita al turno dopo ----
  // Come una battaglia locale vinta: il territorio di confine passa a chi ha sfondato, la guerra si apre (diplomazia del
  // motore), statistiche e cronaca. Si salta se nel frattempo il mondo è cambiato (territorio non più di chi lo perdeva).
  function applicaSfondamenti(G, presi, press) {
    const st = G.state, s = G.settings, fatti = [];
    const stallo = s.stallo, fight = st.fight; s.stallo = 0;
    try {
      for (const x of presi || []) {
        if (!x || st.owner[x.t] !== x.da || st.owner[x.t] == null) continue;
        if (!G.ownedBy(x.o).length) continue;
        if (x.classica) {
          const territori = (x.ids || [x.t]).filter((id) => st.owner[id] === x.da);
          if (!territori.includes(x.t)) continue;
          const cap = s.imperiLive ? G.home(x.da) : G.capital(x.da);
          const v = x.tiro, n = G.name(x.da);
          const f = { a: x.a, d: x.d, ao: x.contro ? x.da : x.o, do: x.contro ? x.o : x.da, locale: true, resa: x.resa, obiettivo: x.t, posta: { attacco: territori, difesa: territori } };
          const i = G.apply(f, { winner: x.contro ? "d" : "a", apts: v.ta, dpts: v.td, A: v.A, D: v.D });
          const sede = territori.includes(cap) ? G.trasferisciSede(x.da, cap) : null;
          const trasferimento = sede ? { text: `${n} trasferisce la sede del governo ${G.prep("in", G.origName(sede))}`, o: x.da, type: "fall", ids: [sede] } : null;
          const testo = x.resa ? `${n} si arrende a ${G.name(x.o)}` : `Sfondamento: ${G.name(x.o)} prende ${G.origName(x.t)}`;
          st.news.unshift({ r: st.round, at: st.total, text: testo, o: x.o, type: "war" });
          if (trasferimento) {
            st.news.unshift({ ...trasferimento, r: st.round, at: st.total });
            G.chron(trasferimento.o, trasferimento.text, trasferimento.type);
          }
          fatti.push({ ...x, ids: i.taken, testo, trasferimento, istituzioni: i.istituzioni });
          continue;
        }
        const a = (G.adj[x.t] ? [...G.adj[x.t]] : []).find((y) => st.owner[y] === x.o);
        if (!a) continue;
        const f = { a, d: x.t, ao: x.o, do: x.da, locale: true, posta: { attacco: [x.t], difesa: [] }, why: "Sfondamento al fronte" };
        G.apply(f, { winner: "a", apts: 3, dpts: 0, A: [], D: [] });
        const testo = `Sfondamento: ${G.name(x.o)} prende ${G.origName ? G.origName(x.t) : x.t} ${G.pa ? G.pa("a", G.name(x.da)) : ""}`.trim();
        st.news.unshift({ r: st.round, at: st.total, text: testo, o: x.o, type: "war" });
        fatti.push({ ...x, testo });
      }
    } finally { s.stallo = stallo; st.fight = fight; }
    if (s.imperiLive && fatti.length && st.blocchi?.length) {
      const agg = {};
      for (const [id, o] of Object.entries(st.owner)) (agg[o] ||= []).push(id);
      const ev = [];
      G.aggiornaBlocchi(ev, agg, false);
      for (const e of ev) {
        st.news.unshift({ r: st.round, at: st.total, ...e });
        G.chron(e.o, e.text, e.type);
      }
      if (ev.length) (fatti.at(-1).istituzioni ||= []).push(...ev);
    }
    // pressione corrente dei fronti (la usa il motore nelle battaglie decisive: compito di Codex)
    st.pressione = {};
    for (const k in press || {}) {
      if (press[k] > 0.05) st.pressione[k] = press[k];
      else if (press[k] < -0.05) { const [a, d] = k.split("|"); st.pressione[d + "|" + a] = -press[k]; } // spinge il difensore
    }
    return fatti;
  }

  // da una riga a quello che vede lo spettatore (niente dati interni)
  function pubblica(riga, F) {
    if (!riga) return null;
    const f = riga.f && F.find((x) => x.k === riga.f);
    const fr = (key) => { const x = F.find((y) => y.k === key); return x ? { k: x.k, a: x.a, d: x.d, na: x.na, nd: x.nd, fa: x.fa, fd: x.fd, c: x.c, p: riga.press[x.k] || 0, guerra: x.guerra } : null; };
    return {
      k: riga.k, at: inizio(riga.k), vuoto: riga.vuoto || undefined, id: riga.id, firma: riga.firma, passo: riga.passo, mondoUnito: riga.mondoUnito,
      f: riga.scontro || (f ? { ...fr(f.k), ma: f.ma, md: f.md, why: f.why, ta: riga.a, td: riga.d } : null),
      tiro: riga.tiro, eff: riga.eff, voto: riga.voto, sfondamento: riga.sfondamento, p: f ? riga.press[f.k] : undefined,
      prossimi: (riga.prossimi || []).map(fr).filter(Boolean),
      presi: riga.presi,
    };
  }

  // confinanti di ogni territorio e capitali: li pubblica il turno (ultimo.json → mondo) per ricalcolare il confine in diretta
  function mondoDiretta(G) {
    const adj = {}, cap = {};
    for (const t in G.adj) adj[t] = [...G.adj[t]];
    for (const o of new Set(Object.values(G.state.owner))) cap[o] = G.capital(o);
    return { adj, cap };
  }
  // opt = { passo, stagione }: Live a battaglie fisse (passo = PASSO_LIVE, 3 minuti). Senza opt resta il sorteggio al minuto.
  function mondoClassico(G, opt = {}) {
    const potenze = {}, patti = [];
    const coalizioni = {};
    for (const o of Object.keys(G.state.coal || {})) {
      const membri = G.membriCoalizione(o);
      if (membri.length) coalizioni[o] = membri;
    }
    const owners = G.owners().sort();
    for (const [i, o] of owners.entries()) {
      const prontezza = 1 - (G.fronts?.(o) || 0);
      potenze[o] = { n: G.name(o), f: G.founder(o), ma: G.multiplier(o, "a") * prontezza, md: G.multiplier(o, "d") * prontezza, stab: G.state.pol?.[o]?.stab ?? 65 };
      const alleati = new Set(G.alleatiDifesa?.(o) || []);
      for (let j = i + 1; j < owners.length; j++) if (alleati.has(owners[j]) || G.blocks(o, owners[j])) patti.push(o + "|" + owners[j]);
    }
    const classica = { potenze, patti, coalizioni };
    if (opt.passo) {
      Object.assign(classica, { passo: opt.passo, stagione: opt.stagione });
      if (G.settings.imperiLive) {
        classica.lontani = G.forzaLontana();
        classica.indipendenza = G.frontiIndipendenza();
        classica.difesaBlocchi = {};
        for (const b of G.state.blocchi || []) for (const o of b.membri) classica.difesaBlocchi[o] = b.membri.filter((x) => x !== o);
      }
      const ostilita = G.ostilitaAttiva?.();
      if (ostilita && Object.keys(ostilita).length) classica.ostilita = ostilita;
      if (G.state.zoneNucleari) classica.zoneNucleari = G.state.zoneNucleari;
      classica.lanciApplicati = Object.entries(G.state.lanciBreviApplicati || {}).filter(([, r]) => r >= G.state.round - 3)
        .map(([n]) => Number(n));
    }
    return { ...mondoDiretta(G), classica };
  }
  // primo scontro dopo lo slot kOra con la cadenza del mondo pubblicato (lo usa l'API per anteprima e puntate)
  const prossimoK = (kOra, mondo) => { const p = passoDi(mondo); return kOra + p - (((kOra % p) + p) % p); };
  const api = { SORPRESA, sorpresaDi, bonusSostegno, mondoClassico, PASSO_CLASSICO, PASSO_LIVE, CADENZA_LIVE, CADENZE_LIVE, CALO_NEGOZIATI, coppiaClassica,
    passoDi, prossimoK, forze, firma, idScontro, SLOT, P, slotDi, inizio, fronti, risolvi, anteprimaClassica, probabilitaFronti, applicaSfondamenti, mondoDiretta, pubblica, rng, km };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.GD_DIRETTA = api;
})(typeof window !== "undefined" ? window : this);
