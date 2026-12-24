import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../../settings/settings";
import {
  createHostAuction,
  currentBid,
  type HostAction,
  type HostAuction,
  hostAuctionReducer,
  leader,
  remainingTime,
  toRoomState,
} from "./hostAuction";

const T0 = 1_000_000;

function run(state: HostAuction, ...actions: HostAction[]): HostAuction {
  return actions.reduce(hostAuctionReducer, state);
}

const initial = () => createHostAuction(DEFAULT_SETTINGS);
const started = () => run(initial(), { type: "start", now: T0 });

function bid(
  requestId: string,
  turn: number,
  value = 5,
  now = T0 + 1_000,
  name = "Ana",
): HostAction {
  return { type: "bid", now, guestId: `guest-${name}`, request: { requestId, turn, value, name } };
}

describe("start", () => {
  it("begins stopped, without bids", () => {
    const state = initial();

    expect(state.timer).toEqual({ status: "idle" });
    expect(state.itemName).toBe("");
    expect(currentBid(state)).toBe(0);
    expect(leader(state)).toBeNull();
    expect(remainingTime(state, T0)).toBe(60_000);
  });

  it("runs from the total and changes the turn", () => {
    const state = started();

    expect(state.timer).toEqual({ status: "running", endsAt: T0 + 60_000 });
    expect(state.turn).toBe(1);
    expect(remainingTime(state, T0 + 15_000)).toBe(45_000);
  });

  it("does nothing while running", () => {
    const state = run(started(), { type: "start", now: T0 + 5_000 });

    expect(state.turn).toBe(1);
    expect(state.timer).toEqual({ status: "running", endsAt: T0 + 60_000 });
  });

  it("resumes from the remaining time of a pause", () => {
    const paused: HostAuction = { ...initial(), timer: { status: "paused", remainingMs: 7_000 } };

    const state = run(paused, { type: "start", now: T0 });

    expect(state.timer).toEqual({ status: "running", endsAt: T0 + 7_000 });
  });
});

describe("end of time", () => {
  it("ends the auction and changes the turn", () => {
    const state = run(started(), { type: "tick", now: T0 + 60_000 });

    expect(state.timer).toEqual({ status: "ended" });
    expect(state.turn).toBe(2);
    expect(remainingTime(state, T0 + 60_000)).toBe(0);
  });

  it("changes the turn only once", () => {
    const state = run(started(), { type: "tick", now: T0 + 60_000 }, { type: "tick", now: T0 + 61_000 });

    expect(state.turn).toBe(2);
  });

  it("is checked before any action", () => {
    const state = run(started(), { type: "rename", name: "Cesta", now: T0 + 70_000 });

    expect(state.timer).toEqual({ status: "ended" });
    expect(state.itemName).toBe("Cesta");
  });

  it("does not start again", () => {
    const state = run(started(), { type: "start", now: T0 + 70_000 });

    expect(state.timer).toEqual({ status: "ended" });
  });
});

describe("rename", () => {
  it("changes the item without changing the turn", () => {
    const state = run(started(), { type: "rename", name: "Cesta de Natal", now: T0 });

    expect(state.itemName).toBe("Cesta de Natal");
    expect(state.turn).toBe(1);
  });
});

describe("bid", () => {
  it("adds the value, makes the guest the leader and restarts the countdown", () => {
    const state = run(started(), bid("r1", 1, 10, T0 + 45_000));

    expect(currentBid(state)).toBe(10);
    expect(leader(state)).toEqual({ id: "guest-Ana", name: "Ana" });
    expect(state.timer).toEqual({ status: "running", endsAt: T0 + 105_000 });
    expect(state.turn).toBe(2);
    expect(state.recentAccepted).toEqual(["r1"]);
  });

  it("accepts only the first of two requests with the same turn", () => {
    const state = run(started(), bid("r1", 1, 5), bid("r2", 1, 5, T0 + 1_000, "Beto"));

    expect(currentBid(state)).toBe(5);
    expect(leader(state)?.name).toBe("Ana");
    expect(state.recentAccepted).toEqual(["r1"]);
    expect(state.turn).toBe(2);
  });

  it("does not count a repeated request twice", () => {
    const state = run(started(), bid("r1", 1), bid("r1", 1));

    expect(currentBid(state)).toBe(5);
  });

  it("lets the leader raise their own bid", () => {
    const state = run(started(), bid("r1", 1), bid("r2", 2));

    expect(currentBid(state)).toBe(10);
  });

  it("refuses a value that is not in the list", () => {
    const state = run(started(), bid("r1", 1, 7));

    expect(state.bids).toEqual([]);
    expect(state.turn).toBe(1);
  });

  it("refuses a request of another turn", () => {
    const state = run(started(), bid("r1", 0), bid("r2", 2));

    expect(state.bids).toEqual([]);
  });

  it("refuses a request before the start", () => {
    const state = run(initial(), bid("r1", 0));

    expect(state.bids).toEqual([]);
  });

  it("refuses a request that arrives when the time is up", () => {
    const state = run(started(), bid("r1", 1, 5, T0 + 60_000));

    expect(state.bids).toEqual([]);
    expect(state.timer).toEqual({ status: "ended" });
  });

  it("keeps the last 10 accepted requests", () => {
    let state = started();
    for (let index = 1; index <= 12; index++) state = run(state, bid(`r${index}`, state.turn));

    expect(state.recentAccepted).toEqual(["r3", "r4", "r5", "r6", "r7", "r8", "r9", "r10", "r11", "r12"]);
  });
});

/** Running, with R$ 10 of Ana and then R$ 5 of Beto. */
const disputed = () =>
  run(
    started(),
    { type: "rename", name: "Cesta", now: T0 },
    bid("r1", 1, 10),
    bid("r2", 2, 5, T0 + 2_000, "Beto"),
  );

/** Sent with the turn seen before the action of the host, arriving after it. */
function expectInTransitRefused(before: HostAuction, after: HostAuction) {
  const late = run(after, bid("late", before.turn, 5, after.now));

  expect(late.bids).toEqual(after.bids);
  expect(late.recentAccepted).not.toContain("late");
}

describe("pause", () => {
  it("stops the countdown, keeping the remaining time, and changes the turn", () => {
    const before = started();

    const state = run(before, { type: "pause", now: T0 + 15_000 });

    expect(state.timer).toEqual({ status: "paused", remainingMs: 45_000 });
    expect(state.turn).toBe(2);
    expect(remainingTime(state, T0 + 90_000)).toBe(45_000);
  });

  it("never keeps more than the total, if the clock of the host goes back", () => {
    const state = run(started(), { type: "pause", now: T0 - 5_000 });

    expect(state.timer).toEqual({ status: "paused", remainingMs: 60_000 });
  });

  it.each<[string, HostAuction]>([
    ["stopped", initial()],
    ["paused", run(started(), { type: "pause", now: T0 })],
    ["ended", run(started(), { type: "tick", now: T0 + 60_000 })],
  ])("does nothing while %s", (_, before) => {
    expect(run(before, { type: "pause", now: T0 + 61_000 })).toBe(before);
  });

  it("is too late when the time is up", () => {
    const state = run(started(), { type: "pause", now: T0 + 60_000 });

    expect(state.timer).toEqual({ status: "ended" });
  });

  it("refuses a request on its way, even after resuming", () => {
    const before = started();
    const paused = run(before, { type: "pause", now: T0 + 1_000 });

    expectInTransitRefused(before, paused);
    expectInTransitRefused(before, run(paused, { type: "start", now: T0 + 2_000 }));
  });
});

describe("undo", () => {
  it("brings back the previous bid and leader, without changing the time", () => {
    const before = disputed();

    const state = run(before, { type: "undo", now: T0 + 30_000 });

    expect(currentBid(state)).toBe(10);
    expect(leader(state)).toEqual({ id: "guest-Ana", name: "Ana" });
    expect(state.timer).toEqual(before.timer);
    expect(state.turn).toBe(before.turn + 1);
    expect(state.itemName).toBe("Cesta");
  });

  it("leaves nobody ahead after the only bid", () => {
    const state = run(started(), bid("r1", 1), { type: "undo", now: T0 + 2_000 });

    expect(currentBid(state)).toBe(0);
    expect(leader(state)).toBeNull();
  });

  it("works while paused, keeping the pause", () => {
    const state = run(disputed(), { type: "pause", now: T0 + 12_000 }, { type: "undo", now: T0 + 30_000 });

    expect(currentBid(state)).toBe(10);
    expect(state.timer).toEqual({ status: "paused", remainingMs: 50_000 });
  });

  it("does nothing without bids", () => {
    const before = started();

    expect(run(before, { type: "undo", now: T0 })).toBe(before);
    expect(run(initial(), { type: "undo", now: T0 }).turn).toBe(0);
  });

  it("does nothing after the end", () => {
    const state = run(disputed(), { type: "undo", now: T0 + 70_000 });

    expect(state.timer).toEqual({ status: "ended" });
    expect(currentBid(state)).toBe(15);
  });

  it("refuses a request on its way, even with the same value of the bid again", () => {
    const before = run(started(), bid("r1", 1, 10));

    const after = run(before, bid("r2", before.turn, 5, T0 + 2_000, "Beto"), { type: "undo", now: T0 + 3_000 });

    expect(currentBid(after)).toBe(currentBid(before));
    expectInTransitRefused(before, after);
  });
});

describe("reset", () => {
  it("clears the item and the bids and stops at the total, with a new turn", () => {
    const before = disputed();

    const state = run(before, { type: "reset", now: T0 + 5_000 });

    expect(state.itemName).toBe("");
    expect(state.bids).toEqual([]);
    expect(leader(state)).toBeNull();
    expect(state.timer).toEqual({ status: "idle" });
    expect(remainingTime(state, T0 + 5_000)).toBe(60_000);
    expect(state.turn).toBe(before.turn + 1);
  });

  it("keeps the settings and allows another item after the end", () => {
    const settings = { bidValues: [1, 2], totalSeconds: 30 };

    const state = run(
      createHostAuction(settings),
      { type: "start", now: T0 },
      { type: "tick", now: T0 + 30_000 },
      { type: "reset", now: T0 + 40_000 },
      { type: "start", now: T0 + 50_000 },
    );

    expect(state.settings).toEqual(settings);
    expect(state.timer).toEqual({ status: "running", endsAt: T0 + 80_000 });
  });

  it("refuses a request on its way, even after the next start", () => {
    const before = started();
    const after = run(before, { type: "reset", now: T0 + 1_000 }, { type: "start", now: T0 + 2_000 });

    expectInTransitRefused(before, after);
  });
});

describe("room state", () => {
  it("describes the auction with the remaining time", () => {
    const state = run(started(), { type: "rename", name: "Cesta", now: T0 }, bid("r1", 1, 20));

    expect(toRoomState(state, "s1", 4, T0 + 11_000)).toEqual({
      session: "s1",
      version: 4,
      turn: 2,
      itemName: "Cesta",
      bid: 20,
      leader: { id: "guest-Ana", name: "Ana" },
      timer: { status: "running", remainingMs: 50_000 },
      totalSeconds: 60,
      bidValues: [5, 10, 20, 50],
      recentAccepted: ["r1"],
    });
  });

  it("has the total while stopped", () => {
    expect(toRoomState(initial(), "s1", 1, T0).timer).toEqual({ status: "idle", remainingMs: 60_000 });
  });

  it("is ended, with the next turn, when the time is up before the next tick", () => {
    const room = toRoomState(started(), "s1", 1, T0 + 60_000);

    expect(room.timer).toEqual({ status: "ended", remainingMs: 0 });
    expect(room.turn).toBe(2);
  });
});

describe("bid values", () => {
  const add = (value: number): HostAction => ({ type: "addBidValue", value, now: T0 + 1_000 });
  const remove = (value: number): HostAction => ({ type: "removeBidValue", value, now: T0 + 1_000 });

  it("adds a value in order, without changing the turn or the countdown", () => {
    const state = run(started(), add(15));

    expect(state.settings.bidValues).toEqual([5, 10, 15, 20, 50]);
    expect(state.turn).toBe(1);
    expect(state.timer).toEqual({ status: "running", endsAt: T0 + 60_000 });
  });

  it.each([10, 0, -5, 1.5, 1_000_000_000])("does not add %d", (value) => {
    const state = initial();

    expect(run(state, add(value))).toBe(state);
  });

  it("removes a value, without changing the turn", () => {
    const state = run(started(), remove(10));

    expect(state.settings.bidValues).toEqual([5, 20, 50]);
    expect(state.turn).toBe(1);
  });

  it("keeps at least one value and ignores who is not in the list", () => {
    const one = run(initial(), remove(5), remove(10), remove(20));

    expect(run(one, remove(50))).toBe(one);
    expect(run(one, remove(7))).toBe(one);
  });

  it("refuses a request on its way with a removed value", () => {
    const state = run(started(), remove(10), bid("r1", 1, 10, T0 + 2_000));

    expect(currentBid(state)).toBe(0);
  });

  it("keeps a bid given with a removed value, which can still be undone", () => {
    const state = run(started(), bid("r1", 1, 10), remove(10));

    expect(currentBid(state)).toBe(10);
    expect(currentBid(run(state, { type: "undo", now: T0 + 3_000 }))).toBe(0);
  });
});

describe("total time", () => {
  const setTotal = (seconds: number, now = T0 + 1_000): HostAction => ({ type: "setTotal", seconds, now });

  it.each([
    ["stopped", initial()],
    ["running", started()],
    ["paused", run(started(), { type: "pause", now: T0 + 500 })],
  ])("stops on the new total when %s, and changes the turn", (_, before) => {
    const state = run(before, setTotal(90));

    expect(state.settings.totalSeconds).toBe(90);
    expect(state.timer).toEqual({ status: "idle" });
    expect(remainingTime(state, T0 + 2_000)).toBe(90_000);
    expect(state.turn).toBe(before.turn + 1);
  });

  it("keeps the bids and the values", () => {
    const state = run(started(), bid("r1", 1, 10), setTotal(90, T0 + 2_000));

    expect(currentBid(state)).toBe(10);
    expect(state.settings.bidValues).toEqual([5, 10, 20, 50]);
  });

  it("does not reopen an ended auction, and applies after a reset", () => {
    const ended = run(started(), { type: "tick", now: T0 + 60_000 });

    const state = run(ended, setTotal(90, T0 + 61_000));

    expect(state.timer).toEqual({ status: "ended" });
    expect(remainingTime(state, T0 + 61_000)).toBe(0);
    expect(remainingTime(run(state, { type: "reset", now: T0 + 62_000 }), T0 + 62_000)).toBe(90_000);
  });

  it("does not reopen an auction whose time ran out before the change", () => {
    const state = run(started(), setTotal(90, T0 + 60_000));

    expect(state.timer).toEqual({ status: "ended" });
  });

  it.each([60, 0, 1.5, 6_000])("does nothing with %d seconds", (seconds) => {
    const state = started();

    expect(run(state, setTotal(seconds))).toBe(state);
  });
});
