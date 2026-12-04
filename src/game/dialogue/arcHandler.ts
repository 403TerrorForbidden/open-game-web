import { PERSONAL_ARCS, type PersonalArcSpec } from '../data/arcs';
import { PERSONAL_STORIES } from '../data/stories';
import { discoverLead } from '../night/storyDirector';
import { grantKeyIfTrusted } from '../rules/keyAccess';
import { addUniqueId, clamp, shiftComposure } from '../rules/relations';
import type { Character, DialogueChoice, DialogueTurn, GameState } from '../types';
import { makeTurn } from './specialTopics';

export function canAdvanceArc(state: GameState, v: Character): [boolean, string] {
  const closeIds = new Set([...v.friend_ids, ...(v.love_id ? [v.love_id] : [])]);
  const harmedClose = Array.from(closeIds).some((cid) => {
    const c = state.characters[cid];
    return c && state.unjustified_victims.includes(c.name);
  });
  if (harmedClose || (v.intimidated_day > 0 && v.intimidated_day >= state.day - 1)) {
    return [
      false,
      'После вашего нажима и расправ у меня душа к таким беседам не лежит. Спрашивайте по протоколу.',
    ];
  }
  const stage = Math.trunc(v.arc_stage ?? 0);
  if (stage === 1 && v.player_relation < 15) {
    return [
      false,
      'Рано мы с тобой душу выворачиваем, товарищ уполномоченный. Покажи делом, что справедлив — тогда расскажу больше.',
    ];
  }
  if (stage >= 2 && v.player_relation < 28) {
    return [
      false,
      'Я ещё не уверен(а), можно ли доверить тебе свою тайну целиком. Нам нужно сперва больше доверия (от 28).',
    ];
  }
  return [true, ''];
}

export function handleArcTopic(
  state: GameState,
  v: Character,
  claimRewardFn: (v: Character, key: string, persist?: boolean) => boolean,
  activeBranches: Record<string, any>,
): DialogueTurn {
  const [okArc, blockReason] = canAdvanceArc(state, v);
  if (!okArc) {
    const isAngry = blockReason.includes('расправ');
    return makeTurn({
      speaker_name: v.name,
      text: blockReason,
      emotion: isAngry ? 'angry' : 'neutral',
      speaker_id: v.char_id,
    });
  }

  const arc = PERSONAL_ARCS[v.char_id];
  const story = PERSONAL_STORIES[v.char_id];
  if (!arc || !story) {
    return makeTurn({
      speaker_name: v.name,
      text: 'Не о чем нам сейчас по душам говорить.',
      emotion: 'neutral',
    });
  }

  const stage = Math.trunc(v.arc_stage ?? 0);
  if (stage === 0) {
    v.arc_stage = 1;
    v.unlocked_bg_stage = Math.max(v.unlocked_bg_stage, 2);
    if (claimRewardFn(v, `dlg_reward:arc:${v.char_id}:s0`, true)) {
      v.player_relation = clamp(v.player_relation + 8);
      shiftComposure(v, +6);
    }
    let txt = arc.stages[1];
    const tip = story.gromov_tip ?? '';
    if (!v.background_notes.includes(txt)) v.background_notes.push(txt);
    if (tip) {
      const note = `[${v.name}] ${tip}`;
      if (!state.gromov_notes.includes(note)) state.gromov_notes.push(note);
      txt = `${txt}\n\n${tip}`;
    }
    return makeTurn({
      speaker_name: v.name,
      text: txt,
      emotion: 'happy',
      speaker_id: v.char_id,
    });
  }

  if (stage === 1) {
    v.arc_stage = 2;
    if (claimRewardFn(v, `dlg_reward:arc:${v.char_id}:s1`, true)) {
      v.player_relation = clamp(v.player_relation + 7);
    }
    let txt = arc.stages[2];
    if (!v.background_notes.includes(txt)) v.background_notes.push(txt);
    const lead = discoverLead(state, arc.lead_id);
    if (lead) {
      txt = `${txt}\n\n[Открыта зацепка: ${lead.title}]`;
    }
    if (v.layer2_faction === 'psycho' && !v.psycho_revealed && v.player_relation >= 45) {
      v.psycho_revealed = true;
      state.psycho_contact_unlocked = true;
      const psyTxt =
        'Говорит совсем тихо, наклонившись к решётке: «Я ведь никому в этой деревне не верю. ' +
        'У меня припрятан обрез — если закон не справится, скажи мне вечером, уберу тварь до рассвета».';
      if (!v.background_notes.includes(psyTxt)) v.background_notes.push(psyTxt);
      txt = `${txt}\n\n${psyTxt}`;
    }
    return makeTurn({
      speaker_name: v.name,
      text: txt,
      emotion: 'happy',
      speaker_id: v.char_id,
    });
  }

  if (stage >= 3) {
    if (v.arc_outcome === 'helped') {
      return makeTurn({
        speaker_name: v.name,
        text:
          'Мы с тобой в расчёте, товарищ уполномоченный. Всё, что я обещал(а), — ' +
          'обещал(а) всерьёз. Больше о том разговоре при чужих — ни слова.',
        emotion: 'happy',
        speaker_id: v.char_id,
      });
    }
    if (v.arc_outcome === 'exposed') {
      return makeTurn({
        speaker_name: v.name,
        text:
          'Ты свою выгоду из меня выжал(а). Что ещё осталось — смотрите в протоколе. ' +
          'По душам мы больше не поговорим.',
        emotion: 'angry',
        speaker_id: v.char_id,
      });
    }
    return makeTurn({
      speaker_name: v.name,
      text: 'Об этом разговоре мы уже всё сказали друг другу.',
      emotion: 'neutral',
      speaker_id: v.char_id,
    });
  }

  const dilemma = arc.dilemma;
  let txt = arc.stages[3];
  if (!v.background_notes.includes(txt)) v.background_notes.push(txt);
  discoverLead(state, arc.lead_id);
  if (v.layer2_faction === 'psycho' && !v.psycho_revealed && v.player_relation >= 45) {
    v.psycho_revealed = true;
    state.psycho_contact_unlocked = true;
    txt = `${txt}\n\n(Понизив голос, признаётся про припрятанный обрез — при необходимости этого человека можно подключить вечером.)`;
  }

  activeBranches[v.char_id] = { kind: 'arc_dilemma', arc };
  const choices: DialogueChoice[] = [
    {
      choice_id: 'arc_help',
      label: dilemma.help_label,
      tone: 'deal',
      cost: 0,
      next_node_id: '',
      lead_id: '',
    },
    {
      choice_id: 'arc_expose',
      label: dilemma.expose_label,
      tone: 'press',
      cost: 0,
      next_node_id: '',
      lead_id: '',
    },
  ];
  return makeTurn({
    speaker_name: v.name,
    text: txt,
    emotion: 'afraid',
    choices,
    speaker_id: v.char_id,
  });
}

export function handleArcDilemmaChoice(
  state: GameState,
  visitor: Character,
  choiceId: string,
  arc: PersonalArcSpec,
  claimRewardFn: (v: Character, key: string, persist?: boolean) => boolean,
): DialogueTurn {
  const dilemma = arc.dilemma;
  const v = visitor;
  v.arc_stage = 3;
  v.unlocked_bg_stage = 3;
  v.shared_sin = true;
  addUniqueId(state.revealed_sins, v.char_id);
  const leadId = arc.lead_id;

  if (choiceId === 'arc_help') {
    v.arc_outcome = 'helped';
    if (claimRewardFn(v, `dlg_reward:arc_end:${v.char_id}`, true)) {
      v.player_relation = clamp(v.player_relation + 20);
      shiftComposure(v, +15);
    }
    grantKeyIfTrusted(v);
    if (leadId && state.leads[leadId]) state.leads[leadId].verified = true;
    let replyTxt = dilemma.help_reply;
    if (v.layer2_faction === 'psycho' && !v.psycho_revealed) {
      v.psycho_revealed = true;
      state.psycho_contact_unlocked = true;
      replyTxt = `${replyTxt}\n\n«И запомни: у меня под лавкой обрез наготове. Позовёшь вечером — уберу любую тварь без шума».`;
    }
    const sinEntry = `[Арка завершена — ПОМОЩЬ] ${v.name}: ${v.secret}`;
    if (!v.background_notes.includes(sinEntry)) v.background_notes.push(sinEntry);
    return makeTurn({ speaker_name: v.name, text: replyTxt, emotion: 'happy' });
  }

  v.arc_outcome = 'exposed';
  if (claimRewardFn(v, `dlg_reward:arc_end:${v.char_id}`, true)) {
    v.player_relation = clamp(v.player_relation - 24);
    shiftComposure(v, -18);
    state.village_anger = Math.min(100, state.village_anger + 4);
  }
  if (leadId && state.leads[leadId]) state.leads[leadId].verified = true;
  const sinEntry = `[Арка завершена — ПРОТОКОЛ] ${v.name}: ${v.secret}`;
  if (!v.background_notes.includes(sinEntry)) v.background_notes.push(sinEntry);
  return makeTurn({ speaker_name: v.name, text: dilemma.expose_reply, emotion: 'angry' });
}
