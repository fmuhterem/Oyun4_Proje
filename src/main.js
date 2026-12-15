// Rocket Block 3D — Block Blast endless mode on the Gumball Farm skeleton.
// 8x8 voxel board · 3-piece tray · full rows/cols rocket to the sky · voxel village.
import * as THREE from "three";
import { gsap } from "gsap";
import {
  makeRenderer, makeCamera, makeLights, makeComposer, buildBoard, buildVillage,
  buildGameBackdrop, buildBlockDragon, createShopPreview, RocketParticlePool, DragonFireMelt, HammerSmash, LineClearBurstPool,
  BLOCK_GEO, STUD_GEO, GHOST_CELL_GEO, BRIDGE_X_GEO, BRIDGE_Z_GEO, BRIDGE_DIAG_GEO,
  CONTACT_SHADOW_GEO, CONTACT_SHADOW_MAT,
  INITIAL_PROFILE, getSavedQualityProfile, saveQualityProfile, profileMaxDpr,
  CELL, IS_MOBILE_GPU, clearBlockMatCache, applyStudioEnvironment, blockMat, blockTopMat
} from "./world.js";
import { makePieceMesh, makeBlockMesh, makeRocketBlock, setRocketBlockSkin, getMergedPieceGeo, SKIN_LIST } from "./pieces.js";
import {
  SIZE, SHAPES, BLOCK_COLORS, makeTray, rotateCells, dims, emptyGrid, canPlace,
  hasAnyMove, findClears, scoreFor, crush3x3, clearRandom
} from "./blocks.js";
import {
  save, persist, resetSave, addGold, addBooster, useBooster, buyBooster,
  BOOSTER_PRICES, DRAGON_SKINS, getActiveSkin, isSkinOwned, unlockSkin, selectSkin,
  rentSkin, clearRentedSkin, getBlockSkin, isBlockSkinOwned, unlockBlockSkin,
  selectBlockSkin, fillPiggy, smashPiggy, ads, iap,
  bgThemeOwned, bgThemeRentInfo, bgThemeMeta, rentBgTheme, ownBgTheme,
  selectBgTheme, activeBgThemeId, nowSecure
} from "./save.js";
import {
  initBgThemes, applyBgTheme, applyActiveTheme, previewBgTheme, previewBgThemeEnd,
  isPreviewing, listBgThemes, getBgTheme, getBgBundle, tickBgTheme,
  bgThemeStillValid, appliedBgId, setBgApplyHook
} from "./bgthemes.js";
import { createThemeEnv, renderThemeThumb } from "./themelib.js";
import { initAudio, sfx, setMuted } from "./audio.js";
import { analytics, ev } from "./analytics.js";
import { t, setLang, getLang, LANGS } from "./i18n.js";
import { IAP_PRODUCTS } from "./iap_config.js";

// ---------------- boot ----------------
const $ = id => document.getElementById(id);
const bootFill = $("bootFill"), bootLoader = $("bootLoader");
let bootP = 0;
const bootTick = setInterval(() => {
  bootP = Math.min(72, bootP + 4 + Math.random() * 7);
  bootFill.style.transform = `scaleX(${bootP / 100})`;
}, 120);
let bootFinished = false;
function bootDone(){
  if(bootFinished) return;
  bootFinished = true;
  clearInterval(bootTick);
  bootP = 100;
  bootFill.style.transform = "scaleX(1)";
  setTimeout(() => {
    bootLoader.classList.add("done");
    setTimeout(() => bootLoader.remove(), 700);
    showMenu();
  }, 250);
}
window.addEventListener("load", () => requestAnimationFrame(() => requestAnimationFrame(bootDone)));
setTimeout(bootDone, 6000); // safety

// ---------------- renderer / scene ----------------
const app = $("app");
const renderer = makeRenderer(app);
const scene = new THREE.Scene();
applyStudioEnvironment(renderer, scene);
const lights = makeLights(scene);
const backdrop = buildGameBackdrop(scene);
const village = buildVillage(scene);
const boardAPI = buildBoard(scene);
// Procedural 3D diorama backdrop (one WebGL context, merged vertex-colored geo)
const themeEnv = createThemeEnv(scene);
setBgApplyHook(id => themeEnv.applyTheme(id));
const rocketParticles = new RocketParticlePool(scene);
const dragonMelt = new DragonFireMelt(scene, { smoke: rocketParticles, flame: rocketParticles });
const lineBurst = new LineClearBurstPool(scene);
// Hammer reuses lineBurst crumbs/sparks/rings + rocketParticles smoke -> +1 draw call total!
const hammerSmash = new HammerSmash(scene, { burst: lineBurst, smoke: rocketParticles });
let hammerBusy = false;
let trayBusy = false;
const hammerSquash = { r: -1, c: -1, sxz: 1, sy: 1 };
const BOARD_Z = 0.0, BOARD_Y = 0.32;
boardAPI.group.position.set(0, BOARD_Y, BOARD_Z);

const GAME_TGT_V = new THREE.Vector3(0, -0.05, BOARD_Z + 1.05);
const MENU_TGT_V = new THREE.Vector3(0, 0.0, BOARD_Z + 0.55);
// Optional ?w=360&h=640 responsive simulator for testing any phone/tablet screen size
const _urlParams = typeof location !== "undefined" ? new URLSearchParams(location.search) : new URLSearchParams();
const SIM_W = parseInt(_urlParams.get("w") || "0", 10) || 0;
const SIM_H = parseInt(_urlParams.get("h") || "0", 10) || 0;
function getViewportSize(){
  return { w: SIM_W || window.innerWidth, h: SIM_H || window.innerHeight };
}
if (SIM_W && SIM_H) {
  for (const id of ["app", "hud", "bgFX"]) {
    const el = $(id);
    if (el) {
      el.style.width = SIM_W + "px";
      el.style.height = SIM_H + "px";
      el.style.left = "50%";
      el.style.top = "50%";
      el.style.transform = "translate(-50%,-50%)";
      el.style.right = "auto";
      el.style.bottom = "auto";
    }
  }
  const dock = $("boosterDock");
  if (dock) { dock.style.position = "absolute"; dock.style.width = Math.min(SIM_W * 0.92, 410) + "px"; }
}

const camera = makeCamera();
let composer = null;
try { composer = makeComposer(renderer, scene, camera); } catch (_) { composer = null; }
const camRig = { pos: new THREE.Vector3(), tgt: MENU_TGT_V.clone() };
camRig.pos.set(0, 12, 6); camera.position.copy(camRig.pos);
let camGoal = { pos: camRig.pos.clone(), tgt: MENU_TGT_V.clone() };

let renderDirty = true;
function markDirty(){ renderDirty = true; }
const _fitTgt = new THREE.Vector3();
const _fitPos = new THREE.Vector3();
function camTo(pos, tgt, dur = 0.7){
  camGoal.pos.copy(pos);
  camGoal.tgt.copy(tgt);
  markDirty();
  gsap.to(camRig.pos, { x: pos.x, y: pos.y, z: pos.z, duration: dur, ease: "power2.inOut", onUpdate: markDirty });
}
// 65-degree elevation camera: near top-down with crisp 3D depth — front rail NEVER covers row 7!
const CAM_DIR = new THREE.Vector3(0, 0.906, 0.422).normalize();
let camMode = "menu";

// True bounding-box fit-to-screen: fits board + 3-slot tray cleanly between top HUD bar and bottom #boosterDock
function fitToScreen(dur = 0.01){
  const { w, h } = getViewportSize();
  const aspect = Math.max(0.25, w / Math.max(1, h));
  const b = boardAPI.bounds;
  // Measure actual top HUD (including notch / safe-area inset) & bottom booster dock heights
  const barRect = $("hud")?.querySelector(".bar")?.getBoundingClientRect();
  const topPx = Math.max(54, barRect ? barRect.bottom + 4 : 54);
  const botPx = 96; // booster buttons live inside the 3D console bounds now
  const usableHFrac = Math.max(0.45, (h - topPx - botPx) / Math.max(1, h));
  const usableCenterFrac = (topPx + (h - topPx - botPx) * 0.5) / Math.max(1, h); // 0=top, 1=bottom
  const ndcShiftY = (0.5 - usableCenterFrac) * 2; // positive when usable center is above screen center

  // Combined world half-width & projected half-height along camera view
  const halfW = b.halfW;
  const zMid = (b.minZ + b.maxZ) * 0.5 + BOARD_Z;
  const halfZ = (b.maxZ - b.minZ) * 0.5;
  // Projected vertical half-extent of board+tray on camera image plane (sin(65°) ≈ 0.906)
  const projHalfH = halfZ * CAM_DIR.y + 0.42;

  const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  // Target ~95% width on portrait phones, and fit strictly inside usableHFrac vertically (works on 16:9, 20:9, tablet, landscape!)
  const distForW = (halfW / 0.95) / (tanHalfFov * aspect);
  const distForH = (projHalfH / (usableHFrac * 0.95)) / tanHalfFov;
  const dist = Math.max(distForW, distForH);

  // Shift target Z slightly so the board+tray center lands precisely in the usable vertical zone between HUD & dock!
  const worldShiftZ = (ndcShiftY * dist * tanHalfFov) / CAM_DIR.y;
  _fitTgt.set(0, 0, zMid + worldShiftZ);
  _fitPos.copy(CAM_DIR).multiplyScalar(dist).add(_fitTgt);
  camTo(_fitPos, _fitTgt, dur);
  layoutBoosters();
}
function applyCamMode(){ fitToScreen(0.01); }

// ---------------- audio gesture unlock ----------------
const unlockAudio = () => { initAudio(); window.removeEventListener("pointerdown", unlockAudio); };
window.addEventListener("pointerdown", unlockAudio);

// ---------------- state ----------------
const PAD_Z_LOCAL = boardAPI.padZ;
const PAD_SPACING = boardAPI.padSpacing;
const PAD_LOCAL = [
  new THREE.Vector3(-PAD_SPACING, 0, PAD_Z_LOCAL),
  new THREE.Vector3(0, 0, PAD_Z_LOCAL),
  new THREE.Vector3(PAD_SPACING, 0, PAD_Z_LOCAL)
];
let state = "menu";           // menu | playing | over
let paused = false;
let grid = emptyGrid();
let tray = [null, null, null];
let trayObjs = [null, null, null];
let boardCells = [];          // per-cell meshes
let score = 0, best = save.bestScore || 0;
let combo = 0, hist = [];
let skinId = getBlockSkin();
let drag = null;              // active drag
let hammerAim = false;
let rotateState = null;       // { pad: -1 | 0..2, orig: pieceSnapshot }
let shakeT = 0;

const BOARD_GRP = new THREE.Group();
scene.add(BOARD_GRP);

function cellWorld(c, r, y = BOARD_Y){
  return new THREE.Vector3((c - (SIZE - 1) / 2) * CELL, y, (r - (SIZE - 1) / 2) * CELL + BOARD_Z);
}
const _wc = { x: 0, y: 0 }; // scratch — callers consume immediately, zero per-frame allocation
function worldToCell(x, z){
  _wc.x = x / CELL + (SIZE - 1) / 2;
  _wc.y = (z - BOARD_Z) / CELL + (SIZE - 1) / 2;
  return _wc;
}

// ---------------- tray pieces ----------------
// Platform lid top surface sits at BOARD_Y - 0.10 + 0.095 = BOARD_Y - 0.005 -> pieces rest cleanly ON TOP!
function padWorld(i){
  return new THREE.Vector3(PAD_LOCAL[i].x, BOARD_Y + 0.005, PAD_LOCAL[i].z + BOARD_Z);
}
function buildTrayPiece(piece, i, fromHatch = false, staggerOrder = i){
  clearTrayObj(i);
  if(!piece) return;
  markDirty();
  const g = new THREE.Group();
  const inner = makePieceMesh(piece, skinId);
  const { w, h } = dims(piece.cells);
  // Generous scale filling ~84% of the 1.26-unit slot so 2x2 LEGO studs are razor-sharp even in the tray!
  const fit = Math.min(0.74, 1.44 / Math.max(w, h, 1.6));
  inner.scale.setScalar(fit);
  g.add(inner);
  const p = padWorld(i);
  g.position.set(p.x, fromHatch ? p.y - 0.72 : p.y, p.z);
  BOARD_GRP.add(g);
  trayObjs[i] = { group: g, inner, piece, fit, baseY: p.y, rising: fromHatch };
  if(fromHatch){
    g.scale.setScalar(0.42);
    // Clean rise from dark pit (~380ms, ease-out-back, 70ms stagger — NO white light effects!)
    const tl = gsap.timeline({ delay: staggerOrder * 0.07, onUpdate: markDirty, onComplete: () => { if(trayObjs[i]) trayObjs[i].rising = false; markDirty(); } });
    tl.to(g.position, { y: p.y, duration: 0.38, ease: "back.out(1.65)" }, 0);
    tl.to(g.scale,    { x: 1, y: 1, z: 1, duration: 0.36, ease: "back.out(1.65)" }, 0);
  } else {
    gsap.fromTo(g.scale, { x: 0.01, y: 0.01, z: 0.01 }, { x: 1, y: 1, z: 1, duration: 0.28, ease: "back.out(1.8)", onUpdate: markDirty });
  }
}
function clearTrayObj(i){
  if(trayObjs[i]){ BOARD_GRP.remove(trayObjs[i].group); trayObjs[i] = null; }
}
function rebuildTray(){
  for(let i = 0; i < 3; i++) buildTrayPiece(tray[i], i, false, i);
}
function refillTray(indices = [0, 1, 2]){
  const nt = makeTray();
  trayBusy = true;
  sfx.hatch();
  boardAPI.animatePadsOpen(
    () => {
      indices.forEach((padIdx, order) => {
        tray[padIdx] = nt[padIdx];
        buildTrayPiece(tray[padIdx], padIdx, true, order);
      });
    },
    () => {
      trayBusy = false;
      if(state === "playing" && !hasAnyMove(grid, tray)) gameOver();
    },
    indices
  );
}

// ---------------- Instanced 8x8 Board Renderer (ENTIRE 8x8 board = ONLY 6 draw calls!) ----------------
const _bDummy = new THREE.Object3D();
const _bCol = new THREE.Color();
function makeInstMat(skin, isStud){
  // Fast MeshStandardMaterial with vertexColors:true (darker shaded sides + crisp dark stud collar!)
  switch(skin){
    case "neon":    return new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, emissive: 0x333333, emissiveIntensity: 0.4, roughness: 0.18, metalness: 0.05 });
    case "diamond": return new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.08, metalness: 0.25, envMapIntensity: 1.2 });
    case "gold":    return new THREE.MeshStandardMaterial({ color: 0xffd24a, vertexColors: true, roughness: 0.18, metalness: 0.85, envMapIntensity: 1.1 });
    case "lava":    return new THREE.MeshStandardMaterial({ color: 0xff5a1a, vertexColors: true, emissive: 0xff2200, emissiveIntensity: 0.55, roughness: 0.24, metalness: 0.05 });
    case "sugar":   return new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.40, metalness: 0.0, envMapIntensity: 0.5 });
    default:        return new THREE.MeshStandardMaterial({
      color: 0xffffff, vertexColors: true, roughness: isStud ? 0.18 : 0.26, metalness: 0.06, envMapIntensity: isStud ? 1.15 : 0.95
    });
  }
}
function makeBoardInst(geo, mat, cap, shadow = true){
  const im = new THREE.InstancedMesh(geo, mat, cap);
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.castShadow = shadow;
  im.receiveShadow = shadow;
  im.frustumCulled = false;
  im.count = 0;
  _bCol.setHex(0xffffff);
  for (let i = 0; i < cap; i++) im.setColorAt(i, _bCol);
  if (im.instanceColor) im.instanceColor.setUsage(THREE.DynamicDrawUsage);
  BOARD_GRP.add(im);
  return im;
}
const boardBodiesInst  = makeBoardInst(BLOCK_GEO,       makeInstMat(skinId, false), 64, true);
const boardStudsInst   = makeBoardInst(STUD_GEO,        makeInstMat(skinId, true),  64, true);
const boardBridgeXInst = makeBoardInst(BRIDGE_X_GEO,    boardBodiesInst.material,   64, true);
const boardBridgeZInst = makeBoardInst(BRIDGE_Z_GEO,    boardBodiesInst.material,   64, true);
const boardBridgeDInst = makeBoardInst(BRIDGE_DIAG_GEO, boardBodiesInst.material,   64, true);
const boardShadowInst  = makeBoardInst(CONTACT_SHADOW_GEO, CONTACT_SHADOW_MAT,      64, false);
// All board InstancedMeshes sit at identity transform -> skip per-frame matrix recompute entirely
for (const im of [boardBodiesInst, boardStudsInst, boardBridgeXInst, boardBridgeZInst, boardBridgeDInst, boardShadowInst]) {
  im.matrixAutoUpdate = false;
}
const cellAnimScale    = Array.from({ length: SIZE }, () => Float32Array.from({ length: SIZE }, () => 1));
const cellSquashY      = Array.from({ length: SIZE }, () => Float32Array.from({ length: SIZE }, () => 1)); // "sit" settle: 1.16 -> 1.0

function applyBoardSkinMaterials(){
  const bm = makeInstMat(skinId, false);
  const sm = makeInstMat(skinId, true);
  boardBodiesInst.material = boardBridgeXInst.material = boardBridgeZInst.material = boardBridgeDInst.material = bm;
  boardStudsInst.material = sm;
}

function syncBoardBridges(){
  let nCell = 0, nX = 0, nZ = 0, nD = 0;
  const useTint = (skinId !== "gold" && skinId !== "lava");
  for(let r = 0; r < SIZE; r++){
    for(let c = 0; c < SIZE; c++){
      const col = grid[r][c];
      if(col < 0) continue;
      const sc = cellAnimScale[r][c];
      const wx = (c - (SIZE - 1) / 2) * CELL;
      const wy = BOARD_Y - 0.12; // block bottoms rest on the recessed pit floor (local y=-0.12)
      const wz = (r - (SIZE - 1) / 2) * CELL + BOARD_Z;
      _bCol.setHex(useTint ? BLOCK_COLORS[col % BLOCK_COLORS.length] : 0xffffff);

      _bDummy.position.set(wx, wy, wz);
      _bDummy.rotation.set(0, 0, 0);
      if (r === hammerSquash.r && c === hammerSquash.c) {
        _bDummy.scale.set(sc * hammerSquash.sxz, sc * hammerSquash.sy * cellSquashY[r][c], sc * hammerSquash.sxz);
      } else {
        const sy = sc * cellSquashY[r][c];
        _bDummy.scale.set(sc, sy, sc);
      }
      _bDummy.updateMatrix();
      boardBodiesInst.setMatrixAt(nCell, _bDummy.matrix);
      boardBodiesInst.setColorAt(nCell, _bCol);
      boardStudsInst.setMatrixAt(nCell, _bDummy.matrix);
      boardStudsInst.setColorAt(nCell, _bCol);

      _bDummy.position.set(wx, wy + 0.01, wz);
      _bDummy.scale.setScalar(sc);
      _bDummy.updateMatrix();
      boardShadowInst.setMatrixAt(nCell, _bDummy.matrix);
      nCell++;

      const hasR = c + 1 < SIZE && grid[r][c + 1] === col && !(r === hammerSquash.r && (c === hammerSquash.c || c + 1 === hammerSquash.c));
      const hasD = r + 1 < SIZE && grid[r + 1][c] === col && !(c === hammerSquash.c && (r === hammerSquash.r || r + 1 === hammerSquash.r));
      const hasRD = hasR && hasD && grid[r + 1][c + 1] === col && !(r + 1 === hammerSquash.r && c + 1 === hammerSquash.c);
      if(hasR){
        _bDummy.position.set(wx + CELL * 0.5, wy, wz);
        _bDummy.scale.setScalar(Math.min(sc, cellAnimScale[r][c + 1]));
        _bDummy.updateMatrix();
        boardBridgeXInst.setMatrixAt(nX, _bDummy.matrix);
        boardBridgeXInst.setColorAt(nX, _bCol);
        nX++;
      }
      if(hasD){
        _bDummy.position.set(wx, wy, wz + CELL * 0.5);
        _bDummy.scale.setScalar(Math.min(sc, cellAnimScale[r + 1][c]));
        _bDummy.updateMatrix();
        boardBridgeZInst.setMatrixAt(nZ, _bDummy.matrix);
        boardBridgeZInst.setColorAt(nZ, _bCol);
        nZ++;
      }
      if(hasRD){
        _bDummy.position.set(wx + CELL * 0.5, wy, wz + CELL * 0.5);
        _bDummy.scale.setScalar(Math.min(sc, cellAnimScale[r + 1][c + 1]));
        _bDummy.updateMatrix();
        boardBridgeDInst.setMatrixAt(nD, _bDummy.matrix);
        boardBridgeDInst.setColorAt(nD, _bCol);
        nD++;
      }
    }
  }
  boardBodiesInst.count = boardStudsInst.count = boardShadowInst.count = nCell;
  boardBridgeXInst.count = nX;
  boardBridgeZInst.count = nZ;
  boardBridgeDInst.count = nD;
  for (const im of [boardBodiesInst, boardStudsInst, boardBridgeXInst, boardBridgeZInst, boardBridgeDInst, boardShadowInst]) {
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
  }
  // Static shadow map: re-bake ONLY when board blocks actually change!
  renderer.shadowMap.needsUpdate = true;
  markDirty();
}
function clearBoardMeshes(){
  for(let r = 0; r < SIZE; r++){ cellAnimScale[r].fill(1); cellSquashY[r].fill(1); }
  boardBodiesInst.count = boardStudsInst.count = boardBridgeXInst.count = boardBridgeZInst.count = boardBridgeDInst.count = boardShadowInst.count = 0;
  markDirty();
}
let animCellCount = 0;
function addCellMesh(c, r, colorIdx){
  cellAnimScale[r][c] = 0.05;
  animCellCount++;
  gsap.to(cellAnimScale[r], {
    [c]: 1, duration: 0.22, ease: "back.out(2.2)",
    onUpdate: syncBoardBridges,
    onComplete: () => {
      animCellCount = Math.max(0, animCellCount - 1);
      // "Sit" settle: brief squash-stretch rebound (~140ms) as the block lands
      cellSquashY[r][c] = 1.16;
      gsap.to(cellSquashY[r], {
        [c]: 1, duration: 0.14, ease: "power2.out",
        onUpdate: syncBoardBridges
      });
      syncBoardBridges();
    }
  });
}
function removeCellMesh(c, r){
  cellAnimScale[r][c] = 1;
}

// ---------------- Pooled Line-Clear Fast Wave-Rise & Peak Burst (ZERO GSAP allocations per burst!) ----------------
const rocketPool = [];
const activeRockets = [];
const scorePopEls = [0, 1, 2, 3].map(i => $("sp" + i));
const scorePops = scorePopEls.map(el => ({ el, active: false, x: 0, y: 0, age: 0, dur: 0.65 }));
let scorePopIdx = 0;
let scorePopsActive = false;
let comboBannerTimer = null;
const _projV = new THREE.Vector3();

function spawnScorePop(wx, wy, wz, text){
  const slot = scorePops[scorePopIdx % scorePops.length];
  scorePopIdx++;
  if (!slot.el) return;
  const { w, h } = getViewportSize();
  _projV.set(wx, wy, wz).project(camera);
  slot.x = (_projV.x * 0.5 + 0.5) * w - 24;
  slot.y = (-_projV.y * 0.5 + 0.5) * h;
  slot.age = 0;
  slot.active = true;
  slot.el.textContent = text;
  scorePopsActive = true;
}
function updateScorePops(dt){
  if (!scorePopsActive) return;
  let any = false;
  for (let i = 0; i < scorePops.length; i++) {
    const s = scorePops[i];
    if (!s.active) continue;
    s.age += dt;
    const p = Math.min(1, s.age / s.dur);
    const ep = 1 - (1 - p) * (1 - p);
    const sc = 0.8 + ep * 0.35;
    s.el.style.transform = `translate3d(${s.x.toFixed(1)}px,${(s.y - ep * 46).toFixed(1)}px,0) scale(${sc.toFixed(2)})`;
    s.el.style.opacity = (1 - p).toFixed(2);
    if (p >= 1) { s.active = false; s.el.style.opacity = "0"; }
    else any = true;
  }
  scorePopsActive = any;
}
function showComboBanner(mult){
  const el = $("comboBanner");
  if (!el) return;
  el.textContent = `COMBO x${mult}!`;
  el.classList.add("show");
  clearTimeout(comboBannerTimer);
  comboBannerTimer = setTimeout(() => el.classList.remove("show"), 820);
}

const _pv = new THREE.Vector3();
// World-space Y at (wx,wz) whose screen projection lands on ndcY — 2-pass secant solve.
function worldYForNdcY(wx, wz, ndcY){
  _pv.set(wx, BOARD_Y + 0.5, wz).project(camera); const y1 = _pv.y;
  _pv.set(wx, BOARD_Y + 9.0, wz).project(camera); const y2 = _pv.y;
  const slope = (y2 - y1) / 8.5 || 1e-6;
  let wy = BOARD_Y + 0.5 + (ndcY - y1) / slope;
  _pv.set(wx, wy, wz).project(camera);
  wy += (ndcY - _pv.y) / slope; // one refinement pass
  return wy;
}

function spawnRocket(c, r, colorIdx, delay = 0, isCombo = false, popPts = 0){
  let grp = rocketPool.pop();
  if(!grp){
    grp = makeRocketBlock(colorIdx, skinId);
  } else {
    setRocketBlockSkin(grp, colorIdx, skinId);
  }
  const p = cellWorld(c, r, BOARD_Y - 0.10);
  grp.position.set(p.x, p.y, p.z);
  grp.rotation.set(0, 0, 0);
  grp.scale.setScalar(1);
  // Restore rocket flame cones underneath for fiery upward rocket blast!
  if (grp.userData.flameOuter) grp.userData.flameOuter.visible = true;
  if (grp.userData.flameInner) grp.userData.flameInner.visible = true;
  scene.add(grp);
  markDirty();
  // Fly to the very TOP of the screen (NDC y ~0.92); burst centre stays >= ~1.5 cells inside the top edge!
  const apexY = worldYForNdcY(p.x, p.z, 0.92);
  const topY  = worldYForNdcY(p.x, p.z, 0.995);
  const burstY = Math.min(apexY, topY - CELL * 1.5); // burst centre >= ~1.5 cells inside top edge
  const flyY = burstY; // rocket comes to rest exactly at burst height — no visual pop
  activeRockets.push({
    grp,
    baseX: p.x,
    baseY: p.y,
    baseZ: p.z,
    flyY,
    burstY,
    killY: topY + CELL * 2.0, // off-screen shard cull height
    colorHex: BLOCK_COLORS[colorIdx % BLOCK_COLORS.length],
    age: -delay,
    emitAcc: 0,
    isCombo,
    popPts,
    spin: (Math.random() - 0.5) * 2.8
  });
}
function updateActiveRockets(dt){
  if (!activeRockets.length) return;
  const isLow = qualityProfile === "low";
  for(let i = activeRockets.length - 1; i >= 0; i--){
    const rk = activeRockets[i];
    rk.age += dt;
    if(rk.age < 0) continue;
    const g = rk.grp;
    const t = rk.age;
    const fOut = g.userData.flameOuter;
    const fIn = g.userData.flameInner;
    if(t < 0.70){
      // Phase 1 (0..700ms): strong ease-in rocket launch all the way to the TOP of the screen + live fire & smoke trail!
      const p = t / 0.70;
      const ep = p * p; // accelerating ease-in
      g.position.set(rk.baseX, rk.baseY + ep * (rk.flyY - rk.baseY), rk.baseZ);
      g.rotation.y += rk.spin * dt;
      g.scale.setScalar(1.0);
      const flick = 0.85 + Math.random() * 0.65;
      if (fOut) fOut.scale.set(0.95 + Math.random() * 0.2, flick * 1.15, 0.95 + Math.random() * 0.2);
      if (fIn) fIn.scale.set(0.9, flick, 0.9);
      rk.emitAcc += dt;
      if (rk.emitAcc >= (isLow ? 0.045 : 0.022)) {
        rk.emitAcc = 0;
        rocketParticles.emitRocketTrail(g.position.x, g.position.y, g.position.z, isLow);
      }
    } else if(t < 0.76){
      // Phase 2 (700..760ms): Peak 60ms anticipation swell (1.0 -> 1.25) right before shatter!
      const p = (t - 0.70) / 0.06;
      const sc = 1.0 + p * 0.25;
      g.position.set(rk.baseX, rk.flyY, rk.baseZ);
      g.scale.setScalar(sc);
      if (fOut) fOut.visible = false;
      if (fIn) fIn.visible = false;
    } else {
      // Phase 3 (PEAK SHATTER): shards + sparks + fireball + shockwave ring + "+pts" — centre kept >=1.5 cells inside top edge!
      const py = rk.burstY;
      lineBurst.spawnBurst(rk.baseX, py, rk.baseZ, rk.colorHex, rk.isCombo, isLow, rk.killY);
      rocketParticles.emitFireball(rk.baseX, py, rk.baseZ, rk.isCombo);
      if (rk.popPts > 0) spawnScorePop(rk.baseX, py + 0.32, rk.baseZ, `+${rk.popPts}`);
      scene.remove(g);
      rocketPool.push(g);
      activeRockets.splice(i, 1);
    }
  }
}
function rocketCells(cells, isCombo = false, totalPts = 0){
  const midIdx = Math.floor(cells.length / 2);
  cells.forEach(({ x, y }, idx) => {
    const colorIdx = grid[y][x];
    grid[y][x] = -1;
    removeCellMesh(x, y);
    if(colorIdx >= 0){
      spawnRocket(x, y, colorIdx, idx * 0.020, isCombo, idx === midIdx ? totalPts : 0);
    }
  });
  syncBoardBridges();
}
function cameraShake(power = 1){
  shakeT = Math.max(shakeT, 0.35 * power);
  markDirty();
}

// ---------------- scoring / clears ----------------
function afterPlacement(placedCount){
  if(pendingBgRevert){ pendingBgRevert = false; tickBgTheme(); } // rental expiry lands here — never mid-move
  const clr = findClears(grid);
  const clearN = clr.cells.length;
  const linesCleared = clr.rows + clr.cols;
  if(clearN > 0){
    combo++;
    const pts = scoreFor(placedCount, clearN) + (combo - 1) * 60;
    const isCombo = (combo >= 2 || linesCleared >= 2);
    score += pts;
    rocketCells(clr.cells, isCombo, pts);
    sfx.rocket();
    if(isCombo){
      const mult = Math.max(combo, linesCleared);
      showComboBanner(mult);
      cameraShake(0.29); // gentle ~100ms shake
      if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) {
        try { navigator.vibrate(20); } catch (_) {}
      }
    }
    ev.lineClearRocket(linesCleared, combo, score);
  } else {
    combo = 0;
    score += placedCount * 10;
  }
  updateHUD();
  // piggy bank progress
  fillPiggy(placedCount * 2);
  if(save.piggyFilled){
    const got = smashPiggy();
    if(got > 0){ toast(`🏺 Piggy smashed! +${got} 🪙`); sfx.coin(); }
  }
  const pendingRefill = tray.every(p => !p); // new tray slides in — not game over
  if(!pendingRefill && !hasAnyMove(grid, tray)) gameOver();
}

// ---------------- placement ----------------
function snapshot(){
  return {
    grid: grid.map(r => r.slice()),
    tray: tray.map(p => p ? { cells: p.cells.map(c => c.slice()), color: p.color, rot: p.rot } : null),
    score
  };
}
function restore(snap){
  grid = snap.grid.map(r => r.slice());
  tray = snap.tray.map(p => p ? { cells: p.cells.map(c => c.slice()), color: p.color, rot: p.rot } : null);
  score = snap.score;
  clearBoardMeshes();
  for(let r = 0; r < SIZE; r++) for(let c = 0; c < SIZE; c++)
    if(grid[r][c] >= 0) addCellMesh(c, r, grid[r][c]);
  syncBoardBridges();
  rebuildTray();
  updateHUD();
}

function tryPlace(piece, ox, oy){
  if(!canPlace(grid, piece.cells, ox, oy)) return false;
  hist.push(snapshot());
  if(hist.length > 8) hist.shift();
  let n = 0;
  for(const [x, y] of piece.cells){
    const cx = ox + x, cy = oy + y;
    grid[cy][cx] = piece.color;
    addCellMesh(cx, cy, piece.color);
    n++;
  }
  // Short dust/light ring under the placed piece (shared burst pool, 0 extra draw calls)
  {
    let sx = 0, sz = 0;
    for(const [x, y] of piece.cells){ sx += ox + x; sz += oy + y; }
    const cc = cellWorld(sx / n, sz / n, BOARD_Y + 0.05);
    lineBurst.spawnImpactEffects(cc.x, cc.y, cc.z, qualityProfile === "low");
  }
  syncBoardBridges();
  sfx.snap();
  return true;
}

// ---------------- drag & drop ----------------
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.9);
const hitPoint = new THREE.Vector3();

function setPointer(e){
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
}
function rayToBoard(){
  raycaster.setFromCamera(pointer, camera);
  return raycaster.ray.intersectPlane(dragPlane, hitPoint) ? hitPoint : null;
}
function pickMeshes(meshes){
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(meshes, false);
  return hits.length ? hits[0].object : null;
}

// booster + pad hit meshes (ONLY the dedicated invisible pad hit-boxes intercept raycast — never doors/trim!)
const boosterMeshes = [];
const padHitMeshes = [];
const padMeshes = [[], [], []];
boardAPI.boosters.forEach(b => b.traverse(o => { if(o.isMesh){ o.userData.boosterRef = b; boosterMeshes.push(o); } }));
boardAPI.pads.forEach((p, i) => {
  if (p.userData && p.userData.hit) {
    padMeshes[i] = [p.userData.hit];
    padHitMeshes.push(p.userData.hit);
  }
});
function pickPadIndex(){
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(padHitMeshes, false);
  return hits.length ? hits[0].object.userData.padIndex : -1;
}

// ---- Screen-space pad hit-testing (NO raycast!) ----
// Each pad's world bounding box is projected to CSS px; rect is expanded >=24px every
// side and clamped to >=56px touch target. Works even when the finger lands BETWEEN pads.
const _padV = new THREE.Vector3();
function computePadRects(){
  const { w, h } = getViewportSize();
  const rects = [];
  for (let i = 0; i < 3; i++) {
    const cx = PAD_LOCAL[i].x;
    const cy = BOARD_Y + 0.42;   // pad hit-box centre in world space
    const cz = PAD_LOCAL[i].z + BOARD_Z;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const sx of [-1.02, 1.02]) for (const sy of [-0.72, 0.72]) for (const sz of [-1.02, 1.02]) {
      _padV.set(cx + sx, cy + sy, cz + sz).project(camera);
      const px = (_padV.x * 0.5 + 0.5) * w;
      const py = (-_padV.y * 0.5 + 0.5) * h;
      if (px < x0) x0 = px; if (px > x1) x1 = px;
      if (py < y0) y0 = py; if (py > y1) y1 = py;
    }
    x0 -= 24; x1 += 24; y0 -= 24; y1 += 24;
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    const hw = Math.max((x1 - x0) / 2, 28), hh = Math.max((y1 - y0) / 2, 28);
    rects.push({ x0: mx - hw, y0: my - hh, x1: mx + hw, y1: my + hh });
  }
  return rects;
}
function pickPadScreen(cx, cy){
  const rects = computePadRects();
  let best = -1, bestD = Infinity;
  for (let i = 0; i < 3; i++) {
    if (!tray[i]) continue; // empty pads are never picked
    const r = rects[i];
    if (cx >= r.x0 && cx <= r.x1 && cy >= r.y0 && cy <= r.y1) { drawPadDebug(rects); return i; }
    const dx = Math.max(r.x0 - cx, 0, cx - r.x1);
    const dy = Math.max(r.y0 - cy, 0, cy - r.y1);
    const d = Math.hypot(dx, dy);
    if (d < bestD) { bestD = d; best = i; }
  }
  drawPadDebug(rects);
  // Finger landed between pads -> nearest filled slot, max 48px beyond the expanded rect
  return bestD <= 48 ? best : -1;
}
// ?debug: translucent pad hit-area overlay (updated ~2x/sec, zero cost when off)
let padDebugEls = null;
function ensurePadDebug(){
  if (padDebugEls) return;
  padDebugEls = [0, 1, 2].map(() => {
    const d = document.createElement("div");
    d.className = "pad-debug";
    document.body.appendChild(d);
    return d;
  });
}
function drawPadDebug(rects){
  if (!padDebugEls) return;
  const show = !!perfHudOn;
  for (let i = 0; i < 3; i++) {
    const r = rects[i], el = padDebugEls[i];
    el.style.display = (show && tray[i]) ? "block" : "none";
    el.style.left = r.x0 + "px"; el.style.top = r.y0 + "px";
    el.style.width = (r.x1 - r.x0) + "px"; el.style.height = (r.y1 - r.y0) + "px";
  }
}

// Single InstancedMesh ghost preview with exact 2x2 LEGO stud layout + crisp border/line-clear pre-highlight (ZERO allocations, ZERO z-fighting!)
const ghostMat = new THREE.MeshBasicMaterial({
  color: 0x6bffb8, vertexColors: true, transparent: true, opacity: 0.55,
  depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
});
const ghostInst = new THREE.InstancedMesh(GHOST_CELL_GEO, ghostMat, 16);
ghostInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
ghostInst.frustumCulled = false;
ghostInst.renderOrder = 5;
ghostInst.count = 0;
ghostInst.matrixAutoUpdate = false;
scene.add(ghostInst);

// Crisp glowing cell-border & line-clear pre-highlight InstancedMesh (max 64 instances -> ONLY 1 draw call!)
const ghostEdgeTex = (() => {
  const s = 128, c = document.createElement("canvas"); c.width = c.height = s;
  const x = c.getContext("2d");
  x.clearRect(0, 0, s, s);
  x.fillStyle = "rgba(255,255,255,0.18)";
  if (x.roundRect) { x.beginPath(); x.roundRect(6, 6, s - 12, s - 12, 14); x.fill(); }
  else x.fillRect(6, 6, s - 12, s - 12);
  x.strokeStyle = "rgba(255,255,255,0.96)";
  x.lineWidth = 8;
  x.beginPath();
  if (x.roundRect) x.roundRect(8, 8, s - 16, s - 16, 14); else x.rect(8, 8, s - 16, s - 16);
  x.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 4;
  return t;
})();
const ghostEdgeGeo = new THREE.PlaneGeometry(CELL * 0.98, CELL * 0.98);
ghostEdgeGeo.rotateX(-Math.PI / 2);
const ghostEdgeMat = new THREE.MeshBasicMaterial({
  map: ghostEdgeTex, color: 0xffffff, transparent: true, opacity: 0.92,
  depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3
});
const ghostEdgeInst = new THREE.InstancedMesh(ghostEdgeGeo, ghostEdgeMat, 64);
ghostEdgeInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
ghostEdgeInst.frustumCulled = false;
ghostEdgeInst.renderOrder = 6;
ghostEdgeInst.count = 0;
ghostEdgeInst.matrixAutoUpdate = false;
_bCol.setHex(0xffffff);
for (let i = 0; i < 64; i++) ghostEdgeInst.setColorAt(i, _bCol);
if (ghostEdgeInst.instanceColor) ghostEdgeInst.instanceColor.setUsage(THREE.DynamicDrawUsage);
scene.add(ghostEdgeInst);

// Pre-allocated scratch arrays for line-clear preview (ZERO GC!)
const _rowFill = new Uint8Array(SIZE);
const _colFill = new Uint8Array(SIZE);
const _cellMark = new Uint8Array(SIZE * SIZE);
let lastGhostKey = "";

function showGhost(cells, ox, oy, ok){
  let sh = 0;
  for (const c of cells) sh = sh * 31 + c[0] * 8 + c[1]; // cheap shape hash — no string alloc
  const key = `${ox},${oy},${ok ? 1 : 0},${sh}`;
  if (key === lastGhostKey) return; // Cell unchanged -> rock-solid, zero jitter!
  lastGhostKey = key;

  ghostMat.color.setHex(ok ? 0x7affc4 : 0xff4757);
  ghostMat.opacity = ok ? 0.55 : 0.44;
  let k = 0, e = 0;
  _cellMark.fill(0);
  for(const [x, y] of cells){
    const cx = ox + x, cy = oy + y;
    if(cx < 0 || cy < 0 || cx >= SIZE || cy >= SIZE) continue;
    const wx = (cx - (SIZE - 1) / 2) * CELL;
    const wz = (cy - (SIZE - 1) / 2) * CELL + BOARD_Z;
    _bDummy.position.set(wx, BOARD_Y - 0.10, wz);
    _bDummy.rotation.set(0, 0, 0);
    _bDummy.scale.setScalar(1);
    _bDummy.updateMatrix();
    ghostInst.setMatrixAt(k++, _bDummy.matrix);

    // Crisp bright border outline on every ghost cell
    _bDummy.position.set(wx, BOARD_Y - 0.085, wz);
    _bDummy.updateMatrix();
    _bCol.setHex(ok ? 0xb8ffe0 : 0xff6b7a);
    ghostEdgeInst.setMatrixAt(e, _bDummy.matrix);
    ghostEdgeInst.setColorAt(e, _bCol);
    e++;
    _cellMark[cy * SIZE + cx] = 1;
  }
  ghostInst.count = k;
  if(k > 0) ghostInst.instanceMatrix.needsUpdate = true;

  // Pre-highlight any full rows/columns that WILL clear when dropped here!
  if (ok) {
    for (let r = 0; r < SIZE; r++) {
      let full = 1;
      for (let c = 0; c < SIZE; c++) {
        if (grid[r][c] === -1 && !_cellMark[r * SIZE + c]) { full = 0; break; }
      }
      _rowFill[r] = full;
    }
    for (let c = 0; c < SIZE; c++) {
      let full = 1;
      for (let r = 0; r < SIZE; r++) {
        if (grid[r][c] === -1 && !_cellMark[r * SIZE + c]) { full = 0; break; }
      }
      _colFill[c] = full;
    }
    _bCol.setHex(0xffe97a);
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (!_rowFill[r] && !_colFill[c]) continue;
        if (_cellMark[r * SIZE + c] || e >= 64) continue;
        const wx = (c - (SIZE - 1) / 2) * CELL;
        const wz = (r - (SIZE - 1) / 2) * CELL + BOARD_Z;
        _bDummy.position.set(wx, BOARD_Y + (grid[r][c] !== -1 ? CELL * 0.84 - 0.08 : -0.085), wz);
        _bDummy.rotation.set(0, 0, 0);
        _bDummy.scale.setScalar(1.01);
        _bDummy.updateMatrix();
        ghostEdgeInst.setMatrixAt(e, _bDummy.matrix);
        ghostEdgeInst.setColorAt(e, _bCol);
        e++;
      }
    }
  }
  ghostEdgeInst.count = e;
  if (e > 0) {
    ghostEdgeInst.instanceMatrix.needsUpdate = true;
    if (ghostEdgeInst.instanceColor) ghostEdgeInst.instanceColor.needsUpdate = true;
  }
}
function hideGhost(){
  lastGhostKey = "";
  ghostInst.count = 0;
  ghostEdgeInst.count = 0;
}

// Magnetic snap search: checks exact rounded cell first, then nearest valid cell within forgiving radius
const _snap = { ox: 0, oy: 0, ok: false }; // shared result — ZERO per-frame allocation during drag
function findMagneticSnap(piece, fx, fy){
  const ctr = pieceCenter(piece);
  const bx = fx - ctr.x, by = fy - ctr.y;
  const rx = Math.round(bx), ry = Math.round(by);
  if(canPlace(grid, piece.cells, rx, ry)){ _snap.ox = rx; _snap.oy = ry; _snap.ok = true; return _snap; }
  // Forgiving magnetic search around nearest grid seams
  let bestD = 0.72, bx2 = rx, by2 = ry, found = false;
  for(let dy = -1; dy <= 1; dy++){
    for(let dx = -1; dx <= 1; dx++){
      if(dx === 0 && dy === 0) continue;
      const ox = rx + dx, oy = ry + dy;
      const d = Math.hypot(ox - bx, oy - by);
      if(d < bestD && canPlace(grid, piece.cells, ox, oy)){
        bestD = d; bx2 = ox; by2 = oy; found = true;
      }
    }
  }
  _snap.ox = bx2; _snap.oy = by2; _snap.ok = found;
  return _snap;
}

function pieceCenter(piece){
  if(piece.ctr) return piece.ctr; // memoized — cells array never mutates in place
  const xs = piece.cells.map(c => c[0]), ys = piece.cells.map(c => c[1]);
  piece.ctr = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
  return piece.ctr;
}

let rotateTap = null;
let activePointerId = null;   // multi-touch: ONLY the first finger drives drag/hammer
let pendingDrag = null;       // { i, x, y } — drag starts after 6px movement threshold

function doHammerAt(cx, cy){
  hammerAim = false;
  hammerBusy = true;
  useBooster("hammer");
  refreshBoosterStates();
  hist.push(snapshot());
  const colIdx = grid[cy][cx];
  const colorHex = BLOCK_COLORS[colIdx % BLOCK_COLORS.length];
  const wp = cellWorld(cx, cy, BOARD_Y);
  hammerSquash.r = cy; hammerSquash.c = cx; hammerSquash.sxz = 1; hammerSquash.sy = 1;
  hammerSmash.trigger(
    wp.x, wp.y, wp.z, colorHex,
    () => {
      sfx.bomb();
      cameraShake(0.29); // ~100ms gentle shake
      lineBurst.spawnImpactEffects(wp.x, wp.y, wp.z, qualityProfile === "low");
      if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) {
        try { navigator.vibrate(30); } catch (_) {}
      }
    },
    (sxz, sy) => {
      hammerSquash.sxz = sxz;
      hammerSquash.sy = sy;
      syncBoardBridges();
    },
    () => {
      grid[cy][cx] = -1;
      hammerSquash.r = -1; hammerSquash.c = -1; hammerSquash.sxz = 1; hammerSquash.sy = 1;
      syncBoardBridges();
    },
    () => {
      hammerBusy = false;
      score += 30; updateHUD();
      if(!hasAnyMove(grid, tray)) gameOver();
    },
    qualityProfile === "low"
  );
}

function onPointerDown(e){
  // Multi-touch: only the FIRST finger controls the game
  if (activePointerId !== null && e.pointerId !== activePointerId) return;
  if(state !== "playing" || paused || hammerBusy || trayBusy) {
    if (rotateState) console.log(`[ROTATE] pointerdown blocked: state=${state} paused=${paused} hammerBusy=${hammerBusy} trayBusy=${trayBusy}`);
    return;
  }
  setPointer(e);
  activePointerId = e.pointerId;
  try { cv.setPointerCapture(e.pointerId); } catch (_) {}
  // hammer targeting mode: tap ANY filled cell on the 8x8 board to crush it with the LEGO hammer!
  if(hammerAim){
    const p = rayToBoard();
    if(p){
      const { x: fx, y: fy } = worldToCell(p.x, p.z);
      const cx = Math.round(fx), cy = Math.round(fy);
      if(cx >= 0 && cy >= 0 && cx < SIZE && cy < SIZE && grid[cy][cx] !== -1){
        doHammerAt(cx, cy);
        return;
      }
    }
    sfx.invalid();
    toast(getLang() === "tr" ? "🎯 Dolu bir bloğa tıkla!" : "🎯 Tap a filled block!");
    return;
  }
  // Rotate mode active: NEVER start drag! Record tap start & hit pad for pointerup (< 10px & < 300ms = TAP)!
  if(rotateState){
    const padIdx = pickPadIndex();
    rotateTap = {
      x: e.clientX, y: e.clientY, t: performance.now(),
      pad: padIdx, pointerType: e.pointerType || "mouse"
    };
    console.log(`[ROTATE] down ptr=${rotateTap.pointerType} pad=${padIdx} hasPiece=${padIdx >= 0 ? !!tray[padIdx] : false}`);
    return;
  }
  // booster buttons
  const bm = pickMeshes(boosterMeshes);
  if(bm && bm.userData.boosterRef){
    const idx = boardAPI.boosters.indexOf(bm.userData.boosterRef);
    handleBooster(idx);
    return;
  }
  // Normal play: pick pad by SCREEN-SPACE rect (no raycast, generous hit area!)
  const padIdx = pickPadScreen(e.clientX, e.clientY);
  if(padIdx >= 0 && tray[padIdx]){
    // 6px movement threshold: tiny finger jitter must not start/cancel a drag
    pendingDrag = { i: padIdx, x: e.clientX, y: e.clientY };
    return;
  }
}

function onPointerUp(e){
  if (e.pointerId !== undefined && activePointerId !== null && e.pointerId !== activePointerId) return;
  activePointerId = null;
  pendingDrag = null;
  try { if (e.pointerId !== undefined) cv.releasePointerCapture(e.pointerId); } catch (_) {}
  if (rotateTap && rotateState) {
    const rt = rotateTap;
    rotateTap = null;
    const dist = Math.hypot(e.clientX - rt.x, e.clientY - rt.y);
    const dtMs = performance.now() - rt.t;
    const isTap = dist < 10 && dtMs < 300;
    if (isTap && rt.pad >= 0 && tray[rt.pad]) {
      console.log(`[ROTATE] up ptr=${rt.pointerType} pad=${rt.pad} dist=${dist.toFixed(1)}px dt=${dtMs.toFixed(0)}ms -> TAP_ROTATE`);
      rotatePadOnce(rt.pad);
    } else {
      console.log(`[ROTATE] up ptr=${rt.pointerType} pad=${rt.pad} dist=${dist.toFixed(1)}px dt=${dtMs.toFixed(0)}ms -> ${isTap ? "MISS_EMPTY" : "IGNORED_DRAG"}`);
    }
    return;
  }
  rotateTap = null;
  if(drag) endDrag();
}

const DRAG_FINGER_LIFT_Z = -CELL * 2.75; // ~2.75 cells above thumb so finger NEVER obscures the dragged block!
const _dragTarget = new THREE.Vector3();
// Pre-allocated single reusable drag mesh + cheap fake contact shadow (ZERO mesh creation on drag!)
const dragGroup = new THREE.Group();
const dragMesh = new THREE.Mesh(BLOCK_GEO, blockMat("classic", 0));
dragMesh.castShadow = dragMesh.receiveShadow = false;
dragMesh.matrixAutoUpdate = false; // only dragGroup moves; child matrix is static
const dragShadow = new THREE.Mesh(CONTACT_SHADOW_GEO, CONTACT_SHADOW_MAT);
dragShadow.position.y = -(1.05 - (BOARD_Y - 0.10) + 0.02);
dragShadow.scale.setScalar(1.6);
dragGroup.add(dragMesh, dragShadow);
dragGroup.visible = false;
scene.add(dragGroup);

let dragDirty = false;
let dragClientX = 0, dragClientY = 0;
let dragRect = null;
let dragFpsN = 0, dragFpsAcc = 0, dragFpsMax = 0; // ?debug drag frame-time stats
let dragJSAcc = 0, dragJSMax = 0, dragJSN = 0, dragRenAcc = 0, dragRenMax = 0, dragRenN = 0;

const DRAG_DPR_CAP = (() => { const v = parseFloat(new URLSearchParams(location.search).get("dragdpr") || ""); return v > 0 ? v : 1.25; })(); // ?dragdpr=N overrides for device A/B measurement
let dragDprActive = false;
function effDpr(){ return dragDprActive ? Math.min(dynDpr, DRAG_DPR_CAP) : dynDpr; }
function setDragDpr(on){
  if(on === dragDprActive) return;
  dragDprActive = on;
  const target = effDpr();
  if(Math.abs(renderer.getPixelRatio() - target) > 0.01){
    renderer.setPixelRatio(target);
    if (composer) composer.setSize(window.innerWidth, window.innerHeight);
  }
}

function startDrag(i, cx, cy){
  const piece = tray[i];
  gsap.killTweensOf(dragGroup.position);
  gsap.killTweensOf(dragGroup.scale);
  drag = { i, piece, group: dragGroup, valid: false, ox: 0, oy: 0, targetPos: _dragTarget, lastCK: -1, sox: 0, soy: 0, sok: false };
  trayObjs[i].group.visible = false;
  document.body.classList.add("bg-paused"); // freeze CSS backdrop anims while dragging
  setDragDpr(true); // drop pixel ratio for the drag — restored on release
  dragFpsN = 0; dragFpsAcc = 0; dragFpsMax = 0;
  dragJSAcc = 0; dragJSMax = 0; dragJSN = 0; dragRenAcc = 0; dragRenMax = 0; dragRenN = 0;
  dragMesh.geometry = getMergedPieceGeo(piece.cells);
  dragMesh.material = blockMat(skinId, piece.color);
  const { w, h } = dims(piece.cells);
  dragShadow.scale.set(Math.max(1.15, w * 0.96), 1, Math.max(1.15, h * 0.96));
  const p = padWorld(i);
  const startFit = trayObjs[i]?.fit || 0.42;
  dragGroup.position.set(p.x, 1.05, p.z);
  _dragTarget.set(p.x, 1.05, p.z);
  dragGroup.scale.setScalar(startFit);
  dragGroup.visible = true;
  // Smoothly grow from tray scale to full board-cell size (1.0)!
  gsap.to(dragGroup.scale, { x: 1.0, y: 1.0, z: 1.0, duration: 0.14, ease: "back.out(1.6)" });
  boardAPI.setBoardHighlight(true);
  dragRect = renderer.domElement.getBoundingClientRect();
  dragClientX = cx; dragClientY = cy;
  if (padDebugEls) padDebugEls.forEach(el => el.style.display = "none"); // no DOM writes during drag
  dragDirty = true;
  sfx.select();
}

// pointermove ONLY records coordinates — ZERO raycast, ZERO math, ZERO allocations!
function onDragMove(e){
  if (e.pointerId !== undefined && activePointerId !== null && e.pointerId !== activePointerId) return;
  // 6px threshold: drag only starts once the finger clearly moves
  if (!drag && pendingDrag) {
    if (Math.hypot(e.clientX - pendingDrag.x, e.clientY - pendingDrag.y) < 6) return;
    const i = pendingDrag.i, px = pendingDrag.x, py = pendingDrag.y;
    pendingDrag = null;
    if (!tray[i]) return;
    startDrag(i, px, py);
    if (!drag) return;
  }
  if(!drag) { pendingDrag = null; return; }
  dragClientX = e.clientX;
  dragClientY = e.clientY;
  dragDirty = true;
}

// Executed inside requestAnimationFrame: pure mathematical ray-plane intersection (NO mesh raycast!)
function processDragInFrame(){
  if(!drag || !dragDirty || !dragRect) return;
  dragDirty = false;
  pointer.x = ((dragClientX - dragRect.left) / dragRect.width) * 2 - 1;
  pointer.y = -((dragClientY - dragRect.top) / dragRect.height) * 2 + 1;
  const p = rayToBoard();
  if(!p){ hideGhost(); return; }
  const liftZ = p.z + DRAG_FINGER_LIFT_Z;
  const pc = worldToCell(p.x, liftZ);
  // Validity/snap is quantized to board cells — only recompute when the target cell changes!
  const ck = Math.round(pc.x) * 64 + Math.round(pc.y);
  if (ck !== drag.lastCK) {
    drag.lastCK = ck;
    const snap = findMagneticSnap(drag.piece, pc.x, pc.y);
    drag.sox = snap.ox; drag.soy = snap.oy; drag.sok = snap.ok;
  }
  const ox = drag.sox, oy = drag.soy, ok = drag.sok;
  drag.ox = ox; drag.oy = oy; drag.valid = ok;

  if(ok){
    const ctr = pieceCenter(drag.piece);
    const sx = (ox + ctr.x - (SIZE - 1) / 2) * CELL;
    const sz = (oy + ctr.y - (SIZE - 1) / 2) * CELL + BOARD_Z;
    _dragTarget.set(p.x + (sx - p.x) * 0.46, 0.98, liftZ + (sz - liftZ) * 0.46);
  } else {
    _dragTarget.set(p.x, 1.05, liftZ);
  }
  dragShadow.position.y = -(dragGroup.position.y - (BOARD_Y - 0.10) + 0.02);
  showGhost(drag.piece.cells, ox, oy, ok);
}

function cancelDrag(){
  // pointercancel path: return the piece to its pad cleanly, never place it
  if(!drag) return;
  if(dragDirty) processDragInFrame();
  const { i } = drag;
  hideGhost();
  boardAPI.setBoardHighlight(false);
  drag = null;
  dragDirty = false;
  document.body.classList.remove("bg-paused");
  setDragDpr(false);
  sfx.invalid();
  const padP = padWorld(i);
  const backFit = trayObjs[i]?.fit || 0.42;
  gsap.to(dragGroup.position, {
    x: padP.x, y: padP.y, z: padP.z, duration: 0.2, ease: "back.out(1.6)",
    onComplete: () => {
      dragGroup.visible = false;
      if(trayObjs[i]) trayObjs[i].group.visible = true;
    }
  });
  gsap.to(dragGroup.scale, { x: backFit, y: backFit, z: backFit, duration: 0.18, ease: "power2.in" });
}

let moveCount = 0, movePerfFrames = 0, movePerfAcc = 0, movePerfMax = 0, movePerfActive = false;

function endDrag(){
  if(!drag) return;
  if(dragDirty) processDragInFrame();
  const { i, piece, valid, ox, oy } = drag;
  hideGhost();
  boardAPI.setBoardHighlight(false);
  drag = null;
  dragDirty = false;
  document.body.classList.remove("bg-paused");
  setDragDpr(false);
  if(valid && tryPlace(piece, ox, oy)){
    dragGroup.visible = false;
    tray[i] = null;
    clearTrayObj(i);
    // Track frame-time for the first 3 moves
    if (moveCount < 3) {
      moveCount++;
      movePerfActive = true; movePerfFrames = 0; movePerfAcc = 0; movePerfMax = 0;
    }
    afterPlacement(piece.cells.length);
    if(tray.every(p => !p)) setTimeout(() => refillTray([0, 1, 2]), 260);
  } else {
    sfx.invalid();
    const padP = padWorld(i);
    const backFit = trayObjs[i]?.fit || 0.42;
    gsap.to(dragGroup.position, {
      x: padP.x, y: padP.y, z: padP.z, duration: 0.22, ease: "back.out(1.6)",
      onComplete: () => {
        dragGroup.visible = false;
        if(trayObjs[i]) trayObjs[i].group.visible = true;
      }
    });
    gsap.to(dragGroup.scale, { x: backFit, y: backFit, z: backFit, duration: 0.20, ease: "power2.in" });
  }
}

// ---------------- boosters (Razor-sharp HTML/CSS buttons in #boosterDock) ----------------
const BOOSTER_NAMES = ["hammer", "undo", "rotate", "refresh", "dragonFire"];
document.querySelectorAll("#boosterDock [data-boost-idx]").forEach(btn => {
  btn.addEventListener("click", () => handleBooster(Number(btn.dataset.boostIdx)));
});
function refreshBoosterStates(){
  BOOSTER_NAMES.forEach((n, i) => {
    const cnt = save.boosters[n] || 0;
    const badge = $("bb_" + i);
    if(badge){
      const hasCharge = cnt > 0;
      badge.textContent = hasCharge ? String(cnt) : "▶ AD";
      badge.classList.toggle("ad", !hasCharge);
    }
    const btn = document.querySelector(`#boosterDock [data-boost-idx="${i}"]`);
    if(btn){
      btn.classList.toggle("active-mode", (i === 0 && hammerAim) || (i === 2 && !!rotateState));
    }
  });
}
function boosterCount(i){ return save.boosters[BOOSTER_NAMES[i]] || 0; }

// Project the 5 3D console sockets onto the screen and park each HTML booster
// button exactly inside its carved socket. Re-runs on resize/orientation and
// the 1s timer; DOM writes only happen when the projected px actually changes.
const boostBtns = [...document.querySelectorAll("#boosterDock [data-boost-idx]")];
const _sockV = new THREE.Vector3();
function layoutBoosters(){
  const socks = boardAPI.sockets;
  if(!socks || !socks.length || !boostBtns.length) return;
  const w = innerWidth, h = innerHeight;
  const size = Math.max(46, Math.min(w * 0.135, 62));
  for(let i=0;i<5 && i<boostBtns.length;i++){
    const s = socks[i], b = boostBtns[i];
    _sockV.set(s.x, BOARD_Y + s.y, s.z + BOARD_Z).project(camera);
    if(_sockV.z > 1) continue;
    const x = (_sockV.x * 0.5 + 0.5) * w, y = (-_sockV.y * 0.5 + 0.5) * h;
    const key = `${Math.round(x)},${Math.round(y)}`;
    if(b._lk === key) continue;
    b._lk = key;
    b.style.left = x + "px";
    b.style.top = y + "px";
    b.style.width = size + "px";
    b.style.height = size + "px";
  }
}

async function handleBooster(i){
  const name = BOOSTER_NAMES[i];
  if(state !== "playing" || paused || hammerBusy || trayBusy || rotateAnimating) return;
  // Toggle OFF rotate / hammer mode by tapping the same button again (NEVER consumes a charge!)
  if(name === "rotate" && rotateState){
    cancelRotate(true);
    refreshBoosterStates();
    console.log("[ROTATE] toggled OFF by button");
    return;
  }
  if(name === "hammer" && hammerAim){
    hammerAim = false;
    refreshBoosterStates();
    return;
  }
  if(name === "rotate" && !tray.some(Boolean)){
    sfx.invalid();
    toast(getLang() === "tr" ? "🔄 Döndürülecek parça yok!" : "🔄 No piece to rotate!");
    return;
  }
  boardAPI.pressBooster(i);
  const cnt = boosterCount(i);
  if(cnt <= 0){
    // Out of charges: non-fire boosters can use Gold if affordable OR Rewarded Ad; Dragon Fire is Rewarded Ad / IAP only!
    const goldCost = BOOSTER_PRICES[name] || 0;
    if(name !== "dragonFire" && goldCost > 0 && save.gold >= goldCost){
      addGold(-goldCost);
      addBooster(name);
      updateHUD();
      refreshBoosterStates();
      toast(`-${goldCost}🪙`);
      ev.boosterUsed(name, "gold");
    } else {
      const ok = await ads.showRewarded("booster_refill_" + name);
      if(!ok){ sfx.invalid(); toast(t("cantAfford")); return; }
      addBooster(name);
      toast(t("adReward"));
      refreshBoosterStates();
      ev.boosterUsed(name, "ad_refill");
    }
  } else {
    ev.boosterUsed(name, "inventory");
  }
  switch(name){
    case "hammer":
      cancelRotate(true);
      hammerAim = true;
      toast(getLang() === "tr" ? "🔨 Kırmak istediğin bloğa tıkla!" : "🔨 Tap any filled block to smash!");
      break;
    case "undo": cancelRotate(true); doUndo(); break;
    case "rotate": hammerAim = false; enterRotateMode(); break;
    case "refresh": cancelRotate(true); doRefresh(); break;
    case "dragonFire": cancelRotate(true); doFire(); break;
  }
  refreshBoosterStates();
}
function doUndo(){
  const s = hist.pop();
  if(!s){ sfx.invalid(); toast(getLang() === "tr" ? "Geri alınacak hamle yok!" : "Nothing to undo!"); return; }
  useBooster("undo");
  restore(s);
  sfx.swap();
}

// ---- Clean 1-Tap Rotate Booster (Tap piece -> 180ms CW spin -> update logic -> consume 1 charge -> close mode!) ----
function enterRotateMode(){
  if(!tray.some(Boolean)){ sfx.invalid(); return; }
  rotateState = { active: true };
  rotateTap = null;
  toast(getLang() === "tr" ? "🔄 Döndürmek istediğin parçaya dokun!" : "🔄 Tap a tray piece to rotate 90°!");
  sfx.select();
  console.log("[ROTATE] mode ON");
}
let rotateAnimating = false;

function rotatePadOnce(i){
  if(!rotateState || rotateAnimating || !tray[i] || !trayObjs[i]) return;
  rotateAnimating = true;
  const obj = trayObjs[i];
  sfx.swap();
  gsap.to(obj.inner.rotation, {
    y: obj.inner.rotation.y - (Math.PI / 2),
    duration: 0.18,
    ease: "back.out(1.7)",
    onComplete: () => {
      try {
        if (tray[i]) {
          const cells = rotateCells(tray[i].cells);
          tray[i] = { cells, color: tray[i].color, rot: (tray[i].rot + 1) % 4 };
          const { w, h } = dims(cells);
          const fit = Math.min(0.74, 1.44 / Math.max(w, h, 1.6));
          obj.inner.rotation.y = 0;
          obj.inner.scale.setScalar(fit);
          obj.group.scale.setScalar(1);
          obj.fit = fit;
          obj.piece = tray[i];
          const mesh = obj.inner.isMesh ? obj.inner : obj.inner.children[0];
          if (mesh && mesh.isMesh) mesh.geometry = getMergedPieceGeo(cells);
          useBooster("rotate");
          sfx.snap();
          markDirty();
          console.log(`[ROTATE] done pad=${i} newRot=${tray[i].rot} remaining=${save.boosters.rotate}`);
        }
      } finally {
        rotateAnimating = false;
        trayBusy = false;
        rotateState = null;
        rotateTap = null;
        for (let k = 0; k < 3; k++) {
          if (trayObjs[k]) trayObjs[k].group.scale.setScalar(1);
        }
        refreshBoosterStates();
      }
    }
  });
}
function cancelRotate(silent = false){
  if(!rotateState) return;
  rotateAnimating = false;
  rotateState = null;
  rotateTap = null;
  for (let k = 0; k < 3; k++) {
    if (trayObjs[k]) trayObjs[k].group.scale.setScalar(1);
  }
  $("rotateBar").classList.remove("show", "picked");
  if(!silent) sfx.invalid();
}

function doRefresh(){
  if(!useBooster("refresh")) return;
  hist.push(snapshot());
  for(let i = 0; i < 3; i++){ tray[i] = null; clearTrayObj(i); }
  refillTray();
}
// Dragon Fire: finds the densest 3x3 area on the board, swoops down & breathes 3D fire to clear it!
function findDensest3x3(){
  let bestCells = [];
  for(let cy = 1; cy <= SIZE - 2; cy++){
    for(let cx = 1; cx <= SIZE - 2; cx++){
      const c = crush3x3(grid, cx, cy);
      if(c.length > bestCells.length) bestCells = c;
    }
  }
  return bestCells.length ? bestCells : clearRandom(grid, 9);
}
function doFire(){
  const cells = findDensest3x3();
  if(!cells.length){ sfx.invalid(); return; }
  if(!useBooster("dragonFire")) return;
  hist.push(snapshot());
  sfx.fire();
  cameraShake(1.35);
  // Collect melting block positions & colors, remove from grid immediately, and run 0.92s pooled molten melt!
  const meltItems = [];
  for(const { x, y } of cells){
    const col = grid[y][x];
    if(col < 0) continue;
    grid[y][x] = -1;
    removeCellMesh(x, y);
    const p = cellWorld(x, y, BOARD_Y - 0.12);
    meltItems.push({ x: p.x, y: p.y, z: p.z, colorHex: BLOCK_COLORS[col % BLOCK_COLORS.length] });
  }
  syncBoardBridges();
  dragonMelt.triggerMelt(meltItems, () => {
    score += meltItems.length * 25;
    updateHUD();
    if(!hasAnyMove(grid, tray)) gameOver();
  });
}

// ---------------- HUD / toast ----------------
let toastTimer = null;
function toast(msg){
  const el = $("toast");
  el.textContent = msg;
  el.style.opacity = 1;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.style.opacity = 0, 1800);
}
// ---------------- Static data-driven backdrop (themes.json + assets/backgrounds/<id>/*.webp) ----------------
// Replaces the old animated gradient/orb/star backdrop: ZERO CSS animations now —
// the only backdrop cost is one static layer composite + a 250ms crossfade on theme change.
initBgThemes();
let pendingBgRevert = false;
setInterval(() => {
  // Rental expiry: swap immediately outside gameplay; mid-game defer to next placement
  if(drag) return;
  if(state === "playing"){ if(!bgThemeStillValid()) pendingBgRevert = true; }
  else tickBgTheme();
  updateBgRentBadge();
}, 1000);

function updateBgRentBadge(){
  const badge = $("bgRentBadge"), val = $("bgRentVal");
  if(!badge || !val) return;
  const id = appliedBgId() || activeBgThemeId();
  const meta = id ? bgThemeMeta(id) : null;
  if(!meta || meta.erisim === "free" || bgThemeOwned(id, meta.erisim)) { badge.style.display = "none"; return; }
  const ri = bgThemeRentInfo(id);
  if(!ri.active){
    badge.style.display = "none";
    if(pendingBgRevert){ pendingBgRevert = false; tickBgTheme(); }
    return;
  }
  const h = Math.floor(ri.hoursLeft), m = Math.floor((ri.hoursLeft - h) * 60);
  val.textContent = `${h}h ${m}m`;
  badge.style.display = "";
}

function updateHUD(){
  $("scoreBig").textContent = score;
  $("scoreSub").textContent = `${t("go_best")} ${Math.max(best, score)}`;
  $("hudGoldVal").textContent = save.gold;
  $("menuGoldVal").textContent = save.gold;
  if(state === "menu") $("menuBest").textContent = `🏆 ${t("go_best")}: ${best}`;
  updateBgRentBadge();
}

// ---------------- flow ----------------
function showOverlay(id){ document.getElementById(String(id).replace(/^#/, "")).classList.add("show"); }
function hideOverlay(id){ document.getElementById(String(id).replace(/^#/, "")).classList.remove("show"); }
function hideAllOverlays(){
  document.querySelectorAll(".overlay").forEach(o => o.classList.remove("show"));
}

function showMenu(){
  cancelRotate(true); hammerAim = false;
  state = "menu"; paused = false;
  hideAllOverlays();
  $("menuOverlay").classList.add("show");
  $("hud").style.display = "none";
  camMode = "menu";
  fitToScreen(0.5);
  applyDragonColor();
  updateHUD();
  refreshBoosterStates();
}

function startGame(){
  cancelRotate(true); hammerAim = false;
  // rental skin applies for this run only
  const skin = getActiveSkin();
  const hex = parseInt((DRAGON_SKINS.find(s => s.id === skin) || DRAGON_SKINS[0]).swatch.slice(1), 16);
  village.setDragon(hex);
  clearRentedSkin();
  state = "playing"; paused = false;
  score = 0; combo = 0; hist = [];
  grid = emptyGrid();
  clearBoardMeshes();
  tray = makeTray();
  for(let i = 0; i < 3; i++) clearTrayObj(i);
  rebuildTray();
  hideAllOverlays();
  $("hud").style.display = "block";
  updateHUD();
  refreshBoosterStates();
  camMode = "game";
  fitToScreen(0.45);
  ev.gameStart();
}

function gameOver(){
  state = "over";
  sfx.lose();
  const isBest = score > best;
  if(isBest){ best = score; save.bestScore = best; persist(); }
  ev.gameOver(score, best);
  $("go_score").textContent = score;
  $("go_best").textContent = `${t("go_best")}: ${best}`;
  $("go_new").classList.toggle("show", isBest && score > 0);
  setTimeout(() => showOverlay("#gameOverOverlay"), 600);
}

// ---------------- shop ----------------
let preview = null;         // createDragonPreview instance
let previewKind = "dragon"; // dragon | block
let previewId = null;

function renderShop(){
  $("s_gold").textContent = save.gold;
  // piggy
  $("shopPiggyFill").style.width = `${Math.min(100, (save.piggyGold / 3000) * 100)}%`;
  $("shopPiggyTxt").textContent = `${Math.min(save.piggyGold, 3000)} / 3000 🪙`;
  // dragon skins
  const dg = $("dragonSkinsGrid");
  dg.innerHTML = "";
  const active = getActiveSkin();
  for(const s of DRAGON_SKINS){
    const owned = isSkinOwned(s.id);
    const sel = active === s.id;
    const tile = document.createElement("div");
    tile.className = "skin-tile" + (sel ? " active" : "");
    tile.innerHTML = `<div class="skin-orb" style="background:radial-gradient(circle at 35% 30%,#fff8,#fff0 30%,${s.swatch} 75%)"></div>
      <div class="skin-lbl">${getLang() === "tr" ? s.nameTr : s.nameEn}</div>
      <div class="skin-st">${sel ? "✔ " + t("select") : owned ? t("owned") : s.price}</div>`;
    tile.onclick = () => openPreview("dragon", s.id);
    dg.appendChild(tile);
  }
  // block skins
  const bg = $("blockSkinsGrid");
  bg.innerHTML = "";
  const bActive = getBlockSkin();
  for(const s of SKIN_LIST){
    const owned = isBlockSkinOwned(s.id);
    const sel = bActive === s.id;
    const tile = document.createElement("div");
    tile.className = "shop-card" + (sel ? " emerald" : "");
    tile.style.cssText = "padding:10px 6px;text-align:center";
    const sw = { classic: "#0066ff", neon: "#39f6ff", diamond: "#bfe8ff", gold: "#ffd24a", lava: "#ff5a1a", sugar: "#ffb3d1" }[s.id] || "#888";
    tile.innerHTML = `<div class="skin-orb" style="width:30px;height:30px;margin:0 auto 6px;background:${sw};border-color:#fff3b0"></div>
      <div class="name" style="font-size:11.5px">${t("bs_" + s.id)}</div>
      <div class="price" style="font-size:13px">${sel ? "✔" : owned ? t("owned") : s.price + "🪙"}</div>
      <button class="btn small" style="width:100%;font-size:10.5px;padding:5px 4px">${sel ? t("select") : t("buy")}</button>`;
    tile.onclick = () => openPreview("block", s.id);
    bg.appendChild(tile);
  }
  // booster prices
  for(const k of ["hammer", "undo", "rotate", "refresh"]){
    const p = $("p_" + k); if(p) p.textContent = BOOSTER_PRICES[k] + "🪙";
  }
  renderBgThemes();
}

// ---------------- Background themes shop tab ----------------
let bgPreviewId = null;
// One-time 3D thumbnail per theme, rendered with the MAIN WebGLRenderer (no
// second context). Cached as PNG dataURLs; built lazily so shop open stays cheap.
const _thumbCache = new Map();
function themeThumb(id){
  if(_thumbCache.has(id)) return Promise.resolve(_thumbCache.get(id));
  return new Promise(res => setTimeout(() => {
    try{
      const url = renderThemeThumb(id, renderer, 240, 150);
      _thumbCache.set(id, url); res(url);
    }catch(e){ console.warn("[bg3d] thumb failed", id, e); res(null); }
  }, 0));
}
function renderBgThemes(){
  const grid = $("bgThemesGrid");
  if(!grid) return;
  grid.innerHTML = "";
  const sel = save.bgTheme ? save.bgTheme.selected : "varsayilan_acik_mavi";
  for(const th of listBgThemes()){
    const owned = bgThemeOwned(th.id, th.erisim);
    const ri = bgThemeRentInfo(th.id);
    const isSel = sel === th.id;
    const tile = document.createElement("div");
    tile.className = "skin-tile" + (isSel ? " active" : "");
    const status = th.erisim === "free" ? "FREE" : (owned ? t("owned") : (ri.active ? `⏳ ${Math.ceil(ri.hoursLeft)}h` : (th.erisim === "rent" ? "🎬/💎" : "💎")));
    tile.innerHTML = `<div class="skin-orb" style="background:${th.onizleme || "#888"}"></div>
      <div class="skin-lbl">${getLang() === "tr" ? (th.ad || th.id) : (th.adEn || th.ad || th.id)}</div>
      <div class="skin-st">${isSel ? "✔ " + t("select") : status}</div>`;
    const orb = tile.querySelector(".skin-orb");
    themeThumb(th.id).then(u => { if(u && orb.isConnected) orb.style.backgroundImage = `url(${u})`; });
    tile.onclick = () => openBgPreview(th.id);
    grid.appendChild(tile);
  }
  // Bundle card
  const bundle = getBgBundle();
  if(bundle){
    const tile = document.createElement("div");
    tile.className = "skin-tile" + (save.bgTheme && save.bgTheme.bgAll ? " active" : "");
    tile.innerHTML = `<div class="skin-orb" style="background:conic-gradient(#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)"></div>
      <div class="skin-lbl">${getLang() === "tr" ? bundle.ad : (bundle.adEn || bundle.ad)}</div>
      <div class="skin-st">${save.bgTheme && save.bgTheme.bgAll ? "✔ " + t("owned") : "💎 " + bundleIapPrice()}</div>`;
    tile.onclick = () => buyBgBundle();
    grid.appendChild(tile);
  }
}
function bundleIapPrice(){
  const b = getBgBundle();
  const prod = b && IAP_PRODUCTS.bg_bundle_all;
  return prod ? prod.price : "$4.99";
}
async function bgThemePriceLabel(theme){
  // Play Billing localized price when the store is live; falls back to config price
  try{
    const C = window.CdvPurchase;
    if(C && C.store && theme.iapProductId){
      const p = C.store.get(theme.iapProductId, C.Platform.GOOGLE_PLAY);
      const offer = p && p.getOffer && p.getOffer();
      const ph = offer && offer.pricingPhase;
      if(ph && ph.price) return ph.price;
    }
  }catch(_){}
  const key = theme.iapProductId ? Object.keys(IAP_PRODUCTS).find(k => IAP_PRODUCTS[k].sku === theme.iapProductId) : null;
  return key ? IAP_PRODUCTS[key].price : "$1.99";
}
function openBgPreview(id){
  const th = getBgTheme(id);
  if(!th) return;
  bgPreviewId = id;
  hideOverlay("#shopOverlay");
  $("bp_title").textContent = `🌄 ${getLang() === "tr" ? (th.ad || th.id) : (th.adEn || th.ad || th.id)}`;
  $("bp_desc").textContent = th.erisim === "free" ? "FREE" :
    (th.erisim === "rent" ? "🎬 Watch ad for +3h (max 24h) · or buy forever" : "💎 Permanent unlock");
  // Live preview: the REAL 3D theme applies to the backdrop behind this translucent panel,
  // slowly orbiting while the overlay is open; the panel thumb shows a cached 3D render.
  previewBgTheme(id, 14000);
  themeEnv.setOrbit(true);
  const bpbg = $("bp_preview_bg");
  bpbg.style.background = th.onizleme || "#888";
  bpbg.style.backgroundSize = "cover";
  themeThumb(id).then(u => { if(u && bgPreviewId === id) bpbg.style.backgroundImage = `url(${u})`; });
  const owned = bgThemeOwned(id, th.erisim);
  const rentable = bgThemeRentInfo(id).active; // rented themes are selectable while the rental lasts
  const isSel = (save.bgTheme && save.bgTheme.selected) === id;
  $("btnBgRent").style.display = (th.erisim === "rent" && !owned) ? "" : "none";
  $("btnBgBuy").style.display = (th.erisim !== "free" && !owned) ? "" : "none";
  $("btnBgSelect").style.display = isSel ? "none" : "";
  $("btnBgSelect").disabled = !(owned || rentable);
  const ri = bgThemeRentInfo(id);
  $("bp_status").textContent = owned ? t("owned")
    : (ri.active ? `⏳ ${Math.floor(ri.hoursLeft)}h ${Math.floor((ri.hoursLeft % 1) * 60)}m ${t("select")}` : (isSel ? t("select") : ""));
  bgThemePriceLabel(th).then(p => { const b = $("btnBgBuy"); if(b && bgPreviewId === id) b.textContent = "💎 " + p; });
  showOverlay("#bgPreviewOverlay");
}
$("btnBgTry").onclick = () => {
  if(!bgPreviewId) return;
  previewBgTheme(bgPreviewId, 14000); // replay the 14s live trial on the real backdrop
  toast("▶ " + (getLang() === "tr" ? "14 sn deneme" : "14s trial"));
};
$("btnBgClose").onclick = () => { previewBgThemeEnd(); themeEnv.setOrbit(false); bgPreviewId = null; hideOverlay("#bgPreviewOverlay"); openShop(); };
$("btnBgSelect").onclick = () => {
  if(!bgPreviewId) return;
  const id = bgPreviewId;
  const th = getBgTheme(id);
  const usable = bgThemeOwned(id, th.erisim) || bgThemeRentInfo(id).active;
  $("btnBgClose").onclick(); // ends preview -> restores previous theme
  if(usable){ selectBgTheme(id); applyActiveTheme(); toast(t("select")); }
  else toast(t("cantAfford"));
};
$("btnBgRent").onclick = async () => {
  if(!bgPreviewId) return;
  const id = bgPreviewId;
  const ok = await ads.showRewarded("bg_theme_rent_" + id);
  if(!ok){ toast("📵 " + (getLang() === "tr" ? "Reklam hazır değil" : "Ad not ready")); return; }
  {
    const added = rentBgTheme(id, 3, 24);
    toast(added ? "+3h 🌄" : "⏳ 24h limit");
    renderBgThemes();
    if(added && (save.bgTheme.selected === id || activeBgThemeId() === id)) applyActiveTheme();
    updateBgRentBadge();
  }
};
$("btnBgBuy").onclick = async () => {
  if(!bgPreviewId) return;
  const id = bgPreviewId;
  const th = getBgTheme(id);
  const key = th.iapProductId ? Object.keys(IAP_PRODUCTS).find(k => IAP_PRODUCTS[k].sku === th.iapProductId) : null;
  if(!key){ toast("—"); return; }
  const ok = await iap.buy(key);
  if(ok){ ownBgTheme(id); toast(t("adReward")); $("btnBgClose").onclick(); selectBgTheme(id); applyActiveTheme(); renderBgThemes(); }
};
async function buyBgBundle(){
  const ok = await iap.buy("bg_bundle_all");
  if(ok){ if(save.bgTheme) save.bgTheme.bgAll = true; persist(); toast(t("adReward")); renderBgThemes(); }
}

function openPreview(kind, id){
  previewKind = kind; previewId = id;
  hideOverlay("#shopOverlay");
  $("skinPreviewOverlay").classList.add("show");
  if(!preview){
    preview = createShopPreview($("skinPreviewCanvas"));
  }
  if(kind === "dragon"){
    const s = DRAGON_SKINS.find(x => x.id === id) || DRAGON_SKINS[0];
    $("sp_title").textContent = `🐉 ${getLang() === "tr" ? s.nameTr : s.nameEn}`;
    $("sp_desc").textContent = getLang() === "tr" ? s.descTr : s.descEn;
    $("bsRow").style.display = "none";
    const btnGold = $("btnSkinGold"), btnBuy = $("btnSkinBuy"), btnRent = $("btnSkinRent");
    const owned = isSkinOwned(id);
    const sel = getActiveSkin() === id;
    btnRent.style.display = owned ? "none" : "";
    btnGold.style.display = sel ? "none" : "";
    btnBuy.style.display = owned ? "none" : "";
    if(owned && !sel){
      btnGold.textContent = t("select");
      btnGold.disabled = false;
    } else if(!owned){
      const cost = (save.vip || s.goldCost === 0) ? 0 : s.goldCost;
      btnGold.textContent = cost === 0 ? t("select") : t("buyGold").replace("{n}", cost);
      btnGold.disabled = save.gold < cost && cost > 0;
      btnBuy.textContent = "💎 $1.99";
    }
    const hex = parseInt(s.swatch.slice(1), 16);
    preview.showDragon(hex);
  } else {
    const s = SKIN_LIST.find(x => x.id === id) || SKIN_LIST[0];
    $("sp_title").textContent = `🧱 ${t("bs_" + s.id)}`;
    $("sp_desc").textContent = s.desc;
    $("bsRow").style.display = "flex";
    const owned = isBlockSkinOwned(id);
    const sel = getBlockSkin() === id;
    $("btnBsGold").textContent = sel ? "✔ " + t("select") : owned ? t("select") : t("buyGold").replace("{n}", s.price);
    $("btnBsGold").disabled = !owned && !sel && save.gold < s.price;
    $("btnBsAd").style.display = owned || sel ? "none" : "";
    preview.showBlockSkin(id);
    $("btnSkinRent").style.display = "none";
    $("btnSkinGold").style.display = "none";
    $("btnSkinBuy").style.display = "none";
  }
}

// skin preview buttons
$("btnSkinClose").onclick = () => { if(preview) preview.stop(); hideOverlay("#skinPreviewOverlay"); openShop(); };
$("btnSkinRent").onclick = async () => {
  if(previewKind !== "dragon" || !previewId) return;
  const ok = await ads.showRewarded("dragon_skin_rent");
  if(ok){ rentSkin(previewId); toast(t("adReward")); applyDragonColor(); hideOverlay("#skinPreviewOverlay"); openShop(); }
};
$("btnSkinGold").onclick = () => {
  if(previewKind !== "dragon" || !previewId) return;
  if(isSkinOwned(previewId)){ selectSkin(previewId); afterSkinChange(); return; }
  const s = DRAGON_SKINS.find(x => x.id === previewId);
  const cost = (save.vip || s.goldCost === 0) ? 0 : s.goldCost;
  if(save.gold < cost){ toast(t("cantAfford")); return; }
  if(cost) addGold(-cost);
  unlockSkin(previewId); selectSkin(previewId);
  afterSkinChange();
};
$("btnSkinBuy").onclick = async () => {
  if(previewKind !== "dragon" || !previewId) return;
  const ok = await iap.buy("skin_unlock");
  if(ok){
    unlockSkin(previewId); selectSkin(previewId);
    afterSkinChange();
  }
};
$("btnBsGold").onclick = () => {
  if(previewKind !== "block" || !previewId) return;
  const s = SKIN_LIST.find(x => x.id === previewId);
  if(isBlockSkinOwned(previewId)){ selectBlockSkin(previewId); skinId = previewId; clearBlockMatCacheSafe(); afterSkinChange(); return; }
  if(save.gold < s.price){ toast(t("cantAfford")); return; }
  addGold(-s.price);
  unlockBlockSkin(previewId);
  skinId = previewId; clearBlockMatCacheSafe();
  afterSkinChange();
};
$("btnBsAd").onclick = async () => {
  if(previewKind !== "block" || !previewId) return;
  const ok = await ads.showRewarded("block_skin_unlock");
  if(ok){ unlockBlockSkin(previewId); skinId = previewId; clearBlockMatCacheSafe(); afterSkinChange(); }
};
function clearBlockMatCacheSafe(){ try{ clearBlockMatCache(); }catch(_){} }
function afterSkinChange(){
  hideOverlay("#skinPreviewOverlay");
  openShop();
  applyDragonColor();
  rebuildTray();
  // rebuild placed cells with new skin
  applyBoardSkinMaterials();
  syncBoardBridges();
}
function applyDragonColor(){
  const skin = getActiveSkin();
  const s = DRAGON_SKINS.find(x => x.id === skin) || DRAGON_SKINS[0];
  village.setDragon(parseInt(s.swatch.slice(1), 16));
}
function openShop(){
  renderShop();
  hideOverlay("#skinPreviewOverlay");
  hideOverlay("#menuOverlay");
  hideOverlay("#gameOverOverlay");
  showOverlay("#shopOverlay");
  updateHUD();
}
$("btnShop").onclick = () => { sfx.select(); openShop(); };
$("btnGoShop").onclick = () => { sfx.select(); openShop(); };
$("btnShopBack").onclick = () => {
  if(preview) preview.stop();
  hideOverlay("#shopOverlay");
  if(state === "menu") showMenu(); else if(state === "over"){ showOverlay("#gameOverOverlay"); }
  else { $("hud").style.display = "block"; }
};
$("btnRestore").onclick = async () => { const ok = await iap.restore(); toast(ok ? t("restored") : "—"); renderShop(); };
$("btnSettingsRestore").onclick = async () => { const ok = await iap.restore(); toast(ok ? t("restored") : "—"); };

// IAP + free gold + booster buy buttons (delegated)
document.addEventListener("click", async e => {
  const iapBtn = e.target.closest("[data-iap]");
  if(iapBtn){
    const key = iapBtn.dataset.iap;
    if(key === "freegold" || iapBtn.dataset.freegold !== undefined){
      const ok = await ads.showRewarded("freegold");
      if(ok){ addGold(500); toast("+500 🪙"); updateHUD(); renderShop(); }
      return;
    }
    const ok = await iap.buy(key);
    if(ok){ toast(t("adReward")); updateHUD(); renderShop(); }
    return;
  }
  const bb = e.target.closest("[data-buyboost]");
  if(bb){
    const name = bb.dataset.buyboost;
    if(name === "dragonFire"){
      const ok = await ads.showRewarded("dragon_fire");
      if(ok){ addBooster("dragonFire"); toast(t("adReward")); refreshBoosterStates(); renderShop(); }
      return;
    }
    if(buyBooster(name)){ toast("+1 " + name); refreshBoosterStates(); renderShop(); }
    else toast(t("cantAfford"));
  }
});

// ---------------- menu / game buttons ----------------
$("btnPlay").onclick = () => { sfx.select(); startGame(); };
$("btnRetry").onclick = () => { sfx.select(); startGame(); };
$("btnGoMenu").onclick = () => { sfx.select(); showMenu(); };
$("btnPause").onclick = () => {
  if(state !== "playing") return;
  paused = !paused;
  if(paused) showOverlay("#pauseOverlay"); else hideOverlay("#pauseOverlay");
};
$("btnResume").onclick = () => { paused = false; hideOverlay("#pauseOverlay"); };
$("btnQuitAsk").onclick = () => $("quitConfirmBox").classList.add("show");
$("btnQuitStay").onclick = () => $("quitConfirmBox").classList.remove("show");
$("btnQuit").onclick = () => { paused = false; hideOverlay("#pauseOverlay"); gameOver(); };
$("hudGoldChip").onclick = $("menuGoldChip").onclick = () => { sfx.select(); openShop(); };
$("btnSound").onclick = () => { const on = !save.sound; setMuted(!on); save.sound = on; persist(); syncToggles(); };

// settings
$("btnSettings").onclick = () => { sfx.select(); showOverlay("#settingsOverlay"); };
$("btnSettingsBack").onclick = () => hideOverlay("#settingsOverlay");
$("btnReset").onclick = () => { resetSave(); location.reload(); };

// pause toggles
function syncToggles(){
  const snd = save.sound !== false;
  $("togSound").classList.toggle("off", !snd);
  $("togSound").querySelector(".ic").textContent = snd ? "🔊" : "🔇";
  $("btnSound").textContent = snd ? "🔊" : "🔇";
  $("togMusic").classList.toggle("off", save.music === false);
  $("togHaptics").classList.toggle("off", save.haptics === false);
}
$("togSound").onclick = () => { const on = save.sound === false; setMuted(on); save.sound = on; persist(); syncToggles(); };
$("togMusic").onclick = () => { save.music = !save.music; persist(); $("togMusic").classList.toggle("off", !save.music); };
$("togHaptics").onclick = () => { save.haptics = !save.haptics; persist(); $("togHaptics").classList.toggle("off", !save.haptics); };

// ---------------- language ----------------
function buildLangRow(el){
  el.innerHTML = "";
  for(const l of LANGS){
    const b = document.createElement("button");
    b.className = "lang" + (getLang() === l ? " active" : "");
    b.textContent = l.toUpperCase();
    b.onclick = () => { setLang(l); save.lang = l; persist(); applyLang(); buildLangRow($("langRow")); buildLangRow($("pauseLangRow")); };
    el.appendChild(b);
  }
}
function applyLang(){
  const map = {
    m_title: "m_title", m_sub: "m_sub",
    btnPlay: null, btnShop: null,
    go_title: "go_title", go_best: "go_best", go_new: "go_new",
    btnRetry: null, btnGoMenu: null, btnGoShop: null,
    s_title: "shopTitle", s_dragonsTitle: "s_dragonsTitle", s_skinsTitle: "s_skinsTitle",
    s_packsTitle: "packsTitle", s_boostTitle: "s_boostTitle",
    sp_title: "sp_title",
    set_title: "settings", set_langLbl: "langName", btnSettingsBack: "back",
    p_title: "paused", btnResume: "resume", btnQuitAsk: "quit", btnQuitStay: "stay", btnQuit: "quitLevel",
    quitWarnTxt: "quitWarnTxt", lblSound: "soundLbl", lblMusic: "music", lblHaptics: "haptics",
    bootLoading: "bootLoading",
    bn_undo: "bn_undo", bn_rotate: "bn_rotate", bn_refresh: "bn_refresh",
    n_starter: "starter", d_starter: "starterDesc", b_starter: "badge80",
    n_vip: "vip", d_vip: "vipDesc", b_vip: "badgePopular",
    n_weekend: "weekend", d_weekend: "weekendDesc", b_weekend: "badgeBest",
    n_piggy: "piggy", n_chest_gold: "chestGold", n_chest_royal: "chestRoyal",
    n_freegold: "freegold", d_freegold: "freegoldDesc",
    b_first: "badge75", b_master: "badgePopular", b_legend: "badgeBest", b_royal: "badgeBest",
    b_dfire: "badgePopular", b_energy: "badge70", b_shieldpack: "badge80",
    b_weekly: "badgePopular", b_mega: "badgeBest", b_treasury: "badgeBest",
    n_firstspark: "n_firstspark", d_firstspark: "d_firstspark",
    n_masterchest: "n_masterchest", d_masterchest: "d_masterchest",
    n_legendtreasure: "n_legendtreasure", d_legendtreasure: "d_legendtreasure",
    n_energy2h: "n_energy2h", d_energy2h: "d_energy2h",
    n_shield: "n_shield", d_shield: "d_shield",
    n_weekly: "n_weekly", d_weekly: "d_weekly",
    n_mega: "n_mega", d_mega: "d_mega",
    n_treasury: "n_treasury", d_treasury: "d_treasury",
    n_dfire: "n_dfire", d_dfire: "d_dfire",
    bn_hammer: "hammer", bn_fire: "dragonFire",
    btnRestore: "restore", btn_iap_starter: null, btn_iap_vip: null,
    s_boostTitle2: null
  };
  for(const id in map){
    const el = $(id); if(!el) continue;
    const key = map[id];
    if(key) el.textContent = t(key);
  }
  $("btnPlay").textContent = "▶ " + t("play");
  $("btnShop").textContent = "🛒 " + t("shop");
  $("btnRetry").textContent = "↻ " + t("tryAgain");
  $("btnGoMenu").textContent = "🏠 " + t("back");
  $("btnGoShop").textContent = "🛒 " + t("shop");
  $("btnShopBack").textContent = t("back");
  $("btnSettings").textContent = "⚙️ " + t("settings");
  $("quitWarnTxt").textContent = t("quitWarnTxt");
  const bl = document.querySelector(".boot-label");
  if(bl) bl.textContent = t("bootLoading");
  $("go_title").textContent = t("go_title");
  $("sp_title").textContent = t("sp_title");
  buildLangRow($("langRow"));
  buildLangRow($("pauseLangRow"));
  syncToggles();
}

// ---------------- pointer events ----------------
const cv = renderer.domElement;
cv.addEventListener("pointerdown", onPointerDown);
cv.addEventListener("pointermove", onDragMove);
window.addEventListener("pointerup", onPointerUp);
cv.addEventListener("pointercancel", (e) => {
  if (e.pointerId !== undefined && activePointerId !== null && e.pointerId !== activePointerId) return;
  activePointerId = null; pendingDrag = null; rotateTap = null;
  try { if (e.pointerId !== undefined) cv.releasePointerCapture(e.pointerId); } catch (_) {}
  // Clean return-to-tray — NEVER place the piece on cancel (no stuck state!)
  if (drag) cancelDrag();
});

// Debug FPS overlay toggle (?debug OR triple-tap Score pill on phone!)
let perfHudOn = typeof location !== "undefined" && location.search.includes("debug");
const perfHudEl = $("perfHud");
if(perfHudOn && perfHudEl) perfHudEl.classList.add("show");
let _tapCnt = 0, _tapT = 0;
const scoreTap = $("scorePillTap");
if(scoreTap){
  scoreTap.addEventListener("click", () => {
    const now = performance.now();
    if(now - _tapT < 550) _tapCnt++; else _tapCnt = 1;
    _tapT = now;
    if(_tapCnt >= 3){
      _tapCnt = 0;
      perfHudOn = !perfHudOn;
      if(perfHudEl) perfHudEl.classList.toggle("show", perfHudOn);
    }
  });
}

// ---------------- resize / orientationchange / loop ----------------
function resize(){
  const { w, h } = getViewportSize();
  renderer.setSize(w, h);
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
  if (composer) composer.setSize(w, h);
  fitToScreen(0.01);
}
window.addEventListener("resize", resize);
window.addEventListener("orientationchange", () => setTimeout(resize, 120));
resize();

const clock = new THREE.Clock();
let menuT = 0;
// Device quality profile + strictly consistent dynamic resolution (profile & DPR cap ALWAYS stay in sync!)
let qualityProfile = INITIAL_PROFILE;
let dynDpr = profileMaxDpr(qualityProfile);
// Perf A/B params: ?dpr=N forces pixel ratio, ?nobg hides the CSS backdrop layer
{ const qs = new URLSearchParams(location.search);
  const dq = parseFloat(qs.get("dpr") || "");
  if (dq > 0) dynDpr = Math.min(dq, window.devicePixelRatio || 1);
  if (qs.has("nobg")) { const fx = document.getElementById("bgFX"); if (fx) fx.style.display = "none"; themeEnv.setVisible(false); }
}
let benchDone = !!getSavedQualityProfile();
const DPR_LOCK = (() => { try { return parseFloat(new URLSearchParams(location.search).get("dpr") || "") > 0; } catch(_) { return false; } })();
let benchFrames = 0, benchTime = 0;
let fpsFrames = 0, fpsAcc = 0, worstDt = 0, perfHudAcc = 0, perfLogged = false;
let lowFpsStreak = 0, highFpsStreak = 0;
let idleSkipDone = false;

function applyQualityProfile(p, persistProfile = true){
  qualityProfile = p;
  document.body.classList.toggle("low-profile", p === "low");
  const maxD = profileMaxDpr(p);
  const minD = Math.min(window.devicePixelRatio || 1, 1.75);
  if (!DPR_LOCK) dynDpr = Math.max(minD, Math.min(dynDpr, maxD));
  renderer.setPixelRatio(effDpr());
  const wantShadow = p !== "low" && !new URLSearchParams(location.search).has("noshadow");
  if (renderer.shadowMap.enabled !== wantShadow) {
    renderer.shadowMap.enabled = wantShadow;
    if (lights && lights.key) lights.key.castShadow = wantShadow;
    if (wantShadow) renderer.shadowMap.needsUpdate = true;
  }
  markDirty();
  if (persistProfile) saveQualityProfile(p);
}
document.body.classList.toggle("low-profile", qualityProfile === "low");

function isSceneOccluded(){
  return document.hidden || paused ||
    $("shopOverlay").classList.contains("show") ||
    $("skinPreviewOverlay").classList.contains("show") ||
    $("settingsOverlay").classList.contains("show");
}

function loop(){
  requestAnimationFrame(loop);
  const rawDt = clock.getDelta();
  const dt = Math.min(rawDt, 0.05);
  const t = clock.elapsedTime;

  if (isSceneOccluded()) {
    if (!idleSkipDone) {
      idleSkipDone = true;
      if (composer) composer.render(dt);
      else renderer.render(scene, camera);
    }
    return;
  }
  idleSkipDone = false;
  menuT += dt;

  // One-time ~1s post-warmup device benchmark (relaxed threshold so P30 Lite stays "mid" at 55+ FPS!)
  if (!benchDone && !DPR_LOCK && t >= 0.6 && rawDt < 0.12) {
    benchFrames++; benchTime += rawDt;
    if (benchTime >= 1.0) {
      benchDone = true;
      const bFps = benchFrames / benchTime;
      const cores = navigator.hardwareConcurrency || 4;
      const mem = navigator.deviceMemory || 4;
      const picked = (bFps < 28 || (cores <= 4 && mem <= 2)) ? "low" : (bFps < 50 || IS_MOBILE_GPU ? "mid" : "high");
      applyQualityProfile(picked, true);
    }
  }

  // Log frame-time spikes (> 32ms) with exact cause tag when ?debug is active
  if (perfHudOn && rawDt > 0.032 && rawDt < 0.5) {
    const tag = activeRockets.length || lineBurst.isActive() ? "clear_burst"
      : (trayBusy ? "tray_refill" : (drag ? "drag" : (movePerfActive ? `move#${moveCount}` : "idle")));
    console.log(`[SPIKE] ${(rawDt * 1000).toFixed(1)}ms phase=${tag}`);
  }

  // Track frame-time for first 3 moves (0.6s window per move)
  if (movePerfActive) {
    movePerfFrames++; movePerfAcc += rawDt;
    if (rawDt > movePerfMax) movePerfMax = rawDt;
    if (movePerfAcc >= 0.6) {
      movePerfActive = false;
      const avgMs = (movePerfAcc / Math.max(1, movePerfFrames)) * 1000;
      console.log(`[PERF] move#${moveCount} avg=${avgMs.toFixed(1)}ms max=${(movePerfMax * 1000).toFixed(1)}ms fps=${(movePerfFrames / movePerfAcc).toFixed(0)}`);
    }
  }

  // Frame-time tracking & on-screen ?debug overlay (updated 2x/sec)
  fpsFrames++; fpsAcc += rawDt; perfHudAcc += rawDt;
  if (rawDt > worstDt) worstDt = rawDt;
  if (drag) { dragFpsN++; dragFpsAcc += rawDt; if (rawDt > dragFpsMax) dragFpsMax = rawDt; }
  if (perfHudOn && perfHudEl && perfHudAcc >= 0.5) {
    const fpsNow = fpsFrames / Math.max(0.001, fpsAcc);
    const avgMs = (fpsAcc / Math.max(1, fpsFrames)) * 1000;
    const dragInfo = dragFpsN ? ` drag:${((dragFpsAcc / dragFpsN) * 1000).toFixed(1)}/${(dragFpsMax * 1000).toFixed(1)}ms js:${(dragJSAcc / Math.max(1, dragJSN)).toFixed(1)} ren:${(dragRenAcc / Math.max(1, dragRenN)).toFixed(1)}` : "";
    perfHudEl.textContent = `FPS:${fpsNow.toFixed(0)} avg:${avgMs.toFixed(1)}ms max:${(worstDt * 1000).toFixed(1)}ms${dragInfo}\ncalls:${renderer.info.render.calls} tris:${renderer.info.render.triangles}\ndpr:${dynDpr.toFixed(2)} msaa:${renderer.userData?.msaaSamples ?? 0} [${qualityProfile}]`;
    perfHudAcc = 0;
    if (!drag) { // pad-debug overlay writes DOM -> never during drag
      ensurePadDebug();
      drawPadDebug(computePadRects());
    }
  } else if (padDebugEls && !drag && perfHudAcc >= 0.5) {
    perfHudAcc = 0;
    drawPadDebug(computePadRects()); // hides overlay when ?debug is off
  }

  // Sustained 2s Dynamic Resolution: 1) Composer off, 2) Shadows off, 3) DPR 2.0 -> 1.75 (NEVER < 1.75 on phones!)
  if (fpsAcc >= 1.0) {
    const fps = fpsFrames / fpsAcc;
    fpsFrames = 0; fpsAcc = 0; worstDt = 0;
    if (!perfLogged && state === "playing") {
      perfLogged = true;
      renderer.info.reset();
      renderer.render(scene, camera);
      const rinfo = renderer.info.render;
      const { w, h } = getViewportSize();
      const line = `[PERF] ${w}x${h} drawCalls=${rinfo.calls} triangles=${rinfo.triangles} dpr=${dynDpr.toFixed(2)} msaa=${renderer.userData?.msaaSamples ?? 0} profile=${qualityProfile} fps=${fps.toFixed(0)}`;
      console.log(line);
      if (typeof location !== "undefined" && (location.search.includes("demo=") || location.search.includes("debug") || SIM_W)) {
        document.title = line;
      }
    }
    const minPhoneDpr = Math.min(window.devicePixelRatio || 1, 1.75);
    if (fps < 40) {
      lowFpsStreak++;
      highFpsStreak = 0;
      if (lowFpsStreak >= 2) {
        lowFpsStreak = 0;
        if (composer) {
          composer = null;
          renderer.toneMapping = THREE.ACESFilmicToneMapping;
          markDirty();
        } else if (renderer.shadowMap.enabled) {
          renderer.shadowMap.enabled = false;
          if (lights && lights.key) lights.key.castShadow = false;
          markDirty();
        } else if (dynDpr > minPhoneDpr) {
          dynDpr = minPhoneDpr;
          renderer.setPixelRatio(effDpr());
          applyQualityProfile("low", true);
        }
      }
    } else if (fps >= 55 && !DPR_LOCK) {
      highFpsStreak++;
      lowFpsStreak = 0;
      const devCeil = Math.min(window.devicePixelRatio || 1, 2.0);
      if (highFpsStreak >= 3 && dynDpr < devCeil) {
        highFpsStreak = 0;
        dynDpr = Math.min(devCeil, Math.round((dynDpr + 0.25) * 100) / 100);
        renderer.setPixelRatio(effDpr());
        if (dynDpr > 1.75 && qualityProfile === "low") applyQualityProfile("mid", true);
        markDirty();
      }
    } else {
      lowFpsStreak = 0;
      highFpsStreak = 0;
    }
  }

  // Update ONLY active pools (zero wasted CPU/GPU cycles when idle!)
  // RULE: an in-progress clear/hammer/melt/new-piece animation must NEVER freeze
  // just because a drag started — pools self-skip when they have 0 active items.
  updateActiveRockets(dt);
  updateScorePops(dt);
  if (rocketParticles.isActive()) rocketParticles.update(dt);
  if (dragonMelt.isActive()) dragonMelt.update(dt);
  if (hammerSmash.isActive()) hammerSmash.update(dt);
  if (lineBurst.isActive()) lineBurst.update(dt);
  // Process pointermove math inside rAF + silky lerp (ZERO mesh raycast, ZERO allocations!)
  const _dragT0 = drag ? performance.now() : 0;
  processDragInFrame();
  if (drag && dragGroup.visible) {
    dragGroup.position.lerp(drag.targetPos, Math.min(1, dt * 26));
    markDirty();
  }
  if (drag) {
    const _dragT1 = performance.now();
    dragJSAcc += _dragT1 - _dragT0; dragJSN++;
    if (_dragT1 - _dragT0 > dragJSMax) dragJSMax = _dragT1 - _dragT0;
  }
  // Rotate mode pulse on tray pieces (skip idle wobble when static so idle render skip works!)
  if (rotateState && !rotateAnimating) {
    for(let i = 0; i < 3; i++){
      const o = trayObjs[i];
      if(o && o.group.visible && !o.rising){
        const pulse = Math.abs(Math.sin(t * 6.5 + i * 0.9));
        o.group.position.y = o.baseY + 0.03 + pulse * 0.07;
        o.group.scale.setScalar(1.0 + pulse * 0.09);
        o.group.rotation.y = Math.sin(t * 2.4 + i) * 0.12;
      }
    }
    markDirty();
  }

  const camMoving = camRig.pos.distanceToSquared(camGoal.pos) > 1e-4 || camRig.tgt.distanceToSquared(camGoal.tgt) > 1e-4;
  const hasActivity = renderDirty || !!drag || dragGroup.visible ||
    activeRockets.length > 0 || lineBurst.isActive() || hammerSmash.isActive() ||
    dragonMelt.isActive() || rocketParticles.isActive() ||
    !!rotateState || rotateAnimating || trayBusy || shakeT > 0 || animCellCount > 0 || camMoving;

  if (!hasActivity) return; // True Idle Render Skip -> zero GPU/battery heat on static board!
  renderDirty = false;

  if (!drag) boardAPI.update(t); // crystal idle spin frozen while dragging (spec: no idle anims mid-drag)
  // Theme diorama anims: frozen during drag AND on low profile; slow orbit only while the shop preview overlay is open
  if(themeEnv.isOrbit() && !$("bgPreviewOverlay").classList.contains("show")) themeEnv.setOrbit(false);
  themeEnv.update(t, dt, !drag && qualityProfile !== "low");
  camera.position.copy(camRig.pos);
  camRig.tgt.lerp(camGoal.tgt, Math.min(1, dt * 3.2));
  if(shakeT > 0){
    shakeT = Math.max(0, shakeT - dt);
    camera.position.x += (Math.random() - 0.5) * 0.14 * shakeT * 3;
    camera.position.y += (Math.random() - 0.5) * 0.1 * shakeT * 3;
  }
  camera.lookAt(camRig.tgt);
  if (!drag) layoutBoosters(); // keep buttons glued to 3D sockets while the camera eases (no DOM writes mid-drag)
  const _renT0 = drag ? performance.now() : 0;
  if (composer) composer.render(dt);
  else renderer.render(scene, camera);
  if (drag) {
    const _renT1 = performance.now();
    dragRenAcc += _renT1 - _renT0; dragRenN++;
    if (_renT1 - _renT0 > dragRenMax) dragRenMax = _renT1 - _renT0;
  }
}

// debug / test handle
window.__rb = {
  state: () => state, score: () => score, grid: () => grid, tray: () => tray,
  best: () => best, skin: () => skinId,
  project: v => {
    const p = v.clone().project(camera);
    return { x: (p.x * 0.5 + 0.5) * innerWidth, y: (-p.y * 0.5 + 0.5) * innerHeight };
  },
  cellScreen: (c, r) => {
    const p = cellWorld(c, r, BOARD_Y).project(camera);
    return { x: (p.x * 0.5 + 0.5) * innerWidth, y: (-p.y * 0.5 + 0.5) * innerHeight };
  },
  padScreen: i => {
    const p = padWorld(i).project(camera);
    return { x: (p.x * 0.5 + 0.5) * innerWidth, y: (-p.y * 0.5 + 0.5) * innerHeight };
  },
  placeAt: (i, c, r) => {
    const p = tray[i]; if(!p) return "no piece";
    const ctr = pieceCenter(p);
    const ox = c - Math.round(ctr.x * 2) / 2, oy = r - Math.round(ctr.y * 2) / 2;
    // anchor so piece center lands on (c,r): ox = c - ctr.x
    const oxr = Math.round(c - ctr.x), oyr = Math.round(r - ctr.y);
    if(!canPlace(grid, p.cells, oxr, oyr)) return "cant place";
    tryPlace(p, oxr, oyr);
    tray[i] = null; clearTrayObj(i);
    afterPlacement(p.cells.length);
    if(tray.every(x => !x)) setTimeout(refillTray, 350);
    return "ok";
  },
  info: () => renderer.info.render,
  themeEnv,
  world: { village, boardAPI, scene, camera, THREE, gsap, hammerSmash, lineBurst, rocketParticles, dragonMelt },
  cam: () => ({ mode: camMode, pos: camRig.pos.toArray(), goal: camGoal.pos.toArray(), tgt: camRig.tgt.toArray() }),
  dragInfo: () => drag ? { i: drag.i, valid: drag.valid, ox: drag.ox, oy: drag.oy, piece: drag.piece.cells.length } : null,
  fxProbe: () => ({ rockets: activeRockets.length, rocketY: activeRockets.length ? +activeRockets[0].grp.position.y.toFixed(3) : null,
    bursts: lineBurst.isActive(), melt: dragonMelt.isActive(), smoke: rocketParticles.isActive() }),
  dragStats: () => ({
    frames: dragFpsN,
    frameAvgMs: dragFpsN ? +(dragFpsAcc / dragFpsN * 1000).toFixed(1) : 0,
    frameMaxMs: +(dragFpsMax * 1000).toFixed(1),
    jsAvgMs: dragJSN ? +(dragJSAcc / dragJSN).toFixed(1) : 0,
    jsMaxMs: +dragJSMax.toFixed(1),
    renAvgMs: dragRenN ? +(dragRenAcc / dragRenN).toFixed(1) : 0,
    renMaxMs: +dragRenMax.toFixed(1),
    dpr: +dynDpr.toFixed(2), profile: qualityProfile
  }),
  save: () => save, histLen: () => hist.length,
  debugFillRow: (r = 7, color = 0) => { for(let c = 0; c < SIZE; c++){ grid[r][c] = (color + c) % 8; addCellMesh(c, r, (color + c) % 8); } updateHUD(); },
  debugLaunchRow: (r = 4) => {
    for(let c = 0; c < SIZE; c++){ grid[r][c] = c % 8; addCellMesh(c, r, c % 8); }
    afterPlacement(8);
  },
  debugRefill: () => refillTray(),
  debugHammer: (c, r) => { if (grid[r] && grid[r][c] >= 0) doHammerAt(c, r); return grid[r] ? grid[r][c] : null; },
  debugPick: (cx, cy) => {
    const r = renderer.domElement.getBoundingClientRect();
    pointer.x = ((cx - r.left) / r.width) * 2 - 1;
    pointer.y = -((cy - r.top) / r.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const all = [...boosterMeshes, ...padMeshes[0], ...padMeshes[1], ...padMeshes[2]];
    const hits = raycaster.intersectObjects(all, false).slice(0, 3).map(h => ({ d: +h.distance.toFixed(2), pad: h.object.parent?.userData?.index ?? h.object.parent?.parent?.userData?.index, booster: !!h.object.userData?.boosterRef }));
    const p = rayToBoard();
    return { hits, plane: p ? { x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2) } : null, rect: { l: r.left, t: r.top, w: r.width, h: r.height } };
  }
};

// ---------------- boot init ----------------
(async function init(){
  try{ ads.init().catch(()=>{}); }catch(_){}
  try{ Promise.resolve(analytics.init && analytics.init()).catch(()=>{}); }catch(_){}
  if(save.lang) setLang(save.lang);
  applyLang();
  syncToggles();
  applyDragonColor();
  refreshBoosterStates();
  updateHUD();
  // 1) Pre-generate & cache ALL 12 shapes x 4 rotations merged geometries during loading screen (ZERO runtime hitch!)
  const bootStart = performance.now();
  try {
    for (const k of Object.keys(SHAPES)) {
      let c = SHAPES[k];
      for (let r = 0; r < 4; r++) {
        getMergedPieceGeo(c);
        c = rotateCells(c);
      }
    }
    bootP = 55; bootFill.style.transform = "scaleX(0.55)";

    // 2) Pre-upload textures to GPU via renderer.initTexture
    if (renderer.initTexture) {
      if (boardAPI.gridTex) renderer.initTexture(boardAPI.gridTex);
      if (CONTACT_SHADOW_MAT.map) renderer.initTexture(CONTACT_SHADOW_MAT.map);
      if (ghostEdgeTex) renderer.initTexture(ghostEdgeTex);
      if (scene.environment) renderer.initTexture(scene.environment);
    }

    // 3) Pre-compile all block skin materials + full main scene (board, studs, hammer, crumbs, ghost, dragonMelt, rockets)
    const warm = new THREE.Scene();
    for (const sk of ["classic","neon","diamond","gold","lava","sugar"]) {
      const m = new THREE.Mesh(BLOCK_GEO, blockMat(sk, 0));
      warm.add(m);
    }
    renderer.compile(warm, camera);
    renderer.compile(scene, camera);
    bootP = 78; bootFill.style.transform = "scaleX(0.78)";

    // 4) Warm-up render 3 invisible frames + run quick loading-screen benchmark (so gameplay never stutters!)
    const t0 = performance.now();
    for (let f = 0; f < 3; f++) {
      if (composer) composer.render(0.016);
      else renderer.render(scene, camera);
    }
    const warmMs = performance.now() - t0;
    if (!benchDone) {
      benchDone = true;
      const cores = navigator.hardwareConcurrency || 4;
      const mem = navigator.deviceMemory || 4;
      const avgWarm = warmMs / 3;
      const picked = (avgWarm > 48 || (cores <= 4 && mem <= 2)) ? "low" : (IS_MOBILE_GPU || mem <= 4 ? "mid" : "high");
      applyQualityProfile(picked, true);
    }
    console.log(`[PERF] boot=${(performance.now() - bootStart).toFixed(0)}ms warmup3=${warmMs.toFixed(1)}ms profile=${qualityProfile} dpr=${dynDpr.toFixed(2)}`);
  } catch (_) {}
  loop();
  requestAnimationFrame(() => requestAnimationFrame(bootDone));
  // Optional visual QA query (?demo=rocket / ?demo=blocks)
  if (typeof location !== "undefined" && location.search.includes("demo=blocks")) {
    setTimeout(() => {
      bootDone();
      setTimeout(() => {
        startGame();
        const showcase = [
          { color: 0, cells: [[0,0],[1,0],[0,1],[1,1]] },       // Red 2x2
          { color: 1, cells: [[3,0],[4,0],[5,0],[4,1]] },       // Blue T
          { color: 2, cells: [[6,0],[7,0],[7,1],[7,2]] },       // Green L
          { color: 3, cells: [[0,3],[1,3],[2,3],[3,3]] },       // Yellow I4
          { color: 4, cells: [[5,3],[6,3],[6,4],[7,4]] },       // Orange Z
          { color: 5, cells: [[0,5],[0,6],[1,6],[2,6]] },       // Purple L
          { color: 6, cells: [[4,6],[5,6],[4,7],[5,7]] }        // Cyan 2x2
        ];
        for (const s of showcase) {
          for (const [c, r] of s.cells) { grid[r][c] = s.color; addCellMesh(c, r, s.color); }
        }
        syncBoardBridges();
        updateHUD();
      }, 360);
    }, 300);
  }
  if (typeof location !== "undefined" && location.search.includes("demo=rocket")) {
    setTimeout(() => {
      bootDone();
      startGame();
      const fireDemo = () => {
        if (state !== "playing") return;
        for (let c = 0; c < SIZE; c++) { grid[4][c] = c % 8; addCellMesh(c, 4, c % 8); }
        for (let c = 0; c < SIZE; c++) { grid[5][c] = (c + 3) % 8; addCellMesh(c, 5, (c + 3) % 8); }
        afterPlacement(16);
      };
      setTimeout(fireDemo, 900);
      setInterval(fireDemo, 2200);
    }, 500);
  }
})();
