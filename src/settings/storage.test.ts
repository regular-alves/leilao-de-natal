import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "./settings";
import { loadSettings, saveSettings } from "./storage";

const KEY = "leilao-de-natal:settings";
const CUSTOM = { bidValues: [1, 15, 100], totalSeconds: 150 };

/** A browser that denies access to the storage, as some privacy modes do. */
function denyStorage() {
  vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
    throw new DOMException("denied", "SecurityError");
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("loadSettings", () => {
  it("uses the defaults on the first visit", () => {
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it("reads the saved settings", () => {
    localStorage.setItem(KEY, JSON.stringify(CUSTOM));
    expect(loadSettings()).toEqual(CUSTOM);
  });

  it.each([
    ["unreadable JSON", "{bidValues"],
    ["a missing field", JSON.stringify({ bidValues: [15] })],
    ["a broken rule", JSON.stringify({ bidValues: [15], totalSeconds: 0 })],
    ["null", "null"],
  ])("uses all the defaults with %s", (_, stored) => {
    localStorage.setItem(KEY, stored);
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it("uses the defaults when the storage cannot be accessed", () => {
    denyStorage();
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
  });
});

describe("saveSettings", () => {
  it("writes the whole object under the key of the contract", () => {
    saveSettings(CUSTOM);
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual(CUSTOM);
  });

  it("ignores a write error", () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    expect(() => saveSettings(CUSTOM)).not.toThrow();
    expect(setItem).toHaveBeenCalled();
  });

  it("ignores an access error", () => {
    denyStorage();
    expect(() => saveSettings(CUSTOM)).not.toThrow();
  });
});
