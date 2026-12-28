// Permet d'ouvrir l'app sans réseau. Les jeux eux-mêmes sont rangés dans IndexedDB (stock.js).
const COQUILLE = ["./", "jeu.html", "stock.js", "coffre.js", "affiche.js", "assets.js", "demandes.js", "icone.png"];

self.addEventListener("install", e => {
  self.skipWaiting();
  e.waitUntil(caches.open("coquille").then(c => c.addAll(COQUILLE.map(u => new Request(u, { cache: "reload" })))));
});
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || /\.(bin|gz)$/.test(url.pathname)) return;
  e.respondWith(url.pathname.includes("/moteur/") ? moteur(e.request) : coquille(e.request, url));
});

async function moteur(requete) {
  return (await caches.match(requete)) || fetch(requete);
}

// La version en ligne d'abord, pour recevoir les améliorations ; la copie locale si le réseau traîne.
async function coquille(requete, url) {
  const cle = url.origin + url.pathname;
  const cache = await caches.open("coquille");
  const enLigne = fetch(requete, { cache: "no-cache" }).then(async r => {
    if (r.ok) await cache.put(cle, r.clone());
    return r;
  });
  const copie = await cache.match(cle);
  if (!copie) return enLigne;
  const patience = new Promise(r => setTimeout(r, 3000, copie));
  return Promise.race([enLigne.catch(() => copie), patience]);
}
