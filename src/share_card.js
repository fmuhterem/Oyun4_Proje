// Item 4: Vibrant 1080x1080 Toy-Brick Share Card Generator + Capacitor Share / FileProvider (zero permissions, zero user/ad/tracking data!).
import { Capacitor } from "@capacitor/core";
import { Filesystem, Directory } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { GAME_CONFIG } from "./game_config.js";
import { BLOCK_COLORS, SIZE } from "./blocks.js";

function hexStr(n){ return "#" + (n >>> 0).toString(16).padStart(6, "0"); }

function roundRect(ctx, x, y, w, h, r){
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function loadImg(src){
  return new Promise(resolve => {
    const im = new Image();
    im.crossOrigin = "anonymous";
    im.onload = () => resolve(im);
    im.onerror = () => resolve(null);
    im.src = src;
  });
}

function drawStud(ctx, cx, cy, r, fill){
  ctx.fillStyle = "rgba(0,0,0,0.22)";
  ctx.beginPath(); ctx.arc(cx, cy + 3, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = fill;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.45)";
  ctx.beginPath(); ctx.arc(cx - r * 0.25, cy - r * 0.25, r * 0.42, 0, Math.PI * 2); ctx.fill();
}

export async function generateShareImage({ score = 0, best = 0, grid = null, beatText = "Rekorumu geç!", bestLabel = "Rekor", isRtl = false } = {}){
  const W = 1080, H = 1080;
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d");

  // 1) Vivid toy-brick royal purple-blue radial backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#35247A");
  bg.addColorStop(0.5, "#4E34A8");
  bg.addColorStop(1, "#1D134B");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const halo = ctx.createRadialGradient(W * 0.5, H * 0.42, 60, W * 0.5, H * 0.42, 540);
  halo.addColorStop(0, "rgba(146,112,255,0.52)");
  halo.addColorStop(1, "rgba(146,112,255,0)");
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, W, H);

  // Decorative toy-brick border
  roundRect(ctx, 28, 28, W - 56, H - 56, 44);
  ctx.lineWidth = 14;
  ctx.strokeStyle = "#FFC800";
  ctx.stroke();

  // 2) Top brand header + crisp app icon (dragon mascot!)
  const icon = await loadImg("/app-icon.png");
  if (icon) {
    ctx.save();
    roundRect(ctx, 84, 70, 148, 148, 32);
    ctx.clip();
    ctx.drawImage(icon, 84, 70, 148, 148);
    ctx.restore();
    roundRect(ctx, 84, 70, 148, 148, 32);
    ctx.lineWidth = 6;
    ctx.strokeStyle = "#FFE04A";
    ctx.stroke();
  }

  ctx.direction = isRtl ? "rtl" : "ltr";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.font = "900 62px 'Fredoka','Nunito',system-ui,sans-serif";
  ctx.lineWidth = 12;
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#4E1D00";
  ctx.strokeText(GAME_CONFIG.name, 260, 126);
  ctx.fillStyle = "#FFC800";
  ctx.fillText(GAME_CONFIG.name, 260, 126);

  ctx.font = "900 38px 'Fredoka','Nunito','Noto Sans Arabic',system-ui,sans-serif";
  ctx.strokeStyle = "#0F1035";
  ctx.lineWidth = 9;
  ctx.strokeText(beatText, 260, 186);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillText(beatText, 260, 186);

  // 3) Glowing glossy toy-brick 8x8 board showcase in center!
  const bSize = 460;
  const bx = (W - bSize) * 0.5, by = 252;
  // Gold brick frame
  roundRect(ctx, bx - 22, by - 22, bSize + 44, bSize + 44, 34);
  const fg = ctx.createLinearGradient(bx, by - 22, bx, by + bSize + 22);
  fg.addColorStop(0, "#FFE055");
  fg.addColorStop(0.5, "#F2A81D");
  fg.addColorStop(1, "#A86600");
  ctx.fillStyle = fg;
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = "#FFF7B8";
  ctx.stroke();

  // Inner pit
  roundRect(ctx, bx, by, bSize, bSize, 20);
  ctx.fillStyle = "#18224A";
  ctx.fill();

  const cellSz = (bSize - 24) / SIZE;
  // Use actual board if non-empty, otherwise draw an eye-catching sample brick pattern
  let hasCells = false;
  if (Array.isArray(grid)) {
    for (let r = 0; r < SIZE && !hasCells; r++) for (let c = 0; c < SIZE; c++) if (grid[r]?.[c] >= 0) hasCells = true;
  }
  const sample = [
    [-1,-1, 0, 0,-1,-1, 1, 1],
    [-1, 0, 0,-1,-1, 1, 1,-1],
    [ 2, 2, 2,-1, 3, 3,-1,-1],
    [-1, 2,-1, 3, 3, 4, 4,-1],
    [ 5, 5,-1,-1, 4, 4, 6,-1],
    [ 5, 5, 0, 0, 0,-1, 6, 6],
    [-1, 1, 1, 2, 2, 2, 6,-1],
    [ 3, 3, 1,-1, 4, 4, 5, 5]
  ];
  const srcGrid = hasCells ? grid : sample;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const cx = bx + 12 + c * cellSz;
      const cy = by + 12 + r * cellSz;
      const colIdx = srcGrid[r]?.[c] ?? -1;
      roundRect(ctx, cx + 2, cy + 2, cellSz - 4, cellSz - 4, 8);
      if (colIdx < 0) {
        ctx.fillStyle = (r + c) % 2 === 0 ? "#243366" : "#2A3B73";
        ctx.fill();
      } else {
        const base = hexStr(BLOCK_COLORS[colIdx % BLOCK_COLORS.length]);
        ctx.fillStyle = base;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = "rgba(255,255,255,0.45)";
        ctx.stroke();
        // 2x2 LEGO studs
        const sr = cellSz * 0.13;
        drawStud(ctx, cx + cellSz * 0.30, cy + cellSz * 0.30, sr, base);
        drawStud(ctx, cx + cellSz * 0.70, cy + cellSz * 0.30, sr, base);
        drawStud(ctx, cx + cellSz * 0.30, cy + cellSz * 0.70, sr, base);
        drawStud(ctx, cx + cellSz * 0.70, cy + cellSz * 0.70, sr, base);
      }
    }
  }

  // 4) Score brick plaque below board
  const sx = 120, sy = 768, sw = W - 240, sh = 196;
  roundRect(ctx, sx, sy, sw, sh, 34);
  const sg = ctx.createLinearGradient(0, sy, 0, sy + sh);
  sg.addColorStop(0, "#291F5C");
  sg.addColorStop(1, "#140E33");
  ctx.fillStyle = sg;
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = "#FFC800";
  ctx.stroke();

  const shownScore = Math.max(score || 0, best || 0);
  ctx.textAlign = "center";
  ctx.font = "900 94px 'Fredoka','Nunito',system-ui,sans-serif";
  ctx.lineWidth = 14;
  ctx.strokeStyle = "#5C2800";
  const scoreTxt = `🏆 ${shownScore.toLocaleString()}`;
  ctx.strokeText(scoreTxt, W * 0.5, sy + 82);
  ctx.fillStyle = "#FFC800";
  ctx.fillText(scoreTxt, W * 0.5, sy + 82);

  ctx.font = "900 32px 'Fredoka','Nunito','Noto Sans Arabic',system-ui,sans-serif";
  ctx.fillStyle = "#DCE5FF";
  ctx.fillText(`${bestLabel}: ${(best || shownScore).toLocaleString()}`, W * 0.5, sy + 154);

  // 5) Optional Store URL ONLY when configured (non-empty) in GAME_CONFIG.STORE_URL!
  const storeUrl = (GAME_CONFIG.STORE_URL || "").trim();
  if (storeUrl) {
    ctx.font = "800 24px system-ui,sans-serif";
    ctx.fillStyle = "#A5B8FF";
    ctx.fillText(storeUrl, W * 0.5, H - 64);
  }

  const dataUrl = cv.toDataURL("image/png", 0.92);
  // Immediately release backing buffer memory!
  cv.width = 0; cv.height = 0;
  return dataUrl;
}

export async function shareScoreCard(opts = {}){
  const dataUrl = await generateShareImage(opts);
  const storeUrl = (GAME_CONFIG.STORE_URL || "").trim();
  const text = `${GAME_CONFIG.name} — 🏆 ${(opts.score || opts.best || 0).toLocaleString()}! ${opts.beatText || ""}${storeUrl ? " " + storeUrl : ""}`.trim();

  if (Capacitor.isNativePlatform()) {
    try {
      const base64 = dataUrl.split(",")[1];
      const fileName = `dragonblocks_share_${Date.now()}.png`;
      const written = await Filesystem.writeFile({
        path: fileName,
        data: base64,
        directory: Directory.Cache
      });
      await Share.share({
        title: GAME_CONFIG.name,
        text,
        files: [written.uri],
        dialogTitle: opts.shareTitle || GAME_CONFIG.name
      });
      // Clean up temporary cache file shortly after intent launches
      setTimeout(() => {
        Filesystem.deleteFile({ path: fileName, directory: Directory.Cache }).catch(() => {});
      }, 15000);
      return { ok: true, mode: "native" };
    } catch (err) {
      return { ok: false, reason: String(err?.message || err) };
    }
  }

  // Web fallback: Web Share API with File if supported, otherwise clean PNG download
  try {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const file = new File([blob], "dragonblocks-score.png", { type: "image/png" });
    if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ title: GAME_CONFIG.name, text, files: [file] });
      return { ok: true, mode: "webshare" };
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "dragonblocks-score.png";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return { ok: true, mode: "download" };
  } catch (err) {
    return { ok: false, reason: String(err?.message || err) };
  }
}
