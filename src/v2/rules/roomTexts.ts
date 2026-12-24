/* Texts of the screens of a room, from contracts/ui.md. */
import type { GuestView } from "./guestView";
import type { RoomState, TimerStatus } from "./messages";

export const DENIED_TEXT = "Não foi possível conectar ao leilão. Avise o anfitrião.";

const TIME_LABELS: Record<TimerStatus, string> = {
  idle: "Pronto para começar",
  running: "Tempo restante",
  paused: "Pausado",
  ended: "Leilão encerrado",
};

const RESULT_TEXTS = {
  accepted: "Lance aceito!",
  refused: "O leilão mudou antes do seu lance. Confira o valor e tente de novo.",
  unconfirmed: "Seu lance não foi confirmado. Confira o valor antes de tentar de novo.",
};

export function timeLabel(status: TimerStatus): string {
  return TIME_LABELS[status];
}

export function bidLabel({ timer, leader }: RoomState): string {
  if (timer.status !== "ended") return "Lance atual";
  return leader ? `Arrematado por ${leader.name}!` : "Encerrado sem lances";
}

/** Who is ahead, or null after the end, when the label of the bid names the winner. */
export function leaderText({ timer, leader }: RoomState): string | null {
  if (timer.status === "ended") return null;
  return leader ? `${leader.name} está na frente` : "Ainda sem lances";
}

/** What the guest is told about the connection, the auction and their last bid. */
export function guestNotices({ guestId, status, hostPresent, room, pending, notice }: GuestView): string[] {
  if (status === "denied") return [DENIED_TEXT];
  if (status === "offline") return ["Reconectando…"];
  if (status !== "connected" || !hostPresent || !room) return ["Aguardando o anfitrião…"];

  const notices: string[] = [];
  if (room.leader?.id === guestId) {
    notices.push(room.timer.status === "ended" ? "Você arrematou!" : "Você está na frente!");
  }
  if (room.timer.status === "idle") notices.push("Aguarde o anfitrião iniciar.");
  if (pending) notices.push("Enviando lance…");
  else if (notice) notices.push(RESULT_TEXTS[notice.result]);
  return notices;
}
