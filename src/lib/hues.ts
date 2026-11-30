/**
 * The colour of an identity: one of the six colours white light splits into
 * (the mark of brig·id). The person picks it, and it is stored with the
 * identity's name and icon (spec `model.md` §2); only a multi-identity
 * service the person shows the identity to receives it. Before it was
 * stored, an identity took the colour of its position in the list.
 */
export const HUES = ["amber", "coral", "rose", "violet", "cyan", "green"] as const;
export type Hue = (typeof HUES)[number];

export function hueAt(index: number): Hue {
  return HUES[((index % HUES.length) + HUES.length) % HUES.length]!;
}

/** The colour an identity is drawn in: its own, stored with its label. A
 * value this interface does not know falls back to the colour of its
 * position, as identities were drawn before they had one. */
export function hueOfIdentity(identity: { color?: string }, index = 0): Hue {
  return (HUES as readonly string[]).includes(identity.color ?? "")
    ? (identity.color as Hue)
    : hueAt(index);
}

/** The colour a new identity gets when the person picks none: the next one
 * after the account's `count` identities. */
export function nextHue(count: number): Hue {
  return hueAt(count);
}

/** The colour of the identity `id` among `ids` (the account's order). */
export function hueOf(ids: readonly string[], id: string): Hue {
  return hueAt(Math.max(0, ids.indexOf(id)));
}
