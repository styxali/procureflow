## Problem / Context

<!-- State the problem, missing capability, defect, or operational requirement. Link the associated issue. -->
Refs #

## Outcome

<!-- State what becomes observable or verifiable after this PR is merged. -->

## Scope

### Included
-

### Explicitly Excluded
-

## Authority and Invariants

<!-- Define authoritative store, allowed state transitions, and boundaries UI/broker/cache/AI cannot cross. -->

## Architecture and Design

<!-- Describe architectural impact, component interaction, and layer dependencies. -->

## Contracts (Mark N/A if not applicable)

- **HTTP**:
- **Database**:
- **Events / Messages**:
- **Schemas / Versions**:
- **Configuration**:

## Failure Modes (Mark N/A if not applicable)

- **Duplicate input / replay**:
- **Stale / concurrent update**:
- **Timeout**:
- **Dependency failure / outage**:
- **Partial result / crash recovery**:

## Security and Tenant Isolation

- **Authentication**:
- **Authorization**:
- **Tenant isolation / RLS impact**:
- **Secrets / sensitive data handling**:
- **Negative security tests**:

## Observability

- **Logs**:
- **Metrics**:
- **Traces & correlation/causation IDs**:
- **High-cardinality / sensitive exclusions**:

## Test and Verification Evidence

### Local / Unit Tests
-

### Integration / Contract Tests
-

### Concurrency / Failure / Negative Drills
-

### Benchmark Evidence (Mark N/A unless making a performance claim)
- N/A

## Data and Migration Compatibility (Mark N/A if not applicable)

- **Schema changes**:
- **Migration & lock analysis**:
- **Rollback / containment strategy**:

## Engineering Review and Verification Record

- **Implementation plan review**:
- **Decision sign-off**:
- **Counter-verification**:
- **Risk and failure-mode review**:
- **Finding triage & resolution**:

## Review Findings and Resolution (Mark N/A if not applicable)

<!-- Record review findings and their resolution: ACCEPTED, REJECTED WITH REASON, or DEFERRED WITH LINKED ISSUE. -->
- N/A

## Limitations and Deferred Work

<!-- State explicitly what this PR does NOT implement and what is deferred to future issues. -->

## Reviewer Focus

<!-- List 2-4 critical questions or boundaries the reviewer should scrutinize. -->

## Post-Merge Verification

<!-- Describe exact commands or checks to execute on main post-merge before closing the issue. -->

## Checklist

- [ ] Issue intent matches the PR outcome.
- [ ] Scope is strictly bounded.
- [ ] Authority and invariants are explicit.
- [ ] Tests and verification were actually executed.
- [ ] Failure paths and negative behaviors were evaluated.
- [ ] Security and tenant isolation boundaries were verified.
- [ ] Observability additions are non-critical to business correctness.
- [ ] Review findings were explicitly triaged (ACCEPTED / REJECTED / DEFERRED).
- [ ] No secrets, private credentials, or temporary files are committed.
- [ ] PR title follows Conventional Commits and is suitable as the squash commit subject on `main`.
