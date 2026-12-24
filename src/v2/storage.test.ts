import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
const GUEST_ID = new RegExp(`^guest-${UUID}$`);
const HOST_ID = new RegExp(`^host-${UUID}$`);

let storage: typeof import("./storage");

/** A new copy of the module, like a reload of the page. */
async function reload() {
  vi.resetModules();
  return import("./storage");
}

/** Like a full storage: it can be read, but nothing else fits. */
function denyWriting() {
  return vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("full", "QuotaExceededError");
  });
}

function denyAccess() {
  const denied = () => {
    throw new DOMException("denied", "SecurityError");
  };
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(denied);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(denied);
}

beforeEach(async () => {
  localStorage.clear();
  sessionStorage.clear();
  storage = await reload();
});

describe.each([
  ["guest", "leilao-v2:guest-id", GUEST_ID, () => localStorage, () => storage.loadGuestId()],
  ["host", "leilao-v2:host-id", HOST_ID, () => sessionStorage, () => storage.loadHostId()],
] as const)("%s id", (role, key, format, area, load) => {
  it("is created and saved on the first time", () => {
    const id = load();

    expect(id).toMatch(format);
    expect(area().getItem(key)).toBe(id);
  });

  it("is kept after a reload", async () => {
    const id = load();

    storage = await reload();

    expect(load()).toBe(id);
  });

  it.each(["", "x", `${role}-123`, "*", "6f1c2a9e-1b7d-4c55-9d0a-3f2b1c4d5e6f"])(
    "replaces the invalid content %j",
    (content) => {
      area().setItem(key, content);

      const id = load();

      expect(id).toMatch(format);
      expect(area().getItem(key)).toBe(id);
    },
  );

  it("lasts until the reload without access to the storage", () => {
    denyAccess();

    const id = load();

    expect(id).toMatch(format);
    expect(load()).toBe(id);
  });

  it("stays the same when an invalid content cannot be replaced", () => {
    area().setItem(key, "x");
    denyWriting();

    const id = load();

    expect(load()).toBe(id);
  });

  it("is created on a page without HTTPS, where randomUUID does not exist", () => {
    vi.spyOn(crypto, "randomUUID").mockImplementation(() => {
      throw new TypeError("crypto.randomUUID is not a function");
    });

    expect(load()).toMatch(format);
  });
});

it("keeps the host id only in the tab and the guest id in the device", () => {
  storage.loadGuestId();
  storage.loadHostId();

  expect(localStorage.getItem("leilao-v2:host-id")).toBeNull();
  expect(sessionStorage.getItem("leilao-v2:guest-id")).toBeNull();
});

describe("host id of the tab", () => {
  const pageHide = () => window.dispatchEvent(new PageTransitionEvent("pagehide"));
  // A claim left open would keep watching the page during the next test.
  const claims: (() => void)[] = [];
  const claim = () => {
    const claimed = storage.claimHostId();
    claims.push(claimed.release);
    return claimed;
  };
  afterEach(() => claims.splice(0).forEach((release) => release()));

  it("is kept after a reload, which leaves the page first", async () => {
    const { id } = claim();
    expect(id).toMatch(HOST_ID);

    pageHide();
    storage = await reload();

    expect(claim().id).toBe(id);
  });

  it("is another one in a copy of the tab, made while the page is open", async () => {
    const { id } = claim();

    // The duplicated tab starts with a copy of this storage.
    storage = await reload();
    const copy = claim();

    expect(copy.id).toMatch(HOST_ID);
    expect(copy.id).not.toBe(id);
  });

  it("is kept after being released", () => {
    const first = claim();
    first.release();

    const second = claim();

    expect(second.id).toBe(first.id);
  });

  it("is in use again when the browser shows the page it kept", async () => {
    const { id } = claim();

    pageHide();
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    storage = await reload();

    expect(claim().id).not.toBe(id);
  });

  it("stops watching the page once released", () => {
    const { release } = claim();
    release();

    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));

    expect(sessionStorage.getItem("leilao-v2:host-open")).toBeNull();
  });

  it("can be released without access to the storage", () => {
    denyAccess();
    const first = claim();
    first.release();

    expect(claim().id).toBe(first.id);
  });
});

describe("guest name", () => {
  it("is empty on the first time", () => {
    expect(storage.loadGuestName()).toBe("");
  });

  it("is kept after a reload", async () => {
    storage.saveGuestName("Ana");
    expect(localStorage.getItem("leilao-v2:guest-name")).toBe("Ana");

    storage = await reload();

    expect(storage.loadGuestName()).toBe("Ana");
  });

  it.each(["", "   ", "a".repeat(21)])("ignores the invalid content %j", (content) => {
    localStorage.setItem("leilao-v2:guest-name", content);

    expect(storage.loadGuestName()).toBe("");
  });

  it("lasts until the reload without access to the storage", () => {
    denyAccess();

    storage.saveGuestName("Ana");

    expect(storage.loadGuestName()).toBe("Ana");
  });

  it("is the new one until the reload when it cannot be saved", () => {
    storage.saveGuestName("Ana");
    denyWriting();

    storage.saveGuestName("Beto");

    expect(storage.loadGuestName()).toBe("Beto");
  });

  it("comes from the storage again once it can be saved", () => {
    const full = denyWriting();
    storage.saveGuestName("Ana");
    full.mockRestore();

    storage.saveGuestName("Beto");
    // Another tab saves a newer one.
    localStorage.setItem("leilao-v2:guest-name", "Caio");

    expect(storage.loadGuestName()).toBe("Caio");
  });
});

describe("settings", () => {
  const KEY = "leilao-v2:settings";
  const saved = { bidValues: [5, 15], totalSeconds: 90 };

  it("has the defaults on the first time", () => {
    expect(storage.loadSettings()).toEqual({ bidValues: [5, 10, 20, 50], totalSeconds: 60 });
  });

  it("is kept after a reload, under the key of v2", async () => {
    storage.saveSettings(saved);
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual(saved);

    storage = await reload();

    expect(storage.loadSettings()).toEqual(saved);
  });

  it("neither reads nor writes the settings of v1", () => {
    const ofV1 = JSON.stringify({ bidValues: [100], totalSeconds: 30 });
    localStorage.setItem("leilao-de-natal:settings", ofV1);

    expect(storage.loadSettings()).toEqual({ bidValues: [5, 10, 20, 50], totalSeconds: 60 });
    storage.saveSettings(saved);

    expect(localStorage.getItem("leilao-de-natal:settings")).toBe(ofV1);
  });

  it.each([
    "",
    "x",
    "null",
    '{"bidValues":[],"totalSeconds":60}',
    '{"bidValues":[10,5],"totalSeconds":60}',
    '{"bidValues":[5],"totalSeconds":0}',
  ])("has the defaults instead of the invalid content %j", (content) => {
    localStorage.setItem(KEY, content);

    expect(storage.loadSettings()).toEqual({ bidValues: [5, 10, 20, 50], totalSeconds: 60 });
  });

  it("lasts until the reload without access to the storage", () => {
    denyAccess();

    storage.saveSettings(saved);

    expect(storage.loadSettings()).toEqual(saved);
  });
});
