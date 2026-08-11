import { execFile } from "node:child_process";
import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { promisify } from "node:util";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { AGENTS } from "./agents.js";

const execFileAsync = promisify(execFile);
const BLOCKED =
  /\b(rm\s+-rf|rmdir\s+\/s|del\s+\/s|format|shutdown|reboot|git\s+reset\s+--hard|git\s+clean\s+-[a-z]*f|Remove-Item\s+.*-Recurse)\b/i;

export const TOOL_DEFINITIONS = [
  tool(
    "list_files",
    "List workspace files recursively.",
    { path: string("Relative directory; use . for root") },
    ["path"],
  ),
  tool(
    "read_file",
    "Read a UTF-8 text file.",
    { path: string("Workspace-relative file path") },
    ["path"],
  ),
  tool(
    "write_file",
    "Create or replace a UTF-8 text file.",
    {
      path: string("Workspace-relative file path"),
      content: string("Complete new file content"),
    },
    ["path", "content"],
  ),
  tool(
    "run_command",
    "Run a build, test, formatter, compiler, or program in the workspace.",
    {
      command: string("Executable name"),
      args: {
        type: "array",
        items: { type: "string" },
        description: "Argument list",
      },
    },
    ["command", "args"],
  ),
  tool(
    "select_agent",
    "Switch to a specialist agent role.",
    {
      role: { type: "string", enum: ["planner", "node", "java", "debugger"] },
      reason: string("Why this role is appropriate"),
    },
    ["role", "reason"],
  ),
];

function string(description) {
  return { type: "string", description };
}
function tool(name, description, properties, required) {
  return {
    type: "function",
    name,
    description,
    parameters: {
      type: "object",
      properties,
      required,
      additionalProperties: false,
    },
  };
}

function safePath(root, requested) {
  const target = resolve(root, requested);
  const rel = relative(resolve(root), target);
  if (rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel))
    throw new Error("Path is outside the workspace");
  return target;
}

async function confirm(command) {
  if (!stdin.isTTY) return false;
  const rl = createInterface({ input: stdin, output: stdout });
  const answer = await rl.question(`Allow command: ${command}? [y/N] `);
  rl.close();
  return /^y(es)?$/i.test(answer.trim());
}

export function createToolRunner({ workspace, yes, onRoleChange }) {
  return async (name, args) => {
    if (name === "select_agent") {
      onRoleChange(args.role, AGENTS[args.role]);
      return `Switched to ${args.role} agent: ${args.reason}`;
    }
    if (name === "read_file")
      return (await readFile(safePath(workspace, args.path), "utf8")).slice(
        0,
        100_000,
      );
    if (name === "write_file") {
      const target = safePath(workspace, args.path);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, args.content, "utf8");
      return `Wrote ${Buffer.byteLength(args.content)} bytes to ${args.path}`;
    }
    if (name === "list_files") {
      const base = safePath(workspace, args.path);
      const output = [];
      async function walk(folder) {
        for (const entry of await readdir(folder, { withFileTypes: true })) {
          if (
            [".git", "node_modules", "target", ".gradle"].includes(entry.name)
          )
            continue;
          const full = resolve(folder, entry.name);
          output.push(
            `${entry.isDirectory() ? "d" : "f"} ${relative(workspace, full)}`,
          );
          if (entry.isDirectory() && output.length < 1000) await walk(full);
        }
      }
      if ((await stat(base)).isDirectory()) await walk(base);
      return output.slice(0, 1000).join("\n") || "Workspace is empty";
    }
    if (name === "run_command") {
      const printable = [args.command, ...args.args].join(" ");
      if (BLOCKED.test(printable))
        throw new Error("High-risk command rejected");
      if (!yes && !(await confirm(printable))) return "Command denied by user";
      try {
        const result = await execFileAsync(args.command, args.args, {
          cwd: workspace,
          timeout: 120_000,
          maxBuffer: 2_000_000,
          windowsHide: true,
        });
        return `Exit code: 0\nSTDOUT:\n${result.stdout}\nSTDERR:\n${result.stderr}`;
      } catch (error) {
        return `Exit code: ${error.code ?? 1}\nSTDOUT:\n${error.stdout || ""}\nSTDERR:\n${error.stderr || error.message}`;
      }
    }
    throw new Error(`Unknown tool: ${name}`);
  };
}
