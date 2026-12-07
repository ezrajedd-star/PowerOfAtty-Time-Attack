// The six classes, in their fixed display order. firestore.rules repeats this list.
export const CLASSES = ['Street', 'Super Street', 'Mod', 'Pro-Mod', 'Open', 'EV'] as const;
export type CarClass = (typeof CLASSES)[number];

export function isCarClass(value: unknown): value is CarClass {
  return typeof value === 'string' && (CLASSES as readonly string[]).includes(value);
}

// Badge colors. Kept away from the brand red so a class never looks like an alert.
export const CLASS_COLORS: Record<CarClass, { bg: string; fg: string }> = {
  Street: { bg: '#38BDF8', fg: '#04131C' },
  'Super Street': { bg: '#22C55E', fg: '#03170A' },
  Mod: { bg: '#FACC15', fg: '#1C1602' },
  'Pro-Mod': { bg: '#F97316', fg: '#1F0C02' },
  Open: { bg: '#A855F7', fg: '#FFFFFF' },
  EV: { bg: '#2DD4BF', fg: '#021A17' },
};
