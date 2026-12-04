# Targeted browser validation

This is a debugging companion to **Knoxite validation**, not a replacement release gate. The existing ci.yml, backend validation, browser assertions and playwright.config.ts are unchanged.

## Profile fix and local result

Profile correction: local commit **3709827a6652806afd263133d3b49e487b1d09a5**. At 320px the original padding left 67px for “No reviews yet”. Wider font metrics wrapped it into three 16px lines (48px). Removing mobile outer scoreboard padding and rating-cell padding gives approximately 80px. The text remains 12px with a 16px line height; desktop spacing and three equal columns remain intact.

The existing test retains its **<44px** assertion and checks system, Arial and Verdana rendering, visibility, containment and clipping. Both viewport projects explicitly test 320, 390 and 1280px in light/dark themes.

For this CI-preparation task, **only that browser test ran: 2 passed**, desktop and mobile, in 35.7 seconds in the final local run, through the corrected selector helper and unmodified root Playwright configuration. An unrelated report sentinel also survived actual HTML generation. The prior fix checkpoint passed TypeScript/build and 28 related browser cases; those are prior evidence.

## Proposed configuration

Workflow: **.github/workflows/targeted-browser.yml**, named **Targeted Browser Validation**, manual trigger only.

| Input | Meaning | Default |
| --- | --- | --- |
| test_files | Existing repository-relative tests/browser/*.spec.ts paths, separated by spaces, commas or newlines. No globs, directories, line suffixes or CLI flags. | tests/browser/student-ui.spec.ts |
| test_name | Playwright --grep regex; blank runs every test in the selected files. | Full responsive student polish test title |
| projects | both, desktop or mobile | both |
| max_parallel | Concurrent project jobs; use 1 with limited runner capacity | 2 |

The branch selected in GitHub supplies the checkout, helper, tests and application. There is no second checkout-ref input.

Each selected project uses a separate **ubuntu-latest** runner and **Node 22**, with the same locked npm install, backend dependency installation, Prisma Client generation, backend utility build, frontend TypeScript/build, Chromium installation and dependency audit steps as full frontend CI. Client generation/build do not migrate or connect to a database. The same mock API URL and root Playwright configuration apply. Workers, viewports, timeouts, assertions and failure traces are unchanged.

The helper **tools/targeted-browser.cjs** requires explicit existing browser files, escapes literal file filters, validates project/grep syntax and invokes Playwright with an argument array, without a shell. Invalid selections fail before installation; zero matching tests also fail. It adds no failure suppression, retries or pass-with-no-tests option.

List output remains in job logs. HTML reports and test-results are uploaded per project whenever available, with run/attempt-specific names and 14-day retention. **fail-fast: false** lets the other project finish after a failure. Production dependency audit remains blocking; development vulnerability reporting retains the existing nonblocking behavior. Permissions are contents: read; checkout credentials are not persisted. No hosted credentials, deployment or database integration steps are added.

## Local targeted command

Use the existing dependencies and Chromium:

~~~powershell
Set-Location 'C:\KNOXITE\SkillSwap-Integration'
$env:BROWSER_TEST_FILES='tests/browser/student-ui.spec.ts'
$env:BROWSER_TEST_GREP='responsive student polish keeps headings readable and full badge guidance accessible'
$env:BROWSER_PROJECT='both'
node tools/targeted-browser.cjs
~~~

Only the Playwright-managed frontend and intercepted fixtures run. No development sandbox or database starts. Port 5174 must be free; the unchanged configuration refuses to reuse an existing server.

Append **--list** to list selected tests without execution, or **--check** to validate inputs without loading Playwright. Listing uses only the console reporter. Actual HTML output is fixed to the dedicated playwright-report/targeted-PROJECT subdirectory; an inherited HTML-output setting cannot redirect cleanup to the report root. Run helper safeguard checks with **node --test tools/targeted-browser.test.cjs**.

For several files, set BROWSER_TEST_FILES to e.g. **tests/browser/student-ui.spec.ts,tests/browser/workflows.spec.ts** and choose a suitable grep. Clear BROWSER_TEST_GREP explicitly to run all tests in those files.

## Activation and authorization

A read-only lookup confirmed the default branch is **main**. GitHub requires manually dispatched workflows to exist on the default branch before receiving workflow_dispatch. Adding this file only to integration/defense-release does **not** activate dispatch; selecting that branch through --ref does not bypass the prerequisite. See [GitHub's manual workflow requirements](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow).

No default-branch file, remote branch, Actions setting or deployment configuration was changed. No workflow was dispatched.

Proposed sequence requiring separate authorization:

1. Review the local workflow, helper, helper checks and these instructions.
2. Publish only the integration branch when authorized. Current automatic push validation still runs.
3. Through a separately approved infrastructure-only PR, put the workflow, helper and checks on main. Review any default-branch deployment hooks before merging. This is not authorization to merge the application candidate into main.
4. Confirm Actions policy permits the referenced actions and sufficient hosted runner capacity exists.
5. Select **Targeted Browser Validation → Run workflow → integration/defense-release**, then choose inputs. That selected revision must also contain the workflow/helper.
6. Check project outcomes and tested SHA. The final candidate still needs the complete comprehensive release gate.

After approval and activation, the operator command is:

~~~powershell
gh workflow run targeted-browser.yml --repo justinejosh/SkillSwap --ref integration/defense-release -f test_files='tests/browser/student-ui.spec.ts' -f test_name='responsive student polish keeps headings readable and full badge guidance accessible' -f projects=both -f max_parallel=2
~~~

This command is documentation only and was not executed.

**Automatic push/PR validation is preserved.** Targeted dispatch avoids rerunning all tests when debugging an already-published revision. It does not prevent full CI starting after a new push. Iterate locally with targeted tests before publishing, then run the full gate on the final revision. No skip directives or trigger-policy exceptions are introduced.

## Parallel full-suite consideration

Targeted jobs already separate desktop/mobile. max_parallel=2 allows both when runners are available; 1 queues them sequentially. Each runner retains one Playwright worker.

Full CI remains byte-for-byte unchanged. A later optimization could run --project=desktop and --project=mobile in independent full-suite jobs with fail-fast: false and one worker each. Every test and all backend/audit checks must remain mandatory. Preserve a stable aggregate **frontend** check requiring both projects to succeed so required-check protection retains its gate.

Two available runners can reduce wall time, but duplicate install/build/browser setup can increase billed minutes. With one runner or shared quotas, queueing and duplication can make it slower. Review concurrency, usage and required-check settings before that separate change.

## Preparation checks

- Six selector safeguard checks passed, including preservation of unrelated report files during listing.
- Only the affected browser test executed, passing in both projects.
- Listing verified individual projects and multiple files; no-match selection fails.
- YAML parsing, runner/setup/build/audit parity, manual trigger, artifacts and permissions checked locally.
- Full CI, root Playwright config, application and backend unchanged relative to 3709827.
- Native GitHub workflow evaluation and Linux execution remain pending authorized publication/activation.

See the [official Playwright CLI reference](https://playwright.dev/docs/test-cli) for file, grep and project filtering.

## Local artifact incident

During preparation, an early helper version enabled the HTML reporter for --list without isolating its output. Playwright replaced the ignored playwright-report directory, removing earlier local screenshots, logs and report helper scripts. These files were not tracked by Git, and no surviving copies were found in this worktree. Earlier artifact links under defense-final, visual-refinement and profile-ci-fix are therefore unavailable; this does not invalidate the recorded historical test outcomes, but those local evidence files cannot currently be supplied.

The final helper uses console-only listing and a fixed dedicated HTML subdirectory. A preservation regression check covers the original failure mode. Tracked source/checkpoints, database records, original worktree and private runtime settings were not changed by the incident. The current affected-test screenshots survive under test-results/targeted-both, and final targeted logs/reports are regenerated separately. No attempt was made to reset, discard or alter application changes to recover artifacts.
