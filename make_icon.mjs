// Generates launcher icons via device WebView canvas -> PNG files.
// Usage: node make_icon.mjs [port]   (default 9334)
import { writeFileSync, mkdirSync } from "node:fs";
const port = process.argv[2] || "9334";
const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const page = list.find(t => t.type === "page") || list[0];
if (!page) { console.log("NO PAGE"); process.exit(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0; const pend = new Map();
ws.addEventListener("message", e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } });
const send = (m, p) => new Promise(res => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
await new Promise(r => ws.onopen = r);

const DRAW = `
(function(){
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d');
  const rr = (cx,cy,w,h,r)=>{x.beginPath();x.moveTo(cx+r,cy);x.arcTo(cx+w,cy,cx+w,cy+h,r);x.arcTo(cx+w,cy+h,cx,cy+h,r);x.arcTo(cx,cy+h,cx,cy,r);x.arcTo(cx,cy,cx+w,cy,r);x.closePath();};
  const circ = (cx,cy,r)=>{x.beginPath();x.arc(cx,cy,r,0,7);x.fill();};
  const star = (cx,cy,r,col)=>{x.fillStyle=col;x.beginPath();x.moveTo(cx,cy-r);x.quadraticCurveTo(cx,cy,cx+r,cy);x.quadraticCurveTo(cx,cy,cx,cy+r);x.quadraticCurveTo(cx,cy,cx-r,cy);x.quadraticCurveTo(cx,cy,cx,cy-r);x.fill();};
  const ell = (cx,cy,rx,ry,col)=>{x.fillStyle=col;x.beginPath();x.ellipse(cx,cy,rx,ry,0,0,7);x.fill();};

  // ---------- foreground art (transparent canvas, centered, safe zone) ----------
  // ground shadow
  ell(512, 838, 215, 36, 'rgba(84,52,20,0.16)');

  // rocket (top-right, tilted -24deg)
  x.save(); x.translate(742, 318); x.rotate(-0.42);
  // flame
  x.fillStyle='#FF8A00'; x.beginPath(); x.moveTo(-26,196); x.quadraticCurveTo(0,286,-30,252); x.quadraticCurveTo(-14,240,0,258); x.quadraticCurveTo(14,240,30,252); x.quadraticCurveTo(26,286,0,196); x.fill();
  x.fillStyle='#FFE04A'; x.beginPath(); x.moveTo(-13,198); x.quadraticCurveTo(0,252,-15,232); x.quadraticCurveTo(-6,226,0,240); x.quadraticCurveTo(6,226,15,232); x.quadraticCurveTo(13,252,0,198); x.fill();
  // fins
  x.fillStyle='#FFC800'; x.beginPath(); x.moveTo(-52,140); x.lineTo(-96,206); x.lineTo(-52,196); x.closePath(); x.fill();
  x.beginPath(); x.moveTo(52,140); x.lineTo(96,206); x.lineTo(52,196); x.closePath(); x.fill();
  // body
  rr(-58,-190,116,392,52); x.fillStyle='#E5252A'; x.fill();
  // belly stripe
  rr(-58,60,116,90,40); x.fillStyle='#FF8A7A'; x.fill();
  // nose
  x.fillStyle='#E5252A'; x.beginPath(); x.moveTo(-58,-120); x.quadraticCurveTo(0,-240,58,-120); x.quadraticCurveTo(58,-96,58,-96); x.lineTo(-58,-96); x.closePath(); x.fill();
  // window
  circ(0,-30,44); x.fillStyle='#BDE9FF'; x.fill();
  x.lineWidth=16; x.strokeStyle='#7A1F24'; circ(0,-30,44); x.stroke();
  circ(-10,-42,12); x.fillStyle='#fff'; x.fill();
  x.restore();

  // dragon ears (toy blocks)
  x.save(); x.translate(318,318); x.rotate(-0.22);
  rr(-62,-62,124,124,26); x.fillStyle='#17B26A'; x.fill();
  rr(-44,-44,88,88,18); x.fillStyle='#3CD68B'; x.fill();
  circ(-22,-22,14); x.fillStyle='rgba(255,255,255,.55)'; x.fill();
  x.restore();
  x.save(); x.translate(706,300); x.rotate(0.2);
  rr(-62,-62,124,124,26); x.fillStyle='#1E6FFF'; x.fill();
  rr(-44,-44,88,88,18); x.fillStyle='#5293FF'; x.fill();
  circ(-22,-22,14); x.fillStyle='rgba(255,255,255,.55)'; x.fill();
  x.restore();

  // crown
  x.save(); x.translate(512,238);
  x.fillStyle='#FFC800'; x.beginPath();
  x.moveTo(-86,40); x.lineTo(-86,-6); x.lineTo(-52,-34); x.lineTo(-26,4); x.lineTo(0,-52); x.lineTo(26,4); x.lineTo(52,-34); x.lineTo(86,-6); x.lineTo(86,40); x.closePath(); x.fill();
  rr(-86,-6,172,52,14); x.fill();
  circ(-56,16,9); circ(0,16,9); circ(56,16,9);
  x.fillStyle='#fff'; [-56,0,56].forEach(dx=>circ(dx-3,13,3.4));
  x.restore();

  // dragon head (big warm-orange brick block)
  rr(272,318,480,452,64); x.fillStyle='#FF9F43'; x.fill();
  // subtle top highlight
  rr(292,338,440,120,52); x.fillStyle='rgba(255,255,255,0.20)'; x.fill();
  // belly plate
  rr(330,610,364,140,40); x.fillStyle='#FFD9A8'; x.fill();
  // block seam lines (toy-brick feel)
  x.strokeStyle='rgba(160,80,10,0.28)'; x.lineWidth=10;
  x.beginPath(); x.moveTo(512,330); x.lineTo(512,600); x.stroke();
  x.beginPath(); x.moveTo(300,560); x.lineTo(724,560); x.stroke();
  // eyes
  circ(398,486,64); circ(626,486,64); x.fillStyle='#fff'; x.fill();
  circ(412,492,32); circ(640,492,32); x.fillStyle='#2B2B3A'; x.fill();
  circ(422,480,11); x.fillStyle='#fff'; x.fill(); circ(650,480,11); x.fill();
  // blush
  ell(340,600,34,20,'rgba(255,110,110,0.55)'); ell(684,600,34,20,'rgba(255,110,110,0.55)');
  // nostrils + smile
  circ(486,596,9); circ(538,596,9); x.fillStyle='#8A4A12'; x.fill();
  x.strokeStyle='#8A4A12'; x.lineWidth=15; x.lineCap='round';
  x.beginPath(); x.moveTo(446,640); x.quadraticCurveTo(512,700,578,640); x.stroke();
  // little teeth
  x.fillStyle='#fff'; x.beginPath(); x.moveTo(496,664); x.lineTo(512,690); x.lineTo(528,664); x.closePath(); x.fill();

  // two toy blocks at the feet
  x.save(); x.translate(300,806); x.rotate(-0.06);
  rr(-52,-52,104,104,20); x.fillStyle='#B02BE0'; x.fill();
  circ(-26,-26,15); circ(26,-26,15); circ(-26,26,15); circ(26,26,15);
  x.fillStyle='rgba(255,255,255,.4)'; [ [-26,-26],[26,-26],[-26,26],[26,26] ].forEach(p=>circ(p[0],p[1],15));
  x.fillStyle='#B02BE0'; [ [-26,-26],[26,-26],[-26,26],[26,26] ].forEach(p=>circ(p[0],p[1],8));
  x.restore();
  x.save(); x.translate(724,792); x.rotate(0.07);
  rr(-52,-52,104,104,20); x.fillStyle='#00B8D9'; x.fill();
  circ(-26,-26,15); circ(26,-26,15); circ(-26,26,15); circ(26,26,15);
  x.fillStyle='rgba(255,255,255,.4)'; [ [-26,-26],[26,-26],[-26,26],[26,26] ].forEach(p=>circ(p[0],p[1],15));
  x.fillStyle='#00B8D9'; [ [-26,-26],[26,-26],[-26,26],[26,26] ].forEach(p=>circ(p[0],p[1],8));
  x.restore();

  // sparkles
  star(196,300,34,'#FFC800'); star(872,210,26,'#FF8A00'); star(160,640,22,'#1E6FFF'); star(900,660,30,'#17B26A');
  circ(240,180,10); circ(840,140,8); circ(120,520,8); circ(930,470,12);

  const fg = c.toDataURL('image/png');

  // ---------- full-bleed 1024 (web boot icon): soft sky->cream gradient ----------
  const f = document.createElement('canvas'); f.width = f.height = S;
  const fx = f.getContext('2d');
  const g = fx.createLinearGradient(0,0,0,S);
  g.addColorStop(0,'#CDE9FF'); g.addColorStop(0.55,'#EAF6FF'); g.addColorStop(1,'#FFF3DF');
  fx.fillStyle=g; fx.fillRect(0,0,S,S);
  // soft clouds
  ell(220,180,90,34,'rgba(255,255,255,.8)'); ell(300,160,70,28,'rgba(255,255,255,.8)');
  ell(830,760,110,36,'rgba(255,255,255,.65)'); ell(760,742,80,28,'rgba(255,255,255,.65)');
  // ground hill
  fx.fillStyle='#FFE9C4'; fx.beginPath(); fx.ellipse(512,1060,620,180,0,Math.PI,0); fx.fill();
  const img = new Image();
  return new Promise(res=>{ img.onload=()=>{ fx.drawImage(img,0,0,S,S); res(f.toDataURL('image/png')); }; img.src='data:image/png;base64,'+fg.split(',')[1]; });
})()`;

const r = await send("Runtime.evaluate", { expression: DRAW, returnByValue: true, awaitPromise: true });
if (r.result?.exceptionDetails) { console.log("EXC:", JSON.stringify(r.result.exceptionDetails).slice(0, 800)); process.exit(1); }
const full = r.result.result.value;

// foreground-only dataURL: re-render fg canvas -> we saved only 'full'. Re-eval to get fg too.
const FG = DRAW.replace("return new Promise(res=>{ img.onload=()=>{ fx.drawImage(img,0,0,S,S); res(f.toDataURL('image/png')); }; img.src='data:image/png;base64,'+fg.split(',')[1]; });",
  "return fg;");
const r2 = await send("Runtime.evaluate", { expression: FG, returnByValue: true, awaitPromise: true });
const fgUrl = r2.result.result.value;
const b64 = u => Buffer.from(u.split(",")[1], "base64");

// sizes: [name, px]
const FG_SIZES = [["mdpi",108],["hdpi",162],["xhdpi",216],["xxhdpi",324],["xxxhdpi",432]];
const FULL_SIZES = [["mdpi",48],["hdpi",72],["xhdpi",96],["xxhdpi",144],["xxxhdpi",192]];

async function scalePng(dataUrl, px, withBg){
  const expr = `(async()=>{const img=new Image();await new Promise(r=>{img.onload=r;img.src='${dataUrl}'});const c=document.createElement('canvas');c.width=c.height=${px};const x=c.getContext('2d');${withBg?`const g=x.createLinearGradient(0,0,0,${px});g.addColorStop(0,'#CDE9FF');g.addColorStop(.55,'#EAF6FF');g.addColorStop(1,'#FFF3DF');x.fillStyle=g;x.fillRect(0,0,${px},${px});`:''}x.drawImage(img,0,0,${px},${px});return c.toDataURL('image/png')})()`;
  const rr2 = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
  return rr2.result.result.value;
}

const base = "android/app/src/main/res";
for (const [d, px] of FG_SIZES) {
  const url = await scalePng(fgUrl, px, false);
  mkdirSync(`${base}/mipmap-${d}`, { recursive: true });
  writeFileSync(`${base}/mipmap-${d}/ic_launcher_foreground.png`, b64(url));
  console.log("fg", d, px);
}
for (const [d, px] of FULL_SIZES) {
  const url = await scalePng(full, px, false); // 'full' already contains bg+art
  writeFileSync(`${base}/mipmap-${d}/ic_launcher.png`, b64(url));
  writeFileSync(`${base}/mipmap-${d}/ic_launcher_round.png`, b64(url));
  console.log("full", d, px);
}
writeFileSync("public/app-icon.png", b64(full));
console.log("app-icon.png 1024 written");
ws.close();
