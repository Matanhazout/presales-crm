import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base "./" lets the same build run on GitHub Pages under /<repo>/ (routing uses #hash).
export default defineConfig({ plugins: [react()], base: "./" });
