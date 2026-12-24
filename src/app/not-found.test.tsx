import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import NotFound, { metadata } from "./not-found";

describe("not found page", () => {
  it("says in Portuguese that the page does not exist", () => {
    render(<NotFound />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Página não encontrada");
    expect(metadata.title).toBe("Página não encontrada");
  });

  it("links to the auction", () => {
    render(<NotFound />);

    expect(screen.getByRole("link", { name: "Ir para o leilão" })).toHaveAttribute("href", "/");
  });
});
