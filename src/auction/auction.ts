import { isValidBidValue, isValidTotalSeconds, type Settings } from "../settings/settings";

export type Timer =
  | { status: "idle" }
  | { status: "running"; endsAt: number }
  | { status: "paused"; remainingMs: number }
  | { status: "ended" };

export type Auction = {
  itemName: string;
  bids: number[];
  timer: Timer;
};

export type AppState = {
  settings: Settings;
  auction: Auction;
  /** Time of the last action, in ms. */
  now: number;
};

export type AuctionAction = { now: number } & (
  | { type: "tick" }
  | { type: "start" }
  | { type: "pause" }
  | { type: "rename"; name: string }
  | { type: "bid"; value: number }
  | { type: "undo" }
  | { type: "reset" }
  | { type: "addBidValue"; value: number }
  | { type: "removeBidValue"; value: number }
  | { type: "setTotal"; seconds: number }
);

export function createInitialState(settings: Settings): AppState {
  return {
    settings,
    auction: { itemName: "", bids: [], timer: { status: "idle" } },
    now: 0,
  };
}

function withAuction(state: AppState, now: number, changes: Partial<Auction>): AppState {
  return { ...state, now, auction: { ...state.auction, ...changes } };
}

function withBidValues(state: AppState, now: number, bidValues: number[]): AppState {
  return { ...state, now, settings: { ...state.settings, bidValues } };
}

function expire(state: AppState, now: number): AppState {
  const { timer } = state.auction;
  if (timer.status !== "running" || now < timer.endsAt) return state;
  return withAuction(state, now, { timer: { status: "ended" } });
}

export function auctionReducer(previous: AppState, action: AuctionAction): AppState {
  const { now } = action;
  // Every action first checks whether the time is already up.
  const state = expire(previous, now);
  const { timer } = state.auction;
  const totalMs = state.settings.totalSeconds * 1000;

  switch (action.type) {
    case "tick":
      return timer.status === "running" ? { ...state, now } : state;
    case "start": {
      if (timer.status !== "idle" && timer.status !== "paused") return state;
      const remainingMs = timer.status === "paused" ? timer.remainingMs : totalMs;
      return withAuction(state, now, {
        timer: { status: "running", endsAt: now + remainingMs },
      });
    }
    case "pause":
      if (timer.status !== "running") return state;
      return withAuction(state, now, {
        timer: { status: "paused", remainingMs: Math.min(timer.endsAt - now, totalMs) },
      });
    case "rename":
      return withAuction(state, now, { itemName: action.name });
    case "bid":
      if (timer.status === "ended") return state;
      return withAuction(state, now, {
        bids: [...state.auction.bids, action.value],
        timer: { status: "running", endsAt: now + totalMs },
      });
    case "undo":
      if (timer.status === "ended" || state.auction.bids.length === 0) return state;
      return withAuction(state, now, { bids: state.auction.bids.slice(0, -1) });
    case "reset":
      return { ...createInitialState(state.settings), now };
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
      // An ended auction stays ended: the new total applies after a reset.
      const stopped: Timer = timer.status === "ended" ? timer : { status: "idle" };
      return {
        ...withAuction(state, now, { timer: stopped }),
        settings: { ...state.settings, totalSeconds: seconds },
      };
    }
  }
}
