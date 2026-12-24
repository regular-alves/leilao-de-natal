import { type CSSProperties, useId, useRef } from "react";
import { mainButtonText } from "../../auction/view";
import { formatBRL, formatClock } from "../../format/format";
import { type HostAuction, toRoomState } from "../rules/hostAuction";
import { ALERT_MS } from "../rules/alert";
import { bidLabel, leaderText, timeLabel } from "../rules/roomTexts";
import { Header } from "./Header";
import { RoomQrCode } from "./RoomQrCode";
import styles from "./HostScreen.module.css";

type Props = {
  auction: HostAuction;
  room: string;
  guestCount: number;
  error: string | null;
  /** Without connection, nobody can bid: the countdown cannot be started. */
  disconnected: boolean;
  onRename: (name: string) => void;
  onStart: () => void;
  onPause: () => void;
  onUndo: () => void;
  onReset: () => void;
};

function guestCountText(count: number): string {
  if (count === 0) return "Nenhum convidado";
  return count === 1 ? "1 convidado" : `${count} convidados`;
}

export function HostScreen(props: Props) {
  const { auction, room, guestCount, error, disconnected, onRename, onStart, onPause, onUndo, onReset } = props;
  const mainButton = useRef<HTMLButtonElement>(null);
  const resetNoteId = useId();
  // What the guests see, at the time of the last action. Session and version only matter to them.
  const state = toRoomState(auction, "", 0, auction.now);
  const { status, remainingMs } = state.timer;
  const bid = formatBRL(state.bid);
  const leading = leaderText(state);
  const ended = status === "ended";
  // Only rendered in the browser, where the address is known.
  const address = `${window.location.origin}/v2/sala/${room}`;

  function undo() {
    // Without bids, "Desfazer" becomes unavailable and would leave the focus nowhere.
    if (auction.bids.length === 1) mainButton.current?.focus();
    onUndo();
  }

  return (
    <>
      <Header>
        <div className={styles.room}>
          <p className={styles.roomCode}>Sala {room}</p>
          <p className={styles.address}>{address}</p>
          <p className={styles.guests}>{guestCountText(guestCount)}</p>
        </div>
      </Header>
      <main className={styles.screen}>
        {error && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}
        <div className={styles.qrCode}>
          <RoomQrCode room={room} address={address} large={status === "idle" && auction.bids.length === 0} />
        </div>
        <section className={styles.bidding}>
          <label className={styles.itemField}>
            Item em leilão
            <input
              type="text"
              className={styles.itemInput}
              value={auction.itemName}
              onChange={(event) => onRename(event.target.value)}
              placeholder="Ex.: Cesta de Natal"
              autoComplete="off"
            />
          </label>
          <div className={styles.bidCard}>
            <div className={styles.bidLabel} aria-live="polite">
              {bidLabel(state)}
            </div>
            <output
              className={styles.bidValue}
              style={{ "--chars": bid.length } as CSSProperties}
              aria-live="polite"
              data-testid="current-bid"
            >
              {bid}
            </output>
            {leading && <div className={styles.leader}>{leading}</div>}
            <div className={styles.caption}>{state.itemName || "Informe o nome do item acima"}</div>
          </div>
        </section>

        <aside className={styles.controls}>
          <div className={styles.timerPanel}>
            <div className={styles.timeLabel}>{timeLabel(status)}</div>
            <div className={styles.clock} role="timer" data-alert={remainingMs <= ALERT_MS || undefined}>
              {formatClock(remainingMs)}
            </div>
            <div className={styles.track} aria-hidden="true">
              <div className={styles.fill} style={{ width: `${(remainingMs / (state.totalSeconds * 1000)) * 100}%` }} />
            </div>
          </div>
          <button
            ref={mainButton}
            type="button"
            className={styles.mainButton}
            disabled={ended || disconnected}
            onClick={status === "running" ? onPause : onStart}
          >
            {mainButtonText(auction.timer)}
          </button>
          <button
            type="button"
            className={styles.secondaryButton}
            disabled={ended || auction.bids.length === 0}
            onClick={undo}
          >
            Desfazer
          </button>
          <div className={styles.reset}>
            <button type="button" className={styles.secondaryButton} aria-describedby={resetNoteId} onClick={onReset}>
              Resetar leilão
            </button>
            <p id={resetNoteId} className={styles.resetNote}>
              Apaga o item e o lance atual.
            </p>
          </div>
        </aside>
      </main>
    </>
  );
}
