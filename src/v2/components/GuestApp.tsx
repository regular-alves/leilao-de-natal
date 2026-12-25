"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ablyConnector } from "../room/ablyChannel";
import type { GuestChannel, RoomConnector } from "../room/channel";
import { createGuestView, type GuestAction, guestViewReducer } from "../rules/guestView";
import { parseName } from "../rules/messages";
import { parseRoomCode } from "../rules/roomCode";
import { loadGuestId, loadGuestName, randomUuid, saveGuestName } from "../storage";
import { GuestEntry, GuestScreen } from "./GuestScreen";
import { Header } from "./Header";
import { useHydrated, useRefReducer } from "./hooks";
import { InvalidRoom } from "./InvalidRoom";
import { useClock } from "./useClock";

type Props = {
  /** The code as typed in the address. */
  sala: string;
  connector?: RoomConnector;
};

export function GuestApp({ sala, connector = ablyConnector }: Props) {
  const hydrated = useHydrated();
  const room = parseRoomCode(sala);

  if (!room) return <InvalidRoom />;
  return hydrated ? <Guest room={room} connector={connector} /> : <Header />;
}

function Guest({ room, connector }: { room: string; connector: RoomConnector }) {
  const [guestId] = useState(loadGuestId);
  const [savedName] = useState(loadGuestName);
  const [name, setName] = useState<string | null>(null);

  function enter(typed: string): boolean {
    const valid = parseName(typed);
    if (valid === null) return false;
    saveGuestName(valid);
    setName(valid);
    return true;
  }

  return (
    <>
      <Header />
      {name === null ? (
        <GuestEntry initialName={savedName} onEnter={enter} />
      ) : (
        <GuestRoom room={room} connector={connector} guestId={guestId} name={name} />
      )}
    </>
  );
}

type RoomProps = { room: string; connector: RoomConnector; guestId: string; name: string };

function GuestRoom({ room, connector, guestId, name }: RoomProps) {
  const [view, apply] = useRefReducer(guestViewReducer, () => createGuestView(guestId));
  const channelRef = useRef<GuestChannel | null>(null);

  useEffect(() => {
    const channel = connector.guest(room, guestId, {
      onStatus(status) {
        const { previous } = apply({ type: "status", status, now: Date.now() });
        // After a drop, what was missed may arrive late, with a time that has already passed.
        if (status === "connected" && (previous.status === "offline" || previous.status === "denied")) {
          channel.sendSync();
        }
      },
      onState: (state) => apply({ type: "state", state, now: Date.now() }),
      onHostPresent: (present) => apply({ type: "hostPresent", present, now: Date.now() }),
    });
    channelRef.current = channel;
    // A page stopped with the screen locked handles the messages only when it is shown again.
    const askWhenShown = () => {
      if (document.visibilityState === "visible") channel.sendSync();
    };
    document.addEventListener("visibilitychange", askWhenShown);

    return () => {
      document.removeEventListener("visibilitychange", askWhenShown);
      channelRef.current = null;
      channel.close();
    };
  }, [room, connector, guestId, apply]);

  const tick = useCallback(() => void apply({ type: "tick", now: Date.now() }), [apply]);
  useClock(view.pending !== null || view.room?.timer.status === "running", tick);

  function bid(value: number) {
    if (!view.room) return;
    // `view` is what the buttons show: a newer state may have arrived without being drawn yet.
    const action: GuestAction = { type: "send", requestId: randomUuid(), seen: view.room, now: Date.now() };
    const { next } = apply(action);
    // Refused by the view, as on a double touch or if the auction changed, it is not sent.
    if (next.pending?.requestId !== action.requestId) return;
    const { requestId, turn } = next.pending;
    channelRef.current?.sendBid({ requestId, turn, value, name });
  }

  return <GuestScreen view={view} onBid={bid} />;
}
