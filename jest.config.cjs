const baseConfig = require("./jest.base.cjs");

/** @type {import('jest').Config} */
module.exports = {
  ...baseConfig,
  projects: ["<rootDir>/packages/*"],
  collectCoverageFrom: [
    "<rootDir>/packages/*/src/**/*.ts",
    "!<rootDir>/packages/*/src/**/*.spec.ts",
    "!<rootDir>/packages/*/src/**/*.test.ts",
    "!<rootDir>/packages/*/src/**/*.d.ts",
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
