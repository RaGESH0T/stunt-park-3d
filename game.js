import * as THREE from 'three';

/* ------------------------------------------------------------------ *
 *  STUNT PARK — a small 3D ramp driving game
 * ------------------------------------------------------------------ */

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xcfe8ff, 150, 640);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 2200);
camera.position.set(0, 5, -73);

const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;

/* Deterministic random so the scenery is the same on every load. */
let seed = 20261220;
function rand() {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
}

/* ------------------------------------------------------------------ *
 *  Lights
 * ------------------------------------------------------------------ */

const hemi = new THREE.HemisphereLight(0xdff2ff, 0x5c7d4a, 1.15);
scene.add(hemi);

const sunLight = new THREE.DirectionalLight(0xfff0d2, 2.6);
sunLight.position.set(58, 96, 42);
sunLight.target.position.set(0, 0, 0);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.left = -96;
sunLight.shadow.camera.right = 96;
sunLight.shadow.camera.top = 96;
sunLight.shadow.camera.bottom = -96;
sunLight.shadow.camera.near = 20;
sunLight.shadow.camera.far = 280;
sunLight.shadow.bias = -0.0005;
sunLight.shadow.normalBias = 0.03;
scene.add(sunLight, sunLight.target);

/* ------------------------------------------------------------------ *
 *  Sky, sun, clouds and distant mountains
 * ------------------------------------------------------------------ */

const sky = new THREE.Mesh(
  new THREE.SphereGeometry(1000, 32, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x2474d6) },
      horizonColor: { value: new THREE.Color(0xd6efff) }
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      varying vec3 vDir;
      void main() {
        float h = clamp(normalize(vDir).y, 0.0, 1.0);
        vec3 col = mix(horizonColor, topColor, pow(h, 0.55));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  })
);
sky.renderOrder = -100;
sky.frustumCulled = false;
scene.add(sky);

const sunDisc = new THREE.Mesh(
  new THREE.CircleGeometry(24, 40),
  new THREE.MeshBasicMaterial({ color: 0xfff6cf, fog: false, toneMapped: false })
);
sunDisc.position.set(310, 250, 520);
sunDisc.lookAt(0, 0, 0);
scene.add(sunDisc);

const cloudMat = new THREE.MeshBasicMaterial({
  color: 0xffffff, fog: false, toneMapped: false, transparent: true, opacity: 0.92, depthWrite: false
});
const cloudGeo = new THREE.SphereGeometry(1, 10, 7);
for (let i = 0; i < 11; i++) {
  const cloud = new THREE.Group();
  const puffs = 3 + Math.floor(rand() * 3);
  for (let p = 0; p < puffs; p++) {
    const puff = new THREE.Mesh(cloudGeo, cloudMat);
    puff.position.set((p - puffs / 2) * 11 + rand() * 5, rand() * 3.5, rand() * 8 - 4);
    const s = 8 + rand() * 8;
    puff.scale.set(s * 1.35, s * 0.62, s);
    cloud.add(puff);
  }
  const angle = rand() * Math.PI * 2;
  const radius = 180 + rand() * 300;
  cloud.position.set(Math.cos(angle) * radius, 62 + rand() * 42, Math.sin(angle) * radius);
  cloud.rotation.y = rand() * Math.PI;
  scene.add(cloud);
}

const mountainColors = [0x5b7fa8, 0x6a8fb5, 0x57789c, 0x6d8f9d, 0x6480aa];
const snowMat = new THREE.MeshStandardMaterial({ color: 0xf2f7ff, roughness: 0.9, flatShading: true });
for (let i = 0; i < 14; i++) {
  const angle = (i / 14) * Math.PI * 2 + (rand() - 0.5) * 0.25;
  const radius = 285 + rand() * 95;
  const height = 62 + rand() * 52;
  const width = 78 + rand() * 55;
  const mat = new THREE.MeshStandardMaterial({
    color: mountainColors[i % mountainColors.length], roughness: 1, flatShading: true
  });
  const mountain = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 6), mat);
  mountain.scale.set(width, height, width);
  mountain.position.set(Math.cos(angle) * radius, height / 2 - 2, Math.sin(angle) * radius);
  mountain.rotation.y = rand() * Math.PI;
  scene.add(mountain);

  if (height > 84) {
    const cap = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 6), snowMat);
    cap.scale.set(width * 0.34, height * 0.3, width * 0.34);
    cap.position.set(mountain.position.x, height * 0.85 - 2, mountain.position.z);
    cap.rotation.y = mountain.rotation.y;
    scene.add(cap);
  }
}

/* ------------------------------------------------------------------ *
 *  Ground and arena
 * ------------------------------------------------------------------ */

function makeSpeckleTexture(base, spread, repeatX, repeatY) {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let i = 0; i < size * size; i++) {
    const n = (rand() * 2 - 1) * spread;
    d[i * 4] = clamp(base[0] + n, 0, 255);
    d[i * 4 + 1] = clamp(base[1] + n, 0, 255);
    d[i * 4 + 2] = clamp(base[2] + n, 0, 255);
    d[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  for (let k = 0; k < 70; k++) {
    const shade = rand() > 0.5 ? 255 : 0;
    ctx.fillStyle = `rgba(${shade}, ${shade}, ${shade}, ${0.02 + rand() * 0.04})`;
    ctx.fillRect(rand() * size, rand() * size, 1 + rand() * 5, 1 + rand() * 5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

const grassTex = makeSpeckleTexture([108, 158, 78], 17, 64, 64);
const grass = new THREE.Mesh(
  new THREE.PlaneGeometry(1200, 1200),
  new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1 })
);
grass.rotation.x = -Math.PI / 2;
grass.position.y = -0.04;
grass.receiveShadow = true;
scene.add(grass);

const asphaltTex = makeSpeckleTexture([58, 66, 80], 11, 15, 15);
const arena = new THREE.Mesh(
  new THREE.PlaneGeometry(164, 164),
  new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.94, metalness: 0.04 })
);
arena.rotation.x = -Math.PI / 2;
arena.receiveShadow = true;
scene.add(arena);

function addGroundStrip(w, d, x, z, color, opacity = 0.8, y = 0.012) {
  const strip = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: false })
  );
  strip.rotation.x = -Math.PI / 2;
  strip.position.set(x, y, z);
  strip.renderOrder = 1;
  scene.add(strip);
  return strip;
}

/* White outline inside the arena. */
addGroundStrip(0.22, 156, -78.2, 0, 0xf4f8ff, 0.4);
addGroundStrip(0.22, 156, 78.2, 0, 0xf4f8ff, 0.4);
addGroundStrip(156, 0.22, 0, -78.2, 0xf4f8ff, 0.4);
addGroundStrip(156, 0.22, 0, 78.2, 0xf4f8ff, 0.4);

/* Start / finish checker line. */
function makeCheckerTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 64;
  const ctx = c.getContext('2d');
  const cols = 16, rows = 2, cw = 512 / cols, ch = 64 / rows;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      ctx.fillStyle = (r + col) % 2 === 0 ? '#f4f6f8' : '#151a22';
      ctx.fillRect(col * cw, r * ch, cw, ch);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

const startLine = new THREE.Mesh(
  new THREE.PlaneGeometry(14, 2.5),
  new THREE.MeshBasicMaterial({ map: makeCheckerTexture(), transparent: true, depthWrite: false })
);
startLine.rotation.x = -Math.PI / 2;
startLine.position.set(0, 0.014, -54.5);
startLine.renderOrder = 1;
scene.add(startLine);

/* Red and white barrier blocks around the arena. */
const redMat = new THREE.MeshStandardMaterial({ color: 0xe34a3d, roughness: 0.62 });
const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf3f0e4, roughness: 0.68 });
const WALL = 82.2;
for (let i = 0; i < 26; i++) {
  const t = -82 + (i + 0.5) * (164 / 26);
  const mat = i % 2 === 0 ? redMat : whiteMat;
  for (const side of [-1, 1]) {
    const blockX = new THREE.Mesh(new THREE.BoxGeometry(6.24, 1.0, 0.8), mat);
    blockX.position.set(t, 0.5, side * WALL);
    blockX.castShadow = true;
    blockX.receiveShadow = true;
    scene.add(blockX);

    const blockZ = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.0, 6.24), mat);
    blockZ.position.set(side * WALL, 0.5, t);
    blockZ.castShadow = true;
    blockZ.receiveShadow = true;
    scene.add(blockZ);
  }
}

/* ------------------------------------------------------------------ *
 *  Trees around the outside
 * ------------------------------------------------------------------ */

const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 0.95 });
const leafMats = [
  new THREE.MeshStandardMaterial({ color: 0x3e8f4a, roughness: 0.9, flatShading: true }),
  new THREE.MeshStandardMaterial({ color: 0x4fa656, roughness: 0.9, flatShading: true }),
  new THREE.MeshStandardMaterial({ color: 0x2f7f48, roughness: 0.9, flatShading: true })
];
const trunkGeo = new THREE.CylinderGeometry(0.3, 0.48, 3, 7);
const leafGeoLow = new THREE.ConeGeometry(2.2, 4.6, 7);
const leafGeoHigh = new THREE.ConeGeometry(1.55, 3.6, 7);

function addTree(x, z, scale) {
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.y = 1.5;
  const low = new THREE.Mesh(leafGeoLow, leafMats[Math.floor(rand() * leafMats.length)]);
  low.position.y = 4.2;
  const high = new THREE.Mesh(leafGeoHigh, leafMats[Math.floor(rand() * leafMats.length)]);
  high.position.y = 6.5;
  tree.add(trunk, low, high);
  tree.position.set(x, -0.04, z);
  tree.scale.setScalar(scale);
  tree.rotation.y = rand() * Math.PI;
  scene.add(tree);
}

for (let x = -118; x <= 118; x += 13) {
  for (const side of [-1, 1]) {
    if (rand() < 0.16) continue;
    addTree(x + (rand() - 0.5) * 5, side * (92 + rand() * 26), 0.8 + rand() * 0.65);
  }
}
for (let z = -92; z <= 92; z += 13) {
  for (const side of [-1, 1]) {
    if (rand() < 0.16) continue;
    addTree(side * (93 + rand() * 26), z + (rand() - 0.5) * 5, 0.8 + rand() * 0.65);
  }
}

/* ------------------------------------------------------------------ *
 *  Ramps
 * ------------------------------------------------------------------ */

const rampDefs = [
  { name: 'Launch', x: 0, z: -22, yaw: 0, width: 11, profile: [[0, 0], [20, 5.5]], roof: 0xff7b2f },
  { name: 'Landing', x: 0, z: 24, yaw: 0, width: 15, profile: [[0, 5.5], [26, 0]], roof: 0x2aa5ff },
  { name: 'Mega', x: -38, z: -36, yaw: 0, width: 13, profile: [[0, 0], [28, 8.0]], roof: 0xff4d6d },
  { name: 'Tabletop', x: 38, z: -30, yaw: 0, width: 12, profile: [[0, 0], [10, 4.0], [22, 4.0]], roof: 0xffc83d },
  { name: 'Kicker A', x: 28, z: 26, yaw: -0.5, width: 8.5, profile: [[0, 0], [12, 2.5]], roof: 0x2fe0a0 },
  { name: 'Kicker B', x: -25, z: 26, yaw: 0.5, width: 8.5, profile: [[0, 0], [12, 2.5]], roof: 0x2fe0a0 }
];

for (const def of rampDefs) {
  def.length = def.profile[def.profile.length - 1][0];
  def.height = Math.max(...def.profile.map((p) => p[1]));
  def.sin = Math.sin(def.yaw);
  def.cos = Math.cos(def.yaw);
}

const sideMat = new THREE.MeshStandardMaterial({ color: 0x27313d, roughness: 0.7, metalness: 0.15 });
const stripeMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false });

function profileHeight(profile, u) {
  for (let i = 0; i < profile.length - 1; i++) {
    const a = profile[i], b = profile[i + 1];
    if (u >= a[0] && u <= b[0]) {
      const t = (u - a[0]) / (b[0] - a[0]);
      return a[1] + (b[1] - a[1]) * t;
    }
  }
  return 0;
}

function groundHeight(x, z) {
  let height = 0;
  for (const r of rampDefs) {
    const dx = x - r.x, dz = z - r.z;
    const u = dx * r.sin + dz * r.cos;
    const w = dx * r.cos - dz * r.sin;
    if (u < 0 || u > r.length || Math.abs(w) > r.width / 2) continue;
    const h = profileHeight(r.profile, u);
    if (h > height) height = h;
  }
  return height;
}

function createRamp(def) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  for (let i = 1; i < def.profile.length; i++) shape.lineTo(def.profile[i][0], def.profile[i][1]);
  shape.lineTo(def.length, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: def.width, bevelEnabled: false, curveSegments: 1 });
  geo.rotateY(-Math.PI / 2);
  geo.translate(def.width / 2, 0, 0);

  const roofMat = new THREE.MeshStandardMaterial({ color: def.roof, roughness: 0.5, metalness: 0.12 });
  const mesh = new THREE.Mesh(geo, [sideMat, roofMat]);
  mesh.position.set(def.x, 0, def.z);
  mesh.rotation.y = def.yaw;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);

  /* A thin white centre stripe on each ramp surface segment. */
  for (let i = 0; i < def.profile.length - 1; i++) {
    const a = def.profile[i], b = def.profile[i + 1];
    const du = b[0] - a[0], dy = b[1] - a[1];
    const segLen = Math.hypot(du, dy);
    const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.55, segLen * 0.86), stripeMat);
    stripe.rotation.x = -Math.PI / 2 - Math.atan2(dy, du);
    stripe.position.set(0, a[1] + dy * 0.5 + 0.025, a[0] + du * 0.5);
    stripe.renderOrder = 1;
    mesh.add(stripe);
  }
}

for (const def of rampDefs) createRamp(def);

/* ------------------------------------------------------------------ *
 *  Golden rings
 * ------------------------------------------------------------------ */

const ringGeo = new THREE.TorusGeometry(1.55, 0.17, 10, 32);
const ringMat = new THREE.MeshStandardMaterial({
  color: 0xffd23f, emissive: 0xff8a00, emissiveIntensity: 0.8, metalness: 0.65, roughness: 0.22
});
const rings = [];

function addRing(x, y, z, yaw = 0, radius = 2.5) {
  const mesh = new THREE.Mesh(ringGeo, ringMat);
  mesh.position.set(x, y, z);
  mesh.rotation.y = yaw;
  mesh.castShadow = true;
  scene.add(mesh);
  rings.push({ x, baseY: y, z, yaw, radius, mesh, collected: false, phase: rings.length * 0.83 });
}

/* Centre jump. */
[[6, 8.1], [14, 8.9], [22, 8.8], [30, 8.4]].forEach(([z, y]) => addRing(0, y, z, 0, 2.6));
/* Mega ramp jump. */
[[0, 10.9], [10, 12.3], [20, 12.6], [30, 11.9]].forEach(([z, y]) => addRing(-38, y, z, 0, 2.8));
/* Tabletop jump. */
[[-4, 5.0], [2, 4.4], [8, 3.5], [14, 2.4]].forEach(([z, y]) => addRing(38, y, z, 0, 2.4));
/* The two angled kickers. */
for (const kicker of [{ x: 28, z: 26, yaw: -0.5 }, { x: -25, z: 26, yaw: 0.5 }]) {
  const len = 12, s = Math.sin(kicker.yaw), c = Math.cos(kicker.yaw);
  const ex = kicker.x + s * len, ez = kicker.z + c * len;
  [[6, 4.4], [13, 4.8], [20, 4.6]].forEach(([dist, y]) => addRing(ex + s * dist, y, ez + c * dist, kicker.yaw, 2.5));
}
document.getElementById('ringTotal').textContent = String(rings.length);

/* ------------------------------------------------------------------ *
 *  Boost pads
 * ------------------------------------------------------------------ */

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function makePadTexture() {
  const c = document.createElement('canvas');
  c.width = 140;
  c.height = 320;
  const ctx = c.getContext('2d');
  roundedRect(ctx, 5, 5, 130, 310, 24);
  ctx.fillStyle = 'rgba(4, 22, 34, 0.92)';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#ffb703';
  ctx.stroke();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const cy of [86, 162, 238]) {
    ctx.beginPath();
    ctx.moveTo(30, cy + 28);
    ctx.lineTo(70, cy - 24);
    ctx.lineTo(110, cy + 28);
    ctx.lineWidth = 15;
    ctx.strokeStyle = '#ff9f1c';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(32, cy + 27);
    ctx.lineTo(70, cy - 21);
    ctx.lineTo(108, cy + 27);
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#fff0b3';
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

const padTex = makePadTexture();
const padMat = new THREE.MeshBasicMaterial({ map: padTex, transparent: true, depthWrite: false, toneMapped: false });
const padGlowMat = new THREE.MeshBasicMaterial({ color: 0xffb703, transparent: true, opacity: 0.16, depthWrite: false });
const padGeo = new THREE.PlaneGeometry(4.4, 10);
padGeo.rotateX(-Math.PI / 2);
const pads = [
  { x: 0, z: -41, yaw: 0, length: 10, width: 4.4 },
  { x: -38, z: -48, yaw: 0, length: 10, width: 4.4 },
  { x: 38, z: -53, yaw: 0, length: 10, width: 4.4 }
];
for (const pad of pads) {
  const glowGeo = new THREE.PlaneGeometry(5.0, 10.6);
  glowGeo.rotateX(-Math.PI / 2);
  const glow = new THREE.Mesh(glowGeo, padGlowMat);
  glow.position.set(pad.x, 0.02, pad.z);
  glow.rotation.y = pad.yaw + Math.PI;
  glow.renderOrder = 2;
  scene.add(glow);

  const mesh = new THREE.Mesh(padGeo, padMat);
  mesh.position.set(pad.x, 0.035, pad.z);
  mesh.rotation.y = pad.yaw + Math.PI;
  mesh.renderOrder = 3;
  scene.add(mesh);
}

/* ------------------------------------------------------------------ *
 *  The car
 * ------------------------------------------------------------------ */

const carRoot = new THREE.Group();
carRoot.rotation.order = 'YXZ';
scene.add(carRoot);

const carPaint = new THREE.MeshStandardMaterial({ color: 0xff5b2e, roughness: 0.32, metalness: 0.35 });
const carDark = new THREE.MeshStandardMaterial({ color: 0x1b222c, roughness: 0.6, metalness: 0.3 });
const carGlass = new THREE.MeshStandardMaterial({ color: 0x132b3d, roughness: 0.12, metalness: 0.6 });
const carWhite = new THREE.MeshStandardMaterial({ color: 0xf7f7f2, roughness: 0.4, metalness: 0.1 });
const headMat = new THREE.MeshStandardMaterial({ color: 0xfff8dc, emissive: 0xffe6a0, emissiveIntensity: 2.0, roughness: 0.3 });
const tailMat = new THREE.MeshStandardMaterial({ color: 0xff3b30, emissive: 0xff2418, emissiveIntensity: 1.8, roughness: 0.3 });
const tireMat = new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.9 });
const rimMat = new THREE.MeshStandardMaterial({ color: 0xd3dae3, roughness: 0.28, metalness: 0.85 });

function carBox(w, h, d, mat, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  carRoot.add(mesh);
  return mesh;
}

/* Chassis, body and trim. The car faces local +Z. */
carBox(1.88, 0.26, 3.85, carDark, 0, 0.56, 0);
carBox(2.02, 0.46, 3.95, carPaint, 0, 0.86, 0);
carBox(1.95, 0.2, 0.24, carDark, 0, 0.64, 2.06);
carBox(1.95, 0.2, 0.24, carDark, 0, 0.64, -2.06);
carBox(0.16, 0.022, 1.32, carWhite, -0.23, 1.102, 1.24);
carBox(0.16, 0.022, 1.32, carWhite, 0.23, 1.102, 1.24);
carBox(1.6, 0.46, 1.72, carGlass, 0, 1.32, -0.28);
carBox(1.47, 0.13, 1.3, carPaint, 0, 1.57, -0.34);
carBox(0.09, 0.38, 0.14, carDark, -0.66, 1.29, -1.84);
carBox(0.09, 0.38, 0.14, carDark, 0.66, 1.29, -1.84);
carBox(2.0, 0.09, 0.44, carDark, 0, 1.5, -1.92);
carBox(0.06, 0.22, 0.5, carDark, -1.0, 1.49, -1.92);
carBox(0.06, 0.22, 0.5, carDark, 1.0, 1.49, -1.92);
carBox(0.4, 0.13, 0.05, headMat, -0.66, 0.93, 2.008);
carBox(0.4, 0.13, 0.05, headMat, 0.66, 0.93, 2.008);
carBox(0.42, 0.13, 0.05, tailMat, -0.68, 0.94, -2.008);
carBox(0.42, 0.13, 0.05, tailMat, 0.68, 0.94, -2.008);

/* Wheels: cylinder axis turned to point along local X. */
const WHEEL_RADIUS = 0.44;
const wheelGeo = new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, 0.36, 18);
wheelGeo.rotateZ(Math.PI / 2);
const rimGeo = new THREE.CylinderGeometry(0.25, 0.25, 0.375, 12);
rimGeo.rotateZ(Math.PI / 2);
const frontWheels = [];
const allWheels = [];
for (const [x, z, isFront] of [[-1.0, 1.32, true], [1.0, 1.32, true], [-1.0, -1.32, false], [1.0, -1.32, false]]) {
  const wheel = new THREE.Group();
  wheel.position.set(x, WHEEL_RADIUS, z);
  wheel.rotation.order = 'YXZ';
  const tire = new THREE.Mesh(wheelGeo, tireMat);
  tire.castShadow = true;
  const rim = new THREE.Mesh(rimGeo, rimMat);
  wheel.add(tire, rim);
  carRoot.add(wheel);
  allWheels.push(wheel);
  if (isFront) frontWheels.push(wheel);
}

/* Exhaust flames, shown while a boost is active. */
const flameMat = new THREE.MeshBasicMaterial({ color: 0xffa22e, transparent: true, opacity: 0.9, toneMapped: false, depthWrite: false });
const flameGeo = new THREE.ConeGeometry(0.19, 0.95, 8);
flameGeo.rotateX(-Math.PI / 2);
const flames = [-0.44, 0.44].map((x) => {
  const flame = new THREE.Mesh(flameGeo, flameMat);
  flame.position.set(x, 0.62, -2.35);
  flame.visible = false;
  carRoot.add(flame);
  return flame;
});

/* ------------------------------------------------------------------ *
 *  HUD references and input
 * ------------------------------------------------------------------ */

const speedEl = document.getElementById('speed');
const speedLabelEl = document.getElementById('speedLabel');
const speedoEl = document.getElementById('speedo');
const boostFillEl = document.getElementById('boostFill');
const ringCountEl = document.getElementById('ringCount');
const bestAirEl = document.getElementById('bestAir');
const statsEl = document.getElementById('stats');
const toastEl = document.getElementById('toast');
const hintEl = document.getElementById('hint');

const keys = Object.create(null);
const CONTROL_CODES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyR']);

window.addEventListener('keydown', (e) => {
  if (CONTROL_CODES.has(e.code)) {
    e.preventDefault();
    if (e.code === 'KeyR' && !e.repeat) resetCar();
  }
  keys[e.code] = true;
});

window.addEventListener('keyup', (e) => {
  if (CONTROL_CODES.has(e.code)) e.preventDefault();
  keys[e.code] = false;
});

window.addEventListener('blur', () => {
  for (const key in keys) keys[key] = false;
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) for (const key in keys) keys[key] = false;
});

let toastTimer = 0;
function showToast(text, kind = 'air') {
  toastEl.textContent = text;
  toastEl.classList.remove('show', 'ring');
  if (kind === 'ring') toastEl.classList.add('ring');
  void toastEl.offsetWidth;
  toastEl.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), kind === 'ring' ? 700 : 1200);
}

/* ------------------------------------------------------------------ *
 *  Physics
 * ------------------------------------------------------------------ */

const FIXED_DT = 1 / 120;
const GRAVITY = 9.81;
const MAX_SPEED = 25;        // m/s, normal top speed (~90 km/h)
const BOOST_SPEED = 30;      // m/s, top speed with a boost (~108 km/h)
const ACCEL = 12.5;
const BOOST_ACCEL = 21;
const BRAKE = 24;
const REVERSE_ACCEL = 9;
const REVERSE_MAX = 8;
const COAST = 2.5;
const TURN_RATE = 2.35;
const BOOST_TIME = 1.35;
const MAX_CLIMB_SLOPE = 0.85;
const LAUNCH_DROP_SLOPE = 1.05;
const LIMIT = 80.1;
const START = { x: 0, z: -62, yaw: 0 };

const state = {
  x: START.x, y: 0, z: START.z, yaw: START.yaw,
  speed: 0, vy: 0, grounded: true, airTime: 0, boostTimer: 0, climbRate: 0,
  visPitch: 0, visRoll: 0
};
const stats = { rings: 0, bestAir: 0 };

function resetCar(quiet = false) {
  state.x = START.x;
  state.z = START.z;
  state.y = 0;
  state.yaw = START.yaw;
  state.speed = 0;
  state.vy = 0;
  state.grounded = true;
  state.airTime = 0;
  state.boostTimer = 0;
  state.climbRate = 0;
  state.visPitch = 0;
  state.visRoll = 0;
  wheelSpin = 0;
  steerVis = 0;
  snapCamera = true;
  if (!quiet) showToast('BACK TO START', 'air');
}

function collectRings() {
  for (const ring of rings) {
    if (ring.collected) continue;
    const dx = state.x - ring.x;
    const dy = state.y + 0.9 - ring.baseY;
    const dz = state.z - ring.z;
    if (dx * dx + dy * dy + dz * dz < ring.radius * ring.radius) {
      ring.collected = true;
      ring.mesh.visible = false;
      stats.rings++;
      ringCountEl.textContent = String(stats.rings);
      statsEl.classList.remove('pulse');
      void statsEl.offsetWidth;
      statsEl.classList.add('pulse');
      showToast('+1 RING', 'ring');
    }
  }
}

function stepPhysics(dt) {
  const throttle = ((keys.KeyW || keys.ArrowUp) ? 1 : 0) - ((keys.KeyS || keys.ArrowDown) ? 1 : 0);
  const steer = ((keys.KeyD || keys.ArrowRight) ? 1 : 0) - ((keys.KeyA || keys.ArrowLeft) ? 1 : 0);
  const boosting = state.boostTimer > 0;
  if (boosting) state.boostTimer = Math.max(0, state.boostTimer - dt);

  /* ---- Speed ---- */
  if (state.grounded) {
    const top = (boosting && throttle >= 0) ? BOOST_SPEED : MAX_SPEED;

    if (throttle > 0) {
      if (state.speed < 0) {
        state.speed = Math.min(0, state.speed + BRAKE * dt);
      } else if (state.speed < top) {
        const push = boosting ? ACCEL + BOOST_ACCEL : ACCEL;
        state.speed = Math.min(top, state.speed + push * dt);
      }
    } else if (throttle < 0) {
      if (state.speed > 0.4) state.speed -= BRAKE * dt;
      else state.speed -= REVERSE_ACCEL * dt;
    } else if (state.speed < 0) {
      state.speed = Math.min(0, state.speed + BRAKE * dt);
    } else if (state.speed > 0) {
      if (boosting) {
        if (state.speed < BOOST_SPEED) state.speed = Math.min(BOOST_SPEED, state.speed + BOOST_ACCEL * dt);
        state.speed = Math.max(0, state.speed - 1.2 * dt);
      } else {
        const decel = COAST + 0.006 * state.speed * state.speed;
        state.speed = Math.max(0, state.speed - decel * dt);
      }
    }

    /* After a boost ends, ease back down to normal top speed. */
    if (state.speed > top) state.speed = Math.max(top, state.speed - 14 * dt);
    if (state.speed < -REVERSE_MAX) state.speed = -REVERSE_MAX;
  } else {
    state.speed -= state.speed * 0.04 * dt;
    if (state.speed > BOOST_SPEED) state.speed = Math.max(BOOST_SPEED, state.speed - 10 * dt);
  }

  /* ---- Steering ---- */
  const absSpeed = Math.abs(state.speed);
  const grip = Math.min(absSpeed / 4, 1);
  const speedFrac = Math.min(absSpeed / BOOST_SPEED, 1);
  const turn = TURN_RATE * grip * (1 - 0.48 * speedFrac) * (state.grounded ? 1 : 0.4);
  state.yaw += steer * Math.sign(state.speed || 1) * turn * dt;

  /* ---- Move forward along the heading ---- */
  const fx = Math.sin(state.yaw), fz = Math.cos(state.yaw);
  const ds = state.speed * dt;
  let nx = state.x + fx * ds;
  let nz = state.z + fz * ds;
  let hitWall = false;
  if (nx > LIMIT) { nx = LIMIT; hitWall = true; }
  else if (nx < -LIMIT) { nx = -LIMIT; hitWall = true; }
  if (nz > LIMIT) { nz = LIMIT; hitWall = true; }
  else if (nz < -LIMIT) { nz = -LIMIT; hitWall = true; }
  if (hitWall) {
    state.speed *= -0.25;
    if (Math.abs(state.speed) < 0.6) state.speed = 0;
  }
  const absMove = Math.abs(ds);

  /* ---- Ground, ramps, jumps ---- */
  if (state.grounded) {
    const gh = groundHeight(nx, nz);
    const climb = gh - state.y;

    if (climb > absMove * MAX_CLIMB_SLOPE + 0.06 && climb > 0.08) {
      /* A steep ramp side or face: bounce off it. */
      state.speed *= -0.25;
      if (Math.abs(state.speed) < 0.6) state.speed = 0;
    } else if (climb < -(absMove * LAUNCH_DROP_SLOPE + 0.06)) {
      /* The ground falls away: leave the ramp and fly. */
      state.x = nx;
      state.z = nz;
      state.grounded = false;
      state.vy = Math.max(0, state.climbRate);
      state.airTime = 0;
      state.climbRate = 0;
    } else {
      state.x = nx;
      state.z = nz;
      state.y = gh;
      state.climbRate = clamp(climb / dt, -16, 12);
    }
  } else {
    const oldX = state.x, oldZ = state.z;
    state.x = nx;
    state.z = nz;
    const gh = groundHeight(state.x, state.z);
    state.vy -= GRAVITY * dt;
    state.y += state.vy * dt;
    state.airTime += dt;

    if (state.y <= gh) {
      if (gh - state.y > 0.9) {
        /* Hit the tall side of a ramp in mid-air. */
        state.x = oldX;
        state.z = oldZ;
        state.speed *= -0.3;
      } else {
        const air = state.airTime;
        state.y = gh;
        state.vy = 0;
        state.grounded = true;
        state.airTime = 0;
        state.climbRate = 0;
        state.speed *= 0.97;
        if (air > stats.bestAir) {
          stats.bestAir = air;
          bestAirEl.textContent = air.toFixed(1);
        }
        if (air > 0.65) showToast(`NICE AIR! ${air.toFixed(1)}s`, 'air');
      }
    }
  }

  /* ---- Boost pads ---- */
  if (state.grounded) {
    for (const pad of pads) {
      const dx = state.x - pad.x, dz = state.z - pad.z;
      const c = Math.cos(pad.yaw), s = Math.sin(pad.yaw);
      const u = dx * s + dz * c;
      const w = dx * c - dz * s;
      if (Math.abs(u) <= pad.length / 2 + 0.1 && Math.abs(w) <= pad.width / 2 + 0.25) {
        if (state.speed >= 0) {
          state.boostTimer = Math.max(state.boostTimer, BOOST_TIME);
          if (state.speed < 14) state.speed = 14;
        }
        break;
      }
    }
  }

  collectRings();
}

/* ------------------------------------------------------------------ *
 *  Visual updates
 * ------------------------------------------------------------------ */

let wheelSpin = 0;
let steerVis = 0;
let snapCamera = true;
let elapsed = 0;
const STEER_MAX = 0.42;
const camLook = new THREE.Vector3(0, 1.4, -58);
const hud = { kmh: -1, label: '', boosting: false, fill: -1 };

function updateCarPose(dt) {
  const fx = Math.sin(state.yaw), fz = Math.cos(state.yaw);
  const rx = Math.cos(state.yaw), rz = -Math.sin(state.yaw);
  let targetPitch, targetRoll;

  if (state.grounded) {
    const fh = clamp(groundHeight(state.x + fx * 1.35, state.z + fz * 1.35) - state.y, -0.8, 0.8);
    const rh = clamp(groundHeight(state.x - fx * 1.35, state.z - fz * 1.35) - state.y, -0.8, 0.8);
    const rrh = clamp(groundHeight(state.x + rx * 0.82, state.z + rz * 0.82) - state.y, -0.35, 0.35);
    const lh = clamp(groundHeight(state.x - rx * 0.82, state.z - rz * 0.82) - state.y, -0.35, 0.35);
    targetPitch = -Math.atan2(fh - rh, 2.7);
    targetRoll = Math.atan2(rrh - lh, 1.64);
  } else {
    targetPitch = -Math.atan2(state.vy, Math.max(Math.abs(state.speed), 7)) * 0.85;
    targetRoll = 0;
  }

  const pk = 1 - Math.exp(-dt * (state.grounded ? 11 : 4));
  const rk = 1 - Math.exp(-dt * (state.grounded ? 10 : 4));
  state.visPitch += (targetPitch - state.visPitch) * pk;
  state.visRoll += (targetRoll - state.visRoll) * rk;

  carRoot.position.set(state.x, state.y, state.z);
  carRoot.rotation.set(state.visPitch, state.yaw, state.visRoll, 'YXZ');

  /* Wheels */
  wheelSpin += (state.speed * dt) / WHEEL_RADIUS;
  const steer = ((keys.KeyD || keys.ArrowRight) ? 1 : 0) - ((keys.KeyA || keys.ArrowLeft) ? 1 : 0);
  steerVis += (steer * STEER_MAX - steerVis) * (1 - Math.exp(-dt * 12));
  for (const wheel of allWheels) wheel.rotation.x = wheelSpin;
  for (const wheel of frontWheels) wheel.rotation.y = steerVis;

  /* Exhaust flames */
  const flaming = state.boostTimer > 0 && state.speed > 1;
  for (const flame of flames) {
    flame.visible = flaming;
    if (flaming) {
      flame.scale.set(0.85 + Math.random() * 0.25, 0.85 + Math.random() * 0.25, 0.75 + Math.random() * 0.65);
    }
  }
}

function updateRingVisuals(time) {
  for (const ring of rings) {
    if (ring.collected) continue;
    ring.mesh.position.y = ring.baseY + Math.sin(time * 2.1 + ring.phase) * 0.28;
    ring.mesh.rotation.y = ring.yaw + Math.sin(time * 1.6 + ring.phase) * 0.22;
    ring.mesh.scale.setScalar(1 + Math.sin(time * 3.2 + ring.phase) * 0.045);
  }
  ringMat.emissiveIntensity = 0.72 + Math.sin(time * 4.2) * 0.25;
  padMat.color.setScalar(0.86 + 0.14 * Math.sin(time * 5.2));
}

function updateCamera(dt) {
  const fx = Math.sin(state.yaw), fz = Math.cos(state.yaw);
  const speedFrac = Math.min(Math.abs(state.speed) / BOOST_SPEED, 1);
  const boosting = state.boostTimer > 0;
  const dist = 9.6 + speedFrac * 2.4;
  const height = 4.4 + speedFrac * 0.9;

  const desiredX = state.x - fx * dist;
  const desiredY = state.y * 0.78 + height;
  const desiredZ = state.z - fz * dist;
  const ahead = 3.4 + speedFrac * 2.6;
  const lookX = state.x + fx * ahead;
  const lookY = state.y * 0.88 + 1.5;
  const lookZ = state.z + fz * ahead;
  const snapped = snapCamera;

  if (snapped) {
    camera.position.set(desiredX, desiredY, desiredZ);
    camLook.set(lookX, lookY, lookZ);
    snapCamera = false;
  } else {
    const pk = 1 - Math.exp(-dt * 4.8);
    camera.position.x += (desiredX - camera.position.x) * pk;
    camera.position.y += (desiredY - camera.position.y) * pk;
    camera.position.z += (desiredZ - camera.position.z) * pk;
    camera.position.x = clamp(camera.position.x, -80.6, 80.6);
    camera.position.z = clamp(camera.position.z, -80.6, 80.6);
    camera.position.y = Math.max(camera.position.y, 2.2);
    const lk = 1 - Math.exp(-dt * 7);
    camLook.x += (lookX - camLook.x) * lk;
    camLook.y += (lookY - camLook.y) * lk;
    camLook.z += (lookZ - camLook.z) * lk;
  }
  camera.lookAt(camLook);

  const targetFov = 60 + (boosting ? 7 : 0) + speedFrac * 2.5;
  if (snapped) camera.fov = targetFov;
  else camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-dt * 4));
  camera.updateProjectionMatrix();
}

function updateHud() {
  const kmh = Math.round(Math.abs(state.speed) * 3.6);
  if (kmh !== hud.kmh) {
    speedEl.textContent = String(kmh);
    hud.kmh = kmh;
  }

  let label;
  if (!state.grounded) label = `AIR ${state.airTime.toFixed(1)}s`;
  else if (state.boostTimer > 0) label = 'BOOST';
  else if (Math.abs(state.speed) < 0.4) label = 'READY';
  else if (state.speed < 0) label = 'REVERSE';
  else label = 'DRIVE';
  if (label !== hud.label) {
    speedLabelEl.textContent = label;
    hud.label = label;
  }

  const boosting = state.boostTimer > 0;
  if (boosting !== hud.boosting) {
    speedoEl.classList.toggle('boosting', boosting);
    hud.boosting = boosting;
  }

  const fill = Math.round(clamp(state.boostTimer / BOOST_TIME, 0, 1) * 100);
  if (fill !== hud.fill) {
    boostFillEl.style.width = `${fill}%`;
    hud.fill = fill;
  }
}

function updateVisuals(dt, time) {
  updateCarPose(dt);
  updateRingVisuals(time);
  updateCamera(dt);
  updateHud();
}

/* ------------------------------------------------------------------ *
 *  Resize and main loop
 * ------------------------------------------------------------------ */

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
});

let lastNow = performance.now();
let accumulator = 0;

function frame(now) {
  const dt = Math.min((now - lastNow) / 1000, 0.05);
  lastNow = now;
  accumulator += dt;
  let steps = 0;
  while (accumulator >= FIXED_DT && steps < 8) {
    stepPhysics(FIXED_DT);
    accumulator -= FIXED_DT;
    steps++;
  }
  if (steps === 8) accumulator = 0;

  elapsed += dt;
  updateVisuals(dt, elapsed);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

resetCar(true);
updateVisuals(0, 0);
window.setTimeout(() => hintEl.classList.add('fade'), 12000);
requestAnimationFrame(frame);

/* Small hook for debugging and automated checks. */
window.__stunt = { state, stats, keys, rings, pads, ramps: rampDefs, resetCar, stepPhysics, groundHeight, FIXED_DT };
