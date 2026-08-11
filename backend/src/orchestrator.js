import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { AGENTS, systemPrompt } from "./agents.js";
import { createResponse, getFunctionCalls, getOutputText } from "./openai.js";
import { createToolRunner, TOOL_DEFINITIONS } from "./tools.js";

export async function runDeveloperAgent(options) {
  const workspace = resolve(options.workspace);
  await mkdir(workspace, { recursive: true });
  let instructions = systemPrompt(workspace, options.language);
  let previousResponseId;
  let input = [{ role: "user", content: options.task }];
  let activeRole = "planner";
  const report = (event) =>
    options.onEvent?.({ time: new Date().toISOString(), ...event });

  const runTool = createToolRunner({
    workspace,
    yes: options.yes,
    onRoleChange(role, rolePrompt) {
      activeRole = role;
      instructions = `${systemPrompt(workspace, options.language)}\n\nActive specialist instructions:\n${rolePrompt}`;
      report({ type: "agent", role });
      if (!options.quiet) console.log(`\n[agent: ${role}]`);
    },
  });

  report({ type: "agent", role: activeRole });
  if (!options.quiet)
    console.log(`[agent: ${activeRole}] Working in ${workspace}`);
  for (let step = 1; step <= options.maxSteps; step += 1) {
    const response = await createResponse({
      model: options.model || process.env.OPENAI_MODEL || "gpt-5",
      input,
      instructions,
      tools: TOOL_DEFINITIONS,
      previousResponseId,
    });
    previousResponseId = response.id;
    const calls = getFunctionCalls(response);
    if (calls.length === 0) {
      const result = getOutputText(response) || "Task complete.";
      report({ type: "complete", result });
      if (!options.quiet) console.log(`\n${result}`);
      return result;
    }

    input = [];
    for (const call of calls) {
      const args = JSON.parse(call.arguments || "{}");
      const detail =
        call.name === "run_command"
          ? `${args.command} ${(args.args || []).join(" ")}`.trim()
          : call.name;
      report({ type: "tool", role: activeRole, tool: call.name, detail });
      if (!options.quiet)
        console.log(
          `[${activeRole}] ${call.name}${call.name === "run_command" ? `: ${detail}` : ""}`,
        );
      let output;
      try {
        output = await runTool(call.name, args);
      } catch (error) {
        output = `Tool error: ${error.message}`;
      }
      input.push({
        type: "function_call_output",
        call_id: call.call_id,
        output: String(output).slice(0, 100_000),
      });
    }
  }
  throw new Error(
    `Reached the maximum of ${options.maxSteps} steps before completion.`,
  );
}
