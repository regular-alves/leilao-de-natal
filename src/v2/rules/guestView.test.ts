import { describe, expect, it } from "vitest";
import {
  canBid,
  createGuestView,
  type GuestAction,
  type GuestView,
  guestViewReducer,
  localRemainingMs,
} from "./guestView";
import type { RoomState } from "./messages";
import { bidLabel, guestNotices, leaderText, timeLabel } from "./roomTexts";

// A phone with a clock that has nothing to do with the host's.
const T0 = 12_345;

function room(changes: Partial<RoomState> = {}): RoomState {
  return {
    session: "s1",
    version: 1,
    turn: 1,
    itemName: "Cesta",
    bid: 20,
    leader: { id: "guest-beto", name: "Beto" },
    timer: { status: "running", remainingMs: 60_000 },
    totalSeconds: 60,
    bidValues: [5, 10],
    recentAccepted: [],
    ...changes,
  };
}

function run(view: GuestView, ...actions: GuestAction[]): GuestView {
  return actions.reduce(guestViewReducer, view);
}

const received = (state: Partial<RoomState> = {}, now = T0): GuestAction => ({
  type: "state",
  state: room(state),
  now,
});

const ready = (state: Partial<RoomState> = {}) =>
  run(
    createGuestView("guest-ana"),
    { type: "status", status: "connected", now: T0 },
    { type: "hostPresent", present: true, now: T0 },
    received(state),
  );

/** The auction on the screen when the guest touches a button. */
const seen = { turn: 1, session: "s1" };
const sent = (view = ready(), now = view.now + 1_000) => run(view, { type: "send", requestId: "r1", seen, now });

describe("state received", () => {
  it("counts the time from the arrival, whatever the clock of the phone says", () => {
    const view = ready({ timer: { status: "running", remainingMs: 45_000 } });

    expect(localRemainingMs(view)).toBe(45_000);
    expect(localRemainingMs(run(view, { type: "tick", now: T0 + 15_000 }))).toBe(30_000);
    expect(localRemainingMs(run(view, { type: "tick", now: T0 + 90_000 }))).toBe(0);
  });

  it("keeps the time received while stopped", () => {
    const view = ready({ timer: { status: "paused", remainingMs: 7_000 } });

    expect(localRemainingMs(run(view, { type: "tick", now: T0 + 5_000 }))).toBe(7_000);
  });

  it.each([1, 2])("ignores the version %i when it has the version 2", (version) => {
    const view = run(ready({ version: 2 }), received({ version, bid: 99 }));

    expect(view.room?.bid).toBe(20);
  });

  it("takes a newer version", () => {
    expect(run(ready(), received({ version: 2, bid: 30 })).room?.bid).toBe(30);
  });

  it("takes any version of a new session", () => {
    const view = run(ready({ version: 9 }), received({ session: "s2", version: 1, bid: 0, leader: null }));

    expect(view.room?.bid).toBe(0);
  });
});

describe("request", () => {
  it("is pending with the turn that the guest saw", () => {
    const view = sent();

    expect(view.pending).toMatchObject({ requestId: "r1", turn: 1 });
    expect(guestNotices(view)).toContain("Enviando lance…");
    expect(canBid(view)).toBe(false);
  });

  it("is not made twice while pending", () => {
    const view = run(sent(), { type: "send", requestId: "r2", seen, now: T0 + 1_100 });

    expect(view.pending?.requestId).toBe("r1");
  });

  it("is accepted when the state lists it", () => {
    const view = run(sent(), received({ version: 2, turn: 2, recentAccepted: ["r1"] }));

    expect(view.pending).toBeNull();
    expect(guestNotices(view)).toContain("Lance aceito!");
    expect(canBid(view)).toBe(true);
  });

  const refused = "O leilão mudou antes do seu lance. Confira o valor e tente de novo.";

  it("is refused when the turn moved on without it, even with the same bid value", () => {
    // A bid and an undo: the value is the same as before.
    const view = run(sent(), received({ version: 3, turn: 3, bid: 20 }));

    expect(view.pending).toBeNull();
    expect(guestNotices(view)).toContain(refused);
  });

  it.each([{ turn: 2 }, { session: "s2" }])(
    "is refused without being sent when the screen still showed the auction before %o",
    (change) => {
      const view = sent(ready({ bid: 25, ...change }));

      expect(view.pending).toBeNull();
      expect(guestNotices(view)).toContain(refused);
    },
  );

  it("is refused by a new session", () => {
    const view = run(sent(), received({ session: "s2", turn: 0 }));

    expect(guestNotices(view)).toContain(refused);
  });

  it("stays pending with a state of the same turn", () => {
    const view = run(sent(), received({ version: 2, itemName: "Panetone" }));

    expect(view.pending?.requestId).toBe("r1");
  });

  it("is not confirmed after 3 seconds", () => {
    const waiting = run(sent(), { type: "tick", now: T0 + 3_999 });
    expect(waiting.pending).not.toBeNull();

    const view = run(waiting, { type: "tick", now: T0 + 4_000 });

    expect(view.pending).toBeNull();
    expect(guestNotices(view)).toContain(
      "Seu lance não foi confirmado. Confira o valor antes de tentar de novo.",
    );
    expect(canBid(view)).toBe(true);
  });

  it("forgets the result when the auction changes again", () => {
    const view = run(
      sent(),
      received({ version: 2, turn: 2, recentAccepted: ["r1"] }),
      received({ version: 3, turn: 3, recentAccepted: ["r1"] }),
    );

    expect(view.notice).toBeNull();
  });

  it("forgets the previous result on a new request", () => {
    const view = run(
      sent(),
      { type: "tick", now: T0 + 5_000 },
      { type: "send", requestId: "r2", seen, now: T0 + 6_000 },
    );

    expect(view.notice).toBeNull();
  });
});

describe("bid buttons", () => {
  it("are available with the countdown running", () => {
    expect(canBid(ready())).toBe(true);
  });

  it.each<[string, GuestView]>([
    ["before the first state", run(createGuestView("guest-ana"), { type: "status", status: "connected", now: T0 })],
    ["without connection", run(ready(), { type: "status", status: "offline", now: T0 })],
    ["without the permission", run(ready(), { type: "status", status: "denied", now: T0 })],
    ["without the host", run(ready(), { type: "hostPresent", present: false, now: T0 })],
    ["before the start", ready({ timer: { status: "idle", remainingMs: 60_000 } })],
    ["on a pause", ready({ timer: { status: "paused", remainingMs: 7_000 } })],
    ["after the end", ready({ timer: { status: "ended", remainingMs: 0 } })],
    ["when the local time is up", run(ready(), { type: "tick", now: T0 + 60_000 })],
  ])("are unavailable %s", (_, view) => {
    expect(canBid(view)).toBe(false);
    expect(sent(view).pending).toBeNull();
  });
});

describe("texts", () => {
  const ended: RoomState["timer"] = { status: "ended", remainingMs: 0 };

  it("label the bid", () => {
    expect(bidLabel(room())).toBe("Lance atual");
    expect(bidLabel(room({ timer: ended }))).toBe("Arrematado por Beto!");
    expect(bidLabel(room({ timer: ended, leader: null, bid: 0 }))).toBe("Encerrado sem lances");
  });

  it("name the leader during the auction only", () => {
    expect(leaderText(room())).toBe("Beto está na frente");
    expect(leaderText(room({ leader: null }))).toBe("Ainda sem lances");
    expect(leaderText(room({ timer: ended }))).toBeNull();
  });

  it.each([
    ["idle", "Pronto para começar"],
    ["running", "Tempo restante"],
    ["paused", "Pausado"],
    ["ended", "Leilão encerrado"],
  ] as const)("label the time of an auction %s", (status, label) => {
    expect(timeLabel(status)).toBe(label);
  });

  it("tell the guest about the lead and the victory", () => {
    const winning = { leader: { id: "guest-ana", name: "Ana" } };

    expect(guestNotices(ready(winning))).toEqual(["Você está na frente!"]);
    expect(guestNotices(ready({ ...winning, timer: ended }))).toEqual(["Você arrematou!"]);
    expect(guestNotices(ready({ timer: ended }))).toEqual([]);
    expect(guestNotices(ready())).toEqual([]);
  });

  it("ask the guest to wait for the start", () => {
    const view = ready({ timer: { status: "idle", remainingMs: 60_000 } });

    expect(guestNotices(view)).toEqual(["Aguarde o anfitrião iniciar."]);
  });

  it.each<[string, GuestAction, string]>([
    ["offline", { type: "status", status: "offline", now: T0 }, "Reconectando…"],
    [
      "denied",
      { type: "status", status: "denied", now: T0 },
      "Não foi possível conectar ao leilão. Avise o anfitrião.",
    ],
    ["without the host", { type: "hostPresent", present: false, now: T0 }, "Aguardando o anfitrião…"],
  ])("show only the problem when %s", (_, action, text) => {
    expect(guestNotices(run(ready(), action))).toEqual([text]);
  });

  it("wait for the host before the first state", () => {
    expect(guestNotices(createGuestView("guest-ana"))).toEqual(["Aguardando o anfitrião…"]);
  });
});
