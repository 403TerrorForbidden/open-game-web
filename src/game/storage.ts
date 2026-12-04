import type { GameState } from './types';

export interface SaveSlotMeta {
  slot_id: number;
  updated_at: string;
  day: number;
  phase: string;
}

export interface AchievementRecord {
  code: string;
  title: string;
  description: string;
  unlocked_at: string;
}

export interface MatchHistoryRecord {
  id: number;
  finished_at: string;
  days_survived: number;
  ending_code: string;
  cultists_eliminated: number;
}

const SAVE_PREFIX = 'kolobok_1986_save_slot_';
const SAVE_META_PREFIX = 'kolobok_1986_save_meta_';
const ACHIEVEMENTS_KEY = 'kolobok_1986_achievements';
const HISTORY_KEY = 'kolobok_1986_match_history';

function nowTimestamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function saveGame(state: GameState, slotId = 1): void {
  try {
    localStorage.setItem(`${SAVE_PREFIX}${slotId}`, JSON.stringify(state));
    const meta: SaveSlotMeta = {
      slot_id: slotId,
      updated_at: nowTimestamp(),
      day: state.day,
      phase: state.phase,
    };
    localStorage.setItem(`${SAVE_META_PREFIX}${slotId}`, JSON.stringify(meta));
  } catch {
    // ignore storage quota failures cleanly
  }
}

export function getSaveMeta(slotId = 1): SaveSlotMeta | null {
  try {
    const raw = localStorage.getItem(`${SAVE_META_PREFIX}${slotId}`);
    if (!raw) return null;
    return JSON.parse(raw) as SaveSlotMeta;
  } catch {
    return null;
  }
}

export function hasSavedGame(slotId = 1): boolean {
  try {
    return localStorage.getItem(`${SAVE_PREFIX}${slotId}`) !== null;
  } catch {
    return false;
  }
}

export function loadGame(slotId = 1): GameState | null {
  try {
    const raw = localStorage.getItem(`${SAVE_PREFIX}${slotId}`);
    if (!raw) return null;
    const data = JSON.parse(raw) as Partial<GameState>;
    if (!data || !data.characters) return null;

    for (const ch of Object.values(data.characters)) {
      ch.composure = ch.composure ?? 100;
      ch.nerve_state = ch.nerve_state ?? 'calm';
      ch.arc_stage = ch.arc_stage ?? 0;
      ch.arc_outcome = ch.arc_outcome ?? '';
      ch.unlocked_topics = ch.unlocked_topics ?? [];
      ch.asked_topics = ch.asked_topics ?? [];
      ch.memory_flags = ch.memory_flags ?? [];
      ch.home_clues = ch.home_clues ?? [];
      ch.known_sightings = ch.known_sightings ?? [];
      ch.background_notes = ch.background_notes ?? [];
      ch.last_night_schedule = ch.last_night_schedule ?? {};
      if (ch.verify_domain === undefined) {
        ch.verify_domain =
          ch.char_id === 'geneticist'
            ? 'nature'
            : ch.char_id === 'librarian'
              ? 'documents'
              : ch.char_id === 'paramedic'
                ? 'body'
                : '';
      }
    }

    return {
      day: data.day ?? 1,
      act: data.act ?? 1,
      max_days: data.max_days ?? 10,
      phase: data.phase ?? 'morning_report',
      calls_left_today: data.calls_left_today ?? 6,
      calls_used_today: data.calls_used_today ?? 0,
      call_queue: data.call_queue ?? [],
      visitor_actions_left: data.visitor_actions_left ?? 3,
      vodka: data.vodka ?? 3,
      bullets: data.bullets ?? 4,
      gifts: data.gifts ?? [],
      ritual_progress: data.ritual_progress ?? 0,
      ritual_max: data.ritual_max ?? 100,
      village_anger: data.village_anger ?? 10,
      council_exile_used: data.council_exile_used ?? false,
      revolver_drawn: data.revolver_drawn ?? false,
      hayloft_visited_tonight: data.hayloft_visited_tonight ?? false,
      ammo_bought_tonight: data.ammo_bought_tonight ?? false,
      psycho_contact_unlocked: data.psycho_contact_unlocked ?? false,
      characters: data.characters,
      detectives: data.detectives ?? {},
      clues: data.clues ?? {},
      leads: data.leads ?? {},
      facts: data.facts ?? [],
      manual_map_links: data.manual_map_links ?? [],
      proven_cult_ids: Array.isArray(data.proven_cult_ids) ? data.proven_cult_ids : [],
      presented_council_clues: Array.isArray(data.presented_council_clues)
        ? data.presented_council_clues
        : [],
      contradiction_targets: Array.isArray(data.contradiction_targets)
        ? data.contradiction_targets
        : [],
      revealed_sins: Array.isArray(data.revealed_sins) ? data.revealed_sins : [],
      unjustified_victims: data.unjustified_victims ?? [],
      daily_incidents: data.daily_incidents ?? [],
      gromov_chapter: data.gromov_chapter ?? 1,
      gromov_notes: data.gromov_notes ?? [],
      act_events_triggered: data.act_events_triggered ?? [],
      pending_crisis_text: data.pending_crisis_text ?? '',
      pending_crisis_id: data.pending_crisis_id ?? '',
      cult_site_index: data.cult_site_index ?? 1,
      known_cult_site_ray: data.known_cult_site_ray ?? 0,
      sector_sightings: data.sector_sightings ?? {},
      specialist_hints_found: data.specialist_hints_found ?? [],
      raid_completed: data.raid_completed ?? false,
      raid_phase: data.raid_phase ?? 0,
      raid_log: data.raid_log ?? [],
      raid_stealth: data.raid_stealth ?? true,
      raid_shots: data.raid_shots ?? 0,
      raid_gromov_rescued: data.raid_gromov_rescued ?? false,
      active_note: data.active_note ?? null,
      last_note_key: data.last_note_key ?? '',
      last_note_reply: data.last_note_reply ?? '',
      last_note_reply_day: data.last_note_reply_day ?? -99,
      note_reply: data.note_reply ?? '',
      last_hayloft_partner_id: data.last_hayloft_partner_id ?? '',
      night_log: data.night_log ?? [],
      last_night_findings: data.last_night_findings ?? [],
      council_feedback: data.council_feedback ?? '',
      faction_influence: data.faction_influence ?? { moonshiners: 0, intelligentsia: 0 },
      faction_betrayed: data.faction_betrayed ?? { moonshiners: false, intelligentsia: false },
      coerced_ids: Array.isArray(data.coerced_ids) ? data.coerced_ids : [],
      council_leverage_notes: data.council_leverage_notes ?? [],
      ending_code: data.ending_code ?? null,
      ending_summary: data.ending_summary ?? '',
      village_epilogue: data.village_epilogue ?? '',
      achievements_unlocked: Array.isArray(data.achievements_unlocked)
        ? data.achievements_unlocked
        : [],
      patrol_boost_ray: data.patrol_boost_ray ?? 0,
      pending_theft_check: data.pending_theft_check ?? '',
      psycho_blackmail_stage: data.psycho_blackmail_stage ?? 0,
      unseen_gromov: data.unseen_gromov ?? false,
      unseen_clues_count: data.unseen_clues_count ?? 0,
      save_version: data.save_version ?? 3,
    };
  } catch {
    return null;
  }
}

export function unlockAchievement(code: string, title: string, description: string): void {
  try {
    const existing = getAchievements();
    if (existing.some((a) => a.code === code)) return;
    existing.unshift({
      code,
      title,
      description,
      unlocked_at: nowTimestamp(),
    });
    localStorage.setItem(ACHIEVEMENTS_KEY, JSON.stringify(existing));
  } catch {
    // ignore
  }
}

export function getAchievements(): AchievementRecord[] {
  try {
    const raw = localStorage.getItem(ACHIEVEMENTS_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as AchievementRecord[];
  } catch {
    return [];
  }
}

export function recordMatch(state: GameState): void {
  try {
    const eliminated = Object.values(state.characters).filter(
      (c) => c.layer2_faction === 'cult' && (!c.alive || c.exiled),
    ).length;
    const history = getMatchHistory();
    history.unshift({
      id: Date.now(),
      finished_at: nowTimestamp(),
      days_survived: state.day,
      ending_code: state.ending_code ?? 'unknown',
      cultists_eliminated: eliminated,
    });
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 30)));
  } catch {
    // ignore
  }
}

export function getMatchHistory(): MatchHistoryRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as MatchHistoryRecord[];
  } catch {
    return [];
  }
}
