import { act, fireEvent, render, screen, within } from "@testing-library/react";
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
    expect(bid()).toHaveTextContent("R$ 0");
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

    expect(bid()).toHaveTextContent("R$ 30");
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

    expect(bid()).toHaveTextContent("R$ 5");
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

    expect(bid()).toHaveTextContent("R$ 50");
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
    expect(bid()).toHaveTextContent("R$ 30");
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
    expect(bid()).toHaveTextContent("R$ 0");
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

    expect(bid()).toHaveTextContent("R$ 20");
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
