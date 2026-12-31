import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // Tests run in Node against PGlite and do not need the Workers runtime.
  plugins: [react(), process.env.VITEST ? null : cloudflare()],
  test: { include: ["tests/**/*.test.{ts,tsx}"] },
});
