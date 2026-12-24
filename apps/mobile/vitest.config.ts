import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url).href) } },
  test: { include: ["test/**/*.test.ts"], environment: "node" }
});
