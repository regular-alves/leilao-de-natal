import { type CSSProperties, useId } from "react";
import type { AppState } from "../auction/auction";
import {
  bidLabel,
  currentBid,
  isTimeAlert,
  mainButtonText,
  progress,
  remainingMs,
  timeLabel,
} from "../auction/view";
import { formatBRL, formatClock } from "../format/format";
import styles from "./AuctionScreen.module.css";

type Props = {
  state: AppState;
  onRename: (name: string) => void;
  onBid: (value: number) => void;
  onToggleTimer: () => void;
  onUndo: () => void;
  onReset: () => void;
};

export function AuctionScreen({ state, onRename, onBid, onToggleTimer, onUndo, onReset }: Props) {
  const resetNoteId = useId();
  const { auction, settings } = state;
  const ended = auction.timer.status === "ended";
  const bid = formatBRL(currentBid(auction));

  return (
    <>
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
          <div className={styles.bidLabel} aria-live="polite">{bidLabel(auction)}</div>
          <output
            className={styles.bidValue}
            style={{ "--chars": bid.length } as CSSProperties}
            aria-live="polite"
            data-testid="current-bid"
          >
            {bid}
          </output>
          <div className={styles.caption}>{auction.itemName || "Informe o nome do item acima"}</div>
        </div>
        <div className={styles.bidButtons} role="group" aria-label="Aumentar o lance">
          {settings.bidValues.map((value) => {
            const [symbol, amount] = formatBRL(value).split(" ");
            return (
              <button
                key={value}
                type="button"
                className={styles.bidButton}
                disabled={ended}
                onClick={() => onBid(value)}
              >
                <span className={styles.bidButtonText} style={{ "--chars": amount.length } as CSSProperties}>
                  + {symbol} <span className={styles.bidButtonAmount}>{amount}</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <aside className={styles.controls}>
        <div className={styles.timerPanel}>
          <div className={styles.timeLabel}>{timeLabel(auction.timer)}</div>
          <div className={styles.clock} role="timer" data-alert={isTimeAlert(state) || undefined}>
            {formatClock(remainingMs(state))}
          </div>
          <div className={styles.track} aria-hidden="true">
            <div className={styles.fill} data-testid="time-bar" style={{ width: `${progress(state) * 100}%` }} />
          </div>
        </div>
        <button
          type="button"
          className={styles.mainButton}
          disabled={ended}
          onClick={onToggleTimer}
        >
          {mainButtonText(auction.timer)}
        </button>
        <button
          type="button"
          className={styles.secondaryButton}
          disabled={ended || auction.bids.length === 0}
          onClick={onUndo}
        >
          Desfazer
        </button>
        <div className={styles.reset}>
          <button
            type="button"
            className={styles.secondaryButton}
            aria-describedby={resetNoteId}
            onClick={onReset}
          >
            Resetar leilão
          </button>
          <p id={resetNoteId} className={styles.resetNote}>
            Apaga o item e o lance atual.
          </p>
        </div>
      </aside>
    </>
  );
}
