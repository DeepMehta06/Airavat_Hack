import { spawn } from "node:child_process";

const child = spawn("pnpm", ["vite", "preview", "--host", "0.0.0.0", "--port", "4173"], {
  stdio: "inherit",
  shell: process.platform === "win32",
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});

child.on("error", (error) => {
  console.error("Failed to start preview server:", error.message);
  process.exit(1);
});
