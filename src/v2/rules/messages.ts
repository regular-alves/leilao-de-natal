import { isValidBidValue, parseSettings } from "../../settings/settings";

export type BidRequest = {
  requestId: string;
  turn: number;
  value: number;
  name: string;
};

/** Asks the host to publish the state again. It has no content. */
export type Sync = Record<string, never>;

export type TimerStatus = "idle" | "running" | "paused" | "ended";

export type RoomState = {
  session: string;
  version: number;
  turn: number;
  itemName: string;
  bid: number;
  leader: { id: string; name: string } | null;
  timer: { status: TimerStatus; remainingMs: number };
  totalSeconds: number;
  bidValues: number[];
  recentAccepted: string[];
};

const MAX_REQUEST_ID_LENGTH = 64;
export const MAX_NAME_LENGTH = 20;
const TIMER_STATUSES: readonly unknown[] = ["idle", "running", "paused", "ended"];

type Fields = Record<string, unknown>;

function isObject(data: unknown): data is Fields {
  return typeof data === "object" && data !== null && !Array.isArray(data);
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function isText(value: unknown, maxLength = Infinity): value is string {
  return typeof value === "string" && value.length >= 1 && value.length <= maxLength;
}

/** Returns the name without the spaces around it, or null if it is not a valid name. */
export function parseName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.trim();
  return isText(name, MAX_NAME_LENGTH) ? name : null;
}

export function parseBidRequest(data: unknown): BidRequest | null {
  if (!isObject(data)) return null;
  const { requestId, turn, value } = data;
  const name = parseName(data.name);
  if (!isText(requestId, MAX_REQUEST_ID_LENGTH) || !isCount(turn) || !isValidBidValue(value) || name === null) {
    return null;
  }
  return { requestId, turn, value, name };
}

export function parseSync(data: unknown): Sync | null {
  const empty =
    data === undefined || data === null || data === "" || (isObject(data) && Object.keys(data).length === 0);
  return empty ? {} : null;
}

function parseLeader(data: unknown): RoomState["leader"] | undefined {
  if (data === null) return null;
  if (!isObject(data)) return undefined;
  const { id } = data;
  const name = parseName(data.name);
  return isText(id) && name !== null ? { id, name } : undefined;
}

function parseTimer(data: unknown): RoomState["timer"] | null {
  if (!isObject(data)) return null;
  const { status, remainingMs } = data;
  if (!TIMER_STATUSES.includes(status)) return null;
  if (typeof remainingMs !== "number" || !Number.isFinite(remainingMs) || remainingMs < 0) return null;
  return { status: status as TimerStatus, remainingMs };
}

export function parseRoomState(data: unknown): RoomState | null {
  if (!isObject(data)) return null;
  const { session, version, turn, itemName, bid, recentAccepted } = data;
  const leader = parseLeader(data.leader);
  const timer = parseTimer(data.timer);
  const settings = parseSettings(data);
  if (!isText(session) || !isCount(version) || !isCount(turn) || !isCount(bid)) return null;
  if (typeof itemName !== "string" || leader === undefined || !timer || !settings) return null;
  if (!Array.isArray(recentAccepted) || !recentAccepted.every((id) => isText(id, MAX_REQUEST_ID_LENGTH))) {
    return null;
  }
  const { bidValues, totalSeconds } = settings;
  return { session, version, turn, itemName, bid, leader, timer, totalSeconds, bidValues, recentAccepted };
}
