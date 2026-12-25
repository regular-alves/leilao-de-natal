import { type CSSProperties, useEffect, useId, useRef, useState } from "react";
import { formatBRL, formatClock } from "../../format/format";
import { canBid, type GuestView, localRemainingMs } from "../rules/guestView";
import { MAX_NAME_LENGTH } from "../rules/messages";
import { ALERT_MS } from "../rules/alert";
import { bidLabel, guestNotices, leaderText, timeLabel } from "../rules/roomTexts";
import styles from "./GuestScreen.module.css";

type EntryProps = {
  initialName: string;
  /** Returns false if the name is refused. */
  onEnter: (name: string) => boolean;
};

export function GuestEntry({ initialName, onEnter }: EntryProps) {
  const [name, setName] = useState(initialName);
  const [refused, setRefused] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const errorId = useId();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (onEnter(name)) return;
    setRefused(true);
    input.current?.focus();
  }

  return (
    <main className={styles.screen}>
      <form className={styles.entry} onSubmit={submit}>
        <label className={styles.nameField}>
          Seu nome
          <input
            ref={input}
            type="text"
            className={styles.nameInput}
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={MAX_NAME_LENGTH}
            autoComplete="given-name"
            aria-invalid={refused || undefined}
            aria-describedby={refused ? errorId : undefined}
          />
        </label>
        {refused && (
          <p id={errorId} role="alert" className={styles.error}>
            Informe seu nome para entrar.
          </p>
        )}
        <button type="submit" className={styles.enterButton}>
          Entrar no leilão
        </button>
      </form>
    </main>
  );
}

type ScreenProps = { view: GuestView; onBid: (value: number) => void };

export function GuestScreen({ view, onBid }: ScreenProps) {
  const { room } = view;
  const main = useRef<HTMLElement>(null);
  // The button that entered is gone: without this, the focus goes back to the start of the page.
  useEffect(() => main.current?.focus({ preventScroll: true }), []);

  return (
    <main ref={main} tabIndex={-1} className={styles.screen}>
      {room && <Auction view={view} room={room} onBid={onBid} />}
      {/* Always present, so that screen readers announce what appears in it. */}
      <div className={styles.notices} role="status" data-testid="notices">
        {guestNotices(view).map((notice) => (
          <p key={notice}>{notice}</p>
        ))}
      </div>
    </main>
  );
}

function Auction({ view, room, onBid }: ScreenProps & { room: NonNullable<GuestView["room"]> }) {
  const remaining = localRemainingMs(view);
  const bid = formatBRL(room.bid);
  const leading = leaderText(room);
  const available = canBid(view);
  const touched = useRef<HTMLButtonElement>(null);
  // The browser takes the focus from the button, disabled while the bid is sent.
  useEffect(() => {
    if (available && document.activeElement === document.body) touched.current?.focus({ preventScroll: true });
  }, [available]);

  return (
    <>
      <p className={styles.item}>{room.itemName}</p>
      <div className={styles.bidCard}>
        <div className={styles.bidLabel} aria-live="polite">
          {bidLabel(room)}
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
      </div>
      <div className={styles.timer}>
        <div className={styles.timeLabel}>{timeLabel(room.timer.status)}</div>
        <div className={styles.clock} role="timer" data-alert={remaining <= ALERT_MS || undefined}>
          {formatClock(remaining)}
        </div>
      </div>
      <div className={styles.bidButtons} role="group" aria-label="Dar um lance de">
        {room.bidValues.map((value) => {
          const [symbol, amount] = formatBRL(room.bid + value).split(" ");
          return (
            <button
              key={value}
              type="button"
              className={styles.bidButton}
              disabled={!available}
              // The focus comes back after each bid: Enter held would bid again and again.
              onKeyDown={(event) => {
                if (event.key === "Enter" && event.repeat) event.preventDefault();
              }}
              onClick={(event) => {
                touched.current = event.currentTarget;
                onBid(value);
              }}
            >
              <span className={styles.bidButtonText} style={{ "--chars": amount.length } as CSSProperties}>
                {symbol} <span className={styles.bidButtonAmount}>{amount}</span>
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
}
