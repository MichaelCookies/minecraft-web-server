import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

const webPort = Number(process.env.WEB_DEV_PORT) || 18080;
const apiPort = Number(process.env.API_PORT) || 18081;
const apiTarget = `http://127.0.0.1:${apiPort}`;

export default defineConfig({
  plugins: [vue()],
  optimizeDeps: {
    include: ["vue", "pinia", "vue-router", "zod"],
  },
  server: {
    host: "127.0.0.1",
    port: webPort,
    strictPort: true,
    proxy: {
      "/api": {
        target: apiTarget,
        changeOrigin: false,
      },
      "/healthz": {
        target: apiTarget,
        changeOrigin: false,
      },
    },
  },
  build: {
    outDir: "dist/client",
    emptyOutDir: true,
    target: "es2022",
  },
});
