import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { copyFile, cp, mkdir, readdir, stat, writeFile } from "node:fs/promises";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const nextDirectory = join(root, ".next");
const buildId = randomUUID();
const result = spawnSync(process.execPath, [join(root, "node_modules", "next", "dist", "bin", "next"), "build", ...process.argv.slice(2)], {
  cwd: root,
  env: { ...process.env, NEXT_PUBLIC_ENGINE_SIM_BUILD_ID: buildId },
  stdio: "inherit",
});
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);

const staticRoot = join(nextDirectory, "static");
const offlineDirectory = join("engine-sim-offline", buildId);
const publicAssets = ["engine-sound-processor.js", "aerospace-sound-processor.js", "recordings/supra-dyno-496171.wav"];

const chunks = (await readdir(staticRoot, { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile() && !entry.name.endsWith(".map"))
  .map((entry) => relative(staticRoot, join(entry.parentPath, entry.name)))
  .filter((file) => !file.startsWith(`engine-sim-offline${sep}`));
if (!chunks.some((file) => file.endsWith(".js"))) throw new Error("No client chunks found for offline use");

for (const asset of publicAssets) {
  const destination = join(staticRoot, offlineDirectory, asset);
  await mkdir(dirname(destination), { recursive: true });
  await copyFile(join(root, "public", asset), destination);
}

const urls = [...chunks, ...publicAssets.map((asset) => join(offlineDirectory, asset))]
  .map((file) => `/_next/static/${file.split(sep).map(encodeURIComponent).join("/")}`)
  .sort();
const generatedDirectory = join(staticRoot, offlineDirectory);
await writeFile(join(generatedDirectory, "precache.js"), `self.engineSimPrecache = ${JSON.stringify(urls)};\n`);

// An active Vercel Next adapter assembles its own static output inside the build.
const adapterOutput = join(nextDirectory, "output");
const adapterConfig = await stat(join(adapterOutput, "config.json"), { throwIfNoEntry: false });
if (adapterConfig?.isFile()) {
  await cp(generatedDirectory, join(adapterOutput, "static", "_next", "static", offlineDirectory), { recursive: true });
}

console.log(`Offline cache prepared for ${urls.length} production assets.`);
