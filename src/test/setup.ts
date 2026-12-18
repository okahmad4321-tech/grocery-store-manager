import { Blob as NodeBlob } from 'node:buffer';
import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';

// Use Node's structuredClone-compatible Blob in jsdom so fake-indexeddb preserves Blob methods.
if (typeof NodeBlob !== 'undefined') {
  globalThis.Blob = NodeBlob as unknown as typeof Blob;
  if (typeof window !== 'undefined') {
    window.Blob = NodeBlob as unknown as typeof Blob;
  }
}

if (typeof URL.createObjectURL !== 'function') {
  let counter = 0;
  URL.createObjectURL = () => `blob:mock-${++counter}`;
}
if (typeof URL.revokeObjectURL !== 'function') {
  URL.revokeObjectURL = () => {};
}
