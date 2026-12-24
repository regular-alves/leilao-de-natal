"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SettingsScreen } from "../../components/SettingsScreen";
import { ablyConnector } from "../room/ablyChannel";
import type { ConnectionStatus, RoomConnector } from "../room/channel";
import { createHostAuction, type HostAction, hostAuctionReducer, toRoomState } from "../rules/hostAuction";
import { parseRoomCode } from "../rules/roomCode";
import { DENIED_TEXT } from "../rules/roomTexts";
import { claimHostId, loadSettings, randomUuid, saveSettings } from "../storage";
import styles from "./CreateRoom.module.css";
import { Header } from "./Header";
import { useHydrated, useRefReducer } from "./hooks";
import { HostScreen, RoomInfo } from "./HostScreen";
import hostStyles from "./HostScreen.module.css";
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
  const [loaded] = useState(loadSettings);
  const [auction, apply, read] = useRefReducer(hostAuctionReducer, () => createHostAuction(loaded));
  const [screen, setScreen] = useState<"auction" | "settings">("auction");
  const titleRef = useRef<HTMLHeadingElement>(null);
  // Set when a time is refused; a press on the header button starts it over.
  const timeRefusedRef = useRef(false);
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
      if (next.turn !== previous.turn || next.settings !== previous.settings) publisher.current?.now();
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
        if (present) {
          pause();
          // Who tries to take the room again comes back to the auction.
          setScreen("auction");
        } else publishNow();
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

  // Saves changes only: what was just loaded is not written back.
  useEffect(() => {
    if (auction.settings !== loaded) saveSettings(auction.settings);
  }, [auction.settings, loaded]);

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

  function openSettings() {
    dispatch({ type: "pause", now: Date.now() });
    setScreen("settings");
  }

  function openAuction() {
    setScreen("auction");
    // The title is in the header, which stays mounted on both screens.
    titleRef.current?.focus();
  }

  // As in v1: pressing "Voltar ao leilão" leaves the time fields, which may refuse what was typed.
  // That click stays on the settings, so that the message is seen. A keyboard click has no click
  // count and comes after the message was shown.
  function handleHeaderClick(event: React.MouseEvent) {
    if (screen === "auction") openSettings();
    else if (event.detail === 0 || !timeRefusedRef.current) openAuction();
  }

  const error = status === "denied" ? DENIED_TEXT : status === "offline" ? OFFLINE_TEXT : null;

  return (
    <>
      <Header titleRef={titleRef}>
        <RoomInfo room={room} guestCount={guestCount} />
        <button type="button" onPointerDown={() => (timeRefusedRef.current = false)} onClick={handleHeaderClick}>
          {screen === "auction" ? "Configurações" : "Voltar ao leilão"}
        </button>
      </Header>
      {screen === "auction" ? (
        <HostScreen
          auction={auction}
          room={room}
          error={error}
          disconnected={status !== "connected"}
          onRename={(name) => dispatch({ type: "rename", name, now: Date.now() })}
          onStart={() => dispatch({ type: "start", now: Date.now() })}
          onPause={() => dispatch({ type: "pause", now: Date.now() })}
          onUndo={() => dispatch({ type: "undo", now: Date.now() })}
          onReset={() => dispatch({ type: "reset", now: Date.now() })}
        />
      ) : (
        <>
          {error && (
            <p role="alert" className={`${hostStyles.error} ${hostStyles.settingsError}`}>
              {error}
            </p>
          )}
          <SettingsScreen
            settings={auction.settings}
            ended={auction.timer.status === "ended"}
            onAddBidValue={(value) => dispatch({ type: "addBidValue", value, now: Date.now() })}
            onRemoveBidValue={(value) => dispatch({ type: "removeBidValue", value, now: Date.now() })}
            onSetTotal={(seconds) => dispatch({ type: "setTotal", seconds, now: Date.now() })}
            onRefuseTotal={() => (timeRefusedRef.current = true)}
          />
        </>
      )}
    </>
  );
}
