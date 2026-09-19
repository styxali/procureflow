#!/usr/bin/env bash
# ==============================================================================
# verify.sh
#
# Offline repository governance and quality baseline verifier for ProcureFlow.
# Covers PF-01 (Repository Governance), PF-02 (TypeScript/Jest Baseline),
# and PF-03 (NestJS Express API & Lifecycle Baseline).
#
# Invariants:
# - 100% Git-free (never executes git, gh, hub, or delegates Git authority).
# - Fail-closed on missing governance/tooling files, corrupted contracts, or violations.
# - Fast, lightweight, and offline.
# ==============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"

echo "================================================================="
echo "ProcureFlow Repository Governance & Baseline Verification"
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
# 1. Required Governance, Tooling, and Application Files
# ------------------------------------------------------------------------------
echo ""
echo "--> 1. Checking required governance, tooling, and application files..."
REQUIRED_FILES=(
  "CONTRIBUTING.md"
  ".github/CODEOWNERS"
  ".github/pull_request_template.md"
  ".github/rulesets/main.json"
  "docs/adr/0001-adopt-trunk-based-development.md"
  "docs/adr/0002-use-jest-with-swc.md"
  "docs/adr/0003-use-nestjs-with-express.md"
  "docs/guides/github-workflow.md"
  "docs/workflows/00-procureflow-engineering-game.md"
  "docs/workflows/PF-01-repository-governance.md"
  "docs/workflows/PF-02-typescript-quality-baseline.md"
  "docs/workflows/PF-03-first-nestjs-api.md"
  "scripts/github/apply-repository-governance.sh"
  "scripts/repository/verify.sh"
  "scripts/api/smoke-compiled.mjs"
  "tsconfig.base.json"
  "tsconfig.json"
  "tsconfig.build.json"
  "jest.base.cjs"
  "jest.config.cjs"
  "eslint.config.mjs"
  ".prettierrc.json"
  ".prettierignore"
  "packages/config/package.json"
  "packages/config/README.md"
  "packages/config/tsconfig.json"
  "packages/config/tsconfig.build.json"
  "packages/config/jest.config.cjs"
  "packages/config/src/index.ts"
  "packages/config/src/environment.ts"
  "packages/config/src/environment.spec.ts"
  "apps/api/package.json"
  "apps/api/README.md"
  "apps/api/tsconfig.json"
  "apps/api/tsconfig.build.json"
  "apps/api/jest.config.cjs"
  "apps/api/src/main.ts"
  "apps/api/src/app.module.ts"
  "apps/api/src/health/health.module.ts"
  "apps/api/src/health/health.controller.ts"
  "apps/api/test/health-live.e2e-spec.ts"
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
  "scripts/api/smoke-compiled.mjs"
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
SHELL_SCRIPTS=(
  "scripts/github/apply-repository-governance.sh"
  "scripts/repository/verify.sh"
)

for script in "${SHELL_SCRIPTS[@]}"; do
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
  "tsconfig.base.json"
  "tsconfig.json"
  "tsconfig.build.json"
  ".prettierrc.json"
  "packages/config/package.json"
  "packages/config/tsconfig.json"
  "packages/config/tsconfig.build.json"
  "apps/api/package.json"
  "apps/api/tsconfig.json"
  "apps/api/tsconfig.build.json"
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
# 5. Package, Workspace, and Tooling Invariants
# ------------------------------------------------------------------------------
echo ""
echo "--> 5. Checking package, workspace, and tooling invariants..."
python3 - "${REPO_ROOT}" << 'EOF' || FAILED=1
import sys, json, os, glob

repo_root = sys.argv[1]
pkg_path = os.path.join(repo_root, "package.json")
workspace_path = os.path.join(repo_root, "pnpm-workspace.yaml")

errors = []

# Verify root package.json
try:
    with open(pkg_path, "r", encoding="utf-8") as f:
        pkg = json.load(f)

    if pkg.get("private") is not True:
        errors.append("Root package.json must specify \"private\": true")

    pkg_mgr = pkg.get("packageManager", "")
    if not pkg_mgr.startswith("pnpm@"):
        errors.append(f'packageManager must start with \"pnpm@\", found: {pkg_mgr!r}')

    node_engine = pkg.get("engines", {}).get("node", "")
    if "24.18.0" not in node_engine and not (">=24" in node_engine or ">= 24" in node_engine):
        errors.append(f'Node engine does not cover pinned runtime 24.18.0: {node_engine!r}')

    # Check non-recursive scripts contract
    scripts = pkg.get("scripts", {})
    required_scripts = [
        "clean", "format", "format:check", "lint", "typecheck",
        "test", "test:coverage", "test:smoke:api", "build", "repo:check", "check"
    ]
    for req_s in required_scripts:
        if req_s not in scripts:
            errors.append(f'Root package.json missing required script: {req_s!r}')
        else:
            s_cmd = scripts[req_s]
            if "--recursive" in s_cmd or " -r " in s_cmd:
                errors.append(f'Root script {req_s!r} must be non-recursive, found recursive flag: {s_cmd!r}')

    # Check that check script includes smoke test
    check_script = scripts.get("check", "")
    if "test:smoke:api" not in check_script:
        errors.append("Root check script must include test:smoke:api")

    # Check exact pinning of devDependencies
    dev_deps = pkg.get("devDependencies", {})
    required_tooling = [
        "typescript", "@types/node", "jest", "@types/jest",
        "@swc/core", "@swc/jest", "eslint", "@eslint/js",
        "typescript-eslint", "eslint-plugin-jest", "eslint-config-prettier",
        "prettier", "globals"
    ]
    for tool in required_tooling:
        if tool not in dev_deps:
            errors.append(f'Root devDependencies missing required tool: {tool!r}')
        else:
            ver = dev_deps[tool]
            # Must not contain floating version selectors
            if any(ver.startswith(prefix) for prefix in ["^", "~", ">", "<", "=", "*", "v"]):
                errors.append(f'Root devDependency {tool!r} must be exact pinned without range prefix, found: {ver!r}')
            if any(flt in ver for flt in ["latest", "next", "beta", "alpha", "rc", "x", "*"]):
                errors.append(f'Root devDependency {tool!r} contains floating or prerelease tag: {ver!r}')

except Exception as e:
    errors.append(f"Failed to inspect root package.json: {e}")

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

# Verify workspace packages (@procureflow/*)
workspace_pkg_paths = glob.glob(os.path.join(repo_root, "packages/*/package.json")) + glob.glob(os.path.join(repo_root, "apps/*/package.json"))

for w_pkg_path in workspace_pkg_paths:
    rel_path = os.path.relpath(w_pkg_path, repo_root)
    try:
        with open(w_pkg_path, "r", encoding="utf-8") as f:
            w_pkg = json.load(f)

        pkg_name = w_pkg.get("name", "")
        if not pkg_name.startswith("@procureflow/"):
            errors.append(f'Workspace package {rel_path} name must start with \"@procureflow/\", found: {pkg_name!r}')

        if w_pkg.get("private") is not True:
            errors.append(f'Workspace package {rel_path} must specify \"private\": true')

        # Check internal dependency protocol
        for dep_type in ["dependencies", "devDependencies"]:
            for dep_name, dep_ver in w_pkg.get(dep_type, {}).items():
                if dep_name.startswith("@procureflow/"):
                    if not dep_ver.startswith("workspace:"):
                        errors.append(f'Workspace package {rel_path} internal dependency {dep_name!r} must use workspace protocol (e.g. "workspace:*"), found: {dep_ver!r}')

        # Check exact pinning of all package dependencies
        for dep_type in ["dependencies", "devDependencies"]:
            for dep_name, dep_ver in w_pkg.get(dep_type, {}).items():
                if not dep_ver.startswith("workspace:"):
                    if any(dep_ver.startswith(p) for p in ["^", "~", ">", "<", "=", "*"]):
                        errors.append(f'Workspace package {rel_path} dependency {dep_name!r} has range selector: {dep_ver!r}')

        # Node engine policy check
        w_node = w_pkg.get("engines", {}).get("node", "")
        if w_node and ("24.18.0" not in w_node and not (">=24" in w_node or ">= 24" in w_node)):
            errors.append(f'Workspace package {rel_path} engines.node does not cover pinned runtime 24.18.0: {w_node!r}')

    except Exception as e:
        errors.append(f"Failed to inspect workspace package {rel_path}: {e}")

# Verify @procureflow/config specific package contract
config_pkg_path = os.path.join(repo_root, "packages/config/package.json")
if os.path.exists(config_pkg_path):
    try:
        with open(config_pkg_path, "r", encoding="utf-8") as f:
            c_pkg = json.load(f)
        if c_pkg.get("name") != "@procureflow/config":
            errors.append(f'packages/config/package.json name must be \"@procureflow/config\", found: {c_pkg.get("name")!r}')
        if "exports" not in c_pkg or "." not in c_pkg["exports"]:
            errors.append("packages/config/package.json must declare \".\" export entrypoint")
        if not c_pkg.get("types"):
            errors.append("packages/config/package.json must declare \"types\" field")
    except Exception as e:
        errors.append(f"Failed to inspect packages/config/package.json: {e}")
else:
    errors.append("packages/config/package.json is missing")

# Verify @procureflow/api specific package contract
api_pkg_path = os.path.join(repo_root, "apps/api/package.json")
if os.path.exists(api_pkg_path):
    try:
        with open(api_pkg_path, "r", encoding="utf-8") as f:
            a_pkg = json.load(f)
        if a_pkg.get("name") != "@procureflow/api":
            errors.append(f'apps/api/package.json name must be \"@procureflow/api\", found: {a_pkg.get("name")!r}')
        api_scripts = a_pkg.get("scripts", {})
        required_api_scripts = ["clean", "format:check", "lint", "typecheck", "test", "test:coverage", "test:open-handles", "build"]
        for ras in required_api_scripts:
            if ras not in api_scripts:
                errors.append(f'apps/api/package.json missing required script: {ras!r}')
        api_deps = a_pkg.get("dependencies", {})
        for req_dep in ["@nestjs/common", "@nestjs/core", "@nestjs/platform-express", "reflect-metadata", "rxjs"]:
            if req_dep not in api_deps:
                errors.append(f'apps/api/package.json missing required runtime dependency: {req_dep!r}')
        api_dev_deps = a_pkg.get("devDependencies", {})
        for req_dev in ["@nestjs/testing", "supertest", "@types/supertest"]:
            if req_dev not in api_dev_deps:
                errors.append(f'apps/api/package.json missing required devDependency: {req_dev!r}')
    except Exception as e:
        errors.append(f"Failed to inspect apps/api/package.json: {e}")
else:
    errors.append("apps/api/package.json is missing")

if errors:
    for err in errors:
        print(f"[FAIL] {err}", file=sys.stderr)
    sys.exit(1)
else:
    print("[PASS] Package, workspace, and tooling invariants satisfied.")
EOF

# ------------------------------------------------------------------------------
# 6. Governance and Architecture Text Contracts
# ------------------------------------------------------------------------------
echo ""
echo "--> 6. Checking governance and architecture text contracts..."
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
adr1_path = os.path.join(repo_root, "docs/adr/0001-adopt-trunk-based-development.md")
if os.path.exists(adr1_path):
    with open(adr1_path, "r", encoding="utf-8") as f:
        content = f.read()
        if "Status: Accepted" not in content and "* **Status:** Accepted" not in content:
            errors.append("ADR-0001 status is not Accepted")
else:
    errors.append("docs/adr/0001-adopt-trunk-based-development.md is missing")

# 3. ADR-0002 status is Accepted
adr2_path = os.path.join(repo_root, "docs/adr/0002-use-jest-with-swc.md")
if os.path.exists(adr2_path):
    with open(adr2_path, "r", encoding="utf-8") as f:
        content = f.read()
        if "Status: Accepted" not in content and "* **Status:** Accepted" not in content:
            errors.append("ADR-0002 status is not Accepted")
        if "Jest 30" not in content:
            errors.append("ADR-0002 must record Jest 30")
        if "@swc/jest" not in content:
            errors.append("ADR-0002 must record @swc/jest")
        if "coverageProvider" not in content and "V8" not in content:
            errors.append("ADR-0002 must record V8 coverage")
else:
    errors.append("docs/adr/0002-use-jest-with-swc.md is missing")

# 4. ADR-0003 status is Accepted
adr3_path = os.path.join(repo_root, "docs/adr/0003-use-nestjs-with-express.md")
if os.path.exists(adr3_path):
    with open(adr3_path, "r", encoding="utf-8") as f:
        content = f.read()
        if "Status: Accepted" not in content and "* **Status:** Accepted" not in content:
            errors.append("ADR-0003 status is not Accepted")
        if "NestJS" not in content:
            errors.append("ADR-0003 must record NestJS")
        if "Express" not in content:
            errors.append("ADR-0003 must record Express")
        if "liveness" not in content.lower():
            errors.append("ADR-0003 must record liveness")
else:
    errors.append("docs/adr/0003-use-nestjs-with-express.md is missing")

# 5. CONTRIBUTING.md reserves Git/GitHub authority for the human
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

# 6. PR template contains required sections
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
    print("[PASS] Governance and architecture text contracts satisfied.")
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
  echo "[FAIL] Repository verification failed. Fix violations above." >&2
  echo "=================================================================" >&2
  exit 1
else
  echo "================================================================="
  echo "[PASS] All repository governance, tooling, and application verification checks passed."
  echo "================================================================="
  exit 0
fi
