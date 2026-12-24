import { act, fireEvent, render, screen, within } from "@testing-library/react";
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
/** A paragraph by its whole text, even when parts of it are in other elements. */
const paragraph = (text: string) => (_: string, element: Element | null) =>
  element?.tagName === "P" && element.textContent === text;
const clock = () => screen.getByRole("timer");

describe("room", () => {
  it("shows the code, the whole address and nobody yet", () => {
    open("ab3k");

    expect(screen.getByRole("heading", { name: "Leilão de Natal" })).toBeInTheDocument();
    expect(screen.getByText("Sala AB3K")).toBeInTheDocument();
    expect(screen.getByText(paragraph(`${window.location.origin}/v2/sala/AB3K`))).toBeInTheDocument();
    expect(screen.getByText("Nenhum convidado")).toBeInTheDocument();
  });

  it("breaks a long address before the path, never inside the code", () => {
    open();

    const path = screen.getByText("/v2/sala/AB3K");

    expect(path.previousSibling?.nodeName).toBe("WBR");
    expect(path.parentElement?.textContent).toBe(`${window.location.origin}/v2/sala/AB3K`);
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
    expect(screen.getByRole("button", { name: "Pausar" })).toBeEnabled();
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

describe("controls", () => {
  const button = (name: string) => screen.getByRole("button", { name });
  // True when the page asks the browser to confirm before reloading or closing.
  const asksToLeave = () => !fireEvent(window, new Event("beforeunload", { cancelable: true }));

  /** Running for 10 s, with R$ 10 of Ana and then R$ 5 more. */
  function dispute() {
    open();
    const guest = addGuest();
    click("Iniciar leilão");
    guest.bid(10, "r1");
    guest.bid(5, "r2");
    advance(10_000);
    return guest;
  }

  it("shows the buttons of v1, with nothing to undo before the first bid", () => {
    open();

    expect(button("Iniciar leilão")).toBeEnabled();
    expect(button("Desfazer")).toBeDisabled();
    expect(button("Resetar leilão")).toBeEnabled();
    expect(button("Resetar leilão")).toHaveAccessibleDescription("Apaga o item e o lance atual.");
    expect(screen.getAllByRole("button").map((each) => each.textContent)).toEqual([
      "Configurações",
      "Iniciar leilão",
      "Desfazer",
      "Resetar leilão",
    ]);
  });

  it("pauses and resumes, publishing at once", () => {
    const guest = dispute();
    const published = guest.states.length;

    // One right after the other: neither waits for the 300 ms of the grouped publications.
    click("Pausar");
    click("Continuar");
    expect(guest.states.slice(published).map((state) => state.timer.status)).toEqual(["paused", "running"]);

    click("Pausar");

    expect(screen.getByText("Pausado")).toBeInTheDocument();
    expect(guest.last().timer).toEqual({ status: "paused", remainingMs: expect.closeTo(50_000, -2) });
    const stopped = clock().textContent;
    advance(30_000);
    expect(clock()).toHaveTextContent(stopped!);

    click("Continuar");

    expect(guest.last().timer.status).toBe("running");
    expect(button("Pausar")).toBeEnabled();
    advance(5_000);
    expect(clock()).toHaveTextContent("00:45");
  });

  it("undoes the last bid, without changing the time", () => {
    const guest = dispute();

    click("Desfazer");

    expect(bid()).toHaveTextContent("R$ 10");
    expect(clock()).toHaveTextContent("00:50");
    expect(guest.last()).toMatchObject({ bid: 10, leader: { name: "Ana" } });
    expect(guest.last().timer).toEqual({ status: "running", remainingMs: expect.closeTo(50_000, -2) });
  });

  it("resets to the next item, keeping the guests", () => {
    const guest = dispute();
    rename("Cesta");

    click("Resetar leilão");

    expect(screen.getByRole("textbox", { name: "Item em leilão" })).toHaveValue("");
    expect(bid()).toHaveTextContent("R$ 0");
    expect(screen.getByText("Ainda sem lances")).toBeInTheDocument();
    expect(screen.getByText("Pronto para começar")).toBeInTheDocument();
    expect(clock()).toHaveTextContent("01:00");
    expect(screen.getByText("1 convidado")).toBeInTheDocument();
    expect(guest.last()).toMatchObject({ bid: 0, leader: null, itemName: "", timer: { status: "idle" } });
  });

  it("after the end, only resets", () => {
    dispute();

    advance(60_000);

    expect(button("Iniciar leilão")).toBeDisabled();
    expect(button("Desfazer")).toBeDisabled();
    expect(button("Resetar leilão")).toBeEnabled();
  });

  it("keeps the focus on the main button while its text changes", () => {
    open();
    const main = button("Iniciar leilão");
    main.focus();

    click("Iniciar leilão");
    expect(button("Pausar")).toBe(main);
    expect(main).toHaveFocus();

    click("Pausar");
    expect(button("Continuar")).toBe(main);
    expect(main).toHaveFocus();
  });

  it("moves the focus to the main button when there is nothing else to undo", () => {
    dispute();
    button("Desfazer").focus();

    click("Desfazer");
    expect(button("Desfazer")).toHaveFocus();

    click("Desfazer");
    expect(button("Desfazer")).toBeDisabled();
    expect(button("Pausar")).toHaveFocus();
  });

  it("asks to confirm leaving only with a bid", () => {
    open();
    const guest = addGuest();
    click("Iniciar leilão");
    expect(asksToLeave()).toBe(false);

    guest.bid(10);
    expect(asksToLeave()).toBe(true);
    advance(60_000);
    expect(asksToLeave()).toBe(true);

    click("Resetar leilão");
    expect(asksToLeave()).toBe(false);
  });

  it("does not ask after the only bid is undone", () => {
    open();
    const guest = addGuest();
    click("Iniciar leilão");
    guest.bid(10);

    click("Desfazer");

    expect(asksToLeave()).toBe(false);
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

const hostId = () => sessionStorage.getItem("leilao-v2:host-id")!;
const OFFLINE = "Sem conexão. A contagem foi pausada.";
const OCCUPIED = "Esta sala já está sendo conduzida em outra aba ou aparelho.";

describe("without connection", () => {
  function running() {
    open();
    const guest = addGuest();
    click("Iniciar leilão");
    advance(20_000);
    return guest;
  }

  function drop() {
    act(() => fake.drop(hostId()));
    advance();
  }

  function restore() {
    act(() => fake.restore(hostId()));
    advance(400);
  }

  it("pauses when the drop is noticed, with a warning", () => {
    running();

    drop();
    advance(30_000);

    expect(screen.getByRole("alert")).toHaveTextContent(OFFLINE);
    expect(screen.getByText("Pausado")).toBeInTheDocument();
    expect(clock()).toHaveTextContent("00:40");
    expect(screen.getByRole("button", { name: "Continuar" })).toBeDisabled();
  });

  it("publishes the state when back, without resuming by itself", () => {
    const guest = running();
    drop();
    advance(5_000);

    restore();
    advance(5_000);

    expect(screen.queryByText(OFFLINE)).not.toBeInTheDocument();
    expect(guest.last().timer).toEqual({ status: "paused", remainingMs: expect.closeTo(40_000, -2) });
    expect(clock()).toHaveTextContent("00:40");

    click("Continuar");
    expect(guest.last().timer.status).toBe("running");
  });

  it("does not start before the first connection, without warning of a drop", () => {
    render(<HostApp sala="AB3K" connector={fake.connector} />);

    expect(screen.getByRole("button", { name: "Iniciar leilão" })).toBeDisabled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    advance();
    expect(screen.getByRole("button", { name: "Iniciar leilão" })).toBeEnabled();
  });

  it("does not start while offline", () => {
    open();

    drop();

    expect(screen.getByRole("button", { name: "Iniciar leilão" })).toBeDisabled();
    restore();
    expect(screen.getByRole("button", { name: "Iniciar leilão" })).toBeEnabled();
  });

  it("pauses also when the permission is refused", () => {
    running();

    act(() => fake.deny(hostId()));
    advance();

    expect(screen.getByText("Pausado")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Não foi possível conectar ao leilão.");
  });
});

describe("two hosts", () => {
  /** A host screen of its own, to look only inside it. */
  function mount() {
    const view = render(<HostApp sala="AB3K" connector={fake.connector} />, {
      container: document.body.appendChild(document.createElement("div")),
    });
    advance();
    const inside = within(view.container);
    return {
      screen: inside,
      unmount: view.unmount,
      click(name: string) {
        fireEvent.click(inside.getByRole("button", { name }));
        advance();
      },
    };
  }

  it("does not let a duplicated tab, with a copy of the storage, take the room", () => {
    const original = mount();
    const id = hostId();
    const guest = addGuest();
    const published = guest.states.length;

    const copy = mount();
    advance(1_000);

    expect(copy.screen.getByRole("alert")).toHaveTextContent(OCCUPIED);
    expect(original.screen.getByRole("button", { name: "Iniciar leilão" })).toBeEnabled();
    expect(hostId()).not.toBe(id);
    expect(guest.states).toHaveLength(published);
  });

  it("lets a reload of the same tab take over, while the old presence is still there", () => {
    mount();
    const id = hostId();
    const guest = addGuest();
    const { session } = guest.last();

    fireEvent(window, new PageTransitionEvent("pagehide"));
    const reloaded = mount();
    advance(400);

    expect(hostId()).toBe(id);
    expect(reloaded.screen.getByRole("button", { name: "Iniciar leilão" })).toBeEnabled();
    expect(guest.last().session).not.toBe(session);
  });

  it("takes over on trying again, once the other one is gone", () => {
    const first = mount();
    const second = mount();

    second.click("Tentar de novo");
    expect(second.screen.getByRole("alert")).toHaveTextContent(OCCUPIED);

    first.unmount();
    advance();
    second.click("Tentar de novo");

    expect(second.screen.getByRole("button", { name: "Iniciar leilão" })).toBeEnabled();
  });

  /** A conducts and drops, B takes the room over, and A comes back. */
  function takenOver() {
    const a = mount();
    const aId = hostId();
    const guest = addGuest();
    a.click("Iniciar leilão");
    guest.bid(10);
    act(() => fake.drop(aId));
    advance();
    const b = mount();
    fireEvent.change(b.screen.getByRole("textbox", { name: "Item em leilão" }), { target: { value: "De B" } });
    advance(400);
    const published = guest.states.length;
    const { session } = guest.last();
    act(() => fake.restore(aId));
    advance(1_000);
    return { a, b, guest, session, published };
  }

  it("leaves the room with who took it while the first one was away", () => {
    const { a, b, guest, session, published } = takenOver();

    expect(a.screen.getByRole("alert")).toHaveTextContent(OCCUPIED);
    expect(b.screen.getByRole("button", { name: "Iniciar leilão" })).toBeEnabled();
    expect(guest.states.slice(published).every((state) => state.session === session)).toBe(true);

    b.click("Iniciar leilão");
    expect(guest.last()).toMatchObject({ session, itemName: "De B", timer: { status: "running" } });
  });

  it("gives the first one its auction back, paused, when it tries again after the other left", () => {
    const { a, b, guest } = takenOver();
    b.unmount();
    advance();

    a.click("Tentar de novo");
    advance(400);

    expect(a.screen.getByTestId("current-bid")).toHaveTextContent("R$ 10");
    expect(a.screen.getByText("Pausado")).toBeInTheDocument();
    expect(guest.last()).toMatchObject({ bid: 10, timer: { status: "paused" } });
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

describe("settings", () => {
  const button = (name: string) => screen.getByRole("button", { name });
  const openSettings = () => click("Configurações");
  const goBack = () => click("Voltar ao leilão");
  const addValue = (value: string) => {
    fireEvent.change(screen.getByRole("textbox", { name: "Novo valor (R$)" }), { target: { value } });
    click("Adicionar valor");
  };
  const minutes = () => screen.getByRole("textbox", { name: "Minutos" });
  const typeMinutes = (value: string) => fireEvent.change(minutes(), { target: { value } });
  const applyMinutes = (value: string) => {
    typeMinutes(value);
    fireEvent.keyDown(minutes(), { key: "Enter" });
    advance();
  };

  /** Running for 10 s, with a guest watching. */
  function running() {
    open();
    const guest = addGuest();
    click("Iniciar leilão");
    advance(10_000);
    return guest;
  }

  it("pauses the countdown, tells the phones and does not resume by itself", () => {
    const guest = running();

    openSettings();

    expect(screen.getByRole("heading", { name: "Configurações" })).toHaveFocus();
    expect(guest.last().timer.status).toBe("paused");
    expect(screen.queryByRole("timer")).not.toBeInTheDocument();
    advance(30_000);
    goBack();

    expect(screen.getByRole("heading", { name: "Leilão de Natal" })).toHaveFocus();
    expect(screen.getByText("Pausado")).toBeInTheDocument();
    expect(clock()).toHaveTextContent("00:50");
    expect(button("Continuar")).toBeEnabled();
  });

  it("publishes the new buttons at once", () => {
    const guest = running();
    openSettings();

    addValue("15");
    expect(guest.last().bidValues).toEqual([5, 10, 15, 20, 50]);

    click("Remover R$ 50");
    expect(guest.last().bidValues).toEqual([5, 10, 15, 20]);
  });

  it("publishes the new total and stops the countdown on it", () => {
    const guest = running();
    openSettings();

    applyMinutes("2");
    goBack();

    expect(guest.last()).toMatchObject({ totalSeconds: 120, timer: { status: "idle", remainingMs: 120_000 } });
    expect(screen.getByText("Pronto para começar")).toBeInTheDocument();
    expect(clock()).toHaveTextContent("02:00");
  });

  it("does not reopen an ended auction", () => {
    const guest = running();
    advance(60_000);
    openSettings();

    expect(screen.getByText("O novo tempo vale depois de resetar o leilão.")).toBeInTheDocument();
    applyMinutes("2");
    goBack();

    expect(screen.getByText("Leilão encerrado")).toBeInTheDocument();
    expect(guest.last().timer.status).toBe("ended");
    click("Resetar leilão");
    expect(clock()).toHaveTextContent("02:00");
  });

  it("keeps the settings after a reload, apart from those of v1", () => {
    const view = open();
    openSettings();
    addValue("15");
    applyMinutes("2");
    view.unmount();

    open();
    const guest = addGuest();

    expect(clock()).toHaveTextContent("02:00");
    expect(guest.last()).toMatchObject({ totalSeconds: 120, bidValues: [5, 10, 15, 20, 50] });
    expect(localStorage.getItem("leilao-de-natal:settings")).toBeNull();
  });

  it("stays open on the click that refuses the time, and leaves on the next one", () => {
    open();
    openSettings();
    typeMinutes("100");

    // As the browser does: the press leaves the field, and then comes the click.
    const pressBack = () => {
      const back = button("Voltar ao leilão");
      fireEvent.pointerDown(back);
      fireEvent.focusOut(minutes(), { relatedTarget: back });
      fireEvent.click(back, { detail: 1 });
    };
    pressBack();

    expect(screen.getByText("Informe um tempo de 1 segundo a 99 minutos e 59 segundos.")).toBeInTheDocument();
    pressBack();

    expect(screen.getByRole("button", { name: "Iniciar leilão" })).toBeInTheDocument();
  });

  it("keeps answering and counting the guests", () => {
    open();
    openSettings();

    const guest = addGuest();
    expect(screen.getByText("1 convidado")).toBeInTheDocument();
    const published = guest.states.length;
    act(() => guest.channel.sendSync());
    advance(400);

    expect(guest.states).toHaveLength(published + 1);
  });

  it("still asks to confirm leaving with a bid", () => {
    const guest = running();
    guest.bid(10);

    openSettings();

    expect(fireEvent(window, new Event("beforeunload", { cancelable: true }))).toBe(false);
  });

  it("warns of a drop, and publishes what was changed meanwhile once back", () => {
    open();
    const guest = addGuest();
    openSettings();

    act(() => fake.drop(hostId()));
    advance();
    expect(screen.getByText(OFFLINE)).toHaveAttribute("role", "alert");
    addValue("15");
    act(() => fake.restore(hostId()));
    advance(400);

    expect(screen.queryByText(OFFLINE)).not.toBeInTheDocument();
    expect(guest.last().bidValues).toContain(15);
  });

  it("leaves the settings when another host takes the room", () => {
    open();
    const id = hostId();
    openSettings();
    act(() => fake.drop(id));
    advance();
    const other = fake.connector.host("AB3K", "host-other", {
      onStatus: () => {},
      onOtherHost: () => {},
      onBid: () => {},
      onSync: () => {},
      onGuestCount: () => {},
    });
    advance(400);
    act(() => fake.restore(id));
    advance(1_000);

    expect(screen.getByRole("alert")).toHaveTextContent(OCCUPIED);
    expect(screen.queryByRole("button", { name: "Voltar ao leilão" })).not.toBeInTheDocument();

    act(() => other.close());
    advance();
    click("Tentar de novo");
    advance(400);

    expect(button("Configurações")).toBeInTheDocument();
    expect(button("Iniciar leilão")).toBeEnabled();
  });
});
