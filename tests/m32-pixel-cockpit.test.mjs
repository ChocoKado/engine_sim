import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { cars } from "../data/cars.ts";
import { enduranceCars } from "../data/endurance-cars.ts";
import { formulaOneCars } from "../data/formula-one.ts";
import { vehicles } from "../data/vehicles.ts";
import { resolvePixelVehicleSpec, resolvePixelViewport } from "../lib/pixel-art.ts";
import { applyTuningBuild, STOCK_TUNING_BUILD } from "../lib/vehicle-builds.ts";

test("pixel camera keeps both axles, wheels, and roadway in wide and portrait frames", () => {
  for (const [width, height] of [[1382, 226], [818, 84], [360, 112], [280, 155]]) {
    const view = resolvePixelViewport(width, height);
    assert.ok(Math.abs(view.width - view.height * width / height) < 1);
    assert.ok(view.left <= 68 && view.left + view.width >= 202);
    assert.ok(view.top <= 44 && view.top + view.height === 112);
  }
  assert.ok(resolvePixelViewport(818, 84).width > 320, "landscape continues the scenery past the default frame");
  assert.deepEqual(resolvePixelViewport(0, 0), { width: 320, height: 112, left: 0, top: 0 });
});

test("M32 removes Three.js dependency and maps all terrestrial vehicles to crisp 2D pixel specs", () => {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.equal(pkg.dependencies?.three, undefined, "three runtime dependency removed");
  assert.equal(pkg.devDependencies?.["@types/three"], undefined, "@types/three devDependency removed");

  const allTerrestrial = [...vehicles, ...cars, ...formulaOneCars, ...enduranceCars];
  assert.equal(allTerrestrial.length, 144);

  const seenArchetypes = new Set();
  for (const v of allTerrestrial) {
    const spec = resolvePixelVehicleSpec(v);
    seenArchetypes.add(spec.archetype);
    assert.match(spec.bodyHex, /^#[0-9a-f]{6}$/i);
    assert.match(spec.shadeHex, /^#[0-9a-f]{6}$/i);
    assert.match(spec.highlightHex, /^#[0-9a-f]{6}$/i);
    assert.match(spec.rimHex, /^#[0-9a-f]{6}$/i);
    assert.equal(spec.isBike, !v.kind);
  }

  for (const expected of [
    "modernBike",
    "classicBike",
    "gtrCoupe",
    "jdmAero",
    "rallySport",
    "porscheFastback",
    "muscleBlower",
    "wedgeHyper",
    "formula1",
    "enduranceProto",
  ]) {
    assert.ok(seenArchetypes.has(expected), `Expected pixel archetype ${expected} to be covered`);
  }
});

test("M32 pixel sprite reflects signature aero/engine traits and live workshop turbo intercooler upgrades", () => {
  const hellcat = cars.find((c) => c.id === "dodge-challenger-hellcat");
  assert.ok(hellcat);
  assert.equal(resolvePixelVehicleSpec(hellcat).hasBlowerScoop, true, "Hellcat renders chrome Roots blower scoop");

  const sti22b = cars.find((c) => c.id === "subaru-impreza-22b-sti");
  assert.ok(sti22b);
  const stiSpec = resolvePixelVehicleSpec(sti22b);
  assert.equal(stiSpec.hasHoodScoop, true, "22B-STi renders hood scoop");
  assert.equal(stiSpec.rimHex, "#eab308", "22B-STi wears iconic gold rally wheels");

  const carreraGt = cars.find((c) => c.id === "porsche-carrera-gt");
  assert.ok(carreraGt);
  assert.equal(resolvePixelVehicleSpec(carreraGt).isOpenTop, true, "Carrera GT renders open-top targa silhouette");

  const rb19 = formulaOneCars.find((c) => c.id === "red-bull-rb19");
  const mp44 = formulaOneCars.find((c) => c.id === "mclaren-mp4-4");
  assert.ok(rb19 && mp44);
  assert.equal(resolvePixelVehicleSpec(rb19).hasHalo, true, "2023 RB19 renders cockpit Halo");
  assert.equal(resolvePixelVehicleSpec(mp44).hasHalo, false, "1988 MP4/4 renders classic open cockpit");

  const gr86 = cars.find((c) => c.id === "toyota-gr86");
  assert.ok(gr86);
  assert.equal(resolvePixelVehicleSpec(gr86).hasFrontIntercooler, false, "Stock NA GR86 has no front-mount intercooler");

  const boostedGr86 = applyTuningBuild(gr86, { ...STOCK_TUNING_BUILD, forcedInductionTier: "goldTurbo" });
  assert.equal(
    resolvePixelVehicleSpec(boostedGr86).hasFrontIntercooler,
    true,
    "Installing Reddy T60E Gold Turbo adds visible front-mount intercooler to pixel sprite",
  );
});
