import type { Character, GameState, Sighting } from '../types';
import type { NightScheduleMap } from './schedules';
import { directionLabel } from './world';

function cultVisibilityMod(walker: Character): number {
  if (walker.layer2_faction !== 'cult') return 0.0;
  if (walker.layer2_role === 'Младший брат') return 0.1;
  if (walker.layer2_role === 'Глава Культа') return -0.08;
  return 0.0;
}

export function simulateNightSightings(
  state: GameState,
  schedules: NightScheduleMap,
  living: Character[],
  desperationMode: boolean,
): Sighting[] {
  const newSightings: Sighting[] = [];
  for (const half of [1, 2]) {
    const walkers: Character[] = [];
    for (const c of living) {
      const locT = schedules[c.char_id]?.[half]?.[1] ?? 'home';
      if (locT !== 'home' && locT !== 'kpz' && locT !== 'dead') {
        if (!c.is_faction_leader || desperationMode) {
          walkers.push(c);
        }
      }
    }

    for (const walker of walkers) {
      const spot = schedules[walker.char_id]?.[half] ?? [0, 'home', ''];
      const wRay = spot[0];
      const wLocType = spot[1];
      const dirStr = directionLabel(wRay);
      const roleMod = cultVisibilityMod(walker);
      const isGenius = walker.layer2_faction === 'cult' && walker.layer2_role === 'Глава Культа';
      const isJunior = walker.layer2_faction === 'cult' && walker.layer2_role === 'Младший брат';

      for (const observer of living) {
        if (observer.char_id === walker.char_id || observer.in_kpz) continue;

        const dist = Math.hypot(
          observer.house_x - walker.house_x,
          observer.house_y - walker.house_y,
        );
        if (dist > 280.0 && observer.house_ray !== wRay) continue;

        const intelBonus = observer.layer1_faction === 'intelligentsia' ? 0.14 : 0.0;
        const despBonus = desperationMode && walker.layer2_faction === 'cult' ? 0.25 : 0.0;
        const chance = 0.22 + observer.intelligence * 0.035 + intelBonus + despBonus + roleMod;

        if (Math.random() < chance) {
          let seenPlace: string;
          const isCultSite =
            wLocType === 'shrine' || wLocType === 'bakery' || wLocType === 'glade';
          const isMoonSite = wLocType === 'barn' || wLocType === 'cellar' || wLocType === 'shed';

          if (isCultSite && isJunior) {
            seenPlace =
              `возился у старой лесной печи ${dirStr}, долго не мог затушить огонёк ` +
              `и спохватился, заметив окна (${observer.house_label})`;
          } else if (isCultSite && (observer.intelligence >= 5 || Math.random() < 0.65)) {
            seenPlace =
              `проходил(а) мимо двора (${observer.house_label}) ${dirStr} ` +
              `с тяжёлым мешком — от одежды тянуло гарьёй и воском`;
          } else if (isMoonSite) {
            seenPlace =
              `нёс(несла) мимо двора (${observer.house_label}) ${dirStr} ` +
              `звенящие бидоны в сторону дальних сараев`;
          } else if (wLocType === 'visit' || wLocType === 'archive') {
            seenPlace = `шёл(шла) налегке с фонарём мимо двора (${observer.house_label}) ${dirStr}`;
          } else {
            seenPlace = `мелькнул(а) в темноте мимо двора (${observer.house_label}) ${dirStr}`;
          }

          if (isGenius) {
            seenPlace = `мне показалось: ${seenPlace}`;
          }

          newSightings.push({
            witness_id: observer.char_id,
            target_id: walker.char_id,
            day: state.day,
            half,
            ray: wRay,
            location_label: seenPlace,
          });
        }
      }
    }
  }
  return newSightings;
}

export function distributeSightings(state: GameState, newSightings: Sighting[]): void {
  for (const s of newSightings) {
    const witness = state.characters[s.witness_id];
    if (!witness) continue;
    witness.known_sightings.push(s);
    const closeIds = [...(witness.love_id ? [witness.love_id] : []), ...witness.friend_ids];
    for (const peerId of closeIds) {
      const peer = state.characters[peerId];
      if (peer && peer.alive && !peer.exiled && peer.char_id !== s.target_id) {
        peer.known_sightings.push(s);
      }
    }
  }
}
