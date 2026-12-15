// 🧠 Jelibon Memory Mode — Royal-Match style memory match ON the real game table.
// Reuses the live gameScene: same table, bowl, dragon mascot, lighting & camera.
// Cards = gold mechanical plaques dealt onto the board; slide open to reveal
// (color × silhouette) jelly pairs. Memorize phase → flip & match → bowl feast.
import * as THREE from "three";
import { gsap } from "gsap";
import { makeMemoryJelly } from "./pieces.js";
import { CELL, COLORS, CandyMaterial } from "./world.js";
import { save, ads, persist } from "./save.js";
import { analytics, ev, RC } from "./analytics.js";
import { sfx } from "./audio.js";
import { t } from "./i18n.js";

const BASE_Y = 0.47;          // same piece-base height as board.cellPos
const CARD_PITCH = CELL;      // identical spacing to the real board

function memConfig(lv){
  // progressively harder: bigger board slices, more pairs to hunt
  if(lv <= 5)  return { rows: 3, cols: 4 };   // 12 slots = 6 pairs
  if(lv <= 15) return { rows: 4, cols: 4 };   // 16 slots = 8 pairs
  if(lv <= 30) return { rows: 6, cols: 5 };   // 30 slots = 15 pairs
  return { rows: 8, cols: 6 };                // 48 slots = 24 pairs (full table)
}
const clamp = (v,a,b)=> v<a?a:(v>b?b:v);

// ---------- shared card materials & geometries (allocated once) ----------
const coverMat = new CandyMaterial({ color: 0xc9a227, metalness: 0.72, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.15 });
const studMat  = new CandyMaterial({ color: 0xffe9a0, metalness: 0.55, roughness: 0.28, clearcoat: 1 });
const socketMat= new THREE.MeshStandardMaterial({ color: 0x141b33, roughness: 0.9 });
const rimMat   = new CandyMaterial({ color: 0x8a6a1c, metalness: 0.7, roughness: 0.4, clearcoat: 0.6 });
const hitMat   = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
const plateGeo = new THREE.BoxGeometry(CELL * 0.94, 0.13, CELL * 0.94);
const studGeo  = new THREE.SphereGeometry(0.085, 12, 9);
const socketGeo= new THREE.BoxGeometry(CELL * 0.99, 0.05, CELL * 0.99);
const rimGeo   = new THREE.BoxGeometry(CELL * 1.06, 0.045, CELL * 1.06);
const hitGeo   = new THREE.BoxGeometry(CELL * 1.05, 0.7, CELL * 1.05);
const rivetOff = CELL * 0.36;

function mesh(g, m, x=0, y=0, z=0){
  const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; return o;
}

// ============================================================ MemoryMode
export class MemoryMode {
  constructor({ scene, camera, table, bowl, mascot, board, onExit }){
    this.scene = scene; this.camera = camera;
    this.table = table; this.bowl = bowl; this.mascot = mascot; this.board = board;
    this.onExit = onExit || (() => {});
    this.active = false;
    this.level = Math.max(1, save.memoryLevel || 1);
    this._flying = [];
    this._ray = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();
    this._v = new THREE.Vector3();
    this._v2 = new THREE.Vector3();

    // card layer lives inside the table, exactly where board pieces live
    this.cardsG = new THREE.Group();
    this.cardsG.visible = false;
    table.group.add(this.cardsG);

    this._buildHintButton();
    this._bindInput();
    this._wirePanel();
  }

  // ---------- 💡 hint button carved into the front apron (rewarded ad) ----------
  _buildHintButton(){
    const apronZ = this.table.D * 0.5 + 0.54;
    const g = new THREE.Group();
    // dark carved well + gold collar — same language as the booster buttons
    const well = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.1, 0.76),
      new THREE.MeshBasicMaterial({ color: 0x050811 }));
    well.position.set(0, 0.21, apronZ); g.add(well);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.045, 10, 36), this.table.gold);
    collar.rotation.x = Math.PI / 2; collar.position.set(0, 0.235, apronZ); g.add(collar);
    // golden cushion
    const cushMat = new CandyMaterial({
      color: 0xffd24a, metalness: 0.35, roughness: 0.22, clearcoat: 1,
      emissive: 0x8a5a00, emissiveIntensity: 0.3
    });
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.16, 0.62), cushMat);
    cushion.position.set(0, 0.31, apronZ); cushion.castShadow = cushion.receiveShadow = true; g.add(cushion);
    // 💡 icon sprite
    const c = document.createElement("canvas"); c.width = c.height = 128;
    const x = c.getContext("2d");
    x.font = "96px serif"; x.textAlign = "center"; x.textBaseline = "middle";
    x.fillText("💡", 64, 70);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
    icon.scale.set(0.52, 0.52, 1); icon.position.set(0, 0.62, apronZ); g.add(icon);
    // invisible fat hitbox
    const hit = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 1.0), hitMat);
    hit.position.set(0, 0.4, apronZ); hit.userData.hint = true;
    g.add(hit); this._hintHit = hit;
    g.visible = false;
    this.table.group.add(g);
    this.hintBtn = g;
    this._hintBusy = false;
  }

  async _useHint(){
    if(this.state !== "play" || this.busy || this._hintBusy || !this._hits) return;
    this._hintBusy = true;
    const ok = await ads.showRewarded("memory_hint");
    this._hintBusy = false;
    if(!ok || !this.active || this.state !== "play") return;
    // pick a random still-hidden pair and flash it open briefly
    const byKey = {};
    this.cards.forEach(c => { if(c.state === "down") (byKey[c.pairKey] = byKey[c.pairKey] || []).push(c); });
    const pairs = Object.values(byKey).filter(a => a.length === 2);
    if(!pairs.length) return;
    const [a, b] = pairs[(Math.random() * pairs.length) | 0];
    this._flashPair(a); this._flashPair(b);
    sfx.select && sfx.select();
  }
  _flashPair(card){
    const cover = card.cover, jelly = card.jelly;
    card.state = "hint";
    gsap.to(cover.position, { x: cover.userData.slideX, duration: 0.25, ease: "power3.inOut" });
    jelly.visible = true; jelly.userData.jelly.visible = true;
    jelly.scale.setScalar(0.01);
    gsap.to(jelly.scale, { x: 1, y: 1, z: 1, duration: 0.35, ease: "back.out(2)" });
    jelly.position.y = 0.16;
    gsap.to(jelly.position, { y: 0, duration: 0.3 });
    setTimeout(()=>{
      if(!this.active) return;
      gsap.to(cover.position, { x: cover.userData.homeX, duration: 0.25, ease: "power3.inOut" });
      jelly.userData.jelly.visible = false; jelly.visible = false;
      jelly.position.y = 0;
      if(card.state === "hint") card.state = "down";
    }, 1700);
  }

  // ---------- lifecycle ----------
  open(){
    if(this.active) return;
    this.active = true;
    // hide the real match-3 board + the 3 booster buttons, keep table/bowl/dragon
    if(this.board && this.board.group) this.board.group.visible = false;
    if(this.table.boosterButtons) this.table.boosterButtons.forEach(b => b.visible = false);
    if(this.hintBtn) this.hintBtn.visible = true;
    analytics.screen("memory_mode");
    ev.memoryStart(this.level);
    this._startLevel(this.level);
  }
  close(){
    if(!this.active) return;
    this.active = false;
    this._clearTimers();
    this._flying.length = 0;
    if(this.board && this.board.group) this.board.group.visible = true;
    if(this.table.boosterButtons) this.table.boosterButtons.forEach(b => b.visible = true);
    if(this.hintBtn) this.hintBtn.visible = false;
    if(this.cardsG) this.cardsG.visible = false;
    const panel = document.getElementById("memPanel"); if(panel) panel.style.display = "none";
    document.getElementById("memoryOverlay")?.classList.remove("show");
  }

  _clearTimers(){
    (this._countT || []).forEach(clearTimeout); this._countT = null;
    clearTimeout(this._closeT); this._closeT = null;
    clearTimeout(this._bannerT); this._bannerT = null;
    clearTimeout(this._dealT); this._dealT = null;
  }

  // ---------- level setup ----------
  _startLevel(lv){
    this.level = lv; save.memoryLevel = lv; persist();
    if(this.cardsG){ this.table.group.remove(this.cardsG); }
    this.cardsG = new THREE.Group();
    this.cardsG.visible = true;
    this.table.group.add(this.cardsG);
    this._hits = [];

    const cfg = memConfig(lv);
    this.rows = cfg.rows; this.cols = cfg.cols;
    const total = this.rows * this.cols, pairs = total / 2;
    this.totalPairs = pairs;
    this.moves = pairs + Math.ceil(pairs * 0.5);
    this.matched = 0;
    this.state = "deal";           // deal -> mem -> play -> win/lose
    this.first = null; this.second = null; this.busy = false;

    // ---- generate pairs: distinct (color,shape) keys ----
    const keys = [];
    for(let c = 0; c < 5; c++) for(let s = 0; s < 5; s++) keys.push(c * 8 + s);
    for(let i = keys.length - 1; i > 0; i--){ const j = (Math.random() * (i + 1)) | 0; [keys[i], keys[j]] = [keys[j], keys[i]]; }
    const deck = [];
    keys.slice(0, pairs).forEach(k => { deck.push(k, k); });
    for(let i = deck.length - 1; i > 0; i--){ const j = (Math.random() * (i + 1)) | 0; [deck[i], deck[j]] = [deck[j], deck[i]]; }

    this.cards = [];
    for(let i = 0; i < total; i++){
      const row = (i / this.cols) | 0, col = i % this.cols;
      const key = deck[i];
      const colorIdx = (key / 8) | 0, shapeIdx = key % 8;
      const card = new THREE.Group();
      // centred on the board, identical pitch to match-3 cells
      card.position.set(
        (col - (this.cols - 1) / 2) * CARD_PITCH,
        BASE_Y,
        (row - (this.rows - 1) / 2) * CARD_PITCH);

      // dark recessed socket + gold rim (stays after match — "empty slot")
      card.add(mesh(socketGeo, socketMat, 0, -0.015, 0));
      const rim = mesh(rimGeo, rimMat, 0, -0.045, 0); rim.castShadow = false; card.add(rim);

      // the jelly (hidden until reveal) — same factory & size as real pieces
      const jelly = makeMemoryJelly(colorIdx, shapeIdx);
      jelly.userData.jelly.visible = false;
      jelly.visible = false;
      card.add(jelly);

      // mechanical gold plaque cover
      const cover = new THREE.Group();
      cover.add(mesh(plateGeo, coverMat, 0, 0.05, 0));
      cover.add(mesh(studGeo, studMat, 0, 0.135, 0));
      [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([sx,sz])=>{
        const rv = mesh(new THREE.SphereGeometry(0.028, 8, 6), studMat, sx*rivetOff, 0.12, sz*rivetOff);
        rv.castShadow = false; cover.add(rv);
      });
      const dirX = col < this.cols / 2 ? -1 : 1;
      cover.userData.homeX = 0; cover.userData.slideX = dirX * CARD_PITCH * 1.6;
      card.add(cover);

      // fat invisible hitbox
      const hit = new THREE.Mesh(hitGeo, hitMat);
      hit.position.y = 0.1; hit.userData.card = card;
      card.add(hit); this._hits.push(hit);

      card.userData = { cover, jelly, pairKey: key, state: "down", group: card, colorIdx, shapeIdx };
      this.cardsG.add(card);
      this.cards.push(card.userData);

      // deal-in pop
      card.scale.setScalar(0.01);
      gsap.to(card.scale, { x: 1, y: 1, z: 1, duration: 0.45, delay: i * 0.04, ease: "back.out(1.6)" });
    }

    this._refreshHud();
    this._showBanner(t("memMemorize"));
    // memorize phase starts after the deal-in
    this._dealT = setTimeout(()=>{
      if(this.active && this.state === "deal"){ this.state = "mem"; this._openAll(); }
    }, 900);
  }

  _refreshHud(){
    const L = document.getElementById("memLevelChip"); if(L) L.textContent = `🧠 ${this.level}`;
    const M = document.getElementById("memMovesChip"); if(M) M.textContent = `👣 ${this.moves}`;
    const P = document.getElementById("memPairsChip"); if(P) P.textContent = `💞 ${this.totalPairs - this.matched}/${this.totalPairs}`;
    const S = document.getElementById("memStarsChip"); if(S) S.textContent = `⭐ ${save.memStars || 0}`;
  }
  _showBanner(txt){
    const b = document.getElementById("memBanner");
    if(!b) return;
    b.textContent = txt; b.style.display = "block";
    gsap.fromTo(b, { opacity: 0, y: -8 }, { opacity: 1, y: 0, duration: 0.3 });
    clearTimeout(this._bannerT);
    this._bannerT = setTimeout(()=>{ b.style.display = "none"; }, 2200);
  }
  _showCount(n){
    const c = document.getElementById("memCount");
    if(!c) return;
    if(n <= 0){ c.style.display = "none"; return; }
    c.textContent = n; c.style.display = "block";
    gsap.fromTo(c, { scale: 1.6, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.25, ease: "back.out(2)" });
  }

  // ---------- card animations ----------
  _reveal(card, dur = 0.3){
    const cover = card.cover, jelly = card.jelly;
    card.state = "open";
    gsap.to(cover.position, { x: cover.userData.slideX, duration: dur, ease: "power3.inOut" });
    jelly.visible = true;
    jelly.userData.jelly.visible = true;
    jelly.scale.setScalar(0.01);
    gsap.to(jelly.scale, { x: 1, y: 1, z: 1, duration: 0.45, delay: 0.08, ease: "back.out(2.2)" });
    jelly.position.y = 0.16;
    gsap.to(jelly.position, { y: 0, duration: 0.35, delay: 0.08, ease: "power2.out" });
    sfx.select && sfx.select();
  }
  _hide(card){
    const cover = card.cover, jelly = card.jelly;
    gsap.to(cover.position, { x: cover.userData.homeX, duration: 0.28, ease: "power3.inOut" });
    jelly.userData.jelly.visible = false;
    jelly.visible = false;
    card.state = "down";
  }
  _openAll(){
    this.cards.forEach((card, i)=>{
      if(card.state !== "down") return;
      card.state = "mem";
      setTimeout(()=>{ if(card.state === "mem") this._reveal(card); }, i * 40);
    });
    // countdown 3-2-1 then close everything
    this._countT = [3, 2, 1].map((n, i)=> setTimeout(()=> this._showCount(n), 400 + i * 950));
    this._closeT = setTimeout(()=> this._endMemorize(), 400 + 3 * 950 + 450);
  }
  _endMemorize(){
    this._showCount(0);
    this.cards.forEach(card=>{
      if(card.state === "open" || card.state === "mem"){
        card.state = "closing";
        const cover = card.cover;
        gsap.to(cover.position, { x: cover.userData.homeX, duration: 0.3, ease: "power3.inOut" });
        gsap.to(card.jelly.scale, { x: 0.01, y: 0.01, z: 0.01, duration: 0.3, ease: "power2.in" });
        setTimeout(()=>{ if(card.state === "closing"){ card.jelly.userData.jelly.visible = false; card.jelly.visible = false; card.state = "down"; } }, 320);
      }
    });
    this.state = "play";
  }

  // ---------- match resolution ----------
  _onCardTap(card){
    if(this.state !== "play" || this.busy) return;
    if(card.state !== "down") return;
    this._reveal(card);
    if(!this.first){ this.first = card; return; }
    this.second = card;
    this.moves--; this._refreshHud();
    const a = this.first, b = this.second;
    this.busy = true;
    this.first = null; this.second = null;
    if(a.pairKey === b.pairKey){
      setTimeout(()=> this._resolveMatch(a, b), 380);
    } else {
      setTimeout(()=>{
        // brief "wrong" flash then close both
        this._hide(a); this._hide(b);
        sfx.invalid && sfx.invalid();
        this.busy = false;
        this._checkLose();
      }, 750);
    }
  }
  _resolveMatch(a, b){
    a.state = "matched"; b.state = "matched";
    this.matched++; this._refreshHud();
    sfx.pop && sfx.pop(2);
    const colorHex = COLORS[a.colorIdx % COLORS.length];
    // fly both jellies into the carved bowl, then dragon comes to eat them
    [a, b].forEach(card=>{
      const jelly = card.jelly;
      card.group.remove(jelly);
      jelly.traverse(o=>{ if(o.name === "blob") o.visible = false; });
      this.table.group.updateMatrixWorld(true);
      this.table.group.add(jelly);
      jelly.getWorldPosition(this._v);
      this.table.group.worldToLocal(this._v);
      const to = this.bowl.getDropPos(this._v2);
      this._flying.push({ obj: jelly, t0: performance.now(), dur: 620, from: this._v.clone(), to: to.clone(), peak: 1.4 });
      // empty slot: shrink the cover away, socket stays
      gsap.to(card.cover.scale, { x: 0.001, y: 0.001, z: 0.001, duration: 0.35, delay: 0.15 });
      gsap.to(card.cover.position, { x: card.cover.userData.slideX * 0.5, duration: 0.3 });
    });
    setTimeout(()=>{
      if(!this.active) return;
      this.bowl.addHalf(colorHex); this.bowl.addHalf(colorHex);
      if(this.bowl.count > 0 && this.mascot.eatFromBowl) this.mascot.eatFromBowl(this.bowl);
    }, 640);
    this.busy = false;
    if(this.matched >= this.totalPairs){
      setTimeout(()=> this._win(), 1100);
    } else {
      this._checkLose();
    }
  }
  _checkLose(){
    if(this.moves <= 0 && this.matched < this.totalPairs && this.state === "play"){
      this.state = "lose";
      sfx.lose && sfx.lose();
      this._showLosePanel();
    }
  }
  _win(){
    if(this.state !== "play") return;
    this.state = "win";
    save.memStars = (save.memStars || 0) + 1;
    save.memoryLevel = this.level + 1; persist();
    ev.memoryComplete(this.level, this.matched, this.moves);
    sfx.win && sfx.win();
    if(this.mascot.celebrate) this.mascot.celebrate();
    this._showWinPanel();
  }

  // ---------- panels ----------
  _wirePanel(){
    const adBtn = document.getElementById("btnMemAd");
    const nextBtn = document.getElementById("btnMemNext");
    const retryBtn = document.getElementById("btnMemRetry");
    const menuBtn = document.getElementById("btnMemMenu");
    if(!adBtn) return;
    nextBtn.onclick = () => { this._hidePanel(); this._startLevel(this.level); };
    retryBtn.onclick = () => { this._hidePanel(); this._startLevel(this.level); };
    if(menuBtn) menuBtn.onclick = () => { this.close(); this.onExit(); };
    adBtn.onclick = async () => {
      adBtn.disabled = true;
      const ok = await ads.showRewarded("memory_continue");
      adBtn.disabled = false;
      if(ok){
        this.moves += (RC.extraMovesCount || 5); this.state = "play";
        this._hidePanel();
        this._refreshHud();
        this._showBanner(t("memWatch").replace("+4", "+" + (RC.extraMovesCount || 5)) + " ✓");
      }
    };
  }
  _hidePanel(){ const p = document.getElementById("memPanel"); if(p) p.style.display = "none"; }
  _showWinPanel(){
    const panel = document.getElementById("memPanel");
    const title = document.getElementById("memPanelTitle");
    const desc = document.getElementById("memPanelDesc");
    const adBtn = document.getElementById("btnMemAd");
    const nextBtn = document.getElementById("btnMemNext");
    const retryBtn = document.getElementById("btnMemRetry");
    const menuBtn = document.getElementById("btnMemMenu");
    title.textContent = `🎉 ${t("memWin")}`;
    desc.textContent = `${t("level")} ${this.level} — ${this.matched}/${this.totalPairs} ${t("memPairs")}`;
    adBtn.style.display = "none"; retryBtn.style.display = "none";
    nextBtn.style.display = "block";
    nextBtn.textContent = `➜ ${t("memNext")}`;
    if(menuBtn){ menuBtn.style.display = "block"; menuBtn.textContent = "☰ " + t("quit"); }
    panel.style.display = "flex";
  }
  _showLosePanel(){
    const panel = document.getElementById("memPanel");
    const title = document.getElementById("memPanelTitle");
    const desc = document.getElementById("memPanelDesc");
    const adBtn = document.getElementById("btnMemAd");
    const nextBtn = document.getElementById("btnMemNext");
    const retryBtn = document.getElementById("btnMemRetry");
    const menuBtn = document.getElementById("btnMemMenu");
    title.textContent = `💔 ${t("memLose")}`;
    desc.textContent = `${this.totalPairs - this.matched} ${t("memPairs")} ${t("memLeft")}`;
    adBtn.style.display = "block"; adBtn.textContent = t("memWatch").replace("+4", "+" + (RC.extraMovesCount || 5));
    nextBtn.style.display = "none";
    retryBtn.style.display = "block"; retryBtn.textContent = "↻ " + t("retry");
    if(menuBtn){ menuBtn.style.display = "block"; menuBtn.textContent = "☰ " + t("quit"); }
    panel.style.display = "flex";
  }

  // ---------- input ----------
  _bindInput(){
    window.addEventListener("pointerdown", e => {
      if(!this.active || this.state !== "play" || this.busy || !this._hits) return;
      // ignore taps on HUD chips / panels
      if(e.target && e.target.closest && e.target.closest(".chip, #memPanel, button")) return;
      this._ndc.set((e.clientX/innerWidth)*2-1, -(e.clientY/innerHeight)*2+1);
      this._ray.setFromCamera(this._ndc, this.camera);
      // 💡 hint button first (front apron)
      if(this._hintHit && this._hintHit.parent && this._hintHit.parent.visible){
        const hh = this._ray.intersectObject(this._hintHit, false);
        if(hh.length){ this._useHint(); return; }
      }
      const hits = this._ray.intersectObjects(this._hits, false);
      if(!hits.length) return;
      const card = hits[0].object.userData.card;
      if(card) this._onCardTap(card.userData);
    });
  }

  // ---------- frame (called from main loop) ----------
  tick(){
    // memorize phase kickoff handled by _dealT; here: flying jellies + idle handled by tickPieces
    for(let i = this._flying.length - 1; i >= 0; i--){
      const f = this._flying[i];
      const p = clamp((performance.now() - f.t0) / f.dur, 0, 1);
      const e = p * p * (3 - 2 * p);
      f.obj.position.lerpVectors(f.from, f.to, e);
      f.obj.position.y += Math.sin(p * Math.PI) * f.peak;
      f.obj.scale.setScalar(Math.max(0.001, 1 - p * 0.85));
      f.obj.rotation.y += 0.12;
      if(p >= 1){
        this.table.group.remove(f.obj);
        this._flying.splice(i, 1);
      }
    }
  }
}
