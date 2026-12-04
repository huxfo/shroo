/* eslint-env node, jest */

// Persisted state: use the official in-memory AsyncStorage mock. Each test file
// gets a fresh store via `AsyncStorage.clear()` in a beforeEach (see helpers).
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// expo-video / expo-image pull native modules that aren't present under Jest.
// The logic suites don't touch them, but a stray transitive import shouldn't
// crash a run.
jest.mock('expo-video', () => ({
  useVideoPlayer: () => ({
    play: () => {},
    pause: () => {},
    addListener: () => ({ remove: () => {} }),
    release: () => {},
    loop: false,
    muted: true,
    currentTime: 0,
  }),
  VideoView: 'VideoView',
}));

// Keep console.warn assertions explicit: the storage layer warns loudly on
// purpose, and several tests assert on that. Nothing is silenced globally.
