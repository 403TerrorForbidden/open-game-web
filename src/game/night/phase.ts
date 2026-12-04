import { psychoWhisper } from '../dialogue/memory';
import { sweepFalseStatements } from '../rules/evidence';
import { getLivingResidents } from '../rules/relations';
import type { GameState } from '../types';
import { runCultActions } from './cultActions';
import { runDetectiveActions } from './detectives';
import { applyMorningTransition } from './morning';
import { simulateRitualProgress } from './ritual';
import { buildNightSchedules } from './schedules';
import { distributeSightings, simulateNightSightings } from './sightings';

export function resolveNightPhase(state: GameState): string[] {
  const logs: string[] = [];
  state.last_night_findings = [];

  logs.push(...sweepFalseStatements(state));

  const schedules = buildNightSchedules(state);
  const living = getLivingResidents(state);

  const [ritualLogs, desperationMode] = simulateRitualProgress(state, schedules, living);
  logs.push(...ritualLogs);

  const newSightings = simulateNightSightings(state, schedules, living, desperationMode);
  distributeSightings(state, newSightings);

  logs.push(...runDetectiveActions(state, schedules, living));
  logs.push(...runCultActions(state, living));

  const psycho = living.find((c) => c.layer2_faction === 'psycho' && c.alive && !c.in_kpz);
  if (psycho && state.day >= 2) {
    const whisper = psychoWhisper(state, psycho);
    if (whisper) {
      logs.push(`НОЧНОЙ ВИЗИТ: ${psycho.name} постучал в окно дежурной части и прошептал ${whisper}`);
    }
  }

  logs.push(...applyMorningTransition(state, living));

  state.phase = 'morning_report';
  state.night_log = logs;
  return logs;
}
