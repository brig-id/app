import { component$, type QRL } from "@qwik.dev/core";
import { Icon } from "~/components/ui/icon";
import { IdentityLogo } from "~/components/ui/identity-logo";
import { dateParam, listParam, T } from "~/i18n";
import type { AuthorizationRequest } from "~/lib/api-types";
import { askedRows, attributeLabel } from "~/lib/attributes";
import type { KnownIdentity } from "~/lib/continue";
import { hueOfIdentity } from "~/lib/hues";

/**
 * The identities the application already met: one gesture continues with
 * one of them, and gives what was accepted before. When something is asked
 * that was not, or a value changed since, the same gesture shows it first.
 */
export const KnownIdentities = component$<{
  request: AuthorizationRequest;
  known: KnownIdentity[];
  app: string;
  busy: boolean;
  onContinue$: QRL<(id: string) => Promise<void>>;
  /** Shows what the identity gives, to change it. */
  onEdit$: QRL<(id: string) => void>;
}>(({ request, known, app, busy, onContinue$, onEdit$ }) => (
  <ul class="known">
    {known.map(({ identity, settled, usedAt, index }, i) => {
      const given = askedRows(request, identity.id)
        .filter((row) => row.decided === "accepted")
        .map((row) => attributeLabel(row.name));
      return (
        <li key={identity.id} class="known-item">
          <button
            type="button"
            class={`known-button hue-${hueOfIdentity(identity, index)} ${i === 0 ? "known-button--latest" : ""}`}
            disabled={busy}
            aria-describedby={`known-${identity.id}`}
            onClick$={() => onContinue$(identity.id)}
          >
            <IdentityLogo logo={identity.logo} size="l" />
            <span class="known-text">
              <span class="known-name">
                <T id="continue.with" p={{ identity: identity.name }} />
              </span>
              <span class="small">
                <T id="continue.known.on" p={{ date: dateParam(usedAt) }} />
              </span>
            </span>
            <Icon name="arrow-right" />
          </button>
          <p class="quiet small">
            <span id={`known-${identity.id}`}>
              {!settled ? (
                <T id="continue.known.changed" />
              ) : given.length > 0 ? (
                <T
                  id="continue.known.same"
                  p={{ app, attributes: listParam(given) }}
                />
              ) : (
                <T id="continue.known.nothing" p={{ app }} />
              )}
            </span>
            {settled && request.asked.length > 0 && (
              <>
                {" "}
                <button
                  type="button"
                  class="link-button"
                  disabled={busy}
                  onClick$={() => onEdit$(identity.id)}
                >
                  <T id="continue.known.edit" />
                  <span class="sr-only">
                    {" ("}
                    {identity.name}
                    {")"}
                  </span>
                </button>
              </>
            )}
          </p>
        </li>
      );
    })}
  </ul>
));
