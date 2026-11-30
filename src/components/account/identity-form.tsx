import { component$, useSignal, type QRL } from "@qwik.dev/core";
import { ColourPicker } from "~/components/account/colour-picker";
import { IconPicker } from "~/components/account/icon-picker";
import { T } from "~/i18n";

export interface FormValues {
  name: string;
  logo: string;
  color: string;
  description: string;
}

/** The form that creates or edits an identity's label: what the person sees
 * of it. No application receives any of these fields. */
export const IdentityForm = component$<{
  /** The name of the identity being edited; none when creating. */
  editing?: string;
  initial: FormValues;
  onSubmit$: QRL<(values: FormValues) => Promise<void>>;
  onCancel$: QRL<() => void>;
}>(({ editing, initial, onSubmit$, onCancel$ }) => {
  const name = useSignal(initial.name);
  const logo = useSignal(initial.logo);
  const color = useSignal(initial.color);
  const description = useSignal(initial.description);
  const busy = useSignal(false);

  return (
    <form
      class="stack stack--loose"
      preventdefault:submit
      onSubmit$={async () => {
        busy.value = true;
        try {
          await onSubmit$({
            name: name.value,
            logo: logo.value,
            color: color.value,
            description: description.value,
          });
        } finally {
          busy.value = false;
        }
      }}
    >
      <h2>
        {editing === undefined ? (
          <T id="identities.new" />
        ) : (
          <T id="identity.form.edit" p={{ name: editing }} />
        )}
      </h2>

      <div class="field">
        <label class="field-control">
          <span class="field-label">
            <T id="identity.form.name" />
          </span>
          <input
            id="identity-name"
            class="input"
            bind:value={name}
            required
            maxLength={64}
            autoComplete="off"
            aria-describedby="identity-name-hint"
          />
        </label>
        <span id="identity-name-hint" class="field-hint">
          <T id="identity.form.name.hint" />
        </span>
      </div>

      <div class="field">
        <label class="field-control">
          <span class="field-label">
            <T id="identity.form.description" />{" "}
            <span class="quiet">
              <T id="common.optional" />
            </span>
          </span>
          <textarea
            id="identity-description"
            class="input"
            bind:value={description}
            maxLength={500}
            rows={2}
          />
        </label>
      </div>

      <fieldset class="field">
        <legend class="field-label">
          <T id="identity.form.color" />
        </legend>
        <ColourPicker value={color} />
      </fieldset>

      <fieldset class={`field hue-${color.value}`}>
        <legend class="field-label">
          <T id="identity.form.logo" />
        </legend>
        <IconPicker value={logo} />
      </fieldset>

      <div class="cluster">
        <button
          type="submit"
          class="button button--primary"
          disabled={busy.value || !name.value.trim() || !logo.value}
        >
          <T id={editing === undefined ? "identity.create" : "common.save"} />
        </button>
        <button type="button" class="button" onClick$={onCancel$}>
          <T id="common.cancel" />
        </button>
      </div>
    </form>
  );
});
