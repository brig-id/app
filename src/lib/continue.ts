/**
 * The linking page (`/continue/`): what an application's request looks like to
 * the person, as plain data, so the wording can be tested without a browser.
 */
import type { MessageId } from "~/i18n/messages";
import type { AuthorizationRequest, Identity } from "./api-types";

/** Why this server refused to send a request back to the application that
 * made it: the application or its return address is not registered, so
 * nothing is sent there. The code comes from the address of the page. */
export function requestErrorMessage(code: string): MessageId {
  switch (code) {
    case "unknown_client":
      return "continue.unknown-client";
    case "invalid_redirect_uri":
      return "continue.bad-redirect";
    default:
      return "continue.invalid";
  }
}

export type ContinueStep =
  /** Nothing to show: answer for the application and leave. */
  | { kind: "silent" }
  /** A passkey ceremony first. */
  | { kind: "sign-in" }
  /** Choose the identity the application will meet, then what it receives. */
  | { kind: "choose" };

/** What the page does with a request. No identity is ever chosen for the
 * person: the ones this application already met are suggested
 * (`knownIdentities`), and the person still makes the gesture. */
export function continueStep(request: AuthorizationRequest): ContinueStep {
  if (request.silent) return { kind: "silent" };
  if (request.must_sign_in) return { kind: "sign-in" };
  return { kind: "choose" };
}

/** An identity the application already met. */
export interface KnownIdentity {
  identity: Identity;
  /** Its position in the account, for its colour (`hueOfIdentity`). */
  index: number;
  /** Unix seconds. */
  usedAt: number;
  /** One gesture is enough: nothing asked for is new or changed. */
  settled: boolean;
}

/** The identities to suggest, the latest first. None for a multi-identity
 * service, which shows the ones ticked the last time. */
export function knownIdentities(request: AuthorizationRequest): KnownIdentity[] {
  if (request.multi_identity) return [];
  return (request.known ?? []).flatMap((known) => {
    const index = request.identities.findIndex(
      (identity) => identity.id === known.identity_id,
    );
    const identity = request.identities[index];
    if (identity === undefined) return [];
    return [
      { identity, index, usedAt: known.last_used_at, settled: known.settled },
    ];
  });
}

/** The identity the application knows the person by, when `chosenId` is one
 * it never met: with it, they are someone new there, and it may not be what
 * they want. */
export function knownInstead(
  known: readonly KnownIdentity[],
  chosenId: string,
): KnownIdentity | null {
  if (known.some(({ identity }) => identity.id === chosenId)) return null;
  return known[0] ?? null;
}
