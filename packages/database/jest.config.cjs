const baseConfig = require("../../jest.base.cjs");

/** @type {import('jest').Config} */
module.exports = {
  ...baseConfig,
  displayName: "@procureflow/database",
  rootDir: ".",
  testTimeout: 60000,
  collectCoverageFrom: [
    "src/**/*.ts",
    "!src/**/*.spec.ts",
    "!src/**/*.test.ts",
    "!src/**/*.e2e-spec.ts",
    "!src/**/*.d.ts",
    "!src/generated/**",
  ],
};
