#!/usr/bin/env node

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runDeveloperAgent } from "./orchestrator.js";

loadEnv();

const HELP = `Developer Agents - build, run, and fix Node.js or Java code

Usage:
  dev-agents <task> [options]

Options:
  -w, --workspace <path>  Project directory (default: current directory)
  -l, --language <name>   node, java, or auto (default: auto)
  -m, --model <name>      Model name (default: OPENAI_MODEL or gpt-5)
  --max-steps <number>    Maximum tool iterations (default: 20)
  --yes                   Allow safe commands without confirmation
  -h, --help              Show this help`;

function loadEnv() {
  const file = resolve(".env");
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!match || process.env[match[1]]) continue;
    process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, "$2");
  }
}

function parseArgs(argv) {
  const result = { workspace: process.cwd(), language: "auto", maxSteps: 20, yes: false, task: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const value = argv[i];
    if (value === "-h" || value === "--help") result.help = true;
    else if (value === "--yes") result.yes = true;
    else if (["-w", "--workspace"].includes(value)) result.workspace = argv[++i];
    else if (["-l", "--language"].includes(value)) result.language = argv[++i];
    else if (["-m", "--model"].includes(value)) result.model = argv[++i];
    else if (value === "--max-steps") result.maxSteps = Number(argv[++i]);
    else result.task.push(value);
  }
  return { ...result, task: result.task.join(" ") };
}

const options = parseArgs(process.argv.slice(2));
if (options.help || !options.task) {
  console.log(HELP);
  process.exit(options.help ? 0 : 1);
}
if (!process.env.OPENAI_API_KEY) {
  console.error("Missing OPENAI_API_KEY. Set it in the environment or a local .env file.");
  process.exit(1);
}
if (!["auto", "node", "java"].includes(options.language)) {
  console.error("Language must be node, java, or auto.");
  process.exit(1);
}
if (!Number.isInteger(options.maxSteps) || options.maxSteps < 1 || options.maxSteps > 100) {
  console.error("--max-steps must be an integer from 1 to 100.");
  process.exit(1);
}

try {
  await runDeveloperAgent(options);
} catch (error) {
  console.error(`Developer Agents failed: ${error.message}`);
  process.exit(1);
}
