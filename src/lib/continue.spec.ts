import { describe, expect, it } from "vitest";
import type { AuthorizationRequest, Identity } from "./api-types";
import {
  continueStep,
  knownIdentities,
  knownInstead,
  requestErrorMessage,
} from "./continue";

const identity = (id: string): Identity => ({
  id,
  name: `Identity ${id}`,
  logo: "icon:ph:user",
  color: "amber",
  description: null,
  attributes: {},
  created_at: "2026-11-13T00:00:00Z",
  updated_at: "2026-11-13T00:00:00Z",
});

const request = (over: Partial<AuthorizationRequest>): AuthorizationRequest => ({
  client: { name: "Shop" },
  signed_in: true,
  must_sign_in: false,
  silent: false,
  force_choice: false,
  needs_recovery_code: false,
  identities: [identity("a"), identity("b")],
  chosen: null,
  asked: [],
  decisions: {},
  ...over,
});

describe("continueStep", () => {
  it("answers a silent request without showing anything, signed in or not", () => {
    expect(continueStep(request({ silent: true }))).toEqual({ kind: "silent" });
    expect(
      continueStep(request({ silent: true, signed_in: false, must_sign_in: true })),
    ).toEqual({ kind: "silent" });
  });

  it("asks for the passkey first when the server says so", () => {
    expect(
      continueStep(request({ signed_in: false, must_sign_in: true, identities: [] })),
    ).toEqual({ kind: "sign-in" });
    // Signed in, but the site wants a fresh ceremony.
    expect(continueStep(request({ must_sign_in: true }))).toEqual({
      kind: "sign-in",
    });
  });

  it("chooses no identity for the person: not the one remembered, not the only one", () => {
    expect(continueStep(request({}))).toEqual({ kind: "choose" });
    expect(continueStep(request({ chosen: "b" }))).toEqual({ kind: "choose" });
    expect(continueStep(request({ identities: [identity("a")] }))).toEqual({
      kind: "choose",
    });
  });
});

const met = (id: string, settled = true) => ({
  identity_id: id,
  last_used_at: 1_785_000_000,
  settled,
});

describe("the identities an application already met", () => {
  it("are suggested in the server's order, each with its place in the account", () => {
    const known = knownIdentities(
      request({ known: [met("b"), met("a", false), met("gone")] }),
    );
    expect(known.map((k) => [k.identity.id, k.index, k.settled])).toEqual([
      ["b", 1, true],
      ["a", 0, false],
    ]);
  });

  it("are none with an older server, nor for a multi-identity service", () => {
    expect(knownIdentities(request({}))).toEqual([]);
    expect(
      knownIdentities(request({ known: [met("a")], multi_identity: true })),
    ).toEqual([]);
  });

  it("are recalled when the person picks one it never met", () => {
    const known = knownIdentities(request({ known: [met("b")] }));
    expect(knownInstead(known, "a")?.identity.id).toBe("b");
    expect(knownInstead(known, "b")).toBeNull();
    expect(knownInstead([], "a")).toBeNull();
  });
});

describe("requestErrorMessage", () => {
  it("explains the two refusals and falls back for anything else", () => {
    expect(requestErrorMessage("unknown_client")).toBe("continue.unknown-client");
    expect(requestErrorMessage("invalid_redirect_uri")).toBe("continue.bad-redirect");
    expect(requestErrorMessage("<script>")).toBe("continue.invalid");
    expect(requestErrorMessage("")).toBe("continue.invalid");
  });
});
