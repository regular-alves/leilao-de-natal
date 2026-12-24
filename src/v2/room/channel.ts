/*
 * What the screens of v2 need from the room. `ablyChannel.ts` implements it with Ably and
 * `fakeChannel.ts`, in memory, for the tests.
 *
 * A screen gets a channel by connecting with the handlers of its events, so that none is lost.
 * Events only arrive after `connect` has returned, and none arrives after `close`.
 */
import type { BidRequest, RoomState } from "../rules/messages";

/**
 * A screen is "connecting" until the first event. "denied" means that the permission could not be
 * obtained or that a limit of the service was reached.
 */
export type ConnectionStatus = "connecting" | "connected" | "offline" | "denied";

export type HostEvents = {
  onStatus(status: ConnectionStatus): void;
  /**
   * Reported once, after looking for a host already in the room. With `true`, this channel does
   * not take over: it receives nothing from the guests and publishes nothing. With `false`, the
   * screen must publish the state, for the guests who were waiting.
   */
  onOtherHost(present: boolean): void;
  onBid(bid: BidRequest, clientId: string): void;
  onSync(clientId: string): void;
  onGuestCount(count: number): void;
};

export type HostChannel = {
  /** Discarded, not queued, without connection. The screen publishes again when it is back. */
  publishState(state: RoomState): void;
  close(): void;
};

export type GuestEvents = {
  onStatus(status: ConnectionStatus): void;
  onState(state: RoomState): void;
  onHostPresent(present: boolean): void;
};

export type GuestChannel = {
  /** Discarded, not queued, without connection. */
  sendBid(bid: BidRequest): void;
  /**
   * Asks for the state. The channel already does it on connecting without resuming; the screen
   * asks after a drop and when it is shown again, to correct a time that arrived late.
   */
  sendSync(): void;
  close(): void;
};

export type RoomConnector = {
  host(room: string, clientId: string, events: HostEvents): HostChannel;
  guest(room: string, clientId: string, events: GuestEvents): GuestChannel;
};
