import { pickRandom, PLANTED_CLUE_DETAILS } from '../data/voices';
import type { Character, Clue, GameState, Sighting } from '../types';
import { CULT_LOCATIONS } from './world';

const BROTHER_ROLE = 'Брат Колобок';
const JUNIOR_ROLE = 'Младший брат';

function plantFakeClue(state: GameState, living: Character[], clumsy: boolean): void {
  const innocents = living.filter((c) => c.layer2_faction === 'peaceful' && !c.in_kpz);
  if (innocents.length === 0) return;
  const victim = pickRandom(innocents);
  const fakeId = `planted_${victim.char_id}_d${state.day}`;
  if (state.clues[fakeId]) return;

  let detail = pickRandom(PLANTED_CLUE_DETAILS);
  if (clumsy) {
    detail = `${detail} Улика оставлена второпях: пыль вокруг лежит ровным слоем.`;
  }
  const fakeClue: Clue = {
    clue_id: fakeId,
    target_id: victim.char_id,
    category: 'explicit_cult',
    title: `Обрядовый рушник и печать Первого Хлеба (${victim.name})`,
    description: `Найдено в дровянике (${victim.house_label}).`,
    inspect_detail: detail,
    discovered_by_player: false,
    is_planted: true,
    verified_by_archivist: null,
    examined: false,
  };
  victim.home_clues.push(fakeClue);
  state.clues[fakeId] = fakeClue;
}

function juniorSlip(state: GameState, living: Character[], junior: Character): string | null {
  const witnesses = living.filter((c) => c.layer2_faction !== 'cult' && !c.in_kpz);
  if (witnesses.length === 0) return null;
  const witness = pickRandom(witnesses);
  const siteRay = CULT_LOCATIONS[state.cult_site_index]?.[0] ?? 2;
  const slip: Sighting = {
    witness_id: witness.char_id,
    target_id: junior.char_id,
    day: state.day,
    half: Math.random() < 0.5 ? 1 : 2,
    ray: siteRay,
    location_label: 'возился у старой лесной печи и долго не мог потушить огонёк',
  };
  witness.known_sightings.push(slip);
  return (
    'ПРОКОЛ: кто-то из соседей плохо спал — ему мерещился огонёк у старой печи ' +
    'и чья-то неуклюжая фигура.'
  );
}

export function runCultActions(state: GameState, living: Character[]): string[] {
  const logs: string[] = [];
  const activeCultists = living.filter((c) => c.layer2_faction === 'cult' && !c.in_kpz);
  const genius = activeCultists.find((c) => c.layer2_role === 'Глава Культа') ?? null;
  const brother = activeCultists.find((c) => c.layer2_role === BROTHER_ROLE) ?? null;
  const junior = activeCultists.find((c) => c.layer2_role === JUNIOR_ROLE) ?? null;

  if (genius !== null) {
    if (Math.random() < 0.55) {
      plantFakeClue(state, living, false);
    }
  } else if (brother !== null && Math.random() < 0.35) {
    plantFakeClue(state, living, true);
  }

  if (junior !== null && Math.random() < 0.3) {
    const slipLog = juniorSlip(state, living, junior);
    if (slipLog) logs.push(slipLog);
  }

  const eliminatedCult = Object.values(state.characters).filter(
    (c) => c.layer2_faction === 'cult' && (!c.alive || c.exiled),
  ).length;
  const decisionMaker = genius ?? brother;
  const currentRay = CULT_LOCATIONS[state.cult_site_index]?.[0] ?? 2;

  if (
    activeCultists.length > 0 &&
    decisionMaker !== null &&
    eliminatedCult > 0 &&
    state.known_cult_site_ray === currentRay
  ) {
    const otherIndices = CULT_LOCATIONS.map((_, i) => i).filter(
      (i) => i !== state.cult_site_index,
    );
    if (otherIndices.length > 0) {
      state.cult_site_index = pickRandom(otherIndices);
      state.known_cult_site_ray = 0;
      logs.push(
        'ТРЕВОГА: Уцелевшие сектанты бросили прежнюю печь и перенесли место сходок в другой сектор!',
      );
    }
  }

  const intimidator = genius ?? brother ?? (activeCultists[0] ?? null);
  if (intimidator !== null) {
    const witnessesAtRisk = living.filter(
      (c) =>
        c.layer2_faction !== 'cult' &&
        !c.in_kpz &&
        !c.intimidated_by_cult &&
        (c.known_sightings.some((s) => state.characters[s.target_id]?.layer2_faction === 'cult') ||
          c.player_relation >= 30),
    );

    if (witnessesAtRisk.length > 0) {
      let chance: number;
      let scared: Character;
      const countCultSightings = (c: Character) =>
        c.known_sightings.filter((s) => state.characters[s.target_id]?.layer2_faction === 'cult')
          .length;

      if (genius !== null) {
        chance = 0.7;
        scared = [...witnessesAtRisk].sort((a, b) => {
          const d = countCultSightings(b) - countCultSightings(a);
          return d !== 0 ? d : b.player_relation - a.player_relation;
        })[0];
      } else if (brother !== null) {
        chance = 0.5;
        scared = pickRandom(witnessesAtRisk);
      } else {
        chance = 0.35;
        scared = pickRandom(witnessesAtRisk);
      }

      if (Math.random() < chance) {
        scared.intimidated_by_cult = true;
        if (intimidator === junior) {
          logs.push(
            `УГРОЗЫ В НОЧИ: под крыльцо ${scared.name} кто-то неуклюже насыпал золы и уронил свисток — свидетель напуган, но запомнил шорох.`,
          );
        } else {
          logs.push(
            `УГРОЗЫ В НОЧИ: Кто-то подбросил уголь под крыльцо ${scared.name} — свидетель напуган.`,
          );
        }
      }
    }
  }

  return logs;
}
