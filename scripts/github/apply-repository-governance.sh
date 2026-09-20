#!/usr/bin/env bash
# ==============================================================================
# apply-repository-governance.sh
#
# Applies supported repository governance settings to ProcureFlow on GitHub.
#
# Governed by:
# - docs/workflows/00-procureflow-engineering-game.md
# - docs/workflows/PF-01-repository-governance.md
# - docs/adr/0001-adopt-trunk-based-development.md
#
# Invariants:
# - Executed by the repository maintainer (@styxali) using GitHub CLI (`gh`).
# - Idempotent and fail-fast.
# - NEVER alters repository visibility.
# - NEVER interacts with external cloud or runner infrastructure.
# - NEVER touches workflow files.
# - Handles GitHub ruleset limitations gracefully with a clear POLICY-ONLY notice.
# ==============================================================================

set -euo pipefail

REPO="${REPO:-styxali/procureflow}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
RULESET_FILE="${REPO_ROOT}/.github/rulesets/main.json"

echo "================================================================="
echo "ProcureFlow Repository Governance Application"
echo "Target repository: ${REPO}"
echo "================================================================="

# Pre-flight: verify required tools and authentication
if ! command -v gh >/dev/null 2>&1; then
  echo "Error: gh (GitHub CLI) is required but not installed." >&2
  exit 1
fi

if ! gh auth status >/dev/null 2>&1; then
  echo "Error: GitHub CLI is not authenticated. Run 'gh auth login' first." >&2
  exit 1
fi

# Step 1: Display current repository settings before applying changes
echo ""
echo "--> 1. Querying current repository settings for ${REPO}..."
gh repo view "${REPO}" --json nameWithOwner,visibility,squashMergeAllowed,mergeCommitAllowed,rebaseMergeAllowed,deleteBranchOnMerge

# Step 2: Apply supported repository governance settings
echo ""
echo "--> 2. Applying supported repository settings to ${REPO}..."
echo "       - Enable squash merge"
echo "       - Disable merge commits"
echo "       - Disable rebase merge"
echo "       - Delete head branches on merge"

gh repo edit "${REPO}" \
  --enable-squash-merge \
  --enable-merge-commit=false \
  --enable-rebase-merge=false \
  --delete-branch-on-merge

# Step 3: Verify and display updated repository settings
echo ""
echo "--> 3. Verifying updated repository settings for ${REPO}..."
gh repo view "${REPO}" --json nameWithOwner,visibility,squashMergeAllowed,mergeCommitAllowed,rebaseMergeAllowed,deleteBranchOnMerge

# Step 4: Validate local ruleset definition
echo ""
echo "--> 4. Validating local ruleset definition (${RULESET_FILE})..."
if [ ! -f "${RULESET_FILE}" ]; then
  echo "Error: Ruleset file not found at ${RULESET_FILE}" >&2
  exit 1
fi

if ! command -v python3 >/dev/null 2>&1; then
  echo "Error: python3 is required for ruleset JSON validation but not found in PATH." >&2
  exit 1
fi

python3 -m json.tool "${RULESET_FILE}" >/dev/null
echo "       Ruleset JSON syntax is valid."

# Step 5: Inspect GitHub ruleset availability
echo ""
echo "--> 5. Checking ruleset availability on GitHub for ${REPO}..."
RULESET_OUTPUT=""
if RULESET_OUTPUT="$(gh api "repos/${REPO}/rulesets" 2>&1)"; then
  RULESET_STATUS=0
else
  RULESET_STATUS=$?
fi

if [ "${RULESET_STATUS}" -ne 0 ]; then
  # Verify if failure specifically matches the known GitHub plan/repository limitation.
  # Generic 403, permission, authentication, or network errors must fail closed.
  if echo "${RULESET_OUTPUT}" | grep -Eqi "(upgrade to github|make (this|the) repository public to enable this feature)"; then
    echo ""
    echo "================================================================="
    echo "[NOTICE] POLICY-ONLY MODE: GitHub Ruleset enforcement is unavailable."
    echo "The repository is currently private under an account tier that does"
    echo "not support branch ruleset enforcement (HTTP 403 / upgrade required)."
    echo ""
    echo "Observed GitHub response:"
    echo "${RULESET_OUTPUT}"
    echo ""
    echo "Desired ruleset remains versioned in source control:"
    echo "  .github/rulesets/main.json"
    echo ""
    echo "Enforcement is deferred until GitHub supports rulesets for this repo."
    echo "Supported repository settings above were successfully applied."
    echo "================================================================="
  else
    echo "Error: Failed to inspect rulesets on GitHub for ${REPO} (exit code ${RULESET_STATUS}):" >&2
    echo "${RULESET_OUTPUT}" >&2
    exit "${RULESET_STATUS}"
  fi
else
  echo "       REST rulesets endpoint responded successfully for ${REPO}."
  echo "       Response payload:"
  echo "${RULESET_OUTPUT}"
  echo "       Note: Ruleset API mutation is deferred; main.json remains only the desired source-controlled policy definition until explicitly applied."
fi

echo ""
echo "Repository governance application complete."
