// Alea Mundi — esperienza e livelli dei profili (Andrea 25/11). Stesso file per server (API, stanze del Risiko) e sito.
// L'esperienza (XP) non si spende e non si compra: si guadagna giocando ed è separata da monete e influenza.
// Ogni livello sblocca carte del Risiko (Singleplayer e Multiplayer) o vantaggi estetici.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.AM_LIVELLI = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // XP per azione (chiave → punti); tetto giornaliero contro chi gioca a ripetizione solo per salire
  const XP = {
    giorno: 20, // ritorno giornaliero
    puntata: 5, puntataVinta: 15, // Live: puntata fatta / vinta
    sostegno: 5, sostegnoVinto: 15, // Live: sostegno fatto / dal lato vincitore
    pronostico: 30, pronosticoCresciuto: 10, // pronostico giusto / impero scelto cresciuto
    turno: 3, partita: 20, vittoria: 60, vittoriaMulti: 100, // Risiko
  };
  const TETTO_GIORNO = 400;

  // XP totali per raggiungere ciascun livello (indice 0 = livello 1)
  const SOGLIE = [0, 100, 250, 500, 900, 1500, 2300, 3300, 4600, 6200];

  // cosa sblocca ogni livello: carte del Risiko, bandiera preimpostata in più, cornice in classifica
  const SBLOCCHI = {
    1: { carte: ["rinforzi", "scudo"] },
    2: { carte: ["tregua"] },
    3: { carte: ["sabotaggio"] },
    4: { carte: ["kamikaze"] },
    5: { carte: ["paracadutisti"] },
    6: { carte: ["ponte"] },
    7: { bandiera: 5 },
    8: { carte: ["blocco"] },
    9: { cornice: true },
    10: { carte: ["insurrezione"] },
  };
  const MAX = SOGLIE.length;
  // nomi per il profilo (le carte hanno anche il testo completo in web/js/potenza-motore.js)
  const NOMI = {
    rinforzi: ["Rinforzi", "Reinforcements"], scudo: ["Scudo", "Shield"], tregua: ["Tregua lampo", "Flash truce"],
    sabotaggio: ["Sabotaggio", "Sabotage"], kamikaze: ["Kamikaze", "Kamikaze"], paracadutisti: ["Paracadutisti", "Paratroopers"],
    ponte: ["Ponte aereo", "Airlift"], blocco: ["Blocco navale", "Naval blockade"], insurrezione: ["Insurrezione", "Uprising"],
  };
  // testo di cosa sblocca un livello (en = true per l'inglese)
  function testo(l, en) {
    const S = SBLOCCHI[l] || {}, i = en ? 1 : 0;
    if (S.carte) return (en ? "Card: " : (S.carte.length > 1 ? "Carte: " : "Carta: ")) + S.carte.map((c) => NOMI[c][i]).join(", ");
    if (S.bandiera != null) return en ? "An extra preset flag (Risiko)" : "Una bandiera preimpostata in più (Risiko)";
    if (S.cornice) return en ? "Level frame in the leaderboard" : "Cornice del livello in classifica";
    return "";
  }

  function livello(xp) {
    const x = Math.max(0, Math.floor(Number(xp) || 0));
    let l = 1;
    while (l < MAX && x >= SOGLIE[l]) l++;
    return l;
  }
  // carte disponibili a un livello
  function carte(l) {
    const out = [];
    for (let k = 1; k <= Math.min(MAX, l); k++) for (const c of SBLOCCHI[k].carte || []) out.push(c);
    return out;
  }
  const livelloCarta = (c) => { for (let k = 1; k <= MAX; k++) if ((SBLOCCHI[k].carte || []).includes(c)) return k; return 1; };
  // riepilogo per il profilo: livello, XP nel livello, quanto manca al successivo
  function stato(xp) {
    const x = Math.max(0, Math.floor(Number(xp) || 0)), l = livello(x);
    const da = SOGLIE[l - 1], a = l < MAX ? SOGLIE[l] : null;
    return { xp: x, livello: l, max: MAX, da, a, manca: a == null ? 0 : a - x, carte: carte(l),
      bandiere: l >= 7 ? [SBLOCCHI[7].bandiera] : [], cornice: l >= 9 };
  }

  return { XP, TETTO_GIORNO, SOGLIE, SBLOCCHI, MAX, NOMI, livello, carte, livelloCarta, stato, testo };
});
