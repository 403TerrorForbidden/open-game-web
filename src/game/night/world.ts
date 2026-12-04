export const DIRECTION_NAMES: Record<number, string> = {
  1: 'на запад',
  2: 'на север',
  3: 'на восток',
};

export type NightSpot = [number, string, string]; // [ray, locType, label]

export const CULT_LOCATIONS: NightSpot[] = [
  [1, 'shrine', 'Капище в чаще на западе'],
  [2, 'bakery', 'Потайная печь на просеке на севере'],
  [3, 'glade', 'Сгоревшая мельница у болота на востоке'],
];

export const MOONSHINE_LOCATIONS: NightSpot[] = [
  [1, 'barn', 'Старый амбар на западе'],
  [2, 'cellar', 'Погреб у фермы на севере'],
  [3, 'shed', 'Заброшенный сарай на востоке'],
];

export const INTEL_LOCATIONS: NightSpot[] = [
  [1, 'lab', 'Теплица-лаборатория на западе'],
  [2, 'clinic', 'Медпункт у площади на севере'],
  [3, 'archive', 'Читальный зал архива на востоке'],
];

export const INTEL_SPECIAL_LOC: NightSpot = INTEL_LOCATIONS[2];

export function directionLabel(ray: number): string {
  return DIRECTION_NAMES[ray] ?? 'по улице';
}
