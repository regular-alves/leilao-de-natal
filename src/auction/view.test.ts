import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../settings/settings";
import { type AppState, createInitialState, type Timer } from "./auction";
import {
  bidLabel,
  currentBid,
  isTimeAlert,
  mainButtonText,
  progress,
  remainingMs,
  timeLabel,
} from "./view";

const NOW = 1_000_000;

function stateWith(timer: Timer, bids: number[] = []): AppState {
  const state = createInitialState(DEFAULT_SETTINGS);
  return { ...state, now: NOW, auction: { ...state.auction, bids, timer } };
}

const idle: Timer = { status: "idle" };
const running: Timer = { status: "running", endsAt: NOW + 15_000 };
const paused: Timer = { status: "paused", remainingMs: 40_000 };
const ended: Timer = { status: "ended" };

describe("currentBid", () => {
  it("is zero without bids", () => {
    expect(currentBid(stateWith(idle).auction)).toBe(0);
  });

  it("adds up the bids", () => {
    expect(currentBid(stateWith(running, [20, 10, 5]).auction)).toBe(35);
  });
});

describe("remainingMs", () => {
  it.each([
    ["idle", idle, 60_000],
    ["running", running, 15_000],
    ["paused", paused, 40_000],
    ["ended", ended, 0],
  ])("when %s", (_, timer, expected) => {
    expect(remainingMs(stateWith(timer))).toBe(expected);
  });

  it("is never negative", () => {
    expect(remainingMs(stateWith({ status: "running", endsAt: NOW - 1 }))).toBe(0);
  });

  it("is never more than the total", () => {
    expect(remainingMs(stateWith({ status: "running", endsAt: NOW + 90_000 }))).toBe(60_000);
  });
});

describe("progress", () => {
  it.each([
    ["idle", idle, 1],
    ["running", running, 0.25],
    ["ended", ended, 0],
  ])("is the share of the total left when %s", (_, timer, expected) => {
    expect(progress(stateWith(timer))).toBe(expected);
  });
});

describe("isTimeAlert", () => {
  it.each([
    [10_001, false],
    [10_000, true],
    [1, true],
  ])("with %i ms left is %s", (ms, expected) => {
    expect(isTimeAlert(stateWith({ status: "paused", remainingMs: ms }))).toBe(expected);
  });
});

describe("bidLabel", () => {
  it.each([
    ["idle", idle],
    ["running", running],
    ["paused", paused],
  ])("shows the current bid label when %s", (_, timer) => {
    expect(bidLabel(stateWith(timer, [30]).auction)).toBe("Lance atual");
  });

  it("announces the sale when it ends with a bid", () => {
    expect(bidLabel(stateWith(ended, [30]).auction)).toBe("Arrematado!");
  });

  it("says there were no bids when it ends at zero", () => {
    expect(bidLabel(stateWith(ended).auction)).toBe("Encerrado sem lances");
  });
});

describe("timeLabel and mainButtonText", () => {
  it.each([
    [idle, "Pronto para começar", "Iniciar leilão"],
    [running, "Tempo restante", "Pausar"],
    [paused, "Pausado", "Continuar"],
    [ended, "Leilão encerrado", "Iniciar leilão"],
  ])("for %o", (timer, label, button) => {
    expect(timeLabel(timer)).toBe(label);
    expect(mainButtonText(timer)).toBe(button);
  });
});
