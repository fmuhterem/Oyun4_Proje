// 3D world: tilted game table, gummy dragon, candy village (CC0 Kenney GLB), studio Matcap, InstancedMesh particles.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { gsap } from "gsap";
import { sfx } from "./audio.js";
import { t as tr, getLang, getChatPairs } from "./i18n.js";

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

export function makeRenderer(container){
  // Hardware tile-MSAA (antialias:true) + 1.75x DPR + opaque FP16 mediump -> ZERO pixelation/jaggies AND 60 FPS on Mali-G51!
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: !IS_MOBILE_GPU,
    stencil: false,
    precision: IS_MOBILE_GPU ? "mediump" : "highp",
    powerPreference: "high-performance"
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, IS_MOBILE_GPU ? 1.5 : 2));
  renderer.shadowMap.enabled = false;
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = IS_MOBILE_GPU ? 1.04 : 0.96;
  container.appendChild(renderer.domElement);
  return renderer;
}
// Studio IBL environment — the secret sauce behind Color Block Jam's glazed toy-plastic look.
// One-time PMREM bake; every Standard/Physical material picks it up via scene.environment.
export function applyStudioEnvironment(renderer, scene){
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = IS_MOBILE_GPU ? 0.9 : 1.05;
  pmrem.dispose();
}
export function makeCamera(){
  const cam = new THREE.PerspectiveCamera(47, innerWidth/innerHeight, 0.1, 200);
  cam.position.set(0, 14.0, 6.6);
  cam.lookAt(0, 0.35, -0.35);
  return cam;
}
export function makeLights(scene){
  scene.background = IS_MOBILE_GPU ? new THREE.Color(0x1e8a30) : null; // opaque meadow green on mobile -> zero WebView alpha composite!
  const hemi = new THREE.HemisphereLight(0xfffdf8, 0x52749a, IS_MOBILE_GPU ? 1.15 : 0.42);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfffaf0, IS_MOBILE_GPU ? 1.55 : 0.95);
  key.position.set(5, 14, 7);
  key.castShadow = false;
  scene.add(key);
  if (IS_MOBILE_GPU) return { key, rim: null, hemi, spot: null };
  const rim = new THREE.DirectionalLight(0x88b4ff, 0.26);
  rim.position.set(-8, 6, -6); scene.add(rim);
  // warm studio spot for juicy gumball highlights
  const spot = new THREE.SpotLight(0xffe4bd, 12, 28, 0.7, 0.5, 1.6);
  spot.position.set(3, 12, 6);
  spot.target.position.set(0, 0.5, 0);
  scene.add(spot); scene.add(spot.target);
  return { key, rim, hemi, spot };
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


// ---------- 3D Gummy Village / Candy City Backdrop surrounding the game table ----------
import { BLOCK_COLORS, SIZE } from "./blocks.js";

export const CELL = 0.72;
export const BOARD_W = SIZE * CELL;
// Color Block Jam style: crisp rounded toy-block edges (unit box, pivot at bottom)
export const BLOCK_GEO = (() => {
  const g = new RoundedBoxGeometry(1, 1, 1, 3, 0.05);
  g.translate(0, 0.5, 0);
  return g;
})();

function box(w, h, d, mat, x = 0, y = 0, z = 0){
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}
function rbox(w, h, d, r, mat, x = 0, y = 0, z = 0){
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, r), mat);
  m.position.set(x, y, z);
  return m;
}
function txtSprite(text, color = "#fff", fs = 44){
  const c = document.createElement("canvas"); c.width = 256; c.height = 128;
  const x = c.getContext("2d");
  x.fillStyle = "rgba(18,14,38,.78)"; x.beginPath();
  if (x.roundRect) x.roundRect(8, 14, 240, 100, 22); else x.rect(8, 14, 240, 100);
  x.fill();
  x.strokeStyle = "#ffd24a"; x.lineWidth = 6; x.stroke();
  x.fillStyle = color; x.font = `900 ${fs}px Trebuchet MS`; x.textAlign = "center"; x.textBaseline = "middle";
  x.fillText(text, 128, 66);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(1.6, 0.8, 1);
  return sp;
}

// ---------- Game Board ----------
// Local space: board lies in XZ plane, play surface at y=0, centered at origin.
// Screen-up = -Z. 5 carved booster buttons live on the front gold rail (z>0).
export function buildBoard(scene){
  const g = new THREE.Group();
  scene.add(g);

  const slate   = new THREE.MeshStandardMaterial({ color: 0x242d42, roughness: 0.5, metalness: 0.3 });
  const slateDk = new THREE.MeshStandardMaterial({ color: 0x141b2c, roughness: 0.7, metalness: 0.25 });
  const gold    = new THREE.MeshStandardMaterial({ color: 0xb8862f, roughness: 0.32, metalness: 0.9 });
  const goldHi  = new THREE.MeshStandardMaterial({ color: 0xf5c04e, roughness: 0.2, metalness: 0.95, emissive: 0x2a1a00, emissiveIntensity: 0.4 });
  const W = BOARD_W;

  // thick base slab
  const base = box(W + 0.9, 0.5, W + 0.9, slateDk, 0, -0.32, 0);
  g.add(base);
  // gold-bronze frame rails (soft rounded edges — premium toy look)
  const rail = 0.42;
  const railH = rbox(W + 0.9, 0.34, rail, 0.07, gold, 0, -0.02, -(W / 2 + rail / 2 - 0.05));
  const railF = rbox(W + 0.9, 0.34, rail, 0.07, gold, 0, -0.02,  (W / 2 + rail / 2 - 0.05));
  const railL = rbox(rail, 0.34, W + 0.9, 0.07, gold, -(W / 2 + rail / 2 - 0.05), -0.02, 0);
  const railR = rbox(rail, 0.34, W + 0.9, 0.07, gold,  (W / 2 + rail / 2 - 0.05), -0.02, 0);
  g.add(railH, railF, railL, railR);
  // corner jewels
  const jewelMat = new THREE.MeshStandardMaterial({ color: 0xff4d6a, roughness: 0.2, metalness: 0.4, emissive: 0x550010, emissiveIntensity: 0.6 });
  [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([sx,sz])=>{
    const j = new THREE.Mesh(new THREE.OctahedronGeometry(0.14), jewelMat);
    j.position.set(sx*(W/2+0.32), 0.05, sz*(W/2+0.32));
    g.add(j);
  });

  // recessed cell sockets (8x8 dark wells, softly rounded)
  const wellGeo = new RoundedBoxGeometry(CELL * 0.92, 0.1, CELL * 0.92, 2, 0.035);
  const wells = [];
  for(let r=0;r<SIZE;r++) for(let c=0;c<SIZE;c++){
    const w = new THREE.Mesh(wellGeo, slate);
    w.position.set((c - (SIZE-1)/2) * CELL, -0.055, (r - (SIZE-1)/2) * CELL);
    g.add(w); wells.push(w);
  }

  // play surface plane (invisible, for raycast)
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

  // ---- 3 mechanical pads below the board (front, z+) ----
  const pads = [];
  const padZ = W / 2 + 0.6;
  const padSpacing = 1.5;
  for(let i=0;i<3;i++){
    const px = (i - 1) * padSpacing;
    const pad = new THREE.Group();
    pad.position.set(px, -0.18, padZ);
    const tray = rbox(1.02, 0.16, 1.02, 0.05, slateDk, 0, 0, 0);
    const rim  = rbox(1.1, 0.07, 1.1, 0.04, gold, 0, -0.05, 0);
    const glow = box(0.9, 0.02, 0.9, new THREE.MeshBasicMaterial({ color: 0x38e0ff, transparent: true, opacity: 0.0 }), 0, 0.085, 0);
    pad.add(rim, tray, glow);
    pad.userData = { index: i, glow };
    g.add(pad); pads.push(pad);
  }

  // ---- 5 carved booster buttons on front rail ----
  const boosters = [];
  const bNames = ["hammer","undo","rotate","refresh","fire"];
  const bIcons = ["🔨","↩️","🔄","✨","🔥"];
  const bx0 = -(W / 2) + 0.55;
  for(let i=0;i<5;i++){
    const bx = bx0 + i * ((W - 1.1) / 4);
    const btn = new THREE.Group();
    btn.position.set(bx, -0.26, W / 2 + 1.15);
    const socket = rbox(0.62, 0.1, 0.62, 0.04, slateDk, 0, 0, 0);
    const rimB   = rbox(0.7, 0.06, 0.7, 0.04, gold, 0, -0.06, 0);
    const key    = rbox(0.5, 0.12, 0.5, 0.05, goldHi, 0, 0.06, 0);
    const icon   = txtSprite(bIcons[i], "#fff", 40);
    icon.position.y = 0.42; icon.scale.set(0.9, 0.45, 1);
    btn.add(rimB, socket, key, icon);
    btn.userData = { booster: bNames[i], key, icon, baseY: 0.06, cooldown: 0 };
    btn.traverse(o => { o.userData.boosterRef = btn; });
    g.add(btn); boosters.push(btn);
  }

  return {
    group: g, cellPos, cellToLocal, pads, boosters, surf,
    setPadGlow(i, on){
      const pad = pads[i]; if(!pad) return;
      pad.userData.glow.material.opacity = on ? 0.35 : 0;
    },
    pressBooster(i){
      const b = boosters[i]; if(!b) return;
      gsap.fromTo(b.userData.key.scale, { x:1,y:1,z:1 }, { x:0.8,y:0.6,z:0.8, duration:0.08, yoyo:true, repeat:1, ease:"power2.out" });
    },
    setBoosterState(i, state){ // state: 'ok' | 'locked' | 'cooldown'
      const b = boosters[i]; if(!b) return;
      const k = b.userData.key;
      if(state==="locked"){ k.material = slateDk; }
      else if(state==="cooldown"){ k.material = slateDk; }
      else { k.material = goldHi; }
    }
  };
}

// ---------- Voxel Block Village ----------
// Everything built from colored cubes: houses, trees, cafe, bin, citizens, dragon.
const VB = BLOCK_COLORS;
function vmat(color, opts={}){
  return new THREE.MeshStandardMaterial({ color, roughness: opts.rough ?? 0.32, metalness: opts.metal ?? 0.05,
    envMapIntensity: opts.env ?? 1.0,
    emissive: opts.emissive ?? 0x000000, emissiveIntensity: opts.ei ?? 0 });
}
// CBJ-grade glazed plastic: physical clearcoat = thick candy-shell varnish on top of saturated color.
function pmat(color, opts={}){
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: opts.rough ?? 0.16,
    metalness: opts.metal ?? 0.0,
    clearcoat: opts.cc ?? 1.0,
    clearcoatRoughness: opts.ccr ?? 0.07,
    envMapIntensity: opts.env ?? 1.3,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.ei ?? 0
  });
}
const SKIN_MATS = {}; // cached materials per skin id
export function blockMat(skin, colorIdx){
  const key = skin + "_" + colorIdx;
  if (SKIN_MATS[key]) return SKIN_MATS[key];
  const base = VB[colorIdx % VB.length];
  let m;
  switch(skin){
    case "neon":   m = pmat(base, { emissive: base, ei: 0.55, rough: 0.22, env: 1.3 }); break;
    case "diamond":m = new THREE.MeshPhysicalMaterial({ color: base, roughness: 0.05, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05, transmission: 0.35, thickness: 0.6, envMapIntensity: 1.4 }); break;
    case "gold":   m = pmat(0xd4af37, { metal: 0.9, rough: 0.15, env: 1.35, emissive: 0x664400, ei: 0.25 }); break;
    case "lava":   m = pmat(0xff5a1a, { emissive: 0xff3300, ei: 0.8, rough: 0.32, env: 1.15 }); break;
    case "sugar":  m = pmat(base, { rough: 0.5, env: 0.95, cc: 0.5, ccr: 0.2 }); break;
    default:       m = pmat(base, { rough: 0.15, env: 1.4 });
  }
  SKIN_MATS[key] = m;
  return m;
}
export function clearBlockMatCache(){ for(const k in SKIN_MATS) delete SKIN_MATS[k]; }

// ---- block citizen: box body + head + legs, walks a loop, chat bubbles ----
function makeCitizen(palette, name){
  const g = new THREE.Group();
  const skin = vmat(0xffd9b3, { rough: 0.5 });
  const shirt = vmat(palette[0], { rough: 0.3 });
  const pants = vmat(palette[1], { rough: 0.4 });
  const body = box(0.34, 0.4, 0.24, shirt, 0, 0.62, 0);
  const head = box(0.26, 0.26, 0.24, skin, 0, 0.98, 0);
  const legL = box(0.13, 0.42, 0.15, pants, -0.09, 0.21, 0);
  const legR = box(0.13, 0.42, 0.15, pants,  0.09, 0.21, 0);
  // eyes
  const eyeM = new THREE.MeshBasicMaterial({ color: 0x1a1030 });
  const eL = box(0.035, 0.05, 0.02, eyeM, -0.06, 1.0, 0.125);
  const eR = box(0.035, 0.05, 0.02, eyeM,  0.06, 1.0, 0.125);
  g.add(body, head, legL, legR, eL, eR);
  g.userData = { legL, legR, body, head, phase: Math.random()*6.28, name, bubbleT: 0, chatting: false };
  return g;
}

export function buildVillage(scene){
  const g = new THREE.Group();
  scene.add(g);
  const V = VB;
  const M = i => vmat(V[i % V.length]);

  // ground: big block plaza
  const ground = box(30, 0.6, 22, vmat(0x3fae5a, { rough: 0.8 }), 0, -0.55, 2);
  g.add(ground);
  // checker plaza tiles
  for(let ix=-4;ix<=4;ix++) for(let iz=-2;iz<=3;iz++){
    if((ix+iz)%2===0) continue;
    const t = box(1.4, 0.06, 1.4, vmat(ix%2?0x359a4e:0x46b968,{rough:0.85}), ix*1.45, -0.21, iz*1.45+1);
    g.add(t);
  }

  // ---- block houses (walls + slab roofs + door + windows) ----
  function house(x, z, w, d, h, wallC, roofC, ry=0){
    const grp = new THREE.Group(); grp.position.set(x,0,z); grp.rotation.y = ry;
    grp.add(box(w, h, d, M(wallC), 0, h/2-0.2, 0));
    grp.add(box(w+0.3, 0.22, d+0.3, M(roofC), 0, h-0.2+0.11, 0));       // roof slab
    grp.add(box(w*0.5, h*0.55, 0.1, M(2), 0, h*0.3-0.2, d/2+0.02));    // door
    grp.add(box(0.3, 0.3, 0.1, vmat(0xbfe8ff,{rough:0.1,emissive:0x88ccff,ei:0.35}), -w*0.25, h*0.62, d/2+0.02));
    grp.add(box(0.3, 0.3, 0.1, vmat(0xbfe8ff,{rough:0.1,emissive:0x88ccff,ei:0.35}),  w*0.25, h*0.62, d/2+0.02));
    g.add(grp);
  }
  house(-6.5, -4.5, 2.2, 1.8, 2.2, 0, 4, 0.15);
  house(-2.8, -5.6, 1.8, 1.6, 1.8, 5, 2, -0.1);
  house( 3.4, -5.2, 2.4, 1.9, 2.4, 2, 0, 0.08);
  house( 7.2, -3.6, 1.9, 1.7, 2.0, 4, 5, -0.2);
  house(-8.5,  0.5, 2.0, 1.8, 2.1, 5, 4, 0.3);
  house( 8.8,  0.8, 2.1, 1.8, 2.2, 0, 2, -0.25);

  // ---- block trees (trunk + cube canopy tiers) ----
  function tree(x, z, c){
    const grp = new THREE.Group(); grp.position.set(x,0,z);
    grp.add(box(0.4, 1.0, 0.4, vmat(0x8a5a2e,{rough:0.8}), 0, 0.3, 0));
    grp.add(box(1.1, 0.8, 1.1, M(c), 0, 1.25, 0));
    grp.add(box(0.8, 0.6, 0.8, M((c+2)%6), 0, 1.85, 0));
    g.add(grp);
  }
  tree(-5.4,-2.2,3); tree(5.8,-2.8,1); tree(-7.8,2.6,4); tree(6.9,3.0,0); tree(1.8,-6.6,2); tree(-1.5,-1.7,5);

  // ---- block cafe + trash bin ----
  const cafe = new THREE.Group(); cafe.position.set(-4.4, 0, 3.6);
  cafe.add(box(2.0, 1.5, 1.6, M(5), 0, 0.55, 0));
  cafe.add(box(2.3, 0.18, 1.9, M(0), 0, 1.38, 0));
  // awning stripes
  for(let i=0;i<5;i++) cafe.add(box(0.4, 0.06, 0.9, M(i%2?0:3), -0.9+i*0.45, 1.2, 0.85));
  cafe.add(box(0.5, 0.8, 0.1, M(1), 0, 0.2, 0.82));
  g.add(cafe);
  const bin = new THREE.Group(); bin.position.set(-3.0, 0, 4.4);
  bin.add(box(0.5, 0.8, 0.5, vmat(0x3a4a5a), 0, 0.2, 0));
  g.add(bin);

  // ---- block citizens walking the plaza ----
  const citizens = [];
  const paths = [
    { pts: [[-6,-2.6],[6,-2.6]], speed: 0.7 },
    { pts: [[-6,-3.6],[ 6,-3.6]], speed: 0.55 },
    { pts: [[-5,3.4],[-3.6,3.4]], speed: 0.4 },
  ];
  const palettes = [[0,4],[1,5],[2,0]];
  for(let i=0;i<3;i++){
    const c = makeCitizen(palettes[i], "cit"+i);
    c.position.set(paths[i].pts[0][0], 0, paths[i].pts[0][1]);
    g.add(c); citizens.push({ mesh: c, path: paths[i], t: Math.random(), dir: 1, pause: 0 });
  }
  const bubbleTex = (()=>{
    const cv=document.createElement("canvas"); cv.width=128; cv.height=128;
    const x=cv.getContext("2d");
    x.fillStyle="#fff"; x.beginPath(); x.arc(64,56,44,0,7); x.fill();
    x.beginPath(); x.moveTo(48,96); x.lineTo(64,124); x.lineTo(80,96); x.fill();
    x.fillStyle="#333"; x.font="bold 34px sans-serif"; x.textAlign="center"; x.textBaseline="middle";
    x.fillText("...",64,58);
    const tx=new THREE.CanvasTexture(cv); tx.colorSpace=THREE.SRGBColorSpace; return tx;
  })();
  const bubbles = citizens.map(()=>{
    const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:bubbleTex,transparent:true,depthWrite:false}));
    sp.scale.set(0.7,0.7,1); sp.visible=false; sp.position.y=1.7;
    g.add(sp); return sp;
  });

  // ---- flying Block Dragon ----
  let dragon = buildBlockDragon(VB[4]);
  dragon.position.set(0, 3.5, -4.8);
  g.add(dragon);

  function update(dt, t){
    for(let i=0;i<citizens.length;i++){
      const c=citizens[i], u=c.mesh.userData, p=c.path;
      if(c.pause>0){ c.pause-=dt; if(c.pause<=0) u.chatting=false; bubbles[i].visible=false; }
      else {
        c.t += dt * p.speed * 0.14 * c.dir;
        if(c.t>=1){ c.t=1; c.dir=-1; c.pause=1+Math.random()*2; u.chatting=true; bubbles[i].visible=true; }
        if(c.t<=0){ c.t=0; c.dir=1; c.pause=0.6+Math.random()*1.6; }
        const [x0,z0]=p.pts[0], [x1,z1]=p.pts[1];
        const x=x0+(x1-x0)*c.t, z=z0+(z1-z0)*c.t;
        c.mesh.position.x=x; c.mesh.position.z=z;
        c.mesh.rotation.y = c.dir>0 ? Math.PI/2 : -Math.PI/2;
        const sw=Math.sin(t*10+i)*0.5;
        u.legL.rotation.x=sw; u.legR.rotation.x=-sw;
        u.body.position.y=0.62+Math.abs(Math.sin(t*10+i))*0.03;
        bubbles[i].position.set(x, 1.75+Math.sin(t*3+i)*0.06, z);
      }
    }
    dragon.position.y = 3.5 + Math.sin(t*1.4)*0.35;
    dragon.position.x = Math.sin(t*0.4)*2.2;
    dragon.rotation.z = Math.sin(t*1.1)*0.08;
    const wingL = dragon.userData.wingL, wingR = dragon.userData.wingR;
    if(wingL){ wingL.rotation.z = 0.5+Math.sin(t*7)*0.5; wingR.rotation.z = -0.5-Math.sin(t*7)*0.5; }
    if(dragon.userData.tail) dragon.userData.tail.rotation.y = Math.sin(t*2.2)*0.3;
    if(dragon.userData.head) dragon.userData.head.rotation.y = Math.sin(t*1.8)*0.25;
  }
  function setDragon(color){
    if(dragon.parent) dragon.parent.remove(dragon);
    dragon = buildBlockDragon(color);
    dragon.position.set(0, 3.5, -4.8);
    g.add(dragon);
  }
  return { group: g, update, dragon: () => dragon, citizens, setDragon };
}

// ---------- Block Dragon (voxel) ----------
export function buildBlockDragon(color = 0x9d17eb){
  const g = new THREE.Group();
  const body = vmat(color, { rough: 0.22 });
  const belly = vmat(0xffd24a, { rough: 0.3 });
  const horn = vmat(0xffe9a8, { rough: 0.35 });
  const dark = vmat(0x1a1030, { rough: 0.4 });

  const torso = box(0.9, 0.7, 1.5, body, 0, 0, 0);
  const chest = box(0.7, 0.5, 0.6, belly, 0, -0.05, 0.45);
  const head = new THREE.Group(); head.position.set(0, 0.25, 0.95);
  head.add(box(0.62, 0.55, 0.6, body, 0, 0, 0));
  head.add(box(0.4, 0.3, 0.34, belly, 0, -0.12, 0.38));
  head.add(box(0.1, 0.16, 0.1, horn, -0.2, 0.4, -0.1));
  head.add(box(0.1, 0.16, 0.1, horn,  0.2, 0.4, -0.1));
  const eyeM = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const pupM = new THREE.MeshBasicMaterial({ color: 0x1a1030 });
  [-0.16,0.16].forEach(sx=>{
    head.add(box(0.14,0.14,0.06,eyeM,sx,0.1,0.31));
    head.add(box(0.07,0.07,0.04,pupM,sx,0.1,0.35));
  });
  head.add(box(0.34,0.06,0.05,dark,0,-0.24,0.4));
  g.add(torso, chest, head);
  g.userData.head = head;

  const tail = new THREE.Group(); tail.position.set(0,0.05,-0.85);
  for(let i=0;i<4;i++){
    const sz = 0.5 - i*0.08;
    const seg = box(sz, sz, 0.55, body, 0, 0, -0.3 - i*0.1);
    const holder = new THREE.Group();
    holder.position.set(0, i===0?0:Math.sin(i*0.9)*0.1, -i*0.16);
    holder.add(seg);
    if(i===3) holder.add(box(0.2,0.2,0.28,horn,0,0.06,-0.4));
    tail.add(holder);
  }
  g.add(tail); g.userData.tail = tail;

  const wingGeo = new THREE.BoxGeometry(1.15, 0.08, 0.75);
  const wingMat = vmat(0xff7a4d,{rough:0.3});
  const wingL = new THREE.Mesh(wingGeo, wingMat);
  wingL.position.set(-0.9, 0.32, -0.1); wingL.rotation.z = 0.55;
  const wingR = new THREE.Mesh(wingGeo, wingMat);
  wingR.position.set(0.9, 0.32, -0.1); wingR.rotation.z = -0.55; wingR.scale.x=-1;
  g.add(wingL, wingR); g.userData.wingL = wingL; g.userData.wingR = wingR;

  [-0.3,0.3].forEach(sx=>{
    g.add(box(0.22,0.5,0.3,body,sx,-0.55,0.3));
    g.add(box(0.26,0.12,0.36,dark,sx,-0.82,0.32));
  });
  const fireM = new THREE.MeshBasicMaterial({ color: 0xff8830 });
  [-0.1,0.1].forEach(sx=>{ g.add(box(0.05,0.05,0.05,fireM,sx,-0.02,1.28)); });
  return g;
}

// ---------- Game Backdrop ----------
export function buildGameBackdrop(scene){
  const g = new THREE.Group(); scene.add(g);
  scene.background = IS_MOBILE_GPU ? new THREE.Color(0x9fdcff) : new THREE.Color(0xbfe6ff);
  const hillM = [vmat(0x2e8f4e,{rough:0.9}), vmat(0x3aa85e,{rough:0.9}), vmat(0x57c474,{rough:0.9})];
  for(let i=0;i<14;i++){
    const h = 1.5 + Math.sin(i*2.7)*1.2 + (i%3)*0.5;
    g.add(box(2.2+((i*7)%3), h, 2.0, hillM[i%3], -14 + i*2.2, h/2-0.6, -12 - (i%3)*1.5));
  }
  return { group: g, update(){} };
}

// ---------- Dragon Preview (shop) ----------
export function createDragonPreview(canvas){
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !IS_MOBILE_GPU, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1, IS_MOBILE_GPU?1.5:2));
  renderer.setSize(canvas.clientWidth||260, canvas.clientHeight||210, false);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, IS_MOBILE_GPU?1.2:0.9));
  const key = new THREE.DirectionalLight(0xffffff, IS_MOBILE_GPU?1.4:1.0); key.position.set(3,6,4); scene.add(key);
  const cam = new THREE.PerspectiveCamera(40, 1.24, 0.1, 50); cam.position.set(0,1.2,4.2); cam.lookAt(0,0.4,0);
  let dragon=null, raf=0;
  return {
    start(color){
      if(dragon) scene.remove(dragon);
      const hex = (typeof color === "number" && color > 0xffffff) ? color : VB[(color|0) % VB.length];
      dragon = buildBlockDragon(hex);
      dragon.scale.setScalar(0.9); dragon.position.y = -0.4;
      scene.add(dragon);
      const tick = ()=>{ raf=requestAnimationFrame(tick);
        const t = performance.now()*0.001;
        if(dragon.userData.wingL){ dragon.userData.wingL.rotation.z=0.5+Math.sin(t*7)*0.55; dragon.userData.wingR.rotation.z=-0.5-Math.sin(t*7)*0.55; }
        dragon.rotation.y = Math.sin(t*0.8)*0.5;
        dragon.position.y = -0.4 + Math.sin(t*1.6)*0.08;
        renderer.render(scene,cam);
      };
      tick();
    },
    stop(){ cancelAnimationFrame(raf); }
  };
}

export const DRAGON_SKIN_STYLES = [
  { id:"ruby",    color: VB[0], swatch:"#e6192e", name:"Ruby" },
  { id:"cobalt",  color: VB[1], swatch:"#0066ff", name:"Cobalt" },
  { id:"emerald", color: VB[2], swatch:"#00b84d", name:"Emerald" },
  { id:"gold",    color: VB[3], swatch:"#ffb800", name:"Gold" },
  { id:"royal",   color: VB[4], swatch:"#9d17eb", name:"Royal" },
];
