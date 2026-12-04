import {
  addUniqueId,
  clamp,
  markFactionQuarrel,
  shiftFactionRelation,
} from '../rules/relations';
import type { Character, GameState } from '../types';
import type { NightScheduleMap } from './schedules';
import { directionLabel } from './world';

export function runDetectiveActions(
  state: GameState,
  schedules: NightScheduleMap,
  living: Character[],
): string[] {
  const logs: string[] = [];

  for (const agent of Object.values(state.detectives)) {
    if (!agent.alive) continue;

    for (const half of [1, 2]) {
      const order = agent.orders[half];
      if (!order || !order.target_id) continue;
      const target = state.characters[order.target_id];
      if (!target || !target.alive || target.exiled) continue;

      const sched = schedules[target.char_id]?.[half] ?? [
        target.house_ray,
        'home',
        `Дома (${target.home_locative})`,
      ];
      const [tRay, tLoc, tLabel] = sched;
      const dirStr = directionLabel(tRay);

      if (order.action === 'tail') {
        if (tLoc === 'kpz') {
          logs.push(`${agent.name} (${half} пол.): ${target.name} просидел в КПЗ.`);
        } else {
          state.facts.push({
            fact_id: `det_${agent.agent_id}_${target.char_id}_d${state.day}_h${half}`,
            speaker_id: agent.agent_id,
            subject_id: target.char_id,
            day: state.day,
            half,
            ray: tRay,
            location_type: tLoc,
            summary: `[${agent.name}] Зафиксировал (${dirStr}): ${target.name} — ${tLabel}`,
            is_lie: false,
            doubt: 0,
          });
          logs.push(`${agent.name} (${half} пол.): проследил за ${target.name} (${dirStr}) — ${tLabel}.`);

          if (tLoc === 'shrine' || tLoc === 'bakery' || tLoc === 'glade') {
            const clueId = `tail_cult_${target.char_id}_d${state.day}_h${half}`;
            if (!state.clues[clueId]) {
              const clueTitle = `Рапорт слежки: ${target.name} (${tLabel})`;
              state.clues[clueId] = {
                clue_id: clueId,
                target_id: target.char_id,
                category: 'explicit_cult',
                title: clueTitle,
                description: `${agent.name} зафиксировал визит на точку культа в ${half}-ю пол. ночи.`,
                inspect_detail:
                  'Официальный рапорт оперативника с координатами сектора и временем.',
                discovered_by_player: true,
                day: state.day,
                is_planted: false,
                verified_by_archivist: null,
                examined: false,
              };
              addUniqueId(state.proven_cult_ids, target.char_id);
              if (!state.sector_sightings) state.sector_sightings = {};
              state.sector_sightings[tRay] = (state.sector_sightings[tRay] ?? 0) + 1;
              const sightingsHere = state.sector_sightings[tRay];
              if (
                sightingsHere >= 2 ||
                state.proven_cult_ids.length >= 2 ||
                state.gromov_chapter >= 5
              ) {
                state.known_cult_site_ray = tRay;
                logs.push(
                  `СЕКТОР КАПИЩА ПОДТВЕРЖДЁН! Повторная слежка вывела группу на луч ${tRay}.`,
                );
              } else {
                logs.push(
                  `НАВОДКА ПО ЛУЧУ ${tRay}: нужна повторная проверка сектора для точного выхода к печи.`,
                );
              }
              const finding = `${agent.name} засёк на точке культа (${target.name}): «${clueTitle}»`;
              state.last_night_findings.push(finding);
              logs.push(
                `ЖЕЛЕЗНАЯ УЛИКА! ${agent.name} задокументировал участие ${target.name} в обряде!`,
              );
            }
          }

          let noticeChance = 0.22 + target.intelligence * 0.035;
          if (agent.agent_id === 'rookie') noticeChance *= 0.55;

          if (Math.random() < noticeChance) {
            target.player_relation = clamp(target.player_relation - 25);
            logs.push(`${target.name} заметил слежку (${agent.name}) и озлобился!`);

            if (target.layer2_faction === 'cult' && order.lethal) {
              if (agent.agent_id === 'veteran' && Math.random() < 0.75) {
                target.alive = false;
                logs.push(
                  `ПЕРЕСТРЕЛКА! ${agent.name} застрелил ${target.name} прямо на точке культа!`,
                );
              } else {
                agent.alive = false;
                logs.push(`ТРАГЕДИЯ! Сектанты застрелили следователя (${agent.name}) в темноте!`);
              }
            }
          }
        }
      } else if (order.action === 'search') {
        const hasKey = Boolean(target.has_key);

        if (hasKey) {
          logs.push(
            `КЛЮЧ В ДЕЛЕ: ${agent.name} бесшумно отпер(ла) замок (${target.name}) запасным ключом — без взлома и скандала.`,
          );
        } else {
          target.player_relation = clamp(target.player_relation - 30);
          shiftFactionRelation(state, target.layer1_faction, -8);
          markFactionQuarrel(state, target, 2);
          state.village_anger = Math.min(100, state.village_anger + 7);
          logs.push(`Громкий обыск без ключа в доме (${target.name}): хозяин в ярости!`);
        }

        let foundAny = false;
        for (const cl of target.home_clues) {
          if (!cl.discovered_by_player) {
            cl.discovered_by_player = true;
            cl.day = state.day;
            foundAny = true;
            const finding = `${agent.name} нашёл при обыске (${target.name}): «${cl.title}»`;
            state.last_night_findings.push(finding);
            logs.push(
              `НАЙДЕНА УЛИКА! ${agent.name} нашёл при обыске (${target.name}) улику: «${cl.title}»!`,
            );
          }
        }

        if (hasKey) {
          const keyFactId = `key_note_${target.char_id}_d${state.day}`;
          if (!state.facts.some((f) => f.fact_id === keyFactId)) {
            const schedNote = schedules[target.char_id]?.[half];
            if (
              schedNote &&
              schedNote[1] !== 'home' &&
              schedNote[1] !== 'kpz' &&
              schedNote[1] !== 'dead'
            ) {
              const noteTxt = `[Ключ-обыск (${target.name})] В ${half}-ю пол. ночи изба пустовала — жилец уходил из дома.`;
              state.facts.push({
                fact_id: keyFactId,
                speaker_id: agent.agent_id,
                subject_id: target.char_id,
                day: state.day,
                half,
                ray: 0,
                location_type: 'away',
                summary: noteTxt,
                is_lie: false,
                doubt: 0,
              });
              state.last_night_findings.push(
                `По ключу зафиксировано отсутствие (${target.name}) в ${half}-ю пол. ночи (без адреса)`,
              );
              logs.push(`ТИХИЙ ОСМОТР ПО КЛЮЧУ: ${noteTxt}`);
              foundAny = true;
            } else if (target.cult_trait || target.false_lead_trait) {
              const traitNote = `[Ключ-обыск (${target.name})] В чулане замечены следы бытовой/обрядовой утвари; личный грех не тронут.`;
              if (!target.background_notes.includes(traitNote)) {
                target.background_notes.push(traitNote);
                state.last_night_findings.push(
                  `По ключу осмотрен чулан (${target.name}) — добавлена заметка в досье.`,
                );
                logs.push(
                  `ТИХИЙ ОСМОТР ПО КЛЮЧУ: в доме (${target.name}) проверен запертый сундук без следов взлома.`,
                );
                foundAny = true;
              }
            }
          }
        }

        if (!foundAny) {
          logs.push(`${agent.name} обыскал дом (${target.name}), но ничего нового не нашёл.`);
        }
      }

      break;
    }

    agent.orders = {};
  }

  const boostRay = state.patrol_boost_ray ?? 0;
  if (boostRay === 1 || boostRay === 2 || boostRay === 3) {
    let spotted: Character | null = null;
    let spottedHalf = 1;
    let spottedTuple: [number, string, string] | null = null;

    const sortedLiving = [...living].sort((a, b) => {
      const ac = a.layer2_faction === 'cult' ? 0 : 1;
      const bc = b.layer2_faction === 'cult' ? 0 : 1;
      if (ac !== bc) return ac - bc;
      return a.char_id.localeCompare(b.char_id);
    });

    for (const c of sortedLiving) {
      if (c.in_kpz) continue;
      for (const half of [1, 2]) {
        const sc = schedules[c.char_id]?.[half];
        if (sc && sc[0] === boostRay && sc[1] !== 'home' && sc[1] !== 'kpz' && sc[1] !== 'dead') {
          spotted = c;
          spottedHalf = half;
          spottedTuple = sc;
          break;
        }
      }
      if (spotted) break;
    }

    if (spotted && spottedTuple) {
      const dirStr = directionLabel(boostRay);
      const fid = `patrol_d${state.day}_r${boostRay}_${spotted.char_id}`;
      if (!state.facts.some((f) => f.fact_id === fid)) {
        state.facts.push({
          fact_id: fid,
          speaker_id: 'patrol',
          subject_id: spotted.char_id,
          day: state.day,
          half: spottedHalf,
          ray: boostRay,
          location_type: spottedTuple[1],
          summary: `[Ночной дозор · луч ${boostRay}] В ${spottedHalf}-ю пол. ночи замечен(а) ${spotted.name} (${dirStr} — ${spottedTuple[2]})`,
          is_lie: false,
          doubt: 0,
        });
      }
      const msg = `ДОЗОР ПО ЖАЛОБЕ (луч ${boostRay}): в ${spottedHalf}-ю пол. ночи замечен(а) ${spotted.name} — ${spottedTuple[2]}.`;
      state.last_night_findings.push(msg);
      logs.push(msg);
    } else {
      logs.push(
        `ДОЗОР ПО ЖАЛОБЕ (луч ${boostRay}): ночь в секторе прошла без подозрительного движения.`,
      );
    }
    state.patrol_boost_ray = 0;
  }

  const theftCid = state.pending_theft_check || '';
  if (theftCid && state.characters[theftCid]) {
    const subj = state.characters[theftCid];
    if (subj.alive && !subj.exiled) {
      const undiscovered = subj.home_clues.filter((cl) => !cl.discovered_by_player);
      const leftHome = Object.values(schedules[subj.char_id] ?? {}).some((sc) => sc[1] !== 'home');
      if (undiscovered.length > 0 && leftHome) {
        const cl = undiscovered[0];
        cl.discovered_by_player = true;
        cl.day = state.day;
        state.unseen_clues_count = (state.unseen_clues_count ?? 0) + 1;
        const msg = `ПРОВЕРКА КЛАДОВОЙ ПО ЗАЯВЛЕНИЮ (${subj.name}): обнаружена вещь — «${cl.title}»!`;
        state.last_night_findings.push(msg);
        logs.push(msg);
      } else {
        logs.push(
          `ПРОВЕРКА КЛАДОВОЙ (${subj.name}): краденых свечей и шпагата не найдено.`,
        );
      }
    }
    state.pending_theft_check = '';
  }

  return logs;
}
