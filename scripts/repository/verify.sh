#!/usr/bin/env bash
# ==============================================================================
# verify.sh
#
# Offline repository governance verifier for ProcureFlow PF-01.
#
# Invariants:
# - 100% Git-free (never executes git, gh, hub, or delegates Git authority).
# - Fail-closed on missing governance files, corrupted contracts, or violations.
# - Fast, lightweight, and offline.
# ==============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"

echo "================================================================="
echo "ProcureFlow Repository Governance Verification (PF-01)"
echo "Target Root: ${REPO_ROOT}"
echo "================================================================="

FAILED=0

fail() {
  echo "[FAIL] $1" >&2
  FAILED=1
}

pass() {
  echo "[PASS] $1"
}

# ------------------------------------------------------------------------------
# 1. Required Governance Files
# ------------------------------------------------------------------------------
echo ""
echo "--> 1. Checking required PF-01 governance files..."
REQUIRED_FILES=(
  "CONTRIBUTING.md"
  ".github/CODEOWNERS"
  ".github/pull_request_template.md"
  ".github/rulesets/main.json"
  "docs/adr/0001-adopt-trunk-based-development.md"
  "docs/guides/github-workflow.md"
  "docs/workflows/00-procureflow-engineering-game.md"
  "docs/workflows/PF-01-repository-governance.md"
  "scripts/github/apply-repository-governance.sh"
  "scripts/repository/verify.sh"
)

for file in "${REQUIRED_FILES[@]}"; do
  if [ -f "${REPO_ROOT}/${file}" ]; then
    pass "Required file exists: ${file}"
  else
    fail "Missing required file: ${file}"
  fi
done

# ------------------------------------------------------------------------------
# 2. Executable Permissions
# ------------------------------------------------------------------------------
echo ""
echo "--> 2. Verifying executable permissions on scripts..."
EXECUTABLE_SCRIPTS=(
  "scripts/github/apply-repository-governance.sh"
  "scripts/repository/verify.sh"
)

for script in "${EXECUTABLE_SCRIPTS[@]}"; do
  if [ -x "${REPO_ROOT}/${script}" ]; then
    pass "Script is executable (+x): ${script}"
  else
    fail "Script lacks executable permission (+x): ${script}"
  fi
done

# ------------------------------------------------------------------------------
# 3. Shell Syntax Validation (bash -n)
# ------------------------------------------------------------------------------
echo ""
echo "--> 3. Checking shell syntax with bash -n..."
for script in "${EXECUTABLE_SCRIPTS[@]}"; do
  if [ -f "${REPO_ROOT}/${script}" ]; then
    if bash -n "${REPO_ROOT}/${script}"; then
      pass "Shell syntax clean: ${script}"
    else
      fail "Shell syntax error in: ${script}"
    fi
  fi
done

# ------------------------------------------------------------------------------
# 4. JSON Validation
# ------------------------------------------------------------------------------
echo ""
echo "--> 4. Parsing and validating JSON files..."
JSON_FILES=(
  "package.json"
  ".github/rulesets/main.json"
)

if ! command -v python3 >/dev/null 2>&1; then
  fail "python3 is required for JSON validation and invariant checks but was not found in PATH."
else
  for jfile in "${JSON_FILES[@]}"; do
    if [ -f "${REPO_ROOT}/${jfile}" ]; then
      if python3 -m json.tool "${REPO_ROOT}/${jfile}" >/dev/null 2>&1; then
        pass "JSON syntax valid: ${jfile}"
      else
        fail "Corrupt JSON in: ${jfile}"
      fi
    fi
  done
fi

# ------------------------------------------------------------------------------
# 5. Package and Workspace Invariants
# ------------------------------------------------------------------------------
echo ""
echo "--> 5. Checking package and workspace invariants..."
python3 - "${REPO_ROOT}" << 'EOF' || FAILED=1
import sys, json, os

repo_root = sys.argv[1]
pkg_path = os.path.join(repo_root, "package.json")
workspace_path = os.path.join(repo_root, "pnpm-workspace.yaml")

errors = []

# Verify package.json
try:
    with open(pkg_path, "r", encoding="utf-8") as f:
        pkg = json.load(f)

    if pkg.get("private") is not True:
        errors.append("package.json must specify \"private\": true")

    pkg_mgr = pkg.get("packageManager", "")
    if not pkg_mgr.startswith("pnpm@"):
        errors.append(f'packageManager must start with \"pnpm@\", found: {pkg_mgr!r}')

    node_engine = pkg.get("engines", {}).get("node", "")
    if "24.18.0" not in node_engine and not (">=24" in node_engine or ">= 24" in node_engine):
        errors.append(f'Node engine does not cover pinned runtime 24.18.0: {node_engine!r}')

except Exception as e:
    errors.append(f"Failed to inspect package.json: {e}")

# Verify pnpm-workspace.yaml
try:
    with open(workspace_path, "r", encoding="utf-8") as f:
        ws_content = f.read()

    if "apps/*" not in ws_content:
        errors.append("pnpm-workspace.yaml must include apps/*")
    if "packages/*" not in ws_content:
        errors.append("pnpm-workspace.yaml must include packages/*")
except Exception as e:
    errors.append(f"Failed to inspect pnpm-workspace.yaml: {e}")

if errors:
    for err in errors:
        print(f"[FAIL] {err}", file=sys.stderr)
    sys.exit(1)
else:
    print("[PASS] package.json and pnpm-workspace.yaml invariants satisfied.")
EOF

# ------------------------------------------------------------------------------
# 6. Governance Text Contracts
# ------------------------------------------------------------------------------
echo ""
echo "--> 6. Checking governance text contracts..."
python3 - "${REPO_ROOT}" << 'EOF' || FAILED=1
import sys, os

repo_root = sys.argv[1]
errors = []

# 1. CODEOWNERS contains @styxali
co_path = os.path.join(repo_root, ".github/CODEOWNERS")
if os.path.exists(co_path):
    with open(co_path, "r", encoding="utf-8") as f:
        if "@styxali" not in f.read():
            errors.append(".github/CODEOWNERS does not contain @styxali")
else:
    errors.append(".github/CODEOWNERS is missing")

# 2. ADR-0001 status is Accepted
adr_path = os.path.join(repo_root, "docs/adr/0001-adopt-trunk-based-development.md")
if os.path.exists(adr_path):
    with open(adr_path, "r", encoding="utf-8") as f:
        content = f.read()
        if "Status: Accepted" not in content and "* **Status:** Accepted" not in content:
            errors.append("ADR-0001 status is not Accepted")
else:
    errors.append("docs/adr/0001-adopt-trunk-based-development.md is missing")

# 3. CONTRIBUTING.md reserves Git/GitHub authority for the human
contrib_path = os.path.join(repo_root, "CONTRIBUTING.md")
if os.path.exists(contrib_path):
    with open(contrib_path, "r", encoding="utf-8") as f:
        content = f.read()
        if "@styxali" not in content or "git" not in content.lower():
            errors.append("CONTRIBUTING.md does not establish human Git authority")
        if "exclusively executes" not in content.lower() and "sole authority" not in content.lower():
            errors.append("CONTRIBUTING.md does not reserve Git/GitHub execution for the human owner")
else:
    errors.append("CONTRIBUTING.md is missing")

# 4. PR template contains required sections
pr_path = os.path.join(repo_root, ".github/pull_request_template.md")
if os.path.exists(pr_path):
    with open(pr_path, "r", encoding="utf-8") as f:
        content = f.read()
        if "authority and invariants" not in content.lower():
            errors.append(".github/pull_request_template.md missing Authority and Invariants section")
        if "ai-assisted engineering record" not in content.lower():
            errors.append(".github/pull_request_template.md missing AI-Assisted Engineering Record section")
else:
    errors.append(".github/pull_request_template.md is missing")

if errors:
    for err in errors:
        print(f"[FAIL] {err}", file=sys.stderr)
    sys.exit(1)
else:
    print("[PASS] Governance text contracts satisfied.")
EOF

# ------------------------------------------------------------------------------
# 7. Filesystem Suspicious-File Scan (Offline / Non-Git)
# ------------------------------------------------------------------------------
echo ""
echo "--> 7. Performing filesystem-level suspicious-file scan..."
python3 - "${REPO_ROOT}" << 'EOF' || FAILED=1
import sys, os

repo_root = sys.argv[1]

excluded_dirs = {
    ".git",
    "node_modules",
    "dist",
    "build",
    ".next",
    "out",
    ".cache",
    "tmp",
    "coverage",
    "test-results",
    "playwright-report",
    ".nyc_output",
    ".localstack"
}

suspicious_found = []

for root, dirs, files in os.walk(repo_root):
    dirs[:] = [d for d in dirs if d not in excluded_dirs and not d.startswith(".pnpm-store")]

    for filename in files:
        if filename == ".env":
            suspicious_found.append(os.path.join(root, filename))
        elif filename.startswith(".env.") and filename != ".env.example":
            suspicious_found.append(os.path.join(root, filename))
        elif any(filename.endswith(ext) for ext in [".pem", ".key", ".p12", ".pfx"]):
            suspicious_found.append(os.path.join(root, filename))

if suspicious_found:
    print(f"[FAIL] Suspicious secret/credential files found ({len(suspicious_found)}):", file=sys.stderr)
    for f in suspicious_found:
        rel = os.path.relpath(f, repo_root)
        print(f"       - {rel}", file=sys.stderr)
    sys.exit(1)
else:
    print("[PASS] Suspicious-file scan clean (no accidental .env or secret key files).")
EOF

# ------------------------------------------------------------------------------
# 8. Final Decision
# ------------------------------------------------------------------------------
echo ""
if [ "${FAILED}" -ne 0 ]; then
  echo "=================================================================" >&2
  echo "[FAIL] Repository governance verification failed. Fix violations above." >&2
  echo "=================================================================" >&2
  exit 1
else
  echo "================================================================="
  echo "[PASS] All repository governance verification checks passed."
  echo "================================================================="
  exit 0
fi
