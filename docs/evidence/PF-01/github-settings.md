=================================================================
ProcureFlow Repository Governance Application
Target repository: styxali/procureflow
=================================================================

--> 1. Querying current repository settings for styxali/procureflow...
{"deleteBranchOnMerge":true,"mergeCommitAllowed":false,"nameWithOwner":"styxali/procureflow","rebaseMergeAllowed":false,"squashMergeAllowed":true,"visibility":"PRIVATE"}

--> 2. Applying supported repository settings to styxali/procureflow...
       - Enable squash merge
       - Disable merge commits
       - Disable rebase merge
       - Delete head branches on merge

--> 3. Verifying updated repository settings for styxali/procureflow...
{"deleteBranchOnMerge":true,"mergeCommitAllowed":false,"nameWithOwner":"styxali/procureflow","rebaseMergeAllowed":false,"squashMergeAllowed":true,"visibility":"PRIVATE"}

--> 4. Validating local ruleset definition (/Users/dev/Desktop/Ali/Projects/procureflow/.github/rulesets/main.json)...
       Ruleset JSON syntax is valid.

--> 5. Checking ruleset availability on GitHub for styxali/procureflow...

=================================================================
[NOTICE] POLICY-ONLY MODE: GitHub Ruleset enforcement is unavailable.
The repository is currently private under an account tier that does
not support branch ruleset enforcement (HTTP 403 / upgrade required).

Observed GitHub response:
{"message":"Upgrade to GitHub Pro or make this repository public to enable this feature.","documentation_url":"https://docs.github.com/rest/repos/rules#get-all-repository-rulesets","status":"403"}gh: Upgrade to GitHub Pro or make this repository public to enable this feature. (HTTP 403)

Desired ruleset remains versioned in source control:
  .github/rulesets/main.json

Enforcement is deferred until GitHub supports rulesets for this repo.
Supported repository settings above were successfully applied.
=================================================================

Repository governance application complete.
