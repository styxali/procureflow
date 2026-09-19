#!/usr/bin/env bash
# ==============================================================================
# run-act.sh
#
# Local GitHub Actions simulation wrapper using 'act'.
# Supports event simulation for:
# - list (workflow DAG inspection)
# - draft (pull_request with draft=true)
# - pr (pull_request with draft=false / ready for review)
# - quick (workflow_dispatch with mode=quick)
# - full (workflow_dispatch with mode=full)
#
# Invariants:
# - Offline / local simulation feedback only (not authoritative remote proof).
# - Zero Git / GitHub mutation.
# ==============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
WORKFLOW_FILE="${REPO_ROOT}/.github/workflows/ci.yml"
FIXTURES_DIR="${SCRIPT_DIR}/fixtures"

if ! command -v act >/dev/null 2>&1; then
  echo "[FAIL] 'act' CLI is not installed or not found in PATH." >&2
  exit 1
fi

MODE="${1:-list}"

# Determine platform mapping and architecture flag
ACT_ARGS=("-W" "${WORKFLOW_FILE}" "-P" "ubuntu-24.04=catthehacker/ubuntu:act-24.04")
if [ "$(uname -s)" = "Darwin" ] && [ "$(uname -m)" = "arm64" ]; then
  ACT_ARGS+=("--container-architecture" "linux/amd64")
fi

case "${MODE}" in
  list)
    act --list "${ACT_ARGS[@]}"
    ;;
  draft)
    echo "==> Simulating Draft PR event with act..."
    act pull_request -e "${FIXTURES_DIR}/event-pr-draft.json" "${ACT_ARGS[@]}" -n
    ;;
  pr|ready)
    echo "==> Simulating Ready PR event with act..."
    act pull_request -e "${FIXTURES_DIR}/event-pr-ready.json" "${ACT_ARGS[@]}" -n
    ;;
  quick)
    echo "==> Simulating manual workflow_dispatch (mode=quick) with act..."
    act workflow_dispatch -e "${FIXTURES_DIR}/event-dispatch-quick.json" "${ACT_ARGS[@]}" -n
    ;;
  full)
    echo "==> Simulating manual workflow_dispatch (mode=full) with act..."
    act workflow_dispatch -e "${FIXTURES_DIR}/event-dispatch-full.json" "${ACT_ARGS[@]}" -n
    ;;
  *)
    echo "Usage: $0 {list|draft|pr|quick|full}" >&2
    exit 1
    ;;
esac
