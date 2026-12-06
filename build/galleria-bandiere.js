// Uso: node build/galleria-bandiere.js <Galleria.html> [ref o cartella dei dati] [ref o cartella del codice precedente]
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { execFileSync } = require("node:child_process");
const { caricaMotore } = require("../server/motore");
const campioni = require("./scenari-bandiere");
const { campione, infoMovimento } = require("./simula-bandiere");

const root = path.join(__dirname, "..");
const asset = path.join(root, "bandiere-storiche");
const cache = path.join(__dirname, "out-flags");
const leggi = (ref, file) => fs.existsSync(ref) ? fs.readFileSync(path.join(ref, file)) :
  execFileSync("git", ["show", ref + ":" + file], { cwd: root, maxBuffer: 8 * 1024 * 1024 });
const uri = (data, ext = ".svg") => "data:image/" + (ext === ".png" ? "png" : "svg+xml") + ";base64," + data.toString("base64");
const readJS = (file) => fs.readFileSync(path.join(root, "js", file), "utf8");
const escape = (value) => String(value ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function contesto(ref) {
  const box = { console, FLAG_DATA: {} };
  box.window = box;
  vm.createContext(box);
  const files = ["data.js", "politica.js", "flagcolors.js", "flagmovimento.js", "emblems.js", "armoria-charges.js", "armoria.js", "armoria-bbox.js",
    "flagderivata-dati.js", "flagderivata.js", "flagderivata-v4.js", "bandiere-storiche-dati.js", "bandiere-storiche.js", "bandiere-nuove.js", "flagcomp.js"];
  for (const f of files) {
    vm.runInContext(ref ? leggi(ref, "js/" + f).toString("utf8") : readJS(f), box, { filename: f });
    if (f === "data.js") box.GD = { META: box.GEO_DATA.meta };
  }
  for (const f of fs.readdirSync(cache)) {
    const ext = path.extname(f);
    if (ext === ".svg" || ext === ".png") box.FLAG_DATA[path.basename(f, ext)] = uri(fs.readFileSync(path.join(cache, f)), ext);
  }
  return box;
}

function galleria(dest, ref, base) {
  const C = contesto();
  const CPrima = contesto(base);
  const prima = CPrima.GD.flagComp;
  const dopo = C.GD.flagComp;
  const catalogo = [...C.GD_BANDIERE_STORICHE, ...JSON.parse(fs.readFileSync(path.join(asset, "stati-attuali.json"), "utf8"))];
  const nomi = new Map(catalogo.filter((v) => v.tipo === "Stato attuale").map((v) => [v.membri[0], v.it]));
  const paese = (id) => nomi.get(id) || C.GD.META[id]?.n || id;
  const risolvi = (svg) => uri(fs.readFileSync(path.join(asset, svg)));
  function immagine(src) {
    const catalogata = /^bandiere-storiche\/([A-Za-z0-9_-]+\.svg)$/.exec(src);
    const locale = /^flags\/([A-Za-z0-9_-]+\.(?:svg|png))$/.exec(src);
    if (catalogata) return risolvi(catalogata[1]);
    return locale ? uri(fs.readFileSync(path.join(cache, locale[1])), path.extname(locale[1])) : src;
  }
  const storico = (match) => "Drappo documentato · " + match.voce.it +
    " · " + match.comuni + " territori compatibili · " + Math.round(match.precisione * 100) + "% di corrispondenza geografica.";
  function confronto(nome, info, src, motivo) {
    const match = C.GD_BANDIERE_MATCH.corrispondenza(nome, info);
    const rec = dopo.recipe(nome, info);
    const precedente = prima.recipe(nome, info);
    return {
      nome, info, old: src || immagine(prima.render(precedente)), nuovo: immagine(dopo.render(rec)),
      genericaPrima: precedente.v === 6, generica: rec.v === 6, fonte: match?.voce.fonte,
      motivo: (match ? storico(match) :
        `${rec.v === 6 ? "Riserva generica · " + [rec.schema, rec.area, rec.emblema].join(" · ") : "Insegna derivata"}.`) +
        (motivo ? " " + motivo : ""),
    };
  }
  const latest = JSON.parse(leggi(ref, "ultimo.json"));
  const stato = JSON.parse(leggi(ref, "stato.json"));
  const episodio = JSON.parse(leggi(ref, latest.file));
  if (stato.stagione !== latest.stagione || stato.episodio !== latest.episodio) throw new Error("Salvataggi di episodi diversi");
  const G = caricaMotore();
  G.state = stato.state;
  G.buildAdj();
  const stagione = G.owners().map((id) => {
    const nome = G.name(id);
    const info = G.compInfo(id);
    const flagName = G.flagName(id);
    const vecchioPath = episodio.bandiere?.[G.compKey(flagName, info)];
    const fonteInGioco = immagine(G.flagSrc(id));
    const identita = G.identitaBandiera(id);
    const insegna = G.insegnaMovimento(id);
    const match = C.GD_BANDIERE_MATCH.corrispondenza(G.flagName(id), identita);
    const matchPrima = CPrima.GD_BANDIERE_MATCH.corrispondenza(flagName, identita);
    const composta = G.composesFlag(id) && info.members.length;
    const precedente = composta && prima.recipe(flagName, info, { storiche: false });
    const vecchio = matchPrima ? risolvi(matchPrima.voce.svg) : vecchioPath ? uri(leggi(ref, vecchioPath)) :
      precedente ? immagine(prima.render(precedente)) : fonteInGioco;
    if (insegna && !["base", "composta"].includes(insegna.tipo)) {
      const origine = immagine(G.fonteInsegna(insegna.base));
      return movimento(nome, infoMovimento(G, id, insegna), insegna, origine);
    }
    if (match) return { nome, info: { ...info, ...identita }, old: vecchio, nuovo: risolvi(match.voce.svg),
      motivo: storico(match), fonte: match.voce.fonte, genericaPrima: !matchPrima && precedente?.v === 6 };
    if (composta) return { ...confronto(flagName, { ...info, ...identita }, vecchio), nome };
    return { nome, info: { ...info, ...identita }, old: vecchio, nuovo: vecchio,
      motivo: "Insegna già in uso per questo stato o per il suo cambio di regime." };
  }).sort((a, b) => b.info.territori.length - a.info.territori.length);
  const scenari = campioni.map(({ nome, info, motivo }) => confronto(nome, info, null, motivo));
  const usa = C.FLAG_DATA[C.GD.META.USA.f];
  function movimento(nome, info, insegna, origine, motivo = "") {
    function disegna(contesto) {
      const match = contesto.GD_BANDIERE_MATCH.corrispondenza(info.nome, info);
      if (match) return { src: risolvi(match.voce.svg), match, generica: false };
      const generatore = contesto.GD_BANDIERE_NUOVE;
      const originale = generatore.ricetta;
      let generica = false;
      generatore.ricetta = (...args) => { generica = true; return originale(...args); };
      try {
        return { src: immagine(contesto.GD.flagMovimento.disegna(insegna.id, insegna.tipo, origine, info)), generica };
      } finally {
        generatore.ricetta = originale;
      }
    }
    const prima = disegna(CPrima), dopo = disegna(C);
    const descrizione = dopo.match ? storico(dopo.match) :
      dopo.generica ? "Riserva generica per il cambio di ordinamento." : "Insegna del paese o del movimento.";
    return { nome, info, old: prima.src, nuovo: dopo.src, genericaPrima: prima.generica, generica: dopo.generica,
      fonte: dopo.match?.voce.fonte, motivo: [descrizione, motivo].filter(Boolean).join(" ") };
  }
  const giunta = (nome, membri) => {
    const info = { gov: "G", capitale: "USA", members: membri, territori: membri, union: membri.length > 1, nome };
    return movimento(nome, info, { id: "USA", tipo: "giunta" }, usa);
  };
  const primoPiano = [
    giunta("Giunta degli Stati Uniti e del Messico", ["USA", "MEX"]),
    giunta("Giunta degli Stati Uniti", ["USA"]),
  ];
  const esempiGoverno = {
    R: "ITA BIH", F: "AUS NZL FJI", M: "DNK ISL", A: "ESP PRT", I: "PAK BGD", E: "OMN YEM",
    C: "VNM KHM", D: "ARG URY", G: "USA MEX", O: "CHE AUT", V: "FRA BEL", K: "GBR IRL",
    T: "GRC CYP", L: "DZA TUN", B: "GHA BEN", N: "DEU AUT", Y: "DZA MRT", P: "KEN UGA",
    H: "JPN KOR", Z: "IDN SGP", S: "BRA URY", W: "ISL NOR SWE", U: "CAN JPN KEN CHL",
  };
  const governi = Object.entries(C.GD_POLITICA.GOVS).map(([gov, scheda]) => {
    const members = esempiGoverno[gov].split(" ");
    const info = { gov, members, territori: members, capitale: members[0],
      union: ["F", "B", "W", "U"].includes(gov), protector: gov === "P" ? "GBR" : undefined };
    return confronto(scheda.n + " · " + members.map(paese).join(" e "), info);
  });
  const img = (src, desc, extra = "") => `<img ${extra} src="${escape(src)}" alt="${escape(desc)}" loading="eager">`;
  const card = (x) => `<article><h3>${escape(x.nome)}</h3><div class="flags">
    <figure>${img(x.old, "Bandiera precedente di " + x.nome)}<figcaption>Prima</figcaption></figure>
    <figure>${img(x.nuovo, "Bandiera proposta per " + x.nome)}<figcaption>Dopo ${img(x.nuovo, "", 'class="mini" width="36" height="24"')}</figcaption></figure>
    </div><p class="reason">${escape(x.motivo)} ${link(x.fonte, "Fonte del drappo")}</p>
    <p class="members"><b>Capitale nel gioco</b> ${escape(paese(x.info.capitale))} · <b>Governo</b> ${escape(C.GD_POLITICA.govInfo(x.info.gov).n)}</p>
    <details><summary>Territori (${x.info.territori.length})</summary><p>${escape(x.info.territori.map(paese).join(" · "))}</p></details></article>`;
  const simulazioni = campione();
  const simulati = simulazioni.casi.map(({ nome, info, motivo, insegna, origine }) =>
    insegna ? movimento(nome, info, insegna, immagine(origine), motivo) : confronto(nome, info, null, motivo));
  const gruppi = [["Giunte di esempio", primoPiano], ["Forme di governo", governi], ["Scenari controllati", scenari],
    ["Simulazioni", simulati], ["Stagione in corso", stagione]];
  const generiche = (casi, chiave) => casi.filter((caso) => caso[chiave]).length;
  const riepilogo = gruppi.map(([gruppo, casi]) => ({
    gruppo, casi: casi.length, prima: generiche(casi, "genericaPrima"), dopo: generiche(casi, "generica"),
  }));
  const elencoRiserve = gruppi.map(([gruppo, casi]) => `<details><summary>${gruppo} · ${generiche(casi, "genericaPrima")} prima, ${generiche(casi, "generica")} dopo</summary>
    <ul>${casi.filter((x) => x.genericaPrima || x.generica).map((x) => `<li>${escape(x.nome)} · ${escape(x.info.gov)} ·
    ${escape(x.info.capitale)} · ${escape(x.info.territori.join(" "))} · ${x.generica ? (x.genericaPrima ? "Prima e dopo" : "Dopo") : "Solo prima"}</li>`).join("")}</ul></details>`).join("");
  const headers = { "Stato attuale": "Stati attuali", "Storica": "Bandiere storiche", "Organizzazione attuale": "Organizzazioni attuali" };
  const conta = (tipo) => catalogo.filter((v) => v.tipo === tipo).length;
  const titoloCatalogo = `${catalogo.length} bandiere · ${conta("Stato attuale")} nazionali attuali · ${conta("Organizzazione attuale")} di organizzazioni attuali · ${conta("Storica")} storiche`;
  const link = (href, label) => href ? `<a href="${escape(href)}">${escape(label)}</a>` : "";
  const versione = (v) => `<article class="record">${img(risolvi(v.svg), "Bandiera di " + v.it)}
    <div><h3>${escape(v.it)}</h3><p class="members">${escape(v.en)} · ${escape(v.anni)}</p>
    <p>${escape(v.governo)}</p>${v.nota ? `<p>${escape(v.nota)}</p>` : ""}<details><summary>Membri o territori</summary><p>${escape(v.membri.map(paese).join(" · "))}</p></details>
    <p class="members">${escape(v.licenza)} · ${escape(v.autore)}</p>
    <p class="sources">${link(v.fonte, "File e licenza")} ${link(v.fonteAnni, "Data")} ${link(v.fonteGoverno, "Governo")} ${link(v.fonteMembri, "Membri")}</p></div></article>`;
  const css = `
    :root{color-scheme:dark;--bg:#10191e;--card:#19262d;--line:#354754;--text:#f7f3e8;--muted:#c0cdd4;--gold:#ffcf80}
    *{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:16px/1.48 system-ui,sans-serif}
    header,main{max-width:1320px;margin:auto;padding:3rem clamp(1rem,4vw,4rem)}main{padding-top:.4rem}
    h1,h2,h3,p,figure{margin:0}h1{font:normal clamp(2.4rem,7vw,5.6rem)/1 Georgia,serif;letter-spacing:-.055em}
    h2{font:normal clamp(1.7rem,3vw,2.4rem)/1.1 Georgia,serif;margin:1.75rem 0 1rem}
    h3{line-height:1.2;font-size:1.12rem}header p{margin-top:1rem;color:var(--muted)}
    nav{display:flex;flex-wrap:wrap;gap:.55rem;margin-top:1.25rem}
    button{font:inherit;cursor:pointer;color:var(--text);border:1px solid var(--line);border-radius:3rem;background:var(--card);padding:.55rem 1rem}
    button[aria-pressed=true]{color:var(--bg);background:var(--gold);border-color:var(--gold)}
    a{color:var(--gold)}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,345px),1fr));gap:.9rem}
    article{min-width:0;background:var(--card);border:1px solid var(--line);padding:.95rem;border-radius:.7rem;overflow-wrap:anywhere}
    .flags{display:grid;grid-template-columns:1fr 1fr;gap:.6rem;margin:.75rem 0}
    .flags figure>img{display:block;width:100%;aspect-ratio:3/2;object-fit:contain;background:#0d151a;border-radius:.25rem}
    figcaption{font-size:.87rem;color:var(--muted);margin-top:.25rem;display:flex;align-items:center;justify-content:space-between;min-height:26px}
    .mini{object-fit:contain;background:#0d151a}
    .reason,p+details,.members,.sources{margin:.45rem 0}.reason{color:var(--gold)}
    .members,details{color:var(--muted);font-size:.88rem}summary{cursor:pointer}details p{padding:.35rem 0 .1rem}
    .record{display:grid;grid-template-columns:64px minmax(0,1fr);gap:.8rem;margin-bottom:.6rem}.record>img{width:64px;height:44px;object-fit:contain}
    .sources a{margin-right:.5rem}.search{font:inherit;color:var(--text);width:min(100%,31rem);margin:.7rem 0;border:1px solid var(--line);background:var(--card);border-radius:.4rem;padding:.65rem}
    [hidden]{display:none!important}
  `;
  const html = `<!doctype html><html lang="it"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Bandiere di Alea Mundi</title><style>${css}</style><header><h1>Bandiere di Alea Mundi</h1>
  <p>${governi.length} forme di governo · ${scenari.length + simulati.length} scenari di confronto · ${escape(latest.id)}</p>
  <nav aria-label="Sezioni"><button type="button" aria-pressed="true" data-page="confronti">Prima e dopo</button>
  <button type="button" aria-pressed="false" data-page="catalogo">Catalogo</button></nav></header>
  <main><section id="confronti"><h2>Inventario delle riserve generiche</h2>
  <p>${riepilogo.reduce((n, r) => n + r.prima, 0)} prima, ${riepilogo.reduce((n, r) => n + r.dopo, 0)} dopo.</p>
  ${elencoRiserve}<h2>La giunta statunitense</h2><div class="grid">${primoPiano.map(card).join("")}</div>
  <h2>Le forme di governo</h2><div class="grid">${governi.map(card).join("")}</div>
  <p class="sources">Riferimenti: <a href="https://www.prd.uscourts.gov/flag-united-states-america">Cantone statunitense</a>
    <a href="https://www.minrel.gob.cl/ceremonial-y-protocolo/emblemas-nacionales">Bandiera cilena</a>
    <a href="https://www.argentina.gob.ar/normativa/nacional/decreto-10302-1944-59311/texto">Bandiera argentina</a>
    <a href="https://administracion.gob.es/en/espanaadmon/comoseorganizaestado/simbolosestado?idioma=es">Araldica spagnola</a>
    <a href="https://european-union.europa.eu/principles-countries-history/symbols/european-flag_en">Stelle dell’Unione europea</a>
    <a href="https://nava.org/good-flag-bad-flag">Principi NAVA</a></p>
  <h2>Scenari di confronto</h2><div class="grid">${scenari.map(card).join("")}</div>
  <h2>Scenari emersi in simulazione</h2><p class="members">${simulazioni.partite} partite, fino a ${simulazioni.limite} turni ciascuna. ${simulazioni.stati} configurazioni distinte.</p><div class="grid">${simulati.map(card).join("")}</div>
  <h2>Stagione in corso</h2><div class="grid">${stagione.map(card).join("")}</div></section>
  <section id="catalogo" hidden><h2>Catalogo delle bandiere vere</h2><p>${titoloCatalogo}</p>
  <input class="search" type="search" aria-label="Cerca nel catalogo" placeholder="Cerca paese, organizzazione o bandiera">
  ${Object.entries(headers).map(([tipo, titolo]) => `<h2>${titolo}</h2>${catalogo.filter((v) => v.tipo === tipo)
    .sort((a, b) => a.it.localeCompare(b.it, "it")).map(versione).join("")}`).join("")}</section></main>
  <script>
    const buttons = [...document.querySelectorAll("nav button")];
    function apri(id) {
      buttons.forEach(b => {
        const visibile = b.dataset.page === id;
        b.setAttribute("aria-pressed", visibile);
        document.getElementById(b.dataset.page).hidden = !visibile;
      });
    }
    buttons.forEach(b => b.addEventListener("click", () => { location.hash = b.dataset.page; }));
    function sezione() { apri(location.hash === "#catalogo" ? "catalogo" : "confronti"); }
    window.addEventListener("hashchange", sezione);
    sezione();
    const search = document.querySelector(".search");
    const records = [...document.querySelectorAll(".record")];
    search.addEventListener("input", () => {
      const term = search.value.toLocaleLowerCase().trim();
      records.forEach(record => { record.hidden = !record.textContent.toLocaleLowerCase().includes(term); });
    });
  </script></html>`;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, html);
  console.table(riepilogo);
  console.log(`${latest.id} · ${titoloCatalogo}`);
}
if (require.main === module) galleria(process.argv[2] || path.join(__dirname, "shots", "Galleria.html"),
  process.argv[3] || "origin/dati", process.argv[4] || "fbcef9f");
module.exports = { contesto };
