const baseConfig = require("../../jest.base.cjs");

/** @type {import('jest').Config} */
module.exports = {
  ...baseConfig,
  displayName: "@procureflow/config",
  rootDir: ".",
};
