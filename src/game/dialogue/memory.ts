import { NERVE_MODIFIER_LINES, pickSilenceLine } from '../data/topics';
import { pickRandom } from '../data/voices';
import { isCultGenius } from '../rules/contradictions';
import { shiftComposure, updateNerveState } from '../rules/relations';
import { willCoverFor } from '../rules/testimonyRules';
import type { Character, GameState } from '../types';

export { isCultGenius, markFactDebunked } from '../rules';

const DIRECTIONS: Record<number, string> = {
  1: 'на запад',
  2: 'на север',
  3: 'на восток',
};
const DISINFO_CHANCE = 0.45;

export function ensureMemoryFlags(visitor: Character): string[] {
  if (!Array.isArray(visitor.memory_flags)) {
    visitor.memory_flags = [];
  }
  return visitor.memory_flags;
}

export function nerveFlavor(char: Character): string {
  const nerve = updateNerveState(char);
  if (nerve === 'calm') return '';
  if (nerve === 'cracked' && Math.random() < 0.25) {
    return pickSilenceLine(nerve);
  }
  const pool = NERVE_MODIFIER_LINES[nerve] ?? [];
  if (pool.length === 0) return '';
  return `(${pickRandom(pool)})`;
}

function bumpPressure(visitor: Character): number {
  const flags = ensureMemoryFlags(visitor);
  for (let i = 0; i < flags.length; i++) {
    const flag = flags[i];
    if (flag.startsWith('press_total=')) {
      const parsed = Number.parseInt(flag.slice('press_total='.length), 10);
      const n = Number.isFinite(parsed) ? parsed + 1 : 1;
      flags[i] = `press_total=${n}`;
      return n;
    }
  }
  flags.push('press_total=1');
  return 1;
}

export function registerPressure(visitor: Character): string | null {
  if (visitor.layer2_faction !== 'cult') return null;
  const n = bumpPressure(visitor);
  if (n < 3) return null;
  if (isCultGenius(visitor)) {
    return '(Пауза — и безупречный, почти скучающий ответ.)';
  }
  if (visitor.layer2_role === 'Младший брат' && n >= 5) {
    const nerve = updateNerveState(visitor);
    if (nerve === 'shaken' || nerve === 'cracked') {
      shiftComposure(visitor, -4);
      return '(Собеседник осекается на полуслове и зачем-то вытирает лад о фартук.)';
    }
  }
  if (n >= 6) {
    return '(Ответ идёт слишком гладко — как заученный наизусть.)';
  }
  return pickSilenceLine(updateNerveState(visitor));
}

export function findCloseInTrouble(state: GameState, visitor: Character): Character | null {
  const closeIds = [...visitor.friend_ids, ...(visitor.love_id ? [visitor.love_id] : [])];
  for (const cid of closeIds) {
    const peer = state.characters[cid];
    if (peer && (!peer.alive || peer.exiled || peer.in_kpz)) {
      return peer;
    }
  }
  return null;
}

function geniusDisinfoFact(state: GameState, speaker: Character, tag: string): string | null {
  if (Math.random() >= DISINFO_CHANCE) return null;
  const day = Math.max(0, state.day - 1);
  const half = Math.random() < 0.5 ? 1 : 2;
  const suspects = Object.values(state.characters).filter(
    (c) =>
      c.layer2_faction !== 'cult' &&
      c.char_id !== speaker.char_id &&
      c.alive &&
      !c.exiled &&
      !c.in_kpz,
  );
  if (suspects.length === 0) return null;
  const target = pickRandom(suspects);
  const ray = target.house_ray || (Math.floor(Math.random() * 3) + 1);
  const label = `выходил(а) со двора ${DIRECTIONS[ray] ?? 'в сторону леса'}`;
  const fid = `disinfo_${speaker.char_id}_${target.char_id}_d${day}_h${half}`;
  if (state.facts.some((f) => f.fact_id === fid)) return null;

  state.facts.push({
    fact_id: fid,
    speaker_id: speaker.char_id,
    subject_id: target.char_id,
    day,
    half,
    ray,
    location_type: 'sighting',
    summary: `[${tag}: ${speaker.name}] В ${half}-ю пол. ночи ${target.name} ${label}`,
    is_lie: true,
    doubt: 1,
  });
  return `В ${half}-ю пол. ночи ${target.name} ${label}.`;
}

export function extractSightingFact(
  state: GameState,
  speaker: Character,
  tag: string,
): string | null {
  for (let i = speaker.known_sightings.length - 1; i >= 0; i--) {
    const s = speaker.known_sightings[i];
    const target = state.characters[s.target_id];
    if (!target || target.char_id === speaker.char_id) continue;
    if (willCoverFor(speaker, target, state.proven_cult_ids)) continue;

    const fid = `dlg_${speaker.char_id}_${target.char_id}_d${s.day}_h${s.half}`;
    if (state.facts.some((f) => f.fact_id === fid)) continue;

    state.facts.push({
      fact_id: fid,
      speaker_id: speaker.char_id,
      subject_id: target.char_id,
      day: s.day,
      half: s.half,
      ray: s.ray,
      location_type: 'sighting',
      summary: `[${tag}: ${speaker.name}] В ${s.half}-ю пол. ночи ${target.name} ${s.location_label}`,
      is_lie: false,
      doubt: 0,
    });
    return `В ${s.half}-ю пол. ночи ${target.name} ${s.location_label}.`;
  }
  if (isCultGenius(speaker)) {
    return geniusDisinfoFact(state, speaker, tag);
  }
  return null;
}

export function psychoWhisper(state: GameState, psycho: Character): string | null {
  if (psycho.layer2_faction !== 'psycho' || !psycho.alive) return null;
  if (psycho.composure > 70 && psycho.nerve_state === 'calm') return null;

  const flags = ensureMemoryFlags(psycho);
  const key = `psycho_whisper_d${state.day}`;
  if (flags.includes(key)) return null;

  const cultists = Object.values(state.characters).filter(
    (c) => c.layer2_faction === 'cult' && c.alive && !isCultGenius(c),
  );
  if (cultists.length === 0) return null;

  flags.push(key);
  psycho.psychic_visits = (psycho.psychic_visits ?? 0) + 1;
  shiftComposure(psycho, -8);
  const target = pickRandom(cultists);
  return (
    `«${target.name}... ${target.name} пахнет свечками и сырой землёй. ` +
    'Вы чувствуете? Оно у него из-под ногтей печёт.»'
  );
}
