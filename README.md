# Developer Agents

An Express.js application that coordinates specialized developer agents for Node.js and Java projects. The agents can inspect files, edit code, run builds/tests, diagnose failures, and retry fixes.

## Project structure

```text
frontend/              Static browser application
  index.html           Task form and run activity view
  app.js               Calls the backend API and polls run status
  styles.css           UI styling

backend/               Server and agent runtime
  src/server.js        Express API and static frontend hosting
  src/orchestrator.js  OpenAI/tool execution loop
  src/agents.js        Role-specific agent instructions
  src/tools.js         Restricted workspace and command tools
  src/openai.js        OpenAI Responses API client
  src/cli.js           Command-line entry point
  test/                Backend tests
```

The frontend is intentionally framework-free and is served by the backend. It communicates only through `/api/*` endpoints, so it can later be deployed separately by pointing it at a backend URL.

## Requirements

- Node.js 20+
- An OpenAI API key
- Java/JDK installed when working on Java projects

## Setup

```bash
npm install
cp .env.example .env
```

Set `OPENAI_API_KEY` in your shell or `.env` file, then start the Express server:

```bash
npm start
```

Open `http://localhost:3000`. The CLI remains available too:

```bash
npm run cli -- "create a REST API" --workspace ./my-project --language node
```

## Usage

```text
dev-agents <task> [options]

Options:
  -w, --workspace <path>  Project directory (default: current directory)
  -l, --language <name>   node, java, or auto (default: auto)
  -m, --model <name>      OpenAI model (default: OPENAI_MODEL or gpt-5)
  --max-steps <number>    Maximum tool iterations (default: 20)
  --yes                   Allow commands without confirmation
  -h, --help              Show help
```

Without `--yes`, commands that may modify state require confirmation. File tools cannot access paths outside the selected workspace. High-risk shell commands are always rejected.

## Agents

- **Planner** identifies the language, build system, and implementation approach.
- **Node.js Developer** handles npm projects, JavaScript, and TypeScript.
- **Java Developer** handles Maven, Gradle, and plain Java projects.
- **Debugger** runs checks, analyzes failures, and applies targeted fixes.

The orchestrator selects an agent automatically, exposes safe filesystem and command tools, and continues until the task is complete or the configured step limit is reached.
