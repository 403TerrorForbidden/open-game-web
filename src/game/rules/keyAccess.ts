import type { Character } from '../types';

export const KEY_RELATION_THRESHOLD = 80;

export function grantKeyIfTrusted(target: Character): boolean {
  if (target.has_key) return false;
  if (target.player_relation < KEY_RELATION_THRESHOLD) return false;
  target.has_key = true;
  return true;
}
