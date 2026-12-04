import { applyNoteRewards, noteSatisfied } from '../rules/noteRules';
import { bedPartnerNightEffects, lastCultistSabotage } from '../rules/sabotage';
import type { Character, GameState } from '../types';
import { advanceGromovStory } from './gromovStory';
import { generateDailyIncidents } from './incidents';
import { advanceStoryDirector } from './storyDirector';

function pickOne<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function noteSenderWeights(state: GameState): [number, number, number] {
  const inf = state.faction_influence ?? {};
  let wMoon = 25.0 + 0.5 * (inf.moonshiners ?? 0);
  let wInt = 25.0 + 0.5 * (inf.intelligentsia ?? 0);
  let wCult = 20.0 + 0.35 * state.ritual_progress;
  const prev = state.active_note?.sender_faction ?? null;
  if (prev === 'moonshiners') wMoon *= 0.4;
  else if (prev === 'intelligentsia') wInt *= 0.4;
  else if (prev === 'cult') wCult *= 0.4;
  return [wMoon, wInt, wCult];
}

function weightedSender(weights: [number, number, number]): 'moonshiners' | 'intelligentsia' | 'cult' {
  const items: Array<'moonshiners' | 'intelligentsia' | 'cult'> = [
    'moonshiners',
    'intelligentsia',
    'cult',
  ];
  const total = weights[0] + weights[1] + weights[2];
  let r = Math.random() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return 'cult';
}

function generateFactionNote(state: GameState, living: Character[]): void {
  if (living.length === 0) return;

  const sender = weightedSender(noteSenderWeights(state));

  let pool: Character[];
  if (sender === 'moonshiners') {
    pool = living.filter((c) => c.layer1_faction === 'intelligentsia');
  } else if (sender === 'intelligentsia') {
    pool = living.filter((c) => c.layer1_faction === 'moonshiners');
  } else {
    const discoveredTargets = new Set(
      Object.values(state.clues)
        .filter((cl) => cl.discovered_by_player && cl.target_id)
        .map((cl) => cl.target_id),
    );
    pool = living.filter(
      (c) => c.layer2_faction !== 'cult' && discoveredTargets.has(c.char_id),
    );
  }

  if (pool.length === 0) {
    pool = living.filter((c) => c.layer1_faction !== sender && c.layer2_faction !== sender);
  }
  if (pool.length === 0) return;

  const prevKey = state.last_note_key ?? '';
  let tChar = pickOne(pool);
  for (let i = 0; i < 3; i++) {
    if (`${sender}:${tChar.char_id}` !== prevKey) break;
    tChar = pickOne(pool);
  }

  let actType = Math.random() < 0.5 ? 'arrest_kpz' : 'search_home';
  if (
    actType === 'search_home' &&
    tChar.home_clues.some((c) => c.discovered_by_player)
  ) {
    actType = 'arrest_kpz';
  }

  const actionHint =
    actType === 'arrest_kpz'
      ? 'посади в КПЗ до конца сегодняшней смены'
      : 'обыщи его(её) избу сегодня ночью (засчитывай улики, найденные после этой записки)';

  state.last_note_key = `${sender}:${tChar.char_id}`;
  state.active_note = {
    sender_faction: sender,
    day: state.day,
    target_id: tChar.char_id,
    action_type: actType,
    text: `Анонимная записка под дверью: «Убери с дороги ${tChar.name} — ${actionHint}. Мы в долгу не останемся».`,
    completed: false,
  };
}

const BULLETIN_CALM = [
  'На волне всё спокойно, товарищи: надой сдан, сепаратор работает, вечерний концерт хора отменён по погоде.',
  'Передаём сводку погоды: ночью около нуля, туман с низин. Гражданам просим не гулять у мельницы без нужды.',
];

const BULLETIN_UNJUSTIFIED = [
  'Слышим недовольные голоса трудящихся: у некоторых есть вопросы к новому начальнику смены. Спокойствие, только спокойствие.',
  'В районе ходят разговоры о произволе при дознании. Редакция напоминает: ложный донос карается.',
];

const BULLETIN_PROVEN_CULT = [
  'По нашим данным, ряд работников предприятия уличён в антиобщественной деятельности. Проверяйте печати и не принимайте подарков.',
  'Поступали сигналы о странных собраниях. Граждане, сообщайте о вечерних гуденьях в дежурную часть — не молчите.',
];

const BULLETIN_LATE_RITUAL = [
  '…пш-ш… …если вы слышите гуденье со стороны мельницы — это… пш-ш… это не трансформаторная… пш-ш…',
  'Аварийная вставка: радиоточка в третьем десятом самопроизвольно включилась ночью. Соседи слышали гуденье и пение. Не выходите.',
];

export function buildRadioBulletin(state: GameState): string | null {
  if (state.day <= 1) return null;
  let text: string;
  if (state.ritual_progress >= 70) {
    text = BULLETIN_LATE_RITUAL[state.day % BULLETIN_LATE_RITUAL.length];
  } else if ((state.unjustified_victims ?? []).length >= 1 && state.village_anger >= 45) {
    text = BULLETIN_UNJUSTIFIED[state.day % BULLETIN_UNJUSTIFIED.length];
  } else if ((state.proven_cult_ids ?? []).length >= 2) {
    text = BULLETIN_PROVEN_CULT[state.day % BULLETIN_PROVEN_CULT.length];
  } else if (state.village_anger >= 65) {
    text =
      'Радиоточка просит граждан сохранять бдительность: настроение в коллективе накалено, как кипятильник в краном уголке.';
  } else {
    text = BULLETIN_CALM[state.day % BULLETIN_CALM.length];
  }
  return `РАДИО «ЛЁН-В»: ${text}`;
}

export function evaluateNoteCompletion(state: GameState): string | null {
  const note = state.active_note;
  if (!note || note.completed) return null;
  const target = state.characters[note.target_id];
  if (!target) return null;
  if (!noteSatisfied(state, note)) return null;

  note.completed = true;
  const rewardMsg = applyNoteRewards(state, note, target.name);
  state.night_log.unshift(rewardMsg);
  state.last_note_reply = rewardMsg;
  state.last_note_reply_day = state.day;
  state.note_reply = rewardMsg;
  return rewardMsg;
}

export function applyMorningTransition(state: GameState, living: Character[]): string[] {
  const logs: string[] = [];

  const noteReward = evaluateNoteCompletion(state);
  if (noteReward) {
    logs.push(noteReward);
  }

  logs.push(...bedPartnerNightEffects(state));
  logs.push(...lastCultistSabotage(state));
  state.last_hayloft_partner_id = '';

  for (const c of Object.values(state.characters)) {
    if (c.in_kpz) {
      c.in_kpz = false;
      logs.push(`${c.name} выпущен(а) из КПЗ наутро.`);
    }
  }

  state.day += 1;
  state.active_note = null;
  generateFactionNote(state, living);

  state.calls_used_today = 0;
  state.calls_left_today = 6;
  state.call_queue = [];
  state.revolver_drawn = false;
  state.hayloft_visited_tonight = false;
  state.ammo_bought_tonight = false;
  state.council_feedback = '';

  if ((state.psycho_blackmail_stage ?? 0) >= 1) {
    logs.push(
      'НЕГЛАСНЫЙ ШЁПОТ: Ваш тайный ночной исполнитель напоминает о себе — «мы теперь в одной связке, начальник».',
    );
  }

  generateDailyIncidents(state);
  advanceGromovStory(state, logs);
  advanceStoryDirector(state, logs);

  const bulletin = buildRadioBulletin(state);
  if (bulletin) {
    logs.push(bulletin);
  }

  return logs;
}
