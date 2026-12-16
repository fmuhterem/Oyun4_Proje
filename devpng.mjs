// Minimal PNG analyzer: node devpng.mjs <file.png> <x0> <y0> <x1> <y1> (fractions 0-1 ok)
// Prints avg RGB + stdev of region. Detects black/empty renders.
import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";

const [,, file, fx0, fy0, fx1, fy1] = process.argv;
const buf = readFileSync(file);
let pos = 8, w = 0, h = 0, bitDepth = 8, colorType = 6, idat = [];
while (pos < buf.length) {
  const len = buf.readUInt32BE(pos); const type = buf.toString("ascii", pos + 4, pos + 8);
  const data = buf.subarray(pos + 8, pos + 8 + len);
  if (type === "IHDR") { w = data.readUInt32BE(0); h = data.readUInt32BE(4); bitDepth = data[8]; colorType = data[9]; }
  else if (type === "IDAT") idat.push(data);
  else if (type === "IEND") break;
  pos += 12 + len;
}
const raw = inflateSync(Buffer.concat(idat));
const ch = colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 0 ? 1 : 0;
if (!ch || bitDepth !== 8) { console.log("unsupported png", { w, h, bitDepth, colorType }); process.exit(1); }
const stride = w * ch;
const out = Buffer.alloc(h * stride);
let rp = 0;
for (let y = 0; y < h; y++) {
  const f = raw[rp++];
  const row = raw.subarray(rp, rp + stride); rp += stride;
  const prev = y ? out.subarray((y - 1) * stride, y * stride) : Buffer.alloc(stride);
  const cur = out.subarray(y * stride, (y + 1) * stride);
  for (let x = 0; x < stride; x++) {
    const a = x >= ch ? cur[x - ch] : 0, b = prev[x], c = x >= ch ? prev[x - ch] : 0;
    let v = row[x];
    if (f === 1) v = (v + a) & 255;
    else if (f === 2) v = (v + b) & 255;
    else if (f === 3) v = (v + ((a + b) >> 1)) & 255;
    else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v = (v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255; }
    cur[x] = v;
  }
}
const X0 = Math.floor(w * parseFloat(fx0)), Y0 = Math.floor(h * parseFloat(fy0));
const X1 = Math.floor(w * parseFloat(fx1)), Y1 = Math.floor(h * parseFloat(fy1));
let n = 0, sr = 0, sg = 0, sb = 0, s2 = 0;
for (let y = Y0; y < Y1; y += 2) for (let x = X0; x < X1; x += 2) {
  const i = (y * w + x) * ch;
  const r = out[i], g = out[i + 1], b = out[i + 2];
  const l = (r + g + b) / 3; n++; sr += r; sg += g; sb += b; s2 += l * l;
}
const mean = s2 / n - ((sr + sg + sb) / (3 * n)) ** 2;
console.log(JSON.stringify({ w, h, region: [X0, Y0, X1, Y1], avg: [+(sr / n).toFixed(1), +(sg / n).toFixed(1), +(sb / n).toFixed(1)], lumStdev: +Math.sqrt(Math.max(0, mean)).toFixed(1) }));
