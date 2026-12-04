import assert from 'node:assert/strict';
import test from 'node:test';
import { BED_SCENES, getBedSceneSpec, resolveCharacterPortrait, VILLAGE_MAP } from '../src/game/data/configs';
import { handleArcTopic } from '../src/game/dialogue/arcHandler';
import { buildContextualTopics } from '../src/game/dialogue/topics';
import { createNewGame } from '../src/game/generator';
import { buildRadioBulletin, evaluateNoteCompletion } from '../src/game/night/morning';
import { advanceStoryDirector } from '../src/game/night/storyDirector';
import {
  applyNoteRewards,
  bedPartnerNightEffects,
  computeCharacterEpilogues,
  findContradictionPairsForChar,
  lastCultistSabotage,
  noteSatisfied,
  verificationRefusal,
} from '../src/game/rules';
import type { Clue, GameState, StatementFact } from '../src/game/types';
import { resolveAssetUrl } from '../src/game/utils/assetUrl';

function makeState(): GameState {
  return createNewGame(VILLAGE_MAP.objects);
}

test('resolveAssetUrl resolves cleanly for root, subpath, and Electron file://', () => {
  assert.equal(resolveAssetUrl('/assets/a.png', '/'), '/assets/a.png');
  assert.equal(resolveAssetUrl('assets/a.png', '/opengame/'), '/opengame/assets/a.png');
  assert.equal(resolveAssetUrl('/assets/a.png', './'), './assets/a.png');
});

test('BED_SCENES exposes configured hayloft animations for seller and librarian only', () => {
  assert.ok(getBedSceneSpec('seller'));
  assert.ok(getBedSceneSpec('librarian'));
  assert.equal(getBedSceneSpec('milkmaid'), null);
  assert.ok(BED_SCENES.default.period > 0);
  assert.ok(resolveCharacterPortrait('seller', 'aroused').includes('aroused.png'));
});

test('verificationRefusal rejects wrong specialist, self-verification, and non-verifier', () => {
  const state = makeState();
  const librarian = state.characters.librarian; // documents
  const geneticist = state.characters.geneticist; // nature
  const chairman = state.characters.chairman; // non-verifier

  const natureClue: Clue = {
    clue_id: 'cl_flour',
    title: 'Странная мука',
    description: 'Мешок',
    inspect_detail: 'Пахнет сладко',
    category: 'ambiguous_flour',
    target_id: 'milkmaid',
    discovered_by_player: true,
    verified_by_archivist: null,
    is_planted: false,
    examined: false,
  };
  const selfDocClue: Clue = {
    ...natureClue,
    clue_id: 'cl_self',
    category: 'ambiguous_book',
    target_id: 'librarian',
  };

  assert.ok(verificationRefusal(state, chairman, natureClue)?.includes('не по моей части'));
  assert.ok(verificationRefusal(state, librarian, natureClue)?.includes('агроном-генетик'));
  assert.equal(verificationRefusal(state, geneticist, natureClue), null);
  assert.ok(verificationRefusal(state, librarian, selfDocClue)?.includes('На себя улику'));
});

test('compromised facts are excluded from findContradictionPairsForChar', () => {
  const state = makeState();
  // Ensure deterministic subject/speaker roles (neither is immune Cult Genius)
  state.characters.milkmaid.layer2_faction = 'civilian';
  state.characters.milkmaid.layer2_role = 'Мирный житель';
  state.characters.postman.layer2_faction = 'civilian';
  state.characters.postman.layer2_role = 'Мирный житель';
  state.facts = [];

  const f1: StatementFact = {
    fact_id: 'f1',
    speaker_id: 'milkmaid',
    subject_id: 'milkmaid',
    day: 2,
    half: 1,
    ray: 1,
    location_type: 'home',
    summary: 'Сидела дома',
    is_lie: true,
    doubt: 0,
    compromised: false,
  };
  const f2: StatementFact = {
    fact_id: 'f2',
    speaker_id: 'postman',
    subject_id: 'milkmaid',
    day: 2,
    half: 1,
    ray: 2,
    location_type: 'mill',
    summary: 'Видел у мельницы',
    is_lie: false,
    doubt: 0,
    compromised: false,
  };
  state.facts.push(f1, f2);
  assert.equal(findContradictionPairsForChar(state.facts, 'milkmaid', state.characters).length, 1);

  f1.compromised = true;
  assert.equal(findContradictionPairsForChar(state.facts, 'milkmaid', state.characters).length, 0);
});

test('bedPartnerNightEffects burns facts when sleeping with unexposed cultist partner', () => {
  const state = makeState();
  const cultist = Object.values(state.characters).find((c) => c.layer2_faction === 'cult')!;
  state.last_hayloft_partner_id = cultist.char_id;
  state.facts.push(
    {
      fact_id: 'burn_1',
      speaker_id: 'postman',
      subject_id: 'chairman',
      day: 1,
      half: 1,
      ray: 1,
      location_type: 'home',
      summary: 'Факт 1',
      is_lie: false,
      doubt: 0,
    },
    {
      fact_id: 'burn_2',
      speaker_id: 'groom',
      subject_id: 'ranger',
      day: 1,
      half: 2,
      ray: 2,
      location_type: 'home',
      summary: 'Факт 2',
      is_lie: false,
      doubt: 0,
    },
  );

  const logs = bedPartnerNightEffects(state);
  assert.ok(logs.length >= 2);
  assert.ok(state.facts.some((f) => f.compromised === true));
});

test('noteSatisfied & applyNoteRewards enforce same-day/new clue timing and grant rewards', () => {
  const state = makeState();
  const target = state.characters.postman;
  state.day = 3;
  state.active_note = {
    sender_faction: 'moonshiners',
    day: 3,
    target_id: target.char_id,
    action_type: 'search_home',
    text: 'Test note',
    completed: false,
  };

  target.home_clues.push({
    clue_id: 'old_clue',
    title: 'Старая улика',
    description: 'До записки',
    inspect_detail: 'Деталь',
    category: 'ambiguous_book',
    target_id: target.char_id,
    discovered_by_player: true,
    verified_by_archivist: null,
    is_planted: false,
    examined: false,
    day: 1,
  });
  assert.equal(noteSatisfied(state, state.active_note), false);

  target.home_clues.push({
    clue_id: 'new_clue',
    title: 'Новая улика',
    description: 'После записки',
    inspect_detail: 'Деталь',
    category: 'ambiguous_book',
    target_id: target.char_id,
    discovered_by_player: true,
    verified_by_archivist: null,
    is_planted: false,
    examined: false,
    day: 3,
  });
  assert.equal(noteSatisfied(state, state.active_note), true);

  const vodkaBefore = state.vodka;
  const msg = evaluateNoteCompletion(state);
  assert.ok(msg?.includes('ОТВЕТ НА ЗАПИСКУ'));
  assert.equal(state.vodka, vodkaBefore + 1);
  assert.equal(state.active_note.completed, true);

  const r = applyNoteRewards(state, state.active_note, target.name);
  assert.ok(r.includes('Артель самогонщиков'));
});

test('handleArcTopic locks arc progression at stage >= 3 and topics expose dialogue options for cult members', () => {
  const state = makeState();
  const cultist = Object.values(state.characters).find((c) => c.layer2_faction === 'cult')!;
  cultist.arc_stage = 3;
  cultist.arc_outcome = 'helped';
  cultist.player_relation = 50;

  const turn = handleArcTopic(state, cultist, () => false, {});
  assert.ok(turn.text.includes('в расчёте'));

  cultist.unlocked_bg_stage = 1;
  cultist.intimidated_by_cult = false;
  state.gromov_chapter = 1;
  const topics = buildContextualTopics(
    state,
    cultist,
    null,
    () => true,
    (v) => v.memory_flags,
  );
  assert.ok(topics.length >= 2);
});

test('advanceStoryDirector triggers act events with variants and buildRadioBulletin returns bulletin after day 1', () => {
  const state = makeState();
  state.day = 4;
  state.act = 2;
  state.proven_cult_ids.push(
    Object.values(state.characters).find((c) => c.layer2_faction === 'cult')!.char_id,
  );
  const logs: string[] = [];
  advanceStoryDirector(state, logs);
  assert.ok(state.act_events_triggered.length >= 1);
  assert.ok(logs.length >= 1);

  const radio = buildRadioBulletin(state);
  assert.ok(radio?.startsWith('РАДИО «ЛЁН-В»:'));
});

test('computeCharacterEpilogues produces one entry per resident and lastCultistSabotage handles state safely', () => {
  const state = makeState();
  const cultists = Object.values(state.characters).filter((c) => c.layer2_faction === 'cult');
  cultists[0].in_kpz = true;
  cultists[1].alive = false;
  cultists[2].intelligence = 9;
  state.proven_cult_ids.push(cultists[0].char_id);

  const epilogues = computeCharacterEpilogues(state);
  assert.equal(epilogues.length, Object.keys(state.characters).length);

  state.day = 6;
  const sab = lastCultistSabotage(state);
  assert.ok(Array.isArray(sab));
});
