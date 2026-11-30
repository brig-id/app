import { component$ } from "@qwik.dev/core";
import { Icon } from "~/components/ui/icon";
import { IdentityLogo } from "~/components/ui/identity-logo";
import { dateParam, T } from "~/i18n";
import type { Projection } from "~/lib/api-types";
import { hueOfIdentity } from "~/lib/hues";

/** The page of one service's projection. */
export const projectionHref = (clientId: string) =>
  `/identities/service/?client=${encodeURIComponent(clientId)}`;

/** The first letter of a service's name, drawn as its mark: a service's own
 * logo is not shown in the account (anyone can declare any logo). */
export const serviceInitial = (name: string) =>
  (name.trim()[0] ?? "?").toLocaleUpperCase();

/**
 * Under the identities: one card per multi-identity service, with the
 * identities it sees as it sees them (spec `model.md` §5). Nothing when
 * there is none: a person who uses no such service never meets the word.
 */
export const ProjectionCards = component$<{ projections: Projection[] }>(
  ({ projections }) =>
    projections.length === 0 ? null : (
      <section class="stack" aria-labelledby="projections-title">
        <div class="stack stack--tight">
          <p class="eyebrow">
            <T id="projections.eyebrow" />
          </p>
          <h2 id="projections-title">
            <T id="projections.title" />
          </h2>
          <p class="quiet">
            <T id="projections.lead" />
          </p>
        </div>
        <ul class="identity-grid projection-grid">
          {projections.map((projection) => (
            <li key={projection.client_id} class="card projection-card">
              <div class="cluster">
                <span class="service-mark" aria-hidden="true">
                  {serviceInitial(projection.name)}
                </span>
                <div class="stack stack--tight grow">
                  <span class="identity-name">{projection.name}</span>
                  {projection.host && (
                    <span class="quiet small">{projection.host}</span>
                  )}
                </div>
              </div>
              <div class="stack stack--tight">
                <span class="quiet small">
                  <T
                    id={
                      projection.identities.length === 1
                        ? "projections.sees.one"
                        : "projections.sees"
                    }
                    p={{ count: projection.identities.length }}
                  />
                </span>
                <ul class="identity-pills">
                  {projection.identities.map((identity, index) => (
                    <li
                      key={identity.identity_id}
                      class={`identity-pill hue-${hueOfIdentity(identity, index)}`}
                    >
                      <IdentityLogo logo={identity.logo} size="s" />
                      {identity.name}
                    </li>
                  ))}
                </ul>
              </div>
              <div class="projection-card-foot">
                <span class="quiet small">
                  <T
                    id="projections.since"
                    p={{ date: dateParam(projection.created_at) }}
                  />
                </span>
                <a class="small" href={projectionHref(projection.client_id)}>
                  <T id="projections.edit" />
                  <span class="sr-only"> ({projection.name})</span>
                  <Icon name="arrow-right" />
                </a>
              </div>
            </li>
          ))}
        </ul>
      </section>
    ),
);
