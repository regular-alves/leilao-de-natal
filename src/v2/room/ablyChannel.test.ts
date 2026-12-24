import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RoomState } from "../rules/messages";
import { ablyConnector } from "./ablyChannel";

/* A stand-in for the parts of the SDK in use: the suite never reaches the network. */
const sdk = vi.hoisted(() => {
  type Listener = (...args: unknown[]) => void;
  type Member = { clientId: string; data?: unknown };

  class Channel {
    listeners: { events: string[]; listener: Listener }[] = [];
    messages: Record<string, Listener> = {};
    members: Member[] = [];
    presenceListener: Listener = () => {};
    presence = {
      subscribe: vi.fn(async (listener: Listener) => {
        this.presenceListener = listener;
      }),
      get: vi.fn(async () => this.members),
      enter: vi.fn<(data: unknown) => Promise<void>>(async () => {}),
    };
    attach = vi.fn(async () => {});
    publish = vi.fn<(name: string, data: unknown) => Promise<void>>(async () => {});
    constructor(
      public name: string,
      public options: { modes: string[] },
    ) {}
    on(events: string | string[], listener: Listener) {
      this.listeners.push({ events: [events].flat(), listener });
    }
    async subscribe(name: string, listener: Listener) {
      this.messages[name] = listener;
    }
    emit(event: string, resumed = false) {
      for (const { events, listener } of this.listeners) {
        if (events.includes(event)) listener({ current: event, resumed });
      }
    }
    receive(name: string, data: unknown, clientId?: string) {
      this.messages[name]?.({ name, data, clientId });
    }
  }

  const clients: Realtime[] = [];

  class Realtime {
    created: Channel[] = [];
    connectionListener: Listener = () => {};
    time = vi.fn(async () => Date.now());
    connection = {
      state: "initialized",
      on: (listener: Listener) => {
        this.connectionListener = listener;
      },
    };
    channels = {
      get: (name: string, options: { modes: string[] }) => {
        const channel = new Channel(name, options);
        this.created.push(channel);
        return channel;
      },
    };
    close = vi.fn(() => this.change("closed"));
    constructor(public options: Record<string, unknown>) {
      clients.push(this);
    }
    change(current: string, reason?: unknown) {
      this.connection.state = current;
      this.connectionListener({ current, reason });
    }
    channel(suffix: string) {
      return this.created.find((channel) => channel.name.endsWith(`:${suffix}`))!;
    }
  }

  const createClient = (options: Record<string, unknown>) => new Realtime(options);

  return { createClient, clients };
});

vi.mock("@ably/pubsub-device", () => ({ createClient: sdk.createClient }));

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
/**
 * What the SDK reports when the request to `authUrl` fails. It answers 401 for the cause whether
 * the server answered an error or was never reached.
 */
const NO_PERMISSION = { code: 80019, statusCode: 401, cause: { code: 40170, statusCode: 401 } };

/** Lets the pending promises run. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

function connectHost(clientId = "host-1") {
  const events = {
    onStatus: vi.fn(),
    onOtherHost: vi.fn(),
    onBid: vi.fn(),
    onSync: vi.fn(),
    onGuestCount: vi.fn(),
  };
  const channel = ablyConnector.host("AB3K", clientId, events);
  const client = sdk.clients.at(-1)!;
  return { events, channel, client, estado: client.channel("estado"), lances: client.channel("lances") };
}

/** A host that found the room free. */
async function hosting() {
  const host = connectHost();
  host.client.change("connected");
  host.estado.emit("attached");
  await settle();
  return host;
}

function connectGuest(clientId = "guest-1") {
  const events = { onStatus: vi.fn(), onState: vi.fn(), onHostPresent: vi.fn() };
  const channel = ablyConnector.guest("AB3K", clientId, events);
  const client = sdk.clients.at(-1)!;
  return { events, channel, client, estado: client.channel("estado"), lances: client.channel("lances") };
}

beforeEach(() => {
  sdk.clients.length = 0;
});

describe.each([
  ["host", connectHost, "host-1"],
  ["guest", connectGuest, "guest-1"],
] as const)("connection of the %s", (_role, connect, clientId) => {
  it("asks the server for permission and queues nothing", () => {
    const { client } = connect(clientId);

    expect(client.options).toEqual({
      authUrl: "/api/v2/ably-token",
      authParams: { clientId },
      clientId,
      queueMessages: false,
      closeOnUnload: false,
    });
  });

  it("stays connected when leaving the page can still be cancelled", () => {
    const { client } = connect(clientId);

    window.dispatchEvent(new Event("beforeunload"));

    expect(client.close).not.toHaveBeenCalled();
  });

  it("closes the client when the page is left", () => {
    const { client, events } = connect(clientId);

    window.dispatchEvent(new PageTransitionEvent("pagehide"));

    expect(client.close).toHaveBeenCalledTimes(1);
    expect(events.onStatus).not.toHaveBeenCalled();
  });

  it("stays open when the page is only kept aside by the browser", () => {
    const { client } = connect(clientId);

    window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));

    expect(client.close).not.toHaveBeenCalled();
  });

  it("stops watching the page after closing", () => {
    const { client, channel } = connect(clientId);

    channel.close();
    window.dispatchEvent(new PageTransitionEvent("pagehide"));

    expect(client.close).toHaveBeenCalledTimes(1);
  });

  it("uses the two channels of the room", () => {
    const { client } = connect(clientId);

    expect(client.created.map((channel) => channel.name)).toEqual(["leilao:AB3K:estado", "leilao:AB3K:lances"]);
  });

  it.each([
    ["connected", undefined, "connected"],
    ["disconnected", undefined, "offline"],
    ["suspended", { code: 80003, statusCode: 408 }, "offline"],
    ["disconnected", NO_PERMISSION, "denied"],
    ["disconnected", { code: 42910, statusCode: 429 }, "denied"],
    ["failed", { code: 40160, statusCode: 401 }, "denied"],
  ])("reports %s with %j as %s", (current, reason, status) => {
    const { client, events } = connect(clientId);

    client.change(current, reason);

    expect(events.onStatus).toHaveBeenCalledExactlyOnceWith(status);
  });

  it("does not take a failed permission request without network as a refusal", () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const { client, events } = connect(clientId);

    client.change("disconnected", NO_PERMISSION);

    expect(events.onStatus).toHaveBeenCalledExactlyOnceWith("offline");
  });

  it("keeps reporting the refusal until it connects", () => {
    const { client, events } = connect(clientId);

    client.change("disconnected", NO_PERMISSION);
    client.change("connecting");
    client.change("suspended", { code: 80002, statusCode: 400 });
    client.change("connected");
    client.change("disconnected");

    expect(events.onStatus.mock.calls).toEqual([["denied"], ["denied"], ["connected"], ["offline"]]);
  });

  it("takes a permission request that fails after connecting as a drop", () => {
    const { client, events } = connect(clientId);

    client.change("connected");
    client.change("disconnected", NO_PERMISSION);

    expect(events.onStatus).toHaveBeenLastCalledWith("offline");
  });

  it("says nothing while connecting", () => {
    const { client, events } = connect(clientId);

    client.change("connecting");

    expect(events.onStatus).not.toHaveBeenCalled();
  });

  it.each(["estado", "lances"])("reports a refusal of the channel %s", (name) => {
    const { client, events } = connect(clientId);

    client.channel(name).emit("failed");

    expect(events.onStatus).toHaveBeenCalledExactlyOnceWith("denied");
  });

  it("closes the client and reports nothing afterwards", () => {
    const { client, channel, events, estado } = connect(clientId);

    channel.close();
    estado.emit("failed");

    expect(client.close).toHaveBeenCalled();
    expect(events.onStatus).not.toHaveBeenCalled();
  });
});

describe("host", () => {
  it("uses only the modes of its role", () => {
    const { estado, lances } = connectHost();

    expect(estado.options).toEqual({ modes: ["publish", "presence", "presence_subscribe"] });
    expect(lances.options).toEqual({ modes: ["subscribe", "presence_subscribe"] });
    expect(estado.attach).toHaveBeenCalled();
  });

  it("enters a free room with its role", async () => {
    const { estado, events } = await hosting();

    expect(estado.presence.enter).toHaveBeenCalledExactlyOnceWith({ role: "host", since: expect.any(Number) });
    expect(events.onOtherHost).toHaveBeenCalledExactlyOnceWith(false);
    expect(events.onGuestCount).toHaveBeenLastCalledWith(0);
  });

  it("reports the free room only when it is already listening to the guests", async () => {
    const { estado, lances, events } = connectHost();
    const attached: (() => void)[] = [];
    lances.subscribe = () => new Promise<void>((resolve) => attached.push(resolve));

    estado.emit("attached");
    await settle();
    expect(events.onOtherHost).not.toHaveBeenCalled();

    attached.forEach((resolve) => resolve());
    await settle();
    expect(events.onOtherHost).toHaveBeenCalledExactlyOnceWith(false);
  });

  /** A host that entered and is still waiting to listen to the bids when `listen` is called. */
  async function entering() {
    const host = connectHost();
    const pending: (() => void)[] = [];
    host.lances.subscribe = () => new Promise<void>((resolve) => pending.push(resolve));
    host.client.change("connected");
    host.estado.emit("attached");
    await settle();
    const listen = async () => {
      pending.forEach((resolve) => resolve());
      await settle();
    };
    return { ...host, listen };
  }

  it("sees a host who entered while it was still starting to listen", async () => {
    const { client, channel, estado, events, listen } = await entering();

    // The presence only tells who enters after it is being listened to.
    estado.members = [{ clientId: "host-2", data: { role: "host", since: Date.now() + 1000 } }];
    await listen();
    channel.publishState(state);

    expect(events.onOtherHost).toHaveBeenCalledExactlyOnceWith(true);
    expect(client.close).toHaveBeenCalled();
    expect(estado.publish).not.toHaveBeenCalled();
  });

  it("publishes nothing after a drop while starting, until the channel attaches again", async () => {
    const { client, channel, estado, events, listen } = await entering();

    client.change("disconnected");
    client.change("connected");
    await listen();
    channel.publishState(state);
    expect(estado.publish).not.toHaveBeenCalled();

    estado.emit("attached");
    await settle();
    channel.publishState(state);

    expect(events.onOtherHost).toHaveBeenLastCalledWith(false);
    expect(estado.publish).toHaveBeenCalledExactlyOnceWith("state", state);
  });

  it("waits for the next attach when the presence cannot be read after entering", async () => {
    const { channel, estado, events, listen } = await entering();
    estado.presence.get.mockRejectedValueOnce(new Error("channel suspended"));

    await listen();
    channel.publishState(state);
    expect(events.onOtherHost).not.toHaveBeenCalled();
    expect(estado.publish).not.toHaveBeenCalled();

    estado.emit("attached");
    await settle();

    expect(events.onOtherHost).toHaveBeenCalledExactlyOnceWith(false);
    expect(estado.presence.enter).toHaveBeenCalledTimes(1);
  });

  it("tells when it took the room by the clock of Ably, the same for all devices", async () => {
    vi.spyOn(Date, "now").mockReturnValue(5000);
    const { client, estado } = connectHost();
    client.time.mockResolvedValue(1000);

    estado.emit("attached");
    await settle();

    expect(estado.presence.enter).toHaveBeenCalledExactlyOnceWith({ role: "host", since: 1000 });
  });

  it("sees a host who entered while it was asking for the time", async () => {
    const { client, estado, events } = connectHost();
    // The other one took the room meanwhile, at an earlier time, and already conducts it.
    client.time.mockImplementation(async () => {
      estado.members = [{ clientId: "host-2", data: { role: "host", since: 900 } }];
      return 1000;
    });

    estado.emit("attached");
    await settle();

    expect(events.onOtherHost).toHaveBeenCalledExactlyOnceWith(true);
    expect(estado.presence.enter).not.toHaveBeenCalled();
  });

  it("tries again shortly when it cannot get the time of Ably", async () => {
    vi.useFakeTimers();
    const { client, estado, events } = connectHost();
    client.time.mockRejectedValueOnce(new Error("no network"));

    estado.emit("attached");
    await vi.advanceTimersByTimeAsync(0);
    expect(estado.presence.enter).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2000);

    expect(estado.presence.enter).toHaveBeenCalledTimes(1);
    expect(events.onOtherHost).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("does not take over a room with another host", async () => {
    const { client, channel, events, estado, lances } = connectHost();
    estado.members = [{ clientId: "host-2", data: { role: "host" } }];

    client.change("connected");
    estado.emit("attached");
    await settle();
    channel.publishState(state);

    expect(events.onOtherHost).toHaveBeenCalledExactlyOnceWith(true);
    expect(estado.presence.enter).not.toHaveBeenCalled();
    expect(estado.publish).not.toHaveBeenCalled();
    expect(lances.messages).toEqual({});
    expect(events.onGuestCount).not.toHaveBeenCalled();
  });

  it("does not take itself, before a reload, as another host", async () => {
    const { events, estado } = connectHost("host-1");
    estado.members = [{ clientId: "host-1", data: { role: "host" } }];

    estado.emit("attached");
    await settle();

    expect(events.onOtherHost).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("looks for another host only once", async () => {
    const { estado, events } = await hosting();

    estado.emit("attached");
    await settle();

    expect(events.onOtherHost).toHaveBeenCalledTimes(1);
  });

  it("looks again on the next attach when it could not enter", async () => {
    const { estado, events } = connectHost();
    estado.presence.enter.mockRejectedValueOnce(new Error("lost connection"));

    estado.emit("attached");
    await settle();
    expect(events.onOtherHost).not.toHaveBeenCalled();
    estado.emit("attached");
    await settle();

    expect(events.onOtherHost).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("tries to enter again shortly, without waiting for another attach", async () => {
    vi.useFakeTimers();
    const { estado, events } = connectHost();
    estado.presence.enter.mockRejectedValueOnce(new Error("rate limit"));

    estado.emit("attached");
    await vi.advanceTimersByTimeAsync(1999);
    expect(estado.presence.enter).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);

    expect(events.onOtherHost).toHaveBeenCalledExactlyOnceWith(false);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(estado.presence.enter).toHaveBeenCalledTimes(2);
  });

  it("does not enter twice when an attach comes before the next try", async () => {
    vi.useFakeTimers();
    const { estado, events } = connectHost();
    estado.presence.enter.mockRejectedValueOnce(new Error("rate limit"));

    estado.emit("attached");
    await vi.advanceTimersByTimeAsync(0);
    estado.emit("attached");
    await vi.advanceTimersByTimeAsync(10_000);

    expect(estado.presence.enter).toHaveBeenCalledTimes(2);
    expect(events.onOtherHost).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("stops trying to enter after closing", async () => {
    vi.useFakeTimers();
    const { channel, estado } = connectHost();
    estado.presence.enter.mockRejectedValue(new Error("rate limit"));

    estado.emit("attached");
    await vi.advanceTimersByTimeAsync(0);
    channel.close();
    await vi.advanceTimersByTimeAsync(10_000);

    expect(estado.presence.enter).toHaveBeenCalledTimes(1);
  });

  it("publishes the state only while connected", async () => {
    const { client, channel, estado } = await hosting();

    channel.publishState(state);
    client.change("disconnected");
    channel.publishState({ ...state, version: 2 });

    expect(estado.publish).toHaveBeenCalledExactlyOnceWith("state", state);
  });

  it("receives the bids and the sync requests with their author", async () => {
    const { lances, events } = await hosting();

    lances.receive("bid", bid, "guest-1");
    lances.receive("sync", null, "guest-2");

    expect(events.onBid).toHaveBeenCalledExactlyOnceWith(bid, "guest-1");
    expect(events.onSync).toHaveBeenCalledExactlyOnceWith("guest-2");
  });

  it("ignores malformed messages and messages without an author", async () => {
    const { lances, events } = await hosting();

    lances.receive("bid", { ...bid, value: "5" }, "guest-1");
    lances.receive("bid", bid);
    lances.receive("sync", { turn: 1 }, "guest-1");
    lances.receive("sync", null);

    expect(events.onBid).not.toHaveBeenCalled();
    expect(events.onSync).not.toHaveBeenCalled();
  });

  it("counts the guests present, each one once", async () => {
    const { lances, events } = await hosting();
    lances.members = [
      { clientId: "guest-1", data: { role: "guest" } },
      { clientId: "guest-1", data: { role: "guest" } },
      { clientId: "guest-2", data: { role: "guest" } },
      { clientId: "host-9", data: { role: "host" } },
      { clientId: "guest-3" },
    ];

    lances.presenceListener();
    await settle();

    expect(events.onGuestCount).toHaveBeenLastCalledWith(2);
  });
});

describe("host after a drop", () => {
  /** A host that took the room at 1000, lost the connection and got it back. */
  async function back() {
    vi.spyOn(Date, "now").mockReturnValue(1000);
    const host = await hosting();
    host.client.change("disconnected");
    host.client.change("connected");
    return host;
  }
  const other = (since: number, clientId = "host-2") => ({ clientId, data: { role: "host", since } });

  it("publishes nothing until it sees that the room is still free", async () => {
    const { channel, estado, events } = await back();

    channel.publishState(state);
    // Before the channel attaches again, the presence may be the one from before the drop.
    estado.presenceListener();
    await settle();
    channel.publishState(state);
    expect(estado.publish).not.toHaveBeenCalled();
    expect(events.onOtherHost).toHaveBeenCalledTimes(1);

    estado.emit("attached", true);
    await settle();
    channel.publishState(state);

    expect(events.onOtherHost.mock.calls).toEqual([[false], [false]]);
    expect(estado.publish).toHaveBeenCalledExactlyOnceWith("state", state);
  });

  it("leaves the room to a host who took it later", async () => {
    const { client, channel, estado, events } = await back();
    estado.members = [other(2000)];

    estado.emit("attached");
    await settle();
    channel.publishState(state);

    expect(events.onOtherHost.mock.calls).toEqual([[false], [true]]);
    expect(client.close).toHaveBeenCalled();
    expect(estado.publish).not.toHaveBeenCalled();
  });

  it.each([
    ["earlier", other(500)],
    ["at the same time with a lesser identifier", other(1000, "host-0")],
    ["without telling when", { clientId: "host-2", data: { role: "host" } }],
    ["before reloading, as itself", other(500, "host-1")],
    // Its own entry in the presence.
    ["at the same time with the same identifier", other(1000, "host-1")],
  ])("keeps the room with a host who took it %s", async (_, member) => {
    const { client, estado, events } = await back();
    estado.members = [member];

    estado.emit("attached");
    await settle();
    estado.presenceListener();
    await settle();

    expect(events.onOtherHost.mock.calls).toEqual([[false], [false]]);
    expect(client.close).not.toHaveBeenCalled();
  });

  it("publishes nothing while giving the room up", async () => {
    const { channel, estado, events } = await hosting();
    // As the screen does: it pauses the countdown, which publishes.
    events.onOtherHost.mockImplementation((present: boolean) => {
      if (present) channel.publishState(state);
    });
    estado.members = [other(Date.now() + 1000)];

    estado.presenceListener();
    await settle();

    expect(events.onOtherHost).toHaveBeenLastCalledWith(true);
    expect(estado.publish).not.toHaveBeenCalled();
  });

  it("asks for the state to be published when another host enters or leaves", async () => {
    const { events, estado } = await hosting();
    // Back from a drop, it may still send what it had to the phones.
    estado.members = [other(Date.now() - 1000)];

    estado.presenceListener({ action: "enter", clientId: "host-2" });
    await settle();

    expect(events.onSync).toHaveBeenCalledExactlyOnceWith("host-2");
  });

  it("asks for no publication while it cannot publish", async () => {
    const { client, events, estado } = await hosting();
    client.change("disconnected");

    estado.presenceListener({ action: "leave", clientId: "host-2" });
    await settle();

    expect(events.onSync).not.toHaveBeenCalled();
  });

  it("asks for no publication after closing", async () => {
    const { channel, events, estado } = await hosting();

    estado.presenceListener({ action: "leave", clientId: "host-2" });
    channel.close();
    await settle();

    expect(events.onSync).not.toHaveBeenCalled();
  });

  // A tab duplicated without the mark of the identifier in use: two connections with one id.
  it("leaves the room to a later host with the same identifier", async () => {
    const { client, estado, events } = await hosting();
    estado.members = [other(Date.now() - 1000, "host-1"), other(Date.now() + 1000, "host-1")];

    estado.presenceListener();
    await settle();

    expect(events.onOtherHost).toHaveBeenLastCalledWith(true);
    expect(client.close).toHaveBeenCalled();
  });

  it("leaves the room as soon as the presence shows the later host", async () => {
    const { client, estado, events } = await hosting();
    estado.members = [other(Date.now() + 1000)];

    estado.presenceListener();
    await settle();

    expect(events.onOtherHost).toHaveBeenLastCalledWith(true);
    expect(client.close).toHaveBeenCalled();
  });
});

describe("guest", () => {
  it("uses only the modes of its role", () => {
    const { estado, lances } = connectGuest();

    expect(estado.options).toEqual({ modes: ["subscribe", "presence_subscribe"] });
    expect(lances.options).toEqual({ modes: ["publish", "presence"] });
    expect(lances.attach).toHaveBeenCalled();
  });

  it("enters the bids channel with its role, once", () => {
    const { lances } = connectGuest();

    lances.emit("attached");
    lances.emit("attached");

    expect(lances.presence.enter).toHaveBeenCalledExactlyOnceWith({ role: "guest" });
  });

  it("tries to enter again on the next attach when it could not", async () => {
    const { lances } = connectGuest();
    lances.presence.enter.mockRejectedValueOnce(new Error("lost connection"));

    lances.emit("attached");
    await settle();
    lances.emit("attached");

    expect(lances.presence.enter).toHaveBeenCalledTimes(2);
  });

  it.each(["attached", "update"])("asks for the state on %s without resuming", (event) => {
    const { client, estado, lances } = connectGuest();
    client.change("connected");

    estado.emit(event, false);

    expect(lances.publish).toHaveBeenCalledExactlyOnceWith("sync", null);
  });

  it("does not ask for the state when the session is resumed", () => {
    const { client, estado, lances } = connectGuest();
    client.change("connected");

    estado.emit("attached", true);

    expect(lances.publish).not.toHaveBeenCalled();
  });

  it("sends a bid only while connected", () => {
    const { client, channel, lances } = connectGuest();

    channel.sendBid(bid);
    client.change("connected");
    channel.sendBid({ ...bid, requestId: "r2" });
    client.change("disconnected");
    channel.sendBid({ ...bid, requestId: "r3" });
    channel.sendSync();

    expect(lances.publish).toHaveBeenCalledExactlyOnceWith("bid", { ...bid, requestId: "r2" });
  });

  it("receives the state published by a host", () => {
    const { estado, events } = connectGuest();

    estado.receive("state", state, "host-1");

    expect(events.onState).toHaveBeenCalledExactlyOnceWith(state);
  });

  it.each([
    [state, "guest-2"],
    [state, undefined],
    [{ ...state, version: -1 }, "host-1"],
  ])("ignores the state %j from %s", (data, author) => {
    const { estado, events } = connectGuest();

    estado.receive("state", data, author);

    expect(events.onState).not.toHaveBeenCalled();
  });

  it("tells whether a host is present", async () => {
    const { estado, events } = connectGuest();

    estado.emit("attached", true);
    await settle();
    expect(events.onHostPresent).toHaveBeenLastCalledWith(false);

    estado.members = [{ clientId: "host-1", data: { role: "host" } }];
    estado.presenceListener();
    await settle();
    expect(events.onHostPresent).toHaveBeenLastCalledWith(true);

    estado.members = [{ clientId: "guest-2", data: { role: "host" } }];
    estado.presenceListener();
    await settle();
    expect(events.onHostPresent).toHaveBeenLastCalledWith(false);
  });
});
