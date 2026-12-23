import * as THREE from 'three';
import { clamp, hash1D } from './mercuryMath';
import { sampleTerrain3D } from './mercury3dMath';
import { CRATERS_3D, SCARPS_3D, VENTS_3D, WORLD_RADIUS, type StoryBeacon, type VentDef3D } from './story';

export interface RegolithTextures {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export interface RockCollider {
  x: number;
  z: number;
  radius: number;
}

export interface VentRig {
  def: VentDef3D;
  group: THREE.Group;
  coreMat: THREE.MeshBasicMaterial;
  ringMat: THREE.MeshBasicMaterial;
  plume: THREE.Mesh;
  plumeMat: THREE.MeshBasicMaterial;
}

export interface RoverRig {
  root: THREE.Group;
  body: THREE.Group;
  wheels: THREE.Mesh[];
  commsDish: THREE.Group;
  radiatorMat: THREE.MeshStandardMaterial;
  solarMat: THREE.MeshStandardMaterial;
  headlampLight: THREE.SpotLight;
  beamConeLeft: THREE.Mesh;
  beamConeRight: THREE.Mesh;
  tailLightMat: THREE.MeshBasicMaterial;
  thrusterLeft: THREE.Mesh;
  thrusterRight: THREE.Mesh;
  shieldDome: THREE.Mesh;
  shieldMat: THREE.MeshBasicMaterial;
  contactShadow: THREE.Mesh;
  visorLightMat: THREE.MeshBasicMaterial;
}

export interface BeaconRig {
  def: StoryBeacon;
  group: THREE.Group;
  coreMat: THREE.MeshStandardMaterial;
  beamMat: THREE.MeshBasicMaterial;
  ringMat: THREE.MeshBasicMaterial;
  collar: THREE.Mesh;
  activated: boolean;
}

/**
 * Generates high-resolution tileable volcanic basalt regolith PBR maps
 * including a Sobel-derived tangent-space normalMap for razor-sharp raking sunlight.
 */
export function createRegolithTextures(maxAnisotropy: number): RegolithTextures {
  const size = 512;
  const heightField = new Float32Array(size * size);

  const colorCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  const normCanvas = document.createElement('canvas');
  colorCanvas.width = roughCanvas.width = normCanvas.width = size;
  colorCanvas.height = roughCanvas.height = normCanvas.height = size;

  const cCtx = colorCanvas.getContext('2d')!;
  const rCtx = roughCanvas.getContext('2d')!;
  const nCtx = normCanvas.getContext('2d')!;

  cCtx.fillStyle = '#6c6660';
  cCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#e6e6e6';
  rCtx.fillRect(0, 0, size, size);

  // Fill baseline height noise (wrapped periodically for seamless tiling)
  for (let y = 0; y < size; y++) {
    const ny = (y / size) * Math.PI * 2;
    for (let x = 0; x < size; x++) {
      const nx = (x / size) * Math.PI * 2;
      const coarse =
        Math.sin(nx * 2 + 0.4) * Math.cos(ny * 2 - 0.3) * 0.25 +
        Math.sin(nx * 5 - ny * 4) * 0.14 +
        Math.cos(nx * 11 + ny * 9) * 0.08;
      const grain = (hash1D(x * 13.3 + y * 57.7) - 0.5) * 0.26;
      heightField[y * size + x] = 0.5 + coarse + grain;
    }
  }

  // Stamp micro-grit pebbles & dark basalt flecks onto albedo + height
  for (let i = 0; i < 6500; i++) {
    const x = hash1D(i * 13.7 + 1) * size;
    const y = hash1D(i * 29.3 + 4) * size;
    const r = 0.7 + hash1D(i * 7.1) * 2.2;
    const shade = Math.round(88 + (hash1D(i * 41.9) - 0.5) * 62);
    cCtx.fillStyle = `rgb(${shade + 3}, ${shade + 1}, ${shade - 3})`;
    cCtx.fillRect(x, y, r, r);

    const rShade = Math.round(205 + hash1D(i * 19.4) * 48);
    rCtx.fillStyle = `rgb(${rShade},${rShade},${rShade})`;
    rCtx.fillRect(x, y, r, r);
  }

  // Stamp 75 tileable micrometeoroid impact craters with raised bright rims
  for (let i = 0; i < 75; i++) {
    const cx = hash1D(i * 19.1 + 7) * size;
    const cy = hash1D(i * 37.3 + 2) * size;
    const cr = 5 + hash1D(i * 53.7) * 22;

    // Color albedo crater bowl + faint bright ejecta rim
    const cGrad = cCtx.createRadialGradient(cx, cy, cr * 0.12, cx, cy, cr * 1.18);
    cGrad.addColorStop(0, 'rgba(62,58,54,0.34)');
    cGrad.addColorStop(0.68, 'rgba(84,79,74,0.18)');
    cGrad.addColorStop(0.84, 'rgba(182,175,166,0.28)');
    cGrad.addColorStop(1, 'rgba(130,124,118,0)');
    cCtx.fillStyle = cGrad;
    cCtx.beginPath();
    cCtx.arc(cx, cy, cr * 1.18, 0, Math.PI * 2);
    cCtx.fill();

    // Carve heightfield bowl with raised rim (with seamless wrap)
    const minY = Math.floor(cy - cr * 1.25);
    const maxY = Math.ceil(cy + cr * 1.25);
    const minX = Math.floor(cx - cr * 1.25);
    const maxX = Math.ceil(cx + cr * 1.25);
    for (let yy = minY; yy <= maxY; yy++) {
      const wy = ((yy % size) + size) % size;
      const dy = yy - cy;
      for (let xx = minX; xx <= maxX; xx++) {
        const dx = xx - cx;
        const d = Math.hypot(dx, dy);
        if (d > cr * 1.25) continue;
        const wx = ((xx % size) + size) % size;
        const u = d / cr;
        let delta = 0;
        if (u < 0.85) {
          delta = -0.34 * (1 - (u / 0.85) * (u / 0.85));
        } else {
          const rimT = (u - 0.85) / 0.4;
          delta = 0.2 * Math.sin((1 - rimT) * Math.PI);
        }
        heightField[wy * size + wx] += delta;
      }
    }
  }

  // Convert heightfield into crisp tangent-space NormalMap
  const nImg = nCtx.createImageData(size, size);
  const strength = 2.6;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const hL = heightField[y * size + xm];
      const hR = heightField[y * size + xp];
      const hD = heightField[ym * size + x];
      const hU = heightField[yp * size + x];
      const dx = (hL - hR) * strength;
      const dy = (hD - hU) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);
      const idx = (y * size + x) * 4;
      nImg.data[idx] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(24, 24);
  map.anisotropy = maxAnisotropy;

  const normalMap = new THREE.CanvasTexture(normCanvas);
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(24, 24);
  normalMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(24, 24);

  return { map, normalMap, roughnessMap };
}

/**
 * Generates crinkled Kapton MLI gold foil normal map for authentic spacecraft sheen.
 */
function createGoldFoilNormalMap(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Multi-angle rumpled Kapton foil facets (not horizontal waves)
      const n1 = Math.sin(x * 0.21 + y * 0.14) * Math.cos(x * 0.11 - y * 0.23);
      const n2 = Math.sin(x * 0.37 - y * 0.29 + 1.2) * 0.6;
      const n3 = (hash1D(Math.floor(x / 6) * 41.3 + Math.floor(y / 6) * 73.1) - 0.5) * 0.9;
      const dx = (n1 * 0.55 + n2 * 0.45 + n3 * 0.4) * 0.65;
      const dy = (n2 * 0.55 - n1 * 0.45 + n3 * 0.35) * 0.65;
      const dz = 1;
      const inv = 1 / Math.hypot(dx, dy, dz);
      const idx = (y * size + x) * 4;
      img.data[idx] = Math.round((dx * inv * 0.5 + 0.5) * 255);
      img.data[idx + 1] = Math.round((dy * inv * 0.5 + 0.5) * 255);
      img.data[idx + 2] = Math.round((dz * inv * 0.5 + 0.5) * 255);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

/**
 * Generates crisp dark photovoltaic solar cell grid texture for rover wings.
 */
function createSolarPanelTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0e1e3d';
  ctx.fillRect(0, 0, w, h);

  const cols = 8;
  const rows = 4;
  const cw = w / cols;
  const ch = h / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const tint = Math.round(hash1D(r * 13 + c * 7) * 18);
      ctx.fillStyle = `rgb(${16 + tint}, ${38 + tint}, ${78 + tint * 2})`;
      ctx.fillRect(c * cw + 2, r * ch + 2, cw - 4, ch - 4);
      // Fine silver busbars
      ctx.fillStyle = 'rgba(180,210,255,0.28)';
      ctx.fillRect(c * cw + 4, r * ch + ch * 0.5 - 0.6, cw - 8, 1.2);
    }
  }
  // Gold perimeter trim frame
  ctx.strokeStyle = '#d9a441';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, w - 4, h - 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a boiling solar photosphere texture with granulation, sunspots, and limb darkening.
 */
export function createSolarSurfaceTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const mid = size / 2;

  const base = ctx.createRadialGradient(mid, mid, 10, mid, mid, mid);
  base.addColorStop(0, '#fffbe8');
  base.addColorStop(0.58, '#ffea9c');
  base.addColorStop(0.84, '#f59e0b');
  base.addColorStop(1, '#b45309');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  // Granulation & solar convection cells
  for (let i = 0; i < 650; i++) {
    const a = hash1D(i * 19.3) * Math.PI * 2;
    const rad = Math.sqrt(hash1D(i * 41.7)) * mid * 0.94;
    const x = mid + Math.cos(a) * rad;
    const y = mid + Math.sin(a) * rad;
    const r = 4 + hash1D(i * 11.9) * 18;
    const bright = hash1D(i * 23.1) > 0.35;
    ctx.fillStyle = bright ? 'rgba(255,253,235,0.18)' : 'rgba(217,119,6,0.22)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle dark magnetic sunspot clusters
  for (let s = 0; s < 5; s++) {
    const sx = mid + (hash1D(s * 91.1) - 0.5) * 230;
    const sy = mid + (hash1D(s * 67.3) - 0.5) * 190;
    const sr = 6 + hash1D(s * 31.4) * 12;
    const sg = ctx.createRadialGradient(sx, sy, 1, sx, sy, sr * 1.9);
    sg.addColorStop(0, 'rgba(92,38,10,0.68)');
    sg.addColorStop(0.55, 'rgba(180,83,9,0.28)');
    sg.addColorStop(1, 'rgba(180,83,9,0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(sx, sy, sr * 1.9, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSoftGlowTexture(innerHex: string, midHex: string): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const mid = size / 2;
  const g = ctx.createRadialGradient(mid, mid, 6, mid, mid, mid);
  g.addColorStop(0, innerHex);
  g.addColorStop(0.32, midHex);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSodiumTailTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.save();
  ctx.translate(w * 0.42, h * 0.5);
  ctx.scale(2.2, 0.44);
  const g = ctx.createRadialGradient(0, 0, 8, 0, 0, h * 0.94);
  g.addColorStop(0, 'rgba(255, 232, 130, 0.72)');
  g.addColorStop(0.4, 'rgba(245, 158, 11, 0.28)');
  g.addColorStop(1, 'rgba(234, 179, 8, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, h * 0.94, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildMercuryTerrain(textures: RegolithTextures): THREE.Mesh {
  const size = 470;
  const segs = 156;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const col = new THREE.Color();
  const slateCol = new THREE.Color(0x1b1a1d);
  const iceDeepCol = new THREE.Color(0x0a2540);
  const iceCoreCol = new THREE.Color(0x38bdf8);
  const rayCol = new THREE.Color(0x524c45);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = sampleTerrain3D(x, z);
    pos.setY(i, y);

    // Rich dark volcanic basalt with subtle highland contrast
    const elevT = clamp((y + 6) / 16, 0, 1);
    const patch = Math.sin(x * 0.035) * Math.cos(z * 0.031) * 0.035;
    col.setRGB(
      0.24 + elevT * 0.21 + patch,
      0.22 + elevT * 0.19 + patch * 0.9,
      0.21 + elevT * 0.16 + patch * 0.8
    );

    // Highlight steep lobate scarp fault cliffs dark iron-slate
    let minScarp = 999;
    for (let s = 0; s < SCARPS_3D.length; s++) {
      const sc = SCARPS_3D[s];
      const d = Math.hypot(x - sc.x, z - sc.z);
      if (d < minScarp) minScarp = d;
    }
    if (minScarp < 26 && y > 1.5) {
      col.lerp(slateCol, clamp((y - 1.5) / 5.5, 0, 0.55));
    }

    // Subtle ejecta rays & permanently shadowed cyan-indigo frost in polar craters!
    for (let k = 0; k < CRATERS_3D.length; k++) {
      const c = CRATERS_3D[k];
      const dx = x - c.x;
      const dz = z - c.z;
      const d = Math.hypot(dx, dz);
      if (d < c.radius * 0.9) {
        const iceT = clamp(1 - d / (c.radius * 0.9), 0, 1);
        col.lerp(iceDeepCol, iceT * 0.84);
        if (d < c.radius * 0.44) {
          col.lerp(iceCoreCol, (1 - d / (c.radius * 0.44)) * 0.58);
        }
      } else if (d < c.radius * 1.95) {
        const ang = Math.atan2(dz, dx);
        const rayPattern = Math.pow(Math.max(0, Math.sin(ang * 7 + k * 2.1)), 3);
        const fade = 1 - (d - c.radius * 0.9) / (c.radius * 1.05);
        col.lerp(rayCol, rayPattern * fade * 0.34);
      }
    }

    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    map: textures.map,
    normalMap: textures.normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughnessMap: textures.roughnessMap,
    roughness: 0.92,
    metalness: 0.06,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return mesh;
}

export function buildSurveyRover(): RoverRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const foilNormal = createGoldFoilNormalMap();
  const solarTex = createSolarPanelTexture();

  // Upgraded PBR materials: crinkled Kapton gold foil vs matte ceramic white vs titanium dark frame
  const goldFoilMat = new THREE.MeshStandardMaterial({
    color: 0xe6b24c,
    metalness: 0.9,
    roughness: 0.24,
    normalMap: foilNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
  });
  const hullWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xebe8e1,
    metalness: 0.16,
    roughness: 0.56,
  });
  const chassisDarkMat = new THREE.MeshStandardMaterial({
    color: 0x1e222b,
    metalness: 0.72,
    roughness: 0.42,
  });
  const wheelMat = new THREE.MeshStandardMaterial({
    color: 0x14171d,
    metalness: 0.28,
    roughness: 0.88,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.88,
    roughness: 0.24,
  });
  const radiatorMat = new THREE.MeshStandardMaterial({
    color: 0x6b7280,
    emissive: 0x000000,
    emissiveIntensity: 0.95,
    metalness: 0.75,
    roughness: 0.28,
  });
  const solarMat = new THREE.MeshStandardMaterial({
    map: solarTex,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.24,
    metalness: 0.72,
    roughness: 0.2,
  });
  const visorLightMat = new THREE.MeshBasicMaterial({ color: 0xfff7dc });
  const tailLightMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

  // 1. Primary crinkled gold MLI thermal-foil chassis
  const hullMesh = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.74, 2.58), goldFoilMat);
  hullMesh.position.y = 1.02;
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  body.add(hullMesh);

  // Side armored gold-trim pannier pods
  [-0.92, 0.92].forEach((px) => {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.46, 1.9), chassisDarkMat);
    pod.position.set(px, 0.96, 0.05);
    body.add(pod);
  });

  // 2. Beveled matte-white upper protective canopy
  const deckMesh = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.28, 2.08), hullWhiteMat);
  deckMesh.position.set(0, 1.49, 0.08);
  deckMesh.castShadow = true;
  body.add(deckMesh);

  // 3. Lower dark armored skid frame
  const skidMesh = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.22, 2.42), chassisDarkMat);
  skidMesh.position.y = 0.62;
  body.add(skidMesh);

  // 4. Forward sensor head & optical mast (faces -Z)
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.86, 10), hullWhiteMat);
  mast.position.set(0.36, 1.98, -0.72);
  mast.castShadow = true;
  body.add(mast);

  const headBox = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.34, 0.44), chassisDarkMat);
  headBox.position.set(0.36, 2.38, -0.78);
  headBox.castShadow = true;
  body.add(headBox);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.16, 0.06), visorLightMat);
  visor.position.set(0.36, 2.38, -1.0);
  body.add(visor);

  // 5. Rotating high-gain parabolic comms dish
  const commsDish = new THREE.Group();
  commsDish.position.set(-0.46, 1.66, -0.58);
  const dishPts = [
    new THREE.Vector2(0.04, 0),
    new THREE.Vector2(0.24, 0.06),
    new THREE.Vector2(0.42, 0.19),
  ];
  const dishMesh = new THREE.Mesh(new THREE.LatheGeometry(dishPts, 14), hullWhiteMat);
  dishMesh.rotation.x = -0.55;
  dishMesh.position.y = 0.36;
  commsDish.add(dishMesh);
  const dishPost = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.42, 8), rimMat);
  dishPost.position.y = 0.18;
  commsDish.add(dishPost);
  body.add(commsDish);

  // Tall whip telemetry antenna
  const whip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.028, 1.65, 6), rimMat);
  whip.position.set(0.62, 2.35, 0.85);
  whip.rotation.x = -0.18;
  body.add(whip);

  // 6. Rear thermal radiator wing (glows orange-red hot, cyan cold!)
  const radWing = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.48, 0.12), radiatorMat);
  radWing.position.set(0, 1.46, 1.39);
  radWing.rotation.x = 0.25;
  radWing.castShadow = true;
  body.add(radWing);

  // Twin rear crimson tail/brake lights for high silhouette legibility against black space
  [-0.68, 0.68].forEach((tx) => {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.06), tailLightMat);
    tail.position.set(tx, 1.06, 1.31);
    body.add(tail);
  });

  // 7. Elevated photovoltaic solar collector wing with crisp grid cells
  const solarPost = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.62, 8), chassisDarkMat);
  solarPost.position.set(-0.28, 1.88, 0.38);
  body.add(solarPost);

  const solarPanel = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.06, 1.24), solarMat);
  solarPanel.position.set(-0.28, 2.18, 0.38);
  solarPanel.rotation.x = -0.12;
  solarPanel.castShadow = true;
  body.add(solarPanel);

  // 8. Twin forward headlights + volumetric glow cones + SpotLight
  const lampGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.12, 10);
  lampGeo.rotateX(Math.PI / 2);
  const coneGeo = new THREE.ConeGeometry(1.4, 8.2, 12, 1, true);
  coneGeo.rotateX(-Math.PI / 2);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xfff4d2,
    transparent: true,
    opacity: 0.08,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const makeLampCone = (lx: number) => {
    const lamp = new THREE.Mesh(lampGeo, visorLightMat);
    lamp.position.set(lx, 1.06, -1.33);
    body.add(lamp);
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.set(lx, 0.92, -5.4);
    body.add(cone);
    return cone;
  };
  const beamConeLeft = makeLampCone(-0.56);
  const beamConeRight = makeLampCone(0.56);

  const headlampLight = new THREE.SpotLight(0xfff4d2, 34, 48, Math.PI * 0.3, 0.52, 1.3);
  headlampLight.position.set(0, 1.55, -1.25);
  headlampLight.target.position.set(0, -0.6, -18);
  body.add(headlampLight);
  body.add(headlampLight.target);

  // 9. 6 articulated rocker-bogie wheels + titanium rims + suspension struts
  const wheels: THREE.Mesh[] = [];
  const wheelGeo = new THREE.CylinderGeometry(0.44, 0.44, 0.36, 18);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.23, 0.23, 0.4, 8);
  hubGeo.rotateZ(Math.PI / 2);
  const strutGeo = new THREE.BoxGeometry(0.11, 0.56, 0.13);

  const zOffsets = [-1.06, 0.02, 1.09];
  const xOffsets = [-1.1, 1.1];
  for (const xOff of xOffsets) {
    for (const zOff of zOffsets) {
      const wheel = new THREE.Mesh(wheelGeo, wheelMat);
      wheel.position.set(xOff, 0.44, zOff);
      wheel.castShadow = true;
      const hub = new THREE.Mesh(hubGeo, rimMat);
      wheel.add(hub);
      body.add(wheel);
      wheels.push(wheel);

      const strut = new THREE.Mesh(strutGeo, chassisDarkMat);
      strut.position.set(xOff * 0.86, 0.74, zOff);
      body.add(strut);
    }
  }

  // 10. Thruster exhaust cones
  const flameGeo = new THREE.ConeGeometry(0.25, 1.25, 10);
  flameGeo.rotateX(Math.PI);
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.9,
  });
  const thrusterLeft = new THREE.Mesh(flameGeo, flameMat);
  thrusterLeft.position.set(-0.64, 0.16, 0.65);
  thrusterLeft.visible = false;
  body.add(thrusterLeft);

  const thrusterRight = new THREE.Mesh(flameGeo, flameMat);
  thrusterRight.position.set(0.64, 0.16, 0.65);
  thrusterRight.visible = false;
  body.add(thrusterRight);

  // 11. Weak 1% Earth-strength Magnetosphere Shield (delicate wireframe lattice)
  const shieldMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.07,
    wireframe: true,
    depthWrite: false,
  });
  const shieldDome = new THREE.Mesh(new THREE.SphereGeometry(2.85, 18, 12), shieldMat);
  shieldDome.position.y = 1.28;
  shieldDome.renderOrder = 3;
  root.add(shieldDome);

  // 12. Grounded contact shadow disc
  const shadowTex = createSoftGlowTexture('rgba(0,0,0,0.72)', 'rgba(0,0,0,0.3)');
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 4.6), shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.05;
  root.add(contactShadow);

  return {
    root,
    body,
    wheels,
    commsDish,
    radiatorMat,
    solarMat,
    headlampLight,
    beamConeLeft,
    beamConeRight,
    tailLightMat,
    thrusterLeft,
    thrusterRight,
    shieldDome,
    shieldMat,
    contactShadow,
    visorLightMat,
  };
}

export function buildRelayBeacon(def: StoryBeacon): BeaconRig {
  const group = new THREE.Group();
  const baseY = sampleTerrain3D(def.x, def.z);
  group.position.set(def.x, baseY, def.z);

  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x222630,
    metalness: 0.68,
    roughness: 0.48,
  });
  const lightMetal = new THREE.MeshStandardMaterial({
    color: 0xd8d5ce,
    metalness: 0.62,
    roughness: 0.3,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 2.0,
    roughness: 0.18,
  });

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 2.55, 1.6, 8), darkMat);
  plinth.position.y = 0.25;
  plinth.receiveShadow = true;
  group.add(plinth);

  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 6.2, 0.28), darkMat);
    leg.position.set(Math.cos(a) * 1.2, 3.0, Math.sin(a) * 1.2);
    leg.rotation.z = Math.cos(a) * 0.18;
    leg.rotation.x = -Math.sin(a) * 0.18;
    leg.castShadow = true;
    group.add(leg);
  }

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.38, 10.6, 10), lightMetal);
  mast.position.y = 5.5;
  mast.castShadow = true;
  group.add(mast);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.14, 8, 24), coreMat);
  collar.position.y = 6.2;
  collar.rotation.x = Math.PI * 0.42;
  group.add(collar);

  const pts = [
    new THREE.Vector2(0.05, 0),
    new THREE.Vector2(0.85, 0.2),
    new THREE.Vector2(1.65, 0.62),
    new THREE.Vector2(2.15, 1.18),
  ];
  const dish = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), lightMetal);
  dish.position.y = 8.6;
  dish.rotation.x = 0.35;
  group.add(dish);

  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.68, 16, 12), coreMat);
  orb.position.y = 10.8;
  group.add(orb);

  // Tall dramatic horizon-spanning signal beam visible across the 370m basin!
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 1.35, 92, 12, 1, true), beamMat);
  beam.position.y = 46;
  group.add(beam);

  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(def.triggerRadius - 0.55, def.triggerRadius, 40),
    ringMat
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.38;
  ring.renderOrder = 2;
  group.add(ring);

  return {
    def,
    group,
    coreMat,
    beamMat,
    ringMat,
    collar,
    activated: false,
  };
}

function createPlumeTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createLinearGradient(0, h, 0, 0);
  g.addColorStop(0, 'rgba(255, 245, 200, 0.92)');
  g.addColorStop(0.28, 'rgba(249, 115, 22, 0.72)');
  g.addColorStop(0.68, 'rgba(234, 179, 8, 0.28)');
  g.addColorStop(1, 'rgba(234, 179, 8, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Soft horizontal radial mask so edges dissolve cleanly
  ctx.globalCompositeOperation = 'destination-in';
  const hMask = ctx.createRadialGradient(w * 0.5, h * 0.66, 8, w * 0.5, h * 0.5, w * 0.55);
  hMask.addColorStop(0, 'rgba(255,255,255,1)');
  hMask.addColorStop(0.75, 'rgba(255,255,255,0.65)');
  hMask.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hMask;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds erupting Volcanic Sodium/Thermal Vent Fissures scattered across the basin.
 */
export function buildThermalVents(scene: THREE.Scene): VentRig[] {
  const rigs: VentRig[] = [];
  const collarMat = new THREE.MeshStandardMaterial({
    color: 0x262321,
    roughness: 0.96,
    metalness: 0.06,
    flatShading: true,
  });
  const plumeTex = createPlumeTexture();
  const planeGeo = new THREE.PlaneGeometry(8.5, 19);

  for (const def of VENTS_3D) {
    const group = new THREE.Group();
    const baseY = sampleTerrain3D(def.x, def.z);
    group.position.set(def.x, baseY, def.z);

    // Jagged basalt fissure rim
    const collar = new THREE.Mesh(new THREE.DodecahedronGeometry(2.1, 1), collarMat);
    collar.scale.set(1.45, 0.34, 1.45);
    collar.position.y = 0.06;
    group.add(collar);

    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xff6b00,
    });
    const core = new THREE.Mesh(new THREE.CircleGeometry(1.55, 16), coreMat);
    core.rotation.x = -Math.PI / 2;
    core.position.y = 0.32;
    group.add(core);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(def.radius - 0.35, def.radius, 32),
      ringMat
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.28;
    group.add(ring);

    const plumeMat = new THREE.MeshBasicMaterial({
      map: plumeTex,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    // Crossed soft feathered planes for volumetric erupting sodium plume (zero hard cone edges!)
    const plume = new THREE.Mesh(planeGeo, plumeMat);
    plume.position.y = 8.8;
    const plumeB = new THREE.Mesh(planeGeo, plumeMat);
    plumeB.rotation.y = Math.PI * 0.5;
    plume.add(plumeB);
    group.add(plume);

    scene.add(group);
    rigs.push({ def, group, coreMat, ringMat, plume, plumeMat });
  }
  return rigs;
}

export function buildEnvironmentInstances(scene: THREE.Scene): {
  boulders: THREE.InstancedMesh;
  iceCrystals: THREE.InstancedMesh;
  rockColliders: RockCollider[];
} {
  // 1. 320 Instanced basalt boulders + solid physics colliders for challenging driving!
  const boulderCount = 320;
  const rockGeo = new THREE.DodecahedronGeometry(0.95, 1);
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x7a726a,
    roughness: 0.94,
    metalness: 0.05,
    flatShading: true,
  });
  const boulders = new THREE.InstancedMesh(rockGeo, rockMat, boulderCount);
  boulders.castShadow = true;
  boulders.receiveShadow = true;

  const rockColliders: RockCollider[] = [];
  const dummy = new THREE.Object3D();
  const c = new THREE.Color();
  let placed = 0;

  for (let i = 0; i < 900 && placed < boulderCount; i++) {
    const a = hash1D(i * 19.3 + 2) * Math.PI * 2;
    const rad = 14 + Math.pow(hash1D(i * 41.7), 0.72) * (WORLD_RADIUS + 14);
    const x = Math.cos(a) * rad;
    const z = Math.sin(a) * rad;

    // Keep spawn, craters, relays, and vents clear
    if (Math.hypot(x, z - 8) < 12) continue;
    if (CRATERS_3D.some((cr) => Math.hypot(x - cr.x, z - cr.z) < cr.radius * 0.72)) continue;
    if (VENTS_3D.some((v) => Math.hypot(x - v.x, z - v.z) < v.radius + 3)) continue;

    const y = sampleTerrain3D(x, z);
    const sx = 0.65 + hash1D(i * 11.1) * 2.1;
    const sy = 0.45 + hash1D(i * 23.4) * 1.45;
    const sz = 0.65 + hash1D(i * 31.9) * 1.9;
    dummy.position.set(x, y + sy * 0.25, z);
    dummy.rotation.set(hash1D(i * 5) * 0.5, hash1D(i * 8) * Math.PI * 2, hash1D(i * 3) * 0.5);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    boulders.setMatrixAt(placed, dummy.matrix);

    const tint = 0.26 + hash1D(i * 17.8) * 0.25;
    c.setRGB(tint + 0.04, tint + 0.02, tint);
    boulders.setColorAt(placed, c);

    // Register solid collision sphere for medium/large boulders inside playable radius
    if (rad < WORLD_RADIUS - 4 && Math.max(sx, sz) > 1.05) {
      rockColliders.push({ x, z, radius: Math.max(sx, sz) * 0.85 });
    }
    placed++;
  }
  boulders.count = placed;
  boulders.instanceMatrix.needsUpdate = true;
  if (boulders.instanceColor) boulders.instanceColor.needsUpdate = true;
  boulders.computeBoundingSphere();
  scene.add(boulders);

  // 2. 120 Instanced glowing cyan water-ice spires + cold vapor glow discs inside polar craters
  const crystalCount = 120;
  const crystalGeo = new THREE.ConeGeometry(0.48, 2.9, 5);
  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.86,
    roughness: 0.14,
    metalness: 0.12,
    transparent: true,
    opacity: 0.9,
  });
  const iceCrystals = new THREE.InstancedMesh(crystalGeo, crystalMat, crystalCount);
  const mistTex = createSoftGlowTexture('rgba(56,189,248,0.3)', 'rgba(14,165,233,0.12)');
  let ic = 0;

  for (let k = 0; k < CRATERS_3D.length; k++) {
    const cr = CRATERS_3D[k];
    const mist = new THREE.Mesh(
      new THREE.PlaneGeometry(cr.radius * 1.45, cr.radius * 1.45),
      new THREE.MeshBasicMaterial({
        map: mistTex,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    mist.rotation.x = -Math.PI / 2;
    mist.position.set(cr.x, sampleTerrain3D(cr.x, cr.z) + 1.8, cr.z);
    scene.add(mist);

    const perCrater = 20;
    for (let j = 0; j < perCrater && ic < crystalCount; j++) {
      const a = hash1D(k * 99 + j * 13.7) * Math.PI * 2;
      const dist = 3.0 + hash1D(k * 77 + j * 31.3) * (cr.radius * 0.58);
      const x = cr.x + Math.cos(a) * dist;
      const z = cr.z + Math.sin(a) * dist;
      const y = sampleTerrain3D(x, z);
      const s = 0.72 + hash1D(k * 41 + j * 7.1) * 1.3;
      dummy.position.set(x, y + s * 0.95, z);
      dummy.rotation.set((hash1D(j * 5) - 0.5) * 0.35, a, (hash1D(j * 11) - 0.5) * 0.35);
      dummy.scale.set(s * 0.85, s, s * 0.85);
      dummy.updateMatrix();
      iceCrystals.setMatrixAt(ic, dummy.matrix);
      ic++;
    }
  }
  iceCrystals.count = ic;
  iceCrystals.instanceMatrix.needsUpdate = true;
  iceCrystals.computeBoundingSphere();
  scene.add(iceCrystals);

  // 3. Broad layered volcanic horizon massifs framing the 360° vacuum skyline
  const peakCount = 42;
  const peakGeo = new THREE.DodecahedronGeometry(26, 1);
  const peakMat = new THREE.MeshStandardMaterial({
    color: 0x2a2724,
    roughness: 0.96,
    metalness: 0.04,
    flatShading: true,
  });
  const peaks = new THREE.InstancedMesh(peakGeo, peakMat, peakCount);
  for (let i = 0; i < peakCount; i++) {
    const a = (i / peakCount) * Math.PI * 2 + (hash1D(i * 13.1) - 0.5) * 0.1;
    const rad = WORLD_RADIUS + 48 + hash1D(i * 29.7) * 32;
    const px = Math.cos(a) * rad;
    const pz = Math.sin(a) * rad;
    const py = sampleTerrain3D(px, pz);
    const sx = 1.45 + hash1D(i * 19.3) * 1.4;
    const sy = 0.42 + hash1D(i * 7.7) * 0.55;
    const sz = 1.15 + hash1D(i * 11.7) * 0.95;
    dummy.position.set(px, py + sy * 8 - 3, pz);
    dummy.rotation.set(
      (hash1D(i * 3.1) - 0.5) * 0.15,
      a + hash1D(i * 5.2) * 1.2,
      (hash1D(i * 9.3) - 0.5) * 0.18
    );
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    peaks.setMatrixAt(i, dummy.matrix);
  }
  peaks.instanceMatrix.needsUpdate = true;
  peaks.computeBoundingSphere();
  scene.add(peaks);

  // 4. Two crashed Messenger-III Probe Wreckage Landmarks along the route for visual storytelling
  const wreckCoords = [
    { x: -18, z: -12, yaw: 0.65 },
    { x: 26, z: -76, yaw: -1.1 },
  ];
  const foilMat = new THREE.MeshStandardMaterial({
    color: 0xdca84a,
    metalness: 0.85,
    roughness: 0.32,
  });
  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x262932,
    metalness: 0.65,
    roughness: 0.5,
  });
  wreckCoords.forEach((wc) => {
    const wg = new THREE.Group();
    const wy = sampleTerrain3D(wc.x, wc.z);
    wg.position.set(wc.x, wy + 0.2, wc.z);
    wg.rotation.set(0.24, wc.yaw, -0.35);

    const bus = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), foilMat);
    bus.scale.set(1.2, 0.85, 1.35);
    wg.add(bus);

    const wing = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.08, 1.0), darkMetal);
    wing.position.set(2.4, 0.3, 0);
    wing.rotation.z = -0.3;
    wg.add(wing);

    scene.add(wg);
  });

  return { boulders, iceCrystals, rockColliders };
}
