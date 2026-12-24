import { defineConfig } from "vitest/config";
import { WxtVitest } from "wxt/testing/vitest-plugin";

export default defineConfig({
  plugins: [WxtVitest()],
  test: { css: true, include: ["lib/**/*.test.ts"], setupFiles: ["fake-indexeddb/auto"] },
});
