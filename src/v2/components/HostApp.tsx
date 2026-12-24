"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DEFAULT_SETTINGS } from "../../settings/settings";
import { ablyConnector } from "../room/ablyChannel";
import type { ConnectionStatus, RoomConnector } from "../room/channel";
import { createHostAuction, type HostAction, hostAuctionReducer, toRoomState } from "../rules/hostAuction";
import { parseRoomCode } from "../rules/roomCode";
import { DENIED_TEXT } from "../rules/roomTexts";
import { claimHostId, randomUuid } from "../storage";
import styles from "./CreateRoom.module.css";
import { Header } from "./Header";
import { useHydrated, useRefReducer } from "./hooks";
import { HostScreen } from "./HostScreen";
import { InvalidRoom } from "./InvalidRoom";
import { useClock } from "./useClock";

/** Minimum time before a publication that can wait: the item being typed and the requests. */
const PUBLISH_INTERVAL_MS = 300;

const OFFLINE_TEXT = "Sem conexão. A contagem foi pausada.";

type Props = {
  /** The code as typed in the address. */
  sala: string;
  connector?: RoomConnector;
};

export function HostApp({ sala, connector = ablyConnector }: Props) {
  const hydrated = useHydrated();
  const room = parseRoomCode(sala);

  if (!room) return <InvalidRoom />;
  return hydrated ? <Host room={room} connector={connector} /> : <Header />;
}

type Publisher = { now: () => void; soon: () => void };

function Host({ room, connector }: { room: string; connector: RoomConnector }) {
  const [auction, apply, read] = useRefReducer(hostAuctionReducer, () => createHostAuction(DEFAULT_SETTINGS));
  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const [occupied, setOccupied] = useState(false);
  const [guestCount, setGuestCount] = useState(0);
  // Each attempt to conduct the room opens a new channel.
  const [attempt, setAttempt] = useState(0);
  const publisher = useRef<Publisher | null>(null);

  // Publishes what changed. The passage of time alone publishes nothing.
  const dispatch = useCallback(
    (action: HostAction) => {
      const { previous, next } = apply(action);
      if (next.turn !== previous.turn) publisher.current?.now();
      else if (next.itemName !== previous.itemName) publisher.current?.soon();
    },
    [apply],
  );

  useEffect(() => {
    // A new one on each load of the page, so that the phones accept the versions from 1 again.
    const session = randomUuid();
    let version = 0;
    let publishedAt = -Infinity;
    let waiting: ReturnType<typeof setTimeout> | undefined;

    function publishNow() {
      clearTimeout(waiting);
      waiting = undefined;
      publishedAt = Date.now();
      channel.publishState(toRoomState(read(), session, ++version, publishedAt));
    }

    function publishSoon() {
      waiting ??= setTimeout(publishNow, Math.max(publishedAt + PUBLISH_INTERVAL_MS - Date.now(), 0));
    }

    // Nobody can bid on a room without connection or conducted elsewhere.
    const pause = () => dispatch({ type: "pause", now: Date.now() });

    const host = claimHostId();
    const channel = connector.host(room, host.id, {
      onStatus(status) {
        setStatus(status);
        if (status !== "connected") pause();
      },
      onOtherHost(present) {
        setOccupied(present);
        if (present) pause();
        else publishNow();
      },
      onBid: (request, guestId) => dispatch({ type: "bid", request, guestId, now: Date.now() }),
      onSync: publishSoon,
      onGuestCount: setGuestCount,
    });
    publisher.current = { now: publishNow, soon: publishSoon };

    return () => {
      publisher.current = null;
      clearTimeout(waiting);
      channel.close();
      host.release();
    };
  }, [room, connector, attempt, read, dispatch]);

  const tick = useCallback(() => dispatch({ type: "tick", now: Date.now() }), [dispatch]);
  useClock(auction.timer.status === "running", tick);

  const hasBid = auction.bids.length > 0;

  // With a bid, the browser asks before reloading or closing the page.
  useEffect(() => {
    if (!hasBid) return;
    const askToConfirm = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", askToConfirm);
    return () => window.removeEventListener("beforeunload", askToConfirm);
  }, [hasBid]);

  if (occupied) {
    return (
      <>
        <Header />
        <main className={styles.screen}>
          <p role="alert">Esta sala já está sendo conduzida em outra aba ou aparelho.</p>
          <button type="button" className={styles.createButton} onClick={() => setAttempt(attempt + 1)}>
            Tentar de novo
          </button>
        </main>
      </>
    );
  }

  return (
    <HostScreen
      auction={auction}
      room={room}
      guestCount={guestCount}
      error={status === "denied" ? DENIED_TEXT : status === "offline" ? OFFLINE_TEXT : null}
      disconnected={status === "denied" || status === "offline"}
      onRename={(name) => dispatch({ type: "rename", name, now: Date.now() })}
      onStart={() => dispatch({ type: "start", now: Date.now() })}
      onPause={() => dispatch({ type: "pause", now: Date.now() })}
      onUndo={() => dispatch({ type: "undo", now: Date.now() })}
      onReset={() => dispatch({ type: "reset", now: Date.now() })}
    />
  );
}
