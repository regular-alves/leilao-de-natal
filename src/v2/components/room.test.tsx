/* The acceptance scenarios of the user stories 1 to 4, with a host and two guests in the fake room. */
import { act, fireEvent, render, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeRoom, type FakeRoom } from "../room/fakeChannel";
import { CreateRoom } from "./CreateRoom";
import { AuctionApp } from "../../components/AuctionApp";
import { GuestApp } from "./GuestApp";
import { HostApp } from "./HostApp";

const push = vi.fn<(address: string) => void>();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

let fake: FakeRoom;

beforeEach(() => {
  vi.useFakeTimers();
  push.mockReset();
  fake = createFakeRoom();
});

function advance(ms = 1) {
  act(() => void vi.advanceTimersByTime(ms));
}

/** A screen of its own, to look only inside it. */
function mount(element: React.ReactElement) {
  const { container, unmount } = render(element, {
    container: document.body.appendChild(document.createElement("div")),
  });
  advance();
  const screen = within(container);
  return {
    screen,
    unmount,
    click(name: string) {
      fireEvent.click(screen.getByRole("button", { name }));
      advance();
    },
    bid: () => screen.getByTestId("current-bid").textContent,
    clock: () => screen.getByRole("timer").textContent,
    notices: () => screen.getByTestId("notices").textContent,
  };
}

const openHost = (sala = "AB3K") => mount(<HostApp sala={sala} connector={fake.connector} />);

function openGuest(name: string, sala = "AB3K") {
  // Each phone has its own storage.
  localStorage.clear();
  const guest = mount(<GuestApp sala={sala} connector={fake.connector} />);
  fireEvent.change(guest.screen.getByRole("textbox", { name: "Seu nome" }), { target: { value: name } });
  guest.click("Entrar no leilão");
  return guest;
}

type Screen = ReturnType<typeof mount>;

function openRoom() {
  const host = openHost();
  const ana = openGuest("Ana");
  const beto = openGuest("Beto");
  advance(400);
  return { host, ana, beto, all: [host, ana, beto] };
}

function expectOnAll(screens: Screen[], ...texts: string[]) {
  for (const { screen } of screens) {
    for (const text of texts) expect(screen.getByText(text)).toBeInTheDocument();
  }
}

/** Brings the bid to R$ 20, with the countdown running. */
function startAtTwenty({ host, ana }: ReturnType<typeof openRoom>) {
  host.click("Iniciar leilão");
  ana.click("+ R$ 20");
}

describe("US1: auction with bids from the phones", () => {
  it("1. creates a room and takes the host to it, showing the code and the address", () => {
    const home = mount(<CreateRoom />);

    home.click("Criar leilão");

    const sala = push.mock.calls[0][0].replace("/v2/host/", "");
    const host = openHost(sala);
    expect(host.screen.getByText(`Sala ${sala}`)).toBeInTheDocument();
    const address = `${window.location.origin}/v2/sala/${sala}`;
    expect(
      host.screen.getByText((_, element) => element?.tagName === "P" && element.textContent === address),
    ).toBeInTheDocument();
  });

  it("2. shows the auction to who enters and counts the guests on the host", () => {
    const host = openHost();
    expect(host.screen.getByText("Nenhum convidado")).toBeInTheDocument();

    const ana = openGuest("Ana");
    advance(400);

    expect(host.screen.getByText("1 convidado")).toBeInTheDocument();
    expectOnAll([ana], "Lance atual", "Ainda sem lances", "Pronto para começar");
    expect(ana.bid()).toBe("R$ 0");
    expect(ana.clock()).toBe("01:00");
    for (const value of [5, 10, 20, 50]) {
      expect(ana.screen.getByRole("button", { name: `+ R$ ${value}` })).toBeDisabled();
    }
    openGuest("Beto");
    expect(host.screen.getByText("2 convidados")).toBeInTheDocument();
  });

  it("3. starts the countdown on all screens and frees the bids", () => {
    const { host, ana, beto, all } = openRoom();

    host.click("Iniciar leilão");
    advance(5_000);

    expectOnAll(all, "Tempo restante");
    for (const screen of all) expect(screen.clock()).toBe("00:55");
    for (const guest of [ana, beto]) {
      expect(guest.screen.getByRole("button", { name: "+ R$ 5" })).toBeEnabled();
    }
  });

  it("4. shows the bid of Ana on all screens and restarts the countdown", () => {
    const room = openRoom();
    startAtTwenty(room);
    advance(30_000);

    room.ana.click("+ R$ 10");

    expectOnAll([room.host, room.beto], "Ana está na frente");
    expect(room.ana.notices()).toContain("Lance aceito!");
    expect(room.ana.notices()).toContain("Você está na frente!");
    for (const screen of room.all) {
      expect(screen.bid()).toBe("R$ 30");
      expect(screen.clock()).toBe("01:00");
    }
  });

  it("5. accepts only the first of two bids made almost together", () => {
    const room = openRoom();
    startAtTwenty(room);
    const { ana, beto, all } = room;

    act(() => {
      fireEvent.click(ana.screen.getByRole("button", { name: "+ R$ 5" }));
      fireEvent.click(beto.screen.getByRole("button", { name: "+ R$ 5" }));
    });
    advance();

    for (const screen of all) expect(screen.bid()).toBe("R$ 25");
    expectOnAll([room.host, beto], "Ana está na frente");
    expect(ana.notices()).toContain("Lance aceito!");
    expect(beto.notices()).toContain("O leilão mudou antes do seu lance. Confira o valor e tente de novo.");
  });

  it("6. names the winner on all screens and accepts no more bids", () => {
    const room = openRoom();
    startAtTwenty(room);
    room.ana.click("+ R$ 10");

    advance(61_000);

    expectOnAll(room.all, "Arrematado por Ana!", "Leilão encerrado");
    expect(room.ana.notices()).toContain("Você arrematou!");
    expect(room.beto.notices()).not.toContain("Você arrematou!");
    for (const screen of room.all) expect(screen.bid()).toBe("R$ 30");
    for (const guest of [room.ana, room.beto]) {
      expect(guest.screen.getByRole("button", { name: "+ R$ 5" })).toBeDisabled();
    }
  });

  it("7. ends without bids on all screens", () => {
    const { host, all } = openRoom();
    host.click("Iniciar leilão");

    advance(61_000);

    expectOnAll(all, "Encerrado sem lances");
  });

  it("8. shows the current situation in up to 3 seconds to who enters during the auction", () => {
    const room = openRoom();
    startAtTwenty(room);
    advance(10_000);
    fake.setDelay(500);

    const caio = openGuest("Caio");
    advance(3_000);

    expect(caio.bid()).toBe("R$ 20");
    expect(caio.screen.getByText("Ana está na frente")).toBeInTheDocument();
    expect(caio.screen.getByRole("button", { name: "+ R$ 5" })).toBeEnabled();
    // Within 1 s of the host's clock.
    const seconds = (screen: Screen) => Number(screen.clock()!.slice(3));
    expect(Math.abs(seconds(caio) - seconds(room.host))).toBeLessThanOrEqual(1);
  });
});

describe("US2: several items in the same room", () => {
  const expectBids = (guest: Screen, state: "toBeEnabled" | "toBeDisabled") => {
    for (const value of [5, 10, 20, 50]) {
      expect(guest.screen.getByRole("button", { name: `+ R$ ${value}` }))[state]();
    }
  };

  it("1. shows the pause on the phones, which cannot bid until it resumes", () => {
    const { host, ana, beto, all } = openRoom();
    host.click("Iniciar leilão");
    advance(20_000);

    host.click("Pausar");
    advance(30_000);

    expectOnAll(all, "Pausado");
    for (const screen of all) expect(screen.clock()).toBe("00:40");
    for (const guest of [ana, beto]) expectBids(guest, "toBeDisabled");

    host.click("Continuar");
    advance(5_000);

    expectOnAll(all, "Tempo restante");
    for (const screen of all) expect(screen.clock()).toBe("00:35");
    for (const guest of [ana, beto]) expectBids(guest, "toBeEnabled");
  });

  it("2. brings back the previous bid and leader on all screens, without changing the time", () => {
    const { host, ana, beto, all } = openRoom();
    host.click("Iniciar leilão");
    ana.click("+ R$ 10");
    beto.click("+ R$ 5");
    advance(10_000);

    host.click("Desfazer");

    for (const screen of all) {
      expect(screen.bid()).toBe("R$ 10");
      expect(screen.clock()).toBe("00:50");
    }
    expectOnAll([host, beto], "Ana está na frente");
    expect(ana.notices()).toContain("Você está na frente!");
    expect(beto.notices()).not.toContain("Você está na frente!");
  });

  it("3. resets to the next item, with the guests still in the room", () => {
    const room = openRoom();
    const { host, ana, beto, all } = room;
    fireEvent.change(host.screen.getByRole("textbox", { name: "Item em leilão" }), { target: { value: "Cesta" } });
    startAtTwenty(room);
    advance(61_000);

    host.click("Resetar leilão");

    expectOnAll(all, "Lance atual", "Ainda sem lances", "Pronto para começar");
    for (const screen of all) {
      expect(screen.bid()).toBe("R$ 0");
      expect(screen.clock()).toBe("01:00");
    }
    expect(host.screen.getByRole("textbox", { name: "Item em leilão" })).toHaveValue("");
    expect(ana.screen.queryByText("Cesta")).not.toBeInTheDocument();
    expect(host.screen.getByText("2 convidados")).toBeInTheDocument();
    expect(ana.notices()).toBe("Aguarde o anfitrião iniciar.");

    // The next item is disputed without anyone entering again.
    host.click("Iniciar leilão");
    beto.click("+ R$ 5");
    for (const screen of all) expect(screen.bid()).toBe("R$ 5");
    expectOnAll([host, ana], "Beto está na frente");
  });
});

describe("time on the phones after an interruption", () => {
  it("is asked again when the connection comes back and what was missed arrives late", () => {
    const host = openHost();
    const ana = openGuest("Ana");
    const anaId = localStorage.getItem("leilao-v2:guest-id")!;
    const beto = openGuest("Beto");
    advance(400);
    host.click("Iniciar leilão");

    act(() => fake.drop(anaId));
    beto.click("+ R$ 5");
    advance(20_000);
    act(() => fake.resume(anaId));
    advance(400);

    expect(ana.bid()).toBe("R$ 5");
    expect(host.clock()).toBe("00:40");
    expect(ana.clock()).toBe(host.clock());
  });

  it("is asked again when the page is shown after having stopped", () => {
    const { host, ana } = openRoom();
    // A page frozen with the screen locked only handles the message when it is shown again.
    fake.setDelay(20_000);
    host.click("Iniciar leilão");
    advance(20_000);
    fake.setDelay(0);
    expect(ana.clock()).toBe("01:00");
    expect(host.clock()).toBe("00:40");

    fireEvent(document, new Event("visibilitychange"));
    advance(400);

    expect(ana.clock()).toBe(host.clock());
  });

  it("is not asked when the page is hidden", () => {
    const connect = fake.connector.guest;
    const sendSync = vi.fn();
    fake.connector.guest = (...args) => ({ ...connect(...args), sendSync });
    openRoom();
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");

    fireEvent(document, new Event("visibilitychange"));

    expect(sendSync).not.toHaveBeenCalled();
  });
});

describe("US3: connection drops", () => {
  const hostId = () => sessionStorage.getItem("leilao-v2:host-id")!;
  const occupiedText = "Esta sala já está sendo conduzida em outra aba ou aparelho.";

  function expectBlocked(guest: Screen) {
    for (const value of [5, 10, 20, 50]) {
      expect(guest.screen.getByRole("button", { name: `+ R$ ${value}` })).toBeDisabled();
    }
  }

  /** A dispute at R$ 20, and the identifier of Ana's phone. */
  function disputeWithAna() {
    const host = openHost();
    const ana = openGuest("Ana");
    const anaId = localStorage.getItem("leilao-v2:guest-id")!;
    const beto = openGuest("Beto");
    advance(400);
    host.click("Iniciar leilão");
    beto.click("+ R$ 20");
    const network = (change: "drop" | "stall" | "restore" | "resume") => {
      act(() => fake[change](anaId));
      advance();
    };
    return { host, ana, beto, network };
  }

  it("1. warns a phone without network and blocks its bids", () => {
    const { ana, network } = disputeWithAna();

    network("drop");

    expect(ana.notices()).toBe("Reconectando…");
    expectBlocked(ana);
  });

  it.each(["restore", "resume"] as const)(
    "2. shows the current situation on return (%s), without sending a touch made during the drop",
    (back) => {
      const { host, ana, beto, network } = disputeWithAna();
      network("drop");
      ana.click("+ R$ 50");
      beto.click("+ R$ 5");
      advance(5_000);

      network(back);
      advance(400);

      for (const screen of [host, ana]) expect(screen.bid()).toBe("R$ 25");
      expect(ana.clock()).toBe(host.clock());
      expect(ana.screen.getByRole("button", { name: "+ R$ 5" })).toBeEnabled();
    },
  );

  it("2. refuses a bid sent again by the SDK after a drop not noticed yet, if the auction changed", () => {
    const { host, ana, beto, network } = disputeWithAna();
    network("stall");
    ana.click("+ R$ 50");
    beto.click("+ R$ 5");
    network("drop");
    advance(5_000);

    network("resume");
    advance(400);

    for (const screen of [host, ana]) expect(screen.bid()).toBe("R$ 25");
    expectOnAll([host, ana], "Beto está na frente");
  });

  // The limit of the line above: the phone cannot take back what its SDK still has to send.
  it("2. takes a bid sent again by the SDK if nothing changed since the touch", () => {
    const { host, ana, network } = disputeWithAna();
    network("stall");
    ana.click("+ R$ 50");
    network("drop");
    advance(5_000);

    network("resume");
    advance(400);

    for (const screen of [host, ana]) expect(screen.bid()).toBe("R$ 70");
  });

  it("3. recognizes a reloaded phone as the same person, with the name filled in", () => {
    const host = openHost();
    const ana = openGuest("Ana");
    const anaId = localStorage.getItem("leilao-v2:guest-id")!;
    advance(400);
    host.click("Iniciar leilão");
    ana.click("+ R$ 10");

    act(() => ana.unmount());
    advance();
    const reloaded = mount(<GuestApp sala="AB3K" connector={fake.connector} />);
    expect(reloaded.screen.getByRole("textbox", { name: "Seu nome" })).toHaveValue("Ana");
    reloaded.click("Entrar no leilão");
    advance(400);

    expect(localStorage.getItem("leilao-v2:guest-id")).toBe(anaId);
    expect(reloaded.notices()).toContain("Você está na frente!");
    expect(host.screen.getByText("1 convidado")).toBeInTheDocument();
  });

  it("4. tells the phones that the host left, without bids", () => {
    const { host, ana, beto } = openRoom();
    host.click("Iniciar leilão");

    act(() => host.unmount());
    advance();

    for (const guest of [ana, beto]) {
      expect(guest.notices()).toBe("Aguardando o anfitrião…");
      expectBlocked(guest);
    }
  });

  it("4. pauses while the host has no network, and goes on only by its action", () => {
    const { host, ana, beto, all } = openRoom();
    host.click("Iniciar leilão");
    advance(20_000);

    act(() => fake.drop(hostId()));
    advance(30_000);

    for (const guest of [ana, beto]) {
      expect(guest.notices()).toBe("Aguardando o anfitrião…");
      expectBlocked(guest);
    }

    act(() => fake.restore(hostId()));
    advance(400);

    expectOnAll(all, "Pausado");
    for (const screen of all) expect(screen.clock()).toBe("00:40");

    host.click("Continuar");
    expectOnAll(all, "Tempo restante");
  });

  it("counts a repeated bid once", () => {
    const { host, ana, all } = openRoom();
    host.click("Iniciar leilão");
    fake.setCopies(3);

    ana.click("+ R$ 10");

    for (const screen of all) expect(screen.bid()).toBe("R$ 10");
  });

  it("shows no auction in a room without host", () => {
    const ana = openGuest("Ana");
    advance(5_000);

    expect(ana.notices()).toBe("Aguardando o anfitrião…");
    expect(ana.screen.queryByRole("timer")).not.toBeInTheDocument();
    expect(ana.screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("keeps the phones with the first host when a second one opens the room", () => {
    const room = openRoom();
    startAtTwenty(room);

    const second = openHost();
    advance(1_000);
    room.beto.click("+ R$ 5");

    expect(second.screen.getByText(occupiedText)).toBeInTheDocument();
    for (const screen of room.all) expect(screen.bid()).toBe("R$ 25");
  });

  it("corrects the phones after the first host, back, sends again what it had published", () => {
    const room = openRoom();
    startAtTwenty(room);
    const firstId = hostId();
    // Suspended: its countdown ends before it notices the drop.
    act(() => fake.stall(firstId));
    advance(61_000);
    act(() => fake.drop(firstId));
    advance();
    const second = openHost();
    second.click("Iniciar leilão");
    room.ana.click("+ R$ 10");

    act(() => fake.restore(firstId));
    advance(1_000);

    expect(room.host.screen.getByText(occupiedText)).toBeInTheDocument();
    expectOnAll([second, room.ana, room.beto], "Tempo restante");
    for (const screen of [second, room.ana, room.beto]) expect(screen.bid()).toBe("R$ 10");
    room.beto.click("+ R$ 5");
    for (const screen of [second, room.ana, room.beto]) expect(screen.bid()).toBe("R$ 15");
  });

  it("keeps the phones with the host who took the room while the first one was away", () => {
    const room = openRoom();
    startAtTwenty(room);
    const firstId = hostId();
    act(() => fake.drop(firstId));
    advance();
    const second = openHost();
    second.click("Iniciar leilão");
    room.ana.click("+ R$ 10");

    act(() => fake.restore(firstId));
    advance(1_000);
    room.beto.click("+ R$ 5");

    expect(room.host.screen.getByText(occupiedText)).toBeInTheDocument();
    for (const screen of [second, room.ana, room.beto]) expect(screen.bid()).toBe("R$ 15");
  });
});

describe("US4: values and time of the host", () => {
  function addFifteen(screen: Screen) {
    fireEvent.change(screen.screen.getByRole("textbox", { name: "Novo valor (R$)" }), { target: { value: "15" } });
    screen.click("Adicionar valor");
  }

  it("1. shows the new button on the phones, which can bid with it", () => {
    const { host, ana, beto, all } = openRoom();

    host.click("Configurações");
    addFifteen(host);
    for (const guest of [ana, beto]) {
      expect(guest.screen.getByRole("button", { name: "+ R$ 15" })).toBeDisabled();
    }
    host.click("Voltar ao leilão");
    host.click("Iniciar leilão");
    ana.click("+ R$ 15");

    for (const screen of all) expect(screen.bid()).toBe("R$ 15");
  });

  it("2. keeps the settings of v1 and of v2 apart", () => {
    const ofV1 = JSON.stringify({ bidValues: [100], totalSeconds: 30 });
    localStorage.setItem("leilao-de-natal:settings", ofV1);
    const host = openHost();

    expect(host.clock()).toBe("01:00");
    host.click("Configurações");
    addFifteen(host);
    const v1 = mount(<AuctionApp />);

    expect(localStorage.getItem("leilao-de-natal:settings")).toBe(ofV1);
    expect(v1.clock()).toBe("00:30");
    expect(v1.screen.queryByRole("button", { name: "+ R$ 15" })).not.toBeInTheDocument();
    v1.click("Configurações");
    fireEvent.change(v1.screen.getByRole("textbox", { name: "Novo valor (R$)" }), { target: { value: "7" } });
    v1.click("Adicionar valor");

    expect(JSON.parse(localStorage.getItem("leilao-v2:settings")!).bidValues).toEqual([5, 10, 15, 20, 50]);
  });
});
