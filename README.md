# gowebgpu

An experiment with Go + WASM + WebGPU, hosted on Cloudflare Workers Static Assets at https://gowebgpu.holden.dev.

## Prerequisites

- **Go 1.25+**
- **Bun**
- **Node.js 24+** (required by Cloudflare's `cf` CLI)

## Local Development

```bash
bun install
bun run dev
```

This compiles `client/` to WebAssembly (`dist/static/client.wasm`), copies `wasm_exec.js` and static assets into `dist/`, and serves `dist/` at `http://localhost:8787` (WebGPU works over plain HTTP on `localhost`).

## Testing & Building

```bash
# Run Go unit tests
go test ./common/...

# Build static assets + WASM into dist/
bun run build
```

## Deployment

Deployed to Cloudflare Workers Static Assets using the `cf` CLI (`cloudflare.config.ts`) and GitHub Actions (`.github/workflows/deploy.yml`):

```bash
# Validate build and Cloudflare Worker config without uploading
bun run deploy:dry-run

# Deploy to https://gowebgpu.holden.dev
bun run deploy
```
