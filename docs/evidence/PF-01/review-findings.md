# PF-01 Adversarial Review Findings

This document records the adversarial review conducted on the complete implementation of **ProcureFlow PF-01 — Repository Governance and AI-Assisted Delivery** from the perspective of a skeptical staff/principal engineer auditing repository safety, truthfulness, contract completeness, and governance invariants.

---

## Findings Summary

| ID | Severity | Category | Target File(s) | Scope Classification | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `PF01-REV-001` | LOW | Internal Consistency | `docs/workflows/PF-01-repository-governance.md` | DEFER | Open |
| `PF01-REV-002` | LOW | Supply Chain Security | `.github/workflows/azure-runner-smoke.yml` | DEFER | Open |
| `PF01-REV-003` | INFO | Developer Experience | `package.json` | NO ACTION / INFORMATIONAL | Open |
| `PF01-REV-004` | INFO | Governance Truthfulness | `.github/rulesets/main.json` | NO ACTION / INFORMATIONAL | Open |
| `PF01-REV-005` | INFO | Documentation Hygiene | `docs/workflows/PF-01-repository-governance.md` | DEFER | Open |

---

## Detailed Findings

### Finding PF01-REV-001: Workflow Document Contains Broader Preliminary Repository Edit Snippet

* **Severity**: `LOW`
* **File(s)**: [docs/workflows/PF-01-repository-governance.md:1166-1174](file:///Users/dev/Desktop/Ali/Projects/procureflow/docs/workflows/PF-01-repository-governance.md#L1166-L1174)
* **Exact Evidence**:
  ```bash
  gh repo edit \
    --enable-issues \
    --enable-squash-merge \
    --enable-merge-commit=false \
    --enable-rebase-merge=false \
    --squash-merge-commit-message=pr-title-description \
    --delete-branch-on-merge \
    --allow-update-branch
  ```
* **Why It Matters**: Section 22 of the workflow guide reflects a draft snippet containing `--enable-issues`, `--allow-update-branch`, and `--squash-merge-commit-message=pr-title-description`. During Slice 2 correction, the human explicitly restricted repository mutations to only the four core approved merge/branch settings (`--enable-squash-merge`, `--enable-merge-commit=false`, `--enable-rebase-merge=false`, `--delete-branch-on-merge`). While `scripts/github/apply-repository-governance.sh` and `docs/evidence/PF-01/github-settings.md` correctly adhere to the four approved settings, the text in `PF-01-repository-governance.md` contains the broader preliminary snippet.
* **Recommended Correction**: In a future workflow alignment pass, update lines 1166–1174 of `docs/workflows/PF-01-repository-governance.md` to match the exact four settings implemented in `scripts/github/apply-repository-governance.sh`.
* **Scope Classification**: `DEFER`

---

### Finding PF01-REV-002: Historical Pre-Governance Workflows Use Floating Action Tags

* **Severity**: `LOW`
* **File(s)**: [.github/workflows/azure-runner-smoke.yml:21,48,75](file:///Users/dev/Desktop/Ali/Projects/procureflow/.github/workflows/azure-runner-smoke.yml#L21)
* **Exact Evidence**:
  ```yaml
  uses: azure/login@v2
  uses: actions/checkout@v4
  ```
* **Why It Matters**: Production supply chain security standards dictate that third-party GitHub Actions should be pinned to immutable full commit SHAs rather than mutable major version tags (`@v2`, `@v4`) to mitigate supply chain tampering.
* **Recommended Correction**: Defer to **PF-04 (CI Pipeline with GitHub-Hosted Actions)**. The two historical workflow files are pre-governance experiments and technical debt; runners are unregistered and the Azure VM is powered off. Strict SHA pinning standards should be enforced when authoritative production CI workflows are introduced in PF-04.
* **Scope Classification**: `DEFER`

---

### Finding PF01-REV-003: Host Node Environment May Trigger Pnpm Engine Warning

* **Severity**: `INFO`
* **File(s)**: [package.json:8](file:///Users/dev/Desktop/Ali/Projects/procureflow/package.json#L8), [.nvmrc:1](file:///Users/dev/Desktop/Ali/Projects/procureflow/.nvmrc#L1)
* **Exact Evidence**:
  Running `pnpm` in developer shells where Node > 24 is active (e.g. Node `v25.6.0`) emits:
  ```text
  [WARN] Unsupported engine: wanted: {"node":">=24.18.0 <25"} (current: {"node":"v25.6.0","pnpm":"11.15.1"})
  ```
* **Why It Matters**: The engine constraint in `package.json` correctly enforces `">=24.18.0 <25"` and `.nvmrc` pins `24.18.0`. The warning is non-fatal and local verifications still succeed, but developers should be advised to run `nvm use` to align their active shell with the repository standard.
* **Recommended Correction**: Ensure developer setup guidelines highlight `nvm use` prior to invoking repository scripts.
* **Scope Classification**: `NO ACTION / INFORMATIONAL`

---

### Finding PF01-REV-004: Ruleset JSON Contains `"enforcement": "active"` While Classified as Policy-Only

* **Severity**: `INFO`
* **File(s)**: [.github/rulesets/main.json:4](file:///Users/dev/Desktop/Ali/Projects/procureflow/.github/rulesets/main.json#L4)
* **Exact Evidence**:
  ```json
  "enforcement": "active"
  ```
* **Why It Matters**: A superficial inspection of `main.json` without reading governance documentation might suggest GitHub is actively enforcing the branch ruleset. However, as documented in `docs/evidence/PF-01/limitations.md` and verified in `docs/evidence/PF-01/github-settings.md`, GitHub returns HTTP 403 on ruleset endpoints for this private repository under its current account tier.
* **Recommended Correction**: The repository governance documentation and `limitations.md` already truthfully and explicitly classify `main.json` as the desired source-controlled policy definition (POLICY-ONLY). No modification to `main.json` is required.
* **Scope Classification**: `NO ACTION / INFORMATIONAL`

---

### Finding PF01-REV-005: Example Snippet in Workflow Document Contains Subfolder Relative Links

* **Severity**: `INFO`
* **File(s)**: [docs/workflows/PF-01-repository-governance.md:653-655](file:///Users/dev/Desktop/Ali/Projects/procureflow/docs/workflows/PF-01-repository-governance.md#L653-L655)
* **Exact Evidence**:
  ```markdown
  - [Engineering Game](docs/workflows/00-procureflow-engineering-game.md)
  - [Contributing](CONTRIBUTING.md)
  - [GitHub Workflow](docs/guides/github-workflow.md)
  ```
* **Why It Matters**: In section 12 of `PF-01-repository-governance.md`, an example snippet intended for root `README.md` uses paths relative to repository root (`CONTRIBUTING.md`, `docs/guides/...`). In `README.md`, these links resolve correctly. However, when parsed from `docs/workflows/PF-01-repository-governance.md`, an automated link checker attempting to traverse them relative to `docs/workflows/` reports unresolved local paths.
* **Recommended Correction**: In a future documentation polish pass, enclose the example README snippet in standard fenced code blocks so link parsers treat them as illustrative text rather than active relative hyperlinks.
* **Scope Classification**: `DEFER`

---

## Verification Executed

The following non-Git, offline verification commands were executed during this adversarial review pass:

1. **Shell Script Syntax Validation**:
   ```bash
   bash -n scripts/github/apply-repository-governance.sh
   bash -n scripts/repository/verify.sh
   ```
   *Result*: Both scripts passed cleanly (exit code `0`).

2. **JSON Syntax and Contract Parsing**:
   ```bash
   python3 -m json.tool package.json >/dev/null
   python3 -m json.tool .github/rulesets/main.json >/dev/null
   ```
   *Result*: Both JSON files parsed successfully without syntax errors (exit code `0`).

3. **Local Governance Verification Suite**:
   ```bash
   pnpm repo:check
   ```
   *Result*: All 7 invariant check suites passed:
   * Required governance files (10/10): `[PASS]`
   * Script executable permissions (`+x`): `[PASS]`
   * Shell syntax (`bash -n`): `[PASS]`
   * JSON contracts (`package.json`, `main.json`): `[PASS]`
   * Package & workspace invariants: `[PASS]`
   * Governance text contracts: `[PASS]`
   * Filesystem suspicious-file scan: `[PASS]`
   * Exit Code: `0`

4. **Root Verification Lifecycle**:
   ```bash
   pnpm check
   ```
   *Result*: Executed `pnpm run repo:check && pnpm run check:workspace` cleanly (exit code `0`).

5. **Authority & Git Independence Audit**:
   ```bash
   python3 -c '
   with open("scripts/repository/verify.sh", "r", encoding="utf-8") as f:
       lines = f.readlines()
   in_heredoc = False
   for idx, line in enumerate(lines, 1):
       stripped = line.strip()
       if "<< '\''EOF'\''" in line: in_heredoc = True; continue
       if stripped == "EOF": in_heredoc = False; continue
       if not in_heredoc and not stripped.startswith("#"):
           for t in ["git ", "gh ", "hub "]:
               assert t not in stripped, f"Git execution found on line {idx}: {stripped}"
   print("OK: verify.sh is 100% Git-free.")
   '
   ```
   *Result*: Confirmed zero Git/GitHub execution in `verify.sh` (exit code `0`).

6. **Isolated Negative Drill Invariant**:
   *Result*: Confirmed from `docs/evidence/PF-01/negative-test-output.txt` and verified in isolated temporary test harness that `verify.sh` fails closed with exit code `1` whenever a required governance file is missing.

7. **Evidence & Settings Integrity**:
   * Confirmed `docs/evidence/PF-01/github-settings.md` contains authentic human-executed output from `apply-repository-governance.sh` showing:
     * `"deleteBranchOnMerge": true`
     * `"mergeCommitAllowed": false`
     * `"rebaseMergeAllowed": false`
     * `"squashMergeAllowed": true`
     * Direct ruleset REST API HTTP 403 plan limitation accurately recorded.
   * Confirmed `docs/evidence/PF-01/limitations.md` accurately reconciles applied repository settings and policy-only status.

8. **Whitespace Hygiene**:
   * Verified zero trailing whitespace across all Slice 1, Slice 2, Slice 3, and Slice 4 files.

---

## Merge Assessment

Zero `BLOCKER` or `HIGH` severity findings were identified. The repository governance contracts, asymmetric human-AI authority boundaries, fail-closed offline verifier, and truthful evidence capture are fully established and verified.

READY FOR FINDING TRIAGE
