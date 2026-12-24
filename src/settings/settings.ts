export type Settings = {
  bidValues: number[];
  totalSeconds: number;
};

export const DEFAULT_SETTINGS: Settings = {
  bidValues: [5, 10, 20, 50],
  totalSeconds: 60,
};

export const MAX_BID_VALUE = 999_999_999;
const MAX_MINUTES = 99;
const MAX_SECONDS = 59;
const MAX_TOTAL_SECONDS = MAX_MINUTES * 60 + MAX_SECONDS;

export type BidValueError = "notInteger" | "zero" | "tooHigh" | "duplicate";

export type Parsed<E> = { ok: true; value: number } | { ok: false; error: E };

const DIGITS = /^\d+$/;

function isIntegerBetween(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}

export function isValidBidValue(value: unknown): value is number {
  return isIntegerBetween(value, 1, MAX_BID_VALUE);
}

export function isValidTotalSeconds(value: unknown): value is number {
  return isIntegerBetween(value, 1, MAX_TOTAL_SECONDS);
}

/** Reads a new bid value typed by the operator, to be added to `bidValues`. */
export function parseBidValue(text: string, bidValues: number[]): Parsed<BidValueError> {
  if (!DIGITS.test(text)) return { ok: false, error: "notInteger" };
  const value = Number(text);
  if (value === 0) return { ok: false, error: "zero" };
  if (value > MAX_BID_VALUE) return { ok: false, error: "tooHigh" };
  if (bidValues.includes(value)) return { ok: false, error: "duplicate" };
  return { ok: true, value };
}

export function parseTotalSeconds(minutesText: string, secondsText: string): Parsed<"invalid"> {
  const invalid = { ok: false, error: "invalid" } as const;
  if (!DIGITS.test(minutesText) || !DIGITS.test(secondsText)) return invalid;
  const minutes = Number(minutesText);
  const seconds = Number(secondsText);
  if (minutes > MAX_MINUTES || seconds > MAX_SECONDS) return invalid;
  const value = minutes * 60 + seconds;
  return isValidTotalSeconds(value) ? { ok: true, value } : invalid;
}

/** Returns the settings in data of unknown origin, or null if any rule is broken. */
export function parseSettings(data: unknown): Settings | null {
  if (typeof data !== "object" || data === null) return null;
  const { bidValues, totalSeconds } = data as Record<string, unknown>;
  if (!Array.isArray(bidValues) || bidValues.length === 0) return null;
  const ascending = bidValues.every(
    (value, index) => isValidBidValue(value) && (index === 0 || value > bidValues[index - 1]),
  );
  if (!ascending || !isValidTotalSeconds(totalSeconds)) return null;
  return { bidValues, totalSeconds };
}
