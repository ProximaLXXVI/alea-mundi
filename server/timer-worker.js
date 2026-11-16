// Alea Mundi — timer degli episodi su Cloudflare (Worker con "Cron Triggers").
// Il timer di GitHub Actions è "al meglio" e a volte salta gli orari: questo Worker, puntuale, chiede a GitHub di
// avviare il workflow "episodio" pochi minuti dopo le 9, 14 e 20 italiane. Il workflow gioca solo se l'episodio di quella
// fascia manca ancora (--solo-se-orario): se il timer di GitHub è già partito, non succede nulla di doppio.
//
// Installazione (dal pannello di Cloudflare, niente programmi):
//   1. GitHub → Settings → Developer settings → Fine-grained tokens → nuovo token SOLO per il repo alea-mundi,
//      permesso "Actions: Read and write", scadenza 1 anno. Copialo (non incollarlo in chat).
//   2. Cloudflare → Workers & Pages → Create → Worker "alea-mundi-timer" → Edit code → incolla questo file → Deploy.
//   3. Worker → Settings → Variables and Secrets → Add → tipo Secret, nome GH_TOKEN, valore = il token del punto 1.
//   4. Worker → Settings → Triggers → Cron Triggers → aggiungi:  5 7,8,12,13,18,19 * * *   (mondo live: 5,35 * * * *)
//      (ore UTC: copre ora solare e legale; le fasce sbagliate le scarta il workflow)
//   5. Rinnovo: alla scadenza del token GitHub, ripeti 1 e 3.
const REPO = "ProximaLXXVI/alea-mundi";
const WORKFLOW = "episodio.yml";

async function avvia(env) {
  if (!env.GH_TOKEN) return new Response("manca il segreto GH_TOKEN", { status: 500 });
  const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.GH_TOKEN}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "alea-mundi-timer",
    },
    body: JSON.stringify({ ref: "main", inputs: { forza: "false", solo_sito: "false" } }),
  });
  // 204 = avviato; il resto finisce nei log del Worker (Cloudflare → Worker → Logs)
  if (r.status !== 204) console.log("GitHub ha risposto", r.status, await r.text());
  return r;
}

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(avvia(env));
  },
  // aperto dal browser non fa nulla (niente avvii da fuori)
  async fetch() {
    return new Response("Alea Mundi timer", { status: 200, headers: { "content-type": "text/plain; charset=utf-8" } });
  },
};
