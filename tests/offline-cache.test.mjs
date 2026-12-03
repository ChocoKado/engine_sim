import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const serviceWorker = readFileSync(new URL("../public/engine-sim-sw.js", import.meta.url), "utf8");
const buildId = "abda0782-aa10-4f60-b4eb-b165b294fa28";
const currentCache = `engine_sim-offline-${buildId}`;
const oldCache = "engine_sim-offline-previous";
const origin = "https://example.test";
const chunk = "/_next/static/chunks/simulator.js";
const audio = `/_next/static/engine-sim-offline/${buildId}/recordings/sample.wav`;

function createWorker(shellBuild = buildId, excludeAudio = false) {
  const handlers = new Map();
  const cachesByName = new Map([[oldCache, new Map()], ["unrelated", new Map()]]);
  let online = true;
  let claimed = false;
  const shell = `<html data-offline-build="${shellBuild}">engine_sim</html>`;

  async function fetchAsset(input) {
    if (!online) throw new Error("offline");
    const path = new URL(input.url ?? input, origin).pathname;
    if (path === "/") return new Response(shell);
    if (path === chunk) return new Response("simulator code");
    if (path === audio && !excludeAudio) return new Response(Uint8Array.of(1, 2, 3, 4, 5), { headers: { "Content-Type": "audio/wav" } });
    return new Response(null, { status: 404 });
  }

  const self = {
    location: new URL(`/engine-sim-sw.js?build=${buildId}`, origin),
    clients: { async claim() { claimed = true; } },
    addEventListener(name, handler) { handlers.set(name, handler); },
  };
  vm.runInNewContext(serviceWorker, {
    self, URL, Request, Response, Headers, fetch: fetchAsset,
    importScripts() { self.engineSimPrecache = [chunk, audio]; },
    caches: {
      async keys() { return [...cachesByName.keys()]; },
      async delete(name) { return cachesByName.delete(name); },
      async open(name) {
        if (!cachesByName.has(name)) cachesByName.set(name, new Map());
        const stored = cachesByName.get(name);
        return {
          async addAll(requests) {
            for (const request of requests) {
              const response = await fetchAsset(request);
              if (!response.ok) throw new Error("incomplete cache");
              stored.set(new URL(request.url).pathname, response);
            }
          },
          async put(path, response) { stored.set(path, response.clone()); },
          async match(path) {
            const response = stored.get(path)?.clone();
            if (response) Object.defineProperty(response, "url", { value: new URL(path, origin).href });
            return response;
          },
        };
      },
    },
  });

  return {
    cachesByName,
    disconnect() { online = false; },
    claimed: () => claimed,
    fire(name) {
      let execution;
      handlers.get(name)({ waitUntil(job) { execution = job; } });
      return execution;
    },
    request(path, mode = "cors", headers = {}, destination = "") {
      let response;
      const request = { url: new URL(path, origin).href, method: "GET", mode, headers: new Headers(headers), destination };
      handlers.get("fetch")({ request, respondWith(job) { response = job; } });
      return response;
    },
  };
}

test("offline install rejects a different shell generation or an incomplete asset set", async () => {
  const mismatched = createWorker("different");
  await assert.rejects(mismatched.fire("install"), /another engine_sim build/);
  assert.equal(mismatched.cachesByName.has(currentCache), false);
  const incomplete = createWorker(buildId, true);
  await assert.rejects(incomplete.fire("install"), /incomplete cache/);
  assert.equal(incomplete.cachesByName.has(currentCache), false);
  assert.equal(incomplete.cachesByName.has(oldCache), true);
});

test("offline activation preserves unrelated caches and serves its own shell and static assets", async () => {
  const worker = createWorker();
  await worker.fire("install");
  assert.equal(worker.claimed(), false);
  assert.equal(worker.cachesByName.has(oldCache), true);
  await worker.fire("activate");
  assert.deepEqual([...worker.cachesByName.keys()], ["unrelated", currentCache]);
  assert.equal(worker.claimed(), true);

  worker.disconnect();
  assert.match(await (await worker.request("/?track=run", "navigate")).text(), new RegExp(buildId));
  assert.equal(await (await worker.request(`${chunk}?dpl=deployment`)).text(), "simulator code");
  const bootstrap = await worker.request(`${chunk}?params=dependencies`, "cors", {}, "worker");
  assert.equal(bootstrap.url, "", "let the browser retain worker bootstrap parameters from its request URL");
  assert.equal(await bootstrap.text(), "simulator code");
  assert.equal(worker.request("/?_rsc=client", "cors"), undefined);
  assert.equal(worker.request(`https://other.example${chunk}`), undefined);
});

test("cached engine recording provides HTTP byte ranges for mobile media clients", async () => {
  const worker = createWorker();
  await worker.fire("install");
  worker.disconnect();
  const partial = await worker.request(audio, "cors", { Range: "bytes=1-3" });
  assert.equal(partial.status, 206);
  assert.equal(partial.headers.get("Content-Range"), "bytes 1-3/5");
  assert.deepEqual([...new Uint8Array(await partial.arrayBuffer())], [2, 3, 4]);
  const finalBytes = await worker.request(audio, "cors", { Range: "bytes=-2" });
  assert.equal(finalBytes.headers.get("Content-Range"), "bytes 3-4/5");
  const invalid = await worker.request(audio, "cors", { Range: "bytes=7-" });
  assert.equal(invalid.status, 416);
  assert.equal(invalid.headers.get("Content-Range"), "bytes */5");
});
