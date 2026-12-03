import * as THREE from "three";
import type { Vehicle } from "../data/vehicles";
import type { SimulationState } from "../lib/simulation";

export type VehicleShellMode = "xray" | "solid" | "engine";
export type CameraViewMode = "orbit" | "pov" | "chase" | "flyby";

type ChassisArchetype =
  | "modernBike"
  | "classicBike"
  | "formula1"
  | "groupC"
  | "hypercarProto"
  | "porscheFastback"
  | "gtrCoupe"
  | "jdmStreamline"
  | "muscleCoupe"
  | "wedgeSupercar";

const MID_ENGINE_CAR_IDS = new Set([
  "porsche-carrera-gt",
  "porsche-911-gt3",
  "porsche-911-gt3-rs",
  "porsche-911-turbo-s",
  "porsche-718-cayman-gt4-rs",
  "porsche-911-gt3-r",
  "honda-nsx-na1",
  "audi-r8-v10-performance",
  "lamborghini-huracan-sto",
  "lamborghini-aventador-svj",
  "ferrari-458-italia",
  "ferrari-f8-tributo",
  "mclaren-720s",
  "bugatti-chiron",
]);

const CLASSIC_90S_BIKE_IDS = new Set([
  "honda-nsr250r-mc28",
  "yamaha-tzr250r-3xv",
  "aprilia-rs250",
  "honda-cbr250rr-mc22",
  "honda-vfr750r-rc30",
  "honda-cbr900rr-sc28",
  "kawasaki-zx-7r",
  "suzuki-gsx-r750-1985",
  "ducati-916",
  "yamaha-yzf-r1-1998",
]);

const MODERN_HALO_F1_IDS = new Set([
  "mercedes-amg-f1-w11",
  "red-bull-rb19",
  "ferrari-sf-24",
  "ferrari-sf-26",
  "mclaren-mcl38",
]);

function resolveArchetype(vehicle: Vehicle): ChassisArchetype {
  if (!vehicle.kind) {
    return CLASSIC_90S_BIKE_IDS.has(vehicle.id) ? "classicBike" : "modernBike";
  }
  if (vehicle.kind === "formula1") return "formula1";
  if (vehicle.kind === "endurance") {
    if (vehicle.id === "mazda-787b") return "groupC";
    if (vehicle.id === "porsche-911-gt3-r") return "porscheFastback";
    if (vehicle.id === "bmw-m4-gt3") return "jdmStreamline";
    return "hypercarProto";
  }
  if (vehicle.brand === "Porsche") return "porscheFastback";
  if (vehicle.id.includes("gtr") || vehicle.id.includes("gt-r")) return "gtrCoupe";
  if (vehicle.brand === "Dodge" || vehicle.id.includes("mustang")) return "muscleCoupe";
  if (MID_ENGINE_CAR_IDS.has(vehicle.id) && vehicle.id !== "honda-nsx-na1") return "wedgeSupercar";
  return "jdmStreamline";
}

function brandBodyColor(vehicle: Vehicle): number {
  const id = vehicle.id;
  if (id === "kawasaki-h2" || id === "kawasaki-h2r") return 0x242d36;
  if (id === "mazda-787b") return 0xe85d1a;
  if (id === "dodge-challenger-hellcat") return 0xa8182e;
  if (id === "mercedes-amg-f1-w11") return 0x1a2229;
  if (id === "red-bull-rb19") return 0x162448;
  if (id === "mclaren-mcl38" || id === "mclaren-720s") return 0xef6c18;
  if (id === "renault-r25") return 0x2276d8;
  if (id === "brawn-gp-bgp-001") return 0xeef4f6;
  if (id === "ducati-panigale-v4-lamborghini" || vehicle.brand === "Lamborghini") return 0x4cc427;

  switch (vehicle.brand) {
    case "Yamaha": return id.includes("tzr") || id.includes("1998") ? 0xd9252d : 0x1650c4;
    case "Kawasaki": return 0x39b54a;
    case "Honda": return 0xd8222a;
    case "Ducati": return 0xd81b24;
    case "Aprilia": return 0x20242d;
    case "Triumph": return 0x1f252d;
    case "Suzuki": return id.includes("hayabusa") ? 0xb86b28 : 0x1c68d1;
    case "BMW": return 0xdce6f2;
    case "Ferrari": return 0xd41920;
    case "McLaren": return 0xe0321d;
    case "Williams": return 0x1d57c8;
    case "Porsche": return id.includes("gt3-rs") ? 0xd8dce2 : 0xb8c3ce;
    case "Nissan": return id.includes("r34") ? 0x1c54bd : 0xc6cfd8;
    case "Subaru": return 0x1252c4;
    case "Bugatti": return 0x16459b;
    case "Toyota": return id.includes("a80") ? 0xd6242b : 0xe5ebf2;
    case "Mazda": return 0xc92228;
    case "Lexus": return 0xeef2f7;
    case "Ford": return 0x1d4fb8;
    case "Audi": return 0x7c8894;
    default: return 0x4b77a8;
  }
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-6, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

interface LoftStation {
  x: number;
  /** Ring of `(y, z)` points ordered counter-clockwise around `+X`: bottom-center -> `+Z` right -> top-center -> `-Z` left. */
  ring: readonly [number, number][];
}

/**
 * Builds a smooth 3D lofted surface BufferGeometry from cross-section stations along X,
 * sealing front & rear caps and computing smooth vertex normals for realistic automotive shading.
 */
function buildLoftGeometry(stations: readonly LoftStation[], capEnds = true): THREE.BufferGeometry {
  const stationCount = stations.length;
  const ringSize = stations[0].ring.length;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let s = 0; s < stationCount; s += 1) {
    const { x, ring } = stations[s];
    for (let r = 0; r < ringSize; r += 1) {
      positions.push(x, ring[r][0], ring[r][1]);
    }
  }

  for (let s = 0; s < stationCount - 1; s += 1) {
    const rowA = s * ringSize;
    const rowB = (s + 1) * ringSize;
    for (let r = 0; r < ringSize; r += 1) {
      const nextR = (r + 1) % ringSize;
      const a0 = rowA + r;
      const a1 = rowA + nextR;
      const b0 = rowB + r;
      const b1 = rowB + nextR;
      indices.push(a0, b0, b1, a0, b1, a1);
    }
  }

  if (capEnds && stationCount >= 2) {
    const addCap = (stationIdx: number, reverse: boolean) => {
      const { x, ring } = stations[stationIdx];
      let cy = 0;
      let cz = 0;
      for (const [y, z] of ring) {
        cy += y;
        cz += z;
      }
      const centerIndex = positions.length / 3;
      positions.push(x, cy / ring.length, cz / ring.length);
      const base = stationIdx * ringSize;
      for (let r = 0; r < ringSize; r += 1) {
        const nextR = (r + 1) % ringSize;
        if (reverse) indices.push(centerIndex, base + nextR, base + r);
        else indices.push(centerIndex, base + r, base + nextR);
      }
    };
    addCap(0, true);
    addCap(stationCount - 1, false);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Creates a bilateral symmetric cross-section ring from half-profile `(y, z >= 0)` points (bottom -> top). */
function symmetricRing(halfPoints: readonly [number, number][]): [number, number][] {
  const ring: [number, number][] = [];
  for (let i = 0; i < halfPoints.length; i += 1) {
    ring.push([halfPoints[i][0], halfPoints[i][1]]);
  }
  for (let i = halfPoints.length - 2; i >= 1; i -= 1) {
    ring.push([halfPoints[i][0], -halfPoints[i][1]]);
  }
  return ring;
}

function createRoadTexture(twoLaneDrag = false): THREE.CanvasTexture | null {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#161c22";
  ctx.fillRect(0, 0, 512, 256);

  let seed = 0x12345678;
  for (let i = 0; i < 2400; i += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const x = seed & 511;
    const y = (seed >>> 9) & 255;
    const shade = 25 + ((seed >>> 17) & 15);
    ctx.fillStyle = `rgb(${shade},${shade + 4},${shade + 8})`;
    ctx.fillRect(x, y, 2, 2);
  }

  for (let stripe = 0; stripe < 16; stripe += 1) {
    ctx.fillStyle = stripe % 2 === 0 ? "#c62828" : "#e5ebf0";
    ctx.fillRect(stripe * 32, 4, 32, 11);
    ctx.fillRect(stripe * 32, 241, 32, 11);
  }
  ctx.fillStyle = "rgba(232, 240, 248, 0.76)";
  ctx.fillRect(0, 19, 512, 4);
  ctx.fillRect(0, 233, 512, 4);

  ctx.fillStyle = twoLaneDrag ? "rgba(255, 255, 255, 0.85)" : "rgba(255, 204, 77, 0.78)";
  for (let dash = 0; dash < 8; dash += 1) {
    ctx.fillRect(dash * 64 + 10, 125, 36, 6);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.repeat.set(7, 1);
  return texture;
}

function createSmokeTexture(): THREE.CanvasTexture | null {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const gradient = ctx.createRadialGradient(32, 32, 3, 32, 32, 30);
  gradient.addColorStop(0, "rgba(255,255,255,0.74)");
  gradient.addColorStop(0.45, "rgba(232,242,255,0.34)");
  gradient.addColorStop(1, "rgba(205,222,255,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

interface SmokePuff {
  sprite: THREE.Sprite;
  material: THREE.SpriteMaterial;
  age: number;
  life: number;
  vx: number;
  vy: number;
  vz: number;
  baseScale: number;
}

export interface CameraRigPose {
  eye: THREE.Vector3;
  lookAt: THREE.Vector3;
  fov: number;
}

export function buildVehicleChassis(
  vehicle: Vehicle,
  engineBounds: THREE.Box3,
  options: { isOpponent?: boolean } = {},
) {
  const isOpponent = Boolean(options.isOpponent);
  const archetype = resolveArchetype(vehicle);
  const isBike = archetype === "modernBike" || archetype === "classicBike";

  const root = new THREE.Group();
  const vehicleMover = new THREE.Group();
  const wheeliePivot = new THREE.Group();
  const pitchGroup = new THREE.Group();
  const chassisStructural = new THREE.Group();
  const bodyShellGroup = new THREE.Group();
  const glassGroup = new THREE.Group();

  root.add(vehicleMover);
  vehicleMover.add(wheeliePivot);
  wheeliePivot.add(pitchGroup);
  pitchGroup.add(chassisStructural, bodyShellGroup, glassGroup);

  const engineSize = engineBounds.getSize(new THREE.Vector3());
  const engineCenter = engineBounds.getCenter(new THREE.Vector3());
  const unit = Math.max(0.85, Math.min(1.85, Math.max(engineSize.y, engineSize.z) * 0.72));

  const paintHex = brandBodyColor(vehicle);
  const shellMaterial = new THREE.MeshStandardMaterial({
    color: paintHex,
    metalness: 0.62,
    roughness: 0.20,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const accentColor = vehicle.id === "mazda-787b" ? 0x1e8f3d
    : vehicle.brand === "Aprilia" ? 0xe62930
    : vehicle.id.includes("h2") ? 0x1ebd64
    : vehicle.id === "brawn-gp-bgp-001" ? 0xc8eb14 : 0xdde7f0;
  const accentMaterial = new THREE.MeshStandardMaterial({
    color: accentColor,
    metalness: 0.52,
    roughness: 0.26,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const canopyMaterial = new THREE.MeshStandardMaterial({
    color: 0x7ec8ff,
    metalness: 0.82,
    roughness: 0.10,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const frameMetal = new THREE.MeshStandardMaterial({
    color: vehicle.id.includes("h2") ? 0x1ebd64 : vehicle.id === "ducati-916" ? 0xc82028 : 0x7b8e9f,
    metalness: 0.72,
    roughness: 0.28,
  });
  const darkCarbon = new THREE.MeshStandardMaterial({ color: 0x1b2128, metalness: 0.40, roughness: 0.48, side: THREE.DoubleSide });
  const tireRubber = new THREE.MeshStandardMaterial({ color: 0x161a1e, metalness: 0.08, roughness: 0.82 });
  const alloyWheel = new THREE.MeshStandardMaterial({
    color: vehicle.brand === "Yamaha" && !vehicle.id.includes("tzr") ? 0x1d58c8
      : /gt3-rs|subaru|sti|rc30|916/i.test(vehicle.id) ? 0xd4af37 : 0xc2cfd9,
    metalness: 0.78,
    roughness: 0.22,
  });
  const forkGold = new THREE.MeshStandardMaterial({ color: 0xd9a738, metalness: 0.82, roughness: 0.18 });
  const chromeTube = new THREE.MeshStandardMaterial({ color: 0xe3ecf2, metalness: 0.90, roughness: 0.12 });
  const goldChainMat = new THREE.MeshStandardMaterial({ color: 0xcfa23e, metalness: 0.76, roughness: 0.28 });
  const headlightGlow = new THREE.MeshBasicMaterial({ color: 0xf0f8ff, toneMapped: false });
  const amberGlow = new THREE.MeshBasicMaterial({ color: 0xffb833, toneMapped: false });
  const taillightGlow = new THREE.MeshBasicMaterial({ color: 0xff2226, toneMapped: false });
  const dashScreenGlow = new THREE.MeshBasicMaterial({ color: 0x38bdf8, toneMapped: false });
  const frontDiscMat = new THREE.MeshStandardMaterial({
    color: 0x828e98, metalness: 0.76, roughness: 0.30, emissive: 0xff4512, emissiveIntensity: 0,
  });
  const rearDiscMat = new THREE.MeshStandardMaterial({
    color: 0x828e98, metalness: 0.76, roughness: 0.30, emissive: 0xff4512, emissiveIntensity: 0,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: vehicle.brand === "Porsche" && vehicle.id.includes("carrera-gt") ? 0xf2c21a : 0xd92626,
    metalness: 0.58,
    roughness: 0.30,
  });

  const extraMaterials: THREE.Material[] = [
    shellMaterial, accentMaterial, canopyMaterial, frameMetal, darkCarbon, tireRubber, alloyWheel,
    forkGold, chromeTube, goldChainMat, headlightGlow, amberGlow, taillightGlow, dashScreenGlow,
    frontDiscMat, rearDiscMat, caliperMat,
  ];

  const frontSpinners: THREE.Group[] = [];
  const rearSpinners: THREE.Group[] = [];

  const addDetailedWheel = (
    x: number,
    y: number,
    z: number,
    tireRadius: number,
    tireWidth: number,
    isFront: boolean,
    dualDisc = false,
  ) => {
    const carrier = new THREE.Group();
    carrier.position.set(x, y, z);
    chassisStructural.add(carrier);

    const spinner = new THREE.Group();
    carrier.add(spinner);
    if (isFront) frontSpinners.push(spinner);
    else rearSpinners.push(spinner);

    // Sculpted tire profile (rounded radial crown for bikes, wide flat shoulder slick/performance profile for cars).
    const profilePoints: THREE.Vector2[] = [];
    const rimR = tireRadius * (archetype === "formula1" ? 0.54 : 0.66);
    const halfW = tireWidth * 0.5;
    const segments = 12;
    for (let i = 0; i <= segments; i += 1) {
      const u = (i / segments) * 2 - 1; // -1 .. +1 across tire width
      const crownDrop = isBike ? 0.24 * u * u : 0.06 * u ** 4;
      const r = tireRadius * (1 - crownDrop);
      profilePoints.push(new THREE.Vector2(r, u * halfW));
    }
    profilePoints.push(new THREE.Vector2(rimR, halfW * 0.88));
    profilePoints.push(new THREE.Vector2(rimR, -halfW * 0.88));
    profilePoints.push(profilePoints[0].clone());

    const tireGeom = new THREE.LatheGeometry(profilePoints, 32);
    tireGeom.rotateX(Math.PI / 2);
    spinner.add(new THREE.Mesh(tireGeom, tireRubber));

    // Deep-dish concave 10-spoke (5 twin-Y) motorsport alloy wheel + center lock / lug hub.
    const rimBarrel = new THREE.Mesh(new THREE.CylinderGeometry(rimR, rimR * 0.96, tireWidth * 0.80, 28, 1, true), alloyWheel);
    rimBarrel.rotation.x = Math.PI / 2;
    spinner.add(rimBarrel);
    const hubDepth = z === 0 ? 0 : Math.sign(z) * tireWidth * 0.08;
    const centerHub = new THREE.Mesh(new THREE.CylinderGeometry(rimR * 0.24, rimR * 0.28, tireWidth * 0.42, 18), alloyWheel);
    centerHub.rotation.x = Math.PI / 2;
    centerHub.position.z = -hubDepth;
    spinner.add(centerHub);

    for (let s = 0; s < 5; s += 1) {
      const baseAngle = (s * 2 * Math.PI) / 5;
      for (const splay of [-0.14, 0.14]) {
        const angle = baseAngle + splay;
        const spoke = new THREE.Mesh(
          new THREE.BoxGeometry(rimR * 0.84, rimR * 0.052, tireWidth * 0.09),
          alloyWheel,
        );
        spoke.position.set(
          Math.cos(angle) * rimR * 0.48,
          Math.sin(angle) * rimR * 0.48,
          z === 0 ? 0 : Math.sign(z) * tireWidth * 0.18,
        );
        spoke.rotation.z = angle + splay * 0.55;
        spinner.add(spoke);
      }
    }

    // Slotted brake rotor(s) + radial multi-piston brake caliper.
    const discMat = isFront ? frontDiscMat : rearDiscMat;
    const discR = rimR * (isFront ? 0.82 : 0.72);
    const discOffsets = dualDisc ? [-tireWidth * 0.42, tireWidth * 0.42] : [z >= 0 ? -tireWidth * 0.18 : tireWidth * 0.18];
    for (const dz of discOffsets) {
      const rotor = new THREE.Mesh(new THREE.CylinderGeometry(discR, discR, unit * 0.024, 28), discMat);
      rotor.rotation.x = Math.PI / 2;
      rotor.position.z = dz;
      spinner.add(rotor);
      const carrierBell = new THREE.Mesh(new THREE.CylinderGeometry(discR * 0.54, discR * 0.54, unit * 0.032, 18), darkCarbon);
      carrierBell.rotation.x = Math.PI / 2;
      carrierBell.position.z = dz;
      spinner.add(carrierBell);

      const caliper = new THREE.Mesh(new THREE.BoxGeometry(discR * 0.36, discR * 0.56, unit * 0.10), caliperMat);
      caliper.position.set(isFront ? discR * 0.66 : -discR * 0.66, discR * 0.28, dz);
      caliper.rotation.z = isFront ? -0.35 : 0.35;
      carrier.add(caliper);
    }
  };

  let groundY = engineBounds.min.y - unit * 0.52;
  let frontX = -unit * 1.9;
  let rearX = unit * 1.85;
  let smokeOrigin = new THREE.Vector3(engineBounds.max.x + unit * 0.12, engineCenter.y - unit * 0.1, 0);
  let rearContactPatch = new THREE.Vector3(unit * 1.4, groundY, 0);
  const povEyeLocal = new THREE.Vector3(0, unit * 1.5, 0);
  const povLookLocal = new THREE.Vector3(-unit * 8, unit * 1.1, 0);
  const chaseEyeLocal = new THREE.Vector3(unit * 5.2, unit * 1.8, 0);
  let rainLamp: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial> | undefined;

  function addRainLamp(x: number, y: number) {
    const material = new THREE.MeshBasicMaterial({ color: 0x471015, toneMapped: false });
    rainLamp = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.07, unit * 0.12, unit * 0.10), material);
    rainLamp.position.set(x, y, 0);
    bodyShellGroup.add(rainLamp);
  }

  if (isBike) {
    const isClassic = archetype === "classicBike";
    const wheelR = unit * 0.82;
    groundY = Math.min(engineBounds.min.y - unit * 0.34, engineCenter.y - wheelR * 1.12);
    const axleY = groundY + wheelR;
    frontX = engineCenter.x - unit * 1.92;
    rearX = Math.max(engineCenter.x + unit * 1.84, engineBounds.max.x + unit * 0.26);
    rearContactPatch = new THREE.Vector3(rearX, groundY + unit * 0.04, 0);
    smokeOrigin = new THREE.Vector3(engineBounds.max.x + unit * 0.08, engineCenter.y - unit * 0.14, unit * 0.14);

    addDetailedWheel(frontX, axleY, 0, wheelR, unit * 0.34, true, true);
    addDetailedWheel(rearX, axleY, 0, wheelR * 1.03, unit * 0.50, false, false);

    // Curved front radiator + cooling fan right behind the front wheel.
    const radX = engineBounds.min.x - unit * 0.22;
    const radiator = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.10, unit * 0.72, unit * 0.76), darkCarbon);
    radiator.position.set(radX, engineCenter.y - unit * 0.06, 0);
    radiator.rotation.z = -0.26;
    chassisStructural.add(radiator);

    // Inverted USD Front Forks, Triple Clamps, Clip-ons, Grips, Mirrors & Backlit Dash.
    const headX = frontX + unit * 0.58;
    const headY = axleY + unit * 1.26;
    povEyeLocal.set(headX + unit * 0.74, headY + unit * 0.62, 0);
    povLookLocal.set(frontX - unit * 7.5, axleY + unit * 0.92, 0);
    chaseEyeLocal.set(rearX + unit * 3.85, axleY + unit * 1.72, 0);

    const tripleClamp = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.18, unit * 0.06, unit * 0.54), frameMetal);
    tripleClamp.position.set(headX, headY, 0);
    chassisStructural.add(tripleClamp);

    const dashScreen = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.05, unit * 0.14, unit * 0.24), dashScreenGlow);
    dashScreen.position.set(headX - unit * 0.14, headY + unit * 0.11, 0);
    dashScreen.rotation.z = 0.45;
    chassisStructural.add(dashScreen);

    for (const side of [-1, 1]) {
      const z = side * unit * 0.23;
      const forkVec = new THREE.Vector3(headX - frontX, headY - axleY, 0);
      const forkLen = forkVec.length();
      const upperFork = new THREE.Mesh(new THREE.CylinderGeometry(unit * 0.058, unit * 0.052, forkLen * 0.58, 14), forkGold);
      upperFork.position.set(frontX + forkVec.x * 0.70, axleY + forkVec.y * 0.70, z);
      upperFork.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), forkVec.clone().normalize());
      chassisStructural.add(upperFork);

      const lowerFork = new THREE.Mesh(new THREE.CylinderGeometry(unit * 0.043, unit * 0.043, forkLen * 0.52, 14), chromeTube);
      lowerFork.position.set(frontX + forkVec.x * 0.26, axleY + forkVec.y * 0.26, z);
      lowerFork.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), forkVec.clone().normalize());
      chassisStructural.add(lowerFork);

      // Clip-on handlebar + rubber grip + lever.
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(unit * 0.028, unit * 0.028, unit * 0.42, 10), darkCarbon);
      bar.position.set(headX + unit * 0.06, headY + unit * 0.02, side * unit * 0.39);
      bar.rotation.x = Math.PI / 2;
      bar.rotation.z = side * 0.18;
      chassisStructural.add(bar);

      // Sculpted aluminum twin-spar frame + subframe + gull-wing swingarm + footpegs.
      const sparCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(headX, headY - unit * 0.06, side * unit * 0.18),
        new THREE.Vector3(engineCenter.x - unit * 0.22, engineBounds.max.y - unit * 0.04, side * Math.max(unit * 0.35, engineSize.z * 0.52)),
        new THREE.Vector3(engineCenter.x + unit * 0.68, axleY + unit * 0.14, side * unit * 0.26),
      ]);
      chassisStructural.add(new THREE.Mesh(new THREE.TubeGeometry(sparCurve, 18, unit * 0.068, 10), frameMetal));

      const swingLen = rearX - (engineCenter.x + unit * 0.65);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(swingLen, unit * 0.14, unit * 0.065), frameMetal);
      arm.position.set(engineCenter.x + unit * 0.65 + swingLen * 0.5, axleY + unit * 0.04, side * unit * 0.29);
      arm.rotation.z = -0.05;
      chassisStructural.add(arm);

      const footpeg = new THREE.Mesh(new THREE.CylinderGeometry(unit * 0.022, unit * 0.022, unit * 0.16, 8), alloyWheel);
      footpeg.rotation.x = Math.PI / 2;
      footpeg.position.set(engineCenter.x + unit * 0.72, axleY - unit * 0.06, side * unit * 0.40);
      chassisStructural.add(footpeg);
    }

    // Coilover Rear Monoshock + Gold Drive Chain & Rear Toothed Sprocket.
    const shock = new THREE.Mesh(new THREE.CylinderGeometry(unit * 0.075, unit * 0.075, unit * 0.52, 12), caliperMat);
    shock.position.set(engineCenter.x + unit * 0.78, axleY + unit * 0.34, 0);
    shock.rotation.z = 0.48;
    chassisStructural.add(shock);

    const rearSprocket = new THREE.Mesh(new THREE.TorusGeometry(wheelR * 0.35, unit * 0.024, 8, 24), goldChainMat);
    rearSprocket.position.set(rearX, axleY, -unit * 0.28);
    chassisStructural.add(rearSprocket);
    const chainSpan = rearX - (engineCenter.x + unit * 0.42);
    for (const chainY of [axleY + wheelR * 0.24, axleY - wheelR * 0.20]) {
      const chainRun = new THREE.Mesh(new THREE.BoxGeometry(chainSpan, unit * 0.026, unit * 0.028), goldChainMat);
      chainRun.position.set(engineCenter.x + unit * 0.42 + chainSpan * 0.5, chainY, -unit * 0.28);
      chainRun.rotation.z = chainY > axleY ? 0.08 : -0.06;
      chassisStructural.add(chainRun);
    }

    // 3D Lofted Aerodynamic Front Nose Cone + Side Fairing Cowling (tapered V-nose, curved cheek fairings, open engine window).
    const noseTipX = frontX - unit * (isClassic ? 0.46 : 0.58);
    const fairingHalfW = Math.max(unit * 0.42, engineSize.z * 0.56);
    const noseStations: LoftStation[] = [];
    const fairingSteps = 14;
    for (let i = 0; i <= fairingSteps; i += 1) {
      const t = i / fairingSteps; // 0 at V-nose tip -> 1 at mid-engine bellypan trailing edge
      const x = noseTipX + t * (engineCenter.x + unit * 0.42 - noseTipX);
      const wScale = t < 0.38 ? Math.sin((t / 0.38) * (Math.PI * 0.5)) ** 0.75 : 1 - 0.14 * ((t - 0.38) / 0.62);
      const zMax = Math.max(unit * 0.04, fairingHalfW * wScale);
      const topY = t < 0.45
        ? axleY + unit * (0.72 + 0.70 * smoothstep(0, 0.45, t))
        : axleY + unit * (1.42 - 0.82 * smoothstep(0.45, 1.0, t));
      const botY = t < 0.28
        ? axleY + unit * (0.66 - 0.72 * smoothstep(0, 0.28, t))
        : groundY + unit * (0.20 + 0.04 * t);
      const midY = (topY + botY) * 0.54;
      noseStations.push({
        x,
        ring: symmetricRing([
          [botY, 0],
          [botY + unit * 0.06, zMax * 0.76],
          [midY, zMax],
          [topY - unit * 0.06, zMax * (t < 0.45 ? 0.72 : 0.88)],
          [topY, 0],
        ]),
      });
    }
    bodyShellGroup.add(new THREE.Mesh(buildLoftGeometry(noseStations), shellMaterial));

    // 3D Lofted Sculpted Fuel Tank (with knee recesses) -> Rider Seat -> Aerodynamic Tail Cowl!
    const tankStart = headX + unit * 0.16;
    const tailEnd = rearX + unit * (isClassic ? 0.46 : 0.54);
    const tankPeakY = Math.max(headY + unit * 0.28, engineBounds.max.y + unit * 0.28);
    const tankStations: LoftStation[] = [];
    const tailSteps = 16;
    for (let i = 0; i <= tailSteps; i += 1) {
      const t = i / tailSteps;
      const x = tankStart + t * (tailEnd - tankStart);
      let topY: number;
      let botY: number;
      let halfW: number;
      if (t < 0.36) {
        // Fuel tank dome with rider knee pinch at t ~ 0.28..0.36.
        const u = t / 0.36;
        topY = headY + unit * 0.08 + (tankPeakY - (headY + unit * 0.08)) * Math.sin(u * Math.PI * 0.82);
        botY = engineBounds.max.y - unit * 0.10;
        halfW = unit * (0.18 + 0.22 * Math.sin(u * Math.PI * 0.75));
      } else if (t < 0.62) {
        // Deep sculpted rider saddle.
        topY = axleY + unit * 0.82;
        botY = axleY + unit * 0.52;
        halfW = unit * 0.23;
      } else {
        // Upswept supersport tail cowl (boxier GP hump on 90s classics, razor-sharp pointed tail on modern bikes).
        const u = (t - 0.62) / 0.38;
        topY = axleY + unit * (isClassic ? 0.96 + 0.16 * Math.sin(u * Math.PI) : 0.88 + 0.34 * u);
        botY = axleY + unit * (0.58 + 0.48 * u);
        halfW = unit * (isClassic ? 0.28 * (1 - 0.45 * u * u) : 0.24 * (1 - 0.78 * u));
      }
      const w = Math.max(unit * 0.035, halfW);
      tankStations.push({
        x,
        ring: symmetricRing([
          [botY, 0],
          [botY + (topY - botY) * 0.32, w * 0.86],
          [botY + (topY - botY) * 0.72, w],
          [topY, w * 0.45],
          [topY + unit * 0.015, 0],
        ]),
      });
    }
    bodyShellGroup.add(new THREE.Mesh(buildLoftGeometry(tankStations), shellMaterial));

    // Curved Front Fender wrapping over front tire.
    const fenderStations: LoftStation[] = [];
    for (let i = 0; i <= 8; i += 1) {
      const ang = -0.62 + (i / 8) * 1.18;
      const fx = frontX + Math.sin(ang) * (wheelR + unit * 0.055);
      const fy = axleY + Math.cos(ang) * (wheelR + unit * 0.055);
      fenderStations.push({
        x: fx,
        ring: symmetricRing([
          [fy - unit * 0.08, unit * 0.20],
          [fy, unit * 0.19],
          [fy + unit * 0.025, 0],
        ]),
      });
    }
    bodyShellGroup.add(new THREE.Mesh(buildLoftGeometry(fenderStations), accentMaterial));

    // Double-bubble curved windscreen loft + fairing mirrors.
    const screenStations: LoftStation[] = [];
    for (let i = 0; i <= 8; i += 1) {
      const u = i / 8;
      const sx = noseTipX + unit * 0.32 + u * (headX + unit * 0.28 - (noseTipX + unit * 0.32));
      const sy = axleY + unit * (1.16 + 0.56 * Math.sin(u * Math.PI * 0.66));
      const sw = unit * (0.08 + 0.20 * Math.sin(u * Math.PI * 0.82));
      screenStations.push({
        x: sx,
        ring: symmetricRing([
          [sy - unit * 0.03, sw],
          [sy + unit * 0.05 * Math.cos(u * 0.6), sw * 0.55],
          [sy + unit * 0.08, 0],
        ]),
      });
    }
    glassGroup.add(new THREE.Mesh(buildLoftGeometry(screenStations), canopyMaterial));

    // Era-specific Headlights (Dual Round 90s Endurance Lamps vs Modern Aggressive squinting LED DRL + Winglets).
    for (const side of [-1, 1]) {
      if (isClassic) {
        const roundLamp = new THREE.Mesh(new THREE.CylinderGeometry(unit * 0.115, unit * 0.115, unit * 0.07, 18), headlightGlow);
        roundLamp.rotation.z = Math.PI / 2;
        roundLamp.position.set(noseTipX + unit * 0.07, axleY + unit * 0.84, side * unit * 0.16);
        bodyShellGroup.add(roundLamp);
      } else {
        const drl = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.18, unit * 0.048, unit * 0.18), headlightGlow);
        drl.position.set(noseTipX + unit * 0.14, axleY + unit * 0.80, side * unit * 0.21);
        drl.rotation.set(side * 0.22, side * -0.28, -0.34);
        bodyShellGroup.add(drl);

        // MotoGP Biplane Downforce Winglet.
        const wingUpper = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.36, unit * 0.022, unit * 0.24), accentMaterial);
        wingUpper.position.set(frontX + unit * 0.04, axleY + unit * 0.88, side * (fairingHalfW + unit * 0.10));
        wingUpper.rotation.x = side * -0.24;
        bodyShellGroup.add(wingUpper);
        const wingEnd = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.32, unit * 0.12, unit * 0.022), darkCarbon);
        wingEnd.position.set(frontX + unit * 0.05, axleY + unit * 0.83, side * (fairingHalfW + unit * 0.21));
        bodyShellGroup.add(wingEnd);
      }

      // Aerodynamic Stalk Mirrors.
      const stalk = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.04, unit * 0.18, unit * 0.22), darkCarbon);
      stalk.position.set(frontX + unit * 0.28, axleY + unit * 1.38, side * unit * 0.34);
      stalk.rotation.x = side * -0.55;
      bodyShellGroup.add(stalk);
    }

    const tailLight = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.07, unit * 0.065, unit * 0.22), taillightGlow);
    tailLight.position.set(tailEnd - unit * 0.03, axleY + unit * (isClassic ? 0.96 : 1.15), 0);
    bodyShellGroup.add(tailLight);
  } else if (archetype === "formula1") {
    const isClassicF1 = !MODERN_HALO_F1_IDS.has(vehicle.id);
    const wheelR = unit * 0.78;
    groundY = Math.min(engineBounds.min.y - unit * 0.22, engineCenter.y - wheelR * 0.92);
    const axleY = groundY + wheelR;
    rearX = Math.max(engineCenter.x + unit * 0.88, engineBounds.max.x - unit * 0.08);
    frontX = engineCenter.x - unit * (isClassicF1 ? 3.25 : 3.68);
    const trackHalfZ = Math.max(unit * 1.54, engineSize.z * 0.96);
    rearContactPatch = new THREE.Vector3(rearX, groundY + unit * 0.05, 0);
    smokeOrigin = new THREE.Vector3(engineBounds.max.x + unit * 0.12, axleY + unit * 0.15, 0);

    povEyeLocal.set(engineCenter.x - unit * 1.18, axleY + unit * 0.88, 0);
    povLookLocal.set(frontX - unit * 8.0, axleY + unit * 0.42, 0);
    chaseEyeLocal.set(rearX + unit * 4.4, axleY + unit * 1.85, 0);

    for (const side of [-1, 1]) {
      addDetailedWheel(frontX, axleY, side * trackHalfZ, wheelR * 0.96, unit * 0.56, true, false);
      addDetailedWheel(rearX, axleY, side * (trackHalfZ * 1.04), wheelR * 1.04, unit * 0.74, false, false);

      for (const wx of [frontX, rearX]) {
        for (const wishY of [axleY + unit * 0.16, axleY - unit * 0.12]) {
          const arm = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.42, unit * 0.028, trackHalfZ * 0.82), darkCarbon);
          arm.position.set(wx, wishY, side * trackHalfZ * 0.54);
          chassisStructural.add(arm);
        }
      }
    }

    // Venturi Carbon Floor + Rear Diffuser Strakes.
    const floorLen = rearX - frontX + unit * 1.45;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(floorLen, unit * 0.05, trackHalfZ * 1.62), darkCarbon);
    floor.position.set((frontX + rearX) * 0.5 + unit * 0.12, groundY + unit * 0.14, 0);
    chassisStructural.add(floor);

    // 3D Lofted Needle Nosecone -> Monocoque Tub -> Coke-Bottle Sidepods -> Roll-Hoop Airbox Engine Cover!
    const noseTipX = frontX - unit * 1.18;
    const tailTipX = rearX + unit * 0.48;
    const f1Stations: LoftStation[] = [];
    const steps = 26;
    for (let i = 0; i <= steps; i += 1) {
      const u = i / steps;
      const x = noseTipX + u * (tailTipX - noseTipX);
      // Sidepod bulge spans u = 0.42 .. 0.86 with coke-bottle inward taper toward rear axle.
      const podEnv = smoothstep(0.38, 0.48, u) * (1 - 0.58 * smoothstep(0.70, 0.96, u)) * (u < 0.96 ? 1 : 0);
      const tubHalfW = unit * (0.10 + 0.30 * smoothstep(0, 0.32, u)) * (1 - 0.55 * smoothstep(0.82, 1.0, u));
      const outerHalfW = Math.max(tubHalfW, tubHalfW + podEnv * trackHalfZ * 0.52);
      const airboxPeak = Math.max(axleY + unit * 1.15, engineBounds.max.y + unit * 0.26);
      const topY = u < 0.38
        ? groundY + unit * 0.28 + (axleY + unit * 0.46 - (groundY + unit * 0.28)) * smoothstep(0, 0.38, u)
        : u < 0.56
          ? axleY + unit * 0.44 // Open cockpit rim dip!
          : axleY + unit * 0.48 + (airboxPeak - (axleY + unit * 0.48)) * Math.sin(((u - 0.56) / 0.44) * Math.PI * 0.82);
      const botY = groundY + unit * (u < 0.35 ? 0.24 - 0.06 * u : 0.17);
      const podShoulderY = axleY + unit * 0.38;

      f1Stations.push({
        x,
        ring: symmetricRing([
          [botY, 0],
          [botY + unit * 0.05, outerHalfW * (isClassicF1 ? 0.96 : 0.76)], // Undercut sidepod floor!
          [podShoulderY, outerHalfW],
          [Math.min(topY, podShoulderY + unit * 0.16), tubHalfW * 1.05],
          [topY, tubHalfW * 0.38],
          [topY + unit * 0.01, 0],
        ]),
      });
    }
    bodyShellGroup.add(new THREE.Mesh(buildLoftGeometry(f1Stations), shellMaterial));

    // Cockpit Driver Helmet + F1 Rectangular Steering Wheel!
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(unit * 0.19, 18, 14), accentMaterial);
    helmet.position.set(engineCenter.x - unit * 1.12, axleY + unit * 0.66, 0);
    chassisStructural.add(helmet);
    const visor = new THREE.Mesh(new THREE.CylinderGeometry(unit * 0.195, unit * 0.195, unit * 0.09, 16, 1, false, Math.PI * 0.15, Math.PI * 0.7), darkCarbon);
    visor.rotation.y = Math.PI / 2;
    visor.position.copy(helmet.position).add(new THREE.Vector3(-unit * 0.02, unit * 0.02, 0));
    chassisStructural.add(visor);
    const f1Wheel = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.04, unit * 0.16, unit * 0.28), darkCarbon);
    f1Wheel.position.set(engineCenter.x - unit * 1.46, axleY + unit * 0.56, 0);
    f1Wheel.rotation.z = -0.25;
    chassisStructural.add(f1Wheel);

    // Swept Multi-Element Front Wing + Curved Endplates + High Rear Wing + Rain Light.
    for (const tier of [0, 1]) {
      const fw = new THREE.Mesh(
        new THREE.BoxGeometry(unit * (0.34 - tier * 0.08), unit * 0.038, trackHalfZ * 2.14),
        tier === 0 ? shellMaterial : accentMaterial,
      );
      fw.position.set(noseTipX + unit * (0.20 + tier * 0.18), groundY + unit * (0.16 + tier * 0.07), 0);
      fw.rotation.z = 0.08 + tier * 0.09;
      bodyShellGroup.add(fw);
    }
    const rearWingX = rearX + unit * 0.60;
    const rwMain = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.44, unit * 0.05, trackHalfZ * 1.54), accentMaterial);
    rwMain.position.set(rearWingX, axleY + unit * 0.96, 0);
    rwMain.rotation.z = 0.14;
    bodyShellGroup.add(rwMain);
    const rwFlap = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.24, unit * 0.038, trackHalfZ * 1.52), shellMaterial);
    rwFlap.position.set(rearWingX + unit * 0.14, axleY + unit * 1.08, 0);
    rwFlap.rotation.z = 0.34;
    bodyShellGroup.add(rwFlap);
    for (const side of [-1, 1]) {
      const fPlate = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.66, unit * 0.32, unit * 0.035), shellMaterial);
      fPlate.position.set(noseTipX + unit * 0.26, groundY + unit * 0.29, side * trackHalfZ * 1.07);
      bodyShellGroup.add(fPlate);

      const rPlate = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.64, unit * 0.84, unit * 0.035), shellMaterial);
      rPlate.position.set(rearWingX, axleY + unit * 0.70, side * trackHalfZ * 0.77);
      bodyShellGroup.add(rPlate);
    }
    addRainLamp(rearWingX + unit * 0.10, groundY + unit * 0.32);

    if (!isClassicF1) {
      const haloPillar = new THREE.Mesh(new THREE.CylinderGeometry(unit * 0.032, unit * 0.038, unit * 0.36, 10), darkCarbon);
      haloPillar.position.set(engineCenter.x - unit * 1.56, axleY + unit * 0.62, 0);
      haloPillar.rotation.z = -0.35;
      chassisStructural.add(haloPillar);
      const haloRing = new THREE.Mesh(new THREE.TorusGeometry(unit * 0.48, unit * 0.034, 8, 24, Math.PI * 1.15), darkCarbon);
      haloRing.rotation.x = Math.PI / 2;
      haloRing.rotation.z = Math.PI * 0.42;
      haloRing.position.set(engineCenter.x - unit * 1.16, axleY + unit * 0.79, 0);
      chassisStructural.add(haloRing);
    }
  } else {
    // Sculpted 3D Lofted Road Cars & Le Mans Prototypes (`porscheFastback`, `gtrCoupe`, `jdmStreamline`, `muscleCoupe`, `wedgeSupercar`, `groupC`, `hypercarProto`)!
    const isProto = archetype === "groupC" || archetype === "hypercarProto";
    const isMid = isProto || archetype === "porscheFastback" || archetype === "wedgeSupercar" || vehicle.id === "honda-nsx-na1";
    const wheelR = unit * (isProto ? 0.76 : 0.79);
    groundY = Math.min(engineBounds.min.y - unit * 0.24, engineCenter.y - wheelR * 0.92);
    const axleY = groundY + wheelR;

    frontX = isMid ? engineCenter.x - unit * 2.98 : engineCenter.x - unit * 0.58;
    rearX = isMid
      ? Math.max(engineCenter.x + unit * 0.96, engineBounds.max.x - unit * 0.12)
      : Math.max(engineCenter.x + unit * 2.88, engineBounds.max.x + unit * 0.22);
    const halfBodyW = Math.max(unit * 1.26, engineSize.z * 0.76);
    const halfTrack = halfBodyW * 0.96;
    rearContactPatch = new THREE.Vector3(rearX, groundY + unit * 0.05, 0);
    smokeOrigin = new THREE.Vector3(rearX + unit * 0.98, groundY + unit * 0.28, 0);

    for (const side of [-1, 1]) {
      addDetailedWheel(frontX, axleY, side * halfTrack, wheelR, unit * 0.46, true, false);
      addDetailedWheel(rearX, axleY, side * (halfTrack * 1.03), wheelR * 1.03, unit * 0.55, false, false);
    }

    const noseX = frontX - unit * (isProto ? 1.24 : archetype === "muscleCoupe" ? 1.02 : 1.12);
    const tailX = rearX + unit * (archetype === "groupC" ? 1.18 : 0.98);
    const totalLen = tailX - noseX;

    // Underbody Carbon Splitter & Rear Diffuser Floor.
    const undertray = new THREE.Mesh(new THREE.BoxGeometry(totalLen * 0.98, unit * 0.055, halfBodyW * 1.96), darkCarbon);
    undertray.position.set((noseX + tailX) * 0.5, groundY + unit * 0.17, 0);
    chassisStructural.add(undertray);

    // Cockpit Interior: Dual Racing Bucket Seats, Dashboard Binnacle & Steering Wheel!
    const cabinCenterX = isMid ? (frontX + engineCenter.x) * 0.52 : (engineCenter.x + rearX) * 0.44;
    const seatZOffsets = isProto ? [0] : [-halfBodyW * 0.38, halfBodyW * 0.38];
    for (const sz of seatZOffsets) {
      const seatBack = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.12, unit * 0.76, unit * 0.44), darkCarbon);
      seatBack.position.set(cabinCenterX + unit * 0.28, groundY + unit * 0.62, sz);
      seatBack.rotation.z = 0.26;
      chassisStructural.add(seatBack);
    }
    const driverZ = isProto ? 0 : -halfBodyW * 0.38;
    const steerWheel = new THREE.Mesh(new THREE.TorusGeometry(unit * 0.20, unit * 0.028, 8, 20), darkCarbon);
    steerWheel.rotation.y = Math.PI / 2;
    steerWheel.rotation.z = -0.32;
    steerWheel.position.set(cabinCenterX - unit * 0.28, axleY + unit * 0.54, driverZ);
    chassisStructural.add(steerWheel);

    povEyeLocal.set(cabinCenterX + unit * 0.14, axleY + unit * (isProto ? 0.78 : 0.96), driverZ * 0.85);
    povLookLocal.set(noseX - unit * 8.0, axleY + unit * 0.45, driverZ * 0.3);
    chaseEyeLocal.set(tailX + unit * 4.2, axleY + unit * 1.88, 0);

    // Parametric 34-Station 3D Lofted Bodywork with Carved Wheel Arches, Tapered Nose, Coke-Bottle Waist & Archetype Roofline!
    const archR = wheelR * 1.14;
    const roofPeakY = axleY + unit * (
      isProto ? 0.88
      : archetype === "wedgeSupercar" ? 0.98
      : archetype === "muscleCoupe" || archetype === "gtrCoupe" ? 1.24 : 1.12
    );
    const baseHoodY = isMid
      ? axleY + unit * (isProto ? 0.28 : 0.36)
      : Math.max(axleY + unit * (archetype === "muscleCoupe" ? 0.68 : 0.54), engineBounds.max.y + unit * 0.12);
    const baseDeckY = isMid
      ? Math.max(axleY + unit * 0.56, engineBounds.max.y + unit * 0.11)
      : axleY + unit * (archetype === "muscleCoupe" || archetype === "gtrCoupe" ? 0.72 : 0.62);

    const aPillarStartU = isMid ? 0.23 : 0.34;
    const roofStartU = isMid ? 0.37 : 0.48;
    const roofEndU = archetype === "porscheFastback" ? 0.58 : isMid ? 0.56 : archetype === "gtrCoupe" ? 0.72 : 0.66;
    const cPillarEndU = archetype === "porscheFastback" ? 0.94 : isProto ? 0.86 : 0.88;
    const openTopCarreraGt = vehicle.id === "porsche-carrera-gt";

    const bodyStations: LoftStation[] = [];
    const windowStations: LoftStation[] = [];
    const stationCount = 34;

    for (let i = 0; i <= stationCount; i += 1) {
      const u = i / stationCount;
      const x = noseX + u * totalLen;

      // Wheel-arch semicircular lip cutout around frontX and rearX!
      const df = Math.abs(x - frontX);
      const dr = Math.abs(x - rearX);
      let archCutY = groundY + unit * 0.20;
      let fenderFlare = 0;
      if (df < archR) {
        archCutY = Math.max(archCutY, axleY + Math.sqrt(Math.max(0, archR * archR - df * df)) * 0.92 - wheelR * 0.18);
        fenderFlare = Math.sin((1 - df / archR) * Math.PI * 0.5) * unit * 0.11;
      }
      if (dr < archR * 1.04 && archetype !== "groupC") {
        const rr = archR * 1.04;
        archCutY = Math.max(archCutY, axleY + Math.sqrt(Math.max(0, rr * rr - dr * dr)) * 0.94 - wheelR * 0.16);
        fenderFlare = Math.max(fenderFlare, Math.sin((1 - dr / rr) * Math.PI * 0.5) * unit * 0.14);
      }

      // Plan-view width curve: rounded nose taper -> wide front fenders -> coke-bottle waist pinch -> muscular rear haunches -> tapered tail!
      const noseTaper = archetype === "muscleCoupe"
        ? 0.84 + 0.16 * smoothstep(0, 0.10, u)
        : 0.58 + 0.42 * smoothstep(0, 0.14, u);
      const waistPinch = 1 - (isProto || archetype === "wedgeSupercar" ? 0.08 : 0.05) * Math.sin(smoothstep(0.28, 0.72, u) * Math.PI);
      const tailTaper = 1 - 0.14 * smoothstep(0.86, 1.0, u);
      const w = halfBodyW * noseTaper * waistPinch * tailTaper + fenderFlare;

      // Shoulder / Beltline height curve.
      const noseDrop = smoothstep(0, 0.15, u);
      const beltBase = baseHoodY + (baseDeckY - baseHoodY) * smoothstep(0.25, 0.78, u);
      const fenderCrest = (fenderFlare > 0 ? fenderFlare * 0.65 : 0)
        + (archetype === "porscheFastback" && df < archR * 1.2 ? unit * 0.14 * (1 - df / (archR * 1.2)) : 0);
      const shoulderY = (groundY + unit * (archetype === "muscleCoupe" ? 0.52 : 0.28)) * (1 - noseDrop)
        + (beltBase + fenderCrest) * noseDrop;

      // Centerline Hood / Windshield / Roof / Fastback Deck height!
      let greenhouseLift = 0;
      if (!openTopCarreraGt && u > aPillarStartU && u < cPillarEndU) {
        const up = smoothstep(aPillarStartU, roofStartU, u);
        const down = 1 - smoothstep(roofEndU, cPillarEndU, u);
        greenhouseLift = (roofPeakY - beltBase) * up * down;
      }
      // Porsche 911 / Mid-Supercar frunk dip between raised front fenders!
      const centerHoodDip = (isMid && u < aPillarStartU) ? -unit * 0.08 * Math.sin((u / aPillarStartU) * Math.PI) : 0;
      const centerTopY = Math.max(shoulderY - unit * 0.06, (groundY + unit * 0.26) * (1 - noseDrop) + beltBase * noseDrop + greenhouseLift + centerHoodDip);
      const cabinW = w * (isProto ? 0.52 : 0.72);
      const sillY = Math.max(groundY + unit * 0.20, archCutY);

      bodyStations.push({
        x,
        ring: symmetricRing([
          [groundY + unit * 0.19, 0],
          [sillY, w * 0.95],
          [Math.max(sillY + unit * 0.05, (sillY + shoulderY) * 0.54), w],
          [shoulderY, w * 0.93],
          [shoulderY + greenhouseLift * 0.22, cabinW * 1.05],
          [centerTopY - greenhouseLift * 0.06, cabinW * (greenhouseLift > 0.02 ? 0.78 : 0.45)],
          [centerTopY, 0],
        ]),
      });

      if (u >= aPillarStartU - 0.01 && u <= cPillarEndU + 0.01) {
        const glassY = centerTopY + unit * 0.014;
        const glassBaseY = shoulderY + unit * 0.02;
        windowStations.push({
          x,
          ring: symmetricRing([
            [glassBaseY, cabinW * 1.04],
            [glassY - unit * 0.04, cabinW * 0.80],
            [glassY, 0],
          ]),
        });
      }
    }

    bodyShellGroup.add(new THREE.Mesh(buildLoftGeometry(bodyStations), shellMaterial));
    if (windowStations.length >= 3) {
      glassGroup.add(new THREE.Mesh(buildLoftGeometry(windowStations, false), canopyMaterial));
    }

    // Carrera GT Twin Roll-Hoops & Targa Windshield!
    if (openTopCarreraGt) {
      const targaScreen = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.55, unit * 0.48, halfBodyW * 1.48), canopyMaterial);
      targaScreen.position.set(cabinCenterX - unit * 0.48, baseHoodY + unit * 0.34, 0);
      targaScreen.rotation.z = -0.78;
      glassGroup.add(targaScreen);
      for (const side of [-1, 1]) {
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(unit * 0.20, unit * 0.04, 8, 16, Math.PI), chromeTube);
        hoop.rotation.y = Math.PI / 2;
        hoop.position.set(cabinCenterX + unit * 0.44, baseDeckY + unit * 0.06, side * halfBodyW * 0.38);
        bodyShellGroup.add(hoop);
      }
    }

    // Muscular Supercharger Hood Scoop & Front Grille on Muscle Cars (Hellcat / Mustang).
    if (archetype === "muscleCoupe") {
      const grille = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.10, unit * 0.24, halfBodyW * 1.56), darkCarbon);
      grille.position.set(noseX + unit * 0.04, axleY + unit * 0.26, 0);
      bodyShellGroup.add(grille);
      if (vehicle.supercharger?.whineStyle === "roots") {
        const scoop = new THREE.Mesh(new THREE.BoxGeometry(unit * 1.25, unit * 0.18, halfBodyW * 0.68), accentMaterial);
        scoop.position.set(engineCenter.x, baseHoodY + unit * 0.11, 0);
        bodyShellGroup.add(scoop);
      }
    }

    // Side Mirrors on all Road Cars & GT3s.
    if (!isProto) {
      for (const side of [-1, 1]) {
        const mirror = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.18, unit * 0.10, unit * 0.22), shellMaterial);
        mirror.position.set(cabinCenterX - unit * 0.42, baseHoodY + unit * 0.22, side * (halfBodyW + unit * 0.09));
        bodyShellGroup.add(mirror);
      }
    }

    // Mazda 787B Group C Renown Green Diagonal Flash vs Modern Hypercar Dorsal Shark Fin!
    if (archetype === "hypercarProto") {
      const finLen = tailX - (cabinCenterX + unit * 0.4);
      const fin = new THREE.Mesh(new THREE.BoxGeometry(finLen, unit * 0.36, unit * 0.035), accentMaterial);
      fin.position.set(cabinCenterX + unit * 0.4 + finLen * 0.5, baseDeckY + unit * 0.24, 0);
      bodyShellGroup.add(fin);
    } else if (archetype === "groupC") {
      const liveryFlash = new THREE.Mesh(new THREE.BoxGeometry(totalLen * 0.44, unit * 0.03, halfBodyW * 1.78), accentMaterial);
      liveryFlash.position.set(noseX + totalLen * 0.26, baseHoodY + unit * 0.06, 0);
      liveryFlash.rotation.z = 0.08;
      bodyShellGroup.add(liveryFlash);
    }

    // Archetype-Specific Rear Wings (Swan-Neck GT3/Proto Wing vs Supra/RX-7 Curved Hoop Wing vs Ducktail).
    const hasBigWing = isProto || /gt3|gt4|sto|svj|gtr|gt-r|22b-sti|type-r|720s/i.test(vehicle.id);
    const hasHoopWing = /supra-a80|rx-7|nsx/i.test(vehicle.id);
    if (hasBigWing) {
      const wingY = axleY + unit * (isProto ? 1.04 : 1.06);
      const wingSpan = halfBodyW * (isProto ? 2.02 : 1.92);
      const mainFoil = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.42, unit * 0.048, wingSpan), accentMaterial);
      mainFoil.position.set(tailX - unit * 0.18, wingY, 0);
      mainFoil.rotation.z = 0.11;
      bodyShellGroup.add(mainFoil);
      for (const side of [-1, 1]) {
        const swanNeck = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.24, wingY - baseDeckY + unit * 0.06, unit * 0.036), darkCarbon);
        swanNeck.position.set(tailX - unit * 0.22, (wingY + baseDeckY) * 0.5, side * halfBodyW * (isProto ? 0.65 : 0.48));
        bodyShellGroup.add(swanNeck);
        const endPlate = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.50, unit * 0.28, unit * 0.03), shellMaterial);
        endPlate.position.set(tailX - unit * 0.16, wingY - unit * 0.02, side * wingSpan * 0.5);
        bodyShellGroup.add(endPlate);
      }
    } else if (hasHoopWing) {
      const hoop = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.30, unit * 0.042, halfBodyW * 1.72), shellMaterial);
      hoop.position.set(tailX - unit * 0.22, baseDeckY + unit * 0.24, 0);
      bodyShellGroup.add(hoop);
      for (const side of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.26, unit * 0.24, unit * 0.05), shellMaterial);
        leg.position.set(tailX - unit * 0.22, baseDeckY + unit * 0.12, side * halfBodyW * 0.78);
        bodyShellGroup.add(leg);
      }
    }

    // Signature Headlights & Taillights!
    for (const side of [-1, 1]) {
      if (archetype === "porscheFastback") {
        // Iconic Porsche Angled Oval Frog-Eye Headlights + Full-Width Rear Light Bar!
        const oval = new THREE.Mesh(new THREE.SphereGeometry(unit * 0.14, 16, 12), headlightGlow);
        oval.scale.set(1.35, 0.55, 0.85);
        oval.rotation.z = -0.36;
        oval.position.set(noseX + unit * 0.36, axleY + unit * 0.34, side * halfBodyW * 0.72);
        bodyShellGroup.add(oval);
      } else if (archetype === "muscleCoupe") {
        // Quad Round Halo Headlamps!
        for (const inner of [0, 1]) {
          const halo = new THREE.Mesh(new THREE.TorusGeometry(unit * (0.085 - inner * 0.012), unit * 0.02, 8, 18), inner === 1 ? amberGlow : headlightGlow);
          halo.rotation.y = Math.PI / 2;
          halo.position.set(noseX + unit * 0.02, axleY + unit * 0.27, side * halfBodyW * (0.72 - inner * 0.19));
          bodyShellGroup.add(halo);
        }
      } else {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.24, unit * 0.06, unit * 0.30), headlightGlow);
        blade.position.set(noseX + unit * 0.18, axleY + unit * 0.22, side * halfBodyW * 0.68);
        blade.rotation.set(0, side * -0.22, -0.28);
        bodyShellGroup.add(blade);
      }

      if (archetype === "gtrCoupe") {
        // Signature Nissan GT-R Quad Round Ring Taillights!
        for (const inner of [0, 1]) {
          const ringR = unit * (inner === 0 ? 0.105 : 0.082);
          const ring = new THREE.Mesh(new THREE.TorusGeometry(ringR, unit * 0.024, 8, 20), taillightGlow);
          ring.rotation.y = Math.PI / 2;
          ring.position.set(tailX + unit * 0.01, axleY + unit * 0.44, side * halfBodyW * (0.72 - inner * 0.24));
          bodyShellGroup.add(ring);
        }
      } else if (archetype !== "porscheFastback") {
        const tailLamp = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.08, unit * 0.085, unit * 0.38), taillightGlow);
        tailLamp.position.set(tailX + unit * 0.01, axleY + unit * 0.38, side * halfBodyW * 0.66);
        bodyShellGroup.add(tailLamp);
      }
    }
    if (archetype === "porscheFastback") {
      const lightBar = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.07, unit * 0.055, halfBodyW * 1.62), taillightGlow);
      lightBar.position.set(tailX + unit * 0.01, axleY + unit * 0.38, 0);
      bodyShellGroup.add(lightBar);
    }
    if (vehicle.kind === "endurance") addRainLamp(tailX + unit * 0.04, groundY + unit * 0.35);
  }

  // The cooling fan and shroud are schematic at this scale.
  const coolingFan = new THREE.Group();
  const fanShroud = new THREE.Group();
  const fanX = isBike ? engineBounds.min.x - unit * 0.16 : frontX + unit * 0.34;
  const fanY = isBike ? engineCenter.y - unit * 0.06 : groundY + unit * 0.56;
  const fanR = unit * (isBike ? 0.22 : 0.28);
  fanShroud.position.set(fanX, fanY, 0);
  const shroudRing = new THREE.Mesh(new THREE.TorusGeometry(fanR * 1.05, unit * 0.024, 8, 20), darkCarbon);
  shroudRing.rotation.y = Math.PI / 2;
  fanShroud.add(shroudRing, coolingFan);
  const fanHub = new THREE.Mesh(new THREE.CylinderGeometry(fanR * 0.24, fanR * 0.24, unit * 0.05, 12), frameMetal);
  fanHub.rotation.z = Math.PI / 2;
  coolingFan.add(fanHub);
  const bladeGeometry = new THREE.BoxGeometry(unit * 0.022, fanR * 0.78, fanR * 0.22);
  for (let b = 0; b < 5; b += 1) {
    const bladeHolder = new THREE.Group();
    bladeHolder.rotation.x = (b * 2 * Math.PI) / 5;
    const blade = new THREE.Mesh(bladeGeometry, alloyWheel);
    blade.position.y = fanR * 0.54;
    blade.rotation.y = 0.42;
    bladeHolder.add(blade);
    coolingFan.add(bladeHolder);
  }
  chassisStructural.add(fanShroud);
  const rearTireLateral = rearSpinners.map(({ parent }) => parent?.position.z ?? 0);

  // Place wheeliePivot cleanly at the rear axle ground patch so motorcycle Power Wheelies pivot around the rear tire!
  wheeliePivot.position.set(rearX, groundY, 0);
  pitchGroup.position.set(-rearX, -groundY, 0);

  // Moving Asphalt Road (only on primary vehicle, widened when racing side-by-side).
  const roadGroup = new THREE.Group();
  let roadTexture: THREE.CanvasTexture | null = null;
  let roadMesh: THREE.Mesh | null = null;
  let roadMaterialRef: THREE.MeshStandardMaterial | null = null;
  if (!isOpponent) {
    roadTexture = createRoadTexture(false);
    roadMaterialRef = roadTexture
      ? new THREE.MeshStandardMaterial({ map: roadTexture, roughness: 0.88, metalness: 0.06 })
      : new THREE.MeshStandardMaterial({ color: 0x1b2229, roughness: 0.9, metalness: 0.05 });
    extraMaterials.push(roadMaterialRef);
    roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(unit * 210, unit * 9.6), roadMaterialRef);
    roadMesh.rotation.x = -Math.PI / 2;
    roadMesh.position.set(0, groundY - unit * 0.01, 0);
    roadGroup.add(roadMesh);
    root.add(roadGroup);
  }

  // Pooled 2-Stroke Blue-White Exhaust Smoke & Burnout / Wheelspin Tire Smoke Puffs.
  const smokeGroup = new THREE.Group();
  root.add(smokeGroup);
  const smokeTexture = isOpponent ? null : createSmokeTexture();
  const smokePuffs: SmokePuff[] = [];
  if (!isOpponent) {
    for (let i = 0; i < 22; i += 1) {
      const material = new THREE.SpriteMaterial({
        map: smokeTexture ?? undefined,
        color: vehicle.twoStroke ? 0xb8d6ff : 0xebeff5,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      extraMaterials.push(material);
      const sprite = new THREE.Sprite(material);
      sprite.visible = false;
      smokeGroup.add(sprite);
      smokePuffs.push({ sprite, material, age: 99, life: 1, vx: 0, vy: 0, vz: 0, baseScale: unit * 0.35 });
    }
  }

  let frontWheelAngle = 0;
  let rearWheelAngle = 0;
  let pitchRad = 0;
  let rollRad = 0;
  let smoothWheelieRad = 0;
  let lastSpeedMps = 0;
  let brakeHeat = 0;
  let roadScroll = 0;
  let smokeTimer = 0;
  let nextPuffIndex = 0;
  let rainLampPhase = 0;
  let rainLampOn = false;
  let currentShellMode: VehicleShellMode = isOpponent ? "solid" : "xray";

  function applyShellMode(mode: VehicleShellMode) {
    currentShellMode = mode;
    const visible = mode !== "engine";
    chassisStructural.visible = visible;
    bodyShellGroup.visible = visible;
    glassGroup.visible = visible;
    roadGroup.visible = visible;
    smokeGroup.visible = visible;
    if (!visible) return;

    const isSolid = mode === "solid";
    shellMaterial.transparent = !isSolid;
    shellMaterial.opacity = isSolid ? 1 : 0.34;
    shellMaterial.depthWrite = isSolid;
    shellMaterial.needsUpdate = true;

    accentMaterial.transparent = !isSolid;
    accentMaterial.opacity = isSolid ? 1 : 0.42;
    accentMaterial.depthWrite = isSolid;
    accentMaterial.needsUpdate = true;

    canopyMaterial.opacity = isSolid ? 0.50 : 0.26;
  }

  function attachEngine(engineGroup: THREE.Group) {
    pitchGroup.add(engineGroup);
  }

  function setWideDragStrip(enabled: boolean) {
    if (!roadMesh) return;
    roadMesh.scale.z = enabled ? 1.85 : 1;
    roadMesh.position.z = enabled ? -unit * 1.65 : 0;
  }

  const sceneUnitsPerMeter = (unit * 2.8) / 1.45;
  const tmpEye = new THREE.Vector3();
  const tmpLook = new THREE.Vector3();

  function getCameraRig(viewMode: "pov" | "chase", state: SimulationState, timeSeconds: number): CameraRigPose {
    pitchGroup.updateMatrixWorld(true);
    if (viewMode === "pov") {
      // Subtle RPM & torque vibration inside the cockpit / handlebars.
      const rpm = (state.engineAngularVelocity * 60) / (2 * Math.PI);
      const vibAmp = state.engineOn
        ? unit * (0.0022 + 0.0045 * (state.throttle * 0.6 + (state.burnoutActive ? 0.6 : 0)))
        : 0;
      const vibY = Math.sin(timeSeconds * Math.max(28, rpm * 0.06)) * vibAmp;
      const vibZ = Math.cos(timeSeconds * 43) * vibAmp * 0.6;
      tmpEye.copy(povEyeLocal).add(new THREE.Vector3(0, vibY, vibZ));
      tmpLook.copy(povLookLocal);
      pitchGroup.localToWorld(tmpEye);
      pitchGroup.localToWorld(tmpLook);
      return { eye: tmpEye.clone(), lookAt: tmpLook.clone(), fov: isBike ? 56 : 52 };
    }
    const speedPullback = Math.min(unit * 1.1, state.vehicleSpeed * 0.014 * unit);
    tmpEye.copy(chaseEyeLocal).add(new THREE.Vector3(speedPullback, 0, 0));
    tmpLook.set(frontX * 0.55, engineCenter.y + unit * 0.25, 0);
    vehicleMover.updateMatrixWorld(true);
    vehicleMover.localToWorld(tmpEye);
    pitchGroup.localToWorld(tmpLook);
    return { eye: tmpEye.clone(), lookAt: tmpLook.clone(), fov: 44 + Math.min(10, state.vehicleSpeed * 0.11) };
  }

  function update(
    state: SimulationState,
    dtSeconds: number,
    shellMode: VehicleShellMode,
    viewMode: CameraViewMode,
    flybyLongitudinalM: number,
  ): boolean {
    let changed = false;
    const effectiveShell: VehicleShellMode = viewMode !== "orbit" && shellMode === "engine" ? "xray" : shellMode;
    if (effectiveShell !== currentShellMode) {
      applyShellMode(effectiveShell);
      changed = true;
    }

    if (effectiveShell === "engine" && viewMode === "orbit") {
      vehicleMover.position.set(0, 0, 0);
      wheeliePivot.rotation.set(0, 0, 0);
      pitchGroup.rotation.set(0, 0, 0);
      return changed;
    }

    const dt = Math.max(0, Math.min(0.08, dtSeconds));
    if (dt > 0) {
      // Separate front rolling wheel speed vs rear driven wheel speed (critical for Burnouts & Wheelies!).
      const frontOmega = state.burnoutActive
        ? 0
        : (state.wheelieAngleRad > 0.02 ? (state.vehicleSpeed / vehicle.physics.rollingRadiusM) * 0.35 : state.vehicleSpeed / vehicle.physics.rollingRadiusM);
      const rearOmega = state.wheelAngularVelocity;
      if (Math.abs(frontOmega) > 0.01 || Math.abs(rearOmega) > 0.01) {
        frontWheelAngle = (frontWheelAngle + frontOmega * dt) % (2 * Math.PI);
        rearWheelAngle = (rearWheelAngle + rearOmega * dt) % (2 * Math.PI);
        for (const w of frontSpinners) w.rotation.z = frontWheelAngle;
        for (const w of rearSpinners) w.rotation.z = rearWheelAngle;
        changed = true;
      }

      // Motorcycle Power Wheelie around rear tire contact patch (-Z rotation lifts -X front wheel into the air!).
      const targetWheelie = isBike ? state.wheelieAngleRad : 0;
      const nextWheelie = smoothWheelieRad + (targetWheelie - smoothWheelieRad) * (1 - Math.exp(-dt / 0.065));
      if (Math.abs(nextWheelie - smoothWheelieRad) > 0.0004) {
        smoothWheelieRad = nextWheelie;
        wheeliePivot.rotation.z = -smoothWheelieRad;
        changed = true;
      }

      // Suspension Brake Dive (+Z) & Throttle Squat (-Z) + Engine Torque Roll.
      const rawAccelMps2 = (state.vehicleSpeed - lastSpeedMps) / Math.max(0.008, dt);
      lastSpeedMps = state.vehicleSpeed;
      const clampedAccelG = Math.max(-1.8, Math.min(1.6, rawAccelMps2 / 9.81));
      const pitchScale = isBike ? 0.056 : archetype === "formula1" ? 0.016 : 0.032;
      const targetPitch = smoothWheelieRad > 0.02 ? 0 : -clampedAccelG * pitchScale;
      const nextPitch = pitchRad + (targetPitch - pitchRad) * (1 - Math.exp(-dt / 0.09));

      const torqueNorm = state.engineOn ? state.combustionTorqueNm / Math.max(40, vehicle.physics.peakTorqueNm) : 0;
      const targetRoll = archetype === "muscleCoupe" ? torqueNorm * 0.026 : 0;
      const nextRoll = rollRad + (targetRoll - rollRad) * (1 - Math.exp(-dt / 0.08));

      if (Math.abs(nextPitch - pitchRad) > 0.0004 || Math.abs(nextRoll - rollRad) > 0.0004) {
        pitchRad = nextPitch;
        rollRad = nextRoll;
        pitchGroup.rotation.z = pitchRad;
        pitchGroup.rotation.x = rollRad;
        changed = true;
      }

      // Brake disc frictional glow.
      const brakingPower = state.brake > 0.02 && state.vehicleSpeed > 1.5
        ? state.brake * Math.min(1.3, state.vehicleSpeed / 32)
        : 0;
      const targetDiscHeat = Math.min(1, brakingPower * 1.22);
      const discTau = targetDiscHeat > brakeHeat ? 0.34 : 1.75 / (0.28 + 0.85 * Math.min(1, state.vehicleSpeed / 55));
      const nextDiscHeat = brakeHeat + (targetDiscHeat - brakeHeat) * (1 - Math.exp(-dt / discTau));
      if (Math.abs(nextDiscHeat - brakeHeat) > 0.002) {
        brakeHeat = nextDiscHeat;
        frontDiscMat.emissiveIntensity = 1.75 * brakeHeat ** 1.2;
        rearDiscMat.emissiveIntensity = (state.burnoutActive ? 0 : 0.95) * brakeHeat ** 1.3;
        changed = true;
      }

      const fanOmega = state.engineOn
        ? (state.coolantTempC > 88 ? 46 : state.throttle > 0.2 ? 24 : 9)
        : 0;
      if (fanOmega > 0) {
        coolingFan.rotation.x = (coolingFan.rotation.x + fanOmega * dt) % (2 * Math.PI);
        changed = true;
      }
      if (rainLamp) {
        rainLampPhase = state.wetSurface ? (rainLampPhase + 2 * dt) % 1 : 0;
        const rainBlink = Boolean(state.wetSurface && rainLampPhase < 0.5);
        if (rainLampOn !== rainBlink) {
          rainLampOn = rainBlink;
          rainLamp.material.color.setHex(rainLampOn ? 0xff1e24 : 0x471015);
          changed = true;
        }
      }

      if (!isOpponent) {
        if (roadMaterialRef) {
          const targetRough = state.wetSurface ? 0.22 : 0.88;
          const targetMetal = state.wetSurface ? 0.38 : 0.06;
          if (Math.abs(roadMaterialRef.roughness - targetRough) > 0.01) {
            roadMaterialRef.roughness = targetRough;
            roadMaterialRef.metalness = targetMetal;
            changed = true;
          }
        }
        if (viewMode === "flyby") {
          const nextX = -flybyLongitudinalM * sceneUnitsPerMeter * 0.38;
          if (Math.abs(vehicleMover.position.x - nextX) > 0.001) {
            vehicleMover.position.x = nextX;
            changed = true;
          }
        } else {
          if (vehicleMover.position.x !== 0) {
            vehicleMover.position.x = 0;
            changed = true;
          }
          if (roadTexture && state.vehicleSpeed > 0.05) {
            roadScroll = (roadScroll - state.vehicleSpeed * dt * 0.28) % 1;
            roadTexture.offset.x = roadScroll;
            changed = true;
          }
        }

        // 2-Stroke Blue Smoke + Burnout Billowing White Tire Smoke + Wheelspin Smoke + Wet-Road Rain Spray Mist!
        const twoStrokeSmoke = Boolean(vehicle.twoStroke) && state.engineOn
          ? 0.30 + 0.45 * state.throttle + (state.vehicleSpeed < 8 ? 0.25 : 0)
          : 0;
        const wetSpray = state.wetSurface && state.vehicleSpeed > 6
          ? Math.min(0.85, (state.vehicleSpeed - 5) / 38)
          : 0;
        const tireSlipSmoke = state.burnoutActive
          ? 1.0
          : state.tireSlipRatio > 0.14
            ? Math.min(0.92, (state.tireSlipRatio - 0.10) * 1.6)
            : (state.engineOn && state.gear === 1 && state.throttle > 0.84 && state.vehicleSpeed > 0.5 && state.vehicleSpeed < 10 ? 0.55 : 0);
        const isWetSpray = wetSpray > 0.1 && !state.burnoutActive;
        const emitStrength = isWetSpray ? wetSpray : Math.max(twoStrokeSmoke, tireSlipSmoke);
        smokeTimer += dt;
        const interval = state.burnoutActive ? 0.026 : wetSpray > 0.3 ? 0.034 : 0.044;
        if (emitStrength > 0.1 && smokeTimer >= interval && smokePuffs.length > 0) {
          smokeTimer = 0;
          const puff = smokePuffs[nextPuffIndex];
          nextPuffIndex = (nextPuffIndex + 1) % smokePuffs.length;
          const fromTire = isWetSpray || tireSlipSmoke >= twoStrokeSmoke;
          const origin = fromTire ? rearContactPatch : smokeOrigin;
          puff.age = 0;
          puff.life = state.burnoutActive ? 0.85 : isWetSpray ? 0.42 : fromTire ? 0.58 : 0.46;
          puff.baseScale = unit * (state.burnoutActive ? 0.68 : isWetSpray ? 0.42 : fromTire ? 0.48 : 0.26) * (0.75 + 0.45 * emitStrength);
          puff.material.color.setHex(isWetSpray ? 0x9fc4e6 : fromTire ? 0xf0f4f8 : 0xb5d4ff);
          const sideSpread = fromTire ? rearTireLateral[Math.floor(Math.random() * rearTireLateral.length)] ?? 0 : 0;
          puff.sprite.position.set(
            vehicleMover.position.x + origin.x,
            origin.y + unit * 0.05,
            origin.z + sideSpread + (Math.random() - 0.5) * unit * 0.18,
          );
          puff.vx = (viewMode === "flyby" ? 0.6 : state.burnoutActive ? 1.1 : 2.2 + state.vehicleSpeed * 0.18) * unit;
          puff.vy = (state.burnoutActive ? 0.65 : 0.36 + Math.random() * 0.32) * unit;
          puff.vz = (Math.random() - 0.5) * (state.burnoutActive ? 0.85 : 0.35) * unit;
          puff.sprite.visible = true;
          changed = true;
        }

        for (const puff of smokePuffs) {
          if (!puff.sprite.visible) continue;
          puff.age += dt;
          if (puff.age >= puff.life) {
            puff.sprite.visible = false;
            puff.material.opacity = 0;
            changed = true;
            continue;
          }
          const progress = puff.age / puff.life;
          puff.sprite.position.x += puff.vx * dt;
          puff.sprite.position.y += puff.vy * dt;
          puff.sprite.position.z += puff.vz * dt;
          puff.sprite.scale.setScalar(puff.baseScale * (1 + 2.4 * progress));
          puff.material.opacity = (state.burnoutActive ? 0.48 : 0.34) * (1 - progress) ** 1.35;
          changed = true;
        }
      }
    }

    return changed;
  }

  function dispose() {
    roadTexture?.dispose();
    smokeTexture?.dispose();
  }

  applyShellMode(isOpponent ? "solid" : "xray");

  return {
    root,
    vehicleMover,
    unit,
    groundY,
    sceneUnitsPerMeter,
    extraMaterials,
    attachEngine,
    applyShellMode,
    setWideDragStrip,
    getCameraRig,
    update,
    dispose,
  };
}
