/* The room over Ably. This file and the token route are the only ones that import the SDK. */
import { createClient, type ChannelMode, type ConnectionStateChange } from "@ably/pubsub-device";
import { parseBidRequest, parseRoomState, parseSync } from "../rules/messages";
import type { ConnectionStatus, RoomConnector } from "./channel";

const AUTH_URL = "/api/v2/ably-token";
/** The SDK could not get the permission from `AUTH_URL`. */
const AUTH_REQUEST_FAILED = 80019;
/** How long the host waits to try again to enter the room. */
const RETRY_MS = 2000;

type Member = { clientId: string; data?: unknown };

function hasRole(member: Member, role: "host" | "guest"): boolean {
  return (member.data as { role?: unknown } | undefined)?.role === role;
}

const isHost = (member: Member) => hasRole(member, "host") && member.clientId.startsWith("host-");

/** When a host took the room, by the clock of Ably: the clocks of the devices differ. */
function takenAt(member: Member): number {
  const since = (member.data as { since?: unknown }).since;
  return typeof since === "number" ? since : 0;
}

/** Failed promises of the SDK: the connection status and the next attach already deal with them. */
function ignore(): void {}

/**
 * Turns the changes of the connection into the status of the screen. The SDK does not tell an
 * error answered by `AUTH_URL` from a request that never got there: it is taken as a refusal when
 * it happens before the first connection, with the browser online, and as a drop afterwards.
 */
function statusReader() {
  let connected = false;
  let refused = false;

  return ({ current, reason }: ConnectionStateChange): ConnectionStatus | null => {
    if (current === "initialized" || current === "connecting") return null;
    if (current === "connected") {
      connected = true;
      refused = false;
      return "connected";
    }
    if (current === "failed" || reason?.statusCode === 429) return "denied";
    if (reason?.code === AUTH_REQUEST_FAILED && !connected && navigator.onLine) refused = true;
    return refused ? "denied" : "offline";
  };
}

function open(room: string, clientId: string, onStatus: (status: ConnectionStatus) => void) {
  const client = createClient({
    authUrl: AUTH_URL,
    authParams: { clientId },
    clientId,
    // A bid made without connection is discarded, never sent later.
    queueMessages: false,
    // The SDK would close for good on "pagehide", even for a page the browser keeps to show again.
    closeOnUnload: false,
  });
  let closed = false;
  const statusOf = statusReader();

  function close() {
    closed = true;
    window.removeEventListener("pagehide", leave);
    client.close();
  }

  // Closing leaves the presence at once. A page kept by the browser may still be shown again.
  function leave(event: PageTransitionEvent) {
    if (!event.persisted) close();
  }
  window.addEventListener("pagehide", leave);

  client.connection.on((change) => {
    const status = statusOf(change);
    if (status && !closed) onStatus(status);
  });

  return {
    channel(name: "estado" | "lances", modes: ChannelMode[]) {
      const channel = client.channels.get(`leilao:${room}:${name}`, { modes });
      channel.on("failed", () => {
        if (!closed) onStatus("denied");
      });
      return channel;
    },
    isConnected: () => !closed && client.connection.state === "connected",
    /** The time of the service, the same for every device. */
    time: () => client.time(),
    isClosed: () => closed,
    close,
  };
}

export const ablyConnector: RoomConnector = {
  host(room, clientId, events) {
    let looked = false;
    let hosting = false;
    /** True once the guests are being listened to and the other hosts watched. */
    let ready = false;
    /** False from a drop until the channel attaches again: the presence may be the one from before. */
    let fresh = false;
    /** False from a drop until the presence shows that the room is still this host's. */
    let confirmed = false;
    let since = 0;
    const link = open(room, clientId, (status) => {
      if (status !== "connected") {
        confirmed = false;
        fresh = false;
      }
      events.onStatus(status);
    });
    const estado = link.channel("estado", ["publish", "presence", "presence_subscribe"]);
    const lances = link.channel("lances", ["subscribe", "presence_subscribe"]);

    async function countGuests() {
      const members = await lances.presence.get();
      if (link.isClosed()) return;
      const guests = members.filter((member) => hasRole(member, "guest"));
      events.onGuestCount(new Set(guests.map((member) => member.clientId)).size);
    }

    /** Resolves when the channel is attached, so what the guests send from then on arrives. */
    async function listen() {
      await Promise.all([
        lances
          .subscribe("bid", ({ data, clientId: author }) => {
            const bid = parseBidRequest(data);
            if (bid && author && !link.isClosed()) events.onBid(bid, author);
          })
          .catch(ignore),
        lances
          .subscribe("sync", ({ data, clientId: author }) => {
            if (parseSync(data) && author && !link.isClosed()) events.onSync(author);
          })
          .catch(ignore),
      ]);
      if (link.isClosed()) return;
      lances.presence.subscribe(() => void countGuests().catch(ignore)).catch(ignore);
      countGuests().catch(ignore);
    }

    /**
     * Another host who took the room after this one, or at the same time with a greater identifier.
     * It may have the same identifier, as a duplicated tab does; what this page left in the presence
     * before a reload is older, and its own entry is of the same time.
     */
    function tookItLater(member: Member): boolean {
      if (!isHost(member)) return false;
      const other = takenAt(member);
      return other > since || (other === since && member.clientId > clientId);
    }

    function leaveToOther() {
      // Before telling the screen, which pauses and would publish on the way out.
      confirmed = false;
      events.onOtherHost(true);
      link.close();
    }

    /**
     * Gives the room up to a later host. `attached` tells that the channel has just attached, so
     * the presence is up to date and can also tell that the room is still this host's.
     */
    async function lookAgain(attached: boolean) {
      const members = await estado.presence.get();
      if (link.isClosed()) return;
      if (members.some(tookItLater)) {
        leaveToOther();
      } else if (attached && !confirmed && link.isConnected()) {
        confirmed = true;
        events.onOtherHost(false);
      }
    }

    async function takeOver() {
      // Before looking: whoever takes the room from here on has a later time and keeps it.
      since = await link.time();
      if (link.isClosed()) return;
      const members = await estado.presence.get();
      if (link.isClosed()) return;
      if (members.some((member) => isHost(member) && member.clientId !== clientId)) {
        events.onOtherHost(true);
        return;
      }
      await estado.presence.enter({ role: "host", since });
      if (link.isClosed()) return;
      hosting = true;
      await listen();
      if (link.isClosed()) return;
      // Also on the hosts who enter at the same time: all but one give the room up. The one who
      // keeps it publishes again: who was away may have sent what it had published, on return.
      estado.presence
        .subscribe((member) => {
          lookAgain(false)
            .then(() => {
              if (confirmed && !link.isClosed()) events.onSync(member.clientId);
            })
            .catch(ignore);
        })
        .catch(ignore);
      // The subscription says nothing of who entered before it: looks once more. Without the
      // presence, as after a drop, the next attach looks again.
      const present = await estado.presence.get().catch(() => null);
      if (link.isClosed()) return;
      ready = true;
      if (!present) return;
      if (present.some(tookItLater)) {
        leaveToOther();
      } else {
        confirmed = fresh && link.isConnected();
        events.onOtherHost(false);
      }
    }

    let retry: ReturnType<typeof setTimeout> | undefined;

    function enterRoom() {
      clearTimeout(retry);
      if (looked || link.isClosed()) return;
      looked = true;
      takeOver().catch(() => {
        looked = false;
        // A refused entry (a limit of the service, say) may leave the channel attached.
        retry = setTimeout(enterRoom, RETRY_MS);
      });
    }

    // Only until it gets in: after that, the SDK re-enters the presence by itself, and each new
    // attach, as after a drop, is the time to see who else is there.
    estado.on(["attached", "update"], () => {
      fresh = true;
      if (ready) lookAgain(true).catch(ignore);
      else if (!hosting) enterRoom();
    });
    estado.attach().catch(ignore);

    return {
      publishState(state) {
        if (confirmed && link.isConnected()) estado.publish("state", state).catch(ignore);
      },
      close: link.close,
    };
  },

  guest(room, clientId, events) {
    const link = open(room, clientId, events.onStatus);
    const estado = link.channel("estado", ["subscribe", "presence_subscribe"]);
    const lances = link.channel("lances", ["publish", "presence"]);
    let entered = false;

    function send(name: "bid" | "sync", data: unknown) {
      if (link.isConnected()) lances.publish(name, data).catch(ignore);
    }
    const sendSync = () => send("sync", null);

    async function reportHost() {
      const members = await estado.presence.get();
      if (!link.isClosed()) events.onHostPresent(members.some(isHost));
    }

    estado
      .subscribe("state", ({ data, clientId: author }) => {
        const state = parseRoomState(data);
        if (state && author?.startsWith("host-") && !link.isClosed()) events.onState(state);
      })
      .catch(ignore);
    estado.presence.subscribe(() => void reportHost().catch(ignore)).catch(ignore);
    estado.on(["attached", "update"], ({ resumed }) => {
      if (!resumed) sendSync();
      // With nobody present, the presence reports nothing by itself.
      reportHost().catch(ignore);
    });

    lances.on("attached", () => {
      if (entered) return;
      entered = true;
      lances.presence.enter({ role: "guest" }).catch(() => {
        entered = false;
      });
    });
    lances.attach().catch(ignore);

    return {
      sendBid: (bid) => send("bid", bid),
      sendSync,
      close: link.close,
    };
  },
};
