"use client";

import { useCallback, useEffect, useReducer } from "react";
import { auctionReducer, createInitialState } from "../auction/auction";
import { DEFAULT_SETTINGS } from "../settings/settings";
import styles from "./AuctionApp.module.css";
import { AuctionScreen } from "./AuctionScreen";

// Only refreshes the screen: the remaining time always comes from the clock.
const TICK_MS = 100;

export function AuctionApp() {
  const [state, dispatch] = useReducer(auctionReducer, DEFAULT_SETTINGS, createInitialState);
  const running = state.auction.timer.status === "running";

  const tick = useCallback(() => dispatch({ type: "tick", now: Date.now() }), []);

  useEffect(() => {
    if (!running) return;
    const interval = setInterval(tick, TICK_MS);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [running, tick]);

  return (
    <main className={styles.screen}>
      <AuctionScreen
        state={state}
        onRename={(name) => dispatch({ type: "rename", name, now: Date.now() })}
        onBid={(value) => dispatch({ type: "bid", value, now: Date.now() })}
        onToggleTimer={() => dispatch({ type: running ? "pause" : "start", now: Date.now() })}
        onUndo={() => dispatch({ type: "undo", now: Date.now() })}
        onReset={() => dispatch({ type: "reset", now: Date.now() })}
      />
    </main>
  );
}
