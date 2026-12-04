import type { GameState } from '../types';

export interface CrisisChoiceDef {
  key: string;
  label: string;
  result: string;
  effects: {
    village_anger?: number;
    ritual_progress?: number;
    vodka?: number;
    bullets?: number;
    influence?: Record<string, number>;
  };
}

const FACTIONS = new Set(['moonshiners', 'intelligentsia']);

export const CRISIS_CHOICES: Record<string, CrisisChoiceDef[]> = {
  act1_bridge_out: [
    {
      key: 'council',
      label: 'Созвать Совет: распределить работы',
      result:
        'Совет назначил бригады на ремонт сорок второго километра — люди заняты делом, страх отступил.',
      effects: { village_anger: -5, influence: { intelligentsia: 5 } },
    },
    {
      key: 'posts',
      label: 'Выставить посты на дороге',
      result:
        'Посты на размытой дороге держали сутки: люди устали и ропщут, но ритуал сорвать не удалось.',
      effects: { village_anger: 4, ritual_progress: -4 },
    },
    {
      key: 'lockdown',
      label: 'Запереть часть до прояснения',
      result: 'Часть заперта на трое суток — в посёлке зреет глухое озлобление на управление.',
      effects: { village_anger: 8 },
    },
  ],
  act1_radio_storm: [
    {
      key: 'guard',
      label: 'Ночной караул у линии',
      result:
        'Караул застукал сезонного работника с кусачками: его отколотили, обряд этой ночью сорвался.',
      effects: { ritual_progress: -4, village_anger: 2 },
    },
    {
      key: 'wait',
      label: 'Ничего не предпринимать',
      result:
        'Линию оставили в покое. Интеллигенция оценила выдержку управления — без погони за тенью.',
      effects: { influence: { intelligentsia: 4 } },
    },
  ],
  act2_bread_scare: [
    {
      key: 'vodka',
      label: 'Выдать водку из резерва под обеззараживание',
      result:
        'Водка ушла на «дезинфекцию»: паника улеглась, самогонщики довольны, но обряд продвинулся в суматохе.',
      effects: { vodka: -1, village_anger: -6, ritual_progress: 2 },
    },
    {
      key: 'flour',
      label: 'Публично показать муку и анализ',
      result: 'Открытая проверка муки у колодца успокоила людей и подняла авторитет управления.',
      effects: { influence: { intelligentsia: 6 }, village_anger: -2 },
    },
  ],
  act2_commission_rumor: [
    {
      key: 'neutral',
      label: 'Держать нейтралитет до приезда комиссии',
      result:
        'Управление промолчало на Совете — обе фракции считают его удобным, но села горечь от бездействия.',
      effects: { village_anger: 2 },
    },
    {
      key: 'intelligentsia',
      label: 'Опереться на интеллигенцию',
      result:
        'Учительница и фельдшер повели голоса: управление получило надёжный тыл, самогонщики затаили злобу.',
      effects: { influence: { intelligentsia: 8, moonshiners: -6 } },
    },
    {
      key: 'moonshiners',
      label: 'Договориться с самогонщиками',
      result:
        'Ключ голосов куплен у самогонщиков — деревня видит сделку, интеллигенция в ярости.',
      effects: { influence: { moonshiners: 8, intelligentsia: -6 } },
    },
  ],
  act3_arson_attempt: [
    {
      key: 'curfew',
      label: 'Ввести комендантский час с патрулями',
      result:
        'Патрули поймали поджигателя с канистрой: обряд задержан, но у посёлка отбита охота гулять.',
      effects: { bullets: -1, ritual_progress: -5, village_anger: 3 },
    },
    {
      key: 'interrogations',
      label: 'Массовые допросы по списку милиции',
      result: 'Допросы прошли жёстко: следы замело, но от управления шарахаются встречные.',
      effects: { ritual_progress: -3, village_anger: 5 },
    },
  ],
  act3_final_ultimatum: [
    {
      key: 'detachment',
      label: 'Отправить личный состав к печи',
      result:
        'Люди управления встали живой цепью у северной просеки — обряд сорван, доверия в посёлке больше не прибавилось.',
      effects: { ritual_progress: -6, village_anger: 2 },
    },
    {
      key: 'safe',
      label: 'Спрятать каравай в сейф как вещдок',
      result: 'Каравай с пуговицей Громова — первый настоящий вещдок по делу, теперь он под замком.',
      effects: {},
    },
  ],
};

export const CRISIS_INACTION: Record<string, [string, CrisisChoiceDef['effects']]> = {
  act1_bridge_out: [
    'Кризис прошёл без управления: люди сами ладили переправу и потеряли двух мужиков под настилом.',
    { village_anger: 8 },
  ],
  act1_radio_storm: [
    'Связь так и не восстановили: за ночь обряд шёл без помех, посёлок поверил в безнаказанность.',
    { village_anger: 6, ritual_progress: 6 },
  ],
  act2_bread_scare: [
    'Панику не гасили: толпа разгромила ларёк и побила стёкла в сельпо.',
    { village_anger: 7 },
  ],
  act2_commission_rumor: [
    'Пока управление молчало, голоса на Совете поделили самогонщики.',
    { influence: { moonshiners: 6 } },
  ],
  act3_arson_attempt: [
    'Пожарную ночь никто не дежурил: сгорел амбар и полдома Председателя.',
    { village_anger: 7, ritual_progress: 4 },
  ],
  act3_final_ultimatum: [
    'Ультиматум остался без ответа: ночью у части трижды жгли огни, обряд близок к финалу.',
    { ritual_progress: 6, village_anger: 6 },
  ],
};

export function getCrisisChoices(crisisId: string): CrisisChoiceDef[] {
  return CRISIS_CHOICES[crisisId] ?? [];
}

function clampState(state: GameState): void {
  state.village_anger = Math.max(0, Math.min(100, Math.trunc(state.village_anger)));
  state.ritual_progress = Math.max(0, Math.min(state.ritual_max, Math.trunc(state.ritual_progress)));
  state.vodka = Math.max(0, Math.trunc(state.vodka));
  state.bullets = Math.max(0, Math.trunc(state.bullets));
}

function applyEffects(state: GameState, effects: CrisisChoiceDef['effects'] | undefined): void {
  if (!effects) return;
  if (effects.village_anger !== undefined) state.village_anger += effects.village_anger;
  if (effects.ritual_progress !== undefined) state.ritual_progress += effects.ritual_progress;
  if (effects.vodka !== undefined) state.vodka += effects.vodka;
  if (effects.bullets !== undefined) state.bullets += effects.bullets;
  if (effects.influence) {
    for (const [faction, delta] of Object.entries(effects.influence)) {
      if (FACTIONS.has(faction)) {
        state.faction_influence[faction] = Math.max(
          0,
          (state.faction_influence[faction] ?? 0) + delta,
        );
      }
    }
  }
  clampState(state);
}

export function resolveCrisis(state: GameState, crisisId: string, choiceKey: string): string | null {
  const choices = CRISIS_CHOICES[crisisId] ?? [];
  if ((state.pending_crisis_id ?? '') !== crisisId) return null;
  const choice = choices.find((c) => c.key === choiceKey);
  if (!choice) return null;
  applyEffects(state, choice.effects);
  const result = choice.result ?? '';
  state.gromov_notes.push(`[Кризис] ${result}`);
  state.pending_crisis_id = '';
  state.pending_crisis_text = '';
  return result;
}

export function ignorePendingCrisis(state: GameState): string | null {
  const crisisId = state.pending_crisis_id ?? '';
  if (!crisisId) return null;
  const [result, effects] = CRISIS_INACTION[crisisId] ?? [
    'Кризис прошёл без участия управления.',
    { village_anger: 6 },
  ];
  applyEffects(state, effects);
  state.gromov_notes.push(`[Кризис — бездействие] ${result}`);
  state.pending_crisis_id = '';
  state.pending_crisis_text = '';
  return result;
}
