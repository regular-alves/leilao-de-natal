import { describe, expect, it } from "vitest";
import { ALERT_MS } from "./alert";

describe("alert of the countdown", () => {
  it("starts in the last 10 seconds", () => {
    expect(ALERT_MS).toBe(10_000);
  });
});
