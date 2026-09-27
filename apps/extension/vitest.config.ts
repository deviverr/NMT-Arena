import { defineConfig } from "vitest/config";
import { WxtVitest } from "wxt/testing/vitest-plugin";

export default defineConfig({
  // WxtVitest wires `wxt/browser` to an in-memory fake (wxt/testing/fake-browser).
  // (cast: WXT is typed against its own vite 8 copy, vitest against its vite)
  plugins: [WxtVitest() as never],
  define: {
    __NMT_API_URL__: JSON.stringify("https://nmt-arena.fun"),
    __NMT_SUPABASE_URL__: JSON.stringify("https://api.nmt-arena.fun"),
    __NMT_SUPABASE_ANON_KEY__: JSON.stringify("test-anon-key"),
    __NMT_DEV__: "false"
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.ts"]
  }
});
