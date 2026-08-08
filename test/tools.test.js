import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createToolRunner } from "../src/tools.js";

test("file tools write, read, and list workspace files", async () => {
  const workspace = await mkdtemp(join(tmpdir(), "developer-agents-"));
  const run = createToolRunner({ workspace, yes: true, onRoleChange() {} });
  await run("write_file", { path: "src/app.js", content: "console.log('ok');\n" });
  assert.equal(await run("read_file", { path: "src/app.js" }), "console.log('ok');\n");
  assert.match(await run("list_files", { path: "." }), /src[\\/]/i);
  assert.equal(await readFile(join(workspace, "src", "app.js"), "utf8"), "console.log('ok');\n");
});

test("file tools reject traversal outside workspace", async () => {
  const workspace = await mkdtemp(join(tmpdir(), "developer-agents-"));
  const run = createToolRunner({ workspace, yes: true, onRoleChange() {} });
  await assert.rejects(() => run("read_file", { path: "../secret.txt" }), /outside the workspace/);
});

test("high-risk commands are rejected", async () => {
  const workspace = await mkdtemp(join(tmpdir(), "developer-agents-"));
  const run = createToolRunner({ workspace, yes: true, onRoleChange() {} });
  await assert.rejects(() => run("run_command", { command: "git", args: ["reset", "--hard"] }), /rejected/);
});
