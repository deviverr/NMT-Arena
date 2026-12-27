import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import background from "../entrypoints/background";
import { getStore, setStore } from "./storage";

const SESSION_URL = "https://nmt-arena.fun/api/extension/session";
const session = (id = "11111111-1111-4111-8111-111111111111", username = "ann") => ({
  access_token: "access",
  refresh_token: "refresh",
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  user: { id, username }
});
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const asked = () => fetchMock.mock.calls.filter(([url]) => url === SESSION_URL);
const answer = (reply: () => Response | Promise<Response>) =>
  fetchMock.mockImplementation(async (url) => (url === SESSION_URL ? reply() : json(500, {})));
const install = (reason: string) => {
  background.main();
  return fakeBrowser.runtime.onInstalled.trigger({ reason } as never);
};

beforeEach(() => {
  fakeBrowser.reset();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

describe("connecting right after installing", () => {
  it("takes over the session of a student who is already signed in on the site", async () => {
    answer(() => json(200, { ...session(), authed: true, token: "access", userId: session().user.id }));
    await install("install");
    await vi.waitFor(async () => expect(await getStore("session")).toMatchObject({ refresh_token: "refresh", user: { username: "ann" } }));
    expect(asked()[0]?.[1]).toMatchObject({ credentials: "include" });
  });

  it("keeps the name when the site gives only a short-lived access token", async () => {
    answer(() => json(200, { ...session(), refresh_token: "", authed: true, token: "access", userId: session().user.id }));
    await install("install");
    await vi.waitFor(async () => expect(await getStore("session")).toMatchObject({ refresh_token: "", user: { username: "ann" } }));
  });

  it.each([
    ["signed out", () => new Response(null, { status: 204 })],
    ["refused", () => json(403, { error: "x" })],
    ["unexpected answer", () => json(200, { hello: 1 })],
    ["not JSON", () => new Response("<html>", { status: 200 })],
    ["offline", () => Promise.reject(new Error("offline"))]
  ])("stays disconnected: %s", async (_name, reply) => {
    answer(reply);
    await install("install");
    await vi.waitFor(() => expect(asked()).toHaveLength(1));
    await new Promise((r) => setTimeout(r, 20));
    expect(await getStore("session")).toBeUndefined();
  });

  it("keeps a session that a site page connected in the meantime", async () => {
    let release = (_: Response) => {};
    answer(() => new Promise<Response>((resolve) => (release = resolve)));
    await install("install");
    await vi.waitFor(() => expect(asked()).toHaveLength(1));
    await setStore("session", session("22222222-2222-4222-8222-222222222222", "bob"));
    release(json(200, session()));
    await new Promise((r) => setTimeout(r, 20));
    expect(await getStore("session")).toMatchObject({ user: { username: "bob" } });
  });

  it("does not ask on an update", async () => {
    answer(() => json(200, session()));
    await install("update");
    await new Promise((r) => setTimeout(r, 20));
    expect(asked()).toHaveLength(0);
  });
});
