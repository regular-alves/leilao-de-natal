import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { StrictMode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { HostEvents, RoomConnector } from "../room/channel";
import { createFakeRoom, type FakeRoom } from "../room/fakeChannel";
import type { BidRequest, RoomState } from "../rules/messages";
import { GuestApp } from "./GuestApp";

let fake: FakeRoom;

beforeEach(() => {
  vi.useFakeTimers();
  fake = createFakeRoom();
});

function advance(ms = 1) {
  act(() => void vi.advanceTimersByTime(ms));
}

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

/** A host without screen, which publishes what the test says. */
function addHost() {
  const bids: { request: BidRequest; clientId: string }[] = [];
  const events: HostEvents = {
    onStatus: () => {},
    onOtherHost: () => {},
    onBid: (request, clientId) => bids.push({ request, clientId }),
    onSync: () => {},
    onGuestCount: () => {},
  };
  const channel = fake.connector.host("AB3K", "host-test", events);
  advance();
  return {
    bids,
    publish(changes: Partial<RoomState> = {}) {
      act(() => channel.publishState(room(changes)));
      advance();
    },
  };
}

const type = (name: string) =>
  fireEvent.change(screen.getByRole("textbox", { name: "Seu nome" }), { target: { value: name } });
const click = (name: string) => {
  fireEvent.click(screen.getByRole("button", { name }));
  advance();
};

function enter(name = "Ana", sala = "AB3K") {
  const view = render(<GuestApp sala={sala} connector={fake.connector} />);
  type(name);
  click("Entrar no leilão");
  return view;
}

/** The button shows the total: the current bid plus the increment. */
const bidButton = (total: number) => screen.getByRole("button", { name: `R$ ${total}` });
const notices = () => screen.getByTestId("notices");
const clock = () => screen.getByRole("timer");
const guestId = () => localStorage.getItem("leilao-v2:guest-id")!;

describe("entry", () => {
  it("asks for the name, of at most 20 characters", () => {
    const connect = vi.spyOn(fake.connector, "guest");

    render(<GuestApp sala="AB3K" connector={fake.connector} />);

    expect(screen.getByRole("textbox", { name: "Seu nome" })).toHaveAttribute("maxlength", "20");
    expect(screen.getByRole("button", { name: "Entrar no leilão" })).toBeEnabled();
    expect(connect).not.toHaveBeenCalled();
  });

  it("refuses an empty name", () => {
    enter("   ");

    expect(screen.getByRole("alert")).toHaveTextContent("Informe seu nome para entrar.");
    expect(screen.getByRole("textbox", { name: "Seu nome" })).toHaveFocus();
  });

  it("saves the name and enters with the saved identifier", () => {
    const connect = vi.spyOn(fake.connector, "guest");

    enter("  Ana  ");

    expect(localStorage.getItem("leilao-v2:guest-name")).toBe("Ana");
    expect(connect).toHaveBeenCalledWith("AB3K", guestId(), expect.anything());
  });

  it("takes the focus to the room, without scrolling", () => {
    const focus = vi.spyOn(HTMLElement.prototype, "focus");

    enter();

    expect(screen.getByRole("main")).toHaveFocus();
    expect(focus).toHaveBeenLastCalledWith({ preventScroll: true });
  });

  it("comes with the saved name", () => {
    localStorage.setItem("leilao-v2:guest-name", "Ana");

    render(<GuestApp sala="AB3K" connector={fake.connector} />);

    expect(screen.getByRole("textbox", { name: "Seu nome" })).toHaveValue("Ana");
  });

  it("refuses an invalid code, with a way back", () => {
    render(<GuestApp sala="ABC" connector={fake.connector} />);

    expect(screen.getByText("Código de sala inválido.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Voltar para o início" })).toHaveAttribute("href", "/v2");
  });

  it("is prerendered without the storage of the browser", () => {
    const html = renderToString(<GuestApp sala="AB3K" connector={fake.connector} />);

    expect(html).toContain("Leilão de Natal");
    expect(localStorage.length).toBe(0);
  });
});

describe("auction", () => {
  it("waits for the host instead of showing an empty auction", () => {
    enter();

    expect(notices()).toHaveTextContent("Aguardando o anfitrião…");
    expect(screen.queryByRole("timer")).not.toBeInTheDocument();
  });

  it("shows the item, the bid, the leader, the time and the buttons", () => {
    const host = addHost();
    enter();

    host.publish();

    expect(screen.getByText("Cesta")).toBeInTheDocument();
    expect(screen.getByText("Lance atual")).toBeInTheDocument();
    expect(screen.getByTestId("current-bid")).toHaveTextContent("R$ 20");
    expect(screen.getByText("Beto está na frente")).toBeInTheDocument();
    expect(screen.getByText("Tempo restante")).toBeInTheDocument();
    expect(clock()).toHaveTextContent("01:00");
    expect(bidButton(25)).toBeEnabled();
    expect(bidButton(30)).toBeEnabled();
  });

  it("shows on the buttons what the bid becomes, also when it changes", () => {
    const labels = () =>
      within(screen.getByRole("group", { name: "Dar um lance de" }))
        .getAllByRole("button")
        .map((button) => button.textContent);
    const host = addHost();
    enter();

    host.publish({ bid: 10, bidValues: [5, 10, 20, 50] });
    expect(labels()).toEqual(["R$ 15", "R$ 20", "R$ 30", "R$ 60"]);

    host.publish({ version: 2, turn: 2, bid: 990, bidValues: [5, 10, 20, 50] });
    expect(labels()).toEqual(["R$ 995", "R$ 1.000", "R$ 1.010", "R$ 1.040"]);
  });

  it("counts the time by itself and blocks the bids at zero", () => {
    const host = addHost();
    enter();
    host.publish();

    advance(15_000);
    expect(clock()).toHaveTextContent("00:45");

    advance(46_000);
    expect(clock()).toHaveTextContent("00:00");
    expect(bidButton(25)).toBeDisabled();
  });

  it("warns in the last 10 seconds", () => {
    const host = addHost();
    enter();
    host.publish();

    advance(49_000);
    expect(clock()).not.toHaveAttribute("data-alert");
    advance(1_000);
    expect(clock()).toHaveAttribute("data-alert");
  });

  it("sends the bid with the turn on the screen and blocks the buttons", () => {
    const host = addHost();
    enter();
    host.publish({ turn: 7 });

    click("R$ 30");

    expect(host.bids).toEqual([
      { clientId: guestId(), request: { requestId: expect.any(String), turn: 7, value: 10, name: "Ana" } },
    ]);
    expect(notices()).toHaveTextContent("Enviando lance…");
    expect(bidButton(25)).toBeDisabled();
    expect(bidButton(30)).toBeDisabled();
  });

  it("sends a different identifier on each touch", () => {
    const host = addHost();
    enter();
    host.publish();

    click("R$ 30");
    advance(3_000);
    click("R$ 30");

    expect(host.bids).toHaveLength(2);
    expect(host.bids[0].request.requestId).not.toBe(host.bids[1].request.requestId);
  });

  it("sends nothing if the bid changed before the button could show it", () => {
    const host = addHost();
    enter();
    host.publish();

    act(() => {
      host.publish({ version: 2, turn: 2, bid: 25 });
      // The screen is only updated at the end of `act`.
      fireEvent.click(bidButton(30));
    });
    advance();

    expect(host.bids).toEqual([]);
    expect(notices()).toHaveTextContent("O leilão mudou antes do seu lance.");
    expect(bidButton(35)).toBeEnabled();
  });

  it("tells that the bid was accepted and who is ahead", () => {
    const host = addHost();
    enter();
    host.publish();
    click("R$ 30");

    host.publish({
      version: 2,
      turn: 2,
      bid: 30,
      leader: { id: guestId(), name: "Ana" },
      recentAccepted: [host.bids[0].request.requestId],
    });

    expect(notices()).toHaveTextContent("Lance aceito!");
    expect(notices()).toHaveTextContent("Você está na frente!");
    expect(bidButton(35)).toBeEnabled();
  });

  it("gives the focus back to the button of the bid after the answer", () => {
    const host = addHost();
    enter();
    host.publish();
    const button = bidButton(30);
    button.focus();
    click("R$ 30");
    // Browsers take the focus from a button that becomes disabled; jsdom does not.
    button.blur();

    host.publish({ version: 2, turn: 2, bid: 30, recentAccepted: [host.bids[0].request.requestId] });

    expect(bidButton(40)).toHaveFocus();
  });

  it("leaves the focus where the guest took it while the bid was sent", () => {
    const host = addHost();
    enter();
    host.publish();
    click("R$ 30");
    screen.getByRole("main").focus();

    host.publish({ version: 2, turn: 2, bid: 30, recentAccepted: [host.bids[0].request.requestId] });

    expect(screen.getByRole("main")).toHaveFocus();
  });

  it("does not repeat the bid while Enter is held", () => {
    const host = addHost();
    enter();
    host.publish();

    // `fireEvent` returns false when the default action, here the click, is prevented.
    expect(fireEvent.keyDown(bidButton(30), { key: "Enter" })).toBe(true);
    expect(fireEvent.keyDown(bidButton(30), { key: "Enter", repeat: true })).toBe(false);
    expect(fireEvent.keyDown(bidButton(30), { key: "Tab", repeat: true })).toBe(true);
  });

  it("tells that the bid was refused", () => {
    const host = addHost();
    enter();
    host.publish();
    click("R$ 30");

    host.publish({ version: 2, turn: 2, bid: 25 });

    expect(notices()).toHaveTextContent(
      "O leilão mudou antes do seu lance. Confira o valor e tente de novo.",
    );
  });

  it("tells that the bid was not confirmed after 3 seconds", () => {
    const host = addHost();
    enter();
    host.publish();
    click("R$ 30");

    advance(3_000);

    expect(notices()).toHaveTextContent(
      "Seu lance não foi confirmado. Confira o valor antes de tentar de novo.",
    );
    expect(bidButton(25)).toBeEnabled();
  });

  it("gives the result of a bid also with the countdown stopped", () => {
    const host = addHost();
    enter();
    host.publish();
    click("R$ 30");

    host.publish({ version: 2, turn: 2, timer: { status: "paused", remainingMs: 30_000 } });

    expect(notices()).toHaveTextContent("O leilão mudou antes do seu lance.");
  });

  it("names the winner", () => {
    const host = addHost();
    enter();

    host.publish({ leader: { id: guestId(), name: "Ana" }, timer: { status: "ended", remainingMs: 0 } });

    expect(screen.getByText("Arrematado por Ana!")).toBeInTheDocument();
    expect(notices()).toHaveTextContent("Você arrematou!");
    expect(screen.getByText("Leilão encerrado")).toBeInTheDocument();
    expect(bidButton(25)).toBeDisabled();
  });

  it("blocks the bids without connection", () => {
    const host = addHost();
    enter();
    host.publish();

    act(() => fake.drop(guestId()));
    advance();

    expect(notices()).toHaveTextContent("Reconectando…");
    expect(bidButton(25)).toBeDisabled();
  });

  it("leaves the room when closed", () => {
    const counts: number[] = [];
    fake.connector.host("AB3K", "host-test", {
      onStatus: () => {},
      onOtherHost: () => {},
      onBid: () => {},
      onSync: () => {},
      onGuestCount: (count) => counts.push(count),
    });
    const view = enter();

    view.unmount();
    advance();

    expect(counts.at(-1)).toBe(0);
  });
});

describe("problems", () => {
  it("warns that the permission was refused, with the bids unavailable", () => {
    const host = addHost();
    enter();
    host.publish();

    act(() => fake.deny(guestId()));
    advance();

    expect(notices()).toHaveTextContent("Não foi possível conectar ao leilão. Avise o anfitrião.");
    expect(bidButton(25)).toBeDisabled();
    expect(bidButton(30)).toBeDisabled();
  });

  it("never sends again a request that was pending when the connection dropped", () => {
    const host = addHost();
    enter();
    host.publish();
    click("R$ 30");

    act(() => fake.drop(guestId()));
    advance();
    expect(notices()).toHaveTextContent("Reconectando…");
    advance(5_000);
    act(() => fake.restore(guestId()));
    advance(400);

    expect(host.bids).toHaveLength(1);
    expect(notices()).toHaveTextContent("Seu lance não foi confirmado.");
    expect(bidButton(25)).toBeEnabled();
  });

  it("waits for the host who left, with the bids unavailable", () => {
    const host = addHost();
    enter();
    host.publish();

    act(() => fake.drop("host-test"));
    advance();

    expect(notices()).toHaveTextContent("Aguardando o anfitrião…");
    expect(bidButton(25)).toBeDisabled();
  });

  it("keeps the name and the identifier on a reload, as the same person", () => {
    const host = addHost();
    const before = enter("Ana");
    const id = guestId();
    host.publish({ leader: { id, name: "Ana" } });
    before.unmount();
    advance();

    render(<GuestApp sala="AB3K" connector={fake.connector} />);
    expect(screen.getByRole("textbox", { name: "Seu nome" })).toHaveValue("Ana");
    click("Entrar no leilão");
    host.publish({ version: 2, leader: { id, name: "Ana" } });

    expect(guestId()).toBe(id);
    expect(notices()).toHaveTextContent("Você está na frente!");
  });
});

describe("in strict mode", () => {
  it("keeps a single channel open and sends a touch once", () => {
    const open = new Set<object>();
    const connector: RoomConnector = {
      ...fake.connector,
      guest(...args) {
        const channel = fake.connector.guest(...args);
        open.add(channel);
        return { ...channel, close: () => (open.delete(channel), channel.close()) };
      },
    };
    const host = addHost();
    render(
      <StrictMode>
        <GuestApp sala="AB3K" connector={connector} />
      </StrictMode>,
    );
    type("Ana");
    click("Entrar no leilão");
    host.publish();

    click("R$ 30");

    expect(open.size).toBe(1);
    expect(host.bids).toHaveLength(1);
  });
});
