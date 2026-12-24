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
   * Reported after looking for a host in the room: on entering it and each time the connection
   * comes back. With `false`, the room is this channel's and the screen must publish the state,
   * for the guests who were waiting. With `true`, another host conducts the room: this channel
   * receives nothing more from the guests and publishes nothing.
   *
   * The room is taken only if no host is in it. A host who finds, back from a drop, that another
   * one took it meanwhile gives it up: between the two, the last to take it keeps it.
   */
  onOtherHost(present: boolean): void;
  onBid(bid: BidRequest, clientId: string): void;
  /**
   * The state must be published again: a guest asked for it, or another host entered or left the
   * room, and may have sent the guests an old one on coming back from a drop.
   */
  onSync(clientId: string): void;
  onGuestCount(count: number): void;
};

export type HostChannel = {
  /**
   * Discarded, not queued, without connection, and after it until `onOtherHost(false)`, when the
   * screen publishes again.
   */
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
