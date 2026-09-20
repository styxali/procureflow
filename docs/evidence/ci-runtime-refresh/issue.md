# Issue #11: Refresh GitHub Actions runtime dependencies

## Problem
PF-04 CI passes, but GitHub reports that the pinned checkout and setup-node actions target the deprecated Node.js 20 action runtime. The workflow also uses the mutable `ubuntu-latest` runner label. Furthermore, upstream analysis identified that `pnpm/action-setup` v6.0.9 embeds pnpm 11.7.0 in its bootstrap path, triggering High-severity advisory GHSA-qrv3-253h-g69c.

## Outcome
Refresh CI action dependencies to Node.js 24-compatible releases, migrate from legacy `pnpm/action-setup` to `pnpm/setup` v2.1.0 to eliminate the bootstrap advisory, and pin the runner image to `ubuntu-24.04`, while strictly preserving PF-04 behavior and immutable supply-chain pinning.

## Acceptance criteria
- [x] `actions/checkout` upgraded to current v7 release and pinned by full 40-hex SHA (`3d3c42e5aac5ba805825da76410c181273ba90b1` / `v7.0.1`).
- [x] `actions/setup-node` upgraded to current v7 release and pinned by full 40-hex SHA (`820762786026740c76f36085b0efc47a31fe5020` / `v7.0.0`).
- [x] `pnpm/setup` adopted as successor action for pnpm 11+ and pinned by full 40-hex SHA (`703c52620218391530e48b9e8870d5c0082e1b9b` / `v2.1.0`) with `version: 11.15.1` and `install: false`.
- [x] Zero active references to `pnpm/action-setup` in `.github/workflows/ci.yml`.
- [x] Explicit `pnpm install --frozen-lockfile` remains authoritative dependency installation step.
- [x] CI runner pinned to `ubuntu-24.04` instead of `ubuntu-latest`.
- [x] Existing Draft, Ready, main, manual quick, and manual full semantics remain unchanged.
- [x] Repository verifier rejects moving action tags and enforces `pnpm/setup` SHA.
- [x] Local act proof passes with platform mapping for `ubuntu-24.04`.
- [ ] Hosted Ready PR Quick passes and Deep is skipped (pending hosted CI execution).
- [ ] Hosted main Quick and Deep pass (pending hosted CI execution).
- [ ] Node.js 20 action-runtime warnings are absent from the refreshed hosted runs (pending hosted CI verification).

## Non-goals
- No application changes.
- No package dependency upgrades.
- No database work.
- No self-hosted runner work.
- No Azure work.

## Authority
Maintainer owns Git and GitHub. Automated scripts must not execute git, gh, hub, or modify .git.
