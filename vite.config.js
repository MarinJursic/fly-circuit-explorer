import { defineConfig } from "vite";
import { cp } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const local = (path) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig(({ mode }) => {
  const archive = mode === "archive";
  return {
    plugins: archive ? [{
      name: "archive-preview-routes",
      configurePreviewServer(server) {
        server.middlewares.use((request, _, next) => {
          const routes = { "/": "/archive/index.html", "/training.html": "/archive/training.html" };
          const [route, query] = (request.url ?? "").split("?");
          if (routes[route]) request.url = routes[route] + (query ? "?" + query : "");
          next();
        });
      },
    }] : [{
      name: "habitat-public-assets",
      async writeBundle({ dir }) {
        await Promise.all(["mark.svg", "media", "licenses", "training.html"].map((item) =>
          cp(local("./public/" + item), join(dir, item), { recursive: true })));
      },
    }],
    build: {
      outDir: archive ? "work/archive-dist" : "dist",
      copyPublicDir: archive,
      modulePreload: { polyfill: false },
      rollupOptions: {
        input: archive ? {
          atlas: local("./archive/index.html"),
          training: local("./archive/training.html"),
        } : local("./index.html"),
      },
    },
  };
});
