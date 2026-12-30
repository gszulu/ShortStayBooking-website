import type { OnboardingDraft } from '../types/shortstay';

const LABELS = [
  ['king', 'king bed'],
  ['queen', 'queen bed'],
  ['double', 'double bed'],
  ['single', 'single bed'],
] as const;

const plural = (n: number, label: string) => `${n} ${label}${n === 1 ? '' : 's'}`;

/** One line per bedroom, plus one for living-room sofa beds. */
export function describeBeds(bedrooms: OnboardingDraft['bedrooms'], sofaBeds: number): string[] {
  const lines = bedrooms.slice(0, 50).map((b, idx) => {
    const beds = LABELS.filter(([key]) => (b[key] ?? 0) > 0).map(([key, label]) => plural(b[key] ?? 0, label));
    return `Bedroom ${idx + 1}: ${beds.join(', ') || 'beds not specified'}`;
  });
  if (sofaBeds > 0) lines.push(`Living room: ${plural(sofaBeds, 'sofa bed')}`);
  return lines;
}

export function cleanBedTypes(value: unknown): string[] {
  return Array.isArray(value)
    ? value
        .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
        .map((x) => x.trim().slice(0, 120))
        .slice(0, 51)
    : [];
}

/** Falls back to a plain count when bed details are missing or the bedroom count was edited since. */
export function bedLines(bedTypes: string[] | undefined, bedrooms: number): string[] {
  const count = Math.max(1, bedrooms);
  const described = (bedTypes || []).filter((x) => x.startsWith('Bedroom ')).length;
  return bedTypes && described === count ? bedTypes : [`${count} bedroom(s)`];
}
