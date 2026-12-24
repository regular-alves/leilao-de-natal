import type { AppState, Auction, Timer } from "./auction";

const ALERT_MS = 10_000;

const TIME_LABELS: Record<Timer["status"], string> = {
  idle: "Pronto para começar",
  running: "Tempo restante",
  paused: "Pausado",
  ended: "Leilão encerrado",
};

const MAIN_BUTTON_TEXTS: Record<Timer["status"], string> = {
  idle: "Iniciar leilão",
  running: "Pausar",
  paused: "Continuar",
  ended: "Iniciar leilão",
};

export function currentBid({ bids }: Auction): number {
  return bids.reduce((total, value) => total + value, 0);
}

export function remainingMs({ settings, auction: { timer }, now }: AppState): number {
  const totalMs = settings.totalSeconds * 1000;
  switch (timer.status) {
    case "idle":
      return totalMs;
    case "running":
      return Math.min(Math.max(timer.endsAt - now, 0), totalMs);
    case "paused":
      return timer.remainingMs;
    case "ended":
      return 0;
  }
}

/** Share of the total time still left, from 0 to 1. */
export function progress(state: AppState): number {
  return remainingMs(state) / (state.settings.totalSeconds * 1000);
}

export function isTimeAlert(state: AppState): boolean {
  return remainingMs(state) <= ALERT_MS;
}

export function bidLabel(auction: Auction): string {
  if (auction.timer.status !== "ended") return "Lance atual";
  return currentBid(auction) > 0 ? "Arrematado!" : "Encerrado sem lances";
}

export function timeLabel(timer: Timer): string {
  return TIME_LABELS[timer.status];
}

export function mainButtonText(timer: Timer): string {
  return MAIN_BUTTON_TEXTS[timer.status];
}
