/**
 * Cross-file environment isolation for the Bun test runner.
 *
 * Bun runs every test file in one process and one global object, and it does
 * not restore `process.env` between files. A module-scope write in one file
 * (for example a Convex fixture that sets `SITE_URL`/`BETTER_AUTH_SECRET` while
 * it initializes) therefore leaks into every later file, which can silently
 * change capability detection, secret guards, or feature toggles.
 *
 * This preload restores the environment captured at startup just before each
 * test file is evaluated. The hook is a Bun loader plugin: its `onLoad` runs
 * after the previous file finished and before the new file's imports or body
 * execute, so the new file starts from the same environment as the first one.
 * The file contents are returned unchanged with their normal loader; parsing,
 * line numbers, `import.meta`, top-level await and dynamic imports stay intact.
 *
 * Module mocks (`mock.module`) are NOT restored here: Bun 1.4.5 has no
 * `unmock` API and `mock.restore()` explicitly leaves module mocks in place
 * (verified by probe). Run `bun test --isolate` when a file mocks modules that
 * later files import; isolation gives each file a fresh module registry.
 */

import { plugin } from "bun";
import { afterAll, afterEach, beforeEach } from "bun:test";

const baselineEnv: Readonly<Record<string, string>> = { ...process.env };

let inTest = false;

function restoreEnv(target: Readonly<Record<string, string>>): void {
  for (const key of Object.keys(process.env)) {
    if (!(key in target)) delete process.env[key];
  }
  for (const [key, value] of Object.entries(target)) {
    process.env[key] = value;
  }
}

const LOADERS: Readonly<Record<string, "ts" | "tsx" | "js" | "jsx">> = {
  ".ts": "ts",
  ".tsx": "tsx",
  ".mts": "ts",
  ".cts": "ts",
  ".js": "js",
  ".jsx": "jsx",
  ".mjs": "js",
  ".cjs": "js",
};

plugin({
  name: "ghostinit-test-env-isolation",
  setup(build) {
    build.onLoad({ filter: /\.test\.(?:[cm]?[jt]s|[jt]sx)$/ }, async (args) => {
      // Only between tests: a build or dynamic load that happens while a test
      // (or one of its modules) runs must not have its environment reset
      // underneath it.
      if (!inTest) restoreEnv(baselineEnv);
      const extension = args.path.slice(args.path.lastIndexOf("."));
      return {
        contents: await Bun.file(args.path).text(),
        loader: LOADERS[extension] ?? "ts",
      };
    });
  },
});

beforeEach(() => {
  inTest = true;
});
afterEach(() => {
  inTest = false;
});
afterAll(() => {
  restoreEnv(baselineEnv);
});
