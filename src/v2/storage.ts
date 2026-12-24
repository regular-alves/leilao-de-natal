import { DEFAULT_SETTINGS, parseSettings, type Settings } from "../settings/settings";
import { parseName } from "./rules/messages";

const GUEST_ID_KEY = "leilao-v2:guest-id";
const GUEST_NAME_KEY = "leilao-v2:guest-name";
const HOST_ID_KEY = "leilao-v2:host-id";
const HOST_OPEN_KEY = "leilao-v2:host-open";
const SETTINGS_KEY = "leilao-v2:settings";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** What could not be saved, kept until the page is reloaded. */
const unsaved = new Map<string, string>();

// The storage is read inside the function: without access, even reaching it throws.
type Area = () => Storage;
const device: Area = () => localStorage;
const tab: Area = () => sessionStorage;

// What could not be saved is newer than what the storage still has.
function read(area: Area, key: string): string | null {
  const pending = unsaved.get(key);
  if (pending !== undefined) return pending;
  try {
    return area().getItem(key);
  } catch {
    return null;
  }
}

function write(area: Area, key: string, value: string): void {
  try {
    area().setItem(key, value);
    unsaved.delete(key);
  } catch {
    unsaved.set(key, value);
  }
}

/** A version 4 UUID. `crypto.randomUUID` only exists on pages served over HTTPS or from localhost. */
export function randomUuid(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-");
}

function remove(area: Area, key: string): void {
  unsaved.delete(key);
  try {
    area().removeItem(key);
  } catch {
    // Without access, nothing was saved there.
  }
}

function loadId(area: Area, key: string, prefix: string): string {
  const stored = read(area, key);
  if (stored?.startsWith(prefix) && UUID.test(stored.slice(prefix.length))) return stored;
  const id = prefix + randomUuid();
  write(area, key, id);
  return id;
}

export function loadGuestId(): string {
  return loadId(device, GUEST_ID_KEY, "guest-");
}

/** One per tab, to tell a reload of the host from a second host. */
export function loadHostId(): string {
  return loadId(tab, HOST_ID_KEY, "host-");
}

/**
 * The identifier with which this tab conducts a room, marked as in use until `release` or until the
 * page is left. A reload keeps the identifier. A duplicated tab, which the browser creates with a
 * copy of the storage, finds the mark and gets its own, to be seen as another host.
 */
export function claimHostId(): { id: string; release(): void } {
  if (read(tab, HOST_OPEN_KEY) !== null) remove(tab, HOST_ID_KEY);
  const id = loadHostId();
  const mark = () => write(tab, HOST_OPEN_KEY, "open");
  const unmark = () => remove(tab, HOST_OPEN_KEY);
  mark();
  window.addEventListener("pagehide", unmark);
  // A page the browser kept and shows again.
  window.addEventListener("pageshow", mark);
  return {
    id,
    release() {
      window.removeEventListener("pagehide", unmark);
      window.removeEventListener("pageshow", mark);
      unmark();
    },
  };
}

export function loadGuestName(): string {
  return parseName(read(device, GUEST_NAME_KEY)) ?? "";
}

export function saveGuestName(name: string): void {
  write(device, GUEST_NAME_KEY, name);
}

export function loadSettings(): Settings {
  const stored = read(device, SETTINGS_KEY);
  if (stored === null) return DEFAULT_SETTINGS;
  try {
    return parseSettings(JSON.parse(stored)) ?? DEFAULT_SETTINGS;
  } catch {
    // Unreadable JSON.
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: Settings): void {
  write(device, SETTINGS_KEY, JSON.stringify(settings));
}
