// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const SECRET = "fake-secret-used-only-in-tests";
const KEY = `fakeApp.fakeKey:${SECRET}`;

const INVALID_CLIENT = { error: "Informe um clientId válido." };
const BAD_KEY = { error: "ABLY_API_KEY não está configurada corretamente no servidor." };

async function get(query: string) {
  const response = await GET(new Request(`http://localhost/api/v2/ably-token${query}`));
  const text = await response.text();
  return { response, text, body: JSON.parse(text) };
}

beforeEach(() => {
  vi.stubEnv("ABLY_API_KEY", KEY);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("GET /api/v2/ably-token", () => {
  it.each(["guest-6f1c2a9e-1b7d-4c55-9d0a-3f2b1c4d5e6f", "host_1", "a", "Z".repeat(64)])(
    "answers the token request of %s, not to be cached",
    async (clientId) => {
      const { response, body } = await get(`?clientId=${clientId}`);

      expect(response.status).toBe(200);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      expect(body).toMatchObject({ keyName: "fakeApp.fakeKey", clientId });
      expect(body.mac).toEqual(expect.any(String));
      expect(body.nonce).toEqual(expect.any(String));
      expect(body.timestamp).toEqual(expect.any(Number));
    },
  );

  it("allows only publish, subscribe and presence on the channels of the auction", async () => {
    const { body } = await get("?clientId=guest-1");

    // The SDK sorts the operations.
    expect(JSON.parse(body.capability)).toEqual({ "leilao:*": ["presence", "publish", "subscribe"] });
  });

  it("never answers the secret", async () => {
    const { text, response } = await get("?clientId=guest-1");

    expect(text).not.toContain(SECRET);
    expect(JSON.stringify([...response.headers])).not.toContain(SECRET);
  });

  it.each([
    "",
    "?clientId=",
    "?clientId=*",
    "?clientId=guest*",
    `?clientId=${"a".repeat(65)}`,
    "?clientId=a%20b",
    "?clientId=a%0A",
    "?clientId=jos%C3%A9",
    "?clientId=a.b",
  ])("refuses the query %j", async (query) => {
    const { response, body } = await get(query);

    expect(response.status).toBe(400);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(body).toEqual(INVALID_CLIENT);
  });

  it.each([
    undefined,
    "",
    SECRET,
    `fakeApp:${SECRET}`,
    `fakeApp.fakeKey.${SECRET}`,
    `.fakeKey:${SECRET}`,
    "fakeApp.fakeKey:",
    `fakeApp.fakeKey:${SECRET}:x`,
    `${KEY} `,
  ])("fails without revealing anything when the key is %j", async (key) => {
    vi.stubEnv("ABLY_API_KEY", key);
    const log = [vi.spyOn(console, "log"), vi.spyOn(console, "warn"), vi.spyOn(console, "error")];

    const { response, body, text } = await get("?clientId=guest-1");

    expect(response.status).toBe(500);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(body).toEqual(BAD_KEY);
    expect(text).not.toContain(SECRET);
    for (const spy of log) expect(spy).not.toHaveBeenCalled();
  });
});
