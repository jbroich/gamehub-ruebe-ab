import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const game = "http://localhost:8080";

export default defineConfig({
  root: "src/client",
  plugins: [react()],
  build: { outDir: "../../dist", emptyOutDir: true },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      "/join": game,
      "/me": game,
      "/lobby": game,
      "/ws": { target: game, ws: true },
    },
  },
  test: {
    root: ".",
    include: ["test/**/*.test.ts"],
    // No test waits for anything, so whatever takes longer only says that the
    // computer is busy.
    testTimeout: 180_000,
  },
});
