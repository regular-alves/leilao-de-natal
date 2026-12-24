import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Page from "../../app/v2/page";
import { parseRoomCode } from "../rules/roomCode";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

beforeEach(() => push.mockReset());

describe("/v2", () => {
  it("explains the version and offers to create an auction", () => {
    render(<Page />);

    expect(screen.getByRole("heading", { name: "Leilão de Natal" })).toBeInTheDocument();
    expect(screen.getByText("Os convidados dão lances pelo celular.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Criar leilão" })).toBeEnabled();
  });

  it("takes the host to a new room", () => {
    render(<Page />);

    fireEvent.click(screen.getByRole("button", { name: "Criar leilão" }));

    expect(push).toHaveBeenCalledTimes(1);
    const [address] = push.mock.calls[0];
    const code = address.replace("/v2/host/", "");
    expect(address).toBe(`/v2/host/${code}`);
    expect(parseRoomCode(code)).toBe(code);
  });
});
