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

describe("undo", () => {
  const bid = (value: number, now: number): AuctionAction => ({ type: "bid", value, now });
  const undo = (now: number): AuctionAction => ({ type: "undo", now });

  it("removes the last bid, one at a time", () => {
    const once = run(bid(10, START), bid(50, START), undo(START));
    expect(once.auction.bids).toEqual([10]);
    expect(auctionReducer(once, undo(START)).auction.bids).toEqual([]);
  });

  it("does not restart or stop the running countdown", () => {
    const state = run(bid(10, START), undo(START + 25_000));
    expect(state.auction.timer).toEqual({ status: "running", endsAt: START + 60_000 });
    expect(state.now).toBe(START + 25_000);
  });

  it("keeps the auction paused at the same time", () => {
    const state = run(bid(10, START), { type: "pause", now: START + 20_000 }, undo(START + 90_000));
    expect(state.auction.bids).toEqual([]);
    expect(state.auction.timer).toEqual({ status: "paused", remainingMs: 40_000 });
  });

  it("has no effect without bids", () => {
    const state = run(start, undo(START + 1_000));
    expect(state.auction.bids).toEqual([]);
    expect(state.auction.timer).toEqual({ status: "running", endsAt: START + 60_000 });
  });

  it("is refused after the end", () => {
    const state = run(bid(10, START), { type: "tick", now: START + 60_000 }, undo(START + 60_100));
    expect(state.auction.bids).toEqual([10]);
    expect(state.auction.timer).toEqual({ status: "ended" });
  });

  it("is refused when the time is up and no tick has run yet", () => {
    const state = run(bid(10, START), undo(START + 60_000));
    expect(state.auction.bids).toEqual([10]);
    expect(state.auction.timer).toEqual({ status: "ended" });
  });

  it("lets the auction end without bids after all are undone", () => {
    const state = run(bid(10, START), undo(START + 1_000), { type: "tick", now: START + 60_000 });
    expect(state.auction.bids).toEqual([]);
    expect(state.auction.timer).toEqual({ status: "ended" });
  });
});

describe("reset", () => {
  const named: AuctionAction = { type: "rename", name: "Panetone", now: START };
  const bid: AuctionAction = { type: "bid", value: 10, now: START };
  const cleared = { itemName: "", bids: [], timer: { status: "idle" } };

  it.each<[string, AuctionAction[]]>([
    ["idle", [named]],
    ["running", [named, bid]],
    ["paused", [named, bid, { type: "pause", now: START + 20_000 }]],
    ["ended", [named, bid, { type: "tick", now: START + 60_000 }]],
  ])("clears the auction from %s", (_, actions) => {
    const state = run(...actions, { type: "reset", now: START + 70_000 });
    expect(state.auction).toEqual(cleared);
    expect(state.now).toBe(START + 70_000);
  });

  it("keeps the settings", () => {
    const settings = { bidValues: [1, 2], totalSeconds: 150 };
    const state = [bid, { type: "reset", now: START } as const].reduce(
      auctionReducer,
      createInitialState(settings),
    );
    expect(state.settings).toEqual(settings);
  });
});

describe("settings actions", () => {
  const add = (value: number): AuctionAction => ({ type: "addBidValue", value, now: START });
  const remove = (value: number): AuctionAction => ({ type: "removeBidValue", value, now: START });
  const setTotal = (seconds: number, now = START): AuctionAction => ({
    type: "setTotal",
    seconds,
    now,
  });
  const rename: AuctionAction = { type: "rename", name: "Panetone", now: START };
  const bid: AuctionAction = { type: "bid", value: 20, now: START };

  it("adds a bid value in ascending order", () => {
    expect(run(add(15)).settings.bidValues).toEqual([5, 10, 15, 20, 50]);
  });

  it.each([0, -1, 1.5, 1_000_000_000, 10, Number.NaN])("does not add %s", (value) => {
    const initial = createInitialState(DEFAULT_SETTINGS);
    expect(auctionReducer(initial, add(value))).toBe(initial);
  });

  it("removes a bid value", () => {
    expect(run(remove(10)).settings.bidValues).toEqual([5, 20, 50]);
  });

  it("does not remove a value that is not there", () => {
    const initial = createInitialState(DEFAULT_SETTINGS);
    expect(auctionReducer(initial, remove(15))).toBe(initial);
  });

  it("does not remove the last value", () => {
    const state = run(remove(5), remove(10), remove(20), remove(50));
    expect(state.settings.bidValues).toEqual([50]);
  });

  it("leaves the auction alone when the bid values change", () => {
    const before = run(rename, bid);
    const after = [add(15), remove(20)].reduce(auctionReducer, before);
    expect(after.auction).toEqual(before.auction);
  });

  it("undoes a bid whose value was removed", () => {
    const state = run(bid, remove(20), { type: "undo", now: START });
    expect(state.auction.bids).toEqual([]);
  });

  it.each<[string, AuctionAction[]]>([
    ["idle", []],
    ["running", [bid]],
    ["paused", [bid, { type: "pause", now: START + 5_000 }]],
  ])("stops at the new total from %s, keeping the name and the bids", (_, actions) => {
    const before = run(rename, ...actions);

    const after = auctionReducer(before, setTotal(150, START + 6_000));

    expect(after.settings.totalSeconds).toBe(150);
    expect(after.auction).toEqual({ ...before.auction, timer: { status: "idle" } });
  });

  it("can undo a bid after the total changes", () => {
    const state = run(bid, setTotal(150), { type: "undo", now: START });
    expect(state.auction.bids).toEqual([]);
    expect(state.auction.timer).toEqual({ status: "idle" });
  });

  it("does not reopen an ended auction, and uses the new total after a reset", () => {
    const ended = run(rename, bid, { type: "tick", now: START + 60_000 });

    const changed = auctionReducer(ended, setTotal(150, START + 61_000));
    expect(changed.settings.totalSeconds).toBe(150);
    expect(changed.auction).toEqual(ended.auction);

    const next = [
      { type: "reset", now: START + 62_000 },
      { type: "start", now: START + 63_000 },
    ] satisfies AuctionAction[];
    expect(next.reduce(auctionReducer, changed).auction.timer).toEqual({
      status: "running",
      endsAt: START + 213_000,
    });
  });

  it("does not reopen an auction whose time is up before the screen is updated", () => {
    const state = run(bid, setTotal(150, START + 60_000));
    expect(state.auction.timer).toEqual({ status: "ended" });
  });

  it("has no effect with the same total", () => {
    const running = run(bid);
    expect(auctionReducer(running, setTotal(60))).toBe(running);
  });

  it.each([0, -1, 1.5, 6000, Number.NaN])("ignores a total of %s seconds", (seconds) => {
    const running = run(bid);
    expect(auctionReducer(running, setTotal(seconds))).toBe(running);
  });
});
