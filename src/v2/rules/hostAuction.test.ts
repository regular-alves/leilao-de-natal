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
