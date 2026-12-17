// Procedural voxel dragon (32x32x32 analytic ellipsoid/capsule voxelizer + face culling + top-only 10-segment studs).
// 5 merged vertex-colored limb meshes sharing 1 MeshStandardMaterial -> 5 draw calls (< 8), ~8k triangles (< 15k)!
import * as THREE from "three";

const COL = {
  body:   0xFF4A2B, // Vibrant orange-red
  belly:  0xFFC24A, // Cream-yellow chest/belly
  wing:   0xC84BFF, // Purple-pink wing membrane
  horn:   0xFFF1CC, // Cream horns & claws
  spike:  0xD93600, // Dark orange dorsal spikes
  eyeW:   0xFFFFFF, // Eye white
  eyeB:   0x141628, // Eye pupil
  eyeHi:  0xE8F6FF  // Eye specular dot
};

// Analytic SDF helpers on integer voxel grid
function inEllipsoid(x, y, z, cx, cy, cz, rx, ry, rz){
  const dx = (x - cx) / rx, dy = (y - cy) / ry, dz = (z - cz) / rz;
  return dx * dx + dy * dy + dz * dz <= 1.0;
}
function distSegSq(px, py, pz, ax, ay, az, bx, by, bz){
  const abx = bx - ax, aby = by - ay, abz = bz - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;
  const lenSq = abx * abx + aby * aby + abz * abz || 1;
  const t = Math.max(0, Math.min(1, (apx * abx + apy * aby + apz * abz) / lenSq));
  const cx = ax + abx * t - px, cy = ay + aby * t - py, cz = az + abz * t - pz;
  return cx * cx + cy * cy + cz * cz;
}
function inCapsule(x, y, z, ax, ay, az, bx, by, bz, r){
  return distSegSq(x, y, z, ax, ay, az, bx, by, bz) <= r * r;
}

// Build one face-culled, vertex-colored BufferGeometry with top-only 10-segment studs from a voxel map.
const _tmpCol = new THREE.Color();
const STUD_SEGS = 10;
const STUD_COS = Float32Array.from({ length: STUD_SEGS + 1 }, (_, i) => Math.cos((i / STUD_SEGS) * Math.PI * 2));
const STUD_SIN = Float32Array.from({ length: STUD_SEGS + 1 }, (_, i) => Math.sin((i / STUD_SEGS) * Math.PI * 2));

function buildLimbGeo(voxels, pivotX, pivotY, pivotZ, voxelSize, addStuds = true){
  // voxels: Map<"x,y,z", { x, y, z, hex, stud?: boolean }>
  const pos = [];
  const norm = [];
  const col = [];
  const s = voxelSize;
  const hs = s * 0.492; // tiny chamfer seam between toy bricks

  const pushTri = (ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz, r, g, b) => {
    pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    norm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    col.push(r, g, b, r, g, b, r, g, b);
  };
  const pushQuad = (ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, nx, ny, nz, r, g, b) => {
    pushTri(ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz, r, g, b);
    pushTri(ax, ay, az, cx, cy, cz, dx, dy, dz, nx, ny, nz, r, g, b);
  };

  const has = (x, y, z) => voxels.has(`${x},${y},${z}`);

  for (const v of voxels.values()) {
    const cx = (v.x - pivotX) * s;
    const cy = (v.y - pivotY) * s;
    const cz = (v.z - pivotZ) * s;
    _tmpCol.setHex(v.hex);
    const cr = _tmpCol.r, cg = _tmpCol.g, cb = _tmpCol.b;

    const x0 = cx - hs, x1 = cx + hs;
    const y0 = cy - hs, y1 = cy + hs;
    const z0 = cz - hs, z1 = cz + hs;

    // +Y (Top face)
    if (!has(v.x, v.y + 1, v.z)) {
      const sh = 1.06;
      pushQuad(x0, y1, z1, x1, y1, z1, x1, y1, z0, x0, y1, z0, 0, 1, 0,
        Math.min(1, cr * sh), Math.min(1, cg * sh), Math.min(1, cb * sh));

      // Top-only 10-segment stud (open bottom, shaded collar and bright top).
      if (addStuds && v.stud !== false) {
        const sr = s * 0.28;
        const shgt = s * 0.19;
        const sy0 = y1;
        const sy1 = y1 + shgt;
        const rSide = cr * 0.80, gSide = cg * 0.80, bSide = cb * 0.80;
        const rTop = Math.min(1, cr * 1.12), gTop = Math.min(1, cg * 1.12), bTop = Math.min(1, cb * 1.12);
        for (let i = 0; i < STUD_SEGS; i++) {
          const c0 = STUD_COS[i], s0 = STUD_SIN[i];
          const c1 = STUD_COS[i + 1], s1 = STUD_SIN[i + 1];
          const px0 = cx + c0 * sr, pz0 = cz + s0 * sr;
          const px1 = cx + c1 * sr, pz1 = cz + s1 * sr;
          const nx = (c0 + c1) * 0.5, nz = (s0 + s1) * 0.5;
          // Side quad (CCW outward)
          pushQuad(px0, sy0, pz0, px0, sy1, pz0, px1, sy1, pz1, px1, sy0, pz1, nx, 0, nz, rSide, gSide, bSide);
          // Top cap triangle
          pushTri(cx, sy1, cz, px1, sy1, pz1, px0, sy1, pz0, 0, 1, 0, rTop, gTop, bTop);
        }
      }
    }
    // -Y (Bottom face)
    if (!has(v.x, v.y - 1, v.z)) {
      const sh = 0.62;
      pushQuad(x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1, 0, -1, 0, cr * sh, cg * sh, cb * sh);
    }
    // +Z (Front face)
    if (!has(v.x, v.y, v.z + 1)) {
      const sh = 0.90;
      pushQuad(x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1, 0, 0, 1, cr * sh, cg * sh, cb * sh);
    }
    // -Z (Back face)
    if (!has(v.x, v.y, v.z - 1)) {
      const sh = 0.78;
      pushQuad(x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0, 0, 0, -1, cr * sh, cg * sh, cb * sh);
    }
    // +X (Right face)
    if (!has(v.x + 1, v.y, v.z)) {
      const sh = 0.82;
      pushQuad(x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1, 1, 0, 0, cr * sh, cg * sh, cb * sh);
    }
    // -X (Left face)
    if (!has(v.x - 1, v.y, v.z)) {
      const sh = 0.76;
      pushQuad(x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0, -1, 0, 0, cr * sh, cg * sh, cb * sh);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return geo;
}

// Procedural 32x32x32 voxelizer for each dragon limb (organic cute seated silhouette, supports custom skin bodyHex!)
function voxelizeDragon(bodyHex = COL.body){
  const bodyCol = bodyHex || COL.body;
  const _tc = new THREE.Color(bodyCol);
  const spikeCol = _tc.clone().multiplyScalar(0.76).getHex();
  const body = new Map();
  const head = new Map();
  const wingL = new Map();
  const wingR = new Map();
  const tail = new Map();
  const armL = new Map();
  const armR = new Map();
  const put = (map, x, y, z, hex, stud = true) => map.set(`${x},${y},${z}`, { x, y, z, hex, stud });

  // 1) BODY + SEATED HIND LEGS + BELLY + BACK SPIKES (center ~ 0, 5, 0)
  // Front arms/claws live in separate transformable armL/armR meshes so the dragon can reach, grab & fling blocks!
  for (let x = -7; x <= 7; x++) {
    for (let y = 0; y <= 11; y++) {
      for (let z = -6; z <= 6; z++) {
        if (inEllipsoid(x, y, z, 0, 5.2, 0, 4.6, 4.8, 4.3)) {
          const isBelly = z >= 2 && Math.abs(x) <= 2.6 && y >= 2 && y <= 8;
          put(body, x, y, z, isBelly ? COL.belly : bodyCol);
        }
        if (inEllipsoid(x, y, z, -4.3, 2.2, 0.8, 2.1, 2.2, 2.5) || inEllipsoid(x, y, z, 4.3, 2.2, 0.8, 2.1, 2.2, 2.5)) {
          put(body, x, y, z, bodyCol);
        }
        if (inCapsule(x, y, z, -2.5, 4.4, 2.5, -2.9, 1.2, 4.7, 1.35)) {
          const isClaw = y <= 1 && z >= 4;
          put(armL, x, y, z, isClaw ? COL.horn : bodyCol);
        }
        if (inCapsule(x, y, z, 2.5, 4.4, 2.5, 2.9, 1.2, 4.7, 1.35)) {
          const isClaw = y <= 1 && z >= 4;
          put(armR, x, y, z, isClaw ? COL.horn : bodyCol);
        }
        if (y === 0 && z >= 3 && z <= 4 && (Math.abs(x) === 4 || Math.abs(x) === 5)) {
          put(body, x, y, z, COL.horn, false);
        }
        if (x === 0 && z <= -3 && z >= -5 && y >= 4 && y <= 9 && (y % 2 === 0)) {
          put(body, x, y, z, spikeCol);
        }
      }
    }
  }

  // 2) HEAD + NECK + SNOUT + HORNS + BRICK EYES (pivot at neck base 0, 9, 1)
  for (let x = -6; x <= 6; x++) {
    for (let y = 8; y <= 20; y++) {
      for (let z = -4; z <= 9; z++) {
        if (inCapsule(x, y, z, 0, 8.8, 0.4, 0, 12.2, 1.4, 2.3)) {
          put(head, x, y, z, z >= 2 ? COL.belly : bodyCol);
        }
        if (inEllipsoid(x, y, z, 0, 14.0, 2.0, 4.3, 3.6, 3.8)) {
          put(head, x, y, z, bodyCol);
        }
        if (inEllipsoid(x, y, z, 0, 12.9, 5.4, 2.9, 2.0, 2.6)) {
          put(head, x, y, z, y <= 11 ? COL.belly : bodyCol);
        }
        if (inCapsule(x, y, z, -2.2, 16.5, 0.8, -3.5, 19.6, -1.2, 1.05) ||
            inCapsule(x, y, z,  2.2, 16.5, 0.8,  3.5, 19.6, -1.2, 1.05)) {
          put(head, x, y, z, COL.horn);
        }
        if (x === 0 && y >= 17 && y <= 18 && z >= -1 && z <= 2 && z % 2 === 0) {
          put(head, x, y, z, spikeCol);
        }
      }
    }
  }
  for (const sx of [-1, 1]) {
    put(head, sx * 3, 14, 5, COL.eyeW, false);
    put(head, sx * 2, 14, 5, COL.eyeB, false);
    put(head, sx * 2, 15, 5, COL.eyeHi, false);
    put(head, sx * 3, 15, 5, COL.eyeW, false);
  }
  put(head, -1, 13, 8, spikeCol, false);
  put(head,  1, 13, 8, spikeCol, false);

  // 3) LEFT & RIGHT WINGS (pivot at shoulder ±4, 7, -2)
  for (let wx = 0; wx <= 9; wx++) {
    for (let wy = -3; wy <= 8; wy++) {
      for (let wz = -4; wz <= 1; wz++) {
        const isArm = inCapsule(wx, wy, wz, 0, 0, 0, 8, 6, -2, 1.05) ||
                      inCapsule(wx, wy, wz, 4, 3, -1, 8, 1, -2, 0.85);
        const inMem = wx >= 1 && wx <= 8 && wz >= -2 && wz <= -1 &&
                      wy <= (wx * 0.72 + 0.5) && wy >= (wx * 0.15 - 2.4);
        if (isArm || inMem) {
          const hex = isArm ? bodyCol : COL.wing;
          put(wingL, -4 - wx, 7 + wy, -2 + wz, hex, isArm);
          put(wingR,  4 + wx, 7 + wy, -2 + wz, hex, isArm);
        }
      }
    }
  }

  // 4) TAIL (pivot at base 0, 2, -4)
  for (let x = -3; x <= 3; x++) {
    for (let y = 0; y <= 7; y++) {
      for (let z = -13; z <= -3; z++) {
        const hit = inCapsule(x, y, z, 0, 2.2, -3.5, 0, 1.5, -8.2, 1.75) ||
                    inCapsule(x, y, z, 0, 1.5, -8.2, 0, 4.4, -12.0, 1.15);
        if (hit) {
          const isSpike = x === 0 && y >= 3 && (z === -6 || z === -9 || z === -12);
          put(tail, x, y, z, isSpike ? spikeCol : bodyCol);
        }
      }
    }
  }

  const V = 0.088;
  return {
    bodyGeo:  buildLimbGeo(body,   0, 0,  0, V, true),
    headGeo:  buildLimbGeo(head,   0, 9,  1, V, true),
    wingLGeo: buildLimbGeo(wingL, -4, 7, -2, V, false),
    wingRGeo: buildLimbGeo(wingR,  4, 7, -2, V, false),
    tailGeo:  buildLimbGeo(tail,   0, 2, -4, V, true),
    armLGeo:  buildLimbGeo(armL,  -2.5, 4.4, 2.5, V, false),
    armRGeo:  buildLimbGeo(armR,   2.5, 4.4, 2.5, V, false),
    V
  };
}

export function createVoxelDragon(scene, bodyHex = COL.body){
  const root = new THREE.Group();
  const { bodyGeo, headGeo, wingLGeo, wingRGeo, tailGeo, armLGeo, armRGeo, V } = voxelizeDragon(bodyHex);

  const mat = new THREE.MeshPhongMaterial({
    color: 0xffffff,
    vertexColors: true,
    shininess: 115,
    specular: new THREE.Color(0x7c8699),
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0
  });

  const body  = new THREE.Mesh(bodyGeo, mat);
  const head  = new THREE.Mesh(headGeo, mat);
  const wingL = new THREE.Mesh(wingLGeo, mat);
  const wingR = new THREE.Mesh(wingRGeo, mat);
  const tail  = new THREE.Mesh(tailGeo, mat);
  const armL  = new THREE.Mesh(armLGeo, mat);
  const armR  = new THREE.Mesh(armRGeo, mat);

  head.position.set(0, 9 * V, 1 * V);
  wingL.position.set(-4 * V, 7 * V, -2 * V);
  wingR.position.set( 4 * V, 7 * V, -2 * V);
  tail.position.set(0, 2 * V, -4 * V);
  armL.position.set(-2.5 * V, 4.4 * V, 2.5 * V);
  armR.position.set( 2.5 * V, 4.4 * V, 2.5 * V);

  // Item 1e: Real mouth anchor attached directly to head so fire ALWAYS spawns from snout tip & matches head rotation!
  const mouthAnchor = new THREE.Object3D();
  mouthAnchor.position.set(0, 2.8 * V, 7.6 * V);
  head.add(mouthAnchor);

  // Item 5b: Pre-built lightweight vertex-color accessories (share `mat` -> 0 extra materials, 0-1 draw call).
  function buildAccMesh(kind){
    const vox = new Map();
    const put = (x, y, z, hex) => vox.set(`${x},${y},${z}`, { x, y, z, hex, stud: false });
    if (kind === "crown") {
      for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) {
        if (Math.abs(x) === 2 || Math.abs(z) === 2) put(x, 0, z, 0xFFC800);
      }
      put(-2, 1, 2, 0xFFE466); put(0, 1, 2, 0xFF3B30); put(2, 1, 2, 0xFFE466);
      put(-2, 1, -2, 0xFFE466); put(2, 1, -2, 0xFFE466);
    } else if (kind === "wizard_hat") {
      for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) {
        if (x * x + z * z <= 10) put(x, 0, z, 0x3A2099);
      }
      for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) {
        if (x * x + z * z <= 5) put(x, 1, z, 0xFFC800);
      }
      for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) put(x, 2, z, 0x4E2EC8);
      put(0, 3, 0, 0x4E2EC8); put(0, 4, -1, 0x6942F5); put(0, 5, -1, 0xFFC800);
    } else if (kind === "shades") {
      for (let x = -4; x <= -1; x++) { put(x, 0, 0, 0x111524); put(x, 1, 0, 0x1E2640); }
      for (let x = 1; x <= 4; x++) { put(x, 0, 0, 0x111524); put(x, 1, 0, 0x1E2640); }
      put(0, 1, 0, 0xFFC800);
      put(-3, 1, 1, 0x52E5FF); put(2, 1, 1, 0x52E5FF);
    } else if (kind === "scarf") {
      for (let x = -4; x <= 4; x++) for (let z = -3; z <= 3; z++) {
        if (Math.abs(x) === 4 || Math.abs(z) === 3) put(x, 0, z, (x + z) % 2 === 0 ? 0xE5252A : 0xFFC800);
      }
      put(2, -1, 4, 0xE5252A); put(2, -2, 4, 0xFFC800); put(2, -3, 4, 0xE5252A);
    }
    const g = buildLimbGeo(vox, 0, 0, 0, V * 1.05, false);
    const m = new THREE.Mesh(g, mat);
    m.visible = false;
    m.castShadow = false;
    m.receiveShadow = false;
    return m;
  }
  const accMeshes = {
    crown:      buildAccMesh("crown"),
    wizard_hat: buildAccMesh("wizard_hat"),
    shades:     buildAccMesh("shades"),
    scarf:      buildAccMesh("scarf")
  };
  accMeshes.crown.position.set(0, 7.2 * V, 1.0 * V);
  accMeshes.wizard_hat.position.set(0, 7.0 * V, 0.8 * V);
  accMeshes.shades.position.set(0, 4.2 * V, 5.2 * V);
  accMeshes.scarf.position.set(0, 8.8 * V, 0.8 * V);
  head.add(accMeshes.crown, accMeshes.wizard_hat, accMeshes.shades);
  body.add(accMeshes.scarf);
  let activeAccessory = "none";

  for (const m of [body, head, wingL, wingR, tail, armL, armR]) {
    m.castShadow = false;
    m.receiveShadow = false;
  }
  root.add(body, head, wingL, wingR, tail, armL, armR);

  // Pre-allocated single grabbed block visual for Item 7 (on-screen Dragon Claw Attack -> +1 draw call only while flinging!)
  const grabMat = new THREE.MeshPhongMaterial({
    color: 0xffffff, vertexColors: true, shininess: 145,
    specular: new THREE.Color(0xb8c8e8), emissive: new THREE.Color(0x141824), emissiveIntensity: 0.14
  });
  const grabMesh = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), grabMat);
  grabMesh.visible = false;
  grabMesh.frustumCulled = false;
  scene.add(grabMesh);
  let clawAnim = null;

  // Cute dragon egg (shown only in Evolution Mode Stage 0, then hatches into the young dragon).
  const eggGrp = new THREE.Group();
  const eggMat = new THREE.MeshPhongMaterial({ color: 0xffc845, shininess: 140, specular: 0xffffff, emissive: 0x3b1e00, emissiveIntensity: 0.25 });
  const eggShell = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), eggMat);
  eggShell.scale.set(0.88, 1.18, 0.88);
  eggShell.position.y = 0.66;
  const spotMat = new THREE.MeshPhongMaterial({ color: 0xff5a24, shininess: 120, specular: 0xffddaa, emissive: 0x661a00, emissiveIntensity: 0.32 });
  const spotGeo = new THREE.BoxGeometry(0.24, 0.22, 0.24);
  [[-0.36, 0.62, 0.34], [0.34, 0.82, 0.28], [0.0, 0.44, 0.46], [0.22, 0.56, -0.36]].forEach(([sx, sy, sz]) => {
    const sp = new THREE.Mesh(spotGeo, spotMat);
    sp.position.set(sx, sy, sz);
    eggGrp.add(sp);
  });
  eggGrp.add(eggShell);
  eggGrp.visible = false;
  root.add(eggGrp);

  // Single THREE.Points mouth spark/ember vortex (max 48, used for inhale + billowing fire sparks — NO rigid straight cone!)
  const F_MAX = 48;
  const fPos = new Float32Array(F_MAX * 3);
  const fVel = new Float32Array(F_MAX * 3);
  const fLife = new Float32Array(F_MAX);
  const fGeo = new THREE.BufferGeometry();
  fGeo.setAttribute("position", new THREE.BufferAttribute(fPos, 3));
  const _sparkTex = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const x = c.getContext("2d");
    const g = x.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0.0, "rgba(255,255,255,1)");
    g.addColorStop(0.42, "rgba(255,235,170,0.85)");
    g.addColorStop(1.0, "rgba(255,120,0,0)");
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const fMat = new THREE.PointsMaterial({
    color: 0xffd152, map: _sparkTex, size: 0.34, transparent: true, opacity: 0.96,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true
  });
  const firePts = new THREE.Points(fGeo, fMat);
  firePts.frustumCulled = false;
  firePts.visible = false;
  scene.add(firePts);

  let fireCount = 0;
  let hopT = 0;
  let angryT = 0;
  let evoStage = 3;
  let evoMode = false;
  let blinkT = 3.2;
  let baseY = 0;
  let sadMode = false;
  let breathTheme = null;
  const _mouthW = new THREE.Vector3();
  const _mouthDir = new THREE.Vector3();
  const _targetV = new THREE.Vector3();
  const _clawPos = new THREE.Vector3();

  function getMouthPose(outPos, outDir){
    root.updateMatrixWorld(true);
    mouthAnchor.getWorldPosition(outPos);
    if (outDir) {
      outDir.set(0, -0.14, 1).transformDirection(head.matrixWorld).normalize();
    }
    return outPos;
  }

  // Item 2: Explicit Dragon Behavior Finite State Machine (IN_HOUSE, EXITING, FLYING, PERCHED, ENTERING)
  let fsmState = "PERCHED"; // "IN_HOUSE" | "EXITING" | "FLYING" | "PERCHED" | "ENTERING"
  let houseCfg = null;      // { inside: Vector3, entrance: Vector3, roof: Vector3 }
  let houseVisitTimer = 46 + Math.random() * 40; // ~40-90s random visit to house
  let houseStayTimer = 0;
  let queuedAbility = null; // () => void queued while exiting house (NEVER blocks input!)
  let perches = [];
  let curPerchIdx = 1;
  let roamTimer = 7.5;
  let flight = null;   // { sx,sy,sz, sry, ex,ey,ez, ery, age, dur, arcH, doLoop, loopDir, prevX, prevZ, onDone, safeZoneOnly }
  let fireAnim = null;

  function setDragonVisibleInside(ratio){
    // Smoothly scales/tucks dragon inside open arched cave entrance (stays slightly peeking or tucked!)
    root.visible = ratio > 0.05;
  }

  function exitHouse(thenDo = null){
    if (!houseCfg) { if (thenDo) thenDo(); return; }
    if (fsmState === "EXITING") {
      if (thenDo) queuedAbility = thenDo;
      return;
    }
    fsmState = "EXITING";
    root.visible = true;
    const targetPerch = perches[curPerchIdx] || { x: houseCfg.entrance.x, y: houseCfg.entrance.y, z: houseCfg.entrance.z + 0.4, ry: 0 };
    if (thenDo) queuedAbility = thenDo;
    startFlightTo(targetPerch.x, targetPerch.y, targetPerch.z, targetPerch.ry, 0.72, 0.55, () => {
      baseY = targetPerch.y;
      fsmState = "PERCHED";
      hopT = 0.28;
      houseVisitTimer = 42 + Math.random() * 46;
      const runNext = queuedAbility;
      queuedAbility = null;
      if (runNext) runNext();
    }, false, true);
  }

  function enterHouse(){
    if (!houseCfg || fsmState !== "PERCHED" || flight || fireAnim || clawAnim) return false;
    fsmState = "ENTERING";
    const inside = houseCfg.inside;
    startFlightTo(inside.x, inside.y, inside.z, 0, 0.85, 0.45, () => {
      baseY = inside.y;
      fsmState = "IN_HOUSE";
      houseStayTimer = 10 + Math.random() * 8;
    }, false, true);
    return true;
  }

  const tris = [bodyGeo, headGeo, wingLGeo, wingRGeo, tailGeo, armLGeo, armRGeo]
    .reduce((acc, g) => acc + g.attributes.position.count / 3, 0);
  console.log(`[DRAGON] limbs=7 drawCalls=7 triangles=${Math.round(tris)}`);

  scene.add(root);

  function snapToPerch(idx){
    const p = perches[idx];
    if (!p) return;
    curPerchIdx = idx;
    root.position.set(p.x, p.y, p.z);
    root.rotation.set(0, p.ry, 0);
    baseY = p.y;
  }

  // Smooth curved flight (with optional full 360° aerial showcase loop; safeZoneOnly stays above board/house!)
  function startFlightTo(tx, ty, tz, tryRot, dur, arcH, onDone, doLoop = false, safeZoneOnly = false){
    flight = {
      sx: root.position.x, sy: root.position.y, sz: root.position.z, sry: root.rotation.y,
      ex: tx, ey: ty, ez: tz, ery: tryRot,
      age: 0, dur, arcH, doLoop, safeZoneOnly,
      loopDir: Math.random() > 0.5 ? 1 : -1,
      prevX: root.position.x, prevZ: root.position.z,
      onDone
    };
  }

  function emitMouthSparks(tx, ty, tz){
    getMouthPose(_mouthW, _mouthDir);
    const dx = tx - _mouthW.x, dy = ty - _mouthW.y, dz = tz - _mouthW.z;
    const len = Math.max(0.01, Math.hypot(dx, dy, dz));
    const nx = dx / len, ny = dy / len, nz = dz / len;
    for (let i = 0; i < F_MAX; i++) {
      fPos[i * 3]     = _mouthW.x + (Math.random() - 0.5) * 0.14;
      fPos[i * 3 + 1] = _mouthW.y + (Math.random() - 0.5) * 0.12;
      fPos[i * 3 + 2] = _mouthW.z + (Math.random() - 0.5) * 0.14;
      const spd = 2.6 + Math.random() * 2.2;
      fVel[i * 3]     = nx * spd + (Math.random() - 0.5) * 0.95;
      fVel[i * 3 + 1] = ny * spd + (Math.random() - 0.5) * 0.65;
      fVel[i * 3 + 2] = nz * spd + (Math.random() - 0.5) * 0.95;
      fLife[i] = 0.30 + Math.random() * 0.30;
    }
    fireCount = F_MAX;
    firePts.visible = true;
    fGeo.attributes.position.needsUpdate = true;
  }

  function emitCheerFire(rocketPool, intensity = 1){
    if (!rocketPool) return;
    getMouthPose(_mouthW);
    const fCols = (breathTheme && breathTheme.flameCols) || [0xffd84a, 0xff8a00, 0xfff0a0];
    const count = Math.min(10, 4 + Math.ceil(intensity) * 2);
    for (let k = 0; k < count; k++) {
      rocketPool.emitFlame(
        _mouthW.x + (Math.random() - 0.5) * 0.24,
        _mouthW.y + (Math.random() - 0.5) * 0.14,
        _mouthW.z + (Math.random() - 0.5) * 0.18,
        (Math.random() - 0.5) * 0.45,
        1.9 + Math.random() * 1.1,
        0.2 + Math.random() * 0.45,
        0.58,
        0.22 + Math.random() * 0.08,
        fCols[k % fCols.length]
      );
    }
  }

  return {
    group: root,
    head,
    mouthAnchor,
    getMouthPose,
    firePts,
    eggGrp,
    grabMesh,
    removeFromScene(){
      scene.remove(root);
      scene.remove(firePts);
      scene.remove(grabMesh);
    },
    setAccessory(id){
      activeAccessory = id || "none";
      for (const k of Object.keys(accMeshes)) accMeshes[k].visible = (k === activeAccessory);
    },
    getAccessory(){ return activeAccessory; },
    setHouseConfig(cfg){
      houseCfg = cfg || null;
    },
    getBehaviorState(){ return fsmState; },
    startFromHouse(){
      if (!houseCfg) return;
      flight = null; fireAnim = null; clawAnim = null; queuedAbility = null;
      root.visible = true;
      root.position.copy(houseCfg.inside);
      root.rotation.set(0, 0, 0);
      baseY = houseCfg.inside.y;
      fsmState = "IN_HOUSE";
      houseStayTimer = 0;
      exitHouse();
    },
    wakeFromHouse(doCelebrate = true){
      if (fsmState === "IN_HOUSE" || fsmState === "ENTERING") {
        flight = null;
        exitHouse(doCelebrate ? () => { hopT = 0.56; } : null);
      } else if (doCelebrate && !flight && !fireAnim && !clawAnim) {
        hopT = 0.56;
      }
    },
    setBaseY(y){ baseY = y; root.position.y = y; },
    setBreathTheme(theme){
      breathTheme = theme || null;
      if (breathTheme && fMat) fMat.color.setHex(breathTheme.sparkHex || 0xffd152);
    },
    setEvoStage(stage, isEvoMode, targetScale = 0.92){
      evoStage = stage;
      evoMode = !!isEvoMode;
      const isEgg = evoMode && stage === 0;
      eggGrp.visible = isEgg;
      body.visible = head.visible = wingL.visible = wingR.visible = tail.visible = armL.visible = armR.visible = !isEgg;
      root.scale.setScalar(targetScale);
    },
    triggerAngry(rocketPool){
      angryT = 1.15;
      hopT = 0.50;
      if (rocketPool) {
        _mouthW.set(0, 11.5 * V, 7.5 * V);
        root.localToWorld(_mouthW);
        const fCols = (breathTheme && breathTheme.flameCols) || [0xff4500, 0xffd54f];
        const sCols = (breathTheme && breathTheme.smokeCols) || [0x3b4256];
        for (let k = 0; k < 5; k++) {
          rocketPool.emitSmoke(
            _mouthW.x + (Math.random() - 0.5) * 0.4, _mouthW.y + 0.1, _mouthW.z + 0.2,
            (Math.random() - 0.5) * 1.8, 1.2 + Math.random() * 1.0, 0.8 + Math.random() * 1.2,
            0.95 + Math.random() * 0.4, 0.55, sCols[k % sCols.length]
          );
          rocketPool.emitFlame(
            _mouthW.x + (Math.random() - 0.5) * 0.3, _mouthW.y, _mouthW.z + 0.25,
            (Math.random() - 0.5) * 2.2, 0.8 + Math.random() * 1.2, 1.4 + Math.random() * 1.4,
            0.85, 0.28, fCols[k % fCols.length]
          );
        }
      }
    },
    eatFeed(rocketPool){
      hopT = 0.56;
      if (rocketPool) {
        _mouthW.set(0, 10 * V, 2 * V);
        root.localToWorld(_mouthW);
        for (let k = 0; k < 4; k++) {
          rocketPool.emitFlame(
            _mouthW.x + (Math.random() - 0.5) * 0.5, _mouthW.y + (Math.random() - 0.5) * 0.3, _mouthW.z + (Math.random() - 0.5) * 0.5,
            (Math.random() - 0.5) * 1.6, 1.5 + Math.random() * 1.0, (Math.random() - 0.5) * 1.6,
            0.85, 0.32, 0xffe066
          );
        }
      }
    },
    // Fever FX lives on the BOARD now — the dragon itself stays completely clean (no aura, no color change)
    setFever(){ /* no-op: fever visuals are board-side */ },
    setSad(on){
      sadMode = !!on;
      if (sadMode) { flight = null; hopT = 0; }
    },
    setPerches(list, startIdx = 1){
      perches = list || [];
      if (perches.length) snapToPerch(Math.min(startIdx, perches.length - 1));
    },
    setTint(hex){
      // Subtle tint for shop skin selection (keeps vertex colors rich!)
      mat.color.setHex(hex || 0xffffff);
    },
    celebrate(){
      if (fsmState === "IN_HOUSE" || fsmState === "ENTERING") {
        flight = null;
        exitHouse(() => { hopT = 0.56; });
        return;
      }
      if (!flight && !fireAnim && !clawAnim) hopT = 0.56;
    },
    celebrateWithFire(rocketPool, intensity = 1){
      const cheer = () => {
        if (!flight && !fireAnim && !clawAnim) hopT = 0.56;
        emitCheerFire(rocketPool, intensity);
      };
      if (fsmState === "IN_HOUSE" || fsmState === "ENTERING") {
        flight = null;
        exitHouse(cheer);
      } else if (fsmState === "EXITING") {
        exitHouse(cheer);
      } else {
        cheer();
      }
    },
    // Item 8: Joyful Perfect Clear celebration — exits house if inside, big victory jump + fire show!
    celebratePerfect(rocketPool){
      if (fsmState === "IN_HOUSE" || fsmState === "ENTERING") {
        flight = null;
        exitHouse(() => {
          hopT = 0.95;
          emitMouthSparks(0, 2.4, -0.5);
        });
        return;
      }
      hopT = 0.95;
      emitMouthSparks(0, 2.4, -0.5);
      if (rocketPool) {
        _mouthW.set(0, 12.6 * V, 8.2 * V);
        root.localToWorld(_mouthW);
        const fCols = (breathTheme && breathTheme.flameCols) || [0xffd84a, 0xff8a00, 0xfff0a0];
        for (let k = 0; k < 10; k++) {
          const ang = (k / 10) * Math.PI * 2;
          rocketPool.emitFlame(
            _mouthW.x + Math.cos(ang) * 0.22, _mouthW.y + 0.12, _mouthW.z + Math.sin(ang) * 0.22,
            Math.cos(ang) * 2.2, 2.4 + Math.random() * 1.4, Math.sin(ang) * 2.2,
            0.95, 0.42, fCols[k % fCols.length]
          );
        }
      }
    },
    // Item 4 & 2: Slow, Readable 7-Phase Single-Cell Dragon Claw Attack — queues clean house exit if IN_HOUSE!
    clawAttack(tx, ty, tz, pieceGeo, blockColorHex, blockMatSrc, pools, cbs = {}, isLow = false){
      const runClaw = () => {
        flight = null;
        fsmState = "FLYING";
        const p = perches[curPerchIdx] || { x: root.position.x, y: baseY, z: root.position.z, ry: root.rotation.y };
        const ax = THREE.MathUtils.clamp(tx * 0.72, -2.15, 2.15);
        const ay = ty + 1.02;
        const az = THREE.MathUtils.clamp(tz - 1.28, -3.55, 1.35);
        const faceYaw = Math.atan2(tx - ax, tz - az);
        const lookFromPerchYaw = Math.atan2(tx - p.x, tz - p.z);
        const useRight = tx >= ax;
        const flingX = tx >= 0 ? 1 : -1;
        if (pieceGeo) grabMesh.geometry = pieceGeo;
        if (blockMatSrc) {
          grabMat.color.copy(blockMatSrc.color);
          grabMat.map = blockMatSrc.map || null;
          if (blockMatSrc.emissive) grabMat.emissive.copy(blockMatSrc.emissive);
          grabMat.emissiveIntensity = blockMatSrc.emissiveIntensity ?? 0.14;
          grabMat.shininess = blockMatSrc.shininess ?? 145;
          grabMat.needsUpdate = true;
        } else {
          grabMat.map = null;
          grabMat.color.setHex(blockColorHex || 0xff8a00);
        }
        grabMesh.position.set(tx, ty, tz);
        grabMesh.rotation.set(0, 0, 0);
        grabMesh.scale.setScalar(1);
        grabMesh.visible = true;
        clawAnim = {
          sx: p.x, sy: p.y, sz: p.z, sry: p.ry,
          ax, ay, az, faceYaw, lookFromPerchYaw, tx, ty, tz,
          useRight, flingX,
          colorHex: blockColorHex || 0xff8a00,
          pools, cbs, isLow,
          age: 0, grabbed: false, lifted: false, thrown: false, exploded: false,
          liftX: tx, liftY: ty + 1.45, liftZ: tz - 0.15,
          apexX: tx + flingX * 1.35, apexY: ty + 3.45, apexZ: tz - 1.15
        };
      };
      if (fsmState === "IN_HOUSE" || fsmState === "ENTERING" || fsmState === "EXITING") {
        exitHouse(runClaw);
        return;
      }
      runClaw();
    },
    breatheFire(targetX, targetY, targetZ){
      emitMouthSparks(targetX, targetY, targetZ);
      hopT = 0.42;
    },
    // AAA Cinematic Dragon Fire — queues clean house exit if IN_HOUSE so logic never waits!
    flyToCenterAndBreathe(tx, ty, tz, rocketPool, onIgnite, onDone){
      const runFire = () => {
        fsmState = "FLYING";
        const hoverX = tx * 0.35;
        const hoverY = ty + 2.05;
        const hoverZ = Math.max(-1.8, tz - 1.75);
        const faceYaw = Math.atan2(tx - hoverX, tz - hoverZ);
        fireAnim = {
          tx, ty, tz, hoverX, hoverY, hoverZ, faceYaw,
          age: 0, phase: 0, emitAcc: 0, ignited: false,
          rocketPool, onIgnite, onDone
        };
        startFlightTo(hoverX, hoverY, hoverZ, faceYaw, 0.42, 1.35, () => {
          if (fireAnim) { fireAnim.phase = 1; fireAnim.age = 0; }
        }, false);
      };
      if (fsmState === "IN_HOUSE" || fsmState === "ENTERING" || fsmState === "EXITING") {
        exitHouse(runFire);
        return;
      }
      runFire();
    },
    isActive(){ return hopT > 0 || angryT > 0 || fireCount > 0 || !!flight || !!fireAnim || !!clawAnim || fsmState === "EXITING" || fsmState === "ENTERING"; },
    maybeRoam(dt, allowRoam, isDragging = false, lowFreq = false){
      if (!allowRoam || (evoMode && evoStage === 0)) return false;
      if (fireAnim || clawAnim || flight) return false;
      // 1) If currently resting IN_HOUSE, count down until exiting back out!
      if (fsmState === "IN_HOUSE") {
        houseStayTimer -= dt;
        if (houseStayTimer <= 0) {
          exitHouse();
          return true;
        }
        return false;
      }
      if (fsmState !== "PERCHED" || perches.length < 2) return false;
      // 2) Occasional visit into Dragon House (~40-90s random, slower on low/battery mode)
      const rate = lowFreq ? 0.55 : 1.0;
      if (houseCfg) {
        houseVisitTimer -= dt * rate;
        if (houseVisitTimer <= 0 && !isDragging) {
          houseVisitTimer = 42 + Math.random() * 48;
          return enterHouse();
        }
      }
      // 3) Occasional safe flight around house & safe board-edge perches (NEVER flies over board while dragging!)
      roamTimer -= dt * rate;
      if (roamTimer <= 0) {
        roamTimer = (lowFreq ? 16.0 : 9.0) + Math.random() * (lowFreq ? 10.0 : 6.0);
        if (isDragging) {
          // Defer flight cleanly until drag ends so dragon never flies across active placement!
          roamTimer = 2.0;
          return false;
        }
        let next = curPerchIdx;
        while (next === curPerchIdx) next = (Math.random() * perches.length) | 0;
        const p = perches[next];
        curPerchIdx = next;
        fsmState = "FLYING";
        const doCenterCircle = !lowFreq && Math.random() < 0.45;
        startFlightTo(p.x, p.y, p.z, p.ry, doCenterCircle ? 2.55 : 1.35, doCenterCircle ? 1.75 : 1.15, () => {
          baseY = p.y;
          fsmState = "PERCHED";
          hopT = 0.28;
        }, doCenterCircle, false);
        return true;
      }
      return false;
    },
    update(dt, t){
      const isFlying = !!flight || !!fireAnim;

      // 1) Active flight interpolation (center-board 360° circle + strict portrait-frame bounds so dragon NEVER leaves screen!)
      if (flight) {
        const f = flight;
        f.age += dt;
        const p = Math.min(1, f.age / f.dur);
        const s = p * p * (3 - 2 * p);
        let nx, ny, nz;
        if (f.doLoop) {
          // Smooth blend from start perch -> graceful 360° circle centered right above the middle of the board -> end perch!
          const env = Math.sin(p * Math.PI);
          const blend = Math.pow(env, 0.75);
          const angle = f.loopDir * (p * Math.PI * 2.0);
          const circleX = Math.sin(angle) * 1.60;
          const circleZ = -0.35 - Math.cos(angle) * 1.45;
          const linX = f.sx + (f.ex - f.sx) * s;
          const linZ = f.sz + (f.ez - f.sz) * s;
          nx = linX * (1 - blend) + circleX * blend;
          nz = linZ * (1 - blend) + circleZ * blend;
          ny = f.sy + (f.ey - f.sy) * s + env * f.arcH;
        } else {
          // Playful curved arc slightly toward board center so it stays clearly framed
          const env = Math.sin(p * Math.PI);
          nx = (f.sx + (f.ex - f.sx) * s) * (1 - env * 0.25);
          nz = (f.sz + (f.ez - f.sz) * s) + env * 0.65;
          ny = f.sy + (f.ey - f.sy) * s + env * f.arcH;
        }
        // Hard portrait-frustum clamp (allows deeper house Z when entering/exiting lair, tighter X so wings NEVER clip portrait edges!)
        nx = THREE.MathUtils.clamp(nx, -1.95, 1.95);
        nz = THREE.MathUtils.clamp(nz, f.safeZoneOnly ? -5.8 : -4.9, 1.85);
        ny = THREE.MathUtils.clamp(ny, 0.40, 3.35);
        const vx = nx - f.prevX, vz = nz - f.prevZ;
        f.prevX = nx; f.prevZ = nz;
        root.position.set(nx, ny, nz);

        // Turn dragon smoothly along its actual 3D flight velocity vector + bank wings into the turn!
        if (p < 0.88 && (vx * vx + vz * vz) > 1e-6) {
          const velYaw = Math.atan2(vx, vz);
          let dY = velYaw - root.rotation.y;
          while (dY >  Math.PI) dY -= Math.PI * 2;
          while (dY < -Math.PI) dY += Math.PI * 2;
          root.rotation.y += dY * Math.min(1, dt * 9.5);
          // Bank smoothly into the turn so wings & back spikes show dramatically!
          const bank = THREE.MathUtils.clamp(-dY * 0.55, -0.45, 0.45);
          root.rotation.z += (bank - root.rotation.z) * Math.min(1, dt * 8);
          root.rotation.x = Math.sin(p * Math.PI) * 0.24;
        } else {
          let dYaw = f.ery - root.rotation.y;
          while (dYaw >  Math.PI) dYaw -= Math.PI * 2;
          while (dYaw < -Math.PI) dYaw += Math.PI * 2;
          root.rotation.y += dYaw * Math.min(1, dt * 10);
          root.rotation.z *= Math.max(0, 1 - dt * 10);
          root.rotation.x *= Math.max(0, 1 - dt * 10);
        }

        if (p >= 1) {
          root.position.set(f.ex, f.ey, f.ez);
          root.rotation.set(0, f.ery, 0);
          const cb = f.onDone;
          flight = null;
          if (cb) cb();
        }
      }

      // 2) Organic Skin-Specific Dragon Breath: Inhale Glow -> Sweeping Elemental Torrent + Mist/Smoke (ZERO new draw calls!)
      if (fireAnim && fireAnim.phase === 1) {
        const fa = fireAnim;
        const bt = breathTheme;
        const heatHex = (bt && bt.heatHex) || 0xff5500;
        const fCols = (bt && bt.flameCols) || [0xffd54f];
        const sCols = (bt && bt.smokeCols) || [0x2f374a, 0x4b556e];
        fa.age += dt;
        root.position.y = fa.hoverY + Math.sin(fa.age * 11) * 0.10;
        if (fa.age < 0.22) {
          const p = fa.age / 0.22;
          root.rotation.x = -0.24 * p;
          head.rotation.x = -0.40 * p;
          body.scale.set(1 + p * 0.08, 1 + p * 0.11, 1 + p * 0.08);
          fa.emitAcc += dt;
          if (fa.emitAcc >= 0.055 && fa.rocketPool) {
            fa.emitAcc = 0;
            getMouthPose(_mouthW);
            fa.rocketPool.emitFlame(
              _mouthW.x + (Math.random() - 0.5) * 0.25, _mouthW.y + (Math.random() - 0.5) * 0.18, _mouthW.z + (Math.random() - 0.5) * 0.25,
              0, 0.4, 0, 0.55, 0.18, fCols[0]
            );
          }
        } else if (fa.age < 1.04) {
          const bp = (fa.age - 0.22) / 0.82;
          const sweep = Math.sin(bp * Math.PI * 2.2) * 0.42;
          const recoil = Math.sin(fa.age * 28) * 0.05;
          root.rotation.x = 0.34 + recoil;
          root.rotation.y = fa.faceYaw + sweep * 0.50;
          head.rotation.x = 0.42 + recoil * 1.4;
          head.rotation.y = sweep * 0.65;

          if (!fa.ignited && fa.age >= 0.32) {
            fa.ignited = true;
            emitMouthSparks(fa.tx, fa.ty, fa.tz);
            if (fa.onIgnite) fa.onIgnite();
          }

          fa.emitAcc += dt;
          if (fa.emitAcc >= 0.024 && fa.rocketPool) {
            fa.emitAcc = 0;
            getMouthPose(_mouthW);
            const sx = Math.sin(bp * Math.PI * 2.2) * 1.05;
            const jx = sx + (Math.random() - 0.5) * 0.55;
            const jz = Math.cos(bp * Math.PI * 2.2) * 0.45 + (Math.random() - 0.5) * 0.55;
            fa.rocketPool.emitDragonFire(_mouthW.x, _mouthW.y, _mouthW.z, fa.tx + jx, fa.ty + 0.08, fa.tz + jz, 7, bt);
            for (let k = 0; k < 2; k++) {
              fa.rocketPool.emitSmoke(
                fa.tx + jx * 0.85 + (Math.random() - 0.5) * 0.65,
                fa.ty + 0.14,
                fa.tz + jz * 0.85 + (Math.random() - 0.5) * 0.65,
                (Math.random() - 0.5) * 1.8, 1.3 + Math.random() * 1.3, (Math.random() - 0.5) * 1.8,
                1.35 + Math.random() * 0.70, 0.65 + Math.random() * 0.30, sCols[k % sCols.length]
              );
            }
          }
        } else {
          head.rotation.y = 0;
          fa.phase = 2;
          const nextIdx = perches.length ? (curPerchIdx + 1) % perches.length : 0;
          const dest = perches[nextIdx] || { x: 0, y: baseY, z: -3.2, ry: 0 };
          curPerchIdx = nextIdx;
          const doneCb = fa.onDone;
          startFlightTo(dest.x, dest.y, dest.z, dest.ry, 0.52, 1.35, () => {
            baseY = dest.y;
            fireAnim = null;
            fsmState = "PERCHED";
            hopT = 0.26;
            if (doneCb) doneCb();
          }, false);
        }
      }

      if (fireAnim && fireAnim.phase === 1) {
        // existing breath phase runs above
      }
      // Item 4: Slow, Readable 7-Phase Single-Cell Dragon Claw Attack (~3.0s total, NEVER locks input!)
      if (clawAnim) {
        const ca = clawAnim;
        ca.age += dt;
        const tC = ca.age;
        const arm = ca.useRight ? armR : armL;
        const otherArm = ca.useRight ? armL : armR;
        if (tC < 0.30) {
          // 1) Dikkat (300ms): head turns toward target cell, wings flare open, slight crouch anticipation
          const p = tC / 0.30;
          const ep = p * p * (3 - 2 * p);
          root.position.set(ca.sx, ca.sy - ep * 0.12, ca.sz);
          root.rotation.y = ca.sry + (ca.lookFromPerchYaw - ca.sry) * ep * 0.65;
          root.rotation.x = 0.18 * ep;
          head.rotation.y = (ca.lookFromPerchYaw - root.rotation.y) * 0.6;
          head.rotation.x = 0.25 * ep;
          arm.rotation.x = -0.35 * ep;
        } else if (tC < 0.75) {
          // 2) Atılma (450ms, ease-in-out): glide smoothly above/behind target cell without covering board!
          const p = (tC - 0.30) / 0.45;
          const ep = p * p * (3 - 2 * p);
          root.position.set(
            ca.sx + (ca.ax - ca.sx) * ep,
            ca.sy + (ca.ay - ca.sy) * ep + Math.sin(p * Math.PI) * 0.72,
            ca.sz + (ca.az - ca.sz) * ep
          );
          root.rotation.y = ca.sry + (ca.faceYaw - ca.sry) * ep;
          root.rotation.x = 0.26 * ep;
          head.rotation.x = 0.32 * ep;
          arm.rotation.x = -0.35 - 0.60 * ep;
          arm.scale.set(1 + ep * 0.22, 1 + ep * 0.28, 1 + ep * 0.28);
        } else if (tC < 1.10) {
          // 3) Kavrama (350ms): claw wraps block, short squeeze tremble + dust/spark puff
          if (!ca.grabbed) {
            ca.grabbed = true;
            if (ca.cbs.onGrab) ca.cbs.onGrab();
            if (ca.pools && ca.pools.burst) ca.pools.burst.spawnImpactEffects(ca.tx, ca.ty + 0.08, ca.tz, ca.isLow);
          }
          const p = (tC - 0.75) / 0.35;
          const tremble = Math.sin(p * 38) * 0.045;
          root.position.set(ca.ax + tremble, ca.ay - p * 0.10, ca.az);
          root.rotation.x = 0.34;
          arm.rotation.x = -0.95 + Math.sin(p * Math.PI) * 0.18;
          arm.rotation.z = (ca.useRight ? 0.34 : -0.34) * Math.sin(p * Math.PI * 0.5);
          arm.scale.set(1.22 - p * 0.14, 1.28, 1.28);
          grabMesh.position.set(ca.tx + tremble * 0.65, ca.ty + p * 0.12, ca.tz);
          grabMesh.scale.set(1 - p * 0.08, 1 + p * 0.06, 1 - p * 0.08);
        } else if (tC < 1.55) {
          // 4) Kaldırma (450ms): block rises in claw while dragon hovers & flaps; gentle sway + light particles
          if (!ca.lifted) {
            ca.lifted = true;
            if (ca.cbs.onLift) ca.cbs.onLift();
          }
          const p = (tC - 1.10) / 0.45;
          const ep = 1 - (1 - p) * (1 - p);
          const sway = Math.sin(p * Math.PI * 2.5) * 0.14;
          root.position.set(ca.ax, ca.ay - 0.10 + ep * 1.15, ca.az - ep * 0.15);
          root.rotation.x = 0.34 - ep * 0.42;
          arm.rotation.x = -0.95 + ep * 0.38;
          arm.rotation.z = (ca.useRight ? 0.25 : -0.25);
          grabMesh.position.set(
            ca.tx + sway * 0.55,
            ca.ty + 0.12 + ep * 1.32,
            ca.tz - ep * 0.15
          );
          grabMesh.rotation.z = sway;
          grabMesh.rotation.y = p * 0.8;
          grabMesh.scale.setScalar(1.0);
          if (ca.pools && ca.pools.smoke && Math.random() < (ca.isLow ? 0.12 : 0.28)) {
            ca.pools.smoke.emitSmoke(
              grabMesh.position.x + (Math.random() - 0.5) * 0.45,
              grabMesh.position.y - 0.18,
              grabMesh.position.z + (Math.random() - 0.5) * 0.45,
              (Math.random() - 0.5) * 0.9, -0.35, (Math.random() - 0.5) * 0.9,
              0.42, 0.32, 0xdce4f5
            );
          }
        } else if (tC < 2.05) {
          // 5) Fırlatma (500ms, slow-mo windup -> fast snap!): spinning rising arc toward apex + brief trail
          if (!ca.thrown) {
            ca.thrown = true;
            if (ca.cbs.onThrow) ca.cbs.onThrow();
          }
          const p = (tC - 1.55) / 0.50;
          // Slow-mo start (cubic ease-in-out acceleration!)
          const ep = p < 0.35 ? (p * p * 1.2) : (0.147 + Math.pow((p - 0.35) / 0.65, 1.55) * 0.853);
          root.position.set(ca.ax - ca.flingX * ep * 0.28, ca.ay + 1.05 + Math.sin(p * Math.PI) * 0.35, ca.az - 0.15 - ep * 0.25);
          root.rotation.x = -0.08 - ep * 0.42;
          root.rotation.y = ca.faceYaw - ca.flingX * ep * 0.48;
          arm.rotation.x = -0.57 + ep * 1.65;
          arm.rotation.z = 0;
          arm.scale.setScalar(1.22 - ep * 0.22);

          const bx = ca.liftX + (ca.apexX - ca.liftX) * ep;
          const by = ca.liftY + (ca.apexY - ca.liftY) * ep + Math.sin(p * Math.PI) * 0.55;
          const bz = ca.liftZ + (ca.apexZ - ca.liftZ) * ep;
          grabMesh.position.set(bx, by, bz);
          grabMesh.rotation.x = ep * 9.5;
          grabMesh.rotation.y = ep * 8.0 * ca.flingX;
          grabMesh.rotation.z = ep * 6.5;
          grabMesh.scale.setScalar(1.0 + Math.sin(p * Math.PI) * 0.18);
          if (ca.pools && ca.pools.smoke && Math.random() < (ca.isLow ? 0.30 : 0.65)) {
            ca.pools.smoke.emitFlame(bx, by, bz, -ca.flingX * 0.8, -0.5, 0.4, 0.52, 0.18, ca.colorHex);
          }
        } else if (tC < 2.55) {
          // 6) Patlama at apex (2.05s) + 7a) Dönüş glide back to perch (500ms)
          if (!ca.exploded) {
            ca.exploded = true;
            grabMesh.visible = false;
            if (ca.cbs.onExplode) ca.cbs.onExplode(ca.apexX, ca.apexY, ca.apexZ);
          }
          const p = (tC - 2.05) / 0.50;
          const ep = p * p * (3 - 2 * p);
          const rx0 = ca.ax - ca.flingX * 0.28;
          const ry0 = ca.ay + 1.05;
          const rz0 = ca.az - 0.40;
          root.position.set(
            rx0 + (ca.sx - rx0) * ep,
            ry0 + (ca.sy - ry0) * ep + Math.sin(p * Math.PI) * 0.55,
            rz0 + (ca.sz - rz0) * ep
          );
          root.rotation.x = -0.50 * (1 - ep);
          root.rotation.y = ca.faceYaw - ca.flingX * 0.48 + (ca.sry - (ca.faceYaw - ca.flingX * 0.48)) * ep;
          arm.rotation.set(1.08 * (1 - ep), 0, 0);
          arm.scale.setScalar(1);
          otherArm.rotation.set(0, 0, 0);
        } else if (tC < 3.00) {
          // 7b) Victory pose on perch (450ms): joyful hop + proud wing flare!
          const p = (tC - 2.55) / 0.45;
          root.position.set(ca.sx, ca.sy + Math.sin(p * Math.PI) * 0.42, ca.sz);
          root.rotation.set(-Math.sin(p * Math.PI) * 0.16, ca.sry, 0);
          armL.rotation.set(-Math.sin(p * Math.PI) * 0.45, 0, 0);
          armR.rotation.set(-Math.sin(p * Math.PI) * 0.45, 0, 0);
        } else {
          grabMesh.visible = false;
          root.position.set(ca.sx, ca.sy, ca.sz);
          root.rotation.set(0, ca.sry, 0);
          armL.rotation.set(0, 0, 0); armL.scale.setScalar(1);
          armR.rotation.set(0, 0, 0); armR.scale.setScalar(1);
          baseY = ca.sy;
          fsmState = "PERCHED";
          const cb = ca.cbs && ca.cbs.onDone;
          clawAnim = null;
          if (cb) cb();
        }
      }

      // 3) Lively living-dragon motion (Fever visuals live on the board — dragon stays clean)
      if (angryT > 0) {
        angryT = Math.max(0, angryT - dt);
        root.rotation.z = Math.sin(t * 38) * 0.12 * Math.min(1, angryT);
      }
      if (eggGrp.visible) {
        eggGrp.rotation.z = Math.sin(t * (angryT > 0 ? 22 : (hopT > 0 ? 16 : 3.2))) * (angryT > 0 ? 0.24 : (hopT > 0 ? 0.18 : 0.06));
        eggGrp.scale.setScalar(1 + Math.sin(t * 4.5) * 0.035);
      }
      const isAngry = angryT > 0;
      const isClaw = !!clawAnim;
      const breath = Math.sin(t * (isAngry ? 9.0 : 2.6));
      body.scale.set(1 + breath * 0.025, 1 + breath * (isAngry ? 0.07 : 0.042), 1 + breath * 0.025);
      if (!isClaw) {
        armL.rotation.x = Math.sin(t * 2.6) * 0.08;
        armR.rotation.x = Math.sin(t * 2.6 + 0.6) * 0.08;
      }
      tail.rotation.y = Math.sin(t * (isFlying || isAngry || isClaw ? 10.5 : 3.2)) * (isFlying || isAngry || isClaw ? 0.46 : 0.30);
      tail.rotation.x = isFlying ? -0.15 : Math.sin(t * 1.8) * 0.06;

      // Clear visible wing flapping at rest AND strong deep wingstrokes while flying, clawing or angry!
      const flap = sadMode
        ? (-0.28 + Math.sin(t * 1.4) * 0.05)
        : (isFlying || isAngry || isClaw)
          ? Math.sin(t * 24) * 0.65
          : (Math.sin(t * 3.6) * 0.26 + (hopT > 0 ? Math.sin(t * 22) * 0.42 : 0));
      wingL.rotation.z =  0.18 + flap;
      wingR.rotation.z = -0.18 - flap;
      wingL.rotation.y = isFlying ? Math.cos(t * 22) * 0.16 : Math.cos(t * 3.6) * 0.06;
      wingR.rotation.y = isFlying ? -Math.cos(t * 22) * 0.16 : -Math.cos(t * 3.6) * 0.06;

      if (!fireAnim || fireAnim.phase !== 1) {
        if (sadMode) {
          head.rotation.z = Math.sin(t * 1.1) * 0.06;
          head.rotation.y = Math.sin(t * 0.7) * 0.08;
          head.rotation.x = 0.42 + Math.sin(t * 1.5) * 0.03;
        } else {
          head.rotation.z = Math.sin(t * 1.5) * 0.09;
          head.rotation.y = Math.sin(t * 0.9) * 0.14;
          head.rotation.x = 0.16 + Math.sin(t * 2.0) * 0.05;
        }
      }

      // Periodic blink squeeze
      blinkT -= dt;
      if (blinkT <= 0) blinkT = 3.0 + Math.random() * 2.2;
      head.scale.y = blinkT < 0.11 ? 0.92 : 1.0;

      // Joyful hop on line clears / landing bounce
      if (!flight && !fireAnim && !clawAnim) {
        if (hopT > 0) {
          hopT = Math.max(0, hopT - dt);
          const p = hopT / 0.56;
          root.position.y = baseY + Math.sin(p * Math.PI) * 0.48;
        } else {
          root.position.y = baseY + Math.sin(t * 2.6) * 0.02;
        }
      }

      // Update mouth fire embers
      if (fireCount > 0) {
        let alive = 0;
        for (let i = 0; i < F_MAX; i++) {
          if (fLife[i] <= 0) continue;
          fLife[i] -= dt;
          if (fLife[i] > 0) {
            fPos[i * 3]     += fVel[i * 3] * dt;
            fPos[i * 3 + 1] += fVel[i * 3 + 1] * dt;
            fPos[i * 3 + 2] += fVel[i * 3 + 2] * dt;
            alive++;
          } else {
            fPos[i * 3 + 1] = -999;
          }
        }
        fGeo.attributes.position.needsUpdate = true;
        if (alive === 0) { fireCount = 0; firePts.visible = false; }
      }
    }
  };
}
