// Service Worker für die Jörmuntösk Vereins-Web-Tools.
// Cacht bewusst NUR die statische App-Shell (HTML/CSS-Grundgerüst der Seiten),
// damit die App installierbar ist. Firestore-Daten (Mitglieder, Markttagebuch,
// Anfragen, Aktivitätsprotokoll etc.) werden NIE gecacht, sondern laufen immer
// live über das Netz — sonst würden veraltete Vereinsdaten angezeigt.

const CACHE_NAME = "jormuntosk-shell-v145";

const APP_SHELL = [
  "uebersicht.html",
  "index.html",
  "markttagebuch.html",
  "mitglieder.html",
  "ideenboard.html",
  "mitgliederverzeichnis.html",
  "mitgliedskarte.html",
  "checkin.html",
  "admin.html",
  "spiele.html",
  "spiel-runner.html",
  "spiel-siedlung.html",
  "spiel-mehrspieler-siedlung.html",
  "mp-net.js",
  "mp-lobby.js",
  "wiki/vendor/three.min.js",
  "spiel-drachenschiff.html",
  "spiel-runenspiel.html",
  "spiel-symbolzuordnung.html",
  "spiel-landnahme.html",
  "spiel-kartenerkundung.html",
  "spiel-yggdrasil.html",
  "spiel-runenmauer.html",
  "spiel-midgardschlange.html",
  "spiel-runenverschmelzung.html",
  "spiel-drachenflug.html",
  "spiel-fafnirshort.html",
  "spiel-braukeller.html",
  "common.js",
  "manifest.json",
  "icon-192.png",
  "icon-512.png",
  "wiki/wiki.js",
  "wiki/wiki.css",
  "wiki/wiki-pdf.js",
  "wiki/wiki-tour.js",
  "wiki/wiki-eggs.js",
  "wiki/favicon-48.png",
  "wiki/apple-touch-icon.png",
  "wiki/wiki-logo.jpg",
  "wiki/vendor/jspdf.umd.min.js",
  "wiki/vendor/svg2pdf.umd.min.js",
  "wiki/fonts/fonts.css",
  "wiki/fonts/im-fell-english-latin-400-normal.woff2",
  "wiki/fonts/im-fell-english-latin-400-italic.woff2",
  "wiki/fonts/im-fell-english-sc-latin-400-normal.woff2",
  "wiki/fonts/source-sans-3-latin-400-normal.woff2",
  "wiki/fonts/source-sans-3-latin-600-normal.woff2",
  "wiki/fonts/source-sans-3-latin-400-italic.woff2",
  "wiki/fonts/source-sans-3-latin-ext-400-normal.woff2",
  "wiki/fonts/source-sans-3-latin-ext-600-normal.woff2",
  "wiki/fonts/source-sans-3-latin-ext-400-italic.woff2",
  "wiki/fonts/noto-sans-runic-runic-400-normal.woff2",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  // Nur eigene GET-Anfragen auf App-Shell-Dateien behandeln.
  // Alles andere (insbesondere Firestore/Firebase-Anfragen an andere Domains,
  // POST/PUT-Anfragen) unangetastet ans Netz durchreichen.
  if (event.request.method !== "GET" || url.origin !== self.location.origin) {
    return;
  }

  // Handwerker-Wiki (Ordner wiki/): nicht vorab gecacht (grosse Dateien), aber
  // beim ersten Aufruf zur Offline-Nutzung im Cache abgelegt.
  const isWikiFile = url.pathname.includes("/wiki/") && /\.(html|js|css|jpg|woff2)$/.test(url.pathname);
  const isAppShellFile = isWikiFile || APP_SHELL.some((f) => url.pathname.endsWith(f));
  if (!isAppShellFile) return;

  // Network-first: aktuelle Version bevorzugen, Cache nur als Offline-Fallback.
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        const clone = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        return response;
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true }))
  );
});
