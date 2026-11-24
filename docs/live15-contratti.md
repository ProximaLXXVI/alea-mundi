# Live a 15 minuti — contratti per Codex (Claude Code, 25/11/2026)

Ramo `live/claude`, base `5707a68` (include `8f55d92`). Solo commit locali. File toccati: `server/diretta.js`, `server/genera.js`, `server/episodio.js`, nuovi `server/quote-live.js`, `build/test-live15.js`, `build/sim-live15.js`. Nessun file di Codex modificato.

## Come si attiva

`node server/episodio.js --live15 …` (implica `--live`). Il turno del motore resta ogni 30 minuti. `ultimo.json` pubblica:

- `diretta.cadenza = 900000` (ms tra due scontri);
- `diretta.classica.passo = 30` (slot da 30 s tra due scontri) e `diretta.classica.stagione = "S02"`.

Le chiavi `k` restano quelle da 30 secondi (`DIR.SLOT`), quindi le righe già registrate al minuto si leggono come prima. Senza `classica.passo` valgono le regole al minuto, identiche a prima (test `build/test-diretta-classica.js` invariato).

## Funzioni (server/diretta.js)

| Funzione | Uso |
| --- | --- |
| `DIR.passoDi(mondo)` | 30 col Live a 15 minuti, 2 con le regole al minuto. Sostituisce `DIR.PASSO_CLASSICO` nell'API. |
| `DIR.prossimoK(kOra, mondo)` | Primo scontro dopo lo slot `kOra`. Per `prossimoScontro`. |
| `DIR.anteprimaClassica({ turno, prev, k, mondo, effetti })` | Anteprima pubblica. Con `passo`: `{ k, at, id, cadenza, fronte, chiave, ma, md, fattori, firma }`. Niente dadi. |
| `DIR.risolvi({ …, segreto })` | `segreto` obbligatorio (stringa ≥ 16 caratteri) col Live a 15 minuti, altrimenti eccezione. I dadi dipendono solo da `segreto + id`. |
| `DIR.pubblica(riga)` | Aggiunge `id`, `firma`, `passo`, `mondoUnito`. |
| `DIR.mondoClassico(G, { passo, stagione })` | Lo usa `episodio.js`. |

- **`id`** = `"<stagione>-<k>"` (es. `S02-59852010`): stabile anche se il motore pubblica un turno prima dello scontro, perché il fronte si sorteggia da (stagione, k) e dalla mappa, non dal turno.
- **`firma`** = impronta di fronte e forze (`a, d, ta, td, ma, md`). Se la `firma` della riga risolta è diversa da quella con cui è stata bloccata la quota, il quadro è cambiato: annulla e rimborsa.
- **Sostegni** (`aiuti`): col Live valgono se `x.fronte === chiave` e `x.k === k`. Il turno non conta più.
- **Seme privato**: generalo al momento dell'anteprima (es. 32 byte casuali con `crypto.getRandomValues`), conservalo in D1 legato a `k` e rivelalo solo dopo la risoluzione. Se vuoi, pubblica in anteprima un impegno `SHA-256(segreto)` per far verificare l'equità a posteriori.
- **Fine stagione**: la riga che prende l'ultimo territorio ha `mondoUnito: <impero>`. Il motore chiude la stagione al turno dopo (`genera.chiudiSeUnico`). Da lì `stagioneFinita` funziona come oggi.

## Quote (server/quote-live.js, `GD_QUOTE` nel browser)

- `Q.quote({ ma, md, sa?, sd?, fattori? })` → `{ prob: { a, d, pari }, quote: { a, d }, pariRimborsa: true, fattori: [...], casi }`. Il calcolo è esatto su 216 × 216 casi, con gli stessi arrotondamenti del motore. `sa` e `sd` sono i sostegni confermati per lato (+5% ciascuno, massimo 3).
- Quota lorda = `(1 − P(pareggio)) / P(vittoria)`, per difetto al centesimo, minimo 1,01. `null` se il lato non può vincere.
- `Q.paga({ posta, lato, quota }, esito)` → `vinta` (`floor(posta × quota)`), `persa` (0) oppure `rimborsata` (pareggio).
- `Q.confronta(righe)` confronta lo storico con le previsioni (numerosità, osservati/attesi, z, Brier, fasce).
- Storico pubblico del 25/11 (`/api/diretta/assenza`, 48 scontri al minuto): attacco 23 vinte su 21,6 attese, difesa 25 su 26,3, nessun pareggio su 0,1 atteso. Scarti entro ±0,5 deviazioni standard, Brier 0,46. Campione troppo piccolo per correggere: valgono le probabilità del motore. Per la correzione servono almeno 500 scontri con scarto oltre 3 deviazioni standard (`correggere`).

Nel Live a 15 minuti l’API sospende i sostegni alla battaglia. Per le puntate applica la quota equa arrotondata per difetto al centesimo, fino a 1,00 quando la vittoria è certa. Un mutamento del fronte o delle forze annulla la puntata e restituisce la posta.

## Stallo

- Spenti pace, equilibrio, controllo regionale, limite di 400 turni e guerra fredda (`genera.regoleLive15`).
- Se i patti bloccano tutti i confini rimasti, il sorteggio rompe un patto (`fronte.pattoRotto: true`, da mostrare).
- La mappa è connessa (via mare compresa). Le nuove nazioni del motore sono limitate dal credito, che cresce solo con le eliminazioni.
- Simulazioni (`node build/sim-live15.js --dati <dati> --prove 20 --motore 1500 --prove-motore 2`, dati reali S02E052, 277 territori, 22 imperi):
  - solo diretta: 20 stagioni su 20 finite, mediana 1865 scontri = **19 giorni** (min 11, max 31);
  - con il motore (un turno ogni 30 minuti con i suoi eventi): una stagione finita in **12,8 giorni**; l'altra dopo 31 giorni è ancora **a due imperi** (205 territori contro 73).
- **Rischio di quasi stallo a due imperi.** Con due imperi il sorteggio sceglie l'attaccante a caso e ogni scontro sposta un territorio: è una passeggiata casuale che può durare mesi. Possibili soluzioni, da far scegliere ad Andrea:
  1. l'attaccante si sorteggia in proporzione ai territori (il più grande attacca più spesso);
  2. resa più probabile per gli imperi piccoli;
  3. scontri più frequenti nel finale.
  Non è implementata nessuna.

## Dipendenze aperte

1. L’API usa `passoDi` e `prossimoK`. Il seme privato rimane in D1. Le puntate usano l’identificativo stabile dello scontro e le quote fissate sul fronte e sulle forze. L’addebito e la liquidazione aggiornano il saldo condiviso anche con Singleplayer e Multiplayer.
2. Attivazione dopo conferma di Andrea. La variabile GitHub `ALEA_LIVE15=1` abilita il flag `--live15` al successivo aggiornamento ordinario. Il primo episodio può partire dai dati della stagione in corso.
3. Da far decidere ad Andrea: pareggio con posta restituita, annullamento delle puntate a quadro cambiato, durata della stagione (vedi simulazioni).
4. A fine stagione gli interventi ancora in coda non si applicano: vanno rimborsati.
