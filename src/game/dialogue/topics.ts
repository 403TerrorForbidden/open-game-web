import { PERSONAL_ARCS } from '../data/arcs';
import { ARC_STAGE_PROMPTS, BASE_TOPICS_BY_CHAR, type TopicBranch } from '../data/topics';
import { CULT_TRAIT_CATALOG } from '../data/voices';
import { updateNerveState } from '../rules/relations';
import type { Character, DialogueTopic, GameState } from '../types';
import { findCloseInTrouble } from './memory';

export interface VisitState {
  topics: Set<string>;
  branches: Set<string>;
  rewarded: Set<string>;
  turns: number;
  tone: string;
}

export function getProbeBranchesLeft(
  visitor: Character,
  visitState: VisitState,
  ensureFlagsFn: (v: Character) => string[],
): TopicBranch[] {
  const spec = BASE_TOPICS_BY_CHAR[visitor.char_id] ?? BASE_TOPICS_BY_CHAR.chairman;
  const flags = new Set(ensureFlagsFn(visitor));
  const vbranches = visitState.branches;
  return spec.slot1_branches.filter((b) => {
    const bkey = `probe:${visitor.char_id}:${b.id}`;
    return !flags.has(bkey) && !vbranches.has(bkey);
  });
}

export function buildContextualTopics(
  state: GameState,
  visitor: Character | null,
  visitState: VisitState | null,
  hasRewardedFn: (v: Character, key: string) => boolean,
  ensureFlagsFn: (v: Character) => string[],
): DialogueTopic[] {
  if (!visitor) {
    return [
      {
        topic_id: 'empty_1',
        button_label: '1. Вызовите жителя по Телефону',
        full_title: 'Ожидание',
        prompt_text: 'Нет посетителя',
        cost: 0,
        min_relation: -100,
        is_new: false,
      },
      {
        topic_id: 'empty_2',
        button_label: '2. Осмотрите стол [S]',
        full_title: 'Ожидание',
        prompt_text: 'Нет посетителя',
        cost: 0,
        min_relation: -100,
        is_new: false,
      },
      {
        topic_id: 'empty_3',
        button_label: '3. Личное дело в Журнале',
        full_title: 'Ожидание',
        prompt_text: 'Нет посетителя',
        cost: 0,
        min_relation: -100,
        is_new: false,
      },
    ];
  }

  const vstate: VisitState = visitState ?? {
    topics: new Set(),
    branches: new Set(),
    rewarded: new Set(),
    turns: 0,
    tone: 'neutral',
  };
  const topics: DialogueTopic[] = [];
  const baseSpec = BASE_TOPICS_BY_CHAR[visitor.char_id] ?? BASE_TOPICS_BY_CHAR.chairman;
  const asked = new Set(visitor.asked_topics ?? []);
  const vtopics = vstate.topics;
  updateNerveState(visitor);

  if (visitor.unlocked_bg_stage < 1) {
    topics.push({
      topic_id: `intro:${visitor.char_id}`,
      button_label: 'Кто вы и как оказались здесь?',
      full_title: 'Личное знакомство и положение в «Заре-12»',
      prompt_text: `${visitor.name}, расскажите прямо: как давно вы в посёлке и чем занимались до октября?`,
      cost: 0,
      min_relation: -100,
      is_new: true,
    });
  } else if (getProbeBranchesLeft(visitor, vstate, ensureFlagsFn).length > 0) {
    const t1Id = `probe:${visitor.char_id}`;
    const t1New = !asked.has(t1Id) && !vtopics.has(t1Id);
    topics.push({
      topic_id: t1Id,
      button_label: baseSpec.slot1_label,
      full_title: baseSpec.slot1_title,
      prompt_text: baseSpec.slot1_prompt,
      cost: 0,
      min_relation: -100,
      is_new: t1New,
    });
  } else {
    const fId = `followup:${visitor.char_id}:d${state.day}`;
    const troublePeer = findCloseInTrouble(state, visitor);
    let lbl: string;
    if (troublePeer) {
      lbl = `О судьбе: ${troublePeer.name.split(' ')[0]}`;
    } else if (visitor.nerve_state === 'shaken' || visitor.nerve_state === 'cracked') {
      lbl = 'Поговорить о нервах и срыве';
    } else if (state.act >= 2) {
      lbl = 'Обсудить кризис в посёлке';
    } else {
      lbl = 'Уточнить детали по делу';
    }
    topics.push({
      topic_id: fId,
      button_label: lbl,
      full_title: 'Живой разговор по текущей обстановке',
      prompt_text: 'Посмотрим на вещи трезво, с учётом того, что уже творится в «Заре-12».',
      cost: 0,
      min_relation: -100,
      is_new: !hasRewardedFn(visitor, `dlg_reward:${fId}`),
    });
  }

  const specTraits = Object.entries(CULT_TRAIT_CATALOG)
    .filter(([, info]) => info.specialist === visitor.char_id)
    .map(([k]) => k);

  const unfoundSpec =
    specTraits.length > 0 &&
    Object.values(state.characters).some(
      (c) =>
        c.alive &&
        !c.exiled &&
        c.char_id !== visitor.char_id &&
        (c.cult_trait === specTraits[0] || c.false_lead_trait === specTraits[0]) &&
        !state.specialist_hints_found.includes(`spec:${specTraits[0]}:${c.char_id}`),
    );

  const unverifiedLeads = Object.values(state.leads).filter(
    (ld) =>
      ld.discovered &&
      !ld.verified &&
      (visitor.can_verify_clues || ld.owner_id === visitor.char_id),
  );

  if (visitor.intimidated_by_cult) {
    topics.push({
      topic_id: `reassure:${visitor.char_id}`,
      button_label: 'Гарантировать защиту от угроз',
      full_title: 'Разговор о ночной угрозе и подброшенной щепке',
      prompt_text:
        'Я вижу, тебя напугали ночью. Расскажи без протокола, кто давит — я прикрою.',
      cost: 0,
      min_relation: -100,
      is_new: true,
    });
  } else if (specTraits.length > 0 && unfoundSpec && visitor.player_relation >= 15) {
    topics.push({
      topic_id: `specialist:${visitor.char_id}`,
      button_label: 'Попросить о профессиональной примете',
      full_title: 'Оценка улик и примет по профилю специалиста',
      prompt_text: `Как ${visitor.profession.toLowerCase()}, вы замечаете то, мимо чего проходят другие. Что бросилось в глаза?`,
      cost: 0,
      min_relation: -100,
      is_new: true,
    });
  } else if (unverifiedLeads.length > 0) {
    const ld = unverifiedLeads[0];
    topics.push({
      topic_id: `lead_check:${ld.lead_id}`,
      button_label: `Разобрать зацепку: ${ld.title.slice(0, 16)}..`,
      full_title: `Детальный разбор: ${ld.title}`,
      prompt_text: `Посмотрите на это: «${ld.title}». Что вы можете сказать по деталям?`,
      cost: 0,
      min_relation: -100,
      is_new: true,
    });
  } else if (state.gromov_chapter >= 4 && !asked.has(`gromov_yeast:${visitor.char_id}`)) {
    topics.push({
      topic_id: `gromov_yeast:${visitor.char_id}`,
      button_label: 'О «живой закваске» Громова',
      full_title: 'Вопрос по гл. 4 архива Громова: сладкая опара и закваска',
      prompt_text:
        'Громов в записках писал про «живую закваску» и сладкий привкус дыма. Что вы знаете об этом?',
      cost: 0,
      min_relation: -100,
      is_new: true,
    });
  } else if (state.gromov_chapter >= 6 && !asked.has(`gromov_oven:${visitor.char_id}`)) {
    topics.push({
      topic_id: `gromov_oven:${visitor.char_id}`,
      button_label: 'О старой печи 1934 года',
      full_title: 'Вопрос по гл. 6 архива Громова: сгоревшая мельница и подклет',
      prompt_text:
        'В деле всплыла сгоревшая мельница и замурованная печь 1934 года. Кто туда ходит ночами?',
      cost: 0,
      min_relation: -100,
      is_new: true,
    });
  } else if (
    visitor.layer2_faction === 'cult' &&
    !(visitor.memory_flags ?? []).includes(`cult_dossier:${visitor.char_id}`)
  ) {
    const buttonLabel =
      visitor.layer2_role === 'Глава Культа'
        ? 'О «хлебе» и ночном заказе'
        : visitor.layer2_role === 'Брат Колобок'
          ? 'О свечах и Заказе'
          : 'О печи и болтушке';
    topics.push({
      topic_id: `cult_dossier:${visitor.char_id}`,
      button_label: buttonLabel,
      full_title: 'Фирменный разговор с членом ячейки культа',
      prompt_text:
        'Между нами: что у вас за ночной заказ, свечи и сладкая болтушка? Говорите по совести.',
      cost: 0,
      min_relation: -100,
      is_new: true,
    });
  } else {
    const t2Id = `mood:${visitor.char_id}:d${state.day}`;
    const t2New = !hasRewardedFn(visitor, `dlg_reward:${t2Id}`) && !vtopics.has(t2Id);
    topics.push({
      topic_id: t2Id,
      button_label: 'Обстановка и слухи в посёлке',
      full_title: 'Обсудить слухи в «Заре-12» и расклад в Совете',
      prompt_text: 'Что сейчас говорят в очередях и на ферме, пока дорога на район размыта?',
      cost: 0,
      min_relation: -100,
      is_new: t2New,
    });
  }

  const arc = PERSONAL_ARCS[visitor.char_id];
  const stage = Math.trunc(visitor.arc_stage ?? 0);
  const outcome = visitor.arc_outcome ?? '';
  if (arc && !outcome) {
    const minRel = stage === 1 ? 15 : stage === 2 ? 28 : -100;
    let lbl: string;
    let title: string;
    let isNew: boolean;

    if (stage === 0) {
      lbl = 'Разговор о Громове и жизни';
      title = `${arc.title} (Этап 1/3)`;
      isNew = true;
    } else if (stage === 1) {
      lbl = visitor.player_relation >= 15 ? 'Доверительный разговор' : 'Тайна [нужно доверие 15+]';
      title = `${arc.title} (Этап 2/3)`;
      isNew = visitor.player_relation >= 15;
    } else if (stage === 2) {
      lbl =
        visitor.player_relation >= 28
          ? 'Решить личную дилемму [АРКА]'
          : 'Дилемма [нужно доверие 28+]';
      title = `${arc.title} — Выбор следователя`;
      isNew = visitor.player_relation >= 28;
    } else {
      lbl = 'Поговорить по душам';
      title = 'Откровенный разговор';
      isNew = false;
    }

    topics.push({
      topic_id: `arc:${visitor.char_id}:${stage}`,
      button_label: lbl,
      full_title: title,
      prompt_text: (ARC_STAGE_PROMPTS[stage] ?? ARC_STAGE_PROMPTS[0]).prompt,
      cost: 1,
      min_relation: minRel,
      is_new: isNew,
    });
  } else {
    topics.push({
      topic_id: `soul:${visitor.char_id}`,
      button_label: 'По душам (доп. свидетельство)',
      full_title: 'Поговорить начистоту и выведать наблюдение',
      prompt_text: 'Между нами — может, вспомнилось что-то ещё за эти ночи?',
      cost: 1,
      min_relation: -100,
      is_new: false,
    });
  }

  return topics;
}
