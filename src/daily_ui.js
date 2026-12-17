// Item 2: Daily Reward Screen — 7-Day Soft Streak + 10-Slice Glossy Toy-Brick Prize Wheel + 24h Ad-Free Grand Prize
import {
  save, ads, ECONOMY,
  getDailyStreakState, claimDailyStreak, doubleDailyStreakWithAd,
  getWheelState, getEffectiveWheelSlices, spinWheel,
  getAdFreeRemaining, hasAnyDailyNotification, addGold, grantOnce,
  getDailyQuests, claimDailyQuest
} from "./save.js";
import { t, fmtNum } from "./i18n.js";
import { sfx, haptic } from "./audio.js";
import { BrickTab } from "./brick_ui.js";
import { ev } from "./analytics.js";

const $ = id => document.getElementById(id);

export function createDailyController({ ScreenMgr, safeClick, toast, updateHUD, refreshBoosterStates, onRewardFX }){
  let activeTab = "streak"; // "streak" | "wheel" | "quests"
  let wheelAngle = 0;       // radians
  let spinning = false;
  let oddsOpen = false;
  let timerInterval = null;
  let x2Offer = null;       // {gold, src, used} — Item 5: post-reward "2x via ad" offer

  function setX2Offer(gold, src){
    if (gold > 0) x2Offer = { gold, src, used: false };
  }
  function clearX2Offer(){ x2Offer = null; }

  function mountX2Offer(parent){
    const old = parent.querySelector(".x2-offer");
    if (old) old.remove();
    if (!x2Offer || x2Offer.used) return;
    const box = document.createElement("div");
    box.className = "x2-offer";
    box.style.cssText = "display:flex;flex-direction:column;gap:6px;margin-top:8px";
    const st = ads.rewardedStatus();
    const btn = document.createElement("button");
    btn.className = "brick-btn brick-blue studs-3";
    btn.style.width = "100%";
    btn.disabled = st !== "ready";
    btn.textContent = st === "ready"
      ? `▶ ${t("x2Offer")} (+${fmtNum(x2Offer.gold)} 🪙)`
      : (st === "loading" || st === "showing" ? `⏳ ${t("loading")}` : `▶ ${t("notReady")}`);
    safeClick(btn, async () => {
      if (x2Offer.used) return;
      if (ads.rewardedStatus() === "showing") { toast(t("loading")); return; }
      const ok = await ads.showRewarded("reward_x2_" + x2Offer.src);
      if (!ok) { toast(t("notReady")); return; }
      if (!grantOnce("x2-" + x2Offer.src)) { toast(t("dailyClaimed")); return; }
      x2Offer.used = true;
      addGold(x2Offer.gold);
      sfx.coin();
      spawnFlyBurst(btn, "🪙");
      toast(`✨ +${fmtNum(x2Offer.gold)} 🪙`);
      updateHUD();
      clearX2Offer();
      render();
    });
    const no = document.createElement("button");
    no.className = "brick-btn brick-slate small studs-2";
    no.style.cssText = "width:100%;opacity:.75";
    no.textContent = t("noThanks");
    safeClick(no, () => { clearX2Offer(); render(); });
    box.append(btn, no);
    parent.appendChild(box);
  }

  function formatCountdown(ms){
    const s = Math.max(0, Math.floor(ms / 1000));
    const hh = String(Math.floor(s / 3600)).padStart(2, "0");
    const mm = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
    const ss = String(s % 60).padStart(2, "0");
    return `${hh}:${mm}:${ss}`;
  }

  function rewardIconsForDay(rew){
    const parts = [];
    if (rew.gold) parts.push(`🪙 ${fmtNum(rew.gold)}`);
    if (rew.boosters) {
      const bIc = { hammer: "🔨", undo: "↩️", rotate: "🔄", refresh: "✨", dragonFire: "🔥", dragonClaw: "🐾" };
      const keys = Object.keys(rew.boosters);
      if (keys.length >= 6) parts.push("⚡ ×1");
      else keys.forEach(k => parts.push(`${bIc[k] || "⚡"}×${rew.boosters[k]}`));
    }
    if (rew.vouchers) parts.push(`🎟️×${rew.vouchers}`);
    return parts.join(" · ");
  }

  function spawnFlyBurst(fromEl, emoji = "🪙"){
    if (!fromEl) return;
    const r = fromEl.getBoundingClientRect();
    const sx = r.left + r.width * 0.5;
    const sy = r.top + r.height * 0.5;
    for (let i = 0; i < 7; i++) {
      const sp = document.createElement("div");
      sp.className = "fly-token";
      sp.textContent = emoji;
      sp.style.left = sx + "px";
      sp.style.top = sy + "px";
      document.body.appendChild(sp);
      const dx = (Math.random() - 0.5) * 140;
      const dy = -110 - Math.random() * 120;
      requestAnimationFrame(() => {
        sp.style.transform = `translate3d(${dx.toFixed(0)}px, ${dy.toFixed(0)}px, 0) scale(1.25)`;
        sp.style.opacity = "0";
      });
      setTimeout(() => sp.remove(), 700);
    }
  }

  function renderTabs(){
    const el = $("dailyTabs");
    if (!el) return;
    el.innerHTML = "";
    const stReady = getDailyStreakState().ready;
    const whReady = getWheelState().freeAvailable;
    const qs = getDailyQuests();
    const qReady = !qs.clockError && qs.quests.some(x => x.done && !x.claimed);
    const defs = [
      { id: "streak", lbl: (stReady ? "● " : "") + t("tabStreak") },
      { id: "wheel",  lbl: (whReady ? "● " : "") + t("tabWheel") },
      { id: "quests", lbl: (qReady ? "● " : "") + t("tabQuests") }
    ];
    for (const d of defs) {
      el.appendChild(BrickTab({
        text: d.lbl,
        active: activeTab === d.id,
        onClick: () => {
          if (spinning || ScreenMgr.isLocked()) return;
          activeTab = d.id;
          sfx.select();
          render();
        }
      }));
    }
  }

  function renderStreak(){
    const wrap = $("dailyStreakView");
    if (!wrap) return;
    wrap.innerHTML = "";
    const st = getDailyStreakState();
    const grid = document.createElement("div");
    grid.className = "streak-grid";

    st.rewards.forEach((rew, idx) => {
      const card = document.createElement("div");
      const isGrand = !!rew.grand;
      const isDone = st.claimedToday ? idx <= st.currentIdx : idx < st.currentIdx;
      const isToday = !st.claimedToday && idx === st.currentIdx;
      const isLocked = !isDone && !isToday;
      card.className = "streak-card" + (isGrand ? " grand" : "") + (isDone ? " done" : "") + (isToday ? " today" : "") + (isLocked ? " locked" : "");
      card.innerHTML = `
        <div class="st-day">${t("dayLabel")} ${rew.day}${isGrand ? " 👑" : ""}</div>
        <div class="st-ic">${isGrand ? "🧰" : (rew.gold ? "🪙" : "⚡")}</div>
        <div class="st-val">${rewardIconsForDay(rew)}</div>
        <div class="st-tag">${isDone ? "✔ " + t("claimed") : isToday ? "★ " + t("free") : "🔒"}</div>`;
      grid.appendChild(card);
    });
    wrap.appendChild(grid);

    const actions = document.createElement("div");
    actions.style.cssText = "display:flex;flex-direction:column;gap:8px;margin-top:10px";

    const btnClaim = document.createElement("button");
    btnClaim.id = "btnStreakClaim";
    btnClaim.className = "brick-btn studs-3 " + (st.ready ? "brick-green" : "brick-slate");
    btnClaim.style.width = "100%";
    btnClaim.disabled = !st.ready;
    btnClaim.textContent = st.clockError ? t("clockError") : (st.ready ? `🎁 ${t("claimReward")}` : `✔ ${t("claimed")}`);
    safeClick(btnClaim, () => {
      const res = claimDailyStreak();
      if (!res.ok) { toast(res.reason === "clock" ? t("clockError") : t("dailyClaimed")); return; }
      sfx.dailyReward();
      haptic([20, 28, 35], save.haptics !== false);
      spawnFlyBurst(btnClaim, res.reward.gold ? "🪙" : "⚡");
      if (res.summary.fallbackGold > 0) toast(t("capToGold"));
      else toast(`🎁 ${t("dayLabel")} ${res.day}: ${rewardIconsForDay(res.reward)}`);
      refreshBoosterStates();
      updateHUD();
      refreshAdFreeBadges();
      if (onRewardFX) onRewardFX();
      setX2Offer(res.summary.gold, "streak");
      render();
    });
    actions.appendChild(btnClaim);
    if (!st.canDoubleToday) mountX2Offer(actions);

    if (st.canDoubleToday) {
      const adReady = ads.isRewardedReady();
      const btnX2 = document.createElement("button");
      btnX2.id = "btnStreakDouble";
      btnX2.className = "brick-btn brick-blue small studs-3";
      btnX2.style.width = "100%";
      btnX2.disabled = !adReady;
      const _x2st = ads.rewardedStatus();
      btnX2.textContent = adReady ? `▶ ${t("streakDoubleAd")}` : (_x2st === "loading" || _x2st === "showing" ? `⏳ ${t("loading")}` : `▶ ${t("notReady")}`);
      safeClick(btnX2, async () => {
        if (ads.rewardedStatus() === "showing") { toast(t("loading")); return; }
        const ok = await ads.showRewarded("daily_streak_x2");
        if (!ok) { toast(t("notReady")); return; }
        const res = doubleDailyStreakWithAd();
        if (res.ok) {
          sfx.dailyReward();
          spawnFlyBurst(btnX2, "✨");
          toast(`✨ x2 ${rewardIconsForDay(res.reward)}`);
          refreshBoosterStates();
          updateHUD();
          render();
        }
      });
      actions.appendChild(btnX2);
    }

    wrap.appendChild(actions);
  }

  function drawWheel(){
    const cv = $("wheelCanvas");
    if (!cv) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = 248;
    if (cv.width !== Math.round(size * dpr)) {
      cv.width = cv.height = Math.round(size * dpr);
      cv.style.width = cv.style.height = size + "px";
    }
    const ctx = cv.getContext("2d");
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, size, size);

    const cx = size / 2, cy = size / 2, R = size * 0.43;
    const { slices } = getEffectiveWheelSlices();
    const n = slices.length || 10;
    const step = (Math.PI * 2) / n;

    // Outer 3D sapphire-gold toy-brick bezel with glowing studs!
    ctx.beginPath();
    ctx.arc(cx, cy, R + 13, 0, Math.PI * 2);
    const bezGrad = ctx.createLinearGradient(0, cy - R - 13, 0, cy + R + 13);
    bezGrad.addColorStop(0, "#FFE04A");
    bezGrad.addColorStop(0.5, "#FF8A00");
    bezGrad.addColorStop(1, "#9E4C00");
    ctx.fillStyle = bezGrad;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#FFF5B0";
    ctx.stroke();

    // Rim studs around outer ring
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + wheelAngle * 0.15;
      const sx = cx + Math.cos(a) * (R + 6.5);
      const sy = cy + Math.sin(a) * (R + 6.5);
      ctx.beginPath();
      ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 === 0 ? "#FFF8C8" : "#1E6FFF";
      ctx.fill();
    }

    // Rotate wheel slices so slice `i` center is at `wheelAngle + i*step`
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(wheelAngle);

    for (let i = 0; i < n; i++) {
      const sl = slices[i];
      const a0 = i * step - step / 2 - Math.PI / 2;
      const a1 = a0 + step;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, R, a0, a1);
      ctx.closePath();

      if (sl.grand) {
        const g = ctx.createRadialGradient(0, 0, 8, 0, 0, R);
        g.addColorStop(0, "#FFF9C4");
        g.addColorStop(0.55, "#FFC800");
        g.addColorStop(1, "#FF8A00");
        ctx.fillStyle = g;
      } else {
        ctx.fillStyle = sl.color || "#1E6FFF";
      }
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = sl.grand ? "#FFFFFF" : "rgba(255,255,255,0.45)";
      ctx.stroke();

      // Slice icon + short text
      ctx.save();
      ctx.rotate(i * step - Math.PI / 2);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "900 17px sans-serif";
      ctx.fillStyle = sl.grand ? "#3B1800" : "#FFFFFF";
      ctx.fillText(sl.icon || "🪙", R * 0.72, 0);
      ctx.font = "900 9.5px sans-serif";
      const lbl = sl.grand ? "24H" : (sl.gold ? String(sl.gold) : "×1");
      ctx.fillText(lbl, R * 0.45, 0);
      ctx.restore();
    }
    ctx.restore();

    // Glossy center brick hub
    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    const hub = ctx.createRadialGradient(cx - 5, cy - 6, 3, cx, cy, 24);
    hub.addColorStop(0, "#FFE04A");
    hub.addColorStop(1, "#D46A00");
    ctx.fillStyle = hub;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#FFF5B0";
    ctx.stroke();
    ctx.fillStyle = "#3B1800";
    ctx.font = "900 14px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("★", cx, cy + 1);

    // Top pointer needle (points down onto winning slice at -PI/2!)
    ctx.beginPath();
    ctx.moveTo(cx, cy - R + 12);
    ctx.lineTo(cx - 11, cy - R - 13);
    ctx.lineTo(cx + 11, cy - R - 13);
    ctx.closePath();
    ctx.fillStyle = "#E5252A";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#FFFFFF";
    ctx.stroke();

    ctx.restore();
  }

  function animateWheelTo(targetIdx, onFinish){
    spinning = true;
    const { slices } = getEffectiveWheelSlices();
    const n = slices.length || 10;
    const step = (Math.PI * 2) / n;
    // Pointer is at top (-PI/2); slice `targetIdx` center lands at top when wheelAngle ≡ -targetIdx * step (mod 2*PI)
    const desiredMod = ((-targetIdx * step) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
    const curMod = ((wheelAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    let delta = desiredMod - curMod;
    if (delta <= 0) delta += Math.PI * 2;
    const totalRot = delta + Math.PI * 2 * 5 + (Math.random() - 0.5) * step * 0.45;
    const startA = wheelAngle;
    const dur = 3200;
    const t0 = performance.now();
    let lastSliceTick = Math.floor(startA / step);

    function frame(now){
      const p = Math.min(1, (now - t0) / dur);
      // Quintic ease-out for crisp realistic physical wheel slowdown!
      const ep = 1 - Math.pow(1 - p, 4.2);
      wheelAngle = startA + totalRot * ep;
      const curSlice = Math.floor(wheelAngle / step);
      if (curSlice !== lastSliceTick) {
        lastSliceTick = curSlice;
        sfx.select();
      }
      drawWheel();
      if (p < 1) {
        requestAnimationFrame(frame);
      } else {
        spinning = false;
        if (onFinish) onFinish();
      }
    }
    requestAnimationFrame(frame);
  }

  function renderWheel(){
    const wrap = $("dailyWheelView");
    if (!wrap) return;
    const st = getWheelState();
    const { slices, grandLocked } = getEffectiveWheelSlices();
    const spinCount = $("wheelSpinCount");
    if (spinCount) {
      spinCount.textContent = st.clockError ? "" : t("adSpinsRemaining", {
        left: fmtNum(st.adSpinsLeft),
        max: fmtNum(st.adMax)
      });
      spinCount.style.display = st.clockError ? "none" : "block";
    }

    if ($("wheelGrandBanner")) {
      $("wheelGrandBanner").textContent = `👑 ${t("grandPrize")}: ${t("wAdFree24")}` + (grandLocked ? ` (✔)` : "");
    }
    if ($("wheelTimer")) {
      $("wheelTimer").textContent = st.freeAvailable
        ? `★ ${t("spinFree")}`
        : `${t("nextSpinIn")} ${formatCountdown(st.nextFreeMs)}`;
    }
    const btnSpin = $("btnWheelSpin");
    if (btnSpin) {
      if (st.clockError) {
        btnSpin.disabled = true;
        btnSpin.className = "brick-btn brick-slate studs-3";
        btnSpin.textContent = t("clockError");
      } else if (st.freeAvailable) {
        btnSpin.disabled = spinning;
        btnSpin.className = "brick-btn brick-green studs-3";
        btnSpin.textContent = `🎡 ${t("spinFree")}`;
      } else if (st.adSpinsLeft > 0) {
        const adOk = ads.isRewardedReady();
        btnSpin.disabled = spinning || !adOk;
        btnSpin.className = "brick-btn brick-blue studs-3";
        const _spst = ads.rewardedStatus();
        btnSpin.textContent = adOk ? `▶ ${t("spinAd")}` : (_spst === "loading" || _spst === "showing" ? `⏳ ${t("loading")}` : `▶ ${t("notReady")}`);
      } else {
        btnSpin.disabled = true;
        btnSpin.className = "brick-btn brick-slate studs-3";
        btnSpin.textContent = t("spinDone");
      }
    }

    const oddsBox = $("wheelOddsBox");
    if (oddsBox) {
      oddsBox.classList.toggle("show", oddsOpen);
      if (oddsOpen) {
        oddsBox.innerHTML = `<div style="font-weight:900;color:#FFC800;margin-bottom:4px">${t("wheelOddsTitle")}</div>` +
          slices.map(s => `<div class="odds-row"><span>${s.icon} ${t(s.labelKey)}</span><b>${s.probPct}%</b></div>`).join("");
      }
    }
    mountX2Offer(wrap);
    drawWheel();
  }

  function triggerSpin(){
    if (spinning) return;
    const st = getWheelState();
    if (st.clockError) { toast(t("clockError")); return; }
    if (st.freeAvailable) {
      const res = spinWheel(false);
      if (!res.ok) return;
      finishSpinFlow(res);
      return;
    }
    if (st.adSpinsLeft > 0) {
      if (ads.rewardedStatus() === "showing") { toast(t("loading")); return; }
      ads.showRewarded("daily_wheel_extra").then(ok => {
        if (!ok) { toast(t("notReady")); return; }
        const res = spinWheel(true);
        if (!res.ok) return;
        finishSpinFlow(res);
      });
    }
  }

  function finishSpinFlow(res){
    renderWheel();
    animateWheelTo(res.index, () => {
      const sl = res.slice;
      const r = res.result;
      sfx.dailyReward();
      haptic([25, 30, 45], save.haptics !== false);
      spawnFlyBurst($("wheelCanvas"), sl.icon || "🪙");
      if (r.adFreeHours) {
        toast(`👑 ${t("grandPrize")}: ${t("wAdFree24")}!`);
      } else if (r.fallbackGold > 0 && r.granted === 0) {
        toast(t("capToGold"));
      } else if (r.gold) {
        toast(`🪙 +${fmtNum(r.gold)}`);
      } else if (r.booster) {
        toast(`${sl.icon} +${r.granted} ${t(r.booster)}`);
      } else if (r.vouchers) {
        const needed = ECONOMY.goldSinks?.voucherUnlockCost || 3;
        toast(`🎟️ +${r.vouchers} · ${t("skinVoucherProgress", {
          current: fmtNum(save.skinVouchers || 0),
          needed: fmtNum(needed)
        })}`);
      }
      refreshBoosterStates();
      updateHUD();
      refreshAdFreeBadges();
      if (onRewardFX) onRewardFX();
      setX2Offer(r.gold, "wheel");
      render();
    });
  }

  function renderQuests(){
    const wrap = $("dailyQuestsView");
    if (!wrap) return;
    wrap.innerHTML = "";
    const qs = getDailyQuests();
    if (qs.clockError) {
      wrap.innerHTML = `<div style="text-align:center;font-weight:900;color:#FFC800;padding:14px">${t("clockError")}</div>`;
      return;
    }
    const head = document.createElement("div");
    head.style.cssText = "display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:4px 8px;margin:6px 2px 10px";
    head.innerHTML = `<span style="font-weight:900;font-size:13px;color:#8ea2c2">${t("questsCompletedCount", {
      done: fmtNum(qs.doneCount),
      total: fmtNum(qs.quests.length)
    })}</span>` +
      `<span style="font-weight:900;font-size:12px;color:#FFC800">${t("questAllBonus")}: +${fmtNum(qs.bonusGold)} 🪙</span>`;
    wrap.appendChild(head);

    for (const q of qs.quests) {
      const card = document.createElement("div");
      card.className = "quest-card" + (q.claimed ? " claimed" : q.done ? " done" : "");
      card.style.cssText = "display:flex;align-items:center;gap:10px;background:rgba(255,255,255,.07);border:2px solid " +
        (q.claimed ? "#17B26A" : q.done ? "#FFC800" : "rgba(255,255,255,.14)") +
        ";border-radius:14px;padding:10px 12px;margin-bottom:8px";
      const frac = Math.min(1, q.prog / q.target);
      card.innerHTML = `
        <div style="font-size:26px;flex:0 0 auto">${q.claimed ? "✔" : q.icon}</div>
        <div style="flex:1;min-width:0">
          <div style="font-weight:900;font-size:13px;color:#fff">${t(q.nameKey, { n: q.target })}</div>
          <div style="font-size:11px;color:#b9c6e8;margin-top:1px">${t(q.subKey, { n: q.target })}</div>
          <div style="height:7px;border-radius:4px;background:rgba(0,0,0,.4);margin-top:6px;overflow:hidden">
            <div style="height:100%;width:${(frac * 100).toFixed(0)}%;background:${q.done ? "#17B26A" : "linear-gradient(90deg,#FFC800,#FF8A00)"};border-radius:4px;transition:width .3s"></div>
          </div>
        </div>
        <div style="flex:0 0 auto;text-align:center">
          <div style="font-weight:900;font-size:12px;color:#FFC800">+${fmtNum(q.gold)}</div>
          <div style="font-size:9px;color:#8ea2c2;font-weight:800;max-width:100px">${t("questProgressLabel", {
            current: fmtNum(q.prog),
            target: fmtNum(q.target)
          })}</div>
        </div>`;
      if (q.done && !q.claimed) {
        const btn = document.createElement("button");
        btn.className = "brick-btn brick-green small studs-2";
        btn.style.cssText = "flex:0 0 auto;margin-left:6px";
        btn.textContent = t("claimReward");
        safeClick(btn, () => {
          const res = claimDailyQuest(q.id);
          if (!res.ok) { toast(res.reason === "incomplete" ? t("questIncomplete") : t("dailyClaimed")); return; }
          ev.questClaimed && ev.questClaimed(q.id, res.gold + (res.bonus || 0), !!res.bonus);
          sfx.dailyReward();
          haptic([20, 28, 35], save.haptics !== false);
          spawnFlyBurst(btn, "🪙");
          toast(`🎁 +${fmtNum(res.gold)} 🪙` + (res.bonus ? ` · 👑 +${fmtNum(res.bonus)} 🪙` : ""));
          updateHUD();
          refreshAdFreeBadges();
          if (onRewardFX) onRewardFX();
          setX2Offer(res.gold + res.bonus, "quest_" + q.id);
          render();
        });
        card.appendChild(btn);
      }
      wrap.appendChild(card);
    }

    if (qs.allClaimed && !qs.bonusClaimed) {
      // unreachable normally (bonus auto-grants on last claim) — kept as safety
    } else if (qs.allClaimed) {
      const done = document.createElement("div");
      done.style.cssText = "text-align:center;font-weight:900;color:#17B26A;font-size:13px;padding:8px 0 4px";
      done.textContent = `🏆 ${t("questsAllDone")}`;
      wrap.appendChild(done);
    }
    mountX2Offer(wrap);
  }

  function render(){
    if ($("dailyTitle")) $("dailyTitle").textContent = t("dailyTitle");
    if ($("dailyVoucherChip")) $("dailyVoucherChip").textContent = `🎟️ ${t("skinVoucherProgress", {
      current: fmtNum(save.skinVouchers || 0),
      needed: fmtNum(ECONOMY.goldSinks?.voucherUnlockCost || 3)
    })}`;
    renderTabs();
    const sv = $("dailyStreakView"), wv = $("dailyWheelView"), qv = $("dailyQuestsView");
    if (sv) sv.style.display = activeTab === "streak" ? "block" : "none";
    if (wv) wv.style.display = activeTab === "wheel" ? "block" : "none";
    if (qv) qv.style.display = activeTab === "quests" ? "block" : "none";
    if (activeTab === "streak") renderStreak();
    else if (activeTab === "quests") renderQuests();
    else renderWheel();
  }

  function refreshAdFreeBadges(){
    const af = getAdFreeRemaining();
    const txt = af.active ? `👑 ${t("adFreeBadge")}: ${af.hours}sa ${af.mins}dk` : "";
    for (const id of ["menuAdFreeBadge", "goAdFreeBadge"]) {
      const el = $(id);
      if (!el) continue;
      el.style.display = af.active ? "inline-flex" : "none";
      if (af.active) el.textContent = txt;
    }
    if ($("dailyDot")) $("dailyDot").classList.toggle("show", hasAnyDailyNotification());
  }

  function open(tab = "streak"){
    activeTab = tab || "streak";
    oddsOpen = false;
    render();
    ScreenMgr.open("dailyOverlay");
    clearInterval(timerInterval);
    timerInterval = setInterval(() => {
      if ($("dailyOverlay")?.classList.contains("show") && activeTab === "wheel" && !spinning) {
        const st = getWheelState();
        if ($("wheelTimer")) {
          $("wheelTimer").textContent = st.freeAvailable
            ? `★ ${t("spinFree")}`
            : `${t("nextSpinIn")} ${formatCountdown(st.nextFreeMs)}`;
        }
      }
    }, 1000);
  }

  function close(){
    if (spinning) return;
    clearInterval(timerInterval);
    ScreenMgr.close("dailyOverlay");
  }

  // Bind buttons once
  safeClick($("btnDailyClose"), close);
  safeClick($("btnWheelSpin"), triggerSpin);
  safeClick($("btnWheelOdds"), () => {
    oddsOpen = !oddsOpen;
    sfx.select();
    renderWheel();
  });

  // Pre-render once at boot so opening takes < 10ms!
  render();
  refreshAdFreeBadges();

  return { open, close, render, refreshAdFreeBadges, isSpinning: () => spinning };
}
