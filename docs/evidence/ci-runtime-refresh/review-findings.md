# Adversarial Review Findings — CI Runtime Refresh

## 1. Review Scope & Methodology

Adversarial examination of the CI runtime refresh implementation, verifying that:
1. All action dependencies are pinned to verified immutable 40-hex SHAs.
2. Runner image is pinned to `ubuntu-24.04`.
3. PF-04 execution semantics and security boundaries are strictly preserved.
4. `pnpm/setup` v2.1.0 is adopted with `install: false`, resolving GHSA-qrv3-253h-g69c.
5. No application code, package dependency, or cloud/database changes occurred.
6. Verification tools enforce invariants fail-closed.

---

## 2. Invariant Checklist

| ID | Check | Status | Verification Detail |
|---|---|---|---|
| 1 | Zero active `pnpm/action-setup` references in `ci.yml` | FALSIFIED (Clean) | `ci.yml` contains zero occurrences of `pnpm/action-setup`. Verified by grep and `scripts/repository/verify.sh` Invariant 9. |
| 2 | `pnpm/setup` pinned to exact 40-hex v2.1.0 SHA | FALSIFIED (Clean) | Both `quick` and `deep` specify `pnpm/setup@703c52620218391530e48b9e8870d5c0082e1b9b # v2.1.0`. |
| 3 | `pnpm/setup` configured with `install: false` | FALSIFIED (Clean) | Both jobs declare `with: version: 11.15.1` and `install: false` to disable automatic dependency installation. |
| 4 | Explicit `pnpm install --frozen-lockfile` remains | FALSIFIED (Clean) | Both jobs execute explicit `pnpm install --frozen-lockfile` step as the sole installation authority. |
| 5 | `actions/setup-node` v7 remains Node runtime authority | FALSIFIED (Clean) | Both jobs retain `actions/setup-node@82076278...` using `node-version-file: '.nvmrc'`. `pnpm/setup` does not manage Node. |
| 6 | Node version contract remains unchanged | FALSIFIED (Clean) | Root and package engines remain pinned to Node 24 (`.nvmrc` = `24.18.0`). |
| 7 | PF-04 Draft/Ready/main/manual semantics remain unchanged | FALSIFIED (Clean) | `pull_request`, `push`, and `workflow_dispatch` conditions and stage sequencing remain identical. |
| 8 | Permissions remain least privilege | FALSIFIED (Clean) | Top-level permissions remain locked to `contents: read`. No write permissions granted. |
| 9 | Zero secret usage | FALSIFIED (Clean) | No secret references exist in any workflow, fixture, or configuration file. |
| 10 | Zero application/database/cloud changes | FALSIFIED (Clean) | No application source code, package configurations, or cloud resources were modified. |
| 11 | Evidence no longer claims retaining `pnpm/action-setup` was intentional | FALSIFIED (Clean) | All documentation accurately records the adoption of `pnpm/setup` v2.1.0 to eliminate GHSA-qrv3-253h-g69c. |
| 12 | No hosted result is fabricated | FALSIFIED (Clean) | All remote gates are explicitly marked pending human remote execution. |

---

## 3. Discovered Findings & Resolutions

### RR-001: Local `act` Skipped `ubuntu-24.04` Jobs by Default

- **Severity:** Medium (Developer Tooling)
- **Description:** When `ci.yml` was updated from `ubuntu-latest` to `ubuntu-24.04`, `act` emitted `Skipping unsupported platform -- Try running with -P ubuntu-24.04=...` because `act` only maps `ubuntu-latest` by default.
- **Disposition:** ACCEPTED — IN-SCOPE FIX
- **Resolution:** Added `-P ubuntu-24.04=catthehacker/ubuntu:act-24.04` to `ACT_ARGS` in `scripts/ci/run-act.sh`. Verified all `act:*` commands (`draft`, `pr`, `quick`, `full`) successfully resolve the container environment.

### RR-002: `pnpm/action-setup` v6.0.9 Bootstrap Path Vulnerable to GHSA-qrv3-253h-g69c

- **Severity:** Important (Supply-Chain Security)
- **Description:** `pnpm/action-setup` v6.0.9 embeds pnpm 11.7.0 in its bootstrap path, triggering High-severity advisory GHSA-qrv3-253h-g69c before switching to requested version 11.15.1.
- **Disposition:** ACCEPTED — IN-SCOPE FIX
- **Resolution:** Replaced `pnpm/action-setup` with `pnpm/setup@703c52620218391530e48b9e8870d5c0082e1b9b` (`v2.1.0`), configured with `version: 11.15.1` and `install: false`. Enforced in `scripts/repository/verify.sh` via Invariant 9.
