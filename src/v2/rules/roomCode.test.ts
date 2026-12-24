import { describe, expect, it, vi } from "vitest";
import { generateRoomCode, parseRoomCode, ROOM_CODE_ALPHABET } from "./roomCode";

describe("room code", () => {
  it("uses only characters that are not mistaken for others", () => {
    expect(ROOM_CODE_ALPHABET).toBe("ABCDEFGHJKMNPQRSTUVWXYZ23456789");
  });

  it("generates four characters of the alphabet from a secure source", () => {
    const random = vi.spyOn(crypto, "getRandomValues");

    const code = generateRoomCode();

    expect(code).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}$/);
    expect(random).toHaveBeenCalled();
  });

  it.each([
    [0, "A"],
    [30, "9"],
    [31, "A"],
  ])("maps the random number %i to %s", (random, character) => {
    vi.spyOn(crypto, "getRandomValues").mockImplementation((array) => {
      (array as Uint32Array).fill(random);
      return array;
    });

    expect(generateRoomCode()).toBe(character.repeat(4));
  });

  it.each([
    ["AB3K", "AB3K"],
    ["ab3k", "AB3K"],
    ["Zz99", "ZZ99"],
  ])("reads %s as %s", (text, code) => {
    expect(parseRoomCode(text)).toBe(code);
  });

  it.each(["", "AB3", "AB3KK", "AB3I", "AB3L", "AB3O", "AB30", "AB31", "AB-K", " AB3K", "AB3K "])(
    "refuses %j",
    (text) => {
      expect(parseRoomCode(text)).toBeNull();
    },
  );
});
