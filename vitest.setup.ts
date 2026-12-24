import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  // Before clearing: a mock may be denying access to the storage.
  vi.restoreAllMocks();
  localStorage.clear();
});
