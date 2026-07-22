# Shared Packages
This directory contains explicitly versioned internal workspace packages.
Planned packages:
- `contracts`;
- `database`;
- `observability`;
- `testing`;
- `config`.
Shared packages must not become dumping grounds.
A shared package needs:
- a clear owner;
- a narrow responsibility;
- an explicit public API;
- declared dependencies;
- independent tests where behavior exists.
Internal dependencies will use the `workspace:` protocol.
