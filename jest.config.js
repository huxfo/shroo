// Test runner for Shroo. Uses `jest-expo` — the Expo-maintained preset that wires
// up the React Native transform, the RN/Expo module mocks, and the right
// environment for SDK 57 / RN 0.86. Run with `npm test`.
/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  // Only our own suites — never node_modules.
  testMatch: ['<rootDir>/__tests__/**/*.test.{ts,tsx}'],
  // `.upgrade-backup/` holds a copy of the pre-SDK-57 project — keep Jest out of it.
  modulePathIgnorePatterns: ['<rootDir>/.upgrade-backup/'],
  // No global clear/reset/restore of mocks: the in-memory AsyncStorage mock needs
  // to keep its implementation. Suites reset state explicitly (resetStorage,
  // restore() from breakStorageIO).
  collectCoverageFrom: [
    'constants/**/*.{ts,tsx}',
    'contexts/**/*.{ts,tsx}',
    'hooks/**/*.{ts,tsx}',
    '!constants/**/*.json',
    '!**/*.d.ts',
  ],
};
