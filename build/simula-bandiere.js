// Partite ripetibili con le regole del Live, indipendenti dal salvataggio corrente.
const { caricaMotore } = require("../server/motore");
const { regole } = require("../server/genera");

function infoMovimento(G, id, insegna) {
  const info = G.identitaBandiera(id);
  const membri = G.membriBandieraUnione(id, info.territori);
  const members = membri.includes(insegna.id) ? [insegna.id, ...membri.filter((m) => m !== insegna.id)] : membri;
  return { ...info, members, nome: G.flagName(id), faith: G.religion(id) };
}

function campione() {
  const partite = 6, limite = 32, visti = new Set(), casi = [];
  const random = Math.random;
  try {
    for (let seed = 1; seed <= partite; seed++) {
      let x = seed * 8171;
      Math.random = () => {
        x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
        return x / 4294967296;
      };
      const G = caricaMotore();
      G.newGame("storia");
      regole(G);
      G.settings.events.economy = false;
      for (let r = 1; r <= limite && !G.state.over; r++) {
        while (G.state.fight < G.settings.fightsPerRound && !G.state.over) {
          const scontro = G.pickFight();
          if (!scontro) break;
          let esito;
          do { esito = G.roll(scontro); } while (esito.winner === "tie");
          G.apply(scontro, esito);
        }
        if (G.state.over) break;
        G.endRound();
        if (r % 4) continue;
        for (const id of G.owners()) {
          const insegna = G.insegnaMovimento(id);
          const movimento = insegna && !["base", "composta"].includes(insegna.tipo);
          if (!movimento && !G.composesFlag(id)) continue;
          const nome = G.flagName(id);
          const info = movimento ? infoMovimento(G, id, insegna) :
            { ...G.compInfo(id), ...G.identitaBandiera(id) };
          if (!info.territori?.length || !info.members.length) continue;
          const k = [G.compKey(nome, info), info.capitale, info.territori.slice().sort().join(","),
            info.members.join(","), insegna?.tipo, insegna?.id, insegna?.base].join("|");
          if (visti.has(k)) continue;
          visti.add(k);
          casi.push({ nome, info, motivo: `Simulazione ${seed}, turno ${r}.`,
            insegna: movimento ? insegna : null, origine: movimento ? G.fonteInsegna(insegna.base) : null });
        }
      }
    }
  } finally {
    Math.random = random;
  }
  return { partite, limite, stati: casi.length, casi };
}
module.exports = { campione, infoMovimento };
