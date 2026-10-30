// Stand-in for the bridge from docs/02 section 4, for testing live mode with no agent or chain.
// Streams a baked run as unnamed SSE `data:` lines, which is what EventSource.onmessage expects.
//
//   node scripts/mock-bridge.mjs
//   NEXT_PUBLIC_BRIDGE_URL=http://localhost:8787 npm run dev
import { readFileSync } from "node:fs";
import { createServer } from "node:http";

const baked = JSON.parse(readFileSync(new URL("../mock/baked.json", import.meta.url), "utf8"));
const PORT = Number(process.env.PORT ?? 8787);
const SPEED = Number(process.env.SPEED ?? 8);

const clients = new Set();

const broadcast = (event) => {
  for (const client of clients) client.write(`data: ${JSON.stringify(event)}\n\n`);
};

async function streamRun() {
  const template = baked.runs[0];
  const run_id = `live-${Date.now()}`;
  let previous = template.events[0].ts;
  for (const event of template.events) {
    await new Promise((resolve) => setTimeout(resolve, Math.min((event.ts - previous) / SPEED, 800)));
    previous = event.ts;
    broadcast({ ...event, run_id, ts: Date.now() });
  }
}

const json = (res, body) => {
  res.writeHead(200, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" });
  res.end(JSON.stringify(body));
};

createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  if (url.pathname === "/health") return json(res, { ok: true, chainId: 11155111, registry: "mock", pinata: false });
  if (url.pathname === "/memory") {
    const task = url.searchParams.get("task");
    return json(res, baked.memory.filter((m) => m.task_signature === task).map(({ entry_id, cid, tier, confidence }) => ({ entry_id, cid, tier, confidence, entry: {} })));
  }
  if (url.pathname === "/events") {
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive", "Access-Control-Allow-Origin": "*" });
    res.write(":connected\n\n");
    clients.add(res);
    req.on("close", () => clients.delete(res));
    if (clients.size === 1) streamRun();
    return;
  }
  res.writeHead(404, { "Access-Control-Allow-Origin": "*" });
  res.end();
}).listen(PORT, () => console.log(`mock bridge on http://localhost:${PORT}`));
