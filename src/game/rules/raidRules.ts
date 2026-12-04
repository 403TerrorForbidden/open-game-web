import { GAME_CONFIG } from '../data/configs';
import type { GameState } from '../types';
import { getLivingResidents } from './relations';

export interface RaidStageResult {
  done: boolean;
  phase: number;
  log?: string;
  action?: string;
  allies_count?: number;
  cult_alive_count?: number;
  secret_tunnel?: boolean;
  used_bullets?: number;
  stealth_approach?: boolean;
}

export function isRaidReady(state: GameState): [boolean, string] {
  if (state.raid_completed) return [false, 'Рейд уже проведён.'];

  const bal = GAME_CONFIG.balance;
  const reqDay = bal.raid_unlock_day ?? 7;
  const reqAct = bal.raid_unlock_act ?? 3;
  const reqRitual = bal.raid_unlock_ritual ?? 75;
  const reqChapter = bal.raid_unlock_gromov_chapter ?? 7;

  const lateEnough =
    state.day >= reqDay ||
    (state.act ?? 1) >= reqAct ||
    state.ritual_progress >= reqRitual ||
    state.gromov_chapter >= reqChapter;

  if (!lateEnough) {
    return [
      false,
      `Выходить на штурм капища пока рано: рейд открывается в ${reqAct}-м акте ` +
        `(с ${reqDay}-го дня или при угрозе обряда ${reqRitual}%+). ` +
        'Собирайте улики, союзников и раскрывайте заговор в селе.',
    ];
  }

  if (state.known_cult_site_ray > 0) {
    return [
      true,
      `Вычислен сектор капища (луч ${state.known_cult_site_ray}). Отряд готов выходить на просеку!`,
    ];
  }
  if (state.proven_cult_ids.length >= 2) {
    return [
      true,
      `Раскрыто достаточно сектантов и наступил ${reqAct}-й акт — пора брать капище штурмом!`,
    ];
  }
  if (state.gromov_chapter >= reqChapter || state.ritual_progress >= reqRitual) {
    return [true, 'Критический этап расследования — пора идти на мельницу по следам Громова!'];
  }
  return [
    false,
    'Вычислите сектор капища (слежкой/очной ставкой) или доведите дело Громова до финальных глав.',
  ];
}

export function getRaidAllies(state: GameState): string[] {
  const allies: string[] = [];
  const ranger = state.characters.ranger;
  if (
    ranger &&
    ranger.alive &&
    !ranger.exiled &&
    !ranger.in_kpz &&
    ranger.layer2_faction !== 'cult' &&
    (ranger.player_relation >= 30 || ranger.arc_outcome === 'helped')
  ) {
    allies.push('Егерь Игнат (проводник с карабином)');
  }

  const vet = state.detectives.veteran;
  if (vet && vet.alive) {
    allies.push('Оперуполномоченный Илья');
  }

  const groom = state.characters.groom;
  if (
    groom &&
    groom.alive &&
    !groom.exiled &&
    !groom.in_kpz &&
    groom.layer2_faction !== 'cult' &&
    groom.arc_outcome === 'helped'
  ) {
    allies.push('Конюх Антон (верховой дозор и след)');
  }

  const tractor = state.characters.tractor;
  if (
    tractor &&
    tractor.alive &&
    !tractor.exiled &&
    !tractor.in_kpz &&
    tractor.layer2_faction !== 'cult' &&
    tractor.arc_outcome === 'helped'
  ) {
    allies.push('Тракторист Степан (трос и прожектор ДТ-75)');
  }

  for (const c of Object.values(state.characters)) {
    if (
      c.alive &&
      !c.exiled &&
      c.layer2_faction === 'psycho' &&
      c.psycho_revealed &&
      c.player_relation >= 65
    ) {
      allies.push(`${c.name} (тайный боец с обрезом)`);
      break;
    }
  }

  for (const c of Object.values(state.characters)) {
    if (
      c.alive &&
      !c.exiled &&
      c.gender === 'F' &&
      c.flirt_count >= 3 &&
      c.player_relation >= 60
    ) {
      allies.push(`${c.name} (подстраховка и фонарь)`);
      break;
    }
  }

  return allies;
}

export function hasSecretPassageLead(state: GameState): boolean {
  const nb = state.leads?.lead_notebooks_1934;
  if (nb && nb.discovered) return true;
  const lib = state.characters.librarian;
  if (lib && lib.arc_outcome === 'helped') return true;
  return false;
}

export function stepRaidStage(
  state: GameState,
  action: string,
  siteName: string,
): RaidStageResult {
  const cultAlive = getLivingResidents(state).filter((c) => c.layer2_faction === 'cult');
  const allies = getRaidAllies(state);
  const secretTunnel = hasSecretPassageLead(state);
  const phase = state.raid_phase ?? 0;

  if (phase <= 1) {
    state.raid_phase = 2;
    if (action === 'stealth') {
      state.raid_stealth = true;
      const hasGuide = allies.some(
        (a) => a.includes('Егерь Игнат') || a.includes('Конюх Антон'),
      );
      const bonusTxt = hasGuide
        ? 'Проводник вывел группу низиной без единого хруста ветки.'
        : 'Вы прошли просеку в темноте, не зажигая фонарей.';
      const msg = `[ЭТАП I · ПОДСТУПЫ] ${bonusTxt} Часовые у ${siteName.toLowerCase()} не заметили подхода.`;
      state.raid_log.push(msg);
      return { done: false, phase: 2, log: msg };
    }

    if (action === 'tractor_light') {
      state.raid_stealth = false;
      const hasTractor = allies.some((a) => a.includes('Степан'));
      let msg: string;
      if (hasTractor) {
        msg = `[ЭТАП I · ОСЛЕПЛЕНИЕ] Степан рванул ДТ-75 из-за ёлок и ударил прожектором по дверям ${siteName.toLowerCase()} — сектанты шарахнулись в укрытие!`;
        state.raid_stealth = true;
      } else {
        msg =
          '[ЭТАП I · ШУМ] Вы пошли напролом с карманным фонарём — на тропе сработала сигнальная банка, впереди захлопали засовы.';
      }
      state.raid_log.push(msg);
      return { done: false, phase: 2, log: msg };
    }

    state.raid_stealth = false;
    const msg = `[ЭТАП I · ЛОБОВОЙ НАТИСК] Вы подняли отряд в открытую к ${siteName.toLowerCase()}. Впереди у кирпичной кладки мелькнули тени.`;
    state.raid_log.push(msg);
    return { done: false, phase: 2, log: msg };
  }

  if (phase === 2) {
    state.raid_phase = 3;
    if (action === 'shoot') {
      const used = Math.min(state.bullets, cultAlive.length >= 2 ? 2 : 1);
      state.bullets -= used;
      state.raid_shots += used;
      const msg =
        used > 0
          ? `[ЭТАП II · ОГНЕВОЙ КОНТАКТ] Выстрелы из нагана (${used} патр.) прижали старшего у входа к печи — охрана сложила вилы и арматуру.`
          : '[ЭТАП II · РУКОПАШНАЯ] Барабан нагана пуст! Пришлось броситься на сектантов врукопашную вместе с отрядом.';
      state.raid_log.push(msg);
      return { done: false, phase: 3, log: msg };
    }

    if (action === 'secret_tunnel') {
      let msg: string;
      if (secretTunnel) {
        state.raid_stealth = true;
        msg =
          '[ЭТАП II · ТАЙНЫЙ ХОД 1934 Г.] По чертежу из тетрадей Веры вы обошли засов через дымоходный лаз и вышли сектантам за спину!';
      } else {
        msg =
          '[ЭТАП II · ЗАВАЛ] Пытались искать боковой лаз наугад, но наткнулись на осыпавшуюся кладку — пришлось брать дверь силой.';
        state.raid_stealth = false;
      }
      state.raid_log.push(msg);
      return { done: false, phase: 3, log: msg };
    }

    let msg: string;
    if (state.proven_cult_ids.length >= 2 || allies.length >= 2) {
      msg =
        '[ЭТАП II · ПСИХОЛОГИЧЕСКИЙ НАЖИМ] Вы назвали имена заговорщиков и предъявили окружение — младшие дрогнули и отошли от устья печи!';
    } else {
      state.raid_stealth = false;
      msg =
        '[ЭТАП II · ОТКАЗ] Старший сектант не поверил угрозам и задвинул тяжёлый засов — пришлось вышибать дверь бревном.';
    }
    state.raid_log.push(msg);
    return { done: false, phase: 3, log: msg };
  }

  const extraBullet = action === 'extinguish_oven' && state.bullets > 0 ? 1 : 0;
  if (extraBullet) {
    state.bullets -= 1;
    state.raid_shots += 1;
  }
  state.raid_gromov_rescued =
    action === 'rescue_gromov' || secretTunnel || allies.length >= 2;
  if (action === 'extinguish_oven') {
    if (extraBullet) {
      state.raid_log.push(
        '[ЭТАП III · СРЫВ ЗАСЛОНКИ] Выстрелом вы сбили запорный клин печной тяги — жаром и паром отбросило старшего от чана.',
      );
    } else {
      state.raid_log.push(
        '[ЭТАП III · ЗАЛИВ ПЕЧИ] Отряд опрокинул кадки с рассолом и водой прямо в топку — густой пар ослепил сектантов даже без единого патрона!',
      );
    }
  }
  if (state.raid_gromov_rescued) {
    state.raid_log.push(
      '[ЭТАП III · ПОГРЕБ] С каменного свода капает сладковатый конденсат. ' +
        'У опарного чана вы нашли Громова живым — его держали на сладкой болтушке, как закваску для Первого Хлеба!',
    );
  } else {
    state.raid_log.push(
      '[ЭТАП III · ПЕЧЬ] Из глубины подклета тянет сладковатым душным паром: сектанты уже готовили ' +
        'живую закваску для Первого Хлеба, пока отряд не сбил засов.',
    );
  }

  return {
    done: true,
    phase: 3,
    action,
    allies_count: allies.length,
    cult_alive_count: cultAlive.length,
    secret_tunnel: secretTunnel,
    used_bullets: state.raid_shots,
    stealth_approach: state.raid_stealth,
  };
}
