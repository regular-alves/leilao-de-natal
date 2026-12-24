/** Without I, L, O, 0 and 1, which are easily mistaken for one another. */
export const ROOM_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

const LENGTH = 4;
const CODE = new RegExp(`^[${ROOM_CODE_ALPHABET}]{${LENGTH}}$`);

export function generateRoomCode(): string {
  const numbers = crypto.getRandomValues(new Uint32Array(LENGTH));
  return Array.from(numbers, (number) => ROOM_CODE_ALPHABET[number % ROOM_CODE_ALPHABET.length]).join("");
}

/** Returns the code in upper case, or null if the text is not a room code. */
export function parseRoomCode(text: string): string | null {
  const code = text.toUpperCase();
  return CODE.test(code) ? code : null;
}
