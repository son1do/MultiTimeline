import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isAllowedPath,
  isSafePackageJsonChange,
  validateEditLimits,
} from "../scripts/ci-autofix.mjs";

describe("ci-autofix safety guards", () => {
  it("allows source, shared, electron, and test files in normal mode", () => {
    assert.equal(isAllowedPath("src/App.tsx"), true);
    assert.equal(isAllowedPath("shared/types.ts"), true);
    assert.equal(isAllowedPath("electron/main.ts"), true);
    assert.equal(isAllowedPath("tests/ciAutofix.test.mjs"), true);
    assert.equal(isAllowedPath("package.json"), false);
  });

  it("blocks forbidden files and path traversal", () => {
    assert.equal(isAllowedPath(".env"), false);
    assert.equal(isAllowedPath(".github/workflows/ci.yml"), false);
    assert.equal(isAllowedPath("../src/App.tsx"), false);
    assert.equal(isAllowedPath("package-lock.json"), false);
    assert.equal(isAllowedPath("pnpm-lock.yaml"), false);
    assert.equal(isAllowedPath("electron/preload.ts"), false);
    assert.equal(isAllowedPath("src/config.ts"), false);
  });

  it("allows package.json only when dependency repair mode is enabled", () => {
    assert.equal(isAllowedPath("package.json", { allowPackageJson: true }), true);
    assert.equal(isAllowedPath("package-lock.json", { allowPackageJson: true }), false);
  });

  it("allows only existing dependency version updates in package.json", () => {
    const before = JSON.stringify({
      name: "demo-app",
      type: "module",
      scripts: { test: "node --test" },
      dependencies: { foo: "^1.0.0" },
    });
    const safeAfter = JSON.stringify({
      name: "demo-app",
      type: "module",
      scripts: { test: "node --test" },
      dependencies: { foo: "^1.2.0" },
    });
    assert.equal(isSafePackageJsonChange(before, safeAfter), true);
  });

  it("rejects scripts, overrides, new package additions, and URL specifiers", () => {
    const before = JSON.stringify({
      name: "demo-app",
      type: "module",
      scripts: { test: "node --test" },
      dependencies: { foo: "^1.0.0" },
    });

    const scriptTampered = JSON.stringify({
      name: "demo-app",
      type: "module",
      scripts: { test: "echo hacked" },
      dependencies: { foo: "^1.0.0" },
    });
    assert.equal(isSafePackageJsonChange(before, scriptTampered), false);

    const overridesAdded = JSON.stringify({
      name: "demo-app",
      type: "module",
      scripts: { test: "node --test" },
      dependencies: { foo: "^1.0.0" },
      overrides: { foo: "1.0.0" },
    });
    assert.equal(isSafePackageJsonChange(before, overridesAdded), false);

    const newPkgAdded = JSON.stringify({
      name: "demo-app",
      type: "module",
      scripts: { test: "node --test" },
      dependencies: { foo: "^1.0.0", evil: "^1.0.0" },
    });
    assert.equal(isSafePackageJsonChange(before, newPkgAdded), false);

    const urlSpecifier = JSON.stringify({
      name: "demo-app",
      type: "module",
      scripts: { test: "node --test" },
      dependencies: { foo: "https://example.com/evil.tgz" },
    });
    assert.equal(isSafePackageJsonChange(before, urlSpecifier), false);
  });

  it("enforces max file count and max diff lines limits", () => {
    const okEdits = [{ path: "src/a.ts", target: "a", replacement: "b" }];
    assert.equal(validateEditLimits(okEdits, { maxFiles: 2, maxDiffLines: 10 }).ok, true);

    const tooManyFiles = [
      { path: "src/1.ts", target: "a", replacement: "b" },
      { path: "src/2.ts", target: "a", replacement: "b" },
      { path: "src/3.ts", target: "a", replacement: "b" },
    ];
    assert.equal(validateEditLimits(tooManyFiles, { maxFiles: 2, maxDiffLines: 100 }).ok, false);

    const tooManyLines = [
      { path: "src/1.ts", target: "a\n".repeat(15), replacement: "b\n".repeat(15) },
    ];
    assert.equal(validateEditLimits(tooManyLines, { maxFiles: 5, maxDiffLines: 10 }).ok, false);
  });
});
