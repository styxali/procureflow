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
  ".github/workflows/ci.yml"
  "docs/adr/0004-use-staged-github-actions-ci.md"
  "docs/guides/continuous-integration.md"
  "docs/workflows/PF-04-staged-github-actions-ci.md"
  "scripts/ci/run-act.sh"
  "scripts/ci/fixtures/event-pr-draft.json"
  "scripts/ci/fixtures/event-pr-ready.json"
  "scripts/ci/fixtures/event-dispatch-quick.json"
  "scripts/ci/fixtures/event-dispatch-full.json"
  "docker-compose.yml"
  "infra/postgres/postgresql.conf"
  "infra/postgres/pg_hba.conf"
  "infra/postgres/init/01-init-roles-and-db.sh"
  "infra/pgbouncer/pgbouncer.ini"
  "infra/pgbouncer/userlist.txt.template"
  "packages/database/package.json"
  "packages/database/README.md"
  "packages/database/tsconfig.json"
  "packages/database/tsconfig.build.json"
  "packages/database/jest.config.cjs"
  "packages/database/prisma/schema.prisma"
  "packages/database/prisma.config.ts"
  "packages/database/src/index.ts"
  "packages/database/src/config.ts"
  "packages/database/src/budget.ts"
  "packages/database/src/client.ts"
  "packages/database/src/direct.ts"
  "scripts/database/db-diagnostics.mjs"
  "scripts/database/generate-pgbouncer-auth.mjs"
  "docs/adr/0005-establish-postgresql-18-foundation.md"
  "docs/guides/database-development.md"
  "docs/guides/postgresql-operations-baseline.md"
  "docs/workflows/PF-05-postgresql-18-foundation.md"
  "apps/api/src/database/database.module.ts"
  "apps/api/src/database/database.service.ts"
  "apps/api/src/database/database.config.ts"
  "apps/api/src/database/database.tokens.ts"
  "apps/api/src/health/database.health.ts"
  "apps/api/test/database-readiness.e2e-spec.ts"
  "docs/adr/0006-integrate-postgresql-into-api-readiness.md"
  "docs/guides/health-endpoints.md"
  "docs/runbooks/database-readiness.md"
  "docs/workflows/PF-06-database-readiness.md"
  "apps/api/src/configure-application.ts"
  "apps/api/src/configure-application.spec.ts"
  "apps/api/src/database/database.module.spec.ts"
  "apps/api/src/organizations/organizations.module.ts"
  "apps/api/src/organizations/domain/organization.entity.ts"
  "apps/api/src/organizations/domain/organization.entity.spec.ts"
  "apps/api/src/organizations/domain/organization-slug-conflict.error.ts"
  "apps/api/src/organizations/application/organization.repository.ts"
  "apps/api/src/organizations/application/create-organization.service.ts"
  "apps/api/src/organizations/application/create-organization.service.spec.ts"
  "apps/api/src/organizations/infrastructure/prisma-organization.repository.ts"
  "apps/api/src/organizations/infrastructure/prisma-organization.repository.spec.ts"
  "apps/api/src/organizations/presentation/create-organization.dto.ts"
  "apps/api/src/organizations/presentation/create-organization.dto.spec.ts"
  "apps/api/src/organizations/presentation/organization-response.dto.ts"
  "apps/api/src/organizations/presentation/organizations.controller.ts"
  "apps/api/src/organizations/presentation/organizations.controller.spec.ts"
  "apps/api/test/create-organization.e2e-spec.ts"
  "docs/adr/0007-organization-creation-vertical-slice.md"
  "docs/guides/organizations-api.md"
  "docs/workflows/PF-07-first-business-vertical-slice.md"
  "docs/evidence/PF-07/red.md"
  "docs/evidence/PF-07/implementation-notes.md"
  "docs/evidence/PF-07/test-results.md"
  "docs/evidence/PF-07/concurrency-proof.md"
  "docs/evidence/PF-07/review-findings.md"
  "docs/evidence/PF-07/finding-resolution.md"
  "docs/evidence/PF-07/limitations.md"
  "packages/database/src/tenant.ts"
  "packages/database/src/tenant.spec.ts"
  "packages/database/test/supplier-rls.e2e-spec.ts"
  "packages/database/prisma/migrations/20260920000000_add_suppliers_rls/migration.sql"
  "docs/adr/0008-enforce-tenant-isolation-with-postgresql-rls.md"
  "docs/guides/tenant-database-context.md"
  "docs/runbooks/tenant-isolation-failure.md"
  "docs/evidence/PF-08/before.md"
  "docs/evidence/PF-08/issue.md"
  "docs/evidence/PF-08/red.md"
  "docs/evidence/PF-08/implementation-notes.md"
  "docs/evidence/PF-08/migration-review.md"
  "docs/evidence/PF-08/role-proof.md"
  "docs/evidence/PF-08/rls-proof.md"
  "docs/evidence/PF-08/pool-leakage-proof.md"
  "docs/evidence/PF-08/concurrency-proof.md"
  "docs/evidence/PF-08/test-results.md"
  "docs/evidence/PF-08/review-findings.md"
  "docs/evidence/PF-08/finding-resolution.md"
  "docs/evidence/PF-08/limitations.md"
  "packages/database/src/auth-transaction.ts"
  "packages/database/src/auth-transaction.spec.ts"
  "packages/database/prisma/migrations/20260921000000_add_users_memberships/migration.sql"
  "apps/api/src/auth/auth.config.ts"
  "apps/api/src/auth/authenticated-principal.ts"
  "apps/api/src/auth/jwt.strategy.ts"
  "apps/api/src/auth/jwt-auth.guard.ts"
  "apps/api/src/auth/current-principal.decorator.ts"
  "apps/api/src/auth/auth.module.ts"
  "apps/api/src/tenancy/tenant-access.service.ts"
  "apps/api/src/tenancy/tenancy.module.ts"
  "apps/api/test/oidc-authentication.e2e-spec.ts"
  "infra/keycloak/realm-procureflow.json"
  "docs/adr/0009-use-oidc-identities-and-internal-memberships.md"
  "docs/guides/local-oidc-authentication.md"
  "docs/runbooks/oidc-authentication-failure.md"
  "docs/evidence/PF-09/before.md"
  "docs/evidence/PF-09/issue.md"
  "docs/evidence/PF-09/red.md"
  "docs/evidence/PF-09/implementation-notes.md"
  "docs/evidence/PF-09/migration-review.md"
  "docs/evidence/PF-09/oidc-proof.md"
  "docs/evidence/PF-09/identity-proof.md"
  "docs/evidence/PF-09/membership-proof.md"
  "docs/evidence/PF-09/atomicity-proof.md"
  "docs/evidence/PF-09/tenant-resolution-proof.md"
  "docs/evidence/PF-09/pool-context-proof.md"
  "docs/evidence/PF-09/test-results.md"
  "docs/evidence/PF-09/review-findings.md"
  "docs/evidence/PF-09/finding-resolution.md"
  "docs/evidence/PF-09/limitations.md"
  "packages/database/prisma/migrations/20260922000000_rename_supplier_unique_index/migration.sql"
  "apps/api/src/suppliers/suppliers.module.ts"
  "apps/api/src/suppliers/domain/supplier.entity.ts"
  "apps/api/src/suppliers/domain/supplier.entity.spec.ts"
  "apps/api/src/suppliers/domain/supplier-code-conflict.error.ts"
  "apps/api/src/suppliers/domain/invalid-supplier-cursor.error.ts"
  "apps/api/src/suppliers/domain/organization-access-denied.error.ts"
  "apps/api/src/suppliers/infrastructure/supplier-cursor.codec.ts"
  "apps/api/src/suppliers/infrastructure/supplier-cursor.codec.spec.ts"
  "apps/api/src/suppliers/infrastructure/prisma-supplier.repository.ts"
  "apps/api/src/suppliers/infrastructure/prisma-supplier.repository.spec.ts"
  "apps/api/src/suppliers/application/supplier.repository.ts"
  "apps/api/src/suppliers/application/create-supplier.service.ts"
  "apps/api/src/suppliers/application/create-supplier.service.spec.ts"
  "apps/api/src/suppliers/application/list-suppliers.service.ts"
  "apps/api/src/suppliers/application/list-suppliers.service.spec.ts"
  "apps/api/src/suppliers/presentation/create-supplier.dto.ts"
  "apps/api/src/suppliers/presentation/create-supplier.dto.spec.ts"
  "apps/api/src/suppliers/presentation/list-suppliers-query.dto.ts"
  "apps/api/src/suppliers/presentation/list-suppliers-query.dto.spec.ts"
  "apps/api/src/suppliers/presentation/supplier-response.dto.ts"
  "apps/api/src/suppliers/presentation/suppliers.controller.ts"
  "apps/api/src/suppliers/presentation/suppliers.controller.spec.ts"
  "apps/api/test/suppliers.e2e-spec.ts"
  "docs/adr/0010-resolve-tenant-access-before-supplier-persistence.md"
  "docs/guides/suppliers-api.md"
  "docs/evidence/PF-10/before.md"
  "docs/evidence/PF-10/issue.md"
  "docs/evidence/PF-10/red.md"
  "docs/evidence/PF-10/implementation-notes.md"
  "docs/evidence/PF-10/migration-review.md"
  "docs/evidence/PF-10/authorization-proof.md"
  "docs/evidence/PF-10/rls-proof.md"
  "docs/evidence/PF-10/pagination-proof.md"
  "docs/evidence/PF-10/conflict-proof.md"
  "docs/evidence/PF-10/oidc-integration-proof.md"
  "docs/evidence/PF-10/compiled-smoke-proof.md"
  "docs/evidence/PF-10/test-results.md"
  "docs/evidence/PF-10/review-findings.md"
  "docs/evidence/PF-10/finding-resolution.md"
  "docs/evidence/PF-10/limitations.md"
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
  "scripts/ci/run-act.sh"
  "infra/postgres/init/01-init-roles-and-db.sh"
  "scripts/database/db-diagnostics.mjs"
  "scripts/database/generate-pgbouncer-auth.mjs"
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
  "scripts/ci/run-act.sh"
  "infra/postgres/init/01-init-roles-and-db.sh"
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
  "packages/database/package.json"
  "packages/database/tsconfig.json"
  "packages/database/tsconfig.build.json"
  "scripts/ci/fixtures/event-pr-draft.json"
  "scripts/ci/fixtures/event-pr-ready.json"
  "scripts/ci/fixtures/event-dispatch-quick.json"
  "scripts/ci/fixtures/event-dispatch-full.json"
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
        "test", "test:coverage", "test:smoke:api", "build", "repo:check",
        "db:up", "db:down", "db:reset", "db:logs", "db:wait", "db:validate",
        "db:generate", "db:migrate:dev", "db:migrate:deploy", "db:migrate:status",
        "db:connections", "db:pool:status", "db:vacuum:status", "db:wal:status",
        "db:config:show", "db:budget:check",
        "ci:quick", "ci:deep", "ci:full", "check",
        "act:list", "act:draft", "act:pr", "act:quick", "act:full"
    ]
    for req_s in required_scripts:
        if req_s not in scripts:
            errors.append(f'Root package.json missing required script: {req_s!r}')
        else:
            s_cmd = scripts[req_s]
            if "--recursive" in s_cmd or " -r " in s_cmd:
                errors.append(f'Root script {req_s!r} must be non-recursive, found recursive flag: {s_cmd!r}')

    # Check that ci:deep verifies API smoke and database connection budget
    ci_deep_script = scripts.get("ci:deep", "")
    if "test:smoke:api" not in ci_deep_script:
        errors.append("Root ci:deep script must include test:smoke:api")
    if "db:budget:check" not in ci_deep_script:
        errors.append("Root ci:deep script must include db:budget:check")
    check_script = scripts.get("check", "")
    if "ci:full" not in check_script and "test:smoke:api" not in check_script:
        errors.append("Root check script must include ci:full or test:smoke:api")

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

# Verify @procureflow/database specific package contract
db_pkg_path = os.path.join(repo_root, "packages/database/package.json")
if os.path.exists(db_pkg_path):
    try:
        with open(db_pkg_path, "r", encoding="utf-8") as f:
            d_pkg = json.load(f)
        if d_pkg.get("name") != "@procureflow/database":
            errors.append(f'packages/database/package.json name must be \"@procureflow/database\", found: {d_pkg.get("name")!r}')
        if "exports" not in d_pkg or "." not in d_pkg["exports"]:
            errors.append("packages/database/package.json must declare \".\" export entrypoint")
        if not d_pkg.get("types"):
            errors.append("packages/database/package.json must declare \"types\" field")
        db_scripts = d_pkg.get("scripts", {})
        required_db_scripts = [
            "clean", "format:check", "lint", "typecheck", "generate",
            "migrate:dev", "migrate:deploy", "migrate:status", "budget:check",
            "test", "test:coverage", "test:unit", "test:integration", "test:open-handles", "build"
        ]
        for rds in required_db_scripts:
            if rds not in db_scripts:
                errors.append(f'packages/database/package.json missing required script: {rds!r}')
        db_deps = d_pkg.get("dependencies", {})
        for req_dep in ["@prisma/adapter-pg", "@prisma/client", "pg"]:
            if req_dep not in db_deps:
                errors.append(f'packages/database/package.json missing required runtime dependency: {req_dep!r}')
        db_dev_deps = d_pkg.get("devDependencies", {})
        for req_dev in ["@testcontainers/postgresql", "@types/pg", "prisma"]:
            if req_dev not in db_dev_deps:
                errors.append(f'packages/database/package.json missing required devDependency: {req_dev!r}')
    except Exception as e:
        errors.append(f"Failed to inspect packages/database/package.json: {e}")
else:
    errors.append("packages/database/package.json is missing")

# Check that prisma db push is strictly prohibited across all package scripts
all_pkg_files = [pkg_path] + workspace_pkg_paths
for p_file in all_pkg_files:
    try:
        with open(p_file, "r", encoding="utf-8") as f:
            p_data = json.load(f)
        for s_name, s_val in p_data.get("scripts", {}).items():
            if "prisma db push" in s_val:
                rel = os.path.relpath(p_file, repo_root)
                errors.append(f'Prohibited command "prisma db push" found in {rel} script {s_name!r}: {s_val!r}')
    except Exception as e:
        errors.append(f"Failed to scan scripts for prohibited db push in {p_file}: {e}")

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

# 5. CONTRIBUTING.md reserves Git/GitHub authority for the maintainer
contrib_path = os.path.join(repo_root, "CONTRIBUTING.md")
if os.path.exists(contrib_path):
    with open(contrib_path, "r", encoding="utf-8") as f:
        content = f.read()
        if "@styxali" not in content or "git" not in content.lower():
            errors.append("CONTRIBUTING.md does not establish maintainer Git authority")
        if "exclusively executes" not in content.lower() and "sole authority" not in content.lower():
            errors.append("CONTRIBUTING.md does not reserve Git/GitHub execution for the repository owner")
else:
    errors.append("CONTRIBUTING.md is missing")

# 6. PR template contains required sections
pr_path = os.path.join(repo_root, ".github/pull_request_template.md")
if os.path.exists(pr_path):
    with open(pr_path, "r", encoding="utf-8") as f:
        content = f.read()
        if "authority and invariants" not in content.lower():
            errors.append(".github/pull_request_template.md missing Authority and Invariants section")
        if "engineering review and verification record" not in content.lower():
            errors.append(".github/pull_request_template.md missing Engineering Review and Verification Record section")
else:
    errors.append(".github/pull_request_template.md is missing")

# 7. ADR-0004 status is Accepted
adr4_path = os.path.join(repo_root, "docs/adr/0004-use-staged-github-actions-ci.md")
if os.path.exists(adr4_path):
    with open(adr4_path, "r", encoding="utf-8") as f:
        content = f.read()
        if "Status: Accepted" not in content and "* **Status:** Accepted" not in content:
            errors.append("ADR-0004 status is not Accepted")
        if "staged" not in content.lower():
            errors.append("ADR-0004 must record staged execution")
        if "act" not in content.lower():
            errors.append("ADR-0004 must record act simulation")
else:
    errors.append("docs/adr/0004-use-staged-github-actions-ci.md is missing")

# 8. CI guide documents repository commands and execution model
ci_guide_path = os.path.join(repo_root, "docs/guides/continuous-integration.md")
if os.path.exists(ci_guide_path):
    with open(ci_guide_path, "r", encoding="utf-8") as f:
        content = f.read()
        for req_cmd in ["ci:quick", "ci:deep", "ci:full", "act:list", "act:draft", "act:pr"]:
            if req_cmd not in content:
                errors.append(f"docs/guides/continuous-integration.md missing command documentation: {req_cmd}")
else:
    errors.append("docs/guides/continuous-integration.md is missing")

# 9. ADR-0005 status is Accepted
adr5_path = os.path.join(repo_root, "docs/adr/0005-establish-postgresql-18-foundation.md")
if os.path.exists(adr5_path):
    with open(adr5_path, "r", encoding="utf-8") as f:
        content = f.read()
        if "Status: Accepted" not in content and "* **Status:** Accepted" not in content:
            errors.append("ADR-0005 status is not Accepted")
        if "PostgreSQL 18" not in content:
            errors.append("ADR-0005 must record PostgreSQL 18")
        if "PgBouncer" not in content:
            errors.append("ADR-0005 must record PgBouncer")
        if "Prisma" not in content:
            errors.append("ADR-0005 must record Prisma")
        if "UUIDv7" not in content and "uuidv7" not in content:
            errors.append("ADR-0005 must record UUIDv7")
else:
    errors.append("docs/adr/0005-establish-postgresql-18-foundation.md is missing")

# 10. Database development guide documents dual-connection routing
db_dev_guide = os.path.join(repo_root, "docs/guides/database-development.md")
if os.path.exists(db_dev_guide):
    with open(db_dev_guide, "r", encoding="utf-8") as f:
        content = f.read()
        for req_str in ["DIRECT_DATABASE_URL", "DATABASE_URL", "prisma db push"]:
            if req_str not in content:
                errors.append(f"docs/guides/database-development.md missing required text: {req_str}")
else:
    errors.append("docs/guides/database-development.md is missing")

# 11. Operations baseline guide documents connection budget and durability
db_ops_guide = os.path.join(repo_root, "docs/guides/postgresql-operations-baseline.md")
if os.path.exists(db_ops_guide):
    with open(db_ops_guide, "r", encoding="utf-8") as f:
        content = f.read()
        for req_str in ["max_connections", "pool_mode", "fsync"]:
            if req_str not in content:
                errors.append(f"docs/guides/postgresql-operations-baseline.md missing required text: {req_str}")
else:
    errors.append("docs/guides/postgresql-operations-baseline.md is missing")

# 12. ADR-0006 status is Accepted
adr6_path = os.path.join(repo_root, "docs/adr/0006-integrate-postgresql-into-api-readiness.md")
if os.path.exists(adr6_path):
    with open(adr6_path, "r", encoding="utf-8") as f:
        content = f.read()
        if "Status: Accepted" not in content and "* **Status:** Accepted" not in content:
            errors.append("ADR-0006 status is not Accepted")
        if "readiness" not in content.lower():
            errors.append("ADR-0006 must record readiness")
        if "liveness" not in content.lower():
            errors.append("ADR-0006 must record liveness")
        if "PostgreSQL" not in content:
            errors.append("ADR-0006 must record PostgreSQL")
else:
    errors.append("docs/adr/0006-integrate-postgresql-into-api-readiness.md is missing")

# 13. Health endpoints guide documents /health/live and /health/ready
health_guide = os.path.join(repo_root, "docs/guides/health-endpoints.md")
if os.path.exists(health_guide):
    with open(health_guide, "r", encoding="utf-8") as f:
        content = f.read()
        for req_str in ["/health/live", "/health/ready", "503"]:
            if req_str not in content:
                errors.append(f"docs/guides/health-endpoints.md missing required text: {req_str}")
else:
    errors.append("docs/guides/health-endpoints.md is missing")

# 14. Database readiness runbook documents triage and diagnostic commands
readiness_runbook = os.path.join(repo_root, "docs/runbooks/database-readiness.md")
if os.path.exists(readiness_runbook):
    with open(readiness_runbook, "r", encoding="utf-8") as f:
        content = f.read()
        for req_str in ["db:connections", "db:pool:status", "db:budget:check"]:
            if req_str not in content:
                errors.append(f"docs/runbooks/database-readiness.md missing required text: {req_str}")
else:
    errors.append("docs/runbooks/database-readiness.md is missing")

if errors:
    for err in errors:
        print(f"[FAIL] {err}", file=sys.stderr)
    sys.exit(1)
else:
    print("[PASS] Governance and architecture text contracts satisfied.")
EOF

# ------------------------------------------------------------------------------
# 7. CI Workflow and Supply-Chain Invariants
# ------------------------------------------------------------------------------
echo ""
echo "--> 7. Verifying CI workflow and supply-chain invariants..."
python3 - "${REPO_ROOT}" << 'EOF' || FAILED=1
import sys, os, re

repo_root = sys.argv[1]
errors = []

ci_workflow = os.path.join(repo_root, ".github/workflows/ci.yml")
if not os.path.exists(ci_workflow):
    errors.append("Authoritative workflow .github/workflows/ci.yml is missing")
else:
    with open(ci_workflow, "r", encoding="utf-8") as f:
        content = f.read()

    # Invariant 1: No pull_request_target
    if "pull_request_target" in content:
        errors.append(".github/workflows/ci.yml must not use pull_request_target")

    # Invariant 2: Least privilege token (contents: read, no writes)
    if "contents: read" not in content:
        errors.append(".github/workflows/ci.yml must specify 'contents: read'")
    for forbidden in ["contents: write", "write-all", "id-token: write", "packages: write", "actions: write", "pull-requests: write"]:
        if forbidden in content:
            errors.append(f".github/workflows/ci.yml contains forbidden permission: {forbidden!r}")

    # Invariant 3: Pinned hosted runner (ubuntu-24.04; no self-hosted, no mutable ubuntu-latest)
    if "self-hosted" in content:
        errors.append(".github/workflows/ci.yml must not target self-hosted runners")
    if "ubuntu-latest" in content:
        errors.append(".github/workflows/ci.yml must not use mutable runner label 'ubuntu-latest'")
    if "runs-on: ubuntu-24.04" not in content:
        errors.append(".github/workflows/ci.yml must specify 'runs-on: ubuntu-24.04'")

    # Invariant 4: No secret references
    if "secrets." in content:
        errors.append(".github/workflows/ci.yml must not reference secrets")

    # Invariant 5: Concurrency cancellation
    if "concurrency:" not in content or "cancel-in-progress: true" not in content:
        errors.append(".github/workflows/ci.yml must configure concurrency with cancel-in-progress: true")

    # Invariant 6: Checkout persist-credentials: false
    if "persist-credentials: false" not in content:
        errors.append(".github/workflows/ci.yml must configure persist-credentials: false on checkout")

    # Invariant 7: Frozen-lockfile remote install
    if "pnpm install --frozen-lockfile" not in content:
        errors.append(".github/workflows/ci.yml must execute 'pnpm install --frozen-lockfile'")

    # Invariant 8: External actions must be pinned to immutable 40-hex commit SHAs
    uses_matches = re.findall(r'uses:\s*([^\s#]+)', content)
    for ref_str in uses_matches:
        ref_str = ref_str.strip().strip("'").strip('"')
        if ref_str.startswith("./"):
            continue
        if "@" not in ref_str:
            errors.append(f".github/workflows/ci.yml action reference missing version pin: {ref_str}")
            continue
        action_name, action_ref = ref_str.split("@", 1)
        action_ref = action_ref.split("#")[0].strip().strip("'").strip('"')
        if not re.fullmatch(r'[0-9a-f]{40}', action_ref):
            errors.append(f".github/workflows/ci.yml action {action_name!r} is not pinned to an immutable 40-hex commit SHA, found: {action_ref!r}")

    # Invariant 9: Require pnpm/setup@703c52620218391530e48b9e8870d5c0082e1b9b and forbid pnpm/action-setup
    if "pnpm/action-setup" in content:
        errors.append(".github/workflows/ci.yml must not reference legacy pnpm/action-setup; use pnpm/setup")
    if "pnpm/setup@703c52620218391530e48b9e8870d5c0082e1b9b" not in content:
        errors.append(".github/workflows/ci.yml must specify 'pnpm/setup@703c52620218391530e48b9e8870d5c0082e1b9b'")

# Verify no legacy/unsupported workflows introduce self-hosted or secrets
workflows_dir = os.path.join(repo_root, ".github/workflows")
if os.path.exists(workflows_dir):
    for wf in os.listdir(workflows_dir):
        if wf.endswith((".yml", ".yaml")) and wf != "ci.yml":
            wf_path = os.path.join(workflows_dir, wf)
            with open(wf_path, "r", encoding="utf-8") as f:
                wf_c = f.read()
            if "self-hosted" in wf_c:
                errors.append(f"Non-authoritative workflow {wf} references self-hosted runners")
            if "pull_request_target" in wf_c:
                errors.append(f"Workflow {wf} contains forbidden pull_request_target")

if errors:
    for err in errors:
        print(f"[FAIL] {err}", file=sys.stderr)
    sys.exit(1)
else:
    print("[PASS] CI workflow and supply-chain invariants satisfied.")
EOF

# ------------------------------------------------------------------------------
# 8. Filesystem Suspicious-File Scan (Offline / Non-Git)
# ------------------------------------------------------------------------------
echo ""
echo "--> 8. Performing filesystem-level suspicious-file scan..."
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
# 9. Database Architecture, Engine, and Invariant Verification (PF-05)
# ------------------------------------------------------------------------------
echo ""
echo "--> 9. Verifying database architecture, engine, and configuration invariants..."
python3 - "${REPO_ROOT}" << 'EOF' || FAILED=1
import sys, os, glob

repo_root = sys.argv[1]
errors = []

# 1. Inspect docker-compose.yml
compose_path = os.path.join(repo_root, "docker-compose.yml")
if not os.path.exists(compose_path):
    errors.append("docker-compose.yml is missing")
else:
    with open(compose_path, "r", encoding="utf-8") as f:
        compose_content = f.read()

    # Invariant: PG18 volume mount must be /var/lib/postgresql, NOT legacy /var/lib/postgresql/data
    if "/var/lib/postgresql/data" in compose_content:
        errors.append("docker-compose.yml contains legacy PG mount '/var/lib/postgresql/data'; PostgreSQL 18 requires '/var/lib/postgresql'")
    if ":/var/lib/postgresql" not in compose_content:
        errors.append("docker-compose.yml must mount data volume to '/var/lib/postgresql'")

    # Invariant: Pinned images (no latest or unpinned tags)
    if "postgres:18.6-bookworm" not in compose_content:
        errors.append("docker-compose.yml must pin postgres image to 'postgres:18.6-bookworm'")
    if "pgbouncer/pgbouncer:1.25.2" not in compose_content:
        errors.append("docker-compose.yml must pin pgbouncer image to 'pgbouncer/pgbouncer:1.25.2'")
    if "postgres:latest" in compose_content or "pgbouncer:latest" in compose_content:
        errors.append("docker-compose.yml must not use mutable ':latest' image tag")

    # Invariant: Non-default host port bindings to prevent local developer collisions
    if "54320:5432" not in compose_content:
        errors.append("docker-compose.yml must map PostgreSQL host port 54320")
    if "64320:6432" not in compose_content:
        errors.append("docker-compose.yml must map PgBouncer host port 64320")

# 2. Inspect infra/postgres/postgresql.conf
pg_conf_path = os.path.join(repo_root, "infra/postgres/postgresql.conf")
if not os.path.exists(pg_conf_path):
    errors.append("infra/postgres/postgresql.conf is missing")
else:
    with open(pg_conf_path, "r", encoding="utf-8") as f:
        pg_conf = f.read()

    # Reject disabled durability
    for line in pg_conf.splitlines():
        clean = line.split("#")[0].strip()
        if "fsync" in clean and "off" in clean:
            errors.append("infra/postgres/postgresql.conf must not set fsync = off")
        if "full_page_writes" in clean and "off" in clean:
            errors.append("infra/postgres/postgresql.conf must not set full_page_writes = off")
        if "autovacuum" in clean and "off" in clean:
            errors.append("infra/postgres/postgresql.conf must not set autovacuum = off")

    if "password_encryption = scram-sha-256" not in pg_conf and "password_encryption = 'scram-sha-256'" not in pg_conf:
        errors.append("infra/postgres/postgresql.conf must explicitly require password_encryption = scram-sha-256")

# 3. Inspect infra/pgbouncer/pgbouncer.ini
pgb_ini_path = os.path.join(repo_root, "infra/pgbouncer/pgbouncer.ini")
if not os.path.exists(pgb_ini_path):
    errors.append("infra/pgbouncer/pgbouncer.ini is missing")
else:
    with open(pgb_ini_path, "r", encoding="utf-8") as f:
        pgb_ini = f.read()

    if "pool_mode = transaction" not in pgb_ini:
        errors.append("infra/pgbouncer/pgbouncer.ini must enforce pool_mode = transaction")
    if "pool_mode = session" in pgb_ini or "pool_mode = statement" in pgb_ini:
        errors.append("infra/pgbouncer/pgbouncer.ini must not use session or statement pooling")
    if "auth_type = scram-sha-256" not in pgb_ini:
        errors.append("infra/pgbouncer/pgbouncer.ini must require auth_type = scram-sha-256")
    if "max_prepared_statements" not in pgb_ini or "max_prepared_statements = 0" in pgb_ini:
        errors.append("infra/pgbouncer/pgbouncer.ini must configure max_prepared_statements > 0")

# 4. Inspect migration history
migrations_dir = os.path.join(repo_root, "packages/database/prisma/migrations")
if not os.path.exists(migrations_dir):
    errors.append("packages/database/prisma/migrations directory is missing")
else:
    migration_dirs = [d for d in os.listdir(migrations_dir) if os.path.isdir(os.path.join(migrations_dir, d))]
    if len(migration_dirs) == 0:
        errors.append("packages/database/prisma/migrations must contain at least one committed migration")
    else:
        for md in migration_dirs:
            sql_file = os.path.join(migrations_dir, md, "migration.sql")
            if not os.path.exists(sql_file):
                errors.append(f"Migration {md} is missing migration.sql")
            else:
                with open(sql_file, "r", encoding="utf-8") as f:
                    sql_content = f.read().strip()
                if len(sql_content) == 0:
                    errors.append(f"Migration {md}/migration.sql is empty")
                if "CREATE TABLE" in sql_content and "uuidv7()" not in sql_content:
                    errors.append(f"Migration {md}/migration.sql must use PostgreSQL 18 uuidv7() default")
                if "SET ROLE procureflow_owner;" not in sql_content:
                    errors.append(f"Migration {md}/migration.sql must set role to procureflow_owner")

# 5. Schema Authority Check (PostgreSQL trigger owns updated_at, not Prisma @updatedAt)
schema_prisma_path = os.path.join(repo_root, "packages/database/prisma/schema.prisma")
if os.path.exists(schema_prisma_path):
    with open(schema_prisma_path, "r", encoding="utf-8") as f:
        schema_content = f.read()
    if "@updatedAt" in schema_content:
        errors.append("packages/database/prisma/schema.prisma must not declare @updatedAt; PostgreSQL trigger owns updated_at")
else:
    errors.append("packages/database/prisma/schema.prisma is missing")

# 6. Generated Client Hygiene & PgBouncer Auth Gitignore (.gitignore)
gitignore_path = os.path.join(repo_root, ".gitignore")
if os.path.exists(gitignore_path):
    with open(gitignore_path, "r", encoding="utf-8") as f:
        gi_content = f.read()
    if "src/generated" not in gi_content and "packages/database/src/generated" not in gi_content:
        errors.append(".gitignore must ignore derived Prisma client at src/generated/")
    if "infra/pgbouncer/userlist.txt" not in gi_content:
        errors.append(".gitignore must ignore generated infra/pgbouncer/userlist.txt")
else:
    errors.append(".gitignore is missing")

# 7. PgBouncer Auth Template Hygiene
pgb_template_path = os.path.join(repo_root, "infra/pgbouncer/userlist.txt.template")
if not os.path.exists(pgb_template_path):
    errors.append("infra/pgbouncer/userlist.txt.template is missing")
else:
    with open(pgb_template_path, "r", encoding="utf-8") as f:
        tpl_content = f.read()
    if "${PROCUREFLOW_APP_PASSWORD}" not in tpl_content:
        errors.append("infra/pgbouncer/userlist.txt.template must contain non-secret placeholder ${PROCUREFLOW_APP_PASSWORD}")

if errors:
    for err in errors:
        print(f"[FAIL] {err}", file=sys.stderr)
    sys.exit(1)
else:
    print("[PASS] Database architecture, engine, and configuration invariants satisfied.")
EOF

# ------------------------------------------------------------------------------
# 10. Organization Slice Architecture and Invariants (PF-07)
# ------------------------------------------------------------------------------
echo ""
echo "--> 10. Verifying PF-07 organization vertical slice architecture and invariants..."

python3 - "${REPO_ROOT}" << 'EOF' || FAILED=1
import os
import sys
import re

repo_root = sys.argv[1]
errors = []

# 1. Inspect Domain and Application Layer Decoupling
domain_app_dirs = [
    os.path.join(repo_root, "apps/api/src/organizations/domain"),
    os.path.join(repo_root, "apps/api/src/organizations/application"),
]

forbidden_imports = [
    "@nestjs/",
    "@procureflow/database",
    "@prisma/",
    "prisma",
    "express",
    "supertest",
]

for d in domain_app_dirs:
    if not os.path.exists(d):
        errors.append(f"Directory {d} is missing")
        continue
    for fname in os.listdir(d):
        if fname.endswith(".ts") and not fname.endswith(".spec.ts"):
            fpath = os.path.join(d, fname)
            with open(fpath, "r", encoding="utf-8") as f:
                content = f.read()
            for forb in forbidden_imports:
                if f'from "{forb}' in content or f"from '{forb}'" in content or f'import("{forb}' in content:
                    errors.append(f"Clean architecture violation: {fpath} imports forbidden dependency '{forb}'")

# 2. Inspect OrganizationRepository Port
repo_port_path = os.path.join(repo_root, "apps/api/src/organizations/application/organization.repository.ts")
if os.path.exists(repo_port_path):
    with open(repo_port_path, "r", encoding="utf-8") as f:
        port_content = f.read()
    if "ORGANIZATION_REPOSITORY" not in port_content:
        errors.append("organization.repository.ts must export ORGANIZATION_REPOSITORY symbol token")
    if "Prisma" in port_content or "prisma" in port_content:
        errors.append("organization.repository.ts must not contain Prisma persistence references")
else:
    errors.append("apps/api/src/organizations/application/organization.repository.ts is missing")

# 3. Inspect Presentation Layer Boundaries (Controller)
ctrl_path = os.path.join(repo_root, "apps/api/src/organizations/presentation/organizations.controller.ts")
if os.path.exists(ctrl_path):
    with open(ctrl_path, "r", encoding="utf-8") as f:
        ctrl_content = f.read()
    for forb in ["Prisma", "P2002", "@procureflow/database", "@prisma/"]:
        if forb in ctrl_content:
            errors.append(f"organizations.controller.ts must not reference persistence details: '{forb}'")
    if 'version: "1"' not in ctrl_content and "version: '1'" not in ctrl_content:
        errors.append("organizations.controller.ts must declare version: '1'")
else:
    errors.append("apps/api/src/organizations/presentation/organizations.controller.ts is missing")

# 4. Inspect Persistence Adapter (PrismaOrganizationRepository)
adapter_path = os.path.join(repo_root, "apps/api/src/organizations/infrastructure/prisma-organization.repository.ts")
if os.path.exists(adapter_path):
    with open(adapter_path, "r", encoding="utf-8") as f:
        adapter_content = f.read()
    if "@Inject(DATABASE_CLIENT)" not in adapter_content:
        errors.append("PrismaOrganizationRepository must inject DATABASE_CLIENT directly")
    if "DatabaseService" in adapter_content:
        errors.append("PrismaOrganizationRepository must not use DatabaseService as persistence gateway")
    # Statement atomicity & constraint authority: no check-then-act, no upsert, no transactions
    for anti_pattern in ["findUnique", "findFirst", "count", "upsert", "$transaction"]:
        if anti_pattern in adapter_content:
            errors.append(f"PrismaOrganizationRepository violates statement atomicity: uses '{anti_pattern}'")
    if "P2002" not in adapter_content:
        errors.append("PrismaOrganizationRepository must catch Prisma unique constraint violation P2002")
    if "organizations_slug_key" not in adapter_content:
        errors.append("PrismaOrganizationRepository must verify organizations_slug_key constraint")
else:
    errors.append("apps/api/src/organizations/infrastructure/prisma-organization.repository.ts is missing")

# 5. Inspect DatabaseModule Token Export
db_module_path = os.path.join(repo_root, "apps/api/src/database/database.module.ts")
if os.path.exists(db_module_path):
    with open(db_module_path, "r", encoding="utf-8") as f:
        db_module_content = f.read()
    if "DATABASE_CLIENT" not in db_module_content or "DATABASE_CLIENT" not in db_module_content:
        errors.append("DatabaseModule must export DATABASE_CLIENT for infrastructure persistence adapters")
else:
    errors.append("apps/api/src/database/database.module.ts is missing")

# 6. Inspect configureApplication Boundary
config_app_path = os.path.join(repo_root, "apps/api/src/configure-application.ts")
if os.path.exists(config_app_path):
    with open(config_app_path, "r", encoding="utf-8") as f:
        ca_content = f.read()
    if "VersioningType.URI" not in ca_content:
        errors.append("configureApplication must enable VersioningType.URI")
    for pipe_opt in ["whitelist: true", "forbidNonWhitelisted: true", "forbidUnknownValues: true", "stopAtFirstError: false"]:
        if pipe_opt not in ca_content:
            errors.append(f"configureApplication must configure ValidationPipe with {pipe_opt}")
    if "enableShutdownHooks" in ca_content:
        errors.append("configureApplication must not own enableShutdownHooks (preserved in main.ts)")
else:
    errors.append("apps/api/src/configure-application.ts is missing")

# 7. Inspect main.ts Lifecycle Ownership
main_ts_path = os.path.join(repo_root, "apps/api/src/main.ts")
if os.path.exists(main_ts_path):
    with open(main_ts_path, "r", encoding="utf-8") as f:
        main_content = f.read()
    if "configureApplication(app)" not in main_content:
        errors.append("main.ts must call configureApplication(app)")
    if "app.enableShutdownHooks()" not in main_content:
        errors.append("main.ts must own app.enableShutdownHooks()")
else:
    errors.append("apps/api/src/main.ts is missing")

# 8. Inspect HealthController Version Neutrality
health_ctrl_path = os.path.join(repo_root, "apps/api/src/health/health.controller.ts")
if os.path.exists(health_ctrl_path):
    with open(health_ctrl_path, "r", encoding="utf-8") as f:
        hc_content = f.read()
    if "VERSION_NEUTRAL" not in hc_content:
        errors.append("health.controller.ts must be marked with VERSION_NEUTRAL")
else:
    errors.append("apps/api/src/health/health.controller.ts is missing")

# 9. Inspect ADR-0007 Integrity
adr7_path = os.path.join(repo_root, "docs/adr/0007-organization-creation-vertical-slice.md")
if os.path.exists(adr7_path):
    with open(adr7_path, "r", encoding="utf-8") as f:
        adr7_content = f.read()
    if "Ali (@styxali)" not in adr7_content:
        errors.append("docs/adr/0007-organization-creation-vertical-slice.md must specify Decision owner: Ali (@styxali)")
    if "**Status:** Accepted" not in adr7_content and "Status: Accepted" not in adr7_content:
        errors.append("docs/adr/0007-organization-creation-vertical-slice.md must declare Status: Accepted")
else:
    errors.append("docs/adr/0007-organization-creation-vertical-slice.md is missing")

if errors:
    for err in errors:
        print(f"[FAIL] {err}", file=sys.stderr)
    sys.exit(1)
else:
    print("[PASS] PF-07 organization vertical slice architecture and invariants satisfied.")
EOF

# ------------------------------------------------------------------------------
# 11. Tenant Isolation & PostgreSQL RLS Invariants (PF-08)
# ------------------------------------------------------------------------------
echo ""
echo "--> 11. Verifying PF-08 tenant isolation and PostgreSQL RLS invariants..."

python3 - "${REPO_ROOT}" << 'EOF' || FAILED=1
import os
import sys
import glob

repo_root = sys.argv[1]
errors = []

# 1. Supplier Schema in Prisma
schema_path = os.path.join(repo_root, "packages/database/prisma/schema.prisma")
if os.path.exists(schema_path):
    with open(schema_path, "r", encoding="utf-8") as f:
        schema_content = f.read()
    if "model Supplier" not in schema_content:
        errors.append("packages/database/prisma/schema.prisma must define model Supplier")
    if '@@map("suppliers")' not in schema_content:
        errors.append("Supplier model must map to @@map(\"suppliers\")")
    if "@@unique([organizationId, code]" not in schema_content:
        errors.append("Supplier model must enforce @@unique([organizationId, code])")
    if "@@index([organizationId]" not in schema_content:
        errors.append("Supplier model must index organizationId")
    if "onDelete: Restrict" not in schema_content:
        errors.append("Supplier model must specify onDelete: Restrict")
    if "onUpdate: Cascade" not in schema_content:
        errors.append("Supplier model must specify onUpdate: Cascade")
    if '@default(dbgenerated("uuidv7()"))' not in schema_content:
        errors.append("Supplier model must use native PostgreSQL @default(dbgenerated(\"uuidv7()\"))")
    if "code           String       @db.VarChar(63)" not in schema_content and "@db.VarChar(63)" not in schema_content:
        errors.append("Supplier model must bind code to @db.VarChar(63)")
    if "name           String       @db.VarChar(200)" not in schema_content and "@db.VarChar(200)" not in schema_content:
        errors.append("Supplier model must bind name to @db.VarChar(200)")
    # Verify no Prisma @updatedAt on Supplier (must be database trigger owned)
    supplier_block = schema_content[schema_content.find("model Supplier"):] if "model Supplier" in schema_content else ""
    if "@updatedAt" in supplier_block:
        errors.append("Supplier model must NOT use Prisma @updatedAt; updated_at must remain database-trigger-owned")
else:
    errors.append("packages/database/prisma/schema.prisma is missing")

# 2. Additive Migration with RLS and Policy
migrations_dir = os.path.join(repo_root, "packages/database/prisma/migrations")
found_rls_migration = False
if os.path.isdir(migrations_dir):
    for m_sql in glob.glob(os.path.join(migrations_dir, "*", "migration.sql")):
        with open(m_sql, "r", encoding="utf-8") as f:
            m_content = f.read()
        if 'CREATE TABLE "suppliers"' in m_content:
            found_rls_migration = True
            if 'ENABLE ROW LEVEL SECURITY' not in m_content:
                errors.append(f"Supplier migration ({m_sql}) must ENABLE ROW LEVEL SECURITY")
            if 'FORCE ROW LEVEL SECURITY' not in m_content:
                errors.append(f"Supplier migration ({m_sql}) must FORCE ROW LEVEL SECURITY")
            if 'CREATE POLICY "tenant_isolation_policy"' not in m_content:
                errors.append(f"Supplier migration ({m_sql}) must create tenant_isolation_policy")
            if 'USING' not in m_content or 'WITH CHECK' not in m_content:
                errors.append(f"Supplier policy must define both USING and WITH CHECK")
            if 'app.current_organization_id' not in m_content:
                errors.append(f"Supplier policy must reference app.current_organization_id")
            if 'TO procureflow_app' not in m_content:
                errors.append(f"Supplier policy must target TO procureflow_app")
            if 'SET ROLE procureflow_owner' not in m_content:
                errors.append(f"Supplier migration must execute with SET ROLE procureflow_owner")
            if 'ON DELETE RESTRICT' not in m_content:
                errors.append(f"Supplier migration ({m_sql}) must specify ON DELETE RESTRICT")
            if 'ON UPDATE CASCADE' not in m_content:
                errors.append(f"Supplier migration ({m_sql}) must specify ON UPDATE CASCADE")
            if 'DEFAULT uuidv7()' not in m_content:
                errors.append(f"Supplier migration ({m_sql}) must use DEFAULT uuidv7()")
            if 'VARCHAR(63)' not in m_content or 'VARCHAR(200)' not in m_content:
                errors.append(f"Supplier migration ({m_sql}) must specify VARCHAR(63) for code and VARCHAR(200) for name")
            if 'set_suppliers_updated_at' not in m_content:
                errors.append(f"Supplier migration ({m_sql}) must define set_suppliers_updated_at trigger")
            break

if not found_rls_migration:
    errors.append("No migration found defining suppliers table with RLS enforcement")

# 3. Tenant Transaction Helper
tenant_helper_path = os.path.join(repo_root, "packages/database/src/tenant.ts")
if os.path.exists(tenant_helper_path):
    with open(tenant_helper_path, "r", encoding="utf-8") as f:
        helper_content = f.read()
    if "runInTenantTransaction" not in helper_content:
        errors.append("packages/database/src/tenant.ts must export runInTenantTransaction")
    if "app.current_organization_id" not in helper_content:
        errors.append("runInTenantTransaction must configure app.current_organization_id")
    if "true" not in helper_content or "set_config" not in helper_content:
        errors.append("runInTenantTransaction must call set_config with is_local = true")
    if "$queryRawUnsafe" in helper_content or "$executeRawUnsafe" in helper_content:
        errors.append("runInTenantTransaction must not use unsafe raw SQL methods")
    if "SET app.current_organization_id" in helper_content:
        errors.append("runInTenantTransaction must not execute session-global SET")
else:
    errors.append("packages/database/src/tenant.ts is missing")

# 4. Supplier Table RLS Enforcement Invariants
if not found_rls_migration:
    errors.append("PF-08 supplier table RLS migration not found")

# 5. Database Configuration: Runtime Identity Preservation
config_path = os.path.join(repo_root, "packages/database/src/config.ts")
if os.path.exists(config_path):
    with open(config_path, "r", encoding="utf-8") as f:
        cfg_content = f.read()
    if "DEFAULT_DEV_DATABASE_URL" not in cfg_content or "procureflow_app" not in cfg_content:
        errors.append("DEFAULT_DEV_DATABASE_URL must configure restricted runtime role procureflow_app")
    if "DEFAULT_DEV_DIRECT_DATABASE_URL" not in cfg_content or "procureflow_migrator" not in cfg_content:
        errors.append("DEFAULT_DEV_DIRECT_DATABASE_URL must configure migrator role procureflow_migrator")
else:
    errors.append("packages/database/src/config.ts is missing")

# 6. ADR-0008 Integrity
adr8_path = os.path.join(repo_root, "docs/adr/0008-enforce-tenant-isolation-with-postgresql-rls.md")
if os.path.exists(adr8_path):
    with open(adr8_path, "r", encoding="utf-8") as f:
        adr8_content = f.read()
    if "Ali (@styxali)" not in adr8_content:
        errors.append("ADR-0008 must specify Decision owner: Ali (@styxali)")
    if "**Status:** Accepted" not in adr8_content and "Status: Accepted" not in adr8_content:
        errors.append("ADR-0008 must declare Status: Accepted")
else:
    errors.append("docs/adr/0008-enforce-tenant-isolation-with-postgresql-rls.md is missing")

if errors:
    for err in errors:
        print(f"[FAIL] {err}", file=sys.stderr)
    sys.exit(1)
else:
    print("[PASS] PF-08 tenant isolation and PostgreSQL RLS invariants satisfied.")
EOF

# ------------------------------------------------------------------------------
# 12. PF-09 OIDC Authentication, Identity, Memberships and Tenant Resolution
# ------------------------------------------------------------------------------
echo ""
echo "--> 12. Verifying PF-09 OIDC authentication, identity, and tenancy invariants..."

python3 - << 'EOF'
import os
import sys

repo_root = os.getcwd()
errors = []

# 1. Exact Keycloak image pin in docker-compose.yml
compose_path = os.path.join(repo_root, "docker-compose.yml")
if os.path.exists(compose_path):
    with open(compose_path, "r", encoding="utf-8") as f:
        compose_content = f.read()
    if "quay.io/keycloak/keycloak:26.7.4" not in compose_content:
        errors.append("docker-compose.yml must pin exact Keycloak image: quay.io/keycloak/keycloak:26.7.4")
else:
    errors.append("docker-compose.yml is missing")

# 2. Deterministic Realm Import
realm_path = os.path.join(repo_root, "infra/keycloak/realm-procureflow.json")
if os.path.exists(realm_path):
    with open(realm_path, "r", encoding="utf-8") as f:
        realm_content = f.read()
    if '"realm": "procureflow"' not in realm_content:
        errors.append("realm-procureflow.json must define realm: procureflow")
    if "procureflow-api" not in realm_content:
        errors.append("realm-procureflow.json must define client: procureflow-api")
else:
    errors.append("infra/keycloak/realm-procureflow.json is missing")

# 3. Prisma Schema Invariants for User and OrganizationMembership
schema_path = os.path.join(repo_root, "packages/database/prisma/schema.prisma")
if os.path.exists(schema_path):
    with open(schema_path, "r", encoding="utf-8") as f:
        schema_content = f.read()

    if "model User" not in schema_content:
        errors.append("schema.prisma must declare model User")
    if "model OrganizationMembership" not in schema_content:
        errors.append("schema.prisma must declare model OrganizationMembership")
    if "enum OrganizationRole" not in schema_content:
        errors.append("schema.prisma must declare enum OrganizationRole")

    # Uniqueness constraints
    if "@@unique([authIssuer, authSubject]" not in schema_content:
        errors.append("User model must define @@unique([authIssuer, authSubject])")
    if "@@unique([organizationId, userId]" not in schema_content:
        errors.append("OrganizationMembership model must define @@unique([organizationId, userId])")

    # Native uuidv7 and no @updatedAt on new models
    user_block = schema_content[schema_content.find("model User"):schema_content.find("model OrganizationMembership")]
    membership_block = schema_content[schema_content.find("model OrganizationMembership"):]

    if "@updatedAt" in user_block:
        errors.append("model User must NOT use Prisma @updatedAt (database trigger authority)")
    if "@updatedAt" in membership_block:
        errors.append("model OrganizationMembership must NOT use Prisma @updatedAt (database trigger authority)")

    if 'dbgenerated("uuidv7()")' not in user_block:
        errors.append('model User must use dbgenerated("uuidv7()")')
    if 'dbgenerated("uuidv7()")' not in membership_block:
        errors.append('model OrganizationMembership must use dbgenerated("uuidv7()")')
else:
    errors.append("packages/database/prisma/schema.prisma is missing")

# 4. Committed PF-09 Migration Invariants
migration_path = os.path.join(repo_root, "packages/database/prisma/migrations/20260921000000_add_users_memberships/migration.sql")
if os.path.exists(migration_path):
    with open(migration_path, "r", encoding="utf-8") as f:
        m_content = f.read()
    if 'SET ROLE procureflow_owner;' not in m_content:
        errors.append("PF-09 migration must execute with SET ROLE procureflow_owner")
    if 'CREATE TABLE "users"' not in m_content:
        errors.append("PF-09 migration must create users table")
    if 'CREATE TABLE "organization_memberships"' not in m_content:
        errors.append("PF-09 migration must create organization_memberships table")
    if '"auth_issuer", "auth_subject"' not in m_content or 'CREATE UNIQUE INDEX' not in m_content:
        errors.append("PF-09 migration must enforce UNIQUE (auth_issuer, auth_subject)")
    if '"organization_id", "user_id"' not in m_content or 'CREATE UNIQUE INDEX' not in m_content:
        errors.append("PF-09 migration must enforce UNIQUE (organization_id, user_id)")
    if 'ENABLE ROW LEVEL SECURITY' not in m_content or 'FORCE ROW LEVEL SECURITY' not in m_content:
        errors.append("PF-09 migration must enable and force RLS on users and memberships")
    if 'ON DELETE RESTRICT' not in m_content:
        errors.append("PF-09 migration must use ON DELETE RESTRICT for memberships FK")
    if 'set_users_updated_at' not in m_content or 'set_organization_memberships_updated_at' not in m_content:
        errors.append("PF-09 migration must configure database updated_at triggers")
else:
    errors.append("20260921000000_add_users_memberships/migration.sql is missing")

# 5. Database Auth Transaction Helpers
auth_tx_path = os.path.join(repo_root, "packages/database/src/auth-transaction.ts")
if os.path.exists(auth_tx_path):
    with open(auth_tx_path, "r", encoding="utf-8") as f:
        tx_content = f.read()
    if "runInAuthenticatedTransaction" not in tx_content:
        errors.append("auth-transaction.ts must export runInAuthenticatedTransaction")
    if "runInAuthorizedTenantTransaction" not in tx_content:
        errors.append("auth-transaction.ts must export runInAuthorizedTenantTransaction")
    if "OrganizationMembershipRequiredError" not in tx_content:
        errors.append("auth-transaction.ts must export OrganizationMembershipRequiredError")
    if "set_config" not in tx_content or "true" not in tx_content:
        errors.append("auth-transaction.ts must use set_config with is_local = true")

    # Verify membership before tenant context
    membership_idx = tx_content.find("organizationMembership.findUnique")
    tenant_setting_idx = tx_content.find("set_config('app.current_organization_id'")
    if membership_idx == -1 or tenant_setting_idx == -1 or membership_idx > tenant_setting_idx:
        errors.append("auth-transaction.ts must verify membership BEFORE setting app.current_organization_id")
else:
    errors.append("packages/database/src/auth-transaction.ts is missing")

# 6. TenantAccessService Authorization Boundary
auth_svc_path = os.path.join(repo_root, "apps/api/src/tenancy/tenant-access.service.ts")
if os.path.exists(auth_svc_path):
    with open(auth_svc_path, "r", encoding="utf-8") as f:
        auth_svc_content = f.read()
    if "runInAuthorizedTenantTransaction" not in auth_svc_content:
        errors.append("tenant-access.service.ts must delegate to runInAuthorizedTenantTransaction")
else:
    errors.append("apps/api/src/tenancy/tenant-access.service.ts is missing")

# 7. ADR-0009 Integrity
adr9_path = os.path.join(repo_root, "docs/adr/0009-use-oidc-identities-and-internal-memberships.md")
if os.path.exists(adr9_path):
    with open(adr9_path, "r", encoding="utf-8") as f:
        adr9_content = f.read()
    if "Ali (@styxali)" not in adr9_content:
        errors.append("ADR-0009 must specify Decision owner: Ali (@styxali)")
    if "**Status:** Accepted" not in adr9_content and "Status: Accepted" not in adr9_content:
        errors.append("ADR-0009 must declare Status: Accepted")
else:
    errors.append("docs/adr/0009-use-oidc-identities-and-internal-memberships.md is missing")

if errors:
    for err in errors:
        print(f"[FAIL] {err}", file=sys.stderr)
    sys.exit(1)
else:
    print("[PASS] PF-09 OIDC authentication, identity, and tenancy invariants satisfied.")
EOF

# ------------------------------------------------------------------------------
# 13. PF-10 Authenticated Tenant Supplier APIs
# ------------------------------------------------------------------------------
echo ""
echo "--> 13. Verifying PF-10 Authenticated Tenant Supplier APIs invariants..."

python3 - << 'EOF'
import os
import sys

repo_root = os.getcwd()
errors = []

# 1. Supplier module hexagonal layers exist
suppliers_dir = os.path.join(repo_root, "apps/api/src/suppliers")
expected_layers = ["domain", "application", "infrastructure", "presentation"]
for layer in expected_layers:
    layer_path = os.path.join(suppliers_dir, layer)
    if not os.path.isdir(layer_path):
        errors.append(f"Supplier module missing layer: {layer}")

# 2. ADR-0010 & Guide exist with required metadata
adr10_path = os.path.join(repo_root, "docs/adr/0010-resolve-tenant-access-before-supplier-persistence.md")
if os.path.exists(adr10_path):
    with open(adr10_path, "r", encoding="utf-8") as f:
        adr_content = f.read()
    if "Ali (@styxali)" not in adr_content:
        errors.append("ADR-0010 must specify Decision owner: Ali (@styxali)")
    if "**Status:** Accepted" not in adr_content and "Status: Accepted" not in adr_content:
        errors.append("ADR-0010 must declare Status: Accepted")
else:
    errors.append("ADR-0010 file is missing")

guide_path = os.path.join(repo_root, "docs/guides/suppliers-api.md")
if not os.path.exists(guide_path):
    errors.append("docs/guides/suppliers-api.md is missing")

# 3. No X-Organization-Id runtime trust in API runtime
api_src = os.path.join(repo_root, "apps/api/src")
for root, _, files in os.walk(api_src):
    for file in files:
        if file.endswith(".ts") and not file.endswith(".spec.ts"):
            full_path = os.path.join(root, file)
            with open(full_path, "r", encoding="utf-8") as f:
                content = f.read()
            if "x-organization-id" in content.lower():
                errors.append(f"Runtime code in {file} must NOT inspect or trust X-Organization-Id header")

# 4. Supplier DTO Bounds: code 2-63, name 2-200
create_dto_path = os.path.join(suppliers_dir, "presentation/create-supplier.dto.ts")
if os.path.exists(create_dto_path):
    with open(create_dto_path, "r", encoding="utf-8") as f:
        dto_content = f.read()
    if "63" not in dto_content or "2" not in dto_content:
        errors.append("CreateSupplierDto must enforce length 2-63 for code")
    if "200" not in dto_content:
        errors.append("CreateSupplierDto must enforce length 2-200 for name")
    if "toLowerCase" in dto_content:
        errors.append("CreateSupplierDto must NOT silently lowercase caller code")
else:
    errors.append("create-supplier.dto.ts is missing")

# 5. List limit contract: max 100, default 20
list_dto_path = os.path.join(suppliers_dir, "presentation/list-suppliers-query.dto.ts")
if os.path.exists(list_dto_path):
    with open(list_dto_path, "r", encoding="utf-8") as f:
        query_content = f.read()
    if "100" not in query_content or "20" not in query_content:
        errors.append("ListSuppliersQueryDto must specify default 20 and max 100")
else:
    errors.append("list-suppliers-query.dto.ts is missing")

# 6. OrganizationAuthorizationService used by Prisma Supplier Repository & explicit organizationId predicate
repo_impl_path = os.path.join(suppliers_dir, "infrastructure/prisma-supplier.repository.ts")
if os.path.exists(repo_impl_path):
    with open(repo_impl_path, "r", encoding="utf-8") as f:
        repo_content = f.read()
    if "OrganizationAuthorizationService" not in repo_content or "authorizationService.run" not in repo_content:
        errors.append("PrismaSupplierRepository must execute queries through OrganizationAuthorizationService")
    if "organizationId" not in repo_content:
        errors.append("PrismaSupplierRepository must include explicit organizationId predicate")
    if "DATABASE_CLIENT" in repo_content:
        errors.append("PrismaSupplierRepository must not inject raw DATABASE_CLIENT")
else:
    errors.append("prisma-supplier.repository.ts is missing")

# 7. No direct DATABASE_CLIENT injection in entire suppliers module
for root, _, files in os.walk(suppliers_dir):
    for file in files:
        if file.endswith(".ts") and not file.endswith(".spec.ts"):
            full_path = os.path.join(root, file)
            with open(full_path, "r", encoding="utf-8") as f:
                c = f.read()
            if "DATABASE_CLIENT" in c:
                errors.append(f"Supplier runtime file {file} must not inject DATABASE_CLIENT directly")

# 8. Cursor version and organization binding in codec
cursor_codec_path = os.path.join(suppliers_dir, "infrastructure/supplier-cursor.codec.ts")
if os.path.exists(cursor_codec_path):
    with open(cursor_codec_path, "r", encoding="utf-8") as f:
        codec_content = f.read()
    if "version" not in codec_content or "organizationId" not in codec_content:
        errors.append("supplier-cursor.codec.ts must bind cursor to version and organizationId")
else:
    errors.append("supplier-cursor.codec.ts is missing")

# 9. Schema Canonical Unique Index Name
schema_path = os.path.join(repo_root, "packages/database/prisma/schema.prisma")
if os.path.exists(schema_path):
    with open(schema_path, "r", encoding="utf-8") as f:
        schema_content = f.read()
    if 'map: "suppliers_organization_code_key"' not in schema_content:
        errors.append('schema.prisma Supplier unique index must use canonical map: "suppliers_organization_code_key"')
else:
    errors.append("packages/database/prisma/schema.prisma is missing")

# 10. Forward migration exists for renaming index
rename_migration_path = os.path.join(repo_root, "packages/database/prisma/migrations/20260922000000_rename_supplier_unique_index/migration.sql")
if os.path.exists(rename_migration_path):
    with open(rename_migration_path, "r", encoding="utf-8") as f:
        mig_content = f.read()
    if 'ALTER INDEX "suppliers_organization_id_code_key"' not in mig_content or 'RENAME TO "suppliers_organization_code_key"' not in mig_content:
        errors.append("Rename migration must ALTER INDEX ... RENAME TO ...")
    if "DROP INDEX" in mig_content or "CREATE INDEX" in mig_content:
        errors.append("Rename migration must not DROP/CREATE indexes")
    if "RESET ROLE;" not in mig_content:
        errors.append("Rename migration must execute RESET ROLE;")
else:
    errors.append("20260922000000_rename_supplier_unique_index/migration.sql is missing")

# 11. Supplier PATCH endpoint required for PF-13
controller_path = os.path.join(suppliers_dir, "presentation/suppliers.controller.ts")
if os.path.exists(controller_path):
    with open(controller_path, "r", encoding="utf-8") as f:
        ctrl_content = f.read()
    # Check that PATCH endpoint exists for PF-13
    if "@Patch" not in ctrl_content:
        errors.append("SuppliersController must define PATCH endpoint for PF-13 supplier updates")
    # Check that PUT and DELETE endpoints are NOT defined (PF-13 doesn't require them)
    if "@Put" in ctrl_content or "@Delete" in ctrl_content:
        errors.append("SuppliersController must NOT define PUT or DELETE routes in PF-13")
else:
    errors.append("suppliers.controller.ts is missing")

# 12. Generated Prisma output is ignored in .gitignore
gitignore_path = os.path.join(repo_root, ".gitignore")
if os.path.exists(gitignore_path):
    with open(gitignore_path, "r", encoding="utf-8") as f:
        gi_content = f.read()
    if "packages/database/src/generated/" not in gi_content and "src/generated/" not in gi_content:
        errors.append(".gitignore must ignore generated Prisma client output")
else:
    errors.append(".gitignore is missing")

if errors:
    for err in errors:
        print(f"[FAIL] {err}", file=sys.stderr)
    sys.exit(1)
else:
    print("[PASS] PF-10 Authenticated Tenant Supplier APIs invariants satisfied.")
EOF
if [ $? -ne 0 ]; then
  FAILED=1
fi

# ------------------------------------------------------------------------------
# 14. PF-11 Organization Authorization and Membership Invitations Invariants
# ------------------------------------------------------------------------------
echo "--- Checking PF-11 Organization Authorization and Invitations invariants ---"
python3 - << 'EOF'
import os
import re
import sys

repo_root = os.getcwd()
errors = []

# 1. Required Architecture and Evidence Documents
required_docs = [
    "docs/adr/0011-authorize-organization-actions-and-use-opaque-invitations.md",
    "docs/guides/organization-membership-invitations.md",
    "docs/runbooks/invitation-token-exposure.md",
    "docs/evidence/PF-11/before.md",
    "docs/evidence/PF-11/issue.md",
    "docs/evidence/PF-11/red.md",
    "docs/evidence/PF-11/implementation-notes.md",
    "docs/evidence/PF-11/migration-review.md",
    "docs/evidence/PF-11/permission-matrix-proof.md",
    "docs/evidence/PF-11/invitation-token-proof.md",
    "docs/evidence/PF-11/invitation-rls-proof.md",
    "docs/evidence/PF-11/verified-email-proof.md",
    "docs/evidence/PF-11/single-use-proof.md",
    "docs/evidence/PF-11/concurrency-proof.md",
    "docs/evidence/PF-11/supplier-authorization-proof.md",
    "docs/evidence/PF-11/oidc-integration-proof.md",
    "docs/evidence/PF-11/compiled-smoke-proof.md",
    "docs/evidence/PF-11/test-results.md",
    "docs/evidence/PF-11/review-findings.md",
    "docs/evidence/PF-11/finding-resolution.md",
    "docs/evidence/PF-11/limitations.md",
]

for doc in required_docs:
    p = os.path.join(repo_root, doc)
    if not os.path.isfile(p):
        errors.append(f"Required PF-11 document missing: {doc}")

# 2. Authorization and Memberships Modules
authz_dir = os.path.join(repo_root, "apps/api/src/authorization")
memberships_dir = os.path.join(repo_root, "apps/api/src/memberships")

if not os.path.isdir(authz_dir):
    errors.append("Authorization module directory missing: apps/api/src/authorization")
if not os.path.isdir(memberships_dir):
    errors.append("Memberships module directory missing: apps/api/src/memberships")

# 3. Exact Permission Matrix
perm_file = os.path.join(authz_dir, "domain/organization-permission.ts")
if os.path.exists(perm_file):
    with open(perm_file, "r", encoding="utf-8") as f:
        perm_content = f.read()
    if "SupplierRead" not in perm_content or "SupplierCreate" not in perm_content or "MembershipInvite" not in perm_content:
        errors.append("organization-permission.ts must define exact permissions: SupplierRead, SupplierCreate, MembershipInvite")
    if "return permission === OrganizationPermission.SupplierRead;" not in perm_content:
        errors.append("MEMBER role must only possess SupplierRead permission")
else:
    errors.append("organization-permission.ts is missing")

# 4. Cryptographic Token Invariants (32 random bytes, 43 chars Base64URL, 64 chars SHA-256)
token_file = os.path.join(memberships_dir, "domain/invitation-token.ts")
if os.path.exists(token_file):
    with open(token_file, "r", encoding="utf-8") as f:
        token_content = f.read()
    if "randomBytes(32)" not in token_content:
        errors.append("invitation-token.ts must generate 32 random bytes (256 bits entropy)")
    if "base64url" not in token_content:
        errors.append("invitation-token.ts must encode plaintext token as base64url")
    if "sha256" not in token_content:
        errors.append("invitation-token.ts must compute sha256 digest")
else:
    errors.append("invitation-token.ts is missing")

# 5. Schema & Migration Invariants (uuidv7, no plaintext token, partial active unique index, RLS ENABLE + FORCE)
schema_file = os.path.join(repo_root, "packages/database/prisma/schema.prisma")
if os.path.exists(schema_file):
    with open(schema_file, "r", encoding="utf-8") as f:
        schema_content = f.read()
    if "model OrganizationInvitation" not in schema_content:
        errors.append("schema.prisma must declare OrganizationInvitation model")
    if "tokenHash" not in schema_content:
        errors.append("schema.prisma must include tokenHash field in OrganizationInvitation")
    if re.search(r'^\s+token\s+String', schema_content, re.MULTILINE):
        errors.append("schema.prisma must NEVER define a plaintext token field")
    if "@updatedAt" in schema_content:
        errors.append("schema.prisma must not use Prisma @updatedAt")

migration_file = os.path.join(repo_root, "packages/database/prisma/migrations/20260923000000_add_organization_invitations/migration.sql")
if os.path.exists(migration_file):
    with open(migration_file, "r", encoding="utf-8") as f:
        mig_content = f.read()
    if "ENABLE ROW LEVEL SECURITY" not in mig_content or "FORCE ROW LEVEL SECURITY" not in mig_content:
        errors.append("Migration must ENABLE and FORCE ROW LEVEL SECURITY on organization_invitations")
    if "organization_invitations_active_email_key" not in mig_content:
        errors.append("Migration must create organization_invitations_active_email_key partial unique index")
    if "DELETE ON \"organization_invitations\"" in mig_content:
        errors.append("Migration must NOT grant DELETE on organization_invitations to procureflow_app")
    if "RESET ROLE;" not in mig_content:
        errors.append("Migration must execute RESET ROLE;")
else:
    errors.append("20260923000000_add_organization_invitations/migration.sql is missing")

# 6. No Invitation List / Revoke / Member Admin Endpoints (Strict Scope)
org_inv_ctrl = os.path.join(memberships_dir, "presentation/organization-invitations.controller.ts")
accept_inv_ctrl = os.path.join(memberships_dir, "presentation/accept-invitations.controller.ts")
for ctrl_path, name in [(org_inv_ctrl, "OrganizationInvitationsController"), (accept_inv_ctrl, "AcceptInvitationsController")]:
    if os.path.exists(ctrl_path):
        with open(ctrl_path, "r", encoding="utf-8") as f:
            c = f.read()
        if "@Get" in c or "@Delete" in c or "@Patch" in c or "@Put" in c:
            errors.append(f"{name} must NOT define GET, DELETE, PATCH, or PUT routes (out-of-scope)")
    else:
        errors.append(f"{name} is missing")

# 7. No Business Role Dependency on OIDC Claims
jwt_file = os.path.join(repo_root, "apps/api/src/auth/jwt.strategy.ts")
if os.path.exists(jwt_file):
    with open(jwt_file, "r", encoding="utf-8") as f:
        jwt_content = f.read()
    if "realm_access" in jwt_content or "resource_access" in jwt_content:
        errors.append("JwtStrategy must NOT inspect realm_access or resource_access for business authorization")
else:
    errors.append("jwt.strategy.ts is missing")

# 8. Generated Prisma output is untracked
gitignore_file = os.path.join(repo_root, ".gitignore")
if os.path.exists(gitignore_file):
    with open(gitignore_file, "r", encoding="utf-8") as f:
        gi = f.read()
    if "packages/database/src/generated/" not in gi and "src/generated/" not in gi:
        errors.append(".gitignore must ignore generated Prisma client output")

if errors:
    for err in errors:
        print(f"[FAIL] {err}", file=sys.stderr)
    sys.exit(1)
else:
    print("[PASS] PF-11 Organization Authorization and Membership Invitations invariants satisfied.")
EOF
if [ $? -ne 0 ]; then
  FAILED=1
fi

# ------------------------------------------------------------------------------
# 15. PF-12 Idempotency and Audit Infrastructure Invariants
# ------------------------------------------------------------------------------
echo "--- Checking PF-12 Idempotency and Audit Infrastructure invariants ---"
python3 - << 'EOF'
import os
import re
import sys

repo_root = os.environ.get('REPO_ROOT', '.')
failed = False

# Check canonical PF-12 documentation exists
required_docs = [
    ('docs/adr/0012-make-mutations-idempotent-and-auditable.md', 'PF-12 ADR'),
    ('docs/guides/idempotent-http-mutations.md', 'PF-12 operations guide'),
    ('docs/runbooks/idempotency-and-audit-integrity-failure.md', 'PF-12 integrity runbook'),
]

for doc_path, doc_name in required_docs:
    full_path = os.path.join(repo_root, doc_path)
    if not os.path.isfile(full_path):
        print(f"[FAIL] Missing {doc_name}: {doc_path}")
        failed = True

# Check PF-12 migration exists
migration_path = os.path.join(repo_root, 'packages/database/prisma/migrations/20260924000000_add_idempotency_audit/migration.sql')
if not os.path.isfile(migration_path):
    print(f"[FAIL] Missing PF-12 migration: {migration_path}")
    failed = True
else:
    with open(migration_path, 'r') as f:
        migration_sql = f.read()

    # Verify RLS enabled and forced on both tables
    if 'ALTER TABLE "idempotency_records" ENABLE ROW LEVEL SECURITY' not in migration_sql:
        print("[FAIL] PF-12 migration missing: idempotency_records RLS ENABLE")
        failed = True
    if 'ALTER TABLE "idempotency_records" FORCE ROW LEVEL SECURITY' not in migration_sql:
        print("[FAIL] PF-12 migration missing: idempotency_records RLS FORCE")
        failed = True
    if 'ALTER TABLE "audit_log_entries" ENABLE ROW LEVEL SECURITY' not in migration_sql:
        print("[FAIL] PF-12 migration missing: audit_log_entries RLS ENABLE")
        failed = True
    if 'ALTER TABLE "audit_log_entries" FORCE ROW LEVEL SECURITY' not in migration_sql:
        print("[FAIL] PF-12 migration missing: audit_log_entries RLS FORCE")
        failed = True

    # Verify explicit REVOKE on audit_log_entries
    if 'REVOKE UPDATE, DELETE ON TABLE "audit_log_entries" FROM procureflow_app' not in migration_sql:
        print("[FAIL] PF-12 migration missing: explicit REVOKE UPDATE, DELETE on audit_log_entries")
        failed = True

    # Verify no plaintext idempotency key storage (must use key_hash)
    if re.search(r'idempotency_key\s+', migration_sql, re.IGNORECASE):
        print("[FAIL] PF-12 migration has plaintext idempotency_key column (should be key_hash only)")
        failed = True
    if 'key_hash' not in migration_sql:
        print("[FAIL] PF-12 migration missing key_hash column for SHA-256 storage")
        failed = True

# Check Supplier controller requires Idempotency-Key
controller_path = os.path.join(repo_root, 'apps/api/src/suppliers/presentation/suppliers.controller.ts')
if os.path.isfile(controller_path):
    with open(controller_path, 'r') as f:
        controller_content = f.read()
    if '@Header' not in controller_content or 'idempotency-key' not in controller_content.lower():
        print("[FAIL] Supplier controller missing Idempotency-Key header requirement")
        failed = True

# Check operation and action names exist
service_path = os.path.join(repo_root, 'apps/api/src/suppliers/infrastructure/prisma-supplier.repository.ts')
if os.path.isfile(service_path):
    with open(service_path, 'r') as f:
        service_content = f.read()
    if 'supplier.create.v1' not in service_content:
        print("[FAIL] Missing operation name 'supplier.create.v1' in supplier repository")
        failed = True

audit_service_path = os.path.join(repo_root, 'apps/api/src/suppliers/infrastructure/prisma-supplier.repository.ts')
if os.path.isfile(audit_service_path):
    with open(audit_service_path, 'r') as f:
        audit_content = f.read()
    if 'supplier.created' not in audit_content:
        print("[FAIL] Missing audit action 'supplier.created' in supplier repository")
        failed = True

# Verify organization/invitation endpoints NOT retrofitted with idempotency
org_controller = os.path.join(repo_root, 'apps/api/src/organizations/presentation/organizations.controller.ts')
if os.path.isfile(org_controller):
    with open(org_controller, 'r') as f:
        org_content = f.read()
    if 'idempotency' in org_content.lower() or 'IdempotencyService' in org_content:
        print("[FAIL] Organization controller incorrectly retrofitted with idempotency (out of scope)")
        failed = True

invitation_controller = os.path.join(repo_root, 'apps/api/src/memberships/presentation/organization-invitations.controller.ts')
if os.path.isfile(invitation_controller):
    with open(invitation_controller, 'r') as f:
        inv_content = f.read()
    if 'idempotency' in inv_content.lower() or 'IdempotencyService' in inv_content:
        print("[FAIL] Invitation controller incorrectly retrofitted with idempotency (out of scope)")
        failed = True

# Verify generated Prisma client is gitignored
gitignore_path = os.path.join(repo_root, '.gitignore')
if os.path.isfile(gitignore_path):
    with open(gitignore_path, 'r') as f:
        gitignore_content = f.read()
    if 'src/generated/' not in gitignore_content and 'generated/' not in gitignore_content:
        print("[FAIL] Generated Prisma client not properly excluded in .gitignore")
        failed = True

if failed:
    print("[FAIL] PF-12 Idempotency and Audit Infrastructure invariants NOT satisfied")
    sys.exit(1)
else:
    print("[PASS] PF-12 Idempotency and Audit Infrastructure invariants satisfied.")

EOF
if [ $? -ne 0 ]; then
  FAILED=1
fi

# ------------------------------------------------------------------------------
# 16. Final Decision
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
