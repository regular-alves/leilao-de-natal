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

type Props = {
  state: AppState;
  onRename: (name: string) => void;
  onBid: (value: number) => void;
  onToggleTimer: () => void;
};

export function AuctionScreen({ state, onRename, onBid, onToggleTimer }: Props) {
  const { auction, settings } = state;
  const ended = auction.timer.status === "ended";

  return (
    <main>
      <section>
        <label>
          Item em leilão
          <input
            type="text"
            value={auction.itemName}
            onChange={(event) => onRename(event.target.value)}
            placeholder="Ex.: Cesta de Natal"
            autoComplete="off"
          />
        </label>
        <div>
          <div aria-live="polite">{bidLabel(auction)}</div>
          <output aria-live="polite" data-testid="current-bid">
            {formatBRL(currentBid(auction))}
          </output>
          <div>{auction.itemName || "Informe o nome do item acima"}</div>
        </div>
        <div role="group" aria-label="Aumentar o lance">
          {settings.bidValues.map((value) => (
            <button key={value} type="button" disabled={ended} onClick={() => onBid(value)}>
              + {formatBRL(value)}
            </button>
          ))}
        </div>
      </section>

      <aside>
        <div>
          <div>{timeLabel(auction.timer)}</div>
          <div role="timer" data-alert={isTimeAlert(state) || undefined}>
            {formatClock(remainingMs(state))}
          </div>
          <div aria-hidden="true">
            <div data-testid="time-bar" style={{ width: `${progress(state) * 100}%` }} />
          </div>
        </div>
        <button type="button" disabled={ended} onClick={onToggleTimer}>
          {mainButtonText(auction.timer)}
        </button>
      </aside>
    </main>
  );
}
