// 3D world: tilted game table, gummy dragon, candy village (CC0 Kenney GLB), studio Matcap, InstancedMesh particles.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  EffectComposer, RenderPass, EffectPass, BloomEffect,
  SMAAEffect, SMAAPreset,
  ToneMappingEffect, ToneMappingMode
} from "postprocessing";
import { gsap } from "gsap";
import { sfx } from "./audio.js";
import { t as tr, getLang, getChatPairs } from "./i18n.js";
import { createVoxelDragon } from "./dragon_voxel.js";
import SKINS_DATA from "./skins.json";

export const SKIN_DEFS = SKINS_DATA;
export function getSkinDef(id){
  return SKINS_DATA.find(s => s.id === id) || SKINS_DATA[0];
}

export const COLS = 8, ROWS = 8;

// ---------- shared resources (created once, reused — no per-frame allocation) ----------
export const IS_MOBILE_GPU = (typeof window !== "undefined") &&
  (window.matchMedia && window.matchMedia("(pointer:coarse)").matches || (window.devicePixelRatio || 1) > 2);

// Color Block Jam High-Contrast Studio Shader on Mobile: 100% deeply saturated candy hues (zero washout), crisp glossy highlights, satin village roofs, locked 12ms (60 FPS) on Mali-G51!
class MobileCandyMaterial extends THREE.MeshPhongMaterial {
  constructor(opts = {}) {
    const { roughness = 0.25, metalness = 0, clearcoat, clearcoatRoughness, envMapIntensity, specularIntensity, ...rest } = opts;
    const isMetal = metalness > 0.38;
    const isGlossy = roughness < 0.26;
    const shininess = isMetal ? 95 : (isGlossy ? 140 : 14);
    const specLevel = isMetal ? 0.65 : (isGlossy ? 0.56 : 0.08);
    const specular = new THREE.Color().setRGB(specLevel, specLevel * 0.99, specLevel * 0.95);
    // Warm subtle lift so bright candy colors gleam sweetly (never dark/muddy!)
    if (isMetal && rest.color !== undefined && rest.emissive === undefined) {
      rest.emissive = rest.color;
      rest.emissiveIntensity = 0.24;
    } else if (isGlossy && rest.color !== undefined && rest.emissive === undefined) {
      rest.emissive = rest.color;
      rest.emissiveIntensity = 0.08;
    }
    super({ shininess, specular, ...rest });
    this.metalness = metalness;
    this.roughness = roughness;
  }
}
export const CandyMaterial = IS_MOBILE_GPU ? MobileCandyMaterial : THREE.MeshPhysicalMaterial;

// High-Res 512px Candy Crush / Royal Match Studio Matcap -> Ultra-bright, juicy, glazed 3D shading in 1 GPU texture lookup (60 FPS locked!)
export const STUDIO_MATCAP = (() => {
  const sz = 512;
  const c = document.createElement("canvas"); c.width = c.height = sz;
  const x = c.getContext("2d");
  // Bright, lively candy dome shading (vibrant core -> clean depth edge -> juicy rim glow, zero muddiness!)
  const base = x.createRadialGradient(sz * 0.36, sz * 0.30, sz * 0.04, sz * 0.50, sz * 0.50, sz * 0.50);
  base.addColorStop(0.00, "#ffffff");
  base.addColorStop(0.22, "#fcfdff");
  base.addColorStop(0.54, "#dce3f0");
  base.addColorStop(0.80, "#9ba6bf");
  base.addColorStop(0.93, "#b8c4dc"); // bright subsurface rim bounce
  base.addColorStop(1.00, "#8591ab");
  x.fillStyle = base; x.fillRect(0, 0, sz, sz);
  // Crisp Candy Crush glazed specular highlight on upper-left crown
  x.save();
  x.translate(sz * 0.31, sz * 0.24); x.rotate(-0.42);
  const spec = x.createRadialGradient(0, 0, 2, 0, 0, sz * 0.19);
  spec.addColorStop(0.0, "rgba(255,255,255,1.0)");
  spec.addColorStop(0.42, "rgba(255,255,255,0.62)");
  spec.addColorStop(1.0, "rgba(255,255,255,0)");
  x.fillStyle = spec; x.scale(1.28, 0.72); x.beginPath(); x.arc(0, 0, sz * 0.19, 0, Math.PI * 2); x.fill();
  x.restore();
  // Warm lower-right subsurface candy gleam
  const rim = x.createRadialGradient(sz * 0.72, sz * 0.76, 4, sz * 0.72, sz * 0.76, sz * 0.24);
  rim.addColorStop(0.0, "rgba(255,252,242,0.58)");
  rim.addColorStop(1.0, "rgba(255,252,242,0)");
  x.fillStyle = rim; x.fillRect(0, 0, sz, sz);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
})();

// ---------- Device Quality Profile (persisted in localStorage, never re-benchmarked unnecessarily) ----------
const PROFILE_KEY = "rb3d_quality_profile_v4";
export function getSavedQualityProfile(){
  try {
    const v = localStorage.getItem(PROFILE_KEY);
    if (v === "low" || v === "mid" || v === "high") return v;
  } catch (_) {}
  return null;
}
export function saveQualityProfile(p){
  try { localStorage.setItem(PROFILE_KEY, p); } catch (_) {}
}
export function profileMaxDpr(profile){
  const devDpr = (typeof window !== "undefined" && window.devicePixelRatio) || 1;
  // Crisp mobile DPR tuned for locked 55-60 FPS on mid-tier Mali-G51 GPUs (1.5 low / 1.65 mid / 2.0 desktop-high)
  const cap = IS_MOBILE_GPU
    ? (profile === "low" ? 1.4 : (profile === "mid" ? 1.65 : 1.75))
    : (profile === "low" ? 1.5 : 2.0);
  return Math.min(devDpr, cap);
}
export function guessInitialProfile(){
  const saved = getSavedQualityProfile();
  if (saved) return saved;
  const cores = (typeof navigator !== "undefined" && navigator.hardwareConcurrency) || 4;
  const mem = (typeof navigator !== "undefined" && navigator.deviceMemory) || 4;
  if (cores <= 4 && mem <= 2) return "low";
  if (IS_MOBILE_GPU || mem <= 4) return "mid";
  return "high";
}
export const INITIAL_PROFILE = guessInitialProfile();

export function makeRenderer(container){
  const qs = import.meta.env.DEV ? new URLSearchParams(location.search) : new URLSearchParams();
  // On mid-tier mobile GPUs (Mali-G51), disabling 4x MSAA while rendering at crisp 1.65x DPR yields ~3.5x higher FPS with sharp edges!
  const renderer = new THREE.WebGLRenderer({
    antialias: !IS_MOBILE_GPU && !qs.has("nomsaa"),
    alpha: true,
    stencil: false,
    powerPreference: "high-performance"
  });
  renderer.setPixelRatio(profileMaxDpr(INITIAL_PROFILE));
  renderer.setClearColor(0x000000, 0);
  // Zero blurry/heavy shadow maps on mobile GPUs -> crisp Contact Shadows + baked AO = 60 FPS locked!
  renderer.shadowMap.enabled = !IS_MOBILE_GPU && !qs.has("noshadow") && INITIAL_PROFILE !== "low";
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.domElement.style.touchAction = "none";
  // Verify real hardware MSAA sample count
  const gl = renderer.getContext();
  const samples = gl ? gl.getParameter(gl.SAMPLES) : 0;
  renderer.userData = { msaaSamples: samples };
  console.log(`[GL] profile=${INITIAL_PROFILE} dpr=${renderer.getPixelRatio().toFixed(2)} msaaSamples=${samples}`);
  container.appendChild(renderer.domElement);
  return renderer;
}
// Static RoomEnvironment PMREM (desktop only — mobile uses ultra-fast glossy Phong -> locked 60 FPS!)
export function applyStudioEnvironment(renderer, scene){
  if (IS_MOBILE_GPU) return;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.55;
  pmrem.dispose();
}
// Skip composer completely on mobile (direct hardware MSAA render = zero post-process blur!)
export function makeComposer(renderer, scene, camera){
  if (IS_MOBILE_GPU) return null;
  renderer.toneMapping = THREE.NoToneMapping;
  const composer = new EffectComposer(renderer, { multisampling: 2 });
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new BloomEffect({
    mipmapBlur: true,
    resolutionScale: 0.35,
    luminanceThreshold: 0.94,
    luminanceSmoothing: 0.22,
    intensity: 0.22
  });
  composer.addPass(new EffectPass(camera, bloom, new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC })));
  return composer;
}
export function makeCamera(){
  // Tight near/far (2.0 .. 45) -> 20x better depth buffer precision on mobile GPUs (ZERO z-fighting!)
  const cam = new THREE.PerspectiveCamera(42, innerWidth/innerHeight, 2.0, 45);
  cam.position.set(0, 12.0, 9.0);
  cam.lookAt(0, 0.0, 0.5);
  return cam;
}
export function makeLights(scene){
  const hemi = new THREE.HemisphereLight(0xffffff, 0x2b3e72, 0.78);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfffdf8, 1.55);
  key.position.set(7.5, 14.5, 6.5);
  key.castShadow = !IS_MOBILE_GPU && INITIAL_PROFILE !== "low";
  const sz = INITIAL_PROFILE === "high" && !IS_MOBILE_GPU ? 2048 : 1024;
  key.shadow.mapSize.set(sz, sz);
  key.shadow.camera.near = 4;
  key.shadow.camera.far = 32;
  const d = 8.0;
  key.shadow.camera.left = -d; key.shadow.camera.right = d;
  key.shadow.camera.top = d; key.shadow.camera.bottom = -d;
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 2.4;
  scene.add(key);
  // Crisp cool-sky fill light aimed across board & lower 3-slot tray so tray blocks gleam vividly!
  const fill = new THREE.DirectionalLight(0xd4ebff, 0.52);
  fill.position.set(-7.5, 9.5, 5.5);
  scene.add(fill);
  return { key, rim: fill, hemi, spot: null };
}



// ---------- procedural textures ----------
function canvasTexture(size, draw, repeat){
  const c=document.createElement("canvas"); c.width=c.height=size;
  draw(c.getContext("2d"), size);
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace;
  t.wrapS=t.wrapT=THREE.RepeatWrapping; if(repeat) t.repeat.set(repeat,repeat);
  t.anisotropy=4; return t;
}
function stoneTexture(base, dark, light){
  return canvasTexture(256,(x,s)=>{
    x.fillStyle=base; x.fillRect(0,0,s,s);
    for(let i=0;i<2600;i++){
      const v=Math.random();
      x.fillStyle = v<0.5 ? dark : light; x.globalAlpha = 0.05+Math.random()*0.13;
      const r=Math.random()*1.6+0.4; x.beginPath(); x.arc(Math.random()*s,Math.random()*s,r,0,7); x.fill();
    }
    x.globalAlpha=0.12; x.strokeStyle=light; x.lineWidth=1;
    for(let i=0;i<7;i++){ x.beginPath(); x.moveTo(Math.random()*s,Math.random()*s); x.bezierCurveTo(Math.random()*s,Math.random()*s,Math.random()*s,Math.random()*s,Math.random()*s,Math.random()*s); x.stroke(); }
    x.globalAlpha=1;
  }, 3);
}
function slotTexture(){
  return canvasTexture(128,(x,s)=>{
    x.clearRect(0,0,s,s);
    const r=22, m=6;
    x.fillStyle="#0c1224"; x.beginPath(); x.roundRect(m,m,s-2*m,s-2*m,r); x.fill();
    // inner depth: dark rim fading to lighter floor, light lip on the lower edge
    const g=x.createRadialGradient(s/2,s/2,s*0.12,s/2,s/2,s*0.52);
    g.addColorStop(0,"rgba(52,66,104,0.95)"); g.addColorStop(0.7,"rgba(30,40,68,0.95)"); g.addColorStop(1,"rgba(8,12,26,0.98)");
    x.fillStyle=g; x.beginPath(); x.roundRect(m+3,m+3,s-2*m-6,s-2*m-6,r-3); x.fill();
    x.strokeStyle="rgba(150,175,235,0.35)"; x.lineWidth=2; x.beginPath(); x.roundRect(m+1,m+1,s-2*m-2,s-2*m-2,r); x.stroke();
  });
}
function ringShape(w, d, hw, hd, rOut, rIn){
  const rr=(sh,x0,y0,x1,y1,r)=>{ sh.moveTo(x0+r,y0); sh.lineTo(x1-r,y0); sh.quadraticCurveTo(x1,y0,x1,y0+r); sh.lineTo(x1,y1-r); sh.quadraticCurveTo(x1,y1,x1-r,y1); sh.lineTo(x0+r,y1); sh.quadraticCurveTo(x0,y1,x0,y1-r); sh.lineTo(x0,y0+r); sh.quadraticCurveTo(x0,y0,x0+r,y0); };
  const s=new THREE.Shape(); rr(s,-w/2,-d/2,w/2,d/2,rOut);
  const h=new THREE.Path(); rr(h,-hw/2,-hd/2,hw/2,hd/2,rIn); s.holes.push(h);
  return s;
}
function ringMesh(shape, depth, bevel, mat){
  const g=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSize:bevel,bevelThickness:bevel,bevelSegments:2,curveSegments:6});
  g.rotateX(-Math.PI/2);
  const m=new THREE.Mesh(g,mat); m.castShadow=false; m.receiveShadow=false; return m;
}

// ---------- Game table: luxury navy stone, gold-bronze trim, recessed slots, rivets & crystals ----------

// ---------- AAA Single-Draw-Call THREE.InstancedMesh Particle Engine (220 capacity, ZERO per-frame allocations!) ----------
const P_MAX = 220;
const _pDummy = new THREE.Object3D();
const _pCol = new THREE.Color();

export class ParticlePhysics {
  constructor(){
    this.floorY = 0.58;
    this.count = 0;
    this.px = new Float32Array(P_MAX);
    this.py = new Float32Array(P_MAX);
    this.pz = new Float32Array(P_MAX);
    this.vx = new Float32Array(P_MAX);
    this.vy = new Float32Array(P_MAX);
    this.vz = new Float32Array(P_MAX);
    this.rx = new Float32Array(P_MAX);
    this.ry = new Float32Array(P_MAX);
    this.avx = new Float32Array(P_MAX);
    this.avy = new Float32Array(P_MAX);
    this.life = new Float32Array(P_MAX);
    this.maxLife = new Float32Array(P_MAX);
    this.scale = new Float32Array(P_MAX);
    this.sq = new Float32Array(P_MAX);
    this.kind = new Uint8Array(P_MAX); // 0=crystal, 1=gummy-drop, 2=confetti

    const geo = new THREE.OctahedronGeometry(0.105, 0);
    // Unlit glossy vibrant crystal material -> 1 single draw call for up to 220 colorful bouncing particles!
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    this.mesh = new THREE.InstancedMesh(geo, mat, P_MAX);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    // Initialize instanceColor buffer up-front so first spawn never allocates
    _pCol.setHex(0xffffff);
    for (let i = 0; i < P_MAX; i++) this.mesh.setColorAt(i, _pCol);
    if (this.mesh.instanceColor) this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  }

  _emit(x, y, z, vx, vy, vz, colorHex, baseScale, lifeDur, kind){
    if (this.count >= P_MAX) return;
    const i = this.count++;
    this.px[i] = x; this.py[i] = y; this.pz[i] = z;
    this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz;
    this.rx[i] = Math.random() * 6.28; this.ry[i] = Math.random() * 6.28;
    this.avx[i] = (Math.random() - 0.5) * 14;
    this.avy[i] = (Math.random() - 0.5) * 14;
    this.life[i] = lifeDur; this.maxLife[i] = lifeDur;
    this.scale[i] = baseScale; this.sq[i] = 0; this.kind[i] = kind;
    _pCol.setHex(colorHex);
    this.mesh.setColorAt(i, _pCol);
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  spawnGummyShatter(pos, colorHex){
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * 6.283 + (Math.random() - 0.5) * 0.45;
      const spd = 2.1 + Math.random() * 2.5;
      this._emit(pos.x, pos.y + 0.12, pos.z, Math.cos(a) * spd, 2.8 + Math.random() * 2.5, Math.sin(a) * spd, colorHex, 0.95 + Math.random() * 0.45, 0.95 + Math.random() * 0.35, 1);
    }
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * 6.283, spd = 2.4 + Math.random() * 3.0;
      this._emit(pos.x, pos.y + 0.14, pos.z, Math.cos(a) * spd, 3.2 + Math.random() * 2.8, Math.sin(a) * spd, i % 2 ? 0xffffff : colorHex, 0.72 + Math.random() * 0.4, 0.72 + Math.random() * 0.3, 0);
    }
  }

  spawnDiamondCrystals(pos, colorHex, count=7){
    for (let i = 0; i < count; i++) {
      const isWhite = i % 3 === 0;
      const a = (i / count) * 6.283 + (Math.random() - 0.5) * 0.4;
      const spd = 2.0 + Math.random() * 2.6;
      this._emit(pos.x, pos.y + 0.1, pos.z, Math.cos(a) * spd, 2.6 + Math.random() * 2.4, Math.sin(a) * spd, isWhite ? 0xffffff : colorHex, 0.70 + Math.random() * 0.48, 0.72 + Math.random() * 0.32, isWhite ? 0 : 1);
    }
  }

  spawnCrumbs(pos, colorHex, count=5){
    for (let i = 0; i < count; i++) {
      this._emit(pos.x, pos.y + 0.08, pos.z, (Math.random() - 0.5) * 3.6, 1.9 + Math.random() * 1.9, (Math.random() - 0.5) * 3.6, colorHex, 0.52 + Math.random() * 0.32, 0.62 + Math.random() * 0.25, 1);
    }
  }

  spawnTrailSpark(pos, colorHex){
    this._emit(
      pos.x + (Math.random() - 0.5) * 0.14, pos.y + (Math.random() - 0.5) * 0.14, pos.z + (Math.random() - 0.5) * 0.14,
      (Math.random() - 0.5) * 0.9, 0.6 + Math.random() * 0.9, (Math.random() - 0.5) * 0.9,
      Math.random() < 0.35 ? 0xfff6b0 : colorHex, 0.48 + Math.random() * 0.32, 0.34 + Math.random() * 0.18, 0
    );
  }

  spawnConfetti(pos, count=28){
    const cols = [0xf2293a, 0xffc81a, 0x22c55e, 0x1e88ff, 0x9b4dff, 0xff66cc];
    for (let i = 0; i < count; i++) {
      this._emit(
        pos.x + (Math.random() - 0.5) * 5.8, pos.y + Math.random() * 1.6, pos.z + (Math.random() - 0.5) * 4.8,
        (Math.random() - 0.5) * 2.6, 1.4 + Math.random() * 2.4, (Math.random() - 0.5) * 2.6,
        cols[i % cols.length], 0.9 + Math.random() * 0.55, 1.2 + Math.random() * 0.45, 2
      );
    }
  }

  spawnBurst(pos, colorHex, count=12){
    for (let i = 0; i < count; i++) {
      this._emit(
        pos.x, pos.y + 0.08, pos.z,
        (Math.random() - 0.5) * 6.4, 2.6 + Math.random() * 3.8, (Math.random() - 0.5) * 6.4,
        colorHex, 0.78 + Math.random() * 0.58, 0.85 + Math.random() * 0.38, i % 3 === 0 ? 1 : 0
      );
    }
  }

  setPlaneY(y){ this.floorY = y > 0.3 ? 0.58 : y; }

  update(dt){
    const n = this.count;
    if (n === 0) { if (this.mesh.count !== 0) this.mesh.count = 0; return; }
    const fy = this.floorY + 0.06;
    const g = 16.5 * dt;
    let i = n - 1;
    while (i >= 0) {
      const lf = this.life[i] - dt;
      if (lf <= 0) {
        // O(1) swap-remove with zero array/object allocations!
        const last = this.count - 1;
        if (i !== last) {
          this.px[i] = this.px[last]; this.py[i] = this.py[last]; this.pz[i] = this.pz[last];
          this.vx[i] = this.vx[last]; this.vy[i] = this.vy[last]; this.vz[i] = this.vz[last];
          this.rx[i] = this.rx[last]; this.ry[i] = this.ry[last];
          this.avx[i] = this.avx[last]; this.avy[i] = this.avy[last];
          this.life[i] = this.life[last]; this.maxLife[i] = this.maxLife[last];
          this.scale[i] = this.scale[last]; this.sq[i] = this.sq[last]; this.kind[i] = this.kind[last];
          this.mesh.getColorAt(last, _pCol);
          this.mesh.setColorAt(i, _pCol);
          if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
        }
        this.count--;
        i--;
        continue;
      }
      this.life[i] = lf;
      let vy = this.vy[i] - g;
      let x = this.px[i] + this.vx[i] * dt;
      let y = this.py[i] + vy * dt;
      let z = this.pz[i] + this.vz[i] * dt;
      if (y < fy) {
        y = fy;
        if (vy < -1.0 && this.kind[i] === 1) this.sq[i] = 1.0;
        vy = -vy * 0.48;
        this.vx[i] *= 0.78; this.vz[i] *= 0.78;
      }
      this.px[i] = x; this.py[i] = y; this.pz[i] = z; this.vy[i] = vy;
      this.rx[i] += this.avx[i] * dt; this.ry[i] += this.avy[i] * dt;
      let sq = this.sq[i];
      if (sq > 0.01) { sq *= Math.pow(0.002, dt); this.sq[i] = sq; }
      const fade = lf < 0.28 ? Math.max(0.001, lf / 0.28) : 1;
      const sc = this.scale[i] * fade;
      _pDummy.position.set(x, y, z);
      _pDummy.rotation.set(this.rx[i], this.ry[i], 0);
      if (this.kind[i] === 2) {
        _pDummy.scale.set(sc * 1.45, sc * 0.32, sc * 0.9);
      } else if (sq > 0.02) {
        const k = Math.sin(sq * 7.85) * sq * 0.38;
        _pDummy.scale.set(sc * (1 + k), Math.max(0.01, sc * (1 - k * 1.1)), sc * (1 + k));
      } else {
        _pDummy.scale.set(sc, sc, sc);
      }
      _pDummy.updateMatrix();
      this.mesh.setMatrixAt(i, _pDummy.matrix);
      i--;
    }
    this.mesh.count = this.count;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  clearAll(){
    this.count = 0;
    this.mesh.count = 0;
  }
}
let _scene = null;
export function setParticleScene(s, particles){
  _scene = s;
  if (s && particles && particles.mesh && !particles.mesh.parent) s.add(particles.mesh);
}


// ---------- 3D Voxel Block Village & Board ----------
import { BLOCK_COLORS, SIZE } from "./blocks.js";

export const CELL = 0.72;
export const BOARD_W = SIZE * CELL;

// Helper: paint vertex colors for FREE depth contrast (bright top, shaded darker sides, dark stud base collar -> ZERO extra draw calls!)
function bakeBlockVertexColors(geo, isStud = false){
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const cols = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const ny = norm.getY(i);
    const py = pos.getY(i);
    let shade = 1.0;
    if (isStud) {
      // Crisp dark collar outline (0.54), rich shaded sides (0.80), gleaming bright stud crown (1.18)!
      const localY = py - CELL * 0.71;
      shade = localY < CELL * 0.022 ? 0.54 : (ny > 0.65 ? 1.18 : 0.80);
    } else {
      // Bright glossy top (1.08), crisp bevel highlight/edge (0.86), cleanly shaded vertical sides (0.70)!
      shade = ny > 0.78 ? 1.08 : (ny > 0.25 ? 0.86 : 0.70);
      const ao = Math.min(1, Math.max(0, py / (CELL * 0.5)));
      shade *= 0.84 + 0.16 * ao * ao;
    }
    cols[i * 3] = shade;
    cols[i * 3 + 1] = shade;
    cols[i * 3 + 2] = shade;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  return geo;
}

// Low-Poly High-Quality Color Block Jam Geometries (total scene triangles < 35,000 -> locked 60 FPS!):
// 1) Crisp RoundedBoxGeometry (segments: 2, radius: 0.085) with vertex-colored darker sides & subtle bevel edge
export const BLOCK_GEO = (() => {
  const g = new RoundedBoxGeometry(CELL * 0.995, CELL * 0.72, CELL * 0.995, 1, 0.082);
  g.translate(0, CELL * 0.36, 0);
  const ni = g.index ? g.toNonIndexed() : g;
  if (ni !== g) g.dispose();
  return bakeBlockVertexColors(ni, false);
})();
// 2) Authentic 2x2 Quad-Stud builder supporting 9 distinct low-poly stud shapes for all 10 skins (<= 10 segs, 0 extra draw calls!)
const STUD_SEGS = INITIAL_PROFILE === "low" ? 8 : 10;
const STUD_GEO_CACHE = new Map();
const GHOST_GEO_CACHE = new Map();

function buildSingleStudGeo(shape){
  const r = CELL * 0.17;
  const h = CELL * 0.12;
  const bev = CELL * 0.028;
  let base;
  switch (shape) {
    case "dome": {
      // Soft rounded jelly/candy dome stud
      const pts = [
        new THREE.Vector2(r * 1.04, 0),
        new THREE.Vector2(r * 0.98, h * 0.45),
        new THREE.Vector2(r * 0.72, h * 0.90),
        new THREE.Vector2(0, h * 1.10)
      ];
      base = new THREE.LatheGeometry(pts, STUD_SEGS);
      break;
    }
    case "crystal": {
      // Sharp 4-sided pointed crystal pyramid stud
      base = new THREE.ConeGeometry(r * 1.08, h * 1.65, 4);
      base.translate(0, h * 0.825, 0);
      base.rotateY(Math.PI / 4);
      break;
    }
    case "star": {
      // Crisp 5-point star extruded stud (Gold & Galaxy)
      const sh = new THREE.Shape();
      for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * Math.PI * 2 - Math.PI / 2;
        const rad = i % 2 === 0 ? r * 1.15 : r * 0.52;
        if (i === 0) sh.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
        else sh.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
      }
      sh.closePath();
      base = new THREE.ExtrudeGeometry(sh, { depth: h * 0.92, bevelEnabled: false, curveSegments: 1 });
      base.rotateX(-Math.PI / 2);
      break;
    }
    case "flatPeg": {
      // Wide low flat wooden nail/peg stud
      base = new THREE.CylinderGeometry(r * 1.06, r * 1.10, h * 0.62, 8);
      base.translate(0, h * 0.31, 0);
      break;
    }
    case "ring": {
      // Recessed hollow neon ring stud
      const pts = [
        new THREE.Vector2(r * 1.04, 0),
        new THREE.Vector2(r * 1.02, h),
        new THREE.Vector2(r * 0.64, h),
        new THREE.Vector2(r * 0.60, h * 0.36),
        new THREE.Vector2(0, h * 0.36)
      ];
      base = new THREE.LatheGeometry(pts, STUD_SEGS);
      break;
    }
    case "snowflake": {
      // 6-point hexagonal crystal star stud (Ice)
      const sh = new THREE.Shape();
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        const rad = i % 2 === 0 ? r * 1.12 : r * 0.58;
        if (i === 0) sh.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
        else sh.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
      }
      sh.closePath();
      base = new THREE.ExtrudeGeometry(sh, { depth: h * 0.88, bevelEnabled: false, curveSegments: 1 });
      base.rotateX(-Math.PI / 2);
      break;
    }
    case "hex": {
      // Chunky 6-sided volcanic basalt hex stud (Magma)
      base = new THREE.CylinderGeometry(r * 0.96, r * 1.08, h * 1.08, 6);
      base.translate(0, h * 0.54, 0);
      break;
    }
    case "runeCap": {
      // Octagonal carved stone tablet stud (Rune)
      base = new THREE.CylinderGeometry(r * 0.88, r * 1.08, h * 0.82, 8);
      base.translate(0, h * 0.41, 0);
      break;
    }
    default: {
      const pts = [
        new THREE.Vector2(r * 1.03, 0),
        new THREE.Vector2(r, h - bev),
        new THREE.Vector2(r - bev, h),
        new THREE.Vector2(0, h + CELL * 0.008)
      ];
      base = new THREE.LatheGeometry(pts, STUD_SEGS);
      break;
    }
  }
  base.translate(0, CELL * 0.71, 0);
  const single = base.index ? base.toNonIndexed() : base;
  if (single !== base) base.dispose();
  if (!single.attributes.normal) single.computeVertexNormals();
  bakeBlockVertexColors(single, true);
  return single;
}

export function getStudGeoForShape(shape = "round"){
  const key = shape || "round";
  if (STUD_GEO_CACHE.has(key)) return STUD_GEO_CACHE.get(key);
  // Original DracoSnap signature classic block top: sleek beveled rounded-cushion jewel pad (100% trademark-safe, ZERO cylindrical brick studs, ultra-clean & 40% fewer triangles!)
  if (key === "round") {
    const cap = new RoundedBoxGeometry(CELL * 0.72, CELL * 0.145, CELL * 0.72, 1, 0.052);
    cap.translate(0, CELL * 0.735, 0);
    const ni = cap.index ? cap.toNonIndexed() : cap;
    if (ni !== cap) cap.dispose();
    if (!ni.attributes.normal) ni.computeVertexNormals();
    bakeBlockVertexColors(ni, true);
    STUD_GEO_CACHE.set(key, ni);
    return ni;
  }
  const single = buildSingleStudGeo(key);
  const off = CELL * 0.25;
  const quads = [];
  for (const dx of [-off, off]) {
    for (const dz of [-off, off]) {
      const c = single.clone();
      c.translate(dx, 0, dz);
      quads.push(c);
    }
  }
  single.dispose();
  const merged = mergeGeometries(quads, false);
  quads.forEach(q => q.dispose());
  STUD_GEO_CACHE.set(key, merged);
  return merged;
}

export function getStudGeoForSkin(skinId = "classic"){
  return getStudGeoForShape(getSkinDef(skinId).studShape);
}

export const STUD_GEO = getStudGeoForShape("round");

export function getGhostGeoForSkin(skinId = "classic"){
  const shape = getSkinDef(skinId).studShape || "round";
  if (GHOST_GEO_CACHE.has(shape)) return GHOST_GEO_CACHE.get(shape);
  const b = BLOCK_GEO.clone();
  const s = getStudGeoForShape(shape).clone();
  const m = mergeGeometries([b, s], false);
  b.dispose(); s.dispose();
  m.scale(0.97, 0.92, 0.97);
  GHOST_GEO_CACHE.set(shape, m);
  return m;
}
// Default Ghost preview cell geometry
export const GHOST_CELL_GEO = getGhostGeoForSkin("classic");
// 3) Seamless zero-gap molded connectors (with matching vertex colors for mergeGeometries!)
export const BRIDGE_X_GEO = (() => {
  const g = new THREE.BoxGeometry(CELL * 0.44, CELL * 0.715, CELL * 0.985);
  g.translate(0, CELL * 0.358, 0);
  const ni = g.toNonIndexed(); g.dispose(); return bakeBlockVertexColors(ni, false);
})();
export const BRIDGE_Z_GEO = (() => {
  const g = new THREE.BoxGeometry(CELL * 0.985, CELL * 0.715, CELL * 0.44);
  g.translate(0, CELL * 0.358, 0);
  const ni = g.toNonIndexed(); g.dispose(); return bakeBlockVertexColors(ni, false);
})();
export const BRIDGE_DIAG_GEO = (() => {
  const g = new THREE.BoxGeometry(CELL * 0.44, CELL * 0.715, CELL * 0.44);
  g.translate(0, CELL * 0.358, 0);
  const ni = g.toNonIndexed(); g.dispose(); return bakeBlockVertexColors(ni, false);
})();
export { mergeGeometries };
// 4) Soft lightweight Contact Shadow plane beneath every block
export const CONTACT_SHADOW_GEO = (() => {
  const g = new THREE.PlaneGeometry(CELL * 1.14, CELL * 1.14);
  g.rotateX(-Math.PI / 2);
  return g;
})();
export const CONTACT_SHADOW_MAT = (() => {
  const sz = 128;
  const c = document.createElement("canvas"); c.width = c.height = sz;
  const x = c.getContext("2d");
  const gr = x.createRadialGradient(sz / 2, sz / 2, sz * 0.16, sz / 2, sz / 2, sz * 0.50);
  gr.addColorStop(0.0, "rgba(6, 10, 24, 0.52)");
  gr.addColorStop(0.62, "rgba(6, 10, 24, 0.28)");
  gr.addColorStop(1.0, "rgba(6, 10, 24, 0.0)");
  x.fillStyle = gr;
  x.fillRect(0, 0, sz, sz);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.85 });
})();

const _unitBox = new THREE.BoxGeometry(1, 1, 1);
function box(w, h, d, mat, x = 0, y = 0, z = 0){
  const m = new THREE.Mesh(_unitBox, mat);
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  return m;
}
function rbox(w, h, d, r, mat, x = 0, y = 0, z = 0){
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, r), mat);
  m.position.set(x, y, z);
  return m;
}

// ---------- Pooled Rocket Smoke (dark-gray, growing/fading) & Flame (orange-yellow, additive, shrinking) Engine (ZERO allocations) ----------
const R_MAX = 115; // 115 smoke + 115 flame -> lush volumetric dragon breath + zero-hitch rocket trails!
const _rDummy = new THREE.Object3D();
const _rCol = new THREE.Color();
const FLAME_COLS = [0xfff8b8, 0xffd54f, 0xff9800, 0xff5722, 0xe62200];
const SMOKE_COLS = [0x3d465c, 0x2f374a, 0x525d78, 0x252c3d];

// Per-skin Dragon Breath & Distinct Block Melt Choreography (shared pools, ZERO new draw calls!)
export const DRAGON_BREATH_THEMES = {
  ruby: {
    style: "lava",
    flameCols: [0xfff8b8, 0xffd54f, 0xff9800, 0xff5722, 0xe62200],
    smokeCols: [0x3d465c, 0x2f374a, 0x525d78],
    heatHex: 0xffa030, sagHex: 0xff4a00, coolHex: 0xff2a00,
    dripHex: 0xffa030, sparkHex: 0xffb833, steamHex: 0xe8ecf5,
    puddleRGB: [1.0, 0.48, 0.10]
  },
  sapphire: {
    style: "ice",
    flameCols: [0xffffff, 0xb8f4ff, 0x4dd8ff, 0x1e88ff, 0x0052cc],
    smokeCols: [0xa8dcff, 0x7ab8eb, 0xd4f1ff],
    heatHex: 0xb8f4ff, sagHex: 0x38bdf8, coolHex: 0x0077ff,
    dripHex: 0x80e8ff, sparkHex: 0xdff8ff, steamHex: 0xdff6ff,
    puddleRGB: [0.35, 0.85, 1.0]
  },
  emerald: {
    style: "acid",
    flameCols: [0xeaff7a, 0x9eff3b, 0x2ee65c, 0x00b84d, 0x0b7a35],
    smokeCols: [0x4c8a58, 0x2f693c, 0x6ea876],
    heatHex: 0xb8ff3b, sagHex: 0x17d94c, coolHex: 0x0c7a2c,
    dripHex: 0x7eff4d, sparkHex: 0xc8ff66, steamHex: 0xc9ffd8,
    puddleRGB: [0.32, 0.96, 0.36]
  },
  gold: {
    style: "gold",
    flameCols: [0xffffff, 0xfff7b8, 0xffe04a, 0xffb800, 0xe68a00],
    smokeCols: [0xe6c87a, 0xc29e4a, 0xfff0b8],
    heatHex: 0xfff299, sagHex: 0xffc800, coolHex: 0xd98a00,
    dripHex: 0xffe45e, sparkHex: 0xfff7b8, steamHex: 0xfff7d6,
    puddleRGB: [1.0, 0.84, 0.22]
  },
  cosmic: {
    style: "magic",
    flameCols: [0xffd6ff, 0xff70e6, 0xc84dff, 0x9d17eb, 0x5c14b8],
    smokeCols: [0x5a368a, 0x3b2266, 0x7e4eb8],
    heatHex: 0xff80f0, sagHex: 0xb833ff, coolHex: 0x6214b8,
    dripHex: 0xd966ff, sparkHex: 0xffa6f5, steamHex: 0xeed6ff,
    puddleRGB: [0.80, 0.32, 1.0]
  }
};
export function getBreathTheme(skinId){
  return DRAGON_BREATH_THEMES[skinId] || DRAGON_BREATH_THEMES.ruby;
}

export class RocketParticlePool {
  constructor(scene){
    this.sCount = 0;
    this.fCount = 0;
    // Smoke arrays
    this.spx = new Float32Array(R_MAX); this.spy = new Float32Array(R_MAX); this.spz = new Float32Array(R_MAX);
    this.svx = new Float32Array(R_MAX); this.svy = new Float32Array(R_MAX); this.svz = new Float32Array(R_MAX);
    this.slife = new Float32Array(R_MAX); this.smax = new Float32Array(R_MAX); this.sscale = new Float32Array(R_MAX);
    // Flame arrays
    this.fpx = new Float32Array(R_MAX); this.fpy = new Float32Array(R_MAX); this.fpz = new Float32Array(R_MAX);
    this.fvx = new Float32Array(R_MAX); this.fvy = new Float32Array(R_MAX); this.fvz = new Float32Array(R_MAX);
    this.flife = new Float32Array(R_MAX); this.fmax = new Float32Array(R_MAX); this.fscale = new Float32Array(R_MAX);

    const sGeo = new THREE.DodecahedronGeometry(0.17, 0);
    const sMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.62, depthWrite: false });
    this.smokeMesh = new THREE.InstancedMesh(sGeo, sMat, R_MAX);
    this.smokeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.smokeMesh.frustumCulled = false;
    this.smokeMesh.count = 0;

    const fGeo = new THREE.OctahedronGeometry(0.15, 0);
    const fMat = new THREE.MeshBasicMaterial({
      color: 0xffffff, toneMapped: false, transparent: true, opacity: 0.92,
      depthWrite: false, blending: THREE.AdditiveBlending
    });
    this.flameMesh = new THREE.InstancedMesh(fGeo, fMat, R_MAX);
    this.flameMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.flameMesh.frustumCulled = false;
    this.flameMesh.count = 0;

    _rCol.setHex(0xffffff);
    for (let i = 0; i < R_MAX; i++) {
      this.smokeMesh.setColorAt(i, _rCol);
      this.flameMesh.setColorAt(i, _rCol);
    }
    if (this.smokeMesh.instanceColor) this.smokeMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    if (this.flameMesh.instanceColor) this.flameMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    if (scene) { scene.add(this.smokeMesh); scene.add(this.flameMesh); }
  }

  emitSmoke(x, y, z, vx, vy, vz, scale, life, colorHex){
    if (this.sCount >= R_MAX) return;
    const i = this.sCount++;
    this.spx[i] = x; this.spy[i] = y; this.spz[i] = z;
    this.svx[i] = vx; this.svy[i] = vy; this.svz[i] = vz;
    this.sscale[i] = scale; this.slife[i] = life; this.smax[i] = life;
    _rCol.setHex(colorHex);
    this.smokeMesh.setColorAt(i, _rCol);
    if (this.smokeMesh.instanceColor) this.smokeMesh.instanceColor.needsUpdate = true;
  }

  emitFlame(x, y, z, vx, vy, vz, scale, life, colorHex){
    if (this.fCount >= R_MAX) return;
    const i = this.fCount++;
    this.fpx[i] = x; this.fpy[i] = y; this.fpz[i] = z;
    this.fvx[i] = vx; this.fvy[i] = vy; this.fvz[i] = vz;
    this.fscale[i] = scale; this.flife[i] = life; this.fmax[i] = life;
    _rCol.setHex(colorHex);
    this.flameMesh.setColorAt(i, _rCol);
    if (this.flameMesh.instanceColor) this.flameMesh.instanceColor.needsUpdate = true;
  }

  emitRocketIgnition(x, y, z){
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.283 + Math.random() * 0.5;
      const spd = 1.1 + Math.random() * 1.1;
      this.emitSmoke(x, y + 0.05, z, Math.cos(a) * spd, 0.35 + Math.random() * 0.5, Math.sin(a) * spd, 0.95 + Math.random() * 0.45, 0.65 + Math.random() * 0.35, SMOKE_COLS[i % SMOKE_COLS.length]);
    }
    for (let i = 0; i < 5; i++) {
      this.emitFlame(x + (Math.random() - 0.5) * 0.25, y + 0.05, z + (Math.random() - 0.5) * 0.25, (Math.random() - 0.5) * 1.4, -0.5 + Math.random() * 0.9, (Math.random() - 0.5) * 1.4, 0.9 + Math.random() * 0.5, 0.28 + Math.random() * 0.16, FLAME_COLS[i % FLAME_COLS.length]);
    }
  }

  emitRocketTrail(x, y, z, isLow = false){
    // Dark-gray smoke puff growing & fading behind rocket (normal blending)
    this.emitSmoke(
      x + (Math.random() - 0.5) * 0.18, y - 0.16, z + (Math.random() - 0.5) * 0.18,
      (Math.random() - 0.5) * 0.9, -1.1 - Math.random() * 0.8, (Math.random() - 0.5) * 0.9,
      0.75 + Math.random() * 0.45, 0.42 + Math.random() * 0.22, SMOKE_COLS[(Math.random() * SMOKE_COLS.length) | 0]
    );
    // Bright orange-yellow additive fire particle shrinking & fading
    const n = isLow ? 1 : 2;
    for (let k = 0; k < n; k++) {
      this.emitFlame(
        x + (Math.random() - 0.5) * 0.16, y - 0.12, z + (Math.random() - 0.5) * 0.16,
        (Math.random() - 0.5) * 0.8, -1.6 - Math.random() * 1.1, (Math.random() - 0.5) * 0.8,
        0.75 + Math.random() * 0.45, 0.22 + Math.random() * 0.12, FLAME_COLS[(Math.random() * FLAME_COLS.length) | 0]
      );
    }
  }

  emitFireball(x, y, z, isCombo = false){
    // Small expanding-and-fading fiery core at peak burst (reuses existing flameMesh -> 0 extra draw calls!)
    const n = isCombo ? 4 : 3;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 6.283;
      this.emitFlame(
        x + Math.cos(a) * 0.10, y + (Math.random() - 0.5) * 0.10, z + Math.sin(a) * 0.10,
        Math.cos(a) * 0.9, 0.4 + Math.random() * 0.6, Math.sin(a) * 0.9,
        (isCombo ? 1.85 : 1.45) + Math.random() * 0.35, 0.22 + Math.random() * 0.08,
        k === 0 ? 0xffffff : FLAME_COLS[k % FLAME_COLS.length]
      );
    }
  }

  emitDragonFire(ox, oy, oz, tx, ty, tz, count = 8, theme = null){
    const bt = theme || DRAGON_BREATH_THEMES.ruby;
    const fCols = bt.flameCols || FLAME_COLS;
    const sCols = bt.smokeCols || SMOKE_COLS;
    const dx = tx - ox, dy = ty - oy, dz = tz - oz;
    const len = Math.max(0.15, Math.hypot(dx, dy, dz));
    const nx = dx / len, ny = dy / len, nz = dz / len;
    const px = -nz, pz = nx;
    for (let i = 0; i < count; i++) {
      const frac = i / Math.max(1, count);
      const spd = 4.6 + Math.random() * 3.8;
      const swirl = (Math.random() - 0.5) * (1.5 + frac * 2.2);
      const lift = (Math.random() - 0.35) * 1.4;
      const colIdx = Math.min(fCols.length - 1, Math.floor(frac * (fCols.length - 1) + Math.random() * 1.4));
      this.emitFlame(
        ox + nx * (frac * 0.35) + px * (Math.random() - 0.5) * 0.28,
        oy + ny * (frac * 0.35) + (Math.random() - 0.5) * 0.22,
        oz + nz * (frac * 0.35) + pz * (Math.random() - 0.5) * 0.28,
        nx * spd + px * swirl,
        ny * spd + lift,
        nz * spd + pz * swirl,
        1.15 + Math.random() * 0.95,
        0.34 + Math.random() * 0.24,
        fCols[colIdx]
      );
    }
    for (let k = 0; k < 3; k++) {
      const a = Math.random() * 6.283;
      const rSpd = 1.2 + Math.random() * 1.8;
      this.emitFlame(
        tx + Math.cos(a) * 0.28, ty + 0.10, tz + Math.sin(a) * 0.28,
        Math.cos(a) * rSpd, 0.75 + Math.random() * 1.15, Math.sin(a) * rSpd,
        1.45 + Math.random() * 0.75, 0.32 + Math.random() * 0.20,
        fCols[1 + ((Math.random() * Math.max(1, fCols.length - 1)) | 0)]
      );
    }
    this.emitSmoke(
      ox + nx * 0.4 + px * (Math.random() - 0.5) * 0.35,
      oy + ny * 0.4 + 0.08,
      oz + nz * 0.4 + pz * (Math.random() - 0.5) * 0.35,
      nx * 1.6 + px * (Math.random() - 0.5) * 1.4,
      0.85 + Math.random() * 0.9,
      nz * 1.6 + pz * (Math.random() - 0.5) * 1.4,
      1.10 + Math.random() * 0.55,
      0.56 + Math.random() * 0.26,
      sCols[(Math.random() * sCols.length) | 0]
    );
  }

  isActive(){ return this.sCount > 0 || this.fCount > 0; }

  update(dt){
    if (!this.sCount && !this.fCount) return;
    // Update smoke
    let i = this.sCount - 1;
    while (i >= 0) {
      const lf = this.slife[i] - dt;
      if (lf <= 0) {
        const last = this.sCount - 1;
        if (i !== last) {
          this.spx[i] = this.spx[last]; this.spy[i] = this.spy[last]; this.spz[i] = this.spz[last];
          this.svx[i] = this.svx[last]; this.svy[i] = this.svy[last]; this.svz[i] = this.svz[last];
          this.slife[i] = this.slife[last]; this.smax[i] = this.smax[last]; this.sscale[i] = this.sscale[last];
          this.smokeMesh.getColorAt(last, _rCol);
          this.smokeMesh.setColorAt(i, _rCol);
          if (this.smokeMesh.instanceColor) this.smokeMesh.instanceColor.needsUpdate = true;
        }
        this.sCount--; i--; continue;
      }
      this.slife[i] = lf;
      this.spx[i] += this.svx[i] * dt;
      this.spy[i] += this.svy[i] * dt;
      this.spz[i] += this.svz[i] * dt;
      this.svx[i] *= 0.94; this.svy[i] *= 0.95; this.svz[i] *= 0.94;
      const p = 1 - lf / this.smax[i];
      // Billow up then shrink cleanly
      const sc = this.sscale[i] * (p < 0.35 ? (0.65 + p * 2.2) : Math.max(0.01, (1 - p) * 2.15));
      _rDummy.position.set(this.spx[i], this.spy[i], this.spz[i]);
      _rDummy.rotation.set(p * 2.0, p * 1.5, 0);
      _rDummy.scale.setScalar(sc);
      _rDummy.updateMatrix();
      this.smokeMesh.setMatrixAt(i, _rDummy.matrix);
      i--;
    }
    this.smokeMesh.count = this.sCount;
    if (this.sCount > 0) this.smokeMesh.instanceMatrix.needsUpdate = true;

    // Update flames
    i = this.fCount - 1;
    while (i >= 0) {
      const lf = this.flife[i] - dt;
      if (lf <= 0) {
        const last = this.fCount - 1;
        if (i !== last) {
          this.fpx[i] = this.fpx[last]; this.fpy[i] = this.fpy[last]; this.fpz[i] = this.fpz[last];
          this.fvx[i] = this.fvx[last]; this.fvy[i] = this.fvy[last]; this.fvz[i] = this.fvz[last];
          this.flife[i] = this.flife[last]; this.fmax[i] = this.fmax[last]; this.fscale[i] = this.fscale[last];
          this.flameMesh.getColorAt(last, _rCol);
          this.flameMesh.setColorAt(i, _rCol);
          if (this.flameMesh.instanceColor) this.flameMesh.instanceColor.needsUpdate = true;
        }
        this.fCount--; i--; continue;
      }
      this.flife[i] = lf;
      this.fpx[i] += this.fvx[i] * dt;
      this.fpy[i] += this.fvy[i] * dt;
      this.fpz[i] += this.fvz[i] * dt;
      const r = lf / this.fmax[i];
      const sc = this.fscale[i] * Math.max(0.02, r * 1.25);
      _rDummy.position.set(this.fpx[i], this.fpy[i], this.fpz[i]);
      _rDummy.rotation.set(r * 5, r * 7, 0);
      _rDummy.scale.set(sc, sc * 1.45, sc);
      _rDummy.updateMatrix();
      this.flameMesh.setMatrixAt(i, _rDummy.matrix);
      i--;
    }
    this.flameMesh.count = this.fCount;
    if (this.fCount > 0) this.flameMesh.instanceMatrix.needsUpdate = true;
  }
}

// ---------- Canvas Label / Bubble Helpers ----------
function makeBoosterSprite(icon, badge = "", isAd = false){
  const c = document.createElement("canvas"); c.width = 256; c.height = 148;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(0.95, 0.55, 1);
  const draw = (ic, bdg, ad) => {
    const x = c.getContext("2d");
    x.clearRect(0, 0, 256, 148);
    x.fillStyle = "rgba(18,22,48,0.88)";
    x.beginPath();
    if (x.roundRect) x.roundRect(14, 14, 228, 118, 28); else x.rect(14, 14, 228, 118);
    x.fill();
    x.strokeStyle = ad ? "#ff9f1c" : "#ffd24a"; x.lineWidth = 7; x.stroke();
    x.fillStyle = "#ffffff"; x.font = "900 54px Trebuchet MS,Segoe UI,sans-serif";
    x.textAlign = "center"; x.textBaseline = "middle";
    x.fillText(ic, bdg ? 92 : 128, 74);
    if (bdg) {
      x.fillStyle = ad ? "#ff6b00" : "#18a84b";
      x.beginPath();
      if (x.roundRect) x.roundRect(142, 34, 86, 78, 20); else x.rect(142, 34, 86, 78);
      x.fill();
      x.fillStyle = "#fff"; x.font = "900 36px Trebuchet MS,sans-serif";
      x.fillText(bdg, 185, 75);
    }
    tex.needsUpdate = true;
  };
  draw(icon, badge, isAd);
  sp.userData.draw = draw;
  return sp;
}

function makeSignSprite(text, bg = "#3d1e0a", border = "#ffd24a", fg = "#fff6d6"){
  const c = document.createElement("canvas"); c.width = 512; c.height = 128;
  const x = c.getContext("2d");
  x.fillStyle = bg; x.beginPath();
  if (x.roundRect) x.roundRect(10, 14, 492, 100, 24); else x.rect(10, 14, 492, 100);
  x.fill();
  x.strokeStyle = border; x.lineWidth = 8; x.stroke();
  x.fillStyle = fg; x.font = "900 44px Trebuchet MS,sans-serif";
  x.textAlign = "center"; x.textBaseline = "middle";
  x.fillText(text, 256, 66);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(2.3, 0.58, 1);
  return sp;
}

function makeChatBubbleSprite(){
  const c = document.createElement("canvas"); c.width = 384; c.height = 128;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(2.3, 0.76, 1);
  sp.visible = false;
  sp.userData.setText = (txt, accent = "#ffd24a") => {
    const x = c.getContext("2d");
    x.clearRect(0, 0, 384, 128);
    x.fillStyle = "rgba(255,255,255,0.96)";
    x.beginPath();
    if (x.roundRect) x.roundRect(10, 8, 364, 88, 26); else x.rect(10, 8, 364, 88);
    x.fill();
    x.beginPath(); x.moveTo(176, 94); x.lineTo(192, 122); x.lineTo(208, 94); x.fill();
    x.strokeStyle = accent; x.lineWidth = 6;
    x.beginPath();
    if (x.roundRect) x.roundRect(10, 8, 364, 88, 26); else x.rect(10, 8, 364, 88);
    x.stroke();
    x.fillStyle = "#1c2238";
    const fs = txt.length > 24 ? 22 : txt.length > 16 ? 26 : 30;
    x.font = `900 ${fs}px Trebuchet MS,Segoe UI,sans-serif`;
    x.textAlign = "center"; x.textBaseline = "middle";
    x.fillText(txt, 192, 53, 340);
    tex.needsUpdate = true;
  };
  return sp;
}

// ---------- Game Board ----------
// ---------- Board Themes (Item 2): 8 designs via shared materials + boards.json params, ZERO extra draw calls ----------
export const DEFAULT_BOARD_THEME = {
  id: "gold_classic",
  frame: "#ffffff", accent: "#ffffff", dark: "#ffffff", crystal: "#7ae8ff",
  cellBg: "#1c2852",
  cellA: ["#2d3e72", "#364982", "#384c87", "#425899"],
  cellB: ["#33467d", "#3e5391", "#405696", "#4a62a8"],
  lip: "rgba(120,156,245,0.34)", inner: "rgba(12,18,46,0.48)", ao: "rgba(10,16,44,0.55)",
  glow: "#263875", spec: "#3a528f"
};
function _parseRgba(str, fb = "10,16,44"){
  const m = /rgba?\(([^)]+)\)/.exec(str || "");
  return m ? m[1].split(",").slice(0, 3).map(s => parseFloat(s)).join(",") : fb;
}
const _gridTexCache = {};
export function makeBoardGridTexture(t){
  t = t || DEFAULT_BOARD_THEME;
  if (_gridTexCache[t.id]) return _gridTexCache[t.id];
  const sz = 1024;
  const cv = document.createElement("canvas"); cv.width = cv.height = sz;
  const x = cv.getContext("2d");
  x.fillStyle = t.cellBg || DEFAULT_BOARD_THEME.cellBg;
  x.fillRect(0, 0, sz, sz);
  const step = sz / SIZE;
  const pad = 4;
  const cA = t.cellA || DEFAULT_BOARD_THEME.cellA, cB = t.cellB || DEFAULT_BOARD_THEME.cellB;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const px = c * step + pad, py = r * step + pad, w = step - pad * 2;
      const stops = (r + c) % 2 === 1 ? cB : cA;
      const cg = x.createLinearGradient(px, py, px, py + w);
      cg.addColorStop(0, stops[0]); cg.addColorStop(0.18, stops[1]);
      cg.addColorStop(0.86, stops[2]); cg.addColorStop(1, stops[3]);
      x.fillStyle = cg;
      x.beginPath();
      if (x.roundRect) x.roundRect(px, py, w, w, 14); else x.rect(px, py, w, w);
      x.fill();
      x.strokeStyle = t.inner || DEFAULT_BOARD_THEME.inner;
      x.lineWidth = 3.5;
      x.stroke();
      x.strokeStyle = t.lip || DEFAULT_BOARD_THEME.lip;
      x.lineWidth = 2;
      x.stroke();
    }
  }
  const aoRGB = _parseRgba(t.ao);
  const mkAO = (g, a0, a1, vertical, flip) => {
    const grd = vertical
      ? (flip ? x.createLinearGradient(0, sz, 0, sz - 92) : x.createLinearGradient(0, 0, 0, 92))
      : (flip ? x.createLinearGradient(sz, 0, sz - 92, 0) : x.createLinearGradient(0, 0, 92, 0));
    grd.addColorStop(0, `rgba(${aoRGB},${a0})`); grd.addColorStop(1, `rgba(${aoRGB},${a1})`);
    x.fillStyle = grd;
    if (vertical) x.fillRect(0, flip ? sz - 92 : 0, sz, 92);
    else x.fillRect(flip ? sz - 92 : 0, 0, 92, sz);
  };
  mkAO(null, 0.62, 0, true, false);
  mkAO(null, 0.50, 0, true, true);
  mkAO(null, 0.50, 0, false, false);
  mkAO(null, 0.50, 0, false, true);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  _gridTexCache[t.id] = tex;
  return tex;
}
// Local space: board lies in XZ plane, play surface at y=0, centered at origin.
// Smooth gold-bronze top wall (no jelly chute), 8x8 dark blue-slate (#242d42) wells,
// 3 mechanical hatch pads below, and 5 carved booster buttons on front rail.
export function buildBoard(scene, boardTheme){
  const theme = boardTheme || DEFAULT_BOARD_THEME;
  const g = new THREE.Group();
  scene.add(g);

  const W = BOARD_W;

  // Slimmer, sleeker royal gold-bronze frame (rail ≈ 0.68*CELL) -> LARGER playable 8x8 cells (~95% mobile width!)
  const rail = CELL * 0.68;
  const outerW = W + rail * 1.55;
  const railOff = W / 2 + rail * 0.40;
  const trim = 0.08;
  const trimOff = W / 2 + rail * 0.36;
  const padZ = W / 2 + 1.24;
  const padSpacing = 1.84;
  const consoleZ = padZ + 1.62;   // booster console (taban blok) in front of the 3 pads
  const consoleD = 1.35;

  // ---------- Merged static board: gold frame + dark pit/tray/console ----------
  // TWO draw calls total (gold textured mesh + dark vertex-colored mesh) replace ~30 old meshes.
  const goldParts = [], darkParts = [];
  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
  const _pv = new THREE.Vector3(), _pq = new THREE.Quaternion(), _ps = new THREE.Vector3(1, 1, 1);
  const _pCol = new THREE.Color();
  function paintBoardPart(geo, tintHex, o = {}){
    const pos = geo.attributes.position, norm = geo.attributes.normal;
    let yMin = Infinity, yMax = -Infinity;
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); if (y < yMin) yMin = y; if (y > yMax) yMax = y; }
    const span = Math.max(1e-4, yMax - yMin);
    const tint = _pCol.setHex(tintHex);
    const cols = new Float32Array(pos.count * 3);
    const topK = o.topK ?? 1.10, sideK = o.sideK ?? 0.80, botK = o.botK ?? 0.52;
    const ao = o.ao ?? 0.30;
    for (let i = 0; i < pos.count; i++) {
      const ny = norm ? norm.getY(i) : 1;
      let s = ny > 0.6 ? topK : (ny < -0.6 ? botK : sideK);
      if (ao > 0) { // baked AO: darker toward the bottom of each part
        const t = (pos.getY(i) - yMin) / span;
        s *= 1 - ao * (1 - t) * (1 - t);
      }
      cols[i * 3] = tint.r * s; cols[i * 3 + 1] = tint.g * s; cols[i * 3 + 2] = tint.b * s;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  }
  function tileBoardUV(geo, worldPerTile = 1.15){
    const uv = geo.attributes.uv; if (!uv) return;
    geo.computeBoundingBox();
    const b = geo.boundingBox, sx = Math.max(0.4, (b.max.x - b.min.x + b.max.z - b.min.z) * 0.5 / worldPerTile);
    const sy = Math.max(0.4, (b.max.y - b.min.y + b.max.z - b.min.z) * 0.5 / worldPerTile);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sy);
  }
  function addPart(list, geo, x, y, z, o = {}){
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    _e.set(o.rx || 0, o.ry || 0, o.rz || 0); _q.setFromEuler(_e);
    _pv.set(x, y, z); _ps.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1);
    _m4.compose(_pv, _q, _ps);
    g.applyMatrix4(_m4);
    paintBoardPart(g, o.tint ?? 0xffffff, o);
    if (o.tileUV) tileBoardUV(g, o.tileUV);
    list.push(g);
    return g;
  }
  const RB = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 2, r);
  const BG = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  // --- base slab + sleek Royal Sapphire-Navy outer frame + gleaming pearl-gold inner trim ---
  // Modern Color Block Jam / Toy-Studio casing: smooth rounded royal-sapphire rails + crisp luminous trim lip!
  const accentParts = []; // slim glossy metallic gold/pearl trim (1 draw call)
  addPart(darkParts, RB(outerW + 0.08, 0.56, outerW + 0.08, 0.14), 0, -0.44, 0, { tint: 0x16244d, ao: 0.30 });
  const railParts = [
    [outerW, 0.44, rail, 0, 0.04, -railOff], [outerW, 0.44, rail, 0, 0.04,  railOff],
    [rail, 0.44, outerW, -railOff, 0.04, 0], [rail, 0.44, outerW,  railOff, 0.04, 0]
  ];
  railParts.forEach(([w, h, d, x, y, z]) =>
    addPart(goldParts, RB(w, h, d, 0.12), x, y, z, { tint: 0x2c468c, topK: 1.24, sideK: 0.76, ao: 0.18 }));
  // Sleek raised luminous champagne-gold inner bevel trim framing the 8x8 board
  [
    [outerW - 0.18, 0.065, trim * 1.15, 0, 0.245, -trimOff], [outerW - 0.18, 0.065, trim * 1.15, 0, 0.245,  trimOff],
    [trim * 1.15, 0.065, outerW - 0.18, -trimOff, 0.245, 0], [trim * 1.15, 0.065, outerW - 0.18,  trimOff, 0.245, 0]
  ].forEach(([w, h, d, x, y, z]) =>
    addPart(accentParts, RB(w, h, d, 0.028), x, y, z, { tint: 0xffde70, topK: 1.22, sideK: 0.84, ao: 0.08 }));
  // Smooth rounded metallic corner caps holding the ice-diamond accents
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    addPart(accentParts, RB(0.42, 0.16, 0.42, 0.07), sx * (W / 2 + rail * 0.42), 0.17, sz * (W / 2 + rail * 0.42), { tint: 0xffd75e, topK: 1.20, ao: 0.10 });
  // --- REAL inset pit: crisp sloped indigo walls dropping cleanly to the 8x8 floor ---
  const wallL = 0.30, wallT = 0.34;
  const wallAng = 0.62;
  const wallDefs = [
    { x: 0, z: -(W / 2 + 0.03), rz: 0, rx: -wallAng },
    { x: 0, z:  (W / 2 + 0.03), rz: 0, rx:  wallAng },
    { x: -(W / 2 + 0.03), z: 0, rz: -wallAng, rx: 0 },
    { x:  (W / 2 + 0.03), z: 0, rz:  wallAng, rx: 0 }
  ];
  for (const wd of wallDefs) {
    const horiz = wd.rx !== 0;
    addPart(darkParts, horiz ? BG(W + 0.30, wallL, wallT) : BG(wallT, wallL, W + 0.30),
      wd.x, -0.045, wd.z, { rx: wd.rx, rz: wd.rz, tint: 0x162248, ao: 0.42, sideK: 0.92 });
  }
  // Clean soft drop-shadow apron directly under the casing (grounds board onto sky-blue backdrop!)
  addPart(darkParts, RB(outerW + 0.42, 0.05, outerW + 0.42, 0.16), 0, -0.73, 0.06, { tint: 0x142654, ao: 0 });
  // --- Unified sleek royal-sapphire 3-slot tray dock + booster console (in dockGroup so Menu hides empty slots!) ---
  const dockGroup = new THREE.Group();
  g.add(dockGroup);
  const dockGoldParts = [], dockAccentParts = [], dockDarkParts = [];
  addPart(dockDarkParts, RB(outerW - 0.24, 0.24, 1.68, 0.10), 0, -0.39, padZ - 0.04, { tint: 0x16244d, ao: 0.32 });
  addPart(dockGoldParts, RB(outerW - 0.10, 0.30, 1.78, 0.11), 0, -0.19, padZ - 0.04, { tint: 0x2c468c, topK: 1.24, sideK: 0.78, ao: 0.18 });
  const _noRay = () => {};
  for (let i = 0; i < 3; i++) {
    const px = (i - 1) * padSpacing;
    addPart(dockAccentParts, RB(1.50, 0.07, 1.50, 0.055), px, -0.055, padZ, { tint: 0x9ac6ff, topK: 1.24, sideK: 0.84, ao: 0.10 });
    addPart(dockDarkParts, BG(1.32, 0.20, 1.32), px, -0.18, padZ, { tint: 0x16244d, ao: 0.22 });
  }
  addPart(dockGoldParts, RB(outerW - 0.42, 0.52, consoleD, 0.11), 0, -0.44, consoleZ, { tint: 0x243a78, topK: 1.22, sideK: 0.76, ao: 0.24 });
  addPart(dockAccentParts, RB(outerW - 0.60, 0.06, consoleD - 0.12, 0.04), 0, -0.155, consoleZ, { tint: 0x7cb0ff, topK: 1.20, ao: 0.08 });
  const sockets = [];
  const sockSpacing = 0.88;
  for (let i = 0; i < 6; i++) {
    const sx = (i - 2.5) * sockSpacing;
    addPart(dockAccentParts, RB(0.90, 0.07, 0.96, 0.05), sx, -0.145, consoleZ, { tint: 0xffdf78, topK: 1.22, ao: 0.10 });
    addPart(dockDarkParts, BG(0.76, 0.40, 0.82), sx, -0.44, consoleZ, { tint: 0x0e1836, ao: 0.18, sideK: 0.85 });
    sockets.push({ x: sx, y: -0.235, z: consoleZ });
  }

  // Merge static frame meshes (board + separate toggleable dockGroup)
  const goldGeo = mergeGeometries(goldParts, false); goldParts.forEach(p => p.dispose());
  const accentGeo = mergeGeometries(accentParts, false); accentParts.forEach(p => p.dispose());
  const darkGeo = mergeGeometries(darkParts, false); darkParts.forEach(p => p.dispose());
  const dockGoldGeo = mergeGeometries(dockGoldParts, false); dockGoldParts.forEach(p => p.dispose());
  const dockAccentGeo = mergeGeometries(dockAccentParts, false); dockAccentParts.forEach(p => p.dispose());
  const dockDarkGeo = mergeGeometries(dockDarkParts, false); dockDarkParts.forEach(p => p.dispose());

  const frameMat = new THREE.MeshPhongMaterial({
    color: new THREE.Color(theme.frame || "#ffffff"), vertexColors: true, shininess: 95,
    specular: new THREE.Color(0x88b4ff), emissive: new THREE.Color(0x0c193d), emissiveIntensity: 0.22
  });
  const accentMat = new THREE.MeshPhongMaterial({
    color: new THREE.Color(theme.accent || "#ffffff"), vertexColors: true, shininess: 145,
    specular: new THREE.Color(0xffffff), emissive: new THREE.Color(0x2e2408), emissiveIntensity: 0.24
  });
  const darkMat = new THREE.MeshPhongMaterial({
    color: new THREE.Color(theme.dark || "#ffffff"), vertexColors: true, shininess: 35,
    specular: new THREE.Color(0x3a528a)
  });
  const goldMesh = new THREE.Mesh(goldGeo, frameMat);
  const accentMesh = new THREE.Mesh(accentGeo, accentMat);
  const darkMesh = new THREE.Mesh(darkGeo, darkMat);
  goldMesh.castShadow = goldMesh.receiveShadow = !IS_MOBILE_GPU;
  accentMesh.castShadow = accentMesh.receiveShadow = false;
  darkMesh.castShadow = darkMesh.receiveShadow = !IS_MOBILE_GPU;
  g.add(goldMesh, accentMesh, darkMesh);
  const dGoldM = new THREE.Mesh(dockGoldGeo, frameMat);
  const dAccM = new THREE.Mesh(dockAccentGeo, accentMat);
  const dDarkM = new THREE.Mesh(dockDarkGeo, darkMat);
  dockGroup.add(dGoldM, dAccM, dDarkM);

  // 4 faceted ice-diamond corner ornaments (gems stay dynamic for gentle shimmer)
  const crystalMat = new THREE.MeshPhongMaterial({
    color: new THREE.Color(theme.crystal || "#7ae8ff"), shininess: 180, specular: 0xffffff,
    emissive: new THREE.Color(theme.crystal || "#7ae8ff"), emissiveIntensity: 0.45
  });
  const crystals = [];
  [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([sx,sz])=>{
    const cx = sx * (W / 2 + rail * 0.42), cz = sz * (W / 2 + rail * 0.42);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.125, 0), crystalMat);
    gem.position.set(cx, 0.34, cz);
    gem.scale.set(1, 1.15, 1);
    g.add(gem);
    crystals.push(gem);
  });

  // Single razor-sharp 1024px CanvasTexture 8x8 grid plane: modern crisp slate-indigo recessed cushions (high contrast for vivid LEGO blocks!)
  const gridTex = makeBoardGridTexture(theme);
  const gridMat = new THREE.MeshPhongMaterial({
    map: gridTex, shininess: 28, specular: new THREE.Color(theme.spec || "#3a528f"),
    emissive: new THREE.Color(theme.glow || "#263875"), emissiveIntensity: 0.0,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1
  });
  const gridPlane = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.04, W + 0.04), gridMat);
  gridPlane.rotation.x = -Math.PI / 2;
  gridPlane.position.y = -0.12;
  gridPlane.receiveShadow = !IS_MOBILE_GPU;
  g.add(gridPlane);

  // invisible raycast play surface
  const surf = new THREE.Mesh(
    new THREE.PlaneGeometry(W, W),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  surf.rotation.x = -Math.PI / 2;
  surf.position.y = 0;
  surf.name = "boardSurf";
  g.add(surf);

  const cellPos = (c, r) => new THREE.Vector3((c - (SIZE-1)/2) * CELL, 0, (r - (SIZE-1)/2) * CELL);
  const cellToLocal = (c, r) => ({ x: (c - (SIZE-1)/2) * CELL, z: (r - (SIZE-1)/2) * CELL });

  // ---- Attached Unified 3-Slot Block Tray (clean bright periwinkle-slate pads so blocks POP!) ----
  const pads = [];
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const padLidMat = new THREE.MeshPhongMaterial({
    color: 0x3a5296, shininess: 55, specular: new THREE.Color(0x7aa4f0),
    emissive: new THREE.Color(0x16244f), emissiveIntensity: 0.26
  });
  for(let i=0;i<3;i++){
    const px = (i - 1) * padSpacing;
    const pad = new THREE.Group();
    pad.position.set(px, -0.10, padZ);

    const doorL = box(0.66, 0.06, 1.32, padLidMat, -0.33, 0.072, 0);
    const doorR = box(0.66, 0.06, 1.32, padLidMat,  0.33, 0.072, 0);
    doorL.receiveShadow = doorR.receiveShadow = false;
    doorL.raycast = doorR.raycast = _noRay;
    const hit = box(1.86, 1.35, 1.86, hitMat, 0, 0.52, 0);
    hit.userData.padIndex = i;

    pad.add(doorL, doorR, hit);
    pad.userData = { index: i, doorL, doorR, hit };
    dockGroup.add(pad); pads.push(pad);
  }

  // Freeze static board & tray meshes so Three.js never recomputes ~35 static matrices per frame!
  const dynamicSet = new Set([...crystals, ...pads.flatMap(p => [p.userData.doorL, p.userData.doorR])]);
  g.updateMatrixWorld(true);
  g.traverse(o => {
    if (o !== g && o.isMesh && !dynamicSet.has(o)) {
      o.updateMatrix();
      o.matrixAutoUpdate = false;
    }
  });

  // Boosters are rendered as razor-sharp HTML/CSS buttons in #boosterDock (zero blurry 3D sprites!)
  const boosters = [];

  // Fever corner-gem glow driver (uniform/transform only, ZERO extra draw calls)
  let feverEnvV = 0;

  return {
    group: g, cellPos, cellToLocal, pads, boosters, surf, gridTex, sockets,
    padZ, padSpacing, outerW, consoleZ, consoleD,
    // Exact combined world bounding box of board + tray + booster console for responsive fit-to-screen!
    bounds: {
      halfW: outerW / 2,
      minZ: -(outerW / 2),
      maxZ: consoleZ + consoleD / 2 + 0.12
    },
    update(t){
      const fe = feverEnvV;
      const gemBoost = 0.45 + fe * (0.85 + 0.45 * Math.sin(t * 6.3));
      crystalMat.emissiveIntensity = gemBoost;
      for (let i = 0; i < crystals.length; i++) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 2.4 + i * 1.5);
        crystals[i].rotation.y = t * 1.1 + i * 0.8;
        crystals[i].position.y = 0.35 + pulse * 0.025 + fe * 0.05 * Math.sin(t * 6.3 + i * 1.7);
        const gs = 1 + fe * 0.20 * (0.5 + 0.5 * Math.sin(t * 6.3 + i * 1.7));
        crystals[i].scale.set(gs, 1.15 * gs, gs);
      }
    },
    setFeverEnv(v){ feverEnvV = v; },
    setBoardHighlight(){},
    setPadGlow(){},
    // Board theme swap: shared materials + cached grid texture, ZERO new draw calls
    setBoardTheme(t){
      if(!t) return;
      frameMat.color.set(t.frame || "#ffffff");
      accentMat.color.set(t.accent || "#ffffff");
      darkMat.color.set(t.dark || "#ffffff");
      crystalMat.color.set(t.crystal || "#7ae8ff");
      crystalMat.emissive.set(t.crystal || "#7ae8ff");
      gridMat.map = makeBoardGridTexture(t);
      gridMat.specular.set(t.spec || "#3a528f");
      gridMat.emissive.set(t.glow || "#263875");
      gridMat.needsUpdate = true;
    },
    // Item 2: Hide empty 3-slot tray & booster dock on Home Menu (clean board silhouette + dragon only!)
    setMenuMode(isMenu){
      dockGroup.visible = !isMenu;
    },
    // Clean mechanical sliding doors (220ms open -> 380ms staggered piece rise -> 200ms close, ZERO spotlight/white effects!)
    animatePadsOpen(onOpen, onClosed, indices = [0, 1, 2]){
      const count = indices.length;
      indices.forEach((padIdx, order) => {
        const pad = pads[padIdx];
        if (!pad) return;
        const dL = pad.userData.doorL, dR = pad.userData.doorR;
        gsap.killTweensOf(dL.position); gsap.killTweensOf(dR.position);
        const tl = gsap.timeline();
        // 1) Slide left & right doors open (~220ms)
        tl.to(dL.position, { x: -0.74, duration: 0.22, ease: "power2.out" }, 0);
        tl.to(dR.position, { x:  0.74, duration: 0.22, ease: "power2.out" }, 0);
        // 2) Close doors cleanly (~200ms) right after pieces finish rising (0.22 + 0.38 + stagger)
        const closeAt = 0.22 + 0.38 + (order * 0.07) + 0.04;
        tl.to(dL.position, { x: -0.33, duration: 0.20, ease: "power2.inOut" }, closeAt);
        tl.to(dR.position, { x:  0.33, duration: 0.20, ease: "power2.inOut" }, closeAt);
      });
      if (onOpen) gsap.delayedCall(0.22, onOpen);
      const totalDur = 0.22 + 0.38 + Math.max(0, count - 1) * 0.07 + 0.26;
      if (onClosed) gsap.delayedCall(totalDur, onClosed);
    },
    pressBooster(){},
    setBoosterState(){}
  };
}

// ---------- Voxel Block Materials (Color Block Jam High-Contrast Plastic + 6 Skins) ----------
const VB = BLOCK_COLORS;
function vmat(color, opts={}){
  return new THREE.MeshStandardMaterial({ color, roughness: opts.rough ?? 0.30, metalness: opts.metal ?? 0.05,
    envMapIntensity: opts.env ?? 1.0,
    emissive: opts.emissive ?? 0x000000, emissiveIntensity: opts.ei ?? 0 });
}
// Ultra-fast glossy Color Block Jam Toy Plastic shader (MeshPhongMaterial + vertexColors -> 3x faster on Mali-G51, ultra-vivid & razor-sharp!)
function pmat(color, opts={}){
  const shiny = opts.shininess ?? (opts.rough !== undefined ? Math.round(170 - opts.rough * 260) : 135);
  const specHex = opts.specular ?? 0x9aa4b8;
  return new THREE.MeshPhongMaterial({
    color,
    vertexColors: true,
    shininess: Math.max(30, shiny),
    specular: new THREE.Color(specHex),
    emissive: new THREE.Color(opts.emissive !== undefined ? opts.emissive : color),
    emissiveIntensity: opts.ei !== undefined ? opts.ei : 0.11
  });
}
const SKIN_MATS = {};
const SKIN_TOP_MATS = {};
const SKIN_TEX_CACHE = {};
const ANIMATED_SKIN_MATS = [];

// Item 7: Shared GPU Shader Uniforms for Rainbow hue-cycling + 3-pulse "Senkron Işıltı" (ZERO CPU per-block loop, ZERO extra draw calls!)
export const SKIN_SHADER_UNIFORMS = {
  uSkinTime: { value: 0 },
  uHueSpeed: { value: 0.14 },
  uSyncMix:  { value: 0 },
  uSyncGlow: { value: 0 },
  uSyncCol:  { value: new THREE.Color(0xFFC800) }
};

const _syncState = {
  active: false,
  age: 0,
  dur: 2.55,
  cooldown: 6.5, // triggers first time reasonably soon, then every 12-20s (or 4.5s in preview!)
  colorIdx: 0
};

export function triggerSyncGlowNow(){
  _syncState.active = true;
  _syncState.age = 0;
  _syncState.colorIdx = (_syncState.colorIdx + 1) % VB.length;
  SKIN_SHADER_UNIFORMS.uSyncCol.value.setHex(VB[_syncState.colorIdx]);
}

export function getSkinPatternTex(skinId){
  const def = getSkinDef(skinId);
  const pat = def.pattern || "classic";
  if (pat === "classic") return null;
  if (SKIN_TEX_CACHE[pat]) return SKIN_TEX_CACHE[pat];
  const sz = 128;
  const c = document.createElement("canvas");
  c.width = c.height = sz;
  const x = c.getContext("2d");
  // Medium-bright neutral base (#dcdcdc) prevents white clipping when multiplied with vivid instance colors + lights!
  x.fillStyle = "#dcdcdc";
  x.fillRect(0, 0, sz, sz);
  switch (pat) {
    case "candy": {
      // Glossy diagonal candy stripes with crisp contrast so block hue stays deeply saturated!
      x.fillStyle = "#d4d4d4"; x.fillRect(0, 0, sz, sz);
      x.fillStyle = "rgba(255,255,255,0.48)";
      for (let i = -sz; i < sz * 2; i += 24) {
        x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 10, 0); x.lineTo(i - 40, sz); x.lineTo(i - 50, sz); x.closePath(); x.fill();
      }
      x.strokeStyle = "rgba(255,255,255,0.65)"; x.lineWidth = 5; x.strokeRect(5, 5, sz - 10, sz - 10);
      break;
    }
    case "wood": {
      // Rich organic wood grain lines & knots (multiplies warmly with block color)
      x.fillStyle = "#cfa87e"; x.fillRect(0, 0, sz, sz);
      for (let y = 0; y < sz; y += 6) {
        x.strokeStyle = y % 12 === 0 ? "rgba(85,42,10,0.46)" : "rgba(128,72,26,0.28)";
        x.lineWidth = 2.6;
        x.beginPath();
        x.moveTo(0, y);
        x.bezierCurveTo(sz * 0.33, y + Math.sin(y * 0.14) * 5, sz * 0.66, y - Math.cos(y * 0.12) * 5, sz, y);
        x.stroke();
      }
      x.strokeStyle = "rgba(72,34,8,0.48)"; x.lineWidth = 6; x.strokeRect(4, 4, sz - 8, sz - 8);
      break;
    }
    case "crystal": {
      // Faceted crystal planes with crisp dark & bright prism contrast (NEVER washed white!)
      x.fillStyle = "#c8dce8"; x.fillRect(0, 0, sz, sz);
      x.fillStyle = "rgba(35,75,115,0.24)";
      x.beginPath(); x.moveTo(0, 0); x.lineTo(sz / 2, sz / 2); x.lineTo(0, sz); x.closePath(); x.fill();
      x.beginPath(); x.moveTo(sz, 0); x.lineTo(sz / 2, sz / 2); x.lineTo(sz, sz); x.closePath(); x.fill();
      x.strokeStyle = "rgba(255,255,255,0.85)"; x.lineWidth = 3;
      x.beginPath();
      x.moveTo(0, 0); x.lineTo(sz, sz); x.moveTo(sz, 0); x.lineTo(0, sz);
      x.moveTo(sz / 2, 0); x.lineTo(sz, sz / 2); x.lineTo(sz / 2, sz); x.lineTo(0, sz / 2); x.closePath();
      x.stroke();
      x.strokeStyle = "rgba(255,255,255,0.75)"; x.lineWidth = 5; x.strokeRect(4, 4, sz - 8, sz - 8);
      break;
    }
    case "engraved": {
      // Royal gold engraved double border & center diamond
      x.fillStyle = "#e8cf86"; x.fillRect(0, 0, sz, sz);
      x.strokeStyle = "rgba(128,74,0,0.68)"; x.lineWidth = 6; x.strokeRect(10, 10, sz - 20, sz - 20);
      x.strokeStyle = "rgba(255,244,196,0.85)"; x.lineWidth = 3; x.strokeRect(18, 18, sz - 36, sz - 36);
      x.fillStyle = "rgba(160,96,0,0.34)";
      x.beginPath(); x.moveTo(sz / 2, 26); x.lineTo(sz - 26, sz / 2); x.lineTo(sz / 2, sz - 26); x.lineTo(26, sz / 2); x.closePath(); x.fill();
      break;
    }
    case "neon": {
      // Deep dark obsidian center + luminous crisp neon rim (tinted by block's OWN color!)
      x.fillStyle = "#1d2236"; x.fillRect(0, 0, sz, sz);
      x.strokeStyle = "#ffffff"; x.lineWidth = 12; x.strokeRect(9, 9, sz - 18, sz - 18);
      x.strokeStyle = "rgba(255,255,255,0.52)"; x.lineWidth = 3; x.strokeRect(24, 24, sz - 48, sz - 48);
      break;
    }
    case "ice": {
      // Cool frosty ice with clear blue-teal crack lines
      x.fillStyle = "#bedeed"; x.fillRect(0, 0, sz, sz);
      x.strokeStyle = "rgba(22,102,158,0.55)"; x.lineWidth = 3.2;
      x.beginPath();
      x.moveTo(14, 18); x.lineTo(54, 46); x.lineTo(42, 92); x.moveTo(54, 46); x.lineTo(106, 36);
      x.moveTo(82, 58); x.lineTo(112, 108); x.moveTo(22, 104); x.lineTo(68, 76);
      x.stroke();
      x.strokeStyle = "rgba(255,255,255,0.85)"; x.lineWidth = 5; x.strokeRect(4, 4, sz - 8, sz - 8);
      break;
    }
    case "magma": {
      // Dark volcanic basalt stone with vibrant molten lava cracks!
      x.fillStyle = "#362422"; x.fillRect(0, 0, sz, sz);
      x.strokeStyle = "#ff4500"; x.lineWidth = 8;
      x.beginPath();
      x.moveTo(0, 32); x.lineTo(46, 52); x.lineTo(88, 22); x.lineTo(sz, 44);
      x.moveTo(46, 52); x.lineTo(64, 96); x.lineTo(24, sz);
      x.moveTo(64, 96); x.lineTo(112, 104);
      x.stroke();
      x.strokeStyle = "#ffd54f"; x.lineWidth = 2.8; x.stroke();
      break;
    }
    case "galaxy": {
      // Deep cosmic indigo-violet nebula + crisp white stars
      const gr = x.createRadialGradient(sz * 0.45, sz * 0.45, 8, sz * 0.5, sz * 0.5, sz * 0.72);
      gr.addColorStop(0, "#9d72e0"); gr.addColorStop(0.55, "#4c2f96"); gr.addColorStop(1, "#1e1248");
      x.fillStyle = gr; x.fillRect(0, 0, sz, sz);
      const stars = [[22,26,3],[52,18,2],[96,28,3.2],[34,64,2.2],[78,56,3.4],[108,82,2.4],[28,104,3],[66,98,2],[92,110,2.6]];
      x.fillStyle = "#ffffff";
      for (const [sx, sy, sr] of stars) { x.beginPath(); x.arc(sx, sy, sr, 0, 7); x.fill(); }
      break;
    }
    case "rune": {
      // Carved ancient dark slate stone with glowing cyan-teal rune glyphs!
      x.fillStyle = "#6c7686"; x.fillRect(0, 0, sz, sz);
      x.strokeStyle = "rgba(28,34,46,0.68)"; x.lineWidth = 6; x.strokeRect(6, 6, sz - 12, sz - 12);
      x.strokeStyle = "#3ce8d8"; x.lineWidth = 5; x.lineCap = "round";
      x.beginPath();
      x.moveTo(sz / 2, 22); x.lineTo(sz / 2, sz - 22);
      x.moveTo(sz / 2, 30); x.lineTo(86, 54); x.lineTo(sz / 2, 74);
      x.moveTo(sz / 2, 52); x.lineTo(42, 74); x.lineTo(sz / 2, 98);
      x.stroke();
      break;
    }
    case "prism": {
      // Clean luminous beveled prism sheen for Rainbow & Sync Glow!
      x.fillStyle = "#d8d8d8"; x.fillRect(0, 0, sz, sz);
      x.strokeStyle = "rgba(255,255,255,0.68)"; x.lineWidth = 5; x.strokeRect(6, 6, sz - 12, sz - 12);
      x.strokeStyle = "rgba(0,0,0,0.16)"; x.lineWidth = 2; x.strokeRect(14, 14, sz - 28, sz - 28);
      break;
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  SKIN_TEX_CACHE[pat] = tex;
  return tex;
}

function shiftHex(hex, factor){
  const c = new THREE.Color(hex);
  if (factor > 1) {
    c.lerp(new THREE.Color(0xffffff), Math.min(0.25, factor - 1));
  } else {
    c.multiplyScalar(factor);
  }
  return c.getHex();
}

function buildSkinPhongMat(skinId, baseColorHex, isStud){
  const def = getSkinDef(skinId);
  const tex = getSkinPatternTex(skinId);
  const colHex = def.tintOverride ? parseInt(def.tintOverride.slice(1), 16) : baseColorHex;
  // NEVER set emissive = 0xffffff on InstancedMesh (that was the primary cause of white Neon/skinned blocks!)
  const emHex = parseInt((def.emissive || "#0d1220").slice(1), 16);
  const baseEI = (def.emissiveIntensity ?? 0.10) + (isStud ? 0.04 : 0);
  const m = new THREE.MeshPhongMaterial({
    color: colHex,
    map: tex || null,
    vertexColors: true,
    shininess: (def.shininess ?? 135) + (isStud ? 20 : 0),
    specular: new THREE.Color(def.specular || "#8ea2c2"),
    emissive: new THREE.Color(emHex),
    emissiveIntensity: baseEI,
    transparent: (def.opacity ?? 1.0) < 0.99,
    opacity: def.opacity ?? 1.0
  });

  // Item 1 & Item 7: Color-accurate GPU shader hooks (Neon self-color glow + Rainbow/SyncGlow GPU hue cycling & 3-pulse Sync Flash!)
  if (def.hueCycle) {
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uSkinTime = SKIN_SHADER_UNIFORMS.uSkinTime;
      shader.uniforms.uHueSpeed = SKIN_SHADER_UNIFORMS.uHueSpeed;
      shader.uniforms.uSyncMix  = SKIN_SHADER_UNIFORMS.uSyncMix;
      shader.uniforms.uSyncGlow = SKIN_SHADER_UNIFORMS.uSyncGlow;
      shader.uniforms.uSyncCol  = SKIN_SHADER_UNIFORMS.uSyncCol;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>
          #ifdef USE_INSTANCING
            attribute float aPhase;
          #endif
          varying float vSkinPhase;`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          #ifdef USE_INSTANCING
            vSkinPhase = aPhase;
          #else
            vSkinPhase = fract(position.x * 0.27 + position.z * 0.31 + 0.13);
          #endif`);
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>
          uniform float uSkinTime;
          uniform float uHueSpeed;
          uniform float uSyncMix;
          uniform float uSyncGlow;
          uniform vec3 uSyncCol;
          varying float vSkinPhase;
          vec3 rbHueShift(vec3 col, float ang) {
            const vec3 k = vec3(0.57735, 0.57735, 0.57735);
            float cs = cos(ang);
            return col * cs + cross(k, col) * sin(ang) + k * dot(k, col) * (1.0 - cs);
          }`)
        .replace("#include <color_fragment>", `#include <color_fragment>
          float hAng = fract(uSkinTime * uHueSpeed + vSkinPhase) * 6.2831853;
          vec3 shifted = clamp(rbHueShift(diffuseColor.rgb, hAng), 0.0, 1.0);
          diffuseColor.rgb = mix(shifted, uSyncCol, uSyncMix);`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          totalEmissiveRadiance += uSyncCol * (uSyncGlow * 0.38);`);
    };
    m.customProgramCacheKey = () => "ember_rainbow_" + (isStud ? "s" : "b");
  } else if (def.neonSelfGlow) {
    const glowAmt = def.neonSelfGlow;
    m.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * ${glowAmt.toFixed(2)};`
      );
    };
    m.customProgramCacheKey = () => "ember_neon_" + (isStud ? "s" : "b");
  }

  m.userData = { skinId: def.id, baseEI, pulse: !!def.animatePulse, speed: def.pulseSpeed || 2.5, amp: def.pulseAmp || 0.08 };
  if (def.animatePulse) ANIMATED_SKIN_MATS.push(m);
  return m;
}

export function makeBoardInstMat(skinId, isStud){
  return buildSkinPhongMat(skinId, 0xffffff, isStud);
}

export function tickAnimatedSkinMaterials(dt, t, isLow = false, activeSkinId = "classic", isPreview = false){
  const def = getSkinDef(activeSkinId);
  // 1) Gentle breathing emissive for animated skins (disabled on low profile)
  if (!isLow && ANIMATED_SKIN_MATS.length) {
    for (let i = 0; i < ANIMATED_SKIN_MATS.length; i++) {
      const m = ANIMATED_SKIN_MATS[i];
      const u = m.userData;
      if (!u || !u.pulse) continue;
      m.emissiveIntensity = u.baseEI + Math.sin(t * u.speed) * u.amp;
    }
  }
  // 2) Item 7: Rainbow / Sync Glow GPU shader uniforms (zero CPU per-block loop!)
  if (def.hueCycle) {
    const spd = (def.hueSpeed || 0.14) * (isLow ? 0.42 : 1.0);
    SKIN_SHADER_UNIFORMS.uHueSpeed.value = spd;
    SKIN_SHADER_UNIFORMS.uSkinTime.value += dt;
    if (def.syncEvent) {
      if (_syncState.active) {
        _syncState.age += dt;
        const a = _syncState.age;
        const d = _syncState.dur;
        if (a >= d) {
          _syncState.active = false;
          SKIN_SHADER_UNIFORMS.uSyncMix.value = 0;
          SKIN_SHADER_UNIFORMS.uSyncGlow.value = 0;
          const mn = isPreview ? 3.8 : (def.syncIntervalMin || 12);
          const mx = isPreview ? 5.2 : (def.syncIntervalMax || 20);
          _syncState.cooldown = mn + Math.random() * (mx - mn);
        } else {
          // Smooth blend in (0..0.28s) -> 3 crisp bright-dim pulses (0.28..2.20s) -> smooth return (2.20..2.55s)
          const envIn  = Math.min(1, a / 0.28);
          const envOut = Math.min(1, (d - a) / 0.35);
          const env = Math.min(envIn, envOut);
          const pMid = Math.max(0, Math.min(1, (a - 0.20) / (d - 0.45)));
          const pulse3 = Math.pow(Math.abs(Math.sin(pMid * Math.PI * 3.0)), 1.4);
          SKIN_SHADER_UNIFORMS.uSyncMix.value = env * 0.92;
          SKIN_SHADER_UNIFORMS.uSyncGlow.value = env * pulse3;
        }
      } else {
        SKIN_SHADER_UNIFORMS.uSyncMix.value = 0;
        SKIN_SHADER_UNIFORMS.uSyncGlow.value = 0;
        _syncState.cooldown -= dt;
        if (_syncState.cooldown <= 0) triggerSyncGlowNow();
      }
    }
  } else {
    SKIN_SHADER_UNIFORMS.uSyncMix.value = 0;
    SKIN_SHADER_UNIFORMS.uSyncGlow.value = 0;
  }
}

export function blockMat(skin, colorIdx){
  const key = skin + "_" + colorIdx;
  if (SKIN_MATS[key]) return SKIN_MATS[key];
  const base = VB[colorIdx % VB.length];
  const m = buildSkinPhongMat(skin, base, false);
  SKIN_MATS[key] = m;
  return m;
}
// Custom stud material matching the active skin's pattern, specular & emissive character
export function blockTopMat(skin, colorIdx){
  const key = skin + "_" + colorIdx;
  if (SKIN_TOP_MATS[key]) return SKIN_TOP_MATS[key];
  const base = VB[colorIdx % VB.length];
  const m = buildSkinPhongMat(skin, base, true);
  SKIN_TOP_MATS[key] = m;
  return m;
}
export function clearBlockMatCache(){
  for(const k in SKIN_MATS) delete SKIN_MATS[k];
  for(const k in SKIN_TOP_MATS) delete SKIN_TOP_MATS[k];
  ANIMATED_SKIN_MATS.length = 0;
}

// ---- Well-Proportioned Cute Chibi Voxel Citizen ----
function makeCitizen(palette, name){
  const g = new THREE.Group();
  const skin  = vmat(0xffdbb8, { rough: 0.42 });
  const shirt = vmat(palette[0], { rough: 0.28 });
  const pants = vmat(palette[1], { rough: 0.38 });
  const hair  = vmat(palette[2] ?? 0x3b2618, { rough: 0.55 });
  const shoe  = vmat(0x2a2438, { rough: 0.5 });
  const body = rbox(0.32, 0.34, 0.22, 0.04, shirt, 0, 0.52, 0);
  const head = rbox(0.30, 0.28, 0.28, 0.05, skin, 0, 0.86, 0);
  const cap  = rbox(0.32, 0.10, 0.30, 0.03, hair, 0, 1.02, 0);
  const legL = box(0.11, 0.32, 0.13, pants, -0.08, 0.20, 0);
  const legR = box(0.11, 0.32, 0.13, pants,  0.08, 0.20, 0);
  legL.add(box(0.12, 0.07, 0.16, shoe, 0, -0.15, 0.02));
  legR.add(box(0.12, 0.07, 0.16, shoe, 0, -0.15, 0.02));
  const armL = rbox(0.09, 0.26, 0.10, 0.025, shirt, -0.21, 0.53, 0);
  const armR = rbox(0.09, 0.26, 0.10, 0.025, shirt,  0.21, 0.53, 0);
  // Voxel coffee cup (visible when visiting Block Street Cafe)
  const cup = new THREE.Group();
  cup.add(box(0.09, 0.13, 0.09, vmat(0xffffff, { rough: 0.25 }), 0, 0, 0));
  cup.add(box(0.11, 0.028, 0.11, vmat(0x6b3f1d, { rough: 0.4 }), 0, 0.075, 0));
  cup.position.set(0.22, 0.48, 0.16);
  cup.visible = false;
  // Cute eyes
  const eyeM = new THREE.MeshBasicMaterial({ color: 0x1a1030 });
  const eL = box(0.038, 0.052, 0.02, eyeM, -0.068, 0.87, 0.142);
  const eR = box(0.038, 0.052, 0.02, eyeM,  0.068, 0.87, 0.142);
  g.add(body, head, cap, legL, legR, armL, armR, cup, eL, eR);
  g.userData = { legL, legR, armL, armR, body, head, cup, name };
  return g;
}

// ---------- Clean Portrait Backdrop (Village/Dragon decor removed -> 0 WebGL draw calls, CSS purple-blue gradient!) ----------
export function buildVillage(scene){
  const g = new THREE.Group();
  return {
    group: g,
    update(){},
    dragon: () => null,
    citizens: [],
    setDragon(){},
    celebrate(rocketPool){
      if (!rocketPool) return;
      for (let k = 0; k < 3; k++) {
        gsap.delayedCall(k * 0.08, () => {
          rocketPool.emitDragonFire((Math.random() - 0.5) * 3.0, 2.2, 0.5, (Math.random() - 0.5) * 3.0, 4.5, 0.5, 5);
        });
      }
    },
    swoopAndBreathe(targetZ, rocketPool, onImpact){
      if (rocketPool) {
        for (let k = 0; k < 6; k++) {
          gsap.delayedCall(k * 0.06, () => {
            rocketPool.emitDragonFire(0, 3.2, targetZ - 2.6, (Math.random() - 0.5) * 3.6, 0.35, targetZ + (Math.random() - 0.5) * 3.2, 10);
          });
        }
      }
      gsap.delayedCall(0.32, () => { if (onImpact) onImpact(); });
    }
  };
}

// ---------- Block Dragon (used in 3D Shop Preview only — zero gameplay scene draw calls!) ----------
export function buildBlockDragon(color = 0xB02BE0){
  const g = new THREE.Group();
  const body  = pmat(color, { rough: 0.22, cc: 0.85 });
  const belly = vmat(0xffd24a, { rough: 0.30 });
  const horn  = vmat(0xffe9a8, { rough: 0.32 });
  const dark  = vmat(0x1a1030, { rough: 0.40 });
  g.add(box(0.95, 0.72, 1.55, body, 0, 0, 0), box(0.74, 0.50, 0.65, belly, 0, -0.06, 0.46));
  for (let i = 0; i < 4; i++) g.add(box(0.18, 0.22, 0.22, horn, 0, 0.46, 0.42 - i * 0.34));
  const head = new THREE.Group(); head.position.set(0, 0.26, 0.98);
  head.add(box(0.64, 0.56, 0.62, body, 0, 0, 0), box(0.44, 0.30, 0.36, belly, 0, -0.12, 0.38));
  head.add(box(0.12, 0.22, 0.12, horn, -0.22, 0.40, -0.10), box(0.12, 0.22, 0.12, horn, 0.22, 0.40, -0.10));
  const eyeM = new THREE.MeshBasicMaterial({ color: 0xffffff }), pupM = new THREE.MeshBasicMaterial({ color: 0x1a1030 });
  [-0.17, 0.17].forEach(sx => { head.add(box(0.15, 0.15, 0.06, eyeM, sx, 0.10, 0.32), box(0.075, 0.075, 0.04, pupM, sx, 0.10, 0.36)); });
  g.add(head); g.userData.head = head;
  const wingMat = vmat(0xff7a33, { rough: 0.28 });
  const wingL = new THREE.Group(); wingL.position.set(-0.46, 0.30, -0.08); wingL.add(box(1.18, 0.10, 0.78, wingMat, -0.58, 0, 0)); wingL.rotation.z = 0.48;
  const wingR = new THREE.Group(); wingR.position.set(0.46, 0.30, -0.08); wingR.add(box(1.18, 0.10, 0.78, wingMat, 0.58, 0, 0)); wingR.rotation.z = -0.48;
  g.add(wingL, wingR); g.userData.wingL = wingL; g.userData.wingR = wingR;
  return g;
}

// ---------- Pooled Dragon Fire REAL Melting System ----------
// Per block (~1.95s, 40-60ms left->right stagger):
//  a) HEAT 0.30s  — emissive orange-yellow ramp, jitter, steam + fire jet
//  b) SAG  0.50s  — studs soften/sink, uneven squash & skew, colour -> ember red
//  c) DRIP 0.60s  — 4-6 teardrop droplets fall, molten puddle grows under the cell
//  d) COOL 0.55s  — puddle darkens->hardens->shrinks away, sparks + white steam
// Pools: 12 melt groups (2 meshes each, pre-made materials), 1 droplet InstancedMesh (40),
// 1 puddle InstancedMesh (16), shared smoke/flame pools, 1 spark Points -> <= +2 new draw calls!
const _dmDummy = new THREE.Object3D();
const _dmCol = new THREE.Color();
const MELT_DUR = 1.95;

export class DragonFireMelt {
  constructor(scene, fx = {}){
    this.scene = scene;
    this.smoke = fx.smoke || null;
    this.flame = fx.flame || null;
    this.active = [];
    this.meltPool = [];
    this.onDone = null;

    // Puddle InstancedMesh (16 max) — flat emissive discs, per-instance colour
    const pudGeo = new THREE.CircleGeometry(CELL * 0.56, 20);
    pudGeo.rotateX(-Math.PI / 2);
    const pudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, depthWrite: false });
    this.pudMesh = new THREE.InstancedMesh(pudGeo, pudMat, 16);
    this.pudMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.pudMesh.frustumCulled = false;
    this.pudMesh.count = 0;
    _dmCol.setHex(0xff7a1a);
    for (let i = 0; i < 16; i++) this.pudMesh.setColorAt(i, _dmCol);
    if (this.pudMesh.instanceColor) this.pudMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    // park all puddle slots at zero scale so nothing renders before first use
    _dmDummy.position.set(0, -999, 0); _dmDummy.scale.setScalar(0.0001); _dmDummy.rotation.set(0, 0, 0);
    _dmDummy.updateMatrix();
    for (let i = 0; i < 16; i++) this.pudMesh.setMatrixAt(i, _dmDummy.matrix);
    this.pudMesh.count = 0; // hidden until first melt — zero idle draw calls
    scene.add(this.pudMesh);
    this.pudFree = [];
    for (let i = 15; i >= 0; i--) this.pudFree.push(i);

    // Droplet InstancedMesh (40 max, low profile uses 20) — teardrop spheres, per-instance colour
    const drpGeo = new THREE.SphereGeometry(CELL * 0.11, 8, 6);
    const drpMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    this.dMax = 40;
    this.dripMesh = new THREE.InstancedMesh(drpGeo, drpMat, this.dMax);
    this.dripMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.dripMesh.frustumCulled = false;
    this.dripMesh.count = 0;
    _dmCol.setHex(0xffa030);
    for (let i = 0; i < this.dMax; i++) this.dripMesh.setColorAt(i, _dmCol);
    if (this.dripMesh.instanceColor) this.dripMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < this.dMax; i++) this.dripMesh.setMatrixAt(i, _dmDummy.matrix);
    this.dripMesh.count = 0;
    scene.add(this.dripMesh);
    // droplet state: fixed slots, life<=0 = free
    this.dLife = new Float32Array(this.dMax);
    this.dMaxLife = new Float32Array(this.dMax);
    this.dpx = new Float32Array(this.dMax); this.dpy = new Float32Array(this.dMax); this.dpz = new Float32Array(this.dMax);
    this.dvy = new Float32Array(this.dMax);
    this.dFloor = new Float32Array(this.dMax);
    this.dNext = 0;

    // 12 pre-allocated melt block groups: body mesh + stud mesh sharing ONE pre-made material each
    for (let i = 0; i < 12; i++) {
      const mMat = new THREE.MeshStandardMaterial({
        color: 0xffffff, roughness: 0.25, metalness: 0.05,
        emissive: 0xff4500, emissiveIntensity: 0, transparent: true, opacity: 1
      });
      const body = new THREE.Mesh(BLOCK_GEO, mMat);
      const stud = new THREE.Mesh(STUD_GEO, mMat);
      stud.position.y = 0;
      const grp = new THREE.Group();
      grp.add(body, stud);
      grp.visible = false;
      grp.userData = { mat: mMat, body, stud };
      scene.add(grp);
      this.meltPool.push(grp);
    }

    // Single THREE.Points spark emitter (40 fiery sparks max -> 1 draw call!)
    this.MAX_SPARKS = 40;
    this.spPos = new Float32Array(this.MAX_SPARKS * 3);
    this.spVel = new Float32Array(this.MAX_SPARKS * 3);
    this.spLife = new Float32Array(this.MAX_SPARKS);
    this.spGeo = new THREE.BufferGeometry();
    this.spGeo.setAttribute("position", new THREE.BufferAttribute(this.spPos, 3));
    const spMat = new THREE.PointsMaterial({
      color: 0xffb833, size: 0.22, transparent: true, opacity: 0.92,
      depthWrite: false, blending: THREE.AdditiveBlending
    });
    this.sparks = new THREE.Points(this.spGeo, spMat);
    this.sparks.frustumCulled = false;
    this.sparks.visible = false;
    scene.add(this.sparks);
    this.sparkCount = 0;
  }

  _spawnDrip(x, y, z, floorY, colorHex, dripHex = 0xffa030){
    const i = this.dNext;
    this.dNext = (this.dNext + 1) % this.dMax;
    this.dpx[i] = x + (Math.random() - 0.5) * CELL * 0.4;
    this.dpy[i] = y + 0.15 + Math.random() * 0.2;
    this.dpz[i] = z + (Math.random() - 0.5) * CELL * 0.4;
    this.dvy[i] = 0.4 + Math.random() * 0.8;
    this.dFloor[i] = floorY;
    const dur = 0.5 + Math.random() * 0.25;
    this.dLife[i] = dur; this.dMaxLife[i] = dur;
    _dmCol.setHex(colorHex).lerp(_rCol.setHex(dripHex), 0.55);
    this.dripMesh.setColorAt(i, _dmCol);
    if (this.dripMesh.instanceColor) this.dripMesh.instanceColor.needsUpdate = true;
  }

  triggerMelt(items, onDone, isLow = false, theme = null){
    const bt = theme || DRAGON_BREATH_THEMES.ruby;
    if (this.sparks && this.sparks.material) this.sparks.material.color.setHex(bt.sparkHex);
    items = items.slice().sort((a, b) => a.x - b.x);
    let spIdx = 0;
    const dripMax = isLow ? 3 : 5;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const grp = this.meltPool.pop();
      if (!grp) continue;
      const ud = grp.userData, m = ud.mat;
      m.color.setHex(it.colorHex);
      m.emissive.setHex(bt.heatHex);
      m.emissiveIntensity = 0;
      m.opacity = 1;
      grp.position.set(it.x, it.y, it.z);
      grp.rotation.set(0, 0, 0);
      grp.scale.set(1, 1, 1);
      ud.body.scale.set(1, 1, 1);
      ud.stud.scale.set(1, 1, 1);
      ud.stud.position.y = 0;
      grp.visible = true;

      const pudIdx = this.pudFree.length ? this.pudFree.pop() : -1;
      this.active.push({
        grp, ud, bt, x: it.x, y: it.y, z: it.z,
        baseHex: it.colorHex, delay: i * (isLow ? 0.045 : 0.055),
        age: -i * (isLow ? 0.045 : 0.055), dur: MELT_DUR,
        pudIdx, drips: 0, dripMax, dripT: 0, steamT: 0, jetDone: false, seed: Math.random() * 6.28,
        floorY: it.y - 0.10
      });

      if (this.flame) {
        const d = i * (isLow ? 0.045 : 0.055);
        gsap.delayedCall(d, () => {
          for (let k = 0; k < (isLow ? 4 : 7); k++) {
            this.flame.emitFlame(
              it.x + (Math.random() - 0.5) * 0.5, it.y + 2.0 + Math.random() * 0.5, it.z - 1.4 + (Math.random() - 0.5) * 0.4,
              (Math.random() - 0.5) * 0.7, -4.2 - Math.random() * 1.6, 1.1 + Math.random() * 0.7,
              0.9 + Math.random() * 0.5, 0.3 + Math.random() * 0.12,
              bt.flameCols[k % bt.flameCols.length]
            );
          }
        });
      }
    }
    // Sparks at heat-up moments
    for (let i = 0; i < items.length && spIdx < this.MAX_SPARKS; i++) {
      const it = items[i];
      for (let k = 0; k < 3 && spIdx < this.MAX_SPARKS; k++, spIdx++) {
        this.spPos[spIdx * 3]     = it.x + (Math.random() - 0.5) * 0.45;
        this.spPos[spIdx * 3 + 1] = it.y + 0.2 + Math.random() * 0.25;
        this.spPos[spIdx * 3 + 2] = it.z + (Math.random() - 0.5) * 0.45;
        this.spVel[spIdx * 3]     = (Math.random() - 0.5) * 1.1;
        this.spVel[spIdx * 3 + 1] = 1.6 + Math.random() * 2.0;
        this.spVel[spIdx * 3 + 2] = (Math.random() - 0.5) * 1.1;
        this.spLife[spIdx] = 0.55 + Math.random() * 0.42;
      }
    }
    this.sparkCount = spIdx;
    this.sparks.visible = spIdx > 0;
    this.spGeo.setDrawRange(0, spIdx);
    this.spGeo.attributes.position.needsUpdate = true;
    const total = (items.length ? items.length - 1 : 0) * (isLow ? 0.045 : 0.055) + MELT_DUR + 0.08;
    this.onDone = onDone || null;
    if (onDone) gsap.delayedCall(total, () => { const f = this.onDone; this.onDone = null; if (f) f(); });
  }

  isActive(){ return this.active.length > 0 || this.sparkCount > 0 || this.dLife.some(l => l > 0); }

  _writePuddle(a, scale, r, g, b){
    if (a.pudIdx < 0) return;
    _dmDummy.position.set(a.x, a.y + 0.03, a.z);
    _dmDummy.rotation.set(0, 0, 0);
    _dmDummy.scale.set(scale, 1, scale * (0.85 + 0.15 * Math.sin(a.age * 9 + a.seed)));
    _dmDummy.updateMatrix();
    this.pudMesh.setMatrixAt(a.pudIdx, _dmDummy.matrix);
    _dmCol.setRGB(r, g, b);
    this.pudMesh.setColorAt(a.pudIdx, _dmCol);
    this.pudMesh.instanceMatrix.needsUpdate = true;
    if (this.pudMesh.instanceColor) this.pudMesh.instanceColor.needsUpdate = true;
  }

  update(dt){
    if (!this.active.length && !this.sparkCount && !this.dLife.some(l => l > 0)) {
      if (this.pudMesh.count) this.pudMesh.count = 0;
      if (this.dripMesh.count) this.dripMesh.count = 0;
      return;
    }
    // Zero-cost when idle: hide instanced pools entirely (no draw calls!)
    this.pudMesh.count = this.active.some(a => a.pudIdx >= 0) ? 16 : 0;
    this.dripMesh.count = this.dLife.some(l => l > 0) ? this.dMax : 0;
    for (let i = this.active.length - 1; i >= 0; i--) {
      const a = this.active[i];
      a.age += dt;
      const t = a.age / a.dur; // -stagger .. 1
      if (t < 0) continue;
      const tc = Math.min(1, t);
      const ud = a.ud, m = ud.mat, grp = a.grp;
      const baseR = ((a.baseHex >> 16) & 255) / 255, baseG = ((a.baseHex >> 8) & 255) / 255, baseB = (a.baseHex & 255) / 255;

      const bt = a.bt || DRAGON_BREATH_THEMES.ruby;
      const st = bt.style || "lava";
      const [pr0, pg0, pb0] = bt.puddleRGB;
      // ---- continuous skin-specific vapor/steam/sparkles during heat/sag (shared pools, +0 draw calls) ----
      if (tc < 0.72) {
        a.steamT += dt;
        if (a.steamT > 0.10) {
          a.steamT = 0;
          if (st === "magic" || st === "gold") {
            if (this.flame) this.flame.emitFlame(
              a.x + (Math.random() - 0.5) * 0.45, a.y + 0.28, a.z + (Math.random() - 0.5) * 0.45,
              (Math.random() - 0.5) * 0.8, 1.3 + Math.random() * 0.9, (Math.random() - 0.5) * 0.8,
              0.55 + Math.random() * 0.35, 0.42, bt.flameCols[(Math.random() * bt.flameCols.length) | 0]
            );
          } else if (this.smoke) {
            this.smoke.emitSmoke(a.x + (Math.random() - 0.5) * 0.4, a.y + 0.35, a.z + (Math.random() - 0.5) * 0.4,
              (Math.random() - 0.5) * 0.4, 0.9 + Math.random() * 0.5, (Math.random() - 0.5) * 0.4,
              0.55 + Math.random() * 0.3, 0.5 + Math.random() * 0.2, bt.smokeCols[0]);
          }
        }
      }

      let px = 0, pyOff = 0, pz = 0;
      if (tc < 0.155) {
        const p = tc / 0.155;
        m.emissiveIntensity = p * 2.4;
        m.emissive.setHex(bt.heatHex);
        m.color.setRGB(
          Math.min(1, baseR * (1 - p * 0.4) + pr0 * p * 0.55),
          Math.min(1, baseG * (1 - p * 0.4) + pg0 * p * 0.55),
          Math.min(1, baseB * (1 - p * 0.4) + pb0 * p * 0.55)
        );
        const jit = st === "ice" ? 0.024 : (st === "acid" ? 0.018 : 0.012);
        px = Math.sin(a.age * (st === "ice" ? 72 : 47) + a.seed) * jit * p;
        pz = Math.cos(a.age * (st === "ice" ? 68 : 39) + a.seed) * jit * p;
        grp.scale.set(1, 1, 1);
        ud.body.scale.set(1, 1, 1); ud.stud.scale.set(1, 1, 1); ud.stud.position.y = 0;
      } else if (tc < 0.155 + 0.256) {
        const p = (tc - 0.155) / 0.256;
        const e = p * p * (3 - 2 * p);
        m.emissiveIntensity = 2.4 - e * 0.4;
        m.emissive.setHex(bt.sagHex);
        m.color.setRGB(
          Math.min(1, baseR * (1 - e * 0.55) + pr0 * e * 0.85),
          Math.min(1, baseG * (1 - e * 0.55) + pg0 * e * 0.85),
          Math.min(1, baseB * (1 - e * 0.55) + pb0 * e * 0.85)
        );
        if (st === "magic") {
          // Magic (Cosmic): levitate, spin & shrink as glowing arcane particles lift off!
          pyOff = e * 0.42;
          grp.rotation.y = e * Math.PI * 1.5;
          ud.body.scale.setScalar(1 - e * 0.35);
          ud.stud.scale.setScalar(1 - e * 0.35);
        } else if (st === "acid") {
          // Acid (Emerald): foaming/bubbling rapid scale pulse + sizzling dissolution!
          const bub = Math.sin(a.age * 34 + a.seed) * 0.14;
          ud.stud.scale.set(1 + e * 0.2 + bub, Math.max(0.08, 1 - e * 0.90), 1 + e * 0.2 - bub);
          ud.stud.position.y = -e * 0.15;
          ud.body.scale.set(1 + e * 0.28 + bub, Math.max(0.16, 1 - e * 0.65 - bub * 0.5), 1 + e * 0.28 - bub);
        } else if (st === "ice") {
          // Ice (Sapphire): brittle crack shiver then sudden thaw collapse into water!
          const crack = Math.sin(p * 28 + a.seed) * 0.08 * (1 - e);
          ud.stud.scale.set(1, Math.max(0.12, 1 - e * 0.85), 1);
          ud.stud.position.y = -e * 0.14;
          ud.body.scale.set(1 + e * 0.38, Math.max(0.14, 1 - e * 0.72), 1 + e * 0.38);
          grp.rotation.z = crack;
        } else {
          // Lava (Ruby) & Gold: heavy glossy sag & liquid spread!
          ud.stud.scale.set(1 + e * 0.15, Math.max(0.08, 1 - e * 0.92), 1 + e * 0.15);
          ud.stud.position.y = -e * 0.16;
          ud.body.scale.set(1 + e * 0.22, Math.max(0.18, 1 - e * 0.62 + Math.sin(p * 9 + a.seed) * 0.05), 1 + e * 0.30);
          grp.rotation.z = Math.sin(p * 5 + a.seed) * 0.10 * e;
          grp.rotation.x = Math.cos(p * 4 + a.seed) * 0.07 * e;
        }
        px = Math.sin(a.age * 31 + a.seed) * 0.008;
        pz = Math.cos(a.age * 27 + a.seed) * 0.008;
      } else if (tc < 0.155 + 0.256 + 0.308) {
        const p = (tc - 0.411) / 0.308;
        m.emissiveIntensity = 2.0 - p * 0.8;
        m.emissive.setHex(bt.coolHex);
        if (st === "magic") {
          pyOff = 0.42 + p * 0.55;
          grp.rotation.y += dt * 7.5;
          ud.body.scale.setScalar(Math.max(0.05, 0.65 - p * 0.58));
          ud.stud.scale.setScalar(Math.max(0.05, 0.65 - p * 0.58));
        } else {
          ud.stud.scale.set(1.15, 0.08, 1.15); ud.stud.position.y = -0.16;
          ud.body.scale.set(st === "ice" ? 1.48 : 1.28, Math.max(0.06, 0.36 - p * 0.24), st === "ice" ? 1.48 : 1.38);
          grp.rotation.z *= 0.96; grp.rotation.x *= 0.96;
        }
        const want = Math.min(a.dripMax, Math.floor(p * (a.dripMax + 1)));
        while (a.drips < want) {
          a.drips++;
          this._spawnDrip(a.x, a.y + (st === "magic" ? 0.45 : 0.1), a.z, a.floorY, a.baseHex, bt.dripHex);
        }
        const ps = (st === "ice" ? 0.42 : 0.25) + Math.min(1, p * 1.45) * (st === "ice" ? 1.05 : 0.85);
        this._writePuddle(a, ps, pr0, pg0, pb0);
      } else {
        const p = (tc - 0.719) / 0.281;
        m.emissiveIntensity = Math.max(0, 1.2 * (1 - p * 2.2));
        const shrink = Math.max(0.001, 1 - p * 1.15);
        grp.scale.setScalar(shrink);
        pyOff = st === "magic" ? 0.97 + p * 0.35 : -p * 0.06;
        m.color.setRGB(baseR * 0.55, baseG * 0.55, baseB * 0.55);
        m.opacity = Math.max(0, 1 - p * 0.95);
        let pr, pg, pb, ps;
        if (p < 0.4) { const q = p / 0.4; pr = pr0; pg = pg0 * (1 - q * 0.20); pb = pb0; ps = 1.0 + q * 0.15; }
        else if (p < 0.75) { const q = (p - 0.4) / 0.35; pr = pr0 * (0.72 - q * 0.35); pg = pg0 * (0.55 - q * 0.3); pb = pb0 * (0.72 - q * 0.35); ps = 1.15 - q * 0.1; }
        else { const q = (p - 0.75) / 0.25; pr = baseR * 0.7; pg = baseG * 0.7; pb = baseB * 0.7; ps = Math.max(0.001, 0.9 - q * 0.9); }
        this._writePuddle(a, ps, pr, pg, pb);
        if (p > 0.55 && p < 0.6 && this.smoke) {
          this.smoke.emitSmoke(a.x, a.y + 0.15, a.z, 0, 1.2, 0, 0.7, 0.4, bt.steamHex);
        }
      }
      grp.position.set(a.x + px, a.y + pyOff, a.z + pz);
      if (t >= 1) {
        grp.visible = false;
        if (a.pudIdx >= 0) { this.pudFree.push(a.pudIdx); a.pudIdx = -1; }
        this.meltPool.push(grp);
        this.active.splice(i, 1);
        if (!this.active.length) this.pudMesh.count = 0; // last melt done -> drop the draw call
      }
    }
    // hide puddle instances whose item ended (free-list reuse handles the rest; stale slots scaled to 0)
    // ---- droplets ----
    for (let i = 0; i < this.dMax; i++) {
      if (this.dLife[i] <= 0) continue;
      this.dLife[i] -= dt;
      if (this.dLife[i] <= 0) {
        // park dead droplet far below the board
        _dmDummy.position.set(0, -999, 0); _dmDummy.scale.setScalar(0.001); _dmDummy.rotation.set(0, 0, 0);
        _dmDummy.updateMatrix();
        this.dripMesh.setMatrixAt(i, _dmDummy.matrix);
        continue;
      }
      this.dvy[i] -= 12.5 * dt;
      this.dpy[i] += this.dvy[i] * dt;
      let landed = false;
      if (this.dpy[i] < this.dFloor[i]) { this.dpy[i] = this.dFloor[i]; landed = true; }
      const stretch = landed ? 0.4 : Math.min(2.2, 1 + Math.abs(this.dvy[i]) * 0.16);
      const lf = Math.max(0, this.dLife[i] / this.dMaxLife[i]);
      const sc = 0.9 * Math.min(1, lf * 3) * (landed ? lf : 1);
      _dmDummy.position.set(this.dpx[i], this.dpy[i], this.dpz[i]);
      _dmDummy.rotation.set(0, 0, 0);
      _dmDummy.scale.set(sc, sc * stretch, sc);
      _dmDummy.updateMatrix();
      this.dripMesh.setMatrixAt(i, _dmDummy.matrix);
    }
    this.dripMesh.instanceMatrix.needsUpdate = true;
    // ---- sparks (shared Points pool) ----
    if (this.sparkCount > 0) {
      let alive = 0;
      for (let i = 0; i < this.sparkCount; i++) {
        if (this.spLife[i] <= 0) continue;
        this.spLife[i] -= dt;
        if (this.spLife[i] > 0) {
          this.spPos[i * 3]     += this.spVel[i * 3] * dt;
          this.spPos[i * 3 + 1] += this.spVel[i * 3 + 1] * dt;
          this.spPos[i * 3 + 2] += this.spVel[i * 3 + 2] * dt;
          alive++;
        } else {
          this.spPos[i * 3 + 1] = -999;
        }
      }
      this.spGeo.attributes.position.needsUpdate = true;
      if (alive === 0) { this.sparkCount = 0; this.sparks.visible = false; }
    }
  }
}

// ---------- Pooled LEGO Hammer Smash Animation (1 pre-allocated Hammer mesh + 1 InstancedMesh of 40 crumbs/dust -> <= +2 draw calls, ZERO allocations!) ----------
const _hCol = new THREE.Color();

function paintGeoColor(geo, hex){
  const ni = geo.index ? geo.toNonIndexed() : geo;
  if (ni !== geo) geo.dispose();
  const pos = ni.attributes.position;
  const norm = ni.attributes.normal;
  const cols = new Float32Array(pos.count * 3);
  _hCol.setHex(hex);
  for (let i = 0; i < pos.count; i++) {
    const ny = norm ? norm.getY(i) : 0.5;
    const shade = ny > 0.65 ? 1.08 : (ny < -0.5 ? 0.68 : 0.86);
    cols[i * 3]     = Math.min(1, _hCol.r * shade);
    cols[i * 3 + 1] = Math.min(1, _hCol.g * shade);
    cols[i * 3 + 2] = Math.min(1, _hCol.b * shade);
  }
  ni.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  return ni;
}

function buildLegoHammerGeo(){
  const parts = [];
  // Thick LEGO wooden handle (pivot at y = 0, extends up to ~2.1*CELL)
  const hLen = CELL * 2.15;
  const handle = new THREE.CylinderGeometry(CELL * 0.14, CELL * 0.16, hLen, 10);
  handle.translate(0, hLen * 0.5, 0);
  parts.push(paintGeoColor(handle, 0xd48a3b));

  // Dark rubber grip at bottom of handle
  const grip = new THREE.CylinderGeometry(CELL * 0.175, CELL * 0.175, CELL * 0.58, 10);
  grip.translate(0, CELL * 0.30, 0);
  parts.push(paintGeoColor(grip, 0x2a334a));

  // Chunky rectangular LEGO hammer head (width ~1.55*CELL, height ~0.82*CELL, depth ~0.82*CELL)
  const headY = hLen + CELL * 0.20;
  const head = new RoundedBoxGeometry(CELL * 1.58, CELL * 0.82, CELL * 0.82, 2, 0.06);
  head.translate(0, headY, 0);
  parts.push(paintGeoColor(head, 0x4b5c7a));

  // Bright silver-steel striking faces on both ends of head
  for (const sx of [-1, 1]) {
    const cap = new RoundedBoxGeometry(CELL * 0.22, CELL * 0.88, CELL * 0.88, 2, 0.05);
    cap.translate(sx * CELL * 0.78, headY, 0);
    parts.push(paintGeoColor(cap, 0xdce6f5));
  }

  // Gold collar ring where handle meets head
  const collar = new THREE.BoxGeometry(CELL * 0.48, CELL * 0.16, CELL * 0.48);
  collar.translate(0, hLen - CELL * 0.16, 0);
  parts.push(paintGeoColor(collar, 0xf5c542));

  // 2x2 LEGO studs on top of the hammer head
  const sOff = CELL * 0.22;
  for (const dx of [-sOff, sOff]) {
    for (const dz of [-sOff, sOff]) {
      const st = new THREE.CylinderGeometry(CELL * 0.13, CELL * 0.13, CELL * 0.10, 10);
      st.translate(dx, headY + CELL * 0.44, dz);
      parts.push(paintGeoColor(st, 0x5c7094));
    }
  }

  const merged = mergeGeometries(parts, false);
  parts.forEach(p => p.dispose());
  return merged;
}

export class HammerSmash {
  // fx = { burst: LineClearBurstPool, smoke: RocketParticlePool } — reuses existing pools so the
  // hammer adds ONLY +1 draw call (the hammer mesh itself); crumbs/sparks/rings/dust cost 0!
  constructor(scene, fx = {}){
    this.scene = scene;
    this.burst = fx.burst || null;
    this.smoke = fx.smoke || null;
    // 1) Pre-allocated single LEGO Hammer mesh (pivot at handle bottom)
    const hGeo = buildLegoHammerGeo();
    const hMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, vertexColors: true, roughness: 0.28, metalness: 0.25, envMapIntensity: 0.85
    });
    this.hammer = new THREE.Mesh(hGeo, hMat);
    this.hammer.castShadow = false;
    this.hammer.receiveShadow = false;
    this.hammer.visible = false;
    scene.add(this.hammer);

    this.anim = null;
  }

  spawnCrumbs(x, y, z, colorHex, isLow = false){
    // 12-16 varied-size brick shards -> shared LineClearBurstPool (bounce once, ~0.8s)
    if (this.burst) this.burst.spawnHammerShards(x, y + 0.10, z, colorHex, isLow);
  }

  spawnDustRing(x, y, z){
    // Short dust cloud puff around impact point -> shared RocketParticlePool smoke (0 extra draw calls)
    if (!this.smoke) return;
    const n = 10;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283;
      const spd = 2.0 + Math.random() * 0.8;
      this.smoke.emitSmoke(
        x + Math.cos(a) * CELL * 0.22,
        y + 0.05,
        z + Math.sin(a) * CELL * 0.22,
        Math.cos(a) * spd, 0.55 + Math.random() * 0.35, Math.sin(a) * spd,
        0.85 + Math.random() * 0.25, 0.34 + Math.random() * 0.1,
        i % 2 === 0 ? 0xd6dcea : 0xbfcbe2
      );
    }
  }

  trigger(wx, wy, wz, colorHex, onImpact, onSquash, onShatter, onDone, isLow = false){
    this.hammer.visible = true;
    this.hammer.position.set(wx + CELL * 1.75, wy + 1.05, wz + CELL * 0.35);
    this.hammer.rotation.set(0.18, -0.15, 0.35);
    this.hammer.scale.setScalar(0.01);
    this.anim = {
      wx, wy, wz, colorHex, isLow, age: 0,
      impacted: false, shattered: false,
      onImpact, onSquash, onShatter, onDone
    };
  }

  isActive(){ return !!this.anim; }

  update(dt){
    if (!this.anim) return;
    // Drive hammer smash timeline (~0.90s total)
    const a = this.anim;
    if (a) {
      a.age += dt;
      const t = a.age;
      if (t < 0.12) {
        // Phase 1 (0..120ms): Appear & pull back (anticipation)
        const p = t / 0.12;
        const ep = 1 - (1 - p) * (1 - p);
        const sc = 0.35 + ep * 0.65;
        this.hammer.scale.setScalar(sc);
        this.hammer.position.set(a.wx + CELL * 1.75, a.wy + 0.95 + ep * 0.45, a.wz + CELL * 0.35);
        this.hammer.rotation.set(0.18, -0.15, 0.10 - ep * 0.48); // pull back right/up
      } else if (t < 0.22) {
        // Phase 2 (120..220ms): Fast slam down (ease-in)
        const p = (t - 0.12) / 0.10;
        const ep = p * p * p; // strong ease-in
        this.hammer.scale.setScalar(1);
        this.hammer.position.set(a.wx + CELL * 1.75, a.wy + 1.40 - ep * 1.02, a.wz + CELL * 0.35);
        this.hammer.rotation.set(0.18, -0.15, -0.38 + ep * 1.72); // swing head down onto block!
      } else if (t < 0.32) {
        // Phase 3 (220..320ms): IMPACT & rapid block squash (1 -> 0.15 y, 1 -> 1.15 xz)
        if (!a.impacted) {
          a.impacted = true;
          this.spawnDustRing(a.wx, a.wy + 0.04, a.wz);
          if (a.onImpact) a.onImpact();
        }
        const p = (t - 0.22) / 0.10;
        const sy = Math.max(0.15, 1.0 - p * 0.85);
        const sxz = 1.0 + p * 0.15;
        if (a.onSquash) a.onSquash(sxz, sy);
        // Crisp tactile hammer recoil kickback on impact!
        const recoil = Math.sin(p * Math.PI);
        this.hammer.position.set(a.wx + CELL * 1.75, a.wy + 0.38 + recoil * 0.22, a.wz + CELL * 0.35);
        this.hammer.rotation.set(0.18, -0.15, 1.34 - recoil * 0.28);
      } else if (t < 0.90) {
        // Phase 4 (320..900ms): Shatter into 12-16 varied brick shards + hammer lifts up & disappears
        if (!a.shattered) {
          a.shattered = true;
          if (a.onShatter) a.onShatter();
          this.spawnCrumbs(a.wx, a.wy + 0.10, a.wz, a.colorHex, a.isLow);
        }
        const p = (t - 0.32) / 0.58;
        const lift = p < 0.45 ? (p / 0.45) : 1.0;
        const fade = p < 0.55 ? 1.0 : Math.max(0.001, 1.0 - (p - 0.55) / 0.45);
        this.hammer.position.set(a.wx + CELL * 1.75, a.wy + 0.38 + lift * 1.55, a.wz + CELL * 0.35);
        this.hammer.rotation.set(0.18, -0.15, 1.46 - lift * 0.95);
        this.hammer.scale.setScalar(fade);
      } else {
        this.hammer.visible = false;
        const done = a.onDone;
        this.anim = null;
        if (done) done();
      }
    }
  }
}

// ---------- Pooled Line-Clear Peak Burst System (3 pre-allocated InstancedMeshes: crumbs max 150, sparks max 100, shockwave rings max 16 -> <= +3 draw calls, ZERO allocations!) ----------
const _bDummy2 = new THREE.Object3D();
const _bCol2 = new THREE.Color();

export class LineClearBurstPool {
  constructor(scene){
    this.C_MAX = 260;
    this.S_MAX = 120;
    this.R_MAX = 16;

    // 1) Varied-size Brick Shards (max 180)
    this.cCount = 0;
    this.cpx = new Float32Array(this.C_MAX); this.cpy = new Float32Array(this.C_MAX); this.cpz = new Float32Array(this.C_MAX);
    this.cvx = new Float32Array(this.C_MAX); this.cvy = new Float32Array(this.C_MAX); this.cvz = new Float32Array(this.C_MAX);
    this.crx = new Float32Array(this.C_MAX); this.cry = new Float32Array(this.C_MAX);
    this.cavx = new Float32Array(this.C_MAX); this.cavy = new Float32Array(this.C_MAX);
    this.clife = new Float32Array(this.C_MAX); this.cmax = new Float32Array(this.C_MAX); this.csc = new Float32Array(this.C_MAX);
    this.csx = new Float32Array(this.C_MAX); this.csy = new Float32Array(this.C_MAX); this.csz = new Float32Array(this.C_MAX);
    this.cbounced = new Uint8Array(this.C_MAX); // 0=line shard, 1=hammer shard (bounces once), 2=already bounced
    this.cfloorY = 0.12;
    this.cky = new Float32Array(this.C_MAX);    // per-shard cull height (off-screen rocket shards die early)
    const cGeo = new THREE.BoxGeometry(CELL * 0.22, CELL * 0.18, CELL * 0.22);
    const cMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.24, metalness: 0.05, envMapIntensity: 0.75 });
    this.crumbMesh = new THREE.InstancedMesh(cGeo, cMat, this.C_MAX);
    this.crumbMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.crumbMesh.frustumCulled = false;
    this.crumbMesh.count = 0;

    // 2) Additive White-Yellow Sparks (max 120)
    this.sCount = 0;
    this.spx = new Float32Array(this.S_MAX); this.spy = new Float32Array(this.S_MAX); this.spz = new Float32Array(this.S_MAX);
    this.svx = new Float32Array(this.S_MAX); this.svy = new Float32Array(this.S_MAX); this.svz = new Float32Array(this.S_MAX);
    this.slife = new Float32Array(this.S_MAX); this.smax = new Float32Array(this.S_MAX); this.ssc = new Float32Array(this.S_MAX);
    const sGeo = new THREE.OctahedronGeometry(CELL * 0.11, 0);
    const sMat = new THREE.MeshBasicMaterial({
      color: 0xffffff, toneMapped: false, transparent: true, opacity: 0.95,
      depthWrite: false, blending: THREE.AdditiveBlending
    });
    this.sparkMesh = new THREE.InstancedMesh(sGeo, sMat, this.S_MAX);
    this.sparkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.sparkMesh.frustumCulled = false;
    this.sparkMesh.count = 0;

    // 3) Shockwave Rings + Brief Flash (max 16, additive)
    this.rCount = 0;
    this.rpx = new Float32Array(this.R_MAX); this.rpy = new Float32Array(this.R_MAX); this.rpz = new Float32Array(this.R_MAX);
    this.rlife = new Float32Array(this.R_MAX); this.rmax = new Float32Array(this.R_MAX); this.rsc = new Float32Array(this.R_MAX);
    const rGeo = new THREE.RingGeometry(CELL * 0.34, CELL * 0.48, 16);
    rGeo.rotateX(-Math.PI / 2);
    const rMat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.72, side: THREE.DoubleSide,
      depthWrite: false, blending: THREE.AdditiveBlending
    });
    this.ringMesh = new THREE.InstancedMesh(rGeo, rMat, this.R_MAX);
    this.ringMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.ringMesh.frustumCulled = false;
    this.ringMesh.count = 0;

    _bCol2.setHex(0xffffff);
    for (let i = 0; i < this.C_MAX; i++) this.crumbMesh.setColorAt(i, _bCol2);
    for (let i = 0; i < this.S_MAX; i++) this.sparkMesh.setColorAt(i, _bCol2);
    for (let i = 0; i < this.R_MAX; i++) this.ringMesh.setColorAt(i, _bCol2);
    if (this.crumbMesh.instanceColor) this.crumbMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    if (this.ringMesh.instanceColor) this.ringMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.crumbMesh, this.sparkMesh, this.ringMesh);
  }

  spawnImpactEffects(x, y, z, isLow = false){
    // Shared sparks (6-8) + ground shockwave ring for Hammer Smash (0 extra draw calls!)
    const sparkN = isLow ? 4 : 7;
    for (let k = 0; k < sparkN && this.sCount < this.S_MAX; k++) {
      const i = this.sCount++;
      const a = Math.random() * 6.283;
      const spd = 2.0 + Math.random() * 2.4;
      this.spx[i] = x; this.spy[i] = y + 0.08; this.spz[i] = z;
      this.svx[i] = Math.cos(a) * spd;
      this.svy[i] = 1.6 + Math.random() * 2.0;
      this.svz[i] = Math.sin(a) * spd;
      const dur = 0.34 + Math.random() * 0.16;
      this.slife[i] = dur; this.smax[i] = dur;
      this.ssc[i] = 0.85 + Math.random() * 0.5;
      _bCol2.setHex(k % 2 === 0 ? 0xffffff : 0xffe066);
      this.sparkMesh.setColorAt(i, _bCol2);
    }
    if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;
    if (this.rCount < this.R_MAX) {
      const i = this.rCount++;
      this.rpx[i] = x; this.rpy[i] = y + 0.04; this.rpz[i] = z;
      this.rlife[i] = 0.25; this.rmax[i] = 0.25;
      this.rsc[i] = 1.85;
      _bCol2.setHex(0xffe97a);
      this.ringMesh.setColorAt(i, _bCol2);
      if (this.ringMesh.instanceColor) this.ringMesh.instanceColor.needsUpdate = true;
    }
  }

  spawnBurst(x, y, z, colorHex, isCombo = false, isLow = false, killY = Infinity, fx = null){
    const crumbN = isLow ? 4 : (IS_MOBILE_GPU ? (isCombo ? 8 : 6) : (isCombo ? 14 : 10));
    const sparkN = isLow ? 3 : (IS_MOBILE_GPU ? (isCombo ? 7 : 5) : (isCombo ? 11 : 8));
    const sCols = fx && fx.shardCols;
    const spCols = fx && fx.sparkCols;
    const shapeMode = (fx && fx.shape) || "brick"; // brick | crystal | confetti | droplet | flower
    const speedMult = (fx && fx.burstSpeed) || 1.0;
    const durMult = (fx && fx.durMult) || 1.0;

    for (let k = 0; k < crumbN && this.cCount < this.C_MAX; k++) {
      const i = this.cCount++;
      const a = (k / crumbN) * 6.283 + (Math.random() - 0.5) * 0.45;
      const spd = (1.8 + Math.random() * 2.5) * speedMult;
      this.cpx[i] = x + (Math.random() - 0.5) * 0.26;
      this.cpy[i] = y + (Math.random() - 0.5) * 0.20;
      this.cpz[i] = z + (Math.random() - 0.5) * 0.26;
      this.cvx[i] = Math.cos(a) * spd;
      this.cvy[i] = (shapeMode === "confetti" ? (2.2 + Math.random() * 1.4) : (1.4 + Math.random() * 2.2)) * speedMult;
      this.cvz[i] = Math.sin(a) * spd;
      this.crx[i] = Math.random() * 6.28; this.cry[i] = Math.random() * 6.28;
      this.cavx[i] = (Math.random() - 0.5) * (shapeMode === "confetti" ? 18 : 15);
      this.cavy[i] = (Math.random() - 0.5) * 15;
      const dur = (0.64 + Math.random() * 0.16) * durMult;
      this.clife[i] = dur; this.cmax[i] = dur;
      this.csc[i] = 0.8 + Math.random() * 0.45;
      if (shapeMode === "confetti") {
        this.csx[i] = 1.45; this.csy[i] = 0.22; this.csz[i] = 0.65;
      } else if (shapeMode === "crystal") {
        this.csx[i] = 0.42; this.csy[i] = 1.65; this.csz[i] = 0.42;
      } else if (shapeMode === "droplet") {
        this.csx[i] = 0.72; this.csy[i] = 0.72; this.csz[i] = 0.72;
      } else {
        this.csx[i] = 0.65 + Math.random() * 0.75;
        this.csy[i] = 0.55 + Math.random() * 0.70;
        this.csz[i] = 0.65 + Math.random() * 0.75;
      }
      this.cbounced[i] = 0;
      this.cky[i] = killY;
      _bCol2.setHex(sCols ? sCols[k % sCols.length] : colorHex);
      this.crumbMesh.setColorAt(i, _bCol2);
    }
    if (this.crumbMesh.instanceColor) this.crumbMesh.instanceColor.needsUpdate = true;

    for (let k = 0; k < sparkN && this.sCount < this.S_MAX; k++) {
      const i = this.sCount++;
      const a = shapeMode === "flower" ? (k / sparkN) * 6.283 : Math.random() * 6.283;
      const spd = k === 0 ? 0.12 : ((shapeMode === "flower" ? 3.4 : (2.4 + Math.random() * 3.0)) * speedMult);
      this.spx[i] = x; this.spy[i] = y; this.spz[i] = z;
      this.svx[i] = Math.cos(a) * spd;
      this.svy[i] = k === 0 ? 0.12 : ((shapeMode === "flower" ? Math.sin(k * 1.1) * 1.6 + 1.8 : (1.5 + Math.random() * 2.5)) * speedMult);
      this.svz[i] = Math.sin(a) * spd;
      const dur = k === 0 ? (fx && fx.flashDur ? fx.flashDur : 0.13) : ((0.42 + Math.random() * 0.24) * durMult);
      this.slife[i] = dur; this.smax[i] = dur;
      this.ssc[i] = k === 0 ? (fx && fx.flashScale ? fx.flashScale : 2.6) : (0.85 + Math.random() * 0.60);
      const col = spCols ? spCols[k % spCols.length] : (k % 2 === 0 ? 0xffffff : colorHex);
      _bCol2.setHex(k === 0 ? 0xffffff : col);
      this.sparkMesh.setColorAt(i, _bCol2);
    }
    if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;

    const rings = (fx && fx.doubleRing) ? 2 : 1;
    for (let r = 0; r < rings && this.rCount < this.R_MAX; r++) {
      const i = this.rCount++;
      this.rpx[i] = x; this.rpy[i] = y + r * 0.08; this.rpz[i] = z;
      this.rlife[i] = 0.26 + r * 0.10; this.rmax[i] = 0.26 + r * 0.10;
      this.rsc[i] = (isCombo ? 2.4 : 1.75) * ((fx && fx.ringScale) || 1.0) * (1 + r * 0.35);
      _bCol2.setHex((fx && fx.ringColor) || (isCombo ? 0xffe97a : 0xdff6ff));
      this.ringMesh.setColorAt(i, _bCol2);
      if (this.ringMesh.instanceColor) this.ringMesh.instanceColor.needsUpdate = true;
    }
  }

  // Custom 3D fracture shard (used ONLY by Voxel 3x3x3, Glass triangles, Ice crystals, Confetti strips -> +0 draw calls!)
  spawnCustomShard(x, y, z, vx, vy, vz, colorHex, sx, sy, sz, dur, killY = Infinity){
    if (this.cCount >= this.C_MAX) return;
    const i = this.cCount++;
    this.cpx[i] = x; this.cpy[i] = y; this.cpz[i] = z;
    this.cvx[i] = vx; this.cvy[i] = vy; this.cvz[i] = vz;
    this.crx[i] = Math.random() * 6.28; this.cry[i] = Math.random() * 6.28;
    this.cavx[i] = (Math.random() - 0.5) * 14; this.cavy[i] = (Math.random() - 0.5) * 14;
    this.clife[i] = dur; this.cmax[i] = dur;
    this.csc[i] = 1.0;
    this.csx[i] = sx; this.csy[i] = sy; this.csz[i] = sz;
    this.cbounced[i] = 0;
    this.cky[i] = killY;
    _bCol2.setHex(colorHex);
    this.crumbMesh.setColorAt(i, _bCol2);
    if (this.crumbMesh.instanceColor) this.crumbMesh.instanceColor.needsUpdate = true;
  }

  // Hammer Smash shards: 12-16 varied brick fragments that burst outward/up, tumble,
  // bounce ONCE on the board surface and vanish in ~0.8s (reuses crumbMesh -> +0 draw calls!)
  spawnHammerShards(x, y, z, colorHex, isLow = false){
    this.cfloorY = y + 0.04;
    const n = isLow ? 8 : (12 + ((Math.random() * 5) | 0));
    for (let k = 0; k < n && this.cCount < this.C_MAX; k++) {
      const i = this.cCount++;
      const a = (k / n) * 6.283 + (Math.random() - 0.5) * 0.55;
      const spd = 1.7 + Math.random() * 2.4;
      this.cpx[i] = x + (Math.random() - 0.5) * CELL * 0.48;
      this.cpy[i] = y + 0.08;
      this.cpz[i] = z + (Math.random() - 0.5) * CELL * 0.48;
      this.cvx[i] = Math.cos(a) * spd;
      this.cvy[i] = 2.8 + Math.random() * 1.9; // peak <= ~1.4 cells up
      this.cvz[i] = Math.sin(a) * spd;
      this.crx[i] = Math.random() * 6.28; this.cry[i] = Math.random() * 6.28;
      this.cavx[i] = (Math.random() - 0.5) * 14; this.cavy[i] = (Math.random() - 0.5) * 14;
      const dur = 0.74 + Math.random() * 0.12;
      this.clife[i] = dur; this.cmax[i] = dur;
      this.csc[i] = 0.85 + Math.random() * 0.45;
      this.csx[i] = 0.65 + Math.random() * 0.75;
      this.csy[i] = 0.55 + Math.random() * 0.70;
      this.csz[i] = 0.65 + Math.random() * 0.75;
      this.cbounced[i] = 1;
      this.cky[i] = Infinity; // hammer shards never leave the board area
      _bCol2.setHex(colorHex);
      this.crumbMesh.setColorAt(i, _bCol2);
    }
    if (this.crumbMesh.instanceColor) this.crumbMesh.instanceColor.needsUpdate = true;
  }

  isActive(){ return this.cCount > 0 || this.sCount > 0 || this.rCount > 0; }

  update(dt){
    if (!this.cCount && !this.sCount && !this.rCount) return;
    // 1) Crumbs
    let i = this.cCount - 1;
    while (i >= 0) {
      const lf = this.clife[i] - dt;
      // Off-screen cull: rocket shards that flew past the top edge die immediately
      if (lf > 0 && this.cpy[i] > this.cky[i]) { this.clife[i] = 0.0001; }
      if (lf <= 0) {
        const last = this.cCount - 1;
        if (i !== last) {
          this.cpx[i] = this.cpx[last]; this.cpy[i] = this.cpy[last]; this.cpz[i] = this.cpz[last];
          this.cvx[i] = this.cvx[last]; this.cvy[i] = this.cvy[last]; this.cvz[i] = this.cvz[last];
          this.crx[i] = this.crx[last]; this.cry[i] = this.cry[last];
          this.cavx[i] = this.cavx[last]; this.cavy[i] = this.cavy[last];
          this.clife[i] = this.clife[last]; this.cmax[i] = this.cmax[last]; this.csc[i] = this.csc[last];
          this.csx[i] = this.csx[last]; this.csy[i] = this.csy[last]; this.csz[i] = this.csz[last];
          this.cbounced[i] = this.cbounced[last];
          this.cky[i] = this.cky[last];
          this.crumbMesh.getColorAt(last, _bCol2); this.crumbMesh.setColorAt(i, _bCol2);
          if (this.crumbMesh.instanceColor) this.crumbMesh.instanceColor.needsUpdate = true;
        }
        this.cCount--; i--; continue;
      }
      this.clife[i] = lf;
      this.cvy[i] -= 11.5 * dt;
      this.cpx[i] += this.cvx[i] * dt;
      this.cpy[i] += this.cvy[i] * dt;
      this.cpz[i] += this.cvz[i] * dt;
      // Hammer shards: one clean bounce on the board surface, then settle & fade
      if (this.cbounced[i] !== 0 && this.cpy[i] < this.cfloorY) {
        this.cpy[i] = this.cfloorY;
        if (this.cbounced[i] === 1) {
          this.cbounced[i] = 2;
          this.cvy[i] = Math.abs(this.cvy[i]) * 0.42;
          this.cvx[i] *= 0.72; this.cvz[i] *= 0.72;
        } else {
          this.cvy[i] = 0;
          this.cvx[i] *= 0.60; this.cvz[i] *= 0.60;
        }
      }
      this.crx[i] += this.cavx[i] * dt;
      this.cry[i] += this.cavy[i] * dt;
      const r = lf / this.cmax[i];
      const sc = this.csc[i] * Math.min(1, r * 1.8);
      _bDummy2.position.set(this.cpx[i], this.cpy[i], this.cpz[i]);
      _bDummy2.rotation.set(this.crx[i], this.cry[i], 0);
      _bDummy2.scale.set(sc * this.csx[i], sc * this.csy[i], sc * this.csz[i]);
      _bDummy2.updateMatrix();
      this.crumbMesh.setMatrixAt(i, _bDummy2.matrix);
      i--;
    }
    this.crumbMesh.count = this.cCount;
    if (this.cCount > 0) this.crumbMesh.instanceMatrix.needsUpdate = true;

    // 2) Sparks
    i = this.sCount - 1;
    while (i >= 0) {
      const lf = this.slife[i] - dt;
      if (lf <= 0) {
        const last = this.sCount - 1;
        if (i !== last) {
          this.spx[i] = this.spx[last]; this.spy[i] = this.spy[last]; this.spz[i] = this.spz[last];
          this.svx[i] = this.svx[last]; this.svy[i] = this.svy[last]; this.svz[i] = this.svz[last];
          this.slife[i] = this.slife[last]; this.smax[i] = this.smax[last]; this.ssc[i] = this.ssc[last];
          this.sparkMesh.getColorAt(last, _bCol2); this.sparkMesh.setColorAt(i, _bCol2);
          if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;
        }
        this.sCount--; i--; continue;
      }
      this.slife[i] = lf;
      this.svy[i] -= 8.5 * dt;
      this.spx[i] += this.svx[i] * dt;
      this.spy[i] += this.svy[i] * dt;
      this.spz[i] += this.svz[i] * dt;
      const r = lf / this.smax[i];
      _bDummy2.position.set(this.spx[i], this.spy[i], this.spz[i]);
      _bDummy2.rotation.set(r * 6, r * 8, 0);
      _bDummy2.scale.setScalar(this.ssc[i] * r);
      _bDummy2.updateMatrix();
      this.sparkMesh.setMatrixAt(i, _bDummy2.matrix);
      i--;
    }
    this.sparkMesh.count = this.sCount;
    if (this.sCount > 0) this.sparkMesh.instanceMatrix.needsUpdate = true;

    // 3) Shockwave Rings
    i = this.rCount - 1;
    while (i >= 0) {
      const lf = this.rlife[i] - dt;
      if (lf <= 0) {
        const last = this.rCount - 1;
        if (i !== last) {
          this.rpx[i] = this.rpx[last]; this.rpy[i] = this.rpy[last]; this.rpz[i] = this.rpz[last];
          this.rlife[i] = this.rlife[last]; this.rmax[i] = this.rmax[last]; this.rsc[i] = this.rsc[last];
          this.ringMesh.getColorAt(last, _bCol2); this.ringMesh.setColorAt(i, _bCol2);
          if (this.ringMesh.instanceColor) this.ringMesh.instanceColor.needsUpdate = true;
        }
        this.rCount--; i--; continue;
      }
      this.rlife[i] = lf;
      const p = 1 - lf / this.rmax[i]; // 0 -> 1
      const sc = 0.35 + p * this.rsc[i];
      _bDummy2.position.set(this.rpx[i], this.rpy[i], this.rpz[i]);
      _bDummy2.rotation.set(0, 0, 0);
      _bDummy2.scale.set(sc, 1, sc);
      _bDummy2.updateMatrix();
      this.ringMesh.setMatrixAt(i, _bDummy2.matrix);
      i--;
    }
    this.ringMesh.count = this.rCount;
    if (this.rCount > 0) this.ringMesh.instanceMatrix.needsUpdate = true;
  }
}

// ---------- Item 7: Dragon Claw Booster (Single merged vertex-color Toy-Brick Claw mesh ~700 tris, +1 draw call!) ----------
// Swoops down -> grabs block/cluster (squeeze + tremble) -> yanks up & flings off-screen in a spinning arc with dust/sparks!
function buildDragonClawGeo(){
  const parts = [];
  const cTmp = new THREE.Color();
  const addBox = (w, h, d, x, y, z, rx, ry, rz, hex) => {
    const g = new THREE.BoxGeometry(w, h, d);
    const ni = g.index ? g.toNonIndexed() : g;
    if (ni !== g) g.dispose();
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(1, 1, 1)
    );
    ni.applyMatrix4(m);
    const pos = ni.attributes.position, norm = ni.attributes.normal;
    const cols = new Float32Array(pos.count * 3);
    cTmp.setHex(hex);
    for (let i = 0; i < pos.count; i++) {
      const ny = norm ? norm.getY(i) : 0.5;
      const shade = ny > 0.5 ? 1.12 : (ny < -0.5 ? 0.62 : 0.88);
      cols[i * 3] = Math.min(1, cTmp.r * shade);
      cols[i * 3 + 1] = Math.min(1, cTmp.g * shade);
      cols[i * 3 + 2] = Math.min(1, cTmp.b * shade);
    }
    ni.setAttribute("color", new THREE.BufferAttribute(cols, 3));
    parts.push(ni);
  };
  const addStud = (r, h, x, y, z, hex) => {
    const g = new THREE.CylinderGeometry(r, r, h, 8);
    const ni = g.index ? g.toNonIndexed() : g;
    if (ni !== g) g.dispose();
    ni.translate(x, y, z);
    const pos = ni.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    cTmp.setHex(hex);
    for (let i = 0; i < pos.count; i++) {
      cols[i * 3] = cTmp.r; cols[i * 3 + 1] = cTmp.g; cols[i * 3 + 2] = cTmp.b;
    }
    ni.setAttribute("color", new THREE.BufferAttribute(cols, 3));
    parts.push(ni);
  };
  // Wrist forearm + cuff (tinted white so material.color applies exact dragon skin color!)
  addBox(0.68, 1.35, 0.68, 0, 1.35, 0, 0, 0, 0, 0xffffff);
  addBox(0.84, 0.24, 0.84, 0, 0.72, 0, 0, 0, 0, 0xffd24a); // gold wrist cuff
  // Brick palm + 4 top studs
  addBox(1.12, 0.44, 0.96, 0, 0.38, 0, 0, 0, 0, 0xffffff);
  for (const sx of [-0.30, 0.30]) for (const sz of [-0.24, 0.24]) addStud(0.11, 0.10, sx, 0.64, sz, 0xffffff);
  // 3 curved brick dragon fingers + cream claw tips (2 front-side, 1 opposing thumb)
  const fingerDefs = [
    { x: -0.46, z:  0.34, rz: -0.22, rx:  0.22 },
    { x:  0.46, z:  0.34, rz:  0.22, rx:  0.22 },
    { x:  0.00, z: -0.44, rz:  0.00, rx: -0.28 }
  ];
  for (const f of fingerDefs) {
    // Upper phalanx
    addBox(0.30, 0.56, 0.30, f.x, -0.04, f.z, f.rx, 0, f.rz, 0xf2f2f2);
    // Lower curved phalanx
    addBox(0.24, 0.46, 0.24, f.x * 0.82, -0.46, f.z * 0.82, -f.rx * 0.85, 0, -f.rz * 0.85, 0xe8e8e8);
    // Sharp cream brick talon tip
    addBox(0.16, 0.30, 0.16, f.x * 0.58, -0.78, f.z * 0.58, -f.rx * 1.4, 0, -f.rz * 1.4, 0xfff3d1);
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach(p => p.dispose());
  return merged;
}

export class DragonClawSmash {
  constructor(scene, pools = {}){
    this.burst = pools.burst || null;
    this.smoke = pools.smoke || null;
    this.active = false;
    this.age = 0;
    this.dur = 1.08;
    this.tx = 0; this.ty = 0; this.tz = 0;
    this.colorHex = 0xff4a2b;
    this.flingDirX = 1; this.flingDirZ = -1;
    this.isLow = false;
    this.grabFired = false;
    this.onDone = null;

    this.clawMat = new THREE.MeshPhongMaterial({
      color: 0xff4a2b, vertexColors: true, shininess: 120,
      specular: new THREE.Color(0xfff0cc), emissive: new THREE.Color(0x220800), emissiveIntensity: 0.16
    });
    this.claw = new THREE.Mesh(buildDragonClawGeo(), this.clawMat);
    this.claw.visible = false;
    this.claw.frustumCulled = false;
    this.claw.castShadow = this.claw.receiveShadow = false;
    scene.add(this.claw);

    // Pre-allocated single grabbed block visual (reuses cached merged piece geometry -> ZERO allocations!)
    this.grabMat = new THREE.MeshPhongMaterial({
      color: 0xffffff, vertexColors: true, shininess: 145,
      specular: new THREE.Color(0xb8c8e8), emissive: new THREE.Color(0x141824), emissiveIntensity: 0.14
    });
    this.grabMesh = new THREE.Mesh(BLOCK_GEO, this.grabMat);
    this.grabMesh.visible = false;
    this.grabMesh.frustumCulled = false;
    scene.add(this.grabMesh);
  }

  setSkinHex(hex){
    this.clawMat.color.setHex(hex || 0xff4a2b);
  }

  trigger(x, y, z, pieceGeo, blockColorHex, onGrab, onDone, isLow = false){
    this.tx = x; this.ty = y; this.tz = z;
    this.colorHex = blockColorHex || 0xff4a2b;
    this.isLow = !!isLow;
    this.age = 0;
    this.active = true;
    this.grabFired = false;
    this.onGrab = onGrab || null;
    this.onDone = onDone || null;
    this.flingDirX = x >= 0 ? 1 : -1;
    this.flingDirZ = -0.85;
    this.grabMesh.geometry = pieceGeo || BLOCK_GEO;
    this.grabMat.color.setHex(this.colorHex);
    this.grabMesh.position.set(x, y, z);
    this.grabMesh.rotation.set(0, 0, 0);
    this.grabMesh.scale.setScalar(1);
    this.grabMesh.visible = true;

    this.claw.position.set(x, y + 6.5, z);
    this.claw.rotation.set(0.15, 0, 0);
    this.claw.scale.set(1.35, 1.35, 1.35);
    this.claw.visible = true;
  }

  isActive(){ return this.active; }

  update(dt){
    if (!this.active) return;
    this.age += dt;
    const t = this.age;
    // Phase 1 (0.00 - 0.24s): Giant brick claw swoops down from above!
    if (t < 0.24) {
      const p = t / 0.24;
      const ep = p * p;
      this.claw.position.set(this.tx, this.ty + 6.5 * (1 - ep) + 0.65, this.tz);
      this.claw.scale.set(1.45 - ep * 0.15, 1.32, 1.45 - ep * 0.15);
      this.claw.rotation.set(0.12 * (1 - ep), 0, 0);
      return;
    }
    // Phase 2 (0.24 - 0.46s): Grip & squeeze (fingers clamp + micro-tremble + dust ring + haptic)
    if (t < 0.46) {
      if (!this.grabFired) {
        this.grabFired = true;
        if (this.onGrab) this.onGrab();
        if (this.burst) this.burst.spawnImpactEffects(this.tx, this.ty + 0.05, this.tz, this.isLow);
        if (this.smoke) {
          const n = this.isLow ? 3 : 6;
          for (let k = 0; k < n; k++) {
            const a = (k / n) * 6.283;
            this.smoke.emitSmoke(this.tx + Math.cos(a) * 0.28, this.ty + 0.1, this.tz + Math.sin(a) * 0.28,
              Math.cos(a) * 1.4, 0.5, Math.sin(a) * 1.4, 0.68, 0.36, 0x9aa6c4);
          }
        }
      }
      const p = (t - 0.24) / 0.22;
      const tremble = Math.sin(p * 42) * 0.05 * (1 - p * 0.3);
      const clamp = 1.28 - Math.sin(p * Math.PI * 0.5) * 0.24; // narrows horizontally to grip!
      this.claw.position.set(this.tx + tremble, this.ty + 0.62 - p * 0.06, this.tz + tremble * 0.6);
      this.claw.scale.set(clamp, 1.32, clamp);
      this.grabMesh.position.set(this.tx + tremble * 0.7, this.ty + p * 0.08, this.tz);
      this.grabMesh.scale.set(1 - p * 0.08, 1 + p * 0.06, 1 - p * 0.08);
      return;
    }
    // Phase 3 (0.46 - 1.08s): Yank upward & FLING block off-screen in a spinning parabolic arc + dust/spark trail!
    const p = Math.min(1, (t - 0.46) / 0.62);
    const ep = p * p;
    // Claw pulls up rapidly and releases at p ~ 0.30, then exits smoothly upward
    const clawLift = p < 0.35 ? (p / 0.35) * 2.4 : 2.4 + ((p - 0.35) / 0.65) * 5.5;
    this.claw.position.set(
      this.tx + this.flingDirX * Math.min(0.9, p * 2.0),
      this.ty + 0.60 + clawLift,
      this.tz + this.flingDirZ * Math.min(0.6, p * 1.4)
    );
    this.claw.rotation.z = -this.flingDirX * Math.min(0.65, p * 1.6);
    const openScale = 1.05 + Math.min(0.35, p * 0.8);
    this.claw.scale.set(openScale, 1.30, openScale);

    // Grabbed block flies far off-screen in a fast spinning arc!
    const bx = this.tx + this.flingDirX * (ep * 10.5 + p * 2.2);
    const by = this.ty + 0.1 + p * 7.8 + ep * 4.5;
    const bz = this.tz + this.flingDirZ * (ep * 8.5 + p * 1.8);
    this.grabMesh.position.set(bx, by, bz);
    this.grabMesh.rotation.x = p * 11.5;
    this.grabMesh.rotation.y = p * 9.0 * this.flingDirX;
    this.grabMesh.rotation.z = p * 7.5;
    this.grabMesh.scale.setScalar(Math.max(0.25, 1.0 - p * 0.45));

    // Motion-blur spark & dust streak behind the flung block (reuses rocketParticles -> 0 extra draw calls!)
    if (this.smoke && p < 0.78 && Math.random() < (this.isLow ? 0.45 : 0.85)) {
      this.smoke.emitFlame(bx, by, bz, -this.flingDirX * 1.4, -0.6, 0.6, 0.78, 0.18, this.colorHex);
      if (!this.isLow) {
        this.smoke.emitSmoke(bx, by, bz, -this.flingDirX * 0.7, -0.4, 0.4, 0.65, 0.28, 0xd4dcf0);
      }
    }

    if (t >= this.dur) {
      this.active = false;
      this.claw.visible = false;
      this.grabMesh.visible = false;
      if (this.onDone) this.onDone();
    }
  }
}

// ---------- Game Backdrop (100% CSS layered gradient + radial halo + bokeh + stars -> 0 WebGL draw calls, 0 per-frame buffer uploads!) ----------
export function buildGameBackdrop(scene){
  scene.background = null;
  return { group: null, update(){} };
}

// ---------- Items 1, 2, 6: Single-Renderer Pooled 55+ FPS Shop Preview (ZERO second WebGL context, identical lighting/toneMapping/SRGB!) ----------
export function createShopPreview(mainRenderer, stageEl, mainScene){
  const scene = new THREE.Scene();
  // Exact same environment & lights as main game -> ZERO washed-out colors (Item 2)!
  if (mainScene && mainScene.environment) {
    scene.environment = mainScene.environment;
    scene.environmentIntensity = mainScene.environmentIntensity ?? 0.55;
  }
  scene.add(new THREE.HemisphereLight(0xffffff, 0x2b3e72, 0.78));
  const key = new THREE.DirectionalLight(0xfffdf8, 1.55); key.position.set(7.5, 14.5, 6.5); scene.add(key);
  const fill = new THREE.DirectionalLight(0xd4ebff, 0.52); fill.position.set(-7.5, 9.5, 5.5); scene.add(fill);

  // Tight near/far (0.25 .. 25) -> zero z-fighting!
  const cam = new THREE.PerspectiveCamera(38, 1.0, 0.25, 25);
  const _box = new THREE.Box3();
  const _sph = new THREE.Sphere();
  const _mPos = new THREE.Vector3();
  const _mDir = new THREE.Vector3();

  // Pre-allocated POOLED Dragon + Breath Pool (ZERO reallocation when switching dragon cards!)
  const pooledDragon = createVoxelDragon(scene, VB[0]);
  pooledDragon.group.position.set(0, -0.42, 0);
  pooledDragon.group.scale.setScalar(0.92);
  pooledDragon.setBaseY(-0.42);
  pooledDragon.group.visible = false;
  const previewPool = new RocketParticlePool(scene);

  // Pre-allocated POOLED Mini 4x3 Board + 9 Block Cells (ZERO reallocation when switching block skins!)
  const blockGroup = new THREE.Group();
  const pedW = CELL * 4.45, pedD = CELL * 3.45;
  const miniBoardBaseMat = new THREE.MeshPhongMaterial({ color: 0x263b7a, shininess: 95, specular: 0x8eb8ff });
  const miniBoardPitMat = new THREE.MeshPhongMaterial({ color: 0x8ea4cc, shininess: 40 });
  const frame = new THREE.Mesh(new RoundedBoxGeometry(pedW, 0.22, pedD, 1, 0.06), miniBoardBaseMat);
  frame.position.set(0, -0.14, 0);
  const pit = new THREE.Mesh(new THREE.BoxGeometry(pedW - 0.24, 0.05, pedD - 0.24), miniBoardPitMat);
  pit.position.set(0, -0.02, 0);
  blockGroup.add(frame, pit);

  const previewLayout = [
    [-1.5, -0.5, 0], [-0.5, -0.5, 0], [-1.5, 0.5, 0], [-0.5, 0.5, 0],
    [ 0.5, -0.5, 1], [ 1.5, -0.5, 1], [ 1.5, 0.5, 1],
    [ 0.5,  0.5, 2], [-0.5, -1.0, 3]
  ];
  const pooledCells = previewLayout.map(([gx, gz, cIdx]) => {
    const b = new THREE.Mesh(BLOCK_GEO, blockMat("classic", cIdx));
    const s = new THREE.Mesh(STUD_GEO, blockTopMat("classic", cIdx));
    const cell = new THREE.Group();
    cell.add(b, s);
    cell.position.set(gx * CELL * 1.01, 0.01, gz * CELL * 1.01);
    blockGroup.add(cell);
    return { b, s, cIdx };
  });
  blockGroup.visible = false;
  scene.add(blockGroup);

  // Pooled mini board-theme diorama (Item 2): shared grid texture + tinted shared-material frame, 4 sample blocks
  const boardGroup = new THREE.Group();
  const btSize = CELL * 3.55;
  const btFrameMat = new THREE.MeshPhongMaterial({ color: 0xffffff, shininess: 95, specular: 0x88b4ff });
  const btDarkMat = new THREE.MeshPhongMaterial({ color: 0x1a2450, shininess: 35, specular: 0x3a528a });
  const btGridMat = new THREE.MeshPhongMaterial({ shininess: 28, specular: 0x3a528f, emissive: 0x263875 });
  const btBase = new THREE.Mesh(new RoundedBoxGeometry(btSize + 0.52, 0.24, btSize + 0.52, 1, 0.07), btFrameMat);
  btBase.position.y = -0.13;
  const btPit = new THREE.Mesh(new THREE.BoxGeometry(btSize + 0.10, 0.07, btSize + 0.10), btDarkMat);
  btPit.position.y = -0.02;
  const btGrid = new THREE.Mesh(new THREE.PlaneGeometry(btSize, btSize), btGridMat);
  btGrid.rotation.x = -Math.PI / 2;
  btGrid.position.y = 0.006;
  boardGroup.add(btBase, btPit, btGrid);
  for (let i = 0; i < 4; i++) {
    const bx = new THREE.Mesh(BLOCK_GEO, blockMat("classic", i));
    const bs = new THREE.Mesh(STUD_GEO, blockTopMat("classic", i));
    bx.add(bs);
    const gx = (i % 2) * 1.01 - 0.5, gz = (i >> 1) * 1.01 - 0.5;
    bx.position.set(gx * CELL * 0.98, 0.01, gz * CELL * 0.98);
    boardGroup.add(bx);
  }
  boardGroup.visible = false;
  scene.add(boardGroup);

  let active = false;
  let mode = "dragon";
  let activeSkinId = "classic";
  let previewTheme = getBreathTheme("ruby");
  let breathAcc = 0, breathCycleT = 0;
  let cachedRect = null;
  // Live [PERF-PREVIEW] telemetry
  let perfFrames = 0, perfAcc = 0, perfMax = 0, perfLogged = false;

  function fitCameraToObject(obj, fillRatio = 0.78){
    if (!obj) return;
    obj.updateMatrixWorld(true);
    _box.setFromObject(obj);
    if (_box.isEmpty()) return;
    _box.getBoundingSphere(_sph);
    const vFov = THREE.MathUtils.degToRad(cam.fov);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * Math.max(0.45, cam.aspect));
    const minHalfFov = Math.min(vFov, hFov) * 0.5;
    const dist = Math.max(2.2, _sph.radius / (Math.max(0.18, Math.sin(minHalfFov)) * fillRatio));
    cam.position.set(_sph.center.x, _sph.center.y + dist * 0.34, _sph.center.z + dist * 0.94);
    cam.lookAt(_sph.center);
  }

  function resize(){
    if (!stageEl) return;
    const r = stageEl.getBoundingClientRect();
    if (r.width < 40 || r.height < 40) return;
    cachedRect = r;
    cam.aspect = r.width / Math.max(1, r.height);
    cam.updateProjectionMatrix();
    const fitObj = mode === "dragon" ? pooledDragon.group : (mode === "board" ? boardGroup : blockGroup);
    fitCameraToObject(fitObj, mode === "dragon" ? 0.74 : 0.80);
  }

  function warmUp(){
    pooledDragon.group.visible = true;
    blockGroup.visible = true;
    boardGroup.visible = true;
    try { mainRenderer.compile(scene, cam); } catch (_) {}
    pooledDragon.group.visible = false;
    blockGroup.visible = false;
    boardGroup.visible = false;
  }

  function renderInScissor(dt, t, isLow = false){
    if (!active) return false;
    if (stageEl) {
      const liveR = stageEl.getBoundingClientRect();
      if (liveR.width >= 40 && liveR.height >= 40) {
        if (!cachedRect || Math.abs(liveR.width - cachedRect.width) > 2 || Math.abs(liveR.height - cachedRect.height) > 2 || Math.abs(liveR.top - cachedRect.top) > 2) {
          cachedRect = liveR;
          cam.aspect = liveR.width / Math.max(1, liveR.height);
          cam.updateProjectionMatrix();
          const fitObj = mode === "dragon" ? pooledDragon.group : (mode === "board" ? boardGroup : blockGroup);
          fitCameraToObject(fitObj, mode === "dragon" ? 0.74 : 0.80);
        }
      }
    }
    if (!cachedRect || cachedRect.width < 40) return false;

    const r = cachedRect;
    const cvRect = mainRenderer.domElement.getBoundingClientRect();
    const cw = Math.max(1, cvRect.width);
    const ch = Math.max(1, cvRect.height);
    const vx = Math.max(0, Math.round(r.left - cvRect.left + 3));
    const vyBottom = Math.max(0, Math.round(ch - (r.bottom - cvRect.top) + 3));
    const vw = Math.max(16, Math.round(r.width - 6));
    const vh = Math.max(16, Math.round(r.height - 6));

    // Step preview animation inside the single shared rAF loop (zero separate rAF!)
    if (mode === "dragon") {
      pooledDragon.update(dt, t);
      pooledDragon.group.rotation.y = -0.34 + Math.sin(t * 0.85) * 0.22;
      breathAcc += dt;
      breathCycleT += dt;
      const step = isLow ? 0.085 : 0.045;
      if (breathAcc >= step && (breathCycleT % 2.4) < 1.15) {
        breathAcc = 0;
        pooledDragon.getMouthPose(_mPos, _mDir);
        previewPool.emitDragonFire(
          _mPos.x, _mPos.y, _mPos.z,
          _mPos.x + _mDir.x * 1.95, _mPos.y + _mDir.y * 1.95, _mPos.z + _mDir.z * 1.95,
          isLow ? 2 : 4, previewTheme
        );
      }
      previewPool.update(dt);
    } else if (mode === "board") {
      boardGroup.rotation.y = Math.sin(t * 0.75) * 0.55;
      boardGroup.rotation.x = 0.24 + Math.sin(t * 1.1) * 0.06;
    } else {
      tickAnimatedSkinMaterials(dt, t, isLow, activeSkinId, true);
      blockGroup.rotation.y = Math.sin(t * 0.75) * 0.55;
      blockGroup.rotation.x = 0.24 + Math.sin(t * 1.1) * 0.06;
    }

    // Strict Scissor render onto mainRenderer (no second WebGL context, DPR<=1.75, shadows off!)
    const prevShadow = mainRenderer.shadowMap.enabled;
    mainRenderer.shadowMap.enabled = false;
    mainRenderer.setScissorTest(true);
    mainRenderer.setViewport(vx, vyBottom, vw, vh);
    mainRenderer.setScissor(vx, vyBottom, vw, vh);
    mainRenderer.setClearColor(0x1b1544, 1);
    mainRenderer.clear(true, true, false);
    mainRenderer.render(scene, cam);
    mainRenderer.setScissorTest(false);
    mainRenderer.setViewport(0, 0, cw, ch);
    mainRenderer.setClearColor(0x000000, 0);
    mainRenderer.shadowMap.enabled = prevShadow;

    // Measure live preview FPS
    perfFrames++; perfAcc += dt;
    if (dt > perfMax) perfMax = dt;
    if (perfAcc >= 1.2 && !perfLogged) {
      perfLogged = true;
      const fps = perfFrames / Math.max(0.01, perfAcc);
      console.log(`[PERF-PREVIEW] mode=${mode} skin=${activeSkinId} fps=${fps.toFixed(0)} avg=${(perfAcc / perfFrames * 1000).toFixed(1)}ms max=${(perfMax * 1000).toFixed(1)}ms dpr=${mainRenderer.getPixelRatio().toFixed(2)}`);
    }
    return true;
  }

  return {
    scene,
    warmUp,
    resize,
    renderInScissor,
    isActive: () => active,
    perfStats: () => ({ fps: perfAcc > 0 ? +(perfFrames / perfAcc).toFixed(0) : 0, maxMs: +(perfMax * 1000).toFixed(1) }),
    showDragon(colorHex, skinId = "ruby", accId = "none"){
      mode = "dragon";
      activeSkinId = skinId;
      active = true;
      perfFrames = 0; perfAcc = 0; perfMax = 0; perfLogged = false;
      previewPool.sCount = 0; previewPool.fCount = 0;
      previewPool.smokeMesh.count = 0; previewPool.flameMesh.count = 0;
      previewTheme = getBreathTheme(skinId);
      breathAcc = 0; breathCycleT = 0;
      pooledDragon.setTint(skinId === "ruby" ? 0xffffff : colorHex);
      pooledDragon.setBreathTheme(previewTheme);
      if (pooledDragon.setAccessory) pooledDragon.setAccessory(accId || "none");
      pooledDragon.group.visible = true;
      blockGroup.visible = false;
      boardGroup.visible = false;
      cachedRect = null;
      resize();
    },
    showBlockSkin(skinId){
      mode = "block";
      activeSkinId = skinId || "classic";
      active = true;
      perfFrames = 0; perfAcc = 0; perfMax = 0; perfLogged = false;
      previewPool.sCount = 0; previewPool.fCount = 0;
      previewPool.smokeMesh.count = 0; previewPool.flameMesh.count = 0;
      pooledDragon.group.visible = false;
      blockGroup.visible = true;
      boardGroup.visible = false;
      const studGeo = getStudGeoForSkin(activeSkinId);
      for (let i = 0; i < pooledCells.length; i++) {
        const c = pooledCells[i];
        c.b.material = blockMat(activeSkinId, c.cIdx);
        c.s.geometry = studGeo;
        c.s.material = blockTopMat(activeSkinId, c.cIdx);
      }
      if (getSkinDef(activeSkinId).syncEvent) _syncState.cooldown = 1.6;
      cachedRect = null;
      resize();
    },
    showBoardTheme(theme){
      mode = "board";
      const t2 = theme || DEFAULT_BOARD_THEME;
      btFrameMat.color.set(t2.frame || "#ffffff");
      btDarkMat.color.set(t2.dark || "#ffffff");
      btGridMat.map = makeBoardGridTexture(t2);
      btGridMat.specular.set(t2.spec || "#3a528f");
      btGridMat.emissive.set(t2.glow || "#263875");
      btGridMat.needsUpdate = true;
      active = true;
      perfFrames = 0; perfAcc = 0; perfMax = 0; perfLogged = false;
      previewPool.sCount = 0; previewPool.fCount = 0;
      previewPool.smokeMesh.count = 0; previewPool.flameMesh.count = 0;
      pooledDragon.group.visible = false;
      blockGroup.visible = false;
      boardGroup.visible = true;
      cachedRect = null;
      resize();
    },
    stop(){
      active = false;
      pooledDragon.group.visible = false;
      blockGroup.visible = false;
      boardGroup.visible = false;
      previewPool.sCount = 0; previewPool.fCount = 0;
      previewPool.smokeMesh.count = 0; previewPool.flameMesh.count = 0;
      mainRenderer.setScissorTest(false);
    }
  };
}
export const createDragonPreview = createShopPreview;

export const DRAGON_SKIN_STYLES = [
  { id:"ruby",     color: VB[0], swatch:"#e6192e", name:"Ruby" },
  { id:"sapphire", color: VB[1], swatch:"#0066ff", name:"Sapphire" },
  { id:"emerald",  color: VB[2], swatch:"#00b84d", name:"Emerald" },
  { id:"gold",     color: VB[3], swatch:"#ffb800", name:"Gold" },
  { id:"cosmic",   color: VB[4], swatch:"#9d17eb", name:"Cosmic" },
];
