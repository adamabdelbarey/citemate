// Minimal pass-through Service Worker for CiteMate Desktop PWA installability
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", () => {
  // Pass-through network behavior — keeps live academic APIs & Firestore fresh
});
