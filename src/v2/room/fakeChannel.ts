/*
 * A room in memory, for the tests: it links several screens without network.
 *
 * It differs from Ably in two ways. After a short drop, Ably resumes the session: it delivers what
 * was missed and no `sync` is sent; here the messages are discarded and `sync` is always sent.
 * After an abrupt drop, the presence takes about 15 s to go away in Ably, and no time here.
 */
import { parseBidRequest, parseRoomState } from "../rules/messages";
import type { GuestEvents, HostEvents, RoomConnector } from "./channel";

export type FakeRoom = {
  connector: RoomConnector;
  /** Takes the network away from every screen with this identifier. Nothing is queued. */
  drop(clientId: string): void;
  restore(clientId: string): void;
  /** Like `drop`, reported as a refusal. Before the first connection, nothing else follows. */
  deny(clientId: string): void;
  /** Delay of everything delivered from now on, in ms. */
  setDelay(ms: number): void;
  /** How many times each message sent from now on arrives. */
  setCopies(copies: number): void;
};

type Screen = { code: string; clientId: string; online: boolean; closed: boolean } & (
  | { role: "host"; events: HostEvents; hosting: boolean; checked: boolean }
  | { role: "guest"; events: GuestEvents }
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

  function sendSync(guest: Guest): void {
    if (!isPresent(guest)) return;
    for (const host of activeHosts(guest.code)) {
      for (let copy = 0; copy < copies; copy++) {
        receive(host, () => host.events.onSync(guest.clientId));
      }
    }
  }

  function connected(screen: Screen): void {
    screen.events.onStatus("connected");
    if (screen.role === "host" && !screen.checked) {
      screen.checked = true;
      const occupied = activeHosts(screen.code).some((host) => host.clientId !== screen.clientId);
      screen.hosting = !occupied;
      screen.events.onOtherHost(occupied);
    }
    reportPresence(screen.code);
    if (screen.role === "guest") sendSync(screen);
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
      later(screen, () => screen.events.onStatus(status));
      reportPresence(screen.code);
    }
  }

  function restore(clientId: string): void {
    for (const screen of openScreens(clientId)) {
      screen.online = true;
      receive(screen, () => connected(screen));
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
        };
        const close = join(host);
        return {
          close,
          publishState(state) {
            if (!host.hosting || !isPresent(host)) return;
            const data = sent(state);
            for (const guest of guestsOf(code)) {
              for (let copy = 0; copy < copies; copy++) {
                receive(guest, () => {
                  const received = parseRoomState(data);
                  if (received) guest.events.onState(received);
                });
              }
            }
          },
        };
      },
      guest(code, clientId, events) {
        const guest: Guest = { role: "guest", code, clientId, events, online: true, closed: false };
        const close = join(guest);
        return {
          close,
          sendSync: () => sendSync(guest),
          sendBid(bid) {
            if (!isPresent(guest)) return;
            const data = sent(bid);
            for (const host of activeHosts(code)) {
              for (let copy = 0; copy < copies; copy++) {
                receive(host, () => {
                  const received = parseBidRequest(data);
                  if (received) host.events.onBid(received, clientId);
                });
              }
            }
          },
        };
      },
    },
    drop: (clientId) => disconnect(clientId, "offline"),
    restore,
    deny: (clientId) => disconnect(clientId, "denied"),
    setDelay: (ms) => {
      delay = ms;
    },
    setCopies: (count) => {
      copies = count;
    },
  };
}
