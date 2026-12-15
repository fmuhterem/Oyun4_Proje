// Studio ASMR Web Audio API Synthesizer — layered warm bass, crystal marimba chimes,
// cinematic laser/booms, cute dragon growls and orchestral fanfare. Zero assets, all procedural.
let ctx = null, master = null, comp = null, noiseBuf = null, verb = null, muted = false;

function ensureCtx(){
  if (!ctx) {
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.knee.value = 20; comp.ratio.value = 7;
      comp.attack.value = 0.004; comp.release.value = 0.18;
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.62;
      comp.connect(master);
      // Master soft-clip: gentle lowpass tames harsh digital fizz for warm ASMR tone
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass"; lp.frequency.value = 6800; lp.Q.value = 0.4;
      lp.connect(master);
      comp.disconnect(); comp.connect(lp);
      master.connect(ctx.destination);
      // 1.4s white noise for whooshes, crunches & dragon fire
      const len = Math.floor(ctx.sampleRate * 1.4);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      // Skip heavy 0.9s stereo FFT ConvolverNode reverb on mobile -> eliminates audio/UI stutter on explosions!
      const isMobile = typeof window !== "undefined" && ((window.matchMedia && window.matchMedia("(pointer:coarse)").matches) || (window.devicePixelRatio || 1) > 2);
      if (!isMobile) {
        const irLen = Math.floor(ctx.sampleRate * 0.9);
        const ir = ctx.createBuffer(2, irLen, ctx.sampleRate);
        for (let ch = 0; ch < 2; ch++) {
          const d = ir.getChannelData(ch);
          for (let i = 0; i < irLen; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / irLen, 2.6);
        }
        verb = ctx.createConvolver();
        verb.buffer = ir;
        const verbGain = ctx.createGain(); verbGain.gain.value = 0.22;
        verb.connect(verbGain); verbGain.connect(comp);
      }
    } catch (e) {}
  }
  if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
  return !!ctx;
}

// ---------- OfflineAudioContext Pre-Rendered AudioBuffer Cache (ZERO runtime Oscillator/Filter creation on blasts!) ----------
const BAKED = {};
let _baking = false;
function bakeAllSfx(){
  if (_baking) return;
  const OAC = typeof window !== "undefined" && (window.OfflineAudioContext || window.webkitOfflineAudioContext);
  if (!OAC) return;
  _baking = true;
  const sr = 22050;
  const renderOne = (key, dur, build) => {
    try {
      const off = new OAC(1, Math.ceil(sr * dur), sr);
      build(off, sr);
      off.startRendering().then(buf => { BAKED[key] = buf; }).catch(() => {});
    } catch (_) {}
  };
  const addTone = (off, f0, f1, dur, type, vol, t0 = 0) => {
    const o = off.createOscillator(), g = off.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(24, f1), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.01, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(off.destination); o.start(t0); o.stop(t0 + dur + 0.02);
  };
  const addNoise = (off, dur, f0, f1, type, vol, t0 = 0) => {
    const len = Math.ceil(sr * dur), nb = off.createBuffer(1, len, sr), d = nb.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const s = off.createBufferSource(); s.buffer = nb;
    const flt = off.createBiquadFilter(); flt.type = type; flt.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) flt.frequency.exponentialRampToValueAtTime(Math.max(60, f1), t0 + dur);
    const g = off.createGain();
    g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(flt); flt.connect(g); g.connect(off.destination); s.start(t0); s.stop(t0 + dur + 0.02);
  };
  renderOne("select", 0.16, off => { addTone(off, 340, 660, 0.07, "sine", 0.35); addTone(off, 880, 880, 0.10, "sine", 0.18, 0.01); });
  renderOne("pop", 0.32, off => {
    addTone(off, 165, 48, 0.13, "sine", 0.45);
    addNoise(off, 0.05, 1600, 3200, "bandpass", 0.16);
    addTone(off, 659.25, 665, 0.22, "sine", 0.26, 0.01);
    addTone(off, 1046.5, 1052, 0.24, "sine", 0.18, 0.045);
  });
  renderOne("coin", 0.32, off => { addTone(off, 987.77, 990, 0.15, "sine", 0.24); addTone(off, 1318.5, 1322, 0.24, "sine", 0.25, 0.06); });
  renderOne("dragonEat", 0.34, off => {
    addTone(off, 240, 430, 0.09, "sine", 0.28);
    addTone(off, 180, 320, 0.10, "triangle", 0.20, 0.05);
    addTone(off, 1046.5, 1050, 0.20, "sine", 0.18, 0.11);
  });
  renderOne("rocket", 0.44, off => {
    addTone(off, 280, 2400, 0.22, "sawtooth", 0.18);
    addTone(off, 1350, 320, 0.26, "sawtooth", 0.14, 0.14);
    addNoise(off, 0.34, 600, 3000, "bandpass", 0.20, 0.02);
  });
  renderOne("bomb", 0.48, off => {
    addTone(off, 130, 30, 0.38, "sine", 0.58);
    addNoise(off, 0.36, 1500, 160, "lowpass", 0.38, 0.01);
    addTone(off, 195, 55, 0.26, "sine", 0.16, 0.01);
  });
}
function playBaked(key, rate = 1.0, vol = 0.85){
  const buf = BAKED[key];
  if (!buf || !ensureCtx()) return false;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  if (rate !== 1.0) src.playbackRate.value = rate;
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(g); g.connect(comp);
  src.start();
  return true;
}

export function initAudio(){ ensureCtx(); bakeAllSfx(); }
// Hard-mute everything instantly (level quit) — next user gesture resumes via initAudio()
export function stopAllAudio(){
  if (ctx && ctx.state === "running") ctx.suspend().catch(() => {});
}
export function setMuted(m){
  muted = !!m;
  if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.62, ctx.currentTime, 0.02);
}

// ---------- primitives ----------
function osc(freq0, freq1, dur, type = "sine", vol = 0.25, delay = 0, wet = 0.15){
  if (!ensureCtx()) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(Math.max(24, freq0), t);
  if (freq1 && freq1 !== freq0) o.frequency.exponentialRampToValueAtTime(Math.max(24, freq1), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + Math.min(0.012, dur * 0.2));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(comp);
  if (wet && verb) { const w = ctx.createGain(); w.gain.value = wet; g.connect(w); w.connect(verb); }
  o.start(t); o.stop(t + dur + 0.05);
}

function noise(dur, filterType, f0, f1, q = 2, vol = 0.2, delay = 0, wet = 0.1){
  if (!ensureCtx() || !noiseBuf) return;
  const t = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  src.playbackRate.value = 0.9 + Math.random() * 0.2;
  const flt = ctx.createBiquadFilter();
  flt.type = filterType; flt.Q.value = q;
  flt.frequency.setValueAtTime(Math.max(60, f0), t);
  if (f1 && f1 !== f0) flt.frequency.exponentialRampToValueAtTime(Math.max(60, f1), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + Math.min(0.018, dur * 0.22));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(flt); flt.connect(g); g.connect(comp);
  if (wet && verb) { const w = ctx.createGain(); w.gain.value = wet; g.connect(w); w.connect(verb); }
  src.start(t); src.stop(t + dur + 0.05);
}

// Warm cinematic sub-bass drop ("ŞAP!" / bomb / boom)
function subDrop(f0 = 130, f1 = 36, dur = 0.34, vol = 0.5){
  osc(f0, f1, dur, "sine", vol, 0, 0.35);
  osc(f0 * 1.5, f1 * 1.5, dur * 0.6, "triangle", vol * 0.3, 0, 0.25);
}

// Marimba / crystal "çın" voice: sine fundamental + fast-decaying 4th harmonic
function marimba(freq, dur = 0.28, vol = 0.2, delay = 0){
  if (!ensureCtx()) return;
  const t = ctx.currentTime + delay;
  [[1, 1], [3.98, 0.22], [9.2, 0.06]].forEach(([mult, hv]) => {
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = "sine"; o.frequency.value = freq * mult;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol * hv, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur / (mult > 4 ? 2.4 : 1));
    o.connect(g); g.connect(comp);
    if (verb) { const w = ctx.createGain(); w.gain.value = 0.4; g.connect(w); w.connect(verb); }
    o.start(t); o.stop(t + dur + 0.05);
  });
}

// Laser energy zap with pitch wobble
function laserZap(f0 = 300, f1 = 2400, dur = 0.3, vol = 0.2, delay = 0){
  if (!ensureCtx()) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(); const g = ctx.createGain();
  const lfo = ctx.createOscillator(); const lfoG = ctx.createGain();
  o.type = "sawtooth";
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
  lfo.frequency.value = 38; lfoG.gain.value = f0 * 0.06;
  lfo.connect(lfoG); lfoG.connect(o.frequency);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  const flt = ctx.createBiquadFilter(); flt.type = "bandpass"; flt.frequency.value = 1600; flt.Q.value = 1.4;
  o.connect(flt); flt.connect(g); g.connect(comp);
  if (verb) { const w = ctx.createGain(); w.gain.value = 0.3; g.connect(w); w.connect(verb); }
  o.start(t); lfo.start(t); o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
}

// Pentatonic crystal scale — rising combos climb the ladder
const CHIME = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.5, 1567.98, 1760.0];
let comboStep = 0, lastPopMs = 0;

export const sfx = {
  // Jelly touch "pıt" — soft elastic poke
  select(){
    if (playBaked("select", 1.0, 0.85)) return;
    osc(340, 660, 0.07, "sine", 0.26);
    marimba(880, 0.12, 0.05, 0.01);
  },

  // Jelly slide "pıt-vuuş" — stretch + airy whoosh
  swap(){
    osc(300, 720, 0.09, "sine", 0.22);
    osc(560, 420, 0.11, "triangle", 0.1, 0.045);
    noise(0.14, "bandpass", 700, 2100, 2.4, 0.13);
  },

  // Rubbery "boing" rejection
  invalid(){
    osc(220, 130, 0.12, "triangle", 0.2);
    osc(170, 105, 0.15, "sine", 0.18, 0.08);
  },

  // "ŞAP!" deep sub snap + sugar transient + crystal marimba cascade (pitch climbs with combo)
  pop(n = 3){
    const now = performance.now();
    if (now - lastPopMs < 55) return; // throttle simultaneous pops on huge cascades/explosions -> zero audio-thread stutter!
    comboStep = (now - lastPopMs < 1100) ? Math.min(CHIME.length - 1, comboStep + 1) : 0;
    lastPopMs = now;
    if (playBaked("pop", 1.0 + comboStep * 0.065, 0.9)) return;
    subDrop(150 + comboStep * 8, 46, 0.14, 0.42);              // warm bass "ŞAP"
    noise(0.05, "bandpass", 1400, 3400, 1.4, 0.12);             // soft sugar crack
    osc(720 + comboStep * 30, 900 + comboStep * 30, 0.05, "sine", 0.04); // tiny bite
    const count = Math.min(n, 6);
    for (let i = 0; i < count; i++) {
      const f = CHIME[Math.min(CHIME.length - 1, comboStep + i)];
      marimba(f, 0.3, 0.2, i * 0.038);                          // "çın" cascade
      osc(f * 2, f * 2.02, 0.16, "sine", 0.06, i * 0.038 + 0.008, 0.3);
    }
  },

  // Rainbow Disco Ball — rising 8-note arpeggio + laser sweep + sub drop
  disco(){
    const seq = [523.25, 659.25, 783.99, 1046.5, 880.0, 1174.66, 1318.5, 1567.98];
    seq.forEach((f, i) => {
      marimba(f, 0.3, 0.17, i * 0.055);
      osc(f * 0.5, f * 0.5, 0.2, "sine", 0.06, i * 0.055);
    });
    laserZap(400, 3200, 0.55, 0.16, 0.05);
    noise(0.5, "highpass", 3000, 8000, 0.8, 0.08, 0.1, 0.4);
    subDrop(160, 40, 0.4, 0.4);
  },

  // Rocket row/col — thick laser "vııı-zzzt" with falling zap tail
  rocket(){
    if (playBaked("rocket", 1.0, 0.88)) return;
    laserZap(280, 2600, 0.24, 0.2);
    laserZap(1400, 300, 0.3, 0.13, 0.16);
    noise(0.4, "bandpass", 500, 3200, 1.6, 0.18, 0.02, 0.3);
  },

  // Bomb / shockwave — cinematic sub boom + metallic clang + debris crunch
  bomb(){
    if (playBaked("bomb", 1.0, 0.95)) return;
    subDrop(125, 30, 0.42, 0.55);
    noise(0.4, "lowpass", 1600, 160, 0.8, 0.34, 0.02, 0.5);
    osc(190, 52, 0.3, "sine", 0.1, 0.01, 0.3);                // soft metallic ping
    noise(0.22, "bandpass", 900, 300, 1.2, 0.2, 0.06, 0.4);    // debris
    marimba(1567.98, 0.35, 0.07, 0.18);                        // golden ring-out
  },

  // Cute dragon gulp "mm-mnom" + happy chime
  dragonEat(){
    if (playBaked("dragonEat", 0.96 + Math.random() * 0.1, 0.85)) return;
    osc(240, 430, 0.09, "sine", 0.22);
    osc(180, 320, 0.1, "triangle", 0.16, 0.06);
    osc(120, 200, 0.11, "sine", 0.18, 0.12);                   // happy mumble
    marimba(1046.5, 0.24, 0.12, 0.14);
    marimba(1567.98, 0.3, 0.09, 0.2);
  },

  // Dragon fire — low growl rumble + roaring whoosh + crackle
  fire(){
    const t0 = ctx ? ctx.currentTime : 0;
    if (ensureCtx()) {
      const o = ctx.createOscillator(); const g = ctx.createGain(); const lfo = ctx.createOscillator(); const lg = ctx.createGain();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(85, t0);
      o.frequency.linearRampToValueAtTime(160, t0 + 0.2);
      o.frequency.linearRampToValueAtTime(110, t0 + 0.5);
      lfo.frequency.value = 24; lg.gain.value = 22;
      lfo.connect(lg); lg.connect(o.frequency);
      const flt = ctx.createBiquadFilter(); flt.type = "lowpass"; flt.frequency.value = 620;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.16, t0 + 0.06);
      g.gain.setValueAtTime(0.16, t0 + 0.3);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.55);
      o.connect(flt); flt.connect(g); g.connect(comp);
      if (verb) { const w = ctx.createGain(); w.gain.value = 0.3; g.connect(w); w.connect(verb); }
      o.start(t0); lfo.start(t0); o.stop(t0 + 0.6); lfo.stop(t0 + 0.6);
    }
    noise(0.5, "bandpass", 320, 1500, 1.1, 0.26, 0.04, 0.45);  // fire whoosh
    noise(0.35, "lowpass", 420, 140, 0.8, 0.2, 0.1, 0.4);       // rumble tail
  },

  // Sparkling coin / UI chime
  coin(){
    if (playBaked("coin", 1.0, 0.85)) return;
    marimba(987.77, 0.16, 0.16);
    marimba(1318.5, 0.3, 0.18, 0.07);
    osc(2637, 2637, 0.18, "sine", 0.07, 0.08, 0.5);
  },

  // Joyful orchestral victory fanfare — strings pad + brass stab + timpani + shimmer
  win(){
    const mel = [
      [523.25, 0.00, 0.22], [659.25, 0.12, 0.22], [783.99, 0.24, 0.24],
      [1046.5, 0.38, 0.5], [783.99, 0.38, 0.4], [659.25, 0.38, 0.4],
      [1318.5, 0.54, 0.55], [1567.98, 0.66, 0.6]
    ];
    mel.forEach(([f, d, dur]) => {
      osc(f, f * 1.004, dur, "triangle", 0.22, d, 0.5);
      osc(f * 2, f * 2, dur * 0.6, "sine", 0.06, d + 0.01, 0.5);
      osc(f * 0.5, f * 0.5, dur, "triangle", 0.04, d, 0.4);   // soft brass body
    });
    [523.25, 659.25, 783.99].forEach(f => osc(f, f, 0.9, "triangle", 0.035, 0.38, 0.6)); // pad
    subDrop(90, 55, 0.3, 0.3);                                   // timpani
    noise(0.5, "highpass", 6000, 9000, 0.7, 0.05, 0.4, 0.6);     // confetti sparkle
  },

  // Gentle descending "aw" on out-of-moves
  lose(){
    [392, 349.23, 311.13, 261.63].forEach((f, i) => {
      osc(f, f * 0.96, 0.26, "triangle", 0.2, i * 0.15, 0.4);
      osc(f * 0.5, f * 0.48, 0.3, "sine", 0.1, i * 0.15, 0.4);
    });
  },

  // Wooden build knock + chime
  build(){
    noise(0.07, "bandpass", 700, 500, 2, 0.25);                  // knock
    osc(440, 660, 0.16, "triangle", 0.2);
    osc(660, 880, 0.24, "sine", 0.2, 0.11, 0.4);
    marimba(1046.5, 0.3, 0.12, 0.16);
  },

  // Card-shuffle swish + scattered notes
  shuffle(){
    noise(0.42, "bandpass", 500, 2300, 1.8, 0.22, 0, 0.4);
    noise(0.2, "highpass", 2400, 5000, 1, 0.1, 0.12, 0.5);
    [440, 554, 659, 880].forEach((f, i) => marimba(f, 0.18, 0.13, i * 0.06));
  },

  // Mechanical hatch open + spring pop for 3-pad tray refill
  hatch(){
    noise(0.14, "bandpass", 900, 2200, 2.2, 0.22, 0, 0.25);
    osc(180, 320, 0.12, "triangle", 0.22, 0.02);
    osc(320, 640, 0.16, "sine", 0.18, 0.12);
    marimba(783.99, 0.18, 0.14, 0.18);
    marimba(1046.5, 0.22, 0.16, 0.24);
  },

  // Tactile Lego toy-plastic snap/click on block placement
  snap(){
    noise(0.035, "bandpass", 1800, 3200, 2.4, 0.28);
    osc(220, 110, 0.065, "triangle", 0.34);
    marimba(587.33, 0.11, 0.15, 0.015);
  }
};
