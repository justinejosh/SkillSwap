const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
function escapeRegex(value) {
  return value.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&");
}

function buildArgs(env) {
  const files = [...new Set((env.BROWSER_TEST_FILES || "").trim().split(/[\s,]+/).filter(Boolean))];
  if (!files.length) throw new Error("Select at least one existing tests/browser/*.spec.ts file.");
  for (const file of files) {
    if (!/^tests\/browser\/[A-Za-z0-9_./-]+\.spec\.ts$/.test(file) || file.split("/").includes(".."))
      throw new Error("Invalid browser test path: " + file);
    const resolved = fs.realpathSync(path.resolve(root, file));
    const relative = path.relative(path.join(root, "tests", "browser"), resolved);
    if (relative.startsWith("..") || path.isAbsolute(relative) || !fs.statSync(resolved).isFile())
      throw new Error("Test must be a file inside tests/browser: " + file);
  }
  const project = env.BROWSER_PROJECT || "both";
  if (!["both", "desktop", "mobile"].includes(project)) throw new Error("Unknown browser project.");
  const grep = env.BROWSER_TEST_GREP || "";
  if (grep) new RegExp(grep);
  return [
    "test", "--config=playwright.config.ts",
    ...files.map(file => "(?:^|/)" + escapeRegex(file) + "$"),
    ...(grep ? ["--grep", grep] : []),
    ...(project === "both" ? ["--project=desktop", "--project=mobile"] : ["--project=" + project]),
    "--reporter=list,html", "--output=test-results/targeted-" + project,
  ];
}

if (require.main === module) {
  try {
    const mode = process.argv.slice(2);
    if (mode.length > 1 || mode.some(arg => !["--check", "--list"].includes(arg)))
      throw new Error("Only --check or --list is accepted; selection comes from BROWSER_TEST_* and BROWSER_PROJECT.");
    const args = buildArgs(process.env);
    if (mode[0] === "--list") args[args.indexOf("--reporter=list,html")] = "--reporter=list";
    console.log("Targeted Playwright arguments: " + JSON.stringify(args));
    if (mode[0] !== "--check") {
      // No shell interpolation: dispatch text is passed as individual argument values.
      const result = spawnSync(process.execPath, [require.resolve("@playwright/test/cli"), ...args, ...(mode[0] === "--list" ? ["--list"] : [])], {
        cwd: root, stdio: "inherit", shell: false,
        env: {
          ...process.env,
          PLAYWRIGHT_HTML_OPEN: "never",
          PLAYWRIGHT_HTML_OUTPUT_DIR: path.join(root, "playwright-report", "targeted-" + (process.env.BROWSER_PROJECT || "both")),
        },
      });
      if (result.error) throw result.error;
      process.exitCode = result.status === null ? 1 : result.status;
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
module.exports = { buildArgs };
