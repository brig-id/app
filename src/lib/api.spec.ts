import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  createIdentity,
  listIdentities,
  listProjections,
  SessionEndedError,
  signOut,
} from "./api";

const response = (status: number, body: unknown = "", headers: Record<string, string> = {}) =>
  new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("a read refused for too many requests", () => {
  it("is asked again after the pause the server names", async () => {
    vi.useFakeTimers();
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(response(429, { error: "slow down" }, { "retry-after": "1" }))
      .mockResolvedValueOnce(response(200, [{ id: "a" }]));
    vi.stubGlobal("fetch", fetchMock);

    const list = listIdentities();
    await vi.advanceTimersByTimeAsync(999);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(await list).toEqual([{ id: "a" }]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("gives up after two more tries, and says why", async () => {
    vi.useFakeTimers();
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockImplementation(() => Promise.resolve(response(429, { error: "slow down" })));
    vi.stubGlobal("fetch", fetchMock);

    const list = listIdentities().catch((err: unknown) => err);
    await vi.advanceTimersByTimeAsync(10_000);
    const err = await list;
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(429);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});

describe("a write refused for too many requests", () => {
  it("is not repeated: the person decides", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(response(429, { error: "slow down" }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(createIdentity({ name: "Work", logo: "icon:ph:briefcase" })).rejects.toMatchObject({
      status: 429,
      detail: "slow down",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("signing out refused for too many requests", () => {
  it("is asked again: a session the person believes closed must be", async () => {
    vi.useFakeTimers();
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(response(429, { error: "slow down" }, { "retry-after": "1" }))
      .mockResolvedValueOnce(response(200));
    vi.stubGlobal("fetch", fetchMock);

    const done = signOut();
    await vi.advanceTimersByTimeAsync(1000);
    await expect(done).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("a session that ended", () => {
  it("is told apart from every other failure", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(response(401)));
    await expect(listIdentities()).rejects.toBeInstanceOf(SessionEndedError);
  });
});

describe("a path an older server does not know", () => {
  it("is not found, even when the server sends the browser to a page of that name", async () => {
    const page = response(200, "<!doctype html><title>page</title>");
    Object.defineProperty(page, "redirected", { value: true });
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(page));

    await expect(listIdentities()).rejects.toMatchObject({ status: 404 });
    // A page that copes with an older server says so instead of failing.
    expect(await listProjections()).toEqual([]);
  });
});
