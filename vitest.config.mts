import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

// `import.meta.dirname`, not `__dirname`: Vite's native config loader does not
// provide the CJS globals and warns that it will stop supporting them.
const rootDir = import.meta.dirname;

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    setupFiles: ["./test/setup.ts"],
    include: ["test/**/*.{test,spec}.{ts,tsx}"],
  },
  resolve: {
    alias: {
      "@": path.resolve(rootDir, "./src"),
      // `server-only` throws when imported outside a React Server environment.
      "server-only": path.resolve(rootDir, "./test/server-only.ts"),
    },
  },
});
