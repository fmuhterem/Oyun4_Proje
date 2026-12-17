// Drakoblock 3D — endless match-3 mode on the original game framework.
// 8x8 voxel board · 3-piece tray · full rows/cols rocket to the sky · voxel village.
import * as THREE from "three";
import { gsap } from "gsap";
import {
  makeRenderer, makeCamera, makeLights, makeComposer, buildBoard, buildVillage,
  buildGameBackdrop, buildBlockDragon, createShopPreview, RocketParticlePool, DragonFireMelt, HammerSmash, LineClearBurstPool,
  BLOCK_GEO, STUD_GEO, GHOST_CELL_GEO, BRIDGE_X_GEO, BRIDGE_Z_GEO, BRIDGE_DIAG_GEO,
  CONTACT_SHADOW_GEO, CONTACT_SHADOW_MAT,
  INITIAL_PROFILE, getSavedQualityProfile, saveQualityProfile, profileMaxDpr,
  CELL, IS_MOBILE_GPU, clearBlockMatCache, applyStudioEnvironment, blockMat, blockTopMat,
  getBreathTheme, getStudGeoForSkin, getGhostGeoForSkin, getSkinDef, makeBoardInstMat, tickAnimatedSkinMaterials, triggerSyncGlowNow
} from "./world.js";
import { makePieceMesh, makeBlockMesh, makeRocketBlock, setRocketBlockSkin, getMergedPieceGeo, SKIN_LIST } from "./pieces.js";
import { createVoxelDragon } from "./dragon_voxel.js";
import { createDragonHouse } from "./dragon_house.js";
import { sanitizeHouseName } from "./profanity.js";
import { shareScoreCard } from "./share_card.js";
import DIFFICULTY from "./difficulty.json" with { type: "json" };
import {
  SIZE, SHAPES, BLOCK_COLORS, makeTray, makeSmartTray, findBestHintMove, rotateCells, dims, emptyGrid, canPlace,
  hasAnyMove, anyFit, canFitIfRotated, findClears, scoreFor, crush3x3, clearRandom, isGridEmpty, gridDangerLevel
} from "./blocks.js";
import {
  save, persist, resetSave, load as loadSave, addGold, addBooster, useBooster, addFreeBoosterCapped,
  BOOSTER_IDS, ECONOMY, DRAGON_SKINS, getActiveSkin, isSkinOwned, isSkinPermOwned, unlockSkin, selectSkin,
  rentSkin, clearRentedSkin, getBlockSkin, isBlockSkinOwned, isBlockSkinPermOwned, unlockBlockSkin,
  selectBlockSkin, rentBlockSkin, clearRentedBlockSkin, unlockBlockSkinWithVouchers,
  fillPiggy, smashPiggy, ads, iap,
  bgThemeOwned, bgThemeRentInfo, bgThemeMeta, rentBgTheme, ownBgTheme,
  selectBgTheme, activeBgThemeId, nowSecure, isClockTampered,
  BOARD_DEFS, boardThemeOwned, boardThemeRentInfo, rentBoardTheme, ownBoardTheme,
  selectBoardTheme, activeBoardThemeId, rentInfo, rentUsedToday,
  canClaimDailyLogin, claimDailyLoginReward, hasAnyDailyNotification, maybeAskNotificationPermission,
  questProgress, questScoreRun, getDailyQuests, getDailyStreakState, isDragonFestivalDay,
  getBoosterAdState, addFeatureViaAd, calcRunGold, buyDragonFeedWithGold, openMysteryChestWithGold,
  getMysteryChestOdds, buyGoldCosmetic, toggleEquipGoldCosmetic, getUnlockedFxIds, toggleFavoriteFx, getActiveFxPool,
  getLevelTargetLines, completeLevelModeStage, resetRunEvo, claimShareReward,
  EVO_STAGES, ensureEvo, feedDragonEvo
} from "./save.js";
import { createDailyController } from "./daily_ui.js";
import { FLAG_SVG } from "./flags.js";
import { GAME_CONFIG } from "./game_config.js";
import { BrickTab } from "./brick_ui.js";
import {
  initBgThemes, applyBgTheme, applyActiveTheme, previewBgTheme, previewBgThemeEnd,
  isPreviewing, listBgThemes, getBgTheme, getBgBundle, tickBgTheme,
  bgThemeStillValid, appliedBgId
} from "./bgthemes.js";
import { initAudio, prebakeAudio, sfx, setMuted, setSfxVolume, setMusicVolume, setMusicEnabled, haptic } from "./audio.js";
import { AtlasParticlePool, EXPLOSION_DEFS, TILE, triggerExplosionBurst } from "./vfx_explosions.js";
import { analytics, ev } from "./analytics.js";
import { t, setLang, getLang, LANGS, LOCALE_META, fmtNum, isRTL } from "./i18n.js";
import { IAP_PRODUCTS } from "./iap_config.js";

// ---------------- Item 4: Silky-Smooth Decode-Gated 2-Stage Boot (Zero Flash / Zero Jitter) ----------------
const $ = id => document.getElementById(id);
const bootIconSplash = $("bootIconSplash");
const bootFill = $("bootFill"), bootLoader = $("bootLoader");
const SPLASH_MIN_MS = 1050;
const splashStartedAt = performance.now();
let iconSplashDone = false;
let bootWarmReady = false;
let bootFinished = false;
let bootP = 0;
// Decode splash & loader icons BEFORE revealing them (zero partial-load flicker!)
for (const img of document.querySelectorAll(".boot-big-icon, .boot-loader-icon")) {
  const showDecoded = () => img.classList.add("decoded");
  if (img.decode) img.decode().then(showDecoded).catch(showDecoded);
  else if (img.complete) showDecoded();
  else img.addEventListener("load", showDecoded, { once: true });
}
const bootTick = setInterval(() => {
  bootP = Math.min(82, bootP + 5 + Math.random() * 7);
  if (bootFill) bootFill.style.transform = `scaleX(${bootP / 100})`;
}, 100);
function dismissIconSplash(){
  if (iconSplashDone) return;
  iconSplashDone = true;
  if (bootIconSplash) {
    bootIconSplash.classList.add("done");
    setTimeout(() => { if (bootIconSplash && bootIconSplash.parentNode) bootIconSplash.remove(); }, 300);
  }
  if (bootWarmReady) finishBootToMenu();
}
setTimeout(dismissIconSplash, SPLASH_MIN_MS);
function finishBootToMenu(){
  if (bootFinished) return;
  bootFinished = true;
  clearInterval(bootTick);
  bootP = 100;
  if (bootFill) bootFill.style.transform = "scaleX(1)";
  // Reveal main WebGL canvas cleanly on the very first ready frame, then crossfade bootLoader out!
  requestAnimationFrame(() => {
    const appEl = $("app");
    if (appEl) appEl.classList.add("ready");
    showMenu();
    setTimeout(() => {
      if (bootLoader) {
        bootLoader.classList.add("done");
        setTimeout(() => { if (bootLoader && bootLoader.parentNode) bootLoader.remove(); }, 340);
      }
    }, 90);
  });
}
function bootDone(){
  bootWarmReady = true;
  if (iconSplashDone || (performance.now() - splashStartedAt) >= SPLASH_MIN_MS) {
    dismissIconSplash();
    finishBootToMenu();
  }
}
setTimeout(() => { dismissIconSplash(); finishBootToMenu(); }, 5500); // safety

// ---------------- renderer / scene ----------------
const app = $("app");
const renderer = makeRenderer(app);
const scene = new THREE.Scene();
applyStudioEnvironment(renderer, scene);
const lights = makeLights(scene);
const backdrop = buildGameBackdrop(scene);
const village = buildVillage(scene);
const boardAPI = buildBoard(scene);
// Clean CSS gradient background themes directly managed by bgthemes.js (0 WebGL meshes, 0ms instant swap!)
const rocketParticles = new RocketParticlePool(scene);
const atlasParticles = new AtlasParticlePool(scene);
const dragonMelt = new DragonFireMelt(scene, { smoke: rocketParticles, flame: rocketParticles });
const lineBurst = new LineClearBurstPool(scene);
// Hammer & On-Screen Dragon Claw share lineBurst + rocketParticles -> minimal draw calls!
const hammerSmash = new HammerSmash(scene, { burst: lineBurst, smoke: rocketParticles });
let hammerBusy = false;
let trayBusy = false;
const hammerSquash = { r: -1, c: -1, sxz: 1, sy: 1 };
const BOARD_Z = 0.0, BOARD_Y = 0.32;
boardAPI.group.position.set(0, BOARD_Y, BOARD_Z);
// Item 1 & 3: Toy-Brick Dragon Lair-Tower behind top rail (open arch, no door, < 2.5k tris, theme-harmonized + crisp sign!)
const halfB_Init = (SIZE * CELL) * 0.5;
const dragonHouse = createDragonHouse(scene, BOARD_Y, BOARD_Z, halfB_Init);
console.log(`[HOUSE] triangles=${dragonHouse.triCount} drawCalls=2`);

// Procedural voxel dragon perched on safe frame rails and house roof + explicit 5-state FSM!
const voxelDragon = createVoxelDragon(scene);
voxelDragon.group.scale.setScalar(0.92);
{
  const halfB = halfB_Init;
  const railZ = halfB + CELL * 0.36;
  const railX = halfB + CELL * 0.36;
  const perchY = BOARD_Y + 0.24;
  voxelDragon.setHouseConfig({
    inside: dragonHouse.insidePos,
    entrance: dragonHouse.entrancePos,
    roof: dragonHouse.roofPos
  });
  voxelDragon.setPerches([
    { x: -1.65, y: perchY, z: -railZ, ry:  0.22 }, // Top-left gold rail (safe inside portrait edges!)
    { x:  1.65, y: perchY, z: -railZ, ry: -0.22 }, // Top-right gold rail
    { x: -1.65, y: perchY + 0.12, z: -railZ - 0.55, ry:  0.45 }, // Left lair terrace
    { x:  1.65, y: perchY + 0.12, z: -railZ - 0.55, ry: -0.45 }, // Right lair terrace
    { x: dragonHouse.roofPos.x + 0.78, y: dragonHouse.roofPos.y, z: dragonHouse.roofPos.z - 0.28, ry: -0.24 } // Offset roof perch, clear of the sign
  ], 1);
}

const GAME_TGT_V = new THREE.Vector3(0, -0.05, BOARD_Z + 1.05);
const MENU_TGT_V = new THREE.Vector3(0, 0.0, BOARD_Z + 0.55);
// Optional ?w=360&h=640 responsive simulator for testing any phone/tablet screen size
const _urlParams = import.meta.env.DEV && typeof location !== "undefined"
  ? new URLSearchParams(location.search)
  : new URLSearchParams();
const SIM_W = import.meta.env.DEV ? (parseInt(_urlParams.get("w") || "0", 10) || 0) : 0;
const SIM_H = import.meta.env.DEV ? (parseInt(_urlParams.get("h") || "0", 10) || 0) : 0;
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
  // Measure actual top HUD (including notch / safe-area inset + fever/level bar!) & bottom zone heights
  const isMenu = camMode === "menu";
  const barRect = $("hud")?.querySelector(".bar")?.getBoundingClientRect();
  const extraTop = isMenu ? 0 : ((save.gameMode === "levels" || save.gameMode === "evo") ? 46 : 24);
  const topPx = isMenu ? Math.max(128, h * 0.18) : Math.max(76, (barRect ? barRect.bottom : 50) + extraTop);
  const botPx = isMenu ? Math.max(210, h * 0.31) : 96;
  const usableHFrac = Math.max(0.34, (h - topPx - botPx) / Math.max(1, h));
  const usableCenterFrac = (topPx + (h - topPx - botPx) * 0.5) / Math.max(1, h); // 0=top, 1=bottom
  const ndcShiftY = (0.5 - usableCenterFrac) * 2; // positive when usable center is above screen center

  // Combined world half-width & projected half-height (INCLUDES Dragon House top/back so it NEVER touches HUD/fever bar!)
  const halfW = b.halfW;
  const minZ = Math.min(b.minZ, dragonHouse.minZ - BOARD_Z - 0.55);
  const maxZ = isMenu ? (b.halfW + 0.45) : b.maxZ;
  const zMid = (minZ + maxZ) * 0.5 + BOARD_Z;
  const halfZ = (maxZ - minZ) * 0.5;
  const projHalfH = halfZ * CAM_DIR.y + (isMenu ? 1.05 : 0.72);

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

// ---------------- reliable Android WebView audio gesture unlock ----------------
const unlockAudio = () => { initAudio(); };
window.addEventListener("pointerdown", unlockAudio, { passive: true });
window.addEventListener("touchstart", unlockAudio, { passive: true });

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
let combo = 0, lastUndoSnap = null, undoUsedThisRun = 0;
let camZoomPulse = 0;
let skinId = getBlockSkin();
let drag = null;              // active drag
let hammerAim = false;
let fireAim = false;          // row-target Dragon Fire mode
let clawAim = false;          // Item 7: Dragon Claw block/cluster fling mode
let rotateState = null;       // Item 2: { active: true, timer: 10.0 }
let rotateTouch = null;       // Item 2: tap-vs-drag tracker while rotate active
let shakeT = 0;
let runLinesCleared = 0;
let runCoinsEarned = 0;
let runMoves = 0;
let runStartTs = 0;
let maxComboRun = 0;
let continueAdUsed = false;
let doubleCoinUsed = false;
let spaceOffersThisRun = 0;
let lastSpaceOfferAt = 0;
let lastRunWasBest = false;

// Item 4: Pre-allocated per-slot tray materials (ZERO extra draw calls, never mutates shared blockMat!)
const _dimGrayCol = new THREE.Color(0x5b6478);
const _tmpLerpCol = new THREE.Color();
const traySlotMats = [0, 1, 2].map(() => new THREE.MeshPhongMaterial({
  color: 0xffffff, vertexColors: true, shininess: 145,
  specular: new THREE.Color(0xa8b8d4), emissive: new THREE.Color(0x141824),
  emissiveIntensity: 0.14, transparent: true, opacity: 1.0
}));
const traySlotState = [0, 1, 2].map(() => ({
  baseCol: new THREE.Color(0xffffff),
  baseEmissiveInt: 0.14,
  canFit: true,
  canFitRot: false,
  dimLerp: 0 // 0 = full vivid, 1 = dimmed unplaceable
}));
function syncTraySlotMaterial(i, piece){
  const src = blockMat(skinId, piece.color);
  const dst = traySlotMats[i];
  const st = traySlotState[i];
  st.baseCol.copy(src.color);
  dst.color.copy(src.color);
  dst.map = src.map || null;
  if (src.emissive) dst.emissive.copy(src.emissive);
  st.baseEmissiveInt = src.emissiveIntensity ?? 0.14;
  dst.emissiveIntensity = st.baseEmissiveInt;
  dst.shininess = src.shininess ?? 145;
  if (src.specular) dst.specular.copy(src.specular);
  dst.opacity = src.opacity ?? 1.0;
  dst.needsUpdate = true;
  st.dimLerp = 0;
}
function updateTrayPlaceability(){
  for (let i = 0; i < 3; i++) {
    const p = tray[i];
    const st = traySlotState[i];
    if (!p) { st.canFit = true; st.canFitRot = false; continue; }
    const fit = anyFit(grid, p.cells);
    st.canFit = fit;
    st.canFitRot = !fit && canFitIfRotated(grid, p.cells);
  }
  markDirty();
}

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
// Cleanly seated right on top of the bright sapphire-periwinkle tray platforms with a soft contact shadow!
function padWorld(i){
  return new THREE.Vector3(PAD_LOCAL[i].x, BOARD_Y + 0.028, PAD_LOCAL[i].z + BOARD_Z);
}
function buildTrayPiece(piece, i, fromHatch = false, staggerOrder = i){
  clearTrayObj(i);
  if(!piece) return;
  markDirty();
  const g = new THREE.Group();
  const inner = makePieceMesh(piece, skinId);
  syncTraySlotMaterial(i, piece);
  inner.material = (skinId === "rainbow" || skinId === "syncglow") ? blockMat(skinId, piece.color) : traySlotMats[i];
  const { w, h } = dims(piece.cells);
  // Chunky, crisp scale fitting even 1x5 / 5x1 cleanly inside the tray slot without overflow!
  const fit = Math.min(0.84, 1.56 / Math.max(w, h, 1.5));
  inner.scale.setScalar(fit);
  // Subtle contact shadow grounding each tray piece on the pad
  const sh = new THREE.Mesh(CONTACT_SHADOW_GEO, CONTACT_SHADOW_MAT);
  sh.position.y = 0.004;
  sh.scale.set(Math.max(0.95, w * fit * 0.92), 1, Math.max(0.95, h * fit * 0.92));
  g.add(sh, inner);
  const p = padWorld(i);
  g.position.set(p.x, fromHatch ? p.y - 0.72 : p.y, p.z);
  BOARD_GRP.add(g);
  trayObjs[i] = { group: g, inner, piece, fit, baseY: p.y, rising: fromHatch };
  if(fromHatch){
    g.scale.setScalar(0.42);
    const tl = gsap.timeline({ delay: staggerOrder * 0.07, onUpdate: markDirty, onComplete: () => { if(trayObjs[i]) trayObjs[i].rising = false; markDirty(); } });
    tl.to(g.position, { y: p.y, duration: 0.38, ease: "back.out(1.65)" }, 0);
    tl.to(g.scale,    { x: 1, y: 1, z: 1, duration: 0.36, ease: "back.out(1.65)" }, 0);
  } else {
    gsap.fromTo(g.scale, { x: 0.01, y: 0.01, z: 0.01 }, { x: 1, y: 1, z: 1, duration: 0.24, ease: "back.out(1.75)", onUpdate: markDirty });
  }
}
function clearTrayObj(i){
  if(trayObjs[i]){ BOARD_GRP.remove(trayObjs[i].group); trayObjs[i] = null; }
}
function rebuildTray(){
  for(let i = 0; i < 3; i++) buildTrayPiece(tray[i], i, false, i);
  updateTrayPlaceability();
}
function isGenerousRun(){
  const warmup = DIFFICULTY.warmup;
  const sessionAge = Date.now() - (save.sessionStartAt || Date.now());
  return (save.gamesPlayed || 0) < warmup.maxGames || sessionAge < warmup.sessionMs;
}
function refillTray(indices = [0, 1, 2], guaranteedFit = false){
  if (!anyFit(grid, SHAPES.dot_0)) {
    if (state === "playing") triggerRescueOrGameOver();
    return;
  }
  const generous = isGenerousRun();
  const nt = makeSmartTray(grid, score, guaranteedFit, generous, runLinesCleared);
  // NEVER block player from grabbing rising pieces! Populate tray IMMEDIATELY so player can snatch pieces mid-rise with 0ms wait!
  trayBusy = false;
  sfx.hatch();
  indices.forEach((padIdx, order) => {
    tray[padIdx] = nt[padIdx];
    buildTrayPiece(tray[padIdx], padIdx, true, order);
  });
  updateTrayPlaceability();
  boardAPI.animatePadsOpen(
    null,
    () => {
      updateTrayPlaceability();
      if(state === "playing" && !hasAnyMove(grid, tray)) triggerRescueOrGameOver();
      else checkSpaceOffer();
    },
    indices
  );
  updateDangerState(false);
}

// ---------------- Instanced 8x8 Board Renderer (ENTIRE 8x8 board = ONLY 6 draw calls, + per-instance aPhase!) ----------------
const _bDummy = new THREE.Object3D();
const _bCol = new THREE.Color();
function makeInstMat(skin, isStud){
  return makeBoardInstMat(skin, isStud);
}
function makeBoardInst(geo, mat, cap, shadow = true, withPhase = false){
  const g = withPhase ? geo.clone() : geo;
  let phaseAttr = null;
  if (withPhase) {
    phaseAttr = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1);
    phaseAttr.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("aPhase", phaseAttr);
  }
  const im = new THREE.InstancedMesh(g, mat, cap);
  im.userData.phaseAttr = phaseAttr;
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.castShadow = !IS_MOBILE_GPU && shadow;
  im.receiveShadow = !IS_MOBILE_GPU && shadow;
  im.frustumCulled = false;
  im.count = 0;
  _bCol.setHex(0xffffff);
  for (let i = 0; i < cap; i++) im.setColorAt(i, _bCol);
  if (im.instanceColor) im.instanceColor.setUsage(THREE.DynamicDrawUsage);
  BOARD_GRP.add(im);
  return im;
}
const boardBodiesInst  = makeBoardInst(BLOCK_GEO,       makeInstMat(skinId, false), 64, true, true);
const boardStudsInst   = makeBoardInst(STUD_GEO,        makeInstMat(skinId, true),  64, true, true);
const boardBridgeXInst = makeBoardInst(BRIDGE_X_GEO,    boardBodiesInst.material,   64, true, true);
const boardBridgeZInst = makeBoardInst(BRIDGE_Z_GEO,    boardBodiesInst.material,   64, true, true);
const boardBridgeDInst = makeBoardInst(BRIDGE_DIAG_GEO, boardBodiesInst.material,   64, true, true);
const boardShadowInst  = makeBoardInst(CONTACT_SHADOW_GEO, CONTACT_SHADOW_MAT,      64, false, false);
// All board InstancedMeshes sit at identity transform -> skip per-frame matrix recompute entirely
for (const im of [boardBodiesInst, boardStudsInst, boardBridgeXInst, boardBridgeZInst, boardBridgeDInst, boardShadowInst]) {
  im.matrixAutoUpdate = false;
}
const cellAnimScale    = Array.from({ length: SIZE }, () => Float32Array.from({ length: SIZE }, () => 1));
const cellSquashY      = Array.from({ length: SIZE }, () => Float32Array.from({ length: SIZE }, () => 1)); // landing squash: 1.08 -> 1.0
const cellLandT        = Array.from({ length: SIZE }, () => Float32Array.from({ length: SIZE }, () => -1));
const cellInstIndex    = Array.from({ length: SIZE }, () => Int16Array.from({ length: SIZE }, () => -1));
const cellPhase        = Array.from({ length: SIZE }, (_, r) => Float32Array.from({ length: SIZE }, (__, c) => ((r * 0.137 + c * 0.219) % 1)));
let animCellCount = 0;

function applyBoardSkinMaterials(){
  const bm = makeInstMat(skinId, false);
  const sm = makeInstMat(skinId, true);
  boardBodiesInst.material = boardBridgeXInst.material = boardBridgeZInst.material = boardBridgeDInst.material = bm;
  boardStudsInst.material = sm;
  const oldStudGeo = boardStudsInst.geometry;
  const newStudGeo = getStudGeoForSkin(skinId).clone();
  if (boardStudsInst.userData.phaseAttr) newStudGeo.setAttribute("aPhase", boardStudsInst.userData.phaseAttr);
  boardStudsInst.geometry = newStudGeo;
  if (oldStudGeo && oldStudGeo !== STUD_GEO) oldStudGeo.dispose();
  if (typeof ghostInst !== "undefined" && ghostInst) ghostInst.geometry = getGhostGeoForSkin(skinId);
  for (let i = 0; i < rocketPool.length; i++) setRocketBlockSkin(rocketPool[i], i % BLOCK_COLORS.length, skinId);
}

function syncBoardBridges(){
  let nCell = 0, nX = 0, nZ = 0, nD = 0;
  for(let r = 0; r < SIZE; r++) cellInstIndex[r].fill(-1);
  const useTint = !getSkinDef(skinId).tintOverride;
  const pBody = boardBodiesInst.userData.phaseAttr;
  const pStud = boardStudsInst.userData.phaseAttr;
  const pBX = boardBridgeXInst.userData.phaseAttr;
  const pBZ = boardBridgeZInst.userData.phaseAttr;
  const pBD = boardBridgeDInst.userData.phaseAttr;
  for(let r = 0; r < SIZE; r++){
    for(let c = 0; c < SIZE; c++){
      const col = grid[r][c];
      if(col < 0) continue;
      cellInstIndex[r][c] = nCell;
      const sc = cellAnimScale[r][c];
      const ph = cellPhase[r][c];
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
      if (pBody) pBody.setX(nCell, ph);
      if (pStud) pStud.setX(nCell, ph);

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
        if (pBX) pBX.setX(nX, ph);
        nX++;
      }
      if(hasD){
        _bDummy.position.set(wx, wy, wz + CELL * 0.5);
        _bDummy.scale.setScalar(Math.min(sc, cellAnimScale[r + 1][c]));
        _bDummy.updateMatrix();
        boardBridgeZInst.setMatrixAt(nZ, _bDummy.matrix);
        boardBridgeZInst.setColorAt(nZ, _bCol);
        if (pBZ) pBZ.setX(nZ, ph);
        nZ++;
      }
      if(hasRD){
        _bDummy.position.set(wx + CELL * 0.5, wy, wz + CELL * 0.5);
        _bDummy.scale.setScalar(Math.min(sc, cellAnimScale[r + 1][c + 1]));
        _bDummy.updateMatrix();
        boardBridgeDInst.setMatrixAt(nD, _bDummy.matrix);
        boardBridgeDInst.setColorAt(nD, _bCol);
        if (pBD) pBD.setX(nD, ph);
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
    if (im.userData.phaseAttr) im.userData.phaseAttr.needsUpdate = true;
  }
  // Static shadow map: re-bake ONLY when board blocks actually change!
  renderer.shadowMap.needsUpdate = true;
  markDirty();
}
function clearBoardMeshes(){
  for(let r = 0; r < SIZE; r++){
    cellAnimScale[r].fill(1);
    cellSquashY[r].fill(1);
    cellLandT[r].fill(-1);
    cellInstIndex[r].fill(-1);
  }
  animCellCount = 0;
  boardBodiesInst.count = boardStudsInst.count = boardBridgeXInst.count = boardBridgeZInst.count = boardBridgeDInst.count = boardShadowInst.count = 0;
  markDirty();
}
function addCellMesh(c, r, colorIdx){
  // ZERO-LAG instant snap placement (eliminates 200+ syncBoardBridges + shadowMap re-bake stutters on every drop!)
  cellAnimScale[r][c] = 1;
  cellSquashY[r][c] = 1;
  cellLandT[r][c] = -1;
}
function removeCellMesh(c, r){
  cellAnimScale[r][c] = 1;
  cellSquashY[r][c] = 1;
  if(cellLandT[r][c] >= 0){
    cellLandT[r][c] = -1;
    animCellCount--;
  }
}
function startCellLanding(c, r){
  cellSquashY[r][c] = 1.08;
  cellLandT[r][c] = 0;
  animCellCount++;
}
function syncCellSquash(c, r){
  const idx = cellInstIndex[r][c];
  if(idx < 0 || grid[r][c] < 0) return;
  const sc = cellAnimScale[r][c];
  const wx = (c - (SIZE - 1) / 2) * CELL;
  const wy = BOARD_Y - 0.12;
  const wz = (r - (SIZE - 1) / 2) * CELL + BOARD_Z;
  _bDummy.position.set(wx, wy, wz);
  _bDummy.rotation.set(0, 0, 0);
  if(r === hammerSquash.r && c === hammerSquash.c){
    _bDummy.scale.set(sc * hammerSquash.sxz, sc * hammerSquash.sy * cellSquashY[r][c], sc * hammerSquash.sxz);
  }else{
    _bDummy.scale.set(sc, sc * cellSquashY[r][c], sc);
  }
  _bDummy.updateMatrix();
  boardBodiesInst.setMatrixAt(idx, _bDummy.matrix);
  boardStudsInst.setMatrixAt(idx, _bDummy.matrix);
  boardBodiesInst.instanceMatrix.needsUpdate = true;
  boardStudsInst.instanceMatrix.needsUpdate = true;
  markDirty();
}
function tickCellLanding(dt){
  if(animCellCount <= 0) return;
  for(let r = 0; r < SIZE; r++){
    for(let c = 0; c < SIZE; c++){
      if(cellLandT[r][c] < 0) continue;
      const age = Math.min(0.14, cellLandT[r][c] + dt);
      cellLandT[r][c] = age >= 0.14 ? -1 : age;
      const p = Math.min(1, age / 0.14);
      const eased = 1 - (1 - p) * (1 - p);
      cellSquashY[r][c] = 1 + 0.08 * (1 - eased);
      if(age >= 0.14){
        cellSquashY[r][c] = 1;
        animCellCount--;
      }
      syncCellSquash(c, r);
    }
  }
}

// ---------------- Pooled Line-Clear Fast Wave-Rise & Peak Burst (ZERO GSAP allocations per burst!) ----------------
// Pre-allocated rocket pool permanently attached to scene (ZERO scene.add/remove & ZERO mesh creation on line clear -> 0ms hitch!)
const rocketPool = [];
for (let _ri = 0; _ri < 24; _ri++) {
  const _rg = makeRocketBlock(_ri % BLOCK_COLORS.length, skinId);
  _rg.visible = false;
  scene.add(_rg);
  rocketPool.push(_rg);
}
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
  el.textContent = typeof mult === "number" ? `x${mult}` : mult;
  el.classList.add("show");
  clearTimeout(comboBannerTimer);
  comboBannerTimer = setTimeout(() => el.classList.remove("show"), typeof mult === "number" ? 680 : 820);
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

// ---------------- Item 8: 20 Truly Distinct Atlas + Billboard Line-Clear Explosions (0 Extra Draw Calls!) ----------------
// Random across all 20 with NO repeat of the last 5 explosions!
// Supports ?debug&clearfx=1..20 to force & benchmark any single variant!
const CLEAR_FX_LIST = EXPLOSION_DEFS;
const FORCED_CLEAR_FX = (() => {
  if (!import.meta.env.DEV) return -1;
  const n = parseInt(_urlParams.get("clearfx") || "0", 10);
  return (n >= 1 && n <= CLEAR_FX_LIST.length) ? (n - 1) : -1;
})();
const recentClearStyles = [];
let activeClearStyleIdx = -1;
let hitStopT = 0; // 30-50ms game-feel micro hit-stop (never blocks drag!)
const clearFxStats = CLEAR_FX_LIST.map(f => ({ id: f.id, name: f.name, frames: 0, totalMs: 0, maxMs: 0 }));

function pickClearStyle(){
  if (FORCED_CLEAR_FX >= 0) return FORCED_CLEAR_FX;
  // All 20 explosion FX are ALWAYS unlocked; strictly never repeat any of the last 5!
  const fresh = [];
  for (let i = 0; i < CLEAR_FX_LIST.length; i++) {
    if (!recentClearStyles.includes(i)) fresh.push(i);
  }
  const pool = fresh.length ? fresh : CLEAR_FX_LIST.map((_, i) => i);
  const s = pool[(Math.random() * pool.length) | 0];
  recentClearStyles.push(s);
  if (recentClearStyles.length > 5) recentClearStyles.shift();
  return s;
}

// Item 2: Per-variant AudioManager hook + 6-step rising combo + synchronized haptics!
function playClearFxHook(styleIdx, comboNow, isCombo){
  const cfg = CLEAR_FX_LIST[styleIdx] || CLEAR_FX_LIST[0];
  sfx.clearVariant(cfg.sfxId);
  if (comboNow >= 2) sfx.combo(Math.min(6, comboNow));
  const shakePower = Math.min(0.28, Math.max(0.22, (cfg.shake || 0.22) * (isCombo ? 1.1 : 1.0)));
  cameraShake(shakePower);
  // Synced haptic: 20ms base clear, escalating multi-pulse on combos
  const hap = comboNow >= 2
    ? [18, 22, Math.min(60, 22 + comboNow * 8)]
    : 20;
  haptic(hap, save.haptics !== false);
}

function spawnRocket(c, r, colorIdx, delay = 0, isCombo = false, popPts = 0, styleIdx = 0, centerX = 0, centerZ = 0){
  const cfg = CLEAR_FX_LIST[styleIdx] || CLEAR_FX_LIST[0];
  let grp = rocketPool.pop();
  if(!grp){
    grp = makeRocketBlock(colorIdx, skinId);
    scene.add(grp);
  } else {
    setRocketBlockSkin(grp, colorIdx, skinId);
  }
  const p = cellWorld(c, r, BOARD_Y - 0.10);
  grp.position.set(p.x, p.y, p.z);
  grp.rotation.set(0, 0, 0);
  grp.scale.setScalar(1);
  grp.visible = true;
  const hasThruster = cfg.id === 9 || cfg.id === 14;
  if (grp.userData.flameOuter) grp.userData.flameOuter.visible = hasThruster;
  if (grp.userData.flameInner) grp.userData.flameInner.visible = hasThruster;
  markDirty();
  // Strict HUD-safe ceiling (ndcY = 0.74 -> cleanly below top HUD bar & never clipped!)
  const safeApexY = worldYForNdcY(p.x, p.z, 0.74);
  const hudLimitY = worldYForNdcY(p.x, p.z, 0.84);
  const dx = p.x - centerX, dz = p.z - centerZ;
  const distC = Math.max(0.25, Math.hypot(dx, dz));
  activeRockets.push({
    grp,
    styleIdx,
    cfg,
    baseX: p.x,
    baseY: p.y,
    baseZ: p.z,
    fwVx: (dx / distC) * (0.65 + Math.random() * 0.55) + (Math.random() - 0.5) * 0.35,
    fwVz: (dz / distC) * (0.45 + Math.random() * 0.45) + (Math.random() - 0.5) * 0.30,
    flyY: Math.min(safeApexY, p.y + 4.4 - ((cfg.id * 37) % 55) / 10) - (cfg.id === 6 ? Math.random() * 0.45 : 0),
    killY: hudLimitY,
    colorHex: BLOCK_COLORS[colorIdx % BLOCK_COLORS.length],
    age: -delay,
    emitAcc: 0,
    hitStopFired: false,
    isCombo,
    popPts,
    seed: Math.random() * 6.28,
    spin: 3.8 * (Math.random() > 0.5 ? 1 : -1)
  });
}

const CONFETTI_FLARE = [0xff6a00, 0xffd54f, 0x38bdf8, 0xff3d81, 0x4ade80, 0xc084fc];
function updateActiveRockets(dt){
  if (!activeRockets.length) return;
  const isLow = qualityProfile === "low" || powerSaver; // Item 8: battery saver halves particle emission too
  for(let i = activeRockets.length - 1; i >= 0; i--){
    const rk = activeRockets[i];
    rk.age += dt;
    if(rk.age < 0) continue;
    const g = rk.grp;
    const t = rk.age;
    const cfg = rk.cfg;
    const fOut = g.userData.flameOuter;
    const fIn = g.userData.flameInner;
    const totalPre = cfg.mode === "flyup" ? cfg.flyDur : cfg.preDur;

    if (t < totalPre) {
      const p = Math.min(1, t / Math.max(0.01, totalPre));
      if (cfg.mode === "inplace") {
        // Unique IN-PLACE anticipation per variant!
        switch (cfg.id) {
          case 1: // Voxel: crisp punchy pre-pop swell
            g.scale.setScalar(1.0 + p * 0.14);
            break;
          case 2: // Glass: bright crystal gleam + crack flash + micro-tremble
            g.position.set(rk.baseX + Math.sin(p * 44) * 0.03, rk.baseY, rk.baseZ);
            g.scale.setScalar(1.0 + p * 0.08);
            if (rk.emitAcc === 0) {
              rk.emitAcc = 1;
              atlasParticles.emitAdd(rk.baseX, rk.baseY + 0.25, rk.baseZ, 0, 0.1, 0, TILE.SPARK, 0xffffff, 0xb8f4ff, 0.9, 0.2, 0.95, 0, 0.14, 0, 1, 0.8, 0, 0, rk.killY);
            }
            break;
          case 3: // Dust / Thanos: block peels away right-to-left emitting wind-blown dust streams!
            g.scale.set(Math.max(0.05, 1.0 - p * 0.95), Math.max(0.15, 1.0 - p * 0.65), Math.max(0.05, 1.0 - p * 0.85));
            g.position.set(rk.baseX + p * 0.28, rk.baseY + p * 0.16, rk.baseZ - p * 0.12);
            rk.emitAcc += dt;
            if (rk.emitAcc >= (isLow ? 0.085 : 0.042)) {
              rk.emitAcc = 0;
              atlasParticles.emitNorm(
                g.position.x + (Math.random() - 0.5) * 0.3, g.position.y + 0.12, g.position.z + (Math.random() - 0.5) * 0.3,
                1.0 + Math.random() * 1.1, 0.7 + Math.random() * 0.8, -0.45,
                TILE.SPARK, rk.colorHex, 0x857b70, 0.26, 0.06, 0.9, 0, 0.55, 0.4, 0.7, 3.0, 1.5, -0.3, rk.killY
              );
            }
            break;
          case 5: // Ice: shiver & frost aura before shattering
            g.position.set(rk.baseX + Math.sin(p * 55) * 0.045, rk.baseY, rk.baseZ + Math.cos(p * 48) * 0.03);
            g.scale.setScalar(1.0 + p * 0.06);
            if (rk.emitAcc === 0) {
              rk.emitAcc = 1;
              atlasParticles.emitAdd(rk.baseX, rk.baseY + 0.22, rk.baseZ, 0, 0.2, 0, TILE.SNOWFLAKE, 0xffffff, 0x7ae8ff, 0.75, 0.35, 0.9, 0, 0.20, 0, 1, 3.0, 0, 0, rk.killY);
            }
            break;
          case 7: // Black Hole: spins & collapses inward to a tiny singularity point!
            g.rotation.y += 18.0 * dt;
            g.rotation.x += 9.0 * dt;
            g.scale.setScalar(Math.max(0.08, 1.0 - p * 0.92));
            g.position.set(rk.baseX, rk.baseY + p * 0.18, rk.baseZ);
            rk.emitAcc += dt;
            if (rk.emitAcc >= (isLow ? 0.07 : 0.038)) {
              rk.emitAcc = 0;
              const a = Math.random() * 6.283;
              const rad = 0.65 * (1 - p * 0.5);
              atlasParticles.emitAdd(
                rk.baseX + Math.cos(a) * rad, rk.baseY + 0.20, rk.baseZ + Math.sin(a) * rad,
                -Math.cos(a) * 2.4, 0.1, -Math.sin(a) * 2.4,
                TILE.GLOW, 0xc84dff, 0xffffff, 0.34, 0.06, 0.92, 0, 0.24, 0, 0.5, 0, 0, 0, rk.killY
              );
            }
            break;
          case 8: // Confetti Cannon: bouncy pop-ball swell
            g.scale.set(1.0 + p * 0.30, 1.0 + p * 0.30, 1.0 + p * 0.30);
            g.rotation.y += 8.0 * dt;
            break;
          case 10: // Bubble Pop: soft iridescent inflate + floating sheen
            g.scale.setScalar(1.0 + Math.sin(p * Math.PI * 0.65) * 0.34);
            g.position.set(rk.baseX, rk.baseY + p * 0.26, rk.baseZ);
            if (rk.emitAcc === 0) {
              rk.emitAcc = 1;
              atlasParticles.emitAdd(rk.baseX, rk.baseY + 0.25, rk.baseZ, 0, 0.35, 0, TILE.BUBBLE, 0xdff8ff, 0xffffff, 0.55, 1.15, 0.85, 0.15, 0.22, 0, 0.8, 0, 0, 0, rk.killY);
            }
            break;
          case 11: // Sihirli Portal: vortex opens & spins block down into portal
            g.rotation.y += 16.0 * dt;
            g.scale.set(Math.max(0.08, 1.0 - p * 0.85), Math.max(0.08, 1.0 - p * 0.5), Math.max(0.08, 1.0 - p * 0.85));
            g.position.set(rk.baseX, rk.baseY + Math.sin(p * Math.PI) * 0.22, rk.baseZ);
            if (rk.emitAcc === 0) {
              rk.emitAcc = 1;
              atlasParticles.emitAdd(rk.baseX, rk.baseY + 0.16, rk.baseZ, 0, 0.05, 0, TILE.PORTAL, 0xb02be0, 0x00e5ff, 0.45, 1.3, 0.92, 0.1, 0.28, 0, 0.5, 5.5, 0, 0, rk.killY);
            }
            break;
          case 12: // Domino Zinciri: tips cleanly forward like a falling domino!
            g.rotation.x = p * 1.15;
            g.position.set(rk.baseX, rk.baseY + Math.sin(p * Math.PI) * 0.14, rk.baseZ + p * 0.12);
            break;
          case 13: // Pixel Dağılma: snappy retro 8-bit pop swell
            g.scale.setScalar(1.0 + Math.floor(p * 3) * 0.08);
            break;
          case 15: // Kalp / Sevgi: warm double-beat pulse + gentle float
            g.scale.setScalar(1.0 + Math.abs(Math.sin(p * Math.PI * 2)) * 0.22);
            g.position.set(rk.baseX, rk.baseY + p * 0.24, rk.baseZ);
            break;
          case 16: // Kum Fırtınası: golden wind twist & erosion
            g.rotation.y += 12.0 * dt;
            g.scale.set(Math.max(0.15, 1 - p * 0.65), Math.max(0.15, 1 - p * 0.55), Math.max(0.15, 1 - p * 0.65));
            g.position.set(rk.baseX + p * 0.24, rk.baseY + p * 0.15, rk.baseZ - p * 0.10);
            break;
          case 17: // Şimşek Çakması: instant high-voltage sky bolt flash!
            g.position.set(rk.baseX + Math.sin(p * 70) * 0.05, rk.baseY, rk.baseZ);
            if (rk.emitAcc === 0) {
              rk.emitAcc = 1;
              atlasParticles.emitAdd(rk.baseX, rk.baseY + 0.9, rk.baseZ, 0, -2.5, 0, TILE.BOLT, 0xffffff, 0x38bdf8, 1.15, 0.4, 1.0, 0, 0.16, 0, 1, 0, 0, 0, rk.killY);
            }
            break;
          case 18: // Müzik Notaları: groovy squash-and-bounce hop!
            g.scale.set(1 + Math.sin(p * Math.PI) * 0.24, 1 - Math.sin(p * Math.PI) * 0.20, 1 + Math.sin(p * Math.PI) * 0.24);
            g.position.set(rk.baseX, rk.baseY + Math.sin(p * Math.PI) * 0.26, rk.baseZ);
            break;
          case 19: // Meteor Yağmuru: incoming diagonal meteor flash before impact!
            g.scale.setScalar(1.0 + p * 0.12);
            if (rk.emitAcc === 0) {
              rk.emitAcc = 1;
              atlasParticles.emitAdd(rk.baseX - 1.1, rk.baseY + 2.2, rk.baseZ - 0.6, 5.2, -10.5, 2.8, TILE.METEOR, 0xfff59d, 0xff4500, 0.85, 0.45, 1.0, 0.2, 0.22, 0, 0.4, 0, 0, 0, rk.killY);
            }
            break;
          case 20: // Sıvı Sıçrama: glossy gelatin squash-and-stretch
            g.scale.set(1 + p * 0.34, Math.max(0.42, 1 - p * 0.52), 1 + p * 0.34);
            break;
          default: {
            // ids 24-55 INPLACE variants: block transforms where it stands — 8 distinct melts/dissolves!
            const an = cfg.anim;
            const ep = p;
            if (an === 1) {           // MELT: flatten into the board, green drips
              g.scale.set(1 + ep * 0.4, Math.max(0.05, 1 - ep * 0.95), 1 + ep * 0.4);
              g.position.set(rk.baseX, rk.baseY - ep * 0.55, rk.baseZ);
              rk.emitAcc += dt;
              if (rk.emitAcc >= (isLow ? 0.06 : 0.028)) {
                rk.emitAcc = 0;
                atlasParticles.emitAdd(rk.baseX + (Math.random() - 0.5) * 0.45, rk.baseY + 0.12, rk.baseZ + (Math.random() - 0.5) * 0.45,
                  (Math.random() - 0.5) * 0.4, -1.6 - Math.random(), (Math.random() - 0.5) * 0.4,
                  TILE.DROPLET, 0xd9f99d, 0x22c55e, 0.36, 0.05, 0.9, 0, 0.55, -2.0, 0.8, 2.2, 0, 0, rk.killY);
              }
            } else if (an === 2) {    // DUST: crumbles into sand particles
              g.scale.setScalar(Math.max(0.05, 1 - ep * 0.9));
              rk.emitAcc += dt;
              if (rk.emitAcc >= (isLow ? 0.05 : 0.022)) {
                rk.emitAcc = 0;
                atlasParticles.emitAdd(rk.baseX + (Math.random() - 0.5) * 0.55, rk.baseY + (Math.random() - 0.5) * 0.55, rk.baseZ + (Math.random() - 0.5) * 0.55,
                  (Math.random() - 0.5) * 1.5, 0.6 + Math.random() * 1.3, (Math.random() - 0.5) * 1.5,
                  TILE.SMOKE, 0xd6b25e, 0x8a6420, 0.32, 0.05, 0.85, 0, 0.5, 0.6, 1.1, 1.8, 0, 0, rk.killY);
              }
            } else if (an === 3) {    // GLIMMER: flickers bright then pops small
              g.scale.setScalar(1 + Math.sin(ep * Math.PI * 6) * 0.12 * (1 - ep));
              if (rk.emitAcc === 0) {
                rk.emitAcc = 1;
                atlasParticles.emitAdd(rk.baseX, rk.baseY + 0.3, rk.baseZ, 0, 0.4, 0, TILE.SPARK, 0xffffff, 0xfff3b0, 1.0, 0.3, 0.95, 0, 0.2, 0, 1, 0.6, 0, 0, rk.killY);
              }
            } else if (an === 4) {    // INFLATE: swells big then bursts
              g.scale.setScalar(1 + ep * ep * 0.85);
              g.rotation.y += 9 * dt;
            } else if (an === 5) {    // SPIN-SHRINK: fast barrel roll while vanishing
              g.rotation.x += 14 * dt; g.rotation.z += 11 * dt;
              g.scale.setScalar(Math.max(0.04, 1 - ep * 1.05));
            } else if (an === 6) {    // SINK: drops through the board
              g.position.set(rk.baseX, rk.baseY - ep * 1.4, rk.baseZ);
              g.scale.set(1 + ep * 0.3, Math.max(0.1, 1 - ep * 0.6), 1 + ep * 0.3);
            } else {                  // an 0/7: PIXEL DISSOLVE — breaks into chips
              g.scale.setScalar(Math.max(0.05, 1 - ep * 0.95));
              g.rotation.y += 7 * dt;
              rk.emitAcc += dt;
              if (rk.emitAcc >= (isLow ? 0.05 : 0.024)) {
                rk.emitAcc = 0;
                atlasParticles.emitAdd(rk.baseX + (Math.random() - 0.5) * 0.5, rk.baseY + (Math.random() - 0.5) * 0.5, rk.baseZ + (Math.random() - 0.5) * 0.5,
                  (Math.random() - 0.5) * 1.4, 0.5 + Math.random() * 1.2, (Math.random() - 0.5) * 1.4,
                  TILE.PIXEL, rk.colorHex, 0xffffff, 0.32, 0.05, 0.85, 0, 0.5, 0.4, 1.5, 2.2, 0, 0, rk.killY);
              }
            }
            break;
          }
        }
      } else {
        // Unique FLY-UP trajectories (4 Electric, 6 Firework, 9 Lava, 14 Rocket)!
        if (cfg.id === 4) {
          // 4) Electric: jagged sharp lightning zig-zag upward!
          const ep = p * p;
          const zig = (Math.floor(p * 9) % 2 === 0 ? 1 : -1) * 0.22 * (1 - p * 0.35);
          g.position.set(rk.baseX + zig, rk.baseY + ep * (rk.flyY - rk.baseY), rk.baseZ);
          g.rotation.y += 10 * dt;
          rk.emitAcc += dt;
          if (rk.emitAcc >= (isLow ? 0.06 : 0.028)) {
            rk.emitAcc = 0;
            atlasParticles.emitAdd(g.position.x, g.position.y, g.position.z,
              (Math.random() - 0.5) * 1.4, -0.8, (Math.random() - 0.5) * 1.4,
              TILE.SPARK, 0xffffff, 0x38bdf8, 0.44, 0.08, 1.0, 0, 0.24, 0, 1.8, 4.0, 0, 0, rk.killY);
          }
        } else if (cfg.id === 6) {
          // 6) Firework: graceful diverging parabolic arc with gleaming star tail!
          const ep = 1 - (1 - p) * (1 - p);
          g.position.set(rk.baseX + rk.fwVx * p * 0.75, rk.baseY + ep * (rk.flyY - rk.baseY), rk.baseZ + rk.fwVz * p * 0.65);
          g.rotation.x += 5.0 * dt; g.rotation.y += 4.5 * dt;
          rk.emitAcc += dt;
          if (rk.emitAcc >= (isLow ? 0.06 : 0.028)) {
            rk.emitAcc = 0;
            atlasParticles.emitAdd(g.position.x, g.position.y - 0.1, g.position.z,
              (Math.random() - 0.5) * 0.6, -1.2, (Math.random() - 0.5) * 0.6,
              TILE.STAR, 0xfff59d, rk.colorHex, 0.36, 0.06, 0.95, 0, 0.28, -1.5, 1.5, 4.0, 0, 0, rk.killY);
          }
        } else if (cfg.id === 14) {
          // 14) Roket: high-speed straight vertical boost with cyan-gold plasma flame & thick white exhaust!
          const ep = p * p * p;
          g.position.set(rk.baseX + Math.sin(p * 30) * 0.025, rk.baseY + ep * (rk.flyY - rk.baseY), rk.baseZ);
          g.rotation.y += rk.spin * 1.6 * dt;
          const flick = 0.95 + Math.random() * 0.75;
          if (fOut) fOut.scale.set(1.05, flick * 1.45, 1.05);
          if (fIn) fIn.scale.set(0.92, flick * 1.15, 0.92);
          rk.emitAcc += dt;
          if (rk.emitAcc >= (isLow ? 0.055 : 0.024)) {
            rk.emitAcc = 0;
            atlasParticles.emitAdd(g.position.x, g.position.y - 0.18, g.position.z,
              (Math.random() - 0.5) * 0.6, -2.0, (Math.random() - 0.5) * 0.6,
              TILE.GLOW, 0xffffff, 0xff8a00, 0.50, 0.12, 0.98, 0, 0.24, 0, 1.4, 0, 0, 0, rk.killY);
            if (!isLow) {
              atlasParticles.emitNorm(g.position.x, g.position.y - 0.26, g.position.z,
                (Math.random() - 0.5) * 0.9, -0.6, (Math.random() - 0.5) * 0.9,
                TILE.SMOKE, 0xdbe4f5, 0x707b94, 0.36, 1.08, 0.68, 0, 0.44, 0.6, 1.1, 1.4, 0, 0, rk.killY);
            }
          }
        } else if (cfg.id === 21) {
          // 21) Gökyüzü Gezgini: corkscrew wander — block loops & drifts through the sky before bursting!
          const ep = p * p;
          const wob = Math.sin(p * Math.PI * 3 + rk.seed) * 0.6 * (1 - p * 0.35);
          const wob2 = Math.cos(p * Math.PI * 2.2 + rk.seed * 1.7) * 0.5 * (1 - p * 0.35);
          g.position.set(rk.baseX + wob + rk.fwVx * p * 1.1, rk.baseY + ep * (rk.flyY - rk.baseY), rk.baseZ + wob2 + rk.fwVz * p * 0.9);
          g.rotation.y += rk.spin * 2.4 * dt; g.rotation.z += rk.spin * 0.8 * dt;
          rk.emitAcc += dt;
          if (rk.emitAcc >= (isLow ? 0.07 : 0.03)) {
            rk.emitAcc = 0;
            atlasParticles.emitAdd(g.position.x, g.position.y, g.position.z,
              (Math.random() - 0.5) * 0.8, -0.5, (Math.random() - 0.5) * 0.8,
              TILE.GLOW, 0xffffff, rk.colorHex, 0.4, 0.08, 0.9, 0, 0.3, 0, 1.6, 3.0, 0, 0, rk.killY);
          }
        } else if (cfg.id === 22) {
          // 22) Süpernova: blinding vertical streak with rainbow lens flare trail!
          const ep = p * p * p;
          g.position.set(rk.baseX + Math.sin(p * 24 + rk.seed) * 0.06, rk.baseY + ep * (rk.flyY - rk.baseY), rk.baseZ + Math.cos(p * 19 + rk.seed) * 0.06);
          g.rotation.y += rk.spin * 3.2 * dt;
          g.scale.setScalar(1.0 + p * 0.22);
          rk.emitAcc += dt;
          if (rk.emitAcc >= (isLow ? 0.05 : 0.022)) {
            rk.emitAcc = 0;
            const fl = CONFETTI_FLARE[(Math.random() * CONFETTI_FLARE.length) | 0];
            atlasParticles.emitAdd(g.position.x, g.position.y - 0.15, g.position.z,
              (Math.random() - 0.5) * 0.5, -2.6, (Math.random() - 0.5) * 0.5,
              TILE.SPARK, 0xffffff, fl, 0.55, 0.10, 1.0, 0, 0.26, 0, 1.2, 0, 0, 0, rk.killY);
          }
        } else if (cfg.id === 23) {
          // 23) Parça Sağanağı: block tumbles end-over-end on a lazy arc, shedding glitter!
          const ep = 1 - (1 - p) * (1 - p);
          g.position.set(rk.baseX + rk.fwVx * p * 0.85 + Math.sin(p * 5 + rk.seed) * 0.3,
            rk.baseY + ep * (rk.flyY - rk.baseY) + Math.sin(p * Math.PI * 2) * 0.12,
            rk.baseZ + rk.fwVz * p * 0.7 + Math.cos(p * 4 + rk.seed) * 0.28);
          g.rotation.x += rk.spin * 2.8 * dt; g.rotation.z += rk.spin * 1.4 * dt;
          rk.emitAcc += dt;
          if (rk.emitAcc >= (isLow ? 0.06 : 0.026)) {
            rk.emitAcc = 0;
            atlasParticles.emitAdd(g.position.x, g.position.y - 0.1, g.position.z,
              (Math.random() - 0.5) * 1.2, -0.8, (Math.random() - 0.5) * 1.2,
              TILE.DIAMOND, 0xffffff, rk.colorHex, 0.34, 0.06, 0.9, 0, 0.34, 0, 2.2, 4.0, 0, 0, rk.killY);
          }
        } else if (cfg.traj !== undefined) {
          // ids 24-55: traj = horizontal wander flavor, anim = THE distinct block motion (8 types!)
          const ep = p * p;
          const sd = rk.seed;
          let rise = rk.baseY + ep * (rk.flyY - rk.baseY);
          let px = rk.baseX, pz = rk.baseZ, sx = 1, sy = 1, sz = 1;
          switch (cfg.traj) {
            case 0: px += Math.sin(p * Math.PI * 3 + sd) * 1.0; pz += Math.cos(p * Math.PI * 2.4 + sd) * 0.9; break;
            case 1: { const rr = 1.0 * (1 - p * 0.6); const an = sd + p * 9; px += Math.cos(an) * rr; pz += Math.sin(an) * rr; break; }
            case 2: px += Math.sin(p * Math.PI * 2 + sd) * 1.3; pz += Math.sin(p * Math.PI + sd * 0.7) * 0.6; break;
            case 3: { const an = sd + p * 12; px += Math.cos(an) * 0.8; pz += Math.sin(an) * 0.8 + Math.sin(p * Math.PI) * 0.55; break; }
            case 4: px += ((Math.floor(p * 8) % 2 === 0) ? 1 : -1) * 0.45 * (1 - p * 0.4); pz += Math.cos(p * 7 + sd) * 0.45; break;
            case 5: px += Math.sin(p * Math.PI * 1.5 + sd) * 1.1; pz += Math.cos(p * Math.PI * 1.2 + sd) * 1.0; break;
            case 6: break; // sink-pop handled by anim layer
            default: px += rk.fwVx * p * 1.8 + Math.sin(p * 5 + sd) * 0.55; pz += rk.fwVz * p * 1.4 + Math.cos(p * 4 + sd) * 0.5; break;
          }
          // ---- ANIM layer: 8 genuinely different block motions! ----
          switch (cfg.anim) {
            case 1: // MELT: sinks into the board, squashes flat, drips dragon-green!
              rise = rk.baseY - p * 1.0; sy = Math.max(0.06, 1 - p * 0.95); sx = 1 + p * 0.4; sz = 1 + p * 0.4;
              rk.emitAcc += dt;
              if (rk.emitAcc >= (isLow ? 0.06 : 0.028)) {
                rk.emitAcc = 0;
                atlasParticles.emitAdd(px + (Math.random() - 0.5) * 0.4, rise + 0.15, pz + (Math.random() - 0.5) * 0.4,
                  (Math.random() - 0.5) * 0.5, -1.8 - Math.random(), (Math.random() - 0.5) * 0.5,
                  TILE.DROPLET, 0xd9f99d, 0x22c55e, 0.34, 0.05, 0.9, 0, 0.55, -2.0, 0.8, 2.2, 0, 0, rk.killY);
              }
              break;
            case 2: // DISSOLVE: shrinks to nothing in place while shedding pixels — never flies!
              rise = rk.baseY + Math.sin(p * Math.PI) * 0.1;
              sx = sy = sz = Math.max(0.02, 1 - p * 1.1);
              rk.emitAcc += dt;
              if (rk.emitAcc >= (isLow ? 0.05 : 0.024)) {
                rk.emitAcc = 0;
                atlasParticles.emitAdd(px + (Math.random() - 0.5) * 0.5, rise + (Math.random() - 0.5) * 0.5, pz + (Math.random() - 0.5) * 0.5,
                  (Math.random() - 0.5) * 1.6, 0.8 + Math.random() * 1.4, (Math.random() - 0.5) * 1.6,
                  TILE.PIXEL, rk.colorHex, 0xffffff, 0.3, 0.05, 0.85, 0, 0.5, 0.5, 1.4, 2.6, 0, 0, rk.killY);
              }
              break;
            case 3: // SIDE LAUNCH: horizontal dash off the board with fast barrel-roll spin!
              px += rk.fwVx * p * 3.4; pz += rk.fwVz * p * 2.8;
              rise = rk.baseY + Math.sin(p * Math.PI) * 1.4 + p * 0.8;
              break;
            case 4: // STRETCH ROCKET: elongates vertically like a missile, blasts higher than others!
              rise = rk.baseY + p * (rk.flyY - rk.baseY) * 1.18;
              sy = 1 + p * 0.95; sx = sz = Math.max(0.3, 1 - p * 0.5);
              break;
            case 5: // LAZY FLOAT: slow dreamy rise with huge sway — the "floating away" one
              rise = rk.baseY + p * (rk.flyY - rk.baseY) * 0.55 + Math.sin(p * Math.PI * 2.2 + sd) * 0.18;
              px += Math.sin(p * Math.PI * 2 + sd) * 1.25; pz += Math.cos(p * Math.PI * 1.6 + sd) * 1.0;
              g.rotation.z = Math.sin(p * Math.PI * 2 + sd) * 0.35;
              break;
            case 6: // SINK-THEN-POP: dips below the board first, then rockets up at the end!
              rise = rk.baseY + (p < 0.42 ? -p * 1.3 : (p - 0.42) / 0.58 * (rk.flyY - rk.baseY + 1.3));
              px += Math.sin(p * 4 + sd) * 0.45;
              break;
            case 7: // FLATTEN SLIDE: pancakes flat and slides across the table surface!
              rise = rk.baseY + p * 0.55 + Math.sin(p * Math.PI) * 0.1;
              sy = Math.max(0.1, 1 - p * 0.85); sx = 1 + p * 0.5; sz = 1 + p * 0.25;
              px += rk.fwVx * p * 1.7; pz += rk.fwVz * p * 1.4;
              break;
            default: break; // anim 0: pure traj wander spiral rise
          }
          g.position.set(px, rise, pz);
          g.scale.set(sx, sy, sz);
          g.rotation.y += rk.spin * 2.0 * dt;
          if (cfg.anim !== 5) g.rotation.z += rk.spin * 0.9 * dt;
          rk.emitAcc += dt;
          if (rk.emitAcc >= (isLow ? 0.07 : 0.03)) {
            rk.emitAcc = 0;
            atlasParticles.emitAdd(g.position.x, g.position.y - 0.12, g.position.z,
              (Math.random() - 0.5) * 0.9, -0.7, (Math.random() - 0.5) * 0.9,
              cfg.anim === 1 ? TILE.DROPLET : TILE.GLOW, 0xffffff,
              cfg.anim === 1 ? 0x22c55e : rk.colorHex, 0.38, 0.07, 0.92, 0, 0.32, 0, 1.7, 3.4, 0, 0, rk.killY);
          }
        } else {
          // 9) Lava / Fire: fiery thruster launch with blazing glow flame + dark rising smoke!
          const ep = p * p;
          g.position.set(rk.baseX, rk.baseY + ep * (rk.flyY - rk.baseY), rk.baseZ);
          g.rotation.y += rk.spin * dt;
          const flick = 0.85 + Math.random() * 0.65;
          if (fOut) fOut.scale.set(0.95, flick * 1.2, 0.95);
          if (fIn) fIn.scale.set(0.85, flick, 0.85);
          rk.emitAcc += dt;
          if (rk.emitAcc >= (isLow ? 0.06 : 0.026)) {
            rk.emitAcc = 0;
            atlasParticles.emitAdd(g.position.x, g.position.y - 0.16, g.position.z,
              (Math.random() - 0.5) * 0.8, -1.5, (Math.random() - 0.5) * 0.8,
              TILE.GLOW, 0xfff59d, 0xff4500, 0.52, 0.14, 0.95, 0, 0.24, 0, 1.6, 0, 0, 0, rk.killY);
            if (!isLow) {
              atlasParticles.emitNorm(g.position.x, g.position.y - 0.22, g.position.z,
                (Math.random() - 0.5) * 0.6, -0.7, (Math.random() - 0.5) * 0.6,
                TILE.SMOKE, 0x454d63, 0x1e2230, 0.40, 1.05, 0.62, 0, 0.42, 0.5, 1.2, 1.2, 0, 0, rk.killY);
            }
          }
        }
      }
    } else {
      // Trigger unique burst + game-feel hit-stop!
      const bx = g.position.x, by = g.position.y, bz = g.position.z;
      if (fOut) fOut.visible = false;
      if (fIn) fIn.visible = false;
      // Zero artificial hit-stop freeze so line-clear explosions stay 100% silky 60 FPS on mobile!
      const skDef = getSkinDef(skinId);
      const burstCol = skDef.shardTint ? parseInt(skDef.shardTint.slice(1), 16) : rk.colorHex;
      triggerExplosionBurst(cfg.fxId ?? cfg.id, bx, by, bz, burstCol, rk.isCombo, isLow, rk.killY, atlasParticles, lineBurst, CELL);
      if (rk.popPts > 0) spawnScorePop(bx, by + 0.30, bz, `+${rk.popPts}`);
      g.visible = false;
      g.rotation.set(0, 0, 0);
      g.scale.setScalar(1);
      rocketPool.push(g);
      activeRockets.splice(i, 1);
    }
  }
}
// ---------------- GRAND FINALE: "Drakoblock" particle-text skywriting that melts like dragon breath! ----------------
let _drakoTextPts = null;
let _drakoTextCooldown = 0;
function drakoTextPoints(){
  if (_drakoTextPts) return _drakoTextPts;
  const cv = document.createElement("canvas");
  cv.width = 1024; cv.height = 256;
  const ctx = cv.getContext("2d");
  ctx.clearRect(0, 0, 1024, 256);
  ctx.font = "900 148px 'Arial Black','Fredoka',Arial,sans-serif";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = "#fff";
  ctx.fillText("Drakoblock", 512, 134);
  const img = ctx.getImageData(0, 0, 1024, 256).data;
  const pts = [];
  const step = 20;
  for (let y = step / 2; y < 256; y += step)
    for (let x = step / 2; x < 1024; x += step)
      if (img[(y * 1024 + x) * 4 + 3] > 110) pts.push([(x - 512) / 1024, (y - 128) / 256]);
  _drakoTextPts = pts;
  return pts;
}
const DRAKO_TEXT_COLS = [0x7dd3fc, 0xa5f3fc, 0xfde68a, 0xffffff, 0x60a5fa, 0xf0abfc];
function drakoTextShow(wx, wy, wz){
  const pts = drakoTextPoints();
  // shuffle so pool overflow drops random letters, never a whole side
  for (let i = pts.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; const t = pts[i]; pts[i] = pts[j]; pts[j] = t; }
  const W = 5.8, H = 1.55, MAXP = 300;
  const isLow = qualityProfile === "low" || powerSaver;
  const cap = isLow ? 170 : MAXP;
  for (let i = 0; i < pts.length && i < cap; i++) {
    const [nx, ny] = pts[i];
    atlasParticles.emitAdd(
      wx + nx * W + (Math.random() - 0.5) * 0.05,
      wy + ny * H + (Math.random() - 0.5) * 0.05,
      wz + (Math.random() - 0.5) * 0.15,
      (Math.random() - 0.5) * 0.3, -0.25 - Math.random() * 0.4, (Math.random() - 0.5) * 0.3,
      TILE.GLOW, DRAKO_TEXT_COLS[i % DRAKO_TEXT_COLS.length], 0x4ade80, // melts to dragon-breath green!
      0.30 + Math.random() * 0.10, 0.17, 0.95, 0,
      2.4 + Math.random() * 0.5, -1.6, 2.4, 2.5, 0, 0, 10.5
    );
  }
  // Golden shock rings + dragon roar for the grand finale!
  atlasParticles.emitAdd(wx, wy - 0.7, wz, 0, 0, 0, TILE.RING, 0xffe066, 0x7dd3fc, 0.5, 3.2, 0.95, 0, 0.4, 0, 0.5, 0, 0, 0, 10.5);
  sfx.dragonRoar();
  cameraShake(0.5);
  haptic([20, 30, 45, 30, 60], save.haptics !== false);
  voxelDragon.celebrate();
}
function rocketCells(cells, isCombo = false, totalPts = 0, forcedIdx = -1){
  // EVERY block gets its OWN explosion style dealt from a shuffled bag of all 20!
  // No two neighbors pop alike -> players always wonder "which animation is next?!"
  const dealt = [];
  if (forcedIdx >= 0) {
    for (let i = 0; i < cells.length; i++) dealt.push(forcedIdx);
  } else {
    // Weighted bag: the 23 handcrafted animations appear ~2x as often as procedural ones
    const NAMED = 23;
    const bag = [];
    for (let i = 0; i < CLEAR_FX_LIST.length; i++) {
      bag.push(i);
      if (i < NAMED) bag.push(i); // duplicate -> named styles deal twice as often
    }
    for (let i = bag.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; const t = bag[i]; bag[i] = bag[j]; bag[j] = t; }
    let prev = -1;
    for (let i = 0; i < cells.length; i++) {
      let s = bag[i % bag.length];
      if (s === prev) s = bag[(i + 1) % bag.length]; // never the same style twice in a row
      dealt.push(s); prev = s;
    }
    for (const s of dealt) recentClearStyles.push(s);
    while (recentClearStyles.length > 5) recentClearStyles.shift();
  }
  const styleIdx = dealt[0] ?? pickClearStyle();
  activeClearStyleIdx = styleIdx;
  const cfg = CLEAR_FX_LIST[styleIdx] || CLEAR_FX_LIST[0];
  const midIdx = Math.floor(cells.length / 2);
  let cx = 0, cz = 0;
  for (const { x, y } of cells) {
    const wp = cellWorld(x, y, BOARD_Y);
    cx += wp.x; cz += wp.z;
  }
  if (cells.length) { cx /= cells.length; cz /= cells.length; }
  cells.forEach(({ x, y }, idx) => {
    const colorIdx = grid[y][x];
    grid[y][x] = -1;
    removeCellMesh(x, y);
    if(colorIdx >= 0){
      const sIdx = dealt[idx] ?? styleIdx;
      const dCfg = CLEAR_FX_LIST[sIdx] || cfg;
      spawnRocket(x, y, colorIdx, idx * (dCfg.delayStep || 0.024), isCombo, idx === midIdx ? totalPts : 0, sIdx, cx, cz);
    }
  });
  syncBoardBridges();
  return styleIdx;
}
function cameraShake(power = 1){
  shakeT = Math.max(shakeT, 0.35 * power);
  markDirty();
}

// ---------------- FEVER MODE (100% gauge -> 10s of 2x score + board-frame glow) ----------------
let feverVal = 0;       // 0..100
let feverTimer = 0;     // > 0 means FEVER ACTIVE!
const FEVER_DUR = 10.0;
const feverFillEl = $("feverFill");
const feverLblEl = $("feverLbl");
function updateFeverUI(){
  const frac = feverTimer > 0 ? Math.max(0, Math.min(1, feverTimer / FEVER_DUR)) : Math.max(0, Math.min(1, feverVal / 100));
  if (feverFillEl) feverFillEl.style.transform = `scaleX(${frac.toFixed(3)})`;
  if (feverLblEl) feverLblEl.textContent = feverTimer > 0 ? `🔥 FEVER x2 (${Math.ceil(feverTimer)}s)` : (feverVal > 0 ? `🔥 FEVER ${Math.round(feverVal)}%` : "🔥 FEVER");
  document.body.classList.toggle("fever-mode", feverTimer > 0);
}
function addFeverCharge(amount){
  if (feverTimer > 0) {
    feverTimer = Math.min(FEVER_DUR, feverTimer + 2.5);
    updateFeverUI();
    return false;
  }
  feverVal = Math.min(100, feverVal + amount);
  let activated = false;
  if (feverVal >= 100) {
    feverVal = 0;
    feverTimer = FEVER_DUR;
    activated = true;
    showComboBanner("🔥 FEVER x2!");
    cameraShake(0.25);
    sfx.coin();
    voxelDragon.celebrateWithFire(rocketParticles, 4);
    if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) {
      try { navigator.vibrate([25, 30, 35]); } catch (_) {}
    }
  }
  updateFeverUI();
  return activated;
}
function tickFever(dt){
  if (feverTimer <= 0) return;
  feverTimer = Math.max(0, feverTimer - dt);
  updateFeverUI();
}
function resetFever(){
  feverVal = 0; feverTimer = 0;
  updateFeverUI();
}

// ---------------- Fever board FX: four corner gems + frame comet ----------------
let feverFxAge = -1;    // seconds since fever start (-1 = inactive)
function tickFeverBoardFx(t, dt){
  const on = feverTimer > 0;
  if (on && feverFxAge < 0) feverFxAge = 0;
  if (!on) feverFxAge = -1;
  // Envelope: 0.45s fade-in, soft 0.9s fade-out as feverTimer drains -> smooth sönümleme
  let env = 0;
  if (on) {
    env = Math.min(1, feverFxAge / 0.45);
    if (feverTimer < 0.9) env *= Math.max(0, feverTimer / 0.9);
  }
  // Frame comet: bright light gliding along the frame edge between the 4 corner gems
  feverComet.visible = env > 0.01;
  boardAPI.setFeverEnv(env);
  if (feverComet.visible) {
    const u = (feverFxAge / 2.6) * 4; // one full lap ~2.6s
    feverCometPose(u);
    feverComet.position.set(_fvCometPos.x, BOARD_Y + 0.34 + Math.sin(u * Math.PI) * 0.02, BOARD_Z + _fvCometPos.z);
    const pulse = 0.75 + 0.25 * Math.sin(t * 9.0);
    feverComet.material.opacity = env * 0.9 * pulse;
    feverComet.scale.setScalar(env * (0.9 + 0.35 * pulse));
    feverComet.rotation.y = u * Math.PI * 0.5;
  } else {
    boardAPI.setFeverEnv(0);
  }
  if (on) feverFxAge += dt;
}

// ---------------- Evolution HUD, Near-Miss Danger & 6s Idle Dragon (No Text Bubbles / No General Tips) ----------------
let idlePlaceTimer = 0;
let wasInDanger = false;
let runEvoLines = 0, runEvoXp = 0;
function resetIdleTimer(){ idlePlaceTimer = 0; }

function updateEvoHUD(){
  const bar = $("evoHudBar");
  if (!bar) return;
  const isEvo = (save.gameMode || "endless") === "evo";
  bar.classList.toggle("show", state === "playing" && isEvo);
  if (!isEvo) return;
  const e = ensureEvo();
  const st = EVO_STAGES[Math.min(e.stage, EVO_STAGES.length - 1)];
  const prevNeed = st.needXp;
  const span = Math.max(1, st.nextXp - prevNeed);
  const frac = e.stage >= EVO_STAGES.length - 1 ? 1 : Math.max(0, Math.min(1, (e.xp - prevNeed) / span));
  if ($("evoIcon")) $("evoIcon").textContent = st.icon;
  if ($("evoFill")) $("evoFill").style.transform = `scaleX(${frac.toFixed(3)})`;
  if ($("evoTxt")) $("evoTxt").textContent = e.stage >= EVO_STAGES.length - 1
    ? "MAX 👑"
    : `${fmtNum(e.xp)}/${fmtNum(st.nextXp)} XP`;
}
function applyEvoDragonVisual(){
  const isEvo = (save.gameMode || "endless") === "evo";
  const e = ensureEvo();
  const st = EVO_STAGES[Math.min(e.stage, EVO_STAGES.length - 1)];
  voxelDragon.setEvoStage(e.stage, isEvo, isEvo ? st.scale : 0.92);
  updateEvoHUD();
}
function updateDangerState(hadClear){
  const dv = $("dangerVignette");
  if (state !== "playing") {
    wasInDanger = false;
    if (dv) dv.classList.remove("show");
    return;
  }
  const st = gridDangerLevel(grid, tray);
  if (st.inDanger && !wasInDanger) {
    wasInDanger = true;
    if (dv) dv.classList.add("show");
    sfx.heartbeat();
    haptic([16, 70, 14], save.haptics !== false);
  } else if (!st.inDanger && wasInDanger) {
    wasInDanger = false;
    if (dv) dv.classList.remove("show");
    if (hadClear) sfx.relief();
  }
}

// ---------------- Item 2 Helper: Cleanly cancel active line-clear FX when Undo runs ----------------
function cancelActiveClearFX(){
  for (let i = activeRockets.length - 1; i >= 0; i--) {
    const g = activeRockets[i].grp;
    g.visible = false;
    g.rotation.set(0, 0, 0);
    g.scale.setScalar(1);
    if (g.userData.flameOuter) g.userData.flameOuter.visible = false;
    if (g.userData.flameInner) g.userData.flameInner.visible = false;
    rocketPool.push(g);
  }
  activeRockets.length = 0;
  hitStopT = 0;
  if (atlasParticles) {
    atlasParticles.add.count = 0; atlasParticles.add.geo.setDrawRange(0, 0);
    atlasParticles.norm.count = 0; atlasParticles.norm.geo.setDrawRange(0, 0);
  }
  if (lineBurst) {
    lineBurst.cCount = lineBurst.sCount = lineBurst.rCount = 0;
    lineBurst.crumbMesh.count = lineBurst.sparkMesh.count = lineBurst.ringMesh.count = 0;
  }
  if (rocketParticles) {
    rocketParticles.sCount = rocketParticles.fCount = 0;
    if (rocketParticles.smokeMesh) rocketParticles.smokeMesh.count = 0;
    if (rocketParticles.flameMesh) rocketParticles.flameMesh.count = 0;
  }
  hidePerfectBanner();
  markDirty();
}

// ---------------- Item 8: Non-Blocking Perfect Clear Celebration (~2.5s, NEVER locks input!) ----------------
const perfectFX = {
  active: false, age: 0, dur: 2.4, waveDur: 0.72, emitAcc: 0,
  bonusScore: 500, bonusGold: 35, x2Claimed: false
};
let perfectHideTimer = null;
function hidePerfectBanner(){
  clearTimeout(perfectHideTimer);
  $("perfectBanner")?.classList.remove("show");
  $("pfActions")?.classList.remove("show");
  $("perfectHalo")?.classList.remove("show");
}
function triggerPerfectClear(){
  const cfg = ECONOMY.perfectClearReward || { bonusScore: 500, bonusGold: 35 };
  const bScore = cfg.bonusScore || 500;
  const bGold = cfg.bonusGold || 35;
  score += bScore;
  addGold(bGold);
  camZoomPulse = 1.0;
  cameraShake(0.60);
  sfx.perfect();
  setTimeout(() => sfx.dragonRoar(), 180);
  haptic([25, 30, 35, 30, 55], save.haptics !== false);
  voxelDragon.celebratePerfect(rocketParticles);

  perfectFX.active = true;
  perfectFX.age = 0;
  perfectFX.emitAcc = 0;
  perfectFX.bonusScore = bScore;
  perfectFX.bonusGold = bGold;
  perfectFX.x2Claimed = false;

  // Immediate dual-side firework / star / confetti burst from left & right!
  const isLow = qualityProfile === "low" || powerSaver; // Item 8: battery saver halves particle emission too
  const confettiCols = [0xE5252A, 0x1E6FFF, 0x17B26A, 0xFFC800, 0xFF8A00, 0xB02BE0, 0x00B8D9];
  const burstN = isLow ? 10 : 20;
  for (const side of [-1, 1]) {
    const sx = side * 2.85;
    for (let k = 0; k < burstN; k++) {
      const col = confettiCols[k % confettiCols.length];
      const tile = k % 3 === 0 ? TILE.STAR : (k % 3 === 1 ? TILE.DIAMOND : TILE.GLOW);
      atlasParticles.emitAdd(
        sx, BOARD_Y + 0.8 + Math.random() * 1.6, BOARD_Z + (Math.random() - 0.5) * 2.2,
        -side * (1.8 + Math.random() * 2.6), 2.4 + Math.random() * 2.6, (Math.random() - 0.5) * 1.8,
        tile, col, 0xFFE04A,
        0.46 + Math.random() * 0.25, 0.10, 1.0, 0,
        1.1 + Math.random() * 0.7, -3.2, 0.7, 5.0, 0, 0, 9.5
      );
    }
  }

  // Non-blocking giant brick banner + animated counters + optional small easy-to-dismiss x2 ad button
  if ($("pfTitle")) $("pfTitle").textContent = t("perfectTitle");
  if ($("pfBonus")) $("pfBonus").textContent = `+0 · +0 🪙`;
  const x2Btn = $("btnPerfectX2");
  const adOk = ads.isRewardedReady();
  if (x2Btn) {
    x2Btn.disabled = !adOk;
    x2Btn.style.display = adOk ? "" : "none";
    x2Btn.textContent = `▶ ${t("perfectX2")}`;
  }
  $("perfectHalo")?.classList.add("show");
  $("perfectBanner")?.classList.add("show");
  $("pfActions")?.classList.toggle("show", adOk);
  clearTimeout(perfectHideTimer);
  perfectHideTimer = setTimeout(() => {
    $("perfectBanner")?.classList.remove("show");
    $("perfectHalo")?.classList.remove("show");
  }, adOk ? 3400 : 2300);
  markDirty();
}
function updatePerfectFX(dt){
  if (!perfectFX.active) return;
  perfectFX.age += dt;
  const tP = perfectFX.age;
  const isLow = qualityProfile === "low" || powerSaver; // Item 8: battery saver halves particle emission too
  // Animate +score & +gold counter smoothly over first 0.75s
  if (tP <= 0.82 && $("pfBonus")) {
    const p = Math.min(1, tP / 0.75);
    const ep = 1 - (1 - p) * (1 - p);
    $("pfBonus").textContent = `+${fmtNum(Math.round(perfectFX.bonusScore * ep))} · +${fmtNum(Math.round(perfectFX.bonusGold * ep))} 🪙`;
  }
  // Golden-white wave sweeping across all 64 board cells (ONLY draws to ghostEdgeInst when not dragging!)
  if (tP < perfectFX.waveDur && !drag) {
    const wp = tP / perfectFX.waveDur;
    const waveR = wp * 6.2;
    let e = 0;
    _bCol.setHex(0xFFE97A);
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const dist = Math.hypot(c - 3.5, r - 3.5);
        if (Math.abs(dist - waveR) < 1.15 && e < 64) {
          const wx = (c - (SIZE - 1) / 2) * CELL;
          const wz = (r - (SIZE - 1) / 2) * CELL + BOARD_Z;
          _bDummy.position.set(wx, BOARD_Y - 0.08, wz);
          _bDummy.rotation.set(0, 0, 0);
          _bDummy.scale.setScalar(1.02);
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
  } else if (tP >= perfectFX.waveDur && !drag && ghostEdgeInst.count > 0 && lastGhostKey === "") {
    ghostEdgeInst.count = 0;
  }
  // Ongoing festive side confetti & golden star/coin shower (~1.9s)
  if (tP < 1.95) {
    perfectFX.emitAcc += dt;
    const step = isLow ? 0.14 : 0.075;
    if (perfectFX.emitAcc >= step) {
      perfectFX.emitAcc = 0;
      const cols = [0xFFC800, 0xFF8A00, 0x1E6FFF, 0x17B26A, 0xE5252A, 0xB02BE0];
      for (const side of [-1, 1]) {
        const col = cols[(Math.random() * cols.length) | 0];
        atlasParticles.emitAdd(
          side * (2.4 + Math.random() * 0.7), BOARD_Y + 1.8 + Math.random() * 1.4, BOARD_Z + (Math.random() - 0.5) * 2.6,
          -side * (1.2 + Math.random() * 1.6), 1.4 + Math.random() * 1.8, (Math.random() - 0.5) * 1.2,
          Math.random() < 0.5 ? TILE.STAR : TILE.GLOW, col, 0xFFF5B0,
          0.38, 0.08, 0.95, 0, 0.95, -2.6, 0.8, 4.5, 0, 0, 9.5
        );
      }
    }
  }
  if (tP >= perfectFX.dur) {
    perfectFX.active = false;
    if (!drag && lastGhostKey === "") ghostEdgeInst.count = 0;
  }
}

// ---------------- scoring / clears ----------------
function afterPlacement(placedCount){
  resetIdleTimer();
  if(pendingBgRevert){ pendingBgRevert = false; tickBgTheme(); }
  const clr = findClears(grid);
  const clearN = clr.cells.length;
  const linesCleared = clr.rows + clr.cols;
  const feverMult = feverTimer > 0 ? 2 : 1;
  if(clearN > 0){
    hitStopT = Math.max(hitStopT, 0.04);
    combo++;
    if (combo > maxComboRun) maxComboRun = combo;
    runLinesCleared += linesCleared;
    questProgress("lines", linesCleared); // daily quest: lines cleared today
    const comboMult = Math.min(6, Math.max(combo, linesCleared));
    const scoreMult = comboMult * feverMult;
    const pts = scoreFor(placedCount, clearN) * scoreMult;
    const isCombo = (combo >= 2 || linesCleared >= 2) || feverTimer > 0;
    score += pts;
    // Low-probability booster drop on big 5+ line/combo clears (respects daily free booster cap!)
    const dropCfg = ECONOMY.comboBoosterReward || { minLinesOrCombo: 5, chance: 0.35 };
    if ((linesCleared >= dropCfg.minLinesOrCombo || combo >= dropCfg.minLinesOrCombo) && Math.random() < dropCfg.chance) {
      const b = BOOSTER_IDS[(Math.random() * BOOSTER_IDS.length) | 0];
      const cr = addFreeBoosterCapped(b, 1);
      refreshBoosterStates();
      toast(cr.granted > 0 ? `🎁 +1 ${t(b)}!` : t("capToGold"));
    }
    const feverStarted = addFeverCharge(linesCleared >= 2 || combo >= 2 ? 58 : 38);
    if (!feverStarted && combo >= 2) voxelDragon.celebrateWithFire(rocketParticles, Math.min(combo, 4));
    const styleIdx = rocketCells(clr.cells, isCombo, pts);
    playClearFxHook(styleIdx, combo, isCombo);

    // GRAND FINALE: every 3rd consecutive clear triggers the "Drakoblock" skywriting (~0.8s later, as rockets apex)!
    if (combo === 3 && clearN >= 4 && Date.now() - _drakoTextCooldown > 20000) {
      _drakoTextCooldown = Date.now();
      let sx = 0, sz = 0;
      for (const cc of clr.cells) { const wp = cellWorld(cc.x, cc.y, BOARD_Y); sx += wp.x; sz += wp.z; }
      const tx = sx / clr.cells.length, tz = BOARD_Z - 0.7;
      setTimeout(() => drakoTextShow(tx, BOARD_Y + 3.35, tz), 800);
    }

    // Dragon show: every few clears the dragon hops out for a little victory dance — keeps the "one more turn" itch alive!
    if ((combo >= 3 && Math.random() < 0.45) || Math.random() < 0.10) {
      voxelDragon.celebrate();
      if (Math.random() < 0.4) sfx.dragonRoar();
    }

    // Item 8: PERFECT CLEAR (100% empty board -> full 2.5s non-blocking celebration!)
    if (isGridEmpty(grid)) {
      if (scoreMult > 1) showComboBanner(scoreMult);
      triggerPerfectClear();
    } else if(combo >= 2 || linesCleared >= 2 || feverTimer > 0){
      showComboBanner(scoreMult);
      cameraShake(0.25);
    }

    // Evolution Mode: every cleared line feeds your dragon
    if ((save.gameMode || "endless") === "evo") {
      const res = feedDragonEvo(linesCleared, isCombo);
      runEvoLines += linesCleared;
      runEvoXp += res.xpGained;
      voxelDragon.wakeFromHouse(true);
      voxelDragon.eatFeed(rocketParticles);
      if (res.leveledUp) {
        sfx.perfect();
        haptic([25, 35, 45, 35, 60], save.haptics !== false);
        applyEvoDragonVisual();
        showComboBanner(`${res.info.icon} ${getLang() === "tr" ? res.info.nameTr : res.info.nameEn}!`);
      } else {
        updateEvoHUD();
      }
    } else if (!isGridEmpty(grid)) {
      voxelDragon.wakeFromHouse(true);
    }
    ev.lineClearRocket && setTimeout(() => ev.lineClearRocket(linesCleared, combo, score), 0);
  } else {
    combo = 0;
    score += placedCount * 10 * feverMult;
    haptic(10, save.haptics !== false);
    syncBoardBridges();
  }
  updateHUD();
  updateLevelHUD();
  if (checkLevelModeWin()) return;
  updateDangerState(clearN > 0);
  updateTrayPlaceability();
  hideSpaceOffer();
  // piggy bank progress
  fillPiggy(placedCount * 2);
  if(save.piggyFilled){
    const got = smashPiggy();
    if(got > 0){ toast(`🏺 +${fmtNum(got)} 🪙`); sfx.coin(); }
  }
  const pendingRefill = tray.every(p => !p); // new tray slides in — not game over
  if(!pendingRefill && !hasAnyMove(grid, tray)) triggerRescueOrGameOver();
  else if(!pendingRefill) checkSpaceOffer();
}

// ---------------- placement & single-last-move Undo snapshot ----------------
function snapshot(){
  return {
    grid: grid.map(r => r.slice()),
    tray: tray.map(p => p ? { cells: p.cells.map(c => c.slice()), color: p.color, rot: p.rot } : null),
    score,
    combo,
    runLinesCleared,
    runMoves,
    feverVal,
    feverTimer
  };
}
function restore(snap){
  grid = snap.grid.map(r => r.slice());
  tray = snap.tray.map(p => p ? { cells: p.cells.map(c => c.slice()), color: p.color, rot: p.rot } : null);
  score = snap.score;
  combo = snap.combo || 0;
  runLinesCleared = snap.runLinesCleared || 0;
  runMoves = snap.runMoves || 0;
  runStartTs = Date.now(); // resumed run: duration counts from resume (approx)
  feverVal = snap.feverVal || 0;
  feverTimer = snap.feverTimer || 0;
  updateFeverUI();
  clearBoardMeshes();
  for(let r = 0; r < SIZE; r++) for(let c = 0; c < SIZE; c++)
    if(grid[r][c] >= 0) addCellMesh(c, r, grid[r][c]);
  syncBoardBridges();
  rebuildTray();
  updateHUD();
}

function tryPlace(piece, ox, oy){
  if(!canPlace(grid, piece.cells, ox, oy)) return false;
  lastUndoSnap = snapshot();
  let n = 0;
  for(const [x, y] of piece.cells){
    const cx = ox + x, cy = oy + y;
    grid[cy][cx] = piece.color;
    cellPhase[cy][cx] = ((cx * 0.217 + cy * 0.139 + Math.random() * 0.12) % 1);
    addCellMesh(cx, cy, piece.color);
    startCellLanding(cx, cy);
    n++;
  }
  // Skin-specific placement sparkle + audio cue (0 extra draw calls!)
  {
    const skDef = getSkinDef(skinId);
    let sx = 0, sz = 0;
    for(const [x, y] of piece.cells){ sx += ox + x; sz += oy + y; }
    const cc = cellWorld(sx / n, sz / n, BOARD_Y + 0.05);
    lineBurst.spawnImpactEffects(cc.x, cc.y, cc.z, qualityProfile === "low", 0.65);
    if (skDef.id !== "classic" && qualityProfile !== "low") {
      const spHex = parseInt((skDef.placeSpark || "#ffffff").slice(1), 16);
      for (let k = 0; k < 4; k++) {
        atlasParticles.emitAdd(
          cc.x + (Math.random() - 0.5) * 0.45, cc.y + 0.14, cc.z + (Math.random() - 0.5) * 0.45,
          (Math.random() - 0.5) * 1.4, 1.1 + Math.random() * 1.0, (Math.random() - 0.5) * 1.4,
          TILE.STAR, spHex, 0xffffff, 0.28, 0.04, 0.9, 0, 0.34, -1.8, 1.0, 3.0, 0, 0, 9.5
        );
      }
    }
    const playFn = skDef.placeSfx && sfx[skDef.placeSfx];
    if (typeof playFn === "function") playFn(); else sfx.snap();
  }
  scheduleRunSnapshot(); // Deferred 450ms off the drop/explosion frame -> 0ms micro-stutter!
  runMoves++;
  return true;
}

// ---------------- Item 1: Mid-run persistence (board/tray/score survive process death) ----------------
let _runSnapTimer = null;
function scheduleRunSnapshot(){
  if (_runSnapTimer) clearTimeout(_runSnapTimer);
  _runSnapTimer = setTimeout(() => { _runSnapTimer = null; saveRunSnapshot(); }, 450);
}
function saveRunSnapshot(){
  if (state !== "playing") return;
  save.run = {
    snap: snapshot(),
    undoUsedThisRun, continueAdUsed, doubleCoinUsed,
    maxComboRun, runEvoXp, spaceOffersThisRun, ts: Date.now()
  };
  // Move boundary: apply any rental expiries (board theme / skins) between moves, never mid-animation
  syncBoardTheme(true);
  syncRentalSkinsAtMoveBoundary();
  persist();
}
let _runSnapT = -10;
function hasResumableRun(){
  const r = save && save.run;
  return !!(r && r.snap && Array.isArray(r.snap.grid) && Array.isArray(r.snap.tray));
}
function resumeRun(){
  const run = save.run;
  if (!hasResumableRun()) { toast(t("notReady")); return; }
  cancelRotate(true); hammerAim = false; fireAim = false; clawAim = false;
  hideBoosterRibbon(); hideSpaceOffer(); hidePerfectBanner(); hideAdOfferToast(); hideNoMovesBanner();
  flushReturningPad(); drag = null; dragGroup.visible = false; hideGhost();
  boardAPI.setMenuMode(false);
  rescueUsed = 0;
  state = "playing"; paused = false;
  ScreenMgr.closeAll(true);
  $("hud").style.display = "block";
  camMode = "game"; fitToScreen(0.01);
  skinId = getBlockSkin();
  applyBoardSkinMaterials();
  applyDragonColor(); applyEvoDragonVisual(); syncModeUI();
  undoUsedThisRun = run.undoUsedThisRun || 0;
  continueAdUsed = !!run.continueAdUsed;
  doubleCoinUsed = !!run.doubleCoinUsed;
  maxComboRun = run.maxComboRun || 0;
  runEvoXp = run.runEvoXp || 0;
  spaceOffersThisRun = run.spaceOffersThisRun || 0;
  lastUndoSnap = null;
  hammerBusy = false; trayBusy = false; rotateAnimating = false;
  resetIdleTimer(); wasInDanger = false;
  restore(run.snap); // grid + tray + score + combo + lines + fever + meshes + HUD
  updateDangerState(false);
  refreshBoosterStates();
  updateHUD();
  saveRunSnapshot(); // refresh snapshot timestamp
  sfx.select();
}

// ---------------- drag & drop ----------------
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
// Intersect directly at board surface height (BOARD_Y) -> ZERO 65°-tilt parallax offset!
const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -BOARD_Y);
const _dynPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hitPoint = new THREE.Vector3();

function setPointer(e){
  const rect = cachedCanvasRect && cachedCanvasRect.width ? cachedCanvasRect : renderer.domElement.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
}
function rayToBoard(){
  raycaster.setFromCamera(pointer, camera);
  return raycaster.ray.intersectPlane(dragPlane, hitPoint) ? hitPoint : null;
}
function rayToY(yVal){
  _dynPlane.constant = -yVal;
  raycaster.setFromCamera(pointer, camera);
  return raycaster.ray.intersectPlane(_dynPlane, hitPoint) ? hitPoint : null;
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

// ---- Strict Zero-Overlap Screen-Space Pad Hit-Testing ----
// Hard-clamped strictly between board bottom edge and booster dock top edge so
// tray blocks, board cells, and booster buttons NEVER steal touches from each other!
const _padV = new THREE.Vector3();
let boosterTopPx = 1e9;
let boardBottomPx = 0;
function computePadRects(){
  const { w, h } = getViewportSize();
  // Project front edge of the 8x8 board (bottom of row 7) so tray hitboxes never overlap row 7
  _padV.set(0, BOARD_Y, (SIZE * 0.5) * CELL + BOARD_Z + 0.12).project(camera);
  boardBottomPx = (-_padV.y * 0.5 + 0.5) * h;
  const maxY = Math.min(h, boosterTopPx);
  const rects = [];
  for (let i = 0; i < 3; i++) {
    const cx = PAD_LOCAL[i].x;
    const cy = BOARD_Y + 0.30;
    const cz = PAD_LOCAL[i].z + BOARD_Z;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const sx of [-0.76, 0.76]) for (const sy of [-0.36, 0.52]) for (const sz of [-0.68, 0.68]) {
      _padV.set(cx + sx, cy + sy, cz + sz).project(camera);
      const px = (_padV.x * 0.5 + 0.5) * w;
      const py = (-_padV.y * 0.5 + 0.5) * h;
      if (px < x0) x0 = px; if (px > x1) x1 = px;
      if (py < y0) y0 = py; if (py > y1) y1 = py;
    }
    x0 -= 10; x1 += 10;
    y0 = Math.max(boardBottomPx, y0 - 6);
    y1 = Math.min(maxY, y1 + 4);
    if (y1 < y0 + 24) y1 = Math.min(maxY, y0 + 24);
    rects.push({ x0, y0, x1, y1 });
  }
  return rects;
}
function pickPadScreen(cx, cy){
  const rects = computePadRects();
  // Strict vertical separation: NEVER pick a tray pad if finger is on the booster bar or on the 8x8 board!
  if (cy >= boosterTopPx || cy <= boardBottomPx) return -1;
  let best = -1, bestDx = Infinity;
  for (let i = 0; i < 3; i++) {
    if (!tray[i]) continue;
    const r = rects[i];
    if (cx >= r.x0 && cx <= r.x1 && cy >= r.y0 && cy <= r.y1) { drawPadDebug(rects); return i; }
    // Horizontal-only forgiveness between adjacent pads (never vertical bleed into boosters!)
    if (cy >= r.y0 && cy <= r.y1) {
      const dx = Math.max(r.x0 - cx, 0, cx - r.x1);
      if (dx < bestDx) { bestDx = dx; best = i; }
    }
  }
  drawPadDebug(rects);
  return bestDx <= 26 ? best : -1;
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

// Single InstancedMesh ghost preview with a 2x2 stud layout + crisp border/line-clear pre-highlight (ZERO allocations, ZERO z-fighting!)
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

// Fever board FX: ONE additive "comet" gliding along the frame perimeter (+1 draw call max).
// Corner gems glow via boardAPI.setFeverEnv (uniform/transform only, +0 draw calls).
const FEVER_COMET_H = boardAPI.outerW / 2 + 0.42;
const feverComet = new THREE.Mesh(
  new THREE.OctahedronGeometry(0.10, 0),
  new THREE.MeshBasicMaterial({
    color: 0xffc23d, transparent: true, opacity: 0, depthWrite: false,
    blending: THREE.AdditiveBlending
  })
);
feverComet.visible = false;
feverComet.renderOrder = 4;
scene.add(feverComet);
const _fvCometPos = new THREE.Vector3();
function feverCometPose(u){ // u in [0,4): perimeter of square frame, CCW from front-left corner
  const h = FEVER_COMET_H;
  const k = u % 4;
  if (k < 1)      _fvCometPos.set(-h + k * 2 * h, 0, -h);
  else if (k < 2) _fvCometPos.set( h, 0, -h + (k - 1) * 2 * h);
  else if (k < 3) _fvCometPos.set( h - (k - 2) * 2 * h, 0,  h);
  else            _fvCometPos.set(-h, 0,  h - (k - 3) * 2 * h);
  return _fvCometPos;
}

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

// Magnetic snap search: checks exact rounded cell first, then nearest valid slot within generous radius
const _snap = { ox: 0, oy: 0, ok: false }; // shared result — ZERO per-frame allocation during drag
function findMagneticSnap(piece, fx, fy){
  const ctr = pieceCenter(piece);
  const bx = fx - ctr.x, by = fy - ctr.y;
  const rx = Math.round(bx), ry = Math.round(by);
  if(canPlace(grid, piece.cells, rx, ry)){ _snap.ox = rx; _snap.oy = ry; _snap.ok = true; return _snap; }
  // Forgiving magnetic search so tight 1-cell gaps & corners ALWAYS lock effortlessly right under your finger!
  let bestD = 1.05, bx2 = rx, by2 = ry, found = false;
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
  lastUndoSnap = snapshot();
  const colIdx = grid[cy][cx];
  const colorHex = BLOCK_COLORS[colIdx % BLOCK_COLORS.length];
  const wp = cellWorld(cx, cy, BOARD_Y);
  hammerSquash.r = cy; hammerSquash.c = cx; hammerSquash.sxz = 1; hammerSquash.sy = 1;
  hammerSmash.trigger(
    wp.x, wp.y, wp.z, colorHex,
    () => {
      sfx.hammer();
      cameraShake(0.29); // ~100ms gentle shake
      lineBurst.spawnImpactEffects(wp.x, wp.y, wp.z, qualityProfile === "low");
      haptic(40, save.haptics !== false);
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
      updateTrayPlaceability();
      if(!hasAnyMove(grid, tray)) triggerRescueOrGameOver();
    },
    qualityProfile === "low"
  );
}

// Item 4: Single-Cell Slow & Readable 7-Phase Dragon Claw Attack (~3.0s, logic instant, input NEVER locked!)
function doClawAt(cx, cy){
  clawAim = false;
  hideBoosterRibbon();
  if (!useBooster("dragonClaw")) return;
  refreshBoosterStates();
  lastUndoSnap = snapshot();
  const colIdx = grid[cy][cx];
  if (colIdx < 0) return;
  const skDef = getSkinDef(skinId);
  const colorHex = BLOCK_COLORS[colIdx % BLOCK_COLORS.length];
  const burstHex = skDef.shardTint ? parseInt(skDef.shardTint.slice(1), 16) : colorHex;
  const wp = cellWorld(cx, cy, BOARD_Y - 0.10);

  // Brief target cell highlight pulse via ghostEdgeInst before dragon grabs
  if (!drag) {
    _bDummy.position.set(wp.x, BOARD_Y + CELL * 0.78, wp.z);
    _bDummy.rotation.set(0, 0, 0);
    _bDummy.scale.setScalar(1.06);
    _bDummy.updateMatrix();
    _bCol.setHex(0xFFE04A);
    ghostEdgeInst.setMatrixAt(0, _bDummy.matrix);
    ghostEdgeInst.setColorAt(0, _bCol);
    ghostEdgeInst.count = 1;
    ghostEdgeInst.instanceMatrix.needsUpdate = true;
    if (ghostEdgeInst.instanceColor) ghostEdgeInst.instanceColor.needsUpdate = true;
  }

  // INSTANT game logic: clear ONLY the single selected cell!
  grid[cy][cx] = -1;
  removeCellMesh(cx, cy);
  syncBoardBridges();
  updateTrayPlaceability();
  score += 40;
  updateHUD();

  const pieceGeo = getMergedPieceGeo([[0, 0]], skinId);
  const matSrc = blockMat(skinId, colIdx);
  sfx.pick();
  camZoomPulse = Math.max(camZoomPulse, 0.36);

  voxelDragon.clawAttack(
    wp.x, wp.y, wp.z, pieceGeo, colorHex, matSrc,
    { burst: lineBurst, smoke: rocketParticles },
    {
      onGrab(){
        if (!drag && lastGhostKey === "") ghostEdgeInst.count = 0;
        sfx.clawGrab();
        cameraShake(0.28);
        haptic(28, save.haptics !== false);
      },
      onLift(){
        sfx.clawLift();
        camZoomPulse = Math.max(camZoomPulse, 0.45);
      },
      onThrow(){
        sfx.clawThrow();
      },
      onExplode(ex, ey, ez){
        const styleIdx = pickClearStyle();
        const cfg = CLEAR_FX_LIST[styleIdx] || CLEAR_FX_LIST[0];
        triggerExplosionBurst(cfg.id, ex, ey, ez, burstHex, true, qualityProfile === "low", 10.5, atlasParticles, lineBurst, CELL);
        sfx.clawExplode(cfg.sfxId);
        cameraShake(0.36);
        haptic([20, 24, 34], save.haptics !== false);
        spawnScorePop(ex, ey + 0.25, ez, "+40");
      },
      onDone(){
        if (state === "playing" && !hasAnyMove(grid, tray)) triggerRescueOrGameOver();
      }
    },
    qualityProfile === "low"
  );
  markDirty();
}

function onPointerDown(e){
  // Self-heal stale pointerId if a prior touch ended outside the window
  if (e.isPrimary && !drag && activePointerId !== null) activePointerId = null;
  // Multi-touch: only the FIRST finger controls the game
  if (activePointerId !== null && e.pointerId !== activePointerId) return;
  // NEVER block grabbing rising tray blocks (trayBusy removed from grab gate!)
  if(state !== "playing" || paused || hammerBusy) {
    if (rotateState) console.log(`[ROTATE] pointerdown blocked: state=${state} paused=${paused} hammerBusy=${hammerBusy}`);
    return;
  }
  setPointer(e);
  activePointerId = e.pointerId;
  try { cv.setPointerCapture(e.pointerId); } catch (_) {}
  // Hammer targeting mode: tap filled block -> smash; tap empty off-board space -> cancel without spending charge!
  if(hammerAim){
    const p = rayToY(BOARD_Y + 0.28);
    if(p){
      const { x: fx, y: fy } = worldToCell(p.x, p.z);
      const rx = Math.round(fx), ry = Math.round(fy);
      const onBoard = fx >= -0.6 && fx <= SIZE - 0.4 && fy >= -0.6 && fy <= SIZE - 0.4;
      let hitX = -1, hitY = -1;
      if(rx >= 0 && ry >= 0 && rx < SIZE && ry < SIZE && grid[ry][rx] !== -1){
        hitX = rx; hitY = ry;
      } else if(onBoard) {
        let bestD = 0.92;
        for(let dy = -1; dy <= 1; dy++){
          for(let dx = -1; dx <= 1; dx++){
            const nx = rx + dx, ny = ry + dy;
            if(nx < 0 || ny < 0 || nx >= SIZE || ny >= SIZE || grid[ny][nx] === -1) continue;
            const d = Math.hypot(nx - fx, ny - fy);
            if(d < bestD){ bestD = d; hitX = nx; hitY = ny; }
          }
        }
      }
      if(hitX >= 0){
        activePointerId = null;
        hideBoosterRibbon();
        doHammerAt(hitX, hitY);
        return;
      }
      if(!onBoard){
        activePointerId = null;
        hammerAim = false;
        hideBoosterRibbon();
        refreshBoosterStates();
        return;
      }
    }
    sfx.invalid();
    toast(t("guide_hammer"));
    return;
  }
  // Item 3: Dragon Fire row-target mode — tap any board row -> melt that row; tap off-board -> cancel (no charge spent!)
  if(fireAim){
    const p = rayToY(BOARD_Y + 0.15);
    activePointerId = null;
    if(p){
      const { x: fx, y: fy } = worldToCell(p.x, p.z);
      const onBoard = fx >= -0.6 && fx <= SIZE - 0.4 && fy >= -0.6 && fy <= SIZE - 0.4;
      if(onBoard){
        const targetRow = Math.max(0, Math.min(SIZE - 1, Math.round(fy)));
        fireAim = false;
        hideBoosterRibbon();
        refreshBoosterStates();
        doFireRow(targetRow);
        return;
      }
    }
    fireAim = false;
    hideBoosterRibbon();
    refreshBoosterStates();
    return;
  }
  // Item 7: Dragon Claw target mode — tap filled block/cluster -> grab & fling; tap off-board -> cancel (no charge spent!)
  if(clawAim){
    const p = rayToY(BOARD_Y + 0.28);
    if(p){
      const { x: fx, y: fy } = worldToCell(p.x, p.z);
      const rx = Math.round(fx), ry = Math.round(fy);
      const onBoard = fx >= -0.6 && fx <= SIZE - 0.4 && fy >= -0.6 && fy <= SIZE - 0.4;
      let hitX = -1, hitY = -1;
      if(rx >= 0 && ry >= 0 && rx < SIZE && ry < SIZE && grid[ry][rx] !== -1){
        hitX = rx; hitY = ry;
      } else if(onBoard) {
        let bestD = 0.92;
        for(let dy = -1; dy <= 1; dy++){
          for(let dx = -1; dx <= 1; dx++){
            const nx = rx + dx, ny = ry + dy;
            if(nx < 0 || ny < 0 || nx >= SIZE || ny >= SIZE || grid[ny][nx] === -1) continue;
            const d = Math.hypot(nx - fx, ny - fy);
            if(d < bestD){ bestD = d; hitX = nx; hitY = ny; }
          }
        }
      }
      if(hitX >= 0){
        activePointerId = null;
        doClawAt(hitX, hitY);
        return;
      }
      if(!onBoard){
        activePointerId = null;
        clawAim = false;
        hideBoosterRibbon();
        refreshBoosterStates();
        return;
      }
    }
    sfx.invalid();
    toast(t("guide_dragonClaw"));
    return;
  }
  // Item 2: Rotate mode active — TAP (<10px & <300ms) rotates piece 90° CW (unlimited repeats); DRAG (>=10px) drags normally!
  if(rotateState){
    const padIdx = pickPadScreen(e.clientX, e.clientY);
    if(padIdx >= 0 && tray[padIdx]){
      rotateTouch = { pad: padIdx, x: e.clientX, y: e.clientY, t: performance.now(), pointerType: e.pointerType || "touch" };
      rotateState.timer = 10.0;
      return;
    }
    activePointerId = null;
    return;
  }
  // Normal play: pick pad by strict zero-overlap SCREEN-SPACE rect -> ZERO-LAG INSTANT GRAB on touch-down!
  const padIdx = pickPadScreen(e.clientX, e.clientY);
  if(padIdx >= 0 && tray[padIdx]){
    pendingDrag = null;
    startDrag(padIdx, e.clientX, e.clientY);
    return;
  }
}

function onPointerUp(e){
  if (e.pointerId !== undefined && activePointerId !== null && e.pointerId !== activePointerId) return;
  activePointerId = null;
  pendingDrag = null;
  try { if (e.pointerId !== undefined) cv.releasePointerCapture(e.pointerId); } catch (_) {}
  if (rotateTouch && rotateState && !drag) {
    const rt = rotateTouch;
    rotateTouch = null;
    const dist = Math.hypot(e.clientX - rt.x, e.clientY - rt.y);
    const dtMs = performance.now() - rt.t;
    const isTap = dist < 10 && dtMs < 300;
    if (isTap && rt.pad >= 0 && tray[rt.pad]) {
      console.log(`[ROTATE] tap ptr=${rt.pointerType} pad=${rt.pad} dist=${dist.toFixed(1)}px dt=${dtMs.toFixed(0)}ms -> ROTATE_CW`);
      rotateTrayPiece(rt.pad);
    } else {
      console.log(`[ROTATE] up ptr=${rt.pointerType} pad=${rt.pad} dist=${dist.toFixed(1)}px dt=${dtMs.toFixed(0)}ms -> NOOP`);
    }
    return;
  }
  rotateTouch = null;
  if(drag) endDrag();
}

const DRAG_FINGER_LIFT_Z = -CELL * 1.08; // Crisp 1-cell lift above fingertip: finger NEVER hides block & block stays right where you aim!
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
let cachedCanvasRect = renderer.domElement.getBoundingClientRect();
let dragRect = cachedCanvasRect;
window.addEventListener("resize", () => { cachedCanvasRect = renderer.domElement.getBoundingClientRect(); });
let dragFpsN = 0, dragFpsAcc = 0, dragFpsMax = 0; // ?debug drag frame-time stats
let dragJSAcc = 0, dragJSMax = 0, dragJSN = 0, dragRenAcc = 0, dragRenMax = 0, dragRenN = 0;

// Disabled mid-drag WebGL backbuffer reallocation — resizing canvas on every touch caused 150-300ms Mali-G51 stalls!
function effDpr(){ return dynDpr; }
function setDragDpr(){ /* no-op: keep stable constant DPR for 0ms drag start/drop! */ }

let returningPad = -1;
function flushReturningPad(){
  if (returningPad >= 0) {
    gsap.killTweensOf(dragGroup.position);
    gsap.killTweensOf(dragGroup.scale);
    if (trayObjs[returningPad]) trayObjs[returningPad].group.visible = true;
    dragGroup.visible = false;
    returningPad = -1;
  }
}
function returnDragToPad(i){
  returningPad = i;
  const padP = padWorld(i);
  const backFit = trayObjs[i]?.fit || 0.55;
  gsap.killTweensOf(dragGroup.position);
  gsap.killTweensOf(dragGroup.scale);
  const finish = () => {
    dragGroup.visible = false;
    if (trayObjs[i]) trayObjs[i].group.visible = true;
    if (returningPad === i) returningPad = -1;
    markDirty();
  };
  // Arc cleanly ABOVE the board & frame (NEVER dive underneath the board!) then settle smoothly into pad
  const tl = gsap.timeline({ onUpdate: markDirty, onComplete: finish });
  tl.to(dragGroup.position, { x: padP.x, z: padP.z, duration: 0.16, ease: "power2.out" }, 0);
  tl.to(dragGroup.position, { y: Math.max(1.22, dragGroup.position.y), duration: 0.07, ease: "power1.out" }, 0);
  tl.to(dragGroup.position, { y: padP.y, duration: 0.10, ease: "power2.in" }, 0.07);
  tl.to(dragGroup.scale, { x: backFit, y: backFit, z: backFit, duration: 0.16, ease: "power2.out" }, 0);
}

function startDrag(i, cx, cy){
  // Clean up any prior interrupted drag or in-flight return so NO block can ever vanish or stick under the board!
  if (drag) {
    const prevI = drag.i;
    drag = null; hideGhost();
    if (trayObjs[prevI]) trayObjs[prevI].group.visible = true;
  }
  flushReturningPad();
  resetIdleTimer();
  const piece = tray[i];
  if (!piece || !trayObjs[i]) return;
  // Instantly cancel any ongoing rise animation so player can snatch new blocks mid-air with 0ms wait!
  gsap.killTweensOf(trayObjs[i].group.position);
  gsap.killTweensOf(trayObjs[i].group.scale);
  trayObjs[i].rising = false;
  trayObjs[i].group.position.y = trayObjs[i].baseY;
  trayObjs[i].group.scale.setScalar(1);
  drag = { i, piece, group: dragGroup, valid: false, ox: 0, oy: 0, targetPos: _dragTarget, lastCK: -1, sox: 0, soy: 0, sok: false };
  trayObjs[i].group.visible = false;
  dragFpsN = 0; dragFpsAcc = 0; dragFpsMax = 0;
  dragJSAcc = 0; dragJSMax = 0; dragJSN = 0; dragRenAcc = 0; dragRenMax = 0; dragRenN = 0;
  dragMesh.geometry = getMergedPieceGeo(piece.cells, skinId);
  dragMesh.material = blockMat(skinId, piece.color);
  const { w, h } = dims(piece.cells);
  dragShadow.scale.set(Math.max(1.15, w * 0.96), 1, Math.max(1.15, h * 0.96));
  dragGroup.scale.setScalar(1.0); // Instant 0ms full board size!
  dragGroup.visible = true;
  // Use cached rect -> ZERO synchronous layout reflow on touch-down!
  dragRect = cachedCanvasRect;
  if (!dragRect || !dragRect.width) dragRect = cachedCanvasRect = renderer.domElement.getBoundingClientRect();
  dragClientX = cx; dragClientY = cy;
  if (padDebugEls) padDebugEls.forEach(el => el.style.display = "none");
  dragDirty = true;
  processDragInFrame();
  dragGroup.position.copy(_dragTarget); // 0ms instant lock to finger!
  markDirty();
  sfx.pick();
}

// pointermove ONLY records coordinates — ZERO raycast, ZERO math, ZERO allocations!
function onDragMove(e){
  if (e.pointerId !== undefined && activePointerId !== null && e.pointerId !== activePointerId) return;
  // Item 2: If Rotate mode is active and finger moves >= 10px, smoothly convert into drag WITHOUT breaking Rotate mode!
  if (!drag && rotateTouch && rotateState) {
    if (Math.hypot(e.clientX - rotateTouch.x, e.clientY - rotateTouch.y) < 10) return;
    const pad = rotateTouch.pad;
    rotateTouch = null;
    if (!tray[pad]) return;
    startDrag(pad, e.clientX, e.clientY);
    return;
  }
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

// Executed inside requestAnimationFrame: pure mathematical ray-plane intersection (NO mesh raycast, ZERO parallax!)
function processDragInFrame(){
  if(!drag || !dragDirty || !dragRect) return;
  dragDirty = false;
  pointer.x = ((dragClientX - dragRect.left) / dragRect.width) * 2 - 1;
  pointer.y = -((dragClientY - dragRect.top) / dragRect.height) * 2 + 1;
  const p = rayToBoard();
  if(!p){ hideGhost(); return; }
  const liftZ = p.z + DRAG_FINGER_LIFT_Z;
  const pc = worldToCell(p.x, liftZ);
  // Continuous exact magnetic snap (NO broken half-cell rounding!) — pure integer checks, 0 allocs!
  const snap = findMagneticSnap(drag.piece, pc.x, pc.y);
  const ox = snap.ox, oy = snap.oy, ok = snap.ok;
  drag.ox = ox; drag.oy = oy; drag.valid = ok;

  // 1:1 finger tracking right over the board surface (y=BOARD_Y+0.54 cleanly clears placed blocks with near-zero parallax!)
  let tx = p.x, tz = liftZ;
  if (ok) {
    // Gentle 28% magnetic feel toward the snapped cell center so placing in tight gaps feels effortless!
    const ctr = pieceCenter(drag.piece);
    const sx = (ox + ctr.x - (SIZE - 1) / 2) * CELL;
    const sz = (oy + ctr.y - (SIZE - 1) / 2) * CELL + BOARD_Z;
    tx = p.x * 0.72 + sx * 0.28;
    tz = liftZ * 0.72 + sz * 0.28;
  }
  _dragTarget.set(tx, BOARD_Y + 0.56, tz);
  dragGroup.position.copy(_dragTarget);
  dragShadow.position.y = -(dragGroup.position.y - (BOARD_Y - 0.10) + 0.02);
  showGhost(drag.piece.cells, ox, oy, ok);
}

function cancelDrag(){
  if(!drag) return;
  if(dragDirty) processDragInFrame();
  const { i } = drag;
  hideGhost();
  drag = null;
  dragDirty = false;
  sfx.invalid();
  returnDragToPad(i);
}

let moveCount = 0, movePerfFrames = 0, movePerfAcc = 0, movePerfMax = 0, movePerfActive = false;

function endDrag(){
  if(!drag) return;
  if(dragDirty) processDragInFrame();
  const { i, piece, valid, ox, oy } = drag;
  hideGhost();
  drag = null;
  dragDirty = false;
  if(valid && tryPlace(piece, ox, oy)){
    dragGroup.visible = false;
    tray[i] = null;
    clearTrayObj(i);
    // Item 2: Placing any piece on the board closes Rotate mode (rotated pieces stay rotated, charge already spent)
    if (rotateState) endRotateMode("placed");
    if (moveCount < 3) {
      moveCount++;
      movePerfActive = true; movePerfFrames = 0; movePerfAcc = 0; movePerfMax = 0;
    }
    afterPlacement(piece.cells.length);
    if(tray.every(p => !p)) setTimeout(() => refillTray([0, 1, 2]), 110);
  } else {
    sfx.invalid();
    returnDragToPad(i);
  }
}

// ---------------- Item 2 & 9: 6 Vivid Colored Toy-Brick Boosters (Hammer, Undo, Rotate, Refresh, DragonFire, DragonClaw) ----------------
const BOOSTER_NAMES = ["hammer", "undo", "rotate", "refresh", "dragonFire", "dragonClaw"];
const BOOSTER_ICONS = ["🔨", "↩️", "🔄", "✨", "🔥", "🐾"];
document.querySelectorAll("#boosterDock [data-boost-idx]").forEach(btn => {
  btn.addEventListener("pointerdown", e => {
    e.preventDefault();
    e.stopPropagation();
    btn.classList.add("pressed");
    handleBooster(Number(btn.dataset.boostIdx));
  });
  const clearP = () => btn.classList.remove("pressed");
  btn.addEventListener("pointerup", clearP);
  btn.addEventListener("pointercancel", clearP);
  btn.addEventListener("pointerleave", clearP);
});
function refreshBoosterStates(){
  BOOSTER_NAMES.forEach((n, i) => {
    const cnt = save.boosters[n] || 0;
    const hasCharge = cnt > 0;
    const badge = $("bb_" + i);
    if(badge){
      badge.textContent = hasCharge ? fmtNum(cnt) : "+";
      badge.classList.toggle("plus", !hasCharge);
    }
    const btn = document.querySelector(`#boosterDock [data-boost-idx="${i}"]`);
    if(btn){
      btn.classList.toggle("empty", !hasCharge);
      btn.classList.toggle("active-mode",
        (i === 0 && hammerAim) || (i === 2 && !!rotateState) || (i === 4 && fireAim) || (i === 5 && clawAim));
    }
  });
}
function boosterCount(i){ return save.boosters[BOOSTER_NAMES[i]] || 0; }

// ---------------- Item 3: Single-Line Active Booster Guidance Ribbon ONLY ----------------
const rotTagEls = [0, 1, 2].map(i => $("rotTag" + i));
const _rotTagV = new THREE.Vector3();
function updateRotTags(show){
  if (!show) {
    for (let i = 0; i < 3; i++) if (rotTagEls[i]) rotTagEls[i].classList.remove("show");
    return;
  }
  const { w, h } = getViewportSize();
  for (let i = 0; i < 3; i++) {
    const el = rotTagEls[i];
    if (!el) continue;
    const lockedOut = rotateState && rotateState.lockedSlot >= 0 && rotateState.lockedSlot !== i;
    if (!tray[i] || (drag && drag.i === i) || lockedOut) { el.classList.remove("show"); continue; }
    _rotTagV.set(PAD_LOCAL[i].x + 0.62, BOARD_Y + 0.56, PAD_LOCAL[i].z + BOARD_Z - 0.50).project(camera);
    const px = (_rotTagV.x * 0.5 + 0.5) * w;
    const py = (-_rotTagV.y * 0.5 + 0.5) * h;
    el.style.transform = `translate3d(${(px - 14).toFixed(1)}px,${(py - 14).toFixed(1)}px,0)`;
    el.classList.add("show");
  }
}

function showBoosterRibbon(name, extraSuffix = ""){
  const el = $("boosterRibbon"), txt = $("boosterRibbonTxt");
  if (!el || !txt) return;
  const activeMode = ["hammer", "rotate", "dragonFire", "dragonClaw"].includes(name);
  if (!activeMode) {
    hideBoosterRibbon();
    toast(t("guide_" + name) + extraSuffix, 1200);
    return;
  }
  txt.textContent = t("guide_" + name) + extraSuffix;
  el.classList.add("show");
}
function hideBoosterRibbon(){
  const el = $("boosterRibbon");
  if (el) el.classList.remove("show");
}

// ---------------- Item 10: Redesigned Empty-Booster Refill Modal (Icon Hero + Big Ad + 3 Pack Cards + Clear Dismiss!) ----------------
let refillTargetBooster = null;
const REFILL_PACK_KEYS = ["boost_small", "boost_medium", "boost_large"];
const REFILL_PACK_ICONS = ["⚡⚡", "⚡⚡⚡", "⚡⚡⚡⚡⚡"];
function renderRefillPacks(){
  const wrap = $("refillPacks");
  if (!wrap) return;
  wrap.innerHTML = "";
  REFILL_PACK_KEYS.forEach((key, i) => {
    const def = IAP_PRODUCTS[key];
    if (!def) return;
    const pSt = iap.getPriceState(key);
    const card = document.createElement("button");
    card.className = "refill-pack-card" + (def.badgeKey ? " best" : "");
    card.type = "button";
    card.disabled = !pSt.ready;
    const bCount = def.boosters ? Object.values(def.boosters)[0] : 0;
    card.innerHTML =
      (def.badgeKey ? `<span class="rp-badge">${t(def.badgeKey === "badgeBestValue" ? "badgeBestValue" : def.badgeKey)}</span>` : "") +
      `<span class="rp-ic">${REFILL_PACK_ICONS[i] || "⚡"}</span>` +
      `<span class="rp-name">${t("boost" + ["Small", "Med", "Large"][i] + "Name")}</span>` +
      `<span class="rp-desc">${t("boost" + ["Small", "Med", "Large"][i] + "Desc")}</span>` +
      `<span class="rp-price">${pSt.ready ? pSt.text : "..."}</span>`;
    card.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); card.classList.add("pressed"); });
    const clearP = () => card.classList.remove("pressed");
    card.addEventListener("pointerup", clearP);
    card.addEventListener("pointercancel", clearP);
    card.addEventListener("pointerleave", clearP);
    card.addEventListener("click", async e => {
      e.preventDefault(); e.stopPropagation();
      if (card.disabled || ScreenMgr.isLocked()) return;
      const target = refillTargetBooster;
      const ok = await iap.buy(key);
      if (ok) {
        ev.offerAccepted("booster_refill_" + (target || "pack"), "iap");
        closeRefillOffer(false);
        updateHUD();
        refreshBoosterStates();
        toast("✅ " + t("owned"));
      } else {
        toast(iap._lastError || t("notReady"));
      }
    });
    wrap.appendChild(card);
  });
}
function openRefillOffer(name){
  refillTargetBooster = name;
  const idx = BOOSTER_NAMES.indexOf(name);
  if ($("refillIcon")) $("refillIcon").textContent = BOOSTER_ICONS[idx] || "⚡";
  if ($("refillTitle")) $("refillTitle").textContent = t(name);
  if ($("refillOut")) $("refillOut").textContent = t("outOfCharges");
  const adSt = getBoosterAdState(name);
  const adReady = ads.isRewardedReady();
  const adGrant = ECONOMY.rewardedAds?.featureGrantCount ?? 1;
  const adBtn = $("btnRefillAd");
  if (adBtn) {
    if (!adSt.allowed) {
      adBtn.disabled = true;
      adBtn.textContent = adSt.reason === "global_cap"
        ? t("dailyLimitReached")
        : `${t("watchAd")}: +${adGrant} ${t(name)} (${adSt.used}/${adSt.limit})`;
    } else if (!adReady) {
      adBtn.disabled = true;
      const _st = ads.rewardedStatus();
      adBtn.textContent = _st === "loading" || _st === "showing"
        ? `⏳ ${t("loading")}: +${adGrant} ${t(name)}`
        : `${t("watchAd")}: +${adGrant} ${t(name)} · ${t("notReady")}`;
    } else {
      const left = Math.max(0, (adSt.limit || 0) - (adSt.used || 0));
      adBtn.disabled = false;
      adBtn.textContent = `▶ ${t("watchAd")}: +${adGrant} ${t(name)} (${left}/${adSt.limit})`;
    }
  }
  renderRefillPacks();
  if ($("refillDesc")) $("refillDesc").textContent = t("refillDesc");
  if ($("btnRefillNo")) $("btnRefillNo").textContent = t("notNow");
  ev.offerShown("booster_refill_" + name);
  ScreenMgr.open("refillOfferOverlay");
}

// Project all 6 3D console sockets onto the screen and park each HTML booster button inside its socket
const boostBtns = [...document.querySelectorAll("#boosterDock [data-boost-idx]")];
const _sockV = new THREE.Vector3();
function layoutBoosters(){
  const socks = boardAPI.sockets;
  if(!socks || !socks.length || !boostBtns.length) return;
  const { w, h } = getViewportSize();
  const size = Math.max(44, Math.min(w * 0.125, 52));
  let minTop = 1e9;
  for(let i = 0; i < 6 && i < boostBtns.length && i < socks.length; i++){
    const s = socks[i], b = boostBtns[i];
    _sockV.set(s.x, BOARD_Y + s.y, s.z + BOARD_Z).project(camera);
    if(_sockV.z > 1) continue;
    const x = (_sockV.x * 0.5 + 0.5) * w, y = (-_sockV.y * 0.5 + 0.5) * h;
    const topEdge = y - size * 0.5;
    if (topEdge < minTop) minTop = topEdge;
    const key = `${Math.round(x)},${Math.round(y)},${Math.round(size)}`;
    if(b._lk === key) continue;
    b._lk = key;
    b.style.left = x + "px";
    b.style.top = y + "px";
    b.style.width = size + "px";
    b.style.height = size + "px";
  }
  if (minTop < 1e8) boosterTopPx = minTop - 8;
}

async function handleBooster(i){
  const name = BOOSTER_NAMES[i];
  if(state !== "playing" || paused || drag) return;
  if(hammerBusy || trayBusy || rotateAnimating) return;
  activePointerId = null;
  pendingDrag = null;
  rotateTouch = null;
  // Re-tapping active targeting booster cancels cleanly without spending charge!
  if(name === "hammer" && hammerAim){ hammerAim = false; hideBoosterRibbon(); refreshBoosterStates(); return; }
  if(name === "dragonFire" && fireAim){ fireAim = false; hideBoosterRibbon(); refreshBoosterStates(); return; }
  if(name === "dragonClaw" && clawAim){ clawAim = false; hideBoosterRibbon(); refreshBoosterStates(); return; }
  if(name === "rotate" && rotateState){ endRotateMode("toggle_off"); return; }
  if(name === "rotate" && !tray.some(Boolean)){
    sfx.invalid();
    toast(t("guide_rotate"));
    return;
  }
  const cnt = boosterCount(i);
  if(cnt <= 0){
    openRefillOffer(name);
    return;
  }
  setTimeout(() => ev.boosterUsed(name, "inventory"), 0);
  switch(name){
    case "hammer":
      if (rotateState) endRotateMode("other_booster");
      fireAim = false; clawAim = false; hammerAim = true;
      sfx.select(); showBoosterRibbon("hammer");
      break;
    case "undo":
      if (rotateState) endRotateMode("other_booster");
      hammerAim = false; fireAim = false; clawAim = false;
      hideBoosterRibbon();
      doUndo();
      break;
    case "rotate":
      hammerAim = false; fireAim = false; clawAim = false;
      startRotateMode();
      break;
    case "refresh":
      if (rotateState) endRotateMode("other_booster");
      hammerAim = false; fireAim = false; clawAim = false;
      doRefresh(); showBoosterRibbon("refresh");
      break;
    case "dragonFire":
      if (rotateState) endRotateMode("other_booster");
      hammerAim = false; clawAim = false; fireAim = true;
      sfx.select(); showBoosterRibbon("dragonFire");
      break;
    case "dragonClaw":
      if (rotateState) endRotateMode("other_booster");
      hammerAim = false; fireAim = false; clawAim = true;
      sfx.select(); showBoosterRibbon("dragonClaw");
      break;
  }
  refreshBoosterStates();
}
function doUndo(){
  const maxUndo = ECONOMY.undoPerGame ?? 3; // -1 = unlimited, single economy.json setting
  if (maxUndo >= 0 && undoUsedThisRun >= maxUndo) {
    sfx.invalid();
    toast(t("undoLimit"));
    return;
  }
  if (!lastUndoSnap) {
    sfx.invalid();
    toast(t("undoNone"));
    return;
  }
  if (!useBooster("undo")) return;
  undoUsedThisRun++;
  const snap = lastUndoSnap;
  lastUndoSnap = null; // single last move only (no chaining!)
  cancelActiveClearFX();
  restore(snap);
  updateTrayPlaceability();
  updateDangerState(false);
  sfx.swap();
  showBoosterRibbon("undo");
}

// ---------------- Single-Block Rotate Mode ----------------
// Press Rotate -> pick ONE tray block -> that block locks as the target & spends 1 charge -> spin ONLY that block 90° CW as many times as needed!
// Other 2 blocks stay untouched; cancelling before tapping any block refunds/spends ZERO charge!
let rotateAnimating = false;
function startRotateMode(){
  if(!tray.some(Boolean)){ sfx.invalid(); return; }
  rotateState = { active: true, timer: 10.0, lockedSlot: -1, spent: false };
  rotateTouch = null;
  showBoosterRibbon("rotate", " (10s)");
  updateRotTags(true);
  refreshBoosterStates();
  sfx.select();
}

// Single unified function updating BOTH logic (tray[i].cells, rot, ctr) AND visual (geometry, centered scale, spin)
function rotateTrayPiece(i){
  if(!rotateState || rotateAnimating || !tray[i] || !trayObjs[i]) return;
  // Enforce SINGLE selected block per Rotate booster use!
  if (rotateState.lockedSlot >= 0 && rotateState.lockedSlot !== i) {
    sfx.invalid();
    return;
  }
  if (!rotateState.spent) {
    if (!useBooster("rotate")) { endRotateMode("empty"); return; }
    rotateState.spent = true;
    rotateState.lockedSlot = i;
    refreshBoosterStates();
    // Reset visual pulse immediately on the other 2 unselected slots!
    for (let k = 0; k < 3; k++) {
      if (k !== i && trayObjs[k]) {
        trayObjs[k].group.position.y = trayObjs[k].baseY;
        trayObjs[k].group.scale.setScalar(1);
        traySlotMats[k].emissiveIntensity = traySlotState[k].baseEmissiveInt;
      }
    }
    updateRotTags(true);
  }
  rotateAnimating = true;
  rotateState.timer = 10.0; // reset inactivity timer on every rotation of the locked block
  const obj = trayObjs[i];
  const prevRot = tray[i].rot || 0;
  const cells = rotateCells(tray[i].cells);
  const newRot = (prevRot + 1) % 4;
  // Update logic atomically with visual so drag/placement NEVER sees stale cells!
  tray[i] = { cells, color: tray[i].color, rot: newRot };
  obj.piece = tray[i];
  const { w, h } = dims(cells);
  const fit = Math.min(0.84, 1.56 / Math.max(w, h, 1.5));
  obj.fit = fit;
  const mesh = obj.inner.isMesh ? obj.inner : obj.inner.children[0];
  if (mesh && mesh.isMesh) mesh.geometry = getMergedPieceGeo(cells, skinId);
  obj.inner.scale.setScalar(fit);
  // Smooth 140ms CW snap-in visual spin (starts +90° and eases to 0 so orientation ALWAYS matches logic!)
  obj.inner.rotation.y = Math.PI / 2;
  sfx.swap();
  updateTrayPlaceability();
  gsap.to(obj.inner.rotation, {
    y: 0,
    duration: 0.14,
    ease: "back.out(1.6)",
    onUpdate: markDirty,
    onComplete: () => {
      obj.inner.rotation.y = 0;
      rotateAnimating = false;
      sfx.snap();
      markDirty();
    }
  });
}

function endRotateMode(reason = "done"){
  if(!rotateState) return;
  rotateAnimating = false;
  rotateState = null;
  rotateTouch = null;
  updateRotTags(false);
  hideBoosterRibbon();
  for (let k = 0; k < 3; k++) {
    if (trayObjs[k]) {
      trayObjs[k].group.scale.setScalar(1);
      trayObjs[k].group.position.y = trayObjs[k].baseY;
      trayObjs[k].group.rotation.y = 0;
    }
  }
  refreshBoosterStates();
  markDirty();
  console.log(`[ROTATE] mode OFF reason=${reason}`);
}
function cancelRotate(silent = false){
  endRotateMode(silent ? "silent" : "cancel");
}

function doRefresh(){
  if(!useBooster("refresh")) return;
  lastUndoSnap = snapshot();
  for(let i = 0; i < 3; i++){ tray[i] = null; clearTrayObj(i); }
  refillTray();
}
// Dragon Fire: Row-targeted (Item 3) or densest 3x3 fallback, using active dragon skin's unique elemental melt (Item 7)!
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
function doFireRow(targetRow = -1){
  let cells = [];
  if (targetRow >= 0 && targetRow < SIZE) {
    for (let c = 0; c < SIZE; c++) if (grid[targetRow][c] !== -1) cells.push({ x: c, y: targetRow });
    // If tapped row is empty, also grab adjacent rows so player NEVER wastes a charge!
    if (!cells.length) {
      for (const dr of [-1, 1, -2, 2]) {
        const rr = targetRow + dr;
        if (rr < 0 || rr >= SIZE) continue;
        for (let c = 0; c < SIZE; c++) if (grid[rr][c] !== -1) cells.push({ x: c, y: rr });
        if (cells.length) break;
      }
    }
  }
  if (!cells.length) cells = findDensest3x3();
  if(!cells.length){ sfx.invalid(); toast(t("guide_dragonFire")); return; }
  if(!useBooster("dragonFire")) return;
  refreshBoosterStates();
  lastUndoSnap = snapshot();
  hammerBusy = true;
  const activeSkin = getActiveSkin();
  sfx.breath(activeSkin);
  let mx = 0, mz = 0;
  const targetCells = [];
  for(const { x, y } of cells){
    const col = grid[y][x];
    if(col < 0) continue;
    const p = cellWorld(x, y, BOARD_Y + 0.04);
    mx += p.x; mz += p.z;
    targetCells.push({ x, y, wx: p.x, wy: p.y, wz: p.z, colorHex: BLOCK_COLORS[col % BLOCK_COLORS.length] });
  }
  if (!targetCells.length) { hammerBusy = false; return; }
  mx /= targetCells.length; mz /= targetCells.length;

  const breathTheme = getBreathTheme(getActiveSkin());
  voxelDragon.setBreathTheme(breathTheme);
  voxelDragon.flyToCenterAndBreathe(
    mx, BOARD_Y + 0.06, mz, rocketParticles,
    () => {
      cameraShake(0.85);
      const meltItems = [];
      for (const tc of targetCells) {
        if (grid[tc.y][tc.x] === -1) continue;
        grid[tc.y][tc.x] = -1;
        removeCellMesh(tc.x, tc.y);
        meltItems.push({ x: tc.wx, y: tc.wy, z: tc.wz, colorHex: tc.colorHex });
      }
      syncBoardBridges();
      updateTrayPlaceability();
      sfx.melt();
      dragonMelt.triggerMelt(meltItems, () => {
        score += meltItems.length * 25;
        updateHUD();
      }, qualityProfile === "low", breathTheme);
    },
    () => {
      hammerBusy = false;
      updateTrayPlaceability();
      if(!hasAnyMove(grid, tray)) triggerRescueOrGameOver();
    }
  );
  markDirty();
}
function doFire(){ doFireRow(-1); }

// Cinematic Dragon Fire Melt clearing bottom N filled rows (3 rows for Ad Continue, 5 rows for Purchase Continue!)
function meltBottomRowsWithDragon(rowCount, onFinished){
  const targetCells = [];
  let left = rowCount;
  for (let r = SIZE - 1; r >= 0 && left > 0; r--) {
    let any = false;
    for (let c = 0; c < SIZE; c++) {
      const col = grid[r][c];
      if (col !== -1) {
        any = true;
        const p = cellWorld(c, r, BOARD_Y - 0.10);
        targetCells.push({ x: c, y: r, wx: p.x, wy: p.y, wz: p.z, colorHex: BLOCK_COLORS[col % BLOCK_COLORS.length] });
      }
    }
    if (any) left--;
  }
  if (!targetCells.length) {
    if (onFinished) onFinished();
    return;
  }
  let mx = 0, mz = 0;
  for (const tc of targetCells) { mx += tc.wx; mz += tc.wz; }
  mx /= targetCells.length; mz /= targetCells.length;
  const breathTheme = getBreathTheme(getActiveSkin());
  voxelDragon.setBreathTheme(breathTheme);
  sfx.breath(getActiveSkin());
  voxelDragon.flyToCenterAndBreathe(
    mx, BOARD_Y + 0.06, mz, rocketParticles,
    () => {
      cameraShake(0.85);
      haptic([25, 30, 45], save.haptics !== false);
      const meltItems = [];
      for (const tc of targetCells) {
        if (grid[tc.y][tc.x] === -1) continue;
        grid[tc.y][tc.x] = -1;
        removeCellMesh(tc.x, tc.y);
        meltItems.push({ x: tc.wx, y: tc.wy, z: tc.wz, colorHex: tc.colorHex });
      }
      syncBoardBridges();
      updateTrayPlaceability();
      updateDangerState(true);
      sfx.melt();
      dragonMelt.triggerMelt(meltItems, () => {
        if (onFinished) onFinished();
      }, qualityProfile === "low", breathTheme);
    },
    () => {
      updateTrayPlaceability();
      markDirty();
    }
  );
  markDirty();
}

// Clear bottom N filled rows cleanly (used by Space-Tight ribbon)
function clearBottomRows(rowCount){
  meltBottomRowsWithDragon(rowCount);
}

// ---------------- Item 6a: Space-Tight Ethical Top Offer Ribbon ----------------
function hideSpaceOffer(){
  const el = $("spaceOfferRibbon");
  if (el) el.classList.remove("show");
}
function checkSpaceOffer(){
  const oc = ECONOMY.offers || { spaceTightFillRatio: 0.8, spaceTightMaxPerGame: 2, spaceTightCooldownMs: 90000 };
  if (state !== "playing" || paused) return;
  if (spaceOffersThisRun >= oc.spaceTightMaxPerGame) return;
  if (nowSecure() - lastSpaceOfferAt < oc.spaceTightCooldownMs) return;
  let filled = 0;
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (grid[r][c] !== -1) filled++;
  const fillRatio = filled / (SIZE * SIZE);
  const anyUnplaceable = tray.some(p => p && !anyFit(grid, p.cells));
  if (fillRatio < oc.spaceTightFillRatio || !anyUnplaceable) return;
  spaceOffersThisRun++;
  lastSpaceOfferAt = nowSecure();
  if ($("spaceOfferTitle")) $("spaceOfferTitle").textContent = "⚠️ " + t("spaceTight");
  if ($("btnSpaceDismiss")) $("btnSpaceDismiss").textContent = t("noThanks");
  const adBtn = $("btnSpaceAd");
  const adReady = ads.isRewardedReady();
  if (adBtn) {
    adBtn.disabled = !adReady;
    adBtn.textContent = adBtnLabel("spaceAd");
  }
  const pSt = iap.getPriceState("space_clear_pack");
  const buyBtn = $("btnSpaceBuy");
  if (buyBtn) {
    buyBtn.disabled = !pSt.ready;
    buyBtn.textContent = `💎 ${t("spaceBuy")} (${pSt.text})`;
  }
  const el = $("spaceOfferRibbon");
  if (el) el.classList.add("show");
  ev.offerShown("space_tight");
}

// ---------------- HUD / toast ----------------
let toastTimer = null;
function toast(msg, durationMs = 1800){
  const el = $("toast");
  el.classList.toggle("compact", durationMs <= 1200);
  el.textContent = msg;
  el.style.opacity = 1;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.style.opacity = 0, durationMs);
}
// ---------------- Static data-driven backdrop (themes.json + assets/backgrounds/<id>/*.webp) ----------------
// Replaces the old animated gradient/orb/star backdrop: ZERO CSS animations now —
// the only backdrop cost is one static layer composite + a 250ms crossfade on theme change.
initBgThemes();
let _appliedBoardThemeId = null;
let pendingBoardRevert = false;
let _appliedDragonSkin = null;
syncBoardTheme(); // Item 2: apply persisted board theme at boot (state==menu -> immediate)
let pendingBgRevert = false;
setInterval(() => {
  if (document.hidden) return; // Item 8: no DOM/badge work while backgrounded
  // Rental expiry: swap immediately outside gameplay; mid-game defer to next placement
  if(drag) return;
  if(state === "playing"){ if(!bgThemeStillValid()) pendingBgRevert = true; }
  else { tickBgTheme(); syncBoardTheme(); }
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
  $("scoreBig").textContent = fmtNum(score);
  $("scoreSub").textContent = `${t("best")} ${fmtNum(Math.max(best, score))}`;
  $("hudGoldVal").textContent = fmtNum(save.gold);
  $("menuGoldVal").textContent = fmtNum(save.gold);
  if ($("menuBest")) $("menuBest").textContent = `🏆 ${t("best")}: ${fmtNum(best)}`;
  if ($("dailyDot")) $("dailyDot").classList.toggle("show", hasAnyDailyNotification());
  questScoreRun(score); // daily quest: best single-run score today (cheap early-out)
  if (typeof dailyUI !== "undefined" && dailyUI) dailyUI.refreshAdFreeBadges();
  updateBgRentBadge();
}

// ---------------- Item 5: Instant <100ms Screen Stack Manager (GPU transform/opacity + will-change only during transition + [PERF] timing!) ----------------
const modalShieldEl = $("modalShield");
const transitionLog = [];
function logTransitionPerf(label, tStart){
  const domMs = performance.now() - tStart;
  requestAnimationFrame(() => {
    const paintMs = performance.now() - tStart;
    const rec = { label, domMs: +domMs.toFixed(1), paintMs: +paintMs.toFixed(1) };
    transitionLog.push(rec);
    if (transitionLog.length > 20) transitionLog.shift();
    console.log(`[PERF] transition ${label} dom=${rec.domMs}ms paint=${rec.paintMs}ms`);
  });
}
function markTransitioning(el){
  if (!el) return;
  el.classList.add("transitioning");
  clearTimeout(el._trTimer);
  el._trTimer = setTimeout(() => el.classList.remove("transitioning"), 170);
}
const ScreenMgr = {
  stack: [],
  lockUntil: 0,
  lastOpenAt: {},
  _shieldTimer: null,
  isLocked(){ return performance.now() < this.lockUntil; },
  lock(ms = 350){
    this.lockUntil = Math.max(this.lockUntil, performance.now() + ms);
    if (modalShieldEl) {
      modalShieldEl.classList.add("active");
      clearTimeout(this._shieldTimer);
      this._shieldTimer = setTimeout(() => modalShieldEl.classList.remove("active"), ms + 10);
    }
  },
  open(id, opts = {}){
    const clean = String(id).replace(/^#/, "");
    const now = performance.now();
    if (!opts.force && this.lastOpenAt[clean] && (now - this.lastOpenAt[clean]) < 400) {
      return false;
    }
    this.lastOpenAt[clean] = now;
    const el = $(clean);
    if (!el) return false;
    if (clean === "quitConfirmOverlay") this.close("pauseOverlay", { noLock: true });
    if (opts.replace) {
      const prev = this.stack.pop();
      if (prev && prev !== clean) $(prev)?.classList.remove("show");
    }
    if (!this.stack.includes(clean)) this.stack.push(clean);
    markTransitioning(el);
    el.classList.add("show");
    if (clean !== "menuOverlay") sfx.uiOpen();
    return true;
  },
  close(id, opts = {}){
    const clean = String(id).replace(/^#/, "");
    const el = $(clean);
    const wasOpen = !!(el && el.classList.contains("show"));
    if (el) {
      markTransitioning(el);
      el.classList.remove("show");
    }
    const idx = this.stack.lastIndexOf(clean);
    if (idx >= 0) this.stack.splice(idx, 1);
    if (!opts.noLock) {
      this.lock(350);
      if (wasOpen) sfx.uiClose();
    }
  },
  closeAll(noLock = false){
    if (preview && preview.isActive()) preview.stop();
    if (app) app.classList.remove("preview-top");
    document.querySelectorAll(".overlay").forEach(o => o.classList.remove("show"));
    this.stack.length = 0;
    if (!noLock) this.lock(350);
  },
  back(){
    if (this.isLocked()) return;
    if (this.stack.length > 0) {
      const top = this.stack[this.stack.length - 1];
      if (top === "skinPreviewOverlay") { closeSkinModal(); return; }
      if (top === "bgPreviewOverlay") { closeBgModal(); return; }
      if (top === "dailyOverlay") { if (dailyUI) dailyUI.close(); return; }
      if (top === "privacyOverlay") { this.close("privacyOverlay"); return; }
      if (top === "adPrefsOverlay") { this.close("adPrefsOverlay"); return; }
      if (top === "shopOverlay") { closeShop(); return; }
      if (top === "refillOfferOverlay") { closeRefillOffer(true); return; }
      if (top === "settingsOverlay") { this.close("settingsOverlay"); return; }
      if (top === "pauseOverlay") { paused = false; this.close("pauseOverlay"); return; }
      if (top === "quitConfirmOverlay") {
        this.close("quitConfirmOverlay");
        this.open("pauseOverlay", { force: true });
        return;
      }
      if (top === "menuOverlay" || top === "gameOverOverlay") return;
      this.close(top);
      return;
    }
    if (state === "playing") {
      paused = !paused;
      if (paused) this.open("pauseOverlay", { force: true });
      else this.close("pauseOverlay");
    }
  }
};
// Item 5: Instant tactile feedback on pointerdown + reliable zero-delay action on pointerup (anti-ghost-click!)
function safeClick(el, fn){
  if (!el) return;
  let downX = 0, downY = 0, armed = false;
  el.addEventListener("pointerdown", e => {
    if (el.disabled) return;
    armed = true;
    downX = e.clientX; downY = e.clientY;
    el.classList.add("pressed");
  });
  const disarm = () => { armed = false; el.classList.remove("pressed"); };
  el.addEventListener("pointercancel", disarm);
  el.addEventListener("pointerleave", disarm);
  el.addEventListener("pointerup", e => {
    const wasArmed = armed;
    disarm();
    if (!wasArmed || el.disabled) return;
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 18) return;
    e.preventDefault();
    e.stopPropagation();
    if (ScreenMgr.isLocked()) return;
    fn(e);
  });
  el.addEventListener("click", e => {
    // Keyboard / synthetic click fallback (when pointer events weren't fired)
    if (e.detail === 0 || e.pointerType === "") {
      e.preventDefault();
      e.stopPropagation();
      if (el.disabled || ScreenMgr.isLocked()) return;
      fn(e);
    }
  });
}
function showOverlay(id){ ScreenMgr.open(id, { force: true }); }
function hideOverlay(id){ ScreenMgr.close(id, { noLock: true }); }
function hideAllOverlays(){ ScreenMgr.closeAll(true); }

// Item 2: Pre-built Daily Rewards & Brick Prize Wheel Controller
const dailyUI = createDailyController({
  ScreenMgr,
  safeClick,
  toast,
  updateHUD,
  refreshBoosterStates,
  onRewardFX: () => { shopDirty = true; }
});

function showMenu(){
  const t0 = performance.now();
  const prevState = state;
  cancelRotate(true); hammerAim = false; fireAim = false; clawAim = false;
  hideBoosterRibbon(); hideSpaceOffer(); hidePerfectBanner(); hideAdOfferToast(); hideNoMovesBanner();
  state = "menu"; paused = false;
  voxelDragon.setSad(false);
  boardAPI.setMenuMode(true);
  for (let i = 0; i < 3; i++) clearTrayObj(i);
  updateDangerState(false);
  ScreenMgr.closeAll(true);
  ScreenMgr.open("menuOverlay", { force: true });
  $("hud").style.display = "none";
  camMode = "menu";
  fitToScreen(0.01);
  applyDragonColor();
  applyEvoDragonVisual();
  syncModeUI();
  updateHUD();
  refreshBoosterStates();
  dailyUI.refreshAdFreeBadges();
  syncHomeActions();
  if (prevState === "playing") logTransitionPerf("game->menu", t0);
}

function syncHomeActions(){
  const canContinue = hasResumableRun();
  const contBtn = $("btnContinueRun");
  const playBtn = $("btnPlay");
  if (contBtn) {
    contBtn.style.display = canContinue ? "" : "none";
    contBtn.textContent = "▶ " + t("resume");
    contBtn.classList.toggle("brick-green", canContinue);
    contBtn.classList.toggle("brick-blue", !canContinue);
  }
  if (playBtn) {
    playBtn.textContent = "▶ " + t(canContinue ? "newGame" : "play");
    playBtn.classList.toggle("btn-play-giant", !canContinue);
    playBtn.classList.toggle("btn-play-secondary", canContinue);
    playBtn.classList.toggle("brick-blue", canContinue);
    playBtn.classList.toggle("brick-green", !canContinue);
  }
}

function updateIapPriceButton(button, productKey){
  if (!button || !productKey) return;
  const price = iap.getPriceState(productKey);
  button.disabled = !price.ready;
  button.textContent = price.ready ? t("buyForeverBtn", { price: price.text }) : "...";
}

function refreshIapPriceUI(){
  shopDirty = true;
  if ($("shopOverlay")?.classList.contains("show")) renderShop();
  if ($("refillOfferOverlay")?.classList.contains("show")) renderRefillPacks();
  if ($("spaceOfferRibbon")?.classList.contains("show")) {
    const price = iap.getPriceState("space_clear_pack");
    const button = $("btnSpaceBuy");
    if (button) {
      button.disabled = !price.ready;
      button.textContent = `💎 ${t("spaceBuy")} (${price.text})`;
    }
  }
  if (state === "over") {
    const price = iap.getPriceState("continue_pack");
    const button = $("btnGoContinueBuy");
    if (button) {
      button.disabled = !price.ready;
      button.textContent = price.ready ? `💎 ${price.text}` : "...";
    }
    const starterPrice = iap.getPriceState("starter");
    if ($("goPackStrip")?.style.display !== "none" && $("goPackPrice")) {
      $("goPackPrice").textContent = starterPrice.ready ? starterPrice.text : "...";
    }
  }
  if ($("bgPreviewOverlay")?.classList.contains("show") && bgPreviewId) {
    const theme = getBgTheme(bgPreviewId);
    const key = theme?.iapProductId
      ? Object.keys(IAP_PRODUCTS).find(id => IAP_PRODUCTS[id].sku === theme.iapProductId)
      : null;
    updateIapPriceButton($("btnBgBuy"), key);
  }
  if ($("skinPreviewOverlay")?.classList.contains("show") && previewId) {
    const key = previewKind === "dragon"
      ? "skin_unlock"
      : previewKind === "board"
        ? boardThemeIapKey(BOARD_DEFS.find(board => board.id === previewId) || {})
        : "block_skin_unlock";
    updateIapPriceButton($(previewKind === "block" ? "btnBsBuy" : "btnSkinBuy"), key);
  }
}

let rescueUsed = 0;

// Heavy native init (UMP consent + MobileAds + Play Billing) is deferred until the player's
// first game actually starts — firing it at boot caused a visible mid-gameplay hitch on first
// entry. A 5s fallback covers menu-only sessions (daily wheel etc.).
let _heavyInitFired = false;
function scheduleHeavyNativeInit(){
  if (_heavyInitFired) return;
  _heavyInitFired = true;
  setTimeout(() => {
    try{ ads.init().catch(()=>{}); }catch(_){}
    try{ iap.init().then(() => { refreshIapPriceUI(); iap.restore().catch(()=>{}); }).catch(()=>{}); }catch(_){}
  }, 0);
}

function startGame(){
  scheduleHeavyNativeInit(); // first real gameplay frame settles, THEN native SDKs spin up
  if (isDragonFestivalDay()) toast(`🔥 ${t("festivalToast")}`); // weekend 2x gold hook
  cancelRotate(true); hammerAim = false; fireAim = false; clawAim = false;
  hideBoosterRibbon(); hideSpaceOffer(); hidePerfectBanner(); hideAdOfferToast(); hideNoMovesBanner();
  flushReturningPad(); drag = null; dragGroup.visible = false; hideGhost();
  boardAPI.setMenuMode(false);
  rescueUsed = 0;
  runLinesCleared = 0;
  runMoves = 0;
  runStartTs = Date.now();
  runCoinsEarned = 0;
  maxComboRun = 0;
  continueAdUsed = false;
  doubleCoinUsed = false;
  spaceOffersThisRun = 0;
  lastSpaceOfferAt = 0;
  lastRunWasBest = false;
  undoUsedThisRun = 0;
  lastUndoSnap = null;
  save.run = null; // fresh run — drop any stale resumable snapshot
  resetFirst5sMonitor();
  resetIdleTimer();
  wasInDanger = false;
  runEvoLines = 0; runEvoXp = 0;
  // Evolution Mode ALWAYS starts fresh as a Dragon Egg (stage 0) and evolves live during the run!
  if ((save.gameMode || "endless") === "evo") resetRunEvo();
  hideAdOfferToast();
  adToastTimer = (ECONOMY.toastOffer?.firstDelaySec || 120);
  applyDragonColor();
  skinId = getBlockSkin();
  applyBoardSkinMaterials();
  state = "playing"; paused = false;
  levelClearShown = false;
  voxelDragon.setSad(false);
  score = 0; combo = 0;
  resetFever();
  hammerBusy = false; trayBusy = false; rotateAnimating = false;
  grid = emptyGrid();
  clearBoardMeshes();
  const generous = isGenerousRun();
  tray = makeSmartTray(grid, 0, true, generous, 0);
  for(let i = 0; i < 3; i++) clearTrayObj(i);
  rebuildTray();
  ScreenMgr.closeAll(true);
  $("hud").style.display = "block";
  applyEvoDragonVisual();
  syncDragonHouseVisuals();
  updateLevelHUD();
  updateDangerState(false);
  updateHUD();
  refreshBoosterStates();
  camMode = "game";
  fitToScreen(0.01);
  // Item 2: Dragon exits cleanly from its open-arch house when a new game starts!
  if ((save.gameMode || "endless") !== "evo" || (ensureEvo().stage > 0)) {
    voxelDragon.startFromHouse();
  }
  ev.gameStart && setTimeout(() => ev.gameStart(save.gameMode || "endless"), 0);
  if ((save.gameMode || "endless") === "levels") ev.levelStart && ev.levelStart(save.levelModeLevel || 1);
  analytics.breadcrumb && analytics.breadcrumb("game_start mode=" + (save.gameMode || "endless"));
  if (typeof location !== "undefined" && location.search.includes("playable=1")) {
    const pb = $("playableBanner");
    if (pb) {
      pb.style.display = "block";
      const hint = findBestHintMove(grid, tray);
      if (hint) pb.textContent = `🚀 DEMO — SLOT #${hint.i + 1}`;
    }
  }
}

// Dramatic No-Moves Sequence (~1.55s): red vignette + "NO MOVES LEFT!" banner + tray shake + dragon reaction -> Game Over!
let noMovesTimer = null;
function hideNoMovesBanner(){
  clearTimeout(noMovesTimer);
  noMovesTimer = null;
  $("noMovesBanner")?.classList.remove("show");
  $("dangerVignette")?.classList.remove("critical");
}
function triggerRescueOrGameOver(){
  if (state !== "playing") return;
  state = "dying";
  cancelRotate(true); hammerAim = false; fireAim = false; clawAim = false;
  hideBoosterRibbon(); hideSpaceOffer(); hidePerfectBanner(); hideAdOfferToast(); hideNoMovesBanner();
  if (drag) cancelDrag();
  if ($("nmTitle")) $("nmTitle").textContent = t("noMovesTitle");
  if ($("nmSub")) $("nmSub").textContent = t("noMovesSub");
  $("dangerVignette")?.classList.add("critical");
  $("noMovesBanner")?.classList.add("show");
  sfx.noMoves();
  cameraShake(0.55);
  haptic([40, 55, 75], save.haptics !== false);
  voxelDragon.triggerAngry(rocketParticles);
  // Shake remaining unplaceable tray pieces so the player IMMEDIATELY sees why no piece fits!
  for (let i = 0; i < 3; i++) {
    const o = trayObjs[i];
    if (o && o.group && o.group.visible) {
      const bx = o.group.position.x;
      gsap.timeline({ onUpdate: markDirty })
        .to(o.group.position, { x: bx - 0.14, duration: 0.07 })
        .to(o.group.position, { x: bx + 0.14, duration: 0.07 })
        .to(o.group.position, { x: bx - 0.10, duration: 0.07 })
        .to(o.group.position, { x: bx + 0.10, duration: 0.07 })
        .to(o.group.position, { x: bx, duration: 0.08 });
    }
  }
  markDirty();
  clearTimeout(noMovesTimer);
  noMovesTimer = setTimeout(() => {
    hideNoMovesBanner();
    gameOver(true);
  }, 1550);
}

// Guarantees the player is genuinely back inside the visible game WebView (after closing an ad)
// plus 2 rendered frames + a brief settle beat BEFORE starting the dragon fire melt animation!
function waitForGameVisible(settleMs = 240){
  return new Promise(resolve => {
    const finish = () => {
      requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, settleMs)));
    };
    if (typeof document === "undefined" || (!document.hidden && document.visibilityState === "visible")) {
      finish();
      return;
    }
    let done = false;
    const onBack = () => {
      if (done || document.hidden) return;
      done = true;
      document.removeEventListener("visibilitychange", onBack);
      window.removeEventListener("focus", onBack);
      finish();
    };
    document.addEventListener("visibilitychange", onBack);
    window.addEventListener("focus", onBack);
    setTimeout(() => { if (!done) { done = true; document.removeEventListener("visibilitychange", onBack); window.removeEventListener("focus", onBack); finish(); } }, 3500);
  });
}

async function resumeFromContinue(rowsToClear, grantBoosters, afterAd = false){
  hideNoMovesBanner();
  ScreenMgr.close("gameOverOverlay");
  state = "playing";
  paused = false;
  voxelDragon.setSad(false);
  if (grantBoosters) {
    addBooster("hammer", 1);
    addBooster("rotate", 1);
    refreshBoosterStates();
  }
  for (let i = 0; i < 3; i++) { tray[i] = null; clearTrayObj(i); }
  // Wait until ad overlay is 100% gone and board is visibly rendered so the player sees the entire dragon fire animation!
  if (afterAd) await waitForGameVisible(260);
  if (state !== "playing") return;
  // Dragon swoops over the board and visibly MELTS 3 rows (Ad) or 5 rows (Purchase), then deals fresh fitting pieces!
  meltBottomRowsWithDragon(rowsToClear, () => {
    if (state === "playing") refillTray([0, 1, 2], true);
  });
  sfx.coin();
  toast(`🔥 ${t("resume")}!`);
}

// Wire Item 3/6c Refill Offer Modal, Item 6a Space-Tight Offer Ribbon, Item 6b Game-Over buttons
function closeRefillOffer(declined = false){
  if (declined && refillTargetBooster) ev.offerDeclined("booster_refill_" + refillTargetBooster);
  refillTargetBooster = null;
  ScreenMgr.close("refillOfferOverlay");
}
safeClick($("btnRefillNo"), () => closeRefillOffer(true));
safeClick($("btnRefillAd"), async () => {
  const target = refillTargetBooster;
  if (!target) return;
  const adSt = getBoosterAdState(target);
  if (!adSt.allowed) { toast(adSt.reason === "clock" ? t("clockError") : t("dailyLimitReached")); return; }
  if (ads.rewardedStatus()==="showing") { toast(t("loading")); return; }
  const ok = await ads.showRewarded("booster_refill_" + target);
  if (ok) {
    const g = addFeatureViaAd(target);
    ev.offerAccepted("booster_refill_" + target, "ad");
    if (g.ok) {
      closeRefillOffer(false);
      refreshBoosterStates();
      toast(`✅ +${g.granted} ${t(target)}`);
    } else {
      toast(g.reason === "feature_cap" ? t("dailyLimitReached") : t("notReady"));
    }
  } else {
    toast(t("notReady"));
  }
});
safeClick($("btnRefillX"), () => closeRefillOffer(true));
// Item 10: Tapping the dimmed backdrop outside the panel dismisses the refill modal
(() => {
  const ov = $("refillOfferOverlay");
  if (ov) ov.addEventListener("pointerdown", e => {
    if (e.target === ov) closeRefillOffer(true);
  });
})();

// Item 8: Optional non-blocking x2 Rewarded Ad button inside Perfect Clear banner
safeClick($("btnPerfectClose"), () => hidePerfectBanner());
safeClick($("btnPerfectX2"), async () => {
  if (perfectFX.x2Claimed) return;
  if (ads.rewardedStatus()==="showing") { toast(t("loading")); return; }
  const ok = await ads.showRewarded("perfect_clear_x2");
  if (ok) {
    perfectFX.x2Claimed = true;
    score += perfectFX.bonusScore;
    addGold(perfectFX.bonusGold);
    updateHUD();
    sfx.coin();
    toast(`✨ +${fmtNum(perfectFX.bonusScore)} · +${fmtNum(perfectFX.bonusGold)} 🪙`);
    hidePerfectBanner();
  } else {
    toast(t("notReady"));
  }
});

// Item 6a: Space-Tight Top Ribbon buttons
safeClick($("btnSpaceDismiss"), () => {
  hideSpaceOffer();
  ev.offerDeclined("space_tight");
});
safeClick($("btnSpaceAd"), async () => {
  if (ads.rewardedStatus()==="showing") { toast(t("loading")); return; }
  const ok = await ads.showRewarded("space_tight_2rows");
  if (ok) {
    hideSpaceOffer();
    ev.offerAccepted("space_tight", "ad");
    await waitForGameVisible(240);
    if (state === "playing") {
      meltBottomRowsWithDragon(2, null);
      toast("🔥 " + t("adReward"));
    }
  } else {
    toast(t("notReady"));
  }
});
safeClick($("btnSpaceBuy"), async () => {
  const ok = await iap.buy("space_clear_pack");
  if (ok) {
    hideSpaceOffer();
    ev.offerAccepted("space_tight", "iap");
    clearBottomRows(4);
    refreshBoosterStates();
    updateHUD();
    voxelDragon.celebrate();
    toast("💎 " + t("owned"));
  } else {
    toast(iap._lastError || t("notReady"));
  }
});

// Single Game-Over Continue & x2 Coin buttons
safeClick($("btnGoContinueAd"), async () => {
  if (continueAdUsed) return;
  if (ads.rewardedStatus()==="showing") { toast(t("loading")); return; }
  const ok = await ads.showRewarded("gameover_continue");
  if (ok) {
    continueAdUsed = true;
    ev.offerAccepted("gameover_continue", "ad");
    resumeFromContinue(3, false, true);
  } else {
    toast(t("notReady"));
  }
});
// Direct Play Billing Continue Rescue: Dragon melts 5 FULL rows (much more space than Ad!) + Hammer & Rotate!
safeClick($("btnGoContinueBuy"), async () => {
  const ok = await iap.buy("continue_pack");
  if (ok) {
    ev.offerAccepted("gameover_continue_pack", "iap");
    resumeFromContinue(5, true, false);
  } else {
    toast(iap._lastError || t("notReady"));
  }
});
// İkincil teklif şeridi: tek dokunuşla mağazada başlangıç paketini öne çıkarır
safeClick($("goPackStrip"), () => {
  sfx.select();
  openShop("boosters");
  const sc = $("starterShopCard");
  if (sc) { sc.style.display = ""; sc.scrollIntoView({ block: "center", behavior: "smooth" }); sc.classList.add("attention"); setTimeout(() => sc.classList.remove("attention"), 1600); }
});
safeClick($("btnGoDoubleCoins"), async () => {
  if (doubleCoinUsed) return;
  if (ads.rewardedStatus()==="showing") { toast(t("loading")); return; }
  const bonus = Math.max(25, runCoinsEarned);
  const ok = await ads.showRewarded("gameover_double_coins");
  if (ok) {
    doubleCoinUsed = true;
    addGold(bonus);
    ev.offerAccepted("gameover_x2_coins", "ad");
    updateHUD();
    const btn = $("btnGoDoubleCoins");
    if (btn) { btn.disabled = true; btn.textContent = `✔ +${fmtNum(bonus)} 🪙`; }
    sfx.coin();
    toast(`🪙 +${fmtNum(bonus)}`);
  } else {
    toast(t("notReady"));
  }
});

// ---------------- Item 1b & 1c: Real Scrollable Privacy Policy Modal & Google UMP Ad Preferences Modal ----------------
function openPrivacyModal(){
  if ($("priv_title")) $("priv_title").textContent = t("privacyTitle");
  if ($("priv_h1")) $("priv_h1").textContent = t("privacyDataTitle");
  if ($("priv_p1")) $("priv_p1").textContent = t("privacyDataBody");
  if ($("priv_h2")) $("priv_h2").textContent = t("privacyThirdTitle");
  if ($("priv_p2")) $("priv_p2").textContent = t("privacyThirdBody");
  if ($("priv_h3")) $("priv_h3").textContent = t("privacyDeleteTitle");
  if ($("priv_p3")) $("priv_p3").textContent = t("privacyDeleteBody");
  if ($("priv_email")) $("priv_email").textContent = GAME_CONFIG.privacyContactEmail || "";
  const bBtn = $("btnPrivacyBrowser");
  if (bBtn) {
    const hasUrl = !!(GAME_CONFIG.PRIVACY_POLICY_URL && GAME_CONFIG.PRIVACY_POLICY_URL.trim());
    bBtn.style.display = hasUrl ? "" : "none";
    bBtn.textContent = "🌐 " + t("openInBrowser");
  }
  if ($("btnPrivacyOk")) $("btnPrivacyOk").textContent = t("close");
  ScreenMgr.open("privacyOverlay");
}
safeClick($("btnPrivacyPolicy"), () => { sfx.select(); openPrivacyModal(); });
safeClick($("btnPrivacyClose"), () => ScreenMgr.close("privacyOverlay"));
safeClick($("btnPrivacyOk"), () => ScreenMgr.close("privacyOverlay"));
safeClick($("btnPrivacyBrowser"), () => {
  const url = GAME_CONFIG.PRIVACY_POLICY_URL;
  if (url) window.open(url, "_blank", "noopener");
});

function populateAdPrefsModal(statusMsg = ""){
  if ($("adp_title")) $("adp_title").textContent = t("adPrefsTitle");
  if ($("adp_body")) $("adp_body").textContent = t("adPrefsBody");
  if ($("adp_status")) $("adp_status").textContent = statusMsg;
  if ($("btnAdPrefsRetry")) $("btnAdPrefsRetry").textContent = "⚙️ " + t("adPrefsRetry");
  if ($("btnAdPrefsOk")) $("btnAdPrefsOk").textContent = t("close");
}
async function openAdPrefsFlow(){
  const res = await ads.openPrivacyOptions();
  console.log(`[UMP] openPrivacyOptions -> mode=${res.mode} ok=${res.ok} reason=${res.reason}`);
  if (res.ok) {
    toast("✅ " + t("adPrefsTitle"));
    return;
  }
  populateAdPrefsModal(t("adPrefsUmpMissing"));
  ScreenMgr.open("adPrefsOverlay");
}
safeClick($("btnAdPrefs"), () => { sfx.select(); openAdPrefsFlow(); });
safeClick($("btnAdPrefsClose"), () => ScreenMgr.close("adPrefsOverlay"));
safeClick($("btnAdPrefsOk"), () => ScreenMgr.close("adPrefsOverlay"));
safeClick($("btnAdPrefsRetry"), async () => {
  const res = await ads.openPrivacyOptions();
  console.log(`[UMP] retry -> mode=${res.mode} ok=${res.ok} reason=${res.reason}`);
  if (res.ok) {
    ScreenMgr.close("adPrefsOverlay");
    toast("✅ " + t("adPrefsTitle"));
  } else {
    populateAdPrefsModal(t("adPrefsUmpMissing"));
  }
});

// Android Hardware Back Button handler routed cleanly through ScreenMgr
window.__onAndroidBack = () => ScreenMgr.back();

function gameOver(wasNoMoves = false){
  if (_runSnapTimer) { clearTimeout(_runSnapTimer); _runSnapTimer = null; }
  state = "over";
  save.run = null; // run finished — nothing left to resume
  maybeAskNotificationPermission(); // re-ask notif permission (max once / 3 days) right at the comeback moment
  cancelRotate(true); hammerAim = false; fireAim = false; clawAim = false;
  hideBoosterRibbon(); hideSpaceOffer(); hidePerfectBanner(); hideAdOfferToast(); hideNoMovesBanner();
  clearRentedSkin();
  clearRentedBlockSkin();
  skinId = getBlockSkin();
  applyBoardSkinMaterials();
  updateDangerState(false);
  sfx.lose();
  let filled = 0;
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (grid[r][c] !== -1) filled++;
  ev.sessionQuitDifficulty(score, filled / (SIZE * SIZE), runLinesCleared);
  save.gamesPlayed = (save.gamesPlayed || 0) + 1;
  ads.markLevelPlayed();
  // Endless/Evo Mode: count only true no-moves board-full deaths so interstitial shows every 2nd death (never annoying!)
  const modeNow = save.gameMode || "endless";
  if (wasNoMoves && modeNow !== "levels") ads.markEndlessDeath();
  const isFirstGame = save.gamesPlayed === 1 && score > 0;
  const isBest = score > best || isFirstGame;
  lastRunWasBest = isBest;
  if(score > best){ best = score; save.bestScore = best; }
  // Item 4: Slow, balanced run gold (~20-60 per game, optional x2 via rewarded ad!)
  runCoinsEarned = calcRunGold(score, runLinesCleared, maxComboRun);
  if (runCoinsEarned > 0) addGold(runCoinsEarned);
  if ($("goAdTitle")) $("goAdTitle").textContent = t("goContinueTitle");
  if ($("goAdSub")) $("goAdSub").textContent = t("continueAdMeltSub");
  const adReady = ads.isRewardedReady();
  const cAd = $("btnGoContinueAd");
  const adCard = $("goOfferContinueAd");
  if (adCard) adCard.style.display = continueAdUsed ? "none" : "";
  if (cAd) {
    cAd.disabled = !adReady;
    cAd.textContent = adBtnLabel();
  }
  // Offer 2: Direct IAP Super Rescue — Dragon melts 5 rows + boosters!
  const cBuy = $("btnGoContinueBuy");
  const buyCard = $("goOfferContinueBuy");
  const cpSt = iap.getPriceState("continue_pack");
  if ($("goBuyTitle")) $("goBuyTitle").textContent = t("continueBuyTitle");
  if ($("goBuySub")) $("goBuySub").textContent = t("continueBuySub");
  if (buyCard) buyCard.style.display = "";
  if (cBuy) {
    cBuy.disabled = !cpSt.ready;
    cBuy.textContent = cpSt.ready ? `💎 ${cpSt.text}` : "...";
  }
  // İkincil teklif şeridi: sadece başlangıç paketi alınmamışsa VE son 3 oyunda gösterilmediyse
  const strip = $("goPackStrip");
  if (strip) {
    const lastShown = save.goPackShownGame ?? -999;
    const showPack = !save.starterBought && (save.gamesPlayed - lastShown) >= 3;
    strip.style.display = showPack ? "" : "none";
    if (showPack) {
      save.goPackShownGame = save.gamesPlayed;
      const pst = iap.getPriceState("starter");
      if ($("goPackName")) $("goPackName").textContent = t("starterName");
      if ($("goPackPrice")) $("goPackPrice").textContent = pst.ready ? pst.text : "...";
      strip.title = t("goPackCta");
    }
  }
  const dBtn = $("btnGoDoubleCoins");
  if (dBtn) {
    dBtn.style.display = runCoinsEarned > 0 ? "" : "none";
    dBtn.disabled = doubleCoinUsed || !adReady;
    dBtn.textContent = doubleCoinUsed
      ? `✔ +${runCoinsEarned} 🪙`
      : adBtnLabel("doubleCoinsAd", ` (+${fmtNum(runCoinsEarned)} 🪙)`);
  }
  persist(true); // Item 1: game-over is a critical event — flush immediately
  $("go_title").textContent = t("gameOver");
  const isRecord = isBest && score > 0;
  ev.gameOver && setTimeout(() => ev.gameOver(modeNow, score, best, runLinesCleared, (Date.now() - (runStartTs || Date.now())) / 1000, runMoves, isRecord), 0);
  questProgress("games", 1); // daily quest: games finished today
  if (modeNow === "levels") ev.levelFail && ev.levelFail(save.levelModeLevel || 1, runMoves, wasNoMoves ? "no_moves" : "game_over");
  $("go_best").textContent = runCoinsEarned > 0
    ? `${t("best")}: ${fmtNum(best)} · 🪙 +${fmtNum(runCoinsEarned)}`
    : `${t("best")}: ${fmtNum(best)}`;
  $("go_new").textContent = `★ ${t("newRecord")} ★`;
  $("go_new").classList.toggle("show", isRecord);
  const bPill = $("goBadgePill");
  if (bPill) {
    const bId = save.badgeEquipped && save.badgeEquipped !== "none" ? save.badgeEquipped : "";
    const bDef = bId ? (ECONOMY.goldSinks?.badges || []).find(x => x.id === bId) : null;
    if (bDef) {
      bPill.textContent = `${bDef.icon} ${t(bDef.id)}`;
      bPill.classList.add("show");
    } else {
      bPill.classList.remove("show");
    }
  }
  const scoreCard = $("goScoreCard");
  if (scoreCard) scoreCard.classList.toggle("record", isRecord);
  hideAdOfferToast();
  const gsBtn = $("btnGoShare");
  if (gsBtn) {
    const shareBonus = ECONOMY.shareRewardGold || 25;
    const todayStr = new Date().toISOString().slice(0, 10);
    gsBtn.textContent = save.shareRewardDay === todayStr ? "📤" : `📤 +${shareBonus}🪙`;
  }
  voxelDragon.setSad(true); // sakin/üzgün ejderha pozu (3D sahne, küçük ikon başlık yanında)
  drawGameOverSnap();
  animateGoScore(score, isRecord);
  renderComebackCard(isRecord, score);
  dailyUI.refreshAdFreeBadges();
  setTimeout(() => ScreenMgr.open("gameOverOverlay", { force: true }), 220);
}

// Comeback card on game-over: "one more hand" (record gap) + "come back tomorrow"
// (streak reward preview, today's quest progress, Dragon Festival notice).
function _streakRewardText(rew){
  if (!rew) return "";
  const parts = [];
  if (rew.grand) parts.push("👑");
  if (rew.gold) parts.push(`🪙${fmtNum(rew.gold)}`);
  if (rew.vouchers) parts.push(`🎟️×${rew.vouchers}`);
  if (rew.boosters) {
    const bIc = { hammer: "🔨", undo: "↩️", rotate: "🔄", refresh: "✨", dragonFire: "🔥", dragonClaw: "🐾" };
    const ks = Object.keys(rew.boosters);
    if (ks.length >= 6) parts.push("⚡×1");
    else ks.forEach(k => parts.push(`${bIc[k] || "⚡"}×${rew.boosters[k]}`));
  }
  return parts.join(" ");
}
function renderComebackCard(isRecord, scoreNow){
  const cb = $("goComeback");
  if (!cb) return;
  const lines = [];
  // 1) Record gap — only when the run was CLOSE (within 25% or 500 pts): motivates "one more hand"
  if (!isRecord && scoreNow > 0) {
    const gap = best - scoreNow;
    if (gap > 0 && gap <= Math.max(500, best * 0.25)) {
      lines.push(`🎯 ${t("goCbRecord", { n: fmtNum(gap) })}`);
    }
  }
  // 2) Tomorrow's streak reward preview — never lose the streak habit
  try {
    const st = getDailyStreakState();
    if (st && !st.clockError && st.rewards && st.rewards.length) {
      const idx = st.claimedToday ? ((st.currentIdx + 1) % st.rewards.length) : st.currentIdx;
      const rew = st.rewards[idx];
      const txt = _streakRewardText(rew);
      if (txt) lines.push(`📅 ${t("goCbTomorrow", { d: rew.day })}: ${txt}`);
    }
  } catch (_) {}
  // 3) Today's quest progress
  try {
    const qs = getDailyQuests();
    if (qs && !qs.clockError && qs.quests.length) {
      const claimable = qs.quests.filter(q => q.done && !q.claimed).length;
      lines.push(claimable > 0
        ? `⚔️ ${t("goCbQuestsReady", { d: qs.doneCount, n: qs.quests.length })}`
        : `⚔️ ${t("goCbQuests", { d: qs.doneCount, n: qs.quests.length })}`);
    }
  } catch (_) {}
  // 4) Dragon Festival weekend notice
  if (isDragonFestivalDay()) lines.push(`🔥 ${t("goCbFestival")}`);

  if (!lines.length) { cb.style.display = "none"; cb.innerHTML = ""; return; }
  cb.innerHTML = lines.map(l => `<div class="cb-line">${l}</div>`).join("");
  cb.style.display = "";
}

// Item 9: 8x8 board snapshot on the "continue" offer card (bottom 3 rows highlighted = will be cleared)
function drawGameOverSnap(){
  const cv = $("goBoardSnap");
  if (!cv || !cv.getContext) return;
  const ctx = cv.getContext("2d");
  const S = cv.width || 64;
  const pad = 4;
  const cell = (S - pad * 2) / SIZE;
  ctx.clearRect(0, 0, S, S);
  ctx.fillStyle = "#141838";
  ctx.fillRect(0, 0, S, S);
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const v = grid[r] ? grid[r][c] : -1;
      const x = pad + c * cell, y = pad + r * cell;
      ctx.fillStyle = (v === undefined || v < 0)
        ? "#1d2150"
        : "#" + BLOCK_COLORS[v % BLOCK_COLORS.length].toString(16).padStart(6, "0");
      ctx.fillRect(x + 0.5, y + 0.5, Math.max(1, cell - 1), Math.max(1, cell - 1));
    }
  }
  // Highlight the bottom 3 rows that the continue-ad will clear
  ctx.fillStyle = "rgba(60,214,139,0.20)";
  for (let r = SIZE - 3; r < SIZE; r++) ctx.fillRect(pad, pad + r * cell, S - pad * 2, cell);
  ctx.strokeStyle = "#3CD68B";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(pad - 0.5, pad + (SIZE - 3) * cell - 0.5, S - pad * 2 + 1, 3 * cell + 1);
}

// Item 9: Score counts up smoothly; confetti + sparkle burst on a new record
let goScoreAnimT = null;
function animateGoScore(target, isRecord){
  const el = $("go_score");
  if (!el) return;
  if (goScoreAnimT) { clearInterval(goScoreAnimT); goScoreAnimT = null; }
  const dur = 650, t0 = performance.now();
  const step = () => {
    const p = Math.min(1, (performance.now() - t0) / dur);
    const ep = 1 - Math.pow(1 - p, 3);
    el.textContent = fmtNum(Math.round(target * ep));
    if (p < 1) goScoreAnimT = setTimeout(step, 16);
    else goScoreAnimT = null;
  };
  step();
  if (isRecord) {
    // Reuse the pooled confetti burst (zero new draw calls)
    const isLow = qualityProfile === "low" || powerSaver; // Item 8: battery saver halves particle emission too
    const cols = [0xFFC800, 0xFF8A00, 0x1E6FFF, 0x17B26A, 0xE5252A, 0xB02BE0];
    const n = isLow ? 8 : 16;
    for (let k = 0; k < n; k++) {
      const side = k % 2 === 0 ? -1 : 1;
      atlasParticles.emitAdd(
        side * (1.6 + Math.random() * 1.2), BOARD_Y + 1.6 + Math.random() * 1.4, BOARD_Z + (Math.random() - 0.5) * 2.4,
        -side * (1.4 + Math.random() * 1.8), 2.0 + Math.random() * 2.0, (Math.random() - 0.5) * 1.4,
        Math.random() < 0.5 ? TILE.STAR : TILE.GLOW, cols[k % cols.length], 0xFFF5B0,
        0.42, 0.09, 0.95, 0, 0.95, -2.8, 0.8, 4.5, 0, 0, 9.5
      );
    }
    markDirty();
  }
}

// ---------------- Item 1, 3, 5, 10 Helpers: Dragon House Visuals, Profile Frames, Levels Mode ----------------
function syncDragonHouseVisuals(){
  const rawName = (save.dragonHouseName || "").trim();
  const displayName = rawName || t("houseDefaultName");
  dragonHouse.setSignName(displayName, isRTL());
  dragonHouse.setDecorations(save.houseDecorEquipped || []);
  const def = BOARD_DEFS.find(b => b.id === activeBoardThemeId()) || BOARD_DEFS[0];
  dragonHouse.setTheme(def);
  voxelDragon.setAccessory(save.dragonAccEquipped || "none");
  const inp = $("inpHouseName");
  if (inp && document.activeElement !== inp) inp.value = rawName;
}
function applyProfileFrameVisuals(){
  const fr = save.profileFrameEquipped || "none";
  const cls = fr === "frame_gold" ? "frame-gold" : (fr === "frame_ruby" ? "frame-ruby" : (fr === "frame_crystal" ? "frame-crystal" : ""));
  for (const el of [$("scorePillTap"), $("menuBest")]) {
    if (!el) continue;
    el.classList.remove("frame-gold", "frame-ruby", "frame-crystal");
    if (cls) el.classList.add(cls);
  }
}
let levelClearShown = false;
function updateLevelHUD(){
  const bar = $("levelHudBar");
  if (!bar) return;
  const isLv = (save.gameMode || "endless") === "levels";
  bar.classList.toggle("show", state === "playing" && isLv);
  if (!isLv) return;
  const lv = save.levelModeLevel || 1;
  const tgt = getLevelTargetLines(lv);
  const frac = Math.max(0, Math.min(1, runLinesCleared / Math.max(1, tgt)));
  if ($("lvlHudLbl")) $("lvlHudLbl").textContent = `🎯 ${t("levelLabel", { n: lv })}`;
  if ($("levelFill")) $("levelFill").style.transform = `scaleX(${frac.toFixed(3)})`;
  if ($("lvlHudTxt")) $("lvlHudTxt").textContent = `🚀${runLinesCleared}/${tgt}`;
}
function checkLevelModeWin(){
  if (state !== "playing" || (save.gameMode || "endless") !== "levels" || levelClearShown) return false;
  const lv = save.levelModeLevel || 1;
  const tgt = getLevelTargetLines(lv);
  if (runLinesCleared < tgt) return false;
  levelClearShown = true;
  state = "over";
  cancelRotate(true); hammerAim = false; fireAim = false; clawAim = false;
  hideBoosterRibbon(); hideSpaceOffer();
  const res = completeLevelModeStage();
  questProgress("levels", 1); // daily quest: levels cleared today
  ev.levelComplete && ev.levelComplete(res.clearedLevel, null, runMoves);
  sfx.perfect();
  haptic([25, 30, 35, 30, 50], save.haptics !== false);
  voxelDragon.celebratePerfect(rocketParticles);
  if ($("lvlClearTitle")) $("lvlClearTitle").textContent = t("levelCleared");
  if ($("lvlClearSub")) $("lvlClearSub").textContent = `${t("levelLabel", { n: res.clearedLevel })} · 🏆 ${fmtNum(score)}`;
  if ($("lvlClearGold")) $("lvlClearGold").textContent = t("levelBonusGold", { g: fmtNum(res.bonusGold) });
  if ($("btnNextLevel")) $("btnNextLevel").textContent = `▶ ${t("nextLevelBtn")} (${t("levelLabel", { n: res.nextLevel })})`;
  window.__pendingLevelInterstitial = res.shouldShowInterstitial ? res.completedCount : 0;
  updateHUD();
  setTimeout(() => ScreenMgr.open("levelClearOverlay", { force: true }), 280);
  return true;
}

// ---------------- Clean Honest 7-Tab Shop (Item 5: Dedicated Gold Shop + Item 6: Timed Chest + Zero Card Prices!) ----------------
let preview = null;
let previewKind = "dragon";
let previewId = null;
let shopTab = "boosters";
let shopDirty = true;
let chestOddsOpen = false;

// Item 3: rewarded-ad button label reflects the REAL load state (ready / loading / failed)
function adBtnLabel(baseKey = "watchAd", suffix = ""){
  const st = ads.rewardedStatus();
  if (st === "ready") return `▶ ${t(baseKey)}${suffix}`;
  if (st === "loading" || st === "showing") return `⏳ ${t("loading")}`;
  if (ads.rewardedFailCount() >= 3) return `⚠ ${t("adLoadFail")}`;
  return `▶ ${t("notReady")}`;
}
// Re-render open shop/daily UI when the rewarded ad state flips (loaded / failed / showing)
window.addEventListener("rb:adstate", () => {
  if ($("shopOverlay") && $("shopOverlay").classList.contains("show")) renderShop();
  if (typeof dailyUI !== "undefined" && dailyUI && dailyUI.render && $("dailyOverlay") && $("dailyOverlay").classList.contains("show")) dailyUI.render();
});

// Item 2: brick-style info strip on cosmetic tabs — highlighted for the first 3 shop opens, plain after
function previewHintEl(){
  const hi = ((save.shopHintSeen || 0) <= 3);
  const el = document.createElement("div");
  el.className = "shop-hint-strip" + (hi ? " hi" : "");
  el.textContent = hi ? t("shopPreviewHintHi") : t("shopPreviewHint");
  return el;
}

function renderShop(){
  shopDirty = false;
  if ($("s_gold")) $("s_gold").textContent = fmtNum(save.gold);
  if ($("s_title")) $("s_title").textContent = t("shop");

  const starterCard = $("starterShopCard");
  if (starterCard) {
    starterCard.style.display = save.starterBought ? "none" : "flex";
    if ($("n_starter")) $("n_starter").textContent = t("starterName");
    if ($("d_starter")) $("d_starter").textContent = t("starterDesc");
    if ($("b_starter")) $("b_starter").textContent = t("badgeOneTime");
    const sb = $("btn_iap_starter");
    if (sb) {
      const ps = iap.getPriceState("starter");
      sb.disabled = !ps.ready;
      sb.textContent = ps.ready ? `${t("buy")} (${ps.text})` : "...";
    }
  }

  const tabsEl = $("shopTabs");
  if (tabsEl) {
    tabsEl.innerHTML = "";
    const defs = [
      { id: "boosters", lbl: t("tabBoosters") },
      { id: "goldshop", lbl: t("tabGoldShop") },
      { id: "dragon",   lbl: t("tabDragon") },
      { id: "blocks",   lbl: t("tabBlocks") },
      { id: "boards",   lbl: t("tabBoards") },
      { id: "bg",       lbl: t("tabBg") },
      { id: "packs",    lbl: t("tabPacks") }
    ];
    for (const d of defs) {
      const tab = BrickTab({
        text: d.lbl,
        active: shopTab === d.id,
        onClick: () => { if (ScreenMgr.isLocked()) return; shopTab = d.id; sfx.select(); renderShop(); }
      });
      tabsEl.appendChild(tab);
    }
  }

  const body = $("shopTabContent");
  if (!body) return;
  body.innerHTML = "";

  if (shopTab === "goldshop") {
    // Item 5 & 6: Dedicated "Altın Dükkanı" — Strictly Cosmetics & Progression (ZERO Boosters!), Timed Mystery Chest with % Odds & Pity!
    const note = document.createElement("div");
    note.style.cssText = "font-size:11px;font-weight:800;color:#d4cef2;margin:2px 0 6px;text-align:center";
    note.textContent = t("goldShopDesc");
    body.appendChild(note);

    // 1) Item 6: Mystery Chest (Timed Skins 24-72h, Transparent % Odds, Visible Pity Counter, Gold-Only!)
    const ch = getMysteryChestOdds();
    const chestCard = document.createElement("div");
    chestCard.className = "chest-card";
    const tierName = id => ({
      evo_xp: t("chestTierEvo"),
      gold_refund: t("chestTierGold"),
      block_24h: t("chestTierBlock24"),
      bg_24h: t("chestTierBg24"),
      board_48h: t("chestTierBoard48"),
      dragon_72h: t("chestTierDragon72")
    }[id] || id);
    const oddsHtml = ch.tiers.map(x => `<div class="odds-row"><span>${tierName(x.id)}</span><b>${x.pct}%</b></div>`).join("");
    const pityFrac = Math.min(1, ch.pity / Math.max(1, ch.pityThreshold));
    chestCard.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
        <strong style="font-size:14.5px;color:#FFE04A">🧰 ${t("mysteryChestName")}</strong>
        <button class="brick-btn brick-slate small studs-2" id="btnChestOddsTog" style="padding:4px 9px;font-size:11px">i ${t("chestOddsTitle")}</button>
      </div>
      <div style="font-size:11px;color:#e5e0ff;margin:4px 0">${t("chestGoldOnlyNote")}</div>
      <div style="display:flex;justify-content:space-between;font-size:11px;font-weight:900;color:#FFC800">
        <span>⭐ ${t("chestPity", { cur: ch.pity, max: ch.pityThreshold })}</span>
        <span>🪙 ${fmtNum(ch.cost)}</span>
      </div>
      <div class="pity-track"><div class="pity-fill" style="transform:scaleX(${pityFrac.toFixed(3)})"></div></div>
      <div class="wheel-odds-box${chestOddsOpen ? " show" : ""}" id="chestOddsBox">${oddsHtml}</div>
      <button class="brick-btn brick-orange studs-3" id="btnOpenMysteryChest" style="width:100%;margin-top:6px">🧰 ${t("openChest")} · 🪙 ${fmtNum(ch.cost)}</button>
    `;
    body.appendChild(chestCard);
    const togBtn = chestCard.querySelector("#btnChestOddsTog");
    safeClick(togBtn, () => {
      chestOddsOpen = !chestOddsOpen;
      chestCard.querySelector("#chestOddsBox")?.classList.toggle("show", chestOddsOpen);
    });
    const openBtn = chestCard.querySelector("#btnOpenMysteryChest");
    openBtn.disabled = save.gold < ch.cost;
    safeClick(openBtn, () => {
      const res = openMysteryChestWithGold();
      if (!res.ok) { toast(t("cantAfford")); return; }
      sfx.coin(); updateHUD(); applyEvoDragonVisual(); renderShop();
      const rw = res.reward;
      if (rw.kind === "evo") toast(`🧰 +${rw.xp} XP!`);
      else if (rw.kind === "gold") toast(`🧰 +${fmtNum(rw.gold)} 🪙!`);
      else {
        const lbl = rw.cat === "block" ? t("bs_" + rw.id)
          : rw.cat === "dragon" ? t("ds_" + rw.id)
          : rw.cat === "board" ? t("board_" + rw.id)
          : (getBgTheme(rw.id)?.[getLang() === "tr" ? "ad" : "adEn"] || rw.id);
        toast(`🧰 ${t("chestTimedReward", { item: lbl, h: rw.hours })}`);
      }
    });

    const list = document.createElement("div");
    list.className = "shop-list";

    // 2) Dragon Feed (Gold -> Evo XP)
    const feedCost = ECONOMY.goldSinks?.dragonFeedCost || 180;
    list.appendChild(makeShopRow("🍖", t("dragonFeedName"), t("dragonFeedDesc"),
      `🪙 ${fmtNum(feedCost)}`, "yellow", save.gold < feedCost, () => {
        const res = buyDragonFeedWithGold();
        if (res.ok) {
          sfx.coin(); applyEvoDragonVisual(); updateHUD(); renderShop();
          toast(res.leveledUp ? `🐉 ${res.info.icon} +${res.xp} XP!` : `🍖 +${res.xp} XP!`);
        } else toast(t("cantAfford"));
      }));
    body.appendChild(list);

    // Helper to render a cosmetic Gold section
    const addGoldSec = (titleTxt, catKey, items, ownedArr, isEquippedFn) => {
      const h = document.createElement("div");
      h.className = "gold-sec-title";
      h.textContent = titleTxt;
      body.appendChild(h);
      const secList = document.createElement("div");
      secList.className = "shop-list";
      for (const it of items) {
        const owned = Array.isArray(ownedArr) && ownedArr.includes(it.id);
        const eq = owned && isEquippedFn(it.id);
        const btnLbl = owned ? (eq ? "✔ " + t("equipped") : t("equip")) : `🪙 ${fmtNum(it.price)}`;
        const col = owned ? (eq ? "green" : "blue") : "yellow";
        secList.appendChild(makeShopRow(it.icon, t(catKey === "houseDecor" ? "dec_" + it.id : (catKey === "dragonAccessories" ? "acc_" + it.id : it.id)), "",
          btnLbl, col, !owned && save.gold < it.price, () => {
            if (!owned) {
              const r = buyGoldCosmetic(catKey, it.id);
              if (!r.ok) { toast(t("cantAfford")); return; }
              sfx.shopBuy();
            } else {
              toggleEquipGoldCosmetic(catKey, it.id);
              sfx.select();
            }
            syncDragonHouseVisuals();
            applyProfileFrameVisuals();
            updateHUD();
            renderShop();
          }));
      }
      body.appendChild(secList);
    };

    addGoldSec(t("secHouseDecor"), "houseDecor", ECONOMY.goldSinks?.houseDecor || [], save.houseDecorOwned,
      id => (save.houseDecorEquipped || []).includes(id));
    addGoldSec(t("secDragonAcc"), "dragonAccessories", ECONOMY.goldSinks?.dragonAccessories || [], save.dragonAccOwned,
      id => save.dragonAccEquipped === id);

    // 3) Profile Frames & Game-Over Badges (All 20 explosion FX are always free & unlocked — removed from shop!)
    addGoldSec(t("secFramesBadges"), "profileFrames", ECONOMY.goldSinks?.profileFrames || [], save.profileFramesOwned,
      id => save.profileFrameEquipped === id);
    const bList = document.createElement("div");
    bList.className = "shop-list";
    for (const bg of (ECONOMY.goldSinks?.badges || [])) {
      const owned = (save.badgesOwned || []).includes(bg.id);
      const eq = owned && save.badgeEquipped === bg.id;
      bList.appendChild(makeShopRow(bg.icon, t(bg.id), "", owned ? (eq ? "✔ " + t("equipped") : t("equip")) : `🪙 ${fmtNum(bg.price)}`,
        owned ? (eq ? "green" : "blue") : "yellow", !owned && save.gold < bg.price, () => {
          if (!owned) {
            const r = buyGoldCosmetic("badges", bg.id);
            if (!r.ok) { toast(t("cantAfford")); return; }
            sfx.shopBuy();
          } else {
            toggleEquipGoldCosmetic("badges", bg.id);
            sfx.select();
          }
          updateHUD(); renderShop();
        }));
    }
    body.appendChild(bList);
    return;
  }

  if (shopTab === "boosters") {
    const list = document.createElement("div");
    list.className = "shop-list";
    // 1) Daily Login Gift (+1 of every power once/day)
    const dailyOk = canClaimDailyLogin();
    list.appendChild(makeShopRow("🎁", t("dailyChestName"), t("dailyChestDesc"),
      dailyOk ? t("free") : t("dailyClaimed"), dailyOk ? "green" : "slate", !dailyOk, () => {
        const res = claimDailyLoginReward();
        if (res.ok) { sfx.dailyReward(); toast(`🎁 +1 ${t("tabBoosters")}!`); refreshBoosterStates(); updateHUD(); renderShop(); }
        else toast(res.reason === "clock" ? t("clockError") : t("dailyClaimed"));
      }));

    // 2) All 6 Powers: STRICTLY Rewarded Ad (1 Ad = +1 charge, ZERO GOLD BUY!)
    const icons = { hammer: "🔨", undo: "↩️", rotate: "🔄", refresh: "✨", dragonFire: "🔥", dragonClaw: "🐾" };
    const adGrant = ECONOMY.rewardedAds?.featureGrantCount ?? 1;
    for (const id of BOOSTER_IDS) {
      const adSt = getBoosterAdState(id);
      const row = document.createElement("div");
      row.className = "shop-item";
      const count = save.boosters[id] || 0;
      const stockHtml = `<span class="brick-badge brick-blue">${t("inStock", { n: fmtNum(count) })}</span>`;
      row.innerHTML = `<div class="shop-item-ic">${icons[id]}</div>
        <div class="shop-item-info">
          <div class="shop-item-name">${t(id)} ${stockHtml}</div>
          <div class="shop-item-desc">${t("shopAdGrantDesc", {
            grant: adGrant,
            booster: t(id),
            used: adSt.used,
            limit: adSt.limit
          })}</div>
        </div>
        <div style="display:flex;gap:6px;flex-shrink:0"></div>`;
      const actWrap = row.lastElementChild;
      const aBtn = document.createElement("button");
      aBtn.className = "brick-btn brick-blue small studs-2";
      const _ast = ads.rewardedStatus();
      aBtn.textContent = !adSt.allowed
        ? (adSt.reason === "global_cap" ? t("dailyLimitReached") : `${adSt.used}/${adSt.limit}`)
        : (_ast === "ready" ? `▶ +${adGrant}` : adBtnLabel());
      aBtn.disabled = !adSt.allowed || _ast !== "ready";
      safeClick(aBtn, async () => {
        if (ads.rewardedStatus()==="showing") { toast(t("loading")); return; }
        const ok = await ads.showRewarded("shop_" + id);
        if (ok) {
          const g = addFeatureViaAd(id);
          if (g.ok) { sfx.coin(); toast(`+${g.granted} ${t(id)}`); refreshBoosterStates(); renderShop(); }
          else toast(g.reason === "feature_cap" ? t("dailyLimitReached") : t("notReady"));
        }
        else toast(t("notReady"));
      });
      const pBtn = document.createElement("button");
      pBtn.className = "brick-btn brick-purple small studs-2";
      pBtn.textContent = `💎 ${t("tabPacks")}`;
      safeClick(pBtn, () => { shopTab = "packs"; sfx.select(); renderShop(); });
      actWrap.append(aBtn, pBtn);
      list.appendChild(row);
    }
    body.appendChild(list);
    return;
  }

  if (shopTab === "dragon") {
    const dg = document.createElement("div");
    dg.className = "shop-grid3";
    body.appendChild(previewHintEl());
    const active = getActiveSkin();
    for (const s of DRAGON_SKINS) {
      const permOwned = isSkinPermOwned(s.id);
      const sel = active === s.id;
      const ri = rentInfo("dragon", s.id);
      const tile = document.createElement("div");
      tile.className = "skin-tile" + (sel ? " active" : "");
      // NO price under card — only localized name + clean status badge!
      const stTxt = sel ? "✔ " + t("active") : permOwned ? "✔ " + t("foreverBadge") : ri.active ? "⏳ " + fmtRentLeft(ri.hoursLeft) : "🔒 " + t("locked");
      tile.innerHTML = `<span class="tile-eye">👁</span><div class="skin-orb" style="background:radial-gradient(circle at 35% 30%,#fff8,#fff0 30%,${s.swatch} 75%)"></div>
        <div class="skin-lbl">${t("ds_" + s.id)}</div>
        <div class="skin-st">${stTxt}</div>`;
      safeClick(tile, () => openPreview("dragon", s.id));
      dg.appendChild(tile);
    }
    body.appendChild(dg);
    return;
  }

  if (shopTab === "blocks") {
    // Item 3: Dedicated Block Skins Tab (10 truly distinct skins: free, gold, premium IAP / ad-rent / 3 vouchers!)
    const vChip = document.createElement("div");
    vChip.className = "chip";
    vChip.style.margin = "4px auto 8px";
    vChip.textContent = `🎟️ ${t("wVoucher")}: ${fmtNum(save.skinVouchers || 0)}/3`;
    body.appendChild(vChip);

    const bg = document.createElement("div");
    bg.className = "shop-grid3";
    body.appendChild(previewHintEl());
    const bActive = getBlockSkin();
    for (const s of SKIN_LIST) {
      const permOwned = isBlockSkinPermOwned(s.id);
      const sel = bActive === s.id;
      const ri = rentInfo("block", s.id);
      const tile = document.createElement("div");
      tile.className = "skin-tile" + (sel ? " active" : "");
      // NO price under card — only localized name + clean status badge!
      let stTxt = sel ? ("✔ " + t("active")) : (permOwned ? ("✔ " + t("foreverBadge")) : (ri.active ? ("⏳ " + fmtRentLeft(ri.hoursLeft)) : "🔒 " + t("locked")));
      tile.innerHTML = `<span class="tile-eye">👁</span><div class="skin-orb" style="background:radial-gradient(circle at 32% 28%,#fff9,#fff0 32%,${s.swatch} 74%)"></div>
        <div class="skin-lbl">${t("bs_" + s.id)}</div>
        <div class="skin-st">${stTxt}</div>`;
      safeClick(tile, () => openPreview("block", s.id));
      bg.appendChild(tile);
    }
    body.appendChild(bg);
    return;
  }

  if (shopTab === "bg") {
    const gridEl = document.createElement("div");
    gridEl.className = "shop-grid3";
    body.appendChild(previewHintEl());
    const sel = save.bgTheme ? save.bgTheme.selected : "ejderha_dagi_magarasi";
    for (const th of listBgThemes()) {
      const owned = bgThemeOwned(th.id, th.erisim);
      const ri = bgThemeRentInfo(th.id);
      const isSel = sel === th.id;
      const tile = document.createElement("div");
      tile.className = "skin-tile" + (isSel ? " active" : "");
      const ownedLbl = th.erisim === "free" ? t("owned") : t("foreverBadge");
      const status = isSel ? "✔ " + t("active") : (th.erisim === "free" ? t("free") : (owned ? "✔ " + ownedLbl : (ri.active ? "⏳ " + fmtRentLeft(ri.hoursLeft) : t("locked"))));
      tile.innerHTML = `<span class="tile-eye">👁</span><div class="skin-orb" style="background:${th.onizleme || "#99c6ff"}"></div>
        <div class="skin-lbl">${getLang() === "tr" ? (th.ad || th.id) : (th.adEn || th.ad || th.id)}</div>
        <div class="skin-st">${status}</div>`;
      safeClick(tile, () => openBgPreview(th.id));
      gridEl.appendChild(tile);
    }
    body.appendChild(gridEl);

    const bPs = iap.getPriceState("bg_bundle_all");
    const allOwned = !!(save.bgTheme && save.bgTheme.bgAll);
    const wrap = document.createElement("div");
    wrap.className = "shop-list";
    wrap.appendChild(makeShopRow("🎨", t("allThemesName"), t("allThemesDesc"),
      allOwned ? "✔ " + t("owned") : bPs.text, allOwned ? "slate" : "orange", allOwned || !bPs.ready, buyBgBundle, t("badgeBestValue")));
    body.appendChild(wrap);
    return;
  }

  if (shopTab === "boards") {
    // Item 2: Board Themes tab — 8 designs, 1 free + rent(+1h/ad) or permanent IAP. ZERO gold.
    const gridEl = document.createElement("div");
    gridEl.className = "shop-grid3";
    body.appendChild(previewHintEl());
    const sel = activeBoardThemeId();
    const adReady = ads.isRewardedReady();
    for (const b of BOARD_DEFS) {
      const owned = boardThemeOwned(b.id, b.erisim);
      const ri = boardThemeRentInfo(b.id);
      const isSel = sel === b.id;
      const tile = document.createElement("div");
      tile.className = "skin-tile" + (isSel ? " active" : "");
      const status = isSel ? "✔ " + t("active")
        : (b.erisim === "free" ? t("free")
        : (owned ? "✔ " + t("foreverBadge")
        : (ri.active ? "⏳ " + fmtRentLeft(ri.hoursLeft) : t("locked"))));
      tile.innerHTML = `<span class="tile-eye">👁</span><div class="skin-orb" style="background:radial-gradient(circle at 35% 30%,#fff8,#fff0 30%,${b.swatch} 75%)"></div>
        <div class="skin-lbl">${t("board_" + b.id)}</div>
        <div class="skin-st">${status}</div>`;
      safeClick(tile, () => openPreview("board", b.id));
      gridEl.appendChild(tile);
    }
    body.appendChild(gridEl);

    const bPs = iap.getPriceState("boards_all");
    const allOwned = !!(save.boardTheme && save.boardTheme.all);
    const wrap = document.createElement("div");
    wrap.className = "shop-list";
    wrap.appendChild(makeShopRow("🟫", t("boardsAllName"), t("boardsAllDesc"),
      allOwned ? "✔ " + t("foreverBadge") : bPs.text, allOwned ? "slate" : "orange", allOwned || !bPs.ready, buyBoardsBundle, t("badgeBestValue")));
    body.appendChild(wrap);
    return;
  }

  // Tab 4: AAA High-Value Store Bundles (Royal Match / Brawl Stars visual cards — honest badges ONLY, live Play Billing prices!)
  const PACK_SVGS = {
    starter: `<svg viewBox="0 0 64 64"><defs><linearGradient id="pg1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffe766"/><stop offset="100%" stop-color="#ff7b00"/></linearGradient><linearGradient id="pg2" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ff4b5c"/><stop offset="100%" stop-color="#a80c2c"/></linearGradient></defs><rect x="8" y="24" width="48" height="30" rx="8" fill="url(#pg2)" stroke="#ffe066" stroke-width="3"/><path d="M10 26 C10 14 54 14 54 26 Z" fill="url(#pg1)" stroke="#fff3a8" stroke-width="2.5"/><rect x="8" y="30" width="48" height="6" fill="#ffd02b"/><rect x="26" y="25" width="12" height="15" rx="4" fill="#fff3a8" stroke="#a65a00" stroke-width="2.5"/><circle cx="32" cy="32" r="3" fill="#ff3b44"/><path d="M32 6 L35 13 L42 14 L36 18 L38 24 L32 20 L26 24 L28 18 L22 14 L29 13 Z" fill="#fff7b8"/></svg>`,
    vip: `<svg viewBox="0 0 64 64"><defs><linearGradient id="vg1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fff07a"/><stop offset="100%" stop-color="#f59e0b"/></linearGradient></defs><path d="M8 44 L13 18 L24 30 L32 12 L40 30 L51 18 L56 44 Z" fill="url(#vg1)" stroke="#fff8c4" stroke-width="2.8" stroke-linejoin="round"/><rect x="10" y="44" width="44" height="10" rx="4" fill="#b45309" stroke="#fde047" stroke-width="2.5"/><circle cx="32" cy="34" r="5.5" fill="#e11d48" stroke="#fff" stroke-width="2"/><circle cx="19" cy="37" r="3.5" fill="#38bdf8" stroke="#fff" stroke-width="1.5"/><circle cx="45" cy="37" r="3.5" fill="#38bdf8" stroke="#fff" stroke-width="1.5"/><circle cx="32" cy="12" r="3.5" fill="#fff9c4"/></svg>`,
    noads: `<svg viewBox="0 0 64 64"><defs><linearGradient id="ng1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#34d399"/><stop offset="100%" stop-color="#047857"/></linearGradient></defs><path d="M32 6 L54 15 V33 C54 46 44 54 32 59 C20 54 10 46 10 33 V15 Z" fill="url(#ng1)" stroke="#a7f3d0" stroke-width="3"/><circle cx="32" cy="32" r="14" fill="none" stroke="#fff" stroke-width="4"/><line x1="22" y1="22" x2="42" y2="42" stroke="#ffe066" stroke-width="4.5" stroke-linecap="round"/><text x="32" y="36" text-anchor="middle" font-size="11" font-weight="900" fill="#fff">AD</text></svg>`,
    royal: `<svg viewBox="0 0 64 64"><defs><linearGradient id="rg1" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#7dd3fc"/><stop offset="50%" stop-color="#a855f7"/><stop offset="100%" stop-color="#4c1d95"/></linearGradient></defs><polygon points="32,6 56,22 47,56 17,56 8,22" fill="url(#rg1)" stroke="#f5d0fe" stroke-width="3" stroke-linejoin="round"/><polygon points="32,6 44,22 32,56 20,22" fill="rgba(255,255,255,0.22)"/><polygon points="8,22 56,22 32,33" fill="rgba(255,255,255,0.28)"/><circle cx="22" cy="18" r="3" fill="#fff"/></svg>`,
    gold: `<svg viewBox="0 0 64 64"><defs><linearGradient id="gg1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fff394"/><stop offset="100%" stop-color="#d97706"/></linearGradient></defs><ellipse cx="24" cy="44" rx="14" ry="9" fill="#b45309"/><ellipse cx="24" cy="40" rx="14" ry="9" fill="url(#gg1)" stroke="#fff7c2" stroke-width="2"/><ellipse cx="42" cy="42" rx="14" ry="9" fill="#b45309"/><ellipse cx="42" cy="38" rx="14" ry="9" fill="url(#gg1)" stroke="#fff7c2" stroke-width="2"/><ellipse cx="32" cy="30" rx="16" ry="11" fill="#b45309"/><ellipse cx="32" cy="25" rx="16" ry="11" fill="url(#gg1)" stroke="#fffbe0" stroke-width="2.5"/><text x="32" y="29" text-anchor="middle" font-size="13" font-weight="900" fill="#78350f">★</text></svg>`,
    boost: `<svg viewBox="0 0 64 64"><defs><linearGradient id="bg1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fef08a"/><stop offset="100%" stop-color="#f97316"/></linearGradient></defs><polygon points="36,4 12,36 28,36 22,60 52,26 35,26" fill="url(#bg1)" stroke="#fffbeb" stroke-width="3" stroke-linejoin="round"/></svg>`
  };

  const stack = document.createElement("div");
  stack.className = "pack-stack";

  const buyPack = async (key) => {
    console.log(`[SHOP] pack buy clicked key=${key}`);
    const ok = await iap.buy(key);
    if (ok) {
      sfx.shopBuy();
      toast("✅ " + t("owned"));
      applyDragonColor();
      updateHUD();
      refreshBoosterStates();
      renderShop();
    } else {
      toast(iap._lastError || "—");
    }
  };

  const makeHeroPackCard = ({ key, theme, art, ribbon, title, sub, chips, perk, owned, btnCol }) => {
    const ps = iap.getPriceState(key);
    const card = document.createElement("div");
    card.className = `pack-card theme-${theme}${owned ? " theme-owned" : ""}`;
    const chipsHtml = chips.map(c =>
      `<div class="pack-chip${c.hi ? " hi" : ""}"><span class="pack-chip-ic">${c.ic}</span><span>${c.txt}</span></div>`
    ).join("");
    card.innerHTML = `
      ${ribbon ? `<div class="pack-ribbon">★ ${ribbon}</div>` : ""}
      <div class="pack-head">
        <div class="pack-art">${PACK_SVGS[art] || PACK_SVGS.royal}</div>
        <div class="pack-meta">
          <div class="pack-title">${title}</div>
          <div class="pack-sub">${sub}</div>
        </div>
      </div>
      <div class="pack-chips">${chipsHtml}</div>
      <div class="pack-foot">
        <div class="pack-perk">${perk}</div>
      </div>`;
    const btn = document.createElement("button");
    btn.className = `brick-btn brick-${owned ? "slate" : btnCol} studs-2 pack-buy-btn`;
    btn.textContent = owned ? `✔ ${t("owned")}` : ps.text;
    btn.disabled = owned || !ps.ready;
    safeClick(btn, () => buyPack(key));
    card.querySelector(".pack-foot").appendChild(btn);
    return card;
  };

  // 1) Featured One-Time Dragon Starter Hoard (shown prominently if not yet owned!)
  if (!save.starterBought) {
    stack.appendChild(makeHeroPackCard({
      key: "starter", theme: "ruby", art: "starter", ribbon: t("badgeOneTime"),
      title: t("starterName"), sub: t("starterDesc"),
      chips: [
        { ic: "🪙", txt: fmtNum(5000), hi: true },
        { ic: "🔨", txt: "×4" }, { ic: "🔥", txt: "×4" }, { ic: "🐾", txt: "×4" },
        { ic: "🔄", txt: "×4" }, { ic: "↩️", txt: "×4" }, { ic: "✨", txt: "×4" },
        { ic: "🌿", txt: t("foreverBadge"), hi: true }
      ],
      perk: "🔥 24× " + t("tabBoosters") + " + 5.000 🪙",
      owned: false, btnCol: "yellow"
    }));
  }

  // 2) Dragon King VIP Bundle (Permanent No-Ads + Exclusive Gold Dragon + 6,000 Gold + 34 Boosters!)
  stack.appendChild(makeHeroPackCard({
    key: "vip", theme: "gold", art: "vip", ribbon: t("badgeBestValue"),
    title: t("vipName"), sub: t("vipDesc"),
    chips: [
      { ic: "🚫", txt: t("removeAdsName").split("+")[0].trim(), hi: true },
      { ic: "🐉", txt: t("ds_gold"), hi: true },
      { ic: "🪙", txt: fmtNum(6000), hi: true },
      { ic: "🔨", txt: "×6" }, { ic: "🔄", txt: "×6" }, { ic: "🔥", txt: "×5" }, { ic: "🐾", txt: "×5" }, { ic: "✨", txt: "×6" }
    ],
    perk: "👑 " + t("foreverBadge") + " VIP + 34× " + t("tabBoosters"),
    owned: !!save.vip, btnCol: "green"
  }));

  // 3) 3-Column Power Arsenal Comparison Trio (Mini / Super / Mega — instant value contrast!)
  const trio = document.createElement("div");
  trio.className = "pack-trio";
  const trioDefs = [
    { key: "boost_small",  cls: "",     tag: "",                  name: t("boostSmallName"), gold: "750",   qty: "×3 (18)",  col: "blue" },
    { key: "boost_medium", cls: "pop",  tag: t("badgeNew"),       name: t("boostMedName"),   gold: "2.500", qty: "×8 (48)",  col: "purple" },
    { key: "boost_large",  cls: "mega", tag: t("badgeBestValue"), name: t("boostLargeName"), gold: "7.500", qty: "×18 (108)",col: "yellow" }
  ];
  for (const td of trioDefs) {
    const ps = iap.getPriceState(td.key);
    const mc = document.createElement("div");
    mc.className = `pack-mini ${td.cls}`;
    mc.innerHTML = `
      ${td.tag ? `<div class="pack-mini-tag">★ ${td.tag}</div>` : `<div style="height:15px"></div>`}
      <div class="pack-mini-art">${PACK_SVGS.boost}</div>
      <div class="pack-mini-name">${td.name}</div>
      <div class="pack-mini-gold">🪙 ${td.gold}</div>
      <div class="pack-mini-qty">🔨↩️🔄✨🔥🐾<br>${td.qty}</div>`;
    const b = document.createElement("button");
    b.className = `brick-btn brick-${td.col} small studs-2 pack-mini-btn`;
    b.textContent = ps.text;
    b.disabled = !ps.ready;
    safeClick(b, () => buyPack(td.key));
    mc.appendChild(b);
    trio.appendChild(mc);
  }
  stack.appendChild(trio);

  // 4) Royal Vault Chest (15,000 Gold + 60 Boosters + 3 Skin Vouchers + 150 Dragon XP!)
  stack.appendChild(makeHeroPackCard({
    key: "chest_royal", theme: "royal", art: "royal", ribbon: t("badgeBestValue"),
    title: t("royalChestName"), sub: t("royalChestDesc"),
    chips: [
      { ic: "🪙", txt: fmtNum(15000), hi: true },
      { ic: "🎟️", txt: "×3", hi: true },
      { ic: "⚡", txt: "60×", hi: true },
      { ic: "🐉", txt: "+150 XP", hi: true },
      { ic: "🔥", txt: "×10" }, { ic: "🐾", txt: "×10" }, { ic: "🔨", txt: "×10" }, { ic: "🔄", txt: "×10" }
    ],
    perk: "💎 15.000 🪙 + 60× " + t("tabBoosters") + " + 3× 🎟️",
    owned: false, btnCol: "yellow"
  }));

  // 5) Permanent Remove Ads + 2,000 Gold + 9 Boosters
  stack.appendChild(makeHeroPackCard({
    key: "remove_ads", theme: "emerald", art: "noads", ribbon: t("foreverBadge"),
    title: t("removeAdsName"), sub: t("removeAdsDesc"),
    chips: [
      { ic: "🚫", txt: t("foreverBadge"), hi: true },
      { ic: "🪙", txt: fmtNum(2000), hi: true },
      { ic: "🔥", txt: "×3" }, { ic: "🔨", txt: "×3" }, { ic: "🔄", txt: "×3" }
    ],
    perk: "✨ " + t("removeAdsDesc"),
    owned: !!save.noAds, btnCol: "green"
  }));

  // 6) Gold Stash (3,000 Gold + Bonus Boosters)
  stack.appendChild(makeHeroPackCard({
    key: "chest_gold", theme: "sapphire", art: "gold", ribbon: "",
    title: t("goldPouchName"), sub: t("goldPouchDesc"),
    chips: [
      { ic: "🪙", txt: fmtNum(3000), hi: true },
      { ic: "🔨", txt: "×2" }, { ic: "🔄", txt: "×2" }
    ],
    perk: "🪙 " + t("goldPouchDesc"),
    owned: false, btnCol: "yellow"
  }));

  body.appendChild(stack);
}

function fmtRentLeft(hoursLeft){
  const h = Math.max(0, Math.floor(hoursLeft));
  const m = Math.max(0, Math.floor((hoursLeft - h) * 60));
  return t("rentRemain", { h, m });
}
function boardThemeIapKey(b){
  return Object.keys(IAP_PRODUCTS).find(k => IAP_PRODUCTS[k].boardTheme === b.id) || null;
}
async function buyBoardsBundle(){
  if (save.boardTheme && save.boardTheme.all) { toast("✔ " + t("owned")); return; }
  const ok = await iap.buy("boards_all");
  if(ok){
    if(save.boardTheme) save.boardTheme.all = true;
    persist(); syncBoardTheme(true); toast("✅ " + t("owned")); renderShop(); updateHUD();
  } else {
    toast(iap._lastError || "—");
  }
}
// ---------- Board theme apply + rental-expiry revert (move-boundary safe) ----------
function syncBoardTheme(force){
  const want = activeBoardThemeId();
  if(want === _appliedBoardThemeId){ pendingBoardRevert = false; return; }
  if(state === "playing" && !force){ pendingBoardRevert = true; return; }
  pendingBoardRevert = false;
  _appliedBoardThemeId = want;
  const def = BOARD_DEFS.find(b => b.id === want) || BOARD_DEFS[0];
  if(boardAPI && boardAPI.setBoardTheme) boardAPI.setBoardTheme(def);
  if(dragonHouse && dragonHouse.setTheme) dragonHouse.setTheme(def);
}
function syncRentalSkinsAtMoveBoundary(){
  const bs = getBlockSkin();
  if(bs !== skinId){ skinId = bs; clearBlockMatCacheSafe(); applyBoardSkinMaterials(); syncBoardBridges(); }
  const ds = getActiveSkin();
  if(ds !== _appliedDragonSkin){ applyDragonColor(); }
}
function makeShopRow(ic, name, desc, btnText, btnColor, disabled, onClick, badgeText = ""){
  const row = document.createElement("div");
  row.className = "shop-item";
  const bHtml = badgeText ? `<span class="brick-badge brick-yellow">${badgeText}</span>` : "";
  row.innerHTML = `<div class="shop-item-ic">${ic}</div>
    <div class="shop-item-info">
      <div class="shop-item-name">${name} ${bHtml}</div>
      <div class="shop-item-desc">${desc}</div>
    </div>`;
  const btn = document.createElement("button");
  btn.className = `brick-btn brick-${btnColor} small studs-2`;
  btn.style.flexShrink = "0";
  btn.textContent = btnText;
  btn.disabled = !!disabled;
  safeClick(btn, onClick);
  row.appendChild(btn);
  return row;
}

// ---------------- Background themes preview ----------------
let bgPreviewId = null;
function openBgPreview(id){
  if (ScreenMgr.isLocked()) return;
  const th = getBgTheme(id);
  if(!th) return;
  bgPreviewId = id;
  const isTr = getLang() === "tr";
  $("bp_title").textContent = `🎨 ${isTr ? (th.ad || th.id) : (th.adEn || th.ad || th.id)}`;
  const owned = bgThemeOwned(id, th.erisim);
  const ri = bgThemeRentInfo(id);
  const rentable = ri.active;
  const usable = owned || rentable;
  const isSel = (save.bgTheme && save.bgTheme.selected) === id;
  previewBgTheme(id, 20000);
  const bpbg = $("bp_preview_bg");
  bpbg.style.background = (th.katmanlar && th.katmanlar[0] && th.katmanlar[0].gradient) || th.onizleme || "#99c6ff";
  const btnSel = $("btnBgSelect"), btnRent = $("btnBgRent"), btnBuy = $("btnBgBuy");
  btnSel.style.display = (usable && !isSel) ? "" : "none";
  btnSel.disabled = false;
  btnSel.textContent = "✔ " + t("equip");
  const adReady = ads.isRewardedReady();
  btnRent.style.display = (th.erisim === "rent" && !owned) ? "" : "none";
  btnRent.disabled = !adReady || isClockTampered() || ri.adsLeft <= 0;
  btnRent.textContent = adReady ? t("rentOneHourBtn") : adBtnLabel("watchAd", " · +1h");
  const iapKey = th.iapProductId ? Object.keys(IAP_PRODUCTS).find(k => IAP_PRODUCTS[k].sku === th.iapProductId) : null;
  const ps = iapKey ? iap.getPriceState(iapKey) : { text: "...", ready: false };
  btnBuy.style.display = (th.erisim !== "free" && !owned) ? "" : "none";
  btnBuy.disabled = !ps.ready;
  btnBuy.textContent = ps.ready ? t("buyForeverBtn", { price: ps.text }) : "...";
  $("bp_status").textContent = isSel ? "✔ " + t("active") : owned ? "✔ " + (th.erisim === "free" ? t("owned") : t("foreverBadge")) : rentable ? "⏳ " + fmtRentLeft(ri.hoursLeft) : "";
  ScreenMgr.open("bgPreviewOverlay");
}
const closeBgModal = () => {
  previewBgThemeEnd();
  bgPreviewId = null;
  ScreenMgr.close("bgPreviewOverlay");
};
safeClick($("btnBgSelect"), () => {
  if(!bgPreviewId) return;
  const id = bgPreviewId;
  const th = getBgTheme(id);
  const usable = bgThemeOwned(id, th.erisim) || bgThemeRentInfo(id).active;
  closeBgModal();
  if(usable){ selectBgTheme(id); applyActiveTheme(); renderShop(); toast("✔ " + t("active")); }
  else toast(t("cantAfford"));
});
safeClick($("btnBgRent"), async () => {
  if(!bgPreviewId) return;
  if(isClockTampered()){ toast(t("clockError")); return; }
  if(ads.rewardedStatus()==="showing"){ toast(t("loading")); return; }
  const id = bgPreviewId;
  const ok = await ads.showRewarded("bg_theme_rent_" + id);
  if(!ok){ toast(t("notReady")); return; }
  const rr = rentBgTheme(id);
  if(rr.ok){
    selectBgTheme(id);
    closeBgModal();
    applyActiveTheme(); renderShop(); updateBgRentBadge();
    toast("✔ +1h " + t("active"));
  } else {
    toast(rr.reason === "clock" ? t("clockError") : t("dailyLimitReached"));
  }
});
safeClick($("btnBgBuy"), async () => {
  if(!bgPreviewId) return;
  const id = bgPreviewId;
  const th = getBgTheme(id);
  const key = th.iapProductId ? Object.keys(IAP_PRODUCTS).find(k => IAP_PRODUCTS[k].sku === th.iapProductId) : null;
  console.log(`[SHOP] bgTheme buy clicked id=${id} key=${key}`);
  if(!key){ toast("—"); return; }
  const ok = await iap.buy(key);
  if(ok){
    ownBgTheme(id); selectBgTheme(id); applyActiveTheme();
    closeBgModal(); renderShop(); updateHUD();
    toast("✅ " + t("owned"));
  } else {
    toast(iap._lastError || "—");
  }
});
async function buyBgBundle(){
  if (save.bgTheme && save.bgTheme.bgAll) { toast("✔ " + t("owned")); return; }
  const ok = await iap.buy("bg_bundle_all");
  if(ok){
    if(save.bgTheme) save.bgTheme.bgAll = true;
    persist(); toast("✅ " + t("owned")); renderShop(); updateHUD();
  } else {
    toast(iap._lastError || "—");
  }
}

function openPreview(kind, id){
  if (ScreenMgr.isLocked()) return;
  previewKind = kind; previewId = id;
  if(!preview){
    preview = createShopPreview(renderer, $("skinPreviewStage"), scene);
    preview.warmUp();
  }
  const statusEl = $("sp_status");
  const adReady = ads.isRewardedReady();
  if(kind === "dragon"){
    const s = DRAGON_SKINS.find(x => x.id === id) || DRAGON_SKINS[0];
    $("sp_title").textContent = `🐉 ${t("ds_" + s.id)}`;
    $("dsRow").style.display = "flex";
    $("bsRow").style.display = "none";
    const btnEq = $("btnSkinEquip"), btnBuy = $("btnSkinBuy"), btnRent = $("btnSkinRent");
    const permOwned = isSkinPermOwned(id);
    const usable = isSkinOwned(id);
    const sel = getActiveSkin() === id;
    const dri = rentInfo("dragon", id);
    statusEl.textContent = sel ? "✔ " + t("active") : permOwned ? "✔ " + t("foreverBadge") : dri.active ? "⏳ " + fmtRentLeft(dri.hoursLeft) : "";
    btnEq.style.display = (usable && !sel) ? "" : "none";
    btnEq.textContent = "✔ " + t("equip");
    btnRent.style.display = (!permOwned) ? "" : "none";
    btnRent.disabled = !adReady || dri.adsLeft <= 0;
    btnRent.textContent = adReady ? t("rentOneHourBtn") : adBtnLabel("watchAd", " · +1h");
    const ps = iap.getPriceState("skin_unlock");
    btnBuy.style.display = (!permOwned) ? "" : "none";
    btnBuy.disabled = !ps.ready;
    btnBuy.textContent = ps.ready ? t("buyForeverBtn", { price: ps.text }) : "...";
    const hex = parseInt(s.swatch.slice(1), 16);
    preview.showDragon(hex, id, save.dragonAccEquipped || "none");
  } else if (kind === "board") {
    const b = BOARD_DEFS.find(x => x.id === id) || BOARD_DEFS[0];
    $("sp_title").textContent = `🟫 ${t("board_" + b.id)}`;
    $("dsRow").style.display = "flex";
    $("bsRow").style.display = "none";
    const owned = boardThemeOwned(b.id, b.erisim);
    const sel = activeBoardThemeId() === b.id;
    const bri = boardThemeRentInfo(b.id);
    statusEl.textContent = sel ? "✔ " + t("active") : owned ? (b.erisim === "free" ? t("free") : "✔ " + t("foreverBadge")) : bri.active ? "⏳ " + fmtRentLeft(bri.hoursLeft) : "";
    const btnEq = $("btnSkinEquip"), btnBuy = $("btnSkinBuy"), btnRent = $("btnSkinRent");
    btnEq.style.display = ((owned || bri.active) && !sel) ? "" : "none";
    btnEq.textContent = "✔ " + t("equip");
    btnRent.style.display = (b.erisim !== "free" && !owned) ? "" : "none";
    btnRent.disabled = !adReady || bri.adsLeft <= 0;
    btnRent.textContent = adReady ? t("rentOneHourBtn") : adBtnLabel("watchAd", " · +1h");
    const iapKey = boardThemeIapKey(b);
    const ps = iapKey ? iap.getPriceState(iapKey) : { text: "...", ready: false };
    btnBuy.style.display = (b.erisim !== "free" && !owned) ? "" : "none";
    btnBuy.disabled = !ps.ready;
    btnBuy.textContent = ps.ready ? t("buyForeverBtn", { price: ps.text }) : "...";
    preview.showBoardTheme(b);
  } else {
    const s = SKIN_LIST.find(x => x.id === id) || SKIN_LIST[0];
    $("sp_title").textContent = `🧱 ${t("bs_" + s.id)}`;
    $("dsRow").style.display = "none";
    $("bsRow").style.display = "flex";
    const permOwned = isBlockSkinPermOwned(id);
    const usable = isBlockSkinOwned(id);
    const sel = getBlockSkin() === id;
    const bri = rentInfo("block", id);
    statusEl.textContent = sel ? "✔ " + t("active") : permOwned ? "✔ " + t("foreverBadge") : bri.active ? "⏳ " + fmtRentLeft(bri.hoursLeft) : "";
    const btnEquip = $("btnBsEquip"), btnGold = $("btnBsGold"), btnVouch = $("btnBsVoucher"), btnAd = $("btnBsAd"), btnBuy = $("btnBsBuy");
    btnEquip.style.display = (usable && !sel) ? "" : "none";
    btnEquip.textContent = "✔ " + t("equip");

    btnGold.style.display = (!permOwned && s.access === "gold") ? "" : "none";
    if (!permOwned && s.access === "gold") {
      btnGold.textContent = `🪙 ${fmtNum(s.price)}`;
      btnGold.disabled = save.gold < s.price;
    }

    const vNeed = ECONOMY.goldSinks?.voucherUnlockCost || 3;
    const vHave = save.skinVouchers || 0;
    btnVouch.style.display = (!permOwned && vHave > 0) ? "" : "none";
    btnVouch.disabled = vHave < vNeed;
    btnVouch.textContent = `🎟️ ${t("voucherUnlock")} (${vHave}/${vNeed})`;

    btnAd.style.display = (!permOwned) ? "" : "none";
    btnAd.disabled = !adReady || bri.adsLeft <= 0;
    btnAd.textContent = adReady ? t("rentOneHourBtn") : adBtnLabel("watchAd", " · +1h");

    const ps = iap.getPriceState("block_skin_unlock");
    btnBuy.style.display = (!permOwned && s.access === "premium") ? "" : "none";
    btnBuy.disabled = !ps.ready;
    btnBuy.textContent = ps.ready ? t("buyForeverBtn", { price: ps.text }) : "...";

    preview.showBlockSkin(id);
  }
  // CRITICAL FIX: Elevate single WebGL canvas ABOVE #skinPreviewOverlay (z-index: 66, pointer-events: none) so scissor render is 100% VISIBLE!
  if (app) app.classList.add("preview-top");
  renderer.setPixelRatio(Math.min(dynDpr, 1.75));
  ScreenMgr.open("skinPreviewOverlay");
  markDirty();
  requestAnimationFrame(() => requestAnimationFrame(() => { if (preview) preview.resize(); }));
  setTimeout(() => { if (preview && preview.isActive()) preview.resize(); }, 165);
}

function closeSkinModal(){
  if (preview) preview.stop();
  if (app) app.classList.remove("preview-top");
  renderer.setPixelRatio(effDpr());
  ScreenMgr.close("skinPreviewOverlay");
  markDirty();
}

safeClick($("btnSkinEquip"), () => {
  if(previewKind === "dragon" && previewId){
    if(isSkinOwned(previewId)){ selectSkin(previewId); afterSkinChange(); }
  } else if(previewKind === "board" && previewId){
    const b = BOARD_DEFS.find(x => x.id === previewId);
    if(b && (boardThemeOwned(b.id, b.erisim) || boardThemeRentInfo(b.id).active)){
      selectBoardTheme(previewId); syncBoardTheme(true);
      closeSkinModal(); renderShop(); updateHUD(); toast("✔ " + t("active"));
    }
  }
});
safeClick($("btnSkinRent"), async () => {
  if(!previewId) return;
  if(ads.rewardedStatus()==="showing"){ toast(t("loading")); return; }
  if(previewKind === "dragon"){
    const ok = await ads.showRewarded("dragon_skin_rent");
    if(ok){
      const r = rentSkin(previewId);
      if(r.ok){ toast(t("adReward")); applyDragonColor(); closeSkinModal(); renderShop(); }
      else toast(r.reason === "clock" ? t("clockError") : t("dailyLimitReached"));
    } else toast(t("notReady"));
  } else if(previewKind === "board"){
    const b = BOARD_DEFS.find(x => x.id === previewId);
    if(!b || b.erisim === "free") return;
    const ok = await ads.showRewarded("board_theme_rent_" + previewId);
    if(!ok){ toast(t("notReady")); return; }
    const r = rentBoardTheme(previewId);
    if(r.ok){
      selectBoardTheme(previewId); syncBoardTheme(true);
      closeSkinModal(); renderShop(); updateHUD(); toast("✔ +1h " + t("active"));
    } else toast(r.reason === "clock" ? t("clockError") : t("dailyLimitReached"));
  }
});
safeClick($("btnSkinBuy"), async () => {
  if(!previewId) return;
  if(previewKind === "dragon"){
    console.log(`[SHOP] dragon skin IAP clicked id=${previewId}`);
    const ok = await iap.buy("skin_unlock");
    if(ok){ unlockSkin(previewId); selectSkin(previewId); afterSkinChange(); toast("✅ " + t("owned")); }
    else toast(iap._lastError || "—");
  } else if(previewKind === "board"){
    const b = BOARD_DEFS.find(x => x.id === previewId);
    const key = b ? boardThemeIapKey(b) : null;
    if(!key){ toast("—"); return; }
    console.log(`[SHOP] board theme IAP clicked id=${previewId} key=${key}`);
    const ok = await iap.buy(key);
    if(ok){ ownBoardTheme(previewId); selectBoardTheme(previewId); syncBoardTheme(true); closeSkinModal(); renderShop(); updateHUD(); toast("✅ " + t("owned")); }
    else toast(iap._lastError || "—");
  }
});
safeClick($("btnBsEquip"), () => {
  if(previewKind !== "block" || !previewId) return;
  if(isBlockSkinOwned(previewId)){ selectBlockSkin(previewId); skinId = previewId; clearBlockMatCacheSafe(); afterSkinChange(); }
});
safeClick($("btnBsGold"), () => {
  if(previewKind !== "block" || !previewId) return;
  const s = SKIN_LIST.find(x => x.id === previewId);
  if(!s || s.access !== "gold") return;
  if(save.gold < s.price){ toast(t("cantAfford")); return; }
  addGold(-s.price); unlockBlockSkin(previewId);
  skinId = previewId; clearBlockMatCacheSafe(); afterSkinChange();
  toast("✅ " + t("owned"));
});
safeClick($("btnBsVoucher"), () => {
  if(previewKind !== "block" || !previewId) return;
  const res = unlockBlockSkinWithVouchers(previewId);
  if(!res.ok){ toast(t("locked")); return; }
  skinId = previewId; clearBlockMatCacheSafe(); afterSkinChange();
  toast("🎟️ " + t("owned"));
});
safeClick($("btnBsAd"), async () => {
  if(previewKind !== "block" || !previewId) return;
  if(ads.rewardedStatus()==="showing"){ toast(t("loading")); return; }
  const ok = await ads.showRewarded("block_skin_rent_" + previewId);
  if(ok){
    const r = rentBlockSkin(previewId);
    if(r.ok){
      skinId = previewId;
      clearBlockMatCacheSafe();
      afterSkinChange();
      toast("✅ " + t("adReward"));
    } else toast(r.reason === "clock" ? t("clockError") : t("dailyLimitReached"));
  } else toast(t("notReady"));
});
safeClick($("btnBsBuy"), async () => {
  if(previewKind !== "block" || !previewId) return;
  const ok = await iap.buy("block_skin_unlock");
  if(ok){
    unlockBlockSkin(previewId);
    skinId = previewId;
    clearBlockMatCacheSafe();
    afterSkinChange();
    toast("✅ " + t("owned"));
  } else toast(iap._lastError || "—");
});
function clearBlockMatCacheSafe(){ try{ clearBlockMatCache(); }catch(_){} }
function afterSkinChange(){
  closeSkinModal();
  renderShop();
  updateHUD();
  applyDragonColor();
  rebuildTray();
  applyBoardSkinMaterials();
  syncBoardBridges();
}
function applyDragonColor(){
  const skin = getActiveSkin();
  _appliedDragonSkin = skin;
  const s = DRAGON_SKINS.find(x => x.id === skin) || DRAGON_SKINS[0];
  const hex = parseInt(s.swatch.slice(1), 16);
  voxelDragon.setTint(skin === DRAGON_SKINS[0].id ? 0xffffff : hex);
  voxelDragon.setBreathTheme(getBreathTheme(skin));
}
function openShop(tab = null){
  const t0 = performance.now();
  ev.iapOpen && ev.iapOpen();
  save.shopHintSeen = (save.shopHintSeen || 0) + 1; // Item 2: hint strip highlight counter (first 3 opens)
  const fromMenu = state === "menu";
  const needRebuild = shopDirty || (tab && tab !== shopTab);
  if (tab) shopTab = tab;
  ScreenMgr.close("skinPreviewOverlay", { noLock: true });
  ScreenMgr.close("bgPreviewOverlay", { noLock: true });
  ScreenMgr.close("menuOverlay", { noLock: true });
  ScreenMgr.close("gameOverOverlay", { noLock: true });
  // Item 5: Show pre-built Shop IMMEDIATELY (<100ms), update gold text in-place, rebuild only if tab/dirty!
  if ($("s_gold")) $("s_gold").textContent = fmtNum(save.gold);
  if (needRebuild) renderShop();
  ScreenMgr.open("shopOverlay");
  if (fromMenu) logTransitionPerf("menu->shop", t0);
  updateHUD();
}
function closeShop(){
  const t0 = performance.now();
  if(preview) preview.stop();
  ScreenMgr.close("shopOverlay");
  if(state === "menu") {
    showMenu();
    logTransitionPerf("shop->menu", t0);
  }
  else if(state === "over"){ ScreenMgr.open("gameOverOverlay", { force: true }); }
  else { $("hud").style.display = "block"; }
}
// ---------------- Item 1a: Centralized Home Menu Routing Table (Shop != Daily!) ----------------
const HOME_MENU_ROUTES = [
  { id: "btnPlay",      target: "game",            action: () => { sfx.select(); startGame(); } },
  { id: "btnContinueRun", target: "game",          action: () => { if (hasResumableRun()) resumeRun(); else startGame(); } },
  { id: "btnShop",      target: "shopOverlay",     action: () => { sfx.select(); openShop("boosters"); } },
  { id: "btnDailyHome", target: "dailyOverlay",    action: () => { sfx.select(); maybeAskNotificationPermission(); dailyUI.open("streak"); } },
  { id: "btnSettings",  target: "settingsOverlay", action: () => { sfx.select(); ScreenMgr.open("settingsOverlay"); } },
  { id: "menuGoldChip", target: "shopOverlay:packs", action: () => { sfx.select(); openShop("packs"); } }
];
for (const r of HOME_MENU_ROUTES) safeClick($(r.id), r.action);
console.log("[ROUTES] " + HOME_MENU_ROUTES.map(r => `${r.id}->${r.target}`).join(" | "));

// (btnGoShop kaldırıldı — lose ekranı sadeleştirildi, paket şeridi mağazayı açıyor)
safeClick($("btnShopBack"), closeShop);
safeClick($("btnSkinClose"), closeSkinModal);
safeClick($("btnBgClose"), closeBgModal);
safeClick($("btnRestore"), async () => { const ok = await iap.restore(); toast(ok ? t("restored") : (iap._lastError || "—")); renderShop(); updateHUD(); });
safeClick($("btnSettingsRestore"), async () => { const ok = await iap.restore(); toast(ok ? t("restored") : (iap._lastError || "—")); });

// Delegated [data-iap] click handler (Starter Pack card)
document.addEventListener("click", async e => {
  if (ScreenMgr.isLocked()) return;
  const iapBtn = e.target.closest("[data-iap]");
  if(!iapBtn) return;
  e.preventDefault(); e.stopPropagation();
  const key = iapBtn.dataset.iap;
  console.log(`[SHOP] delegated IAP click key=${key}`);
  const ok = await iap.buy(key);
  if(ok){
    sfx.shopBuy(); toast("✅ " + t("owned"));
    updateHUD(); refreshBoosterStates(); renderShop();
  } else {
    toast(iap._lastError || "—");
  }
});

function syncModeUI(){
  const mode = save.gameMode || "endless";
  const bE = $("btnModeEndless"), bL = $("btnModeLevels"), bV = $("btnModeEvo");
  if (bE) { bE.classList.toggle("active", mode === "endless"); bE.textContent = "♾️ " + t("modeEndless"); }
  if (bL) { bL.classList.toggle("active", mode === "levels");  bL.textContent = `🎯 ${t("modeLevels")} ${save.levelModeLevel || 1}`; }
  if (bV) { bV.classList.toggle("active", mode === "evo");     bV.textContent = "🥚 " + t("modeEvo"); }
  const evoDesc = $("modeEvoDesc");
  if (evoDesc) {
    evoDesc.textContent = mode === "evo" ? t("modeEvoDesc") : "";
    evoDesc.classList.toggle("show", mode === "evo");
  }
}
safeClick($("btnModeEndless"), () => { save.gameMode = "endless"; persist(); sfx.select(); syncModeUI(); applyEvoDragonVisual(); });
safeClick($("btnModeLevels"),  () => { save.gameMode = "levels";  persist(); sfx.select(); syncModeUI(); applyEvoDragonVisual(); });
safeClick($("btnModeEvo"),     () => { save.gameMode = "evo";     persist(); sfx.select(); syncModeUI(); applyEvoDragonVisual(); });

// Right-Edge Static Toy-Brick Rewarded Offer Toast (All Modes, ~5 min interval, thumb height, zero wobble, top-right X!)
const TOAST_OFFERS = [
  { booster: "hammer",     icon: "🔨", cls: "toast-red" },
  { booster: "dragonFire", icon: "🔥", cls: "toast-orange" },
  { booster: "rotate",     icon: "🔄", cls: "toast-blue" },
  { booster: "refresh",    icon: "✨", cls: "toast-purple" }
];
let adToastTimer = (ECONOMY.toastOffer?.firstDelaySec || 120);
let adToastVisibleLeft = 0;
let adToastIdx = 0;
let adToastCurOffer = null;
function hideAdOfferToast(){
  adToastVisibleLeft = 0;
  adToastCurOffer = null;
  const el = $("adOfferToast");
  if (el) el.classList.remove("show");
}
function showAdOfferToast(forceIdx = -1){
  const el = $("adOfferToast");
  if (!el) return false;
  if (!ads.isRewardedReady()) return false;
  const idx = forceIdx >= 0 ? (forceIdx % TOAST_OFFERS.length) : (adToastIdx++ % TOAST_OFFERS.length);
  const offer = TOAST_OFFERS[idx];
  const adSt = getBoosterAdState(offer.booster);
  if (!adSt.allowed) return false;
  const grantN = ECONOMY.toastOffer?.rewardCount ?? ECONOMY.rewardedAds?.featureGrantCount ?? 1;
  adToastCurOffer = offer;
  adToastVisibleLeft = (ECONOMY.toastOffer?.visibleSec || 18);
  el.classList.remove("toast-red", "toast-orange", "toast-blue", "toast-purple");
  el.classList.add(offer.cls);
  if ($("toastAdIcon")) $("toastAdIcon").textContent = offer.icon;
  if ($("toastAdTitle")) $("toastAdTitle").textContent = t("toastOfferTitle", { n: grantN, item: t(offer.booster) });
  if ($("btnToastAdWatch")) $("btnToastAdWatch").textContent = t("toastAdWatch", { n: grantN });
  el.classList.add("show");
  return true;
}
safeClick($("btnToastAdClose"), () => { sfx.uiClose(); hideAdOfferToast(); });
safeClick($("btnToastAdWatch"), async () => {
  const offer = adToastCurOffer;
  if (!offer) return;
  if (ads.rewardedStatus() === "showing") { toast(t("loading")); return; }
  hideAdOfferToast();
  const ok = await ads.showRewarded("toast_" + offer.booster);
  if (ok) {
    const g = addFeatureViaAd(offer.booster);
    if (g.ok) {
      sfx.coin();
      refreshBoosterStates();
      updateHUD();
      toast(`🎁 +${g.granted} ${t(offer.booster)}!`);
    } else {
      toast(g.reason === "feature_cap" ? t("dailyLimitReached") : t("notReady"));
    }
  } else {
    toast(t("notReady"));
  }
});

// Share Score Card button (Game Over & Level Clear — awards small daily gold bonus!)
async function handleShareClick(){
  sfx.select();
  ev.shareTap && ev.shareTap();
  const res = await shareScoreCard({
    score: state === "playing" || state === "over" ? score : best,
    best,
    grid: state === "playing" || state === "over" ? grid : null,
    beatText: t("beatMyRecord"),
    bestLabel: t("best"),
    shareTitle: t("shareBtn"),
    isRtl: isRTL()
  });
  if (res.ok) {
    const rw = claimShareReward();
    if (rw.ok) {
      sfx.coin();
      updateHUD();
      if ($("btnGoShare")) $("btnGoShare").textContent = "📤";
      toast(`📤 ${t("shareReady")} +${fmtNum(rw.gold)} 🪙`);
    } else {
      toast("📤 " + t("shareReady"));
    }
  } else if (!String(res.reason || "").toLowerCase().includes("cancel")) {
    toast(t("shareFailed"));
  }
}
safeClick($("btnGoShare"), handleShareClick);
safeClick($("btnLvlShare"), handleShareClick);

// Item 10: Map-free Level Complete handlers (Interstitial every 4 levels!)
safeClick($("btnNextLevel"), async () => {
  sfx.select();
  const pendingCount = window.__pendingLevelInterstitial || 0;
  window.__pendingLevelInterstitial = 0;
  if (pendingCount > 0) await ads.showLevelInterstitial(pendingCount);
  levelClearShown = false;
  ScreenMgr.close("levelClearOverlay", { noLock: true });
  startGame();
});
safeClick($("btnLvlMenu"), () => {
  levelClearShown = false;
  sfx.select();
  showMenu();
});

// Item 3: Settings -> Dragon House Sign Name (local-only, max 14 chars, profanity-filtered!)
safeClick($("btnSaveHouseName"), () => {
  const inp = $("inpHouseName");
  if (!inp) return;
  const res = sanitizeHouseName(inp.value, t("houseDefaultName"), 14);
  if (res.rejected) {
    save.dragonHouseName = "";
    inp.value = "";
    persist(true);
    syncDragonHouseVisuals();
    sfx.invalid();
    toast("⚠️ " + t("houseNameRejected"));
  } else {
    save.dragonHouseName = res.empty ? "" : res.value;
    inp.value = save.dragonHouseName;
    persist(true);
    syncDragonHouseVisuals();
    sfx.coin();
    toast("🏰 " + t("houseNameSaved"));
  }
});

// Battery Saver toggle in Settings (also throttles dragon flight frequency!)
safeClick($("btnTogglePowerSaver"), () => {
  save.batterySaverManual = !save.batterySaverManual;
  powerSaver = !!save.batterySaverManual;
  persist(true);
  sfx.select();
  syncToggles();
});

safeClick($("btnRetry"), async () => {
  sfx.select();
  await ads.showInterstitial(lastRunWasBest);
  startGame();
});
safeClick($("btnGoMenu"), async () => {
  sfx.select();
  await ads.showInterstitial(lastRunWasBest);
  showMenu();
});
safeClick($("btnPause"), () => {
  if(state !== "playing") return;
  paused = !paused;
  if(paused) ScreenMgr.open("pauseOverlay", { force: true });
  else ScreenMgr.close("pauseOverlay");
});
safeClick($("btnResume"), () => { paused = false; ScreenMgr.close("pauseOverlay"); });
safeClick($("btnQuitAsk"), () => ScreenMgr.open("quitConfirmOverlay", { replace: true, force: true }));
safeClick($("btnQuitStay"), () => {
  ScreenMgr.close("quitConfirmOverlay");
  ScreenMgr.open("pauseOverlay", { force: true });
});
safeClick($("btnQuit"), () => { paused = false; ScreenMgr.close("quitConfirmOverlay"); gameOver(); });
safeClick($("hudGoldChip"), () => { sfx.select(); openShop("packs"); });
safeClick($("btnSound"), () => {
  const anyOn = (save.sound !== false) || (save.music !== false);
  const nextOn = !anyOn;
  save.sound = nextOn;
  save.music = nextOn;
  if (nextOn) {
    if ((save.sfxVol ?? 0.7) < 0.05) save.sfxVol = 0.7;
    if ((save.musicVol ?? 0.7) < 0.05) save.musicVol = 0.7;
  }
  persist();
  syncToggles();
  if (nextOn) sfx.select();
});

safeClick($("btnSettingsBack"), () => ScreenMgr.close("settingsOverlay"));
safeClick($("btnReset"), () => { resetSave(); location.reload(); });

function syncToggles(){
  const snd = save.sound !== false;
  const mus = save.music !== false;
  const hap = save.haptics !== false;
  const sVol = Math.round((save.sfxVol ?? 0.7) * 100);
  const mVol = Math.round((save.musicVol ?? 0.7) * 100);
  setSfxVolume(snd ? (save.sfxVol ?? 0.7) : 0);
  setMuted(!snd);
  setMusicVolume(mus ? (save.musicVol ?? 0.7) : 0);
  setMusicEnabled(mus);
  if ($("togSound")) {
    $("togSound").classList.toggle("off", !snd);
    $("togSound").querySelector(".ic").textContent = snd ? "🔊" : "🔇";
  }
  if ($("btnSound")) $("btnSound").textContent = (snd || mus) ? "🔊" : "🔇";
  if ($("togMusic")) $("togMusic").classList.toggle("off", !mus);
  if ($("togHaptics")) $("togHaptics").classList.toggle("off", !hap);
  if ($("rngSfx")) $("rngSfx").value = String(snd ? sVol : 0);
  if ($("valSfx")) $("valSfx").textContent = `${snd ? sVol : 0}%`;
  if ($("rngMusic")) $("rngMusic").value = String(mus ? mVol : 0);
  if ($("valMusic")) $("valMusic").textContent = `${mus ? mVol : 0}%`;
  if ($("btnToggleHaptics")) {
    $("btnToggleHaptics").textContent = `📳 ${t("haptics")}: ${hap ? t("on") : t("off")}`;
    $("btnToggleHaptics").className = `brick-btn brick-${hap ? "green" : "slate"} small studs-2`;
  }
  if ($("btnTogglePowerSaver")) {
    $("btnTogglePowerSaver").textContent = powerSaver ? t("batterySaverOn") : t("batterySaverOff");
    $("btnTogglePowerSaver").className = `brick-btn brick-${powerSaver ? "green" : "slate"} small studs-2`;
  }
}
if ($("rngSfx")) $("rngSfx").addEventListener("input", e => {
  const v = Number(e.target.value) / 100;
  save.sfxVol = v; save.sound = v > 0.01;
  persist(); syncToggles();
});
if ($("rngMusic")) $("rngMusic").addEventListener("input", e => {
  const v = Number(e.target.value) / 100;
  save.musicVol = v; save.music = v > 0.01;
  persist(); syncToggles();
});
safeClick($("btnToggleHaptics"), () => {
  save.haptics = save.haptics === false;
  persist(); syncToggles();
  if (save.haptics) haptic(18, true);
});
$("togSound").onclick = () => { save.sound = save.sound === false; persist(); syncToggles(); };
$("togMusic").onclick = () => { save.music = save.music === false; persist(); syncToggles(); };
$("togHaptics").onclick = () => { save.haptics = save.haptics === false; persist(); syncToggles(); };

// ---------------- Item 5: 13-Language i18n Picker with Crisp Inline SVG Flags (< 6 KB, Zero Broken Emojis!) ----------------
function buildLangRow(el){
  if (!el) return;
  el.innerHTML = "";
  const cur = getLang();
  for(const l of LANGS){
    const meta = LOCALE_META.find(m => m.code === l) || { label: l, rtl: false };
    const b = document.createElement("button");
    b.className = "lang" + (cur === l ? " active" : "");
    b.dir = meta.rtl ? "rtl" : "ltr";
    b.innerHTML = `<span class="flag-ic">${FLAG_SVG[l] || ""}</span><span>${meta.label}</span>`;
    b.onclick = () => {
      setLang(l);
      save.lang = l;
      ev.languageChange && ev.languageChange(l);
      persist();
      shopDirty = true;
      applyLang();
      buildLangRow($("langRow"));
      buildLangRow($("pauseLangRow"));
      renderShop();
      dailyUI.render();
    };
    el.appendChild(b);
  }
}
function applyLang(){
  document.title = GAME_CONFIG.name;
  if ($("m_title")) $("m_title").textContent = GAME_CONFIG.name;
  if ($("bootTitle")) $("bootTitle").textContent = GAME_CONFIG.name;
  if ($("bootLoading")) $("bootLoading").textContent = t("loading");
  syncHomeActions();
  if ($("lblMenuShop")) $("lblMenuShop").textContent = t("shop");
  if ($("lblMenuDaily")) $("lblMenuDaily").textContent = t("daily");
  if ($("lblMenuShare")) $("lblMenuShare").textContent = t("shareBtn");
  if ($("lblMenuSettings")) $("lblMenuSettings").textContent = t("settings");
  if ($("lblHouseName")) $("lblHouseName").textContent = "🏰 " + t("houseNameLabel");
  if ($("houseNameHelp")) $("houseNameHelp").textContent = t("houseNameHelp");
  if ($("inpHouseName")) $("inpHouseName").placeholder = t("houseNamePlaceholder");
  if ($("btnSaveHouseName")) $("btnSaveHouseName").textContent = t("saveBtn");
  if ($("btnTogglePowerSaver")) $("btnTogglePowerSaver").textContent = powerSaver ? t("batterySaverOn") : t("batterySaverOff");
  if ($("lvlClearTitle")) $("lvlClearTitle").textContent = t("levelCleared");
  if ($("btnLvlShare")) $("btnLvlShare").textContent = "📤 " + t("shareBtn");
  syncDragonHouseVisuals();
  applyProfileFrameVisuals();
  if ($("btnRetry")) $("btnRetry").textContent = "▶ " + t("newGame");
  if ($("btnGoShop")) $("btnGoShop").textContent = "🛒 " + t("shop");
  if ($("go_title")) $("go_title").textContent = t("gameOver");
  if ($("s_title")) $("s_title").textContent = t("shop");
  if ($("btnRestore")) $("btnRestore").textContent = "↻ " + t("restore");
  if ($("set_title")) $("set_title").textContent = t("settings");
  if ($("set_langLbl")) $("set_langLbl").textContent = t("language");
  if ($("btnPrivacyPolicy")) $("btnPrivacyPolicy").textContent = "🔒 " + t("privacy");
  if ($("btnAdPrefs")) $("btnAdPrefs").textContent = "⚙️ " + t("adPrefs");
  if ($("btnSettingsRestore")) $("btnSettingsRestore").textContent = "↻ " + t("restore");
  if ($("btnReset")) $("btnReset").textContent = "🗑 " + t("resetSave");
  if ($("p_title")) $("p_title").textContent = t("paused");
  if ($("lblSound")) $("lblSound").textContent = t("sound");
  if ($("lblMusic")) $("lblMusic").textContent = t("music");
  if ($("lblSetSfx")) $("lblSetSfx").textContent = t("sound");
  if ($("lblSetMusic")) $("lblSetMusic").textContent = t("music");
  if ($("lblHaptics")) $("lblHaptics").textContent = t("haptics");
  if ($("btnResume")) $("btnResume").textContent = "▶ " + t("resume");
  if ($("btnQuitAsk")) $("btnQuitAsk").textContent = "🚪 " + t("quit");
  if ($("quitWarnTxt")) $("quitWarnTxt").textContent = t("quitWarn");
  if ($("btnQuitStay")) $("btnQuitStay").textContent = t("stay");
  if ($("btnQuit")) $("btnQuit").textContent = t("quit");
  if ($("pfTitle")) $("pfTitle").textContent = t("perfectTitle");
  if ($("btnPerfectX2")) $("btnPerfectX2").textContent = "▶ " + t("perfectX2");
  if ($("btnRefillNo")) $("btnRefillNo").textContent = t("noThanks");
  if ($("btnSpaceDismiss")) $("btnSpaceDismiss").textContent = t("noThanks");
  BOOSTER_NAMES.forEach((n, idx) => {
    const b = document.querySelector(`#boosterDock [data-boost-idx="${idx}"]`);
    if (b) b.setAttribute("aria-label", t(n));
  });
  syncModeUI();
  updateHUD();
  buildLangRow($("langRow"));
  buildLangRow($("pauseLangRow"));
  syncToggles();
  if (typeof dailyUI !== "undefined" && dailyUI) {
    dailyUI.render();
    dailyUI.refreshAdFreeBadges();
  }
}

// ---------------- pointer events ----------------
const cv = renderer.domElement;
cv.addEventListener("pointerdown", onPointerDown);
cv.addEventListener("pointermove", onDragMove);
window.addEventListener("pointerup", onPointerUp);
const _abortDrag = (e) => {
  if (e && e.pointerId !== undefined && activePointerId !== null && e.pointerId !== activePointerId) return;
  activePointerId = null; pendingDrag = null; rotateTouch = null;
  try { if (e && e.pointerId !== undefined) cv.releasePointerCapture(e.pointerId); } catch (_) {}
  if (drag) cancelDrag();
};
cv.addEventListener("pointercancel", _abortDrag);
cv.addEventListener("lostpointercapture", _abortDrag);
window.addEventListener("blur", () => { if (drag) cancelDrag(); activePointerId = null; });

// Item 9: Score trophy triple-tap measurement HUD REMOVED completely (zero in-game perf overlay for users!)
let perfHudOn = false;
const perfHudEl = $("perfHud");
if (perfHudEl) perfHudEl.classList.remove("show");

// ---------------- resize / orientationchange / loop ----------------
function resize(){
  const { w, h } = getViewportSize();
  renderer.setSize(w, h);
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
  if (composer) composer.setSize(w, h);
  fitToScreen(0.01);
  if (preview && $("skinPreviewOverlay")?.classList.contains("show")) preview.resize();
}
window.addEventListener("resize", resize);
window.addEventListener("orientationchange", () => setTimeout(resize, 120));
resize();

const clock = new THREE.Clock();
let menuT = 0;
// Device quality profile + strictly consistent dynamic resolution (profile & DPR cap ALWAYS stay in sync!)
let qualityProfile = INITIAL_PROFILE;
let dynDpr = profileMaxDpr(qualityProfile);
// Development-only A/B params: ?dpr=N and ?nobg.
if (import.meta.env.DEV) {
  const qs = _urlParams;
  const dq = parseFloat(qs.get("dpr") || "");
  if (dq > 0) dynDpr = Math.min(dq, window.devicePixelRatio || 1);
  if (qs.has("nobg")) { const fx = document.getElementById("bgFX"); if (fx) fx.style.display = "none"; }
}
let benchDone = !!getSavedQualityProfile();
const DPR_LOCK = import.meta.env.DEV && parseFloat(_urlParams.get("dpr") || "") > 0;
let benchFrames = 0, benchTime = 0;
let fpsFrames = 0, fpsAcc = 0, worstDt = 0, perfHudAcc = 0, perfLogged = false;
let lowFpsStreak = 0, highFpsStreak = 0;
let idleSkipDone = false;
let _frameAccum = 0;

// Item 8: Battery-saver detection — Battery Status API when available; <20% & unplugged => 30 FPS cap + halved particles
let powerSaver = false;
try {
  if (navigator.getBattery) {
    navigator.getBattery().then(b => {
      const upd = () => { powerSaver = (b.level < 0.2 && !b.charging); console.log(`[PERF] powerSaver=${powerSaver} (battery ${(b.level*100)|0}% charging=${b.charging})`); };
      upd();
      b.addEventListener("levelchange", upd);
      b.addEventListener("chargingchange", upd);
    }).catch(() => {});
  }
} catch(_) {}

// Item 8b: Automatic First-5-Seconds Gameplay Frame-Time Spike Monitor (target worst < 40ms!)
const first5s = { active: false, elapsed: 0, frames: 0, totalMs: 0, maxMs: 0, spikes40: 0, done: false };
// Item 5: Top-20 worst-frame recorder with event-phase tags (exposed via __rb.spikeReport)
const spikeTop = []; // sorted desc by ms, cap 20
function spikeTag(){
  return activeRockets.length || lineBurst.isActive() ? "clear_burst"
    : dragonMelt.isActive() ? "melt"
    : hammerSmash.isActive() ? "hammer"
    : (trayBusy ? "tray_refill" : (drag ? "drag" : (movePerfActive ? `move#${moveCount}` : "idle")));
}
function recordSpike(ms){
  const e = { ms: +ms.toFixed(1), tag: spikeTag(), t: +clock.elapsedTime.toFixed(1) };
  if (spikeTop.length < 20 || ms > spikeTop[spikeTop.length - 1].ms) {
    spikeTop.push(e); spikeTop.sort((a, b) => b.ms - a.ms);
    if (spikeTop.length > 20) spikeTop.length = 20;
  }
}
function resetFirst5sMonitor(){
  first5s.active = true; first5s.elapsed = 0; first5s.frames = 0;
  first5s.totalMs = 0; first5s.maxMs = 0; first5s.spikes40 = 0; first5s.done = false;
}

function applyQualityProfile(p, persistProfile = true){
  qualityProfile = p;
  document.body.classList.toggle("low-profile", p === "low");
  const maxD = profileMaxDpr(p);
  if (!DPR_LOCK) dynDpr = maxD;
  renderer.setPixelRatio(effDpr());
  const wantShadow = !IS_MOBILE_GPU && p !== "low" && !(import.meta.env.DEV && _urlParams.has("noshadow"));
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
  // Item 1 fix: while the 3D shop preview overlay is up the render loop must stay alive —
  // previewLive renders ONLY the scissored stage (main scene stays paused). Without this
  // the shopOverlay entry froze the loop and previews showed a stale/black stage.
  const skinPrev = $("skinPreviewOverlay");
  const previewUp = !!(skinPrev && skinPrev.classList.contains("show"));
  return !!window.__adOpen || document.hidden || paused ||
    (!previewUp && $("shopOverlay").classList.contains("show")) ||
    $("bgPreviewOverlay").classList.contains("show") ||
    $("dailyOverlay").classList.contains("show") ||
    $("privacyOverlay").classList.contains("show") ||
    $("adPrefsOverlay").classList.contains("show") ||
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
      // Mobile: warmup jank must never demote to blurry "low" — only truly weak hardware gets low;
      // everything else stays "mid" (native DPR) and the live FPS governor handles real slowdowns.
      const picked = IS_MOBILE_GPU
        ? ((cores <= 4 && mem <= 2) ? "low" : "mid")
        : ((bFps < 28 || (cores <= 4 && mem <= 2)) ? "low" : (bFps < 50 ? "mid" : "high"));
      applyQualityProfile(picked, false); // auto-bench must NEVER persist — one cold boot can't lock the device to blurry "low" forever
    }
  }

  // Log frame-time spikes (> 32ms) with exact cause tag when ?debug is active
  if (rawDt > 0.028 && rawDt < 0.5) recordSpike(rawDt * 1000);
  if (perfHudOn && rawDt > 0.032 && rawDt < 0.5) {
    console.log(`[SPIKE] ${(rawDt * 1000).toFixed(1)}ms phase=${spikeTag()}`);
  }

  // Item 8b: Sample first 5 seconds of gameplay for frame-time spikes (>40ms)
  if (first5s.active && state === "playing" && !paused && rawDt < 0.5) {
    const ms = rawDt * 1000;
    first5s.elapsed += rawDt;
    first5s.frames++;
    first5s.totalMs += ms;
    if (ms > first5s.maxMs) first5s.maxMs = ms;
    if (ms > 40) first5s.spikes40++;
    if (first5s.elapsed >= 5.0) {
      first5s.active = false;
      first5s.done = true;
      const avg = first5s.totalMs / Math.max(1, first5s.frames);
      console.log(`[PERF-5S] frames=${first5s.frames} avg=${avg.toFixed(1)}ms max=${first5s.maxMs.toFixed(1)}ms spikes>40ms=${first5s.spikes40}`);
    }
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
  let logPerfAfterRender = false;
  let perfFpsSample = 60;
  if (fpsAcc >= 1.0) {
    const fps = fpsFrames / fpsAcc;
    fpsFrames = 0; fpsAcc = 0; worstDt = 0;
    if (!perfLogged && state === "playing") {
      perfLogged = true;
      logPerfAfterRender = true;
      perfFpsSample = fps;
    }
    const minPhoneDpr = Math.min(window.devicePixelRatio || 1, IS_MOBILE_GPU ? 2.0 : 1.5);
    const maxPhoneDpr = profileMaxDpr(qualityProfile);
    // CRITICAL: only judge FPS while the 60fps gameplay cap is active — menu/power-saver runs at a
    // deliberate 30fps cap, which would falsely read as "slow" and degrade DPR into permanent blur!
    if (state !== "playing" || powerSaver) {
      lowFpsStreak = 0; highFpsStreak = 0;
      // Menus run at a deliberate 30fps cap — plenty of headroom, so restore full sharpness there.
      if (!DPR_LOCK && dynDpr < maxPhoneDpr) {
        dynDpr = maxPhoneDpr;
        renderer.setPixelRatio(effDpr());
        markDirty();
      }
    } else if (fps < 42) {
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
          // Session-only downstep: do NOT demote qualityProfile — profile cap stays native,
          // dynDpr alone governs sharpness so menus can restore full res.
        }
      }
    } else if (fps >= 56 && !DPR_LOCK) {
      highFpsStreak++;
      lowFpsStreak = 0;
      const devCeil = Math.min(window.devicePixelRatio || 1, maxPhoneDpr);
      if (highFpsStreak >= 4 && dynDpr < devCeil) {
        highFpsStreak = 0;
        dynDpr = Math.min(devCeil, Math.round((dynDpr + 0.15) * 100) / 100);
        renderer.setPixelRatio(effDpr());
        markDirty();
      }
    } else {
      lowFpsStreak = 0;
      highFpsStreak = 0;
    }
  }

  // Track per-clear-FX frame-time while any line-clear animation is playing
  if ((activeRockets.length > 0 || lineBurst.isActive() || atlasParticles.isActive()) && activeClearStyleIdx >= 0 && rawDt < 0.25) {
    const st = clearFxStats[activeClearStyleIdx];
    const ms = rawDt * 1000;
    st.frames++; st.totalMs += ms;
    if (ms > st.maxMs) st.maxMs = ms;
  }

  tickCellLanding(dt);

  // Briefly slows clear FX only; pointer and drag updates continue at full speed.
  let fxDt = dt;
  if (hitStopT > 0) {
    hitStopT = Math.max(0, hitStopT - dt);
    fxDt = dt * 0.12;
  }

  // Update ONLY active pools (zero wasted CPU/GPU cycles when idle!)
  updateActiveRockets(fxDt);
  updateScorePops(dt);
  updatePerfectFX(dt);
  if (rocketParticles.isActive()) rocketParticles.update(fxDt);
  if (atlasParticles.isActive()) atlasParticles.update(fxDt, getViewportSize().h, effDpr());
  if (dragonMelt.isActive()) dragonMelt.update(fxDt);
  if (hammerSmash.isActive()) hammerSmash.update(fxDt);
  if (lineBurst.isActive()) lineBurst.update(fxDt);
  // Process pointermove math inside rAF + silky lerp (ZERO mesh raycast, ZERO allocations!)
  const _dragT0 = drag ? performance.now() : 0;
  processDragInFrame();
  if (drag && dragGroup.visible) {
    dragGroup.position.copy(drag.targetPos); // 1:1 direct zero-lag finger tracking!
    markDirty();
  }
  if (drag) {
    const _dragT1 = performance.now();
    dragJSAcc += _dragT1 - _dragT0; dragJSN++;
    if (_dragT1 - _dragT0 > dragJSMax) dragJSMax = _dragT1 - _dragT0;
  }
  // Item 4: Smoothly dim unplaceable tray pieces (ZERO allocations, ZERO extra draw calls) + subtle rotate-hint pulse!
  let trayVisualAnimating = false;
  for (let i = 0; i < 3; i++) {
    const st = traySlotState[i];
    const mat = traySlotMats[i];
    if (!tray[i]) continue;
    const targetDim = st.canFit ? 0 : 1;
    if (Math.abs(st.dimLerp - targetDim) > 0.005) {
      st.dimLerp += (targetDim - st.dimLerp) * Math.min(1, dt * 10);
      if (Math.abs(st.dimLerp - targetDim) <= 0.005) st.dimLerp = targetDim;
      _tmpLerpCol.copy(st.baseCol).lerp(_dimGrayCol, st.dimLerp * 0.72);
      mat.color.copy(_tmpLerpCol);
      mat.opacity = 1.0 - st.dimLerp * 0.44;
      trayVisualAnimating = true;
    }
    if (st.canFitRot) {
      mat.emissiveIntensity = st.baseEmissiveInt + (0.08 + 0.14 * Math.abs(Math.sin(t * 3.8 + i)));
      trayVisualAnimating = true;
    } else if (!rotateState && Math.abs(mat.emissiveIntensity - st.baseEmissiveInt) > 0.01) {
      mat.emissiveIntensity = st.baseEmissiveInt;
    }
  }

  // Item 2: Rotate mode 10s inactivity countdown, corner tag projection & gentle piece glow!
  if (rotateState) {
    if (!drag && !rotateAnimating) {
      const prevSec = Math.ceil(rotateState.timer);
      rotateState.timer -= dt;
      const curSec = Math.max(0, Math.ceil(rotateState.timer));
      if (curSec !== prevSec && curSec > 0) {
        showBoosterRibbon("rotate", ` (${curSec}s)`);
      }
      if (rotateState.timer <= 0) {
        endRotateMode("timeout_10s");
      }
    }
    if (rotateState && !rotateAnimating) {
      for(let i = 0; i < 3; i++){
        const o = trayObjs[i];
        const isAllowed = rotateState.lockedSlot < 0 || rotateState.lockedSlot === i;
        if(o && o.group.visible && !o.rising && isAllowed){
          const pulse = Math.abs(Math.sin(t * 6.5 + i * 0.9));
          o.group.position.y = o.baseY + 0.03 + pulse * 0.06;
          o.group.scale.setScalar(1.0 + pulse * 0.08);
          traySlotMats[i].emissiveIntensity = traySlotState[i].baseEmissiveInt + 0.14 + pulse * 0.14;
        }
      }
      updateRotTags(true);
      markDirty();
    }
  }

  const camMoving = camRig.pos.distanceToSquared(camGoal.pos) > 1e-4 || camRig.tgt.distanceToSquared(camGoal.tgt) > 1e-4;
  // Fever countdown, right-edge toast offer timer (all modes, ~5 min interval), idle dragon & autonomous roaming
  if (state === "playing") {
    tickFever(dt);
    tickFeverBoardFx(t, dt);
    // Removed 2.5s rAF saveRunSnapshot() stall — snapshots now flush ONLY on placement/pause/pagehide!
    if (!paused) {
      if (adToastVisibleLeft > 0) {
        adToastVisibleLeft -= dt;
        if (adToastVisibleLeft <= 0) hideAdOfferToast();
      } else if (!drag && !hammerBusy && !rotateState && ScreenMgr.stack.length === 0) {
        adToastTimer -= dt;
        if (adToastTimer <= 0) {
          adToastTimer = (ECONOMY.toastOffer?.intervalSec || 300);
          showAdOfferToast();
        }
      }
    }
    if (!paused && !drag && !hammerBusy && !activeRockets.length && !rotateState) {
      idlePlaceTimer += dt;
      if (idlePlaceTimer >= 6.0) {
        idlePlaceTimer = -2.2;
        voxelDragon.triggerAngry(rocketParticles);
        sfx.angry();
        cameraShake(0.65);
        haptic([35, 45, 35], save.haptics !== false);
        markDirty();
      }
    }
    if (!hammerBusy && !trayBusy) {
      if (voxelDragon.maybeRoam(dt, true, !!drag, qualityProfile === "low" || powerSaver)) markDirty();
    }
  }
  dragonHouse.update(t);

  // Item 6: While a shop skin preview is open the main scene render is paused —
  // the shared renderer only draws the tiny scissored preview stage (zero extra WebGL context).
  const previewLive = !!(preview && preview.isActive() && $("skinPreviewOverlay")?.classList.contains("show"));

  const vfxActive = activeRockets.length > 0 || lineBurst.isActive() || atlasParticles.isActive() || hammerSmash.isActive() || dragonMelt.isActive();
  window.__vfxBusy = vfxActive;
  const hasActivity = renderDirty || !!drag || dragGroup.visible || trayVisualAnimating || perfectFX.active || camZoomPulse > 0 || previewLive ||
    vfxActive || rocketParticles.isActive() || voxelDragon.isActive() ||
    !!rotateState || rotateAnimating || trayBusy || shakeT > 0 || animCellCount > 0 || camMoving;

  // Dragon ALWAYS stays visibly ALIVE (even while dragging blocks!), zero freeze!
  voxelDragon.update(dt, t);
  // CRITICAL FIX: NEVER throttle 60 FPS against (1/60) — a 16.5ms vsync frame is < 16.67ms and caused permanent 30fps judder!
  // Only apply frame-skipping when explicitly capped at 30 FPS (battery saver or menu idle).
  const capFps = (powerSaver || state !== "playing") ? 30 : 60;
  if (capFps < 60) {
    _frameAccum += rawDt;
    if (_frameAccum < (1 / capFps) - 0.002) return;
    _frameAccum = 0;
  }
  if (!hasActivity && (Math.floor(t * 30) === Math.floor((t - dt) * 30))) return;
  renderDirty = false;

  if (!previewLive) tickAnimatedSkinMaterials(dt, t, qualityProfile === "low", skinId); // preview ticks its own skin uniforms inside renderInScissor
  boardAPI.update(t);
  camera.position.copy(camRig.pos);
  if (camZoomPulse > 0) {
    camZoomPulse = Math.max(0, camZoomPulse - dt * 1.35);
    const zPulse = Math.sin(camZoomPulse * Math.PI) * 0.72;
    camera.position.addScaledVector(CAM_DIR, -zPulse);
  }
  camRig.tgt.lerp(camGoal.tgt, Math.min(1, dt * 3.2));
  if(shakeT > 0){
    shakeT = Math.max(0, shakeT - dt);
    camera.position.x += (Math.random() - 0.5) * 0.14 * shakeT * 3;
    camera.position.y += (Math.random() - 0.5) * 0.1 * shakeT * 3;
  }
  camera.lookAt(camRig.tgt);
  if (!drag && camMoving) layoutBoosters(); // only re-project 3D sockets when camera actually moved (0 wasted per-frame math!)
  const _renT0 = drag ? performance.now() : 0;
  if (logPerfAfterRender) renderer.info.reset();
  if (previewLive) {
    // CRITICAL FIX: Clear outer canvas TRANSPARENT (alpha=0) so #skinPreviewOverlay title/buttons stay 100% visible & clickable,
    // then scissor-render opaque 3D strictly inside #skinPreviewStage on the SINGLE shared renderer!
    renderer.setScissorTest(false);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, true, false);
    preview.renderInScissor(dt, t, qualityProfile === "low");
  } else if (composer) composer.render(dt);
  else renderer.render(scene, camera);
  if (logPerfAfterRender) {
    const rinfo = renderer.info.render;
    const { w, h } = getViewportSize();
    const line = `[PERF] ${w}x${h} drawCalls=${rinfo.calls} triangles=${rinfo.triangles} dpr=${dynDpr.toFixed(2)} msaa=${renderer.userData?.msaaSamples ?? 0} profile=${qualityProfile} fps=${perfFpsSample.toFixed(0)}`;
    console.log(line);
    if (import.meta.env.DEV && typeof location !== "undefined" && (location.search.includes("demo=") || location.search.includes("debug") || SIM_W)) {
      document.title = line;
    }
  }
  if (drag) {
    const _renT1 = performance.now();
    dragRenAcc += _renT1 - _renT0; dragRenN++;
    if (_renT1 - _renT0 > dragRenMax) dragRenMax = _renT1 - _renT0;
  }
}

// debug / test handle — STRICTLY stripped in production/release builds (Play compliance!)
if (import.meta.env.DEV) window.__rb = {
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
  save: () => save, canUndo: () => !!lastUndoSnap, undoUsed: () => undoUsedThisRun,
  doUndo: () => doUndo(),
  triggerPerfect: () => triggerPerfectClear(),
  debugGameOver: () => { if (state === "playing") gameOver(); return state; },
  transitions: () => transitionLog,
  openPreview: (k, id) => openPreview(k, id),
  openBgPreview: (id) => openBgPreview(id),
  setLangTest: (l) => { setLang(l); save.lang = l; applyLang(); renderShop(); },
  debugFillRow: (r = 7, color = 0) => { for(let c = 0; c < SIZE; c++){ grid[r][c] = (color + c) % 8; addCellMesh(c, r, (color + c) % 8); } updateHUD(); },
  debugLaunchRow: (r = 4, fxNum = 0) => {
    const cells = [];
    for(let c = 0; c < SIZE; c++){ grid[r][c] = c % 7; addCellMesh(c, r, c % 7); cells.push({ x: c, y: r }); }
    syncBoardBridges();
    const idx = (fxNum >= 1 && fxNum <= CLEAR_FX_LIST.length) ? (fxNum - 1) : -1;
    const used = rocketCells(cells, false, 320, idx);
    playClearFxHook(used, 1, false);
    return CLEAR_FX_LIST[used].name;
  },
  clearFxStats: () => clearFxStats.map(s => ({ id: s.id, name: s.name, frames: s.frames, avgMs: s.frames ? +(s.totalMs / s.frames).toFixed(2) : 0, maxMs: +s.maxMs.toFixed(2) })),
  first5s: () => ({ ...first5s, avgMs: first5s.frames ? +(first5s.totalMs / first5s.frames).toFixed(2) : 0 }),
  spikeReport: () => spikeTop.slice(),
  spikeReset: () => { spikeTop.length = 0; },
  screenStack: () => [...ScreenMgr.stack],
  debugRefill: () => refillTray(),
  debugHammer: (c, r) => { if (grid[r] && grid[r][c] >= 0) doHammerAt(c, r); return grid[r] ? grid[r][c] : null; },
  debugClaw: (c, r) => { if (grid[r] && grid[r][c] >= 0) doClawAt(c, r); return grid[r] ? grid[r][c] : null; },
  dragonState: () => voxelDragon.getBehaviorState(),
  dragonHouseTris: () => dragonHouse.triCount,
  setHouseName: (name) => {
    const res = sanitizeHouseName(name, t("houseDefaultName"), 14);
    save.dragonHouseName = res.rejected || res.empty ? "" : res.value;
    syncDragonHouseVisuals();
    return res;
  },
  openGoldShop: () => { openShop("goldshop"); },
  openChestTest: () => openMysteryChestWithGold(),
  testShareImage: () => shareScoreCard({ score: Math.max(score, best, 1280), best: Math.max(best, 1280), grid, beatText: t("beatMyRecord"), bestLabel: t("best"), isRtl: isRTL() }),
  testLevelWin: () => { save.gameMode = "levels"; runLinesCleared = getLevelTargetLines(save.levelModeLevel || 1); updateLevelHUD(); return checkLevelModeWin(); },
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

// ---------------- boot init (Item 8b: Time-Sliced Warm-Up during splash -> ZERO first-5s frame spikes!) ----------------
const nextFrame = () => new Promise(r => requestAnimationFrame(r));
(async function init(){
  try{ await loadSave(); }catch(_){}
  // One-time Audio V2 activation: ensures the new studio procedural SFX/BGM engine starts audible on upgrade (user can mute anytime!)
  if (!save._audioV2) {
    save._audioV2 = true;
    save.sound = true;
    save.music = true;
    persist();
  }
  if (save.batterySaverManual) powerSaver = true;
  // Defer native SDK init slightly so splash & WebGL boot NEVER stall on startup!
  // Heavy native init (UMP consent + MobileAds + Play Billing) is deferred AGAIN until the
  // player's first game actually starts — firing it at boot caused a visible mid-gameplay hitch
  // on first entry. A 5s fallback covers menu-only sessions (daily wheel etc.).
  setTimeout(() => { try{ Promise.resolve(analytics.init && analytics.init()).catch(()=>{}); }catch(_){} }, 450);
  setTimeout(scheduleHeavyNativeInit, 5000);
  // quit_point funnel event: app backgrounded mid-run (score, board fill %, session length) — once per hide
  let _quitLogged = false;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (state === "playing" && !_quitLogged) {
        _quitLogged = true;
        let filled = 0;
        for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (grid[r][c] !== -1) filled++;
        ev.quitPoint && ev.quitPoint(score, filled / (SIZE * SIZE), (Date.now() - (runStartTs || Date.now())) / 1000);
        analytics.breadcrumb && analytics.breadcrumb("quit_point mode=" + (save.gameMode || "endless"));
      }
    } else {
      _quitLogged = false;
      // Post-ad resume: force a layout/renderer reflow so overlays and canvas don't overlap
      requestAnimationFrame(() => { try { window.dispatchEvent(new Event("resize")); fitToScreen && fitToScreen(0.01); } catch(_){} });
    }
  });
  // Item 4: Auto-detect device language if not saved
  setLang(save.lang && LANGS.includes(save.lang) ? save.lang : "");
  applyLang();
  syncToggles();
  applyDragonColor();
  applyBoardSkinMaterials();
  syncBoardTheme(true);
  syncDragonHouseVisuals();
  applyProfileFrameVisuals();
  refreshBoosterStates();
  updateHUD();
  // Pre-build Shop & Daily Reward DOM once during boot so transitions take <100ms!
  renderShop();
  dailyUI.render();
  try {
    document.querySelectorAll("img").forEach(im => { if (im.decode) im.decode().catch(() => {}); });
  } catch (_) {}
  prebakeAudio();
  const bootStart = performance.now();
  try {
    // 1) Time-sliced pre-generation & caching of ALL piece shapes x 4 rotations (yield every 6 shapes so splash never hitches!)
    const shapeKeys = Object.keys(SHAPES);
    for (let si = 0; si < shapeKeys.length; si++) {
      let c = SHAPES[shapeKeys[si]];
      for (let r = 0; r < 4; r++) {
        getMergedPieceGeo(c, skinId);
        c = rotateCells(c);
      }
      if ((si + 1) % 6 === 0) {
        bootP = Math.max(bootP, Math.min(55, Math.round(((si + 1) / shapeKeys.length) * 55)));
        if (bootFill) bootFill.style.transform = `scaleX(${(bootP / 100).toFixed(2)})`;
        await nextFrame();
      }
    }

    // 2) Pre-upload textures to GPU via renderer.initTexture
    if (renderer.initTexture) {
      if (boardAPI.gridTex) renderer.initTexture(boardAPI.gridTex);
      if (CONTACT_SHADOW_MAT.map) renderer.initTexture(CONTACT_SHADOW_MAT.map);
      if (ghostEdgeTex) renderer.initTexture(ghostEdgeTex);
      if (atlasParticles.atlasTex) renderer.initTexture(atlasParticles.atlasTex);
      if (scene.environment) renderer.initTexture(scene.environment);
    }
    await nextFrame();

    // 3) Pre-compile all 10 block skin materials, per-slot tray materials & color variants
    const warm = new THREE.Scene();
    for (const skObj of SKIN_LIST) {
      const sk = skObj.id;
      for (let ci = 0; ci < BLOCK_COLORS.length; ci++) {
        blockMat(sk, ci);
        blockTopMat(sk, ci);
      }
      warm.add(new THREE.Mesh(BLOCK_GEO, blockMat(sk, 0)));
    }
    for (let i = 0; i < 3; i++) warm.add(new THREE.Mesh(BLOCK_GEO, traySlotMats[i]));
    renderer.compile(warm, camera);
    renderer.compile(scene, camera);
    bootP = 78; if (bootFill) bootFill.style.transform = "scaleX(0.78)";
    await nextFrame();

    // 4) REAL Mali-G51 GPU Warm-Up (spread across 3 rAF ticks so zero single-frame stall!)
    const warmInsts = [
      boardBodiesInst, boardStudsInst, boardBridgeXInst, boardBridgeZInst, boardBridgeDInst, boardShadowInst,
      ghostInst, ghostEdgeInst,
      rocketParticles.smokeMesh, rocketParticles.flameMesh,
      lineBurst.crumbMesh, lineBurst.sparkMesh, lineBurst.ringMesh,
      dragonMelt.pudMesh, dragonMelt.dripMesh
    ].filter(Boolean);
    _bDummy.position.set(0, BOARD_Y, 0);
    _bDummy.scale.setScalar(0.0001);
    _bDummy.updateMatrix();
    for (const im of warmInsts) {
      im.setMatrixAt(0, _bDummy.matrix);
      im.instanceMatrix.needsUpdate = true;
      im.count = 1;
    }
    dragGroup.visible = true; dragGroup.position.set(0, BOARD_Y, 0); dragGroup.scale.setScalar(0.0001);
    if (rocketPool[0]) { rocketPool[0].visible = true; rocketPool[0].position.set(0, BOARD_Y, 0); rocketPool[0].scale.setScalar(0.0001); }
    if (voxelDragon.firePts) voxelDragon.firePts.visible = true;
    if (dragonMelt.spPts) dragonMelt.spPts.visible = true;
    if (hammerSmash.hammer) { hammerSmash.hammer.visible = true; hammerSmash.hammer.position.set(0, BOARD_Y, 0); hammerSmash.hammer.scale.setScalar(0.0001); }
    if (voxelDragon.grabMesh) { voxelDragon.grabMesh.visible = true; voxelDragon.grabMesh.position.set(0, BOARD_Y, 0); voxelDragon.grabMesh.scale.setScalar(0.0001); }
    // Pre-warm transparent traySlotMats INSIDE the real lit scene so Mali-G51 compiles exact shader during splash (0ms on Play!)
    const warmTrayMesh = new THREE.Mesh(BLOCK_GEO, traySlotMats[0]);
    warmTrayMesh.position.set(0, BOARD_Y, 0);
    warmTrayMesh.scale.setScalar(0.0001);
    scene.add(warmTrayMesh);

    // Pre-warm Atlas billboard sprite shaders during splash (0ms compile on first explosion!)
    atlasParticles.emitAdd(0, BOARD_Y, 0, 0, 0, 0, TILE.GLOW, 0xffffff, 0xffffff, 0.01, 0.01, 0.01, 0, 0.08);
    atlasParticles.emitNorm(0, BOARD_Y, 0, 0, 0, 0, TILE.SMOKE, 0xffffff, 0xffffff, 0.01, 0.01, 0.01, 0, 0.08);
    atlasParticles.update(0.001, 800, 1.5);

    const t0 = performance.now();
    for (let f = 0; f < 3; f++) {
      if (composer) composer.render(0.016);
      else renderer.render(scene, camera);
      await nextFrame();
    }
    const warmMs = performance.now() - t0;
    scene.remove(warmTrayMesh);
    atlasParticles.add.count = 0; atlasParticles.add.geo.setDrawRange(0, 0);
    atlasParticles.norm.count = 0; atlasParticles.norm.geo.setDrawRange(0, 0);

    // Reset all warmed pools back to 0 / invisible cleanly
    for (const im of warmInsts) im.count = 0;
    dragGroup.visible = false; dragGroup.scale.setScalar(1);
    if (rocketPool[0]) { rocketPool[0].visible = false; rocketPool[0].scale.setScalar(1); }
    if (voxelDragon.firePts) voxelDragon.firePts.visible = false;
    if (dragonMelt.spPts) dragonMelt.spPts.visible = false;
    if (hammerSmash.hammer) { hammerSmash.hammer.visible = false; hammerSmash.hammer.scale.setScalar(1); }
    if (voxelDragon.grabMesh) { voxelDragon.grabMesh.visible = false; voxelDragon.grabMesh.scale.setScalar(1); }
    if (!benchDone) {
      benchDone = true;
      const cores = navigator.hardwareConcurrency || 4;
      const mem = navigator.deviceMemory || 4;
      // Never lock mid-tier phones to blurry "low" from cold shader-compile warmup! Start crisp "mid" (dpr=1.65) and let live FPS govern downstep.
      const picked = (cores <= 4 && mem <= 2) ? "low" : (IS_MOBILE_GPU || mem <= 4 ? "mid" : "high");
      applyQualityProfile(picked, false); // boot guess is a hint only — live FPS governs, never persist
    }
    console.log(`[PERF] boot=${(performance.now() - bootStart).toFixed(0)}ms warmup3=${warmMs.toFixed(1)}ms profile=${qualityProfile} dpr=${dynDpr.toFixed(2)}`);
  } catch (_) {}
  loop();
  requestAnimationFrame(() => requestAnimationFrame(bootDone));
  // Optional visual QA queries — strictly DEV builds ONLY (completely disabled in release!)
  if (import.meta.env.DEV && typeof location !== "undefined" && location.search.includes("demo=blocks")) {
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
  if (import.meta.env.DEV && typeof location !== "undefined" && location.search.includes("benchclearfx=1")) {
    setTimeout(async () => {
      bootDone();
      await new Promise(r => setTimeout(r, 350));
      startGame();
      await new Promise(r => setTimeout(r, 450));
      for (let fx = 1; fx <= CLEAR_FX_LIST.length; fx++) {
        window.__rb.debugLaunchRow(4, fx);
        await new Promise(r => setTimeout(r, 1150));
      }
      const stats = window.__rb.clearFxStats();
      const rinfo = renderer.info.render;
      const summary = stats.map(s => `${s.id}:${s.name}=${s.avgMs}/${s.maxMs}ms`).join(" | ");
      console.log(`[CLEARFX-BENCH] calls=${rinfo.calls} tris=${rinfo.triangles} :: ${summary}`);
      document.title = `BENCH_DONE calls=${rinfo.calls} tris=${rinfo.triangles} :: ${summary}`;
      if (perfHudEl) {
        perfHudEl.classList.add("show");
        perfHudEl.textContent = `BENCH calls=${rinfo.calls} tris=${rinfo.triangles}\n` + stats.map(s => `#${s.id} ${s.name}: avg=${s.avgMs}ms max=${s.maxMs}ms`).join("\n");
      }
    }, 300);
  }
  // Item 8: ?debug&perfectclear=1 test trigger — clears board to 100% empty and launches full Perfect Clear celebration!
  if (import.meta.env.DEV && typeof location !== "undefined" && location.search.includes("perfectclear=1")) {
    setTimeout(() => {
      bootDone();
      setTimeout(() => {
        startGame();
        setTimeout(() => {
          for (let c = 0; c < SIZE; c++) { grid[4][c] = c % 7; addCellMesh(c, 4, c % 7); }
          syncBoardBridges();
          afterPlacement(8);
        }, 450);
      }, 360);
    }, 300);
  }
  if (import.meta.env.DEV && typeof location !== "undefined" && location.search.includes("demo=rocket")) {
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
