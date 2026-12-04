import { getLivingResidents } from '../rules/relations';
import type { GameState } from '../types';
import {
  CULT_LOCATIONS,
  directionLabel,
  INTEL_LOCATIONS,
  MOONSHINE_LOCATIONS,
  type NightSpot,
} from './world';

function pickOne<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export type NightScheduleMap = Record<string, Record<number, NightSpot>>;

export function buildNightSchedules(state: GameState): NightScheduleMap {
  const schedules: NightScheduleMap = {};
  const living = getLivingResidents(state);

  const cultists = living.filter((c) => c.layer2_faction === 'cult' && !c.in_kpz);
  const siteIdx = Math.max(0, Math.min(CULT_LOCATIONS.length - 1, state.cult_site_index ?? 1));
  const cultSpot = CULT_LOCATIONS[siteIdx];
  const moonSpot = pickOne(MOONSHINE_LOCATIONS);
  const intelSpot = pickOne(INTEL_LOCATIONS);

  const intelMembers = living.filter((c) => c.layer1_faction === 'intelligentsia' && !c.in_kpz);
  const intelHost = intelMembers.length > 0 ? pickOne(intelMembers) : null;

  for (const c of Object.values(state.characters)) {
    if (!c.alive || c.exiled) {
      const sched: Record<number, NightSpot> = {
        1: [0, 'dead', 'Выбыл'],
        2: [0, 'dead', 'Выбыл'],
      };
      schedules[c.char_id] = sched;
      c.last_night_schedule = sched;
      continue;
    }
    if (c.in_kpz) {
      const sched: Record<number, NightSpot> = {
        1: [0, 'kpz', 'В КПЗ'],
        2: [0, 'kpz', 'В КПЗ'],
      };
      schedules[c.char_id] = sched;
      c.last_night_schedule = sched;
      continue;
    }

    let h1: NightSpot = [c.house_ray, 'home', `Дома (${c.home_locative})`];
    let h2: NightSpot = [c.house_ray, 'home', `Дома (${c.home_locative})`];
    const outHalf = Math.random() < 0.5 ? 1 : 2;
    let destination: NightSpot | null = null;

    if (c.layer2_faction === 'cult' && cultists.length >= 1) {
      destination = cultSpot;
    } else if (c.layer1_faction === 'moonshiners') {
      destination = moonSpot;
    } else if (c.layer1_faction === 'intelligentsia') {
      if (intelHost && intelHost.char_id !== c.char_id && Math.random() < 0.65) {
        destination = [
          intelHost.house_ray,
          'visit',
          `В гостях у ${intelHost.name} (${intelHost.house_label})`,
        ];
      } else {
        destination = intelSpot;
      }
    } else {
      const closeIds: string[] = [];
      if (c.love_id) closeIds.push(c.love_id);
      closeIds.push(...c.friend_ids);
      const validClose = closeIds
        .map((cid) => state.characters[cid])
        .filter((peer) => peer && peer.alive && !peer.in_kpz);

      if (validClose.length > 0 && Math.random() < 0.65) {
        const peer = pickOne(validClose);
        destination = [peer.house_ray, 'visit', `В гостях у ${peer.name} (${peer.house_label})`];
      } else if (Math.random() < 0.3) {
        destination = [
          c.house_ray,
          'errand',
          `По своим делам на окраине (${directionLabel(c.house_ray)})`,
        ];
      }
    }

    if (destination !== null) {
      if (outHalf === 1) h1 = destination;
      else h2 = destination;

      if (c.layer2_faction === 'cult' && c.layer2_role === 'Младший брат' && Math.random() < 0.2) {
        const otherHalf = outHalf === 1 ? 2 : 1;
        const errand: NightSpot = [
          c.house_ray,
          'errand',
          `Крутится у своего двора (${directionLabel(c.house_ray)}) и прислушивается к лесу`,
        ];
        if (otherHalf === 1) h1 = errand;
        else h2 = errand;
      }
    }

    const sched: Record<number, NightSpot> = { 1: h1, 2: h2 };
    schedules[c.char_id] = sched;
    c.last_night_schedule = sched;
  }

  return schedules;
}
