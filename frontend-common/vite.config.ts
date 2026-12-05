import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

export default defineConfig(({ mode }) => {
  const apiPort = mode === "postgres" ? 3200 : 3100;

  return {
    plugins: [vue()],
    server: {
      proxy: {
        "/admin-api": {
          target: `http://127.0.0.1:${apiPort}`,
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/admin-api/, ""),
        },
      },
    },
  };
});