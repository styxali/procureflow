const baseConfig = require("../../jest.base.cjs");

/** @type {import('jest').Config} */
module.exports = {
  ...baseConfig,
  displayName: "@procureflow/api",
  rootDir: ".",
  testMatch: ["<rootDir>/test/**/*.e2e-spec.ts", "<rootDir>/src/**/*.spec.ts"],
  collectCoverageFrom: [
    "<rootDir>/src/**/*.ts",
    "!<rootDir>/src/**/*.spec.ts",
    "!<rootDir>/src/**/*.d.ts",
    "!<rootDir>/src/main.ts",
  ],
};
