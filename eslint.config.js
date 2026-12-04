// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  {
    // `server/` is its own Node project with its own typecheck and tests (server/package.json).
    ignores: ["dist/*", ".upgrade-backup/*", "coverage/*", "server/*"],
  },
  {
    // Test suites + Jest config run under Node with Jest globals.
    files: ["__tests__/**/*", "jest.setup.js", "jest.config.js"],
    languageOptions: {
      globals: {
        jest: "readonly",
        describe: "readonly",
        it: "readonly",
        test: "readonly",
        expect: "readonly",
        beforeEach: "readonly",
        afterEach: "readonly",
        beforeAll: "readonly",
        afterAll: "readonly",
        require: "readonly",
        module: "writable",
        __dirname: "readonly",
      },
    },
  },
  {
    // Build-time scripts (e.g. the post-export metadata injector) run as
    // plain Node/CommonJS, never bundled for the app itself.
    files: ["scripts/**/*"],
    languageOptions: {
      globals: {
        require: "readonly",
        module: "writable",
        __dirname: "readonly",
        process: "readonly",
        console: "readonly",
      },
    },
  },
]);
