import { component$, type QRL, useSignal, useTask$ } from "@qwik.dev/core";
import { AskedAttributes } from "~/components/sign-in/asked-attributes";
import type { AskedRow, AttributeName } from "~/lib/attributes";

/**
 * What one identity of several gives a multi-identity service: the same
 * groups as for one identity, with its own switches. What the person leaves
 * shared is written to `store`, under the identity's id.
 */
export const SharedFor = component$<{
  identityId: string;
  rows: AskedRow[];
  store: Record<string, string[]>;
  busy: boolean;
  onAdd$: QRL<(name: AttributeName, value: string) => Promise<void>>;
}>(({ identityId, rows, store, busy, onAdd$ }) => {
  const shared = useSignal<string[]>(store[identityId] ?? []);
  useTask$(({ track }) => {
    track(() => store[identityId]);
    shared.value = store[identityId] ?? [];
  });
  useTask$(({ track }) => {
    const value = track(() => shared.value);
    if (store[identityId] !== value) store[identityId] = value;
  });
  return (
    <AskedAttributes rows={rows} shared={shared} busy={busy} onAdd$={onAdd$} />
  );
});
