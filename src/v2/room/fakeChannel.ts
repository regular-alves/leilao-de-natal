/*
 * A room in memory, for the tests: it links several screens without network.
 *
 * A drop that the screen notices is `drop`: from then on, what it sends is discarded. After a short
 * one, Ably resumes the session: it delivers late what was missed and no `sync` is sent by the
 * channel. Here that is `resume`; `restore` is a return without resuming, in which the missed
 * messages are lost and the channel sends `sync`.
 *
 * Before a screen notices a drop, the SDK still takes what it sends and sends it again on return,
 * even with `queueMessages: false`. Here that is `stall`. Such a host still receives.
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
   * Takes the network away from the screens with this identifier without them noticing: they stay
   * connected and present, and what they send goes on return. Guests miss what is sent to them.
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

type Screen = {
  code: string;
  clientId: string;
  online: boolean;
  closed: boolean;
  /** Without network, without having noticed it. */
  stalled: boolean;
  /** What it sent meanwhile. */
  unsent: (() => void)[];
} & (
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

  /** Tells the other hosts conducting the room that this one entered or left the presence. */
  function reportHosts(changed: Host): void {
    for (const other of activeHosts(changed.code)) {
      // The same identifier is a reload: the page before it is gone.
      if (other.clientId === changed.clientId) continue;
      receive(other, () => {
        if (other.hosting && other.confirmed) other.events.onSync(changed.clientId);
      });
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

  /** A host with the same identifier, a reload or a duplicated tab, takes the room from this one. */
  function replace(host: Host): void {
    host.hosting = false;
    host.confirmed = false;
    receive(host, () => host.events.onOtherHost(true));
  }

  /** Takes the room if it is free, or gives it up if another host took it during a drop. */
  function lookForHosts(host: Host): void {
    const others = activeHosts(host.code).filter((other) => other !== host);
    if (!host.checked) {
      host.checked = true;
      host.hosting = others.every((other) => other.clientId === host.clientId);
      host.since = ++taken;
      host.confirmed = host.hosting;
      if (host.hosting) others.forEach(replace);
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
    screen.stalled = false;
    const resend = () => screen.unsent.splice(0).forEach((go) => go());
    if (screen.role === "host") {
      // Before it looks for another host, as the SDK does.
      resend();
      const present = screen.hosting;
      lookForHosts(screen);
      if (present || screen.hosting) reportHosts(screen);
    }
    reportPresence(screen.code);
    if (screen.role !== "guest") return;
    resend();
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
      if (screen.role === "host" && screen.hosting) reportHosts(screen);
    };
  }

  const openScreens = (clientId: string) => screens.filter((s) => s.clientId === clientId && !s.closed);

  function disconnect(clientId: string, status: "offline" | "denied"): void {
    for (const screen of openScreens(clientId)) {
      screen.online = false;
      if (screen.role === "host") screen.confirmed = false;
      later(screen, () => screen.events.onStatus(status));
      reportPresence(screen.code);
      if (screen.role === "host" && screen.hosting) reportHosts(screen);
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
          stalled: false,
          unsent: [],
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
            const go = () => {
              for (const guest of guestsOf(code)) {
                for (let copy = 0; copy < copies; copy++) {
                  const deliver = () => {
                    const received = parseRoomState(data);
                    if (received) guest.events.onState(received);
                  };
                  later(guest, () => (guest.online && !guest.stalled ? deliver() : guest.missed.push(deliver)));
                }
              }
            };
            if (host.stalled) host.unsent.push(go);
            else go();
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
      for (const screen of openScreens(clientId)) screen.stalled = true;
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
