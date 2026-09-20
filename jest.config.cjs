const baseConfig = require("./jest.base.cjs");

/** @type {import('jest').Config} */
module.exports = {
  ...baseConfig,
  projects: ["<rootDir>/packages/*", "<rootDir>/apps/*"],
  collectCoverageFrom: [
    "<rootDir>/packages/*/src/**/*.ts",
    "<rootDir>/apps/*/src/**/*.ts",
    "!<rootDir>/**/src/**/*.spec.ts",
    "!<rootDir>/**/src/**/*.test.ts",
    "!<rootDir>/**/src/**/*.e2e-spec.ts",
    "!<rootDir>/**/src/**/*.d.ts",
    "!<rootDir>/**/src/generated/**",
    "!<rootDir>/apps/api/src/main.ts",
  ],
  coverageDirectory: "<rootDir>/coverage",
  coverageReporters: ["text", "lcov", "json-summary"],
  coverageThreshold: {
    global: {
      branches: 100,
      functions: 100,
      lines: 100,
      statements: 100,
    },
  },
};
