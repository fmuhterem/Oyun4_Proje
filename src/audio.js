// Pro Asset-Driven Web Audio API AudioManager (OGG with MP3 fallback, manifest-driven via assets/audio/sounds.json).
// Features: pre-decode on load, +/-5% pitch & volume humanization, 40ms anti-pileup cooldown,
// voice pool cap, seamless music loop + automatic SFX ducking, background suspend/resume,
// Android silent/ringer mode respect, silent skip + "EKSIK SES: <id>" logging for missing files.

const COOLDOWN_MS = 40;
const COMBO_PITCH_STEPS = [1.00, 1.08, 1.16, 1.26, 1.38, 1.50]; // 6-step rising combo ladder

class AudioManager {
  constructor(){
    this.ctx = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.musicGain = null;
    this.musicDuckGain = null;

    this.manifest = null;
    this.defs = new Map();
    this.buffers = new Map();
    this.rawCache = new Map();
    this.missingLogged = new Set();
    this.lastPlayedAt = new Map();
    this.activeVoices = new Map();

    this.sfxVolume = 0.85;
    this.musicVolume = 0.55;
    this.sfxEnabled = true;
    this.musicEnabled = true;
    this.musicSource = null;
    this.musicStarted = false;
    this._preloaded = false;
    this._duckTimer = null;

    this._bindLifecycle();
  }

  _isDeviceSilent(){
    try {
      if (typeof window !== "undefined" && window.AndroidAudio && typeof window.AndroidAudio.isSilentMode === "function") {
        return !!window.AndroidAudio.isSilentMode();
      }
    } catch (_) {}
    return false;
  }

  _ensureContext(){
    if (!this.ctx && typeof window !== "undefined") {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try {
        this.ctx = new AC();
        this.masterGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();
        this.musicGain = this.ctx.createGain();
        this.musicDuckGain = this.ctx.createGain();
        this.musicDuckGain.gain.value = 1.0;

        this.sfxGain.connect(this.masterGain);
        this.musicGain.connect(this.musicDuckGain);
        this.musicDuckGain.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);
        this._syncGains();
      } catch (_) {
        return false;
      }
    }
    if (this.ctx && this.ctx.state === "suspended" && !document.hidden) {
      this.ctx.resume().catch(() => {});
    }
    return !!this.ctx;
  }

  _syncGains(){
    if (!this.ctx) return;
    const silent = this._isDeviceSilent();
    const t = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(silent ? 0 : 1, t, 0.02);
    this.sfxGain.gain.setTargetAtTime(this.sfxEnabled ? this.sfxVolume : 0, t, 0.02);
    this.musicGain.gain.setTargetAtTime(this.musicEnabled ? this.musicVolume : 0, t, 0.04);
  }

  _bindLifecycle(){
    if (typeof document === "undefined") return;
    const pauseAll = () => {
      if (this.ctx && this.ctx.state === "running") this.ctx.suspend().catch(() => {});
    };
    const resumeAll = () => {
      if (document.hidden) return;
      this._syncGains();
      if (this.ctx && this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
      if (this.musicEnabled && !this.musicStarted) this.startMusic();
    };
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) pauseAll(); else resumeAll();
    });
    window.addEventListener("pagehide", pauseAll);
    window.addEventListener("blur", pauseAll);
    window.addEventListener("focus", resumeAll);
  }

  setSfxVolume(v){
    this.sfxVolume = Math.max(0, Math.min(1, Number(v) || 0));
    this.sfxEnabled = this.sfxVolume > 0.001;
    this._syncGains();
  }

  setMusicVolume(v){
    this.musicVolume = Math.max(0, Math.min(1, Number(v) || 0));
    this.musicEnabled = this.musicVolume > 0.001;
    this._syncGains();
    if (this.musicEnabled && !this.musicStarted) this.startMusic();
  }

  setSfxEnabled(on){
    this.sfxEnabled = !!on;
    this._syncGains();
  }

  setMusicEnabled(on){
    this.musicEnabled = !!on;
    this._syncGains();
    if (this.musicEnabled && !this.musicStarted) this.startMusic();
  }

  // Load sounds.json and pre-fetch/decode every audio file during loading screen!
  async preload(){
    if (this._preloaded) return;
    this._preloaded = true;
    try {
      const res = await fetch("assets/audio/sounds.json", { cache: "no-cache" });
      if (!res.ok) {
        console.warn("[AUDIO] sounds.json bulunamadı:", res.status);
        return;
      }
      this.manifest = await res.json();
      const base = this.manifest.basePath || "assets/audio/";
      const fmts = this.manifest.preferredFormats || ["ogg", "mp3"];
      const list = this.manifest.sounds || [];
      for (const s of list) this.defs.set(s.id, s);

      // Fetch & decode concurrently in small batches so boot stays smooth
      await Promise.all(list.map(def => this._loadOne(def, base, fmts)));
    } catch (e) {
      console.warn("[AUDIO] manifest yükleme hatası:", e);
    }
  }

  async _loadOne(def, base, fmts){
    let ab = null;
    for (const ext of fmts) {
      const url = `${base}${def.file}.${ext}`;
      try {
        const r = await fetch(url);
        if (r.ok) {
          const ct = r.headers.get("content-type") || "";
          // Guard against Vite SPA fallback returning text/html on 404!
          if (!ct.includes("text/html")) {
            const buf = await r.arrayBuffer();
            if (buf && buf.byteLength > 64) { ab = buf; break; }
          }
        }
      } catch (_) {}
    }
    if (!ab) {
      this._logMissing(def.id);
      return;
    }
    this.rawCache.set(def.id, ab);
    if (this._ensureContext()) {
      await this._decodeCached(def.id);
    }
  }

  async _decodeCached(id){
    const ab = this.rawCache.get(id);
    if (!ab || !this.ctx || this.buffers.has(id)) return;
    try {
      const decoded = await this.ctx.decodeAudioData(ab.slice(0));
      this.buffers.set(id, decoded);
      this.rawCache.delete(id);
    } catch (_) {
      this._logMissing(id);
    }
  }

  async unlock(){
    if (!this._ensureContext()) return;
    this._syncGains();
    // Decode any pre-fetched buffers that waited for AudioContext gesture unlock
    if (this.rawCache.size > 0) {
      const ids = [...this.rawCache.keys()];
      await Promise.all(ids.map(id => this._decodeCached(id)));
    }
    if (this.musicEnabled && !this.musicStarted) this.startMusic();
  }

  _logMissing(id){
    if (this.missingLogged.has(id)) return;
    this.missingLogged.add(id);
    console.log(`EKSIK SES: ${id}`);
  }

  _duckMusic(durationMs = 240){
    if (!this.ctx || !this.musicDuckGain || !this.musicStarted) return;
    const t = this.ctx.currentTime;
    this.musicDuckGain.gain.cancelScheduledValues(t);
    this.musicDuckGain.gain.setTargetAtTime(0.52, t, 0.025);
    clearTimeout(this._duckTimer);
    this._duckTimer = setTimeout(() => {
      if (this.ctx && this.musicDuckGain) {
        this.musicDuckGain.gain.setTargetAtTime(1.0, this.ctx.currentTime, 0.14);
      }
    }, durationMs);
  }

  startMusic(){
    if (this.musicStarted || !this.musicEnabled || this._isDeviceSilent()) return;
    if (!this._ensureContext()) return;
    const buf = this.buffers.get("bgm_main");
    if (!buf) {
      this._logMissing("bgm_main");
      return;
    }
    try {
      const def = this.defs.get("bgm_main") || { volume: 0.42 };
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const g = this.ctx.createGain();
      g.gain.value = def.volume ?? 0.42;
      src.connect(g);
      g.connect(this.musicGain);
      src.start(0);
      this.musicSource = src;
      this.musicStarted = true;
    } catch (_) {}
  }

  stopMusic(){
    if (this.musicSource) {
      try { this.musicSource.stop(); } catch (_) {}
      this.musicSource = null;
    }
    this.musicStarted = false;
  }

  play(id, opts = {}){
    if (!this.sfxEnabled || this._isDeviceSilent()) return false;
    const def = this.defs.get(id);
    const now = performance.now();
    // 40ms anti-pileup guard per sound ID
    const last = this.lastPlayedAt.get(id) || 0;
    if (now - last < COOLDOWN_MS) return false;

    const buf = this.buffers.get(id);
    if (!buf) {
      this._logMissing(id);
      return false;
    }
    if (!this._ensureContext()) return false;
    this._syncGains();

    // Per-sound concurrent voice pool limit
    const maxPool = (def && def.pool) || 3;
    const curVoices = this.activeVoices.get(id) || 0;
    if (curVoices >= maxPool) return false;

    this.lastPlayedAt.set(id, now);
    this.activeVoices.set(id, curVoices + 1);

    try {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      // Pitch randomization (+/- 5% humanization around manifest range * explicit multiplier)
      const pMin = (def && def.pitchMin) ?? 0.96;
      const pMax = (def && def.pitchMax) ?? 1.04;
      const basePitch = pMin + Math.random() * (pMax - pMin);
      const jitter = 0.95 + Math.random() * 0.10; // +/- 5%
      src.playbackRate.value = Math.max(0.5, Math.min(2.2, basePitch * jitter * (opts.pitch || 1.0)));

      // Subtle volume humanization (+/- 6%)
      const baseVol = ((def && def.volume) ?? 0.85) * (opts.volume ?? 1.0);
      const volJitter = 0.94 + Math.random() * 0.12;
      const g = this.ctx.createGain();
      g.gain.value = Math.max(0, Math.min(1.5, baseVol * volJitter));

      src.connect(g);
      g.connect(this.sfxGain);
      src.onended = () => {
        const c = this.activeVoices.get(id) || 1;
        this.activeVoices.set(id, Math.max(0, c - 1));
      };
      src.start(0);

      if (opts.duck !== false && baseVol >= 0.75) {
        this._duckMusic(opts.duckMs || 240);
      }
      return true;
    } catch (_) {
      const c = this.activeVoices.get(id) || 1;
      this.activeVoices.set(id, Math.max(0, c - 1));
      return false;
    }
  }
}

export const audioManager = new AudioManager();

// ---------------- Convenience Hooks & Backwards-Compatible sfx Export ----------------
export function initAudio(){ return audioManager.unlock(); }
export function prebakeAudio(){ return audioManager.preload(); }
export function setMuted(m){ audioManager.setSfxEnabled(!m); }
export function setSfxVolume(v){ audioManager.setSfxVolume(v); }
export function setMusicVolume(v){ audioManager.setMusicVolume(v); }
export function setMusicEnabled(on){ audioManager.setMusicEnabled(on); }

export function haptic(pattern, enabled = true){
  if (!enabled) return;
  try {
    if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) {
      navigator.vibrate(pattern);
    }
  } catch (_) {}
}

export const sfx = {
  // Core gameplay
  pick:         () => audioManager.play("pick", { duck: false }),
  place:        () => audioManager.play("place", { duck: false }),
  invalid:      () => audioManager.play("invalid", { duck: false }),
  // Legacy aliases kept wired to exact new IDs
  select:       () => audioManager.play("ui_click", { duck: false }),
  snap:         () => audioManager.play("place", { duck: false }),
  swap:         () => audioManager.play("pick", { duck: false }),
  hatch:        () => audioManager.play("ui_open", { duck: false }),

  // 20 distinct line-clear explosion sounds (clear_1..clear_20) + 6-step rising combo ladder
  clearVariant: (sfxId) => {
    const map20 = {
      clear_11: ["clear_blackhole", 1.18],
      clear_12: ["clear_bubble", 1.08],
      clear_13: ["clear_voxel", 1.24],
      clear_14: ["clear_firework", 0.94],
      clear_15: ["clear_confetti", 1.15],
      clear_16: ["clear_dust", 0.92],
      clear_17: ["clear_electric", 1.16],
      clear_18: ["clear_glass", 1.22],
      clear_19: ["clear_lava", 0.88],
      clear_20: ["clear_bubble", 0.86]
    };
    const m = map20[sfxId];
    if (m) return audioManager.play(m[0], { pitch: m[1], duckMs: 320 });
    return audioManager.play(sfxId || "clear_voxel", { duckMs: 320 });
  },
  combo:        (step = 1) => {
    const idx = Math.max(0, Math.min(COMBO_PITCH_STEPS.length - 1, (step | 0) - 1));
    return audioManager.play("combo", { pitch: COMBO_PITCH_STEPS[idx], duckMs: 340 });
  },
  perfect:      () => audioManager.play("perfect_clear", { duckMs: 600 }),

  // Boosters
  hammer:       () => audioManager.play("hammer_smash", { duckMs: 320 }),
  bomb:         () => audioManager.play("hammer_smash", { duckMs: 320 }),
  breath:       (skinId = "ruby") => {
    const valid = ["ruby", "sapphire", "emerald", "gold", "cosmic"];
    const key = valid.includes(skinId) ? `breath_${skinId}` : "breath_ruby";
    return audioManager.play(key, { duckMs: 550 });
  },
  melt:         () => audioManager.play("block_melt", { duckMs: 420 }),
  fire:         (skinId = "ruby") => sfx.breath(skinId),
  clawGrab:     () => audioManager.play("claw_grab", { duckMs: 280 }),
  clawLift:     () => audioManager.play("ui_open", { pitch: 1.18, duck: false }),
  clawFling:    () => audioManager.play("claw_fling", { duckMs: 320 }),
  clawThrow:    () => audioManager.play("claw_fling", { duckMs: 320 }),
  clawExplode:  (sfxId) => audioManager.play(sfxId || "clear_lava", { duckMs: 360 }),

  // Dragon vocalizations
  dragonIdle:   () => audioManager.play("dragon_idle", { duck: false }),
  dragonHappy:  () => audioManager.play("dragon_happy", { duck: false }),
  dragonRoar:   () => audioManager.play("dragon_roar", { duckMs: 360 }),
  angry:        () => audioManager.play("dragon_roar", { duckMs: 360 }),

  // UI & Economy
  uiClick:      () => audioManager.play("ui_click", { duck: false }),
  uiOpen:       () => audioManager.play("ui_open", { duck: false }),
  uiClose:      () => audioManager.play("ui_close", { duck: false }),
  shopBuy:      () => audioManager.play("shop_buy", { duckMs: 350 }),
  coin:         () => audioManager.play("coin", { duck: false }),
  dailyReward:  () => audioManager.play("daily_reward", { duckMs: 450 }),
  gameOver:     () => audioManager.play("game_over", { duckMs: 600 }),
  lose:         () => audioManager.play("game_over", { duckMs: 600 }),
  heartbeat:    () => audioManager.play("dragon_idle", { duck: false }),
  relief:       () => audioManager.play("dragon_happy", { duck: false }),
  rocket:       () => audioManager.play("clear_lava", { duckMs: 320 }),
  pop:          () => audioManager.play("clear_bubble", { duckMs: 260 })
};
