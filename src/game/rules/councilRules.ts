import type { GameState } from '../types';
import {
  getDominantFaction,
  getFactionMembers,
  getLivingResidents,
  hasId,
  isFactionHostile,
} from './relations';

export interface CouncilBalance {
  total: number;
  moonshiners_inf: number;
  intelligentsia_inf: number;
  moonshiners_power: number;
  intelligentsia_power: number;
  dominant: string | null;
  dominant_hostile: boolean;
  coerced_count: number;
}

export interface CouncilStanding {
  total: number;
  support: number;
  against: number;
  needed: number;
  can_exile: boolean;
  game_over_shame: boolean;
  dominant_faction: string | null;
  ousted_by_faction: string | null;
}

export function getCouncilBalance(state: GameState): CouncilBalance {
  const living = getLivingResidents(state);
  const total = living.length;
  const inf = state.faction_influence ?? { moonshiners: 0, intelligentsia: 0 };
  const mInf = inf.moonshiners ?? 0;
  const iInf = inf.intelligentsia ?? 0;
  const dominant = getDominantFaction(state);
  const coerced = state.coerced_ids ?? [];

  const mMembers = living.filter((c) => c.layer1_faction === 'moonshiners');
  const iMembers = living.filter((c) => c.layer1_faction === 'intelligentsia');
  const cMembers = living.filter((c) => c.layer1_faction === 'civilian');

  let mPower = mMembers.length + Math.floor(mInf / 20);
  let iPower = iMembers.length + Math.floor(iInf / 20);
  if (dominant === 'moonshiners') {
    mPower += cMembers.filter((c) => hasId(coerced, c.char_id)).length;
  } else if (dominant === 'intelligentsia') {
    iPower += cMembers.filter((c) => hasId(coerced, c.char_id)).length;
  }

  const livingIds = new Set(living.map((c) => c.char_id));
  return {
    total,
    moonshiners_inf: mInf,
    intelligentsia_inf: iInf,
    moonshiners_power: mPower,
    intelligentsia_power: iPower,
    dominant,
    dominant_hostile: Boolean(dominant && isFactionHostile(state, dominant)),
    coerced_count: coerced.filter((cid) => livingIds.has(cid)).length,
  };
}

export function checkCouncilStanding(state: GameState): CouncilStanding {
  const living = getLivingResidents(state);
  const total = living.length;
  if (total === 0) {
    return {
      total: 0,
      support: 0,
      against: 0,
      needed: 1,
      can_exile: false,
      game_over_shame: false,
      dominant_faction: null,
      ousted_by_faction: null,
    };
  }

  const needed = Math.floor((2 * total + 2) / 3);
  const supportIds = new Set(
    living
      .filter((c) => c.player_relation >= (c.intimidated_by_cult ? 55 : 35))
      .map((c) => c.char_id),
  );
  const againstIds = new Set(living.filter((c) => c.player_relation <= -35).map((c) => c.char_id));

  const dominant = getDominantFaction(state);
  let oustedBy: string | null = null;
  const coerced = state.coerced_ids ?? [];

  if (dominant) {
    const hostile = isFactionHostile(state, dominant);
    const domInf = state.faction_influence?.[dominant] ?? 0;
    const swayedPool = living
      .filter(
        (c) =>
          c.layer1_faction === dominant ||
          hasId(coerced, c.char_id) ||
          (c.layer1_faction === 'civilian' && c.player_relation < 45) ||
          c.player_relation < 25,
      )
      .sort((a, b) => {
        const aCiv = a.layer1_faction === 'civilian' ? 0 : 1;
        const bCiv = b.layer1_faction === 'civilian' ? 0 : 1;
        if (aCiv !== bCiv) return aCiv - bCiv;
        return a.player_relation - b.player_relation;
      });

    if (hostile) {
      for (const c of living) {
        if (c.layer1_faction === dominant || hasId(coerced, c.char_id)) {
          againstIds.add(c.char_id);
          supportIds.delete(c.char_id);
        }
      }
      let extraSway = Math.max(2, Math.floor((domInf + 9) / 10));
      for (const c of swayedPool) {
        if (againstIds.size >= needed || extraSway <= 0) break;
        if (!againstIds.has(c.char_id)) {
          againstIds.add(c.char_id);
          supportIds.delete(c.char_id);
          extraSway -= 1;
        }
      }
      if (againstIds.size >= needed) {
        oustedBy = dominant;
      }
    } else {
      const domMembers = living.filter((c) => c.layer1_faction === dominant);
      if (
        domMembers.length > 0 &&
        domMembers.reduce((s, c) => s + c.player_relation, 0) / domMembers.length >= 12
      ) {
        for (const c of living) {
          if (c.layer1_faction === dominant || hasId(coerced, c.char_id)) {
            supportIds.add(c.char_id);
            againstIds.delete(c.char_id);
          }
        }
      }
    }
  }

  return {
    total,
    support: supportIds.size,
    against: againstIds.size,
    needed,
    can_exile: supportIds.size >= needed && !state.council_exile_used,
    game_over_shame: againstIds.size >= needed,
    dominant_faction: dominant,
    ousted_by_faction: oustedBy,
  };
}

export function computeVillageEpilogue(state: GameState): [string, string] {
  const dom = getDominantFaction(state);
  const inf = state.faction_influence ?? { moonshiners: 0, intelligentsia: 0 };
  const mAlive = getFactionMembers(state, 'moonshiners').length;
  const iAlive = getFactionMembers(state, 'intelligentsia').length;

  if (
    dom === 'intelligentsia' ||
    (dom === null && (inf.intelligentsia ?? 0) >= (inf.moonshiners ?? 0) + 15 && iAlive >= 2)
  ) {
    return [
      'СУДЬБА ПОСЁЛКА: СОВЕТ ПОД РУКОЙ ИНТЕЛЛИГЕНЦИИ',
      'После разгрома секты большинство в сельсовете взяла местная интеллигенция. ' +
        'Отчёты привели в порядок, архив и медпункт отстояли перед районом, а «Зарю-12» оформили ' +
        'как опытный селекционный пункт. В селе сухо и строго, хоть трактористы и ворчат на новые порядки.',
    ];
  }
  if (
    dom === 'moonshiners' ||
    (dom === null && (inf.moonshiners ?? 0) >= (inf.intelligentsia ?? 0) + 15 && mAlive >= 2)
  ) {
    return [
      'СУДЬБА ПОСЁЛКА: ВОЛЬНИЦА САМОГОНЩИКОВ',
      'Культ выжжен, но реальная власть в Совете перешла к подпольной артели самогонщиков. ' +
        'На складские недостачи в районе закрыли глаза, по зимнику пошли бочки первача, а новый участковый ' +
        'живёт по негласному уговору с местными воротилами: в посёлке сытно, но закон теперь свой.',
    ];
  }
  return [
    'СУДЬБА ПОСЁЛКА: ХРУПКОЕ РАВНОВЕСИЕ',
    'Ни одна группировка не сумела подмять сельсовет под себя. Зима обещает быть тяжёлой, ' +
      'но совхоз устоял: поля засеяны, люди поглядывают друг на друга с оглядкой, а спорные вопросы ' +
      'по-прежнему решаются на общем сходе без диктата одной клики.',
  ];
}
