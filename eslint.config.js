import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import jsxA11y from "eslint-plugin-jsx-a11y";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";

export default defineConfig([
  // The supplied mocks must stay unchanged, so they are not linted.
  globalIgnores([
    "dist",
    "dev-dist",
    "coverage",
    "playwright-report",
    "test-results",
    ".lighthouseci",
    ".analyze",
    "src/shared/api/mocks",
    "eslint.config.js",
    "steiger.config.ts",
  ]),
  {
    files: ["**/*.{ts,tsx}"],
    extends: [
      js.configs.recommended,
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
      reactHooks.configs.flat["recommended-latest"],
      reactRefresh.configs.vite,
      jsxA11y.flatConfigs.recommended,
    ],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true }],
      // FSD: a slice is consumed only through its public API (index.ts).
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^@/(app|pages|widgets|features|entities)/[^/]+/.+",
              message: "Import from the slice's public API (its index.ts) instead.",
            },
            {
              regex: "^@/shared/[^/]+/.+",
              message: "Import from the shared segment's public API (its index.ts) instead.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/**/*.test.{ts,tsx}", "src/test/**"],
    rules: {
      "no-restricted-imports": "off",
      "@typescript-eslint/no-non-null-assertion": "off",
    },
  },
  {
    files: ["*.config.ts", "e2e/**"],
    languageOptions: { globals: globals.node },
    rules: { "react-hooks/rules-of-hooks": "off" },
  },
  prettier,
]);
