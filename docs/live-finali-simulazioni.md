# Simulazioni dei finali live

23 novembre 2026. Il controllo regionale usa nove macroregioni geografiche. Un impero o una coalizione deve tenere più del 50% dei territori delle stesse tre aree per dodici turni consecutivi. Ogni regione ha il proprio conteggio. Per una coalizione valgono gli alleati ancora compatibili e il conteggio è legato ai partecipanti. Una perdita territoriale o una rottura dell’alleanza può azzerare la corsa.

La pressione del fronte è direzionale. La selezione moltiplica il peso per un valore tra 1 e 3. La probabilità di stallo dell’attaccante cala linearmente con la pressione e arriva a zero al valore 1. Nel test di durata una vittoria offensiva aggiunge 0,28, una difensiva toglie 0,45 e la pressione dei fronti inattivi cala del 20% per turno. Questa è una funzione di prova. Il motore usa i valori preparati dal server della diretta.

| Scenario | Stagioni | Finale regionale | Turni di durata | Turni con una corsa aperta |
| --- | ---: | ---: | --- | --- |
| Regole precedenti | 5 | 0 | 124–400, mediana 165 | 91–191 con soglia di riferimento 2 aree |
| Due aree per otto turni | 6 | 6 | 32–75, mediana 55,5 | 8–15 |
| Due aree per otto turni, con pressione | 6 | 6 | 39–71, mediana 53 | 8–16 |
| Tre aree per dodici turni, con pressione | 3 | 3 | 58–83, mediana 67 | 12–22 |

Con tre aree le tre stagioni sono durate 58, 67 e 83 turni. Tra tutte le corse delle tre partite, 11 turni hanno fatto arretrare o azzerato almeno un candidato. Si sono verificati 68 stalli su 247 scontri con pressione e 247 su 793 negli altri scontri. Sono confronti descrittivi. Le partite condividono i primi semi tra scenari e la pressione cambia anche i fronti selezionati. Il campione serve a scegliere una soglia iniziale da provare sul live integrato.

`GD.game.POT.corsaVittoria()` restituisce candidati ordinati per avanzamento. `regioni[].id` usa `europa`, `america-settentrionale`, `america-centrale`, `america-meridionale`, `africa-nord`, `africa-subsahariana`, `asia-occidentale`, `asia-orientale` e `oceania`. `quota` vale tra 0 e 1. `servono` indica quante aree mancano alla maggioranza richiesta. `turniTenuti` è la durata comune necessaria tra le migliori tre serie. `dove` privilegia territori del blocco esposti a un confine esterno. Per una coalizione, `o` è l’impero più grande del gruppo e `nome` elenca i membri.

- `node build/test-finali.js` aggiunge al test storico una stagione controllata che si conclude per controllo regionale. `--regionale` esegue solo le asserzioni mirate.
- `node build/sim-live-finali.js base 5`
- `node build/sim-live-finali.js regioni 6`
- `node build/sim-live-finali.js pressione 6`
- `node build/sim-live-finali.js pressione3 3`

## Conquiste in diretta • 24 novembre 2026

Confronto su una giornata simulata per soglia (seme 20261124). Ogni ciclo pubblica 12 fronti campionati dal motore, risolve 60 finestre da 30 secondi con il risolutore della diretta, integra i passaggi territoriali nell’episodio seguente e prende i 3–7 scontri del motore in conto. Simulazione senza voti o interventi degli spettatori.

| Tetto per ciclo | Scontri in diretta | Conquiste integrate | Cicli al tetto | Imperi dopo 24 ore | Territori dell’impero più grande |
| --- | ---: | ---: | ---: | ---: | ---: |
| 40 | 2.870 | 1.843 su 1.843 | 35 su 48 | 174 | 18 |
| 24 | 2.844 | 1.144 su 1.144 | 47 su 48 | 183 | 14 |
| 16 | 2.806 | 762 su 762 | 46 su 48 | 171 | 19 |

Tutte le stagioni erano aperte alla fine della giornata. I territori possono cambiare mano più volte. Il numero dei passaggi può quindi superare il numero dei territori. Nel campione abbassare il limite non ha prodotto risultati proporzionali sulla mappa, ma ha impedito più spesso che il vincitore dell’ultimo scontro del ciclo conquistasse. Soglia proposta per la diretta: tenere **40** come limite di sicurezza in attesa di più stagioni concluse.

Riproduzione: `node build/sim-live-finali.js diretta40 1 48`; ripetere con `diretta24` e `diretta16`. L’ultimo argomento imposta il numero massimo di cicli. Usare `400` per una stagione completa.

Il seme 20261124 con soglia 40 è arrivato a un finale regionale al ciclo **132**, pari a **2 giorni e 18 ore** al ritmo programmato. È una stagione campione. La durata tipica del live va verificata su altri semi e con gli interventi degli spettatori.
