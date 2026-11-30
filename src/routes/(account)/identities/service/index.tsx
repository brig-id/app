import { $, component$, useSignal, useVisibleTask$ } from "@qwik.dev/core";
import { type DocumentHead, Link, useNavigate } from "@qwik.dev/router";
import { ColourPicker } from "~/components/account/colour-picker";
import { IconPicker } from "~/components/account/icon-picker";
import { serviceInitial } from "~/components/account/projection-cards";
import { Callout } from "~/components/ui/callout";
import { Icon } from "~/components/ui/icon";
import { IdentityLogo } from "~/components/ui/identity-logo";
import { dateParam, type Message, Said, T, titled } from "~/i18n";
import {
  listIdentities,
  listProjections,
  putProjectedIdentity,
  removeProjectedIdentity,
  SessionEndedError,
  withdrawProjection,
} from "~/lib/api";
import type { Appearance, Identity, Projection } from "~/lib/api-types";
import { failure } from "~/lib/errors";
import { hueOfIdentity } from "~/lib/hues";

/** What the person changed for this service: a field left empty is the
 * identity's own. */
type Looks = Record<string, Appearance>;

const sameLook = (a: Appearance = {}, b: Appearance = {}) =>
  (a.name ?? "") === (b.name ?? "") &&
  (a.logo ?? "") === (b.logo ?? "") &&
  (a.color ?? "") === (b.color ?? "");

/**
 * What one multi-identity service sees of the account (spec `model.md` §5):
 * the identities associated with it, each with a switch, and for each one
 * its look there. One save changes this service, and only this one.
 */
export default component$(() => {
  const nav = useNavigate();
  const clientId = useSignal("");
  const identities = useSignal<Identity[]>([]);
  const projection = useSignal<Projection | null>(null);
  const loaded = useSignal(false);
  /** The identities associated, as the person is setting them. */
  const associated = useSignal<string[]>([]);
  /** Their look for this service, as the person is setting it. */
  const looks = useSignal<Looks>({});
  /** The identity whose look is open. */
  const open = useSignal<string | null>(null);
  /** The colour and icon pickers of the open identity. */
  const pickColor = useSignal("");
  const pickLogo = useSignal("");
  const busy = useSignal(false);
  const confirmWithdraw = useSignal(false);
  const notice = useSignal<{
    kind: "success" | "danger";
    message: Message;
  } | null>(null);

  const fail = $(async (err: unknown) => {
    if (err instanceof SessionEndedError) {
      await nav("/");
      return;
    }
    notice.value = {
      kind: "danger",
      message: failure(err, "error.unexpected"),
    };
  });

  const load = $(async () => {
    try {
      const [all, seen] = await Promise.all([
        listIdentities(),
        listProjections(),
      ]);
      identities.value = all;
      const mine = seen.find((p) => p.client_id === clientId.value) ?? null;
      projection.value = mine;
      associated.value = mine?.identities.map((i) => i.identity_id) ?? [];
      looks.value = Object.fromEntries(
        (mine?.identities ?? []).map((i) => [i.identity_id, i.appearance]),
      );
    } catch (err) {
      await fail(err);
    } finally {
      loaded.value = true;
    }
  });

  useVisibleTask$(async ({ cleanup }) => {
    cleanup(titled("title.service"));
    clientId.value =
      new URLSearchParams(window.location.search).get("client") ?? "";
    await load();
  });

  const setLook = $((id: string, change: Appearance) => {
    looks.value = { ...looks.value, [id]: { ...looks.value[id], ...change } };
  });

  const save = $(async () => {
    const current = projection.value;
    if (!current) return;
    busy.value = true;
    notice.value = null;
    try {
      const before = new Map(
        current.identities.map((i) => [i.identity_id, i.appearance]),
      );
      const removed = [...before.keys()].filter(
        (id) => !associated.value.includes(id),
      );
      const kept = associated.value.filter((id) => {
        const look = looks.value[id] ?? {};
        return !before.has(id) || !sameLook(before.get(id), look);
      });
      await Promise.all(
        removed.map((id) => removeProjectedIdentity(current.client_id, id)),
      );
      await Promise.all(
        kept.map((id) => {
          const look = looks.value[id] ?? {};
          return putProjectedIdentity(current.client_id, id, {
            name: look.name ?? "",
            logo: look.logo ?? "",
            color: look.color ?? "",
          });
        }),
      );
      open.value = null;
      await load();
      notice.value = { kind: "success", message: { id: "service.saved" } };
    } catch (err) {
      await fail(err);
    } finally {
      busy.value = false;
    }
  });

  const withdraw = $(async () => {
    const current = projection.value;
    if (!current) return;
    busy.value = true;
    try {
      await withdrawProjection(current.client_id);
      await nav("/identities/");
    } catch (err) {
      await fail(err);
    } finally {
      busy.value = false;
    }
  });

  const back = (
    <p>
      <Link href="/identities/" class="back-link">
        <Icon name="arrow-left" />
        <T id="identity.back" />
      </Link>
    </p>
  );

  if (!loaded.value) {
    return (
      <div class="page page--wide stack stack--loose">
        {back}
        <output class="quiet">
          <T id="common.loading" />
        </output>
      </div>
    );
  }

  const service = projection.value;
  if (!service) {
    return (
      <div class="page page--wide stack stack--loose">
        {back}
        {notice.value && (
          <Callout kind={notice.value.kind} alert>
            <Said message={notice.value.message} />
          </Callout>
        )}
        <p class="quiet">
          <T id="service.none" />
        </p>
      </div>
    );
  }

  const before = service.identities.map((i) => i.identity_id);
  const added = identities.value.filter(
    (i) => associated.value.includes(i.id) && !before.includes(i.id),
  );
  const changed =
    added.length > 0 ||
    before.some((id) => !associated.value.includes(id)) ||
    service.identities.some(
      (i) => !sameLook(i.appearance, looks.value[i.identity_id]),
    );
  const name = service.name;

  return (
    <div class="page page--wide stack stack--loose">
      {back}

      <div class="stack stack--tight">
        <p class="eyebrow">
          <T id="service.eyebrow" />
        </p>
        <div class="service-hero">
          <span class="service-mark service-mark--l" aria-hidden="true">
            {serviceInitial(name)}
          </span>
          <div class="stack stack--tight">
            <h1>{name}</h1>
            <p class="quiet">
              {service.host && <>{service.host} · </>}
              <T
                id="projections.since"
                p={{ date: dateParam(service.created_at) }}
              />
              {service.manage_uri && (
                <>
                  {" · "}
                  <a href={service.manage_uri} rel="noopener noreferrer">
                    <T id="service.manage" p={{ service: name }} />
                    <Icon name="arrow-square-out" />
                  </a>
                </>
              )}
            </p>
          </div>
        </div>
      </div>

      {notice.value && (
        <Callout kind={notice.value.kind} alert>
          <Said message={notice.value.message} />
        </Callout>
      )}

      <section class="stack" aria-labelledby="associated-title">
        <div class="stack stack--tight">
          <h2 id="associated-title">
            <T id="service.associated" />
          </h2>
          <p class="quiet">
            <T id="service.lead" p={{ service: name }} />
          </p>
        </div>

        <ul class="identity-grid">
          {identities.value.map((identity, index) => {
            const on = associated.value.includes(identity.id);
            const look = looks.value[identity.id] ?? {};
            const shownName = look.name || identity.name;
            const shownLogo = look.logo || identity.logo;
            const hue = look.color || hueOfIdentity(identity, index);
            const renamed = shownName !== identity.name;
            const isNew = on && !before.includes(identity.id);
            const toggle = (
              <button
                type="button"
                role="switch"
                class="switch"
                aria-checked={on ? "true" : "false"}
                onClick$={() => {
                  associated.value = on
                    ? associated.value.filter((id) => id !== identity.id)
                    : [...associated.value, identity.id];
                  if (on && open.value === identity.id) open.value = null;
                }}
              >
                <span class="sr-only">
                  <T id="service.associate" p={{ identity: identity.name }} />
                </span>
                <span class="switch-thumb" aria-hidden="true">
                  {on && <Icon name="check" />}
                </span>
              </button>
            );

            if (open.value === identity.id && on) {
              return (
                <li
                  key={identity.id}
                  class={`card identity-card look-editor hue-${hue}`}
                >
                  <div class="look-preview">
                    <div class="cluster look-preview-head">
                      <span class="quiet small grow">
                        <T id="service.sees" p={{ service: name }} />
                      </span>
                      {toggle}
                    </div>
                    <IdentityLogo logo={shownLogo} size="l" />
                    <span class="look-name">{shownName}</span>
                    {renamed && (
                      <span class="quiet small">
                        <T id="service.in-brigid" p={{ name: identity.name }} />
                      </span>
                    )}
                    <button
                      type="button"
                      class="button"
                      onClick$={() => {
                        looks.value = { ...looks.value, [identity.id]: {} };
                        pickColor.value = hueOfIdentity(identity, index);
                        pickLogo.value = identity.logo;
                      }}
                    >
                      <Icon name="arrow-counter-clockwise" />
                      <T id="service.reset" p={{ name: identity.name }} />
                    </button>
                  </div>
                  <div class="look-fields stack">
                    <div class="field">
                      <label class="field-control">
                        <span class="field-label">
                          <T id="identity.form.name" />
                        </span>
                        <input
                          class="input"
                          value={shownName}
                          maxLength={64}
                          autoComplete="off"
                          onInput$={(_, el) =>
                            setLook(identity.id, {
                              name: el.value === identity.name ? "" : el.value,
                            })
                          }
                        />
                      </label>
                    </div>
                    <fieldset class="field">
                      <legend class="field-label">
                        <T id="identity.form.color" />
                      </legend>
                      <ColourPicker
                        value={pickColor}
                        onPick$={$((color: string) =>
                          setLook(identity.id, {
                            color:
                              color === hueOfIdentity(identity, index)
                                ? ""
                                : color,
                          }),
                        )}
                      />
                    </fieldset>
                    <fieldset class="field">
                      <legend class="field-label">
                        <T id="identity.form.logo" />
                      </legend>
                      <IconPicker
                        value={pickLogo}
                        onPick$={$((logo: string) =>
                          setLook(identity.id, {
                            logo: logo === identity.logo ? "" : logo,
                          }),
                        )}
                      />
                    </fieldset>
                    <p class="quiet small">
                      <T id="service.elsewhere" p={{ name: identity.name }} />
                    </p>
                    <div class="cluster">
                      <button
                        type="button"
                        class="button"
                        onClick$={() => {
                          open.value = null;
                        }}
                      >
                        <T id="service.done" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            }

            return (
              <li
                key={identity.id}
                class={`card identity-card hue-${hue}${on ? "" : " identity-card--off"}`}
              >
                <div class="cluster">
                  <IdentityLogo logo={shownLogo} size="l" />
                  <div class="stack stack--tight grow">
                    <span class="identity-name">{shownName}</span>
                    <span class={`small ${isNew ? "is-new" : "quiet"}`}>
                      {!on ? (
                        <T id="service.not-associated" />
                      ) : isNew ? (
                        <T id="service.added" />
                      ) : renamed ? (
                        <T id="service.in-brigid" p={{ name: identity.name }} />
                      ) : (
                        <T id="service.as-in-brigid" />
                      )}
                    </span>
                  </div>
                  {toggle}
                </div>
                {on && (
                  <button
                    type="button"
                    class="button button--small"
                    onClick$={() => {
                      open.value = identity.id;
                      pickColor.value = hue;
                      pickLogo.value = shownLogo;
                    }}
                  >
                    <Icon name="pencil-simple" />
                    <T id="service.personalise" />
                    <span class="sr-only"> ({identity.name})</span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <div class="card save-bar">
        {added.length > 0 ? (
          <output class="save-bar-notice">
            <Icon name="warning" />
            <T
              id="service.will-know"
              p={{
                service: name,
                identities: added.map((i) => i.name).join(", "),
              }}
            />
          </output>
        ) : associated.value.length === 0 ? (
          <output class="save-bar-notice quiet">
            <T id="service.none-left" />
          </output>
        ) : (
          <span class="grow" />
        )}
        <Link href="/identities/" class="button">
          <T id="common.cancel" />
        </Link>
        <button
          type="button"
          class="button button--primary"
          disabled={busy.value || !changed || associated.value.length === 0}
          onClick$={save}
        >
          <T id="common.save" />
        </button>
      </div>

      <section class="stack stack--tight">
        {confirmWithdraw.value ? (
          <Callout kind="danger">
            <p>
              <T id="service.withdraw.confirm" p={{ service: name }} />
            </p>
            <div class="cluster">
              <button
                type="button"
                class="button button--danger"
                disabled={busy.value}
                onClick$={withdraw}
              >
                <T id="service.withdraw.yes" />
              </button>
              <button
                type="button"
                class="button"
                onClick$={() => {
                  confirmWithdraw.value = false;
                }}
              >
                <T id="common.cancel" />
              </button>
            </div>
          </Callout>
        ) : (
          <p>
            <button
              type="button"
              class="button button--danger"
              onClick$={() => {
                confirmWithdraw.value = true;
              }}
            >
              <T id="service.withdraw" p={{ service: name }} />
            </button>
          </p>
        )}
      </section>
    </div>
  );
});

export const head: DocumentHead = {
  title: "Service · brig·id",
};
