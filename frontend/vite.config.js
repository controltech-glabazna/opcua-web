import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

// Backend (Express + WS) běží na :3000 – v dev režimu na něj Vite přeposílá /api a /ws
const BACKEND = process.env.BACKEND_URL || "http://localhost:3000";

export default defineConfig({
    plugins: [vue()],
    server: {
        port: 5173,
        proxy: {
            "/api": { target: BACKEND, changeOrigin: true },
            "/ws": { target: BACKEND.replace(/^http/, "ws"), ws: true }
        }
    },
    build: {
        outDir: "dist",
        chunkSizeWarningLimit: 1200
    }
});
