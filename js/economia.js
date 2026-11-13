// Economia e tratte commerciali (Alea Mundi, fase 2). Si accende con settings.events.economy (spenta di base:
// l'app sul PC non cambia). Aggiunge metodi a GD.game; lo stato vive in state.eco, così la registrazione degli
// episodi (stato iniziale + differenze) lo porta al sito senza altro lavoro.
//
// Tratte: navali (porti lontani), terrestri (valichi tra vicini), aeree (capitali delle potenze lontane).
// Valore = popolazione dei due capi × tipo. Chi commercia è più forte in battaglia (fino a +10%).
// Eventi sulle tratte: blocco navale (chi è in guerra con un capo e ha una costa vicina), dirottamenti, pirateria,
// sabotaggi, embarghi tra regimi ostili, calamità, portacontainer incagliata. Dirottamenti e blocchi lasciano un
// motivo di guerra (rappresaglia) che il motore usa nella scelta del bersaglio e nel casus belli.
(function () {
  const GD = window.GD, G = GD && GD.game;
  if (!G) return;
  const META = window.GEO_DATA.meta, CEN = window.GD_CENTRI || {};
  const rnd = (n) => Math.floor(Math.random() * n), any = (l) => l[rnd(l.length)];
  const R = 6371, rad = Math.PI / 180;
  const km = (a, b) => {
    const p = CEN[a], q = CEN[b];
    if (!p || !q) return 0;
    const s = Math.sin(((q[1] - p[1]) * rad) / 2) ** 2 + Math.cos(p[1] * rad) * Math.cos(q[1] * rad) * Math.sin(((q[0] - p[0]) * rad) / 2) ** 2;
    return Math.round(2 * R * Math.asin(Math.sqrt(s)));
  };
  const pick = (list, w) => {
    let tot = 0; const ws = list.map((x) => { const v = Math.max(0, w(x)); tot += v; return v; });
    if (!tot) return null;
    let x = Math.random() * tot;
    for (let i = 0; i < list.length; i++) { x -= ws[i]; if (x <= 0) return list[i]; }
    return list[list.length - 1];
  };
  const FATT = { mare: 0.6, terra: 0.5, aria: 0.35 };
  const NOME = { mare: "rotta navale", terra: "corridoio", aria: "tratta aerea" };

  Object.assign(G, {
    ecoOn() { const E = this.ev(); return !!(E.on && E.economy); },
    eco() { const st = this.state; return st.eco || (st.eco = { r: [], seq: 1, of: {} }); },
    // stato di una tratta in questo round: "ok" | "guerra" (capi in guerra) | tipo del blocco ("blocco", "embargo"…)
    routeState(t) {
      const own = this.state.owner, a = own[t.a], b = own[t.b];
      if (t.x && t.x.until >= this.state.round) return t.x.k;
      if (this.state.dip && this.atWar(a, b)) return "guerra";
      return "ok";
    },
    routeName(t) { return `${this.origName(t.a)}–${this.origName(t.b)}`; },
    tradeOf(o) {
      if (!this.state.eco) return 0;
      const own = this.state.owner;
      let v = 0;
      for (const t of this.state.eco.r) if ((own[t.a] === o || own[t.b] === o) && this.routeState(t) === "ok") v += t.v;
      return v;
    },
    // forza in più per chi commercia: +1% ogni 10 di valore, al massimo +10%
    ecoMod(o) { return this.ecoOn() ? 1 + Math.min(0.1, Math.floor(this.tradeOf(o) / 10) / 100) : 1; },
    // rancore lasciato da dirottamenti e blocchi: o attacca q più volentieri (fattore per la scelta del bersaglio)
    ecoGrudge(o, q) {
      const e = this.state.eco, g = e && e.of && e.of[o + "|" + q];
      return g && g.until >= this.state.round ? 4 : 1;
    },
    ecoCasus(o, q) {
      const e = this.state.eco, g = e && e.of && e.of[o + "|" + q];
      if (!g || g.until < this.state.round) return null;
      const N = this.name(q);
      return { dirottamento: any([`Rappresaglia per il dirottamento: ${N}`, `Ritorsione per il cargo sequestrato: ${N}`]), blocco: any([`Rottura del blocco navale: ${N}`, `Rappresaglia per il blocco navale: ${N}`]), embargo: any([`Ritorsione contro l'embargo: ${N}`, `Guerra commerciale degenerata: ${N}`]) }[g.k] || null;
    },

    // quanto due imperi sono portati a commerciare (0 = mai): trattati, affinità dei governi, stabilità interna
    //   alleati ×4 · pace firmata ×1,5 (×2,5 nei 6 round dopo la firma: si riaprono i commerci) · armistizio ×0,3 · guerra 0
    //   governi affini ×1,4, ostili ×0,45 · governo instabile (stabilità < 30) ×0,6
    relF(a, b) {
      const st = this.state, r = st.dip ? this.rel(a, b) : null, L = window.GD_LORE;
      let f = 1;
      if (r) f *= r.t === "ally" ? 4 : r.t === "peace" ? (st.round - (r.since || 0) <= 6 ? 2.5 : 1.5) : r.t === "truce" ? 0.3 : r.t === "war" ? 0 : 1;
      if (L && st.pol) {
        f *= this.compat(this.ideo(a), this.ideo(b)) ? 1.4 : 0.45;
        if (Math.min(this.pol(a).stab, this.pol(b).stab) < 30) f *= 0.6;
      }
      return f;
    },
    // interdipendenza: chi commercia molto con un vicino lo attacca meno volentieri (fattore per la scelta del bersaglio)
    ecoBond(o, q) {
      const e = this.state.eco;
      if (!e || !this.ecoOn()) return 1;
      const own = this.state.owner;
      let v = 0;
      for (const t of e.r) if (((own[t.a] === o && own[t.b] === q) || (own[t.a] === q && own[t.b] === o)) && this.routeState(t) === "ok") v += t.v;
      return v >= 60 ? 0.35 : v >= 25 ? 0.6 : 1;
    },
    // una nuova tratta: sceglie il tipo, poi una coppia di territori di imperi diversi secondo popolazione, distanza e relazioni
    newRoute(e, agg) {
      const own = this.state.owner, st = this.state;
      const used = {}; for (const t of e.r) { used[t.a] = (used[t.a] || 0) + 1; used[t.b] = (used[t.b] || 0) + 1; }
      const busy = (id) => (used[id] || 0) >= 2;
      const dup = (a, b) => e.r.some((t) => (t.a === a && t.b === b) || (t.a === b && t.b === a));
      const ok = (a, b) => own[a] !== own[b] && !busy(a) && !busy(b) && !dup(a, b) && !(st.dip && this.atWar(own[a], own[b])) && CEN[a] && CEN[b];
      const pop = (id) => META[id].pop || 0;
      const rf = {}, RF = (a, b) => { const x = own[a], y = own[b], key = x < y ? x + "|" + y : y + "|" + x; return rf[key] != null ? rf[key] : (rf[key] = this.relF(x, y)); };
      // modello gravitazionale: più popolazione ai capi, più scambi; la distanza pesa poco (il mare costa poco)
      const W = (kind) => ([a, b]) => Math.sqrt(pop(a) * pop(b)) * RF(a, b) / (kind === "terra" ? 1 : 1 + km(a, b) / 9000);
      const k = pick(["mare", "terra", "aria"], (x) => ({ mare: 0.45, terra: 0.35, aria: 0.2 }[x]));
      let pair = null;
      if (k === "terra") {
        const c = [];
        for (const a in own) for (const b of META[a].land) if (a < b && own[b] != null && ok(a, b)) c.push([a, b]);
        pair = pick(c, W("terra"));
      } else if (k === "mare") {
        // porti veri (js/porti.js): solo i territori che ne hanno uno; senza l elenco, i territori costieri più popolosi
        const PORTI = window.GD_PORTI;
        const ports = Object.keys(own).filter((id) => (PORTI ? PORTI[id] : META[id].sea.length && pop(id) > 2e6)).sort((x, y) => pop(y) - pop(x)).slice(0, 90);
        const c = [];
        for (let i = 0; i < ports.length; i++) for (let j = i + 1; j < ports.length; j++) { const a = ports[i], b = ports[j]; if (ok(a, b) && km(a, b) > 1500) c.push([a, b]); }
        pair = pick(c, W("mare"));
      } else {
        const caps = Object.keys(agg).filter((o) => agg[o].pop >= 40e6).map((o) => this.home(o)).filter(Boolean);
        const c = [];
        for (let i = 0; i < caps.length; i++) for (let j = i + 1; j < caps.length; j++) { const a = caps[i], b = caps[j]; if (ok(a, b) && km(a, b) > 2500) c.push([a, b]); }
        pair = pick(c, W("aria"));
      }
      if (!pair) return null;
      const [a, b] = pair;
      const rr = st.dip ? this.rel(own[a], own[b]) : null;
      const v = Math.max(2, Math.min(120, Math.round((Math.sqrt(pop(a) * pop(b)) / 1e6) * FATT[k] * (rr && rr.t === "ally" ? 1.3 : 1))));
      const t = { id: e.seq++, k, a, b, v, r: st.round };
      e.r.push(t);
      return t;
    },

    // fine round: tratte che nascono, si chiudono, eventi. Le notizie finiscono in ev come gli altri eventi.
    rollTrade(ev) {
      const st = this.state, own = st.owner, r = st.round, e = this.eco();
      e.of = e.of || {};
      for (const k of Object.keys(e.of)) if (e.of[k].until < r) delete e.of[k];
      const agg = {};
      for (const id in own) { const o = own[id]; (agg[o] = agg[o] || { pop: 0, n: 0 }).pop += META[id].pop; agg[o].n++; }
      const N = (o) => this.name(o), di = (o) => this.prep("di", N(o));
      const mod = (o, m, label, n) => (st.mods[o] = st.mods[o] || []).push({ m, until: r + n, label });
      const big = (o) => o != null && this.ownedBy(o).length && this.isSig(o);
      const push = (t, type, text, o, minor, extra) => ev.push(Object.assign({ type, o, ids: [t.a, t.b], route: t.id, text, minor: minor && !big(o) }, extra || {}));

      // 1. tratte diventate interne (stesso impero ai due capi) o vecchie: si chiudono senza notizia
      e.r = e.r.filter((t) => own[t.a] != null && own[t.b] != null && own[t.a] !== own[t.b] && !(r - t.r > 30 && Math.random() < 0.04));
      for (const t of e.r) if (t.x && t.x.until < r) delete t.x;
      // 1b. relazioni che si guastano: una guerra che dura più di 4 round chiude la tratta per sempre;
      //     governi diventati ostili (non alleati) interrompono gli scambi (6% a round)
      if (st.dip) e.r = e.r.filter((t) => {
        const oa = own[t.a], ob = own[t.b], rl = this.rel(oa, ob);
        if (rl && rl.t === "war" && r - (rl.since || r) > 4) {
          push(t, "embargo", any([`Guerra prolungata: chiusa la tratta ${this.routeName(t)}`, `Commerci interrotti dalla guerra: ${NOME[t.k]} ${this.routeName(t)}`]), oa, true);
          return false;
        }
        if (window.GD_LORE && st.pol && !(rl && rl.t === "ally") && !this.compat(this.ideo(oa), this.ideo(ob)) && Math.random() < 0.06) {
          push(t, "embargo", any([`Rottura diplomatica: ${N(oa)} e ${N(ob)} chiudono la tratta ${this.routeName(t)}`, `Regimi ostili: soppressa la tratta ${this.routeName(t)}`]), oa, true);
          return false;
        }
        return true;
      });

      // 2. nuove tratte: obiettivo tra 10 e 36 secondo quanti imperi restano (il commercio è tra imperi diversi);
      //    finché sono poche ne nascono fino a 5 a round, poi 2
      const owners = Object.keys(agg).length;
      const target = Math.min(36, Math.max(10, Math.ceil(owners / 4)));
      let made = 0;
      for (let i = 0; i < 10 && e.r.length < target && made < (e.r.length < target * 0.6 ? 5 : 2); i++) {
        const t = this.newRoute(e, agg);
        if (!t) continue;
        made++;
        const oa = own[t.a], ob = own[t.b], rl = st.dip ? this.rel(oa, ob) : null;
        if (rl && rl.t === "ally") { push(t, "trade", any([`Accordo commerciale tra alleati: ${NOME[t.k]} ${this.routeName(t)}`, `L'alleanza si estende ai commerci: ${NOME[t.k]} ${this.routeName(t)}`]), big(oa) ? oa : ob, t.v < 30); continue; }
        if (rl && rl.t === "peace" && r - (rl.since || 0) <= 6) { push(t, "trade", any([`Riapertura dei commerci dopo la pace: ${NOME[t.k]} ${this.routeName(t)}`, `Normalizzazione dei rapporti: ${NOME[t.k]} ${this.routeName(t)}`]), big(oa) ? oa : ob, t.v < 30); continue; }
        if (t.v >= 30) push(t, "trade", any({
          mare: [`Accordo commerciale: nuova rotta navale ${this.routeName(t)}`, `Aperta la rotta navale ${this.routeName(t)}`],
          terra: [`Aperto il corridoio commerciale ${this.routeName(t)}`, `Accordo doganale: corridoio ${this.routeName(t)}`],
          aria: [`Inaugurato il ponte aereo ${this.routeName(t)}`, `Accordo aereo: nuova tratta ${this.routeName(t)}`],
        }[t.k]), big(oa) ? oa : ob, true);
      }

      // 3. eventi sulle tratte (al massimo 3 per round, una sola notizia per tratta)
      let n = 0;
      const enemiesNear = (t) => {
        // imperi in guerra con un capo che hanno una costa a meno di 900 km da uno dei due porti
        const out = [];
        if (!st.dip) return out;
        for (const [end, vic] of [[t.a, own[t.a]], [t.b, own[t.b]]]) for (const q of this.wars(vic)) {
          if (q === own[t.a] || q === own[t.b]) continue;
          if (META[end].sea.some(([x, d]) => d <= 900 && own[x] === q)) out.push([vic, q]);
        }
        return out;
      };
      for (const t of e.r.slice().sort(() => Math.random() - 0.5)) {
        if (n >= 3) break;
        if (this.routeState(t) !== "ok") continue;
        const oa = own[t.a], ob = own[t.b], RN = this.routeName(t);
        // blocco navale: la guerra arriva sul mare
        if (t.k === "mare") {
          const en = enemiesNear(t);
          if (en.length && Math.random() < 0.35) {
            const [vic, by] = any(en);
            t.x = { k: "blocco", by, until: r + 2 };
            mod(vic, 0.9, "Blocco navale", 2);
            e.of[vic + "|" + by] = { k: "blocco", until: r + 6 };
            push(t, "blockade", any([`Blocco navale ${di(by)}: chiusa la rotta ${RN}`, `La flotta ${di(by)} blocca la rotta ${RN}`, `Porti assediati: ${N(by)} chiude la rotta ${RN}`]), vic, false, { by });
            n++; continue;
          }
        }
        const x = Math.random();
        if ((t.k === "mare" || t.k === "aria") && x < 0.018) {
          // dirottamento: pirati, oppure un vicino ostile (allora lascia un motivo di guerra)
          const vic = Math.random() < 0.5 ? oa : ob, oth = vic === oa ? ob : oa;
          const hostile = Object.keys(agg).filter((q) => q !== vic && q !== oth && st.dip && (this.atWar(vic, q) || (window.GD_LORE && !this.compat(this.ideo(vic), this.ideo(q)))) && (this.adj[this.home(vic)] || []).some((y) => own[y] === q));
          const by = hostile.length && Math.random() < 0.6 ? any(hostile) : null;
          t.x = { k: "dirottamento", until: r + 1 };
          mod(vic, 0.95, "Dirottamento", 2);
          if (by) e.of[vic + "|" + by] = { k: "dirottamento", until: r + 6 };
          const txt = t.k === "mare"
            ? (by ? any([`Mercantile dirottato sulla rotta ${RN}: accuse a ${N(by)}`, `Cargo sequestrato sulla rotta ${RN}: accuse a ${N(by)}`]) : any([`Pirati sequestrano un cargo sulla rotta ${RN}`, `Attacco pirata sulla rotta ${RN}`, `Petroliera dirottata sulla rotta ${RN}`]))
            : (by ? any([`Volo cargo dirottato sulla tratta ${RN}: accuse a ${N(by)}`]) : any([`Dirottamento aereo sulla tratta ${RN}`, `Volo cargo dirottato sulla tratta ${RN}`]));
          push(t, "hijack", txt, vic, !by, by ? { by } : null);
          n++; continue;
        }
        if (t.k === "terra" && x < 0.03) {
          t.x = { k: "sabotaggio", until: r + 2 };
          mod(oa, 0.95, "Sabotaggio", 2); mod(ob, 0.95, "Sabotaggio", 2);
          push(t, "sabotage", any([`Sabotaggio della ferrovia ${RN}`, `Attentato al valico di frontiera ${RN}`, `Oleodotto ${RN} sabotato`, `Ponte di confine distrutto: corridoio ${RN} chiuso`]), big(oa) ? oa : ob, true);
          n++; continue;
        }
        if (x < 0.045 && window.GD_LORE && !this.compat(this.ideo(oa), this.ideo(ob))) {
          // embargo tra regimi ostili: chiude tutte le loro tratte
          const [by, vic] = agg[oa].pop >= agg[ob].pop ? [oa, ob] : [ob, oa];
          for (const u of e.r) if ((own[u.a] === by && own[u.b] === vic) || (own[u.a] === vic && own[u.b] === by)) u.x = { k: "embargo", by, until: r + 3 };
          mod(vic, 0.9, "Embargo", 3);
          e.of[vic + "|" + by] = { k: "embargo", until: r + 5 };
          push(t, "embargo", any([`Embargo: ${N(by)} sospende i commerci con ${this.ar(N(vic))}`, `Sanzioni ${di(by)} contro ${this.ar(N(vic))}: tratte chiuse`]), by, false, { by });
          n++; continue;
        }
        if (t.k === "mare" && x < 0.06) {
          t.x = { k: "calamita", until: r + 1 };
          push(t, "storm", any([`Uragano sulla rotta ${RN}: traffico sospeso`, `Sciopero dei portuali: rotta ${RN} ferma`, `Attacco informatico ai porti: rotta ${RN} ferma`, `Portacontainer incagliata: rotta ${RN} bloccata`]), big(oa) ? oa : ob, true);
          n++; continue;
        }
      }
      return ev;
    },
  });
})();
