import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

const isWindows = process.platform === "win32";
const localPython = path.resolve(".venv", isWindows ? "Scripts" : "bin", isWindows ? "python.exe" : "python");
const pythonCommand = existsSync(localPython) ? localPython : "python";

const children = [];
let shuttingDown = false;

function launch(name, command, args, useShell = false) {
  const child = spawn(command, args, {
    stdio: "inherit",
    shell: useShell,
  });

  child.on("error", (error) => {
    console.error(`[${name}] failed to start: ${error.message}`);
    shutdown(1);
  });

  child.on("exit", (code, signal) => {
    if (shuttingDown) return;

    const exitCode = code ?? (signal ? 1 : 0);
    if (exitCode !== 0) {
      console.error(`[${name}] exited with code ${exitCode}`);
      shutdown(exitCode);
      return;
    }

    shutdown(0);
  });

  children.push(child);
  return child;
}

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;

  for (const child of children) {
    if (!child.killed) {
      try {
        child.kill("SIGTERM");
      } catch {
        // Ignore child termination errors during shutdown.
      }
    }
  }

  process.exit(code);
}

launch("frontend", "pnpm", ["dev:web"], isWindows);
launch(
  "backend",
  pythonCommand,
  ["-m", "uvicorn", "backend.app.main:app", "--reload", "--host", "0.0.0.0", "--port", "8000"],
  false,
);

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));
