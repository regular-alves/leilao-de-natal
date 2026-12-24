import { useEffect } from "react";

// Only refreshes the screen: the remaining time always comes from the clock.
const TICK_MS = 100;

/** Calls `tick` while `active`, and as soon as the page is visible again. */
export function useClock(active: boolean, tick: () => void): void {
  useEffect(() => {
    if (!active) return;
    const interval = setInterval(tick, TICK_MS);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [active, tick]);
}
