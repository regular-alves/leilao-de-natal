/*
 * A room in memory, for the tests: it links several screens without network.
 *
 * A drop that the screen notices is `drop`: from then on, what it sends is discarded. After a short
 * one, Ably resumes the session: it delivers late what was missed and no `sync` is sent by the
 * channel. Here that is `resume`; `restore` is a return without resuming, in which the missed
 * messages are lost and the channel sends `sync`.
 *
 * Before a screen notices a drop, the SDK still takes what it sends and sends it again on return,
 * even with `queueMessages: false`. Here that is `stall`, for the guests.
 *
 * A host who comes back from a drop publishes only after `onOtherHost(false)`, and gives the room
 * up if another one took it meanwhile.
 *
 * It differs from Ably in the presence: after an abrupt drop, it takes about 15 s to go away in
 * Ably, and no time here.
 */
import { parseBidRequest, parseRoomState } from "../rules/messages";
import type { GuestEvents, HostEvents, RoomConnector } from "./channel";

export type FakeRoom = {
  connector: RoomConnector;
  /** Takes the network away from every screen with this identifier. Nothing is queued. */
  drop(clientId: string): void;
  /**
   * Takes the network away from the guests with this identifier without them noticing: they stay
   * connected and present, miss what is sent to them, and what they send goes on return.
   */
  stall(clientId: string): void;
  restore(clientId: string): void;
  /** Like `restore`, resuming: the guest gets the states it missed and sends no `sync`. */
  resume(clientId: string): void;
  /** Like `drop`, reported as a refusal. Before the first connection, nothing else follows. */
  deny(clientId: string): void;
  /** Delay of everything delivered from now on, in ms. */
  setDelay(ms: number): void;
  /** How many times each message sent from now on arrives. */
  setCopies(copies: number): void;
};

type Screen = { code: string; clientId: string; online: boolean; closed: boolean } & (
  | {
      role: "host";
      events: HostEvents;
      hosting: boolean;
      checked: boolean;
      /** False from a drop until the room is seen to be still this host's. */
      confirmed: boolean;
      /** Order in which it took the room. */
      since: number;
    }
  | {
      role: "guest";
      events: GuestEvents;
      missed: (() => void)[];
      /** Without network, without having noticed it. */
      stalled: boolean;
      /** What it sent meanwhile. */
      unsent: (() => void)[];
    }
);
type Host = Extract<Screen, { role: "host" }>;
type Guest = Extract<Screen, { role: "guest" }>;

/** The content as it would arrive over the network. */
function sent(data: unknown): unknown {
  return data === undefined ? undefined : JSON.parse(JSON.stringify(data));
}

export function createFakeRoom(): FakeRoom {
  const screens: Screen[] = [];
  let delay = 0;
  let copies = 1;
  let taken = 0;

  const hostsOf = (code: string) => screens.filter((s): s is Host => s.role === "host" && s.code === code);
  const guestsOf = (code: string) => screens.filter((s): s is Guest => s.role === "guest" && s.code === code);
  const isPresent = (screen: Screen) => screen.online && !screen.closed;
  const activeHosts = (code: string) => hostsOf(code).filter((host) => host.hosting && isPresent(host));

  function later(screen: Screen, deliver: () => void): void {
    setTimeout(() => {
      if (!screen.closed) deliver();
    }, delay);
  }

  /** Delivers only if the screen still has network when it arrives. */
  function receive(screen: Screen, deliver: () => void): void {
    later(screen, () => {
      if (screen.online) deliver();
    });
  }

  function reportPresence(code: string): void {
    for (const host of hostsOf(code)) {
      receive(host, () => {
        if (!host.hosting) return;
        const present = guestsOf(code).filter(isPresent);
        host.events.onGuestCount(new Set(present.map((guest) => guest.clientId)).size);
      });
    }
    for (const guest of guestsOf(code)) {
      receive(guest, () => guest.events.onHostPresent(activeHosts(code).length > 0));
    }
  }

  /** To the host conducting the room, now or, after an unnoticed drop, on return. */
  function send(guest: Guest, deliver: (host: Host) => void): void {
    if (!isPresent(guest)) return;
    const go = () => {
      for (const host of activeHosts(guest.code)) {
        for (let copy = 0; copy < copies; copy++) receive(host, () => deliver(host));
      }
    };
    if (guest.stalled) guest.unsent.push(go);
    else go();
  }

  function sendSync(guest: Guest): void {
    send(guest, (host) => host.events.onSync(guest.clientId));
  }

  /** Takes the room if it is free, or gives it up if another host took it during a drop. */
  function lookForHosts(host: Host): void {
    const others = activeHosts(host.code).filter((other) => other.clientId !== host.clientId);
    if (!host.checked) {
      host.checked = true;
      host.hosting = others.length === 0;
      host.since = ++taken;
      host.confirmed = host.hosting;
      host.events.onOtherHost(!host.hosting);
    } else if (host.hosting) {
      const occupied = others.some((other) => other.since > host.since);
      host.hosting = !occupied;
      host.confirmed = !occupied;
      host.events.onOtherHost(occupied);
    }
  }

  function connected(screen: Screen, resumed = false): void {
    screen.events.onStatus("connected");
    if (screen.role === "host") lookForHosts(screen);
    reportPresence(screen.code);
    if (screen.role !== "guest") return;
    screen.stalled = false;
    screen.unsent.splice(0).forEach((go) => go());
    const missed = screen.missed.splice(0);
    if (resumed) missed.forEach((deliver) => deliver());
    else sendSync(screen);
  }

  function join(screen: Screen): () => void {
    screens.push(screen);
    receive(screen, () => connected(screen));
    return () => {
      screen.closed = true;
      reportPresence(screen.code);
    };
  }

  const openScreens = (clientId: string) => screens.filter((s) => s.clientId === clientId && !s.closed);

  function disconnect(clientId: string, status: "offline" | "denied"): void {
    for (const screen of openScreens(clientId)) {
      screen.online = false;
      if (screen.role === "host") screen.confirmed = false;
      later(screen, () => screen.events.onStatus(status));
      reportPresence(screen.code);
    }
  }

  function restore(clientId: string, resumed = false): void {
    for (const screen of openScreens(clientId)) {
      screen.online = true;
      receive(screen, () => connected(screen, resumed));
    }
  }

  return {
    connector: {
      host(code, clientId, events) {
        const host: Host = {
          role: "host",
          code,
          clientId,
          events,
          online: true,
          closed: false,
          hosting: false,
          checked: false,
          confirmed: false,
          since: 0,
        };
        const close = join(host);
        return {
          close,
          publishState(state) {
            if (!host.confirmed || !isPresent(host)) return;
            const data = sent(state);
            for (const guest of guestsOf(code)) {
              for (let copy = 0; copy < copies; copy++) {
                const deliver = () => {
                  const received = parseRoomState(data);
                  if (received) guest.events.onState(received);
                };
                later(guest, () => (guest.online && !guest.stalled ? deliver() : guest.missed.push(deliver)));
              }
            }
          },
        };
      },
      guest(code, clientId, events) {
        const guest: Guest = {
          role: "guest",
          code,
          clientId,
          events,
          missed: [],
          stalled: false,
          unsent: [],
          online: true,
          closed: false,
        };
        const close = join(guest);
        return {
          close,
          sendSync: () => sendSync(guest),
          sendBid(bid) {
            const data = sent(bid);
            send(guest, (host) => {
              const received = parseBidRequest(data);
              if (received) host.events.onBid(received, clientId);
            });
          },
        };
      },
    },
    drop: (clientId) => disconnect(clientId, "offline"),
    stall: (clientId) => {
      for (const screen of openScreens(clientId)) {
        if (screen.role === "guest") screen.stalled = true;
      }
    },
    restore: (clientId) => restore(clientId),
    resume: (clientId) => restore(clientId, true),
    deny: (clientId) => disconnect(clientId, "denied"),
    setDelay: (ms) => {
      delay = ms;
    },
    setCopies: (count) => {
      copies = count;
    },
  };
}
