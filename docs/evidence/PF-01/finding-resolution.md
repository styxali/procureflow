# PF-01 Adversarial Review Finding Resolution

This document records the official triage, rationale, implementation, and verification for all findings identified during the adversarial review of **ProcureFlow PF-01 — Repository Governance and AI-Assisted Delivery** ([docs/evidence/PF-01/review-findings.md](review-findings.md)).

---

## Triage Summary

| Finding ID | Severity | Disposition | Target Scope | Resolution Status |
| :--- | :--- | :--- | :--- | :--- |
| `PF01-REV-001` | LOW | **ACCEPTED** | PF-01 FIX | Resolved |
| `PF01-REV-002` | LOW | **DEFERRED** | PF-04 | Documented & Deferred |
| `PF01-REV-003` | INFO | **NO ACTION** | Informational | Acknowledged |
| `PF01-REV-004` | INFO | **NO ACTION** | Informational | Acknowledged |
| `PF01-REV-005` | INFO | **ACCEPTED** | PF-01 FIX | Resolved |

---

## Detailed Resolutions

### Finding PF01-REV-001: Obsolete Illustrative `gh repo edit` Snippet in Workflow Document

* **Original Severity**: `LOW`
* **Disposition**: `ACCEPTED` (PF-01 FIX)
* **Exact Rationale**: Section 22 and Section 39 of `docs/workflows/PF-01-repository-governance.md` contained preliminary draft snippets showing `--enable-issues`, `--allow-update-branch`, and `--squash-merge-commit-message=pr-title-description`. During Slice 2 correction, repository settings mutations were explicitly restricted to only the four core approved merge and branch deletion flags to prevent unapproved repository side effects. The canonical workflow document must accurately reflect the implementation script and real executed evidence.
* **Exact Implementation**:
  1. Updated lines 1146–1152 in `docs/workflows/PF-01-repository-governance.md` to remove references to setting issues, squash message formats, and branch update settings.
  2. Updated lines 1165–1174 in `docs/workflows/PF-01-repository-governance.md` so the required repository edit snippet contains exclusively:
     ```bash
     gh repo edit \
       --enable-squash-merge \
       --enable-merge-commit=false \
       --enable-rebase-merge=false \
       --delete-branch-on-merge
     ```
  3. Updated lines 2082–2086 in `docs/workflows/PF-01-repository-governance.md` to remove `update branch: enabled` from the expected intent summary.
* **Deferred Target**: None (Resolved in PF-01).
* **Verification**: Verified via Python assertion that `--enable-issues`, `--allow-update-branch`, and `squash-merge-commit-message` are absent from `docs/workflows/PF-01-repository-governance.md`, matching `scripts/github/apply-repository-governance.sh` and `docs/evidence/PF-01/github-settings.md`.

---

### Finding PF01-REV-002: Historical Pre-Governance Workflows Use Floating Action Tags

* **Original Severity**: `LOW`
* **Disposition**: `DEFERRED` (PF-04)
* **Exact Rationale**: The historical workflows `.github/workflows/azure-runner-smoke.yml` and `.github/workflows/self-hosted-direct-test.yml` are pre-governance bootstrap experiments and technical debt. They are not active (runners are unregistered, Azure VM is off) and modifying them was explicitly out of scope for PF-01. Supply-chain hardening through immutable commit SHA pinning belongs to the dedicated CI milestone.
* **Exact Implementation**: None in PF-01. Formally documented as pre-governance technical debt in `docs/evidence/PF-01/limitations.md`.
* **Deferred Target**: **PF-04 (CI Pipeline with GitHub-Hosted Actions)**.
* **Verification**: Confirmed zero runners are registered (`{"runners":[],"total_count":0}`) and historical workflows remain untouched.

---

### Finding PF01-REV-003: Host Node Environment May Trigger Pnpm Engine Warning

* **Original Severity**: `INFO`
* **Disposition**: `NO ACTION` (Informational)
* **Exact Rationale**: Running `pnpm` under environments with newer Node versions (e.g. Node `v25.6.0`) emits `[WARN] Unsupported engine: wanted: {"node":">=24.18.0 <25"} (current: {"node":"v25.6.0","pnpm":"11.15.1"})`. `package.json` correctly enforces `">=24.18.0 <25"` and `.nvmrc` pins `24.18.0`. The warning is non-fatal and local verifications succeed. Developers are expected to activate the repository runtime (`nvm use`).
* **Exact Implementation**: None required.
* **Deferred Target**: None.
* **Verification**: Runtime pinning verified in `package.json` (`>=24.18.0 <25`) and `.nvmrc` (`24.18.0`).

---

### Finding PF01-REV-004: Ruleset JSON Contains `"enforcement": "active"` While Classified as Policy-Only

* **Original Severity**: `INFO`
* **Disposition**: `NO ACTION` (Informational)
* **Exact Rationale**: `.github/rulesets/main.json` contains `"enforcement": "active"`, which represents the desired eventual ruleset state once GitHub supports rulesets for this repository. Because GitHub currently returns HTTP 403 on ruleset endpoints for this private repository under its account plan, the file is truthfully classified as `POLICY-ONLY` in `docs/evidence/PF-01/limitations.md`, `github-settings.md`, `CONTRIBUTING.md`, and `ADR-0001`. No modification to `main.json` is required.
* **Exact Implementation**: None required.
* **Deferred Target**: None.
* **Verification**: Direct REST API call verified to return HTTP 403, and `github-settings.md` confirms `POLICY-ONLY` mode handling.

---

### Finding PF01-REV-005: Example Snippet in Workflow Document Contains Subfolder Relative Links

* **Original Severity**: `INFO`
* **Disposition**: `ACCEPTED` (PF-01 FIX)
* **Exact Rationale**: Section 12 of `docs/workflows/PF-01-repository-governance.md` contained an illustrative snippet for `README.md` with links written relative to root (`CONTRIBUTING.md`, `docs/guides/...`). While valid in `README.md`, automated Markdown link checkers traversing `docs/workflows/` attempted to resolve them relative to the subfolder, reporting unresolved paths.
* **Exact Implementation**: Replaced the live relative Markdown links in Section 12 of `docs/workflows/PF-01-repository-governance.md` with literal code path references:
  ```markdown
  See:

  - `Engineering Game` (`docs/workflows/00-procureflow-engineering-game.md`)
  - `Contributing` (`CONTRIBUTING.md`)
  - `GitHub Workflow` (`docs/guides/github-workflow.md`)
  ```
* **Deferred Target**: None (Resolved in PF-01).
* **Verification**: Verified via Python link scanner that zero broken relative Markdown links exist in `docs/workflows/PF-01-repository-governance.md` or across the repository.
