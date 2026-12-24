import { describe, expect, it } from "vitest";
import { parseBidRequest, parseRoomState, parseSync, type RoomState } from "./messages";

const bid = { requestId: "b2d4", turn: 6, value: 10, name: "Ana" };

const state: RoomState = {
  session: "6f1c",
  version: 12,
  turn: 7,
  itemName: "Cesta de Natal",
  bid: 30,
  leader: { id: "guest-1", name: "Ana" },
  timer: { status: "running", remainingMs: 60_000 },
  totalSeconds: 60,
  bidValues: [5, 10, 20, 50],
  recentAccepted: ["b2d4"],
};

const notObjects = [undefined, null, 10, "bid", true, []];

describe("bid message", () => {
  it("reads a valid request", () => {
    expect(parseBidRequest(bid)).toEqual(bid);
  });

  it("accepts the limits of each field", () => {
    const limits = { requestId: "a".repeat(64), turn: 0, value: 1, name: "a".repeat(20) };
    expect(parseBidRequest(limits)).toEqual(limits);
  });

  it("removes the spaces around the name before counting them", () => {
    const name = `  ${"a".repeat(20)}  `;
    expect(parseBidRequest({ ...bid, name })?.name).toBe("a".repeat(20));
  });

  it("drops the fields that are not part of the message", () => {
    expect(parseBidRequest({ ...bid, clientId: "guest-other" })).toEqual(bid);
  });

  it.each(notObjects)("ignores %j", (data) => {
    expect(parseBidRequest(data)).toBeNull();
  });

  it.each([
    { requestId: undefined },
    { requestId: "" },
    { requestId: "a".repeat(65) },
    { requestId: 1 },
    { turn: undefined },
    { turn: -1 },
    { turn: 1.5 },
    { turn: "6" },
    { value: undefined },
    { value: 0 },
    { value: -5 },
    { value: 2.5 },
    { value: "10" },
    { name: undefined },
    { name: "" },
    { name: "   " },
    { name: "a".repeat(21) },
    { name: 1 },
  ])("ignores a request with %j", (changes) => {
    expect(parseBidRequest({ ...bid, ...changes })).toBeNull();
  });
});

describe("sync message", () => {
  it.each([undefined, null, "", {}])("reads the empty content %j", (data) => {
    expect(parseSync(data)).toEqual({});
  });

  it.each([0, "sync", true, [], { turn: 1 }])("ignores %j", (data) => {
    expect(parseSync(data)).toBeNull();
  });
});

describe("state message", () => {
  it("reads a valid state", () => {
    expect(parseRoomState(state)).toEqual(state);
  });

  it("reads a state without bids", () => {
    const empty: RoomState = {
      ...state,
      version: 0,
      turn: 0,
      itemName: "",
      bid: 0,
      leader: null,
      timer: { status: "idle", remainingMs: 60_000 },
      recentAccepted: [],
    };
    expect(parseRoomState(empty)).toEqual(empty);
  });

  it.each(["idle", "running", "paused", "ended"])("reads the timer status %s", (status) => {
    const timer = { status, remainingMs: 0 };
    expect(parseRoomState({ ...state, timer })?.timer).toEqual(timer);
  });

  it("drops the fields that are not part of the message", () => {
    expect(
      parseRoomState({
        ...state,
        extra: 1,
        leader: { ...state.leader, extra: 2 },
        timer: { ...state.timer, endsAt: 3 },
      }),
    ).toEqual(state);
  });

  it.each(notObjects)("ignores %j", (data) => {
    expect(parseRoomState(data)).toBeNull();
  });

  it.each([
    { session: "" },
    { session: 1 },
    { version: -1 },
    { version: 1.5 },
    { turn: undefined },
    { itemName: null },
    { bid: -1 },
    { bid: "30" },
    { leader: undefined },
    { leader: "Ana" },
    { leader: { id: "", name: "Ana" } },
    { leader: { id: "guest-1" } },
    { leader: { id: "guest-1", name: "a".repeat(21) } },
    { timer: null },
    { timer: { status: "stopped", remainingMs: 0 } },
    { timer: { status: "running", remainingMs: -1 } },
    { timer: { status: "running", remainingMs: Number.NaN } },
    { timer: { status: "running" } },
    { totalSeconds: 0 },
    { bidValues: [] },
    { bidValues: [10, 5] },
    { bidValues: "5" },
    { recentAccepted: null },
    { recentAccepted: [1] },
  ])("ignores a state with %j", (changes) => {
    expect(parseRoomState({ ...state, ...changes })).toBeNull();
  });
});
