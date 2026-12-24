import { act, fireEvent, render, screen } from "@testing-library/react";
import { QRCodeSVG } from "qrcode.react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeRoom, type FakeRoom } from "../room/fakeChannel";
import { HostApp } from "./HostApp";
import { RoomQrCode } from "./RoomQrCode";

const NAME = "QR code para entrar na sala AB3K";

/** The squares drawn, which differ for each content encoded. */
const modules = (container: Element) => Array.from(container.querySelectorAll("path"), (path) => path.getAttribute("d"));

/** The code of an address, drawn as the screen is expected to. */
const codeOf = (address: string) =>
  modules(
    render(<QRCodeSVG value={address} level="M" marginSize={4} fgColor="#14231e" bgColor="#ffffff" />).container,
  );

describe("QR code of the room", () => {
  const address = "http://192.168.0.10:3000/v2/sala/AB3K";
  const qrCode = () => screen.getByRole("img", { name: NAME });

  it("has an accessible name", () => {
    render(<RoomQrCode room="AB3K" address={address} large />);

    expect(qrCode()).toBeInTheDocument();
  });

  it("encodes the address, dark on white with a margin of 4 modules", () => {
    const { container } = render(<RoomQrCode room="AB3K" address={address} large />);

    expect(modules(container)).toEqual(codeOf(address));
    expect(modules(container)).not.toEqual(codeOf(`${address}X`));
    // The background first, then the squares.
    const colors = Array.from(container.querySelectorAll("path"), (path) => path.getAttribute("fill"));
    expect(colors).toEqual(["#ffffff", "#14231e"]);
  });

  it.each([
    [true, 240],
    [false, 120],
  ])("large: %s, has at least %i px of side", (large, minimum) => {
    render(<RoomQrCode room="AB3K" address={address} large={large} />);

    expect(Number(qrCode().getAttribute("width"))).toBeGreaterThanOrEqual(minimum);
    expect(qrCode().getAttribute("height")).toBe(qrCode().getAttribute("width"));
  });
});

describe("on the screen of the host", () => {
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

  const click = (name: string) => {
    fireEvent.click(screen.getByRole("button", { name }));
    advance();
  };
  const side = () => Number(screen.getByRole("img", { name: NAME }).getAttribute("width"));

  it("leads to the screen of the guest, on the origin of the page", () => {
    const { container } = open("ab3k");

    expect(modules(container)).toEqual(codeOf(`${window.location.origin}/v2/sala/AB3K`));
  });

  it("is large while stopped without bids, and small during the dispute", () => {
    open();
    const large = side();
    expect(large).toBeGreaterThanOrEqual(240);

    click("Iniciar leilão");
    const small = side();
    expect(small).toBeLessThan(large);
    expect(small).toBeGreaterThanOrEqual(120);

    click("Pausar");
    expect(side()).toBe(small);
    click("Continuar");
    advance(61_000);
    expect(side()).toBe(small);

    click("Resetar leilão");
    expect(side()).toBe(large);
  });
});
