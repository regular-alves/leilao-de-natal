import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RoomState } from "../rules/messages";
import { createFakeRoom, type FakeRoom } from "./fakeChannel";

const state: RoomState = {
  session: "s1",
  version: 1,
  turn: 1,
  itemName: "Cesta",
  bid: 0,
  leader: null,
  timer: { status: "idle", remainingMs: 60_000 },
  totalSeconds: 60,
  bidValues: [5, 10],
  recentAccepted: [],
};
const bid = { requestId: "r1", turn: 1, value: 5, name: "Ana" };

let room: FakeRoom;

function host(clientId = "host-1", code = "AB3K") {
  const events = {
    onStatus: vi.fn(),
    onOtherHost: vi.fn(),
    onBid: vi.fn(),
    onSync: vi.fn(),
    onGuestCount: vi.fn(),
  };
  return { events, channel: room.connector.host(code, clientId, events) };
}

function guest(clientId = "guest-1", code = "AB3K") {
  const events = { onStatus: vi.fn(), onState: vi.fn(), onHostPresent: vi.fn() };
  return { events, channel: room.connector.guest(code, clientId, events) };
}

/** Delivers what is on the way, including what a delivery sends in turn. */
function flush(ms = 10) {
  vi.advanceTimersByTime(ms);
}

beforeEach(() => {
  vi.useFakeTimers();
  room = createFakeRoom();
});

describe("fake room", () => {
  it("delivers nothing before connect returns", () => {
    const tv = host();
    expect(tv.events.onStatus).not.toHaveBeenCalled();

    flush();

    expect(tv.events.onStatus).toHaveBeenCalledWith("connected");
    expect(tv.events.onOtherHost).toHaveBeenCalledExactlyOnceWith(false);
    expect(tv.events.onGuestCount).toHaveBeenLastCalledWith(0);
  });

  it("links the host and the guests of one room", () => {
    const tv = host();
    const ana = guest("guest-1");
    const beto = guest("guest-2");
    const stranger = guest("guest-3", "ZZZZ");
    flush();

    expect(tv.events.onGuestCount).toHaveBeenLastCalledWith(2);
    expect(tv.events.onSync.mock.calls).toEqual([["guest-1"], ["guest-2"]]);
    expect(ana.events.onHostPresent).toHaveBeenLastCalledWith(true);
    expect(stranger.events.onHostPresent).toHaveBeenLastCalledWith(false);

    ana.channel.sendBid(bid);
    ana.channel.sendSync();
    tv.channel.publishState(state);
    flush();

    expect(tv.events.onBid).toHaveBeenCalledExactlyOnceWith(bid, "guest-1");
    expect(tv.events.onSync).toHaveBeenLastCalledWith("guest-1");
    expect(ana.events.onState).toHaveBeenCalledExactlyOnceWith(state);
    expect(beto.events.onState).toHaveBeenCalledExactlyOnceWith(state);
    expect(stranger.events.onState).not.toHaveBeenCalled();
  });

  it("ignores malformed content", () => {
    const tv = host();
    const ana = guest();
    flush();

    ana.channel.sendBid({ ...bid, value: -1 });
    tv.channel.publishState({ ...state, version: -1 });
    flush();

    expect(tv.events.onBid).not.toHaveBeenCalled();
    expect(ana.events.onState).not.toHaveBeenCalled();
  });

  it("counts a guest once, even in two tabs, and forgets one who closes", () => {
    const tv = host();
    const first = guest("guest-1");
    const second = guest("guest-1");
    flush();
    expect(tv.events.onGuestCount).toHaveBeenLastCalledWith(1);

    first.channel.close();
    second.channel.close();
    flush();

    expect(tv.events.onGuestCount).toHaveBeenLastCalledWith(0);
  });

  it("does not let a second host take over", () => {
    host("host-1");
    flush();
    const second = host("host-2");
    const ana = guest();
    flush();
    expect(second.events.onOtherHost).toHaveBeenCalledExactlyOnceWith(true);

    second.channel.publishState(state);
    ana.channel.sendBid(bid);
    flush();

    expect(ana.events.onState).not.toHaveBeenCalled();
    expect(second.events.onBid).not.toHaveBeenCalled();
    expect(second.events.onGuestCount).not.toHaveBeenCalled();
  });

  it("does not take a reload of the host as another host", () => {
    host("host-1");
    flush();
    const reloaded = host("host-1");
    flush();

    expect(reloaded.events.onOtherHost).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("takes the room from a host still in it with the same identifier", () => {
    const first = host("host-1");
    const ana = guest();
    flush();
    const second = host("host-1");
    flush();
    first.channel.publishState(state);
    flush();

    expect(first.events.onOtherHost).toHaveBeenLastCalledWith(true);
    expect(second.events.onOtherHost).toHaveBeenCalledExactlyOnceWith(false);
    expect(ana.events.onState).not.toHaveBeenCalled();
  });

  it("drops and restores a guest, without keeping what was sent meanwhile", () => {
    const tv = host();
    const ana = guest();
    flush();
    tv.events.onSync.mockClear();

    room.drop("guest-1");
    ana.channel.sendBid(bid);
    tv.channel.publishState(state);
    flush();
    expect(ana.events.onStatus).toHaveBeenLastCalledWith("offline");
    expect(tv.events.onGuestCount).toHaveBeenLastCalledWith(0);
    expect(ana.events.onState).not.toHaveBeenCalled();

    room.restore("guest-1");
    flush();

    expect(ana.events.onStatus).toHaveBeenLastCalledWith("connected");
    expect(tv.events.onGuestCount).toHaveBeenLastCalledWith(1);
    expect(tv.events.onSync).toHaveBeenCalledExactlyOnceWith("guest-1");
    expect(tv.events.onBid).not.toHaveBeenCalled();
  });

  it("resumes a guest, delivering late what was missed, without a sync", () => {
    const tv = host();
    const ana = guest();
    flush();
    tv.events.onSync.mockClear();

    room.drop("guest-1");
    tv.channel.publishState(state);
    flush();
    expect(ana.events.onState).not.toHaveBeenCalled();

    room.resume("guest-1");
    flush();

    expect(ana.events.onStatus).toHaveBeenLastCalledWith("connected");
    expect(tv.events.onGuestCount).toHaveBeenLastCalledWith(1);
    expect(ana.events.onState).toHaveBeenCalledExactlyOnceWith(state);
    expect(tv.events.onSync).not.toHaveBeenCalled();
  });

  it("tells the guests when the host drops and returns", () => {
    const tv = host();
    const ana = guest();
    flush();

    room.drop("host-1");
    flush();
    expect(tv.events.onStatus).toHaveBeenLastCalledWith("offline");
    expect(ana.events.onHostPresent).toHaveBeenLastCalledWith(false);

    room.restore("host-1");
    flush();

    expect(ana.events.onHostPresent).toHaveBeenLastCalledWith(true);
    expect(tv.events.onOtherHost.mock.calls).toEqual([[false], [false]]);
  });

  it("publishes for a host that is back only after it looked for another one", () => {
    const tv = host();
    const ana = guest();
    flush();
    tv.events.onStatus.mockImplementation(() => tv.channel.publishState(state));

    room.drop("host-1");
    flush();
    room.restore("host-1");
    flush();

    expect(ana.events.onState).not.toHaveBeenCalled();
    tv.channel.publishState(state);
    flush();
    expect(ana.events.onState).toHaveBeenCalledTimes(1);
  });

  it("takes the room from a host that comes back after another one entered", () => {
    const first = host("host-1");
    const ana = guest();
    flush();
    room.drop("host-1");
    flush();
    const second = host("host-2");
    flush();
    expect(second.events.onOtherHost).toHaveBeenCalledExactlyOnceWith(false);

    room.restore("host-1");
    flush();
    first.channel.publishState(state);
    flush();

    expect(first.events.onOtherHost).toHaveBeenLastCalledWith(true);
    expect(second.events.onOtherHost).toHaveBeenCalledTimes(1);
    expect(ana.events.onState).not.toHaveBeenCalled();
  });

  it("keeps what a guest sends during a drop not noticed yet, and sends it once back", () => {
    const tv = host();
    const ana = guest();
    flush();

    room.stall("guest-1");
    ana.channel.sendBid(bid);
    tv.channel.publishState(state);
    flush();
    expect(ana.events.onStatus).toHaveBeenLastCalledWith("connected");
    expect(tv.events.onGuestCount).toHaveBeenLastCalledWith(1);
    expect(tv.events.onBid).not.toHaveBeenCalled();
    expect(ana.events.onState).not.toHaveBeenCalled();

    room.drop("guest-1");
    flush();
    expect(ana.events.onStatus).toHaveBeenLastCalledWith("offline");
    // Sent once the drop is noticed, it is discarded.
    ana.channel.sendBid({ ...bid, requestId: "r2" });

    room.resume("guest-1");
    flush();

    expect(tv.events.onBid).toHaveBeenCalledExactlyOnceWith(bid, "guest-1");
    expect(ana.events.onState).toHaveBeenCalledExactlyOnceWith(state);
  });

  it("keeps what a host publishes during a drop not noticed yet, and sends it once back", () => {
    const first = host("host-1");
    const ana = guest();
    flush();

    room.stall("host-1");
    first.channel.publishState(state);
    flush();
    expect(ana.events.onState).not.toHaveBeenCalled();
    room.drop("host-1");
    flush();
    host("host-2");
    flush();

    room.restore("host-1");
    flush();

    expect(ana.events.onState).toHaveBeenCalledExactlyOnceWith(state);
    expect(first.events.onOtherHost).toHaveBeenLastCalledWith(true);
  });

  it("asks the host of the room for the state when another one enters or leaves", () => {
    const first = host("host-1");
    flush();
    room.drop("host-1");
    flush();
    const second = host("host-2");
    flush();
    expect(second.events.onSync).not.toHaveBeenCalled();

    room.restore("host-1");
    flush();

    expect(second.events.onSync).toHaveBeenCalledWith("host-1");
    expect(first.events.onSync).not.toHaveBeenCalled();
  });

  it("delays the messages", () => {
    host();
    const ana = guest();
    flush();

    room.setDelay(500);
    const late = host("host-1");
    flush(499);
    expect(late.events.onStatus).not.toHaveBeenCalled();
    flush(1);
    expect(late.events.onStatus).toHaveBeenCalled();

    late.channel.publishState(state);
    flush(499);
    expect(ana.events.onState).not.toHaveBeenCalled();
    flush(1);
    expect(ana.events.onState).toHaveBeenCalledTimes(1);
  });

  it("repeats the messages", () => {
    const tv = host();
    const ana = guest();
    flush();

    room.setCopies(2);
    ana.channel.sendBid(bid);
    flush();

    expect(tv.events.onBid).toHaveBeenCalledTimes(2);
  });

  it("denies the permission before the first connection, and nothing else follows", () => {
    const tv = host();
    const ana = guest();

    room.deny("guest-1");
    room.deny("host-1");
    flush();

    expect(ana.events.onStatus.mock.calls).toEqual([["denied"]]);
    expect(ana.events.onHostPresent).not.toHaveBeenCalled();
    expect(ana.events.onState).not.toHaveBeenCalled();
    expect(tv.events.onStatus.mock.calls).toEqual([["denied"]]);
    expect(tv.events.onOtherHost).not.toHaveBeenCalled();
    expect(tv.events.onGuestCount).not.toHaveBeenCalled();
    expect(tv.events.onSync).not.toHaveBeenCalled();
  });

  it("takes a screen out of the room when it is denied after connecting", () => {
    const tv = host();
    const ana = guest();
    flush();
    tv.events.onSync.mockClear();

    room.deny("guest-1");
    ana.channel.sendBid(bid);
    ana.channel.sendSync();
    tv.channel.publishState(state);
    flush();

    expect(ana.events.onStatus).toHaveBeenLastCalledWith("denied");
    expect(tv.events.onGuestCount).toHaveBeenLastCalledWith(0);
    expect(tv.events.onBid).not.toHaveBeenCalled();
    expect(tv.events.onSync).not.toHaveBeenCalled();
    expect(ana.events.onState).not.toHaveBeenCalled();

    room.restore("guest-1");
    flush();

    expect(ana.events.onStatus).toHaveBeenLastCalledWith("connected");
    expect(tv.events.onGuestCount).toHaveBeenLastCalledWith(1);
  });

  it("delivers nothing after close", () => {
    const tv = host();
    const ana = guest();
    tv.channel.close();
    ana.channel.close();

    flush();

    expect(tv.events.onStatus).not.toHaveBeenCalled();
    expect(ana.events.onStatus).not.toHaveBeenCalled();
  });
});
