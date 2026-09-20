#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_NAME="$(basename "$0")"
REPO=""
OUT_DIR=""
GITHUB_API_VERSION="2026-03-10"

usage() {
  cat <<USAGE
Usage: $SCRIPT_NAME [options]

Options:
  --repo OWNER/REPO   GitHub repository to inspect. Defaults to the current repo.
  --output DIR        Output directory. Defaults to <git-root>/.repo-audit.
  -h, --help          Show this help.

The exporter is read-only against Git/GitHub. Generated audit data should normally
remain ignored with:

  .repo-audit/
USAGE
}

fail() {
  printf 'ERROR: %s\n' "$*" >&2
  exit 1
}

need_cmd() {
  command -v "$1" >/dev/null 2>&1 || fail "required command not found: $1"
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --repo)
      [ "$#" -ge 2 ] || fail "--repo requires OWNER/REPO"
      REPO="$2"
      shift 2
      ;;
    --output)
      [ "$#" -ge 2 ] || fail "--output requires a directory"
      OUT_DIR="$2"
      shift 2
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      fail "unknown argument: $1"
      ;;
  esac
done

need_cmd git
need_cmd gh
need_cmd jq

gh auth status >/dev/null 2>&1 || fail "GitHub CLI is not authenticated; run: gh auth login"

LOCAL_GIT_AVAILABLE=0
GIT_ROOT=""
if GIT_ROOT="$(git rev-parse --show-toplevel 2>/dev/null)"; then
  LOCAL_GIT_AVAILABLE=1
fi

if [ -z "$REPO" ]; then
  [ "$LOCAL_GIT_AVAILABLE" -eq 1 ] || fail "not inside a Git repository; pass --repo OWNER/REPO"
  REPO="$(gh repo view --json nameWithOwner --jq '.nameWithOwner' 2>/dev/null)" || \
    fail "could not resolve GitHub repository from the current checkout"
fi

case "$REPO" in
  */*) ;;
  *) fail "invalid --repo value '$REPO'; expected OWNER/REPO" ;;
esac

gh repo view "$REPO" --json nameWithOwner >/dev/null 2>&1 || \
  fail "cannot access GitHub repository: $REPO"

if [ -z "$OUT_DIR" ]; then
  if [ "$LOCAL_GIT_AVAILABLE" -eq 1 ]; then
    OUT_DIR="$GIT_ROOT/.repo-audit"
  else
    OUT_DIR="$(pwd)/.repo-audit"
  fi
fi

case "$OUT_DIR" in
  /*) ;;
  *) OUT_DIR="$(pwd)/$OUT_DIR" ;;
esac

case "$OUT_DIR" in
  /|"$HOME"|"$GIT_ROOT") fail "refusing unsafe output directory: $OUT_DIR" ;;
esac

MARKER="$OUT_DIR/.repository-audit-output"
if [ -e "$OUT_DIR" ]; then
  [ -d "$OUT_DIR" ] || fail "output path exists and is not a directory: $OUT_DIR"
  [ -f "$MARKER" ] || fail "refusing to overwrite unmarked directory: $OUT_DIR"
  find "$OUT_DIR" -mindepth 1 ! -name '.repository-audit-output' -exec rm -rf {} +
else
  mkdir -p "$OUT_DIR"
  : > "$MARKER"
fi

TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/repo-audit.XXXXXX")"
cleanup() {
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT INT TERM

LOG_FILE="$OUT_DIR/audit.log"
: > "$LOG_FILE"

log() {
  printf '%s\n' "$*" | tee -a "$LOG_FILE"
}

sanitize_json_file() {
  file="$1"
  tmp="$TMP_DIR/sanitize.json"
  jq 'walk(if type == "object" then del(.temp_clone_token) else . end)' "$file" > "$tmp"
  mv "$tmp" "$file"
}

api_one() {
  endpoint="$1"
  output="$2"
  error_file="$TMP_DIR/api-error.txt"
  : > "$error_file"
  if gh api -H "X-GitHub-Api-Version: $GITHUB_API_VERSION" "$endpoint" > "$output" 2> "$error_file"; then
    sanitize_json_file "$output"
    return 0
  fi
  error_text="$(cat "$error_file")"
  jq -n --arg endpoint "$endpoint" --arg error "$error_text" \
    '{available:false, endpoint:$endpoint, error:$error}' > "$output"
  printf 'OPTIONAL API FAILED: %s :: %s\n' "$endpoint" "$error_text" >> "$LOG_FILE"
}

api_list() {
  endpoint="$1"
  output="$2"
  raw_file="$TMP_DIR/pages.json"
  error_file="$TMP_DIR/api-error.txt"
  : > "$raw_file"
  : > "$error_file"
  if gh api --paginate -H "X-GitHub-Api-Version: $GITHUB_API_VERSION" "$endpoint" > "$raw_file" 2> "$error_file"; then
    if [ -s "$raw_file" ]; then
      jq -s 'add // []' "$raw_file" > "$output"
    else
      printf '[]\n' > "$output"
    fi
    sanitize_json_file "$output"
    return 0
  fi
  error_text="$(cat "$error_file")"
  jq -n --arg endpoint "$endpoint" --arg error "$error_text" \
    '{available:false, endpoint:$endpoint, error:$error}' > "$output"
  printf 'OPTIONAL API FAILED: %s :: %s\n' "$endpoint" "$error_text" >> "$LOG_FILE"
}

api_object_pages() {
  endpoint="$1"
  array_field="$2"
  output="$3"
  raw_file="$TMP_DIR/object-pages.ndjson"
  error_file="$TMP_DIR/api-error.txt"
  : > "$raw_file"
  : > "$error_file"
  if gh api --paginate -H "X-GitHub-Api-Version: $GITHUB_API_VERSION" "$endpoint" --jq ".$array_field[]" > "$raw_file" 2> "$error_file"; then
    if [ -s "$raw_file" ]; then
      jq -s '.' "$raw_file" > "$output"
    else
      printf '[]\n' > "$output"
    fi
    sanitize_json_file "$output"
    return 0
  fi
  error_text="$(cat "$error_file")"
  jq -n --arg endpoint "$endpoint" --arg error "$error_text" \
    '{available:false, endpoint:$endpoint, error:$error}' > "$output"
  printf 'OPTIONAL API FAILED: %s :: %s\n' "$endpoint" "$error_text" >> "$LOG_FILE"
}

graphql_issue_links() {
  issue_number="$1"
  output="$2"
  error_file="$TMP_DIR/graphql-error.txt"
  : > "$error_file"
  if gh api graphql \
    -f owner="$OWNER" \
    -f name="$REPO_NAME" \
    -F number="$issue_number" \
    -f query='query($owner:String!,$name:String!,$number:Int!){repository(owner:$owner,name:$name){issue(number:$number){id number url state closedByPullRequestsReferences(first:100){nodes{number title url state merged mergedAt}}}}}' \
    > "$output" 2> "$error_file"; then
    sanitize_json_file "$output"
    return 0
  fi
  error_text="$(cat "$error_file")"
  jq -n --arg issue "$issue_number" --arg error "$error_text" \
    '{available:false, issue_number:$issue, error:$error}' > "$output"
  printf 'OPTIONAL GRAPHQL FAILED: issue %s :: %s\n' "$issue_number" "$error_text" >> "$LOG_FILE"
}

append_json_with_number() {
  kind="$1"
  number="$2"
  source_file="$3"
  target_ndjson="$4"
  jq --arg kind "$kind" --argjson number "$number" \
    'if type == "array" then .[] | . + {audit_kind:$kind, audit_number:$number} else . + {audit_kind:$kind, audit_number:$number} end' \
    "$source_file" >> "$target_ndjson"
}

GENERATED_AT="$(date -u '+%Y-%m-%dT%H:%M:%SZ')"
OWNER="${REPO%%/*}"
REPO_NAME="${REPO#*/}"

log "Repository audit: $REPO"
log "Output: $OUT_DIR"
log "Generated: $GENERATED_AT"

api_one "repos/$REPO" "$OUT_DIR/repo.json"
DEFAULT_BRANCH="$(jq -r '.default_branch // empty' "$OUT_DIR/repo.json")"
[ -n "$DEFAULT_BRANCH" ] || fail "could not determine default branch for $REPO"

api_one "rate_limit" "$OUT_DIR/rate-limit.json"
api_list "repos/$REPO/labels?per_page=100" "$OUT_DIR/labels.json"
api_list "repos/$REPO/milestones?state=all&per_page=100" "$OUT_DIR/milestones.json"
api_list "repos/$REPO/branches?per_page=100" "$OUT_DIR/branches.json"
api_list "repos/$REPO/tags?per_page=100" "$OUT_DIR/tags.json"
api_list "repos/$REPO/releases?per_page=100" "$OUT_DIR/releases.json"
api_object_pages "repos/$REPO/actions/workflows?per_page=100" "workflows" "$OUT_DIR/workflows.json"
api_object_pages "repos/$REPO/actions/runs?per_page=100" "workflow_runs" "$OUT_DIR/runs.json"

mkdir -p "$OUT_DIR/settings"
api_list "repos/$REPO/rulesets?per_page=100" "$OUT_DIR/settings/rulesets.json"
api_one "repos/$REPO/branches/$DEFAULT_BRANCH/protection" "$OUT_DIR/settings/default-branch-protection.json"
api_one "repos/$REPO/actions/permissions" "$OUT_DIR/settings/actions-permissions.json"
api_one "repos/$REPO/actions/permissions/workflow" "$OUT_DIR/settings/workflow-permissions.json"
api_one "repos/$REPO/actions/permissions/selected-actions" "$OUT_DIR/settings/selected-actions.json"

api_list "repos/$REPO/issues?state=all&per_page=100" "$TMP_DIR/issues-and-prs.json"
jq '[.[] | select(has("pull_request") | not)]' "$TMP_DIR/issues-and-prs.json" > "$OUT_DIR/issues.json"
api_list "repos/$REPO/pulls?state=all&per_page=100&sort=created&direction=asc" "$OUT_DIR/prs.json"
api_list "repos/$REPO/issues/comments?per_page=100&sort=created&direction=asc" "$OUT_DIR/comments.json"
api_list "repos/$REPO/pulls/comments?per_page=100&sort=created&direction=asc" "$OUT_DIR/pr-review-comments.json"
api_list "repos/$REPO/issues/events?per_page=100" "$OUT_DIR/issue-events.json"

mkdir -p "$OUT_DIR/issue-timelines" "$OUT_DIR/development-links" "$OUT_DIR/issue-links"
ISSUE_TIMELINES_NDJSON="$TMP_DIR/issue-timelines.ndjson"
: > "$ISSUE_TIMELINES_NDJSON"

jq -r '.[].number' "$OUT_DIR/issues.json" | while IFS= read -r issue_number; do
  [ -n "$issue_number" ] || continue

  timeline_file="$OUT_DIR/issue-timelines/issue-$issue_number.json"
  api_list "repos/$REPO/issues/$issue_number/timeline?per_page=100" "$timeline_file"
  append_json_with_number "issue_timeline" "$issue_number" "$timeline_file" "$ISSUE_TIMELINES_NDJSON"

  development_file="$OUT_DIR/development-links/issue-$issue_number.txt"
  if gh issue develop "$issue_number" --repo "$REPO" --list > "$development_file" 2> "$TMP_DIR/develop-error.txt"; then
    :
  else
    printf 'Unavailable: %s\n' "$(cat "$TMP_DIR/develop-error.txt")" > "$development_file"
  fi

  graphql_issue_links "$issue_number" "$OUT_DIR/issue-links/issue-$issue_number.json"
done

if [ -s "$ISSUE_TIMELINES_NDJSON" ]; then
  jq -s '.' "$ISSUE_TIMELINES_NDJSON" > "$OUT_DIR/issue-timelines.json"
else
  printf '[]\n' > "$OUT_DIR/issue-timelines.json"
fi

mkdir -p "$OUT_DIR/pr-details"
PR_DETAILS_NDJSON="$TMP_DIR/pr-details.ndjson"
PR_REVIEWS_NDJSON="$TMP_DIR/pr-reviews.ndjson"
PR_COMMITS_NDJSON="$TMP_DIR/pr-commits.ndjson"
PR_FILES_NDJSON="$TMP_DIR/pr-files.ndjson"
PR_TIMELINES_NDJSON="$TMP_DIR/pr-timelines.ndjson"
: > "$PR_DETAILS_NDJSON"
: > "$PR_REVIEWS_NDJSON"
: > "$PR_COMMITS_NDJSON"
: > "$PR_FILES_NDJSON"
: > "$PR_TIMELINES_NDJSON"

jq -r '.[].number' "$OUT_DIR/prs.json" | while IFS= read -r pr_number; do
  [ -n "$pr_number" ] || continue

  detail_file="$OUT_DIR/pr-details/pr-$pr_number.json"
  reviews_file="$OUT_DIR/pr-details/pr-$pr_number-reviews.json"
  commits_file="$OUT_DIR/pr-details/pr-$pr_number-commits.json"
  files_file="$OUT_DIR/pr-details/pr-$pr_number-files.json"
  timeline_file="$OUT_DIR/pr-details/pr-$pr_number-timeline.json"

  api_one "repos/$REPO/pulls/$pr_number" "$detail_file"
  api_list "repos/$REPO/pulls/$pr_number/reviews?per_page=100" "$reviews_file"
  api_list "repos/$REPO/pulls/$pr_number/commits?per_page=100" "$commits_file"
  api_list "repos/$REPO/pulls/$pr_number/files?per_page=100" "$files_file"
  api_list "repos/$REPO/issues/$pr_number/timeline?per_page=100" "$timeline_file"

  append_json_with_number "pr_detail" "$pr_number" "$detail_file" "$PR_DETAILS_NDJSON"
  append_json_with_number "pr_review" "$pr_number" "$reviews_file" "$PR_REVIEWS_NDJSON"
  append_json_with_number "pr_commit" "$pr_number" "$commits_file" "$PR_COMMITS_NDJSON"
  append_json_with_number "pr_file" "$pr_number" "$files_file" "$PR_FILES_NDJSON"
  append_json_with_number "pr_timeline" "$pr_number" "$timeline_file" "$PR_TIMELINES_NDJSON"
done

for pair in \
  "$PR_DETAILS_NDJSON:$OUT_DIR/pr-details.json" \
  "$PR_REVIEWS_NDJSON:$OUT_DIR/pr-reviews.json" \
  "$PR_COMMITS_NDJSON:$OUT_DIR/pr-commits.json" \
  "$PR_FILES_NDJSON:$OUT_DIR/pr-files.json" \
  "$PR_TIMELINES_NDJSON:$OUT_DIR/pr-timelines.json"
do
  source_file="${pair%%:*}"
  target_file="${pair#*:}"
  if [ -s "$source_file" ]; then
    jq -s '.' "$source_file" > "$target_file"
  else
    printf '[]\n' > "$target_file"
  fi
done

mkdir -p "$OUT_DIR/projects"
if gh project list --owner "$OWNER" --format json > "$OUT_DIR/projects/owner-projects.json" 2> "$TMP_DIR/projects-error.txt"; then
  sanitize_json_file "$OUT_DIR/projects/owner-projects.json"
else
  jq -n --arg owner "$OWNER" --arg error "$(cat "$TMP_DIR/projects-error.txt")" \
    '{available:false, owner:$owner, error:$error}' > "$OUT_DIR/projects/owner-projects.json"
  printf 'OPTIONAL COMMAND FAILED: gh project list --owner %s :: %s\n' "$OWNER" "$(cat "$TMP_DIR/projects-error.txt")" >> "$LOG_FILE"
fi

mkdir -p "$OUT_DIR/local-git"
if [ "$LOCAL_GIT_AVAILABLE" -eq 1 ]; then
  (cd "$GIT_ROOT" && git status --short --branch) > "$OUT_DIR/local-git/status.txt"
  (cd "$GIT_ROOT" && git remote -v) > "$OUT_DIR/local-git/remotes.txt"
  (cd "$GIT_ROOT" && git branch -a -vv) > "$OUT_DIR/local-git/branches.txt"
  (cd "$GIT_ROOT" && git log --all --graph --decorate --date=iso-strict \
    --pretty=format:'%h%x09%H%x09%ad%x09%an%x09%ae%x09%d%x09%s' -n 1000) > "$OUT_DIR/local-git/history.txt"
  (cd "$GIT_ROOT" && git tag -n) > "$OUT_DIR/local-git/tags.txt"
  (cd "$GIT_ROOT" && git ls-remote --heads origin) > "$OUT_DIR/local-git/remote-heads.txt" 2> "$TMP_DIR/ls-remote-error.txt" || \
    printf 'Unavailable: %s\n' "$(cat "$TMP_DIR/ls-remote-error.txt")" > "$OUT_DIR/local-git/remote-heads.txt"
else
  printf 'No local Git checkout was available.\n' > "$OUT_DIR/local-git/README.txt"
fi

GH_VERSION="$(gh --version | head -n 1)"
GIT_VERSION="$(git --version)"
JQ_VERSION="$(jq --version)"
LOCAL_HEAD=""
LOCAL_BRANCH=""
if [ "$LOCAL_GIT_AVAILABLE" -eq 1 ]; then
  LOCAL_HEAD="$(git -C "$GIT_ROOT" rev-parse HEAD)"
  LOCAL_BRANCH="$(git -C "$GIT_ROOT" branch --show-current)"
fi

jq -n \
  --arg generatedAt "$GENERATED_AT" \
  --arg repository "$REPO" \
  --arg owner "$OWNER" \
  --arg name "$REPO_NAME" \
  --arg defaultBranch "$DEFAULT_BRANCH" \
  --arg outputDirectory "$OUT_DIR" \
  --arg ghVersion "$GH_VERSION" \
  --arg gitVersion "$GIT_VERSION" \
  --arg jqVersion "$JQ_VERSION" \
  --arg localHead "$LOCAL_HEAD" \
  --arg localBranch "$LOCAL_BRANCH" \
  --argjson localGitAvailable "$LOCAL_GIT_AVAILABLE" \
  '{generatedAt:$generatedAt,repository:$repository,owner:$owner,name:$name,defaultBranch:$defaultBranch,outputDirectory:$outputDirectory,tools:{gh:$ghVersion,git:$gitVersion,jq:$jqVersion},localGit:{available:($localGitAvailable == 1),head:$localHead,branch:$localBranch}}' \
  > "$OUT_DIR/manifest.json"

{
  printf 'kind\tnumber\tstate\tcreated_at\tclosed_or_merged_at\ttitle\turl\n'
  jq -r '.[] | ["issue", (.number|tostring), .state, .created_at, (.closed_at // ""), .title, .html_url] | @tsv' "$OUT_DIR/issues.json"
  jq -r '.[] | ["pr", (.number|tostring), .state, .created_at, (.merged_at // .closed_at // ""), .title, .html_url] | @tsv' "$OUT_DIR/prs.json"
} | {
  IFS= read -r header
  printf '%s\n' "$header"
  sort -t "$(printf '\t')" -k4,4
} > "$OUT_DIR/timeline.tsv"

ISSUE_TOTAL="$(jq 'length' "$OUT_DIR/issues.json")"
ISSUE_OPEN="$(jq '[.[] | select(.state == "open")] | length' "$OUT_DIR/issues.json")"
ISSUE_CLOSED="$(jq '[.[] | select(.state == "closed")] | length' "$OUT_DIR/issues.json")"
PR_TOTAL="$(jq 'length' "$OUT_DIR/prs.json")"
PR_OPEN="$(jq '[.[] | select(.state == "open")] | length' "$OUT_DIR/prs.json")"
PR_MERGED="$(jq '[.[] | select(.merged_at != null)] | length' "$OUT_DIR/prs.json")"
PR_CLOSED_UNMERGED="$(jq '[.[] | select(.state == "closed" and .merged_at == null)] | length' "$OUT_DIR/prs.json")"
LABEL_TOTAL="$(jq 'if type == "array" then length else 0 end' "$OUT_DIR/labels.json")"
BRANCH_TOTAL="$(jq 'if type == "array" then length else 0 end' "$OUT_DIR/branches.json")"
RUN_TOTAL="$(jq 'if type == "array" then length else 0 end' "$OUT_DIR/runs.json")"

cat > "$OUT_DIR/summary.md" <<SUMMARY
# Repository Audit Summary

- Repository: \`$REPO\`
- Generated: \`$GENERATED_AT\`
- Default branch: \`$DEFAULT_BRANCH\`
- Output directory: \`$OUT_DIR\`

## Inventory

- Issues: $ISSUE_TOTAL total / $ISSUE_OPEN open / $ISSUE_CLOSED closed
- Pull requests: $PR_TOTAL total / $PR_OPEN open / $PR_MERGED merged / $PR_CLOSED_UNMERGED closed-unmerged
- Labels: $LABEL_TOTAL
- GitHub branches: $BRANCH_TOTAL
- Exported Actions runs: $RUN_TOTAL

## Important files

- \`repo.json\` — sanitized repository metadata and merge settings
- \`labels.json\` — complete label inventory
- \`issues.json\` — issue metadata and bodies
- \`issue-links/\` — GraphQL linked/closing PR relationships for each issue
- \`prs.json\` / \`pr-details.json\` — pull request metadata
- \`issue-events.json\` / \`issue-timelines.json\` — issue history
- \`development-links/\` — currently connected issue branches reported by GitHub CLI
- \`comments.json\` — issue/PR conversation comments
- \`pr-reviews.json\` / \`pr-review-comments.json\` — review history
- \`pr-commits.json\` / \`pr-files.json\` — PR commit/file history
- \`runs.json\` / \`workflows.json\` — GitHub Actions metadata
- \`settings/\` — rulesets, branch protection, and Actions permissions where accessible
- \`timeline.tsv\` — compact chronological issue/PR index
- \`local-git/\` — local refs and up to 1000 history entries when available
- \`security-scan.txt\` — fail-closed sensitive-output scan
- \`audit.log\` — optional API failures or permission limitations

## Safety

Known temporary clone-token fields are stripped from API responses before they are written.
The exporter also fails if sensitive-looking token/private-key patterns remain in the output.
Generated audit data should remain gitignored.
SUMMARY

cat > "$OUT_DIR/README.txt" <<README
Repository audit export for: $REPO
Generated: $GENERATED_AT

This directory is generated data. Do not commit it by default.
Recommended .gitignore entry:

.repo-audit/

Regenerate with:
  scripts/github/export-repository-audit.sh
README

SENSITIVE_MATCHES="$TMP_DIR/sensitive-matches.txt"
: > "$SENSITIVE_MATCHES"
grep -RInE \
  --exclude='._*' \
  --exclude='security-scan.txt' \
  '(temp_clone_token|github_pat_[A-Za-z0-9_]+|gh[pousr]_[A-Za-z0-9_]+|-----BEGIN (RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----)' \
  "$OUT_DIR" > "$SENSITIVE_MATCHES" || true

if [ -s "$SENSITIVE_MATCHES" ]; then
  cp "$SENSITIVE_MATCHES" "$OUT_DIR/security-scan.txt"
  fail "sensitive-looking content remains in audit output; see $OUT_DIR/security-scan.txt"
fi

printf 'PASS: no known token/private-key patterns detected in generated audit output.\n' > "$OUT_DIR/security-scan.txt"

log "Audit complete."
log "Summary: $OUT_DIR/summary.md"
log "Upload the .repo-audit directory (or archive it) when you want the repository story reviewed."
