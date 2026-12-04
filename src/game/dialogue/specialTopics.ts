import { getContextualQuip } from '../data/reactions';
import { CULT_TRAIT_CATALOG, formatLine } from '../data/voices';
import {
  canOvercomeIntimidation,
  clamp,
  getDominantFaction,
  isFactionHostile,
  shiftComposure,
} from '../rules/relations';
import type { Character, DialogueChoice, DialogueTurn, GameState } from '../types';
import { ensureMemoryFlags, extractSightingFact, findCloseInTrouble } from './memory';

export function makeTurn(partial: Partial<DialogueTurn> & { speaker_name: string; text: string }): DialogueTurn {
  return {
    emotion: 'neutral',
    choices: [],
    speaker_id: '',
    topic_id: '',
    active_node_id: '',
    completed: false,
    ...partial,
  };
}

export function handleReassureTopic(
  state: GameState,
  visitor: Character,
  topicId: string,
  claimRewardFn: (v: Character, key: string, persist?: boolean) => boolean,
): DialogueTurn {
  const [okReassure, reasonOrMsg] = canOvercomeIntimidation(state, visitor);
  const flags = ensureMemoryFlags(visitor);
  const pledgeKey = `reassure_pledge:${visitor.char_id}`;
  if (!flags.includes(pledgeKey)) {
    flags.push(pledgeKey);
    if (claimRewardFn(visitor, `dlg_reward:reassure_pledge:${visitor.char_id}`, true)) {
      visitor.player_relation = clamp(visitor.player_relation + 5);
      shiftComposure(visitor, +5);
    }
  }

  if (okReassure) {
    visitor.intimidated_by_cult = false;
    if (claimRewardFn(visitor, `dlg_reward:reassure:${visitor.char_id}`, true)) {
      visitor.player_relation = clamp(visitor.player_relation + 8);
      shiftComposure(visitor, +12);
    }
    const insight = extractSightingFact(state, visitor, 'Запуганный свидетель');
    const txt = insight
      ? `Раз ты на деле показал(а), что не отступишь... Слушай: ${insight}`
      : 'Вижу, за тобой сила и дело, товарищ следователь. Выдохнул(а) — не стану больше молчать!';
    return makeTurn({
      speaker_name: visitor.name,
      text: txt,
      emotion: 'happy',
      speaker_id: visitor.char_id,
      topic_id: topicId,
    });
  }

  return makeTurn({
    speaker_name: visitor.name,
    text: reasonOrMsg,
    emotion: 'afraid',
    speaker_id: visitor.char_id,
    topic_id: topicId,
  });
}

export function handleSpecialistTopic(
  state: GameState,
  visitor: Character,
  topicId: string,
): DialogueTurn | null {
  const specTraits = Object.entries(CULT_TRAIT_CATALOG)
    .filter(([, info]) => info.specialist === visitor.char_id)
    .map(([k]) => k);
  if (!(specTraits.length > 0 && visitor.player_relation >= 15)) return null;

  const tCode = specTraits[0];
  const info = CULT_TRAIT_CATALOG[tCode];
  const rayMap: Record<number, string> = {
    1: 'в западной стороне',
    2: 'в северной стороне',
    3: 'на восточной окраине',
  };

  const cultBearer = Object.values(state.characters).find(
    (c) =>
      c.alive &&
      !c.exiled &&
      c.cult_trait === tCode &&
      c.char_id !== visitor.char_id &&
      !state.specialist_hints_found.includes(`spec:${tCode}:${c.char_id}`),
  );
  const decoyBearer = Object.values(state.characters).find(
    (c) =>
      c.alive &&
      !c.exiled &&
      c.false_lead_trait === tCode &&
      c.char_id !== visitor.char_id &&
      !state.specialist_hints_found.includes(`spec:${tCode}:${c.char_id}`),
  );

  const chosen = cultBearer ?? decoyBearer;
  if (!chosen) return null;

  const isReal = chosen === cultBearer;
  const tpl = isReal ? info.cult_hint : info.decoy_hint;
  const text = formatLine(tpl, {
    target: chosen.name,
    ray_loc: rayMap[chosen.house_ray] ?? 'рядом',
  });
  state.specialist_hints_found.push(`spec:${tCode}:${chosen.char_id}`);
  const note = `[Наблюдение — ${visitor.name}] ${text}`;
  if (!state.gromov_notes.includes(note)) {
    state.gromov_notes.push(note);
  }
  const factId = `spec_${visitor.char_id}_${chosen.char_id}_d${state.day}`;
  if (!state.facts.some((f) => f.fact_id === factId)) {
    state.facts.push({
      fact_id: factId,
      speaker_id: visitor.char_id,
      subject_id: chosen.char_id,
      day: Math.max(0, state.day - 1),
      half: 2,
      ray: chosen.house_ray,
      location_type: 'specialist',
      summary: `[${visitor.profession}: ${visitor.name}] ${info.label} — касается ${chosen.name}`,
      is_lie: false,
      doubt: 0,
    });
  }

  return makeTurn({
    speaker_name: visitor.name,
    text,
    emotion: isReal ? 'happy' : 'neutral',
    speaker_id: visitor.char_id,
    topic_id: topicId,
  });
}

export function handleGromovYeastTopic(
  state: GameState,
  visitor: Character,
  topicId: string,
): DialogueTurn {
  if (visitor.layer2_faction === 'cult') {
    const nerve = shiftComposure(visitor, -16);
    const note = `[Реакция на закваску — ${visitor.name}] Потупил взгляд и резко одёрнул рукав при упоминании живой опары.`;
    if (!visitor.background_notes.includes(note)) visitor.background_notes.push(note);
    return makeTurn({
      speaker_name: visitor.name,
      text:
        'Не повторяй эти слова в конторе! Люди болтают сдуру про старые голодные рецепты, ' +
        'а вы всякую ересь в протокол тащите!',
      emotion: nerve === 'shaken' || nerve === 'cracked' ? 'afraid' : 'angry',
      speaker_id: visitor.char_id,
      topic_id: topicId,
    });
  }

  if (
    visitor.char_id === 'paramedic' ||
    visitor.char_id === 'geneticist' ||
    visitor.char_id === 'librarian' ||
    visitor.player_relation >= 15
  ) {
    const note = `[Свидетельство о закваске — ${visitor.name}] Сладковатый солод и прогорклое тепло в чуланах начались перед пропажей Громова.`;
    if (!state.gromov_notes.includes(note)) state.gromov_notes.push(note);
    return makeTurn({
      speaker_name: visitor.name,
      text:
        'Старики шептались, что в тридцать четвёртом хлеб ставили не на хмелю, а на сладком сусле из опарного подклета. ' +
        'Когда с просеки тянет тёплой сладостью — значит, чан уже растапливают.',
      emotion: 'afraid',
      speaker_id: visitor.char_id,
      topic_id: topicId,
    });
  }

  return makeTurn({
    speaker_name: visitor.name,
    text: 'Закваска... Я про такое только шёпот у колодца слышал(а), но вслух у нас это имя не поминают.',
    emotion: 'afraid',
    speaker_id: visitor.char_id,
    topic_id: topicId,
  });
}

export function handleGromovOvenTopic(
  state: GameState,
  visitor: Character,
  topicId: string,
): DialogueTurn {
  if (visitor.layer2_faction === 'cult') {
    const nerve = shiftComposure(visitor, -18);
    const note = `[Реакция на печь 1934 г. — ${visitor.name}] Побледнел и сжал кулаки при вопросе о старой мельнице.`;
    if (!visitor.background_notes.includes(note)) visitor.background_notes.push(note);
    return makeTurn({
      speaker_name: visitor.name,
      text: 'Старая мельница давно обвалилась, там и досок целых нет! Нечего оперативникам по гнилым балкам лазить!',
      emotion: nerve === 'shaken' || nerve === 'cracked' ? 'afraid' : 'angry',
      speaker_id: visitor.char_id,
      topic_id: topicId,
    });
  }

  const rayHint = (state.cult_site_index % 3) + 1;
  const dirW: Record<number, string> = {
    1: 'западной просеке',
    2: 'северной балке за фермой',
    3: 'восточному оврагу у болота',
  };
  const dirStr = dirW[rayHint];
  const note = `[Наводка на печь 1934 г. — ${visitor.name}] Дым с печным жаром замечали по ${dirStr} (луч ${rayHint}).`;
  if (!state.gromov_notes.includes(note)) state.gromov_notes.push(note);
  return makeTurn({
    speaker_name: visitor.name,
    text:
      `Если и осталась целая топка со старых времён — то по ${dirStr} (луч ${rayHint}). ` +
      'По ночам там иногда тянет сухим печным паром без всякого ветра.',
    emotion: 'afraid',
    speaker_id: visitor.char_id,
    topic_id: topicId,
  });
}

export function handleMoodTopic(
  state: GameState,
  visitor: Character,
  topicId: string,
  firstTimeThisVisit: boolean,
  hasRewardedFn: (v: Character, key: string) => boolean,
  claimRewardFn: (v: Character, key: string, persist?: boolean) => boolean,
): DialogueTurn {
  const rewardKey = `dlg_reward:mood:${visitor.char_id}:d${state.day}`;
  if (!firstTimeThisVisit || hasRewardedFn(visitor, rewardKey)) {
    let repeatTxt: string;
    let repeatEmo: string;
    if (visitor.player_relation <= -20) {
      repeatTxt = 'Я уже сказал(а), что думаю о ваших порядках. Не тяни резину, уполномоченный.';
      repeatEmo = 'angry';
    } else if (visitor.nerve_state === 'shaken' || visitor.nerve_state === 'cracked') {
      repeatTxt = 'Всё в ушах гудит от этих разговоров... Задавай конкретный вопрос, не мучай душу.';
      repeatEmo = 'afraid';
    } else {
      repeatTxt =
        'Да мы только что перебрали все деревенские новости, начальник — за десять минут новых слухов не прибавилось.';
      repeatEmo = 'neutral';
    }
    return makeTurn({
      speaker_name: visitor.name,
      text: repeatTxt,
      emotion: repeatEmo,
      speaker_id: visitor.char_id,
      topic_id: topicId,
    });
  }

  claimRewardFn(visitor, rewardKey, true);
  if (visitor.last_quip_day !== state.day) {
    visitor.last_quip_day = state.day;
    if (visitor.player_relation >= -20) {
      visitor.player_relation = clamp(visitor.player_relation + 4);
    }
  }
  const domF = getDominantFaction(state);
  const domHostile = Boolean(domF && isFactionHostile(state, domF));
  const flags = ensureMemoryFlags(visitor);
  const usedQuips = new Set(flags.filter((f) => f.startsWith('quip:')).map((f) => f.slice(5)));
  const [qText, qEmo] = getContextualQuip(
    visitor.char_id,
    visitor.player_relation,
    visitor.layer1_faction,
    domF,
    domHostile,
    state.day,
    visitor.background_notes.length,
    state.act ?? 1,
    state.ritual_progress,
    usedQuips,
  );
  const qMarker = `quip:${qText}`;
  if (!flags.includes(qMarker)) flags.push(qMarker);
  return makeTurn({
    speaker_name: visitor.name,
    text: qText,
    emotion: qEmo,
    speaker_id: visitor.char_id,
    topic_id: topicId,
  });
}

export function handleFollowupTopic(
  state: GameState,
  v: Character,
  topicId: string,
  firstThisVisit: boolean,
  hasRewardedFn: (v: Character, key: string) => boolean,
  activeBranches: Record<string, any>,
): DialogueTurn {
  const rewardKey = `dlg_reward:followup:${v.char_id}:d${state.day}`;
  if (hasRewardedFn(v, rewardKey) || !firstThisVisit) {
    return makeTurn({
      speaker_name: v.name,
      text: 'На сегодня мы с вами уже все новости перебрали. Есть конкретная улика или вопрос по ночной смене?',
      emotion: v.player_relation >= -10 ? 'neutral' : 'angry',
      speaker_id: v.char_id,
      topic_id: topicId,
      completed: true,
    });
  }

  const troublePeer = findCloseInTrouble(state, v);
  if (troublePeer) {
    const statusWord = troublePeer.in_kpz
      ? 'под замком в КПЗ'
      : troublePeer.exiled
        ? 'изгнан(а) из посёлка'
        : 'погиб(ла)';
    activeBranches[v.char_id] = {
      kind: 'followup_peer',
      peer: troublePeer,
      reward_key: rewardKey,
    };
    const choices: DialogueChoice[] = [
      {
        choice_id: 'fu_peer_soft',
        label: `Объяснить: «Без проверки ${troublePeer.name.split(' ')[0]} нельзя»`,
        tone: 'empathy',
        cost: 0,
        next_node_id: '',
        lead_id: '',
      },
      {
        choice_id: 'fu_peer_hard',
        label: 'Отрезать: «Перед законом все равны»',
        tone: 'press',
        cost: 0,
        next_node_id: '',
        lead_id: '',
      },
    ];
    return makeTurn({
      speaker_name: v.name,
      text: `Слушай, начальник... ${troublePeer.name} сейчас ${statusWord}. По посёлку уже шепчутся — ты правда думаешь, что бьёшь по тем людям?`,
      emotion: v.player_relation < 15 ? 'angry' : 'afraid',
      choices,
      speaker_id: v.char_id,
      topic_id: topicId,
    });
  }

  if (v.nerve_state === 'shaken' || v.nerve_state === 'cracked') {
    activeBranches[v.char_id] = { kind: 'followup_nerve', reward_key: rewardKey };
    const choices: DialogueChoice[] = [
      {
        choice_id: 'fu_calm',
        label: 'Налить воды: «Выдохни, я не палач»',
        tone: 'empathy',
        cost: 0,
        next_node_id: '',
        lead_id: '',
      },
      {
        choice_id: 'fu_push',
        label: 'Надавить: «Дрожишь? Значит, есть что скрывать»',
        tone: 'press',
        cost: 0,
        next_node_id: '',
        lead_id: '',
      },
    ];
    return makeTurn({
      speaker_name: v.name,
      text: 'Да чего ты смотришь так пристально?! У меня и так от этих ночных теней руки не слушаются...',
      emotion: 'afraid',
      choices,
      speaker_id: v.char_id,
      topic_id: topicId,
    });
  }

  activeBranches[v.char_id] = { kind: 'followup_act', reward_key: rewardKey };
  const choices: DialogueChoice[] = [
    {
      choice_id: 'fu_act_ally',
      label: '«Нужны глаза и уши тех, кто хочет дожить до весны»',
      tone: 'empathy',
      cost: 0,
      next_node_id: '',
      lead_id: '',
    },
    {
      choice_id: 'fu_act_order',
      label: '«Хватит слухов — называй имена и время»',
      tone: 'probe',
      cost: 0,
      next_node_id: '',
      lead_id: '',
    },
  ];

  let prompt: string;
  if (state.act >= 3) {
    prompt =
      'В воздухе над посёлком второй день стоит приторный дух палёного сахара и сырой муки, ' +
      'а у колодца по утрам люди стоят молча, глядя на просеку. Все понимают, что развязка у мельницы близко.';
  } else if (state.act === 2) {
    prompt =
      'После слухов о сладковатом привкусе во рту, пропавшей муке со дна ларей и заученных улыбках ' +
      'в «Заре-12» никто никому больше на слово не верит.';
  } else {
    prompt =
      'Пока дорога на район размыта, посёлок живёт шёпотом. Люди порой повторяют чужие слова слово в слово, ' +
      'будто их кто-то накрутил с вечера.';
  }

  return makeTurn({
    speaker_name: v.name,
    text: prompt,
    emotion: state.act >= 2 ? 'afraid' : 'neutral',
    choices,
    speaker_id: v.char_id,
    topic_id: topicId,
  });
}

export function presentLeadToVisitor(
  state: GameState,
  visitor: Character,
  leadId: string,
): DialogueTurn {
  const lead = state.leads[leadId];
  if (!lead || !lead.discovered) {
    return makeTurn({
      speaker_name: visitor.name,
      text: '(Такой зацепки в деле пока нет.)',
      emotion: 'neutral',
    });
  }

  if (visitor.can_verify_clues || lead.owner_id === visitor.char_id) {
    const wasVerified = lead.verified;
    lead.verified = true;
    if (lead.lead_id === 'lead_film_paramedic' && state.known_cult_site_ray === 0) {
      const ray = (state.cult_site_index % 3) + 1;
      if (!wasVerified) {
        state.sector_sightings[ray] = (state.sector_sightings[ray] ?? 0) + 1;
      }
      const note = `[Разбор плёнки «Свема-64»] На снимке виден проём с датой 1934 и направление тропы (сектор ~луч ${ray}).`;
      if (!state.gromov_notes.includes(note)) state.gromov_notes.push(note);
      if ((state.sector_sightings[ray] ?? 0) >= 2) {
        state.known_cult_site_ray = ray;
      }
      return makeTurn({
        speaker_name: visitor.name,
        text:
          'Погляди на край негатива: дата «1934» на кирпичном своде и тропа уходит к низине! ' +
          'Теперь ясно, куда именно ушёл Громов перед исчезновением.',
        emotion: 'happy',
      });
    }
    if (lead.lead_id === 'lead_notebooks_1934') {
      const note =
        '[Тетради 1934] Под сгоревшей мельницей есть дымоходный лаз в обход засова погреба.';
      if (!state.gromov_notes.includes(note)) state.gromov_notes.push(note);
      return makeTurn({
        speaker_name: visitor.name,
        text: 'По старому плану дымоход идёт вдоль оврага — через него можно зайти в погреб незаметно!',
        emotion: 'happy',
      });
    }
    return makeTurn({
      speaker_name: visitor.name,
      text: `Подтверждаю по деталям «${lead.title}»: ${lead.description}`,
      emotion: 'happy',
    });
  }

  if (visitor.layer2_faction === 'cult') {
    const flags = ensureMemoryFlags(visitor);
    const leadFlag = `lead_shown:${leadId}`;
    if (!flags.includes(leadFlag)) {
      flags.push(leadFlag);
      const nerve = shiftComposure(visitor, -16);
      visitor.player_relation = clamp(visitor.player_relation - 8);
      const extra =
        nerve === 'shaken' || nerve === 'cracked'
          ? ' (Заметно побледнел и сжал пальцы на краю окна.)'
          : '';
      return makeTurn({
        speaker_name: visitor.name,
        text: `Откуда у вас эта бумага?.. Я к этому отношения не имею и ничего о том вечере не знаю!${extra}`,
        emotion: nerve === 'shaken' || nerve === 'cracked' ? 'afraid' : 'angry',
      });
    }
    return makeTurn({
      speaker_name: visitor.name,
      text: 'Вы мне уже показывали эту бумажку! Сказал же — ничего о том вечере не знаю!',
      emotion: 'angry',
    });
  }

  return makeTurn({
    speaker_name: visitor.name,
    text: `Слышал краем уха про «${lead.title}», но подробности лучше уточнить у того, кто с этим связан.`,
    emotion: 'neutral',
  });
}

export const CULT_DOSSIERS: Record<string, { scene: string; followup: string }> = {
  'Глава Культа': {
    scene:
      '«Хлеб — это не еда, товарищ уполномоченный. Хлеб — это договор. В тридцать четвёртом ' +
      'здесь уже пробовали жить без договора — и половина ушла за околицу в болота. Я только возвращаю ' +
      'долг, понимаете? Мука со дна ларей не пропадает, свечи не просто так тянут к мельнице...» ' +
      '(Смотрит вам прямо в глаза и не спешит; руки чистые — слишком чистые для человека, ' +
      'который «не причастен».)',
    followup:
      '«Вы всё ещё ищете вора, начальник? А я говорю вам: ищите того, кто помнит вкус того хлеба. ' +
      'Ваш предшественник тоже искал — до восьмого октября.»',
  },
  'Брат Колобок': {
    scene:
      '«Я не сектант, я при деле! Свечи — это Заказ, поняли? Мне сказали принести — я принёс. ' +
      'Кто сказал — не скажу, мне с семьёй тут жить. Но учтите: тот, кто мне заказал, шёпотом ' +
      'говорит так, что все слушаются. Его слово для меня — как приказ по совхозу.» ' +
      '«И вы бы, начальник, на северную просеку вечером не ходили. Там теперь хлеб пекут — и не для всех.»',
    followup:
      '«Больше ничего не скажу. Хоть в КПЗ — слово дороже страха. Но вы углём у мельницы поищите: ' +
      'там, где топчутся, хлеб не пахнет. Запомнили? Всё, я молчу.»',
  },
  'Младший брат': {
    scene:
      '«Я... я только свечи носил(а)! Мне обещали, что мать вылечат, болтушкой этой сладкой... ' +
      'Я не знал(а), что там внутри было! А когда у печи поют, у меня зубы ломит и в глазах мука. ' +
      'Заберите меня в КПЗ, а? Только не оставляйте одного — они за теми, кто болтал, приходят.»',
    followup:
      '«Глава сказал: кто проговорится, у того в пятницу имя в корке запекут. Вы меня защитите, а? ' +
      'Я вам дорогу к печи покажу, только... только не ночью одного отпускайте.»',
  },
};

export function handleCultDossierTopic(
  state: GameState,
  visitor: Character,
  topicId: string,
): DialogueTurn | null {
  if (visitor.layer2_faction !== 'cult') return null;
  const dossier = CULT_DOSSIERS[visitor.layer2_role];
  if (!dossier) return null;
  const flags = ensureMemoryFlags(visitor);
  const seenKey = `cult_dossier:${visitor.char_id}`;
  if (flags.includes(seenKey)) {
    const ritual = state.ritual_progress ?? 0;
    const txt =
      ritual >= 75
        ? `${dossier.followup} ...Печь уже гудит, слышите? Уже почти.`
        : dossier.followup;
    const emo =
      ritual >= 75
        ? visitor.nerve_state !== 'cracked'
          ? 'happy'
          : 'afraid'
        : visitor.nerve_state === 'shaken' || visitor.nerve_state === 'cracked'
          ? 'afraid'
          : 'neutral';
    return makeTurn({
      speaker_name: visitor.name,
      text: txt,
      emotion: emo,
      speaker_id: visitor.char_id,
      topic_id: topicId,
    });
  }
  flags.push(seenKey);
  return makeTurn({
    speaker_name: visitor.name,
    text: dossier.scene,
    emotion: visitor.layer2_role === 'Младший брат' ? 'afraid' : 'neutral',
    speaker_id: visitor.char_id,
    topic_id: topicId,
  });
}
