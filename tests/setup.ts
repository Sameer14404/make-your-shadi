import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";

// Unmount rendered components between tests (only in DOM environments).
afterEach(async () => {
  if (typeof document !== "undefined") {
    const { cleanup } = await import("@testing-library/react");
    cleanup();
  }
});
