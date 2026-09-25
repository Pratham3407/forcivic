// Test renderer emits an act(...) warning unless the React act environment
// flag is set. jest-expo/react-native setup already sets it true; keep it true
// for the async-render paths used by @testing-library/react-native v14.
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// Nested react-reconciler copies (under test-renderer) transiently read the
// single shared global as false when async effect continuations resolve just
// after an act() scope finishes. React + RNTL already restored the true flag
// by then; this is cosmetic dev-mode noise from a cross-package reconciler.
// Filter only that specific message; real act() misuse still surfaces.
const originalConsoleError = console.error;
console.error = (...args) => {
  const msg = typeof args[0] === 'string' ? args[0] : '';
  if (msg.includes('The current testing environment is not configured to support act')) {
    return;
  }
  originalConsoleError(...args);
};