/* The auction kept by the host, the only screen that decides it. */
import type { Timer } from "../../auction/auction";
import { remainingMs } from "../../auction/view";
import { isValidBidValue, isValidTotalSeconds, type Settings } from "../../settings/settings";
import type { BidRequest, RoomState } from "./messages";

const RECENT_ACCEPTED = 10;

export type AcceptedBid = { value: number; guestId: string; name: string; requestId: string };

export type HostAuction = {
  settings: Settings;
  itemName: string;
  bids: AcceptedBid[];
  timer: Timer;
  /** Changes whenever a request on its way is no longer valid. */
  turn: number;
  recentAccepted: string[];
  /** Time of the last action, in ms. */
  now: number;
};

export type HostAction = { now: number } & (
  | { type: "tick" }
  | { type: "start" }
  | { type: "pause" }
  | { type: "undo" }
  | { type: "reset" }
  | { type: "rename"; name: string }
  | { type: "addBidValue"; value: number }
  | { type: "removeBidValue"; value: number }
  | { type: "setTotal"; seconds: number }
  | { type: "bid"; request: BidRequest; guestId: string }
);

export function createHostAuction(settings: Settings): HostAuction {
  return { settings, itemName: "", bids: [], timer: { status: "idle" }, turn: 0, recentAccepted: [], now: 0 };
}

export function currentBid({ bids }: HostAuction): number {
  return bids.reduce((total, bid) => total + bid.value, 0);
}

export function leader({ bids }: HostAuction): RoomState["leader"] {
  const last = bids.at(-1);
  return last ? { id: last.guestId, name: last.name } : null;
}

export function remainingTime({ settings, itemName, timer }: HostAuction, now: number): number {
  return remainingMs({ settings, auction: { itemName, bids: [], timer }, now });
}

function expire(state: HostAuction, now: number): HostAuction {
  const { timer } = state;
  if (timer.status !== "running" || now < timer.endsAt) return state;
  return { ...state, now, timer: { status: "ended" }, turn: state.turn + 1 };
}

function withBidValues(state: HostAuction, now: number, bidValues: number[]): HostAuction {
  return { ...state, now, settings: { ...state.settings, bidValues } };
}

export function hostAuctionReducer(previous: HostAuction, action: HostAction): HostAuction {
  const { now } = action;
  // Every action first checks whether the time is already up.
  const state = expire(previous, now);
  const { timer, turn } = state;
  const totalMs = state.settings.totalSeconds * 1000;

  switch (action.type) {
    case "tick":
      return timer.status === "running" ? { ...state, now } : state;
    case "start": {
      if (timer.status !== "idle" && timer.status !== "paused") return state;
      const remaining = timer.status === "paused" ? timer.remainingMs : totalMs;
      return { ...state, now, timer: { status: "running", endsAt: now + remaining }, turn: turn + 1 };
    }
    case "pause": {
      if (timer.status !== "running") return state;
      const remaining = Math.min(timer.endsAt - now, totalMs);
      return { ...state, now, timer: { status: "paused", remainingMs: remaining }, turn: turn + 1 };
    }
    case "undo":
      if (timer.status === "ended" || state.bids.length === 0) return state;
      return { ...state, now, bids: state.bids.slice(0, -1), turn: turn + 1 };
    case "reset":
      // The turn goes on, so that no request of the previous item is valid again.
      return { ...state, now, itemName: "", bids: [], timer: { status: "idle" }, turn: turn + 1 };
    case "rename":
      return { ...state, now, itemName: action.name };
    case "addBidValue": {
      const { bidValues } = state.settings;
      if (!isValidBidValue(action.value) || bidValues.includes(action.value)) return state;
      return withBidValues(state, now, [...bidValues, action.value].sort((a, b) => a - b));
    }
    case "removeBidValue": {
      const { bidValues } = state.settings;
      if (bidValues.length === 1 || !bidValues.includes(action.value)) return state;
      return withBidValues(state, now, bidValues.filter((value) => value !== action.value));
    }
    case "setTotal": {
      const { seconds } = action;
      if (!isValidTotalSeconds(seconds) || seconds === state.settings.totalSeconds) return state;
      return {
        ...state,
        now,
        settings: { ...state.settings, totalSeconds: seconds },
        // An ended auction stays ended: the new total applies after a reset.
        timer: timer.status === "ended" ? timer : { status: "idle" },
        turn: turn + 1,
      };
    }
    case "bid": {
      const { requestId, value, name } = action.request;
      const accepted =
        timer.status === "running" && action.request.turn === turn && state.settings.bidValues.includes(value);
      if (!accepted) return state;
      return {
        ...state,
        now,
        bids: [...state.bids, { value, name, requestId, guestId: action.guestId }],
        timer: { status: "running", endsAt: now + totalMs },
        turn: turn + 1,
        recentAccepted: [...state.recentAccepted, requestId].slice(-RECENT_ACCEPTED),
      };
    }
  }
}

/** The whole state, as published to the guests at `now`. */
export function toRoomState(auction: HostAuction, session: string, version: number, now: number): RoomState {
  const state = expire(auction, now);
  const { settings, itemName, turn, recentAccepted } = state;
  return {
    session,
    version,
    turn,
    itemName,
    bid: currentBid(state),
    leader: leader(state),
    timer: { status: state.timer.status, remainingMs: remainingTime(state, now) },
    totalSeconds: settings.totalSeconds,
    bidValues: settings.bidValues,
    recentAccepted,
  };
}
