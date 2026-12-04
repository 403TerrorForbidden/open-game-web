import { BASE_TOPICS_BY_CHAR } from '../data/topics';
import { seedStoryLeads } from '../night/storyDirector';
import { clamp, shiftComposure, updateNerveState } from '../rules/relations';
import type { Character, DialogueChoice, DialogueTopic, DialogueTurn, GameState } from '../types';
import { canAdvanceArc as canAdvanceArcRule, handleArcDilemmaChoice, handleArcTopic } from './arcHandler';
import { ensureMemoryFlags, extractSightingFact, nerveFlavor, registerPressure } from './memory';
import {
  handleCultDossierTopic,
  handleFollowupTopic,
  handleGromovOvenTopic,
  handleGromovYeastTopic,
  handleMoodTopic,
  handleReassureTopic,
  handleSpecialistTopic,
  makeTurn,
  presentLeadToVisitor,
} from './specialTopics';
import { buildContextualTopics, getProbeBranchesLeft, type VisitState } from './topics';

export class DialogueEngine {
  private state: GameState;
  private activeBranches: Record<string, any> = {};
  private visitState: Record<string, VisitState> = {};

  constructor(state: GameState) {
    this.state = state;
    seedStoryLeads(state);
  }

  private getVisit(visitor: Character): VisitState {
    let vstate = this.visitState[visitor.char_id];
    if (!vstate) {
      vstate = {
        topics: new Set(),
        branches: new Set(),
        rewarded: new Set(),
        turns: 0,
        tone: 'neutral',
      };
      this.visitState[visitor.char_id] = vstate;
    }
    return vstate;
  }

  startConversation(visitor: Character): void {
    delete this.activeBranches[visitor.char_id];
    this.visitState[visitor.char_id] = {
      topics: new Set(),
      branches: new Set(),
      rewarded: new Set(),
      turns: 0,
      tone: 'neutral',
    };
  }

  private hasRewarded = (visitor: Character, rewardKey: string): boolean => {
    const vstate = this.getVisit(visitor);
    const flags = ensureMemoryFlags(visitor);
    return vstate.rewarded.has(rewardKey) || flags.includes(rewardKey);
  };

  private claimReward = (visitor: Character, rewardKey: string, persist = true): boolean => {
    if (this.hasRewarded(visitor, rewardKey)) return false;
    const vstate = this.getVisit(visitor);
    vstate.rewarded.add(rewardKey);
    if (persist) {
      const flags = ensureMemoryFlags(visitor);
      if (!flags.includes(rewardKey)) flags.push(rewardKey);
    }
    return true;
  };

  private probeBranchesLeft(visitor: Character) {
    return getProbeBranchesLeft(visitor, this.getVisit(visitor), ensureMemoryFlags);
  }

  getContextualTopics(visitor: Character | null): DialogueTopic[] {
    return buildContextualTopics(
      this.state,
      visitor,
      visitor ? this.getVisit(visitor) : null,
      this.hasRewarded,
      ensureMemoryFlags,
    );
  }

  canAdvanceArc(v: Character): [boolean, string] {
    return canAdvanceArcRule(this.state, v);
  }

  startTopic(visitor: Character, topicId: string): DialogueTurn {
    if (!Array.isArray(visitor.asked_topics)) visitor.asked_topics = [];
    if (!visitor.asked_topics.includes(topicId)) visitor.asked_topics.push(topicId);

    const vstate = this.getVisit(visitor);
    const firstTimeThisVisit = !vstate.topics.has(topicId);
    vstate.topics.add(topicId);
    vstate.turns += 1;

    updateNerveState(visitor);
    delete this.activeBranches[visitor.char_id];

    if (topicId.startsWith('intro:')) {
      const firstBio = visitor.unlocked_bg_stage < 1;
      let introText: string;
      if (firstBio) {
        visitor.unlocked_bg_stage = 1;
        if (!visitor.background_notes.includes(visitor.bio)) {
          visitor.background_notes.push(visitor.bio);
        }
        if (
          visitor.player_relation >= -15 &&
          this.claimReward(visitor, 'dlg_reward:intro_bio')
        ) {
          visitor.player_relation = clamp(visitor.player_relation + 6);
        }
        introText = visitor.bio;
      } else {
        introText = 'Мы уже знакомы, товарищ уполномоченный — всю свою анкету я вам уже выложил(а).';
      }

      let choices: DialogueChoice[] = [];
      if (!this.hasRewarded(visitor, 'dlg_reward:intro_tone')) {
        choices = [
          {
            choice_id: 'intro_warm',
            label: 'Поблагодарить: «Держитесь, вместе разберёмся»',
            tone: 'empathy',
            cost: 0,
            next_node_id: '',
            lead_id: '',
          },
          {
            choice_id: 'intro_strict',
            label: 'Сухо: «Относитесь к проверкам серьезно»',
            tone: 'press',
            cost: 0,
            next_node_id: '',
            lead_id: '',
          },
        ];
        this.activeBranches[visitor.char_id] = { kind: 'intro' };
      }

      return makeTurn({
        speaker_name: visitor.name,
        text: introText,
        emotion: 'neutral',
        choices,
        speaker_id: visitor.char_id,
        topic_id: topicId,
      });
    }

    if (topicId.startsWith('probe:')) {
      const spec = BASE_TOPICS_BY_CHAR[visitor.char_id] ?? BASE_TOPICS_BY_CHAR.chairman;
      const remBranches = this.probeBranchesLeft(visitor);
      if (remBranches.length === 0) {
        return makeTurn({
          speaker_name: visitor.name,
          text: 'Мы с вами этот вопрос уже вдоль и поперёк разобрали, начальник. Больше по нему добавить нечего.',
          emotion: visitor.player_relation >= 0 ? 'neutral' : 'angry',
          speaker_id: visitor.char_id,
          topic_id: topicId,
          completed: true,
        });
      }

      const branchMap: Record<string, (typeof remBranches)[number]> = {};
      for (const b of remBranches) branchMap[b.id] = b;
      this.activeBranches[visitor.char_id] = { kind: 'probe', branches: branchMap };
      const choices: DialogueChoice[] = remBranches.map((b) => ({
        choice_id: b.id,
        label: b.label,
        tone: b.id === 'empathy' ? 'empathy' : b.id === 'press' ? 'press' : 'probe',
        cost: b.cost ?? 0,
        next_node_id: '',
        lead_id: '',
      }));
      const nerveNote = nerveFlavor(visitor);
      const leadIn =
        !firstTimeThisVisit && remBranches.length < spec.slot1_branches.length
          ? 'Я же отвечал(а) уже... Ладно, если смотреть с другой стороны — спрашивай точнее.'
          : spec.slot1_reply;
      const txt = nerveNote ? `${leadIn}\n${nerveNote}` : leadIn;
      return makeTurn({
        speaker_name: visitor.name,
        text: txt,
        emotion:
          visitor.nerve_state === 'shaken' || visitor.nerve_state === 'cracked'
            ? 'afraid'
            : 'neutral',
        choices,
        speaker_id: visitor.char_id,
        topic_id: topicId,
      });
    }

    if (topicId.startsWith('followup:')) {
      return handleFollowupTopic(
        this.state,
        visitor,
        topicId,
        firstTimeThisVisit,
        this.hasRewarded,
        this.activeBranches,
      );
    }

    if (topicId.startsWith('reassure:')) {
      return handleReassureTopic(this.state, visitor, topicId, this.claimReward);
    }

    if (topicId.startsWith('specialist:')) {
      const res = handleSpecialistTopic(this.state, visitor, topicId);
      if (res !== null) return res;
    }

    if (topicId.startsWith('lead_check:')) {
      const leadId = topicId.split(':', 2)[1];
      return this.presentLead(visitor, leadId);
    }

    if (topicId.startsWith('gromov_yeast:')) {
      return handleGromovYeastTopic(this.state, visitor, topicId);
    }

    if (topicId.startsWith('gromov_oven:')) {
      return handleGromovOvenTopic(this.state, visitor, topicId);
    }

    if (topicId.startsWith('cult_dossier:')) {
      const res = handleCultDossierTopic(this.state, visitor, topicId);
      if (res !== null) return res;
    }

    if (topicId.startsWith('arc:')) {
      return handleArcTopic(this.state, visitor, this.claimReward, this.activeBranches);
    }

    if (topicId.startsWith('mood:')) {
      return handleMoodTopic(
        this.state,
        visitor,
        topicId,
        firstTimeThisVisit,
        this.hasRewarded,
        this.claimReward,
      );
    }

    const insight = extractSightingFact(this.state, visitor, 'По дружбе');
    if (insight) {
      return makeTurn({
        speaker_name: visitor.name,
        text: `Раз уж у нас с тобой всё по-честному: ${insight}`,
        emotion: 'happy',
        speaker_id: visitor.char_id,
        topic_id: topicId,
      });
    }

    return makeTurn({
      speaker_name: visitor.name,
      text: 'Спасибо, что не давишь по-пустому, начальник. Держи наган ближе — ночи сейчас глухие.',
      emotion: visitor.player_relation >= 20 ? 'happy' : 'neutral',
      speaker_id: visitor.char_id,
      topic_id: topicId,
    });
  }

  chooseBranch(visitor: Character, choiceId: string): DialogueTurn {
    const ctx = this.activeBranches[visitor.char_id];
    delete this.activeBranches[visitor.char_id];
    if (!ctx) {
      return makeTurn({
        speaker_name: visitor.name,
        text: 'Разговор по этому вопросу уже закончен.',
      });
    }

    const vstate = this.getVisit(visitor);
    const flags = ensureMemoryFlags(visitor);
    const kind = ctx.kind;

    if (kind === 'intro') {
      if (!this.claimReward(visitor, 'dlg_reward:intro_tone')) {
        return makeTurn({
          speaker_name: visitor.name,
          text: 'Мы уже определились с тоном беседы, товарищ уполномоченный.',
        });
      }
      if (choiceId === 'intro_warm') {
        vstate.tone = 'warm';
        visitor.player_relation = clamp(visitor.player_relation + 6);
        shiftComposure(visitor, +6);
        return makeTurn({
          speaker_name: visitor.name,
          text: 'Хорошо, что прислали живого человека, а не очередного формалиста. Задавайте вопросы.',
          emotion: 'happy',
        });
      }
      vstate.tone = 'strict';
      shiftComposure(visitor, -8);
      visitor.player_relation = clamp(visitor.player_relation - 3);
      return makeTurn({
        speaker_name: visitor.name,
        text: 'Ясно. Будем строго по форме, товарищ уполномоченный.',
        emotion: 'neutral',
      });
    }

    if (kind === 'probe') {
      const branch = ctx.branches?.[choiceId];
      if (!branch) return makeTurn({ speaker_name: visitor.name, text: '...' });

      const bkey = `probe:${visitor.char_id}:${choiceId}`;
      vstate.branches.add(bkey);
      if (!flags.includes(bkey)) flags.push(bkey);

      const rewardKey = `dlg_reward:probe:${visitor.char_id}:${choiceId}`;
      if (!this.claimReward(visitor, rewardKey, true)) {
        let text =
          'Я вам на этот самый вопрос уже отвечал(а), начальник — ничего нового тут не выжмешь.';
        const pressureNote = registerPressure(visitor);
        if (pressureNote) text = `${text}\n\n${pressureNote}`;
        return makeTurn({ speaker_name: visitor.name, text, emotion: 'neutral' });
      }

      const relD = branch.rel_delta ?? 0;
      const compD = branch.comp_delta ?? 0;
      visitor.player_relation = clamp(visitor.player_relation + relD);
      const nerve = shiftComposure(visitor, compD);
      let text: string = branch.reply;
      const pressureNote = registerPressure(visitor);
      if (pressureNote) text = `${text}\n\n${pressureNote}`;
      if ((nerve === 'shaken' || nerve === 'cracked') && branch.nerve_slip) {
        text = `${text}\n\n(Собеседник сбивается: ${branch.nerve_slip})`;
      }
      if (!visitor.background_notes.includes(text)) visitor.background_notes.push(text);
      const insight = extractSightingFact(this.state, visitor, 'Детальный опрос');
      if (insight && (relD > 0 || nerve === 'shaken' || nerve === 'cracked')) {
        text = `${text}\n\n[В блокнот] ${insight}`;
      }
      return makeTurn({
        speaker_name: visitor.name,
        text,
        emotion: branch.mood ?? 'neutral',
      });
    }

    if (kind === 'followup_peer') {
      const rewardKey = ctx.reward_key;
      if (!this.claimReward(visitor, rewardKey, true)) {
        return makeTurn({ speaker_name: visitor.name, text: 'Мы уже всё выяснили на сегодня.' });
      }
      const peer: Character = ctx.peer;
      if (choiceId === 'fu_peer_soft') {
        visitor.player_relation = clamp(visitor.player_relation + 5);
        shiftComposure(visitor, +6);
        return makeTurn({
          speaker_name: visitor.name,
          text: `Надеюсь, ты правда разберёшься по совести, а не спустишь всех собак на ${peer.name.split(' ')[0]}.`,
          emotion: 'neutral',
        });
      }
      visitor.player_relation = clamp(visitor.player_relation - 5);
      shiftComposure(visitor, -10);
      return makeTurn({
        speaker_name: visitor.name,
        text: 'Значит, бумага тебе дороже людей. Запомни только: в посёлке такое не забывают.',
        emotion: 'angry',
      });
    }

    if (kind === 'followup_nerve') {
      const rewardKey = ctx.reward_key;
      if (!this.claimReward(visitor, rewardKey, true)) {
        return makeTurn({ speaker_name: visitor.name, text: 'Хватит уже об этом.' });
      }
      if (choiceId === 'fu_calm') {
        visitor.player_relation = clamp(visitor.player_relation + 7);
        shiftComposure(visitor, +14);
        const insight = extractSightingFact(this.state, visitor, 'После паузы');
        const extra = insight
          ? ` Раз ты по-людски: ${insight}`
          : ' Спасибо... отпустило чуть-чуть.';
        return makeTurn({
          speaker_name: visitor.name,
          text: `Сделал(а) глоток...${extra}`,
          emotion: 'happy',
        });
      }
      visitor.player_relation = clamp(visitor.player_relation - 7);
      const nerve = shiftComposure(visitor, -14);
      const insight = extractSightingFact(this.state, visitor, 'Срыв при разговоре');
      if (insight) {
        return makeTurn({
          speaker_name: visitor.name,
          text: `Отстань от меня! Хочешь знать — держи, только замолчи: ${insight}`,
          emotion: 'afraid',
        });
      }
      let base =
        nerve === 'cracked'
          ? 'Хватит давить! У всех тут нервы на пределе, а не только у меня!'
          : 'Не на ту струну давишь, начальник...';
      const pressureNote = registerPressure(visitor);
      if (pressureNote) base = `${base}\n\n${pressureNote}`;
      return makeTurn({ speaker_name: visitor.name, text: base, emotion: 'angry' });
    }

    if (kind === 'followup_act') {
      const rewardKey = ctx.reward_key;
      if (!this.claimReward(visitor, rewardKey, true)) {
        return makeTurn({
          speaker_name: visitor.name,
          text: 'Всё, что знал(а) про текущие дела, уже сказал(а).',
        });
      }
      if (choiceId === 'fu_act_ally') {
        visitor.player_relation = clamp(visitor.player_relation + 4);
        const insight = extractSightingFact(this.state, visitor, 'С места');
        if (insight) {
          return makeTurn({
            speaker_name: visitor.name,
            text: `Если до весны дотянуть надо — слушай, что видел(а): ${insight}`,
            emotion: 'happy',
          });
        }
        return makeTurn({
          speaker_name: visitor.name,
          text: 'Если заметишь кого с чужим мешком у просеки — я молчать не стану, сразу маякну.',
          emotion: 'happy',
        });
      }
      shiftComposure(visitor, -8);
      return makeTurn({
        speaker_name: visitor.name,
        text: 'В темноте имена не написаны, начальник. Кому надо — те сами проговорятся, если прижать фактом.',
        emotion: 'neutral',
      });
    }

    if (kind === 'arc_dilemma') {
      return handleArcDilemmaChoice(this.state, visitor, choiceId, ctx.arc, this.claimReward);
    }

    return makeTurn({ speaker_name: visitor.name, text: '...' });
  }

  presentLead(visitor: Character, leadId: string): DialogueTurn {
    return presentLeadToVisitor(this.state, visitor, leadId);
  }
}
