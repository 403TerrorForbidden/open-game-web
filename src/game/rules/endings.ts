import { PERSONAL_ARCS } from '../data/arcs';
import { ENDINGS_CONFIG, type EndingMeta } from '../data/configs';
import type { GameState } from '../types';
import { getLivingResidents } from './relations';

export interface EndingDefinition extends EndingMeta {
  code: string;
}

export function getEndingDefinition(endingCode: string | null | undefined): EndingDefinition | null {
  if (!endingCode) return null;
  const meta = ENDINGS_CONFIG[endingCode];
  if (!meta) return null;
  return { code: endingCode, ...meta };
}

export function getEndingImageCandidates(endingCode: string | null | undefined): string[] {
  if (!endingCode) return [];
  const map: Record<string, string[]> = {
    victory_cult_destroyed_gromov_saved: ['desk_ready/hayloft_bg.png', 'desk_ready/court_bg.png'],
    victory_cult_destroyed: ['desk_ready/court_bg.png', 'desk_ready/map_final.png'],
    victory_bloody_purge: ['desk_ready/court_bg.png', 'desk_ready/desk.png'],
    defeat_ritual_complete: ['desk_ready/intro_3.png', 'desk_ready/intro_4.png'],
    defeat_council_shame: ['desk_ready/court_bg.png'],
    defeat_shame_exile: ['desk_ready/court_bg.png'],
    defeat_impeached_moonshiners: ['desk_ready/court_bg.png'],
    defeat_impeached_intelligentsia: ['desk_ready/court_bg.png'],
    defeat_village_revolt: ['desk_ready/intro_4.png'],
    defeat_raid_failed: ['desk_ready/intro_3.png'],
  };
  return map[endingCode] ?? ['desk_ready/court_bg.png'];
}

export function evaluateEndCondition(state: GameState): [string, string] | null {
  const living = getLivingResidents(state);
  const cultAlive = living.filter((c) => c.layer2_faction === 'cult');

  if (cultAlive.length === 0) {
    if (state.unjustified_victims.length >= 2) {
      return [
        'victory_bloody_purge',
        'Ячейка Культа уничтожена, тайна печи и живой закваски вскрыта, но ценой бессудных расправ. ' +
          'Районная комиссия возбудила дело о превышении полномочий.',
      ];
    }
    if (state.ritual_progress < 75 && state.unjustified_victims.length === 0) {
      return [
        'victory_cult_destroyed_gromov_saved',
        'Все трое фанатиков обезврежены! В погребе при мельнице открылась жуткая правда: Громова ' +
          'опаивали сладкой болтушкой со спорыньёй, готовя из него живую закваску для Первого Хлеба. ' +
          'Вы успели погасить печь и вытащить лейтенанта живым.',
      ];
    }
    return [
      'victory_cult_destroyed',
      'Все трое фанатиков Культа Колобка обезврежены! Вы вовремя потушили печь, не дав сектантам ' +
        'пустить истощённого Громова на живую закваску для обряда. Посёлок спасён.',
    ];
  }

  if (state.ritual_progress >= state.ritual_max) {
    return [
      'defeat_ritual_complete',
      'Культ Колобка завершил обряд Первого Хлеба до заморозков, обратив Громова в живую закваску ' +
        'в потайном чане под сводом мельницы. Посёлок «Заря-12» погрузился во тьму.',
    ];
  }

  if (state.village_anger >= 100) {
    return [
      'defeat_village_revolt',
      'Разъярённая толпа взяла дежурную часть штурмом после ваших расправ.',
    ];
  }

  return null;
}

export function evaluateRaidOutcome(
  state: GameState,
  cultAliveCount: number,
  stealthApproach: boolean,
  usedBullets: number,
  alliesCount: number,
  siteName: string,
): [boolean, string, string] {
  const tunnelBonus = state.raid_gromov_rescued ? 2 : 0;
  const ovenDouseBonus = (state.raid_log ?? []).some((ln) => ln.includes('ЗАЛИВ ПЕЧИ')) ? 2 : 0;
  const power =
    usedBullets * 2 +
    alliesCount * 2 +
    (stealthApproach ? 2 : 1) +
    tunnelBonus +
    ovenDouseBonus;
  const resistance = cultAliveCount * 2 + (state.ritual_progress >= 80 ? 1 : 0);

  if (power >= resistance || cultAliveCount === 0) {
    const gromovSaved =
      (state.ritual_progress < 85 || Boolean(state.raid_gromov_rescued)) &&
      state.unjustified_victims.length === 0;
    if (state.unjustified_victims.length >= 2) {
      return [
        true,
        'victory_bloody_purge',
        `Ночной рейд в секторе «${siteName}» сокрушил остатки культа у опарного чана. ` +
          `Печь потушена, но прошлые бессудные расправы в дежурке вылились в прокурорскую проверку.`,
      ];
    }
    if (gromovSaved) {
      return [
        true,
        'victory_cult_destroyed_gromov_saved',
        `Ночной рейд (${stealthApproach ? 'тихий обход' : 'штурм'}) застал сектантов врасплох: ${siteName.toLowerCase()}. ` +
          `У горячего свода вскрылся ужас обряда: Громова держали как живую закваску для Первого Хлеба! ` +
          `Печь разрушена, а лейтенант Пётр Громов спасён из каменного подклета.`,
      ];
    }
    return [
      true,
      'victory_cult_destroyed',
      `В ходе ночного рейда (${siteName.toLowerCase()}) ячейка Культа Колобка ликвидирована у самого устья печи. ` +
        `Громова — уже почти превращённого обрядом в живую закваску — нашли без сознания, но посёлок спасён.`,
    ];
  }

  return [
    false,
    'defeat_raid_failed',
    `На подступах к точке «${siteName}» не хватило огневой мощи и поддержки ` +
      `(патронов потрачено: ${usedBullets}, союзников: ${alliesCount}). Сектанты отбили атаку, ` +
      `и тёплое дыхание печи поглотило Громова как закваску Первого Хлеба.`,
  ];
}

export function computeCharacterEpilogues(state: GameState): string[] {
  const lines: string[] = [];
  for (const [cid, ch] of Object.entries(state.characters)) {
    if (!ch.alive) {
      lines.push(`• ${ch.name}: погиб(ла) в ходе октябрьских событий 1986 года.`);
      continue;
    }
    if (ch.exiled) {
      lines.push(`• ${ch.name}: выдворен(а) из «Зари-12» по постановлению Совета.`);
      continue;
    }
    if (ch.in_kpz) {
      lines.push(
        `• ${ch.name}: до финала отсидел(а) в КПЗ по вашему постановлению — и вышел(а) молча, глядя в стол.`,
      );
      continue;
    }
    if (ch.layer2_faction === 'cult') {
      const proven = state.proven_cult_ids.includes(ch.char_id);
      if (proven) {
        lines.push(
          `• ${ch.name} (${ch.layer2_role}): арестован(а) и этапирован(а) в областной следственный изолятор. ` +
            'На допросах молчал(а) — и напевал(а) что-то без слов.',
        );
      } else {
        lines.push(
          `• ${ch.name}: улик не хватило. Он(а) до сих пор живёт среди людей, печёт хлеб и здоровается за руку. ` +
            'Печь остыла — но, говорят, где-то в другом посёлке снова пахнет горелым сахаром.',
        );
      }
      continue;
    }
    const arc = PERSONAL_ARCS[cid];
    const eps = arc?.epilogues ?? {};
    const outcome = ch.arc_outcome || 'default';
    const text =
      eps[outcome] ?? eps.default ?? `${ch.name}: остался(ась) зимовать в посёлке.`;
    lines.push(`• ${text}`);
  }
  return lines;
}
