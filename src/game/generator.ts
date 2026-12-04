import { generateHomeClue } from './characterHelpers';
import { VILLAGE_MAP, type MapObjectDef } from './data/configs';
import { ROSTER_BLUEPRINTS } from './data/roster';
import { GROMOV_CHAPTERS } from './data/stories';
import { CULT_TRAIT_CATALOG, pickRandom } from './data/voices';
import { generateDailyIncidents } from './night/incidents';
import { seedStoryLeads } from './night/storyDirector';
import type { Character, GameState, Sighting } from './types';

const MOON_ROLES = ['Перевозчик', 'Травник-варщик', 'Сбытчик', 'Связной', 'Сторож'];
const INTEL_ROLES = ['Связной кружка', 'Хранитель книг', 'Лекарь кружка', 'Архивист', 'Читатель'];

function randIntRange([low, high]: [number, number]): number {
  return Math.floor(Math.random() * (high - low + 1)) + low;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function assignHouseLocations(
  chars: Record<string, Character>,
  mapObjects: MapObjectDef[],
): void {
  const houses = mapObjects.filter((o) => o.type === 'house');
  const values = Object.values(chars);
  values.forEach((ch, idx) => {
    ch.house_index = idx + 1;
    if (idx < houses.length) {
      const h = houses[idx];
      ch.house_ray = h.ray ?? (idx % 3) + 1;
      ch.house_label = h.label ?? `Изба №${idx + 1}`;
      ch.house_x = h.x ?? 240 + (idx % 4) * 200;
      ch.house_y = h.y ?? 200 + Math.floor(idx / 4) * 160;
    } else {
      ch.house_ray = (idx % 3) + 1;
      ch.house_label = `Изба №${idx + 1}`;
      ch.house_x = 240.0 + (idx % 4) * 200.0;
      ch.house_y = 200.0 + Math.floor(idx / 4) * 160.0;
    }
  });
}

function rollPsychotypes(chars: Record<string, Character>): void {
  for (const ch of Object.values(chars)) {
    ch.bravery = randIntRange(ch.bravery_range);
    ch.resilience = randIntRange(ch.resilience_range);
    ch.intelligence = randIntRange(ch.intel_range);
    ch.greed = randIntRange(ch.greed_range);
    ch.flirtability = randIntRange(ch.flirt_range);
    ch.strength = randIntRange(ch.strength_range);
    ch.is_faction_leader = false;
  }
}

function moonFit(c: Character): number {
  let base = c.greed * 1.45 + c.resilience * 0.95 + c.strength * 0.8 - c.intelligence * 0.25 + 3.5;
  if (c.char_id === 'chairman') base *= 0.65;
  return Math.max(0.8, base);
}

function intelFit(c: Character): number {
  let base = c.intelligence * 1.65 + (10 - c.greed) * 0.55 + c.resilience * 0.45 + 3.5;
  if (c.char_id === 'chairman') base *= 0.65;
  return Math.max(0.8, base);
}

function civFit(c: Character): number {
  let base = 14.0 + c.bravery * 0.35 + (10 - Math.abs(c.greed - 5)) * 0.4;
  if (c.char_id === 'chairman') base += 8.0;
  return Math.max(1.0, base);
}

function cultLeaderFit(c: Character): number {
  let base = c.intelligence * 1.9 + c.resilience * 1.2 + c.bravery * 0.6 + 1.5;
  if (c.char_id === 'chairman') base *= 0.72;
  return Math.max(1.0, base);
}

function cultBrotherFit(c: Character): number {
  let base = 9.0 - Math.abs(c.intelligence - 5.5) * 1.2 + c.resilience * 0.5 + 1.5;
  if (c.char_id === 'chairman') base *= 0.72;
  return Math.max(1.0, base);
}

function cultJuniorFit(c: Character): number {
  let base = (10 - c.intelligence) * 1.5 + c.resilience * 0.7 + (10 - c.bravery) * 0.3 + 1.5;
  if (c.char_id === 'chairman') base *= 0.72;
  return Math.max(1.0, base);
}

function psychoFit(c: Character): number {
  let base = c.bravery * 1.4 + c.strength * 1.35 + (10 - c.resilience) * 0.45 + 2.0;
  if (c.char_id === 'chairman') base *= 0.65;
  return Math.max(1.0, base);
}

function weightedPick(
  pool: Character[],
  weightFn: (c: Character) => number,
  exclude: Set<string>,
): Character | null {
  const avail = pool.filter((c) => !exclude.has(c.char_id));
  if (avail.length === 0) return null;
  const weights = avail.map((c) => Math.max(0.5, weightFn(c)));
  const total = weights.reduce((a, b) => a + b, 0);
  const r = Math.random() * total;
  let acc = 0;
  for (let i = 0; i < avail.length; i++) {
    acc += weights[i];
    if (acc >= r) return avail[i];
  }
  return avail[avail.length - 1];
}

function assignLayer1Factions(chars: Record<string, Character>): void {
  const candidates = Object.values(chars);
  const used = new Set<string>();

  const moonLeader = weightedPick(candidates, moonFit, used);
  if (moonLeader) {
    used.add(moonLeader.char_id);
    moonLeader.layer1_faction = 'moonshiners';
    moonLeader.layer1_role = 'Глава самогонщиков';
    moonLeader.is_faction_leader = true;
  }

  const intelLeader = weightedPick(candidates, intelFit, used);
  if (intelLeader) {
    used.add(intelLeader.char_id);
    intelLeader.layer1_faction = 'intelligentsia';
    intelLeader.layer1_role = 'Глава кружка';
    intelLeader.is_faction_leader = true;
  }

  for (const c of candidates) {
    if (used.has(c.char_id)) continue;
    const mw = moonFit(c);
    const iw = intelFit(c);
    const cw = civFit(c);
    const total = cw + mw + iw;
    const roll = Math.random() * total;
    if (roll < cw) {
      c.layer1_faction = 'civilian';
      c.layer1_role = c.char_id === 'chairman' ? 'Глава поселения' : c.profession;
    } else if (roll < cw + mw) {
      c.layer1_faction = 'moonshiners';
      c.layer1_role = pickRandom(MOON_ROLES);
    } else {
      c.layer1_faction = 'intelligentsia';
      c.layer1_role = pickRandom(INTEL_ROLES);
    }
  }
}

function assignLayer2Roles(chars: Record<string, Character>): void {
  const candidates = Object.values(chars);
  const used = new Set<string>();

  const leader = weightedPick(candidates, cultLeaderFit, used);
  if (leader) {
    used.add(leader.char_id);
    leader.layer2_faction = 'cult';
    leader.layer2_role = 'Глава Культа';
    leader.is_faction_leader = true;
    leader.intelligence = Math.min(10, Math.max(9, leader.intelligence));
    leader.resilience = Math.min(10, Math.max(7, leader.resilience));
    leader.bravery = Math.min(10, Math.max(6, leader.bravery));
  }

  const brother = weightedPick(candidates, cultBrotherFit, used);
  if (brother) {
    used.add(brother.char_id);
    brother.layer2_faction = 'cult';
    brother.layer2_role = 'Брат Колобок';
    brother.intelligence = Math.max(4, Math.min(7, brother.intelligence));
    brother.resilience = Math.min(10, Math.max(brother.resilience, 5));
  }

  const junior = weightedPick(candidates, cultJuniorFit, used);
  if (junior) {
    used.add(junior.char_id);
    junior.layer2_faction = 'cult';
    junior.layer2_role = 'Младший брат';
    junior.intelligence = Math.min(3, junior.intelligence);
    junior.bravery = Math.min(10, Math.max(2, junior.bravery));
  }

  if (Math.random() < 0.5) {
    const psycho = weightedPick(candidates, psychoFit, used);
    if (psycho) {
      used.add(psycho.char_id);
      psycho.layer2_faction = 'psycho';
      psycho.layer2_role = 'Псих-одиночка';
      psycho.bravery = Math.min(10, psycho.bravery + 1);
      psycho.strength = Math.min(10, psycho.strength + 1);
    }
  }

  for (const ch of candidates) {
    if (used.has(ch.char_id)) continue;
    ch.layer2_faction = 'peaceful';
    ch.layer2_role = 'Мирный житель';
  }
}

function assignObservableTraits(chars: Record<string, Character>): void {
  let allTraits = shuffle(Object.keys(CULT_TRAIT_CATALOG));
  const cultists = Object.values(chars).filter((c) => c.layer2_faction === 'cult');
  for (const c of cultists) {
    const chosen =
      allTraits.find((t) => CULT_TRAIT_CATALOG[t].specialist !== c.char_id) ?? allTraits[0];
    allTraits = allTraits.filter((t) => t !== chosen);
    c.cult_trait = chosen;
  }

  const peaceful = shuffle(Object.values(chars).filter((c) => c.layer2_faction === 'peaceful'));
  const limit = Math.min(2, peaceful.length, allTraits.length);
  for (let i = 0; i < limit; i++) {
    peaceful[i].false_lead_trait = allTraits[i];
  }
}

function assignSocialTies(chars: Record<string, Character>): void {
  const females = shuffle(Object.values(chars).filter((c) => c.gender === 'F'));
  const males = shuffle(Object.values(chars).filter((c) => c.gender === 'M'));

  const pairedLove = new Set<string>();
  if (females.length > 0 && males.length > 0) {
    const fl = females.shift()!;
    const ml = males.shift()!;
    fl.love_id = ml.char_id;
    ml.love_id = fl.char_id;
    pairedLove.add(fl.char_id);
    pairedLove.add(ml.char_id);
  }

  const linkFriends = (a: Character, b: Character) => {
    if (a.char_id === b.char_id || b.char_id === a.love_id || a.enemy_ids.includes(b.char_id)) {
      return;
    }
    if (!a.friend_ids.includes(b.char_id)) a.friend_ids.push(b.char_id);
    if (!b.friend_ids.includes(a.char_id)) b.friend_ids.push(a.char_id);
  };

  const linkEnemies = (a: Character, b: Character) => {
    if (a.char_id === b.char_id || b.char_id === a.love_id || a.friend_ids.includes(b.char_id)) {
      return;
    }
    if (!a.enemy_ids.includes(b.char_id)) a.enemy_ids.push(b.char_id);
    if (!b.enemy_ids.includes(a.char_id)) b.enemy_ids.push(a.char_id);
  };

  const freeFr = shuffle(Object.values(chars).filter((c) => !pairedLove.has(c.char_id)));
  if (freeFr.length >= 4) {
    linkFriends(freeFr[0], freeFr[1]);
    linkFriends(freeFr[2], freeFr[3]);
    if (freeFr.length >= 6) linkFriends(freeFr[4], freeFr[5]);
  } else if (freeFr.length >= 2) {
    linkFriends(freeFr[0], freeFr[1]);
  }

  const poolEn = shuffle(Object.values(chars));
  let enemyPairs = 0;
  const usedEn = new Set<string>();
  for (const a of poolEn) {
    if (usedEn.has(a.char_id)) continue;
    for (const b of poolEn) {
      if (
        b.char_id !== a.char_id &&
        !usedEn.has(b.char_id) &&
        b.char_id !== a.love_id &&
        !a.friend_ids.includes(b.char_id)
      ) {
        linkEnemies(a, b);
        usedEn.add(a.char_id);
        usedEn.add(b.char_id);
        enemyPairs += 1;
        break;
      }
    }
    if (enemyPairs >= 2) break;
  }
}

function seedZeroNight(state: GameState): void {
  const dirMap: Record<number, string> = { 1: 'на запад', 2: 'на север', 3: 'на восток' };
  const cultWalkers = Object.values(state.characters).filter(
    (c) => c.layer2_faction === 'cult' && c.layer2_role !== 'Глава Культа',
  );
  const observers = Object.values(state.characters).filter((c) => c.layer2_faction === 'peaceful');

  if (cultWalkers.length > 0 && observers.length > 0) {
    const w = pickRandom(cultWalkers);
    const obs = pickRandom(observers);
    const dStr = dirMap[w.house_ray] ?? 'в сторону леса';
    const sight: Sighting = {
      witness_id: obs.char_id,
      target_id: w.char_id,
      day: 0,
      half: 2,
      ray: w.house_ray,
      location_label: `проходил мимо двора (${obs.house_label}) ${dStr}`,
    };
    obs.known_sightings.push(sight);
    state.facts.push({
      fact_id: `zero_note_${w.char_id}`,
      speaker_id: 'prev_officer',
      subject_id: w.char_id,
      day: 0,
      half: 2,
      ray: w.house_ray,
      location_type: 'sighting',
      summary: `[Запись л-та Громова] В ночь пропажи ${w.name} замечен(а) ${dStr} от ${obs.house_label}`,
      is_lie: false,
      doubt: 0,
    });
  }

  const ch1 = GROMOV_CHAPTERS[1];
  state.gromov_chapter = 1;
  state.gromov_notes = [`${ch1.title}: ${ch1.note}`];
  state.night_log = [
    'Участковый лейтенант Пётр Громов не вернулся с ночного обхода лесной просеки.',
    'На столе остался обрывок его рапорта о пропаже семенного зерна и странных сходах в лесу.',
    'Жители напуганы и сторонятся чужих глаз — открывайте окошко и начинайте опрос.',
  ];
  generateDailyIncidents(state);
}

export function createNewGame(mapObjects: MapObjectDef[] = VILLAGE_MAP.objects): GameState {
  const state: GameState = {
    day: 1,
    act: 1,
    max_days: 10,
    phase: 'morning_report',
    calls_left_today: 6,
    calls_used_today: 0,
    call_queue: [],
    visitor_actions_left: 3,
    vodka: 3,
    bullets: 4,
    gifts: ['Тушёнка'],
    ritual_progress: 0,
    ritual_max: 100,
    village_anger: 10,
    council_exile_used: false,
    revolver_drawn: false,
    hayloft_visited_tonight: false,
    ammo_bought_tonight: false,
    psycho_contact_unlocked: false,
    characters: {},
    detectives: {},
    clues: {},
    leads: {},
    facts: [],
    manual_map_links: [],
    proven_cult_ids: [],
    presented_council_clues: [],
    contradiction_targets: [],
    revealed_sins: [],
    unjustified_victims: [],
    daily_incidents: [],
    gromov_chapter: 1,
    gromov_notes: [],
    act_events_triggered: [],
    pending_crisis_text: '',
    pending_crisis_id: '',
    cult_site_index: Math.floor(Math.random() * 3),
    known_cult_site_ray: 0,
    sector_sightings: {},
    specialist_hints_found: [],
    raid_completed: false,
    raid_phase: 0,
    raid_log: [],
    raid_stealth: true,
    raid_shots: 0,
    raid_gromov_rescued: false,
    active_note: null,
    last_note_key: '',
    last_note_reply: '',
    last_note_reply_day: -99,
    note_reply: '',
    last_hayloft_partner_id: '',
    night_log: [],
    last_night_findings: [],
    council_feedback: '',
    faction_influence: { moonshiners: 0, intelligentsia: 0 },
    faction_betrayed: { moonshiners: false, intelligentsia: false },
    coerced_ids: [],
    council_leverage_notes: [],
    ending_code: null,
    ending_summary: '',
    village_epilogue: '',
    achievements_unlocked: [],
    patrol_boost_ray: 0,
    pending_theft_check: '',
    psycho_blackmail_stage: 0,
    unseen_gromov: false,
    unseen_clues_count: 0,
    save_version: 3,
  };

  for (const bp of ROSTER_BLUEPRINTS) {
    state.characters[bp.char_id] = {
      char_id: bp.char_id,
      name: bp.name,
      gender: bp.gender,
      profession: bp.profession,
      layer1_faction: bp.layer1_faction,
      layer1_role: bp.layer1_role,
      bio: bp.bio,
      secret: bp.secret,
      bravery_range: bp.bravery,
      resilience_range: bp.resilience,
      intel_range: bp.intel,
      greed_range: bp.greed,
      flirt_range: bp.flirt,
      strength_range: bp.strength,
      bravery: 5,
      resilience: 5,
      intelligence: 5,
      greed: 5,
      flirtability: 3,
      strength: 5,
      layer2_faction: 'peaceful',
      layer2_role: 'Мирный житель',
      is_faction_leader: false,
      house_index: 1,
      house_ray: 1,
      house_label: 'Изба №1',
      home_locative: bp.home_locative,
      house_x: 0,
      house_y: 0,
      can_verify_clues: bp.can_verify_clues,
      verify_domain: bp.verify_domain,
      home_clue_kind: bp.home_clue_kind,
      player_relation: 0,
      composure: 100,
      nerve_state: 'calm',
      alive: true,
      exiled: false,
      in_kpz: false,
      has_key: false,
      flirt_count: 0,
      love_id: null,
      friend_ids: [],
      enemy_ids: [],
      home_clues: [],
      known_sightings: [],
      unlocked_bg_stage: 0,
      background_notes: [],
      shared_sin: false,
      psycho_revealed: false,
      last_night_schedule: {},
      last_gift_day: 0,
      last_flirt_day: 0,
      last_soul_talk_day: 0,
      intimidated_day: 0,
      cult_trait: '',
      false_lead_trait: '',
      cleared_by_alibi: false,
      player_tag: '',
      intimidated_by_cult: false,
      last_quip_day: 0,
      arc_stage: 0,
      arc_outcome: '',
      unlocked_topics: [],
      asked_topics: [],
      memory_flags: [],
      psychic_visits: 0,
    };
  }

  assignHouseLocations(state.characters, mapObjects);
  rollPsychotypes(state.characters);
  assignLayer1Factions(state.characters);
  assignLayer2Roles(state.characters);
  assignObservableTraits(state.characters);
  assignSocialTies(state.characters);

  for (const ch of Object.values(state.characters)) {
    const homeClue = generateHomeClue(ch);
    ch.home_clues.push(homeClue);
    state.clues[homeClue.clue_id] = homeClue;
  }

  state.detectives.veteran = {
    agent_id: 'veteran',
    name: 'Оперуполномоченный Илья (Ветеран)',
    experience: 8,
    stealth: 4,
    combat: 9,
    alive: true,
    orders: {},
  };
  state.detectives.rookie = {
    agent_id: 'rookie',
    name: 'Стажёр Костя (Новичок)',
    experience: 3,
    stealth: 8,
    combat: 3,
    alive: true,
    orders: {},
  };

  seedStoryLeads(state);
  seedZeroNight(state);
  return state;
}
