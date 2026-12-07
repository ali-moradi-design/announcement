import fsd from "@feature-sliced/steiger-plugin";
import { defineConfig } from "steiger";

export default defineConfig([
  ...fsd.configs.recommended,
  {
    // The supplied mocks are an external, unchanged dependency; test helpers are not app code.
    ignores: ["./src/shared/api/mocks/**", "./src/test/**", "**/*.test.ts", "**/*.test.tsx"],
  },
  {
    // A single-page workspace: several slices are intentionally used once so the
    // publication logic stays split by responsibility.
    rules: { "fsd/insignificant-slice": "off" },
  },
]);
