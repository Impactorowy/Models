import { defineConfig } from "vitest/config";

// Testy obejmują tylko logikę w src/lib (bez React Native).
export default defineConfig({
  test: { include: ["test/**/*.test.ts"] },
});
