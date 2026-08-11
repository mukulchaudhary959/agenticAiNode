import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { app } from "../src/server.js";

test("Express health and agents endpoints respond", async (context) => {
  const server = app.listen(0);
  context.after(() => server.close());
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  const health = await fetch(`${base}/api/health`).then((response) => response.json());
  assert.deepEqual(health, { status: "ok", service: "developer-agents" });
  const agents = await fetch(`${base}/api/agents`).then((response) => response.json());
  assert.deepEqual(agents.map((agent) => agent.id), ["planner", "node", "java", "debugger"]);
});

test("Express validates new runs", async (context) => {
  const server = app.listen(0);
  context.after(() => server.close());
  await once(server, "listening");
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/runs`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "task is required" });
});
