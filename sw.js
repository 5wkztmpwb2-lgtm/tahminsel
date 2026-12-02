"use strict";
const VERSION = "tahminsel-shell-v3";
const BASE = new URL("./", self.registration.scope);
const SHELL = [
  new URL("./", BASE).href,
  new URL("./index.html", BASE).href,
  new URL("./manifest.webmanifest", BASE).href,
  new URL("./assets/tahminsel-icon.svg", BASE).href,
  new URL("./scripts/bot-decisions.js", BASE).href,
  new URL("./scripts/bot-engine-v2.js", BASE).href,
  new URL("./scripts/new-prediction-engine.js", BASE).href,
  new URL("./scripts/prediction-commentary.js", BASE).href,
  new URL("./scripts/bot-ui.js", BASE).href,
  new URL("./scripts/coupon-engine.js", BASE).href,
  new URL("./scripts/coupon-ui.js", BASE).href
];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(VERSION).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type:"window", includeUncontrolled:true }).then(clients => {
    const targetUrl = new URL("./?view=coupons", self.registration.scope).href;
    const existing = clients.find(client => client.url.startsWith(self.registration.scope));
    if (!existing) return self.clients.openWindow(targetUrl);
    if (typeof existing.navigate === "function") {
      return existing.navigate(targetUrl).then(client => (client || existing).focus()).catch(() => existing.focus());
    }
    return existing.focus();
  }));
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith("tahminsel-") && key !== VERSION).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.includes("/data/")) {
    event.respondWith((async () => {
      const cache = await caches.open(VERSION);
      try {
        const response = await fetch(request);
        const length = Number(response.headers.get("content-length") || 0);
        if (response.ok && (!length || length <= 16 * 1024 * 1024)) {
          await cache.put(request, response.clone());
        }
        return response;
      } catch (error) {
        const cached = await cache.match(request);
        if (cached) return cached;
        throw error;
      }
    })());
    return;
  }

  if (SHELL.includes(request.url) || request.mode === "navigate") {
    event.respondWith((async () => {
      const cache = await caches.open(VERSION);
      try {
        const response = await fetch(request);
        if (response.ok) cache.put(request, response.clone());
        return response;
      } catch (error) {
        return (await cache.match(request)) || (await cache.match(new URL("./index.html", BASE).href));
      }
    })());
  }
});
