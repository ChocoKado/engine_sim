import * as THREE from "three";
import type { Vehicle } from "../data/vehicles";
import type { SimulationState } from "../lib/simulation";

export type VehicleShellMode = "xray" | "solid" | "engine";
export type CameraViewMode = "orbit" | "flyby";

type ChassisArchetype = "sportbike" | "formula1" | "prototype" | "midSupercar" | "frontCoupe";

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
]);

const MODERN_HALO_F1_IDS = new Set([
  "mercedes-amg-f1-w11",
  "red-bull-rb19",
  "ferrari-sf-24",
  "mclaren-mcl38",
]);

function resolveArchetype(vehicle: Vehicle): ChassisArchetype {
  if (!vehicle.kind) return "sportbike";
  if (vehicle.kind === "formula1") return "formula1";
  if (vehicle.kind === "endurance") {
    if (vehicle.id === "porsche-911-gt3-r") return "midSupercar";
    if (vehicle.id === "bmw-m4-gt3") return "frontCoupe";
    return "prototype";
  }
  return MID_ENGINE_CAR_IDS.has(vehicle.id) ? "midSupercar" : "frontCoupe";
}

function brandBodyColor(vehicle: Vehicle): number {
  const id = vehicle.id;
  if (id === "kawasaki-h2" || id === "kawasaki-h2r") return 0x262f38;
  if (id === "mazda-787b") return 0xe85d1a;
  if (id === "dodge-challenger-hellcat") return 0xa3192e;
  if (id === "mercedes-amg-f1-w11") return 0x1c242b;
  if (id === "red-bull-rb19") return 0x18264a;
  if (id === "mclaren-mcl38") return 0xef6c18;
  if (id === "renault-r25") return 0x2474d4;
  if (id === "ducati-panigale-v4-lamborghini" || vehicle.brand === "Lamborghini") return 0x4bc226;

  switch (vehicle.brand) {
    case "Yamaha": return id.includes("tzr") ? 0xd9252d : 0x1750c2;
    case "Kawasaki": return 0x39b54a;
    case "Honda": return 0xd6242b;
    case "Ducati": return 0xd81b24;
    case "Aprilia": return 0x232730;
    case "Suzuki": return id.includes("hayabusa") ? 0xb86b28 : 0x1c66cf;
    case "BMW": return 0xdce6f2;
    case "Ferrari": return 0xd41920;
    case "McLaren": return 0xe03a1e;
    case "Williams": return 0x1e57c8;
    case "Porsche": return 0xbec8d2;
    case "Nissan": return 0x2058bd;
    case "Toyota": return 0xe5ebf2;
    case "Mazda": return 0xc92228;
    case "Lexus": return 0xeef2f7;
    case "Ford": return 0x1d4fb8;
    default: return 0x4b77a8;
  }
}

function createRoadTexture(): THREE.CanvasTexture | null {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#171d23";
  ctx.fillRect(0, 0, 512, 256);

  // Subtle asphalt aggregate grain.
  let seed = 0x12345678;
  for (let i = 0; i < 2400; i += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const x = seed & 511;
    const y = (seed >>> 9) & 255;
    const shade = 26 + ((seed >>> 17) & 15);
    ctx.fillStyle = `rgb(${shade},${shade + 4},${shade + 8})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // FIA red/white outer curbs + white track edge lines.
  for (let stripe = 0; stripe < 16; stripe += 1) {
    ctx.fillStyle = stripe % 2 === 0 ? "#c62828" : "#e5ebf0";
    ctx.fillRect(stripe * 32, 4, 32, 12);
    ctx.fillRect(stripe * 32, 240, 32, 12);
  }
  ctx.fillStyle = "rgba(232, 240, 248, 0.72)";
  ctx.fillRect(0, 20, 512, 4);
  ctx.fillRect(0, 232, 512, 4);

  // Dashed center line for unmistakable speed perception.
  ctx.fillStyle = "rgba(255, 204, 77, 0.75)";
  for (let dash = 0; dash < 8; dash += 1) {
    ctx.fillRect(dash * 64 + 10, 125, 34, 6);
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
  gradient.addColorStop(0, "rgba(255,255,255,0.68)");
  gradient.addColorStop(0.45, "rgba(225,238,255,0.28)");
  gradient.addColorStop(1, "rgba(200,220,255,0)");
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

export function buildVehicleChassis(vehicle: Vehicle, engineBounds: THREE.Box3) {
  const archetype = resolveArchetype(vehicle);
  const root = new THREE.Group();
  const vehicleMover = new THREE.Group();
  const pitchGroup = new THREE.Group();
  const chassisStructural = new THREE.Group();
  const bodyShellGroup = new THREE.Group();
  const glassGroup = new THREE.Group();

  root.add(vehicleMover);
  vehicleMover.add(pitchGroup);
  pitchGroup.add(chassisStructural, bodyShellGroup, glassGroup);

  const engineSize = engineBounds.getSize(new THREE.Vector3());
  const engineCenter = engineBounds.getCenter(new THREE.Vector3());
  // Unit reference sized smoothly to the actual engine block so proportions look cohesive across 125cc to 8.0L.
  const unit = Math.max(0.85, Math.min(1.85, Math.max(engineSize.y, engineSize.z) * 0.72));

  const paintHex = brandBodyColor(vehicle);
  const shellMaterial = new THREE.MeshStandardMaterial({
    color: paintHex,
    metalness: 0.56,
    roughness: 0.24,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const accentColor = vehicle.id === "mazda-787b" ? 0x228b3b
    : vehicle.brand === "Aprilia" ? 0xe0282f
    : vehicle.id.includes("h2") ? 0x1ebd64 : 0xdbe5ee;
  const accentMaterial = new THREE.MeshStandardMaterial({
    color: accentColor,
    metalness: 0.48,
    roughness: 0.30,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const canopyMaterial = new THREE.MeshStandardMaterial({
    color: 0x8fd4ff,
    metalness: 0.75,
    roughness: 0.12,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const frameMetal = new THREE.MeshStandardMaterial({
    color: vehicle.id.includes("h2") ? 0x1ebd64 : vehicle.id === "ducati-916" ? 0xc82028 : 0x6f8294,
    metalness: 0.68,
    roughness: 0.32,
  });
  const darkCarbon = new THREE.MeshStandardMaterial({ color: 0x1f262d, metalness: 0.38, roughness: 0.52 });
  const tireRubber = new THREE.MeshStandardMaterial({ color: 0x181c20, metalness: 0.08, roughness: 0.84 });
  const alloyWheel = new THREE.MeshStandardMaterial({
    color: vehicle.brand === "Yamaha" ? 0x1d58c8 : vehicle.id === "porsche-911-gt3-rs" ? 0xd4af37 : 0xb8c5d0,
    metalness: 0.74,
    roughness: 0.26,
  });
  const forkGold = new THREE.MeshStandardMaterial({ color: 0xd4a438, metalness: 0.78, roughness: 0.22 });
  const chromeTube = new THREE.MeshStandardMaterial({ color: 0xdce6ee, metalness: 0.88, roughness: 0.14 });
  const headlightGlow = new THREE.MeshBasicMaterial({ color: 0xeaf6ff, toneMapped: false });
  const taillightGlow = new THREE.MeshBasicMaterial({ color: 0xff2626, toneMapped: false });
  const frontDiscMat = new THREE.MeshStandardMaterial({
    color: 0x7c8892, metalness: 0.72, roughness: 0.34, emissive: 0xff4210, emissiveIntensity: 0,
  });
  const rearDiscMat = new THREE.MeshStandardMaterial({
    color: 0x7c8892, metalness: 0.72, roughness: 0.34, emissive: 0xff4210, emissiveIntensity: 0,
  });
  const caliperMat = new THREE.MeshStandardMaterial({ color: 0xd92b2b, metalness: 0.55, roughness: 0.32 });

  const extraMaterials: THREE.Material[] = [
    shellMaterial, accentMaterial, canopyMaterial, frameMetal, darkCarbon, tireRubber,
    alloyWheel, forkGold, chromeTube, headlightGlow, taillightGlow, frontDiscMat, rearDiscMat, caliperMat,
  ];

  const spinningWheels: THREE.Group[] = [];
  const extrudeLatheProfile = (points: readonly [number, number][], depthZ: number, mat: THREE.Material, target: THREE.Group) => {
    const shape = new THREE.Shape();
    points.forEach(([x, y], index) => {
      if (index === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    });
    shape.closePath();
    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: depthZ,
      steps: 1,
      bevelEnabled: true,
      bevelThickness: depthZ * 0.09,
      bevelSize: unit * 0.045,
      bevelSegments: 2,
    });
    geom.translate(0, 0, -depthZ / 2);
    const mesh = new THREE.Mesh(geom, mat);
    target.add(mesh);
    return mesh;
  };

  const addWheelAssembly = (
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
    spinningWheels.push(spinner);

    // Tire tread + sidewall torus.
    const tubeR = Math.min(tireRadius * 0.34, tireWidth * 0.48);
    const torusR = tireRadius - tubeR * 0.86;
    const tire = new THREE.Mesh(new THREE.TorusGeometry(torusR, tubeR, 14, 32), tireRubber);
    tire.scale.z = Math.max(0.75, tireWidth / (2 * tubeR));
    spinner.add(tire);

    // Rim barrel & 5-Y spokes.
    const rimR = torusR - tubeR * 0.52;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(rimR, rimR, tireWidth * 0.78, 24, 1, true), alloyWheel);
    rim.rotation.x = Math.PI / 2;
    spinner.add(rim);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(rimR * 0.26, rimR * 0.26, tireWidth * 0.82, 16), alloyWheel);
    hub.rotation.x = Math.PI / 2;
    spinner.add(hub);
    for (let s = 0; s < 5; s += 1) {
      const spoke = new THREE.Mesh(
        new THREE.BoxGeometry(rimR * 0.92, rimR * 0.09, tireWidth * 0.16),
        alloyWheel,
      );
      spoke.position.set(Math.cos((s * 2 * Math.PI) / 5) * rimR * 0.46, Math.sin((s * 2 * Math.PI) / 5) * rimR * 0.46, 0);
      spoke.rotation.z = (s * 2 * Math.PI) / 5;
      spinner.add(spoke);
    }

    // Brake rotor(s) (rotate with wheel!) + fixed brake caliper on carrier.
    const discMat = isFront ? frontDiscMat : rearDiscMat;
    const discR = rimR * (isFront ? 0.78 : 0.66);
    const discOffsets = dualDisc ? [-tireWidth * 0.36, tireWidth * 0.36] : [z >= 0 ? -tireWidth * 0.22 : tireWidth * 0.22];
    for (const dz of discOffsets) {
      const rotor = new THREE.Mesh(new THREE.CylinderGeometry(discR, discR, unit * 0.022, 24), discMat);
      rotor.rotation.x = Math.PI / 2;
      rotor.position.z = dz;
      spinner.add(rotor);

      const caliper = new THREE.Mesh(new THREE.BoxGeometry(discR * 0.38, discR * 0.52, unit * 0.085), caliperMat);
      caliper.position.set(isFront ? discR * 0.68 : -discR * 0.68, discR * 0.32, dz);
      carrier.add(caliper);
    }
  };

  let groundY = engineBounds.min.y - unit * 0.52;
  let smokeOrigin = new THREE.Vector3(engineBounds.max.x + unit * 0.12, engineCenter.y - unit * 0.1, 0);
  let rearContactPatch = new THREE.Vector3(unit * 1.4, groundY, 0);

  if (archetype === "sportbike") {
    const wheelR = unit * 0.82;
    groundY = Math.min(engineBounds.min.y - unit * 0.34, engineCenter.y - wheelR * 1.12);
    const axleY = groundY + wheelR;
    const frontX = engineCenter.x - unit * 1.88;
    const rearX = Math.max(engineCenter.x + unit * 1.82, engineBounds.max.x + unit * 0.28);
    rearContactPatch = new THREE.Vector3(rearX, groundY + unit * 0.06, 0);
    smokeOrigin = new THREE.Vector3(engineBounds.max.x + unit * 0.08, engineCenter.y - unit * 0.16, unit * 0.16);

    addWheelAssembly(frontX, axleY, 0, wheelR, unit * 0.34, true, true);
    addWheelAssembly(rearX, axleY, 0, wheelR * 1.03, unit * 0.48, false, false);

    // Inverted telescopic front forks + handlebars.
    const headX = frontX + unit * 0.56;
    const headY = axleY + unit * 1.24;
    for (const side of [-1, 1]) {
      const z = side * unit * 0.23;
      const forkVec = new THREE.Vector3(headX - frontX, headY - axleY, 0);
      const forkLen = forkVec.length();
      const upperFork = new THREE.Mesh(new THREE.CylinderGeometry(unit * 0.055, unit * 0.052, forkLen * 0.58, 12), forkGold);
      upperFork.position.set(frontX + forkVec.x * 0.70, axleY + forkVec.y * 0.70, z);
      upperFork.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), forkVec.clone().normalize());
      chassisStructural.add(upperFork);

      const lowerFork = new THREE.Mesh(new THREE.CylinderGeometry(unit * 0.042, unit * 0.042, forkLen * 0.52, 12), chromeTube);
      lowerFork.position.set(frontX + forkVec.x * 0.26, axleY + forkVec.y * 0.26, z);
      lowerFork.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), forkVec.clone().normalize());
      chassisStructural.add(lowerFork);

      // Clip-on handlebar.
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(unit * 0.032, unit * 0.032, unit * 0.38, 10), darkCarbon);
      bar.position.set(headX + unit * 0.06, headY + unit * 0.04, side * unit * 0.38);
      bar.rotation.x = Math.PI / 2;
      bar.rotation.z = side * 0.18;
      chassisStructural.add(bar);

      // Twin-spar frame beam wrapping around cylinder head to swingarm pivot.
      const frameCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(headX, headY - unit * 0.08, side * unit * 0.18),
        new THREE.Vector3(engineCenter.x - unit * 0.25, engineBounds.max.y - unit * 0.05, side * Math.max(unit * 0.34, engineSize.z * 0.52)),
        new THREE.Vector3(engineCenter.x + unit * 0.68, axleY + unit * 0.12, side * unit * 0.26),
      ]);
      chassisStructural.add(new THREE.Mesh(new THREE.TubeGeometry(frameCurve, 16, unit * 0.065, 8), frameMetal));

      // Rear swingarm.
      const armVec = new THREE.Vector3(rearX - (engineCenter.x + unit * 0.65), -unit * 0.10, 0);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(armVec.length(), unit * 0.13, unit * 0.065), frameMetal);
      arm.position.set(engineCenter.x + unit * 0.65 + armVec.x * 0.5, axleY + unit * 0.05, side * unit * 0.29);
      arm.rotation.z = -0.06;
      chassisStructural.add(arm);
    }

    // Drive sprocket & chain on left side (-Z).
    const sprocket = new THREE.Mesh(new THREE.TorusGeometry(wheelR * 0.34, unit * 0.022, 8, 22), chromeTube);
    sprocket.position.set(rearX, axleY, -unit * 0.27);
    chassisStructural.add(sprocket);

    // Sculpted Supersport Fairing, Fuel Tank & Tail Cowl (Shell).
    const noseTipX = frontX - unit * 0.52;
    extrudeLatheProfile([
      [noseTipX, axleY + unit * 0.68],
      [frontX + unit * 0.15, axleY + unit * 1.32],
      [headX + unit * 0.22, headY + unit * 0.16],
      [engineCenter.x - unit * 0.35, axleY + unit * 0.36],
      [engineCenter.x + unit * 0.32, groundY + unit * 0.24],
      [frontX + unit * 0.38, groundY + unit * 0.28],
    ], Math.max(unit * 0.76, engineSize.z * 1.06), shellMaterial, bodyShellGroup);

    // Fuel tank + rider seat + upswept race tail.
    extrudeLatheProfile([
      [headX + unit * 0.24, headY + unit * 0.10],
      [engineCenter.x + unit * 0.05, Math.max(headY + unit * 0.26, engineBounds.max.y + unit * 0.26)],
      [engineCenter.x + unit * 0.62, axleY + unit * 0.86],
      [rearX - unit * 0.25, axleY + unit * 0.92],
      [rearX + unit * 0.48, axleY + unit * 1.18],
      [rearX + unit * 0.26, axleY + unit * 0.78],
      [engineCenter.x + unit * 0.58, axleY + unit * 0.54],
    ], unit * 0.62, shellMaterial, bodyShellGroup);

    // Front mudguard + aero winglets + double-bubble windscreen + twin headlights + taillight.
    extrudeLatheProfile([
      [frontX - wheelR * 0.52, axleY + wheelR * 0.76],
      [frontX + wheelR * 0.22, axleY + wheelR * 0.98],
      [frontX + wheelR * 0.44, axleY + wheelR * 0.55],
      [frontX - wheelR * 0.26, axleY + wheelR * 0.58],
    ], unit * 0.40, accentMaterial, bodyShellGroup);

    for (const side of [-1, 1]) {
      const winglet = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.38, unit * 0.025, unit * 0.24), accentMaterial);
      winglet.position.set(frontX + unit * 0.02, axleY + unit * 0.84, side * unit * 0.48);
      winglet.rotation.x = side * -0.22;
      bodyShellGroup.add(winglet);

      const eye = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.12, unit * 0.065, unit * 0.16), headlightGlow);
      eye.position.set(noseTipX + unit * 0.10, axleY + unit * 0.78, side * unit * 0.19);
      eye.rotation.z = -0.35;
      bodyShellGroup.add(eye);
    }

    const tailLamp = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.08, unit * 0.07, unit * 0.24), taillightGlow);
    tailLamp.position.set(rearX + unit * 0.44, axleY + unit * 1.08, 0);
    bodyShellGroup.add(tailLamp);

    extrudeLatheProfile([
      [frontX + unit * 0.14, axleY + unit * 1.33],
      [headX + unit * 0.18, headY + unit * 0.50],
      [headX + unit * 0.34, headY + unit * 0.18],
    ], unit * 0.48, canopyMaterial, glassGroup);
  } else if (archetype === "formula1") {
    const wheelR = unit * 0.78;
    groundY = Math.min(engineBounds.min.y - unit * 0.22, engineCenter.y - wheelR * 0.92);
    const axleY = groundY + wheelR;
    const rearX = Math.max(engineCenter.x + unit * 0.85, engineBounds.max.x - unit * 0.1);
    const frontX = engineCenter.x - unit * 3.55;
    const trackHalfZ = Math.max(unit * 1.52, engineSize.z * 0.95);
    rearContactPatch = new THREE.Vector3(rearX, groundY + unit * 0.06, 0);
    smokeOrigin = new THREE.Vector3(engineBounds.max.x + unit * 0.12, axleY + unit * 0.15, 0);

    for (const side of [-1, 1]) {
      addWheelAssembly(frontX, axleY, side * trackHalfZ, wheelR * 0.96, unit * 0.58, true, false);
      addWheelAssembly(rearX, axleY, side * (trackHalfZ * 1.04), wheelR * 1.04, unit * 0.74, false, false);

      // Double-wishbone carbon suspension arms.
      for (const [wx, wy] of [[frontX, axleY], [rearX, axleY]] as const) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.36, unit * 0.04, trackHalfZ * 0.78), darkCarbon);
        arm.position.set(wx, wy + unit * 0.08, side * trackHalfZ * 0.56);
        chassisStructural.add(arm);
      }
    }

    // Flat carbon floor plank + needle nose + engine cover sharkfin.
    const floorLen = rearX - frontX + unit * 1.55;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(floorLen, unit * 0.06, trackHalfZ * 1.58), darkCarbon);
    floor.position.set((frontX + rearX) * 0.5 + unit * 0.1, groundY + unit * 0.14, 0);
    chassisStructural.add(floor);

    const noseX = frontX - unit * 1.15;
    extrudeLatheProfile([
      [noseX, groundY + unit * 0.28],
      [frontX + unit * 0.45, axleY + unit * 0.26],
      [engineCenter.x - unit * 1.45, axleY + unit * 0.48],
      [engineCenter.x - unit * 0.55, Math.max(axleY + unit * 1.12, engineBounds.max.y + unit * 0.28)],
      [rearX + unit * 0.38, axleY + unit * 0.48],
      [rearX + unit * 0.45, groundY + unit * 0.20],
    ], unit * 0.86, shellMaterial, bodyShellGroup);

    // Sidepods.
    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(
        new THREE.BoxGeometry(unit * 2.15, unit * 0.52, unit * 0.52),
        shellMaterial,
      );
      pod.position.set(engineCenter.x - unit * 0.35, groundY + unit * 0.44, side * unit * 0.68);
      bodyShellGroup.add(pod);
    }

    // Multi-element Front Wing + Endplates.
    const frontWing = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.58, unit * 0.055, trackHalfZ * 2.12), accentMaterial);
    frontWing.position.set(noseX + unit * 0.22, groundY + unit * 0.18, 0);
    frontWing.rotation.z = 0.06;
    bodyShellGroup.add(frontWing);
    for (const side of [-1, 1]) {
      const endplate = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.68, unit * 0.34, unit * 0.04), shellMaterial);
      endplate.position.set(noseX + unit * 0.24, groundY + unit * 0.30, side * trackHalfZ * 1.06);
      bodyShellGroup.add(endplate);
    }

    // High Rear Wing + Rain Light.
    const rearWingX = rearX + unit * 0.62;
    const rearWing = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.52, unit * 0.065, trackHalfZ * 1.56), accentMaterial);
    rearWing.position.set(rearWingX, axleY + unit * 0.96, 0);
    rearWing.rotation.z = 0.14;
    bodyShellGroup.add(rearWing);
    for (const side of [-1, 1]) {
      const rwPlate = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.66, unit * 0.82, unit * 0.04), shellMaterial);
      rwPlate.position.set(rearWingX - unit * 0.04, axleY + unit * 0.68, side * trackHalfZ * 0.78);
      bodyShellGroup.add(rwPlate);
    }
    const rainLight = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.08, unit * 0.12, unit * 0.10), taillightGlow);
    rainLight.position.set(rearWingX + unit * 0.12, groundY + unit * 0.34, 0);
    bodyShellGroup.add(rainLight);

    // Modern Halo titanium hoop for 2018+ F1 cars.
    if (MODERN_HALO_F1_IDS.has(vehicle.id)) {
      const haloPillar = new THREE.Mesh(new THREE.CylinderGeometry(unit * 0.032, unit * 0.038, unit * 0.36, 10), darkCarbon);
      haloPillar.position.set(engineCenter.x - unit * 1.55, axleY + unit * 0.62, 0);
      haloPillar.rotation.z = -0.35;
      chassisStructural.add(haloPillar);
      const haloRing = new THREE.Mesh(new THREE.TorusGeometry(unit * 0.48, unit * 0.034, 8, 22, Math.PI * 1.15), darkCarbon);
      haloRing.rotation.x = Math.PI / 2;
      haloRing.rotation.z = Math.PI * 0.42;
      haloRing.position.set(engineCenter.x - unit * 1.16, axleY + unit * 0.78, 0);
      chassisStructural.add(haloRing);
    }
  } else {
    // Closed-wheel cars: Le Mans Prototype (`prototype`), Mid-Engine Supercar (`midSupercar`), or Front-Engine Coupe (`frontCoupe`).
    const isProto = archetype === "prototype";
    const isMid = archetype === "midSupercar" || isProto;
    const wheelR = unit * (isProto ? 0.76 : 0.78);
    groundY = Math.min(engineBounds.min.y - unit * 0.24, engineCenter.y - wheelR * 0.92);
    const axleY = groundY + wheelR;

    const frontX = isMid ? engineCenter.x - unit * 2.95 : engineCenter.x - unit * 0.55;
    const rearX = isMid
      ? Math.max(engineCenter.x + unit * 0.95, engineBounds.max.x - unit * 0.15)
      : Math.max(engineCenter.x + unit * 2.85, engineBounds.max.x + unit * 0.22);
    const bodyWidth = Math.max(unit * 2.45, engineSize.z * 1.48);
    const halfTrack = bodyWidth * 0.50;
    rearContactPatch = new THREE.Vector3(rearX, groundY + unit * 0.06, 0);
    smokeOrigin = new THREE.Vector3(rearX + unit * 0.95, groundY + unit * 0.28, 0);

    for (const side of [-1, 1]) {
      addWheelAssembly(frontX, axleY, side * halfTrack, wheelR, unit * 0.46, true, false);
      addWheelAssembly(rearX, axleY, side * (halfTrack * 1.03), wheelR * 1.03, unit * 0.54, false, false);
    }

    const noseX = frontX - unit * 1.08;
    const tailX = rearX + unit * 0.96;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(tailX - noseX, unit * 0.07, bodyWidth * 1.04), darkCarbon);
    floor.position.set((noseX + tailX) * 0.5, groundY + unit * 0.18, 0);
    chassisStructural.add(floor);

    const roofApexX = isMid ? (frontX + engineCenter.x) * 0.50 - unit * 0.15 : (engineCenter.x + rearX) * 0.46;
    const roofY = axleY + unit * (isProto ? 0.92 : 1.18);
    const hoodY = isMid ? axleY + unit * 0.36 : Math.max(axleY + unit * 0.58, engineBounds.max.y + unit * 0.14);
    const deckY = isMid ? Math.max(axleY + unit * 0.56, engineBounds.max.y + unit * 0.12) : axleY + unit * 0.62;

    // Full-width lower body shell.
    extrudeLatheProfile([
      [noseX, groundY + unit * 0.22],
      [noseX + unit * 0.18, axleY + unit * (isProto ? 0.18 : 0.34)],
      [frontX + unit * 0.35, hoodY],
      [roofApexX, deckY + unit * 0.14],
      [rearX, deckY],
      [tailX, axleY + unit * 0.46],
      [tailX - unit * 0.06, groundY + unit * 0.24],
    ], bodyWidth, shellMaterial, bodyShellGroup);

    // Sculpted upper cabin / teardrop canopy.
    extrudeLatheProfile([
      [frontX + unit * (isMid ? 0.42 : 0.72), hoodY - unit * 0.04],
      [roofApexX - unit * 0.38, roofY],
      [roofApexX + unit * 0.48, roofY - unit * 0.04],
      [rearX - unit * (isProto ? 0.15 : 0.05), deckY - unit * 0.02],
    ], bodyWidth * (isProto ? 0.56 : 0.76), canopyMaterial, glassGroup);

    // Supercharger hood scoop for Roots V8 muscle cars (e.g., Challenger Hellcat).
    if (vehicle.supercharger?.whineStyle === "roots") {
      const scoop = new THREE.Mesh(new THREE.BoxGeometry(unit * 1.15, unit * 0.22, bodyWidth * 0.36), accentMaterial);
      scoop.position.set(engineCenter.x, hoodY + unit * 0.10, 0);
      bodyShellGroup.add(scoop);
    }

    // Dorsal shark fin & big endurance/GT rear wing for Prototypes, GT3, GT3 RS, Carrera GT, Supra, GT-R, RX-7.
    const hasRearWing = isProto || /gt3|gt4|rx-7|gt-r|supra|type-r|carrera-gt|svj|sto/i.test(vehicle.id);
    if (isProto && vehicle.id !== "mazda-787b") {
      extrudeLatheProfile([
        [roofApexX + unit * 0.35, roofY - unit * 0.04],
        [tailX - unit * 0.22, axleY + unit * 1.05],
        [tailX - unit * 0.22, deckY],
        [roofApexX + unit * 0.55, deckY],
      ], unit * 0.045, accentMaterial, bodyShellGroup);
    }
    if (hasRearWing) {
      const wingY = axleY + unit * (isProto ? 1.08 : 0.98);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.46, unit * 0.055, bodyWidth * 0.98), accentMaterial);
      wing.position.set(tailX - unit * 0.18, wingY, 0);
      wing.rotation.z = 0.11;
      bodyShellGroup.add(wing);
      for (const side of [-1, 1]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.24, wingY - deckY + unit * 0.1, unit * 0.04), darkCarbon);
        strut.position.set(tailX - unit * 0.20, (wingY + deckY) * 0.5, side * bodyWidth * 0.28);
        bodyShellGroup.add(strut);
      }
    }

    // Twin headlights & full-width / twin LED taillights.
    for (const side of [-1, 1]) {
      const headLamp = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.18, unit * 0.09, unit * 0.34), headlightGlow);
      headLamp.position.set(noseX + unit * 0.14, axleY + unit * 0.20, side * bodyWidth * 0.34);
      headLamp.rotation.z = -0.25;
      bodyShellGroup.add(headLamp);

      const tailLamp = new THREE.Mesh(new THREE.BoxGeometry(unit * 0.09, unit * 0.11, unit * 0.38), taillightGlow);
      tailLamp.position.set(tailX + unit * 0.01, axleY + unit * 0.38, side * bodyWidth * 0.33);
      bodyShellGroup.add(tailLamp);
    }
  }

  // Moving Asphalt / Track Straight beneath the tires.
  const roadGroup = new THREE.Group();
  const roadTexture = createRoadTexture();
  const roadMaterial = roadTexture
    ? new THREE.MeshStandardMaterial({ map: roadTexture, roughness: 0.88, metalness: 0.06 })
    : new THREE.MeshStandardMaterial({ color: 0x1b2229, roughness: 0.9, metalness: 0.05 });
  extraMaterials.push(roadMaterial);
  const roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(unit * 190, unit * 8.4), roadMaterial);
  roadMesh.rotation.x = -Math.PI / 2;
  roadMesh.position.set(0, groundY - unit * 0.01, 0);
  roadGroup.add(roadMesh);
  root.add(roadGroup);

  // Pooled 2-Stroke Blue-White Exhaust Smoke & Launch Tire Slip Smoke Puffs.
  const smokeGroup = new THREE.Group();
  root.add(smokeGroup);
  const smokeTexture = createSmokeTexture();
  const smokePuffs: SmokePuff[] = [];
  const smokeCount = 16;
  for (let i = 0; i < smokeCount; i += 1) {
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

  let wheelAngle = 0;
  let pitchRad = 0;
  let rollRad = 0;
  let lastSpeedMps = 0;
  let brakeHeat = 0;
  let roadScroll = 0;
  let smokeTimer = 0;
  let nextPuffIndex = 0;
  let currentShellMode: VehicleShellMode = "xray";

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
    shellMaterial.opacity = isSolid ? 1 : 0.31;
    shellMaterial.depthWrite = isSolid;
    shellMaterial.needsUpdate = true;

    accentMaterial.transparent = !isSolid;
    accentMaterial.opacity = isSolid ? 1 : 0.38;
    accentMaterial.depthWrite = isSolid;
    accentMaterial.needsUpdate = true;

    canopyMaterial.opacity = isSolid ? 0.62 : 0.24;
  }

  function attachEngine(engineGroup: THREE.Group) {
    pitchGroup.add(engineGroup);
  }

  // Scene units per real-world meter so Fly-by distance & road scroll match real velocity visually.
  const sceneUnitsPerMeter = (unit * 2.8) / 1.45;

  function update(
    state: SimulationState,
    dtSeconds: number,
    shellMode: VehicleShellMode,
    viewMode: CameraViewMode,
    flybyLongitudinalM: number,
  ): boolean {
    let changed = false;
    if (shellMode !== currentShellMode) {
      applyShellMode(shellMode);
      changed = true;
    }

    if (shellMode === "engine" && viewMode !== "flyby") {
      vehicleMover.position.set(0, 0, 0);
      pitchGroup.rotation.set(0, 0, 0);
      return changed;
    }

    const dt = Math.max(0, Math.min(0.08, dtSeconds));
    if (dt > 0) {
      // Wheel spin at true rolling speed (+Z rotation moves top of wheel toward -X nose).
      if (Math.abs(state.wheelAngularVelocity) > 0.01) {
        wheelAngle = (wheelAngle + state.wheelAngularVelocity * dt) % (2 * Math.PI);
        for (const wheel of spinningWheels) wheel.rotation.z = wheelAngle;
        changed = true;
      }

      // Longitudinal acceleration -> Brake Dive (+Z pitch) & Throttle Squat (-Z pitch).
      const rawAccelMps2 = (state.vehicleSpeed - lastSpeedMps) / Math.max(0.008, dt);
      lastSpeedMps = state.vehicleSpeed;
      const clampedAccelG = Math.max(-1.8, Math.min(1.6, rawAccelMps2 / 9.81));
      const pitchScale = archetype === "sportbike" ? 0.058 : archetype === "formula1" ? 0.016 : 0.030;
      const targetPitch = -clampedAccelG * pitchScale;
      const nextPitch = pitchRad + (targetPitch - pitchRad) * (1 - Math.exp(-dt / 0.095));

      // Subtle longitudinal crank torque reaction roll when revving V8 / Boxer / V10.
      const torqueNorm = state.engineOn ? state.combustionTorqueNm / Math.max(40, vehicle.physics.peakTorqueNm) : 0;
      const targetRoll = archetype === "frontCoupe" ? torqueNorm * 0.022 : 0;
      const nextRoll = rollRad + (targetRoll - rollRad) * (1 - Math.exp(-dt / 0.08));

      if (Math.abs(nextPitch - pitchRad) > 0.0004 || Math.abs(nextRoll - rollRad) > 0.0004) {
        pitchRad = nextPitch;
        rollRad = nextRoll;
        pitchGroup.rotation.z = pitchRad;
        pitchGroup.rotation.x = rollRad;
        changed = true;
      }

      // Brake disc frictional heating (proportional to brake * speed) & convective airflow cooling.
      const brakingPower = state.brake > 0.02 && state.vehicleSpeed > 1.5
        ? state.brake * Math.min(1.25, state.vehicleSpeed / 34)
        : 0;
      const targetDiscHeat = Math.min(1, brakingPower * 1.18);
      const discTau = targetDiscHeat > brakeHeat ? 0.36 : 1.75 / (0.28 + 0.85 * Math.min(1, state.vehicleSpeed / 55));
      const nextDiscHeat = brakeHeat + (targetDiscHeat - brakeHeat) * (1 - Math.exp(-dt / discTau));
      if (Math.abs(nextDiscHeat - brakeHeat) > 0.002) {
        brakeHeat = nextDiscHeat;
        frontDiscMat.emissiveIntensity = 1.65 * brakeHeat ** 1.25;
        rearDiscMat.emissiveIntensity = 0.92 * brakeHeat ** 1.35;
        changed = true;
      }

      // Road scrolling (stationary vehicle in orbit mode; moving vehicle along fixed straight in fly-by mode).
      if (viewMode === "flyby") {
        // Vehicle nose faces -X, so travelling from entry (-145m) to exit (+115m) places it at x = -s * scale.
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
          roadScroll = (roadScroll - state.vehicleSpeed * dt * 0.26) % 1;
          roadTexture.offset.x = roadScroll;
          changed = true;
        }
      }

      // 2-Stroke blue-white exhaust haze & 1st-gear full-throttle launch tire slip puffs.
      const twoStrokeSmoke = Boolean(vehicle.twoStroke) && state.engineOn
        ? 0.28 + 0.45 * state.throttle + (state.vehicleSpeed < 8 ? 0.25 : 0)
        : 0;
      const launchTireSmoke = state.engineOn && state.gear === 1 && state.throttle > 0.82 && state.vehicleSpeed > 0.5 && state.vehicleSpeed < 11
        ? 0.65
        : 0;
      const emitStrength = Math.max(twoStrokeSmoke, launchTireSmoke);
      smokeTimer += dt;
      if (emitStrength > 0.1 && smokeTimer >= 0.048) {
        smokeTimer = 0;
        const puff = smokePuffs[nextPuffIndex];
        nextPuffIndex = (nextPuffIndex + 1) % smokePuffs.length;
        const fromTire = launchTireSmoke > twoStrokeSmoke;
        const origin = fromTire ? rearContactPatch : smokeOrigin;
        puff.age = 0;
        puff.life = fromTire ? 0.55 : 0.46;
        puff.baseScale = unit * (fromTire ? 0.46 : 0.26) * (0.75 + 0.45 * emitStrength);
        puff.material.color.setHex(fromTire ? 0xebeff5 : 0xb5d4ff);
        puff.sprite.position.set(
          vehicleMover.position.x + origin.x,
          origin.y,
          origin.z + (Math.random() - 0.5) * unit * 0.14,
        );
        puff.vx = (viewMode === "flyby" ? 0.8 : 2.2 + state.vehicleSpeed * 0.18) * unit;
        puff.vy = (0.35 + Math.random() * 0.35) * unit;
        puff.vz = (Math.random() - 0.5) * 0.35 * unit;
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
        puff.sprite.scale.setScalar(puff.baseScale * (1 + 2.1 * progress));
        puff.material.opacity = 0.34 * (1 - progress) ** 1.4;
        changed = true;
      }
    }

    return changed;
  }

  function dispose() {
    roadTexture?.dispose();
    smokeTexture?.dispose();
  }

  applyShellMode("xray");

  return {
    root,
    vehicleMover,
    unit,
    groundY,
    sceneUnitsPerMeter,
    extraMaterials,
    attachEngine,
    applyShellMode,
    update,
    dispose,
  };
}
