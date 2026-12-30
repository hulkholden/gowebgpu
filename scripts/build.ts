import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";

const distDir = "dist";
const distStaticDir = join(distDir, "static");

function runOrThrow(cmd: string[], env?: Record<string, string | undefined>): string {
  const result = Bun.spawnSync(cmd, {
    env: { ...process.env, ...env },
    stdout: "pipe",
    stderr: "inherit",
  });
  if (result.exitCode !== 0) {
    throw new Error(`Command failed (${result.exitCode}): ${cmd.join(" ")}`);
  }
  return result.stdout.toString().trim();
}

// 1. Clean dist/ and copy static frontend assets
rmSync(distDir, { recursive: true, force: true });
mkdirSync(distStaticDir, { recursive: true });

cpSync("templates/index.html", join(distDir, "index.html"));
for (const file of ["code.js", "style.css", "github-mark.svg"]) {
  cpSync(join("static", file), join(distStaticDir, file));
}

// 2. Compile Go WASM client
console.log("Building dist/static/client.wasm...");
runOrThrow(["go", "build", "-o", join(distStaticDir, "client.wasm"), "./client"], {
  GOOS: "js",
  GOARCH: "wasm",
});

// 3. Copy wasm_exec.js from Go SDK (Go 1.24+ lib/wasm, fallback misc/wasm)
const goroot = runOrThrow(["go", "env", "GOROOT"]);
const wasmExecCandidates = [
  join(goroot, "lib", "wasm", "wasm_exec.js"),
  join(goroot, "misc", "wasm", "wasm_exec.js"),
];
const wasmExecSrc = wasmExecCandidates.find((p) => existsSync(p));
if (!wasmExecSrc) {
  throw new Error(`Could not find wasm_exec.js in GOROOT (${goroot})`);
}
cpSync(wasmExecSrc, join(distStaticDir, "wasm_exec.js"));

console.log("Build complete -> dist/");
