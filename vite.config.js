import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";

export default defineConfig({
  build: {
    modulePreload: { polyfill: false },
    rollupOptions: {
      input: {
        atlas: fileURLToPath(new URL("./index.html", import.meta.url)),
        training: fileURLToPath(new URL("./training.html", import.meta.url)),
      },
    },
  },
});
