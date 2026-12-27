import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/** The whole game in one folder of files, for one person against bots. */
export default defineConfig({
  root: "solo",
  // Works in any folder of any server.
  base: "./",
  plugins: [react()],
  build: { outDir: "../dist-solo", emptyOutDir: true },
});
