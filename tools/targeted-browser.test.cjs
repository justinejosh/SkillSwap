const { test } = require("node:test");
const assert = require("node:assert/strict");
const { buildArgs } = require("./targeted-browser.cjs");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const base = { BROWSER_TEST_FILES: "tests/browser/student-ui.spec.ts", BROWSER_TEST_GREP: "responsive student polish", BROWSER_PROJECT: "both" };

test("file filters match only the literal selected file on normalized paths", () => {
  const args = buildArgs(base), filter = new RegExp(args[2]);
  assert(filter.test("/home/runner/SkillSwap/tests/browser/student-ui.spec.ts"));
  assert(!filter.test("/home/runner/SkillSwap/tests/browser/student-uiXspecYts"));
  assert(!filter.test("/home/runner/SkillSwap/tests/browser/workflows.spec.ts"));
  assert(args.includes("--project=desktop") && args.includes("--project=mobile"));
  assert(args.includes("--config=playwright.config.ts"));
  assert(!args.includes("--pass-with-no-tests"));
});

test("multiple files, commas/newlines and duplicates preserve the intended selection", () => {
  const args = buildArgs({ ...base, BROWSER_TEST_FILES: base.BROWSER_TEST_FILES + ",\ntests/browser/workflows.spec.ts " + base.BROWSER_TEST_FILES, BROWSER_PROJECT: "mobile", BROWSER_TEST_GREP: "" });
  assert.equal(args.filter(arg => arg.startsWith("(?:^|/)")).length, 2);
  assert(args.includes("--project=mobile") && !args.includes("--project=desktop"));
  assert(!args.includes("--grep"));
});

test("missing, outside, option and nonexistent file selections fail closed", () => {
  for (const file of ["", "--pass-with-no-tests", "tests/sandbox/profiles.spec.ts", "tests/browser/../sandbox/profiles.spec.ts", "tests/browser/no-such-file.spec.ts", "tests/browser/*.spec.ts"])
    assert.throws(() => buildArgs({ ...base, BROWSER_TEST_FILES: file }));
});

test("invalid projects and invalid regular expressions fail before execution", () => {
  assert.throws(() => buildArgs({ ...base, BROWSER_PROJECT: "--list" }));
  assert.throws(() => buildArgs({ ...base, BROWSER_TEST_GREP: "[" }));
});

test("shell metacharacters in a valid grep remain a single argument", () => {
  const grep = "responsive|\\$\\(whoami\\); echo text";
  const args = buildArgs({ ...base, BROWSER_TEST_GREP: grep });
  assert.equal(args[args.indexOf("--grep") + 1], grep);
});

test("listing preserves existing report files and never opens the HTML reporter", () => {
  const root = path.resolve(__dirname, "..");
  const reports = path.join(root, "playwright-report");
  fs.mkdirSync(reports, { recursive: true });
  const sentinel = path.join(reports, ".selector-preservation-" + process.pid + ".txt");
  fs.writeFileSync(sentinel, "Existing evidence must survive listing.");
  try {
    const result = spawnSync(process.execPath, [path.join(__dirname, "targeted-browser.cjs"), "--list"], {
      cwd: root, encoding: "utf8", shell: false,
      env: { ...process.env, ...base, PLAYWRIGHT_HTML_OUTPUT_DIR: reports },
    });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert(result.stdout.includes("Total: 2 tests in 1 file"));
    assert(result.stdout.includes("--reporter=list") && !result.stdout.includes("--reporter=list,html"));
    assert.equal(fs.readFileSync(sentinel, "utf8"), "Existing evidence must survive listing.");
  } finally {
    if (fs.existsSync(sentinel)) fs.unlinkSync(sentinel);
  }
});
