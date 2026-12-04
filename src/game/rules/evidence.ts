import type { Character, GameState, StatementFact } from '../types';
import { isCultGenius } from './contradictions';
import { grantKeyIfTrusted } from './keyAccess';
import {
  addUniqueId,
  clamp,
  hasId,
  markFactionQuarrel,
  shiftFactionRelation,
} from './relations';

function factContradictsHiddenLie(fact: StatementFact, lie: StatementFact): boolean {
  if (fact.subject_id !== lie.subject_id || fact.day !== lie.day || fact.half !== lie.half) {
    return false;
  }
  if (fact.location_type === 'home' || fact.location_type === 'kpz' || fact.location_type === 'dead') {
    return true;
  }
  if (fact.ray !== 0 && lie.ray !== 0 && fact.ray !== lie.ray) {
    return true;
  }
  return false;
}

export function markFactDebunked(state: GameState, factId: string): boolean {
  for (const f of state.facts) {
    if (f.fact_id === factId) {
      f.doubt = 2;
      f.is_lie = true;
      return true;
    }
  }
  return false;
}

export function sweepFalseStatements(state: GameState): string[] {
  const logs: string[] = [];
  const authorities = new Set([...Object.keys(state.detectives), 'patrol']);
  for (const lie of state.facts) {
    if (!lie.is_lie || lie.doubt !== 1 || lie.location_type !== 'sighting') continue;
    const speaker = state.characters[lie.speaker_id];
    if (!speaker || !isCultGenius(speaker)) continue;
    const contradicted = state.facts.some(
      (fact) => authorities.has(fact.speaker_id) && factContradictsHiddenLie(fact, lie),
    );
    if (contradicted && markFactDebunked(state, lie.fact_id)) {
      const subject = state.characters[lie.subject_id];
      const subjName = subject ? subject.name : 'житель';
      logs.push(
        `ЭКСПЕРТИЗА ПОКАЗАНИЙ: рапорты опровергают слова ${speaker.name} про ${subjName} (${lie.half}-я пол. ночи дня ${lie.day}) — показание признано ложным.`,
      );
    }
  }
  return logs;
}

export function handOverClue(state: GameState, recipient: Character, clueId: string): string {
  const clue = state.clues[clueId];
  if (!clue || !clue.discovered_by_player) return 'invalid_clue';

  const victim = state.characters[clue.target_id];
  if (!victim) return 'invalid_clue';

  delete state.clues[clueId];

  if (recipient.char_id === victim.char_id) {
    recipient.player_relation = clamp(recipient.player_relation + 22);
    grantKeyIfTrusted(recipient);
    return 'returned_to_owner';
  }

  const factionNames: Record<string, string> = {
    moonshiners: 'Самогонщики',
    intelligentsia: 'Интеллигенция',
  };

  if (recipient.layer1_faction !== 'civilian') {
    const recF = recipient.layer1_faction;
    if (recF === victim.layer1_faction) {
      recipient.player_relation = clamp(recipient.player_relation - 14);
      shiftFactionRelation(state, recF, -10);
      state.faction_influence[recF] = Math.max(0, (state.faction_influence[recF] ?? 0) - 8);
      markFactionQuarrel(state, recipient, 2);
      return 'backfired_own_clan';
    }

    const rivalF = recF === 'moonshiners' ? 'intelligentsia' : 'moonshiners';
    const gain = victim.layer1_faction !== 'civilian' ? 24 : 18;
    state.faction_influence[recF] = Math.min(100, (state.faction_influence[recF] ?? 0) + gain);
    if (victim.layer1_faction === rivalF) {
      state.faction_influence[rivalF] = Math.max(0, (state.faction_influence[rivalF] ?? 0) - 10);
    }
    addUniqueId(state.coerced_ids, victim.char_id);
    victim.player_relation = clamp(victim.player_relation - 14);
    recipient.player_relation = clamp(recipient.player_relation + 20);
    shiftFactionRelation(state, recF, +12);
    const fname = factionNames[recF] ?? recF;
    const note = `${fname} прижали ${victim.name} переданной уликой (${clue.title.slice(0, 36)}).`;
    if (!state.council_leverage_notes.includes(note)) {
      state.council_leverage_notes.push(note);
    }
    return 'given_to_rival_clan';
  }

  recipient.player_relation = clamp(recipient.player_relation + 8);
  return 'given_to_civilian';
}

export function canJustifyExecution(state: GameState, target: Character): [boolean, string] {
  if (hasId(state.proven_cult_ids, target.char_id)) return [true, 'proven_cult'];

  const hasVerifiedExplicit = Object.values(state.clues).some(
    (cl) =>
      cl.discovered_by_player &&
      cl.target_id === target.char_id &&
      cl.category === 'explicit_cult' &&
      !cl.is_planted &&
      cl.verified_by_archivist !== false,
  );
  if (hasVerifiedExplicit) return [true, 'direct_evidence'];

  if (state.ritual_progress >= 75 && hasId(state.contradiction_targets, target.char_id)) {
    return [true, 'emergency_contradiction'];
  }

  return [false, 'no_legal_grounds'];
}
