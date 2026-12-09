// The six classes, in their fixed display order. firestore.rules repeats this list.
export const CLASSES = ['Street', 'Super Street', 'Mod', 'Pro-Mod', 'Open', 'EV'] as const;
export type CarClass = (typeof CLASSES)[number];

export function isCarClass(value: unknown): value is CarClass {
  return typeof value === 'string' && (CLASSES as readonly string[]).includes(value);
}
