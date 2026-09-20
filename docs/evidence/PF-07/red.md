# PF-07 RED Test Failure Record

Prior to implementing the organizations vertical slice components and application configuration boundary, unit tests were created and executed to prove test validity and establish the RED baseline.

## Command Executed

```bash
$ export PATH="$HOME/.nvm/versions/node/v24.18.0/bin:$PATH"
$ pnpm test apps/api/src/organizations
```

## Output

```text
$ jest apps/api/src/organizations
FAIL @procureflow/api apps/api/src/organizations/domain/organization.entity.spec.ts
  ● Test suite failed to run

    Configuration error:

    Could not locate module ./organization.entity.js mapped as:
    $1.

      at createNoMappedModuleFoundError (../../node_modules/.pnpm/jest-resolve@30.5.1/node_modules/jest-resolve/build/index.js:1322:17)
      at Object.<anonymous> (src/organizations/domain/organization.entity.spec.ts:5:29)

FAIL @procureflow/api apps/api/src/organizations/application/create-organization.service.spec.ts
  ● Test suite failed to run

    Configuration error:

    Could not locate module ../domain/organization.entity.js mapped as:
    $1.

      at createNoMappedModuleFoundError (../../node_modules/.pnpm/jest-resolve@30.5.1/node_modules/jest-resolve/build/index.js:1322:17)
      at Object.<anonymous> (src/organizations/application/create-organization.service.spec.ts:5:29)

FAIL @procureflow/api apps/api/src/organizations/infrastructure/prisma-organization.repository.spec.ts
  ● Test suite failed to run

    Configuration error:

    Could not locate module ../domain/organization.entity.js mapped as:
    $1.

      at createNoMappedModuleFoundError (../../node_modules/.pnpm/jest-resolve@30.5.1/node_modules/jest-resolve/build/index.js:1322:17)
      at Object.<anonymous> (src/organizations/infrastructure/prisma-organization.repository.spec.ts:6:29)

FAIL @procureflow/api apps/api/src/organizations/presentation/create-organization.dto.spec.ts
  ● Test suite failed to run

    Configuration error:

    Could not locate module ./create-organization.dto.js mapped as:
    $1.

      at createNoMappedModuleFoundError (../../node_modules/.pnpm/jest-resolve@30.5.1/node_modules/jest-resolve/build/index.js:1322:17)
      at Object.<anonymous> (src/organizations/presentation/create-organization.dto.spec.ts:7:32)

FAIL @procureflow/api apps/api/src/organizations/presentation/organizations.controller.spec.ts
  ● Test suite failed to run

    Configuration error:

    Could not locate module ../domain/organization.entity.js mapped as:
    $1.

      at createNoMappedModuleFoundError (../../node_modules/.pnpm/jest-resolve@30.5.1/node_modules/jest-resolve/build/index.js:1322:17)
      at Object.<anonymous> (src/organizations/presentation/organizations.controller.spec.ts:6:29)

Test Suites: 5 failed, 5 total
Tests:       0 total
Snapshots:   0 total
Time:        0.815 s
Ran all test suites matching apps/api/src/organizations.
```

Exit code: 1 (as expected in RED phase).
