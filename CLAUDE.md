# CLAUDE.md

## Project Overview

gowebgpu is an experimental Go + WebAssembly (WASM) + WebGPU application that renders GPU-accelerated particle simulations in the browser. Go code compiles to WASM, which runs in the browser and interfaces with the WebGPU API for GPU compute and rendering. The site is 100% static and hosted on **Cloudflare Workers Static Assets** at `https://gowebgpu.holden.dev`.

The project contains two example simulations (selectable via `?example=battle` or `?example=boids`, defaulting to `battle`):
- **battle** — Multi-team space battle with ships and missiles (4000 particles, 7 compute passes)
- **boids** — Classic boid flocking algorithm (20000 particles, 1 compute pass)

## Repository Structure

```
gowebgpu/
├── client/                    # WASM client code (compiles to dist/static/client.wasm)
│   ├── main.go                # WASM entry point, loads WebGPU device and selected example
│   ├── browser/               # Browser API wrappers (requestAnimationFrame)
│   ├── engine/                # GPU abstraction layer (buffers, compute passes, shaders)
│   └── examples/              # Demo applications
│       ├── battle/            # Space battle simulation (.go + .wgsl shaders)
│       └── boids/             # Boid flocking simulation (.go + .wgsl shaders)
├── common/                    # Shared utilities (no WASM dependencies)
│   ├── math32/                # Float32 math wrappers
│   ├── vmath/                 # Vector types (V2, V3, V4)
│   └── wgsltypes/             # Go struct ↔ WGSL type bridge (reflection-based)
├── scripts/                   # Bun build & local dev scripts
│   ├── build.ts               # Builds static assets + Go WASM into dist/
│   └── dev.ts                 # Local Bun.serve static server for dist/
├── static/                    # Static frontend assets (JS, CSS, SVG)
├── templates/                 # Static index.html source
├── cloudflare.config.ts       # Cloudflare Workers (`cf` CLI) configuration
├── package.json               # Bun scripts and `cf` devDependency
└── .github/workflows/
    └── deploy.yml             # CI test, dry-run, and Cloudflare deploy workflow
```

## Build System & Deployment

Uses **Go 1.25** for compiling the WASM client and running Go unit tests, **Bun** for building static assets into `dist/` and running the local dev server, and Cloudflare's **`cf` CLI** (running under Node.js 24, not Wrangler) for deployment.

### Prerequisites

- **Go 1.25+**
- **Bun**
- **Node.js 24+** (required by `cf` CLI; `cf` does not run on Bun's runtime)

### Key Commands

```bash
# Install JS devDependencies (cf CLI)
bun install

# Build WASM + static assets and serve locally on http://localhost:8787
bun run dev

# Build static assets + WASM into dist/
bun run build

# Run all Go unit tests
go test ./common/...
# (or: bun run test)

# Validate build and Cloudflare Worker config without uploading
bun run deploy:dry-run

# Deploy to Cloudflare Workers Static Assets (https://gowebgpu.holden.dev)
bun run deploy
```

### WASM Compilation

`scripts/build.ts` cleans `dist/`, copies `templates/index.html` and `static/` assets (`code.js`, `style.css`, `github-mark.svg`), compiles `./client` with `GOOS=js GOARCH=wasm go build -o dist/static/client.wasm ./client`, and copies `wasm_exec.js` from `$(go env GOROOT)/lib/wasm/wasm_exec.js` (with fallback to `misc/wasm/wasm_exec.js`). Cloudflare Workers Static Assets serves `.wasm` with `application/wasm` and edge gzip/brotli compression automatically.

## Dependencies

| Dependency | Purpose |
|------------|---------|
| `github.com/mokiat/wasmgpu` | WebGPU Go bindings (uses fork at `github.com/hulkholden/wasmgpu`) |
| `github.com/mokiat/gog` | Go utilities (`opt` package for option types) |
| `github.com/mroth/weightedrand/v2` | Weighted random selection (particle spawning) |
| `github.com/google/go-cmp` | Test comparison utilities |
| `cf` (npm devDependency) | Cloudflare CLI for Workers Static Assets deployment |

The `go.mod` contains a `replace` directive pointing `mokiat/wasmgpu` to a custom fork.

## Testing

- Tests use Go's standard `testing` package with `go-cmp` for diff assertions.
- Test files live alongside source files (e.g., `struct_test.go` next to `struct.go`).
- Run tests via `go test ./common/...` (or `bun run test`).
- Currently, tests exist in `common/math32/`, `common/vmath/`, and `common/wgsltypes/`.

## Code Conventions

### Go Style
- Go 1.25 with generics used heavily for type-safe GPU buffers (`GPUBuffer[T]`, `DebugBuffer[T]`).
- Unexported struct fields (lowercase) are standard — the structs map directly to GPU buffer layouts where field ordering and alignment matter.
- Functional options pattern for buffer configuration (`WithVertexUsage()`, `WithCopySrcUsage()`).
- `Must*` prefix for functions that panic on error (e.g., `MustRegisterStruct`).
- `//go:embed` for WGSL shader files.
- No explicit error wrapping style; errors use `fmt.Errorf` with `%v`.

### WGSL Shaders
- Shader files (`.wgsl`) live alongside their Go example code.
- WGSL struct definitions are generated from Go structs at runtime via `wgsltypes` and prepended to shader code as a "prologue".
- Compute shaders use workgroup size of 64 (hardcoded in both Go and WGSL).

### Struct Tags
- `atomic:"true"` — marks a field as `atomic<T>` in WGSL.
- `runtimeArray:"true"` — marks an array field as a runtime-sized array in WGSL.

### Architecture Patterns
- **Go ↔ WGSL type bridge**: `wgsltypes` uses reflection to map Go structs to WGSL struct definitions, validating alignment requirements.
- **Multi-pass compute pipeline**: `ComputePassFactory` creates reusable compute passes from a single shader module with different entry points.
- **`ComputePassBuffer` interface**: GPU buffers implement this interface to provide struct definitions and bind group entries to the compute pipeline factory.
- **Animation loop**: `engine.InitRenderCallback` sets up a `requestAnimationFrame` loop via JS interop.

## Git Workflow

- Always create new commits rather than amending. Do not use `git commit --amend`.

## CI/CD

GitHub Actions workflow (`.github/workflows/deploy.yml`):
1. Runs `go test ./common/...`
2. Builds static assets and WASM via `bun run build`
3. Runs `npx cf deploy dist --dry-run` on pull requests and pushes
4. Deploys to Cloudflare Workers (`npx cf deploy dist`) on pushes to `main` or manual `workflow_dispatch`

When interacting with Cloudflare, use the `cf` CLI (not Wrangler).

## Key Implementation Details

- The frontend is completely static: `templates/index.html` lists the example options statically, and `static/code.js` syncs `#example-select` from `URLSearchParams` (`?example=`, defaulting to `battle`).
- Client WASM waits for JavaScript to initialize WebGPU context before proceeding (`waitForExports` polling loop), then calls `window.getExample()` to select which simulation to run (`battle` by default).
- GPU buffer data is shared between Go and WGSL by ensuring identical memory layouts — `wgsltypes` validates field alignment against WGSL requirements at struct registration time.
