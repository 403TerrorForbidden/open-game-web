import type { Character, StatementFact } from '../types';

export const GENIUS_ROLE = 'Глава Культа';

export function isCultGenius(char: Character): boolean {
  return char.layer2_faction === 'cult' && char.layer2_role === GENIUS_ROLE;
}

export function geniusSpeakerIds(characters: Record<string, Character>): Set<string> {
  const out = new Set<string>();
  for (const [cid, c] of Object.entries(characters)) {
    if (isCultGenius(c)) out.add(cid);
  }
  return out;
}

export function exposedGeniusLiars(
  facts: StatementFact[],
  characters: Record<string, Character>,
): Set<string> {
  const geniusIds = geniusSpeakerIds(characters);
  const out = new Set<string>();
  for (const f of facts) {
    if (f.is_lie && f.doubt === 2 && geniusIds.has(f.speaker_id)) {
      out.add(f.speaker_id);
    }
  }
  return out;
}

export function checkFactsContradiction(f1: StatementFact, f2: StatementFact): boolean {
  if (f1.subject_id !== f2.subject_id || f1.day !== f2.day || f1.half !== f2.half) {
    return false;
  }
  if (f1.location_type !== f2.location_type) return true;
  if (f1.ray !== 0 && f2.ray !== 0 && f1.ray !== f2.ray) return true;
  return false;
}

export function findContradictionPairsForChar(
  facts: StatementFact[],
  charId: string,
  characters?: Record<string, Character>,
): [StatementFact, StatementFact][] {
  let rel = facts.filter(
    (f) => f.subject_id === charId && f.doubt !== 2 && !f.compromised,
  );
  if (characters) {
    const geniusIds = geniusSpeakerIds(characters);
    const exposed = exposedGeniusLiars(facts, characters);
    const immune = new Set<string>();
    for (const gid of geniusIds) {
      if (!exposed.has(gid)) immune.add(gid);
    }
    rel = rel.filter((f) => !immune.has(f.speaker_id));
  }

  const pairs: [StatementFact, StatementFact][] = [];
  const seenKeys = new Set<string>();
  for (let i = 0; i < rel.length; i++) {
    for (let j = i + 1; j < rel.length; j++) {
      const f1 = rel[i];
      const f2 = rel[j];
      if (checkFactsContradiction(f1, f2)) {
        const key = `${f1.day}:${f1.half}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          pairs.push([f1, f2]);
        }
      }
    }
  }
  return pairs;
}
