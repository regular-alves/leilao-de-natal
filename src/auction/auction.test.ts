import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../settings/settings";
import {
  type AppState,
  type AuctionAction,
  auctionReducer,
  createInitialState,
} from "./auction";

const START = 1_000_000;

function run(...actions: AuctionAction[]): AppState {
  return actions.reduce(auctionReducer, createInitialState(DEFAULT_SETTINGS));
}

const start: AuctionAction = { type: "start", now: START };

describe("initial state", () => {
  it("has no name, no bids and a timer that is not running", () => {
    expect(createInitialState(DEFAULT_SETTINGS)).toEqual({
      settings: DEFAULT_SETTINGS,
      auction: { itemName: "", bids: [], timer: { status: "idle" } },
      now: 0,
    });
  });
});

describe("start", () => {
  it("runs the whole total from idle", () => {
    const state = run(start);
    expect(state.auction.timer).toEqual({ status: "running", endsAt: START + 60_000 });
    expect(state.now).toBe(START);
  });

  it("resumes from the paused time", () => {
    const state = run(
      start,
      { type: "pause", now: START + 20_000 },
      { type: "start", now: START + 500_000 },
    );
    expect(state.auction.timer).toEqual({ status: "running", endsAt: START + 540_000 });
  });

  it("has no effect while running", () => {
    const state = run(start, { type: "start", now: START + 5_000 });
    expect(state.auction.timer).toEqual({ status: "running", endsAt: START + 60_000 });
  });

  it("has no effect after the end", () => {
    const state = run(start, { type: "start", now: START + 60_000 });
    expect(state.auction.timer).toEqual({ status: "ended" });
  });
});

describe("pause", () => {
  it("keeps the remaining time", () => {
    const state = run(start, { type: "pause", now: START + 20_000 });
    expect(state.auction.timer).toEqual({ status: "paused", remainingMs: 40_000 });
  });

  it("never keeps more than the total", () => {
    const state = run(start, { type: "pause", now: START - 5_000 });
    expect(state.auction.timer).toEqual({ status: "paused", remainingMs: 60_000 });
  });

  it("has no effect when idle", () => {
    const state = run({ type: "pause", now: START });
    expect(state.auction.timer).toEqual({ status: "idle" });
  });

  it("has no effect after the end", () => {
    const state = run(start, { type: "pause", now: START + 60_000 });
    expect(state.auction.timer).toEqual({ status: "ended" });
  });
});

describe("tick", () => {
  it("updates the current time while running", () => {
    const state = run(start, { type: "tick", now: START + 100 });
    expect(state.now).toBe(START + 100);
    expect(state.auction.timer.status).toBe("running");
  });

  it("ends the auction when the time is up", () => {
    const state = run(start, { type: "tick", now: START + 60_000 });
    expect(state.auction.timer).toEqual({ status: "ended" });
  });

  it("ends the auction after a long gap without ticks", () => {
    const state = run(start, { type: "tick", now: START + 3_600_000 });
    expect(state.auction.timer).toEqual({ status: "ended" });
  });

  it("has no effect when idle", () => {
    const state = run({ type: "tick", now: START });
    expect(state).toEqual(createInitialState(DEFAULT_SETTINGS));
  });
});

describe("rename", () => {
  it("changes the item name", () => {
    const state = run({ type: "rename", name: "Panetone", now: START });
    expect(state.auction.itemName).toBe("Panetone");
  });

  it("works after the end, ending the auction first", () => {
    const state = run(start, { type: "rename", name: "Panetone", now: START + 60_000 });
    expect(state.auction.itemName).toBe("Panetone");
    expect(state.auction.timer).toEqual({ status: "ended" });
  });
});

describe("bid", () => {
  const bid = (value: number, now: number): AuctionAction => ({ type: "bid", value, now });

  it("adds the value and runs the whole total from idle", () => {
    const state = run(bid(10, START));
    expect(state.auction.bids).toEqual([10]);
    expect(state.auction.timer).toEqual({ status: "running", endsAt: START + 60_000 });
    expect(state.now).toBe(START);
  });

  it("restarts the total while running", () => {
    const state = run(bid(20, START), bid(10, START + 45_000));
    expect(state.auction.bids).toEqual([20, 10]);
    expect(state.auction.timer).toEqual({ status: "running", endsAt: START + 105_000 });
  });

  it("runs the whole total from paused", () => {
    const state = run(start, { type: "pause", now: START + 20_000 }, bid(5, START + 30_000));
    expect(state.auction.bids).toEqual([5]);
    expect(state.auction.timer).toEqual({ status: "running", endsAt: START + 90_000 });
  });

  it("is refused after the end", () => {
    const state = run(start, { type: "tick", now: START + 60_000 }, bid(5, START + 60_100));
    expect(state.auction.bids).toEqual([]);
    expect(state.auction.timer).toEqual({ status: "ended" });
  });

  it("is refused when the time is up and no tick has run yet", () => {
    const state = run(bid(20, START), bid(5, START + 60_000));
    expect(state.auction.bids).toEqual([20]);
    expect(state.auction.timer).toEqual({ status: "ended" });
  });
});
