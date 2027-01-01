import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "@sports/ui": path.resolve(__dirname, "../../packages/ui/src"),
    },
  },
  // Finds its WebAssembly next to itself, which bundling it for development breaks.
  optimizeDeps: {
    exclude: ["takumi-pdf"],
    // Only the worker uses these. Found late, they would reload the page while it prints.
    include: ["@takumi-rs/helpers", "qrcode-generator"],
  },
  worker: { format: "es" },
  server: {
    port: 3000,
    host: true,
  },
});
