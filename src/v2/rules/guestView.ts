/* What a phone knows of the room. Times are the phone's own: only their differences are used. */
import type { ConnectionStatus } from "../room/channel";
import type { RoomState } from "./messages";

const ANSWER_TIMEOUT_MS = 3000;

export type BidResult = "accepted" | "refused" | "unconfirmed";

export type GuestView = {
  guestId: string;
  room: RoomState | null;
  /** End of the countdown, computed when a running state arrives. */
  deadline: number | null;
  status: ConnectionStatus;
  hostPresent: boolean;
  /** The request without answer. */
  pending: { requestId: string; turn: number; session: string; sentAt: number } | null;
  /** Result of the last request, until the auction changes again. */
  notice: { result: BidResult; turn: number; session: string } | null;
  now: number;
};

export type GuestAction = { now: number } & (
  | { type: "tick" }
  | { type: "status"; status: ConnectionStatus }
  | { type: "hostPresent"; present: boolean }
  | { type: "state"; state: RoomState }
  /** `seen` is the auction on the screen, which may be older than `room` for an instant. */
  | { type: "send"; requestId: string; seen: Pick<RoomState, "turn" | "session"> }
);

export function createGuestView(guestId: string): GuestView {
  return {
    guestId,
    room: null,
    deadline: null,
    status: "connecting",
    hostPresent: false,
    pending: null,
    notice: null,
    now: 0,
  };
}

export function localRemainingMs({ room, deadline, now }: GuestView): number {
  if (!room) return 0;
  if (deadline === null) return room.timer.remainingMs;
  return Math.min(Math.max(deadline - now, 0), room.totalSeconds * 1000);
}

export function canBid(view: GuestView): boolean {
  const { status, hostPresent, room, pending } = view;
  return (
    status === "connected" &&
    hostPresent &&
    room?.timer.status === "running" &&
    localRemainingMs(view) > 0 &&
    pending === null
  );
}

function answer(view: GuestView, room: RoomState): Pick<GuestView, "pending" | "notice"> {
  const { pending } = view;
  const result = (result: BidResult) => ({
    pending: null,
    notice: { result, turn: room.turn, session: room.session },
  });
  if (pending) {
    if (room.recentAccepted.includes(pending.requestId)) return result("accepted");
    if (room.turn > pending.turn || room.session !== pending.session) return result("refused");
  }
  const { notice } = view;
  const changed = notice && (notice.turn !== room.turn || notice.session !== room.session);
  return { pending, notice: changed ? null : notice };
}

export function guestViewReducer(view: GuestView, action: GuestAction): GuestView {
  const { now } = action;

  switch (action.type) {
    case "tick": {
      const { pending, room } = view;
      if (!pending || !room || now - pending.sentAt < ANSWER_TIMEOUT_MS) return { ...view, now };
      return {
        ...view,
        now,
        pending: null,
        notice: { result: "unconfirmed", turn: room.turn, session: room.session },
      };
    }
    case "status":
      return { ...view, now, status: action.status };
    case "hostPresent":
      return { ...view, now, hostPresent: action.present };
    case "state": {
      const { state } = action;
      const { room } = view;
      if (room && state.session === room.session && state.version <= room.version) return view;
      const running = state.timer.status === "running";
      return {
        ...view,
        ...answer(view, state),
        now,
        room: state,
        deadline: running ? now + state.timer.remainingMs : null,
      };
    }
    case "send": {
      const next = { ...view, now };
      if (!canBid(next)) return view;
      const { turn, session } = next.room!;
      if (action.seen.turn !== turn || action.seen.session !== session) {
        return { ...next, notice: { result: "refused", turn, session } };
      }
      return { ...next, notice: null, pending: { requestId: action.requestId, turn, session, sentAt: now } };
    }
  }
}
