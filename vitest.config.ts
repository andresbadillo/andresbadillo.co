import { configDefaults, defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  test: {
    environment: "node",
    /* Copias del repo de otras sesiones: sus pruebas correrían contra este src. */
    exclude: [...configDefaults.exclude, ".claude/**"],
  },
});
