import { DEFAULT_SETTINGS, parseSettings, type Settings } from "./settings";

const KEY = "leilao-de-natal:settings";

export function loadSettings(): Settings {
  try {
    const stored = localStorage.getItem(KEY);
    if (stored === null) return DEFAULT_SETTINGS;
    return parseSettings(JSON.parse(stored)) ?? DEFAULT_SETTINGS;
  } catch {
    // No access to the storage, or unreadable JSON.
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // The settings then last until the page is reloaded.
  }
}
