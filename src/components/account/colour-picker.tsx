import { component$, type QRL, type Signal } from "@qwik.dev/core";
import { T } from "~/i18n";
import { HUES } from "~/lib/hues";

/**
 * Picks an identity's colour among the six. Buttons that stay pressed, like
 * the icon picker: `aria-pressed` marks the choice, and each swatch says its
 * colour's name to a screen reader.
 */
export const ColourPicker = component$<{
  value: Signal<string>;
  /** Told each pick, after `value` has it. */
  onPick$?: QRL<(color: string) => void>;
}>(({ value, onPick$ }) => (
  <div class="colour-picker">
    {HUES.map((hue) => (
      <button
        key={hue}
        type="button"
        class={`colour-option hue-${hue}`}
        aria-pressed={value.value === hue}
        onClick$={async () => {
          value.value = hue;
          if (onPick$) await onPick$(hue);
        }}
      >
        <span class="sr-only">
          <T id={`hue.${hue}`} />
        </span>
      </button>
    ))}
  </div>
));
