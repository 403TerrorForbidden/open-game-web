import type { AnonymousNote, GameState } from '../types';
import { shiftFactionRelation } from './relations';

const FACTION_NAMES: Record<string, string> = {
  moonshiners: 'Артель самогонщиков',
  intelligentsia: 'Кружок интеллигенции',
  cult: 'Доброжелатели',
};

export function noteSatisfied(state: GameState, note: AnonymousNote): boolean {
  const target = state.characters[note.target_id];
  if (!target) return false;
  if (note.action_type === 'arrest_kpz') {
    return Boolean(target.in_kpz);
  }
  if (note.action_type === 'search_home') {
    const noteDay = note.day ?? 0;
    return target.home_clues.some(
      (c) => c.discovered_by_player && ((c.day ?? 0) === 0 || (c.day ?? 0) >= noteDay),
    );
  }
  return false;
}

export function applyNoteRewards(
  state: GameState,
  note: AnonymousNote,
  targetName: string,
): string {
  shiftFactionRelation(state, note.sender_faction, 18);
  if (note.sender_faction === 'moonshiners' || note.sender_faction === 'intelligentsia') {
    const curInf = state.faction_influence[note.sender_faction] ?? 0;
    state.faction_influence[note.sender_faction] = Math.min(100, curInf + 15);
  }
  state.vodka += 1;
  const fname = FACTION_NAMES[note.sender_faction] ?? 'Доброжелатели';
  if (note.sender_faction === 'moonshiners' || note.sender_faction === 'intelligentsia') {
    const lev = `${fname} усилились в Совете после вашего содействия по ${targetName}.`;
    if (!state.council_leverage_notes.includes(lev)) {
      state.council_leverage_notes.push(lev);
    }
  }
  return (
    `ОТВЕТ НА ЗАПИСКУ (${fname}): «Слово держишь, начальник! ` +
    `Оставили у порога бутылку первача и замолвим за тебя словечко на Совете».`
  );
}
