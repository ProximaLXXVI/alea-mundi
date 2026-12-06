# Catalogo delle bandiere di Alea Mundi

Le bandiere nazionali in `attuali/` provengono da [flag-icons v7.5.0](https://github.com/lipis/flag-icons/tree/v7.5.0) nel formato icona 4:3 e sono distribuite con la [licenza MIT](attuali/LICENSE). Il file `stati-attuali.json` rimanda alle fonti di ciascuna voce. Le forme di governo si basano sul [World Factbook](https://github.com/factbook/factbook.json) e, dove indicato, su [Government Types, di Tristan Hotham (2026), CC BY-SA 4.0](https://github.com/Tristan-Hotham/government-types).

Per gli altri SVG, [il catalogo](../js/bandiere-storiche-dati.js) riporta i collegamenti alle opere originali, il credito e la licenza. Gli SVG sono riprodotti dai file sorgente. Per i file CC BY-SA si applica la versione dichiarata per ciascuna opera. Il Commonwealth e l’ASEAN usano le riproduzioni vettoriali semplificate disponibili su Wikimedia Commons.

Le insegne di Germania Est, Vietnam del Sud e Rhodesia sono nel catalogo a scopo storico. La mappa attuale di Alea Mundi non distingue le loro estensioni dal territorio dei rispettivi stati moderni con la precisione necessaria per assegnarle automaticamente.

La galleria offline si ricrea con `node build/galleria-bandiere.js <file.html> [riferimento Git dei dati]`. Usa il pacchetto di bandiere del build e per impostazione predefinita legge `origin/dati`. L’episodio corrente è una fotografia di confronto. Gli altri esempi derivano da scenari controllati e sei simulazioni del motore.
