"use client";

import { useCallback, useEffect, useReducer, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { auctionReducer, createInitialState } from "../auction/auction";
import { loadSettings, saveSettings } from "../settings/storage";
import styles from "./AuctionApp.module.css";
import { AuctionScreen } from "./AuctionScreen";
import { SettingsScreen } from "./SettingsScreen";

// Only refreshes the screen: the remaining time always comes from the clock.
const TICK_MS = 100;

const subscribeToNothing = () => () => {};

export function AuctionApp() {
  // False in the static HTML and while hydrating: the saved settings only exist in the browser.
  const hydrated = useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false,
  );

  return hydrated ? <Auction /> : <Header />;
}

type HeaderProps = {
  titleRef?: React.Ref<HTMLHeadingElement>;
  children?: React.ReactNode;
};

function Header({ titleRef, children }: HeaderProps) {
  return (
    <header className="app-header">
      <h1 ref={titleRef} tabIndex={-1}>
        Leilão de Natal
      </h1>
      {children}
    </header>
  );
}

function Auction() {
  const [loaded] = useState(loadSettings);
  const [state, dispatch] = useReducer(auctionReducer, loaded, createInitialState);
  const [screen, setScreen] = useState<"auction" | "settings">("auction");
  const titleRef = useRef<HTMLHeadingElement>(null);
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

  // Saves changes only: what was just loaded is not written back.
  useEffect(() => {
    if (state.settings !== loaded) saveSettings(state.settings);
  }, [state.settings, loaded]);

  function openSettings() {
    dispatch({ type: "pause", now: Date.now() });
    setScreen("settings");
  }

  function openAuction() {
    flushSync(() => setScreen("auction"));
    titleRef.current?.focus();
  }

  return (
    <>
      <Header titleRef={titleRef}>
        <button type="button" onClick={screen === "auction" ? openSettings : openAuction}>
          {screen === "auction" ? "Configurações" : "Voltar ao leilão"}
        </button>
      </Header>
      {screen === "auction" ? (
        <main className={styles.screen}>
          <AuctionScreen
            state={state}
            onRename={(name) => dispatch({ type: "rename", name, now: Date.now() })}
            onBid={(value) => dispatch({ type: "bid", value, now: Date.now() })}
            onToggleTimer={() =>
              dispatch({ type: running ? "pause" : "start", now: Date.now() })
            }
            onUndo={() => dispatch({ type: "undo", now: Date.now() })}
            onReset={() => dispatch({ type: "reset", now: Date.now() })}
          />
        </main>
      ) : (
        <SettingsScreen
          settings={state.settings}
          ended={state.auction.timer.status === "ended"}
          onAddBidValue={(value) => dispatch({ type: "addBidValue", value, now: Date.now() })}
          onRemoveBidValue={(value) =>
            dispatch({ type: "removeBidValue", value, now: Date.now() })
          }
          onSetTotal={(seconds) => dispatch({ type: "setTotal", seconds, now: Date.now() })}
        />
      )}
    </>
  );
}
