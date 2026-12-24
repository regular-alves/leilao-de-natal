import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuctionApp } from "./AuctionApp";

beforeEach(() => {
  vi.useFakeTimers();
});

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

const clock = () => screen.getByRole("timer");
const bid = () => screen.getByTestId("current-bid");
const bar = () => screen.getByTestId("time-bar");
const bidButtons = () =>
  within(screen.getByRole("group", { name: "Aumentar o lance" })).getAllByRole("button");

describe("US1 - running the auction of one item", () => {
  it("1. opens with an empty item, no bid and the full time stopped", () => {
    render(<AuctionApp />);

    const input = screen.getByRole("textbox", { name: "Item em leilão" });
    expect(input).toHaveValue("");
    expect(input).toHaveAttribute("placeholder", "Ex.: Cesta de Natal");
    expect(screen.getByText("Informe o nome do item acima")).toBeInTheDocument();
    expect(screen.getByText("Lance atual")).toBeInTheDocument();
    expect(bid().textContent).toBe("R$ 0");
    expect(bidButtons().map((button) => button.textContent)).toEqual([
      "+ R$ 5",
      "+ R$ 10",
      "+ R$ 20",
      "+ R$ 50",
    ]);
    expect(screen.getByText("Pronto para começar")).toBeInTheDocument();
    expect(clock()).toHaveTextContent("01:00");
    expect(bar()).toHaveStyle({ width: "100%" });

    advance(5_000);
    expect(clock()).toHaveTextContent("01:00");
  });

  it("2. starts the countdown and offers to pause it", () => {
    render(<AuctionApp />);
    click("Iniciar leilão");

    expect(screen.getByRole("button", { name: "Pausar" })).toBeEnabled();
    expect(screen.getByText("Tempo restante")).toBeInTheDocument();
    advance(15_000);
    expect(clock()).toHaveTextContent("00:45");
    expect(bar()).toHaveStyle({ width: "75%" });
  });

  it("3. adds a bid and restarts the running countdown", () => {
    render(<AuctionApp />);
    click("+ R$ 20");
    advance(45_000);
    expect(clock()).toHaveTextContent("00:15");

    click("+ R$ 10");

    expect(bid().textContent).toBe("R$ 30");
    expect(clock()).toHaveTextContent("01:00");
    advance(1_000);
    expect(clock()).toHaveTextContent("00:59");
  });

  it("4. resumes from the paused time", () => {
    render(<AuctionApp />);
    click("Iniciar leilão");
    advance(20_000);
    click("Pausar");
    expect(screen.getByText("Pausado")).toBeInTheDocument();
    advance(30_000);
    expect(clock()).toHaveTextContent("00:40");

    click("Continuar");

    expect(clock()).toHaveTextContent("00:40");
    advance(1_000);
    expect(clock()).toHaveTextContent("00:39");
  });

  it("5. runs from the full time after a bid on a stopped auction", () => {
    render(<AuctionApp />);
    click("+ R$ 5");

    expect(bid().textContent).toBe("R$ 5");
    expect(screen.getByRole("button", { name: "Pausar" })).toBeInTheDocument();
    advance(1_000);
    expect(clock()).toHaveTextContent("00:59");
  });

  it("5. runs from the full time after a bid on a paused auction", () => {
    render(<AuctionApp />);
    click("Iniciar leilão");
    advance(20_000);
    click("Pausar");

    click("+ R$ 50");

    expect(bid().textContent).toBe("R$ 50");
    expect(clock()).toHaveTextContent("01:00");
    advance(1_000);
    expect(clock()).toHaveTextContent("00:59");
  });

  it("6. announces the sale and disables the controls when the time is up", () => {
    render(<AuctionApp />);
    click("+ R$ 20");
    click("+ R$ 10");

    advance(60_000);

    expect(screen.getByText("Arrematado!")).toBeInTheDocument();
    expect(screen.getByText("Leilão encerrado")).toBeInTheDocument();
    expect(bid().textContent).toBe("R$ 30");
    expect(clock()).toHaveTextContent("00:00");
    for (const button of bidButtons()) expect(button).toBeDisabled();
    expect(screen.getByRole("button", { name: "Iniciar leilão" })).toBeDisabled();
  });

  it("7. ends without bids and accepts none", () => {
    render(<AuctionApp />);
    click("Iniciar leilão");

    advance(60_000);

    expect(screen.getByText("Encerrado sem lances")).toBeInTheDocument();
    click("+ R$ 5");
    expect(bid().textContent).toBe("R$ 0");
  });
});

describe("auction screen", () => {
  it("shows the item name under the bid", () => {
    render(<AuctionApp />);
    fireEvent.change(screen.getByRole("textbox", { name: "Item em leilão" }), {
      target: { value: "Panetone" },
    });

    expect(screen.getByText("Panetone")).toBeInTheDocument();
    expect(screen.queryByText("Informe o nome do item acima")).not.toBeInTheDocument();
  });

  it("announces changes of the bid and of its label", () => {
    render(<AuctionApp />);

    expect(bid()).toHaveAttribute("aria-live", "polite");
    expect(screen.getByText("Lance atual")).toHaveAttribute("aria-live", "polite");
  });

  it("marks the clock in the last 10 seconds", () => {
    render(<AuctionApp />);
    click("Iniciar leilão");
    advance(49_900);
    expect(clock()).not.toHaveAttribute("data-alert");

    advance(100);

    expect(clock()).toHaveAttribute("data-alert", "true");
  });

  it("refuses a bid after the time is up, before the screen is updated", () => {
    render(<AuctionApp />);
    click("+ R$ 20");
    vi.setSystemTime(Date.now() + 60_000);

    click("+ R$ 5");

    expect(bid().textContent).toBe("R$ 20");
    expect(screen.getByText("Arrematado!")).toBeInTheDocument();
  });

  it("catches up as soon as the tab is visible again", () => {
    render(<AuctionApp />);
    click("Iniciar leilão");
    vi.setSystemTime(Date.now() + 120_000);

    fireEvent(document, new Event("visibilitychange"));

    expect(screen.getByText("Encerrado sem lances")).toBeInTheDocument();
  });

  it("only keeps an interval while the countdown is running", () => {
    render(<AuctionApp />);
    expect(vi.getTimerCount()).toBe(0);
    click("Iniciar leilão");
    expect(vi.getTimerCount()).toBe(1);
    click("Pausar");
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("US2 - fixing a bid and moving on to the next item", () => {
  const button = (name: string) => screen.getByRole("button", { name });
  const itemInput = () => screen.getByRole("textbox", { name: "Item em leilão" });

  it("1. undoes the bids one at a time, down to none", () => {
    render(<AuctionApp />);
    expect(button("Desfazer")).toBeDisabled();
    click("+ R$ 10");
    click("+ R$ 50");
    expect(bid().textContent).toBe("R$ 60");

    click("Desfazer");
    expect(bid().textContent).toBe("R$ 10");
    click("Desfazer");

    expect(bid().textContent).toBe("R$ 0");
    expect(button("Desfazer")).toBeDisabled();
  });

  it("2. keeps the running countdown when a bid is undone", () => {
    render(<AuctionApp />);
    click("+ R$ 10");
    advance(25_000);
    expect(clock()).toHaveTextContent("00:35");

    click("Desfazer");

    expect(bid().textContent).toBe("R$ 0");
    expect(clock()).toHaveTextContent("00:35");
    expect(button("Pausar")).toBeInTheDocument();
    advance(1_000);
    expect(clock()).toHaveTextContent("00:34");
  });

  it("3. stays paused at the same time when a bid is undone", () => {
    render(<AuctionApp />);
    click("+ R$ 10");
    advance(20_000);
    click("Pausar");

    click("Desfazer");

    expect(bid().textContent).toBe("R$ 0");
    expect(screen.getByText("Pausado")).toBeInTheDocument();
    advance(5_000);
    expect(clock()).toHaveTextContent("00:40");
  });

  it("4. cannot undo after the end", () => {
    render(<AuctionApp />);
    click("+ R$ 10");

    advance(60_000);

    expect(button("Desfazer")).toBeDisabled();
    expect(bid().textContent).toBe("R$ 10");
  });

  it.each<[string, () => void]>([
    ["running", () => advance(10_000)],
    ["paused", () => click("Pausar")],
    ["ended", () => advance(60_000)],
  ])("5. resets a %s auction for the next item", (_, reach) => {
    render(<AuctionApp />);
    fireEvent.change(itemInput(), { target: { value: "Panetone" } });
    click("+ R$ 20");
    reach();
    expect(button("Resetar leilão")).toBeEnabled();

    click("Resetar leilão");

    expect(itemInput()).toHaveValue("");
    expect(bid().textContent).toBe("R$ 0");
    expect(screen.getByText("Lance atual")).toBeInTheDocument();
    expect(screen.getByText("Pronto para começar")).toBeInTheDocument();
    expect(clock()).toHaveTextContent("01:00");
    expect(button("Iniciar leilão")).toBeEnabled();
    expect(bidButtons().map((b) => b.textContent)).toEqual([
      "+ R$ 5",
      "+ R$ 10",
      "+ R$ 20",
      "+ R$ 50",
    ]);
    advance(5_000);
    expect(clock()).toHaveTextContent("01:00");
  });

  it("offers to reset even before anything happens", () => {
    render(<AuctionApp />);

    expect(button("Resetar leilão")).toBeEnabled();
  });

  it("places undo between the main button and reset", () => {
    render(<AuctionApp />);
    const names = screen.getAllByRole("button").map((b) => b.textContent);

    expect(names.slice(-3)).toEqual(["Iniciar leilão", "Desfazer", "Resetar leilão"]);
  });

  it("warns below reset that it erases the item and the bid", () => {
    render(<AuctionApp />);

    const note = screen.getByText("Apaga o item e o lance atual.");

    expect(button("Resetar leilão")).toHaveAccessibleDescription("Apaga o item e o lance atual.");
    expect(button("Resetar leilão").compareDocumentPosition(note)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(note).toBeVisible();
  });
});

describe("US3 - moving between the screens", () => {
  const title = (name: string) => screen.getByRole("heading", { name });
  const itemInput = () => screen.getByRole("textbox", { name: "Item em leilão" });

  it("1. keeps the item, the bid and the time, paused until the operator acts", () => {
    render(<AuctionApp />);
    fireEvent.change(itemInput(), { target: { value: "Panetone" } });
    click("+ R$ 10");
    click("+ R$ 20");
    advance(35_000);
    expect(clock()).toHaveTextContent("00:25");

    click("Configurações");
    expect(screen.queryByRole("timer")).not.toBeInTheDocument();
    advance(100_000);
    // No interval is left: the countdown does not tick on the settings screen.
    expect(vi.getTimerCount()).toBe(0);
    click("Voltar ao leilão");

    expect(itemInput()).toHaveValue("Panetone");
    expect(bid().textContent).toBe("R$ 30");
    expect(screen.getByText("Pausado")).toBeInTheDocument();
    advance(5_000);
    expect(clock()).toHaveTextContent("00:25");

    click("Continuar");
    advance(1_000);
    expect(clock()).toHaveTextContent("00:24");
  });

  it("moves the focus to the title of the opened screen", () => {
    render(<AuctionApp />);
    expect(document.body).toHaveFocus();

    click("Configurações");
    expect(title("Configurações")).toHaveFocus();

    click("Voltar ao leilão");
    expect(title("Leilão de Natal")).toHaveFocus();
  });

  it.each<[string, () => void, string]>([
    ["not started", () => {}, "Pronto para começar"],
    [
      "ended",
      () => {
        click("Iniciar leilão");
        advance(60_000);
      },
      "Leilão encerrado",
    ],
  ])("does not change an auction that is %s", (_, reach, label) => {
    render(<AuctionApp />);
    reach();

    click("Configurações");
    click("Voltar ao leilão");

    expect(screen.getByText(label)).toBeInTheDocument();
  });
});

describe("saved settings", () => {
  const save = (settings: object) =>
    localStorage.setItem("leilao-de-natal:settings", JSON.stringify(settings));

  it("opens with the saved bid values and time", () => {
    save({ bidValues: [1, 100], totalSeconds: 150 });

    render(<AuctionApp />);

    expect(bidButtons().map((button) => button.textContent)).toEqual(["+ R$ 1", "+ R$ 100"]);
    expect(clock()).toHaveTextContent("02:30");
  });

  it("keeps the settings, but not the auction, when mounted again", () => {
    save({ bidValues: [1, 100], totalSeconds: 150 });
    const first = render(<AuctionApp />);
    click("+ R$ 100");
    first.unmount();

    render(<AuctionApp />);

    expect(bid().textContent).toBe("R$ 0");
    expect(clock()).toHaveTextContent("02:30");
    expect(bidButtons()).toHaveLength(2);
  });

  it("renders only the header before the browser takes over the page", () => {
    const html = renderToString(<AuctionApp />);

    expect(html).toContain("Leilão de Natal");
    expect(html).not.toContain("<button");
    expect(html).not.toContain("<main");
  });
});

describe("US4 - not losing the auction by accident", () => {
  // True when the page asks the browser to confirm before reloading or closing.
  const asksToLeave = () => !fireEvent(window, new Event("beforeunload", { cancelable: true }));

  it("1. asks for confirmation with a bid", () => {
    render(<AuctionApp />);
    click("+ R$ 5");

    expect(asksToLeave()).toBe(true);
  });

  it("1. asks for confirmation on the settings screen too", () => {
    render(<AuctionApp />);
    click("+ R$ 5");
    click("Configurações");

    expect(asksToLeave()).toBe(true);
  });

  it("2. asks for confirmation with the item sold", () => {
    render(<AuctionApp />);
    click("+ R$ 5");
    advance(60_000);
    expect(screen.getByText("Arrematado!")).toBeInTheDocument();

    expect(asksToLeave()).toBe(true);
  });

  it.each<[string, () => void]>([
    ["there was no bid", () => click("Iniciar leilão")],
    [
      "every bid was undone",
      () => {
        click("+ R$ 5");
        click("+ R$ 10");
        click("Desfazer");
        click("Desfazer");
      },
    ],
    [
      "the auction was reset",
      () => {
        click("+ R$ 5");
        click("Resetar leilão");
      },
    ],
  ])("3. does not interfere when %s", (_, reach) => {
    render(<AuctionApp />);
    reach();

    expect(asksToLeave()).toBe(false);
  });

  it("only listens to the page being left while there is a bid", () => {
    const add = vi.spyOn(window, "addEventListener");
    const remove = vi.spyOn(window, "removeEventListener");
    const calls = (spy: typeof add | typeof remove) =>
      spy.mock.calls.filter(([type]) => type === "beforeunload").length;
    render(<AuctionApp />);
    expect(calls(add)).toBe(0);

    click("+ R$ 5");
    click("+ R$ 10");
    expect(calls(add)).toBe(1);
    expect(calls(remove)).toBe(0);

    click("Resetar leilão");
    expect(calls(add)).toBe(1);
    expect(calls(remove)).toBe(1);

    add.mockRestore();
    remove.mockRestore();
  });
});
