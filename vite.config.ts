// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, cloudflare (build-only),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... } }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { visualizer } from "rollup-plugin-visualizer";

// Bloco G — Bundle audit:
// Quando ANALYZE=1, anexamos rollup-plugin-visualizer ao build do CLIENTE
// para gerar /tmp/bundle-stats/{client.html,client.json}. Em builds normais
// (dev e produção) o plugin NÃO é aplicado, então não há overhead.
const ANALYZE = process.env.ANALYZE === "1";

export default defineConfig({
  vite: ANALYZE
    ? {
        build: {
          rollupOptions: {
            plugins: [
              visualizer({
                filename: "/tmp/bundle-stats/client.html",
                template: "treemap",
                gzipSize: true,
                brotliSize: true,
                emitFile: false,
                sourcemap: false,
              }),
              visualizer({
                filename: "/tmp/bundle-stats/client.json",
                template: "raw-data",
                gzipSize: true,
                brotliSize: true,
                emitFile: false,
              }),
            ],
          },
        },
      }
    : undefined,
});
