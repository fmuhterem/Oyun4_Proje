// Screenshot the device WebView -> out.png. Usage: node devshot.mjs [out.png]
const port = process.argv[2] || "9334";
const out = process.argv[3] || "shot.png";
const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const page = list.find(t => t.type === "page" && t.url.includes("localhost")) || list.find(t => t.type === "page" && t.url !== "about:blank");
if (!page) { console.log("NO PAGE"); process.exit(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0; const pend = new Map();
ws.addEventListener("message", e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } });
const send = (method, params) => new Promise(res => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
await new Promise(r => ws.onopen = r);
const r = await send("Page.captureScreenshot", { format: "png" });
if (r.result?.data) {
  const { writeFileSync } = await import("node:fs");
  writeFileSync(out, Buffer.from(r.result.data, "base64"));
  console.log("saved", out);
} else console.log("FAIL", JSON.stringify(r).slice(0, 300));
ws.close();
