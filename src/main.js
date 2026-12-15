// Rocket Block 3D — Block Blast endless mode on the Gumball Farm skeleton.
// 8x8 voxel board · 3-piece tray · full rows/cols rocket to the sky · voxel village.
import * as THREE from "three";
import { gsap } from "gsap";
import {
  makeRenderer, makeCamera, makeLights, buildBoard, buildVillage,
  buildGameBackdrop, buildBlockDragon, createDragonPreview, CELL, IS_MOBILE_GPU,
  clearBlockMatCache, applyStudioEnvironment, blockMat
} from "./world.js";
import { makePieceMesh, makeBlockMesh, makeRocketBlock, SKIN_LIST } from "./pieces.js";
import {
  SIZE, BLOCK_COLORS, makeTray, rotateCells, dims, emptyGrid, canPlace,
  hasAnyMove, findClears, scoreFor, crush3x3, clearRandom
} from "./blocks.js";
import {
  save, persist, resetSave, addGold, addBooster, useBooster, buyBooster,
  BOOSTER_PRICES, DRAGON_SKINS, getActiveSkin, isSkinOwned, unlockSkin, selectSkin,
  rentSkin, clearRentedSkin, getBlockSkin, isBlockSkinOwned, unlockBlockSkin,
  selectBlockSkin, fillPiggy, smashPiggy, ads, iap
} from "./save.js";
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
makeLights(scene);
buildGameBackdrop(scene);
const village = buildVillage(scene);
const boardAPI = buildBoard(scene);
const BOARD_Z = 2.2, BOARD_Y = 0.32;
boardAPI.group.position.set(0, BOARD_Y, BOARD_Z);

const GAME_TGT_V = new THREE.Vector3(0, 0.7, 2.3);
const MENU_TGT_V = new THREE.Vector3(0, 1.2, -1.0);
const camera = makeCamera();
const camRig = { pos: new THREE.Vector3(), tgt: MENU_TGT_V.clone() };
camRig.pos.set(0, 9, 14); camera.position.copy(camRig.pos);
let camGoal = { pos: camRig.pos.clone(), tgt: MENU_TGT_V.clone() };

function camTo(pos, tgt, dur = 0.9){
  camGoal = { pos: pos.clone(), tgt: tgt.clone() };
  gsap.to(camRig.pos, { x: pos.x, y: pos.y, z: pos.z, duration: dur, ease: "power2.inOut" });
}
// auto-fit: pick camera distance so `needW` world-half-width & `needH` half-height both fit any aspect
const CAM_DIR = new THREE.Vector3(0, 0.72, 0.7).normalize();
let camMode = "menu";
function frameCam(tgt, needW, needH, dur = 0.9){
  const aspect = innerWidth / innerHeight;
  const vHalf = Math.max(needH, needW / Math.max(0.2, aspect));
  const dist = (vHalf / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) * 1.02;
  camTo(tgt.clone().add(CAM_DIR.clone().multiplyScalar(dist)), tgt, dur);
}
function applyCamMode(){
  if(camMode === "game") frameCam(GAME_TGT_V, 4.0, 5.2, 0.01);
  else frameCam(MENU_TGT_V, 7.2, 5.6, 0.01);
}

// ---------------- audio gesture unlock ----------------
const unlockAudio = () => { initAudio(); window.removeEventListener("pointerdown", unlockAudio); };
window.addEventListener("pointerdown", unlockAudio);

// ---------------- state ----------------
const BOARD_W_PADS = (SIZE * CELL) / 2 + 0.6;
const PAD_LOCAL = [new THREE.Vector3(-1.5, 0, BOARD_W_PADS), new THREE.Vector3(0, 0, BOARD_W_PADS), new THREE.Vector3(1.5, 0, BOARD_W_PADS)];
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
let shakeT = 0;

const BOARD_GRP = new THREE.Group();
scene.add(BOARD_GRP);

function cellWorld(c, r, y = BOARD_Y){
  return new THREE.Vector3((c - (SIZE - 1) / 2) * CELL, y, (r - (SIZE - 1) / 2) * CELL + BOARD_Z);
}
function worldToCell(x, z){
  return {
    x: x / CELL + (SIZE - 1) / 2,
    y: (z - BOARD_Z) / CELL + (SIZE - 1) / 2
  };
}

// ---------------- tray pieces ----------------
function padWorld(i){
  return new THREE.Vector3(PAD_LOCAL[i].x, 0.27, PAD_LOCAL[i].z + BOARD_Z);
}
function buildTrayPiece(piece, i){
  clearTrayObj(i);
  if(!piece) return;
  const g = new THREE.Group();
  const inner = makePieceMesh(piece, skinId);
  inner.scale.setScalar(0.52);
  g.add(inner);
  const p = padWorld(i);
  g.position.set(p.x, p.y, p.z);
  BOARD_GRP.add(g);
  trayObjs[i] = { group: g, inner, piece };
  gsap.fromTo(g.scale, { x: 0.01, y: 0.01, z: 0.01 }, { x: 1, y: 1, z: 1, duration: 0.45, ease: "back.out(2.2)" });
}
function clearTrayObj(i){
  if(trayObjs[i]){ BOARD_GRP.remove(trayObjs[i].group); trayObjs[i] = null; }
}
function rebuildTray(){
  for(let i = 0; i < 3; i++) buildTrayPiece(tray[i], i);
}
function refillTray(){
  const nt = makeTray();
  for(let i = 0; i < 3; i++){ tray[i] = nt[i]; buildTrayPiece(tray[i], i); }
  sfx.swap();
}

// ---------------- board cells ----------------
function clearBoardMeshes(){
  for(const row of boardCells) for(const m of row) if(m) BOARD_GRP.remove(m);
  boardCells = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
}
function addCellMesh(c, r, colorIdx){
  const m = makeBlockMesh(colorIdx, skinId);
  m.scale.setScalar(0.97);
  const p = cellWorld(c, r, BOARD_Y - 0.03);
  m.position.copy(p);
  gsap.fromTo(m.scale, { x: 0.01, y: 0.01, z: 0.01 }, { x: 0.97, y: 0.97, z: 0.97, duration: 0.3, ease: "back.out(2.5)" });
  BOARD_GRP.add(m);
  boardCells[r][c] = m;
}
function removeCellMesh(c, r){
  const m = boardCells[r] && boardCells[r][c];
  if(m){ BOARD_GRP.remove(m); boardCells[r][c] = null; }
}

// ---------------- rocket clear ----------------
const rocketPool = [];
function spawnRocket(c, r, colorIdx){
  let grp = rocketPool.pop();
  if(!grp){
    grp = new THREE.Group();
    grp.userData.rocket = makeRocketBlock(colorIdx, skinId);
    grp.userData.rocket.scale.setScalar(0.9);
    grp.add(grp.userData.rocket);
  } else {
    // swap block color: rebuild cheap — reuse group, rebuild inner
    grp.clear();
    const rk = makeRocketBlock(colorIdx, skinId);
    rk.scale.setScalar(0.9);
    grp.add(rk);
    grp.userData.rocket = rk;
  }
  grp.position.copy(cellWorld(c, r, BOARD_Y + 0.05));
  scene.add(grp);
  const dur = 0.85 + Math.random() * 0.35;
  const fade = { o: 1 };
  gsap.to(grp.position, { y: BOARD_Y + 13 + Math.random() * 3, duration: dur, ease: "power2.in" });
  gsap.to(grp.rotation, { y: (Math.random() - 0.5) * 0.8, duration: dur, ease: "power1.in" });
  gsap.delayedCall(dur, () => { scene.remove(grp); rocketPool.push(grp); });
}
function rocketCells(cells, big = false){
  for(const { x, y } of cells){
    const colorIdx = grid[y][x];
    grid[y][x] = -1;
    removeCellMesh(x, y);
    if(colorIdx >= 0) spawnRocket(x, y, colorIdx);
  }
}
function cameraShake(power = 1){
  shakeT = Math.max(shakeT, 0.35 * power);
}

// ---------------- scoring / clears ----------------
function afterPlacement(placedCount){
  const clr = findClears(grid);
  const clearN = clr.cells.length;
  if(clearN > 0){
    combo++;
    const pts = scoreFor(placedCount, clearN) + (combo - 1) * 60;
    score += pts;
    rocketCells(clr.cells, clr.rows + clr.cols > 1);
    sfx.rocket();
    if(combo >= 2){
      toast(t("combo").replace("{n}", combo));
      cameraShake(Math.min(2, 0.6 + combo * 0.3 + clr.rows + clr.cols));
      gsap.fromTo("#scoreBig", { scale: 1 }, { scale: 1.25, duration: 0.12, yoyo: true, repeat: 1 });
    }
    ev.lineClearRocket(clr.rows + clr.cols, combo, score);
    if(dragonExcite) dragonExcite();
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
  // find which tray slot this piece came from is handled by caller
  sfx.coin();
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

// booster + pad hit meshes
const boosterMeshes = [];
const padMeshes = [[], [], []];
boardAPI.boosters.forEach(b => b.traverse(o => { if(o.isMesh){ o.userData.boosterRef = b; boosterMeshes.push(o); } }));
boardAPI.pads.forEach((p, i) => p.traverse(o => { if(o.isMesh) padMeshes[i].push(o); }));

// ghost preview
const ghostGrp = new THREE.Group();
const ghostMat = new THREE.MeshBasicMaterial({ color: 0x8dffb0, transparent: true, opacity: 0.3, depthWrite: false });
const ghostGeo = new THREE.BoxGeometry(CELL * 0.9, 0.1, CELL * 0.9);
for(let i = 0; i < SIZE * SIZE; i++){
  const m = new THREE.Mesh(ghostGeo, ghostMat);
  m.visible = false;
  ghostGrp.add(m);
}
scene.add(ghostGrp);

function showGhost(cells, ox, oy, ok){
  let k = 0;
  ghostMat.color.setHex(ok ? 0x8dffb0 : 0xff6b6b);
  for(const [x, y] of cells){
    const cx = ox + x, cy = oy + y;
    if(cx < 0 || cy < 0 || cx >= SIZE || cy >= SIZE) continue;
    const m = ghostGrp.children[k++];
    m.visible = true;
    m.position.copy(cellWorld(cx, cy, BOARD_Y + 0.12));
  }
  for(let i = k; i < ghostGrp.children.length; i++) ghostGrp.children[i].visible = false;
}
function hideGhost(){ for(const m of ghostGrp.children) m.visible = false; }

function pieceCenter(piece){
  const xs = piece.cells.map(c => c[0]), ys = piece.cells.map(c => c[1]);
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
}

function onPointerDown(e){
  if(state !== "playing" || paused) return;
  setPointer(e);
  // hammer targeting mode
  if(hammerAim){
    const p = rayToBoard();
    if(p){
      const { x: fx, y: fy } = worldToCell(p.x, p.z);
      const cx = Math.floor(fx), cy = Math.floor(fy);
      if(cx >= 0 && cy >= 0 && cx < SIZE && cy < SIZE){
        hammerAim = false;
        const cells = crush3x3(grid, cx, cy);
        if(cells.length){
          useBooster("hammer");
          hist.push(snapshot());
          rocketCells(cells);
          sfx.bomb(); cameraShake(1.2);
          score += cells.length * 15; updateHUD();
          if(!hasAnyMove(grid, tray)) gameOver();
        } else { sfx.invalid(); hammerAim = false; }
      }
    }
    return;
  }
  // booster buttons
  const bm = pickMeshes(boosterMeshes);
  if(bm && bm.userData.boosterRef){
    const idx = boardAPI.boosters.indexOf(bm.userData.boosterRef);
    handleBooster(idx);
    return;
  }
  // pads
  for(let i = 0; i < 3; i++){
    const pm = pickMeshes(padMeshes[i]);
    if(pm && tray[i]){
      startDrag(i, e);
      return;
    }
  }
}

function startDrag(i, e){
  const piece = tray[i];
  drag = { i, piece, group: null, valid: false, ox: 0, oy: 0 };
  trayObjs[i].group.visible = false;
  const g = new THREE.Group();
  const inner = makePieceMesh(piece, skinId);
  inner.scale.setScalar(0.72);
  g.add(inner);
  g.position.y = 1.1;
  scene.add(g);
  drag.group = g;
  sfx.select();
  updateDrag(e);
}

function updateDrag(e){
  if(!drag) return;
  setPointer(e);
  const p = rayToBoard();
  if(!p){ hideGhost(); return; }
  drag.group.position.set(p.x, 1.15, p.z);
  const pc = worldToCell(p.x, p.z);
  const ctr = pieceCenter(drag.piece);
  const ox = Math.round(pc.x - ctr.x), oy = Math.round(pc.y - ctr.y);
  const ok = canPlace(grid, drag.piece.cells, ox, oy);
  drag.ox = ox; drag.oy = oy; drag.valid = ok;
  showGhost(drag.piece.cells, ox, oy, ok);
  boardAPI.setPadGlow(drag.i, ok);
}

function endDrag(){
  if(!drag) return;
  const { i, piece, valid, ox, oy } = drag;
  hideGhost();
  boardAPI.setPadGlow(i, false);
  scene.remove(drag.group);
  drag = null;
  if(valid && tryPlace(piece, ox, oy)){
    tray[i] = null;
    clearTrayObj(i);
    afterPlacement(piece.cells.length);
    if(tray.every(p => !p)) setTimeout(refillTray, 350);
  } else {
    trayObjs[i] && (trayObjs[i].group.visible = true);
    sfx.invalid();
  }
}

// ---------------- boosters ----------------
const BOOSTER_NAMES = ["hammer", "undo", "rotate", "refresh", "dragonFire"];
function refreshBoosterStates(){
  boardAPI.boosters.forEach((b, i) => {
    const n = BOOSTER_NAMES[i];
    const cnt = save.boosters[n] || 0;
    boardAPI.setBoosterState(i, cnt > 0 ? "ok" : "locked");
  });
}
function boosterCount(i){ return save.boosters[BOOSTER_NAMES[i]] || 0; }

async function handleBooster(i){
  const name = BOOSTER_NAMES[i];
  if(state !== "playing" || paused) return;
  boardAPI.pressBooster(i);
  const cnt = boosterCount(i);
  if(cnt <= 0){
    // Out of charges → rewarded ad refill (or gold via shop)
    sfx.invalid();
    const ok = await ads.showRewarded("booster_refill_" + name);
    if(ok){
      addBooster(name);
      toast(t("adReward"));
      refreshBoosterStates();
      ev.boosterUsed(name, "ad_refill");
      // auto-activate cheap instant boosters
      if(name === "rotate") doRotate();
      if(name === "refresh") doRefresh();
      if(name === "undo") doUndo();
      return;
    }
    toast(t("cantAfford"));
    return;
  }
  ev.boosterUsed(name, "inventory");
  switch(name){
    case "hammer":
      hammerAim = true;
      toast("🎯 Tap a 3×3 zone to crush!");
      break;
    case "undo": doUndo(); break;
    case "rotate": doRotate(); break;
    case "refresh": doRefresh(); break;
    case "dragonFire": doFire(); break;
  }
  refreshBoosterStates();
}
function doUndo(){
  const s = hist.pop();
  if(!s){ sfx.invalid(); return; }
  useBooster("undo");
  restore(s);
  sfx.swap();
}
function doRotate(){
  if(!useBooster("rotate")) return;
  for(let i = 0; i < 3; i++){
    if(tray[i]){
      tray[i] = { cells: rotateCells(tray[i].cells), color: tray[i].color, rot: (tray[i].rot + 1) % 4 };
      buildTrayPiece(tray[i], i);
    }
  }
  sfx.swap();
}
function doRefresh(){
  if(!useBooster("refresh")) return;
  hist.push(snapshot());
  for(let i = 0; i < 3; i++){ tray[i] = null; clearTrayObj(i); }
  refillTray();
}
function doFire(){
  if(!useBooster("dragonFire")) return;
  const cells = clearRandom(grid, 12);
  if(cells.length){
    hist.push(snapshot());
    rocketCells(cells);
    sfx.fire(); cameraShake(1.4);
    score += cells.length * 20; updateHUD();
    if(dragonExcite) dragonExcite();
    if(!hasAnyMove(grid, tray)) gameOver();
  } else sfx.invalid();
}

// dragon excitement hook — pop scale on clear combos
let dragonExcite = () => {
  const d = village.dragon();
  if(d) gsap.fromTo(d.scale, { x: 1, y: 1, z: 1 }, { x: 1.18, y: 1.18, z: 1.18, duration: 0.16, yoyo: true, repeat: 1 });
};

// ---------------- HUD / toast ----------------
let toastTimer = null;
function toast(msg){
  const el = $("toast");
  el.textContent = msg;
  el.style.opacity = 1;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.style.opacity = 0, 1800);
}
function updateHUD(){
  $("scoreBig").textContent = score;
  $("scoreSub").textContent = `${t("go_best")} ${Math.max(best, score)}`;
  $("hudGoldVal").textContent = save.gold;
  $("menuGoldVal").textContent = save.gold;
  if(state === "menu") $("menuBest").textContent = `🏆 ${t("go_best")}: ${best}`;
}

// ---------------- flow ----------------
function showOverlay(id){ document.getElementById(String(id).replace(/^#/, "")).classList.add("show"); }
function hideOverlay(id){ document.getElementById(String(id).replace(/^#/, "")).classList.remove("show"); }
function hideAllOverlays(){
  document.querySelectorAll(".overlay").forEach(o => o.classList.remove("show"));
}

function showMenu(){
  state = "menu"; paused = false;
  hideAllOverlays();
  $("menuOverlay").classList.add("show");
  $("hud").style.display = "none";
  camMode = "menu";
  frameCam(MENU_TGT_V, 7.2, 5.6, 1.0);
  applyDragonColor();
  updateHUD();
  refreshBoosterStates();
}

function startGame(){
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
  frameCam(GAME_TGT_V, 4.0, 5.2, 0.8);
  ev.gameStart();
  analytics.log("game_start", { mode: "endless" });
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
}

function openPreview(kind, id){
  previewKind = kind; previewId = id;
  hideOverlay("#shopOverlay");
  $("skinPreviewOverlay").classList.add("show");
  if(kind === "dragon"){
    const s = DRAGON_SKINS.find(x => x.id === id);
    $("sp_title").textContent = `🐉 ${getLang() === "tr" ? s.nameTr : s.nameEn}`;
    $("sp_desc").textContent = getLang() === "tr" ? s.descTr : s.descEn;
    $("bsRow").style.display = "none";
    const btnGold = $("btnSkinGold"), btnBuy = $("btnSkinBuy"), btnRent = $("btnSkinRent");
    const owned = isSkinOwned(id);
    const sel = getActiveSkin() === id;
    btnRent.style.display = owned ? "none" : "";
    btnGold.style.display = owned ? "none" : "";
    btnBuy.style.display = owned ? "none" : "";
    if(!owned){
      const cost = (save.vip || s.goldCost === 0) ? 0 : s.goldCost;
      btnGold.textContent = cost === 0 ? t("select") : t("buyGold").replace("{n}", cost);
      btnGold.disabled = save.gold < cost && cost > 0;
      btnBuy.textContent = s.id === "crystal" ? "💎 $4.99" : "💎 $1.99";
    }
    if(!preview){
      preview = createDragonPreview($("skinPreviewCanvas"));
    }
    const hex = parseInt(s.swatch.slice(1), 16);
    preview.start(hex);
  } else {
    const s = SKIN_LIST.find(x => x.id === id);
    $("sp_title").textContent = `🧱 ${t("bs_" + s.id)}`;
    $("sp_desc").textContent = s.desc;
    $("bsRow").style.display = "flex";
    const owned = isBlockSkinOwned(id);
    const sel = getBlockSkin() === id;
    $("btnBsGold").textContent = sel ? "✔ " + t("select") : owned ? t("select") : t("buyGold").replace("{n}", s.price);
    $("btnBsGold").disabled = !owned && !sel && save.gold < s.price;
    $("btnBsAd").style.display = owned || sel ? "none" : "";
    drawBlockPreview(id);
    $("btnSkinRent").style.display = "none";
    $("btnSkinGold").style.display = "none";
    $("btnSkinBuy").style.display = "none";
  }
}
function drawBlockPreview(id){
  const cv = $("skinPreviewCanvas"), ctx = cv.getContext("2d");
  ctx.clearRect(0, 0, cv.width, cv.height);
  const VB = BLOCK_COLORS;
  const cell = 44, ox = (cv.width - cell * 3) / 2, oy = (cv.height - cell * 3) / 2 - 8;
  const shapes = [[0,0],[1,0],[2,0],[0,1],[1,1],[2,1],[0,2],[1,2],[2,2]];
  for(let i = 0; i < 9; i++){
    const [gx, gy] = shapes[i];
    const hex = "#" + VB[i % VB.length].toString(16).padStart(6, "0");
    let fill = hex;
    if(id === "neon") fill = `rgba(255,255,255,.25)`;
    if(id === "gold") fill = "#d4af37";
    if(id === "lava") fill = i % 2 ? "#ff3300" : "#ff8800";
    if(id === "sugar") fill = "#" + VB[i % VB.length].toString(16).padStart(6, "0");
    if(id === "diamond") fill = "#bfe8ff";
    ctx.fillStyle = fill;
    const px = ox + gx * (cell + 6), py = oy + gy * (cell + 6);
    ctx.beginPath();
    if(ctx.roundRect) ctx.roundRect(px, py, cell, cell, 10); else ctx.rect(px, py, cell, cell);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.7)"; ctx.lineWidth = 3; ctx.stroke();
    if(id === "neon"){ ctx.shadowColor = hex; ctx.shadowBlur = 18; ctx.fill(); ctx.shadowBlur = 0; }
    if(id === "gold"){ ctx.fillStyle = "rgba(255,255,255,.5)"; ctx.fillRect(px + 8, py + 6, cell - 16, 8); }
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
  const s = DRAGON_SKINS.find(x => x.id === previewId);
  const cost = (save.vip || s.goldCost === 0) ? 0 : s.goldCost;
  if(s.id === "crystal" && !save.dragonPass){ iap.buy("dragon_pass").then(ok => { if(ok){ save.dragonPass = true; persist(); unlockSkin("crystal"); afterSkinChange(); }}); return; }
  if(save.gold < cost){ toast(t("cantAfford")); return; }
  if(cost) addGold(-cost);
  unlockSkin(previewId); selectSkin(previewId);
  afterSkinChange();
};
$("btnSkinBuy").onclick = async () => {
  if(previewKind !== "dragon" || !previewId) return;
  const s = DRAGON_SKINS.find(x => x.id === previewId);
  const key = s.id === "crystal" ? "dragon_pass" : "skin_unlock";
  const ok = await iap.buy(key);
  if(ok){
    if(s.id === "crystal"){ save.dragonPass = true; persist(); }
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
  clearBoardMeshes();
  for(let r = 0; r < SIZE; r++) for(let c = 0; c < SIZE; c++)
    if(grid[r][c] >= 0) addCellMesh(c, r, grid[r][c]);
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
    s_title: "s_title", s_dragonsTitle: "s_dragonsTitle", s_skinsTitle: "s_skinsTitle",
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
  $("btnShopBack").textContent = "← " + t("back");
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
cv.addEventListener("pointermove", e => { if(drag) updateDrag(e); });
window.addEventListener("pointerup", () => { if(drag) endDrag(); });
cv.addEventListener("pointercancel", () => { if(drag) endDrag(); });

// ---------------- resize / loop ----------------
function resize(){
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  applyCamMode();
}
window.addEventListener("resize", resize);
resize();

const clock = new THREE.Clock();
let menuT = 0;
function loop(){
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  menuT += dt;
  if(!paused){
    village.update(dt, t);
    // tray idle bob
    for(let i = 0; i < 3; i++){
      const o = trayObjs[i];
      if(o && o.group.visible){
        o.group.position.y = 0.29 + Math.sin(t * 2.4 + i * 1.7) * 0.04;
        o.group.rotation.y = Math.sin(t * 1.3 + i) * 0.14;
      }
    }
    // camera goal lerp (pos gsap-tweened; tgt glides each frame)
    camera.position.copy(camRig.pos);
    camRig.tgt.lerp(camGoal.tgt, Math.min(1, dt * 3.2));
    if(shakeT > 0){
      shakeT -= dt;
      camera.position.x += (Math.random() - 0.5) * 0.14 * shakeT * 3;
      camera.position.y += (Math.random() - 0.5) * 0.1 * shakeT * 3;
    }
    camera.lookAt(camRig.tgt);
  }
  renderer.render(scene, camera);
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
  world: { village, boardAPI, scene, camera, THREE, gsap },
  cam: () => ({ mode: camMode, pos: camRig.pos.toArray(), goal: camGoal.pos.toArray(), tgt: camRig.tgt.toArray() }),
  dragInfo: () => drag ? { i: drag.i, valid: drag.valid, ox: drag.ox, oy: drag.oy, piece: drag.piece.cells.length } : null,
  save: () => save, histLen: () => hist.length,
  debugFillRow: (r = 7, color = 0) => { for(let c = 0; c < SIZE; c++){ grid[r][c] = color; addCellMesh(c, r, color); } updateHUD(); },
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
  // shader warmup: pre-compile every block-skin program so first placement never hitches
  try{
    const warm = new THREE.Scene();
    for(const sk of ["classic","neon","diamond","gold","lava","sugar"]){
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), blockMat(sk, 0));
      m.position.x = Math.random();
      warm.add(m);
    }
    renderer.compile(warm, camera);
    warm.traverse(o => { if(o.isMesh) o.geometry.dispose(); }); // materials stay cached in SKIN_MATS
  }catch(_){}
  loop();
  // signal boot can finish once first frame painted
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if(bootP < 100){
      bootP = Math.min(100, bootP + 30);
      bootFill.style.transform = `scaleX(${bootP / 100})`;
    }
  }));
})();
