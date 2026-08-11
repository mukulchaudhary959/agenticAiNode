import express from "express";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { runDeveloperAgent } from "./orchestrator.js";

loadEnv();
const app = express();
const runs = new Map();
const frontendRoot = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "frontend",
);

app.use(express.json({ limit: "1mb" }));
app.use(express.static(frontendRoot));

app.get("/api/health", (_request, response) => {
  response.json({ status: "ok", service: "developer-agents" });
});

app.get("/api/agents", (_request, response) => {
  response.json([
    {
      id: "planner",
      name: "Planner",
      purpose: "Inspects projects and chooses an implementation approach",
    },
    {
      id: "node",
      name: "Node.js Developer",
      purpose: "Builds and fixes JavaScript or TypeScript projects",
    },
    {
      id: "java",
      name: "Java Developer",
      purpose: "Builds and fixes Maven, Gradle, or Java projects",
    },
    {
      id: "debugger",
      name: "Debugger",
      purpose: "Reproduces failures and applies targeted fixes",
    },
  ]);
});

app.post("/api/runs", (request, response) => {
  const {
    task,
    workspace = ".",
    language = "auto",
    model,
    maxSteps = 20,
  } = request.body || {};
  if (typeof task !== "string" || !task.trim())
    return response.status(400).json({ error: "task is required" });
  if (!["auto", "node", "java"].includes(language))
    return response
      .status(400)
      .json({ error: "language must be auto, node, or java" });
  if (!Number.isInteger(maxSteps) || maxSteps < 1 || maxSteps > 100)
    return response
      .status(400)
      .json({ error: "maxSteps must be from 1 to 100" });
  if (!process.env.OPENAI_API_KEY)
    return response
      .status(503)
      .json({ error: "OPENAI_API_KEY is not configured" });

  const id = randomUUID();
  const run = {
    id,
    task: task.trim(),
    workspace: resolve(workspace),
    language,
    status: "running",
    events: [],
    createdAt: new Date().toISOString(),
  };
  runs.set(id, run);
  response.status(202).json(run);

  runDeveloperAgent({
    task: run.task,
    workspace: run.workspace,
    language,
    model,
    maxSteps,
    yes: true,
    quiet: true,
    onEvent(event) {
      run.events.push(event);
    },
  })
    .then((result) => {
      run.status = "completed";
      run.result = result;
      run.finishedAt = new Date().toISOString();
    })
    .catch((error) => {
      run.status = "failed";
      run.error = error.message;
      run.finishedAt = new Date().toISOString();
    });
});

app.get("/api/runs/:id", (request, response) => {
  const run = runs.get(request.params.id);
  if (!run) return response.status(404).json({ error: "run not found" });
  response.json(run);
});

app.use((error, _request, response, _next) => {
  response
    .status(error.status || 500)
    .json({ error: error.message || "Internal server error" });
});

function loadEnv() {
  const file = resolve(".env");
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (match && !process.env[match[1]])
      process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, "$2");
  }
}

export { app };

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const port = Number(process.env.PORT) || 3000;
  app.listen(port, () =>
    console.log(`Developer Agents running at http://localhost:${port}`),
  );
}
