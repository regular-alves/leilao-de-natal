import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuctionApp } from "./AuctionApp";

beforeEach(() => {
  vi.useFakeTimers();
});

const KEY = "leilao-de-natal:settings";

function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

function openSettings() {
  render(<AuctionApp />);
  click("Configurações");
}

const saved = () => JSON.parse(localStorage.getItem(KEY) ?? "null");
const newValue = () => screen.getByRole("textbox", { name: "Novo valor (R$)" });
const listedValues = () =>
  within(screen.getByRole("list", { name: "Valores de lance" }))
    .getAllByRole("listitem")
    .map((item) => item.textContent);
const bidButtons = () =>
  within(screen.getByRole("group", { name: "Aumentar o lance" }))
    .getAllByRole("button")
    .map((button) => button.textContent);

function type(field: HTMLElement, text: string) {
  fireEvent.change(field, { target: { value: text } });
}

function add(text: string) {
  type(newValue(), text);
  click("Adicionar valor");
}

/** Enter in a text field of a form submits it in the browser; jsdom needs the submit event. */
function pressEnterToSubmit(field: HTMLElement) {
  fireEvent.submit(field.closest("form")!);
}

describe("US3 - bid values", () => {
  it("lists the values, each with a button to remove it", () => {
    openSettings();

    expect(listedValues()).toEqual(["R$ 5", "R$ 10", "R$ 20", "R$ 50"]);
    for (const value of listedValues()) {
      expect(screen.getByRole("button", { name: `Remover ${value}` })).toBeEnabled();
    }
    expect(newValue()).toHaveAttribute("inputmode", "numeric");
    expect(screen.queryByText("Mantenha pelo menos um valor.")).not.toBeInTheDocument();
  });

  it("2. adds a value in order, to the list and to the auction buttons", () => {
    openSettings();

    add("15");

    expect(listedValues()).toEqual(["R$ 5", "R$ 10", "R$ 15", "R$ 20", "R$ 50"]);
    expect(newValue()).toHaveValue("");
    click("Voltar ao leilão");
    expect(bidButtons()).toEqual(["+ R$ 5", "+ R$ 10", "+ R$ 15", "+ R$ 20", "+ R$ 50"]);
  });

  it("adds with Enter in the field", () => {
    openSettings();
    type(newValue(), "1250");

    pressEnterToSubmit(newValue());

    expect(listedValues()).toContain("R$ 1.250");
    expect(newValue()).toHaveValue("");
  });

  it.each([
    ["0", "O valor precisa ser maior que zero."],
    ["-1", "Digite um número inteiro, só com algarismos."],
    ["1,5", "Digite um número inteiro, só com algarismos."],
    ["", "Digite um número inteiro, só com algarismos."],
    ["1000000000", "O valor máximo é R$ 999.999.999."],
    ["10", "Esse valor já está na lista."],
  ])("3. refuses %j with an explanation", (text, message) => {
    openSettings();

    add(text);

    expect(screen.getByText(message)).toHaveAttribute("role", "alert");
    expect(listedValues()).toEqual(["R$ 5", "R$ 10", "R$ 20", "R$ 50"]);
    expect(newValue()).toHaveValue(text);
  });

  it("ties the field to its message and marks the refused value", () => {
    openSettings();
    expect(newValue()).not.toHaveAttribute("aria-invalid", "true");

    add("0");

    expect(newValue()).toHaveAttribute("aria-invalid", "true");
    expect(newValue()).toHaveAccessibleDescription("O valor precisa ser maior que zero.");

    add("15");

    expect(newValue()).not.toHaveAttribute("aria-invalid", "true");
    expect(newValue()).toHaveAccessibleDescription("");
  });

  it("removes the message on the next valid value", () => {
    openSettings();
    add("0");

    add("15");

    expect(screen.queryByText("O valor precisa ser maior que zero.")).not.toBeInTheDocument();
  });

  it("removes a value, moving the focus to the new value field", () => {
    openSettings();
    add("10");

    click("Remover R$ 10");

    expect(listedValues()).toEqual(["R$ 5", "R$ 20", "R$ 50"]);
    expect(newValue()).toHaveFocus();
    expect(screen.queryByText("Esse valor já está na lista.")).not.toBeInTheDocument();
  });

  it("4. keeps the last value and says why", () => {
    openSettings();
    click("Remover R$ 5");
    click("Remover R$ 10");
    click("Remover R$ 20");

    const remove = screen.getByRole("button", { name: "Remover R$ 50" });

    expect(remove).toBeDisabled();
    expect(remove).toHaveAccessibleDescription("Mantenha pelo menos um valor.");
    expect(screen.getByText("Mantenha pelo menos um valor.")).toBeVisible();
    click("Remover R$ 50");
    expect(listedValues()).toEqual(["R$ 50"]);
  });

  it("undoes a bid whose value was removed", () => {
    render(<AuctionApp />);
    click("+ R$ 20");
    click("Configurações");
    click("Remover R$ 20");
    click("Voltar ao leilão");

    click("Desfazer");

    expect(screen.getByTestId("current-bid").textContent).toBe("R$ 0");
  });
});

describe("US3 - saving the settings", () => {
  it("writes nothing while nothing changes", () => {
    openSettings();
    add("0");

    expect(saved()).toBeNull();
  });

  it("saves every change", () => {
    openSettings();

    add("15");
    expect(saved()).toEqual({ bidValues: [5, 10, 15, 20, 50], totalSeconds: 60 });

    click("Remover R$ 5");
    expect(saved()).toEqual({ bidValues: [10, 15, 20, 50], totalSeconds: 60 });
  });

  it("7. keeps the bid values after a reload", () => {
    const first = render(<AuctionApp />);
    click("Configurações");
    add("15");
    first.unmount();

    render(<AuctionApp />);

    expect(bidButtons()).toEqual(["+ R$ 5", "+ R$ 10", "+ R$ 15", "+ R$ 20", "+ R$ 50"]);
  });

  it("keeps working when the browser refuses to save", () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    openSettings();

    add("15");
    click("Voltar ao leilão");

    expect(bidButtons()).toContain("+ R$ 15");
    expect(setItem).toHaveBeenCalled();
    setItem.mockRestore();
  });
});

const minutes = () => screen.getByRole("textbox", { name: "Minutos" });
const seconds = () => screen.getByRole("textbox", { name: "Segundos" });
const clock = () => screen.getByRole("timer");
const currentBid = () => screen.getByTestId("current-bid").textContent;
const INVALID_TIME = "Informe um tempo de 1 segundo a 99 minutos e 59 segundos.";

/** Moves the focus like Tab or a click would, firing blur with its destination. */
function focus(element: HTMLElement) {
  act(() => element.focus());
}

const leavePair = () => focus(newValue());

function setTime(min: string, sec: string) {
  focus(minutes());
  type(minutes(), min);
  focus(seconds());
  type(seconds(), sec);
  leavePair();
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

function bidOnPanetone() {
  render(<AuctionApp />);
  type(screen.getByRole("textbox", { name: "Item em leilão" }), "Panetone");
  click("+ R$ 10");
  click("+ R$ 20");
}

function expectItemAndBid() {
  expect(screen.getByRole("textbox", { name: "Item em leilão" })).toHaveValue("Panetone");
  expect(currentBid()).toBe("R$ 30");
}

describe("US3 - total time", () => {
  it("shows the saved time in minutes and seconds", () => {
    localStorage.setItem(KEY, JSON.stringify({ bidValues: [5], totalSeconds: 150 }));

    openSettings();

    expect(minutes()).toHaveValue("2");
    expect(seconds()).toHaveValue("30");
    expect(minutes()).toHaveAttribute("inputmode", "numeric");
    expect(seconds()).toHaveAttribute("inputmode", "numeric");
    expect(screen.getByText("Mudar o tempo reinicia a contagem.")).toBeInTheDocument();
  });

  it("5. stops at the new time, keeping the item and the bid", () => {
    bidOnPanetone();
    advance(10_000);
    click("Configurações");

    setTime("2", "30");
    click("Voltar ao leilão");

    expectItemAndBid();
    expect(clock()).toHaveTextContent("02:30");
    expect(screen.getByText("Pronto para começar")).toBeInTheDocument();
    advance(5_000);
    expect(clock()).toHaveTextContent("02:30");
    expect(screen.getByRole("button", { name: "Desfazer" })).toBeEnabled();
  });

  it("does not apply while moving from one field of the pair to the other", () => {
    openSettings();

    focus(minutes());
    type(minutes(), "0");
    focus(seconds());

    expect(saved()).toBeNull();
    expect(screen.queryByText(INVALID_TIME)).not.toBeInTheDocument();
    expect(minutes()).toHaveValue("0");

    type(seconds(), "30");
    focus(minutes());
    expect(saved()).toBeNull();

    leavePair();
    expect(saved()).toEqual({ bidValues: [5, 10, 20, 50], totalSeconds: 30 });
  });

  it("applies with Enter", () => {
    openSettings();
    focus(seconds());
    type(seconds(), "15");

    fireEvent.keyDown(seconds(), { key: "Enter" });

    expect(saved()).toEqual({ bidValues: [5, 10, 20, 50], totalSeconds: 75 });
  });

  it("shows the applied time in its usual form", () => {
    openSettings();

    setTime("002", "05");

    expect(minutes()).toHaveValue("2");
    expect(seconds()).toHaveValue("5");
  });

  it.each([
    ["0", "0"],
    ["100", "0"],
    ["1", "60"],
    ["", "30"],
    ["1,5", "0"],
    ["1", "-1"],
  ])("6. goes back to the last valid time after %j:%j", (min, sec) => {
    openSettings();
    setTime("2", "30");

    setTime(min, sec);

    expect(screen.getByText(INVALID_TIME)).toHaveAttribute("role", "alert");
    expect(minutes()).toHaveValue("2");
    expect(seconds()).toHaveValue("30");
    expect(saved()?.totalSeconds).toBe(150);
  });

  it("ties both time fields to the message", () => {
    openSettings();

    setTime("0", "0");

    expect(minutes()).toHaveAccessibleDescription(INVALID_TIME);
    expect(seconds()).toHaveAccessibleDescription(INVALID_TIME);
  });

  it("keeps the message until the next valid time", () => {
    openSettings();
    setTime("0", "0");

    focus(minutes());
    leavePair();
    expect(screen.getByText(INVALID_TIME)).toBeInTheDocument();

    setTime("1", "30");
    expect(screen.queryByText(INVALID_TIME)).not.toBeInTheDocument();
  });

  /** A mouse or touch press: the focus leaves the pair before the click arrives. */
  function press(name: string) {
    const button = screen.getByRole("button", { name });
    fireEvent.pointerDown(button);
    focus(button);
    fireEvent.click(button, { detail: 1 });
  }

  const settingsTitle = () => screen.queryByRole("heading", { name: "Configurações" });

  function typeTime(min: string, sec: string) {
    focus(minutes());
    type(minutes(), min);
    focus(seconds());
    type(seconds(), sec);
  }

  it("6. stays on the settings when the press that leaves the screen refuses the time", () => {
    openSettings();
    typeTime("1", "90");

    press("Voltar ao leilão");

    expect(settingsTitle()).toBeInTheDocument();
    expect(screen.getByText(INVALID_TIME)).toBeInTheDocument();
    expect(seconds()).toHaveValue("0");

    press("Voltar ao leilão");

    expect(settingsTitle()).not.toBeInTheDocument();
    expect(clock()).toHaveTextContent("01:00");
  });

  it("leaves on the first press when the time is valid", () => {
    openSettings();
    typeTime("1", "30");

    press("Voltar ao leilão");

    expect(settingsTitle()).not.toBeInTheDocument();
    expect(clock()).toHaveTextContent("01:30");
  });

  it("leaves on the first press when the message was already shown", () => {
    openSettings();
    setTime("1", "90");

    press("Voltar ao leilão");

    expect(settingsTitle()).not.toBeInTheDocument();
  });

  it("leaves by keyboard when the message was shown on the way to the button", () => {
    openSettings();
    typeTime("1", "90");
    focus(screen.getByRole("button", { name: "Voltar ao leilão" }));
    expect(screen.getByText(INVALID_TIME)).toBeInTheDocument();

    // A click made by Enter or Space has no pointer press and no click count.
    click("Voltar ao leilão");

    expect(settingsTitle()).not.toBeInTheDocument();
  });

  it("does not let a click on the other label take the focus out of the pair", () => {
    openSettings();

    // A prevented mouse down leaves the focus where it is; the click still focuses the field.
    expect(fireEvent.mouseDown(screen.getByText("Segundos"))).toBe(false);
    expect(fireEvent.mouseDown(seconds())).toBe(true);
  });

  it("keeps the auction paused when the time does not change", () => {
    bidOnPanetone();
    advance(20_000);
    click("Configurações");

    setTime("1", "0");
    click("Voltar ao leilão");

    expect(screen.getByText("Pausado")).toBeInTheDocument();
    expect(clock()).toHaveTextContent("00:40");
  });

  it("8. saves the new time without reopening an ended auction", () => {
    bidOnPanetone();
    advance(60_000);
    click("Configurações");
    expect(screen.getByText("O novo tempo vale depois de resetar o leilão.")).toBeInTheDocument();
    expect(screen.queryByText("Mudar o tempo reinicia a contagem.")).not.toBeInTheDocument();

    setTime("2", "30");
    click("Voltar ao leilão");

    expect(screen.getByText("Arrematado!")).toBeInTheDocument();
    expectItemAndBid();
    expect(clock()).toHaveTextContent("00:00");
    for (const value of ["+ R$ 5", "+ R$ 10", "+ R$ 20", "+ R$ 50"]) {
      expect(screen.getByRole("button", { name: value })).toBeDisabled();
    }

    click("Resetar leilão");

    expect(clock()).toHaveTextContent("02:30");
    expect(screen.getByText("Pronto para começar")).toBeInTheDocument();
  });

  it("7. keeps the time after a reload", () => {
    const first = render(<AuctionApp />);
    click("Configurações");
    setTime("2", "30");
    first.unmount();

    render(<AuctionApp />);

    expect(clock()).toHaveTextContent("02:30");
  });
});
