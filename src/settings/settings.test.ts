import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  parseBidValue,
  parseSettings,
  parseTotalSeconds,
} from "./settings";

const VALUES = [5, 10, 20, 50];

describe("parseBidValue", () => {
  it.each([
    ["1", 1],
    ["15", 15],
    ["999999999", 999_999_999],
  ])("accepts %j", (text, value) => {
    expect(parseBidValue(text, VALUES)).toEqual({ ok: true, value });
  });

  it.each(["", " ", "-1", "+5", "1,5", "1.000", "1.5", "1e3", "abc", "10a"])(
    "refuses %j, which is not made of digits only",
    (text) => {
      expect(parseBidValue(text, VALUES)).toEqual({ ok: false, error: "notInteger" });
    },
  );

  it.each([
    ["0", "zero"],
    ["1000000000", "tooHigh"],
    ["10", "duplicate"],
    ["010", "duplicate"],
  ])("refuses %j as %s", (text, error) => {
    expect(parseBidValue(text, VALUES)).toEqual({ ok: false, error });
  });
});

describe("parseTotalSeconds", () => {
  it.each([
    ["0", "1", 1],
    ["1", "0", 60],
    ["2", "30", 150],
    ["99", "59", 5999],
  ])("accepts %j minutes and %j seconds", (minutes, seconds, value) => {
    expect(parseTotalSeconds(minutes, seconds)).toEqual({ ok: true, value });
  });

  it.each([
    ["0", "0"],
    ["100", "0"],
    ["0", "60"],
    ["", "30"],
    ["1", ""],
    ["-1", "30"],
    ["1,5", "0"],
    ["0", "1e1"],
    ["a", "0"],
  ])("refuses %j minutes and %j seconds", (minutes, seconds) => {
    expect(parseTotalSeconds(minutes, seconds)).toEqual({ ok: false, error: "invalid" });
  });
});

describe("parseSettings", () => {
  it("accepts valid settings, keeping only the known fields", () => {
    expect(parseSettings({ bidValues: [1, 999_999_999], totalSeconds: 5999, extra: true })).toEqual({
      bidValues: [1, 999_999_999],
      totalSeconds: 5999,
    });
    expect(parseSettings(DEFAULT_SETTINGS)).toEqual(DEFAULT_SETTINGS);
  });

  it.each<[string, unknown]>([
    ["null", null],
    ["a number", 5],
    ["a text", "settings"],
    ["an array", []],
    ["no bid values", { totalSeconds: 60 }],
    ["no total", { bidValues: [5] }],
    ["bid values that are not a list", { bidValues: 5, totalSeconds: 60 }],
    ["an empty list", { bidValues: [], totalSeconds: 60 }],
    ["a zero value", { bidValues: [0, 5], totalSeconds: 60 }],
    ["a fraction", { bidValues: [1.5], totalSeconds: 60 }],
    ["a value given as text", { bidValues: ["5"], totalSeconds: 60 }],
    ["a value above the limit", { bidValues: [1_000_000_000], totalSeconds: 60 }],
    ["a repeated value", { bidValues: [5, 5], totalSeconds: 60 }],
    ["values out of order", { bidValues: [10, 5], totalSeconds: 60 }],
    ["a zero total", { bidValues: [5], totalSeconds: 0 }],
    ["a total above the limit", { bidValues: [5], totalSeconds: 6000 }],
    ["a fractional total", { bidValues: [5], totalSeconds: 1.5 }],
    ["a total given as text", { bidValues: [5], totalSeconds: "60" }],
  ])("refuses %s", (_, data) => {
    expect(parseSettings(data)).toBeNull();
  });
});
