const buildId = new URL(self.location.href).searchParams.get("build");
if (!buildId || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(buildId)) {
  throw new Error("Missing engine_sim build ID");
}
importScripts(`/_next/static/engine-sim-offline/${buildId}/precache.js`);
if (!Array.isArray(self.engineSimPrecache) || self.engineSimPrecache.length === 0) {
  throw new Error("Missing engine_sim precache assets");
}

const cachePrefix = "engine_sim-offline-";
const cacheName = cachePrefix + buildId;
const precache = new Set(self.engineSimPrecache);

async function precacheBuild() {
  const html = await fetch("/", { cache: "reload", headers: { Accept: "text/html" } });
  if (!html.ok || !(await html.clone().text()).includes(`data-offline-build="${buildId}"`)) {
    throw new Error("Offline shell belongs to another engine_sim build");
  }

  const cache = await caches.open(cacheName);
  try {
    await cache.addAll(Array.from(precache, (url) => new Request(new URL(url, self.location.origin), { cache: "reload" })));
    await cache.put("/", html);
  } catch (error) {
    await caches.delete(cacheName);
    throw error;
  }
}

self.addEventListener("install", (event) => event.waitUntil(precacheBuild()));

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const previousCaches = (await caches.keys()).filter((key) => key.startsWith(cachePrefix) && key !== cacheName);
    await Promise.all(previousCaches.map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function loadShell(request) {
  try {
    return await fetch(request);
  } catch {
    return (await (await caches.open(cacheName)).match("/")) ?? Response.error();
  }
}

async function loadAudioRange(cached, range) {
  const bytes = await cached.arrayBuffer();
  const length = bytes.byteLength;
  const match = /^bytes=(\d*)-(\d*)$/i.exec(range);
  const start = match?.[1] ? Number(match[1]) : match?.[2] ? Math.max(0, length - Number(match[2])) : length;
  const end = match?.[1] && match[2] ? Math.min(length - 1, Number(match[2])) : length - 1;

  if (start > end) {
    return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${length}` } });
  }

  return new Response(bytes.slice(start, end + 1), {
    status: 206,
    headers: {
      "Accept-Ranges": "bytes",
      "Content-Range": `bytes ${start}-${end}/${length}`,
      "Content-Length": String(end - start + 1),
      "Content-Type": cached.headers.get("Content-Type") ?? "audio/wav",
    },
  });
}

async function loadAsset(request, path) {
  const cached = await (await caches.open(cacheName)).match(path);
  if (!cached) return fetch(request);
  const range = path.endsWith(".wav") ? request.headers.get("Range") : null;
  if (range) return loadAudioRange(cached, range);
  if (request.destination !== "worker") return cached;

  // Turbopack reads bootstrap parameters from the worker's requested URL.
  // A cached Response carries the precache URL without those parameters.
  const headers = new Headers(cached.headers);
  headers.delete("Content-Encoding");
  headers.delete("Content-Length");
  return new Response(cached.body, { status: cached.status, statusText: cached.statusText, headers });
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === "navigate" && url.pathname === "/") {
    event.respondWith(loadShell(request));
  } else if (precache.has(url.pathname)) {
    event.respondWith(loadAsset(request, url.pathname));
  }
});
