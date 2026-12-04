import { getRitualStageInfo } from '../rules/ritualRules';
import type { Character, GameState } from '../types';
import type { NightScheduleMap } from './schedules';

function villageFearBonus(state: GameState): [number, string | null] {
  const residents = Object.values(state.characters).filter((c) => c.alive && !c.exiled);
  const intimidated = residents.filter((c) => c.intimidated_by_cult).length;
  const broken = residents.filter(
    (c) => c.nerve_state === 'shaken' || c.nerve_state === 'cracked',
  ).length;

  let level = 0;
  if (intimidated >= 1 || broken >= 2) level = 1;
  if (intimidated >= 3 || broken >= 4 || (state.act >= 3 && intimidated >= 2)) level = 2;

  if (level === 0) return [0, null];
  const note =
    level === 2
      ? 'Страх ходит по дворам, и обряд пьёт его жадно (+4%).'
      : 'Страх шепчется по дворам — обряд ускоряется (+2%).';
  return [2 * level, note];
}

export function simulateRitualProgress(
  state: GameState,
  schedules: NightScheduleMap,
  living: Character[],
): [string[], boolean] {
  const logs: string[] = [];
  const [prevStage] = getRitualStageInfo(state.ritual_progress);

  const roleWeights: Record<string, number> = {
    'Глава Культа': 10,
    'Брат Колобок': 6,
    'Младший брат': 4,
  };
  const activeCultWalkers: Character[] = [];
  let gain = 0;

  for (const c of living) {
    if (c.layer2_faction !== 'cult' || c.in_kpz) continue;
    const charSched = schedules[c.char_id] ?? {};
    const h1Loc = charSched[1]?.[1] ?? 'home';
    const h2Loc = charSched[2]?.[1] ?? 'home';
    if (
      h1Loc === 'shrine' ||
      h1Loc === 'bakery' ||
      h1Loc === 'glade' ||
      h2Loc === 'shrine' ||
      h2Loc === 'bakery' ||
      h2Loc === 'glade'
    ) {
      activeCultWalkers.push(c);
      gain += roleWeights[c.layer2_role] ?? 2;
    }
  }

  let desperationMode = false;
  if (activeCultWalkers.length === 1 && (state.ritual_progress >= 70 || state.day >= 8)) {
    gain = Math.max(gain, 6);
    desperationMode = true;
  } else if (state.day >= 7 && activeCultWalkers.length >= 2) {
    gain = Math.min(20, gain + 2);
  }

  const [fearBonus, fearNote] = villageFearBonus(state);
  if (gain > 0) {
    gain = Math.min(20, gain + fearBonus);
    state.ritual_progress = Math.min(state.ritual_max, state.ritual_progress + gain);
    logs.push(
      `Ночью над тайгой замечен дым и отсвет огня (участников сходки: ${activeCultWalkers.length}). ` +
        `Обряд продвинулся (+${gain}%).`,
    );
    if (desperationMode) {
      logs.push('Оставшийся сектант действует в отчаянии и спешке — замечено яркое зарево!');
    }
    if (fearNote) {
      logs.push(fearNote);
    }
  } else {
    logs.push('Ночью лесное капище пустовало — обряд не продвинулся ни на процент.');
  }

  const [newStage, newStageName] = getRitualStageInfo(state.ritual_progress);
  if (newStage > prevStage) {
    logs.push(`ТРЕВОГА В СЕЛЕ! Наступил новый этап обряда: «${newStageName}».`);
  }
  return [logs, desperationMode];
}
