import { describe, expect, it } from "vitest";
import { formatBRL, formatClock } from "./format";

describe("formatBRL", () => {
  it("shows zero", () => {
    expect(formatBRL(0)).toBe("R$ 0");
  });

  it("uses the Brazilian thousands separator", () => {
    expect(formatBRL(1250)).toBe("R$ 1.250");
  });
});

describe("formatClock", () => {
  it.each([
    [60000, "01:00"],
    [59001, "01:00"],
    [1, "00:01"],
    [0, "00:00"],
    [5999000, "99:59"],
  ])("shows %i ms as %s", (ms, expected) => {
    expect(formatClock(ms)).toBe(expected);
  });
});
