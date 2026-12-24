import { act, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { StrictMode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RoomConnector } from "../room/channel";
import { createFakeRoom, type FakeRoom } from "../room/fakeChannel";
import type { RoomState } from "../rules/messages";
import { HostApp } from "./HostApp";

let fake: FakeRoom;

beforeEach(() => {
  vi.useFakeTimers();
  fake = createFakeRoom();
});

function advance(ms = 1) {
  act(() => void vi.advanceTimersByTime(ms));
}

function open(sala = "AB3K") {
  const view = render(<HostApp sala={sala} connector={fake.connector} />);
  advance();
  return view;
}

/** A phone without screen, to see what the host publishes. */
function addGuest(clientId = "guest-ana") {
  const states: RoomState[] = [];
  const channel = fake.connector.guest("AB3K", clientId, {
    onStatus: () => {},
    onState: (state) => states.push(state),
    onHostPresent: () => {},
  });
  advance(400);
  return {
    states,
    channel,
    last: () => states[states.length - 1],
    bid(value = 5, requestId = "r1", turn = states[states.length - 1].turn) {
      act(() => channel.sendBid({ requestId, turn, value, name: "Ana" }));
      advance();
    },
  };
}

const click = (name: string) => {
  fireEvent.click(screen.getByRole("button", { name }));
  advance();
};
const rename = (name: string) =>
  fireEvent.change(screen.getByRole("textbox", { name: "Item em leilão" }), { target: { value: name } });
const bid = () => screen.getByTestId("current-bid");
const clock = () => screen.getByRole("timer");

describe("room", () => {
  it("shows the code, the whole address and nobody yet", () => {
    open("ab3k");

    expect(screen.getByRole("heading", { name: "Leilão de Natal" })).toBeInTheDocument();
    expect(screen.getByText("Sala AB3K")).toBeInTheDocument();
    expect(screen.getByText(`${window.location.origin}/v2/sala/AB3K`)).toBeInTheDocument();
    expect(screen.getByText("Nenhum convidado")).toBeInTheDocument();
  });

  it("counts the guests", () => {
    open();

    addGuest("guest-ana");
    expect(screen.getByText("1 convidado")).toBeInTheDocument();

    const beto = addGuest("guest-beto");
    expect(screen.getByText("2 convidados")).toBeInTheDocument();

    act(() => beto.channel.close());
    advance();
    expect(screen.getByText("1 convidado")).toBeInTheDocument();
  });

  it("refuses an invalid code, with a way back", () => {
    const connect = vi.spyOn(fake.connector, "host");

    open("AB0K");

    expect(screen.getByText("Código de sala inválido.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Voltar para o início" })).toHaveAttribute("href", "/v2");
    expect(connect).not.toHaveBeenCalled();
  });

  it("is prerendered without the storage of the browser", () => {
    const html = renderToString(<HostApp sala="AB3K" connector={fake.connector} />);

    expect(html).toContain("Leilão de Natal");
    expect(sessionStorage.length).toBe(0);
  });

  it("leaves the room when closed", () => {
    const view = open();
    const guest = addGuest();

    view.unmount();
    advance();
    const published = guest.states.length;
    act(() => guest.channel.sendSync());
    advance(1_000);

    expect(guest.states).toHaveLength(published);
  });
});

describe("auction", () => {
  it("starts stopped, with the default time and no bids", () => {
    open();

    expect(screen.getByRole("textbox", { name: "Item em leilão" })).toHaveValue("");
    expect(bid()).toHaveTextContent("R$ 0");
    expect(screen.getByText("Lance atual")).toBeInTheDocument();
    expect(screen.getByText("Ainda sem lances")).toBeInTheDocument();
    expect(screen.getByText("Pronto para começar")).toBeInTheDocument();
    expect(clock()).toHaveTextContent("01:00");
    expect(screen.getByRole("button", { name: "Iniciar leilão" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: /\+ R\$/ })).not.toBeInTheDocument();
  });

  it("publishes the state to who was waiting", () => {
    const guest = addGuest();

    open();

    expect(guest.last()).toMatchObject({ bid: 0, timer: { status: "idle", remainingMs: 60_000 } });
  });

  it("starts the countdown and publishes it at once", () => {
    open();
    const guest = addGuest();

    click("Iniciar leilão");

    expect(guest.last().timer).toEqual({ status: "running", remainingMs: 60_000 });
    expect(screen.getByText("Tempo restante")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Iniciar leilão" })).toBeDisabled();
    advance(15_000);
    expect(clock()).toHaveTextContent("00:45");
  });

  it("warns in the last 10 seconds", () => {
    open();
    click("Iniciar leilão");

    advance(49_000);
    expect(clock()).not.toHaveAttribute("data-alert");
    advance(1_000);
    expect(clock()).toHaveAttribute("data-alert");
  });

  it("accepts a bid, shows the leader and publishes it", () => {
    open();
    const guest = addGuest();
    click("Iniciar leilão");
    advance(20_000);

    guest.bid(10);

    expect(bid()).toHaveTextContent("R$ 10");
    expect(screen.getByText("Ana está na frente")).toBeInTheDocument();
    expect(clock()).toHaveTextContent("01:00");
    expect(guest.last()).toMatchObject({ bid: 10, recentAccepted: ["r1"] });
  });

  it("accepts only the first of two bids of the same turn", () => {
    open();
    const guest = addGuest();
    click("Iniciar leilão");
    const { turn } = guest.last();

    act(() => {
      guest.channel.sendBid({ requestId: "r1", turn, value: 5, name: "Ana" });
      guest.channel.sendBid({ requestId: "r2", turn, value: 5, name: "Beto" });
    });
    advance();

    expect(bid()).toHaveTextContent("R$ 5");
    expect(screen.getByText("Ana está na frente")).toBeInTheDocument();
  });

  it("ends when the time is up and publishes it", () => {
    open();
    const guest = addGuest();
    click("Iniciar leilão");

    advance(60_000);

    expect(screen.getByText("Encerrado sem lances")).toBeInTheDocument();
    expect(screen.getByText("Leilão encerrado")).toBeInTheDocument();
    expect(clock()).toHaveTextContent("00:00");
    expect(guest.last().timer).toEqual({ status: "ended", remainingMs: 0 });
  });

  it("names the winner", () => {
    open();
    const guest = addGuest();
    click("Iniciar leilão");
    guest.bid(20);

    advance(61_000);

    expect(screen.getByText("Arrematado por Ana!")).toBeInTheDocument();
    expect(bid()).toHaveTextContent("R$ 20");
  });

  it("publishes nothing for the passage of time", () => {
    open();
    const guest = addGuest();
    click("Iniciar leilão");
    const published = guest.states.length;

    advance(30_000);

    expect(guest.states).toHaveLength(published);
  });
});

describe("publications", () => {
  it("groups the edits of the item name, at most one each 300 ms", () => {
    open();
    const guest = addGuest();
    advance(1_000);
    const published = guest.states.length;

    rename("C");
    advance(1);
    rename("Ce");
    advance(100);
    rename("Cesta");
    advance(100);
    expect(guest.states).toHaveLength(published + 1);
    advance(200);

    expect(guest.states).toHaveLength(published + 2);
    expect(guest.last().itemName).toBe("Cesta");
  });

  it("answers several requests for the state with a single publication", () => {
    open();
    const guest = addGuest();
    advance(1_000);
    const published = guest.states.length;

    act(() => {
      guest.channel.sendSync();
      guest.channel.sendSync();
      guest.channel.sendSync();
    });
    advance(1_000);

    expect(guest.states).toHaveLength(published + 1);
  });

  it("publishes again when the connection comes back, with a greater version", () => {
    open();
    const guest = addGuest();
    const { version } = guest.last();
    const hostId = sessionStorage.getItem("leilao-v2:host-id")!;

    act(() => fake.drop(hostId));
    advance();
    act(() => fake.restore(hostId));
    advance();

    expect(guest.last().version).toBeGreaterThan(version);
  });
});

describe("problems", () => {
  it("does not take over a room that has a host", () => {
    fake.connector.host("AB3K", "host-other", {
      onStatus: () => {},
      onOtherHost: () => {},
      onBid: () => {},
      onSync: () => {},
      onGuestCount: () => {},
    });
    advance();

    open();

    expect(
      screen.getByText("Esta sala já está sendo conduzida em outra aba ou aparelho."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Iniciar leilão" })).not.toBeInTheDocument();
  });

  it("warns that the permission was refused", () => {
    open();

    act(() => fake.deny(sessionStorage.getItem("leilao-v2:host-id")!));
    advance();

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Não foi possível conectar ao leilão. Avise o anfitrião.",
    );
  });
});

describe("in strict mode", () => {
  it("keeps a single channel open and counts a bid once", () => {
    const channels = new Set<object>();
    const connector: RoomConnector = {
      ...fake.connector,
      host(...args) {
        const channel = fake.connector.host(...args);
        channels.add(channel);
        return { ...channel, close: () => (channels.delete(channel), channel.close()) };
      },
    };
    render(
      <StrictMode>
        <HostApp sala="AB3K" connector={connector} />
      </StrictMode>,
    );
    advance();
    const guest = addGuest();
    click("Iniciar leilão");
    const { turn } = guest.last();
    const published = guest.states.length;

    guest.bid(10);
    advance(1_000);

    expect(channels.size).toBe(1);
    expect(bid()).toHaveTextContent("R$ 10");
    expect(guest.states).toHaveLength(published + 1);
    expect(guest.last()).toMatchObject({ bid: 10, turn: turn + 1, recentAccepted: ["r1"] });
  });
});
