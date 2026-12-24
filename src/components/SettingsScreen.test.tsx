import { fireEvent, render, screen, within } from "@testing-library/react";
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
