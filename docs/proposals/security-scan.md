# Security scan workflow (proposal)

This repository does not let agents edit `.github/workflows/`. The workflow
therefore lives here until a human activates it.

Existing CI (`.github/workflows/ci.yml`) and GitHub Pages publishing of `main`
stay unchanged.

## What the workflow does

On every pull request, every push to `main`, and manual `workflow_dispatch`:

1. **Gitleaks** (pinned binary, SHA-256 verified) scans commits added by the
   pull request or push, including merge commits (`--remerge-diff`), with
   `--redact`. It reads `.gitleaks.toml` and `.gitleaksignore` from the **base**
   revision when those files exist. Raw reports are deleted. Published findings
   contain only rule, file, line, and commit.
2. **OSV-Scanner** (pinned binary, SHA-256 verified) scans the committed
   `package-lock.json`. `node_modules/` is tracked in git (6,787 files) and also
   listed in `.gitignore`; the scan uses the lockfile only so that tree does
   not add noise. Dated, reasoned ignores belong in `osv-scanner.toml`.
3. **Semgrep** open-source CLI (pinned version) scans the repository, including
   tests, and skips `node_modules/`, `coverage/`, and `test-results/`. No
   `SEMGREP_APP_TOKEN` is used. The job fails on findings.

Scanner jobs have `contents: read`. A final **report** job has `checks: write`,
writes findings tables to the job summary, uploads the reduced artifacts, and
publishes check runs named **Gitleaks Findings**, **OSV-Scanner Findings**, and
**Semgrep Findings**.

## Human activation

1. Review `docs/proposals/security-scan.yml` and `scripts/security-scan/`.
2. Review the pre-existing findings listed below. Once this workflow is active,
   OSV-Scanner and Semgrep will fail until those findings are fixed or given a
   dated, reasoned ignore.
3. Record the review in `claude-progress.txt` with the approver's name and date.
4. Copy the workflow into place:

   ```bash
   git switch -c chore/activate-security-scan
   cp docs/proposals/security-scan.yml .github/workflows/security-scan.yml
   ```

5. Commit with the required trailer (agents must not add this trailer themselves):

   ```
   SECURITY-REVIEW: <approver-name-or-ticket>
   ```

6. Open a pull request targeting `main`. Do not push the workflow straight to
   `main`.
7. After it is live, optionally require the three findings checks in branch
   protection. Leave the existing CI job name `test` required as it is today.

## Local run

```bash
bash scripts/security-scan/run-local.sh
```

## Pre-existing findings (2026-12-19, this repository)

**Gitleaks 8.30.1:** no leaks in full history or the working tree.

**OSV-Scanner 2.8.0** on `package-lock.json`: 45 advisories across 16 packages,
all in Jest / Playwright development dependencies (the site itself ships no
runtime npm packages). Highest: `cross-spawn@7.0.6` (critical / high, Windows
command injection). Also `brace-expansion`, `minimatch`, `js-yaml`,
`picomatch`, `browserslist`, `ws`, `glob`, `semver`, `@babel/core`,
`baseline-browser-mapping`. `osv-scanner.toml` currently has no ignores.

**Semgrep 1.190.0** `p/default`: 23 WARNING findings, 0 ERROR, after this change
(the same 23 that already exist on `main` once tests are included in the scan). They are
mutable action tags in the existing CI workflow, path-join / non-literal-regexp
audits in scripts and tests, `IFS` assignments in `init.sh` and
`quality-sweep.sh`, the local HTTP dev server, and a missing-integrity warning
on `countdown.html`'s canonical link. Details are in the pull request.

## Pins

| Tool | Version | Linux x64 SHA-256 |
|---|---|---|
| Gitleaks | 8.30.1 | `551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb` |
| OSV-Scanner | 2.8.0 | `8ef2f8645e489d8801cfa658c6e7baca2a51e8972170a09e80bedd4ccb768494` |
| Semgrep CLI | 1.190.0 | installed from PyPI at that exact version |
