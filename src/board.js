// Match-3 board: studio gummy jellies, 3D power-ups, cinematic pooled FX, gravity, goals.
import * as THREE from "three";
import { gsap } from "gsap";
import { CELL, COLS, ROWS, PIECE_R, COLORS, WALL_Z, CandyMaterial, IS_MOBILE_GPU, STUDIO_MATCAP } from "./world.js";
import { sfx } from "./audio.js";
import { makePieceMesh, releasePieceMesh, landSquash, setExcited, wobble, crownMat, makeGlow } from "./pieces.js";
export { makePieceMesh, landSquash, setExcited, wobble };

const tmpV = new THREE.Vector3();
const wV = new THREE.Vector3();      // scratch: world-space position for particles
const hudV = new THREE.Vector3();    // scratch: HUD target math
const hudLocal = new THREE.Vector3(0, 4.2, -4.6); // goal-badge target in board-local space
const wait = ms => new Promise(r=>setTimeout(r,ms));

// shared material for overlays (jar gum etc.)
const mats = COLORS.map(c => new CandyMaterial({
  color:c, roughness:0.14, clearcoat:1.0, clearcoatRoughness:0.06, emissive:c, emissiveIntensity:0.1 }));
const specialMats = { crown: crownMat };

// ---------- pooled energy shock rings & bomb blast meshes (ZERO runtime add/remove/geometry/material allocations!) ----------
const _beamUnitGeo = new THREE.BoxGeometry(1, 1, 1);
const _bShockGeo = new THREE.SphereGeometry(0.46, 12, 8);
const _bCoreGeo  = new THREE.SphereGeometry(0.38, 10, 8);
const _bSmokeGeo = new THREE.SphereGeometry(0.34, 8, 6);
const _bShockPool = [], _bCorePool = [], _bSmokePool = [];
const _bSmokeCols = [0x2a1410, 0x4a1d14, 0x261224, 0x6b2610, 0x1e1018];
const _bBlastPos  = new THREE.Vector3();
function acquireBombShock(){
  let m = _bShockPool.pop();
  if(!m){ m = new THREE.Mesh(_bShockGeo, new THREE.MeshBasicMaterial({ color: 0xff8c11, transparent: true, opacity: 0.84, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); m.userData.permPool = true; }
  return m;
}
function acquireBombCore(){
  let m = _bCorePool.pop();
  if(!m){ m = new THREE.Mesh(_bCoreGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.96, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); m.userData.permPool = true; }
  return m;
}
function acquireBombSmoke(colHex){
  let m = _bSmokePool.pop();
  if(!m){ m = new THREE.Mesh(_bSmokeGeo, new THREE.MeshBasicMaterial({ color: colHex, transparent: true, opacity: 0.72, depthWrite: false })); m.userData.permPool = true; }
  else m.material.color.setHex(colHex);
  return m;
}
const ringGeo = new THREE.TorusGeometry(0.5, 0.06, 6, 18);
const ringPool = []; let ringActive = 0; const RING_MAX = IS_MOBILE_GPU ? 8 : 18;
const activeRings = [];
function spawnRing(parent, pos, colorHex, power=1, delay=0){
  if(ringActive>=RING_MAX) return;
  ringActive++;
  let m = ringPool.pop();
  if(!m){ m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color:0xffffff, transparent:true, blending:THREE.AdditiveBlending, depthWrite:false })); m.rotation.x = -Math.PI/2; m.renderOrder=5; m.userData.permPool = true; }
  if(m.parent !== parent) parent.add(m);
  m.material.color.setHex(colorHex); m.material.opacity = 1;
  m.position.copy(pos); m.position.y += 0.05; m.scale.setScalar(0.25); m.visible = delay <= 0;
  // Pure rAF interpolation (ZERO GSAP allocations during explosions!)
  activeRings.push({ m, el: -delay, dur: 0.46, targetScale: power * 1.2 });
}

// ---------- pooled razor-thin slice gleam + 3D Half-Jelly pieces with visible glossy inner cut face ----------
const sliceGeo = new THREE.PlaneGeometry(0.88, 0.028);
const slicePool = [];
function spawnSliceFlash(parent, pos, colorHex){
  let m = slicePool.pop();
  if(!m){
    m = new THREE.Mesh(sliceGeo, new THREE.MeshBasicMaterial({ color:0xffffff, transparent:true, opacity:0.85, blending:THREE.AdditiveBlending, depthWrite:false, side:THREE.DoubleSide }));
    m.rotation.x = -Math.PI/2; m.renderOrder = 8; m.userData.permPool = true;
  }
  if(m.parent !== parent) parent.add(m);
  m.material.color.setHex(0xfffbe0); m.material.opacity = 0.85;
  m.position.set(pos.x, pos.y + 0.24, pos.z);
  m.rotation.z = (Math.random() - 0.5) * 0.6;
  m.scale.set(0.1, 1.0, 1); m.visible = true;
  gsap.killTweensOf(m.scale); gsap.killTweensOf(m.material);
  gsap.to(m.scale, { x: 1.3, y: 0.4, duration: 0.11, ease: "power2.out" });
  gsap.to(m.material, { opacity: 0, duration: 0.12, onComplete: () => { m.visible = false; m.scale.set(0,0,0); slicePool.push(m); } });
}

const halfCapGeo = new THREE.CircleGeometry(PIECE_R * 0.80, 10);
const halfDomeGeo = new THREE.SphereGeometry(PIECE_R * 0.80, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.5);
const halfPool = []; let halfActive = 0; const HALF_MAX = IS_MOBILE_GPU ? 14 : 24;
// Pre-warm ALL explosion pools at module init (Matcap shaded, low-poly, permanently parented -> ZERO runtime add/remove!)
for (let i = 0; i < (IS_MOBILE_GPU ? 14 : 24); i++) {
  const grp = new THREE.Group();
  const mat = new THREE.MeshMatcapMaterial({ color: 0xffffff, matcap: STUDIO_MATCAP });
  const capMat = new THREE.MeshMatcapMaterial({ color: 0xffffff, matcap: STUDIO_MATCAP });
  const dome = new THREE.Mesh(halfDomeGeo, mat);
  const cap = new THREE.Mesh(halfCapGeo, capMat); cap.rotation.x = Math.PI / 2;
  grp.add(dome, cap);
  grp.userData = { permPool: true, mat, capMat, a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), p: 0, sparked: false };
  grp.visible = false; grp.scale.set(0, 0, 0);
  halfPool.push(grp);
}
for (let i = 0; i < 12; i++) {
  const rm = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  rm.rotation.x = -Math.PI / 2; rm.renderOrder = 5; rm.userData.permPool = true; rm.visible = false; rm.scale.set(0, 0, 0);
  ringPool.push(rm);
}
for (let i = 0; i < 3; i++) { const bs = acquireBombShock(); bs.visible = false; _bShockPool.push(bs); const bc = acquireBombCore(); bc.visible = false; _bCorePool.push(bc); }
for (let i = 0; i < 14; i++) { const sm = acquireBombSmoke(_bSmokeCols[i % _bSmokeCols.length]); sm.visible = false; _bSmokePool.push(sm); }
// Pooled rainbow plasma beam groups (ZERO runtime add/remove/material allocations on Rocket blasts!)
const _beamPool = [];
const _beamWaveCols = [0xff1455, 0xffb800, 0x00ff88, 0x00d4ff, 0xc833ff];
function acquireRainbowBeam(){
  let grp = _beamPool.pop();
  if (!grp) {
    grp = new THREE.Group();
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xeaffff, transparent: true, opacity: 0.98, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const coreBar = new THREE.Mesh(_beamUnitGeo, coreMat);
    grp.add(coreBar);
    const mats = [coreMat], bars = [];
    _beamWaveCols.forEach(col => {
      const bm = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
      mats.push(bm);
      const bar = new THREE.Mesh(_beamUnitGeo, bm);
      grp.add(bar); bars.push(bar);
    });
    const haloMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    mats.push(haloMat);
    const haloBar = new THREE.Mesh(_beamUnitGeo, haloMat);
    grp.add(haloBar);
    grp.userData = { permPool: true, coreBar, bars, haloBar, mats };
  }
  return grp;
}
for (let i = 0; i < 3; i++) { const bm = acquireRainbowBeam(); bm.visible = false; _beamPool.push(bm); }
let bowlFeedTimer = null;
const _innerCol = new THREE.Color();

const activeHalves = [];
export function tickSlicedHalves(dt){
  // Update pooled shock rings directly in rAF (zero GSAP overhead!)
  for (let i = activeRings.length - 1; i >= 0; i--) {
    const r = activeRings[i];
    r.el += dt;
    if (r.el < 0) continue;
    r.m.visible = true;
    const t = Math.min(1, r.el / r.dur);
    const e = 1 - (1 - t) * (1 - t) * (1 - t);
    r.m.scale.setScalar(0.25 + (r.targetScale - 0.25) * e);
    r.m.material.opacity = (1 - t) * (1 - t);
    if (t >= 1) {
      r.m.visible = false; r.m.scale.set(0, 0, 0);
      ringActive--; ringPool.push(r.m);
      activeRings[i] = activeRings[activeRings.length - 1];
      activeRings.pop();
    }
  }
  for (let idx = activeHalves.length - 1; idx >= 0; idx--) {
    const h = activeHalves[idx];
    h.el += dt;
    const grp = h.grp, u = grp.userData;
    if (h.el < 0.14) {
      // Phase 1: crisp peel-apart & spin open exposing glossy inner cut face (direct rAF lerp -> zero GSAP overhead!)
      const p = h.el / 0.14;
      const e = 1 - (1 - p) * (1 - p);
      grp.position.set(h.sx + (u.a.x - h.sx) * e, h.sy + (u.a.y - h.sy) * e, h.sz + (u.a.z - h.sz) * e);
      grp.rotation.set(0.5 * e, h.side * 0.7 * e, -h.side * (Math.PI * 0.5 + 0.6 * e));
    } else {
      // Phase 2: graceful quadratic Bezier arc into Wooden Bowl with InstancedMesh sparkling energy trail!
      const t = Math.min(1, (h.el - 0.14) / h.flyDur);
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) * 0.5;
      const inv = 1 - e;
      grp.position.set(
        inv * inv * u.a.x + 2 * inv * e * u.b.x + e * e * u.c.x,
        inv * inv * u.a.y + 2 * inv * e * u.b.y + e * e * u.c.y,
        inv * inv * u.a.z + 2 * inv * e * u.b.z + e * e * u.c.z
      );
      grp.rotation.x += dt * 8.5; grp.rotation.z += h.side * dt * 7.8;
      if (h.fx && h.fx.spawnTrailSpark && t > (h.sparkStep + 1) * 0.24 && h.sparkStep < 3) {
        h.sparkStep++;
        wV.copy(grp.position); h.parent.localToWorld(wV);
        h.fx.spawnTrailSpark(wV, h.colorHex);
      }
      if (t >= 1) {
        grp.visible = false; grp.scale.set(0, 0, 0); halfActive--; halfPool.push(grp);
        if (h.bowl) h.bowl.addHalf(h.colorHex);
        window.dispatchEvent(new CustomEvent("orbland", { detail: { color: h.colorIdx } }));
        if (h.dragon && h.bowl) {
          clearTimeout(bowlFeedTimer);
          bowlFeedTimer = setTimeout(() => h.dragon.eatFromBowl(h.bowl, h.onBonus), 240);
        }
        activeHalves[idx] = activeHalves[activeHalves.length - 1];
        activeHalves.pop();
      }
    }
  }
}

function spawnSlicedHalves(parent, pos, colorHex, colorIdx, bowl, dragon, onBonus, fx){
  spawnSliceFlash(parent, pos, colorHex);
  _innerCol.setHex(colorHex).lerp(new THREE.Color(0xffffff), 0.34);
  const innerHex = _innerCol.getHex();
  const sides = [-1, 1];
  for(const side of sides){
    if(halfActive >= HALF_MAX) continue;
    halfActive++;
    let grp = halfPool.pop();
    if(!grp){
      grp = new THREE.Group();
      const mat = new THREE.MeshMatcapMaterial({ color: 0xffffff, matcap: STUDIO_MATCAP });
      const capMat = new THREE.MeshMatcapMaterial({ color: 0xffffff, matcap: STUDIO_MATCAP });
      const dome = new THREE.Mesh(halfDomeGeo, mat);
      const cap = new THREE.Mesh(halfCapGeo, capMat); cap.rotation.x = Math.PI / 2;
      grp.add(dome, cap);
      grp.userData = { permPool: true, mat, capMat, a:new THREE.Vector3(), b:new THREE.Vector3(), c:new THREE.Vector3(), p:0, sparked:false };
    }
    const u = grp.userData;
    u.mat.color.setHex(colorHex);
    u.capMat.color.setHex(innerHex);
    const sx = pos.x + side * 0.08, sy = pos.y + 0.1, sz = pos.z;
    if(grp.parent !== parent) parent.add(grp);
    grp.visible = true; grp.scale.setScalar(1);
    grp.position.set(sx, sy, sz);
    grp.rotation.set(0, 0, -side * Math.PI * 0.5);

    const dropTarget = bowl ? bowl.getDropPos(hudV) : hudLocal;
    u.a.set(pos.x + side * 0.36, pos.y + 0.42, pos.z);
    u.c.copy(dropTarget);
    u.b.set((u.a.x + u.c.x) * 0.5 + side * 0.7, Math.max(u.a.y, u.c.y) + 2.15 + Math.random() * 0.45, (u.a.z + u.c.z) * 0.5);

    activeHalves.push({
      grp, parent, side, sx, sy, sz, el: 0, flyDur: 0.52 + Math.random() * 0.12,
      sparkStep: 0, colorHex, colorIdx, bowl, dragon, onBonus, fx
    });
  }
}

// ---------- reusable 3D Golden Gummy Hammer ----------
let _hammerMesh = null;
function getHammerMesh(){
  if(_hammerMesh) return _hammerMesh;
  const grp = new THREE.Group();
  const goldMat = new CandyMaterial({ color:0xffd24a, metalness:0.9, roughness:0.16, clearcoat:1, emissive:0xffa000, emissiveIntensity:0.25 });
  const woodMat = new CandyMaterial({ color:0x8c4724, roughness:0.35, clearcoat:0.7 });
  const gemMat  = new CandyMaterial({ color:0xff1736, roughness:0.08, clearcoat:1, emissive:0xff1736, emissiveIntensity:0.6 });
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 1.55, 16), woodMat);
  handle.position.y = 0.78; grp.add(handle);
  const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 12), goldMat);
  pommel.position.y = 0.04; grp.add(pommel);
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.05, 22), goldMat);
  head.rotation.z = Math.PI/2; head.position.y = 1.52; head.castShadow = true; grp.add(head);
  [-0.52, 0.52].forEach(x=>{
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.38, 0.14, 22), goldMat);
    cap.rotation.z = Math.PI/2; cap.position.set(x, 1.52, 0); grp.add(cap);
  });
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), gemMat);
  gem.position.set(0, 1.88, 0); grp.add(gem);
  _hammerMesh = grp;
  return grp;
}

// 3 unmistakable, sleek blockers: Crystal-Clear Ice Base/Frame (zero cloudy haze!), Cracking Caramel/Wood Sugar Crate, Interlocking Steel Chains!
function makeIce(){
  const g = new THREE.Group();
  // Thin, crystal-clear glossy ice plate right under the jelly
  const baseMat = new CandyMaterial({
    color: 0x38d9ff, roughness: 0.08, metalness: 0.05, transparent: true, opacity: 0.42,
    clearcoat: 1.0, clearcoatRoughness: 0.04, emissive: 0x0088ff, emissiveIntensity: 0.22
  });
  const base = new THREE.Mesh(new THREE.BoxGeometry(CELL * 0.92, 0.07, CELL * 0.92), baseMat);
  base.position.y = 0.035; g.add(base);
  // Crisp gleaming ice-blue crystal rim rails wrapping around the base (leaves top of jelly 100% crystal-clear!)
  const rimMat = new CandyMaterial({
    color: 0xa8f0ff, roughness: 0.1, metalness: 0.15, clearcoat: 1.0,
    emissive: 0x38d9ff, emissiveIntensity: 0.45
  });
  const s = CELL * 0.44;
  [
    [0, 0.11, -s, CELL * 0.92, 0.14, 0.06],
    [0, 0.11,  s, CELL * 0.92, 0.14, 0.06],
    [-s, 0.11, 0, 0.06, 0.14, CELL * 0.86],
    [ s, 0.11, 0, 0.06, 0.14, CELL * 0.86]
  ].forEach(([x, y, z, w, h, d]) => {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), rimMat);
    bar.position.set(x, y, z); g.add(bar);
  });
  // 4 cute sparkling ice-crystal corner spikes around the outer corners
  const crystalGeo = new THREE.OctahedronGeometry(0.085, 0);
  [[-s, -s], [s, -s], [-s, s], [s, s]].forEach(([cx, cz]) => {
    const cr = new THREE.Mesh(crystalGeo, rimMat);
    cr.scale.set(0.85, 1.5, 0.85);
    cr.position.set(cx, 0.21, cz); g.add(cr);
  });
  return g;
}
// Shared 1-draw-call textured caramel Sugar Crate (cuts 50 draw calls -> 10 draw calls on crate levels!)
const _crateGeo = new THREE.BoxGeometry(CELL*0.88, CELL*0.76, CELL*0.88);
const _crateMat = (() => {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const x = c.getContext("2d");
  x.fillStyle = "#c67d38"; x.fillRect(0, 0, 128, 128);
  x.strokeStyle = "#6b3a14"; x.lineWidth = 14; x.strokeRect(7, 7, 114, 114);
  x.lineWidth = 10;
  x.beginPath(); x.moveTo(14, 14); x.lineTo(114, 114); x.moveTo(114, 14); x.lineTo(14, 114); x.stroke();
  x.strokeStyle = "#e09b52"; x.lineWidth = 3; x.strokeRect(16, 16, 96, 96);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshLambertMaterial({ map: tex });
})();
function makeCrate(){
  const g = new THREE.Group();
  const box = new THREE.Mesh(_crateGeo, _crateMat);
  box.position.y = 0.24; g.add(box);
  return g;
}
const _chainStrapGeo = new THREE.TorusGeometry(PIECE_R + 0.04, 0.042, 6, 14, Math.PI);
const _chainLockGeo  = new THREE.BoxGeometry(0.16, 0.14, 0.12);
const _chainMat = new THREE.MeshLambertMaterial({ color: 0xdbe4f0 });
const _lockMat  = new THREE.MeshLambertMaterial({ color: 0xffd24a });
function makeChain(){
  const g = new THREE.Group();
  [-Math.PI/4, Math.PI/4].forEach(ry => {
    const strap = new THREE.Mesh(_chainStrapGeo, _chainMat);
    strap.rotation.y = ry; strap.position.y = 0.05; g.add(strap);
  });
  if (!IS_MOBILE_GPU) {
    const lock = new THREE.Mesh(_chainLockGeo, _lockMat);
    lock.position.set(0, PIECE_R + 0.08, 0); g.add(lock);
  }
  return g;
}
function makeCrown(){
  const g = new THREE.Group();
  const c = new THREE.Mesh(new THREE.CylinderGeometry(0.22,0.26,0.14,6), specialMats.crown);
  c.position.y = PIECE_R+0.28; c.castShadow = true; g.add(c);
  [-0.14,0,0.14].forEach((x,i)=>{
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.06,0.16,6), specialMats.crown);
    spike.position.set(x, PIECE_R+0.42, 0); g.add(spike);
  });
  const gem = new THREE.Mesh(new THREE.SphereGeometry(0.05,8,6),
    new THREE.MeshBasicMaterial({color:0xff4d6d}));
  gem.position.set(0,PIECE_R+0.28,0.24); g.add(gem);
  return g;
}
function makeJar(){
  const g = new THREE.Group();
  const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.34,0.4,0.6,14),
    new CandyMaterial({ color:0xdff3ff, transparent:true, opacity:0.6, roughness:0.1, clearcoat:1 }));
  jar.position.y = PIECE_R+0.34; g.add(jar);
  const gum = new THREE.Mesh(new THREE.SphereGeometry(0.24,14,10), mats[3]);
  gum.position.y = PIECE_R+0.2; gum.scale.y=0.8; g.add(gum);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.36,0.36,0.1,14), specialMats.crown);
  lid.position.y = PIECE_R+0.68; g.add(lid);
  return g;
}

// ---------- 5,000-Level Procedural Generator (Sweet Difficulty Wave + 5 Board Shapes) ----------
function seededRng(seed){
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const BOARD_SHAPES = ["square", "diamond", "heart", "plus", "islands"];
function makeBoardMask(shape){
  const mask = [];
  for(let r=0; r<ROWS; r++){
    mask[r] = [];
    for(let c=0; c<COLS; c++){
      let ok = true;
      if(shape === "diamond"){
        ok = (Math.abs(r - 3.5) + Math.abs(c - 3.5)) <= 5.2;
      } else if(shape === "plus"){
        ok = !((r < 2 || r > 5) && (c < 2 || c > 5));
      } else if(shape === "heart"){
        const dead = (r===0 && (c===0||c===3||c===4||c===7)) ||
                     (r===6 && (c===0||c===7)) ||
                     (r===7 && (c<=1||c>=6));
        ok = !dead;
      } else if(shape === "islands"){
        ok = !((r===3 || r===4) && (c===3 || c===4));
      }
      mask[r][c] = ok;
    }
  }
  return mask;
}
export function levelDiff(n){
  // Levels 1-12: tutorial-friendly, combo-rich onboarding flow
  if(n <= 12) return "easy";
  // Levels 13+: Candy Crush difficulty wave (3 fluid -> 1 Purple Hard -> 1 Red Super Hard every 5 levels)
  const w = (n - 13) % 5;
  return w < 3 ? "normal" : (w === 3 ? "purple" : "red");
}
export function levelDef(n){
  const rng = seededRng(n);
  const diff = levelDiff(n);
  const hard = n >= 13; // real challenge begins at level 13
  const shape = n <= 5 ? "square" : BOARD_SHAPES[Math.floor((n + Math.floor(n / 10)) % BOARD_SHAPES.length)];
  const mask = makeBoardMask(shape);
  const tier = Math.min(20, Math.floor(n / 50));
  const baseMoves = {
    easy:   n <= 5 ? 28 : 26,
    normal: Math.max(19, 24 - Math.floor(tier / 4)),
    purple: Math.max(16, 20 - Math.floor(tier / 5)),
    red:    Math.max(15, 19 - Math.floor(tier / 6))
  }[diff];
  const cfg = {
    // 13+: -25% moves & always 5 colors so random swipes can't clear levels
    moves: hard ? Math.max(11, Math.round(baseMoves * 0.75)) : baseMoves,
    colors: (n <= 5) ? 4 : 5
  };
  const goalMul = hard ? 1.3 : 1;

  const goals = [];
  const usedColors = new Set();
  const pickColor = () => {
    for(let tries=0; tries<12; tries++){
      const c = Math.floor(rng() * cfg.colors);
      if(!usedColors.has(c)){ usedColors.add(c); return c; }
    }
    return Math.floor(rng() * cfg.colors);
  };
  // Zero blockers in tutorial levels 1-12; blockers appear from 13+
  const kinds = !hard ? ["collect", "collect", "collect"]
    : diff === "normal" ? ["collect", "collect", "blocker"]
    : ["collect", "blocker", "blocker"];
  const usedBlockers = new Set();
  for(const k of kinds){
    if(k === "collect"){
      const base = !hard ? 10 + (n % 5) * 2
        : diff === "purple" ? 15 + Math.floor(rng() * 6) + Math.floor(tier / 2)
        : diff === "red"    ? 17 + Math.floor(rng() * 6) + Math.floor(tier / 2)
        : 12 + Math.floor(rng() * 6) + Math.floor(tier / 2);
      const cnt = Math.min(40, Math.round(base * goalMul));
      goals.push({ type: "collect", color: pickColor(), count: cnt, got: 0 });
    } else {
      // Only 3 crystal-clear, instantly understood blockers: Ice, Sugar Crate, Chain!
      const pool = n < 16 ? ["ice", "crate"] : ["ice", "crate", "chain"];
      let b = pool[Math.floor(rng() * pool.length)];
      if(usedBlockers.has(b)) b = pool.find(x => !usedBlockers.has(x)) || b;
      usedBlockers.add(b);
      const bump = diff === "red" ? 2 : (diff === "purple" ? 1 : 0);
      const baseCnt = b === "ice" ? 5 + (n % 5) + bump : 4 + (n % 4) + bump;
      const cnt = Math.min(b === "ice" ? 16 : 12, Math.round(baseCnt * goalMul));
      goals.push({ type: b, count: cnt, got: 0 });
    }
  }
  const blockers = { ice: 0, crate: 0, chain: 0, crown: 0, jar: 0 };
  for(const g of goals) if(blockers[g.type] !== undefined) blockers[g.type] = g.count;
  const scoreTarget = !hard ? (1800 + (n - 1) * 110)
    : Math.round((2800 + Math.min(60, n - 1) * 160 + (diff === "purple" ? 600 : diff === "red" ? 1000 : 0)) * 1.1);
  return { n, diff, shape, mask, moves: cfg.moves, colors: cfg.colors, goals, blockers, scoreTarget };
}

// ---------- Board ----------
export class Board {
  constructor(scene, table, particles){
    this.scene=scene; this.table=table; this.fx=particles;
    this.group = new THREE.Group();
    table.group.add(this.group);
    this.pickPlane = new THREE.Mesh(new THREE.PlaneGeometry((COLS + 0.5) * CELL, (ROWS + 0.7) * CELL),
      new THREE.MeshBasicMaterial({visible:false}));
    this.pickPlane.rotation.x = -Math.PI/2;
    // Aligned directly to the exact piece surface height (0.48) so back-row (r=0) taps never miss!
    this.pickPlane.position.y = 0.48;
    this.group.add(this.pickPlane);
    this.cells=[];       // [r][c] -> {piece,type,color,ice,crate,chain,crown,jar,alive}
    this.selected=null;
    this.busy=false;
    this.movesLeft=0;
    this.score=0;
    this.onMove=null; this.onWin=null; this.onLose=null; this.onGoal=null; this.onScore=null;
    this.pointerNdc = new THREE.Vector2();
    this.raycaster = new THREE.Raycaster();
    this.eyeTargets = [];
    this.hudNdc = new THREE.Vector2(0,0.8);
    // Permanent pre-allocated scene explosionLight (intensity=0 at rest -> NEVER added/removed -> ZERO shader recompile!)
    this.flashLight = new THREE.PointLight(0xffaa00, 0, 14, 1.5);
    this.group.add(this.flashLight);
    // Pre-attach ALL pooled explosion meshes directly to board.group (hidden) -> ZERO runtime scene.add/remove even on the very first match!
    for (const m of ringPool) this.group.add(m);
    for (const m of halfPool) this.group.add(m);
    for (const m of _bShockPool) this.group.add(m);
    for (const m of _bCorePool) this.group.add(m);
    for (const m of _bSmokePool) this.group.add(m);
    for (const m of _beamPool) this.group.add(m);
  }
  prewarmFX(warmGroup){
    // Place one instance of every pooled FX material into the off-screen warmGroup so renderer.compile() compiles ALL FX shaders at boot!
    if(ringPool.length) warmGroup.add(ringPool[0].clone());
    if(halfPool.length) warmGroup.add(halfPool[0].clone());
    if(_bShockPool.length) warmGroup.add(_bShockPool[0].clone());
    if(_bCorePool.length) warmGroup.add(_bCorePool[0].clone());
    if(_bSmokePool.length) warmGroup.add(_bSmokePool[0].clone());
    if(_beamPool.length) warmGroup.add(_beamPool[0].clone());
  }
  cellPos(c,r,out){
    out = out || tmpV;
    out.set((c-COLS/2+0.5)*CELL, 0.47, (r-ROWS/2+0.5)*CELL);
    return out;
  }
  localToCell(pt){
    let c = Math.floor((pt.x/(COLS*CELL)+0.5)*COLS);
    let r = Math.floor((pt.z/(ROWS*CELL)+0.5)*ROWS);
    // Generous edge forgiveness on the back/front/side rows so top-row taps are 100% reliable
    if (c === -1 && pt.x > -(COLS * CELL * 0.5 + CELL * 0.35)) c = 0;
    if (c === COLS && pt.x < (COLS * CELL * 0.5 + CELL * 0.35)) c = COLS - 1;
    if (r === -1 && pt.z > -(ROWS * CELL * 0.5 + CELL * 0.45)) r = 0;
    if (r === ROWS && pt.z < (ROWS * CELL * 0.5 + CELL * 0.35)) r = ROWS - 1;
    if(c<0||c>=COLS||r<0||r>=ROWS) return null;
    return {c,r};
  }
  cellToScreen(c, r){
    if(!this.camera) return { x: innerWidth/2, y: innerHeight/2 };
    const p = this.cellPos(c, r, new THREE.Vector3());
    p.y += 0.25;
    this.group.localToWorld(p);
    p.project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * innerWidth, y: (-p.y * 0.5 + 0.5) * innerHeight };
  }
  pick(clientX, clientY){
    this.pointerNdc.set((clientX/innerWidth)*2-1, -(clientY/innerHeight)*2+1);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    // 1) Direct piece hitbox check first for pinpoint 3D accuracy (especially on back row r=0!)
    const pieceMeshes = [];
    for(let r=0; r<ROWS; r++) for(let c=0; c<COLS; c++){
      const cl = this.cells[r] && this.cells[r][c];
      if(cl && cl.piece) pieceMeshes.push(cl.piece);
    }
    const pHits = this.raycaster.intersectObjects(pieceMeshes, true);
    if(pHits.length){
      let o = pHits[0].object;
      while(o && !o.userData.cell) o = o.parent;
      if(o && o.userData.cell) return { c: o.userData.cell.c, r: o.userData.cell.r };
    }
    // 2) Fallback to board-surface grid raycast plane (y=0.48)
    const hits = this.raycaster.intersectObject(this.pickPlane,false);
    if(!hits.length) return null;
    const local = this.group.worldToLocal(hits[0].point.clone());
    return this.localToCell(local);
  }
  setCamera(cam){ this.camera=cam; }
  setGates(gates){ this.gates=gates; }
  setDragon(dragon){ this.dragon=dragon; }
  setBowl(bowl){ this.bowl=bowl; }

  async loadLevel(def){
    this.def=def; this.movesLeft=def.moves; this.score=0;
    this.clear();
    if(this.table && this.table.applyMask) this.table.applyMask(def.mask);
    // init cells using shaped board mask (square, diamond, heart, plus, islands)
    const rng = seededRng(def.n * 17 + 3);
    for(let r=0;r<ROWS;r++){ this.cells[r]=[];
      for(let c=0;c<COLS;c++){
        const alive = !def.mask || def.mask[r][c];
        this.cells[r][c]={piece:null,type:"normal",color:-1,ice:0,crate:false,chain:false,crown:0,jar:0,alive};
      }
    }
    // place blockers per goals (only on alive cells)
    const place = (type,count)=>{
      let placed=0, guard=0;
      while(placed<count && guard++<500){
        const c=1+Math.floor(rng()*(COLS-2)), r=1+Math.floor(rng()*(ROWS-2));
        const cell=this.cells[r][c];
        if(!cell.alive) continue;
        if(type==="crate"){ if(cell.crate||cell.ice||cell.crown||cell.jar) continue; cell.crate=true; cell.alive=false; this.addCrateMesh(cell,c,r); }
        else if(type==="ice"){ if(cell.ice||cell.crate) continue; cell.ice=1; this.addIceMesh(cell,c,r); }
        else if(type==="chain"){ if(cell.chain||cell.crate) continue; cell.chain=true; this.addChainMesh(cell,c,r); }
        else if(type==="crown"){ if(cell.crown||cell.crate) continue; cell.crown=1; this.addCrownMesh(cell,c,r); }
        else if(type==="jar"){ if(cell.jar||cell.crate) continue; cell.jar=2; this.addJarMesh(cell,c,r); }
        placed++;
      }
    };
    // crates first (they occupy cells), then overlays
    for(const g of def.goals) if(g.type==="crate") place("crate", g.count);
    for(const g of def.goals) if(g.type!=="crate") place(g.type, g.count);
    // fill pieces avoiding initial matches
    for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++){
      const cell=this.cells[r][c];
      if(cell.crate||!cell.alive) continue;
      let color;
      do{ color=Math.floor(Math.random()*def.colors); }
      while(this.wouldMatch(c,r,color));
      this.spawnPiece(cell,c,r,"normal",color,false);
    }
    // Guarantee at least 2 valid starting moves across all 5,000 levels (and zero floating/misplaced pieces!)
    let guard = 0;
    while(this.countPossibleMoves() < 2 && guard++ < 8){
      await this.shuffleBoard();
    }
    return def;
  }
  // Instant teardown on level quit: freeze every piece tween, end pending loops, reset timescale
  abort(){
    this._ended = true; this.busy = false;
    gsap.globalTimeline.timeScale(1);
    this.group.traverse(o => {
      gsap.killTweensOf(o);
      const m = o.material;
      if (m) (Array.isArray(m) ? m : [m]).forEach(mm => gsap.killTweensOf(mm));
    });
  }
  clear(){
    // Release active normal pieces back into pool WITHOUT removing permanently-pooled meshes from this.group!
    for(let r=0;r<this.cells.length;r++){
      for(let c=0;c<(this.cells[r]||[]).length;c++){
        const cl = this.cells[r][c];
        if(cl && cl.piece){ releasePieceMesh(cl.piece); cl.piece = null; }
      }
    }
    for(let i=this.group.children.length-1;i>=0;i--){
      const ch=this.group.children[i];
      if(ch===this.pickPlane||ch===this.flashLight) continue;
      if(ch.userData && (ch.userData.pooled || ch.userData.permPool)){
        ch.visible = false; ch.scale.set(0, 0, 0);
        continue;
      }
      this.group.remove(ch);
    }
    this.cells=[];
    this._ended=false;
  }
  wouldMatch(c,r,color){
    const at=(cc,rr)=>{ if(cc<0||cc>=COLS||rr<0||rr>=ROWS) return -2; const cell=this.cells[rr]&&this.cells[rr][cc]; return cell&&cell.piece?cell.color:-2; };
    return (at(c-1,r)===color&&at(c-2,r)===color)||(at(c,r-1)===color&&at(c,r-2)===color);
  }
  spawnPiece(cell,c,r,type,color,animate=true){
    const mesh=makePieceMesh(type,color);
    const pos=this.cellPos(c,r,new THREE.Vector3());
    if(animate){ mesh.position.set(pos.x,pos.y+6,pos.z); }
    else mesh.position.copy(pos);
    cell.piece=mesh; cell.type=type; cell.color=color; cell.dir=null;
    mesh.userData.cell={c,r}; mesh.userData.baseColor=COLORS[color]||0xffffff;
    if(mesh.parent !== this.group) this.group.add(mesh);
    if(animate){
      gsap.to(mesh.position,{y:pos.y,duration:0.55,ease:"bounce.out",delay:(ROWS-r)*0.03});
    }
    return mesh;
  }
  addIceMesh(cell,c,r){ const m=makeIce(); const p=this.cellPos(c,r,new THREE.Vector3()); m.position.set(p.x,0.06,p.z); cell.iceMesh=m; this.group.add(m); }
  addCrateMesh(cell,c,r){ const m=makeCrate(); const p=this.cellPos(c,r,new THREE.Vector3()); m.position.copy(p); cell.crateMesh=m; this.group.add(m); }
  addChainMesh(cell,c,r){ const m=makeChain(); const p=this.cellPos(c,r,new THREE.Vector3()); m.position.set(p.x,p.y+0.05,p.z); cell.chainMesh=m; this.group.add(m); }
  addCrownMesh(cell,c,r){ const m=makeCrown(); const p=this.cellPos(c,r,new THREE.Vector3()); m.position.copy(p); cell.crownMesh=m; this.group.add(m); }
  addJarMesh(cell,c,r){ const m=makeJar(); const p=this.cellPos(c,r,new THREE.Vector3()); m.position.copy(p); cell.jarMesh=m; this.group.add(m); }

  pieceAt(c,r){ return (c>=0&&c<COLS&&r>=0&&r<ROWS)?this.cells[r][c]:null; }
  isSwappable(cell){ return cell && cell.alive!==false && !cell.crate && cell.piece && !cell.chain; }

  async trySwap(a,b){
    if(this.busy) return false;
    const ca=this.pieceAt(a.c,a.r), cb=this.pieceAt(b.c,b.r);
    if(!this.isSwappable(ca)||!this.isSwappable(cb)) { sfx.invalid(); return false; }
    this.busy=true;
    this.lastSwap=[a,b];
    sfx.swap();
    await this.animateSwap(ca,cb,a,b);
    // check special activation on swap
    const special = ca.type!=="normal"||cb.type!=="normal";
    if(special){ await this.activateSpecialPair(ca,cb,a,b); }
    else{
      const matches=this.findMatches();
      if(!matches.length){
        await this.animateSwap(cb,ca,a,b); // swap back (args reversed)
        sfx.invalid(); this.busy=false; return false;
      }
    }
    if(this.onMove) this.onMove();
    await this.resolveBoard();
    return true;
  }
  async animateSwap(ca,cb,a,b){
    // ca/cb are cell objects; each carries its own piece/color/type/dir.
    // We only move the meshes and re-link grid slots — contents travel with the cell.
    const pa=this.cellPos(a.c,a.r,new THREE.Vector3()), pb=this.cellPos(b.c,b.r,new THREE.Vector3());
    const m1=ca.piece, m2=cb.piece;
    await Promise.all([
      gsap.to(m1.position,{x:pb.x,z:pb.z,duration:0.22,ease:"power2.inOut"}),
      gsap.to(m2.position,{x:pa.x,z:pa.z,duration:0.22,ease:"power2.inOut"})
    ]);
    this.cells[a.r][a.c]=cb; this.cells[b.r][b.c]=ca;
    m1.userData.cell={c:b.c,r:b.r}; m2.userData.cell={c:a.c,r:a.r};
    wobble(m1); wobble(m2);
    // jelly squash on the swapped pieces
    gsap.fromTo(m1.scale,{x:0.8,y:0.8,z:0.8},{x:1,y:1,z:1,duration:0.3,ease:"elastic.out(1,0.4)"});
    gsap.fromTo(m2.scale,{x:0.8,y:0.8,z:0.8},{x:1,y:1,z:1,duration:0.3,ease:"elastic.out(1,0.4)"});
  }
  findMatches(){
    const runs=[];
    // Colored Rockets (H/V) carry their color and auto-match with 2 same-color jellies!
    const ok = cell => cell && cell.piece && (cell.type==="normal" || cell.type==="rocket") && cell.color>=0;
    // horizontal
    for(let r=0;r<ROWS;r++){
      let c=0;
      while(c<COLS){
        const cell=this.cells[r][c];
        if(!ok(cell)){c++;continue;}
        let len=1;
        while(c+len<COLS && ok(this.cells[r][c+len]) && this.cells[r][c+len].color===cell.color) len++;
        if(len>=3){ for(let i=0;i<len;i++) runs.push({c:c+i,r}); }
        c+=len;
      }
    }
    // vertical
    for(let c=0;c<COLS;c++){
      let r=0;
      while(r<ROWS){
        const cell=this.cells[r][c];
        if(!ok(cell)){r++;continue;}
        let len=1;
        while(r+len<ROWS && ok(this.cells[r+len][c]) && this.cells[r+len][c].color===cell.color) len++;
        if(len>=3){ for(let i=0;i<len;i++) runs.push({c,r:r+i}); }
        r+=len;
      }
    }
    return runs;
  }
  detectSpecials(matches){
    // group matches into connected clusters to find L/T and 2x2
    const map=new Map();
    matches.forEach(m=>map.set(m.r+","+m.c,m));
    const visited=new Set(), specials=[];
    for(const key of map.keys()){
      if(visited.has(key)) continue;
      // flood fill 4-dir
      const cluster=[key]; visited.add(key); const stack=[key];
      while(stack.length){
        const [r,c]=stack.pop().split(",").map(Number);
        [[1,0],[-1,0],[0,1],[0,-1]].forEach(([dr,dc])=>{
          const k=(r+dr)+","+(c+dc);
          if(map.has(k)&&!visited.has(k)){visited.add(k);stack.push(k);cluster.push(k);}
        });
      }
      const cells=cluster.map(k=>{const[r,c]=k.split(",").map(Number);return{c,r};});
      const colors=new Set(cells.map(p=>this.cells[p.r][p.c].color));
      const hasH=cells.some(p=>cells.some(q=>q.r===p.r&&Math.abs(q.c-p.c)===1));
      const hasV=cells.some(p=>cells.some(q=>q.c===p.c&&Math.abs(q.r-p.r)===1));
      const choosePick = (list) => {
        if (this.lastSwap) {
          for (const sw of this.lastSwap) {
            const hit = list.find(p => p.c === sw.c && p.r === sw.r);
            if (hit) return hit;
          }
        }
        return list[Math.floor(list.length / 2)];
      };
      // 5-in-line -> Spinning Rainbow Disco Ball
      const line5 = (colors.size<=1) && (this.lineLen(cells,"h")>=5||this.lineLen(cells,"v")>=5);
      if(line5){ specials.push({kind:"rainbow",cells,pick:choosePick(cells)}); continue; }
      // L/T shape (5+ cells intersecting H & V) -> 3D Dynamite Bomb
      if(colors.size<=1 && hasH && hasV && cells.length>=5){
        specials.push({kind:"bomb",cells,pick:choosePick(cells)}); continue;
      }
      // 2x2 square -> Bee
      if(colors.size<=1 && cells.length===4){
        const rs=new Set(cells.map(p=>p.r)), cs=new Set(cells.map(p=>p.c));
        if(rs.size===2&&cs.size===2) specials.push({kind:"bee",cells,pick:choosePick(cells)});
      }
    }
    // 4-in-line -> Candy Crush Rocket (Horizontal 4 -> Vertical Rocket; Vertical 4 -> Horizontal Rocket!)
    const claimed=new Set(specials.flatMap(s=>s.cells.map(p=>p.r+","+p.c)));
    const byColor={};
    matches.forEach(m=>{ if(claimed.has(m.r+","+m.c))return; (byColor[this.cells[m.r][m.c].color]=byColor[this.cells[m.r][m.c].color]||[]).push(m); });
    const pickSwap = (list) => {
      if (this.lastSwap) {
        for (const sw of this.lastSwap) {
          const hit = list.find(p => p.c === sw.c && p.r === sw.r);
          if (hit) return hit;
        }
      }
      return list[Math.floor(list.length / 2)];
    };
    for(const col in byColor){
      const list=byColor[col];
      const seen=new Set();
      for(const m of list){
        const k=m.r+","+m.c; if(seen.has(k))continue;
        let h=[m],c=m.c+1; while(list.find(q=>q.c===c&&q.r===m.r)){h.push(list.find(q=>q.c===c&&q.r===m.r));c++;seen.add(m.r+","+(c-1));}
        c=m.c-1; while(list.find(q=>q.c===c&&q.r===m.r)){h.unshift(list.find(q=>q.c===c&&q.r===m.r));c--;seen.add(m.r+","+(c+1));}
        let v=[m],r=m.r+1; while(list.find(q=>q.c===m.c&&q.r===r)){v.push(list.find(q=>q.c===m.c&&q.r===r));r++;seen.add((r-1)+","+m.c);}
        r=m.r-1; while(list.find(q=>q.c===m.c&&q.r===r)){v.unshift(list.find(q=>q.c===m.c&&q.r===r));r--;seen.add((r+1)+","+m.c);}
        if(h.length>=4&&!specials.find(s=>s.cells.some(p=>p.r===m.r&&p.c===m.c))){
          specials.push({kind:"rocket",cells:h,pick:pickSwap(h),dir:"h"}); // 4 horizontal -> Horizontal Rocket!
        } else if(v.length>=4&&!specials.find(s=>s.cells.some(p=>p.r===m.r&&p.c===m.c))){
          specials.push({kind:"rocket",cells:v,pick:pickSwap(v),dir:"v"}); // 4 vertical -> Vertical Rocket!
        }
      }
    }
    return specials;
  }
  lineLen(cells,axis){
    if(axis==="h"){const rows=new Set(cells.map(p=>p.r)); let best=0; for(const r of rows){const cs=cells.filter(p=>p.r===r).map(p=>p.c).sort((a,b)=>a-b);let run=1;for(let i=1;i<=cs.length;i++){if(cs[i]===cs[i-1]+1)run++;else{best=Math.max(best,run);run=1;}}} return best;}
    const cols=new Set(cells.map(p=>p.c)); let best=0; for(const c of cols){const rs=cells.filter(p=>p.c===c).map(p=>p.r).sort((a,b)=>a-b);let run=1;for(let i=1;i<=rs.length;i++){if(rs[i]===rs[i-1]+1)run++;else{best=Math.max(best,run);run=1;}}} return best;
  }

  async resolveBoard(){
    let chainGuard=0;
    // Player move + at most ~3 auto-cascade steps; leftover matches are recolored so the
    // board never auto-clears itself and combos stay under player control.
    while(!this._ended && chainGuard++<5){
      const matches=this.findMatches();
      if(!matches.length) break;
      const specials=this.detectSpecials(matches);
      // choose which cells become specials (first cell of each special group)
      const specialAt=new Map();
      specials.forEach(s=>specialAt.set(s.pick.r+","+s.pick.c,s));
      const popSet=new Map();
      matches.forEach(m=>popSet.set(m.r+","+m.c,m));
      // collect pop targets incl. blockers under them
      const targets=[];
      let cx=0,cy=0,cz=0,cnt=0;
      popSet.forEach(m=>{ const cell=this.cells[m.r][m.c]; if(cell&&cell.piece){ targets.push({c:m.c,r:m.r,cell}); const p=this.cellPos(m.c,m.r,tmpV); cx+=p.x;cy+=p.y;cz+=p.z;cnt++; } });
      // pop animation + escalating cascade pitch & combo banners!
      sfx.pop(matches.length + (chainGuard - 1) * 2);
      this.updateHudTarget();
      const pickKeys=new Set(specials.map(s=>s.pick.r+","+s.pick.c));
      const jobs=[];
      const firstHex=targets.length?(COLORS[targets[0].cell.color]||0xffd24a):0xffd24a;
      targets.forEach(({c,r,cell},ti)=>{
        const pos=this.cellPos(c,r,new THREE.Vector3());
        pos.y+=0.3;
        if(pickKeys.has(r+","+c)){
          this.registerGoalHit(cell);
          this.damageAdjacentCrates(c, r); // even surviving 4/5-match cells crack adjacent brown crates!
          return;
        }
        // If a colored Rocket matched with 2 same-color normal jellies, auto-fire its row/column power!
        if(cell.type === "rocket"){
          jobs.push(this.triggerSpecial(cell, c, r, null, { skipGravity: true }));
          return;
        }
        // Staggered launch wave — outer blocks pop a hair later so clears read as one explosion, not N clones
        const popDelay = Math.min(ti, 8) * 0.035 + Math.random() * 0.02;
        jobs.push(this.popPiece(cell,c,r,pos,{ delay: popDelay }));
      });
      // create specials at pick cells (piece survives as special)
      for(const s of specials){
        const cell=this.cells[s.pick.r][s.pick.c];
        if(cell&&cell.piece){
          cell.type=s.kind; cell.color = s.kind==="rainbow"? -1 : cell.color;
          cell.dir = s.dir || null;
          this.rebuildPiece(cell,s.pick.c,s.pick.r);
        }
      }
      // Cascade & big match combo feedback (3x, 4x, 5x+ grand combo spectacle!)
      if(cnt>0){
        const big = cnt>=4 || chainGuard>=2;
        if(big){
          const mega = cnt>=5 || chainGuard>=3; const ultra = cnt>=6 || chainGuard>=4;
          window.dispatchEvent(new CustomEvent("shake",{detail:{power:mega?2.8:1.6}}));
          window.dispatchEvent(new CustomEvent("combo",{detail:{level:ultra?2:(mega?1:0), chain: chainGuard}}));
          if(chainGuard>=3 || cnt>=5){
            // Grand 3x/4x/5x+ Combo Show: Rainbow energy wave along the golden frame + joyful dragon lift-off & celebratory flame/sparks + raining bright confetti/crystals!
            if(this.table && this.table.pulseRainbowFrame) this.table.pulseRainbowFrame();
            if(window.__dragonComboCelebrate) window.__dragonComboCelebrate();
            else if(window.__dragonCelebrate) window.__dragonCelebrate();
            wV.set(0, 3.0, 0);
            this.group.localToWorld(wV);
            if(this.fx.spawnConfetti) this.fx.spawnConfetti(wV, 28);
            const confettiCols = [0xff1736, 0xffd24a, 0x00e676, 0x00d4ff, 0xc833ff];
            for(let k=0; k<5; k++){
              const rx = (k - 2) * 1.15;
              const rz = (Math.random() - 0.5) * 3.2;
              wV.set(rx, 2.6 + Math.random() * 0.8, rz);
              this.group.localToWorld(wV);
              if(this.fx.spawnDiamondCrystals) this.fx.spawnDiamondCrystals(wV, confettiCols[k], 6);
              else this.fx.spawnBurst(wV, confettiCols[k], 6);
            }
            spawnRing(this.group, {x:0, y:0.45, z:0}, 0x00e5ff, 3.8);
            spawnRing(this.group, {x:0, y:0.45, z:0}, 0xffd24a, 4.6, 0.06);
          }
          // Desktop-only subtle hit-stop (skipped on mobile so explosions feel 100% fluid without micro-freeze)
          if(!IS_MOBILE_GPU && (cnt>=4 || chainGuard>=3)){
            gsap.globalTimeline.timeScale(0.16);
            setTimeout(()=>gsap.globalTimeline.timeScale(1),46);
          }
        }
      }
      await Promise.all(jobs);
      // Stagger refill & gate calculation to the next animation frame so explosion + gravity never spike the same frame!
      await new Promise(r => requestAnimationFrame(r));
      await wait(95);
      await this.applyGravity();
      await new Promise(r => requestAnimationFrame(r));
      await wait(65);
    }
    this.breakRemainingMatches();
    this.checkEnd();
  }
  breakRemainingMatches(){
    // Safety net: recolor any still-matched normal pieces to a non-matching color.
    for(let pass=0; pass<2; pass++){
      const matches=this.findMatches();
      if(!matches.length) return;
      for(const m of matches){
        const cell=this.cells[m.r] && this.cells[m.r][m.c];
        if(!cell || !cell.piece || cell.type!=="normal") continue;
        let nc=-1;
        for(let t=0;t<10;t++){
          const cand=Math.floor(Math.random()*this.def.colors);
          if(!this.wouldMatch(m.c,m.r,cand)){ nc=cand; break; }
        }
        if(nc<0) continue;
        cell.color=nc;
        if(cell.piece.userData) cell.piece.userData.baseColor=COLORS[nc]||0xffffff;
        this.rebuildPiece(cell,m.c,m.r);
      }
    }
  }
  registerGoalHit(cell){
    if(!this.def) return;
    for(const g of this.def.goals){
      if(g.type==="collect"&&cell.color===g.color&&g.got<g.count){g.got++;this.onGoal&&this.onGoal();}
    }
  }
  addScore(pts){
    this.score += pts;
    if(this.onScore && this.def) this.onScore(this.score, this.def.scoreTarget || 2500);
  }
  damageAdjacentCrates(c, r){
    // Crack & shatter any brown Sugar Crate directly above, below, left, or right of a popped/matched jelly!
    const dirs = [[1,0],[-1,0],[0,1],[0,-1]];
    for(const [dc, dr] of dirs){
      const n = this.pieceAt(c + dc, r + dr);
      if(n && n.crate) this.destroyCrate(n, c + dc, r + dr);
    }
  }
  async popPiece(cell,c,r,pos,{lightFx=false,delay=0}={}){
    const mesh=cell.piece, colIdx=cell.color, hex=COLORS[colIdx]||0xffffff;
    this.registerGoalHit(cell);
    this.addScore(120);
    cell.piece=null; cell.type="normal"; cell.color=-1;
    if(cell.chain){ this.removeChain(cell); }
    if(cell.ice){ this.breakIce(cell); }
    if(cell.crown){ this.hitOverlay(cell,"crown"); }
    if(cell.jar){ this.hitOverlay(cell,"jar"); }
    // Adjacent normal match immediately breaks neighboring brown Sugar Crates!
    this.damageAdjacentCrates(c, r);
    // Crisp 2-stage elastic pop swell -> LAUNCH: piece rockets upward with varied spin/tilt & shrink (mini-explosion per block!)
    if(!lightFx){
      mesh.scale.set(1.28, 0.78, 1.28);
      await wait(32);
      mesh.scale.set(0.92, 1.24, 0.92);
      await wait(24);
    }
    const flyY = 0.8 + Math.random() * 1.0;
    const spinY = (Math.random() - 0.5) * Math.PI * (lightFx ? 2 : 5);
    const tiltX = (Math.random() - 0.5) * (lightFx ? 0.8 : 1.8);
    const flyDur = lightFx ? 0.2 : 0.4;
    if(!lightFx){
      spawnRing(this.group, pos, hex, 1.18);
      spawnRing(this.group, pos, 0xfff6b8, 1.48, 0.045);
    }
    wV.copy(pos); this.group.localToWorld(wV);
    this.fx.spawnDiamondCrystals(wV, hex, lightFx ? 4 : 8);
    if(!lightFx) spawnSlicedHalves(this.group, pos, hex, colIdx, this.bowl, this.dragon, pts => this.addScore(pts), this.fx);
    const fly = gsap.to(mesh.position, { y: pos.y + flyY, duration: flyDur, delay, ease: "power2.out" });
    gsap.to(mesh.rotation, { y: spinY, x: tiltX, duration: flyDur, delay, ease: "power1.inOut" });
    gsap.to(mesh.scale, { x: 0.001, y: 0.001, z: 0.001, duration: flyDur * 0.85, delay: delay + flyDur * 0.3, ease: "power2.in" });
    await fly;
    releasePieceMesh(mesh);
  }
  rebuildPiece(cell,c,r){
    if(cell.piece) this.group.remove(cell.piece);
    const mesh=makePieceMesh(cell.type, cell.color>=0?cell.color:0, cell.dir);
    const pos=this.cellPos(c,r,new THREE.Vector3());
    mesh.position.copy(pos); mesh.scale.setScalar(0.01);
    cell.piece=mesh; mesh.userData.cell={c,r};
    mesh.userData.baseColor=COLORS[cell.color]||0xffffff;
    this.group.add(mesh);
    gsap.to(mesh.scale,{x:1,y:1,z:1,duration:0.55,ease:"elastic.out(1,0.45)"});
    gsap.from(mesh.rotation,{y:Math.PI*2,duration:0.6,ease:"power2.out"});
    spawnRing(this.group,pos,0xffe27a,1.4);
    sfx.coin();
  }
  flash(pos,colorHex,intensity){
    const l=this.flashLight; l.color.setHex(colorHex); l.position.set(pos.x,pos.y+1.2,pos.z);
    gsap.killTweensOf(l); l.intensity=intensity; gsap.to(l,{intensity:0,duration:0.5,ease:"power2.out"});
  }
  setHudAnchor(px,py){ this.hudNdc.set((px/innerWidth)*2-1, -(py/innerHeight)*2+1); }
  updateHudTarget(){
    const cam=this.camera; if(!cam) return;
    cam.updateMatrixWorld();
    hudV.set(this.hudNdc.x,this.hudNdc.y,0.5).unproject(cam).sub(cam.position).normalize();
    hudV.multiplyScalar((2.6-cam.position.y)/hudV.y).add(cam.position);
    this.group.worldToLocal(hudV); hudLocal.copy(hudV);
  }
  breakIce(cell){
    cell.ice=0;
    if(cell.iceMesh){ const im=cell.iceMesh; cell.iceMesh=null; gsap.to(im.scale,{x:0,y:0,z:0,duration:0.3,ease:"power2.in"}).then(()=>im.removeFromParent()); }
    for(const g of this.def.goals) if(g.type==="ice") g.got++;
    this.onGoal&&this.onGoal();
    sfx.coin();
  }
  hitOverlay(cell,kind){
    if(kind==="crown"&&cell.crown>0){
      cell.crown--;
      if(cell.crown<=0){
        for(const g of this.def.goals) if(g.type==="crown") g.got++;
        this.onGoal&&this.onGoal();
        if(cell.crownMesh){ const cm=cell.crownMesh; cell.crownMesh=null; gsap.to(cm.position,{y:"+=1.5",duration:0.5,ease:"power2.out"}).then(()=>cm.removeFromParent()); }
        sfx.coin();
      }
    }
    if(kind==="jar"&&cell.jar>0){
      cell.jar--;
      if(cell.jar<=0){
        for(const g of this.def.goals) if(g.type==="jar") g.got++;
        this.onGoal&&this.onGoal();
        if(cell.jarMesh){ const jm=cell.jarMesh; cell.jarMesh=null; gsap.to(jm.scale,{x:0,y:0,z:0,duration:0.35}).then(()=>jm.removeFromParent()); }
        sfx.coin();
      }
    }
  }
  removeChain(cell){
    cell.chain=false;
    if(cell.chainMesh){ cell.chainMesh.removeFromParent(); cell.chainMesh=null; }
    for(const g of this.def.goals) if(g.type==="chain") g.got++;
    this.onGoal&&this.onGoal();
  }
  // explosion helpers — destroy pieces in area, damage blockers, and CHAIN-TRIGGER any hit specials (0.10s delay)!
  async explodeCells(list,{shockwave=false}={}){
    const seen=new Set(); const jobs=[]; const chainSpecials=[];
    let lastPos=null, lastC=3, lastR=3;
    const isBigBlast = IS_MOBILE_GPU && list.length > 4;
    let popIdx = 0;
    for(const {c,r} of list){
      const key=c+","+r; if(seen.has(key))continue; seen.add(key);
      const cell=this.pieceAt(c,r); if(!cell) continue;
      const pos=this.cellPos(c,r,new THREE.Vector3()); pos.y+=0.3;
      lastPos=pos; lastC=c; lastR=r;
      if(cell.crate){ this.destroyCrate(cell,c,r); continue; }
      if(cell.piece){
        // Chain Reaction: if a rocket/bomb/bee/rainbow is hit, fire its own special power after 0.10s!
        if(cell.type && cell.type !== "normal"){
          chainSpecials.push({ cell, c, r });
          continue;
        }
        jobs.push(this.popPiece(cell,c,r,pos,{ lightFx: isBigBlast && (popIdx++ % 2 === 1) }));
        // adjacent crate damage
        [[1,0],[-1,0],[0,1],[0,-1]].forEach(([dc,dr])=>{
          const n=this.pieceAt(c+dc,r+dr);
          if(n&&n.crate) this.destroyCrate(n,c+dc,r+dr);
        });
        // adjacent chain break
        [[1,0],[-1,0],[0,1],[0,-1]].forEach(([dc,dr])=>{
          const n=this.pieceAt(c+dc,r+dr);
          if(n&&n.chain) this.removeChain(n);
        });
      } else if(cell.crown||cell.jar||cell.ice){
        if(cell.ice) this.breakIce(cell);
        if(cell.crown) this.hitOverlay(cell,"crown");
        if(cell.jar) this.hitOverlay(cell,"jar");
      }
    }
    if(shockwave && lastPos){
      this.spawnShockwave(lastPos,lastC,lastR,typeof shockwave==="number"?shockwave:1.8);
      window.dispatchEvent(new CustomEvent("shake",{detail:{power:typeof shockwave==="number"?shockwave:2.4}}));
      sfx.bomb();
    }
    if(chainSpecials.length){
      jobs.push((async () => {
        await wait(100);
        for(const sp of chainSpecials){
          if(sp.cell && sp.cell.piece && sp.cell.type !== "normal"){
            await this.triggerSpecial(sp.cell, sp.c, sp.r, null, { skipGravity: true });
            await wait(100);
          }
        }
      })());
    }
    await Promise.all(jobs);
  }
  spawnShockwave(pos,c,r,power){
    // Clean, non-blinding gummy sugar pulse ring
    spawnRing(this.group,pos,0xf5a300,Math.min(2.2, power*1.05));
    spawnRing(this.group,pos,0xff4d88,Math.min(2.6, power*1.25),0.05);
  }
  spawnLaser(c,r,dir){
    const horiz = dir==="h";
    const len = horiz? COLS*CELL : ROWS*CELL;
    const beam=new THREE.Mesh(new THREE.BoxGeometry(horiz?len:0.16, 0.16, horiz?0.16:len),
      new THREE.MeshBasicMaterial({color:0x66e0ff,transparent:true,opacity:0.95}));
    const pos=this.cellPos(c,r,tmpV);
    beam.position.set(pos.x,pos.y+0.15,pos.z);
    this.group.add(beam);
    gsap.from(beam.scale,{x:0.01,y:1,z:0.01,duration:0.12,ease:"power3.out"});
    gsap.to(beam.material,{opacity:0,duration:0.35,delay:0.15}).then(()=>{ this.group.remove(beam); beam.geometry.dispose(); beam.material.dispose(); });
    // Reuse pre-allocated scene flashLight (never add/remove dynamic PointLight -> zero shader recompile stall!)
    this.flash(beam.position, 0x66e0ff, 22);
  }
  destroyCrate(cell,c,r){
    if(!cell.crate) return;
    cell.crate=false; cell.alive=true;
    this.addScore(150);
    const pos=this.cellPos(c,r,new THREE.Vector3());
    if(cell.crateMesh){
      const cm = cell.crateMesh; cell.crateMesh = null;
      // Juicy crack-and-shatter animation!
      gsap.timeline()
        .to(cm.scale, { x: 1.24, y: 0.78, z: 1.24, duration: 0.06, ease: "power2.out" })
        .to(cm.scale, { x: 0.01, y: 0.01, z: 0.01, duration: 0.16, ease: "power2.in", onComplete: () => cm.removeFromParent() });
    }
    for(const g of this.def.goals) if(g.type==="crate" && g.got < g.count) g.got++;
    this.onGoal&&this.onGoal();
    spawnRing(this.group, pos, 0xd98a3c, 1.35);
    wV.copy(pos); wV.y += 0.25; this.group.localToWorld(wV);
    this.fx.spawnBurst(wV, 0xc67d38, 12);
    this.fx.spawnBurst(wV, 0x6b3a14, 8);
    sfx.bomb();
    // crate cell becomes playable empty -> piece falls in via gravity
  }
  applyDragonStreak(streak){
    // Royal Match Dragon Streak: 1 win -> 1 Rocket, 2 wins -> +1 Bomb, 3+ wins -> +1 Super Rainbow!
    if(!streak || streak <= 0) return;
    const cands = [];
    for(let r=0; r<ROWS; r++) for(let c=0; c<COLS; c++){
      const cl = this.cells[r][c];
      if(cl && cl.alive && cl.piece && cl.type === "normal" && !cl.crate && !cl.chain) cands.push({c, r, cell: cl});
    }
    const grants = [];
    if(streak >= 1) grants.push({ type: "rocket", dir: Math.random() < 0.5 ? "h" : "v" });
    if(streak >= 2) grants.push({ type: "bomb", dir: null });
    if(streak >= 3) grants.push({ type: "rainbow", dir: null });
    for(const gr of grants){
      if(!cands.length) break;
      const idx = Math.floor(Math.random() * cands.length);
      const pick = cands.splice(idx, 1)[0];
      pick.cell.type = gr.type;
      pick.cell.dir = gr.dir;
      if(gr.type === "rainbow") pick.cell.color = -1;
      this.rebuildPiece(pick.cell, pick.c, pick.r);
    }
  }
  async activateSpecialPair(ca,cb,a,b){
    // Mega Combos when TWO specials are swapped together: Cinematic Fusion Show!
    const ta = ca.type, tb = cb.type;
    const c = b.c, r = b.r;
    if(ta!=="normal" && tb!=="normal"){
      const ma = ca.piece, mb = cb.piece;
      ca.piece = null; ca.type = "normal"; ca.color = -1;
      cb.piece = null; cb.type = "normal"; cb.color = -1;
      const mid = this.cellPos(c, r, new THREE.Vector3());
      // 1) Both specials lift up, glow & orbit rapidly around each other before fusing in a mega flash!
      if(ma && mb){
        const st = { t: 0 };
        const pA0 = ma.position.clone(), pB0 = mb.position.clone();
        const midX = (pA0.x + pB0.x) * 0.5, midZ = (pA0.z + pB0.z) * 0.5;
        spawnRing(this.group, mid, 0x00e5ff, 2.2);
        spawnRing(this.group, mid, 0xffd24a, 2.8, 0.08);
        sfx.shuffle();
        await gsap.to(st, {
          t: 1, duration: 0.44, ease: "power2.in",
          onUpdate: () => {
            const p = st.t;
            const ang = p * Math.PI * 4.5;
            const rad = (1 - p) * 0.52;
            const liftY = 0.47 + Math.sin(p * Math.PI * 0.85) * 1.25;
            ma.position.set(midX + Math.cos(ang) * rad, liftY, midZ + Math.sin(ang) * rad);
            mb.position.set(midX - Math.cos(ang) * rad, liftY, midZ - Math.sin(ang) * rad);
            ma.scale.setScalar(1 + p * 0.45);
            mb.scale.setScalar(1 + p * 0.45);
            ma.rotation.y += 0.25; mb.rotation.y -= 0.25;
          }
        });
        this.group.remove(ma); this.group.remove(mb);
      } else {
        if(ma) this.group.remove(ma);
        if(mb) this.group.remove(mb);
      }
      // 2) Fusion detonation flash + huge shockwave + strong camera shake + MUHTEŞEM banner!
      this.flash(mid, 0xffe055, 48);
      window.dispatchEvent(new CustomEvent("combo",{detail:{level:2}}));
      window.dispatchEvent(new CustomEvent("shake",{detail:{power:4.2}}));
      const list = [];
      const rainbowFuse = ta==="rainbow" || tb==="rainbow";
      if(rainbowFuse) sfx.disco();
      if(ta==="rainbow" && tb==="rainbow"){
        // Rainbow + Rainbow -> Entire 8x8 Board Wipe + Dual Cross Beams!
        this.spawnBombBlast(mid, 1.6);
        this.spawnRainbowBeam(c, r, "h"); this.spawnRainbowBeam(c, r, "v");
        for(let rr=0;rr<ROWS;rr++) for(let cc=0;cc<COLS;cc++) list.push({c:cc,r:rr});
        await wait(110);
        await this.explodeCells(list, {shockwave:3.4});
      } else if(ta==="rainbow" || tb==="rainbow"){
        // Rainbow + Rocket/Bomb/Bee -> Clear top 2 most abundant colors + Giant Cross Beams!
        const counts = [0,0,0,0,0];
        for(let rr=0;rr<ROWS;rr++) for(let cc=0;cc<COLS;cc++){ const cl=this.cells[rr][cc]; if(cl&&cl.piece&&cl.color>=0) counts[cl.color]++; }
        const order = [0,1,2,3,4].sort((x,y)=>counts[y]-counts[x]).slice(0,2);
        for(let rr=0;rr<ROWS;rr++) for(let cc=0;cc<COLS;cc++){ const cl=this.cells[rr][cc]; if(cl&&cl.piece&&order.includes(cl.color)) list.push({c:cc,r:rr}); }
        this.spawnBombBlast(mid, 1.25);
        this.spawnRainbowBeam(c,r,"h"); this.spawnRainbowBeam(c,r,"v");
        await wait(110);
        await this.explodeCells(list, {shockwave:2.8});
      } else if(ta==="bomb" && tb==="bomb"){
        // Bomb + Bomb -> Giant 5x5 Supernova Explosion!
        this.spawnBombBlast(mid, 1.65);
        for(let dr=-2;dr<=2;dr++) for(let dc=-2;dc<=2;dc++) list.push({c:c+dc,r:r+dr});
        await wait(90);
        await this.explodeCells(list, {shockwave:3.4});
      } else {
        // Rocket + Rocket OR Rocket + Bomb -> Giant 3-Row + 3-Col Neon (+) Cross Blast + Shockwave!
        this.spawnBombBlast(mid, 1.35);
        for(let d=-1;d<=1;d++){
          if(r+d>=0&&r+d<ROWS){ this.spawnRainbowBeam(c,r+d,"h"); for(let cc=0;cc<COLS;cc++) list.push({c:cc,r:r+d}); }
          if(c+d>=0&&c+d<COLS){ this.spawnRainbowBeam(c+d,r,"v"); for(let rr=0;rr<ROWS;rr++) list.push({c:c+d,r:rr}); }
        }
        await wait(110);
        await this.explodeCells(list, {shockwave:3.2});
      }
      await this.applyGravity();
      return;
    }
    // Single special swapped with a normal piece
    const sp = ta!=="normal"?ca:cb;
    const other = sp===ca?cb:ca;
    const sc = sp===ca?b.c:a.c, sr = sp===ca?b.r:a.r;
    const cell = this.pieceAt(sc,sr);
    await this.triggerSpecial(cell,sc,sr,other);
  }
  async triggerSpecial(cell,c,r,other,{skipGravity=false}={}){
    const type=cell.type;
    const pos=this.cellPos(c,r,new THREE.Vector3());
    // For Bomb: rapid 0.12s bright golden glow & swell before massive detonation (ZERO material cloning -> zero shader stutter!)
    if(type==="bomb" && cell.piece){
      const bMesh = cell.piece;
      cell.piece=null; cell.type="normal"; cell.color=-1;
      const swellGlow = makeGlow(0xffe066, 1.85);
      swellGlow.position.set(0, 0.28, 0);
      bMesh.add(swellGlow);
      this.flash(pos, 0xffd24a, 42);
      await gsap.to(bMesh.scale, { x: 1.9, y: 1.9, z: 1.9, duration: 0.12, ease: "power2.in" });
      bMesh.remove(swellGlow);
      this.group.remove(bMesh);
      this.spawnBombBlast(pos, 1.15);
      const list=[];
      for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++) list.push({c:c+dc,r:r+dr});
      await this.explodeCells(list,{shockwave:false});
      window.__dragonCelebrate && window.__dragonCelebrate();
      if(!skipGravity) await this.applyGravity();
      return;
    }
    // remove the special piece itself (it is consumed)
    if(cell.piece){ const mesh=cell.piece; cell.piece=null; cell.type="normal"; cell.color=-1;
      gsap.to(mesh.scale,{x:0,y:0,z:0,duration:0.2}).then(()=>this.group.remove(mesh)); }
    if(type==="rocket"){
      const dir = cell.dir || (Math.random()<0.5?"h":"v");
      const list=[];
      if(dir==="h") for(let cc=0;cc<COLS;cc++) list.push({c:cc,r});
      else for(let rr=0;rr<ROWS;rr++) list.push({c,r:rr});
      this.spawnRainbowBeam(c,r,dir);
      await wait(95);
      await this.explodeCells(list);
    } else if(type==="bomb"){
      this.spawnBombBlast(pos, 1.0);
      const list=[];
      for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++) list.push({c:c+dc,r:r+dr});
      await this.explodeCells(list,{shockwave:false});
    } else if(type==="bee"){
      const target=this.findBeeTarget();
      if(target){
        // fly animation
        const mesh=makePieceMesh("bee",0);
        mesh.scale.setScalar(0.8); this.group.add(mesh);
        const tp=this.cellPos(target.c,target.r,new THREE.Vector3()); tp.y+=0.3;
        await gsap.to(mesh.position,{x:tp.x,y:tp.y+1.2,z:tp.z,duration:0.4,ease:"power2.in"})
          .then(()=>gsap.to(mesh.position,{x:tp.x,y:tp.y,z:tp.z,duration:0.25,ease:"power2.out"}));
        releasePieceMesh(mesh);
        const tc=this.pieceAt(target.c,target.r);
        if(tc){
          const tp2=this.cellPos(target.c,target.r,new THREE.Vector3()); tp2.y+=0.3;
          if(tc.crate) this.destroyCrate(tc,target.c,target.r);
          else if(tc.piece){ await this.explodeCells([target],{shockwave:true}); }
          else { if(tc.ice)this.breakIce(tc); if(tc.crown)this.hitOverlay(tc,"crown"); if(tc.jar)this.hitOverlay(tc,"jar"); }
        }
      } else {
        // random 3x3
        const list=[]; for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++) list.push({c:c+dc,r:r+dr});
        await this.explodeCells(list,{shockwave:true});
      }
      sfx.rocket();
    } else if(type==="rainbow"){
      let color = other && other.piece ? other.color : Math.floor(Math.random()*5);
      // rainbow + special = mega combo
      if(other && other.type && other.type!=="normal" && other.type!=="rainbow"){
        // clear entire board rows/cols of that special type + big shockwave
        const list=[];
        for(let rr=0;rr<ROWS;rr++)for(let cc=0;cc<COLS;cc++){
          const cl=this.pieceAt(cc,rr);
          if(cl&&cl.piece&&cl.type===other.type) list.push({c:cc,r:rr});
        }
        if(!list.length) for(let cc=0;cc<COLS;cc++) list.push({c:cc,r});
        sfx.disco();
        await this.explodeCells(list,{shockwave:true});
        // also pop the other special's row/col
        const oc=other===cb?a:b;
        const ocell=this.pieceAt(oc.c,oc.r);
        if(ocell&&ocell.piece){ await this.triggerSpecial(ocell,oc.c,oc.r,null); }
      } else {
        const list=[];
        for(let rr=0;rr<ROWS;rr++)for(let cc=0;cc<COLS;cc++){
          const cl=this.pieceAt(cc,rr);
          if(cl&&cl.piece&&cl.color===color) list.push({c:cc,r:rr});
        }
        if(!list.length) for(let cc=0;cc<COLS;cc++) list.push({c:cc,r});
        sfx.disco();
        await this.explodeCells(list,{shockwave:true});
      }
    }
    // celebrate on big combos
    if(type!=="normal"){ window.__dragonCelebrate && window.__dragonCelebrate(); }
    if(!skipGravity) await this.applyGravity();
  }
  findBeeTarget(){
    // priority: crown > jar > crate > ice > chain > random piece
    const pri=["crown","jar","crate","ice","chain"];
    for(const p of pri){
      for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++){
        const cell=this.cells[r][c];
        if(p==="crate"?cell.crate:p==="ice"?cell.ice:p==="chain"?cell.chain:cell[p]>0) return {c,r};
      }
    }
    const opts=[];
    for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++){const cl=this.pieceAt(c,r); if(cl&&cl.piece)opts.push({c,r});}
    return opts.length?opts[Math.floor(Math.random()*opts.length)]:null;
  }
  async applyGravity(){
    if (this._ended) return;
    // per column: compact pieces downward (toward larger r), refill empties emerging visibly from back-wall dispenser gates.
    // crates / dead cells act as walls splitting the column into segments.
    const openedCols = new Map();
    for(let c=0;c<COLS;c++){
      let segment=[];
      let spawnedCount=0;
      const flush=(rows)=>{
        if(!rows.length) return;
        const pieces=[];
        for(const r of rows){ const cell=this.cells[r][c]; if(cell.piece) pieces.push({cell,r}); }
        let w=0;
        for(const r of rows){ // rows are bottom->top
          const cell=this.cells[r][c];
          if(w<pieces.length){
            const p=pieces[w++];
            if(p.r!==r){
              cell.piece=p.cell.piece; cell.type=p.cell.type; cell.color=p.cell.color; cell.dir=p.cell.dir;
              const mesh=p.cell.piece;
              mesh.userData.cell={c,r};
              const pos=this.cellPos(c,r,new THREE.Vector3());
              if (IS_MOBILE_GPU) {
                gsap.to(mesh.position,{x:pos.x,y:pos.y,z:pos.z,duration:0.22+Math.abs(r-p.r)*0.025,ease:"power2.out"});
              } else {
                gsap.to(mesh.position,{x:pos.x,y:pos.y,z:pos.z,duration:0.26+Math.abs(r-p.r)*0.03,ease:"power2.out"})
                  .then(()=>landSquash(mesh));
              }
              p.cell.piece=null; p.cell.type="normal"; p.cell.color=-1; p.cell.dir=null;
            }
          } else {
            const idx = spawnedCount++;
            openedCols.set(c, spawnedCount);
            // Smart cascade-friendly color weighting: gentle (32%) in levels 1-12 onboarding, rare (8%) from 13 on
            let color = Math.floor(Math.random() * this.def.colors);
            const harmony = (this.def && this.def.n <= 12) ? 0.32 : 0.08;
            if (Math.random() < harmony) {
              const neigh = [];
              const below = this.cells[r + 1] && this.cells[r + 1][c];
              const left  = this.cells[r] && this.cells[r][c - 1];
              const right = this.cells[r] && this.cells[r][c + 1];
              if (below && below.piece && below.color >= 0) neigh.push(below.color);
              if (left  && left.piece  && left.color  >= 0) neigh.push(left.color);
              if (right && right.piece && right.color >= 0) neigh.push(right.color);
              if (neigh.length) color = neigh[Math.floor(Math.random() * neigh.length)];
            }
            // Never drop a piece that instantly completes a 3-match — player keeps control of combos
            for(let t = 0; t < 6 && this.wouldMatch(c, r, color); t++){
              color = Math.floor(Math.random() * this.def.colors);
            }
            const pos=this.cellPos(c,r,new THREE.Vector3());
            const mesh=makePieceMesh("normal",color);
            // tucked inside the back-wall dispenser hatch before emerging
            mesh.position.set(pos.x, pos.y + 0.05, WALL_Z - 0.16);
            mesh.scale.setScalar(0.15);
            cell.piece=mesh; cell.type="normal"; cell.color=color; cell.dir=null;
            mesh.userData.cell={c,r}; mesh.userData.baseColor=COLORS[color];
            if(mesh.parent !== this.group) this.group.add(mesh);
            const dly = 0.06 + idx * 0.055;
            if (IS_MOBILE_GPU) {
              // Single lightweight tween on mobile (eliminates 40+ simultaneous GSAP timelines during cascades!)
              mesh.scale.setScalar(1);
              gsap.to(mesh.position, { x: pos.x, y: pos.y, z: pos.z, duration: 0.24 + r * 0.02, delay: dly, ease: "power2.out" });
            } else {
              const exitZ = Math.min(pos.z, WALL_Z + 0.44);
              gsap.timeline({ delay: dly })
                .to(mesh.scale, { x:1.08, y:0.9, z:1.08, duration:0.14, ease:"back.out(2)" }, 0)
                .to(mesh.position, { z: exitZ, y: pos.y + 0.36, duration:0.14, ease:"power2.out" }, 0)
                .to(mesh.scale, { x:1, y:1, z:1, duration:0.12 }, 0.14)
                .to(mesh.position, { x:pos.x, y:pos.y, z:pos.z, duration:0.22 + r * 0.025, ease:"power2.out" }, 0.14)
                .call(() => landSquash(mesh));
            }
          }
        }
      };
      for(let r=ROWS-1;r>=0;r--){
        const cell=this.cells[r][c];
        if(cell.crate||!cell.alive){ flush(segment); segment=[]; }
        else segment.push(r);
      }
      flush(segment);
    }
    let maxHold = 0;
    if(this.gates){
      openedCols.forEach((cnt, c) => {
        const hold = 0.28 + cnt * 0.075;
        if(hold > maxHold) maxHold = hold;
        this.gates.open(c, hold);
      });
    }
    await wait(Math.max(360, Math.min(720, Math.round((maxHold + 0.24) * 1000))));
  }
  async shuffleBoard(){
    // Collect ALL movable pieces (normal + ALL special jellies: rockets, bombs, bees, rainbows!) and shuffle them cleanly!
    const items=[];
    for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++){
      const cl=this.cells[r][c];
      if(cl && cl.piece && !cl.chain) items.push({cell:cl,c,r});
    }
    const payloads = items.map(i => ({ type: i.cell.type, color: i.cell.color, dir: i.cell.dir }));
    for(let tries=0;tries<50;tries++){
      for(let i=payloads.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[payloads[i],payloads[j]]=[payloads[j],payloads[i]];}
      items.forEach((it,i)=>{ it.cell.type=payloads[i].type; it.cell.color=payloads[i].color; it.cell.dir=payloads[i].dir; });
      if(this.findMatches().length) continue;
      if(this.hasPossibleMove()){
        items.forEach(it=>this.rebuildPiece(it.cell,it.c,it.r));
        return true;
      }
    }
    // fallback: rebuild once with whatever assignment we have
    items.forEach(it=>this.rebuildPiece(it.cell,it.c,it.r));
    return false;
  }
  findHint(){
    // Return ONLY 1 single valid Candy Crush swap pair (2 neighboring jellies)
    for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++){
      const cell=this.pieceAt(c,r);
      if(!this.isSwappable(cell)||cell.type!=="normal")continue;
      for(const [dc,dr] of [[1,0],[0,1]]){
        const n=this.pieceAt(c+dc,r+dr);
        if(!n||!this.isSwappable(n)||n.type!=="normal")continue;
        const oc=cell.color,on=n.color;
        cell.color=on;n.color=oc;
        const m=this.findMatches();
        cell.color=oc;n.color=on;
        if(m.length) return {a:{c,r},b:{c:c+dc,r:r+dr},matches:m};
      }
    }
    // Fallback: if no normal match exists, highlight 1 special-piece swap pair
    for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++){
      const cell=this.pieceAt(c,r);
      if(!this.isSwappable(cell))continue;
      for(const [dc,dr] of [[1,0],[0,1]]){
        const n=this.pieceAt(c+dc,r+dr);
        if(n&&this.isSwappable(n)&&(cell.type!=="normal"||n.type!=="normal")){
          return {a:{c,r},b:{c:c+dc,r:r+dr},matches:[]};
        }
      }
    }
    return null;
  }
  stopHint(){
    if(this._hintTws){
      this._hintTws.forEach(tw => tw.kill());
      this._hintTws = null;
    }
    if(this._hintGlows){
      this._hintGlows.forEach(gl => gl.removeFromParent());
      this._hintGlows = null;
    }
    if(this._hintCells){
      this._hintCells.forEach(({c, r}) => {
        const cl = this.pieceAt(c, r);
        if(cl && cl.piece){
          const pos = this.cellPos(c, r, new THREE.Vector3());
          cl.piece.position.copy(pos);
          cl.piece.scale.setScalar(1);
        }
      });
      this._hintCells = null;
    }
  }
  hintPulse(h){
    // Candy Crush style hint: highlight ONLY the 2 neighboring jellies of 1 single valid swap (never mutating shared color materials!)
    this.stopHint();
    const ca = this.pieceAt(h.a.c, h.a.r), cb = this.pieceAt(h.b.c, h.b.r);
    if(!ca || !ca.piece || !cb || !cb.piece) return;
    const pA = this.cellPos(h.a.c, h.a.r, new THREE.Vector3());
    const pB = this.cellPos(h.b.c, h.b.r, new THREE.Vector3());
    const dx = (pB.x - pA.x) * 0.25, dz = (pB.z - pA.z) * 0.25;
    this._hintCells = [h.a, h.b];
    const tws = [], glows = [];
    const animPair = (cl, pos, nx, nz) => {
      const mesh = cl.piece;
      // Attach a dedicated golden glow sprite ONLY to this single hinted jelly!
      const gl = makeGlow(0xffe055, 1.35);
      gl.position.set(0, 0.28, 0);
      mesh.add(gl);
      glows.push(gl);
      tws.push(gsap.fromTo(gl.scale, { x: 0.9, y: 0.9 }, { x: 1.55, y: 1.55, duration: 0.34, yoyo: true, repeat: 5, ease: "sine.inOut" }));
      return gsap.timeline({ repeat: 2, repeatDelay: 0.18, onComplete: () => { gl.removeFromParent(); } })
        .to(mesh.scale, { x: 1.18, y: 0.84, z: 1.18, duration: 0.1, ease: "power1.out" })
        .to(mesh.position, { x: pos.x + nx, y: pos.y + 0.28, z: pos.z + nz, duration: 0.22, ease: "power2.out" })
        .to(mesh.scale, { x: 1.12, y: 1.18, z: 1.12, duration: 0.22, ease: "power2.out" }, "<")
        .to(mesh.position, { x: pos.x, y: pos.y, z: pos.z, duration: 0.22, ease: "bounce.out" })
        .to(mesh.scale, { x: 1, y: 1, z: 1, duration: 0.24, ease: "elastic.out(1,0.5)" }, "<");
    };
    tws.push(animPair(ca, pA,  dx,  dz));
    tws.push(animPair(cb, pB, -dx, -dz));
    this._hintTws = tws;
    this._hintGlows = glows;
    const wp = new THREE.Vector3();
    [pA, pB].forEach(p => {
      spawnRing(this.group, p, 0xffd24a, 1.0);
      wp.copy(p); wp.y += 0.3; this.group.localToWorld(wp);
      this.fx.spawnBurst(wp, 0xffd24a, 6);
    });
    sfx.select();
  }
  countPossibleMoves(){
    let count = 0;
    for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++){
      const cell=this.cells[r][c];
      if(!this.isSwappable(cell))continue;
      for(const [dc,dr] of [[1,0],[0,1]]){
        const n=this.cells[r+dr]&&this.cells[r+dr][c+dc];
        if(n&&this.isSwappable(n)){
          if(cell.type!=="normal"||n.type!=="normal"){ count++; continue; }
          const oc=cell.color,on=n.color;
          cell.color=on;n.color=oc;
          const m=this.findMatches().length>0;
          cell.color=oc;n.color=on;
          if(m) count++;
        }
      }
    }
    return count;
  }
  hasPossibleMove(){
    return this.countPossibleMoves() > 0;
  }
  async boosterHammer(c,r){
    const cell=this.pieceAt(c,r); if(!cell) return;
    const pos=this.cellPos(c,r,new THREE.Vector3());
    // Giant 3D Golden Candy Hammer appears directly above the selected jelly, winds back, then slams straight onto its crown!
    const hm = getHammerMesh();
    // Place pivot so hammer head (at local y=1.52) strikes directly over (pos.x, pos.y+0.35, pos.z)
    hm.position.set(pos.x + 1.38, pos.y + 1.95, pos.z + 0.15);
    hm.rotation.set(0.08, 0.0, 0.65);
    hm.scale.setScalar(0.01);
    this.group.add(hm);
    await gsap.timeline()
      .to(hm.scale, { x: 1.28, y: 1.28, z: 1.28, duration: 0.16, ease: "back.out(2.2)" }, 0)
      // Wind-up lean back directly above the jelly
      .to(hm.rotation, { z: 0.25, duration: 0.15, ease: "power2.out" })
      .to(hm.position, { y: pos.y + 2.25, duration: 0.15, ease: "power2.out" }, "<")
      // Hard downward slam straight onto the top of the jelly!
      .to(hm.rotation, { z: 1.48, duration: 0.10, ease: "power4.in" })
      .to(hm.position, { x: pos.x + 1.52, y: pos.y + 0.68, z: pos.z, duration: 0.10, ease: "power4.in" }, "<");

    // Heavy impact directly on the jelly's top!
    sfx.bomb();
    window.dispatchEvent(new CustomEvent("shake",{detail:{power:2.9}}));
    this.flash(pos, 0xffd24a, 32);
    spawnRing(this.group, pos, 0xffd24a, 2.5);
    spawnRing(this.group, pos, 0xffffff, 3.2, 0.05);
    wV.copy(pos); wV.y += 0.35; this.group.localToWorld(wV);
    this.fx.spawnBurst(wV, 0xffd24a, 18);
    if(this.fx.spawnDiamondCrystals) this.fx.spawnDiamondCrystals(wV, 0xffe066, 8);

    // Visibly squash the jelly flat under the hammer impact before popping it!
    if(cell.piece){
      await gsap.to(cell.piece.scale, { x: 1.58, y: 0.22, z: 1.58, duration: 0.07, ease: "power3.out" });
    }
    const jobs=[];
    const hitPos = pos.clone(); hitPos.y += 0.3;
    if(cell.crate) this.destroyCrate(cell,c,r);
    else if(cell.piece){ jobs.push(this.popPiece(cell,c,r,hitPos)); }
    else { if(cell.ice)this.breakIce(cell); if(cell.crown)this.hitOverlay(cell,"crown"); if(cell.jar)this.hitOverlay(cell,"jar"); }

    // Hammer rebounds upward & vanishes cleanly
    gsap.timeline()
      .to(hm.rotation, { z: 0.55, duration: 0.20, ease: "power2.out" })
      .to(hm.position, { y: pos.y + 2.4, duration: 0.22, ease: "power2.out" }, "<")
      .to(hm.scale, { x: 0.01, y: 0.01, z: 0.01, duration: 0.16, ease: "power2.in", onComplete:()=>this.group.remove(hm) }, "-=0.08");
    await Promise.all(jobs);
    await this.applyGravity();
  }
  spawnBombBlast(pos, scale=1.0){
    // Fully Object-Pooled 5-Match Bomb Detonation: ZERO runtime geometry/material/PointLight allocations -> 60 FPS!
    _bBlastPos.copy(pos); _bBlastPos.y += 0.32;
    this.flash(_bBlastPos, 0xff9900, 85 * scale);
    sfx.bomb();
    window.dispatchEvent(new CustomEvent("shake", { detail: { power: 5.5 * scale } }));

    // 1) 2 concentric bright expanding 3D shockwave rings covering the 3x3 blast zone!
    spawnRing(this.group, _bBlastPos, 0xfff6a8, 3.2 * scale, 0.0);
    spawnRing(this.group, _bBlastPos, 0xff5500, 4.4 * scale, 0.05);

    // 2) Pooled expanding 3D energy shock sphere + blinding hot inner core (ZERO add/remove!)
    const shockSphere = acquireBombShock();
    if(shockSphere.parent !== this.group) this.group.add(shockSphere);
    shockSphere.material.opacity = 0.78;
    shockSphere.position.copy(_bBlastPos);
    shockSphere.scale.setScalar(0.32);
    shockSphere.visible = true;
    gsap.killTweensOf(shockSphere.scale); gsap.killTweensOf(shockSphere.material);
    gsap.to(shockSphere.scale, { x: 4.0 * scale, y: 2.8 * scale, z: 4.0 * scale, duration: 0.38, ease: "power2.out" });
    gsap.to(shockSphere.material, { opacity: 0, duration: 0.38, ease: "power2.in", onComplete: () => { shockSphere.visible = false; shockSphere.scale.set(0,0,0); _bShockPool.push(shockSphere); } });

    const coreSphere = acquireBombCore();
    if(coreSphere.parent !== this.group) this.group.add(coreSphere);
    coreSphere.material.color.setHex(0xfff4b8);
    coreSphere.material.opacity = 0.95;
    coreSphere.position.copy(_bBlastPos);
    coreSphere.scale.setScalar(0.6);
    coreSphere.visible = true;
    gsap.killTweensOf(coreSphere.scale); gsap.killTweensOf(coreSphere.material);
    gsap.to(coreSphere.scale, { x: 2.7 * scale, y: 2.1 * scale, z: 2.7 * scale, duration: 0.24, ease: "power3.out" });
    gsap.to(coreSphere.material, { opacity: 0, duration: 0.26, ease: "power2.in", onComplete: () => { coreSphere.visible = false; coreSphere.scale.set(0,0,0); _bCorePool.push(coreSphere); } });

    // 3) Pooled billowing smoke cloud around the 3x3 blast zone
    const puffCnt = IS_MOBILE_GPU ? 8 : 14;
    const bx = _bBlastPos.x, by = _bBlastPos.y, bz = _bBlastPos.z;
    for(let i=0; i<puffCnt; i++){
      const ang = (i / puffCnt) * Math.PI * 2 + (Math.random() - 0.5) * 0.24;
      const puff = acquireBombSmoke(_bSmokeCols[i % _bSmokeCols.length]);
      if(puff.parent !== this.group) this.group.add(puff);
      puff.material.opacity = 0.72;
      puff.position.set(bx + Math.cos(ang) * 0.22, by + 0.05, bz + Math.sin(ang) * 0.22);
      puff.scale.setScalar(0.6);
      puff.visible = true;
      gsap.killTweensOf(puff.position); gsap.killTweensOf(puff.scale); gsap.killTweensOf(puff.material);
      const dist = (1.65 + Math.random() * 0.65) * scale;
      gsap.to(puff.position, {
        x: bx + Math.cos(ang) * dist,
        y: by + 0.8 + Math.random() * 0.7,
        z: bz + Math.sin(ang) * dist,
        duration: 0.65, ease: "power2.out"
      });
      gsap.to(puff.scale, { x: 2.2 * scale, y: 1.8 * scale, z: 2.2 * scale, duration: 0.65, ease: "power1.out" });
      gsap.to(puff.material, { opacity: 0, duration: 0.46, delay: 0.2, ease: "power2.in", onComplete: () => { puff.visible = false; puff.scale.set(0,0,0); _bSmokePool.push(puff); } });
    }

    // 4) 45+ bright flying fire & sugar sparks in ONE single InstancedMesh draw call!
    wV.copy(_bBlastPos); this.group.localToWorld(wV);
    this.fx.spawnBurst(wV, 0xffe45e, Math.round(22 * scale));
    this.fx.spawnBurst(wV, 0xff4400, Math.round(16 * scale));
    this.fx.spawnDiamondCrystals(wV, 0xffffff, Math.round(12 * scale));
  }
  spawnRainbowBeam(c,r,dir){
    // Fully Object-Pooled multi-layered neon/rainbow plasma beam -> ZERO runtime material allocations or stutters!
    const horiz = dir==="h";
    const len = (horiz ? COLS : ROWS) * CELL + 0.65;
    const pos = this.cellPos(c,r,tmpV);
    const grp = acquireRainbowBeam();
    const { coreBar, bars, haloBar, mats } = grp.userData;
    grp.position.set(horiz ? 0 : pos.x, pos.y + 0.26, horiz ? pos.z : 0);
    coreBar.scale.set(horiz ? len : 0.14, 0.14, horiz ? 0.14 : len);
    mats[0].opacity = 0.98;
    // Full 5-layer neon/rainbow energy ribbons + outer halo (pre-pooled, zero allocations!)
    for(let i=0; i<bars.length; i++){
      bars[i].visible = true;
      const offset = (i - 2) * 0.088;
      bars[i].scale.set(horiz ? len : 0.095, 0.11, horiz ? 0.095 : len);
      bars[i].position.set(horiz ? 0 : offset, 0, horiz ? offset : 0);
      mats[i + 1].opacity = 0.88;
    }
    haloBar.visible = true;
    haloBar.scale.set(horiz ? len : 0.54, 0.28, horiz ? 0.54 : len);
    mats[mats.length - 1].opacity = 0.34;
    if(grp.parent !== this.group) this.group.add(grp);
    grp.visible = true;
    gsap.killTweensOf(grp.scale);
    if(horiz) gsap.fromTo(grp.scale, {x:0.04, y:1.7, z:1.8}, {x:1, y:1, z:1, duration:0.14, ease:"power3.out"});
    else      gsap.fromTo(grp.scale, {x:1.8, y:1.7, z:0.04}, {x:1, y:1, z:1, duration:0.14, ease:"power3.out"});
    mats.forEach(mat => { gsap.killTweensOf(mat); gsap.to(mat, { opacity:0, duration:0.32, delay:0.14, ease:"power2.in" }); });
    gsap.delayedCall(0.50, () => { grp.visible = false; grp.scale.set(0, 0, 0); _beamPool.push(grp); });

    // Per-cell glowing spark bursts & mini energy rings along every crossed square (step=2 on mobile -> silky 60 FPS!)
    const count = horiz ? COLS : ROWS;
    const step = IS_MOBILE_GPU ? 2 : 1;
    for(let i=0; i<count; i+=step){
      const cc = horiz ? i : c;
      const rr = horiz ? r : i;
      const dist = Math.abs((horiz ? cc - c : rr - r));
      const cp = this.cellPos(cc, rr, new THREE.Vector3());
      cp.y += 0.26;
      const sparkCol = _beamWaveCols[i % _beamWaveCols.length];
      gsap.delayedCall(dist * 0.018, () => {
        spawnRing(this.group, cp, sparkCol, 0.92);
        wV.copy(cp); this.group.localToWorld(wV);
        this.fx.spawnBurst(wV, sparkCol, 5);
      });
    }

    // Impact pulse: origin 3D shockwave + flash + camera shake
    spawnRing(this.group, pos, 0x00e5ff, 2.2);
    spawnRing(this.group, pos, 0xffd24a, 2.8, 0.04);
    this.flash(pos, 0x00e5ff, 28);
    window.dispatchEvent(new CustomEvent("shake",{detail:{power:2.5}}));
    if(!IS_MOBILE_GPU){
      gsap.globalTimeline.timeScale(0.18);
      setTimeout(() => gsap.globalTimeline.timeScale(1), 42);
    }
    sfx.rocket();
  }
  async boosterLine(c,r,dir){
    const list=[];
    if(dir==="h") for(let cc=0;cc<COLS;cc++) list.push({c:cc,r});
    else for(let rr=0;rr<ROWS;rr++) list.push({c,r:rr});
    this.spawnRainbowBeam(c,r,dir);
    await wait(90);
    await this.explodeCells(list);
    await this.applyGravity();
  }
  async useShuffle(){
    // Cinematic 3D Tornado / Vortex Shuffle: lift ALL pieces (normal + specials: rockets, bombs, rainbows!) into glowing spiral vortex, then bounce into new slots!
    const items=[];
    for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++){
      const cl=this.cells[r][c];
      if(cl && cl.piece && !cl.chain) items.push({cell:cl,c,r,mesh:cl.piece});
    }
    if(!items.length) return;
    sfx.shuffle();
    this.flash({x:0,y:0.7,z:0}, 0x38f2ff, 22);
    spawnRing(this.group, {x:0,y:0.3,z:0}, 0x38f2ff, 3.4);
    spawnRing(this.group, {x:0,y:0.55,z:0}, 0xffd24a, 2.4, 0.08);
    // 1) Pull inward toward center & spin swiftly in a glowing 3D spiral vortex with sparkling light trails!
    spawnRing(this.group, {x:0,y:0.95,z:0}, 0xc864ff, 2.8, 0.16);
    const liftJobs = items.map((it, idx) => {
      const a0 = Math.atan2(it.mesh.position.z, it.mesh.position.x);
      const r0 = Math.max(0.25, Math.hypot(it.mesh.position.x, it.mesh.position.z));
      const rVortex = 0.36 + (idx % 6) * 0.22;
      const st = { t: 0, trailDone: false };
      return gsap.to(st, {
        t: 1, duration: 0.56, ease: "power2.inOut",
        onUpdate: () => {
          const p = st.t;
          const a = a0 + p * Math.PI * 3.8;
          const funnel = Math.sin(p * Math.PI);
          const rCur = r0 * (1 - funnel * 0.82) + rVortex * funnel * 0.52;
          const yCur = 0.47 + funnel * (1.85 + (idx % 5) * 0.25);
          it.mesh.position.set(Math.cos(a) * rCur, yCur, Math.sin(a) * rCur);
          it.mesh.rotation.y = p * Math.PI * 4.2;
          it.mesh.scale.setScalar(1 - funnel * 0.14);
          if (!st.trailDone && p > 0.32 && (idx % 3 === 0)) {
            st.trailDone = true;
            wV.copy(it.mesh.position); this.group.localToWorld(wV);
            this.fx.spawnBurst(wV, idx % 2 ? 0x38f2ff : 0xffd24a, 2);
          }
        }
      });
    });
    await Promise.all(liftJobs);
    // 2) Shuffle colors with guaranteed possible move & no instant matches
    await this.shuffleBoard();
    // 3) Smoothly glide & descend ALL pieces (normal + specials!) from the center vortex into their new slots with a playful jelly bounce!
    const dropJobs = [];
    for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++){
      const cl=this.cells[r][c];
      if(cl && cl.piece && !cl.chain){
        const pos = this.cellPos(c,r,new THREE.Vector3());
        const ang = Math.atan2(pos.z, pos.x) - 1.2;
        cl.piece.position.set(Math.cos(ang) * 0.65, pos.y + 2.1, Math.sin(ang) * 0.65);
        cl.piece.scale.setScalar(0.85);
        const dl = (r * 0.015) + (c * 0.01);
        dropJobs.push(
          gsap.timeline({ delay: dl })
            .to(cl.piece.position, { x: pos.x, z: pos.z, duration: 0.34, ease: "power2.out" }, 0)
            .to(cl.piece.position, { y: pos.y, duration: 0.38, ease: "bounce.out" }, 0)
            .to(cl.piece.scale, { x: 1, y: 1, z: 1, duration: 0.32, ease: "back.out(1.8)" }, 0)
            .then(() => landSquash(cl.piece))
        );
      }
    }
    await Promise.all(dropJobs);
  }
  addExtraMoves(n, grantRainbow=false){
    this._ended = false;
    this.busy = false;
    this.movesLeft += n;
    if(grantRainbow){
      const cands = [];
      for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++){
        const cl = this.cells[r][c];
        if(cl && cl.piece && cl.type==="normal" && !cl.chain) cands.push({c,r,cell:cl});
      }
      if(cands.length){
        const pick = cands[Math.floor(Math.random()*cands.length)];
        pick.cell.type = "rainbow"; pick.cell.color = -1;
        this.rebuildPiece(pick.cell, pick.c, pick.r);
      }
    }
  }
  async boosterDragonFire(){
    // Pick 9-10 toughest tiles/blockers on the board (crates/jars/crowns/chains/ice first, then goal jellies)
    const scored = [];
    const goalCols = new Set((this.def?.goals || []).filter(g => g.type==="collect" && g.got < g.count).map(g => g.color));
    for(let r=0; r<ROWS; r++) for(let c=0; c<COLS; c++){
      const cl = this.cells[r][c];
      if(!cl || (!cl.piece && !cl.crate && !cl.ice && !cl.crown && !cl.jar)) continue;
      let prio = Math.random();
      if(cl.crate || cl.jar || cl.crown) prio += 10;
      else if(cl.chain || cl.ice) prio += 7;
      else if(goalCols.has(cl.color)) prio += 4;
      scored.push({ c, r, prio });
    }
    scored.sort((a,b) => b.prio - a.prio);
    const targets = scored.slice(0, Math.min(10, scored.length));
    if(!targets.length) return;
    const burn = async () => {
      window.dispatchEvent(new CustomEvent("shake", { detail: { power: 3.4 } }));
      this.flash({ x: 0, y: 0.6, z: 0 }, 0xff5500, 26);
      spawnRing(this.group, { x: 0, y: 0.3, z: 0 }, 0xff5500, 3.6);
      // Melt & glow red-hot on all targeted jellies under the dragon's roaring fire!
      const meltJobs = [];
      for(const { c, r } of targets){
        const cl = this.pieceAt(c, r);
        if(cl && cl.piece){
          meltJobs.push(gsap.to(cl.piece.scale, { x: 1.48, y: 0.24, z: 1.48, duration: 0.22, ease: "power2.in" }));
        }
      }
      if(meltJobs.length) await Promise.all(meltJobs);
      this.addScore(targets.length * 80);
      await this.explodeCells(targets);
    };
    if(this.dragon && this.dragon.breatheFire) await this.dragon.breatheFire(burn);
    else await burn();
    await this.applyGravity();
  }
  checkEnd(){
    if(this._ended) return;
    const goalsDone = this.def.goals.every(g=>g.got>=g.count);
    const scoreDone = this.score >= (this.def.scoreTarget || 0);
    if(goalsDone && scoreDone){ this._ended=true; this.busy=false; this.onWin&&this.onWin(this.movesLeft); return; }
    if(this.movesLeft<=0){ this._ended=true; this.busy=false; this.onLose&&this.onLose(); return; }
    // dead board check
    if(!this.hasPossibleMove()){ this.shuffleBoard(); }
    this.busy=false;
  }
}
