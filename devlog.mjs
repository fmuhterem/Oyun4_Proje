// Capture console + exceptions for N ms after optional reload. Usage: node devlog.mjs [reload] [ms]
const port = process.argv[2] || "9334";
const doReload = (process.argv[3] || "") === "reload";
const waitMs = parseInt(process.argv[4] || "9000", 10);
const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const page = list.find(t => t.type === "page" && t.url.includes("localhost")) || list.find(t => t.type === "page" && t.url !== "about:blank");
if (!page) { console.log("NO PAGE"); process.exit(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0; const pend = new Map();
ws.addEventListener("message", e => {
  const m = JSON.parse(e.data);
  if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
  else if (m.method === "Log.entryAdded") console.log("LOG:", m.params.entry.level, m.params.entry.text?.slice(0, 300));
  else if (m.method === "Runtime.exceptionThrown") console.log("EXC:", JSON.stringify(m.params.exceptionDetails).slice(0, 500));
  else if (m.method === "Runtime.consoleAPICalled") {
    const txt = (m.params.args || []).map(a => a.value ?? a.description ?? "").join(" ");
    console.log("CON:", m.params.type, txt.slice(0, 300));
  }
});
const send = (method, params) => new Promise(res => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
await new Promise(r => ws.onopen = r);
await send("Runtime.enable", {});
await send("Log.enable", {});
if (doReload) await send("Page.enable", {}) , await send("Page.reload", { ignoreCache: true });
await new Promise(r => setTimeout(r, waitMs));
ws.close();
