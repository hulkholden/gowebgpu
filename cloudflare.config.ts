import { defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "gowebgpu",
    compatibilityDate: "2026-12-30",
    domains: ["gowebgpu.holden.dev"],
  },
});
