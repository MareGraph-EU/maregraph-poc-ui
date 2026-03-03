// vite.config.ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";

export default defineConfig({
  base: '/maregraph-poc-ui/',
  plugins: [react()]
});

