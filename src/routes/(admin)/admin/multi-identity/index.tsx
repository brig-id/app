import { $, component$, useSignal, useVisibleTask$ } from "@qwik.dev/core";
import { type DocumentHead, useNavigate } from "@qwik.dev/router";
import { Callout } from "~/components/ui/callout";
import { Icon } from "~/components/ui/icon";
import { dateParam, type MessageId, Said, T, titled } from "~/i18n";
import {
  decideMultiIdentity,
  multiIdentitySettings,
  setMultiIdentity,
} from "~/lib/admin";
import { done, type Notice, notDone } from "~/lib/admin-notice";
import { SessionEndedError } from "~/lib/api";
import type {
  ListEntry,
  MultiIdentityLists,
  MultiIdentityPolicy,
  MultiIdentitySettings,
} from "~/lib/api-types";

const POLICIES: readonly {
  value: MultiIdentityPolicy;
  label: MessageId;
  about: MessageId;
}[] = [
  { value: "off", label: "admin.mi.off", about: "admin.mi.off.about" },
  {
    value: "approved",
    label: "admin.mi.approved",
    about: "admin.mi.approved.about",
  },
  { value: "all", label: "admin.mi.all", about: "admin.mi.all.about" },
];

const MODES: readonly {
  value: MultiIdentityLists;
  label: MessageId;
  about: MessageId;
}[] = [
  {
    value: "ignored",
    label: "admin.mi.lists.ignored",
    about: "admin.mi.lists.ignored.about",
  },
  {
    value: "suggestions",
    label: "admin.mi.lists.suggestions",
    about: "admin.mi.lists.suggestions.about",
  },
  {
    value: "automatic",
    label: "admin.mi.lists.automatic",
    about: "admin.mi.lists.automatic.about",
  },
];

/** A `client_id` a service could have: an https URL with a path, or the
 * identifier of an application registered here. */
function looksLikeClientId(value: string): boolean {
  const v = value.trim();
  if (!v) return false;
  try {
    const url = new URL(v);
    return url.protocol === "https:" && url.pathname !== "/";
  } catch {
    return /^[0-9a-f-]{36}$/i.test(v);
  }
}

/**
 * Multi-identity services (spec `model.md` §4, `security-model.md` §8):
 * which of them may see several identities of a person together, how the
 * project's lists are followed, and the decisions about each service.
 */
export default component$(() => {
  const nav = useNavigate();
  const settings = useSignal<MultiIdentitySettings | null>(null);
  const missing = useSignal(false);
  const notice = useSignal<Notice>(null);
  const busy = useSignal(false);
  const address = useSignal("");
  const listsUrl = useSignal("");

  const failed = $(async (err: unknown) => {
    if (err instanceof SessionEndedError) await nav("/");
    else notice.value = notDone(err);
  });

  const refresh = $(async () => {
    try {
      const s = await multiIdentitySettings();
      missing.value = s === null;
      settings.value = s;
      if (s) listsUrl.value = s.lists_url ?? "";
    } catch (err) {
      await failed(err);
    }
  });

  useVisibleTask$(async ({ cleanup }) => {
    cleanup(titled("title.admin"));
    await refresh();
  });

  /** Runs a change, says how it went, then shows what the server holds. */
  const change = $(async (run: () => Promise<void>, message: MessageId) => {
    busy.value = true;
    notice.value = null;
    try {
      await run();
      notice.value = done({ id: message });
    } catch (err) {
      await failed(err);
    } finally {
      busy.value = false;
      await refresh();
    }
  });

  const s = settings.value;
  const decision = (clientId: string) =>
    s?.approved.includes(clientId)
      ? "approved"
      : s?.refused.includes(clientId)
        ? "refused"
        : null;
  const listed: { entry: ListEntry; on: "allow" | "block" }[] = s?.held
    ? [
        ...s.held.allow.map((entry) => ({ entry, on: "allow" as const })),
        ...s.held.block.map((entry) => ({ entry, on: "block" as const })),
      ]
    : [];

  return (
    <>
      <div class="stack stack--tight">
        <h1>
          <T id="admin.mi.title" />
        </h1>
        <p class="quiet">
          <T id="admin.mi.lead" />
        </p>
      </div>

      {notice.value && (
        <Callout kind={notice.value.kind} alert>
          <Said message={notice.value.message} />
        </Callout>
      )}

      {missing.value ? (
        <p class="quiet">
          <T id="admin.mi.unsupported" />
        </p>
      ) : s === null ? (
        <output class="quiet">
          <T id="common.loading" />
        </output>
      ) : (
        <>
          {!s.chosen && (
            <Callout kind="warning">
              <T id="admin.mi.unchosen" />
            </Callout>
          )}

          <fieldset class="choices policy">
            <legend class="field-label">
              <T id="admin.mi.which" />
            </legend>
            {POLICIES.map((option) => (
              <label key={option.value} class="choice">
                <input
                  type="radio"
                  name="mi-policy"
                  value={option.value}
                  checked={s.chosen && s.policy === option.value}
                  disabled={busy.value}
                  onChange$={() =>
                    change(
                      () => setMultiIdentity({ policy: option.value }),
                      "common.saved",
                    )
                  }
                />
                <span class="choice-name">
                  <T id={option.label} />
                </span>
                <span class="choice-about quiet small">
                  <T id={option.about} />
                </span>
              </label>
            ))}
          </fieldset>

          <section class="card stack" aria-labelledby="mi-lists-title">
            <div class="stack stack--tight">
              <h2 id="mi-lists-title">
                <T id="admin.mi.lists" />
              </h2>
              <p class="quiet small">
                <T id="admin.mi.lists.lead" />{" "}
                <a
                  href="https://github.com/brig-id/waymarks"
                  rel="noopener noreferrer"
                >
                  <T id="admin.mi.lists.repo" />
                  <Icon name="arrow-square-out" />
                </a>
              </p>
            </div>
            {s.lists === undefined ? (
              <p class="quiet">
                <T id="admin.mi.lists.unsupported" />
              </p>
            ) : (
              <>
                <fieldset class="choices policy">
                  <legend class="sr-only">
                    <T id="admin.mi.lists" />
                  </legend>
                  {MODES.map((option) => (
                    <label key={option.value} class="choice">
                      <input
                        type="radio"
                        name="mi-lists"
                        value={option.value}
                        checked={s.lists === option.value}
                        disabled={busy.value}
                        onChange$={() =>
                          change(
                            () => setMultiIdentity({ lists: option.value }),
                            "common.saved",
                          )
                        }
                      />
                      <span class="choice-name">
                        <T id={option.label} />
                      </span>
                      <span class="choice-about quiet small">
                        <T id={option.about} />
                      </span>
                    </label>
                  ))}
                </fieldset>
                <p class="quiet small">
                  {s.held ? (
                    <T
                      id="admin.mi.lists.held"
                      p={{
                        version: String(s.held.version),
                        date: dateParam(s.held.issued_at),
                      }}
                    />
                  ) : (
                    <T id="admin.mi.lists.none" />
                  )}
                </p>
                <details class="stack stack--tight">
                  <summary class="small">
                    <T id="admin.mi.lists.address" />
                  </summary>
                  <form
                    class="stack stack--tight"
                    preventdefault:submit
                    onSubmit$={() =>
                      change(
                        () =>
                          setMultiIdentity({
                            lists_url: listsUrl.value.trim(),
                          }),
                        "common.saved",
                      )
                    }
                  >
                    <label class="field-control">
                      <span class="field-label">
                        <T id="admin.mi.lists.url" />
                      </span>
                      <input
                        class="input input--mono"
                        type="url"
                        bind:value={listsUrl}
                        spellcheck={false}
                        aria-describedby="mi-lists-url-hint"
                      />
                    </label>
                    <span id="mi-lists-url-hint" class="field-hint">
                      <T id="admin.mi.lists.url.hint" />
                    </span>
                    <div class="cluster">
                      <button
                        type="submit"
                        class="button button--small"
                        disabled={busy.value}
                      >
                        <T id="common.save" />
                      </button>
                      <button
                        type="button"
                        class="button button--small"
                        disabled={busy.value}
                        onClick$={() =>
                          change(
                            () => setMultiIdentity({ lists_url: "" }),
                            "common.saved",
                          )
                        }
                      >
                        <T id="admin.mi.lists.url.project" />
                      </button>
                    </div>
                  </form>
                </details>

                {listed.length > 0 && (
                  <ul class="stack">
                    {listed.map(({ entry, on }) => {
                      const mine = decision(entry.client_id);
                      return (
                        <li
                          key={entry.client_id}
                          class="card stack stack--tight"
                        >
                          <div class="split">
                            <span class="grow">
                              <strong>{entry.name}</strong>{" "}
                              <span
                                class={`badge ${on === "allow" ? "badge--ok" : "badge--danger"}`}
                              >
                                <T
                                  id={
                                    on === "allow"
                                      ? "admin.mi.on-allow"
                                      : "admin.mi.on-block"
                                  }
                                />
                              </span>
                            </span>
                            <span class="quiet small">
                              {mine === null ? (
                                <T
                                  id={
                                    s.lists === "automatic"
                                      ? "admin.mi.follows-list"
                                      : "admin.mi.undecided"
                                  }
                                />
                              ) : (
                                <T
                                  id={
                                    mine === "approved"
                                      ? "admin.mi.yours-approved"
                                      : "admin.mi.yours-refused"
                                  }
                                />
                              )}
                            </span>
                          </div>
                          <span class="mono small">{entry.client_id}</span>
                          <span class="small">{entry.reason}</span>
                          <div class="cluster">
                            <button
                              type="button"
                              class="button button--small"
                              disabled={busy.value || mine === "approved"}
                              onClick$={() =>
                                change(
                                  () =>
                                    decideMultiIdentity(
                                      entry.client_id,
                                      "approved",
                                    ),
                                  "admin.mi.approved.done",
                                )
                              }
                            >
                              <Icon name="check" />
                              <T id="admin.mi.approve" />
                              <span class="sr-only"> {entry.name}</span>
                            </button>
                            <button
                              type="button"
                              class="button button--small button--danger"
                              disabled={busy.value || mine === "refused"}
                              onClick$={() =>
                                change(
                                  () =>
                                    decideMultiIdentity(
                                      entry.client_id,
                                      "refused",
                                    ),
                                  "admin.mi.refused.done",
                                )
                              }
                            >
                              <Icon name="x" />
                              <T id="admin.mi.refuse" />
                              <span class="sr-only"> {entry.name}</span>
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </>
            )}
          </section>

          <section class="card stack" aria-labelledby="mi-decisions-title">
            <div class="stack stack--tight">
              <h2 id="mi-decisions-title">
                <T id="admin.mi.decisions" />
              </h2>
              <p class="quiet small">
                <T id="admin.mi.decisions.lead" />
              </p>
            </div>
            <form class="stack" preventdefault:submit>
              <label class="field-control">
                <span class="field-label">
                  <T id="admin.mi.client-id" />
                </span>
                <input
                  class="input input--mono"
                  bind:value={address}
                  spellcheck={false}
                  aria-describedby="mi-client-id-hint"
                />
              </label>
              <span id="mi-client-id-hint" class="field-hint">
                <T id="admin.mi.client-id.hint" />
              </span>
              <div class="cluster">
                <button
                  type="button"
                  class="button button--small"
                  disabled={busy.value || !looksLikeClientId(address.value)}
                  onClick$={async () => {
                    await change(
                      () =>
                        decideMultiIdentity(address.value.trim(), "approved"),
                      "admin.mi.approved.done",
                    );
                    address.value = "";
                  }}
                >
                  <Icon name="check" />
                  <T id="admin.mi.approve" />
                </button>
                <button
                  type="button"
                  class="button button--small button--danger"
                  disabled={busy.value || !looksLikeClientId(address.value)}
                  onClick$={async () => {
                    await change(
                      () =>
                        decideMultiIdentity(address.value.trim(), "refused"),
                      "admin.mi.refused.done",
                    );
                    address.value = "";
                  }}
                >
                  <Icon name="x" />
                  <T id="admin.mi.refuse" />
                </button>
              </div>
            </form>
            {(["approved", "refused"] as const).map((list) => {
              const entries = s[list];
              return (
                <div key={list} class="stack stack--tight">
                  <h3>
                    <T
                      id={
                        list === "approved"
                          ? "admin.mi.approved.list"
                          : "admin.mi.refused.list"
                      }
                    />
                  </h3>
                  {entries.length === 0 ? (
                    <p class="quiet small">
                      <T id="admin.websites.empty" />
                    </p>
                  ) : (
                    <ul class="stack stack--tight">
                      {entries.map((clientId) => (
                        <li key={clientId} class="split">
                          <span class="mono small grow">{clientId}</span>
                          <button
                            type="button"
                            class="button button--small"
                            disabled={busy.value}
                            onClick$={() =>
                              change(
                                () => decideMultiIdentity(clientId, null),
                                "admin.mi.forgotten",
                              )
                            }
                          >
                            <T id="admin.mi.forget" />
                            <span class="sr-only"> {clientId}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </section>
        </>
      )}
    </>
  );
});

export const head: DocumentHead = {
  title: "Multi-identity services · Administration · brig·id",
};
