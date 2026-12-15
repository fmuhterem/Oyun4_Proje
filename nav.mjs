// usage: node nav.mjs "http://localhost:8903/?demo=rocket&debug" [waitMs] [port]
const url = process.argv[2];
const wait = +(process.argv[3] || 3000);
const port = process.argv[4] || "9333";
const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const page = list.find(t => t.type === "page" && t.url.includes("localhost")) || list.find(t => t.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0;
const send = (m, p) => new Promise(res => { const i = ++id; const h = e => { const d = JSON.parse(e.data); if (d.id === i) { ws.removeEventListener("message", h); res(d); } }; ws.addEventListener("message", h); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
await new Promise(r => ws.onopen = r);
await send("Page.enable", {});
await send("Page.navigate", { url });
await new Promise(r => setTimeout(r, wait));
const r = await send("Runtime.evaluate", { expression: "location.href + ' | errs:' + (window.__errs||[]).join(';')", returnByValue: true });
console.log(r.result?.result?.value);
ws.close();
