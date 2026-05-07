import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  root: ".",                       // report-dashboard is root
  publicDir: "public",
  plugins: [
    react({})                      // FIX
  ],
  server: {
    port: 5173,
    strictPort: true,
    open:false,
  },
});








