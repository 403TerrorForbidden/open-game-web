import type { Character, GameState, NerveState } from '../types';

export function hasId(arr: string[] | undefined | null, id: string): boolean {
  return Array.isArray(arr) && arr.includes(id);
}

export function addUniqueId(arr: string[], id: string): boolean {
  if (!arr.includes(id)) {
    arr.push(id);
    return true;
  }
  return false;
}

export function clamp(val: number, low = -100, high = 100): number {
  return Math.max(low, Math.min(high, val));
}

export function getLivingResidents(state: GameState): Character[] {
  return Object.values(state.characters).filter((c) => c.alive && !c.exiled);
}

export function getFactionMembers(state: GameState, faction: string): Character[] {
  return getLivingResidents(state).filter((c) => c.layer1_faction === faction);
}

export function getDominantFaction(state: GameState): string | null {
  const inf = state.faction_influence ?? { moonshiners: 0, intelligentsia: 0 };
  const mInf = inf.moonshiners ?? 0;
  const iInf = inf.intelligentsia ?? 0;
  if (mInf >= 30 && mInf >= iInf + 10) return 'moonshiners';
  if (iInf >= 30 && iInf >= mInf + 10) return 'intelligentsia';
  return null;
}

export function isFactionHostile(state: GameState, faction: string): boolean {
  if (faction !== 'moonshiners' && faction !== 'intelligentsia') return false;
  if (state.faction_betrayed?.[faction]) return true;
  const members = getFactionMembers(state, faction);
  if (members.length === 0) return false;
  const avgRel = members.reduce((s, c) => s + c.player_relation, 0) / members.length;
  const leaderHostile = members.some((c) => c.is_faction_leader && c.player_relation <= -20);
  return leaderHostile || avgRel <= -15;
}

export function markFactionQuarrel(state: GameState, target: Character, severity = 1): void {
  const f = target.layer1_faction;
  if (f !== 'moonshiners' && f !== 'intelligentsia') return;
  if (!state.faction_betrayed) {
    state.faction_betrayed = { moonshiners: false, intelligentsia: false };
  }
  if (severity >= 2 || target.is_faction_leader || target.player_relation <= -25) {
    if ((state.faction_influence?.[f] ?? 0) >= 30) {
      state.faction_betrayed[f] = true;
    }
  }
}

export function shiftFactionRelation(state: GameState, faction: string, delta: number): void {
  if (faction === 'civilian') return;
  const rival =
    faction === 'moonshiners' ? 'intelligentsia' : faction === 'intelligentsia' ? 'moonshiners' : null;
  for (const c of getLivingResidents(state)) {
    if (c.layer1_faction === faction) {
      c.player_relation = clamp(c.player_relation + delta);
    } else if (rival && c.layer1_faction === rival && delta > 0) {
      c.player_relation = clamp(c.player_relation - Math.max(3, Math.floor(delta / 2)));
    }
  }
}

export function getTrustTierLabel(relation: number): string {
  if (relation >= 60) return 'Свой человек';
  if (relation >= 35) return 'Доверяет';
  if (relation >= 15) return 'Расположен';
  if (relation >= -10) return 'Настороже';
  return 'Враждебен';
}

export function updateNerveState(char: Character): NerveState {
  const comp = clamp(Math.trunc(char.composure ?? 100), 0, 100);
  char.composure = comp;
  if (comp >= 70) char.nerve_state = 'calm';
  else if (comp >= 40) char.nerve_state = 'tense';
  else if (comp >= 15) char.nerve_state = 'shaken';
  else char.nerve_state = 'cracked';
  return char.nerve_state;
}

export function shiftComposure(char: Character, delta: number): NerveState {
  const cur = Math.trunc(char.composure ?? 100);
  let eff: number;
  if (delta < 0) {
    const resFactor = Math.max(0.55, 1.15 - char.resilience * 0.05);
    eff = Math.min(-2, Math.round(delta * resFactor));
  } else {
    eff = delta;
  }
  char.composure = clamp(cur + eff, 0, 100);
  return updateNerveState(char);
}

export function getNerveTierLabel(nerveState: string): string {
  switch (nerveState) {
    case 'calm':
      return 'Спокоен';
    case 'tense':
      return 'Напряжён';
    case 'shaken':
      return 'Дрогнул';
    case 'cracked':
      return 'Надломлен';
    default:
      return 'Спокоен';
  }
}

export function canOvercomeIntimidation(state: GameState, char: Character): [boolean, string] {
  if (!char.intimidated_by_cult) return [true, ''];

  const hasProven = (state.proven_cult_ids?.length ?? 0) >= 1;
  const hasEnforcement = Object.values(state.characters).some(
    (c) => c.in_kpz || ((!c.alive || c.exiled) && c.layer2_faction === 'cult'),
  );
  const hasGunForce = Boolean(state.revolver_drawn && (state.bullets ?? 0) > 0);
  const flags = char.memory_flags ?? [];
  const pledgeGiven = flags.includes(`reassure_pledge:${char.char_id}`);

  if ((hasProven || hasEnforcement) && char.player_relation >= 20) return [true, 'proof'];
  if (char.player_relation >= 45 && pledgeGiven) return [true, 'deep_trust'];
  if (char.player_relation >= 35 && hasGunForce && pledgeGiven) return [true, 'armed_backing'];

  if (char.player_relation < 20) {
    return [
      false,
      'Пока я вам совсем не доверяю... Нам хотя бы нужно человеческое доверие (20+) и доказательство, что вы умеете зажимать сектантов.',
    ];
  }
  if (!(hasProven || hasEnforcement)) {
    return [
      false,
      'Одни слова не защитят от топора ночью! Покажите делом — посадите подозреваемого в КПЗ, предъявите железобетонную улику или закрепите доверие (45+ и повторная встреча).',
    ];
  }
  return [
    false,
    'Мне ещё нужно убедиться, что вы не отступите... Приходите ещё раз, когда страсти чуть улягутся.',
  ];
}
