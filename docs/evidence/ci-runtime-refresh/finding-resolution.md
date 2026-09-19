# Finding Resolution — CI Runtime Refresh

This document tracks all findings identified during the CI runtime refresh review and their resolutions.

---

## Finding Summary

| Finding ID | Title | Severity | Disposition | Resolution Summary |
|---|---|---|---|---|
| **RR-001** | Local `act` Platform Mapping Missing for `ubuntu-24.04` | Medium | ACCEPTED | Configured `-P ubuntu-24.04=catthehacker/ubuntu:act-24.04` in `scripts/ci/run-act.sh` |
| **RR-002** | `pnpm/action-setup` v6.0.9 Bootstrap Path Vulnerable to GHSA-qrv3-253h-g69c | Important | ACCEPTED | Replaced `pnpm/action-setup` with `pnpm/setup@703c52620218391530e48b9e8870d5c0082e1b9b` (`v2.1.0`), configured with `version: 11.15.1` and `install: false` |

---

## Detailed Resolutions

### RR-001: Local `act` Platform Mapping Missing for `ubuntu-24.04`

- **Problem:** When changing `runs-on: ubuntu-latest` to `runs-on: ubuntu-24.04`, `nektos/act` did not automatically map the new label to a Docker container image during local simulation, outputting:
  ```text
  *DRYRUN* [CI/Quick Validation] 🚧  Skipping unsupported platform -- Try running with `-P ubuntu-24.04=...`
  ```
- **Root Cause:** Unlike `ubuntu-latest`, which has a built-in default mapping in `act`, specific Ubuntu version tags require explicit platform mapping via the `-P` parameter.
- **Remediation:** Updated `scripts/ci/run-act.sh` to include `"-P" "ubuntu-24.04=catthehacker/ubuntu:act-24.04"` in `ACT_ARGS`.
- **Verification:** Re-executed `pnpm act:pr`, `pnpm act:quick`, and `pnpm act:full`. All jobs properly scheduled, downloaded action pins, and completed simulated dry runs with exit code 0.

---

### RR-002: `pnpm/action-setup` v6.0.9 Bootstrap Path Vulnerable to GHSA-qrv3-253h-g69c

- **Problem:** `pnpm/action-setup` v6.0.9 embeds pnpm 11.7.0 in its bootstrap path, triggering High-severity advisory GHSA-qrv3-253h-g69c during CI runs before switching to the consumer's requested pnpm version. This conflicts directly with the goals of the CI runtime and supply-chain refresh.
- **Root Cause:** `pnpm/action-setup` is superseded by `pnpm/setup` for pnpm v11+. The legacy action's bootstrap bundle includes an affected pnpm version within the vulnerable range.
- **Remediation:**
  1. Replaced `pnpm/action-setup` with `pnpm/setup@703c52620218391530e48b9e8870d5c0082e1b9b` (`v2.1.0`) in `.github/workflows/ci.yml`.
  2. Configured `pnpm/setup` with `version: 11.15.1` and `install: false` so dependency installation is not automatically triggered.
  3. Preserved explicit `pnpm install --frozen-lockfile` as the repository's installation authority.
  4. Preserved `actions/setup-node` v7 as the Node.js runtime authority.
  5. Updated `scripts/repository/verify.sh` (Invariant 9) to enforce `pnpm/setup@703c52620218391530e48b9e8870d5c0082e1b9b` and reject any reference to `pnpm/action-setup`.
- **Verification:**
  - Negative probe: moving tag `pnpm/setup@v2` rejected fail-closed with exit code 1.
  - Verifier check: full commit SHA passes clean with exit code 0.
  - Local `act` runs: successfully cloned and ran `pnpm/setup` ref `703c52620218391530e48b9e8870d5c0082e1b9b`.
