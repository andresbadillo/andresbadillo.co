import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  server: {
    // Perfil estricto de desarrollo: solo loopback, sin túneles públicos versionados.
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    cors: false,
    allowedHosts: ["localhost", "127.0.0.1"],
    fs: {
      strict: true,
    },
    // Solo en desarrollo: la API de Liquidación AGPE (`uv run python -m agpe_api` en agpe/).
    // En Vercel la misma ruta la atiende la función api/agpe.py; el origen es el mismo.
    proxy: {
      "/api/agpe": {
        target: `http://127.0.0.1:${process.env.AGPE_API_PUERTO ?? "8077"}`,
        changeOrigin: false,
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  css: {
    preprocessorOptions: {
      scss: {
        api: "modern",
      },
    },
  },
});
