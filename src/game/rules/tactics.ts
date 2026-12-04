import type { Character, GameState } from '../types';
import { grantKeyIfTrusted } from './keyAccess';
import { clamp, markFactionQuarrel, shiftComposure, shiftFactionRelation } from './relations';

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function evaluateTactic(
  state: GameState,
  target: Character,
  tactic: string,
  extra: string | null = null,
): [boolean, string] {
  const nerve = target.nerve_state ?? 'calm';
  const nerveBonus =
    nerve === 'tense' ? 1 : nerve === 'shaken' ? 3 : nerve === 'cracked' ? 5 : 0;

  if (tactic === 'bribe_vodka') {
    if (state.vodka <= 0) return [false, 'no_vodka'];
    if (target.layer1_faction === 'moonshiners') {
      target.player_relation = clamp(target.player_relation - 12);
      shiftComposure(target, -6);
      return [false, 'bribe_moonshiner_offended'];
    }
    if (target.last_gift_day === state.day) return [false, 'gift_already_today'];
    if (target.greed >= 4) {
      state.vodka -= 1;
      target.last_gift_day = state.day;
      const gain = 12 + Math.floor(target.greed / 2);
      target.player_relation = clamp(target.player_relation + gain);
      shiftComposure(target, +8);
      shiftFactionRelation(state, target.layer1_faction, +4);
      if (grantKeyIfTrusted(target)) return [true, 'bribe_success_with_key'];
      return [true, 'bribe_success'];
    }
    target.player_relation = clamp(target.player_relation - 6);
    return [false, 'bribe_refused'];
  }

  if (tactic === 'gift') {
    const idx = extra ? state.gifts.indexOf(extra) : -1;
    if (!extra || idx === -1) return [false, 'no_gift'];
    if (target.last_gift_day === state.day) return [false, 'gift_already_today'];
    state.gifts.splice(idx, 1);
    target.last_gift_day = state.day;
    const gain = 14 + Math.floor(target.greed / 2);
    target.player_relation = clamp(target.player_relation + gain);
    shiftComposure(target, +10);
    shiftFactionRelation(state, target.layer1_faction, +5);
    if (grantKeyIfTrusted(target)) return [true, 'gift_success_with_key'];
    return [true, 'gift_success'];
  }

  if (tactic === 'flirt') {
    if (target.gender !== 'F') {
      target.player_relation = clamp(target.player_relation - 6);
      return [false, 'flirt_unavailable'];
    }
    if (target.player_relation < -10) {
      target.player_relation = clamp(target.player_relation - 8);
      return [false, 'flirt_rejected'];
    }
    if (target.love_id !== null && target.player_relation < 35) return [false, 'flirt_taken'];
    if (target.last_flirt_day === state.day) return [false, 'flirt_already_today'];
    if (target.flirtability >= 3) {
      target.last_flirt_day = state.day;
      target.flirt_count += 1;
      target.player_relation = clamp(target.player_relation + 9);
      shiftComposure(target, +6);
      if (target.flirt_count >= 3 && target.player_relation >= 60) {
        return [true, 'flirt_hayloft_unlocked'];
      }
      return [true, 'flirt_success'];
    }
    target.player_relation = clamp(target.player_relation - 6);
    return [false, 'flirt_rejected'];
  }

  if (tactic === 'force') {
    const gunBonus = state.revolver_drawn ? 3 : 0;
    const pressure = 6 + gunBonus + nerveBonus + randInt(1, 4);
    const defense = target.bravery + Math.floor(target.resilience / 3);
    target.player_relation = clamp(target.player_relation - 18);
    target.intimidated_day = state.day;
    shiftComposure(target, state.revolver_drawn ? -24 : -18);
    shiftFactionRelation(state, target.layer1_faction, -6);
    markFactionQuarrel(state, target, 1);
    state.village_anger = Math.min(100, state.village_anger + 5);
    return pressure >= defense ? [true, 'force_success'] : [false, 'force_failed'];
  }

  if (tactic === 'blackmail') {
    const clue = extra ? state.clues[extra] : undefined;
    if (!clue || !clue.discovered_by_player || clue.target_id !== target.char_id) {
      return [false, 'no_clue'];
    }
    target.intimidated_day = state.day;
    shiftComposure(target, clue.category === 'explicit_cult' ? -26 : -20);
    if (
      target.is_faction_leader ||
      (target.bravery >= 9 &&
        target.resilience >= 9 &&
        clue.category !== 'explicit_cult' &&
        nerve !== 'shaken' &&
        nerve !== 'cracked')
    ) {
      target.player_relation = clamp(target.player_relation - 40);
      shiftFactionRelation(state, target.layer1_faction, -12);
      markFactionQuarrel(state, target, 2);
      state.village_anger = Math.min(100, state.village_anger + 12);
      return [false, 'blackmail_backfired'];
    }
    target.player_relation = clamp(target.player_relation - 15);
    markFactionQuarrel(state, target, 1);
    return [true, 'blackmail_success'];
  }

  if (tactic === 'bluff') {
    if (
      target.is_faction_leader ||
      (target.intelligence >= 9 &&
        target.resilience >= 9 &&
        nerve !== 'shaken' &&
        nerve !== 'cracked')
    ) {
      target.player_relation = clamp(target.player_relation - 25);
      shiftComposure(target, -6);
      markFactionQuarrel(state, target, 1);
      return [false, 'bluff_failed_genius'];
    }
    const roll = randInt(1, 12) + nerveBonus;
    if (roll > target.intelligence) {
      target.player_relation = clamp(target.player_relation - 10);
      shiftComposure(target, -16);
      return [true, 'bluff_success'];
    }
    target.player_relation = clamp(target.player_relation - 15);
    shiftComposure(target, -5);
    return [false, 'bluff_failed'];
  }

  return [false, 'unknown_tactic'];
}
