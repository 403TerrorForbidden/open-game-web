import { STORY_LEADS } from '../data/arcs';
import { ACT_EVENT_VARIANTS, ACT_EVENTS } from '../data/stories';
import type { GameState, Lead } from '../types';
import { CRISIS_CHOICES } from './crises';

export function seedStoryLeads(state: GameState): void {
  if (!state.leads) state.leads = {};
  for (const [leadId, spec] of Object.entries(STORY_LEADS)) {
    if (!state.leads[leadId]) {
      state.leads[leadId] = {
        lead_id: leadId,
        title: spec.title,
        kind: spec.kind,
        owner_id: spec.owner_id,
        description: spec.description,
        discovered: false,
        verified: false,
      };
    }
  }
}

export function discoverLead(state: GameState, leadId: string): Lead | null {
  seedStoryLeads(state);
  const lead = state.leads[leadId];
  if (!lead) return null;
  if (!lead.discovered) {
    lead.discovered = true;
    const note = `[Зацепка] ${lead.title}: ${lead.description}`;
    if (!state.gromov_notes.includes(note)) {
      state.gromov_notes.push(note);
    }
  }
  return lead;
}

function variantFor(evId: string, state: GameState): [string, string] | null {
  const variants = ACT_EVENT_VARIANTS[evId];
  if (!variants) return null;
  const proven = (state.proven_cult_ids ?? []).length >= 1;
  const unjustified = (state.unjustified_victims ?? []).length > 0;
  for (const condId of ['unjustified', 'proven_cult'] as const) {
    const spec = variants[condId];
    if (!spec) continue;
    if (condId === 'unjustified' && unjustified) {
      return [spec.log, spec.crisis_text];
    }
    if (condId === 'proven_cult' && proven) {
      return [spec.log, spec.crisis_text];
    }
  }
  return null;
}

export function advanceStoryDirector(state: GameState, logs: string[]): void {
  seedStoryLeads(state);
  const prevAct = state.act ?? 1;

  if (
    state.day >= 7 ||
    state.ritual_progress >= 65 ||
    (state.day >= 5 && state.proven_cult_ids.length >= 2)
  ) {
    state.act = 3;
  } else if (state.day >= 4 || state.ritual_progress >= 25 || state.gromov_chapter >= 4) {
    state.act = 2;
  } else {
    state.act = 1;
  }

  if (state.act > prevAct) {
    logs.push(`=== НАСТУПИЛ АКТ ${state.act} РАССЛЕДОВАНИЯ ===`);
  }

  if (!state.act_events_triggered) state.act_events_triggered = [];
  const triggered = state.act_events_triggered;

  state.pending_crisis_text = '';
  state.pending_crisis_id = '';

  for (const [evId, ev] of Object.entries(ACT_EVENTS)) {
    if (triggered.includes(evId)) continue;
    const early =
      evId === 'act3_arson_attempt' &&
      state.day >= ev.min_day - 2 &&
      (state.ritual_progress >= 55 || (state.proven_cult_ids ?? []).length >= 2);
    if ((state.day >= ev.min_day || early) && state.act >= ev.act) {
      triggered.push(evId);
      const variant = variantFor(evId, state);
      const logText = variant ? variant[0] : ev.log;
      const crisisText = variant ? variant[1] : ev.crisis_text;
      logs.push(`[${ev.title}] ${logText}`);
      state.pending_crisis_text = crisisText;
      if (CRISIS_CHOICES[evId]) {
        state.pending_crisis_id = evId;
      }
      if (evId === 'act2_film_developed') {
        discoverLead(state, 'lead_film_paramedic');
      } else if (evId === 'act2_bread_scare') {
        discoverLead(state, 'lead_ergot_sample');
      } else if (evId === 'act3_final_ultimatum') {
        discoverLead(state, 'lead_mill_stakes');
      }
      break;
    }
  }
}
