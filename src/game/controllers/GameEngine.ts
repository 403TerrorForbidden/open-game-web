import { canBeHiredAsKiller } from '../characterHelpers';
import { GAME_CONFIG, VILLAGE_MAP } from '../data/configs';
import {
  CLUE_INSPECT_RESPONSES,
  CONFRONTATION_REPLIES,
  getContextualQuip,
  getTacticReply,
  getTransferClueReply,
  getUnjustifiedReaction,
  INTIMIDATED_WITNESS_LINES,
  TACTIC_RESPONSES,
} from '../data/reactions';
import { HAYLOFT_ATMOSPHERE, HAYLOFT_SCENES } from '../data/stories';
import {
  ARCHIVIST_VERIFY_HINT,
  CULT_TRAIT_CATALOG,
  FEMALE_FLIRT_REPLIES,
  formatLine,
  pickGreeting,
  pickRandom,
  VOICE_PROFILES,
} from '../data/voices';
import { DialogueEngine } from '../dialogue/engine';
import { createNewGame } from '../generator';
import { ignorePendingCrisis } from '../night/crises';
import { evaluateNoteCompletion } from '../night/morning';
import { resolveNightPhase } from '../night/phase';
import { discoverLead } from '../night/storyDirector';
import { CULT_LOCATIONS } from '../night/world';
import {
  canJustifyExecution,
  canOvercomeIntimidation,
  checkCouncilStanding,
  checkFactsContradiction,
  clamp,
  computeCharacterEpilogues,
  computeVillageEpilogue,
  evaluateRaidOutcome,
  evaluateTactic,
  findContradictionPairsForChar,
  getDominantFaction,
  getLivingResidents,
  grantKeyIfTrusted,
  handOverClue,
  isFactionHostile,
  markFactionQuarrel,
  shiftComposure,
  shiftFactionRelation,
  stepRaidStage,
  verificationRefusal,
  willCoverFor,
} from '../rules';
import { addUniqueId, hasId } from '../rules/relations';
import {
  loadGame,
  recordMatch,
  saveGame,
  unlockAchievement,
} from '../storage';
import {
  type Character,
  type DialogueTopic,
  type DialogueTurn,
  EventBus,
  type GameState,
  type StatementFact,
  type WindowIncident,
} from '../types';

export class GameEngine {
  public bus: EventBus;
  public state: GameState | null = null;
  public currentVisitor: Character | null = null;
  public dialogueEngine: DialogueEngine | null = null;
  private recentGreetings: Record<string, string[]> = {};

  constructor(bus?: EventBus) {
    this.bus = bus ?? new EventBus();
  }

  private ensureServices(): void {
    if (this.state && !this.dialogueEngine) {
      this.dialogueEngine = new DialogueEngine(this.state);
    }
  }

  private persist(): void {
    if (this.state) saveGame(this.state, 1);
  }

  // --- Game Flow Controller -----------------------------------------------

  startNewGame(skipIntro = false): GameState {
    const st = createNewGame(VILLAGE_MAP.objects);
    st.phase = skipIntro ? 'morning_report' : 'intro';
    this.state = st;
    this.currentVisitor = null;
    this.recentGreetings = {};
    this.dialogueEngine = new DialogueEngine(st);
    this.persist();
    this.bus.publish('PHASE_CHANGED', { phase: st.phase, day: st.day });
    return st;
  }

  loadSavedGame(slotId = 1): GameState | null {
    const loaded = loadGame(slotId);
    if (loaded) {
      this.state = loaded;
      this.currentVisitor = null;
      this.recentGreetings = {};
      this.dialogueEngine = new DialogueEngine(loaded);
      this.bus.publish('PHASE_CHANGED', { phase: loaded.phase, day: loaded.day });
    }
    return loaded;
  }

  finishIntro(): void {
    if (!this.state) return;
    this.state.phase = 'morning_report';
    this.persist();
    this.bus.publish('PHASE_CHANGED', { phase: this.state.phase, day: this.state.day });
  }

  finishMorningReport(): void {
    if (!this.state) return;
    this.state.phase = 'morning_council';
    this.bus.publish('PHASE_CHANGED', { phase: this.state.phase, day: this.state.day });
  }

  proceedToDayDuty(): void {
    if (!this.state) return;
    const standing = checkCouncilStanding(this.state);
    if (standing.game_over_shame) {
      const ousted = standing.ousted_by_faction;
      let msg: string;
      if (ousted === 'moonshiners') {
        msg =
          'Вы сами возвысили самогонщиков в Совете, а затем пошли против них. ' +
          'Захваченный ими Совет 2/3 голосов потребовал вашего немедленного отстранения!';
      } else if (ousted === 'intelligentsia') {
        msg =
          'Интеллигенция захватила большинство в Совете вашими руками и, после конфликта с вами, ' +
          '2/3 голосов добилась вашего немедленного отстранения!';
      } else {
        msg = 'Совет деревни 2/3 голосов потребовал вашего немедленного отстранения.';
      }
      this.finishGame('defeat_council_shame', msg);
      return;
    }
    this.currentVisitor = null;
    this.state.phase = 'day_duty';
    this.persist();
    this.bus.publish('PHASE_CHANGED', { phase: 'day_duty', day: this.state.day });
  }

  councilExileResident(targetId: string): boolean {
    if (!this.state) return false;
    const standing = checkCouncilStanding(this.state);
    const target = this.state.characters[targetId];
    if (!standing.can_exile || !target || !target.alive || target.exiled) return false;

    target.exiled = true;
    this.state.council_exile_used = true;
    if (target.layer2_faction !== 'cult') {
      this.state.village_anger = Math.min(100, this.state.village_anger + 25);
      this.state.unjustified_victims.push(target.name);
      shiftFactionRelation(this.state, target.layer1_faction, -15);
      markFactionQuarrel(this.state, target, 2);
      this.state.council_feedback = `Решением Совета изгнан(а) ${target.name}. В деревне шепчутся, что ошибка дорого обойдётся.`;
    } else {
      this.state.council_feedback = `Решением Совета сектант ${target.name} выдворен(а) за околицу под конвоем.`;
    }

    if (!this.checkWinLossConditions()) {
      this.persist();
      this.bus.publish('RESIDENT_EXILED', { target_id: targetId });
    }
    return true;
  }

  presentCultClueToCouncil(clueId: string): boolean {
    if (!this.state) return false;
    const clue = this.state.clues[clueId];
    if (!clue || !clue.discovered_by_player || clue.category !== 'explicit_cult') return false;

    if (!Array.isArray(this.state.presented_council_clues)) {
      this.state.presented_council_clues = [];
    }
    if (hasId(this.state.presented_council_clues, clueId)) {
      this.state.council_feedback =
        'Эта улика уже приобщена к протоколу Совета — повторно расклад она не изменит.';
      return false;
    }

    const target = this.state.characters[clue.target_id];
    if (!target) return false;

    const isFake = clue.is_planted || clue.verified_by_archivist === false;
    if (isFake) {
      addUniqueId(this.state.presented_council_clues, clueId);
      this.state.village_anger = Math.min(100, this.state.village_anger + 15);
      for (const c of getLivingResidents(this.state)) {
        c.player_relation = clamp(c.player_relation - 10);
      }
      const msg = `ФАЛЬШИВКА! Совет распознал подделку против ${target.name} — доверие к следствию резко упало.`;
      this.state.council_feedback = msg;
      this.bus.publish('COUNCIL_CLUE_REJECTED', {
        target_id: target.char_id,
        clue_id: clueId,
        target_name: target.name,
        message: msg,
      });
      this.checkWinLossConditions();
      this.persist();
      return false;
    }

    addUniqueId(this.state.presented_council_clues, clueId);
    addUniqueId(this.state.proven_cult_ids, target.char_id);
    target.player_relation = clamp(target.player_relation - 60);
    for (const c of getLivingResidents(this.state)) {
      if (c.char_id !== target.char_id && c.layer2_faction !== 'cult') {
        c.player_relation = clamp(c.player_relation + 12);
      }
    }

    const msg = `УЛИКА ПРИНЯТА СОВЕТОМ! ${target.name} лишён(а) доверия односельчан.`;
    this.state.council_feedback = msg;
    this.persist();
    this.bus.publish('COUNCIL_CLUE_PRESENTED', {
      target_id: target.char_id,
      clue_id: clueId,
      target_name: target.name,
      message: msg,
    });
    return true;
  }

  proceedToEvening(): void {
    if (!this.state) return;
    this.currentVisitor = null;
    if (this.checkWinLossConditions()) return;
    this.state.phase = 'evening';
    this.persist();
    this.bus.publish('PHASE_CHANGED', { phase: 'evening', day: this.state.day });
  }

  runNightAndNextMorning(): string[] {
    if (!this.state) return [];
    this.currentVisitor = null;
    const crisisResult = ignorePendingCrisis(this.state);
    const logs = resolveNightPhase(this.state);
    if (crisisResult) {
      const line = `КРИЗИС ПРОИГНОРИРОВАН: ${crisisResult}`;
      logs.unshift(line);
      if (this.state.night_log !== logs) {
        this.state.night_log.unshift(line);
      }
    }
    if (this.checkWinLossConditions()) return logs;
    this.persist();
    this.bus.publish('PHASE_CHANGED', { phase: 'morning_report', day: this.state.day });
    return logs;
  }

  checkWinLossConditions(): boolean {
    if (!this.state || this.state.phase === 'ending') return false;
    const living = getLivingResidents(this.state);
    const cultAlive = living.filter((c) => c.layer2_faction === 'cult');

    if (cultAlive.length === 0) {
      if (this.state.unjustified_victims.length >= 2) {
        this.finishGame(
          'victory_bloody_purge',
          'Ячейка Культа уничтожена, тайна печи и живой закваски вскрыта, но ценой бессудных расправ. ' +
            'Районная комиссия возбудила дело о превышении полномочий.',
        );
      } else if (
        this.state.ritual_progress < 75 &&
        this.state.unjustified_victims.length === 0
      ) {
        this.finishGame(
          'victory_cult_destroyed_gromov_saved',
          'Все трое фанатиков обезврежены! В погребе при мельнице открылась жуткая правда: Громова ' +
            'опаивали сладкой болтушкой со спорыньёй, готовя из него живую закваску для Первого Хлеба. ' +
            'Вы успели погасить печь и вытащить лейтенанта живым.',
        );
      } else {
        this.finishGame(
          'victory_cult_destroyed',
          'Все трое фанатиков Культа Колобка обезврежены! Вы вовремя потушили печь, не дав сектантам ' +
            'пустить истощённого Громова на живую закваску для обряда. Посёлок спасён.',
        );
      }
      return true;
    }

    if (this.state.ritual_progress >= this.state.ritual_max) {
      this.finishGame(
        'defeat_ritual_complete',
        'Культ Колобка завершил обряд Первого Хлеба до заморозков, обратив Громова в живую закваску ' +
          'в потайном чане под сводом мельницы. Посёлок «Заря-12» погрузился во тьму.',
      );
      return true;
    }

    if (this.state.village_anger >= 100) {
      this.finishGame(
        'defeat_village_revolt',
        'Разъярённая толпа взяла дежурную часть штурмом после ваших расправ.',
      );
      return true;
    }

    return false;
  }

  private finishGame(endingCode: string, summary: string): void {
    if (!this.state) return;
    this.state.phase = 'ending';
    this.state.ending_code = endingCode;
    this.state.ending_summary = summary;
    if (endingCode.startsWith('victory')) {
      const [epTitle, epBody] = computeVillageEpilogue(this.state);
      const charEps = computeCharacterEpilogues(this.state);
      const highlights = charEps.slice(0, 4).join('\n');
      this.state.village_epilogue = `${epTitle}\n${epBody}\n${highlights}`;
      unlockAchievement(
        'cult_breaker',
        'Дело № 14/86 закрыто',
        'Разоблачил всех трёх участников Культа Колобка в совхозе «Заря-12».',
      );
      addUniqueId(this.state.achievements_unlocked, 'cult_breaker');
      if (endingCode === 'victory_cult_destroyed_gromov_saved') {
        unlockAchievement(
          'gromov_rescued',
          'Своих не бросаем',
          'Спас лейтенанта Петра Громова без единой бессудной жертвы.',
        );
        addUniqueId(this.state.achievements_unlocked, 'gromov_rescued');
      }
    } else {
      this.state.village_epilogue = '';
    }
    recordMatch(this.state);
    this.persist();
    this.bus.publish('GAME_ENDED', { ending_code: endingCode, summary });
  }

  startInteractiveRaid(): void {
    if (!this.state) return;
    this.state.raid_phase = 1;
    this.state.raid_log = [];
    this.state.raid_stealth = true;
    this.state.raid_shots = 0;
    this.state.raid_gromov_rescued = false;
    this.state.phase = 'night_raid';
    this.bus.publish('PHASE_CHANGED', { phase: 'night_raid', day: this.state.day });
  }

  advanceRaidStage(action: string): Record<string, any> {
    if (!this.state) return { done: true, ok: false, summary: 'Нет активного дела.' };
    if ((this.state.raid_phase ?? 0) <= 0) {
      this.state.raid_phase = 1;
      this.state.raid_log = [];
      this.state.raid_stealth = true;
      this.state.raid_shots = 0;
      this.state.raid_gromov_rescued = false;
    }

    const idx = Math.max(0, Math.min(2, this.state.cult_site_index));
    const siteName = CULT_LOCATIONS[idx][2];
    const res = stepRaidStage(this.state, action, siteName);
    if (!res.done) {
      this.persist();
      return res;
    }

    this.state.raid_completed = true;
    const cultAlive = getLivingResidents(this.state).filter((c) => c.layer2_faction === 'cult');
    const [ok, code, summary] = evaluateRaidOutcome(
      this.state,
      res.cult_alive_count ?? cultAlive.length,
      Boolean(res.stealth_approach),
      res.used_bullets ?? 0,
      res.allies_count ?? 0,
      siteName,
    );
    if (ok) {
      for (const c of cultAlive) c.alive = false;
    }
    this.finishGame(code, summary);
    return { ...res, ok, code, summary };
  }

  // --- Interrogation & Queue ----------------------------------------------

  remainingCallBudget(): number {
    if (!this.state) return 0;
    const limit = GAME_CONFIG.balance.daily_call_limit ?? 6;
    const used = Math.max(0, this.state.calls_used_today ?? 0);
    return Math.max(0, limit - used);
  }

  setDailyCallQueue(charIds: string[]): boolean {
    if (!this.state) return false;
    const remaining = this.remainingCallBudget();
    if (remaining <= 0) {
      this.state.call_queue = [];
      this.state.calls_left_today = 0;
      this.bus.publish('QUEUE_UPDATED', { queue: [] });
      this.bus.publish('SYSTEM_MSG', {
        text: 'Дневной лимит вызовов (6/6) исчерпан. Завершайте смену и переходите к вечеру.',
      });
      return false;
    }
    const valid: string[] = [];
    for (const cid of charIds) {
      if (valid.length >= remaining) break;
      const ch = this.state.characters[cid];
      if (ch && ch.alive && !ch.exiled && !ch.in_kpz && !valid.includes(cid)) {
        valid.push(cid);
      }
    }
    this.state.call_queue = valid;
    this.state.calls_left_today = remaining;
    this.bus.publish('QUEUE_UPDATED', { queue: valid });
    return true;
  }

  private consumeAction(): boolean {
    if (!this.state || !this.currentVisitor) return false;
    if (this.state.visitor_actions_left <= 0) {
      this.bus.publish('SYSTEM_MSG', {
        text: 'Лимит действий (3/3) исчерпан. Нажмите «Следующий →».',
      });
      return false;
    }
    this.state.visitor_actions_left -= 1;
    return true;
  }

  private pickGreetingNoRepeat(ch: Character): [string, string] {
    if (!this.recentGreetings[ch.char_id]) this.recentGreetings[ch.char_id] = [];
    const recent = this.recentGreetings[ch.char_id];
    let last: [string, string] = ['', 'neutral'];
    for (let i = 0; i < 5; i++) {
      last = pickGreeting(ch.char_id, ch.player_relation);
      if (!recent.includes(last[0])) break;
    }
    recent.push(last[0]);
    if (recent.length > 2) recent.shift();
    return last;
  }

  private buildOpeningGreeting(
    ch: Character,
    incident: WindowIncident | null,
  ): [string, string] {
    if (!this.state) return ['', 'neutral'];
    const [greeting, emo] = this.pickGreetingNoRepeat(ch);

    if (
      this.state.unjustified_victims.length > 0 &&
      !ch.is_faction_leader &&
      ch.player_relation < 55
    ) {
      const victimName = pickRandom(this.state.unjustified_victims);
      const victim = Object.values(this.state.characters).find((c) => c.name === victimName);
      const isLove = Boolean(victim && victim.char_id === ch.love_id);
      const isFriend = Boolean(victim && ch.friend_ids.includes(victim.char_id));
      const isEnemy = Boolean(victim && ch.enemy_ids.includes(victim.char_id));
      const reaction = getUnjustifiedReaction(
        ch.bravery,
        ch.intelligence,
        ch.greed,
        isLove,
        isFriend,
        isEnemy,
        victimName,
      );
      return [`${reaction} ${greeting}`, 'angry'];
    }

    if (ch.intimidated_by_cult) {
      return [pickRandom(INTIMIDATED_WITNESS_LINES), 'afraid'];
    }

    if (incident !== null) {
      return [incident.text, incident.kind === 'enemy_accusation' ? 'angry' : 'neutral'];
    }

    const giftFlag = `moon_gift_d${this.state.day}`;
    if (!Array.isArray(ch.memory_flags)) ch.memory_flags = [];
    if (
      ch.layer1_faction === 'moonshiners' &&
      ch.layer2_faction !== 'cult' &&
      ch.player_relation >= 45 &&
      !ch.memory_flags.includes(giftFlag) &&
      Math.random() < 0.5
    ) {
      ch.memory_flags.push(giftFlag);
      let giftNote: string;
      if (Math.random() < 0.55) {
        this.state.vodka += 1;
        giftNote = 'Держи бутылку первача — от меня лично, по дружбе.';
      } else {
        const item = Math.random() < 0.5 ? 'Тушёнка' : 'Книга';
        this.state.gifts.push(item);
        giftNote = `Вот тебе ${item.toLowerCase()} — пригодится.`;
      }
      return [`${greeting} ${giftNote}`, 'happy'];
    }

    if (ch.can_verify_clues && ch.player_relation >= 15 && Math.random() < 0.45) {
      return [`${greeting} ${ARCHIVIST_VERIFY_HINT}`, emo];
    }

    if (
      ch.layer2_faction === 'psycho' &&
      ch.psycho_revealed &&
      (this.state.psycho_blackmail_stage ?? 0) >= 1
    ) {
      return [
        `${greeting} Помнишь наше ночное дело, начальник? Кровь не смывается... теперь мы в одной упряжке.`,
        ch.player_relation < 80 ? 'afraid' : 'neutral',
      ];
    }

    const ritual = this.state.ritual_progress ?? 0;
    if (ritual >= 75 && ch.layer2_faction === 'cult') {
      return [
        `${greeting} Слышишь, как печь на просеке гудит? Закваска вот-вот поднимется...`,
        'happy',
      ];
    }
    if (ritual >= 55 && ch.layer2_faction !== 'cult' && Math.random() < 0.35) {
      return [
        `${greeting} У коровы утром молоко с кислинкой пошло, и из леса сладким дымом тянет...`,
        'afraid',
      ];
    }

    return [greeting, emo];
  }

  callResidentToWindow(charId: string): boolean {
    if (!this.state) return false;
    this.ensureServices();
    const ch = this.state.characters[charId];
    if (!ch || !ch.alive || ch.exiled || ch.in_kpz) return false;

    if (this.state.phase === 'day_duty') {
      if (this.remainingCallBudget() <= 0) {
        this.bus.publish('SYSTEM_MSG', {
          text: 'Лимит вызовов на смену (6/6) исчерпан. Завершите смену >>',
        });
        return false;
      }
      this.state.calls_used_today = (this.state.calls_used_today ?? 0) + 1;
      this.state.calls_left_today = this.remainingCallBudget();
    }

    this.state.visitor_actions_left = 3;
    this.currentVisitor = ch;
    this.dialogueEngine!.startConversation(ch);
    const incident = this.getCurrentIncident();
    const [greeting, emo] = this.buildOpeningGreeting(ch, incident);
    this.persist();
    this.bus.publish('VISITOR_CALLED', {
      char_id: ch.char_id,
      name: ch.name,
      text: greeting,
      emotion: emo,
      actions_left: this.state.visitor_actions_left,
      incident,
    });
    return true;
  }

  callNextInQueue(): boolean {
    if (!this.state || this.state.phase !== 'day_duty') return false;
    this.ensureServices();
    const rem = this.remainingCallBudget();
    let nextChar: Character | null = null;

    if (rem <= 0) {
      this.state.call_queue = [];
      this.state.calls_left_today = 0;
    } else {
      while (this.state.call_queue.length > 0) {
        const nextId = this.state.call_queue.shift()!;
        const ch = this.state.characters[nextId];
        if (ch && ch.alive && !ch.exiled && !ch.in_kpz) {
          this.state.calls_used_today = (this.state.calls_used_today ?? 0) + 1;
          this.state.calls_left_today = this.remainingCallBudget();
          this.state.visitor_actions_left = 3;
          nextChar = ch;
          break;
        }
      }
      if (!nextChar) {
        this.state.calls_left_today = this.remainingCallBudget();
      }
    }

    if (!nextChar) {
      this.currentVisitor = null;
      this.bus.publish('VISITOR_DISMISSED', { reason: 'queue_empty' });
      const remAfter = this.remainingCallBudget();
      const msg =
        remAfter <= 0
          ? 'Дневной лимит вызовов (6/6) исчерпан. Нажмите «Завершить смену >>».'
          : `Очередь пуста (осталось вызовов на смену: ${remAfter}/6). Вызовите по Телефону.`;
      this.bus.publish('SYSTEM_MSG', { text: msg });
      return false;
    }

    this.currentVisitor = nextChar;
    this.dialogueEngine!.startConversation(nextChar);
    const incident = this.getCurrentIncident();
    const [greeting, emo] = this.buildOpeningGreeting(nextChar, incident);
    this.persist();
    this.bus.publish('VISITOR_CALLED', {
      char_id: nextChar.char_id,
      name: nextChar.name,
      text: greeting,
      emotion: emo,
      actions_left: this.state.visitor_actions_left,
      incident,
    });
    return true;
  }

  getCurrentIncident(): WindowIncident | null {
    if (!this.state || !this.currentVisitor) return null;
    const vid = this.currentVisitor.char_id;
    return (
      this.state.daily_incidents.find((inc) => inc.visitor_id === vid && !inc.resolved) ?? null
    );
  }

  resolveCurrentIncident(accept: boolean): boolean {
    if (!this.state || !this.currentVisitor) return false;
    const inc = this.getCurrentIncident();
    const v = this.currentVisitor;
    if (!inc) return false;

    inc.resolved = true;
    const subj = this.state.characters[inc.subject_id];
    const nightDay = Math.max(0, this.state.day - 1);
    let reply: string;
    let emo: string;

    if (inc.kind === 'enemy_accusation') {
      if (accept && subj) {
        v.player_relation = clamp(v.player_relation + 6);
        subj.player_relation = clamp(subj.player_relation - 8);
        const fid = `inc_acc_${inc.incident_id}`;
        if (!this.state.facts.some((f) => f.fact_id === fid)) {
          this.state.facts.push({
            fact_id: fid,
            speaker_id: v.char_id,
            subject_id: subj.char_id,
            day: nightDay,
            half: 2,
            ray: 1,
            location_type: 'sighting',
            summary: `[Заявление: ${v.name}] Утверждает, что ${subj.name} ходил с мешком на запад к просеке`,
            is_lie: subj.layer2_faction !== 'cult',
            doubt: 0,
          });
        }
        reply =
          'Хорошо, что записали в журнал! Проверьте его, товарищ начальник, не спускайте на тормозах.';
        emo = 'happy';
      } else {
        v.player_relation = clamp(v.player_relation - 6);
        if (subj) subj.player_relation = clamp(subj.player_relation + 4);
        reply = 'Не верите мне — дело ваше. Только когда беда грянет, вспомните мои слова.';
        emo = 'angry';
      }
    } else if (inc.kind === 'noise_complaint') {
      if (accept) {
        v.player_relation = clamp(v.player_relation + 8);
        const gotKey = grantKeyIfTrusted(v);
        this.state.patrol_boost_ray = inc.target_ray || v.house_ray || 2;
        this.state.village_anger = Math.max(0, this.state.village_anger - 3);
        reply = `Спасибо, товарищ начальник! Дозор в секторе ${this.state.patrol_boost_ray} лишним не будет.`;
        if (gotKey) {
          reply += ' Вот запасной ключ от моих сеней — осмотрите, если понадобится.';
        }
        emo = 'happy';
      } else {
        v.player_relation = clamp(v.player_relation - 5);
        reply = 'Понятно. Значит, самим придётся засов покрепче закрывать.';
        emo = 'neutral';
      }
    } else if (inc.kind === 'theft_report') {
      if (accept && subj) {
        v.player_relation = clamp(v.player_relation + 7);
        subj.player_relation = clamp(subj.player_relation - 6);
        this.state.pending_theft_check = subj.char_id;
        this.state.village_anger = Math.max(0, this.state.village_anger - 2);
        const fid = `inc_sig_${inc.incident_id}`;
        if (!this.state.facts.some((f) => f.fact_id === fid)) {
          this.state.facts.push({
            fact_id: fid,
            speaker_id: v.char_id,
            subject_id: subj.char_id,
            day: nightDay,
            half: 1,
            ray: subj.house_ray,
            location_type: 'errand',
            summary: `[Заявление: ${v.name}] Подозревает ${subj.name} в пропаже свечей; назначена проверка кладовой`,
            is_lie: false,
            doubt: 0,
          });
        }
        reply =
          'Ордер оформлен. Ночью загляните в его кладовую — посмотрите, что там припрятано.';
        emo = 'happy';
      } else {
        v.player_relation = clamp(v.player_relation - 5);
        if (subj) subj.player_relation = clamp(subj.player_relation + 4);
        reply = 'Ну и ладно, будем сами за своим хозяйством глядеть.';
        emo = 'neutral';
      }
    } else if (inc.kind === 'strange_books') {
      if (accept && subj) {
        v.player_relation = clamp(v.player_relation + 7);
        subj.player_relation = clamp(subj.player_relation - 6);
        const fid = `inc_books_${inc.incident_id}`;
        if (!this.state.facts.some((f) => f.fact_id === fid)) {
          this.state.facts.push({
            fact_id: fid,
            speaker_id: v.char_id,
            subject_id: subj.char_id,
            day: nightDay,
            half: 2,
            ray: subj.house_ray,
            location_type: 'errand',
            summary: `[Донос: ${v.name}] Видел(а) у ${subj.name} старые тетрадки 1934 года и восковые свечи в избе`,
            is_lie: subj.layer2_faction !== 'cult',
            doubt: 0,
          });
        }
        reply = 'Записал(а), товарищ. Проверим избу и тетрадки — ночью, тихо.';
        emo = 'happy';
      } else {
        v.player_relation = clamp(v.player_relation - 5);
        reply = 'Как хотите. Только свечи сами себя не зажигают.';
        emo = 'neutral';
      }
    } else if (inc.kind === 'sweet_taste') {
      if (accept) {
        v.player_relation = clamp(v.player_relation + 6);
        if (subj) subj.player_relation = clamp(subj.player_relation - 4);
        this.state.village_anger = Math.max(0, this.state.village_anger - 3);
        reply = 'Проверим муку и припасы. А пока — не пейте из чужого ковша.';
        emo = 'happy';
      } else {
        v.player_relation = clamp(v.player_relation - 4);
        reply = 'Привкус, говорите... Ладно, значит, сами разбирались.';
        emo = 'neutral';
      }
    } else if (inc.kind === 'ash_hands') {
      if (accept && subj) {
        v.player_relation = clamp(v.player_relation + 7);
        subj.player_relation = clamp(subj.player_relation - 8);
        const fid = `inc_ash_${inc.incident_id}`;
        if (!this.state.facts.some((f) => f.fact_id === fid)) {
          this.state.facts.push({
            fact_id: fid,
            speaker_id: v.char_id,
            subject_id: subj.char_id,
            day: nightDay,
            half: 1,
            ray: subj.house_ray,
            location_type: 'sighting',
            summary: `[Заявление: ${v.name}] У ${subj.name} утром рукава в печёной золе, под ногтями чёрно`,
            is_lie: subj.layer2_faction !== 'cult',
            doubt: 0,
          });
        }
        reply = 'Заявление в журнале. Зола золой, а проверим всех, у кого печь не топлена.';
        emo = 'happy';
      } else {
        v.player_relation = clamp(v.player_relation - 6);
        reply = 'Не верите — ваше дело. Когда печь загудит, вспомните мои слова.';
        emo = 'angry';
      }
    } else if (inc.kind === 'night_baking') {
      if (accept) {
        v.player_relation = clamp(v.player_relation + 7);
        this.state.patrol_boost_ray = inc.target_ray || 2;
        this.state.village_anger = Math.max(0, this.state.village_anger - 3);
        reply = `Дозор у старой мельницы выставлен (луч ${this.state.patrol_boost_ray}). Пусть только сунутся.`;
        emo = 'happy';
      } else {
        v.player_relation = clamp(v.player_relation - 5);
        reply = 'Значит, гуденье нам не мерещится. Спокойной ночи, начальник.';
        emo = 'neutral';
      }
    } else if (inc.kind === 'lead_tip') {
      if (accept) {
        const lead = discoverLead(this.state, inc.target_lead_id ?? '');
        v.player_relation = clamp(v.player_relation + 6);
        reply = lead
          ? `Спасибо на добром слове. Про «${lead.title}» теперь в деле — читайте журнал, товарищ.`
          : 'Спасибо на добром слове. Записал(а) всё, что знал(а).';
        emo = 'happy';
      } else {
        v.player_relation = clamp(v.player_relation - 5);
        reply = 'Слухи так слухи. Только потом не спрашивайте, чего молчал(а).';
        emo = 'neutral';
      }
    } else if (accept && subj) {
      v.player_relation = clamp(v.player_relation + 7);
      subj.player_relation = clamp(subj.player_relation - 6);
      this.state.village_anger = Math.max(0, this.state.village_anger - 2);
      const fid = `inc_sig_${inc.incident_id}`;
      if (!this.state.facts.some((f) => f.fact_id === fid)) {
        this.state.facts.push({
          fact_id: fid,
          speaker_id: v.char_id,
          subject_id: subj.char_id,
          day: nightDay,
          half: 1,
          ray: subj.house_ray,
          location_type: 'errand',
          summary: `[Жалоба: ${v.name}] Заметил(а) ${subj.name} возле сараев в 1-ю пол. ночи`,
          is_lie: false,
          doubt: 0,
        });
      }
      reply = 'Расписку поставил(а). Надеюсь, найдёте, куда добро из посёлка уплывает.';
      emo = 'happy';
    } else {
      v.player_relation = clamp(v.player_relation - 5);
      if (subj) subj.player_relation = clamp(subj.player_relation + 4);
      reply = 'Ну и ладно, будем сами за своим хозяйством глядеть.';
      emo = 'neutral';
    }

    this.persist();
    this.bus.publish('INCIDENT_RESOLVED', { incident_id: inc.incident_id, accepted: accept });
    this.bus.publish('SHOW_DIALOGUE', { text: reply, emotion: emo, speaker: v.name });
    return true;
  }

  getContextualTopics(): DialogueTopic[] {
    if (!this.state) return [];
    this.ensureServices();
    return this.dialogueEngine!.getContextualTopics(this.currentVisitor);
  }

  startTopic(topicId: string): DialogueTurn | null {
    if (!this.state || !this.currentVisitor) return null;
    this.ensureServices();
    const v = this.currentVisitor;
    const topics = this.getContextualTopics();
    const topic = topics.find((t) => t.topic_id === topicId);

    if (topicId.startsWith('arc:')) {
      const [canArc] = this.dialogueEngine!.canAdvanceArc(v);
      if (!canArc) {
        const turn = this.dialogueEngine!.startTopic(v, topicId);
        this.bus.publish('SHOW_DIALOGUE', {
          text: turn.text,
          emotion: turn.emotion,
          choices: turn.choices,
          speaker: turn.speaker_name,
        });
        return turn;
      }
    }

    if (topic && topic.cost > 0 && !this.consumeAction()) return null;
    const turn = this.dialogueEngine!.startTopic(v, topicId);
    this.persist();
    this.bus.publish('SHOW_DIALOGUE', {
      text: turn.text,
      emotion: turn.emotion,
      choices: turn.choices,
      speaker: turn.speaker_name,
    });
    return turn;
  }

  chooseDialogueBranch(choiceId: string): DialogueTurn | null {
    if (!this.state || !this.currentVisitor) return null;
    this.ensureServices();
    const turn = this.dialogueEngine!.chooseBranch(this.currentVisitor, choiceId);
    this.persist();
    this.bus.publish('SHOW_DIALOGUE', {
      text: turn.text,
      emotion: turn.emotion,
      choices: turn.choices,
      speaker: turn.speaker_name,
    });
    return turn;
  }

  presentLead(leadId: string): DialogueTurn | null {
    if (!this.state || !this.currentVisitor || !this.consumeAction()) return null;
    this.ensureServices();
    const turn = this.dialogueEngine!.presentLead(this.currentVisitor, leadId);
    this.persist();
    this.bus.publish('SHOW_DIALOGUE', {
      text: turn.text,
      emotion: turn.emotion,
      choices: turn.choices,
      speaker: turn.speaker_name,
    });
    return turn;
  }

  // --- Direct Interrogation Actions ---------------------------------------

  private extractInsightToNotebook(
    speaker: Character,
    tag = 'Инсайд',
  ): [string, number, string] | null {
    if (!this.state) return null;
    for (let i = speaker.known_sightings.length - 1; i >= 0; i--) {
      const s = speaker.known_sightings[i];
      const target = this.state.characters[s.target_id];
      if (!target || target.char_id === speaker.char_id) continue;
      if (willCoverFor(speaker, target, this.state.proven_cult_ids)) continue;

      const factId = `ins_${speaker.char_id}_${target.char_id}_d${s.day}_h${s.half}`;
      if (this.state.facts.some((f) => f.fact_id === factId)) continue;

      this.state.facts.push({
        fact_id: factId,
        speaker_id: speaker.char_id,
        subject_id: target.char_id,
        day: s.day,
        half: s.half,
        ray: s.ray,
        location_type: 'sighting',
        summary: `[${tag} от ${speaker.name}] В ${s.half}-ю пол. ночи ${target.name} ${s.location_label}`,
        is_lie: false,
        doubt: 0,
      });
      return [target.name, s.half, s.location_label];
    }
    return null;
  }

  private tryEmitCoverOrSlander(speaker: Character): string | null {
    if (!this.state) return null;
    const nightDay = Math.max(0, this.state.day - 1);
    const closeIds = [...(speaker.love_id ? [speaker.love_id] : []), ...speaker.friend_ids];

    for (const cid of closeIds) {
      const peer = this.state.characters[cid];
      if (!peer || !peer.alive || peer.exiled || peer.in_kpz) continue;
      if (hasId(this.state.proven_cult_ids, peer.char_id)) continue;
      for (const half of [1, 2]) {
        const sched = peer.last_night_schedule[half];
        if (sched && sched[1] !== 'home' && sched[1] !== 'kpz' && sched[1] !== 'dead') {
          const fid = `cover_${speaker.char_id}_${peer.char_id}_d${nightDay}_h${half}`;
          if (this.state.facts.some((f) => f.fact_id === fid)) continue;
          this.state.facts.push({
            fact_id: fid,
            speaker_id: speaker.char_id,
            subject_id: peer.char_id,
            day: nightDay,
            half,
            ray: peer.house_ray,
            location_type: 'home',
            summary: `[Порука: ${speaker.name}] Уверяет, что в ${half}-ю пол. ночи ${peer.name} сидел(а) дома`,
            is_lie: true,
            doubt: 0,
          });
          return `Ручаюсь за своего человека: в ${half}-ю пол. ночи ${peer.name} точно никуда со двора не выходил(а).`;
        }
      }
    }

    for (const eid of speaker.enemy_ids) {
      const enemy = this.state.characters[eid];
      if (!enemy || !enemy.alive || enemy.exiled || enemy.in_kpz) continue;
      const fid = `slander_${speaker.char_id}_${enemy.char_id}_d${nightDay}_h1`;
      if (this.state.facts.some((f) => f.fact_id === fid)) continue;
      this.state.facts.push({
        fact_id: fid,
        speaker_id: speaker.char_id,
        subject_id: enemy.char_id,
        day: nightDay,
        half: 1,
        ray: enemy.house_ray !== 1 ? 1 : 3,
        location_type: 'sighting',
        summary: `[Навет: ${speaker.name}] Твердит, что в 1-ю пол. ночи ${enemy.name} шёл в сторону лесной просеки`,
        is_lie: enemy.layer2_faction !== 'cult',
        doubt: 0,
      });
      return `Не верьте вы этому типу — ${enemy.name} по ночам точно к лесной просеке шляется, я сам(а) силуэт видел(а)!`;
    }

    return null;
  }

  private crackRealNightOuting(speaker: Character, tag = 'Шантаж'): string | null {
    if (!this.state) return null;
    const nightDay = Math.max(0, this.state.day - 1);
    const candidates = Object.values(this.state.characters)
      .filter(
        (c) =>
          c.alive &&
          !c.exiled &&
          c.char_id !== speaker.char_id &&
          !willCoverFor(speaker, c, this.state!.proven_cult_ids),
      )
      .sort((a, b) => (a.layer2_faction === 'cult' ? 0 : 1) - (b.layer2_faction === 'cult' ? 0 : 1));

    for (const c of candidates) {
      for (const half of [1, 2]) {
        const sched = c.last_night_schedule[half];
        if (!sched || sched[1] === 'home' || sched[1] === 'kpz' || sched[1] === 'dead') continue;
        const [ray, locType, label] = sched;
        const fid = `bm_crack_${speaker.char_id}_${c.char_id}_d${nightDay}_h${half}`;
        if (this.state.facts.some((f) => f.fact_id === fid)) continue;
        const dirWord: Record<number, string> = {
          1: 'западной',
          2: 'северной',
          3: 'восточной',
        };
        const dw = dirWord[ray] ?? 'дальней';
        let detail: string;
        if (locType === 'shrine' || locType === 'bakery' || locType === 'glade') {
          detail = `уходил(а) на ${dw} просеку с тяжёлым мешком и воском`;
        } else if (locType === 'barn' || locType === 'cellar' || locType === 'shed') {
          detail = `пробирался(лась) к ${dw} заимке с бидонами — похоже, гнали спирт`;
        } else {
          detail = `был(а) вне дома (${label.toLowerCase()})`;
        }
        this.state.facts.push({
          fact_id: fid,
          speaker_id: speaker.char_id,
          subject_id: c.char_id,
          day: nightDay,
          half,
          ray,
          location_type: locType,
          summary: `[${tag}: ${speaker.name}] Сдал(а) ${c.name}: в ${half}-ю пол. ночи ${detail}`,
          is_lie: false,
          doubt: 0,
        });
        return `Если проверишь ${c.name} за ${half}-ю половину ночи — дома его(её) не было: ${detail}!`;
      }
    }
    return null;
  }

  private legendPeerFor(v: Character): Character | null {
    if (!this.state) return null;
    const candidates: Character[] = [];
    for (const pid of [...v.friend_ids, ...(v.love_id ? [v.love_id] : [])]) {
      const c = this.state.characters[pid];
      if (c && c.alive && !c.exiled && !c.in_kpz && c.char_id !== v.char_id) {
        candidates.push(c);
      }
    }
    if (candidates.length === 0) {
      for (const c of Object.values(this.state.characters)) {
        if (c.alive && !c.exiled && !c.in_kpz && c.char_id !== v.char_id) {
          candidates.push(c);
        }
      }
    }
    return candidates.length > 0 ? pickRandom(candidates) : null;
  }

  private informOnOther(v: Character): string | null {
    if (!this.state) return null;
    const nightDay = Math.max(0, this.state.day - 1);
    const candidates = Object.values(this.state.characters)
      .filter(
        (c) =>
          c.alive &&
          !c.exiled &&
          c.char_id !== v.char_id &&
          !willCoverFor(v, c, this.state!.proven_cult_ids),
      )
      .sort((a, b) => {
        const aCultTarget = v.layer2_faction === 'cult' && a.layer2_faction !== 'cult' ? 0 : 1;
        const bCultTarget = v.layer2_faction === 'cult' && b.layer2_faction !== 'cult' ? 0 : 1;
        return aCultTarget - bCultTarget;
      });

    for (const c of candidates) {
      for (const half of [1, 2]) {
        const sched = c.last_night_schedule[half];
        if (!sched || sched[1] === 'home' || sched[1] === 'kpz' || sched[1] === 'dead') continue;
        const [ray, locType, label] = sched;
        const fid = `inform_${v.char_id}_${c.char_id}_d${nightDay}_h${half}`;
        if (this.state.facts.some((f) => f.fact_id === fid)) continue;
        this.state.facts.push({
          fact_id: fid,
          speaker_id: v.char_id,
          subject_id: c.char_id,
          day: nightDay,
          half,
          ray,
          location_type: locType,
          summary: `[Донос под давлением: ${v.name}] ${c.name} в ${half}-ю пол. ночи был(а) не дома — ${label.toLowerCase()}`,
          is_lie: false,
          doubt: 0,
        });
        return (
          `Хорошо-хорошо, только не при мне шумите! ${c.name} той ночью по небу ходил(а): ` +
          `в ${half}-й половине его(её) видели — ${label.toLowerCase()}. Проверяйте, мне скрывать нечего!`
        );
      }
    }
    return null;
  }

  askNightWhereabouts(half = 1): void {
    if (!this.state || !this.currentVisitor || !this.consumeAction()) return;
    const v = this.currentVisitor;
    const prof = VOICE_PROFILES[v.char_id] ?? VOICE_PROFILES.chairman;
    const nightDay = Math.max(0, this.state.day - 1);
    const actual = v.last_night_schedule[half];

    let reply: string;
    let ray: number;
    let locType: string;
    let isLie: boolean;
    let factSummary: string;

    if (
      actual &&
      (actual[1] === 'visit' || actual[1] === 'errand') &&
      v.player_relation >= 25 &&
      v.layer2_faction !== 'cult'
    ) {
      [ray, locType] = actual;
      const label = actual[2];
      reply = `Скрывать нечего: в ${half}-ю половину ночи я был(а) — ${label.toLowerCase()}.`;
      isLie = false;
      factSummary = `[${v.name}] Показания за ${half}-ю пол. ночи: ${label}`;
    } else {
      const intel = v.intelligence ?? 5;
      const peer = this.legendPeerFor(v);
      const useLegend = peer !== null && (intel >= 7 || (intel >= 4 && Math.random() < 0.45));
      if (useLegend && peer) {
        ray = peer.house_ray;
        locType = 'visit';
        isLie = !(actual && actual[1] === 'visit' && actual[0] === ray);
        reply =
          `В ${half}-ю половину ночи меня дома не ждали: я был(а) в гостях ` +
          `у ${peer.name}, у него(неё) на дворе и засиделся(лась). ` +
          'Хотите — спросите, живут люди не в лесу.';
        factSummary = `[${v.name}] Утверждает: в ${half}-ю пол. ночи был(а) в гостях у ${peer.name} (${peer.home_locative})`;
      } else {
        const tpl = pickRandom(prof.alibi);
        reply = formatLine(tpl, { half, place_loc: v.home_locative });
        ray = v.house_ray;
        locType = 'home';
        isLie = Boolean(actual && actual[1] !== 'home');
        factSummary = `[${v.name}] Утверждает: в ${half}-ю пол. ночи был(а) ${v.home_locative}`;
      }
    }

    const fid = `alibi_${v.char_id}_d${nightDay}_h${half}`;
    if (!this.state.facts.some((f) => f.fact_id === fid)) {
      this.state.facts.push({
        fact_id: fid,
        speaker_id: v.char_id,
        subject_id: v.char_id,
        day: nightDay,
        half,
        ray,
        location_type: locType,
        summary: factSummary,
        is_lie: isLie,
        doubt: 0,
      });
    }

    this.persist();
    this.bus.publish('SHOW_DIALOGUE', { text: reply, emotion: 'neutral', speaker: v.name });
  }

  askAboutSightings(): void {
    if (!this.state || !this.currentVisitor || !this.consumeAction()) return;
    const v = this.currentVisitor;
    const domF = getDominantFaction(this.state);
    if (
      domF &&
      isFactionHostile(this.state, domF) &&
      v.layer1_faction === domF &&
      v.player_relation < 25
    ) {
      this.bus.publish('SHOW_DIALOGUE', {
        text: 'После того как вы пошли против наших на Совете, помогать вам по-соседски я не стану. Сперва сгладьте конфликт.',
        emotion: 'angry',
        speaker: v.name,
      });
      return;
    }

    if (v.player_relation < 10) {
      this.bus.publish('SHOW_DIALOGUE', {
        text: 'Не в тех мы отношениях, чтобы я по соседям доносы собирал. Уважьте сперва по-человечески.',
        emotion: 'angry',
        speaker: v.name,
      });
      return;
    }

    const extracted = this.extractInsightToNotebook(v, 'Свидетель');
    if (extracted) {
      const [subjName, halfNum, locLbl] = extracted;
      const prof = VOICE_PROFILES[v.char_id] ?? VOICE_PROFILES.chairman;
      const reply = formatLine(pickRandom(prof.witness_intro), {
        target: subjName,
        half: halfNum,
        location: locLbl,
      });
      this.persist();
      this.bus.publish('SHOW_DIALOGUE', { text: reply, emotion: 'happy', speaker: v.name });
      return;
    }

    const coverOrSlander = this.tryEmitCoverOrSlander(v);
    if (coverOrSlander) {
      this.persist();
      this.bus.publish('SHOW_DIALOGUE', {
        text: coverOrSlander,
        emotion: 'neutral',
        speaker: v.name,
      });
      return;
    }

    this.bus.publish('SHOW_DIALOGUE', {
      text: 'Ничего подозрительного в ту ночь мимо моего двора не проходило.',
      emotion: 'neutral',
      speaker: v.name,
    });
  }

  private buildBlackmailPayload(v: Character, clueId: string | null): [string, string] {
    if (!this.state) return ['...', 'neutral'];
    const clue = clueId ? this.state.clues[clueId] : undefined;
    if (!clue) return TACTIC_RESPONSES.blackmail_success;

    if (!Array.isArray(v.memory_flags)) v.memory_flags = [];
    const bmFlag = `blackmailed_clue:${clue.clue_id}`;
    if (v.memory_flags.includes(bmFlag)) {
      return [
        'Вы эту бумагу уже досуха выжали, начальник! Больше мне ни добавить, ни откупиться нечем.',
        v.player_relation < 0 ? 'angry' : 'afraid',
      ];
    }
    v.memory_flags.push(bmFlag);

    if (v.layer2_faction === 'cult') {
      if (clue.is_planted) {
        return [
          'Не смеши меня этой бумажкой! Посмотри на свежие чернила — эту дрянь подложили буквально вчера, и к делу она не пришьётся!',
          'angry',
        ];
      }
      if (clue.category !== 'explicit_cult') {
        return [
          'Косвенной бумагой ты меня не прижмёшь, начальник! Без прямого доказательства я по просекам не сознаюсь — мало ли у кого в сарае мешок муки или тетрадь завалялась.',
          'angry',
        ];
      }
      addUniqueId(this.state.proven_cult_ids, v.char_id);
      let cultSpot = 'лесной просеке';
      let cultRay = 2;
      for (const half of [1, 2]) {
        const sc = v.last_night_schedule[half];
        if (sc && (sc[1] === 'shrine' || sc[1] === 'bakery' || sc[1] === 'glade')) {
          cultRay = sc[0];
          cultSpot = sc[2];
          this.state.known_cult_site_ray = cultRay;
          break;
        }
      }
      const peers = Object.values(this.state.characters).filter(
        (c) => c.alive && !c.exiled && c.layer2_faction === 'cult' && c.char_id !== v.char_id,
      );
      if (peers.length > 0) {
        const leader = peers.find((p) => p.is_faction_leader) ?? peers[0];
        const factionRus: Record<string, string> = {
          moonshiners: 'связан с компанией самогонщиков',
          intelligentsia: 'держится кружка местной интеллигенции',
          civilian: 'ходит тихо, ни к какой компании не прибивался',
        };
        const rayRus: Record<number, string> = {
          1: 'в западной части посёлка',
          2: 'в северной части посёлка',
          3: 'на восточной окраине',
        };
        const fRus = factionRus[leader.layer1_faction] ?? 'живёт обособленно';
        const rRus = rayRus[leader.house_ray] ?? 'рядом с центром';
        const noteEntry = `[Показания под нажимом — ${v.name}] Собрания ячейки идут здесь: ${cultSpot}. Другой участник (${leader.layer2_role}) — ${fRus}, дом ${rRus}.`;
        if (!this.state.gromov_notes.includes(noteEntry)) {
          this.state.gromov_notes.push(noteEntry);
        }
        const factId = `cult_leak_${v.char_id}_d${this.state.day}`;
        if (!this.state.facts.some((f) => f.fact_id === factId)) {
          this.state.facts.push({
            fact_id: factId,
            speaker_id: v.char_id,
            subject_id: v.char_id,
            day: Math.max(0, this.state.day - 1),
            half: 1,
            ray: cultRay,
            location_type: 'shrine',
            summary: `[Признание сектанта ${v.name}] Точка обряда: ${cultSpot}; сообщник ${fRus} (${rRus})`,
            is_lie: false,
            doubt: 0,
          });
        }
        return [
          `Тише, не ори на весь коридор!.. Да, мы собирались ночью — ${cultSpot.toLowerCase()}. Но главным заправлял не я! Тот, кто держит печь, ${fRus} и живёт ${rRus}. Запиши и отпусти!`,
          'afraid',
        ];
      }
      return [
        `Всё, я один остался... Наша точка — ${cultSpot.toLowerCase()}. Больше в посёлке из наших никого не осталось.`,
        'afraid',
      ];
    }

    v.shared_sin = true;
    addUniqueId(this.state.revealed_sins, v.char_id);
    const sinEntry = `Признание (${v.name}): ${v.secret}`;
    if (!v.background_notes.includes(sinEntry)) v.background_notes.push(sinEntry);

    let prefix: string;
    if (clue.category === 'ambiguous_flour') {
      prefix = `Убери бумагу, не губи! Это не обрядовая мука: ${v.secret}`;
    } else if (clue.category === 'clan_secret') {
      prefix = `Чёрт с тобой, знаешь уже... Да, у нас свои дела: ${v.secret}`;
    } else {
      prefix = `Ладно, только в район рапорт не отправляй! Вот вся правда про меня: ${v.secret}`;
    }

    const outingLeak = this.crackRealNightOuting(v, 'Выдано при шантаже');
    if (outingLeak) {
      return [`${prefix}\n\nНо я не зря глазами смотрю: ${outingLeak}`, 'afraid'];
    }
    if (!v.has_key) {
      v.has_key = true;
      return [
        `${prefix}\n\nНа вот запасной ключ от моей избы — посмотри хоть сейчас, ничего к лесным обрядам у меня нет!`,
        'afraid',
      ];
    }
    if (!v.memory_flags.includes('blackmail_vodka_given')) {
      v.memory_flags.push('blackmail_vodka_given');
      this.state.vodka += 1;
      return [
        `${prefix}\n\nДержи бутылку чистой — только положи эту бумагу обратно в стол и забудь.`,
        'afraid',
      ];
    }
    return [
      `${prefix}\n\nБольше мне отдать нечего, начальник — и так уже всё выложил(а).`,
      'afraid',
    ];
  }

  applyTactic(tactic: string, extra: string | null = null): boolean {
    if (!this.state || !this.currentVisitor || !this.consumeAction()) return false;
    const v = this.currentVisitor;
    const [ok, code] = evaluateTactic(this.state, v, tactic, extra);
    const [baseReply, baseEmo] = TACTIC_RESPONSES[code] ?? ['...', 'neutral'];
    let [reply, emo] = getTacticReply(v.char_id, code, baseReply, baseEmo);

    if (tactic === 'flirt' && ok) {
      if (code === 'flirt_success') {
        const pool = FEMALE_FLIRT_REPLIES[v.char_id];
        if (pool && pool.length > 0) {
          reply = pickRandom(pool);
          emo = 'happy';
        }
      }
      this.persist();
      this.bus.publish('SHOW_DIALOGUE', {
        text: reply,
        emotion: emo,
        tactic_ok: ok,
        code,
        speaker: v.name,
      });
      return ok;
    }

    if (ok && tactic === 'blackmail') {
      [reply, emo] = this.buildBlackmailPayload(v, extra);
      this.persist();
      this.bus.publish('SHOW_DIALOGUE', {
        text: reply,
        emotion: emo,
        tactic_ok: ok,
        code,
        speaker: v.name,
      });
      return true;
    }

    if (ok) {
      const extracted = this.extractInsightToNotebook(v, 'Допрос');
      if (extracted) {
        const [subjName, halfNum, locLbl] = extracted;
        reply = `${reply} В ${halfNum}-ю пол. ночи ${subjName} ${locLbl}.`;
      } else if (tactic === 'force' || tactic === 'bluff') {
        const leak =
          this.informOnOther(v) ?? this.crackRealNightOuting(v, 'Допрос');
        if (leak) {
          reply = `${reply} ${leak}`;
        } else if (grantKeyIfTrusted(v)) {
          reply = `${reply} Забирай запасной ключ от моего дома — проверь сам, мне скрывать нечего!`;
        } else {
          v.shared_sin = true;
          addUniqueId(this.state.revealed_sins, v.char_id);
          const sinEntry = `Признание (${v.name}): ${v.secret}`;
          if (!v.background_notes.includes(sinEntry)) v.background_notes.push(sinEntry);
          reply = `${reply} Ладно, каюсь — вот мой грех: ${v.secret}`;
        }
      }
    }

    this.persist();
    this.bus.publish('SHOW_DIALOGUE', {
      text: reply,
      emotion: emo,
      tactic_ok: ok,
      code,
      speaker: v.name,
    });
    return ok;
  }

  private runExpertise(v: Character, clue: GameState['clues'][string]): boolean {
    if (!this.state) return true;
    const refusal = verificationRefusal(this.state, v, clue);
    if (refusal) {
      this.bus.publish('SHOW_DIALOGUE', { text: refusal, emotion: 'neutral', speaker: v.name });
      return false;
    }
    if (!this.consumeAction()) return true;

    const target = this.state.characters[clue.target_id];
    const tName = target ? target.name : 'жителя';
    const intel = v.intelligence ?? 5;
    const truthful = !clue.is_planted;
    let verdict: boolean;

    if (v.layer2_faction === 'cult') {
      if (target && target.layer2_faction === 'cult') {
        verdict = false;
      } else {
        verdict = clue.is_planted ? true : Math.random() < 0.25;
      }
    } else if (target && (target.char_id === v.love_id || v.friend_ids.includes(target.char_id))) {
      verdict = Math.random() < 0.6 ? false : truthful;
    } else if (target && v.enemy_ids.includes(target.char_id)) {
      verdict = Math.random() < 0.8 ? true : truthful;
    } else {
      verdict = truthful;
    }

    const biased = verdict !== truthful;
    clue.verified_by_archivist = verdict;
    clue.examined = true;

    if (!biased && !verdict) {
      const note = `[Экспертиза подброса] Улика против ${tName} (${clue.title}) — подделка со свежими чернилами; подкинул Глава Культа.`;
      if (!this.state.gromov_notes.includes(note)) this.state.gromov_notes.push(note);
    }

    const domainHint: Record<string, string> = {
      nature: 'я проверил(а) образцы по своей части — влажность, примеси и соскоб',
      documents: 'я сверил(а) почерк, чернила и архивные накладные',
      body: 'предмет я осмотрел(а) на телесные следы и запахи настоек',
    };
    let msg: string;
    if (verdict) {
      const hintTxt = domainHint[v.verify_domain ?? ''] ?? 'проверил(а) улику по своей части';
      msg = `Я (${hintTxt}): материал подлинный, следы давние. Можете приобщать к делу.`;
    } else {
      msg =
        'Товарищ начальник, это грубая фальшивка! Улику подбросили совсем недавно — почерк и свежие чернила выдают инсценировку.';
    }
    if (biased && intel <= 4 && Math.random() < 0.5) {
      msg += ' (отвечает не глядя и путается в деталях — верится с трудом)';
    }

    this.persist();
    this.bus.publish('SHOW_DIALOGUE', {
      text: msg,
      emotion: verdict ? 'neutral' : 'afraid',
      speaker: v.name,
    });
    return true;
  }

  showOrGiveClue(clueId: string, transfer = false): void {
    if (!this.state || !this.currentVisitor) return;
    const clue = this.state.clues[clueId];
    if (!clue) return;
    const v = this.currentVisitor;

    if (v.can_verify_clues && !transfer) {
      this.runExpertise(v, clue);
      return;
    }
    if (!this.consumeAction()) return;

    if (transfer) {
      const victim = this.state.characters[clue.target_id];
      const vName = victim ? victim.name : 'соседа';
      const code = handOverClue(this.state, v, clueId);
      const [reply, emo] = getTransferClueReply(v.layer1_faction, vName, code);
      this.persist();
      this.bus.publish('SHOW_DIALOGUE', { text: reply, emotion: emo, speaker: v.name });
      return;
    }

    clue.examined = true;
    if (!Array.isArray(v.memory_flags)) v.memory_flags = [];
    const shownFlag = `shown_clue:${clueId}`;
    const alreadyShown = v.memory_flags.includes(shownFlag);
    if (!alreadyShown) v.memory_flags.push(shownFlag);

    if (clue.target_id === v.char_id) {
      if (alreadyShown) {
        this.bus.publish('SHOW_DIALOGUE', {
          text: 'Вы мне эту же бумагу уже тыкали в лицо, начальник. Нового к сказанному не добавлю.',
          emotion: 'angry',
          speaker: v.name,
        });
        return;
      }

      let reply: string;
      let emo: string;
      if (clue.category === 'explicit_cult') {
        shiftComposure(v, -28);
        if (!clue.is_planted) addUniqueId(this.state.proven_cult_ids, v.char_id);
        [reply, emo] = CLUE_INSPECT_RESPONSES.self_cult;
      } else if (clue.category === 'ambiguous_flour') {
        shiftComposure(v, -12);
        [reply, emo] = CLUE_INSPECT_RESPONSES.self_flour;
        if (v.bravery <= 5 || v.player_relation >= 30) {
          const outing = this.crackRealNightOuting(v, 'Оправдание');
          if (outing) reply = `${reply} Зато точно знаю: ${outing}`;
        }
      } else if (clue.category === 'contradiction') {
        shiftComposure(v, -22);
        if (v.layer2_faction === 'cult') {
          reply =
            'Ну перепутал время, с кем не бывает! Вышел на пять минут засов на воротах проверить — и сразу в журнал писать?!';
          emo = 'afraid';
        } else {
          v.shared_sin = true;
          addUniqueId(this.state.revealed_sins, v.char_id);
          const nightDay = Math.max(0, this.state.day - 1);
          const admitted: string[] = [];
          for (const half of [1, 2]) {
            const sc = v.last_night_schedule[half];
            if (sc && sc[1] !== 'home' && sc[1] !== 'kpz' && sc[1] !== 'dead') {
              const [ray, ltype, lbl] = sc;
              admitted.push(`в ${half}-ю пол. ночи был(а) — ${lbl.toLowerCase()}`);
              const fid = `confess_${v.char_id}_d${nightDay}_h${half}`;
              if (!this.state.facts.some((f) => f.fact_id === fid)) {
                this.state.facts.push({
                  fact_id: fid,
                  speaker_id: v.char_id,
                  subject_id: v.char_id,
                  day: nightDay,
                  half,
                  ray,
                  location_type: ltype,
                  summary: `[Сознался ${v.name}] Реально в ${half}-ю пол. ночи: ${lbl}`,
                  is_lie: false,
                  doubt: 0,
                });
              }
            }
          }
          const whereTxt = admitted.length > 0 ? admitted.join('; ') : 'выходил по хозяйству';
          reply = `Ладно, поймал(а)... На самом деле я ${whereTxt}. Грех за мной простой: ${v.secret}`;
          emo = 'afraid';
        }
      } else {
        shiftComposure(v, -10);
        [reply, emo] = CLUE_INSPECT_RESPONSES.self_other;
        if (clue.category === 'ambiguous_book') {
          v.shared_sin = true;
          addUniqueId(this.state.revealed_sins, v.char_id);
          reply = `${reply} Признаюсь только в одном: ${v.secret}`;
        }
        const outing = this.crackRealNightOuting(v, 'Признание');
        if (outing) reply = `${reply} ${outing}`;
      }
      this.persist();
      this.bus.publish('SHOW_DIALOGUE', { text: reply, emotion: emo, speaker: v.name });
      return;
    }

    if (
      clue.is_planted &&
      clue.verified_by_archivist === false &&
      v.layer2_role === 'Глава Культа' &&
      !alreadyShown
    ) {
      shiftComposure(v, -22);
      this.persist();
      this.bus.publish('SHOW_DIALOGUE', {
        text: 'Откуда у вас эта экспертиза?! Я... понятия не имею, кто таскает по избам свежие чернила! Уберите это со стола, вы тратите время следствия!',
        emotion: 'afraid',
        speaker: v.name,
      });
      return;
    }

    const isClose = v.love_id === clue.target_id || v.friend_ids.includes(clue.target_id);
    const [reply, emo] = CLUE_INSPECT_RESPONSES[isClose ? 'close_person' : 'outsider'];
    this.bus.publish('SHOW_DIALOGUE', { text: reply, emotion: emo, speaker: v.name });
  }

  private recordClaimFact(
    v: Character,
    half: number,
    ray: number,
    locType: string,
    summary: string,
    isLie: boolean,
  ): void {
    if (!this.state) return;
    const nightDay = Math.max(0, this.state.day - 1);
    const fid = `claim_${v.char_id}_d${nightDay}_h${half}`;
    if (this.state.facts.some((f) => f.fact_id === fid)) return;
    this.state.facts.push({
      fact_id: fid,
      speaker_id: v.char_id,
      subject_id: v.char_id,
      day: nightDay,
      half,
      ray,
      location_type: locType,
      summary,
      is_lie: isLie,
      doubt: 0,
    });
  }

  private peacefulConfrontationReaction(
    v: Character,
    _f1: StatementFact,
    _f2: StatementFact,
  ): [string, string, boolean] {
    if (!this.state) return ['...', 'neutral', true];
    const intel = v.intelligence ?? 5;
    const nightDay = Math.max(0, this.state.day - 1);
    const realParts: Array<[number, number, string, string]> = [];
    for (const half of [1, 2]) {
      const sc = v.last_night_schedule[half];
      if (sc && sc[1] !== 'home' && sc[1] !== 'kpz' && sc[1] !== 'dead') {
        realParts.push([half, sc[0], sc[1], sc[2]]);
      }
    }

    if (intel <= 3 || v.nerve_state === 'cracked') {
      const admitted: string[] = [];
      for (const [half, ray, ltype, lbl] of realParts) {
        admitted.push(`в ${half}-ю пол. ночи был(а) — ${lbl.toLowerCase()}`);
        const fid = `confess_${v.char_id}_d${nightDay}_h${half}`;
        if (!this.state.facts.some((f) => f.fact_id === fid)) {
          this.state.facts.push({
            fact_id: fid,
            speaker_id: v.char_id,
            subject_id: v.char_id,
            day: nightDay,
            half,
            ray,
            location_type: ltype,
            summary: `[Сознался ${v.name}] Реально в ${half}-ю пол. ночи: ${lbl}`,
            is_lie: false,
            doubt: 0,
          });
        }
      }
      const whereTxt = admitted.length > 0 ? admitted.join('; ') : 'выходил по хозяйству';
      let reply = `Ладно, поймал(а)... На самом деле я ${whereTxt}. Грех за мной простой: ${v.secret}`;
      const outing = this.crackRealNightOuting(v, 'Раскол на очной ставке');
      if (outing) reply = `${reply}\n\nЗато видел кое-что поважнее: ${outing}`;
      return [reply, 'afraid', true];
    }

    if (intel >= 7 && Math.random() < 0.7) {
      const peer = this.legendPeerFor(v);
      if (peer) {
        const half = realParts[0]?.[0] ?? 1;
        const sc = v.last_night_schedule[half];
        const lying = !sc || sc[1] !== 'visit';
        this.recordClaimFact(
          v,
          half,
          peer.house_ray,
          'visit',
          `[Легенда ${v.name}] Утверждает: в ${half}-ю пол. ночи был(а) в гостях у ${peer.name}`,
          lying,
        );
        const reply =
          `Вы всё перепутали, товарищ начальник. В ${half}-ю половину ночи я был(а) ` +
          `в гостях у ${peer.name} — двор-то другой, спросите хотя бы у него(неё). ` +
          'А запись эта — чья-то ошибка, а то и чей-то умысел.';
        return [reply, 'neutral', false];
      }
    }

    if (realParts.length > 0) {
      const [half, ray, ltype, lbl] = realParts[0];
      this.recordClaimFact(
        v,
        half,
        ray,
        ltype,
        `[Оправдание ${v.name}] На очной ставке: реально был(а) в ${half}-ю пол. ночи — ${lbl}`,
        false,
      );
      const reply =
        `Стойте, тут ошибка. В ${half}-ю пол. ночи я был(а) — ${lbl.toLowerCase()}. ` +
        'Проверьте хоть по соседям, врать мне смысла нет.';
      return [reply, 'neutral', true];
    }

    let reply = formatLine(pickRandom(CONFRONTATION_REPLIES.peaceful_cleared), {
      secret: v.secret,
    });
    const outing = this.crackRealNightOuting(v, 'Очная ставка');
    if (outing) reply = `${reply}\n\nЗато видел кое-что поважнее: ${outing}`;
    return [reply, 'afraid', true];
  }

  private cultGeniusLegend(v: Character): string | null {
    if (!this.state) return null;
    const exposed = this.state.facts.some(
      (f) => f.speaker_id === v.char_id && f.is_lie && f.doubt === 2,
    );
    if (
      exposed ||
      hasId(this.state.proven_cult_ids, v.char_id) ||
      v.nerve_state === 'cracked' ||
      (v.intelligence ?? 5) < 7
    ) {
      return null;
    }
    const peers = Object.values(this.state.characters).filter(
      (c) => c.alive && !c.exiled && c.layer2_faction === 'cult' && c.char_id !== v.char_id,
    );
    if (peers.length === 0) return null;
    const peer = v.is_faction_leader ? peers[0] : pickRandom(peers);
    const half = 1;
    this.recordClaimFact(
      v,
      half,
      peer.house_ray,
      'visit',
      `[Легенда ${v.name}] Утверждает: в ${half}-ю пол. ночи помогал(а) ${peer.name} по хозяйству`,
      true,
    );
    return (
      `Погрейте голову, начальник, прежде чем людей пугать. В ту ночь я до рассвета ` +
      `возился(лась) у ${peer.name} на дворе — у него(неё) запряг худо. Проверяйте, ` +
      'люди тут не лесные, все на виду.'
    );
  }

  confrontWithFact(factId: string): boolean {
    if (!this.state || !this.currentVisitor) return false;
    const fact = this.state.facts.find((f) => f.fact_id === factId);
    if (!fact || !this.consumeAction()) return false;
    const v = this.currentVisitor;

    const pairs = findContradictionPairsForChar(
      this.state.facts,
      v.char_id,
      this.state.characters,
    );
    let matchedPair = pairs.find((p) => p[0].fact_id === factId || p[1].fact_id === factId);
    if (!matchedPair && fact.subject_id === v.char_id) {
      const other = this.state.facts.find(
        (o) => !o.compromised && o.fact_id !== fact.fact_id && checkFactsContradiction(fact, o),
      );
      if (other) matchedPair = [fact, other];
    }

    if (matchedPair) {
      const [f1, f2] = matchedPair;
      if (!Array.isArray(v.memory_flags)) v.memory_flags = [];
      const confFlag = `confronted:${f1.day}:${f1.half}`;
      if (v.memory_flags.includes(confFlag)) {
        this.bus.publish('SHOW_DIALOGUE', {
          text: 'Мы эту нестыковку по ночному времени уже разбирали! Не надо гонять одно и то же по кругу.',
          emotion: v.layer2_faction === 'cult' ? 'angry' : 'afraid',
          speaker: v.name,
        });
        return true;
      }
      v.memory_flags.push(confFlag);
      shiftComposure(v, -26);
      addUniqueId(this.state.contradiction_targets, v.char_id);
      const clueId = `contradiction_${v.char_id}_d${this.state.day}_h${f1.half}`;
      if (!this.state.clues[clueId]) {
        this.state.clues[clueId] = {
          clue_id: clueId,
          target_id: v.char_id,
          category: 'contradiction',
          title: `Очная ставка: нестыковка (${v.name})`,
          description: `«${f1.summary}» против «${f2.summary}».`,
          inspect_detail: 'Зафиксировано лично у окошка дежурной части.',
          discovered_by_player: true,
          day: this.state.day,
          is_planted: false,
          verified_by_archivist: null,
          examined: false,
        };
      }

      if (v.layer2_faction === 'cult') {
        v.player_relation = clamp(v.player_relation - 22);
        const geniusLegend = this.cultGeniusLegend(v);
        if (geniusLegend !== null) {
          this.persist();
          this.bus.publish('SHOW_DIALOGUE', {
            text: geniusLegend,
            emotion: 'neutral',
            speaker: v.name,
          });
          return true;
        }
        let cultRay = 0;
        for (const h of [1, 2]) {
          const sc = v.last_night_schedule[h];
          if (sc && (sc[1] === 'shrine' || sc[1] === 'bakery' || sc[1] === 'glade')) {
            cultRay = sc[0];
            break;
          }
        }
        let reply: string;
        if (
          hasId(this.state.proven_cult_ids, v.char_id) ||
          pairs.length >= 2 ||
          v.nerve_state === 'cracked'
        ) {
          if (cultRay > 0) this.state.known_cult_site_ray = cultRay;
          reply = pickRandom(CONFRONTATION_REPLIES.cult_cracked);
          addUniqueId(this.state.proven_cult_ids, v.char_id);
        } else {
          reply = pickRandom(CONFRONTATION_REPLIES.cult_nervous);
        }
        this.persist();
        this.bus.publish('SHOW_DIALOGUE', { text: reply, emotion: 'afraid', speaker: v.name });
        return true;
      }

      const [reply, emo, cleared] = this.peacefulConfrontationReaction(v, f1, f2);
      if (cleared) {
        v.shared_sin = true;
        v.cleared_by_alibi = true;
        addUniqueId(this.state.revealed_sins, v.char_id);
        const sinEntry = `Алиби подтверждено (${v.name}): ${v.secret}`;
        if (!v.background_notes.includes(sinEntry)) v.background_notes.push(sinEntry);
      }
      this.persist();
      this.bus.publish('SHOW_DIALOGUE', { text: reply, emotion: emo, speaker: v.name });
      return true;
    }

    if (fact.subject_id === v.char_id) {
      if (v.layer2_faction === 'cult') {
        v.player_relation = clamp(v.player_relation - 10);
        this.bus.publish('SHOW_DIALOGUE', {
          text: 'Одной этой записки мало, начальник! Мало ли кто что наговорил в темноте — докажи сначала!',
          emotion: 'angry',
          speaker: v.name,
        });
      } else {
        this.bus.publish('SHOW_DIALOGUE', {
          text: 'Да, я этого и не скрываю особо — проверь хоть по времени, хоть по соседям, ничего страшного за мной нет.',
          emotion: 'neutral',
          speaker: v.name,
        });
      }
      return true;
    }

    this.bus.publish('SHOW_DIALOGUE', {
      text: 'Зачем ты мне чужую фамилию в лицо тычешь? Меня в ту сторону не приплетай!',
      emotion: 'angry',
      speaker: v.name,
    });
    return true;
  }

  sendVisitorToKpz(): void {
    if (!this.state || !this.currentVisitor) return;
    const v = this.currentVisitor;
    this.currentVisitor = null;
    v.in_kpz = true;
    v.intimidated_day = this.state.day;
    v.player_relation = clamp(v.player_relation - 35);
    shiftFactionRelation(this.state, v.layer1_faction, -8);
    markFactionQuarrel(this.state, v, 2);
    this.persist();
    this.bus.publish('VISITOR_DISMISSED', { reason: 'kpz', char_id: v.char_id });
  }

  shootVisitor(): boolean {
    if (!this.state || !this.currentVisitor) return false;
    if (!this.state.revolver_drawn || this.state.bullets <= 0) return false;

    const v = this.currentVisitor;
    this.currentVisitor = null;
    this.state.bullets -= 1;
    const [justified] = canJustifyExecution(this.state, v);
    const wasCult = v.layer2_faction === 'cult';
    v.alive = false;

    if (justified && wasCult) {
      this.state.village_anger = Math.max(0, this.state.village_anger - 6);
      this.bus.publish('SYSTEM_MSG', {
        text: `Разоблачённый сектант (${v.name}) обезврежен по уликам дела. Патронов: ${this.state.bullets}`,
      });
    } else if (!justified) {
      this.state.village_anger = Math.min(100, this.state.village_anger + 30);
      this.state.unjustified_victims.push(v.name);
      shiftFactionRelation(this.state, v.layer1_faction, -12);
      markFactionQuarrel(this.state, v, 2);
      this.bus.publish('SYSTEM_MSG', {
        text: `Выстрел без улик и суда (${v.name})! Деревня кипит от беспредела. Патронов: ${this.state.bullets}`,
      });
    } else {
      this.state.village_anger = Math.min(100, this.state.village_anger + 25);
      this.state.unjustified_victims.push(v.name);
      shiftFactionRelation(this.state, v.layer1_faction, -12);
      markFactionQuarrel(this.state, v, 2);
      this.bus.publish('SYSTEM_MSG', {
        text: `Трагическая ошибка: ${v.name} не был(а) в культе! Патронов: ${this.state.bullets}`,
      });
    }

    this.bus.publish('REVOLVER_FIRED', {
      target_id: v.char_id,
      bullets_left: this.state.bullets,
    });
    this.bus.publish('CULTIST_ELIMINATED', { char_id: v.char_id, was_cult: wasCult });
    if (wasCult) {
      this.checkWinLossConditions();
    } else {
      this.checkWinLossConditions();
    }
    this.persist();
    return true;
  }

  // --- Desk & Evening Controller ------------------------------------------

  onDeskPropClicked(propName: string): void {
    if (!this.state) return;
    const key = propName.toLowerCase();
    if (key.includes('map')) {
      this.bus.publish('OPEN_OVERLAY', { overlay: 'map' });
    } else if (key.includes('book') || key.includes('notebook')) {
      this.bus.publish('OPEN_OVERLAY', { overlay: 'notebook' });
    } else if (key.includes('note')) {
      this.bus.publish('OPEN_OVERLAY', { overlay: 'note' });
    } else if (key.includes('phone')) {
      this.bus.publish('OPEN_OVERLAY', { overlay: 'phone' });
    } else if (key.includes('bullet') || key.includes('ammo')) {
      this.bus.publish('SYSTEM_MSG', {
        text: `Боекомплект нагана: осталось ${this.state.bullets} патр. (пополнить можно вечером в сельпо за 2 бутылки водки).`,
      });
    } else if (key.includes('gun') || key.includes('revolver')) {
      this.state.revolver_drawn = !this.state.revolver_drawn;
      this.bus.publish('TOGGLE_REVOLVER', { drawn: this.state.revolver_drawn });
    }
  }

  compareNotebookFacts(factId1: string, factId2: string): boolean {
    if (!this.state) return false;
    const f1 = this.state.facts.find((f) => f.fact_id === factId1);
    const f2 = this.state.facts.find((f) => f.fact_id === factId2);
    if (!f1 || !f2 || f1.fact_id === f2.fact_id || f1.compromised || f2.compromised) {
      return false;
    }

    if (checkFactsContradiction(f1, f2)) {
      const subj = this.state.characters[f1.subject_id];
      if (!subj) return false;
      addUniqueId(this.state.contradiction_targets, subj.char_id);
      const clueId = `contradiction_${subj.char_id}_d${this.state.day}_h${f1.half}`;
      if (!this.state.clues[clueId]) {
        this.state.clues[clueId] = {
          clue_id: clueId,
          target_id: subj.char_id,
          category: 'contradiction',
          title: `Противоречие в показаниях: ${subj.name}`,
          description: `Нестыковка: «${f1.summary}» против «${f2.summary}».`,
          inspect_detail:
            'Предъявите рапорт на допросе или шантажируйте жителя, чтобы узнать, что он скрывает.',
          discovered_by_player: true,
          day: this.state.day,
          is_planted: false,
          verified_by_archivist: null,
          examined: false,
        };
      }
      this.persist();
      this.bus.publish('CONTRADICTION_FOUND', { subject_id: subj.char_id, clue_id: clueId });
      return true;
    }

    this.bus.publish('SYSTEM_MSG', { text: 'Эти две записи не противоречат друг другу.' });
    return false;
  }

  setPlayerTag(charId: string, tag: '' | 'suspect' | 'cleared' | 'cult'): boolean {
    if (!this.state) return false;
    const ch = this.state.characters[charId];
    if (!ch) return false;
    ch.player_tag = tag;
    this.persist();
    this.bus.publish('CASE_TAG_UPDATED', { char_id: charId, tag });
    return true;
  }

  setDetectiveOrder(
    agentId: string,
    half: number,
    action: 'tail' | 'search',
    targetId: string,
    lethal = false,
  ): boolean {
    if (!this.state) return false;
    const agent = this.state.detectives[agentId];
    if (!agent || !agent.alive || (half !== 1 && half !== 2)) return false;
    agent.orders = { [half]: { action, target_id: targetId, lethal } };
    this.persist();
    this.bus.publish('DETECTIVE_ORDER_SET', {
      agent_id: agentId,
      half,
      action,
      target_id: targetId,
    });
    return true;
  }

  getAmmoCost(): number {
    if (!this.state) return 2;
    const baseCost = GAME_CONFIG.balance.ammo_cost_base ?? 2;
    const hostileCost = GAME_CONFIG.balance.ammo_cost_hostile ?? 3;
    const dom = getDominantFaction(this.state);
    if (dom === 'moonshiners' && isFactionHostile(this.state, 'moonshiners')) {
      return hostileCost;
    }
    return baseCost;
  }

  buyInShopDetailed(itemName: string): [boolean, string] {
    if (!this.state) return [false, 'Нет активного дела.'];
    if (itemName === 'Патроны') {
      if (this.state.ammo_bought_tonight) {
        return [false, 'За вечер по блату можно достать только 1 патрон!'];
      }
      const cost = this.getAmmoCost();
      const baseCost = GAME_CONFIG.balance.ammo_cost_base ?? 2;
      if (this.state.vodka < cost) {
        const extraMsg = cost > baseCost ? ' (самогонщики взвинтили цену)' : '';
        return [false, `Для обмена на 1 патрон требуется ${cost} бутылки водки${extraMsg}!`];
      }
      this.state.vodka -= cost;
      this.state.bullets += 1;
      this.state.ammo_bought_tonight = true;
      this.persist();
      this.bus.publish('SHOP_PURCHASED', { item: itemName, vodka_left: this.state.vodka });
      return [true, `Раздобыт +1 патрон к нагану (всего: ${this.state.bullets}).`];
    }

    if (this.state.vodka <= 0) return [false, 'Нет водки для обмена в сельпо!'];
    this.state.vodka -= 1;
    this.state.gifts.push(itemName);
    this.persist();
    this.bus.publish('SHOP_PURCHASED', { item: itemName, vodka_left: this.state.vodka });
    return [true, `Приобретено в сельпо: ${itemName}.`];
  }

  goToHayloft(targetId: string): string | null {
    if (!this.state || this.state.hayloft_visited_tonight) return null;
    const target = this.state.characters[targetId];
    if (!target || !target.alive || target.exiled || target.in_kpz || target.gender !== 'F') {
      return null;
    }
    if (target.flirt_count >= 3 && target.player_relation >= 60) {
      this.state.hayloft_visited_tonight = true;
      this.state.last_hayloft_partner_id = target.char_id;
      if (!Array.isArray(target.memory_flags)) target.memory_flags = [];
      const firstVisit = !target.memory_flags.includes('hayloft_visited');
      if (firstVisit) {
        target.memory_flags.push('hayloft_visited');
        target.player_relation = 100;
        grantKeyIfTrusted(target);
      }
      addUniqueId(this.state.achievements_unlocked, 'hayloft_romance');
      unlockAchievement(
        'hayloft_romance',
        'Свидание на сеновале',
        `Завоевал сердце жительницы: ${target.name}.`,
      );
      const sceneIntro =
        HAYLOFT_SCENES[target.char_id] ??
        'Тёплая ночь на сеновале под звёздным небом совхоза...';
      const cultist = Object.values(this.state.characters).find(
        (c) => c.alive && !c.exiled && c.layer2_faction === 'cult' && c.char_id !== target.char_id,
      );
      let secretTip: string;
      if (target.layer2_faction === 'cult' && firstVisit) {
        secretTip =
          '«Не думай дурного, милый... Сейчас в посёлке все сами не свои, держись поближе ко мне и не лезь ночью в лес».\n' +
          '(Она тихо сунула тебе в карман запасной ключ от своей избы, переводя разговор в сторону от просеки.)';
      } else if (cultist && firstVisit) {
        secretTip =
          `«Берегись, милый... Мне показалось, что ${cultist.name} в последнее время ` +
          `по ночам пробирается к лесной просеке. Проверь, ради меня...»\n` +
          `(Она также сунула тебе в карман запасной ключ от своей избы.)`;
      } else {
        secretTip = HAYLOFT_ATMOSPHERE[this.state.day % HAYLOFT_ATMOSPHERE.length];
      }
      this.persist();
      this.bus.publish('HAYLOFT_ACHIEVEMENT', { char_id: target.char_id });
      return `${sceneIntro}\n\n${secretTip}`;
    }
    return null;
  }

  hirePsychoKiller(targetId: string): [boolean, string] {
    if (!this.state) return [false, 'Нет активного дела.'];
    if (!this.state.psycho_contact_unlocked) {
      return [false, 'Вы ещё не нашли в посёлке человека, готового пойти на тайное убийство.'];
    }
    if (this.state.vodka <= 0) {
      return [false, 'Нужна 1 бутылка водки, чтобы закрепить уговор.'];
    }
    const target = this.state.characters[targetId];
    if (!target || !target.alive || target.exiled) return [false, 'Цель недоступна.'];
    const killer = Object.values(this.state.characters).find(
      (c) => canBeHiredAsKiller(c) && c.char_id !== targetId,
    );
    if (!killer) {
      return [false, 'Ваш контакт сейчас недоступен (погиб, в КПЗ или отвернулся от вас).'];
    }
    if (!Array.isArray(killer.memory_flags)) killer.memory_flags = [];
    const usedKills = killer.memory_flags.filter((f) => f.startsWith('psycho_kill:'));
    if (usedKills.length >= 2) {
      return [
        false,
        'Контакт отказывается брать новый заказ — в посёлке уже слишком неспокойно после прежних расправ.',
      ];
    }

    killer.memory_flags.push(`psycho_kill:${targetId}`);
    this.state.psycho_blackmail_stage = (this.state.psycho_blackmail_stage ?? 0) + 1;
    this.state.vodka -= 1;
    target.alive = false;
    if (target.layer2_faction !== 'cult') {
      this.state.village_anger = Math.min(100, this.state.village_anger + 15);
      this.state.unjustified_victims.push(target.name);
      this.state.night_log.unshift(
        `ТРЕВОГА: В сумерках в проулке найдено тело ${target.name}. По деревне поползли страшные слухи.`,
      );
    } else {
      this.state.village_anger = Math.min(100, this.state.village_anger + 6);
      this.state.night_log.unshift(
        `Ночной инцидент: ${target.name} найден(а) мёртвым(ой) у лесной тропы. Посёлок притих в тревоге.`,
      );
    }

    if (usedKills.length + 1 >= 2) {
      this.state.gromov_notes.push(
        `[Тайная сделка] После второго устранения (${target.name}) ваш контакт начал открыто намекать, что держит вас на крючке.`,
      );
    }

    this.persist();
    this.bus.publish('PSYCHO_ASSASSINATION', {
      killer_name: killer.name,
      target_name: target.name,
    });
    this.bus.publish('CULTIST_ELIMINATED', {
      char_id: target.char_id,
      was_cult: target.layer2_faction === 'cult',
    });
    this.checkWinLossConditions();
    return [true, `Тайный союзник устранил ${target.name} в сумерках.`];
  }

  checkAnonymousNoteCompletion(): string | null {
    if (!this.state) return null;
    const rewardMsg = evaluateNoteCompletion(this.state);
    if (!rewardMsg) return null;
    this.persist();
    this.bus.publish('NOTE_COMPLETED', {
      faction: this.state.active_note?.sender_faction ?? '',
    });
    return rewardMsg;
  }
}
